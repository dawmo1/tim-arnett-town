// Multiplayer through Firebase Realtime Database. Without a config the game runs solo.
// One world for everyone: rooms/WORLD/players/{uid}, vehicles/{id}, cops, events/{push}, chat/{push}, and the
// per-area fast state in cells/{cell} (see netsync.js: who listens to what, and how little gets sent).
// Player profiles (cash, ammo, garage, last spot...) live in profiles/{uid}, with a localStorage copy.
import { skey, STORY } from './story/mode.js';
import { firebaseConfig } from './firebase-config.js';
import { censor } from './chatfilter.js';

const SDK = '../vendor/firebase/10.12.2/firebase-'; // (Google's own files, served from our site: a school or work filter that blocks gstatic.com no longer means solo mode)
// Firebase App Check (review SEC-IDEA-1): the reCAPTCHA v3 site key from the Firebase console (App Check > Apps). Empty =
// off. Turn it on here first, check players still get in, and only then press Enforce for Realtime Database and Auth.
const APPCHECK_KEY = '';
async function appCheck(fb) {
  if (!APPCHECK_KEY || location.hostname === 'localhost') return;
  try {
    const ac = await import(`${SDK}app-check.js`);
    ac.initializeAppCheck(fb, { provider: new ac.ReCaptchaV3Provider(APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check could not start', e); }
}
export const ROOM = 'WORLD';
export const net = {
  online: false, connected: false, uid: 'me', offset: 0, room: ROOM, players: {}, admins: {}, error: '',
  handlers: { player() {}, playerGone() {}, vehicle() {}, vehicleGone() {}, cops() {}, event() {}, chat() {}, crewChat() {}, world() {}, econ() {}, reconnected() {}, banned() {}, elsewhere() {}, fastVeh() {}, amb() {}, cellsOff() {} },
  // cells: the fast per-area state is on (false once the database refuses a write there: the rules that allow it
  // aren't published yet, so everything goes back to the old full-rate players/vehicles writes)
  cells: true,
  now() { return Date.now() + this.offset; },
  // the admin console's netinfo counts roughly what arrives (JSON size + a little framing) while rxOn > 0
  rx: 0, rxOn: 0,
};
const rxCount = (v) => { if (net.rxOn) net.rx += JSON.stringify(v ?? null).length + 24; };
// ---------- wire meter (the admin console's netinfo; review NET-IDEA-4) ----------
// Every frame the game's database socket receives and sends, tallied by what it's about (cells/p, cells/a, vehicles,
// cops, acks...), only while wire.on > 0 (netinfo turns it on for its sample; otherwise one counter check a frame).
// The SDK picks up the global WebSocket when firebase-database.js loads (in connect()), so it's wrapped here first.
export const wire = { on: 0, rx: {}, tx: {} };
function wireCat(p) {
  p = String(p || '').replace(/^\/+/, '').replace(/^rooms\/[^/]+\//, '');
  const s = p.split('/');
  if (s[0] === 'cells') return 'cells/' + (s[2] || '?');
  return s[0] || '(root)';
}
function wireAdd(T, k, len) { const e = T[k] || (T[k] = { n: 0, b: 0 }); e.n++; e.b += len; }
function wireRx(st, raw) {
  if (typeof raw !== 'string') return wireAdd(wire.rx, 'binary', raw?.byteLength || raw?.size || 0);
  if (st.left) { st.parts.push(raw); st.len += raw.length; if (--st.left) return; raw = st.parts.join(''); const len = st.len; st.parts = []; return wireRx1(raw, len); }
  if (/^\d+$/.test(raw) && raw.length < 6 && +raw > 0) { st.left = +raw; st.len = raw.length; st.parts = []; return; } // (a long message comes as a count, then the pieces)
  wireRx1(raw, raw.length);
}
function wireRx1(raw, len) {
  let k = 'other';
  try { const m = JSON.parse(raw), d = m.d || {}; if (m.t === 'd' && d.b && d.b.p !== undefined && !d.r) k = wireCat(d.b.p); else if (m.t === 'd' && d.r) k = 'acks'; else k = 'control'; } catch { k = 'other'; }
  wireAdd(wire.rx, k, len);
}
function wireTx(raw) {
  if (typeof raw !== 'string') return;
  let k = 'other';
  try { const m = JSON.parse(raw), d = m.d || {}; const a = d.a; k = m.t !== 'd' ? 'control' : a === 'p' || a === 'm' ? wireCat(d.b?.p) : a === 'q' || a === 'n' ? 'listen' : /^o/.test(a || '') ? 'onDisconnect' : 'control'; } catch { /* a piece of a long one */ }
  wireAdd(wire.tx, k, raw.length);
}
(function tapSocket() {
  const WS = globalThis.WebSocket;
  if (!WS || WS.tatTap) return;
  class Tap extends WS {
    constructor(...a) { super(...a); const st = { left: 0, parts: [], len: 0 }; this.addEventListener('message', (e) => { if (wire.on) wireRx(st, e.data); }); }
    send(d) { if (wire.on) wireTx(d); return super.send(d); }
  }
  Tap.tatTap = true;
  try { globalThis.WebSocket = Tap; } catch { /* read-only global */ }
})();
let db, M, roomRef, meRef, A, au; // A: the firebase-auth module, au: our Auth
// full-rate state of players in the cells we listen to: uid -> { s, at (ms, local clock), cell }. It wins over the
// slow copy in players/{uid}/s, which is kept in slowS to fall back on when they leave our cells.
const fast = new Map(), slowS = new Map();
net.fast = fast;
const mergeFast = (uid, p) => { const f = fast.get(uid); if (p && f && uid !== net.uid) { p.s = f.s; p.sAt = f.at; } };
// Our own presence record as we last wrote it ({ n, c, a, j, s }). When the socket drops (a tab left in the
// background long enough, sleep, a network blip) the server runs onDisconnect and deletes players/{uid}. The SDK
// does not put it back on reconnect, and the rules refuse a lone s write without n, so without this we would stay
// invisible to everyone for the rest of the session while every state write failed.
const mine = {};
let myJ = null, copsCleanup = false, warned = 0;
const quiet = (what) => (e) => { if (warned++ < 5) console.warn(what + ' failed', e && (e.code || e.message)); };
function restorePresence() {
  if (!meRef || !mine.n) return;
  M.onDisconnect(meRef).remove();
  copsCleanup = false; lastCops = ''; copsSent = null; lastS = null; vehSent.clear(); // re-armed and re-sent whole on the next write
  armed.clear(); // the server ran our onDisconnects for the cells too: re-arm them on the next write there
  const rec = { ...mine };
  if (typeof myJ === 'number') rec.j = myJ; else delete rec.j;
  M.set(meRef, rec).then(beat, quiet('presence restore'));
}
// ---------- presence heartbeat: no ghosts in the player list ----------
// players/{uid}/h = the server's time, written every 30 s by every connected client (menu or playing). A record
// whose heartbeat is over STALE old is left out of net.players, so it's out of the player list, the online count,
// the map, and the police / traffic host election (a ghost never hosts). Over GONE old, anyone may delete it (rules).
// A record with no heartbeat at all is an older version of the game: once our own heartbeat is accepted (the rules
// that allow it are published), those count as gone when they haven't changed for QUIET_OLD. If the rules aren't
// published (net.hb false) nobody has a heartbeat: a playing record that hasn't changed for QUIET_NOHB is hidden
// (nothing is deleted), and records in the menu stay.
const STALE = 120000, GONE = 300000, QUIET_OLD = 180000, QUIET_NOHB = 600000, QUIET_MENU = 900000;
net.hb = null; // null: not known yet, true: our heartbeat is accepted, false: refused (rules not published)
const raw = {}, changedAt = new Map();
function alive(uid, v) {
  if (uid === net.uid) return true;
  if (!v) return false;
  if (typeof v.h === 'number') return net.now() - v.h < STALE;
  const still = performance.now() - (changedAt.get(uid) || 0);
  if (net.hb === true) return still < QUIET_OLD;
  // (menu records too, after longer: a phone or laptop that froze in the menu kept its socket and stayed listed for good)
  return !(net.hb === false && still > (Array.isArray(v.s) ? QUIET_NOHB : QUIET_MENU));
}
// (bandwidth, 2026-12-19: a playing record's slow copy carries the heartbeat when one is due, in the same write, so
// everyone gets one message instead of two; the 30 s timer then only beats for a record whose copy didn't change)
let beatAt = -1e9, piggyOk = true;
function beat(timer) {
  if (!net.online || !meRef || !net.connected || net.hb === false || !raw[net.uid]) return;
  if (timer === true && performance.now() - beatAt < 25000) return;
  beatAt = performance.now();
  watchBeat(M.set(M.child(meRef, 'h'), M.serverTimestamp()));
}
function watchBeat(p, onFail) {
  const sent = performance.now(); let acked = false;
  p.then(() => { acked = true; net.hb = true; }, (e) => {
    acked = true;
    if (onFail) onFail(e);
    else if (denied(e) && raw[net.uid] && net.hb !== true) { net.hb = false; console.warn('presence heartbeat refused: the database rules are not published yet (players who left are only hidden, not removed)'); }
  });
  // (no answer from the server: the socket is dead but the SDK hasn't noticed, see kick below)
  setTimeout(() => { if (!acked && net.connected && sent > kickAt) kick('heartbeat not answered'); }, ACK_WAIT);
}
// A laptop closed with the game open (Dain, 2026-12-17: "they don't show up in online but can still play"): while it
// sleeps the server times the socket out and runs our onDisconnect (the player record and cells go). On waking the
// browser can keep the dead socket for minutes: the SDK still says connected, every write lands only in its local
// cache (so our own game looks fine) and .info/connected never flips, so restorePresence never runs. Two checks put
// us back: a jump in the wall clock (the computer slept) and a heartbeat the server doesn't answer. Both drop the
// connection and open a new one; .info/connected then runs restorePresence and handlers.reconnected (a full resend).
const ACK_WAIT = 20000;
let kickAt = 0, idleNet = false, tickAt = Date.now();
function kick(why) {
  if (!db || !M || idleNet || performance.now() - kickAt < 15000) return;
  kickAt = performance.now();
  console.info('reconnecting to the online world: ' + why);
  M.goOffline(db);
  setTimeout(() => { if (!idleNet) M.goOnline(db); }, 400);
}
setInterval(() => {
  const now = Date.now(), gap = now - tickAt; tickAt = now;
  if (gap > 20000 && net.online && meRef) { kick('the computer slept for ' + Math.round(gap / 1000) + ' s'); setTimeout(beat, 3000); }
}, 2000);
// every few seconds: hide whoever went quiet, show whoever came back, and (rules permitting) delete long-dead records
let sweepN = 0;
function sweep() {
  for (const uid in raw) {
    const on = alive(uid, raw[uid]), shown = !!net.players[uid];
    if (on && !shown) { net.players[uid] = raw[uid]; net.handlers.player(uid, raw[uid]); }
    else if (!on && shown) { delete net.players[uid]; net.handlers.playerGone(uid); }
  }
  if (++sweepN % 12 || net.hb !== true || !roomRef) return; // once a minute
  for (const uid in raw) {
    const h = raw[uid] && raw[uid].h;
    if (uid !== net.uid && typeof h === 'number' && net.now() - h > GONE + 10000) M.remove(M.child(roomRef, 'players/' + uid)).catch(() => {});
  }
}
// every presence record we hold (shown or hidden as a ghost), for the admin console's ghosts command
export function presence() {
  return Object.entries(raw).filter(([, v]) => v).map(([uid, v]) => ({
    uid, n: String(v.n || '?').slice(0, 16), shown: !!net.players[uid], playing: Array.isArray(v.s),
    hAge: typeof v.h === 'number' ? Math.round((net.now() - v.h) / 1000) : null,
    still: Math.round((performance.now() - (changedAt.get(uid) || performance.now())) / 1000),
    away: Array.isArray(v.s) && v.s[23] === 1, fast: fast.has(uid),
  }));
}
// back from a hidden tab: make sure our record is still on the server (it may have been removed while we were away)
export function ensurePresence() {
  if (!net.online || !meRef || !net.connected) return;
  const p = net.players[net.uid];
  if (!p || !p.n || (mine.s && !Array.isArray(p.s))) restorePresence();
}

export async function connect() {
  if (STORY) { net.error = 'Story mode: played alone, offline.'; return false; } // (src/story/mode.js: never touches the shared world)
  if (!firebaseConfig || !firebaseConfig.databaseURL) { net.error = 'Firebase not set up yet: solo mode.'; return false; }
  try {
    const [app, auth, dbm] = await Promise.all([
      import(`${SDK}app.js`),
      import(`${SDK}auth.js`),
      import(`${SDK}database.js`),
    ]);
    M = dbm;
    const fb = app.initializeApp(firebaseConfig);
    await appCheck(fb);
    A = auth; au = auth.getAuth(fb);
    // whoever this browser is signed in as (an account, or the anonymous guest, whose uid stays the same here); a guest if nobody
    const was = await new Promise((res) => { const off = auth.onAuthStateChanged(au, (u) => { off(); res(u); }, () => res(null)); });
    const user = was || (await auth.signInAnonymously(au)).user;
    net.uid = user.uid;
    db = M.getDatabase(fb);
    await new Promise((res) => {
      const t = setTimeout(res, 3000);
      M.onValue(M.ref(db, '.info/serverTimeOffset'), (s) => { net.offset = s.val() || 0; clearTimeout(t); res(); });
    });
    // banned (admin console ban / kick, bans/{uid}): solo mode with the reason; the rules refuse a banned account's
    // presence, chat, events and texts anyway, so a modified client gets nowhere either
    try {
      const b = (await M.get(M.ref(db, 'bans/' + net.uid))).val();
      if (b && b.u > Date.now() + net.offset) { net.banned = b; net.error = banText(b); return false; }
    } catch { /* rules not published yet: no bans */ }
    net.online = true;
    // a ban that comes in while we're on: main.js sends us back to the menu (the line above takes it from there)
    M.onValue(M.ref(db, 'bans/' + net.uid), (s) => { const b = s.val(); if (b && b.u > Date.now() + net.offset) { net.banned = b; net.handlers.banned(b); } }, () => {});
    M.onValue(M.ref(db, '.info/connected'), (s) => {
      const up = s.val() === true, was = net.connected;
      net.connected = up;
      if (up && !was && meRef) { restorePresence(); net.handlers.reconnected(); }
    });
    M.onValue(M.ref(db, 'admins'), (s) => { net.admins = s.val() || {}; }, () => {}); // live: who may use admin commands (rules gate admins/{uid})
    watchStoryLive(db, () => net.offset);
    return true;
  } catch (e) {
    console.warn('online unavailable:', e?.message || e);
    net.error = "Couldn't reach the online server: solo mode. (" + (e.code || e.message) + ')';
    return false;
  }
}

// Joined from the main menu: presence (name, look, area) without a state array until you start playing.
export async function joinWorld(name, look) {
  if (!net.online) { net.players[net.uid] = { n: name, c: look, a: '' }; return; }
  roomRef = M.ref(db, 'rooms/' + ROOM);
  await dailyRefresh(); // before we read or write anything in the room
  meRef = M.child(roomRef, 'players/' + net.uid);
  Object.assign(mine, { n: name, c: look, a: '' });
  M.onDisconnect(meRef).remove();
  await M.set(meRef, { n: name, c: look, a: '' });
  const pl = M.child(roomRef, 'players');
  const up = (s) => {
    const v = s.val(); rxCount(v); if (s.key === net.uid && v && typeof v.j === 'number') myJ = v.j;
    if (v && Array.isArray(v.s)) { slowS.set(s.key, v.s); v.sAt = performance.now(); } else slowS.delete(s.key);
    mergeFast(s.key, v);
    if (v && typeof v.n === 'string') { v.rn = v.n; v.n = censor(v.n); } // (names shown above heads, in the list and on the map; rn: as typed, for the admin console)
    // (a heartbeat alone doesn't count as a change: an old record that only gets deleted shouldn't look fresh)
    const was = raw[s.key];
    if (!was || JSON.stringify({ ...was, h: 0, sAt: 0, rn: 0 }) !== JSON.stringify({ ...v, h: 0, sAt: 0, rn: 0 })) changedAt.set(s.key, performance.now());
    raw[s.key] = v;
    if (alive(s.key, v)) { net.players[s.key] = v; net.handlers.player(s.key, v); }
    else if (net.players[s.key]) { delete net.players[s.key]; net.handlers.playerGone(s.key); }
  };
  M.onChildAdded(pl, up);
  M.onChildChanged(pl, up);
  setInterval(() => beat(true), 30000); beat();
  setInterval(sweep, 5000);
  M.onChildRemoved(pl, (s) => {
    delete raw[s.key]; changedAt.delete(s.key);
    delete net.players[s.key]; slowS.delete(s.key); fast.delete(s.key); net.handlers.playerGone(s.key);
    // only we can delete our record, and we never do: the server ran a stale onDisconnect (the old socket of a
    // connection we already replaced). Put it back.
    if (s.key === net.uid) setTimeout(() => { if (net.connected && !net.players[net.uid]) restorePresence(); }, 500);
  });
  M.onValue(M.child(roomRef, 'world'), (s) => net.handlers.world(s.val() || {}), () => {}); // admin time, weather, game speed
  M.onValue(M.child(roomRef, 'econ'), (s) => net.handlers.econ(s.val() || {}), () => {}); // admin odds and stock controls (src/econ.js)
  if (wantPlay) listenPlay();
  // chat doesn't keep (Dain 2026-12-09): only messages under a minute old come in, each disappears a minute after it
  // was sent, and the messages themselves are deleted once they're a minute old (anyone may: the rules)
  M.onChildAdded(M.query(M.child(roomRef, 'chat'), M.orderByChild('t'), M.startAt(net.now() - CHAT_TTL)), (s) => {
    const c = s.val(); if (!c) return;
    const age = typeof c.t === 'number' ? net.now() - c.t : 0;
    if (age < CHAT_TTL) net.handlers.chat(c, CHAT_TTL - Math.max(0, age));
  });
  pruneChat(); pruneEvents();
  setInterval(() => { if (hostUid() === net.uid) pruneEvents(); }, 600000);
  setInterval(pruneChat, 60000 + Math.random() * 20000);
}
// Messages over a minute old are deleted (oldest 500 per run; the rules allow it from a minute old). Until the rules
// with that are published the delete is refused, quietly: the old messages just aren't shown.
export const CHAT_TTL = 60000;
let chatPruneOk = true;
async function pruneChat() {
  if (!chatPruneOk || !net.connected || !roomRef) return;
  try {
    const chat = M.child(roomRef, 'chat');
    const old = await M.get(M.query(chat, M.orderByKey(), M.limitToFirst(500)));
    const cut = net.now() - CHAT_TTL - 5000, del = {};
    old.forEach((c) => { const t = c.child('t').val(); if (typeof t !== 'number' || t < cut) del[c.key] = null; });
    if (Object.keys(del).length) await M.update(chat, del);
  } catch (e) { if (denied(e)) chatPruneOk = false; else console.warn('chat prune failed', e); }
}
// Events delete themselves after 8 s, but not if the sender closed the tab first: anything over a minute old goes
// (the rules allow deleting someone else's event once it's that old).
async function pruneEvents() {
  try {
    const ev = M.child(roomRef, 'events');
    const old = await M.get(M.query(ev, M.orderByChild('t'), M.endAt(net.now() - 70000), M.limitToFirst(500))), del = {};
    old.forEach((c) => { del[c.key] = null; });
    if (Object.keys(del).length) await M.update(ev, del);
  } catch (e) { console.warn('event prune failed', e); }
}
// The world refreshes itself: when nobody has been playing for 5 minutes, the first player to join clears it
// (cars, people and traffic records, cops, events, admin time/weather), at most once a day (Central-time days).
// Players and chat stay. Playing clients stamp meta/active once a minute; the rules check both conditions
// (meta/reset must be the server's now, after 5 quiet minutes and before today's midnight), so nobody can wipe
// the world at any other time. Progress (profiles) is never touched.
// Midnight is Central time's, daylight saving included (UTC-5 in summer, UTC-6 in winter). The rules' bound is the
// earlier of the two (05:00 UTC), so a winter refresh done 11 pm-midnight Central blocks the next one for that day.
const QUIET = 300000, DAY = 86400000, CST = 6 * 3600000;
function centralOff(ms) {
  try {
    const z = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'shortOffset' }).formatToParts(ms).find((p) => p.type === 'timeZoneName')?.value;
    const m = /GMT([+-]\d+)/.exec(z || ''); if (m && (m[1] === '-5' || m[1] === '-6')) return -m[1] * 3600000;
  } catch { /* old browser */ }
  return CST;
}
async function dailyRefresh() {
  try {
    const m = (await M.get(M.child(roomRef, 'meta'))).val() || {}, now = net.now(), off = centralOff(now);
    const midnight = now - ((now - off) % DAY);
    if ((m.active || 0) > now - QUIET - 5000 || (m.reset || 0) >= midnight) return;
    const wipe = { vehicles: null, cells: null, cops: null, events: null, world: null, 'meta/reset': M.serverTimestamp() };
    // player records left behind (no heartbeat, or none for 5 minutes) go too; if the rules that allow that aren't
    // published yet, the refresh goes ahead without them
    const ghosts = {};
    (await M.get(M.child(roomRef, 'players'))).forEach((c) => { const h = c.child('h').val(); if (typeof h !== 'number' || h < now - GONE) ghosts['players/' + c.key] = null; });
    // (evto: leftovers of events for one player; rules from before it was added refuse it, so then without it)
    try { await M.update(roomRef, { ...wipe, ...ghosts, evto: null }); } catch {
      try { await M.update(roomRef, { ...wipe, ...ghosts }); } catch (e) { if (!Object.keys(ghosts).length) throw e; await M.update(roomRef, wipe); }
    }
    console.info('world refreshed: nobody had played for 5 minutes');
  } catch (e) { /* someone else just did it, or the rules aren't published yet */ }
}
let activeTimer = 0;
const stampActive = () => { if (net.online && roomRef && net.connected && !document.hidden) M.set(M.child(roomRef, 'meta/active'), M.serverTimestamp()).catch(() => {}); };
// Story Mode pressed: j = when you started playing (the earliest player runs the police).
// idle in the menu: drop the connection (frees a slot on the plan's 100) and come back on the next key or click.
// Our presence goes with it (onDisconnect); on the way back .info/connected puts it back (restorePresence).
export function setIdle(off) { if (!db || !M) return; idleNet = !!off; if (off) M.goOffline(db); else M.goOnline(db); }
// Cars and events only matter in play: a game sitting in the menu (Bandwidth, 2026-12-17: every moving car's record
// and every bang on the map went to every open menu) starts listening when it starts playing.
let playListen = false, wantPlay = false; // (wantPlay: play began before the room was joined)
function listenPlay() {
  if (playListen || !roomRef) return;
  playListen = true;
  const vh = M.child(roomRef, 'vehicles');
  const vUp = (s) => {
    const v = s.val(); rxCount(v);
    const was = vehSent.get(s.key); // someone else wrote it: our next write is the whole record
    if (was && (!v || Object.keys(v).some((k) => JSON.stringify(v[k]) !== was[k]) || Object.keys(was).some((k) => !(k in v)))) vehSent.delete(s.key);
    net.handlers.vehicle(s.key, v);
  };
  M.onChildAdded(vh, vUp);
  M.onChildChanged(vh, vUp);
  M.onChildRemoved(vh, (s) => { vehSent.delete(s.key); net.handlers.vehicleGone(s.key); });
  const evq = M.query(M.child(roomRef, 'events'), M.orderByChild('t'), M.startAt(net.now() - 1000));
  // (a tab that was frozen in the background gets its whole backlog at once: old bangs and hits are dropped)
  M.onChildAdded(evq, (s) => { const e = s.val(); rxCount(e); if (e && e.from !== net.uid && !(typeof e.t === 'number' && net.now() - e.t > 4000)) net.handlers.event(e); });
  // events meant for us alone (evto, below); one left over by a sender who closed the game goes once it's a minute old
  M.onChildAdded(M.child(roomRef, 'evto/' + net.uid), (s) => {
    const e = s.val(); rxCount(e);
    if (e && typeof e.t === 'number' && net.now() - e.t > 60000) { M.remove(s.ref).catch(() => {}); return; }
    if (e && e.from !== net.uid && !(typeof e.t === 'number' && net.now() - e.t > 4000)) net.handlers.event(e);
  }, () => {});
}
// One game per account (review ECO-01): two tabs or two devices on one account each kept their own wallet in memory, and
// whichever saved last won, so value moved in one could be spent again in the other. Tabs of one browser are held off by
// a lock in boot.js; across devices each game stamps sessions/{uid} = { id, t } as it starts playing, and a game that
// sees another id there stops saving and goes back to the menu (handlers.elsewhere). With the old rules the write is
// refused and nothing changes.
const SID = Math.random().toString(36).slice(2, 12);
export let sessionLost = false;
let sessUnsub = null;
function claimSession() {
  if (!net.online || !net.uid || sessUnsub) return;
  const ref = M.ref(db, 'sessions/' + net.uid);
  M.set(ref, { id: SID, t: M.serverTimestamp() }).then(() => {
    sessUnsub = M.onValue(ref, (s) => {
      const v = s.val();
      if (v && v.id && v.id !== SID && !sessionLost) { sessionLost = true; net.handlers.elsewhere(); }
    }, () => {});
  }).catch(() => {}); // (rules not published yet)
}
export function startPlaying() {
  wantPlay = true; if (net.online) listenPlay();
  claimSession();
  setTimeout(() => probeRules().then(probeP2), 4000); // (which rules are published: rate stamps, contract kill stamps)
  slStop?.(); slStop = null;
  if (net.online && !activeTimer) { stampActive(); activeTimer = setInterval(stampActive, 60000); }
  const stampJoin = (n) => M.set(M.child(meRef, 'j'), M.serverTimestamp()).catch(() => { if (n > 0) setTimeout(() => { if (net.online && meRef) stampJoin(n - 1); }, 3000); }); // (refused while our record is being put back)
  if (net.online && meRef) stampJoin(3);
  else if (net.players[net.uid]) net.players[net.uid].j = 0;
}
const setMine = (k, val) => {
  mine[k] = val;
  if (net.players[net.uid]) net.players[net.uid][k] = val;
  if (net.online && meRef && net.connected) M.set(M.child(meRef, k), val).catch(quiet('presence ' + k));
};
export const setLook = (look) => setMine('c', look); // a new outfit from the clothing store
export const setName = (name) => setMine('n', name);
export const setArea = (area) => setMine('a', String(area).slice(0, 40));
// While the socket is down nothing is queued: the SDK would replay every 10 Hz write in one burst on reconnect.
// restorePresence() sends the latest state instead.
// Bandwidth (2026-12-17, the free plan's 10 GB a month): every player downloads every other player's copy, so only
// the entries that changed go up (the rest stay as they were on the server); the whole array on the first write and
// after a failed one or a reconnect.
let lastS = null;
export function sendState(arr) {
  mine.s = arr;
  if (net.online && meRef) {
    if (!net.connected) return;
    const fail = (e) => { lastS = null; quiet('state')(e); };
    if (!lastS || lastS.length !== arr.length) { lastS = arr.slice(); M.set(M.child(meRef, 's'), arr).catch(fail); return; }
    const d = {};
    for (let i = 0; i < arr.length; i++) if (arr[i] !== lastS[i]) d[i] = arr[i] ?? null;
    lastS = arr.slice();
    if (!Object.keys(d).length) return;
    if (piggyOk && net.hb === true && raw[net.uid] && performance.now() - beatAt > 20000) {
      const u = { h: M.serverTimestamp() };
      for (const k in d) u['s/' + k] = d[k];
      beatAt = performance.now();
      watchBeat(M.update(meRef, u), (e) => { piggyOk = false; beatAt = -1e9; fail(e); });
      return;
    }
    M.update(M.child(meRef, 's'), d).catch(fail);
  }
  else if (net.players[net.uid]) net.players[net.uid].s = arr;
}
// The shared stock market (market.js): rooms/WORLD/mkt/{ticker} = { d, t, w, n }, each player's crimes added by a
// transaction (fade + add + clamp in market.bumped). cb(all) on every change; cb(null) if the rules refuse it (not
// published yet): the market stays local then.
export let mktOk = null;
export function watchMarket(cb) {
  if (!net.online || !roomRef) return;
  M.onValue(M.child(roomRef, 'mkt'), (s) => { mktOk = true; mktLast = s.val() || {}; cb(mktLast); }, () => { mktOk = false; cb(null); });
}
// Shared robbery cool-downs (Dain, 2026-12-21: "have robbery cooldowns shared"): rooms/WORLD/robcd/{place} = { e: until
// (server ms), t: now, u: who }. A place one player robbed is shut for everyone until e. The rules only let a write in
// when the old entry has run out (nobody can keep a store shut for good or reopen it early) and keep e within 2 h.
// cb(all) on every change; refused (rules not published) = cb(null), each game keeps its own browser cool-downs.
export let robCdOk = null;
let robCdAll = {};
export function watchRobCd(cb) {
  if (!net.online || !roomRef) return;
  M.onValue(M.child(roomRef, 'robcd'), (s) => { robCdOk = true; robCdAll = s.val() || {}; cb(robCdAll); }, () => { robCdOk = false; cb(null); });
  setInterval(() => { // tidy: anyone may delete an entry that's run out (a few at a time)
    if (!robCdOk || !net.connected) return;
    const t = net.now(), u = {}; let n = 0;
    for (const k in robCdAll) if (!(robCdAll[k]?.e > t - 60000) && n++ < 8) u['robcd/' + k] = null;
    if (n) M.update(roomRef, u).catch(() => {});
  }, 90000 + Math.random() * 30000);
}
export function shareRobCd(key, secs) {
  if (!net.online || !roomRef || robCdOk === false || !net.uid || !/^[a-z0-9,-]{1,40}$/i.test(key)) return;
  const e = Math.round(net.now() + Math.min(7000, secs) * 1000);
  M.set(M.child(roomRef, 'robcd/' + key), { e, t: M.serverTimestamp(), u: net.uid }).catch(() => {});
}
// The market's day seed (review ECO-10, market.js setSeeds): rooms/WORLD/mktSeed/{UTC day number} = a random whole
// number, written once by the first game that sees the day without one (the rules: only today's key, never changed).
// cb(the last 40 days' seeds) on every change; refused (rules not published) = nothing, the market keeps its old hashes.
let seedHave = null, seedTry = -1;
export function watchMktSeed(cb) {
  if (!net.online || !roomRef) return;
  const ref = M.child(roomRef, 'mktSeed');
  M.onValue(M.query(ref, M.orderByKey(), M.limitToLast(40)), (s) => { seedHave = s.val() || {}; cb(seedHave); }, () => { seedHave = null; });
  const check = () => {
    if (!seedHave || !net.connected) return;
    const d = Math.floor(net.now() / 86400000);
    if (seedHave[d] || seedTry === d) return;
    seedTry = d; // (once a day per game: a refusal or a lost race isn't retried)
    const r = new Uint32Array(1); crypto.getRandomValues(r);
    M.runTransaction(M.child(ref, String(d)), (cur) => (cur == null ? 1 + (r[0] % 2147483646) : undefined), { applyLocally: false }).catch(() => {});
  };
  setInterval(check, 15000 + Math.random() * 10000); // (staggered, so not every game tries at midnight at once)
}
// Every 8 s the moves this game made go up in one update with a rate stamp (rl/{uid}/mk): the rules want t = the
// server's now and let each stock's effect grow by at most 0.12 a write (review SEC-09: anyone could swing any stock by
// the full 40% as often as they liked). With the older rules the update is refused once and the old transactions are used.
let mktLast = {}, mkStamp = true;
export function bumpMarket(moves) { // moves: [[tk, update(cur) -> { d, t, w, n }], ...]
  if (!net.online || !roomRef || mktOk === false || !net.connected || !moves.length) return;
  const old = () => Promise.all(moves.map(([tk, update]) => M.runTransaction(M.child(roomRef, 'mkt/' + tk), (cur) => update(cur)).then(() => true, () => false)));
  if (!mkStamp) { old(); return; }
  const u = {};
  for (const [tk, update] of moves) {
    const v = update(mktLast[tk] || null), o = Number.isFinite(mktLast[tk]?.d) ? mktLast[tk].d : 0;
    v.d = Math.round(Math.max(Math.min(o, 0) - 0.115, Math.min(Math.max(o, 0) + 0.115, v.d)) * 1e4) / 1e4; // the rules allow 0.12 a write
    u[`rooms/${ROOM}/mkt/${tk}`] = { ...v, t: M.serverTimestamp() };
  }
  u[`rl/${net.uid}/mk`] = { t: M.serverTimestamp(), i: moves.map((m) => m[0]).join(',').slice(0, 100) };
  M.update(M.ref(db), u).catch((e) => { if (PERM(e)) old().then((ok) => { if (ok.some(Boolean)) mkStamp = false; }); }); // (refused, but the old way works: older rules)
}
// hidden economy controls (src/econ.js, admin console odds / stock): rooms/WORLD/econ, admins only by the rules; kept
// by the daily refresh. path under econ ('o', 'st/<id>', ...) or '' for several at once (vals = { path: value })
export function setEcon(path, val) {
  if (!net.online || !roomRef) return Promise.reject(new Error('offline'));
  return path ? M.set(M.child(roomRef, 'econ/' + path), val) : M.update(M.child(roomRef, 'econ'), val);
}
// shared time, weather and game speed (the rules let only admins write it)
// (fallback: the same without the fields old rules refuse, tornado / flood, Phase 10: only this screen gets those then)
export function setWorld(w, fallback = null) {
  if (!(net.online && roomRef)) return;
  M.set(M.child(roomRef, 'world'), w).catch((e) => { if (fallback) M.set(M.child(roomRef, 'world'), fallback).catch((e2) => console.warn('world write failed', e2)); else console.warn('world write failed', e); });
}
// Car records go to everyone on the map: only the fields that changed since our last write go up. Anyone may write a
// car's record, so what we last sent is forgotten as soon as a copy comes in that isn't ours (vUp), and the next
// write is the whole record again.
const vehSent = new Map(); // id -> JSON of each field as we last wrote it
// A whole car record (a car's first write this session, or after a failed one) may create the record, which the rules
// (review SEC-02, 2026-12-20) only allow with the stamp rl/{uid}/vc naming it, at most one every 150 ms, so nobody can
// pour thousands of car records into what every player downloads. Whole writes queue 170 ms apart; changes to a car still
// waiting in the queue just replace what it will write. Old rules (vc refused): plain writes, as before.
let vcOk = null, vcT = null, vcAt = 0;
const vcQ = new Map();
function pumpVc() {
  if (vcT || !vcQ.size) return;
  vcT = setTimeout(() => {
    vcT = null;
    const [id, rec] = vcQ.entries().next().value;
    vcQ.delete(id); vcAt = performance.now();
    const fail = (e) => { vehSent.delete(id); quiet('vehicle')(e); };
    if (!(net.online && roomRef && net.connected)) vehSent.delete(id);
    else if (vcOk === false) M.set(M.child(roomRef, 'vehicles/' + id), rec).catch((e) => { if (PERM(e)) vcOk = null; fail(e); }); // (refused: maybe the new rules went up meanwhile)
    else M.update(M.ref(db), { [`rooms/${ROOM}/vehicles/${id}`]: rec, [`rl/${net.uid}/vc`]: { t: M.serverTimestamp(), i: id } }).then(() => { vcOk = true; }, (e) => {
      if (!(PERM(e) && vcOk !== true)) { fail(e); return; }
      probeP2().then((p) => { // (refused before we knew the rules: older rules, or the probe's stamp got in first)
        if (p === false) { vcOk = false; if (roomRef) M.set(M.child(roomRef, 'vehicles/' + id), rec).catch(fail); } else if (p === true) { vcQ.set(id, rec); pumpVc(); } else vehSent.delete(id);
      });
    });
    pumpVc();
  }, Math.max(0, vcAt + 170 - performance.now()));
}
export function setVehicle(id, rec) {
  if (!(net.online && roomRef && net.connected)) return;
  const r = M.child(roomRef, 'vehicles/' + id), was = vehSent.get(id), now = {};
  for (const k in rec) if (rec[k] !== undefined) now[k] = JSON.stringify(rec[k]);
  const fail = (e) => { vehSent.delete(id); quiet('vehicle')(e); };
  vehSent.set(id, now);
  if (vcQ.has(id) || !was) {
    if (vcOk === false) { M.set(r, rec).catch((e) => { if (PERM(e)) vcOk = null; fail(e); }); return; }
    const clean = {}; for (const k in rec) if (rec[k] !== undefined) clean[k] = rec[k];
    vcQ.set(id, clean); pumpVc(); return;
  }
  const d = {};
  for (const k in now) if (now[k] !== was[k]) d[k] = rec[k];
  for (const k in was) if (!(k in now)) d[k] = null;
  if (Object.keys(d).length) M.update(r, d).catch(fail);
}
export function removeVehicle(id) { vehSent.delete(id); vcQ.delete(id); if (net.online && roomRef) M.remove(M.child(roomRef, 'vehicles/' + id)); }
// each group host writes its own units to cops/{uid} (null clears them when it stops hosting). The same
// snapshot twice in a row (no cops around: {} every 0.2 s) isn't sent again.
// Bandwidth (2026-12-17): the whole snapshot five times a second was half of what a wanted player downloaded, so
// after the first write only the numbers that changed go up (a parked cruiser sends nothing; a moving one its
// position and heading). The whole snapshot again after a failed write or a reconnect.
let lastCops = '', copsSent = null;
export function setCops(obj) {
  if (!net.online || !roomRef || !net.connected) return;
  const js = JSON.stringify(obj ?? null);
  if (js === lastCops) return;
  lastCops = js;
  const r = M.child(roomRef, 'cops/' + net.uid);
  if (!copsCleanup) { copsCleanup = true; M.onDisconnect(r).remove(); }
  const fail = (e) => { lastCops = ''; copsSent = null; quiet('cops')(e); };
  // (the SDK throws at once on a bad value, NaN say: that must not stop the host's frame, and the next try resends)
  try {
    const was = copsSent;
    copsSent = obj ? JSON.parse(js) : null;
    if (!obj || !was) { M.set(r, obj).catch(fail); return; }
    const d = {};
    for (const id in obj) {
      const a = obj[id], b = was[id];
      if (!b || !Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) { d[id] = a; continue; }
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d[id + '/' + i] = a[i];
    }
    for (const id in was) if (!(id in obj)) d[id] = null;
    if (Object.keys(d).length) M.update(r, d).catch(fail);
  } catch (e) { fail(e); }
}
// Listen to our group's host only (cops/{host}), not the whole cops node: every host on the map writes theirs
// five times a second, and each client used to download all of them. null = we host (or play alone): no listener.
let copsHost = null, copsOff = null;
export function watchCops(host) {
  if (!net.online || !roomRef || host === copsHost) return;
  if (copsOff) { copsOff(); copsOff = null; }
  copsHost = host;
  if (host) copsOff = M.onValue(M.child(roomRef, 'cops/' + host), (s) => { const v = s.val(); rxCount(v); if (copsHost === host) net.handlers.cops({ [host]: v || {} }); }, () => {});
}
// the room's database for small feature modules (bounty.js, payouts.js): { M (firebase-database), room (rooms/WORLD) }
// once we've joined, else null
export const roomDb = () => (net.online && roomRef && M ? { M, room: roomRef } : null);
// Our events go again once they're 8 s old, a batch at a time (bandwidth, 2026-12-19): one remove per event was a
// write with its own ack for us and a message for every player listening; now it's one update every 10 s and one
// message with all the keys in it.
// Events for one player (bandwidth, 2026-12-19): a hit, a pedHit, a carjack, a bust, a tow, a doorbell, ... only
// matter to the player they're for, but rooms/WORLD/events goes to everyone in the world (a fight with an automatic
// gun was a dozen events a second to every player on the map). They go to rooms/WORLD/evto/{to}/{id} instead, which
// only that player listens to. Rules that don't have evto yet refuse the first one: it goes the old way, and so does
// everything after it this session.
const TO_TYPES = new Set(['hit', 'jack', 'bust', 'towed', 'ring', 'ringAns', 'vehHit', 'bump', 'vkick', 'jinv', 'robLook', 'robSplit', 'trade']); // (vkick: a driver kicks a passenger out, src/imenu.js; jinv: a co-op job invite, jobnet.js; robLook / robSplit: robbing with a friend, robbery.js)
let evtoOk = null;
const myEv = [];
let evT = 0;
// The contract rules (review SEC-10, 2026-12-20) pay a kill only to someone who hurt the target within the last minute:
// rl/{uid}/bk = { t, i: target }, written as we land a hit (or a blast) on a player with a contract on them, once a
// target every 20 s (the rule wants 1.5 s between stamps).
let bkAt = -1e9, bkFor = '', bkSince = -1e9;
// The 2026-12-20 rules (review phase 2) are published? Found by the vc stamp, which only they know (null = not asked yet).
export let rulesP2 = null;
let p2Ask = null, p2At = 0;
export function probeP2() {
  if (rulesP2 === true || !net.online || !db || !net.uid || !net.connected) return Promise.resolve(rulesP2);
  if (p2Ask) return p2Ask;
  if (rulesP2 === false && Date.now() - p2At < 600000) return Promise.resolve(false);
  p2At = Date.now(); vcAt = performance.now();
  p2Ask = M.set(M.ref(db, `rl/${net.uid}/vc`), { t: M.serverTimestamp(), i: 'probe' }).then(() => (rulesP2 = vcOk = true), (e) => { if (PERM(e)) rulesP2 = false; return rulesP2; }).finally(() => { p2Ask = null; });
  return p2Ask;
}
// The Lucky Wheel's free spin, claimed on the account (review ECO-05): rl/{uid}/wh, which the rules only take once
// per Central day. Resolves false when today's was already claimed; true offline or with older rules.
export async function claimWheel(day) {
  if (!net.online || !db || !net.uid || !net.connected) return true;
  if ((await probeP2()) !== true) return true;
  try { await M.set(M.ref(db, `rl/${net.uid}/wh`), { t: M.serverTimestamp(), i: String(day) }); return true; }
  catch (e) { if (PERM(e)) return false; return true; }
}
export function stampBk(to) {
  if (rulesP2 !== true || !db || !net.uid || typeof to !== 'string' || !to) return;
  const n = performance.now();
  if ((to === bkFor && n - bkSince < 20000) || n - bkAt < 1700) return;
  bkAt = n; bkFor = to; bkSince = n;
  M.set(M.ref(db, `rl/${net.uid}/bk`), { t: M.serverTimestamp(), i: to }).catch(() => { bkFor = ''; });
}
export function sendEvent(type, data) {
  if (!net.online || !roomRef) return;
  if (type === 'hit' && !data.np && net.bountyOn?.(data.to)) stampBk(data.to);
  const to = type === 'pedHit' ? data.o : TO_TYPES.has(type) || (type === 'adm' && data.to !== '*') ? data.to : null;
  const rec = { ...data, type, from: net.uid, t: M.serverTimestamp() };
  if (evtoOk !== false && typeof to === 'string' && to && to !== net.uid && /^[A-Za-z0-9_-]{1,64}$/.test(to)) {
    const r = M.push(M.child(roomRef, 'evto/' + to));
    M.set(r, rec).then(() => { evtoOk = true; }, (e) => {
      if (denied(e) && evtoOk !== true) { evtoOk = false; plain(rec); } // (the rules aren't published yet)
      else quiet('event')(e);
    });
    myEv.push(['evto/' + to + '/' + r.key, performance.now()]);
  } else plain(rec);
  if (!evT) evT = setTimeout(dropEvents, 10000);
}
function plain(rec) {
  const r = M.push(M.child(roomRef, 'events'));
  M.set(r, rec).catch(quiet('event'));
  myEv.push(['events/' + r.key, performance.now()]);
  if (!evT) evT = setTimeout(dropEvents, 10000);
}
function dropEvents() {
  evT = 0;
  const now = performance.now(), del = {}, delTo = {};
  while (myEv.length && now - myEv[0][1] > 8000) { const k = myEv.shift()[0]; if (k.startsWith('events/')) del[k.slice(7)] = null; else delTo[k] = null; }
  if (Object.keys(del).length && roomRef) M.update(M.child(roomRef, 'events'), del).catch(quiet('event cleanup'));
  if (Object.keys(delTo).length && roomRef) M.update(roomRef, delTo).catch(quiet('event cleanup'));
  if (myEv.length) evT = setTimeout(dropEvents, 10000);
}
// a line in everyone's chat about something you did (s: 1 = shown as a notice, not as you talking)
export function sendNotice(name, msg) {
  name = censor(name); msg = censor(msg).slice(0, 120);
  if (!net.online || !roomRef) return;
  M.push(M.child(roomRef, 'chat'), { n: name, m: msg, u: net.uid, s: 1, t: M.serverTimestamp() });
}
export function sendChat(name, msg) {
  name = censor(name); msg = censor(msg);
  if (!net.online || !roomRef) { net.handlers.chat({ n: name, m: msg }, CHAT_TTL); return; }
  const line = { n: name, m: msg, u: net.uid, t: M.serverTimestamp() };
  if (!chStamp) { M.push(M.child(roomRef, 'chat'), line); return; }
  // lines typed quicker than the rules allow wait their turn instead of being refused
  const gap = chatAt + 800 - Date.now();
  if (gap > 0) { chatAt += 800; setTimeout(() => sendLine(line), gap); return; }
  chatAt = Date.now(); sendLine(line);
}
let chatAt = 0;
function sendLine(line) {
  // with a rate stamp (rl/{uid}/ch, 0.7 s: review SEC-07); a refusal that the plain write gets past means older rules
  const key = M.push(M.child(roomRef, 'chat')).key;
  M.update(M.ref(db), { [`rooms/${ROOM}/chat/${key}`]: line, [`rl/${net.uid}/ch`]: { t: M.serverTimestamp(), i: key } })
    .catch((e) => { if (PERM(e)) M.push(M.child(roomRef, 'chat'), line).then(() => { chStamp = false; }, () => {}); });
}
let chStamp = true;

// ---------- cells: full-rate state by area (netsync.js) ----------
const subs = new Map(); // cell -> { offs: [unsubscribe], drop: time to stop listening (ms), owners: Set }
const armed = new Set(); // paths we've set an onDisconnect remove on
function cellsFailed(what) {
  return (e) => {
    if (denied(e) && net.cells) { net.cells = false; console.warn('cells refused (' + what + '): the new database rules are not published yet, using the old full-rate sync (shared traffic and people are off)'); net.handlers.cellsOff(); }
    else quiet(what)(e);
  };
}
function arm(r) { if (!armed.has(r._path)) { armed.add(r._path); M.onDisconnect(r.ref).remove().catch(() => {}); } }
const cref = (path) => ({ ref: M.child(roomRef, 'cells/' + path), _path: path });
// Everything under ref but our own child, as two key ranges. The server sends every write back to the writer when the
// writer listens there (measured on the emulator, 2026-12-19), so listening to all of cells/{cell}/p and /a downloaded
// every one of our own fast-state and townspeople / traffic writes again: a third of what a player in a group of
// three received, half in a group of two. The ranges are filtered on the server.
const notMine = (ref) => [M.query(ref, M.orderByKey(), M.endBefore(net.uid)), M.query(ref, M.orderByKey(), M.startAfter(net.uid))];
// Listen to exactly these cells (plus the ones we left in the last few seconds, so a player walking along a cell
// edge doesn't make us drop and re-download a cell every few steps).
export function setInterest(keys) {
  if (!net.online || !roomRef) return;
  const now = performance.now();
  for (const k of keys) {
    const sub = subs.get(k);
    if (sub) { sub.drop = 0; continue; }
    const base = M.child(roomRef, 'cells/' + k), owners = new Set(), offs = [];
    const pRef = M.child(base, 'p'), vRef = M.child(base, 'v'), aRef = M.child(base, 'a');
    const pUp = (s) => {
      if (s.key === net.uid) return;
      const v = s.val(); rxCount(v); if (!Array.isArray(v)) return;
      fast.set(s.key, { s: v, at: performance.now(), cell: k });
      const p = net.players[s.key]; if (p) { p.s = v; p.sAt = performance.now(); }
    };
    const pGone = (s) => { const f = fast.get(s.key); if (f && f.cell === k) dropFastOf(s.key); };
    for (const q of notMine(pRef)) offs.push(M.onChildAdded(q, pUp), M.onChildChanged(q, pUp), M.onChildRemoved(q, pGone));
    const vUp = (s) => { const v = s.val(); rxCount(v); if (v && typeof v === 'object') net.handlers.fastVeh(s.key, v, k); };
    const aUp = (s) => { if (s.key === net.uid) return; const v = s.val(); rxCount(v); owners.add(s.key); net.handlers.amb(k, s.key, v); };
    const aGone = (s) => { owners.delete(s.key); net.handlers.amb(k, s.key, null); };
    for (const q of notMine(aRef)) offs.push(M.onChildAdded(q, aUp), M.onChildChanged(q, aUp), M.onChildRemoved(q, aGone));
    const S = { offs, drop: 0, owners, vRef, vUp, voffs: [] };
    subs.set(k, S); vListen(S);
  }
  // (we stopped driving it: someone else may now. Dropped and not written again for 1.5 s, or a minute without a write)
  if (vSkip && (vDropAt > vSkipAt && now - vDropAt > 1500 || now - vSkipAt > 60000)) setVSkip(null);
  for (const [k, sub] of subs) {
    if (keys.has(k)) continue;
    if (!sub.drop) { sub.drop = now + 5000; continue; }
    if (now < sub.drop) continue;
    for (const off of sub.offs.concat(sub.voffs)) if (typeof off === 'function') off();
    for (const [uid, f] of fast) if (f.cell === k) dropFastOf(uid);
    for (const o of sub.owners) net.handlers.amb(k, o, null);
    subs.delete(k);
  }
}
export const listening = () => [...subs.keys()];
// The car whose motion we write (we drive it) is left out of our cells/{cell}/v listeners, the same way as our own
// player record (notMine): a driver in a crowd got every one of its own car's updates back, up to 8 a second.
let vSkip = null, vSkipAt = 0, vDropAt = 0;
function vListen(sub) {
  for (const off of sub.voffs) if (typeof off === 'function') off();
  sub.voffs = [];
  const qs = vSkip ? [M.query(sub.vRef, M.orderByKey(), M.endBefore(vSkip)), M.query(sub.vRef, M.orderByKey(), M.startAfter(vSkip))] : [sub.vRef];
  for (const q of qs) sub.voffs.push(M.onChildAdded(q, sub.vUp), M.onChildChanged(q, sub.vUp));
}
function setVSkip(id) { if (id === vSkip) return; vSkip = id; for (const sub of subs.values()) vListen(sub); }
function dropFastOf(uid) {
  fast.delete(uid);
  const p = net.players[uid];
  if (p) { const sl = slowS.get(uid); if (sl) { p.s = sl; p.sAt = performance.now(); } }
}
// Our full-rate state in cells/{cell}/p/{uid}: the whole array when we arrive in a cell, then just what changed.
export function writeFast(cell, data, whole) {
  if (!net.cells || !net.online || !roomRef || !net.connected) return;
  const r = cref(cell + '/p/' + net.uid); arm(r);
  (whole ? M.set(r.ref, data) : M.update(r.ref, data)).catch(cellsFailed('state'));
}
export function dropFast(cell) { if (net.online && roomRef && net.cells) M.remove(M.child(roomRef, 'cells/' + cell + '/p/' + net.uid)).catch(() => {}); }
// A car's motion in cells/{cell}/v/{vid} (written by whoever drives or simulates it)
export function writeVehFast(cell, id, data, whole) {
  if (!net.cells || !net.online || !roomRef || !net.connected) return;
  const r = cref(cell + '/v/' + id); arm(r);
  vSkipAt = performance.now(); if (id !== vSkip) setVSkip(id);
  (whole ? M.set(r.ref, data) : M.update(r.ref, data)).catch(cellsFailed('car'));
}
// Two players pressing E on one free car (review NET-12): the driver seat is claimed on the server first. Resolves
// 'ok' (ours), 'lost' (someone else's), or 'skip' (offline, no record, refused: carry on the old way, the later record wins).
export async function claimSeat(id) {
  if (!net.online || !roomRef || !net.connected || !id) return 'skip';
  try {
    const r = await M.runTransaction(M.child(roomRef, 'vehicles/' + id + '/d'), (cur) => (!cur || cur === net.uid || !net.players[cur] ? net.uid : undefined));
    return r.committed ? 'ok' : 'lost';
  } catch { return 'skip'; }
}
// we didn't get in after all: give the seat back if the record still names us
export function unclaimSeat(id) {
  if (!net.online || !roomRef || !id) return;
  M.runTransaction(M.child(roomRef, 'vehicles/' + id + '/d'), (cur) => (cur === net.uid ? '' : undefined)).catch(() => {});
}
// someone else drives that car now (carjacked us, or won the race for it): listen to its motion again at once, not after
// the minute the skip would otherwise wait (review NET-02)
export function releaseVeh(id) { if (id && id === vSkip) setVSkip(null); }
export function dropVehFast(cell, id) { if (id === vSkip) vDropAt = performance.now(); if (net.online && roomRef && net.cells) M.remove(M.child(roomRef, 'cells/' + cell + '/v/' + id)).catch(() => {}); }
// The people and traffic we simulate for our group, in cells/{cell}/a/{uid} (ambnet.js): one multi-path update per tick
export function writeAmb(cell, upd) {
  if (!net.cells || !net.online || !roomRef || !net.connected) return;
  const r = cref(cell + '/a/' + net.uid); arm(r);
  M.update(r.ref, upd).catch(cellsFailed('people'));
}
export function dropAmb(cell) { if (net.online && roomRef && net.cells) M.remove(M.child(roomRef, 'cells/' + cell + '/a/' + net.uid)).catch(() => {}); }

// ---------- admin ----------
// The code is checked by the database rules only: adminKeys/{uid} holds your guess, and admins/{uid} = true is
// accepted only when it equals secret/adminCode (which no client can read). Same anonymous uid = admin after a reload.
export const isAdmin = () => net.admins[net.uid] === true;
const denied = (e) => /permission/i.test((e && (e.code || e.message)) || '');
export async function tryAdminCode(code) {
  if (!net.online) return false;
  try {
    // one guess every 30 s per account (rl/{uid}/ak, review SEC-05); the older rules take the plain write
    const key = String(code).slice(0, 64);
    try { await M.update(M.ref(db), { ['adminKeys/' + net.uid]: key, [`rl/${net.uid}/ak`]: { t: M.serverTimestamp(), i: 'a' } }); }
    catch (e) { if (!denied(e)) throw e; await M.set(M.ref(db, 'adminKeys/' + net.uid), key); }
    await M.set(M.ref(db, 'admins/' + net.uid), true);
    net.admins = { ...net.admins, [net.uid]: true }; // don't wait for the listener
    return true;
  } catch (e) { if (denied(e)) return false; throw e; }
}
export async function adminLogout() {
  if (!net.online) return;
  await M.remove(M.ref(db, 'admins/' + net.uid));
  await M.remove(M.ref(db, 'adminKeys/' + net.uid)).catch(() => {});
  const a = { ...net.admins }; delete a[net.uid]; net.admins = a;
}
// admins may delete any chat message (rules): one multi-path update, each child checked on its own
export async function clearChat() {
  if (!net.online || !roomRef) return 0;
  const chat = M.child(roomRef, 'chat'), all = await M.get(chat), del = {};
  all.forEach((c) => { del[c.key] = null; });
  if (Object.keys(del).length) await M.update(chat, del);
  return Object.keys(del).length;
}

// The police are run per group: playing players chained together within ~1.2 km share one host (the one who
// started first); a player far from everyone else hosts their own cops. In the menu you see the global earliest.
const LINK = 1200, UNLINK = 1600; // hysteresis so a group doesn't flap (and drop its cops) right at the edge
let linked = new Set();
net.group = linked;
const wasAway = new Set(), backAt = {}, BACK_HOLD = 3200;
// notMe: who would host if we weren't here (a player back from another tab mirrors them for a moment first)
export function hostUid(notMe = false) {
  const play = [];
  for (const uid in net.players) { const p = net.players[uid]; if (p && Array.isArray(p.s)) play.push(uid); }
  const mine = net.players[net.uid], group = new Set();
  if (mine && Array.isArray(mine.s)) {
    group.add(net.uid);
    for (const a of group) { // grows while iterating: a flood fill over the chain of nearby players
      const sa = net.players[a].s;
      for (const b of play) {
        if (group.has(b)) continue;
        const sb = net.players[b].s, d = Math.hypot(sa[0] - sb[0], sa[2] - sb[2]);
        if (d < (linked.has(b) ? UNLINK : LINK)) group.add(b);
      }
    }
  } else for (const uid of play) group.add(uid);
  linked = net.group = group;
  // a player who has tabbed out (s[23] = 1) stays in the group but doesn't host: their game isn't running the cops.
  // Nor for BACK_HOLD ms after they come back: they mirror the stand-in host for a moment first (hostHold in main.js).
  // Before 2026-12-07 the stand-in handed over at once and cleared its cops, so both sides watched a record nobody was
  // writing: the stand-in showed the returning player's stale one from before they left (old cruisers popping back in)
  // and the returning player mirrored nothing, threw every unit away and sent out a whole fresh set.
  const now = Date.now();
  for (const uid of group) { const a = net.players[uid].s[23] === 1; if (a) wasAway.add(uid); else if (wasAway.delete(uid)) backAt[uid] = now; }
  let best = null, bj = Infinity;
  for (const uid of group) {
    const p = net.players[uid];
    if (uid !== net.uid && (p.s[23] === 1 || now - (backAt[uid] || -1e9) < BACK_HOLD) && group.size > 1) continue;
    if (notMe && uid === net.uid) continue;
    const j = typeof p.j === 'number' ? p.j : Infinity;
    if (j < bj || (j === bj && (best === null || uid < best))) { bj = j; best = uid; }
  }
  return best || net.uid;
}

// ---------- profile ----------
const PKEY = skey('tat-profile'); // (story mode: its own save, tat-story-profile)
// (the browser's copy belongs to one uid: after signing in to another account, or out to a new guest, it isn't used.
// A copy from before accounts has no owner and is kept by whoever loads first: the same anonymous guest as before.)
const localProfile = () => {
  try { const o = localStorage.getItem(PKEY + '-uid'); return o && net.online && o !== net.uid ? null : JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch { return null; }
};
// the newer of the server copy and this browser's copy (you may have played offline since)
// Save format / reset counter: saves with a lower v are ignored, so raising it wipes everyone's progress
// (the browser copy too, which would otherwise be uploaded again). 2 = the fresh start of 2026-12-01.
export const SAVE_V = 2;
const current = (p) => (p && (p.v || 0) >= SAVE_V ? p : null);
// Server unreachable (2026-12-18: the free plan ran over its limit and the database was switched off): if the server copy
// can't be read, this session saves to the browser only (srvOk false), so a blank start on a new device can't overwrite
// the real save once the database is back. A browser copy made that way (no copy here before: '-blank') loses to the
// server's copy next time; a real browser copy played on through the outage is newer and wins as usual.
let srvOk = true;
const BLANK = PKEY + '-blank';
// OUT: this browser's copy holds progress the server never got (a session that ran with the server unreachable, or a
// server save that failed). Only then may a newer browser copy win over a readable server copy; otherwise the server's
// copy is the save and the browser's only fills in fields it lacks (review ECO-09: editing the browser copy with a newer
// time and reloading used to upload whatever it held).
const OUT = PKEY + '-out';
const markOut = () => { try { localStorage.setItem(OUT, '1'); } catch { /* private mode */ } };
export const profileServerOk = () => srvOk;
export async function loadProfile() {
  const loc = current(localProfile());
  if (!net.online) return loc;
  try {
    const s = await Promise.race([M.get(M.ref(db, 'profiles/' + net.uid)), new Promise((_, no) => setTimeout(() => no(new Error('profile load timed out')), 12000))]);
    const srv = current(s.val());
    let blank = false; try { blank = localStorage.getItem(BLANK) === net.uid; localStorage.removeItem(BLANK); } catch { /* private mode */ }
    srvOk = true;
    let out = false; try { out = localStorage.getItem(OUT) === '1'; localStorage.removeItem(OUT); } catch { /* private mode */ }
    if (blank && srv) return srv;
    return pickProfile(srv, loc, out);
  } catch (e) {
    console.warn('profile load failed: saving to this browser only this session', e);
    srvOk = false;
    if (!loc) try { localStorage.setItem(BLANK, net.uid); } catch { /* private mode */ }
    return loc;
  }
}
// Saves with fields newer than the published rules. profiles/$uid is validated strictly ($other: false), so until Dain
// publishes the rules that allow a new key, a save holding it would be refused WHOLE and nothing (cash included) would
// save. So: a refused save is sent again without these (and the garage trimmed to what the old rules allow), and the rest
// of the session saves that way. The browser's copy always keeps everything, and loading takes these keys from it when
// the server's copy has none (or the whole browser copy when it is that same save).
export const NEWER_KEYS = ['bank', 'inv', 'prop', 'biz', 'drg', 'wo', 'fur'];
// the 0.9.00 fields (weapons you bought, furniture) and the longer ammo list (27 weapons: 54 numbers, the older rules allow
// 40): a refused save first goes without just these, before anything older is softened or dropped
export const V09_KEYS = ['wo', 'fur'];
let v09 = false; // true: the rules refused the 0.9.00 fields this session
// short positions (inv.s, 2026-12-17): the first thing a refused save goes without (the browser's copy keeps them)
let noShorts = false;
// the cash log (cl, 2026-12-17): dropped from a refused save before anything else (the browser's copy keeps it)
let noCl = false, noSc = false, noChp = false;
// gun store parts (gm, 2026-12-19): dropped from a save the rules refuse (the browser's copy keeps them)
let noGm = false;
// the second gun-parts number (gm2, 2026-12-21: barrels, stocks, scopes, ammo, liveries): dropped first from a refused save
let noGm2 = false;
// the goals ladder (gl, 2026-12-20, src/ladder.js): dropped from a save the rules refuse (the browser's copy keeps it)
let noGl = false;
// the sportsbook's bets (sb, 2026-12-21, src/book.js): same, dropped from a refused save (the browser's copy keeps them)
let noSb = false;
// casino luck (lk, 2026-12-20, src/luck.js): dropped from a save the rules refuse (the browser's copy keeps it)
let noLk = false;
// scratch-off tickets (sct, 2026-12-22, src/scratch.js): same, dropped first from a refused save (the browser's copy keeps them)
let noSct = false;
// lifetime stats (ls, 2026-12-21, src/stats.js, the menu Profile): same, dropped from a refused save (the browser's copy keeps them)
let noLs = false;
// the street-car flag on garage cars (sc, 2026-12-18): dropped from a save the rules refuse
const hasSc = (p) => !!(p.gar && p.gar.cars && Object.values(p.gar.cars).some((c) => c && c.sc));
function oldSc(p) {
  if (!hasSc(p)) return p;
  const strip = (c) => { if (!c || !c.sc) return c; const { sc, ...r } = c; return r; };
  const cars = Array.isArray(p.gar.cars) ? p.gar.cars.map(strip) : Object.fromEntries(Object.entries(p.gar.cars).map(([k, c]) => [k, strip(c)]));
  return { ...p, gar: { ...p.gar, cars } };
}
export function oldShorts(p) { if (!p.inv || !p.inv.s) return p; const { s, ...inv } = p.inv; return { ...p, inv }; }
// BargeX leverage, bonds and the dividend stamp (inv.l / inv.b / inv.dv, 2026-12-19): dropped from a save the rules refuse
// (before the shorts; the browser's copy keeps them)
let noInv2 = false;
const hasInv2 = (p) => !!(p.inv && (p.inv.l || p.inv.b || p.inv.dv !== undefined));
export function oldInv2(p) { if (!hasInv2(p)) return p; const { l, b, dv, ...inv } = p.inv; return { ...p, inv }; }
export function oldV09(p) { const o = { ...p }; for (const k of V09_KEYS) delete o[k]; if (Array.isArray(o.ammo) && o.ammo.length > 40) o.ammo = o.ammo.slice(0, 40); return o; }
let lean = false; // true: the rules refused a full save this session
const GAR_MOD = ['engine', 'brakes', 'suspension', 'turbo', 'armor', 'bp', 'nitro', 'tint', 'neon', 'horn', 'plate', 'paint', 'rims'];
// the garage as the 2026-12-01 rules allow it: up to 12 cars of { ti, color, name, mods } (new fields dropped)
function oldGar(g) {
  if (!g || typeof g !== 'object') return g;
  const cars = (Array.isArray(g.cars) ? g.cars : []).slice(0, 12).map((c) => {
    const o = {}; for (const k of ['ti', 'color', 'name']) if (c[k] !== undefined) o[k] = c[k];
    if (c.mods && typeof c.mods === 'object') { o.mods = {}; for (const k of GAR_MOD) if (c.mods[k] !== undefined) o.mods[k] = c.mods[k]; }
    return o;
  });
  const out = { cars };
  if (Number.isFinite(g.sel) && g.sel >= 0 && g.sel < cars.length) out.sel = g.sel;
  return out;
}
export function leanProfile(p) {
  const o = oldV09(p);
  for (const k of NEWER_KEYS) delete o[k];
  if (o.gar) o.gar = oldGar(o.gar);
  return o;
}
// server copy vs this browser's copy: the newer wins; the same save (same t) -> the browser's, which is never trimmed;
// a newer server copy saved lean -> the newer keys it lacks from the browser's
// trustLoc false (the usual case): the server's copy wins, whatever time the browser's copy carries.
export function pickProfile(srv, loc, trustLoc = true) {
  if (!srv) return loc;
  if (!loc) return srv;
  if (trustLoc && (loc.t || 0) >= (srv.t || 0)) return loc;
  const out = { ...srv };
  for (const k of NEWER_KEYS) if (out[k] === undefined && loc[k] !== undefined) out[k] = loc[k];
  if (out.cl === undefined && loc.cl !== undefined) out.cl = loc.cl;
  if (out.gm === undefined && loc.gm !== undefined) out.gm = loc.gm;
  if (out.ls === undefined && loc.ls !== undefined) out.ls = loc.ls; // (a server copy saved without lifetime stats)
  if (out.sct === undefined && loc.sct !== undefined) out.sct = loc.sct; // (a server copy saved without the scratch-off tickets)
  if (out.gm2 === undefined && loc.gm2 !== undefined) out.gm2 = loc.gm2; // (a server copy saved without the newer gun parts)
  if (out.lk === undefined && loc.lk !== undefined) out.lk = loc.lk; // (a server copy saved without casino luck)
  if (out.sb === undefined && loc.sb !== undefined) out.sb = loc.sb; // (a server copy saved without the sportsbook's bets)
  if (out.gl === undefined && loc.gl !== undefined) out.gl = loc.gl; // (a server copy saved without the goals ladder) // (a server copy saved without the gun store parts)
  if (out.inv && !out.inv.s && loc.inv && loc.inv.s) out.inv = { ...out.inv, s: loc.inv.s }; // (a server copy saved without shorts)
  // (a server copy saved without leverage / bonds: it has no dividend stamp, which the game always writes along with them)
  if (out.inv && loc.inv && out.inv.dv === undefined && loc.inv.dv !== undefined) { const { l, b, dv } = loc.inv; out.inv = { ...out.inv, dv, ...(l ? { l } : {}), ...(b ? { b } : {}) }; }
  return out;
}
// put(path, value) -> Promise: the database write (a parameter so it can be tested without Firebase)
// The 2026-12-09 fields (an overdrawn bank, who destroyed a car, car decals) on rules from before them: a refused save
// is first tried with just those softened (the bank at 0, the names and decals dropped; the browser's copy keeps them),
// and only then goes lean.
let soft = false;
export function softProfile(p) {
  const o = { ...p };
  if (o.bank && o.bank.b < 0) o.bank = { ...o.bank, b: 0 };
  if (o.gar && Array.isArray(o.gar.cars)) o.gar = { ...o.gar, cars: o.gar.cars.map((c) => {
    if (!c) return c;
    const { by, bn, ...r } = c;
    if (r.mods && r.mods.dec !== undefined) { const { dec, ...mods } = r.mods; r.mods = mods; }
    return r;
  }) };
  return o;
}
export function writeProfile(p, put) {
  if (lean) { const q = { ...p }; delete q.cl; delete q.gl; delete q.lk; delete q.sb; delete q.ls; delete q.gm2; delete q.sct; return put(leanProfile(q)).catch((e) => console.warn('profile save failed', e)); }
  if (noCl && p.cl) { p = { ...p }; delete p.cl; }
  if (noSc) p = oldSc(p);
  if (noChp && p.chp !== undefined) { p = { ...p }; delete p.chp; } // (the browser copy keeps the chips)
  if (noInv2) p = oldInv2(p);
  if ((noGm || noGm2) && p.gm2 !== undefined) { p = { ...p }; delete p.gm2; }
  if (noGm && p.gm !== undefined) { p = { ...p }; delete p.gm; }
  if (noGl && p.gl !== undefined) { p = { ...p }; delete p.gl; }
  if (noSb && p.sb !== undefined) { p = { ...p }; delete p.sb; }
  if (noLk && p.lk !== undefined) { p = { ...p }; delete p.lk; }
  if (noSct && p.sct !== undefined) { p = { ...p }; delete p.sct; }
  if (noLs && p.ls !== undefined) { p = { ...p }; delete p.ls; }
  if (noShorts) p = oldShorts(p);
  if (v09) p = oldV09(p);
  if (soft) p = softProfile(p);
  return put(p).catch((e) => {
    if (!denied(e)) { console.warn('profile save failed', e); return; }
    if (!noSct && p.sct !== undefined) { noSct = true; console.warn('profile save refused: trying without the scratch-off tickets (rules not published yet)'); return writeProfile(p, put); }
    if (!noLs && p.ls !== undefined) { noLs = true; console.warn('profile save refused: trying without the lifetime stats (rules not published yet)'); return writeProfile(p, put); }
    if (!noGm2 && p.gm2 !== undefined) { noGm2 = true; console.warn('profile save refused: trying without the newer gun parts (rules not published yet)'); return writeProfile(p, put); }
    if (!noLk && p.lk !== undefined) { noLk = true; console.warn('profile save refused: trying without casino luck (rules not published yet)'); return writeProfile(p, put); }
    if (!noSb && p.sb !== undefined) { noSb = true; console.warn('profile save refused: trying without the sportsbook bets (rules not published yet)'); return writeProfile(p, put); }
    if (!noGl && p.gl !== undefined) { noGl = true; console.warn('profile save refused: trying without the goals ladder (rules not published yet)'); return writeProfile(p, put); }
    if (!noGm && p.gm !== undefined) { noGm = true; console.warn('profile save refused: trying without the gun store parts (rules not published yet)'); return writeProfile(p, put); }
    if (!noChp && p.chp !== undefined) { noChp = true; console.warn('profile save refused: trying without casino chips (rules not published yet)'); return writeProfile(p, put); }
    if (!noSc && hasSc(p)) { noSc = true; console.warn('profile save refused: trying without the street-car flags (rules not published yet)'); return writeProfile(p, put); }
    if (!noCl && p.cl) { noCl = true; console.warn('profile save refused: trying without the cash log (rules not published yet)'); return writeProfile(p, put); }
    if (!noInv2 && hasInv2(p)) { noInv2 = true; console.warn('profile save refused: trying without leveraged positions / bonds (rules not published yet)'); return writeProfile(p, put); }
    if (!noShorts && p.inv && p.inv.s) { noShorts = true; console.warn('profile save refused: trying without short positions (rules not published yet)'); return writeProfile(p, put); }
    if (!v09) { v09 = true; console.warn('profile save refused: trying without the 0.9.00 fields (rules not published yet)'); return writeProfile(p, put); }
    if (!soft) { soft = true; console.warn('profile save refused: trying without an overdrawn bank / car destroyers / decals (rules not published yet)'); return writeProfile(p, put); }
    lean = true; console.warn('profile save refused (database rules not published for the newer fields): saving without them');
    return put(leanProfile(p)).catch((e2) => console.warn('profile save failed', e2));
  });
}
export function saveProfile(p) {
  try { localStorage.setItem(PKEY, JSON.stringify(p)); if (net.online) localStorage.setItem(PKEY + '-uid', net.uid); } catch { /* private mode */ }
  // OUT is set before each server write and cleared once the latest one is in, so a page that closes before its last
  // save reached the server still has that progress taken from the browser next time
  if (sessionLost) return; // (another game on this account has the save now)
  markOut();
  if (net.online && srvOk) {
    const id = ++saveSeq;
    if (!saveTry || saveOk >= saveTry) saveTry = Date.now();
    writeProfile(p, (v) => M.set(M.ref(db, 'profiles/' + net.uid), v).then(() => { saveOk = Date.now(); if (id === saveSeq) try { localStorage.removeItem(OUT); } catch { /* private mode */ } }));
  }
}
let saveSeq = 0, saveTry = 0, saveOk = 0;
// seconds the oldest server save still waiting for its answer has waited (0 = all in; Infinity = saving to this browser
// only for the session, the server copy couldn't be read): the HUD's "not saving" icon (main.js)
export function saveLag() {
  if (!net.online || sessionLost) return 0;
  if (!srvOk) return Infinity;
  return saveTry && saveTry > saveOk ? (Date.now() - saveTry) / 1000 : 0;
}

// ---------- accounts: an account name + password. Under the hood it's Firebase email/password sign-in with a made-up
// address (name@players.tim-arnett-town.local); no email is ever asked for or shown. usernames/{name} -> uid reserves
// a name (case-insensitive); accountPw/{uid} keeps the password where only admins can read it, so they can tell a
// player who forgot. A guest who makes an account keeps the same uid, so their progress comes along.
const DOMAIN = '@players.tim-arnett-town.local';
// ---------- bans and kicks (Dain, 2026-12-17: "ban or kick accounts") ----------
// bans/{uid} = { u: until (server ms; PERMA for good), r: reason, n: their name, b: the admin's uid, t: now }. Only
// admins write it (rules); the player reads their own. A kick is a 2-minute ban, so it holds on a modified client too.
// A guest who clears their browser gets a new uid: an account (name + password) keeps its uid, so bans stick to it.
export const PERMA = 9e15;
export function banText(b) {
  const left = b.u - (Date.now() + net.offset), why = b.r ? ' (' + String(b.r).slice(0, 120) + ')' : '';
  if (b.u >= PERMA) return 'This account is banned from online play' + why + '. Solo play still works.';
  const m = Math.ceil(left / 60000), t = m < 90 ? m + ' minute' + (m === 1 ? '' : 's') : m < 2880 ? Math.round(m / 60) + ' hours' : Math.round(m / 1440) + ' days';
  return 'Banned from online play for ' + t + why + '. Solo play still works.';
}
export async function banUser(uid, mins, reason, name) {
  await M.set(M.ref(db, 'bans/' + uid), { u: mins ? Math.round(Date.now() + net.offset + mins * 60000) : PERMA, r: String(reason || '').slice(0, 120), n: String(name || '').slice(0, 24), b: net.uid, t: M.serverTimestamp() });
  M.remove(M.ref(db, 'rooms/' + ROOM + '/players/' + uid)).catch(() => {}); // off the list for everyone at once
}
export const unbanUser = (uid) => M.remove(M.ref(db, 'bans/' + uid));
export async function listBans() {
  const all = (await M.get(M.ref(db, 'bans'))).val() || {}, now = Date.now() + net.offset;
  return Object.entries(all).filter(([, b]) => b && b.u > now).map(([uid, b]) => ({ uid, ...b }));
}
// an admin reads someone's last save (console balance; the rules let admins read profiles)
export async function readProfile(uid) { return (await M.get(M.ref(db, 'profiles/' + uid))).val(); }
// an admin's rich list (console baltop): the top saves by cash, by bank and by chips (indexed, so only those come down),
// merged and ranked by the three together; admins left out
export async function richest(n = 10) {
  const k = Math.min(100, n + 10 + Object.keys(net.admins || {}).length), got = new Map();
  for (const f of ['cash', 'bank/b', 'chp']) {
    const s = await M.get(M.query(M.ref(db, 'profiles'), M.orderByChild(f), M.limitToLast(k)));
    s.forEach((c) => { got.set(c.key, c.val()); });
  }
  const rows = [];
  for (const [uid, p] of got) {
    if (!p || net.admins?.[uid] === true) continue;
    const cash = +p.cash || 0, bank = +p.bank?.b || 0, chips = +p.chp || 0;
    rows.push({ uid, n: String(p.n || '?'), cash, bank, chips, total: cash + bank + chips, t: p.t, pt: +p.ls?.pt || 0, log: [...Object.values(p.bank?.tx || {}), ...Object.values(p.cl || {})] });
  }
  return rows.sort((a, b) => b.total - a.total).slice(0, n);
}
export async function uidOfAccount(name) { const id = await M.get(M.ref(db, 'usernames/' + nameKey(name))); return id.exists() ? id.val() : null; }
export const nameKey = (n) => String(n || '').trim().toLowerCase();
export const validAccountName = (n) => /^[a-z0-9_]{3,16}$/.test(nameKey(n));
const mail = (n) => nameKey(n) + DOMAIN;
const fail = (code) => Object.assign(new Error(code), { code });
// { guest, name }: who this browser is signed in as
// when this account was made (ms; 0 for a guest or offline): the menu Profile's "since"
export function accountSince() { const u = au && au.currentUser; if (!u || u.isAnonymous) return 0; const t = Date.parse(u.metadata?.creationTime || ''); return Number.isFinite(t) ? t : 0; }
export function account() {
  const u = au && au.currentUser;
  if (!u || u.isAnonymous || !u.email) return { guest: true, name: '' };
  return { guest: false, name: (u.displayName || u.email.replace(DOMAIN, '')).slice(0, 16) };
}
const needOnline = () => { if (!net.online || !au || !au.currentUser) throw fail('offline'); };
const savePw = (name, pw) => M.set(M.ref(db, 'accountPw/' + net.uid), { n: name, p: pw, t: M.serverTimestamp() }).catch(quiet('account save'));
export async function nameTaken(name) {
  needOnline();
  return (await M.get(M.ref(db, 'usernames/' + nameKey(name)))).exists();
}
// create: this guest becomes the account (same uid, same progress)
export async function createAccount(name, pw) {
  needOnline();
  name = String(name).trim();
  if (!validAccountName(name)) throw fail('bad-name');
  const u = au.currentUser;
  if (!u.isAnonymous) throw fail('signed-in');
  if (await nameTaken(name)) throw fail('auth/email-already-in-use');
  await A.linkWithCredential(u, A.EmailAuthProvider.credential(mail(name), pw));
  await A.updateProfile(au.currentUser, { displayName: name }).catch(() => {}); // (keeps the name's capitals for the menu)
  // (the 2026-12-20 rules only let a real account reserve a name: get a fresh token that says so, and try a few times
  // while the database catches up with it)
  await au.currentUser.getIdToken(true).catch(() => {});
  for (let i = 0; i < 5; i++) {
    try { await stamped('usernames/' + nameKey(name), net.uid, 'un', nameKey(name)); break; }
    catch (e) { if (i === 4 || !PERM(e)) { quiet('name reserve')(e); break; } await new Promise((r) => setTimeout(r, 1500 + i * 1000)); }
  }
  await savePw(name, pw);
}
// Are accounts switched on (the Email/Password provider)? Playing needs an account when they are; a failed sign-in to a
// made-up name tells us without changing who's signed in (once a session). Offline or unsure: yes, unless it says off.
let accOn = null;
export async function accountsOn() {
  if (accOn !== null) return accOn;
  try { const s = sessionStorage.getItem('tat-acc-on'); if (s) return (accOn = s === '1'); } catch { /* private mode */ }
  if (!net.online || !au) return true;
  try { await A.signInWithEmailAndPassword(au, mail('zz_probe_' + Math.random().toString(36).slice(2, 9)), 'x' + Math.random()); accOn = true; }
  catch (e) { if (e && e.code === 'auth/network-request-failed') return true; accOn = !(e && (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation')); }
  try { sessionStorage.setItem('tat-acc-on', accOn ? '1' : '0'); } catch { /* ignore */ }
  return accOn;
}
// sign in to an account from any browser (the caller reloads the page into it)
export async function signInAccount(name, pw) {
  needOnline();
  if (!validAccountName(name)) throw fail('auth/invalid-credential');
  await A.signInWithEmailAndPassword(au, mail(name), pw);
}
export async function changePassword(oldPw, pw) {
  needOnline();
  const u = au.currentUser, a = account();
  if (a.guest) throw fail('guest');
  await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, oldPw));
  await A.updatePassword(u, pw);
  await savePw(a.name, pw);
}
// back to a brand new guest (the caller reloads the page)
export async function signOutAccount() { if (au) await A.signOut(au); }
// admins only (the rules refuse everyone else): one player's stored password ({ n, p, t }, or { missing }), or all of them
export async function lookupPassword(name) {
  const id = await M.get(M.ref(db, 'usernames/' + nameKey(name)));
  if (!id.exists()) return { missing: 'name' };
  const s = await M.get(M.ref(db, 'accountPw/' + id.val()));
  return s.exists() ? s.val() : { missing: 'pw' };
}
// ---------- shared decal pictures (decals.js) ----------
// decalImg/{id} = { u: the uploader's uid, d: a small data: URL (at most 40000 characters), t }: written once by the
// uploader, read one by one by anyone signed in, deleted by the uploader or an admin (the rules). Vehicle records only
// ever carry the 6-character id (dc in writeVeh); each browser fetches a picture once and keeps it (decals.js).
// getDecalImg: the data URL, null when there's none (or the rules refuse: not published yet), undefined while offline.
export async function getDecalImg(id) {
  if (!net.online || !db) return undefined;
  try { const d = (await M.get(M.ref(db, 'decalImg/' + id + '/d'))).val(); return typeof d === 'string' ? d : null; } catch (e) { quiet('decal picture read')(e); return null; }
}
// who uploaded it: a uid, '' when nobody has (or the rules refuse the read), undefined while offline
export async function decalImgOwner(id) {
  if (!net.online || !db || !net.connected) return undefined;
  try { const u = (await M.get(M.ref(db, 'decalImg/' + id + '/u'))).val(); return typeof u === 'string' ? u : ''; } catch { return ''; }
}
// true once it's up; false when refused (rules not published, too big); undefined while offline
let decalGate = Promise.resolve(), decalAt = 0;
export async function putDecalImg(id, d) {
  if (!net.online || !db || !net.connected) return undefined;
  // (one picture every 1.5 s at most: a car with several new pictures puts them up one after another)
  const go = decalGate.then(() => new Promise((r) => setTimeout(r, Math.max(0, decalAt + 1600 - Date.now()))));
  decalGate = go.catch(() => {});
  await go; decalAt = Date.now();
  try { await stamped('decalImg/' + id, { u: net.uid, d, t: M.serverTimestamp() }, 'dec', id); return true; } catch (e) { quiet('decal picture upload')(e); return false; }
}
export async function delDecalImg(id) { if (!net.online || !db) return false; await M.remove(M.ref(db, 'decalImg/' + id)); return true; }
// admins: the pictures one player uploaded ([{ id, t, kb }]). A query can't leave the pictures themselves out, so this
// downloads that one player's pictures (never the whole list).
export async function listDecalImgs(uid) {
  const s = await M.get(M.query(M.ref(db, 'decalImg'), M.orderByChild('u'), M.equalTo(uid))), out = [];
  s.forEach((c) => { out.push({ id: c.key, t: c.child('t').val(), kb: Math.round(String(c.child('d').val() || '').length / 1024) }); });
  return out;
}
export async function listPasswords() {
  const s = await M.get(M.ref(db, 'accountPw')), out = [];
  s.forEach((c) => { const v = c.val(); if (v) out.push(v); });
  return out.sort((a, b) => String(a.n).localeCompare(String(b.n)));
}
// ---------- bug reports (Settings → Report a bug) ----------
// reports/{pushId} = { u, n: name, m: what happened (3-1000 chars), v: game version, w: where (town or "Menu"),
// x, z (map spot, when playing), t }: anyone signed in can add one, only admins read or delete them (console: reports).
// true = sent, false = refused (rules not published / too long), undefined = offline
export async function sendReport(r) {
  if (!net.online || !db || !net.connected) return undefined;
  const id = M.push(M.ref(db, 'reports')).key;
  try { await stamped('reports/' + id, { ...r, u: net.uid, t: M.serverTimestamp() }, 'rep', id); return true; } catch (e) { quiet('bug report')(e); return false; }
}
export async function listReports(n = 20) {
  const s = await M.get(M.query(M.ref(db, 'reports'), M.limitToLast(n))), out = [];
  s.forEach((c) => { const v = c.val(); if (v) out.push({ id: c.key, ...v }); });
  return out.reverse();
}
export async function delReport(id) { await M.remove(M.ref(db, 'reports/' + id)); }
// ---------- errors in players' games (faults.js) ----------
// faults/{id} = { b: build, m: message, s: where, n: how many games hit it, t: last time, u: the last one's uid }; admins read
export async function sendFault(id, r) {
  if (!net.online || !db || !net.connected) return false;
  const old = 'faults/' + id, f = { n: M.increment(1), t: M.serverTimestamp(), u: net.uid };
  const rl = { [`rl/${net.uid}/fl`]: { t: M.serverTimestamp(), i: id } };
  // (nobody but admins can read the list, so it's "one more of these" first and a new entry if there's none yet)
  try { await M.update(M.ref(db), { [old + '/n']: f.n, [old + '/t']: f.t, [old + '/u']: f.u, ...rl }); return true; } catch { /* a new kind */ }
  try { await M.update(M.ref(db), { [old]: { ...r, n: 1, t: f.t, u: f.u }, ...rl }); return true; } catch { return false; }
}
export async function listFaults() { return (await M.get(M.ref(db, 'faults'))).val() || {}; }
// the admin console's radar: who sent what to other players today, and the room's busiest writers right now
export async function radarData() {
  const at = async (p) => { try { return (await M.get(M.ref(db, p))).val() || {}; } catch { return {}; } }, R = 'rooms/WORLD/';
  const [sent, vehicles, events, chat, cells] = await Promise.all(['sent', R + 'vehicles', R + 'events', R + 'chat', R + 'cells'].map(at));
  return { sent, vehicles, events, chat, cells };
}
export async function delFaults(ids) { await M.update(M.ref(db), Object.fromEntries(ids.map((i) => ['faults/' + i, null]))); }
// ---------- rate stamps (database.rules.json rl/{uid}/{k} = { t: server time, i: the record's id }) ----------
// Texts (dm), bug reports (rep), decal pictures (dec), account names (un) and car listings (mkt) each have to be written
// in one update with a fresh stamp naming that record, and a stamp can't be renewed before its wait is over (1 s, 20 s,
// 1.5 s, 20 s, 5 s). rulesV2: those rules (2026-12-15) are published, found by writing the probe stamp rl/{uid}/on;
// null = not known yet. Until they're published everything is written the old way.
export let rulesV2 = null;
let probeAt = -1e9, probing = null;
const PERM = (e) => /permission/i.test(String(e?.code || e?.message || e));
export function probeRules() {
  if (rulesV2 === true || !net.online || !db || !net.uid || !net.connected) return Promise.resolve(rulesV2);
  if (probing) return probing;
  if (rulesV2 === false && Date.now() - probeAt < 600000) return Promise.resolve(false); // (asked again every 10 min: published meanwhile?)
  probeAt = Date.now();
  const w = M.set(M.ref(db, `rl/${net.uid}/on`), { t: M.serverTimestamp(), i: 'on' }).then(() => (rulesV2 = true), (e) => { if (PERM(e)) rulesV2 = false; return rulesV2; });
  probing = Promise.race([w, new Promise((r) => setTimeout(() => r(rulesV2), 8000))]).finally(() => { probing = null; });
  return probing;
}
// write val at the root path p with its stamp (kind k, record id i) in one update. Old rules: a plain set.
export async function stamped(p, val, k, i) {
  if ((await probeRules()) === false) return M.set(M.ref(db, p), val);
  try { return await M.update(M.ref(db), { [p]: val, [`rl/${net.uid}/${k}`]: { t: M.serverTimestamp(), i: String(i) } }); }
  catch (e) { if (rulesV2 !== true && PERM(e)) { rulesV2 = false; return M.set(M.ref(db, p), val); } throw e; }
}
// the player car market (carmkt.js) talks to the database itself: { M: the database module, db }, null while offline.
// (Its listings, rooms/WORLD/carmkt, are deliberately left out of dailyRefresh's wipe: they last 3 days.)
export const fbDb = () => (net.online && db && M ? { M, db } : null);

// ---------- story mode's save on your account (Dain, 2026-12-13) ----------
// Story mode never joins the shared world, but its progress follows the account: everything it keeps in this browser
// (the tat-story-* keys: missions done, story money and garage, the rage meter...) goes up as one copy to
// storySaves/{uid} = { v, t, d (JSON of those keys) }. boot.js pulls it before the game's modules read their saves; the
// newer copy wins (this browser's own copy is stamped in tat-story-cloud). Signed in as whoever this browser is (an
// account, or the guest, whose progress comes along when they make one). Nothing here touches rooms/.
const SC_META = 'tat-storycloud'; // { t, uid, up }: the local copy's time, whose it is, what was last uploaded (hash)
// Story progress wipe: raising STORY_V makes every older story save be ignored, the account copy (v below it) and this
// browser's tat-story-* keys (cleared once, marked in tat-storyv). 2 = Dain's fresh start, 2026-12-15.
const STORY_V = 2, SV_KEY = 'tat-storyv';
function storyWipe() {
  try {
    if ((+localStorage.getItem(SV_KEY) || 1) >= STORY_V) return;
    const gone = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('tat-story-') || k.startsWith('tat-storybak-') || k === SC_META)) gone.push(k); }
    for (const k of gone) localStorage.removeItem(k);
    localStorage.setItem(SV_KEY, String(STORY_V));
  } catch { /* private mode */ }
}
let scDb = null, scUid = null, scGuest = false;
// story mode signed in as a guest (no account): boot.js sends the tab back to the online menu to make one (Dain 2026-12-21)
export const storyGuest = () => scGuest;
const scKeys = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('tat-story-')) o[k] = localStorage.getItem(k); } } catch { /* private mode */ } return o; };
const scMeta = () => { try { return JSON.parse(localStorage.getItem(SC_META) || 'null') || {}; } catch { return {}; } };
const scSetMeta = (m) => { try { localStorage.setItem(SC_META, JSON.stringify(m)); } catch { /* private mode */ } };
const scHash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
// sign in (no room, no presence) and bring this browser's story save up to date; resolves within `ms` either way
export async function storyPull(ms = 6000) {
  storyWipe(); // (before anything reads the story keys, online or not)
  if (!firebaseConfig || !firebaseConfig.databaseURL) return false;
  let late = false; // (the game started without it: a late answer must not change the save under it, nor upload over the account's)
  const go = (async () => {
    const [app, auth, dbm] = await Promise.all([
      import(`${SDK}app.js`),
      import(`${SDK}auth.js`),
      import(`${SDK}database.js`),
    ]);
    M = M || dbm;
    const fb = app.initializeApp(firebaseConfig);
    await appCheck(fb);
    const a = auth.getAuth(fb);
    const was = await new Promise((res) => { const off = auth.onAuthStateChanged(a, (u) => { off(); res(u); }, () => res(null)); });
    const user = was || (await auth.signInAnonymously(a)).user;
    scUid = user.uid; scDb = dbm.getDatabase(fb); scGuest = !!user.isAnonymous;
    storyBeat(); // (the "playing story" count: from now on, whether the save answers in time or not)
    const meta = scMeta(), mine = !meta.uid || meta.uid === scUid;
    let srv = null;
    try { srv = (await dbm.get(dbm.ref(scDb, 'storySaves/' + scUid))).val(); } catch (e) { console.warn('story save: not readable (rules not published?)', e.code || e); scOff = true; return false; }
    if (late) { scOff = true; return false; }
    const remote = srv && typeof srv.d === 'string' && (srv.v | 0) >= STORY_V ? srv : null;
    if (remote && (!mine || (remote.t || 0) > (meta.t || 0))) {
      // the account's copy is newer (or this browser's copy is someone else's): it replaces the local one
      let keys = {}; try { keys = JSON.parse(remote.d) || {}; } catch { keys = {}; }
      if (!mine) scBackup(meta.uid);
      for (const k of Object.keys(scKeys())) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(keys)) if (k.startsWith('tat-story-') && typeof v === 'string') localStorage.setItem(k, v);
      scSetMeta({ t: remote.t, uid: scUid, up: scHash(remote.d) });
    } else if (!mine) { // another account's story on this browser, and none on this one yet: start fresh (theirs is kept aside)
      scBackup(meta.uid);
      for (const k of Object.keys(scKeys())) localStorage.removeItem(k);
      scSetMeta({ t: 0, uid: scUid, up: 0 });
    } else scSetMeta({ ...meta, uid: scUid });
    return true;
  })().catch((e) => { console.warn('story save: offline', e); return false; });
  return Promise.race([go, new Promise((r) => setTimeout(() => { late = true; r(false); }, ms))]);
}
function scBackup(uid) { try { localStorage.setItem('tat-storybak-' + uid, JSON.stringify(scKeys())); } catch { /* full */ } }
// upload the story save if it changed since the last upload (story mode calls this every so often and on a mission pass)
let scBusy = false, scOff = false;
export function storyPush() {
  if (!STORY || !scDb || !scUid || scBusy || scOff) return;
  const d = JSON.stringify(scKeys()), h = scHash(d), meta = scMeta();
  if (meta.up === h && meta.uid === scUid) return;
  if (d.length > 200000) { console.warn('story save too big to upload', d.length); return; }
  const t = Date.now();
  scBusy = true;
  M.set(M.ref(scDb, 'storySaves/' + scUid), { v: STORY_V, t, d })
    .then(() => scSetMeta({ t, uid: scUid, up: h }))
    .catch((e) => { console.warn('story save refused', e.code || e); if (denied(e)) scOff = true; }) // (rules not published: this browser keeps it)
    .finally(() => { scBusy = false; });
}

// ---------- how many people are in Story Mode (Dain, 2026-12-15: "a count ... similar to online") ----------
// storyLive/{uid} = server time, stamped every 30 s while a story game is open (menu or playing) and removed when it
// closes. Both modes watch the list and count stamps under 2 minutes old (net.story; null until it reads, or when the
// rules aren't published); any client deletes stamps over 5 minutes old, once a minute.
net.story = null;
const SL_LIVE = 120000, SL_GONE = 300000;
// (bandwidth, 2026-12-19: the count only shows in the Play chooser, so an online game stops listening once it starts
// playing; every story player's 30 s stamp used to reach every player in the world)
let slStop = null;
function watchStoryLive(d, off) {
  let all = {}, n = 0, unsub = null;
  const count = () => { const now = Date.now() + off(); net.story = Object.values(all).filter((t) => typeof t === 'number' && now - t < SL_LIVE).length; };
  unsub = M.onValue(M.ref(d, 'storyLive'), (s) => { all = s.val() || {}; count(); }, () => { net.story = null; });
  if (!STORY) slStop = () => { if (unsub) { unsub(); unsub = null; all = {}; net.story = null; } };
  setInterval(() => {
    if (!unsub) return;
    count();
    if (++n % 2) return; // (sweep once a minute)
    const now = Date.now() + off();
    for (const [uid, t] of Object.entries(all)) if (typeof t !== 'number' || now - t > SL_GONE + 10000) M.remove(M.ref(d, 'storyLive/' + uid)).catch(() => {});
  }, 30000);
}
let slOn = false;
function storyBeat() {
  if (!STORY || slOn || !scDb || !scUid) return;
  slOn = true;
  let off = 0;
  M.onValue(M.ref(scDb, '.info/serverTimeOffset'), (s) => { off = s.val() || 0; });
  const me = M.ref(scDb, 'storyLive/' + scUid);
  // (only while someone's at it: a story tab left open on a computer nobody is at stops counting after 5 minutes idle)
  let stir = Date.now(), gone = false;
  for (const ev of ['keydown', 'pointerdown', 'mousemove', 'wheel', 'touchstart']) addEventListener(ev, () => { stir = Date.now(); if (gone) { gone = false; beat(); } }, { passive: true, capture: true });
  const beat = () => {
    if (document.hidden) return;
    if (Date.now() - stir > 300000) { if (!gone) { gone = true; M.remove(me).catch(() => {}); } return; }
    M.set(me, M.serverTimestamp()).catch(() => {});
  };
  M.onValue(M.ref(scDb, '.info/connected'), (s) => { if (s.val() === true) { M.onDisconnect(me).remove().catch(() => {}); beat(); } });
  setInterval(beat, 30000);
  addEventListener('visibilitychange', () => { if (!document.hidden) beat(); });
  addEventListener('pagehide', () => { M.remove(me).catch(() => {}); });
  watchStoryLive(scDb, () => off);
}

// ---------- crew chat (Dain 2026-12-17) ----------
// crewChat/{cid}/{id} = { u, n, m, t }: only the crew's members read it or write to it (rules), and like the room's chat
// it doesn't keep: lines under a minute old come in, and any member deletes lines over a minute old.
let crewChatOn = null, crewChatOff = null;
export function watchCrewChat(cid) {
  cid = cid || null;
  if (cid === crewChatOn) return;
  try { crewChatOff?.(); } catch { /* already gone */ }
  crewChatOff = null; crewChatOn = cid;
  if (!cid || !db || !net.online) return;
  const ref = M.ref(db, 'crewChat/' + cid);
  crewChatOff = M.onChildAdded(M.query(ref, M.orderByChild('t'), M.startAt(net.now() - CHAT_TTL)), (s) => {
    const c = s.val(); if (!c) return;
    const age = typeof c.t === 'number' ? net.now() - c.t : 0;
    if (age < CHAT_TTL) net.handlers.crewChat(c, CHAT_TTL - Math.max(0, age));
    if (c.u === net.uid) setTimeout(() => M.remove(s.ref).catch(() => {}), CHAT_TTL + 2000);
  }, () => { crewChatOn = null; crewChatOff = null; });
  // lines left behind by members who closed the tab before theirs went (the rules allow it once a minute old)
  M.get(M.query(ref, M.orderByKey(), M.limitToFirst(200))).then((all) => {
    const cut = net.now() - CHAT_TTL - 5000, del = {};
    all.forEach((c) => { const t = c.child('t').val(); if (typeof t !== 'number' || t < cut) del[c.key] = null; });
    if (Object.keys(del).length) return M.update(ref, del);
  }).catch(() => {});
}
export async function sendCrewChat(cid, name, msg) {
  if (!cid || !db || !net.online) return false;
  try {
    await M.push(M.ref(db, 'crewChat/' + cid), { n: censor(name).slice(0, 16), m: censor(msg).slice(0, 120), u: net.uid, t: M.serverTimestamp() });
    return true;
  } catch { return false; }
}
