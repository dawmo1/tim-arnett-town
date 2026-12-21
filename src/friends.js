// Friends (Dain, 2026-12-21: "add the friends feature and show a when last on"). Online only, accounts only.
// - Requests by player name (usernames/ maps an account name to its uid) or from a player you can see (the player
//   list, an Instasnap profile): friendReq/{to}/{from} = { n, t } with the fq stamp. The other side accepts (one update:
//   friends/{me}/{them} + friends/{them}/{me}, the request deleted) or declines (the request deleted). Either friend
//   removes the friendship (both entries). A request you sent is remembered here (localStorage tat-fr-sent) so the
//   lists can say "Request sent" and cancel it.
// - Last online: lastOn/{uid} = { t (the server's time), n, w (your town, or 'menu') }, written when the world is
//   joined, every LAST_EVERY while online, when play starts, on pagehide, and by the server itself when the connection
//   drops (onDisconnect). A friend who's online now is one with a live presence record (net.players): "Online · in
//   Davenport" / "Online · in the menu"; anyone else shows "Last on 3 h ago".
// Rules: tools/rules-friends.mjs. The phone's Friends app and the menu's Players & chat panel draw it
// (src/web/sites/friends.js); main.js gives friends a green map blip and name tag and lets you spawn by them.
import { net, fbDb, nameKey, validAccountName, account } from './net.js';
import { STORY } from './story/mode.js';
import * as blocks from './blocks.js'; // a player you blocked can't friend-request you (the rules refuse it too)
import * as notify from './notify.js'; // new requests land in the phone's Alerts

const MAX = 100, LAST_EVERY = 4 * 60000, SENT_KEY = 'tat-fr-sent', SENT_KEEP = 30 * 86400000, NOTED = 'tat-fr-noted';
const S = { friends: new Map(), inbox: new Map(), sent: new Map(), last: new Map() };
const subs = new Set(), lastSubs = new Map();
let ctx = null, started = '', offs = [];
const TS = () => fbDb()?.M.serverTimestamp();
const changed = () => { for (const f of subs) { try { f(); } catch (e) { console.warn('friends', e); } } };
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
export const online = () => !STORY && !!fbDb() && !!net.uid && net.uid !== 'me';
export const canUse = () => online() && !account().guest;
const clean = (n) => String(n || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 16) || 'Player';

function loadSent() {
  S.sent.clear();
  try {
    const o = JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
    for (const [uid, v] of Object.entries(o)) if (v && v.u === net.uid && Date.now() - (v.t || 0) < SENT_KEEP) S.sent.set(uid, v);
  } catch { /* private mode */ }
}
function saveSent() { try { localStorage.setItem(SENT_KEY, JSON.stringify(Object.fromEntries(S.sent))); } catch { /* private mode */ } }

// ctx: { name() (your player name), where() ('menu', or your town while playing), townAt(x, z) (a town's name) }
export function initFriends(c) {
  ctx = c;
  setInterval(() => { if (online()) markLast(); }, LAST_EVERY);
  addEventListener('pagehide', () => { if (online()) markLast(); });
}

// once the world is joined (main.js): listen to your list and your inbox, write your last-online record
export function start() {
  if (!online() || started === net.uid) return;
  stop(); started = net.uid; loadSent();
  const { M, db } = fbDb();
  const listen = (path, fn) => offs.push(M.onValue(M.ref(db, path), fn, (e) => console.warn('friends: ' + path + ' not readable (rules not published?)', e?.code || e)));
  listen('friends/' + net.uid, (s) => {
    const v = s.val() || {};
    S.friends.clear();
    for (const [uid, f] of Object.entries(v)) if (f && typeof f === 'object') S.friends.set(uid, { n: clean(f.n), t: f.t || 0 });
    let dirty = false;
    for (const uid of S.friends.keys()) if (S.sent.has(uid)) { const n = S.friends.get(uid).n || S.sent.get(uid)?.n || 'Someone'; S.sent.delete(uid); dirty = true; // (they accepted)
      try { ctx?.card?.(n, 'Accepted your friend request'); notify.note('friend', `${n} accepted your friend request`, 'You\'re friends now', { go: 'friends' }); } catch { /* alerts off */ } }
    if (dirty) saveSent();
    watchLast(); changed();
  });
  listen('friendReq/' + net.uid, (s) => { rawInbox = s.val() || {}; readInbox(); });
  // back after a dropped connection (sleep, a blip): the server wrote our offline record, so write the online one again
  offs.push(M.onValue(M.ref(db, '.info/connected'), (s) => { if (s.val() === true) setTimeout(() => markLast(true), 1500); }));
  // requests we sent that the other side has dealt with (declined: gone, accepted: shows up in friends)
  for (const uid of [...S.sent.keys()]) M.get(M.ref(db, `friendReq/${uid}/${net.uid}`)).then((r) => { if (!r.exists() && !S.friends.has(uid)) { S.sent.delete(uid); saveSent(); changed(); } }).catch(() => {});
  markLast();
}
// the inbox without anyone you blocked (a request from before the block is turned down quietly); a new one goes to Alerts
let rawInbox = {};
function readInbox() {
  S.inbox.clear();
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(NOTED) || '[]')); } catch { seen = new Set(); }
  let fresh = false;
  for (const [uid, r] of Object.entries(rawInbox)) {
    if (!r || typeof r !== 'object' || S.friends.has(uid)) continue;
    if (blocks.has(uid)) { const db = fbDb(); if (db) db.M.remove(db.M.ref(db.db, `friendReq/${net.uid}/${uid}`)).catch(() => {}); continue; }
    const n = clean(r.n); S.inbox.set(uid, { n, t: r.t || 0 });
    const k = uid + '|' + (r.t || 0);
    if (!seen.has(k)) { seen.add(k); fresh = true; try { ctx?.card?.(n, 'Sent you a friend request. Accept it in the Friends app'); } catch { /* no HUD */ } try { notify.note('friend', `${n} wants to be friends`, 'Accept or decline in the Friends app', { go: 'friends' }); } catch { /* alerts off */ } }
  }
  if (fresh) try { localStorage.setItem(NOTED, JSON.stringify([...seen].slice(-60))); } catch { /* full */ }
  changed();
}
blocks.onChange?.(() => { if (started) readInbox(); });
function stop() {
  for (const off of offs) { try { off(); } catch { /* gone */ } } offs = [];
  for (const off of lastSubs.values()) { try { off(); } catch { /* gone */ } } lastSubs.clear();
  S.friends.clear(); S.inbox.clear(); S.last.clear(); rawInbox = {}; started = '';
}
// each friend's last-online record, live (small, written every few minutes)
function watchLast() {
  const db = fbDb(); if (!db) return;
  for (const [uid, off] of lastSubs) if (!S.friends.has(uid)) { off(); lastSubs.delete(uid); S.last.delete(uid); }
  for (const uid of S.friends.keys()) {
    if (lastSubs.has(uid)) continue;
    lastSubs.set(uid, db.M.onValue(db.M.ref(db.db, 'lastOn/' + uid), (s) => { const v = s.val(); if (v && typeof v.t === 'number') S.last.set(uid, v); else S.last.delete(uid); changed(); }, () => {}));
  }
}

// your own last-online record (and the same for the server to write when the connection goes)
let lastAt = 0;
export function markLast(force = false) {
  const db = fbDb(); if (!db || !online() || (!force && Date.now() - lastAt < 15000)) return;
  lastAt = Date.now();
  const { M } = db, ref = M.ref(db.db, 'lastOn/' + net.uid);
  const where = String(ctx?.where?.() || 'menu').slice(0, 40), n = clean(ctx?.name?.());
  M.set(ref, { t: TS(), n, w: where }).then(() => M.onDisconnect(ref).set({ t: TS(), n })).catch(() => {});
}

// ---------- what the lists show ----------
export const isFriend = (uid) => S.friends.has(uid);
export const friendUids = () => [...S.friends.keys()];
export const sentTo = (uid) => S.sent.has(uid);
export const askedBy = (uid) => S.inbox.has(uid);
export const requests = () => [...S.inbox].map(([uid, r]) => ({ uid, ...r })).sort((a, b) => b.t - a.t);
export const sent = () => [...S.sent].map(([uid, r]) => ({ uid, n: r.n, t: r.t })).sort((a, b) => b.t - a.t);
// where someone online is: their town while playing (from the slow copy of their state), else the menu
export function whereOf(uid) {
  const p = net.players[uid];
  if (!p) return null;
  const s = Array.isArray(p.s) ? p.s : null;
  if (!s) return { playing: false, where: 'in the menu' };
  const town = typeof s[0] === 'number' && typeof s[2] === 'number' ? ctx?.townAt?.(s[0], s[2]) : '';
  return { playing: true, where: town ? `in ${town}` : 'out of town', x: s[0], z: s[2] };
}
export function ago(t) {
  const s = Math.max(0, (net.now() - t) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) { const h = Math.round(s / 3600); return `${h} h ago`; }
  const d = Math.round(s / 86400); return d < 60 ? `${d} ${d === 1 ? 'day' : 'days'} ago` : 'a long time ago';
}
// [{ uid, n, online, playing, where, line }] online first (playing before menu), then the most recently on
export function list() {
  const out = [];
  for (const [uid, f] of S.friends) {
    const w = whereOf(uid), l = S.last.get(uid), p = net.players[uid];
    const n = p?.n ? clean(p.n) : l?.n ? clean(l.n) : f.n;
    out.push({ uid, n, online: !!w, playing: !!w?.playing, where: w?.where || '', lastT: l?.t || 0,
      line: w ? `Online · ${w.where}` : l?.t ? `Last on ${ago(l.t)}` : 'Not seen online yet' });
  }
  return out.sort((a, b) => b.online - a.online || b.playing - a.playing || b.lastT - a.lastT || a.n.localeCompare(b.n));
}

// ---------- actions (each resolves to '' or an error to show) ----------
const why = (e) => (e && /permission|denied/i.test(e.code || e.message || '') ? "The server said no. Try again in a moment." : "Couldn't reach the server. Try again in a moment.");
// a uid from a player name: an account name (usernames/), else someone online with that name
export async function findPlayer(name) {
  const db = fbDb(); if (!db) return null;
  const key = nameKey(name);
  if (validAccountName(key)) {
    try { const r = await db.M.get(db.M.ref(db.db, 'usernames/' + key)); if (r.exists()) return { uid: r.val(), n: clean(name) }; } catch { /* rules */ }
  }
  const low = String(name || '').trim().toLowerCase();
  for (const [uid, p] of Object.entries(net.players)) if (p && String(p.n || '').toLowerCase() === low) return { uid, n: clean(p.n) };
  return null;
}
export async function request(uid, name) {
  if (!canUse()) return 'Friends need an account and the online server.';
  if (!uid && name) { const f = await findPlayer(name); if (!f) return `There's no player called ${clean(name)}.`; uid = f.uid; name = f.n; }
  if (!uid || uid === net.uid) return "That's you.";
  if (S.friends.has(uid)) return `You're already friends with ${clean(name)}.`;
  if (blocks.has(uid)) return `You blocked ${clean(name)}. Unblock them first (I menu > Blocked players).`;
  if (S.inbox.has(uid)) return accept(uid);
  if (S.sent.has(uid)) return `You already asked ${clean(name)}.`;
  if (S.friends.size >= MAX) return `You can have up to ${MAX} friends.`;
  const { M, db } = fbDb();
  try {
    await M.update(M.ref(db), { [`friendReq/${uid}/${net.uid}`]: { n: clean(ctx?.name?.()), t: TS() }, [`rl/${net.uid}/fq`]: { t: TS(), i: uid } });
  } catch (e) {
    // (write-once: a request of ours already waiting there, from another computer)
    try { if ((await M.get(M.ref(db, `friendReq/${uid}/${net.uid}`))).exists()) { S.sent.set(uid, { n: clean(name), t: Date.now(), u: net.uid }); saveSent(); changed(); return ''; } } catch { /* fall through */ }
    return /permission|denied/i.test(e?.code || '') ? 'Wait a moment between requests.' : why(e);
  }
  S.sent.set(uid, { n: clean(name), t: Date.now(), u: net.uid }); saveSent(); changed();
  return '';
}
export async function accept(uid) {
  if (!canUse()) return 'Friends need an account and the online server.';
  const r = S.inbox.get(uid); if (!r) return 'That request is gone.';
  const { M, db } = fbDb();
  try {
    await M.update(M.ref(db), {
      [`friends/${net.uid}/${uid}`]: { n: r.n, t: TS() }, [`friends/${uid}/${net.uid}`]: { n: clean(ctx?.name?.()), t: TS() },
      [`friendReq/${net.uid}/${uid}`]: null,
    });
    if (S.sent.has(uid)) { M.remove(M.ref(db, `friendReq/${uid}/${net.uid}`)).catch(() => {}); S.sent.delete(uid); saveSent(); } // (we'd both asked)
  } catch (e) { return why(e); }
  return '';
}
export async function decline(uid) {
  const db = fbDb(); if (!db) return 'Offline.';
  try { await db.M.remove(db.M.ref(db.db, `friendReq/${net.uid}/${uid}`)); } catch (e) { return why(e); }
  return '';
}
export async function cancel(uid) {
  const db = fbDb(); if (!db) return 'Offline.';
  try { await db.M.remove(db.M.ref(db.db, `friendReq/${uid}/${net.uid}`)); } catch (e) { return why(e); }
  S.sent.delete(uid); saveSent(); changed();
  return '';
}
export async function remove(uid) {
  const db = fbDb(); if (!db) return 'Offline.';
  try { await db.M.update(db.M.ref(db.db), { [`friends/${net.uid}/${uid}`]: null, [`friends/${uid}/${net.uid}`]: null }); } catch (e) { return why(e); }
  return '';
}
