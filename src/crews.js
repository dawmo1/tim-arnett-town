// Crews: player factions with turf and wars (Dain, 2026-12-17: "add crews and make it like factions and make it so
// factions can declare war on each other for turf"). Online only (story mode never shows any of it).
// Run from the phone's Crew app (src/web/sites/crews.js); turf shows on the pause map's TURF view (ui.js).
//
// Database (rooms/WORLD, rules in database.rules.json, abuse cases in tools/rules-test.mjs):
//   crews/{cid} = { n: name (for good), k: tag, c: colour, by: leader uid, t: founded, mc: member count,
//                   m: { uid: { r: 0 member / 1 officer / 2 leader, n: name, t: joined, p?: true = may start captures } },
//                   inv: { uid: { by, t } }, w: last war declared, bk: treasury ($), bt: when turf income was last banked }
//   crewNames/{name lower case, no spaces} = cid   (one crew per name; freed when the crew goes)
//   crewOf/{uid} = cid                             (one crew per player; only true while crews/{cid}/m/{uid} exists)
//   turf/{zone} = { c: cid, t }                    (zones: src/turf.js)
//   caps/{zone} = { c: cid, t, u }                 (a capture someone started on a free zone: everyone is told)
//   wars/{cid} = { o: the other crew, a: who declared, s: start, sc: points, z0: zones held when it started,
//                  tz?: zones taken from the other crew, x?: ended early, sr?: who surrendered, sw?: true = a sweep
//                  (their last zone taken: a forced surrender), st?: settled }   (both crews' records written together)
//   crewPay/{uid}/{id} = { a, c, n, t }            (the leader paid a member out of the treasury)
// Rate stamps rl/{uid}/cr (founding), cs (starting a capture), tf (taking a zone), wk (a war kill), cy (a pay-out),
// cp (the probe: are these rules published?). Until they are, every write is refused: the app says crews are unavailable.
//
// How it plays:
// - Founding costs FEE from the bank. Officers invite online players; the leader promotes, lets members start captures,
//   hands over or disbands. Crewmates can't hurt each other (main.js drops their hits).
// - Turf: a leader, officer or allowed member standing in a free zone starts a capture; every other crew online is told;
//   the bar fills while crewmates are in the zone (faster with more), stalls while anyone from another crew is there,
//   and a rival crew can start its own capture over it. Done (CAP_TIME alone) and the zone is yours. Held turf pays
//   RATE a minute per zone into the treasury (banked every few minutes by whichever member is online).
// - War: an officer declares it on a crew that holds turf (WAR_FEE from their bank, one declaration per 6 hours). It
//   lasts 24 hours. Rival members show red; a kill scores 1 (the victim's game reports it: you can't score for
//   yourself), a zone taken from them 3, and their turf is taken just by holding it (no capture to start). A crew that
//   loses all its turf surrenders. At the end (or a surrender) the first game online settles it, once: the winner
//   takes a share of the loser's treasury that scales with what it won (spoilsFrac: SPOILS for a full sweep, else
//   SPOILS x the zones taken / the zones they started with, never under SPOILS_MIN).
// - A crew's LAST zone can't be taken in the first LAST_LOCK of a war, or while none of its members are online and
//   playing (review ACT-09, Dain 2026-12-20: a "24-hour" war on a one-zone crew used to be over in 150 s). The rules
//   refuse the forced surrender before LAST_LOCK; the online part is the game's (lastLock).
import { net, ROOM, fbDb, probeRules, probeP2 } from './net.js';
import { censor, hateName } from './chatfilter.js';
import { STORY } from './story/mode.js';
import { eco, payFromBank, addBank } from './economy.js';
import { ZONES, byId, zoneAt as zoneAt0 } from './turf.js';
import { inBase } from './arsenal.js';
const zoneAt = (x, z) => (inBase(x, z) ? null : zoneAt0(x, z)); // Rock Island Arsenal is never turf (Dain 2026-12-17)

export const FEE = 25000, WAR_FEE = 10000, MAX_MEMBERS = 16, RENAME_FEE = 10000;
// zones a crew can hold: 1 for every 2 members (Dain, 2026-12-17), so at most MAX_MEMBERS / 2. Wars aren't capped: a crew
// at war takes the rival's zones past its cap (a war has to be able to end with one side losing all its turf).
export const PER_ZONE = 2, MAX_TURF = MAX_MEMBERS / PER_ZONE;
export const memberCount = (id) => { const c = S.crews[id]; return c ? Object.keys(c.m || {}).length || (+c.mc || 0) : 0; };
export const turfCap = (id) => Math.min(MAX_TURF, Math.floor(memberCount(id) / PER_ZONE));
export const RATE = 45; // $ a minute per zone held, into the treasury (the rules allow up to MAX_TURF zones' worth)
export const CAP_TIME = 150; // s to take a zone alone; each extra crewmate in the zone adds half again
export const tune = { capTime: CAP_TIME }; // (tests shorten it; the rules still want a capture to run 60 s)
export const WAR_DUR = 86400000, WAR_GAP = 6 * 3600000, SPOILS = 0.35, KILL_PTS = 1, TURF_PTS = 3;
// the spoils floor (a war won on points without a zone taken), and how long a crew's last zone is safe (rules: 72000000)
export const SPOILS_MIN = 0.05, LAST_LOCK = 20 * 3600000;
// the share of the loser's treasury the winner takes: w = the loser's war record, ww = the winner's (the rules check it)
export function spoilsFrac(w, ww) {
  const z0 = +w?.z0, tz = +ww?.tz || 0;
  if (!(z0 >= 1) || w?.sw || tz >= z0) return SPOILS; // (a sweep; or a war from before the zone counts: the old 35%)
  if (tz * 7 <= z0) return SPOILS_MIN;
  return (SPOILS * tz) / z0;
}
// the amount, worked out in the same order as the rules do it (bk x 0.35 x tz / z0), so the floor never lands a hair over
function spoilsOf(lb, w, ww) {
  const f = spoilsFrac(w, ww), z0 = +w?.z0, tz = +ww?.tz || 0;
  return Math.floor(f === SPOILS || f === SPOILS_MIN ? lb * f : lb * SPOILS * tz / z0);
}
export const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#8e24aa', '#d81b60', '#6d4c41', '#eceff1'];
const CAP_TTL = 3600000, INV_TTL = 3600000, BANK_EVERY = 300000;
const W = `rooms/${ROOM}/`;
const TS = () => fbDb().M.serverTimestamp();
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');

// main.js: { name(), pos() -> { x, z }, playing() (in the world, alive or not), dead(), inside() (in a room),
//   others() -> [{ uid, x, z, dead }], feed(t), announce(title, sub, color), text(from, msg), sound(), save(), waypoint(x, z) }
let ctx = null, timer = 0, offs = [], uidOn = '';
export const S = { crews: {}, crewOf: {}, turf: {}, caps: {}, wars: {}, allies: {}, allyReq: {}, loaded: 0 };
export let avail = null; // null: not known yet, true: the rules are published, false: refused (crews unavailable)
let listener = null;
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };
export const hooks = { disband: [], warWon: [] }; // crewbiz.js and heist.js add their own deletes to a disband
export const poke = changed; // (crewbiz.js: its data changed, redraw the app)
const denied = (e) => /permission/i.test(String(e?.code || e?.message || ''));
const seenKey = 'tat-crew-seen';
let seen = {}; try { seen = JSON.parse(localStorage.getItem(seenKey) || '{}') || {}; } catch { seen = {}; }
const keepSeen = () => { try { localStorage.setItem(seenKey, JSON.stringify(seen)); } catch { /* private mode */ } };

export function initCrews(c) {
  ctx = c;
  if (STORY) return;
  clearInterval(timer); timer = setInterval(tick, 1000);
}
export const online = () => !STORY && !!fbDb() && !!net.uid;
export const ready = () => S.loaded >= 7;

// ---------- who's who ----------
export const crew = (cid) => (cid && S.crews[cid] && typeof S.crews[cid] === 'object' ? S.crews[cid] : null);
// a player's crew id (only if the crew really has them)
export function crewIdOf(uid) { const c = S.crewOf[uid]; return c && crew(c)?.m?.[uid] ? c : null; }
export const myId = () => crewIdOf(net.uid);
export const mine = () => crew(myId());
export const rank = (cid, uid) => +(crew(cid)?.m?.[uid]?.r ?? -1);
export const myRank = () => rank(myId(), net.uid);
export const canCapture = () => { const c = mine(); const m = c?.m?.[net.uid]; return !!m && (m.r >= 1 || m.p === true); };
const warEnd = (w) => (w.x ? w.x : w.s + WAR_DUR);
export const warActive = (w) => !!w && typeof w.s === 'number' && !w.x && net.now() < w.s + WAR_DUR;
// my crew's war (active or waiting to be settled), with both records
export function myWar() {
  const id = myId(), w = id && S.wars[id];
  if (!w || w.st) return null;
  const o = S.wars[w.o];
  return { id, w, o: w.o, ow: o, active: warActive(w) };
}
export function atWar(a, b) { const w = a && S.wars[a]; return !!(w && w.o === b && warActive(w)); }
export const mate = (uid) => !!uid && uid !== net.uid && !!myId() && crewIdOf(uid) === myId();
export const rival = (uid) => { const c = crewIdOf(uid); return !!c && atWar(myId(), c); };
// ---------- alliances (Dain 2026-12-17: up to two allied crews) and the crew's settings ----------
export const MAX_ALLIES = 2;
// allies/{cid}/{0|1} = the allied crew (both crews' records written together); allyReq/{to}/{from} = { t, n, by }
export const alliesOf = (cid) => Object.values(S.allies[cid] || {}).filter((o) => typeof o === 'string' && crew(o) && Object.values(S.allies[o] || {}).includes(cid));
export const allied = (a, b) => !!a && !!b && a !== b && alliesOf(a).includes(b);
export const ally = (uid) => { const c = crewIdOf(uid); return !!c && allied(myId(), c); };
// settings: ff = crewmates can hurt each other, af = allies can, ct = contracts on crewmates / allies, pv = carjacking and
// towing crewmates' / allies' cars. All off unless the leader turns them on.
// (allies don't count for any of these: to them you're anyone else. Dain, 2026-12-18)
export const SETTINGS = [['ff', 'Friendly fire', 'Crewmates can hurt each other'], ['ct', 'Contracts on our own', 'Members can put contracts on crewmates'], ['pv', 'Car theft between crewmates', 'Carjacking and towing crewmates\' cars']];
export const setting = (k, cid = myId()) => crew(cid)?.st?.[k] === true;
// may the player uid do this to me? kind: 'hurt' | 'contract' | 'car' (crewmates and allies are protected unless allowed)
export function allowed(uid, kind) {
  if (!uid || uid === net.uid || !myId()) return true;
  if (!mate(uid)) return true;
  if (kind === 'hurt') return setting('ff');
  if (kind === 'contract') return setting('ct');
  if (kind === 'car') return setting('pv');
  return true;
}
export const setSetting = (k, on) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can change the settings';
  if (!SETTINGS.some(([kk]) => kk === k)) return 'No such setting';
  await up({ [W + `crews/${id}/st/${k}`]: !!on });
  return '';
});
export function allyBlock(target) {
  const id = myId(), t = crew(target);
  if (myRank() !== 2) return 'Only the leader can make alliances';
  if (!t || target === id) return 'Pick a crew';
  if (allied(id, target)) return 'You are already allies';
  if (atWar(id, target) || atWar(target, id)) return 'You are at war with them';
  if (alliesOf(id).length >= MAX_ALLIES) return `A crew can have ${MAX_ALLIES} allies at most`;
  if (alliesOf(target).length >= MAX_ALLIES) return `They already have ${MAX_ALLIES} allies`;
  if (S.allyReq[target]?.[id]) return 'Your request is waiting for their leader';
  return '';
}
export const askAlly = (target) => act(async () => {
  const bad = allyBlock(target); if (bad) return bad;
  if (S.allyReq[myId()]?.[target]) return acceptAlly(target);
  await up({ [W + `allyReq/${target}/${myId()}`]: { t: TS(), n: String(mine().n).slice(0, 24), by: net.uid }, [`rl/${net.uid}/al`]: { t: TS(), i: target } });
  return '';
});
const freeSlot = (cid) => ['0', '1'].find((k) => !(S.allies[cid]?.[k] && crew(S.allies[cid][k])));
export const acceptAlly = (from) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can answer';
  if (!S.allyReq[id]?.[from] || !crew(from)) return 'That request is gone';
  if (alliesOf(id).length >= MAX_ALLIES) return `A crew can have ${MAX_ALLIES} allies at most`;
  if (alliesOf(from).length >= MAX_ALLIES) return `They already have ${MAX_ALLIES} allies`;
  const a = freeSlot(id), b = freeSlot(from);
  await up({ [W + `allies/${id}/${a}`]: from, [W + `allies/${from}/${b}`]: id, [W + `allyReq/${id}/${from}`]: null, [W + `allyReq/${from}/${id}`]: null });
  return '';
});
export const declineAlly = (from) => act(async () => { await up({ [W + `allyReq/${myId()}/${from}`]: null }); return ''; });
export const breakAlly = (other) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can end an alliance';
  const o = {};
  for (const [k, v] of Object.entries(S.allies[id] || {})) if (v === other) o[W + `allies/${id}/${k}`] = null;
  for (const [k, v] of Object.entries(S.allies[other] || {})) if (v === id) o[W + `allies/${other}/${k}`] = null;
  if (!Object.keys(o).length) return 'You are not allies';
  await up(o);
  return '';
});
export const allyRequests = () => Object.entries(S.allyReq[myId()] || {}).filter(([f, r]) => r && crew(f)).map(([f, r]) => ({ id: f, t: +r.t || 0 }));
// what to put by a name: { k: tag, c: colour, mate, rival } or null
export function tagOf(uid) {
  const id = crewIdOf(uid), c = crew(id);
  if (!c) return null;
  return { k: String(c.k || '').slice(0, 4), c: c.c || '#ffffff', mate: id === myId(), ally: allied(myId(), id), rival: atWar(myId(), id), name: c.n };
}
export const zonesOf = (cid) => Object.keys(S.turf).filter((z) => S.turf[z]?.c === cid && byId.has(z));
const holder = (z) => { const c = S.turf[z]?.c; return crew(c) ? c : null; };
const capOf = (z) => { const k = S.caps[z]; return k && crew(k.c) && net.now() - (+k.t || 0) < CAP_TTL ? k : null; };
const label = (cid) => { const c = crew(cid); return c ? `[${c.k}] ${c.n}` : 'a crew'; };
// members of a crew in the online world right now (in play, not sitting in the menu)
export const playingNow = (cid) => Object.keys(crew(cid)?.m || {}).filter((u) => u !== net.uid && Array.isArray(net.players[u]?.s)).length;
export const members = (cid) => Object.entries(crew(cid)?.m || {}).map(([uid, m]) => ({ uid, r: +m.r || 0, n: String(m.n || 'Player').slice(0, 16), p: m.p === true, on: !!net.players[uid] })).sort((a, b) => b.r - a.r || b.on - a.on || a.n.localeCompare(b.n));
export const invites = () => Object.entries(S.crews).filter(([, c]) => c?.inv?.[net.uid] && net.now() - (+c.inv[net.uid].t || 0) < INV_TTL).map(([id, c]) => ({ id, n: c.n, k: c.k, c: c.c, by: String(c.m?.[c.inv[net.uid].by]?.n || 'Someone') }));
export const list = () => Object.entries(S.crews).filter(([, c]) => c && typeof c === 'object' && c.n).map(([id, c]) => ({ id, n: c.n, k: c.k, c: c.c, mc: +c.mc || 0, on: Object.keys(c.m || {}).filter((u) => net.players[u]).length, zones: zonesOf(id).length, war: S.wars[id] && !S.wars[id].st ? S.wars[id] : null })).sort((a, b) => b.zones - a.zones || b.mc - a.mc);

// ---------- listening ----------
function listen() {
  const d = fbDb(); if (!d || !net.uid) return;
  if (uidOn === net.uid && offs.length) return;
  offs.forEach((f) => f()); offs = []; uidOn = net.uid; S.loaded = 0;
  for (const k of ['crews', 'crewOf', 'turf', 'caps', 'wars', 'allies', 'allyReq']) {
    let first = true;
    offs.push(d.M.onValue(d.M.ref(d.db, W + k), (s) => {
      const v = s.val() || {}, was = S[k];
      S[k] = typeof v === 'object' ? v : {};
      // (a name or tag that got past checkName / checkTag, say from a modified game, is shown as a plain one here)
      if (k === 'crews') for (const c of Object.values(S[k])) if (c && typeof c === 'object') { if (hateName(c.n)) c.n = 'Crew'; if (hateName(c.k)) c.k = '---'; }
      if (first) { first = false; S.loaded++; } else news(k, was, S[k]);
      changed();
    }, () => { avail = false; changed(); }));
  }
  offs.push(d.M.onChildAdded(d.M.ref(d.db, W + 'crewPay/' + net.uid), (s) => {
    const r = s.val(), id = s.key; d.M.remove(s.ref).catch(() => {});
    if (!r || seen['pay' + id] || !(+r.a >= 1)) return;
    seen['pay' + id] = Date.now(); keepSeen();
    addBank(Math.floor(+r.a), 'Crew payout');
    ctx.text?.('Crew', `${String(r.n || 'Your crew').slice(0, 24)} paid you ${fmt(+r.a)} from the crew treasury. It's in your bank.`);
    ctx.sound?.(); ctx.save?.();
  }, () => {}));
}
// feed lines and alerts from what changed
function news(k, was, now) {
  if (!ready()) return;
  const me = myId();
  if (k === 'turf') {
    for (const z of Object.keys(now)) {
      const c = now[z]?.c, o = was[z]?.c, zn = byId.get(z);
      if (!zn || c === o || !crew(c)) continue;
      ctx.feed?.(`${label(c)} took ${zn.name}${o && crew(o) ? ` from ${label(o)}` : ''}`);
      if (me && o === me) ctx.announce?.('TURF LOST', `${label(c)} took ${zn.name}`, '#e53935');
      else if (me && c === me) ctx.announce?.('TURF TAKEN', zn.name, crew(me).c || '#ffd23f');
    }
  } else if (k === 'caps') {
    for (const z of Object.keys(now)) {
      const p = now[z], q = was[z], zn = byId.get(z);
      if (!zn || !p || !crew(p.c) || (q && q.c === p.c && q.t === p.t)) continue;
      if (p.c === me) { if (p.u !== net.uid) ctx.feed?.(`Your crew started taking ${zn.name}`); continue; }
      ctx.feed?.(`${label(p.c)} is taking ${zn.name}`);
      if (me) ctx.announce?.('TURF CONTESTED', `${label(p.c)} is taking ${zn.name}`, crew(p.c).c || '#ffd23f');
    }
  } else if (k === 'wars') {
    for (const [cid, w] of Object.entries(now)) {
      const q = was[cid];
      if (!w || !crew(cid)) continue;
      if (w.a === cid && (!q || q.s !== w.s) && warActive(w)) ctx.feed?.(`${label(cid)} declared war on ${label(w.o)}`);
      if (cid === me && (!q || q.s !== w.s) && warActive(w)) ctx.announce?.('WAR DECLARED', `${label(w.a === me ? w.o : w.a)}${w.a === me ? '' : ' declared war on your crew'}`, '#e53935');
    }
  } else if (k === 'allies' && me) {
    const pair = (S0, a, b) => Object.values(S0[a] || {}).includes(b) && Object.values(S0[b] || {}).includes(a);
    for (const c of Object.keys(S.crews)) {
      if (c === me || !crew(c)) continue;
      const was0 = pair(was, me, c), now0 = pair(now, me, c);
      if (!was0 && now0) ctx.announce?.('ALLIANCE FORMED', label(c), crew(c).c || '#ffd23f');
      else if (was0 && !now0) ctx.feed?.(`Your crew is no longer allied with ${label(c)}`);
    }
  } else if (k === 'crews') {
    // an invite for us, or we were kicked / the crew went
    for (const [id, c] of Object.entries(now)) {
      const inv = c?.inv?.[net.uid];
      if (inv && !was[id]?.inv?.[net.uid] && net.now() - (+inv.t || 0) < INV_TTL) {
        ctx.text?.('Crew', `${String(c.m?.[inv.by]?.n || 'Someone')} invited you to join ${label(id)}. Open the Crew app to answer.`);
        ctx.sound?.();
      }
    }
    const had = Object.entries(was).find(([, c]) => c?.m?.[net.uid])?.[0];
    if (had && !now[had]?.m?.[net.uid] && !leaving) ctx.feed?.(now[had] ? `You're no longer in ${label(had)}` : `${String(was[had].n)} was disbanded`);
  }
}

// ---------- the probe: are the crew rules published? ----------
let probeAt = 0;
async function probe() {
  if (avail === true || Date.now() - probeAt < (avail === false ? 600000 : 15000)) return;
  probeAt = Date.now();
  const d = fbDb(); if (!d) return;
  if ((await probeRules()) === false) { avail = false; changed(); return; } // (the 2026-12-15 rules aren't even published)
  try { await d.M.set(d.M.ref(d.db, `rl/${net.uid}/cp`), { t: TS(), i: 'cp' }); avail = true; } catch (e) { if (denied(e)) avail = false; }
  changed();
}

// ---------- actions (each returns '' when done, else why not) ----------
const up = (o) => fbDb().M.update(fbDb().M.ref(fbDb().db), o);
// Charge first, then write (review ECO-12): money spent meanwhile can't make the write free; a refused write refunds.
async function charged(n, why, write) {
  if (!payFromBank(n, why)) return `That costs ${fmt(n)}`;
  let e;
  try { e = await write(); } catch (err) { addBank(n, why + ' (refunded)'); ctx.save?.(); throw err; }
  if (e) { addBank(n, why + ' (refunded)'); ctx.save?.(); return e; }
  ctx.save?.(); return '';
}
let busy = false, leaving = false;
async function act(fn) {
  if (!online()) return 'Crews only work when you play online';
  if (avail === false) return 'Crews are unavailable right now';
  if (avail !== true || !ready()) return 'One moment...';
  if (busy) return 'One moment...';
  busy = true;
  try { return await fn(); } catch (e) { console.warn('crew', e); return denied(e) ? "That didn't go through. Try again in a few seconds" : "Couldn't reach the server. Try again"; } finally { busy = false; changed(); }
}
export const newId = (p) => p + net.uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
// for crewbiz.js (the crew businesses): the same writes, server time, room path and refusal test
export const db = { up: (o) => up(o), TS: () => TS(), W, denied: (e) => denied(e) };
export const nameKey = (n) => String(n || '').toLowerCase().replace(/ /g, '');
export function checkName(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9][A-Za-z0-9 ]{1,18}[A-Za-z0-9]$/.test(n)) return 'A name is 3 to 20 letters, numbers and spaces';
  if (censor(n) !== n || hateName(n)) return 'Pick another name';
  return '';
}
export function checkTag(k) {
  k = String(k || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,4}$/.test(k)) return 'A tag is 2 to 4 letters or numbers';
  if (censor(k) !== k || hateName(k)) return 'Pick another tag';
  return '';
}
export const create = (name, tag, color) => act(async () => {
  name = String(name || '').trim().replace(/\s+/g, ' '); tag = String(tag || '').trim().toUpperCase();
  const bad = checkName(name) || checkTag(tag); if (bad) return bad;
  if (!COLORS.includes(color)) color = COLORS[0];
  if (myId()) return 'Leave your crew first';
  if (Math.max(0, eco.bank) < FEE) return `Founding a crew costs ${fmt(FEE)} from your bank`;
  const d = fbDb(), key = nameKey(name), taken = (await d.M.get(d.M.ref(d.db, W + 'crewNames/' + key))).val();
  if (taken && crew(taken)) return 'That name is taken';
  const id = newId('c'), me = String(ctx.name?.() || 'Player').slice(0, 16);
  const e = await charged(FEE, 'Crew founded', () => up({
    [W + 'crews/' + id]: { n: name, k: tag, c: color, by: net.uid, t: TS(), mc: 1, bk: 0, bt: TS(), m: { [net.uid]: { r: 2, n: censor(me) || 'Player', t: TS() } } },
    [W + 'crewNames/' + key]: id, [W + 'crewOf/' + net.uid]: id, [`rl/${net.uid}/cr`]: { t: TS(), i: id },
  }));
  if (e) return e;
  ctx.announce?.('CREW FOUNDED', `[${tag}] ${name}`, color);
  return '';
});
export const invite = (uid) => act(async () => {
  const id = myId(), c = mine();
  if (!c || myRank() < 1) return 'Only the leader and officers can invite';
  if (!net.players[uid]) return "They're not online";
  if (crewIdOf(uid)) return "They're already in a crew";
  if ((+c.mc || 0) >= MAX_MEMBERS) return `A crew has at most ${MAX_MEMBERS} members`;
  await up({ [W + `crews/${id}/inv/${uid}`]: { by: net.uid, t: TS() } });
  return '';
});
export const accept = (cid) => act(async () => {
  const c = crew(cid);
  if (!c?.inv?.[net.uid]) return 'That invite is gone';
  if (myId()) return 'Leave your crew first';
  if ((+c.mc || 0) >= MAX_MEMBERS) return 'That crew is full';
  await up({ [W + `crews/${cid}/m/${net.uid}`]: { r: 0, n: censor(String(ctx.name?.() || 'Player')).slice(0, 16) || 'Player', t: TS() }, [W + `crews/${cid}/inv/${net.uid}`]: null, [W + `crews/${cid}/mc`]: (+c.mc || 0) + 1, [W + 'crewOf/' + net.uid]: cid });
  ctx.announce?.('CREW JOINED', label(cid), c.c);
  return '';
});
export const decline = (cid) => act(async () => { await up({ [W + `crews/${cid}/inv/${net.uid}`]: null }); return ''; });
export const leave = () => act(async () => {
  const id = myId(), c = mine(); if (!c) return "You're not in a crew";
  if (myRank() === 2) return (+c.mc || 1) > 1 ? 'Hand the crew over first, or disband it' : disbandNow(id);
  leaving = true;
  try { await up({ [W + `crews/${id}/m/${net.uid}`]: null, [W + `crews/${id}/mc`]: (+c.mc || 1) - 1, [W + 'crewOf/' + net.uid]: null }); } finally { leaving = false; }
  ctx.feed?.(`You left ${label(id)}`);
  return '';
});
export const kick = (uid) => act(async () => {
  const id = myId(), c = mine();
  if (!c?.m?.[uid] || uid === net.uid) return 'Pick a member';
  if (myRank() < 1 || myRank() <= rank(id, uid)) return "You can't kick them";
  await up({ [W + `crews/${id}/m/${uid}`]: null, [W + `crews/${id}/mc`]: (+c.mc || 1) - 1, [W + 'crewOf/' + uid]: null });
  return '';
});
// r: 0 member, 1 officer (leader only)
export const setRank = (uid, r) => act(async () => {
  const id = myId(); if (myRank() !== 2 || uid === net.uid || !mine()?.m?.[uid]) return 'Only the leader can do that';
  await up({ [W + `crews/${id}/m/${uid}/r`]: r ? 1 : 0 });
  return '';
});
// let a member start turf captures (leader only)
export const setCap = (uid, on) => act(async () => {
  const id = myId(); if (myRank() !== 2 || !mine()?.m?.[uid]) return 'Only the leader can do that';
  await up({ [W + `crews/${id}/m/${uid}/p`]: on ? true : null });
  return '';
});
export const handOver = (uid) => act(async () => {
  const id = myId(); if (myRank() !== 2 || uid === net.uid || !mine()?.m?.[uid]) return 'Pick a member';
  await up({ [W + `crews/${id}/by`]: uid, [W + `crews/${id}/m/${uid}/r`]: 2, [W + `crews/${id}/m/${net.uid}/r`]: 1 });
  return '';
});
export const setLook = (tag, color) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can do that';
  tag = String(tag || '').trim().toUpperCase(); const bad = checkTag(tag); if (bad) return bad;
  if (!COLORS.includes(color)) return 'Pick a colour';
  await up({ [W + `crews/${id}/k`]: tag, [W + `crews/${id}/c`]: color });
  return '';
});
// a new name (Dain 2026-12-17): the leader, $10,000 from their bank, once an hour (rules: the rn stamp); the old name is
// freed and the new one reserved in the same update. Admins rename any crew for nothing (rule breakers): adminRename.
async function renameTo(id, name, stamp) {
  const c = crew(id); if (!c) return 'No such crew';
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (name === c.n) return 'That is already its name';
  const d = fbDb(), key = nameKey(name), taken = (await d.M.get(d.M.ref(d.db, W + 'crewNames/' + key))).val();
  if (taken && taken !== id && crew(taken)) return 'That name is taken';
  const o = { [W + `crews/${id}/n`]: name, [W + 'crewNames/' + key]: id };
  if (nameKey(c.n) !== key) o[W + 'crewNames/' + nameKey(c.n)] = null;
  if (stamp) o[`rl/${net.uid}/rn`] = { t: TS(), i: id };
  await up(o);
  return '';
}
export const rename = (name) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can rename the crew';
  const bad = checkName(name); if (bad) return bad;
  if (Math.max(0, eco.bank) < RENAME_FEE) return `Renaming the crew costs ${fmt(RENAME_FEE)} from your bank`;
  let last = 0; try { last = +localStorage.getItem('tat-crew-rn') || 0; } catch { /* private mode */ }
  if (net.now() - last < 3600000) return `You can rename the crew again in ${Math.ceil((3600000 - (net.now() - last)) / 60000)} min`;
  const was = crew(id).n, e = await charged(RENAME_FEE, 'Crew renamed', () => renameTo(id, name, true)); if (e) return e;
  try { localStorage.setItem('tat-crew-rn', String(net.now())); } catch { /* private mode */ }
  ctx.feed?.(`${was} is now ${String(name).trim().replace(/\s+/g, ' ')}`);
  return '';
});
// admins (console crewname / crewtag): any crew, no fee, no stamp; the rules let admins write a crew's name and tag
export async function adminRename(id, name) {
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9][A-Za-z0-9 ]{1,18}[A-Za-z0-9]$/.test(name)) return 'A name is 3 to 20 letters, numbers and spaces';
  try { return await renameTo(id, name, false); } catch (e) { return denied(e) ? 'Refused (are the new database rules published? are you an admin?)' : String(e?.code || e?.message || e); }
}
export async function adminTag(id, tag) {
  tag = String(tag || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) return 'A tag is 2 to 4 letters or numbers';
  if (!crew(id)) return 'No such crew';
  try { await up({ [W + `crews/${id}/k`]: tag }); return ''; } catch (e) { return denied(e) ? 'Refused (are the new database rules published? are you an admin?)' : String(e?.code || e?.message || e); }
}
// a crew by tag, name or id (console)
export function findCrew(q) {
  q = String(q || '').trim(); if (!q) return [];
  const k = nameKey(q), uq = q.toUpperCase();
  const all = Object.entries(S.crews).filter(([, c]) => c && typeof c === 'object' && c.n);
  const exact = all.filter(([id, c]) => id === q || nameKey(c.n) === k || String(c.k).toUpperCase() === uq);
  return (exact.length ? exact : all.filter(([, c]) => nameKey(c.n).includes(k))).map(([id, c]) => ({ id, n: c.n, k: c.k, mc: +c.mc || 0, by: c.by }));
}
async function disbandNow(id) {
  const c = crew(id), o = {};
  o[W + 'crews/' + id] = null; o[W + 'crewNames/' + nameKey(c.n)] = null; o[W + 'crewOf/' + net.uid] = null;
  for (const z of zonesOf(id)) o[W + 'turf/' + z] = null;
  for (const f of hooks.disband) f(id, o); // its businesses (crewbiz.js) and heist plan (heist.js) go with it
  for (const [z, k] of Object.entries(S.caps)) if (k?.c === id) o[W + 'caps/' + z] = null;
  for (const k of Object.keys(S.allies[id] || {})) o[W + `allies/${id}/${k}`] = null; for (const a of Object.keys(S.allies)) for (const [k, v] of Object.entries(S.allies[a] || {})) if (v === id) o[W + `allies/${a}/${k}`] = null;
  o[W + 'allyReq/' + id] = null; for (const t of Object.keys(S.allyReq)) if (S.allyReq[t]?.[id]) o[W + `allyReq/${t}/${id}`] = null;
  const w = S.wars[id]; if (w) { o[W + 'wars/' + id] = null; if (S.wars[w.o]?.o === id) o[W + 'wars/' + w.o] = null; }
  leaving = true;
  try { await up(o); } finally { leaving = false; }
  ctx.feed?.(`You disbanded ${c.n}`);
  return '';
}
export const disband = () => act(async () => { const id = myId(); if (myRank() !== 2) return 'Only the leader can disband the crew'; return disbandNow(id); });
// ---------- the treasury statement (review ECO-IDEA-5): who put in or took out what, two weeks of it ----------
// crewLog/{cid}/{id} = { w: what, a: dollars (minus = out), n: who, u, t }; the crew reads it, whoever's game moved the
// money writes the line. Turf income is one line a day that adds up. Older rules: refused, nothing is kept.
const LOG_KEEP = 14 * 86400000;
export function logBk(w, a, id = myId()) {
  const d = fbDb(); a = Math.round(a);
  if (!d || !id || !a) return;
  const turf = w === 'Turf income', key = turf ? 'turf' + Math.floor((net.now() - 21600000) / 86400000) : newId('l');
  d.M.update(d.M.ref(d.db, `crewLog/${id}/${key}`), { w: censor(String(w)).slice(0, 40), a: turf ? d.M.increment(a) : a, n: String(ctx?.name?.() || 'Player').slice(0, 24), u: net.uid, t: TS() }).catch(() => {});
}
export async function statement(n = 60) { // newest first
  const d = fbDb(), id = myId(); if (!d || !id) return [];
  const s = await d.M.get(d.M.query(d.M.ref(d.db, 'crewLog/' + id), d.M.orderByChild('t'), d.M.limitToLast(n))), out = [];
  s.forEach((c) => { const v = c.val(); if (v) out.push({ id: c.key, ...v }); });
  // (lines past two weeks: any member's game clears them, a few at a time)
  d.M.get(d.M.query(d.M.ref(d.db, 'crewLog/' + id), d.M.orderByChild('t'), d.M.endAt(net.now() - LOG_KEEP - 60000), d.M.limitToFirst(20)))
    .then((o) => { const del = {}; o.forEach((c) => { del[`crewLog/${id}/${c.key}`] = null; }); if (Object.keys(del).length) up(del).catch(() => {}); }, () => {});
  return out.reverse();
}
// pay a member out of the treasury (leader only)
export const payOut = (uid, a) => act(async () => {
  const id = myId(), c = mine(); a = Math.floor(+a || 0);
  if (myRank() !== 2) return 'Only the leader can pay out';
  if (!c.m?.[uid]) return 'Pick a member';
  if (!(a >= 1) || a > (+c.bk || 0)) return `The treasury has ${fmt(+c.bk || 0)}`;
  if (warActive(S.wars[id])) return 'No pay-outs during a war: the treasury is what the winner takes'; // (review ACT-01)
  const pid = newId('p');
  const to = c.m[uid]?.n;
  await up({ [W + `crews/${id}/bk`]: (+c.bk || 0) - a, [W + `crewPay/${uid}/${pid}`]: { a, c: id, n: String(c.n).slice(0, 24), t: TS() }, [`rl/${net.uid}/cy`]: { t: TS(), i: `${uid}/${pid}` } });
  logBk(`Paid out to ${to || 'a member'}`, -a);
  return '';
});

// leaders and officers put their own money in (Dain 2026-12-17), from their bank
export const deposit = (a) => act(async () => {
  const id = myId(), c = mine(); a = Math.floor(+a || 0);
  if (myRank() < 1) return 'Only the leader and officers can put money in';
  if (!(a >= 1)) return 'How much?';
  if (a > 5000000) return 'At most $5,000,000 at a time';
  if (a > Math.max(0, eco.bank)) return `You have ${fmt(Math.max(0, eco.bank))} in your bank`;
  // (review ACT-06: with the 2026-12-20 rules the treasury goes up by exactly the stamped amount, as a server-side
  // increment, so a crewmate's income landing first can't swallow part of it)
  const d = fbDb(), p2 = (await probeP2()) === true && d;
  const e = await charged(a, 'Crew treasury', () => p2 ? up({ [W + `crews/${id}/bk`]: d.M.increment(a), [`rl/${net.uid}/dp`]: { t: TS(), i: `${id}|${a}` } })
    : up({ [W + `crews/${id}/bk`]: (+c.bk || 0) + a, [`rl/${net.uid}/dp`]: { t: TS(), i: id } }));
  if (e) return e;
  logBk('Put in', a);
  return '';
});
// the leader's message to the crew (Dain 2026-12-17): every member gets it once, as they come online (or at once)
export const SHOUT_MAX = 200;
export const shout = (m) => act(async () => {
  const id = myId(); if (myRank() !== 2) return 'Only the leader can post a message';
  m = censor(String(m || '').trim().replace(/\s+/g, ' ')).slice(0, SHOUT_MAX);
  if (!m) return 'Write something first';
  await up({ [W + `crews/${id}/sh`]: { m, t: TS(), n: String(ctx.name?.() || 'Leader').slice(0, 24) }, [`rl/${net.uid}/sh`]: { t: TS(), i: id } });
  return '';
});
// the leader's inbox (Dain 2026-12-17): each alliance request once, when they're next playing (or at once)
function inboxCheck() {
  if (myRank() !== 2 || !ctx.playing?.()) return;
  for (const r of allyRequests()) {
    const k = 'ar' + r.id + ':' + r.t;
    if (seen[k]) continue;
    seen[k] = Date.now(); keepSeen();
    ctx.announce?.('ALLIANCE REQUEST', label(r.id), crew(r.id).c || '#ffd23f');
    ctx.text?.('Crew', `${label(r.id)} want to be allies with your crew. Open the Crew app (Allies) to answer.`);
    ctx.sound?.();
  }
  const now = alliesOf(myId()).sort().join(','), was = seen['al' + myId()];
  if (was !== undefined && was !== now) {
    for (const a of alliesOf(myId())) if (!String(was).split(',').includes(a)) ctx.text?.('Crew', `${label(a)} are now allies of your crew.`);
    for (const a of String(was).split(',').filter(Boolean)) if (!now.split(',').includes(a)) ctx.text?.('Crew', `The alliance with ${crew(a) ? label(a) : 'a crew'} is over.`);
  }
  if (was !== now) { seen['al' + myId()] = now; keepSeen(); }
}
function shoutCheck() {
  const id = myId(), sh = mine()?.sh;
  if (!id || !sh || typeof sh.t !== 'number' || !ctx.playing?.()) return;
  const k = 'sh' + id;
  if (seen[k] === sh.t) return;
  const first = seen[k] === undefined && crew(id).by === net.uid; // (our own post, on this browser)
  seen[k] = sh.t; keepSeen();
  if (first) return;
  ctx.announce?.('CREW MESSAGE', `${label(id)}`, crew(id).c || '#ffd23f');
  ctx.text?.(`[${crew(id).k}] ${String(sh.n || 'Leader').slice(0, 16)}`, String(sh.m).slice(0, SHOUT_MAX));
  ctx.sound?.();
}
// ---------- turf ----------
let here = null, hereAt = 0, lineT = 0;
const prog = new Map(); // `${zone}|${crew}` -> 0..1 (a capture bar, ours or another crew's)
export const zoneHere = () => here;
// can my crew start a capture where I stand? '' or why not
export function captureBlock() {
  const id = myId(), z = here;
  if (!id) return 'Join a crew first';
  if (!canCapture()) return 'Your leader has to let you start captures';
  if (!z) return 'Stand in a turf zone (pause map, TURF view)';
  const h = holder(z.id);
  if (h === id) return 'Your crew already holds this zone';
  if (h) return atWar(id, h) ? 'You are at war with them: hold the zone to take it' : `${label(h)} holds it. Only a crew at war with them can take it`;
  if (capOf(z.id)?.c === id) return 'Your crew is already taking it';
  { const k = capOf(z.id); if (k && k.c !== id && net.now() - (+k.t || 0) < 600000) return `${label(k.c)} are taking it: stand in the zone to stall them`; } // (review ACT-15: no stealing a capture back and forth)
  const cap = turfCap(id), n = memberCount(id);
  if (cap < 1) return `A crew needs ${PER_ZONE} members to hold turf (1 zone for every ${PER_ZONE} members)`;
  if (zonesOf(id).length >= cap) return `With ${n} members your crew can hold ${cap} zone${cap === 1 ? '' : 's'} (1 for every ${PER_ZONE} members)`;
  return '';
}
export const startCapture = () => act(async () => {
  const bad = captureBlock(); if (bad) return bad;
  const z = here.id;
  await up({ [W + 'caps/' + z]: { c: myId(), t: TS(), u: net.uid }, [`rl/${net.uid}/cs`]: { t: TS(), i: z } });
  prog.set(z + '|' + myId(), 0);
  return '';
});
let commitAt = 0, hud = { line: '', cap: null }, alerted = {};
// A crew with nobody online and playing (Dain 2026-12-17) loses at most one zone a day to a rival, unless it's their
// last. Turf taken that way carries o = the crew it came from; ms until another may go, or 0.
export const OFFLINE_GAP = 86400000;
export function offlineLock(h) {
  if (!h || playingNow(h) > 0 || zonesOf(h).length <= 1) return 0;
  let last = 0;
  for (const r of Object.values(S.turf)) if (r && r.o === h && typeof r.t === 'number' && r.t > last) last = r.t;
  return Math.max(0, last + OFFLINE_GAP - net.now());
}
// a crew's last zone is safe (review ACT-09): for the first LAST_LOCK of a war on it, and while none of its members are
// online and playing. ms until it can be taken (Infinity: wait for one of them to come online), or 0.
export function lastLock(h) {
  if (!h || zonesOf(h).length !== 1) return 0;
  if (playingNow(h) === 0) return Infinity;
  const w = S.wars[h];
  if (w && warActive(w) && typeof w.s === 'number') return Math.max(0, w.s + LAST_LOCK - net.now());
  return 0;
}
const hm = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
// crews taking zone z right now: the crew whose capture record it is (a free zone), or the holder's enemy at war
function capturers(z) {
  const h = holder(z), out = [];
  if (!h) { const k = capOf(z); if (k) out.push(k.c); } else { const w = S.wars[h]; if (w && warActive(w) && crew(w.o)) out.push(w.o); }
  return out;
}
// Every game works out the bars itself from who stands where (Dain 2026-12-17: a crewmate walking into a zone the crew
// is taking, or anyone walking into a zone another crew is taking, sees the bar in the corner too). It's tracked for
// the zone you're in and every zone a crewmate is in, so you walk in on the bar where it stands; one you've never
// watched starts from how long ago the capture began (free zones only, a rough guess until you've seen it run).
const progAt = new Map(); // `${zone}|${crew}` -> last time it was worked out
function turfTick(dt) {
  const p = ctx.pos?.(), id = myId(), now = performance.now();
  const z = ctx.playing?.() && !ctx.inside?.() && p ? zoneAt(p.x, p.z) : null;
  if (z !== here) { here = z; hereAt = now; if (z && id) lineT = 6; changed(); }
  lineT = Math.max(0, lineT - dt);
  hud = { line: '', cap: null };
  // who's where: zone -> crew -> head count
  const inZone = new Map(), count = (zn, c) => { if (!zn || !c) return; let m = inZone.get(zn); if (!m) inZone.set(zn, (m = new Map())); m.set(c, (m.get(c) || 0) + 1); };
  if (z && id && !ctx.dead?.()) count(z, id);
  const watch = new Set(z ? [z] : []);
  for (const o of ctx.others?.() || []) {
    if (o.dead) continue;
    const oz = zoneAt(o.x, o.z), c = crewIdOf(o.uid);
    count(oz, c);
    if (oz && id && c === id) watch.add(oz);
  }
  for (const zn of watch) {
    const h = holder(zn.id), heads = inZone.get(zn) || new Map();
    const lock = h ? offlineLock(h) : 0, last = h ? lastLock(h) : 0;
    for (const c of capturers(zn.id)) {
      const key = zn.id + '|' + c, ours = heads.get(c) || 0;
      if (lock) { if (zn === z && c === id && ours > 0) hud.line = `${label(h)} are offline: you can take one of their zones a day (next in ${hm(lock)})`; continue; }
      if (last) { if (zn === z && c === id && ours > 0) hud.line = last === Infinity ? `${zn.name} is ${label(h)}'s last zone: it can't be taken while none of them are online` : `${zn.name} is ${label(h)}'s last zone: it can be taken in ${hm(last)}`; continue; }
      let rivals = 0; for (const [cc, n] of heads) if (cc !== c && !allied(c, cc)) rivals += n;
      let k = prog.get(key);
      if (k === undefined) { const cr = !h && capOf(zn.id); k = cr ? Math.min(0.9, Math.max(0, (net.now() - (+cr.t || 0)) / 1000 / tune.capTime)) : 0; }
      if (ours > 0 && !rivals) k = Math.min(1, k + (dt * (1 + 0.5 * (ours - 1))) / tune.capTime);
      prog.set(key, k); progAt.set(key, now);
      if (zn !== z) continue;
      if (c === id) {
        if (ours > 0 || k > 0) hud.cap = { name: zn.name, pct: k, contested: rivals > 0, war: !!h };
        if (ours > 0 && k >= 1 && now - commitAt > 5000) { commitAt = now; takeZone(zn.id, h); }
      } else if (!hud.cap && (ours > 0 || !h)) {
        hud.cap = { name: zn.name, pct: k, contested: rivals > 0, war: !!h, enemy: label(c), color: crew(c)?.c || '#e53935', mine: h === id };
      }
    }
  }
  for (const [key, t] of progAt) if (now - t > 30000) { progAt.delete(key); prog.delete(key); } // zones nobody we can see is in
  if (!z) { if (id) alertTurf(id); return; }
  if (id && lineT > 0 && !hud.cap && !hud.line) { const h = holder(z.id); hud.line = `TURF: ${z.name} - ${h ? label(h) : 'Unclaimed'}`; }
  if (id) alertTurf(id);
}
async function takeZone(z, h) {
  const id = myId(); if (!id || avail !== true) return;
  const o = { [W + 'turf/' + z]: { c: id, t: TS() }, [`rl/${net.uid}/tf`]: { t: TS(), i: z } };
  if (S.caps[z]) o[W + 'caps/' + z] = null;
  const w = S.wars[id];
  if (h && (offlineLock(h) || lastLock(h))) return;
  if (h && playingNow(h) === 0) o[W + 'turf/' + z].o = h; // (taken while they were all offline: counts towards the one a day)
  if (h && atWar(id, h)) {
    o[W + `wars/${id}/sc`] = (+w.sc || 0) + TURF_PTS;
    o[W + `wars/${id}/tz`] = (+w.tz || 0) + 1;
    if (zonesOf(h).length <= 1) { // their last zone: they surrender, a full sweep
      for (const c of [id, h]) { o[W + `wars/${c}/x`] = TS(); o[W + `wars/${c}/sr`] = h; o[W + `wars/${c}/sw`] = true; }
    }
  }
  try { await up(o); prog.delete(z + '|' + id); } catch (e) { console.warn('turf take', e); commitAt = performance.now() + 15000; }
}
// rival crew members standing in our turf while at war: tell us (once a minute per zone)
function alertTurf(id) {
  const war = myWar(); if (!war?.active) return;
  const now = performance.now();
  for (const z of zonesOf(id)) {
    if ((alerted[z] || 0) > now) continue;
    const zn = byId.get(z);
    if ((ctx.others?.() || []).some((o) => !o.dead && crewIdOf(o.uid) === war.o && zoneAt(o.x, o.z) === zn)) {
      alerted[z] = now + 60000;
      ctx.announce?.('TURF UNDER ATTACK', `${label(war.o)} are in ${zn.name}`, '#e53935');
    }
  }
}

// ---------- war ----------
export function warBlock(target) {
  const id = myId(), c = mine(), t = crew(target);
  if (!c) return 'Join a crew first';
  if (myRank() < 1) return 'Only the leader and officers can declare war';
  if (!t || target === id) return 'Pick a crew';
  if (allied(id, target)) return 'They are your allies';
  const w = S.wars[id];
  if (w && !w.st) return warActive(w) ? 'Your crew is already at war' : 'Your last war is being settled';
  const tw = S.wars[target];
  if (tw && !tw.st) return 'They are already at war';
  if (!zonesOf(id).length) return 'Your crew needs to hold turf before it can declare war';
  if (!zonesOf(target).length) return 'They hold no turf to fight over';
  if (!playingNow(target)) return 'None of their members are online and playing right now'; // (Dain 2026-12-17: no wars on empty crews)
  if (net.now() - (+c.w || 0) < WAR_GAP) return `Your crew can declare war again in ${Math.ceil((WAR_GAP - (net.now() - c.w)) / 3600000)} h`;
  if (Math.max(0, eco.bank) < WAR_FEE) return `Declaring war costs ${fmt(WAR_FEE)} from your bank`;
  return '';
}
export const declareWar = (target) => act(async () => {
  const bad = warBlock(target); if (bad) return bad;
  const id = myId();
  const e = await charged(WAR_FEE, 'War declared', () => up({ [W + 'wars/' + id]: { o: target, a: id, s: TS(), sc: 0, z0: Math.min(MAX_TURF, zonesOf(id).length) }, [W + 'wars/' + target]: { o: id, a: id, s: TS(), sc: 0, z0: Math.min(MAX_TURF, zonesOf(target).length) }, [W + `crews/${id}/w`]: TS() }));
  if (e) return e;
  return '';
});
export const surrender = () => act(async () => {
  const war = myWar(); if (!war?.active) return "You're not at war";
  if (myRank() < 1) return 'Only the leader and officers can surrender';
  const id = war.id, o = {};
  for (const c of [id, war.o]) { o[W + `wars/${c}/x`] = TS(); o[W + `wars/${c}/sr`] = id; }
  await up(o);
  return '';
});
// our own death: a rival at war killed us, so their crew scores (only the victim's game can give that point)
export function onMyDeath(killer) {
  if (!killer || killer === net.uid || avail !== true) return;
  const id = myId(), kc = crewIdOf(killer);
  if (!id || !kc || !atWar(id, kc)) return;
  const send = async (n) => {
    const w = S.wars[kc]; if (!w || !warActive(w)) return;
    try { await up({ [W + `wars/${kc}/sc`]: (+w.sc || 0) + KILL_PTS, [`rl/${net.uid}/wk`]: { t: TS(), i: kc } }); }
    catch (e) { if (n > 0) setTimeout(() => send(n - 1), 1500); } // (someone else scored at the same moment: try with the new score)
  };
  send(2);
}
// who won a finished war: { win: cid | null, lose: cid | null } (null, null: a draw)
export function result(a) {
  const w = S.wars[a], b = w && S.wars[w.o];
  if (!w) return { win: null, lose: null };
  if (w.sr) return { win: w.sr === a ? w.o : a, lose: w.sr };
  const sa = +w.sc || 0, sb = +(b?.sc) || 0;
  return sa === sb ? { win: null, lose: null } : sa > sb ? { win: a, lose: w.o } : { win: w.o, lose: a };
}
// finished wars get settled by the first game that sees them (the rules let it happen once)
let settleAt = 0;
async function settle() {
  if (Date.now() - settleAt < 20000 || avail !== true) return;
  for (const [a, w] of Object.entries(S.wars)) {
    if (!w || w.st || warActive(w) || typeof w.s !== 'number') continue;
    const b = w.o, bw = S.wars[b];
    settleAt = Date.now();
    try {
      if (!crew(a) || !crew(b) || !bw || bw.o !== a) { await up({ [W + 'wars/' + a]: null, ...(bw?.o === a ? { [W + 'wars/' + b]: null } : {}) }); return; }
      const { win, lose } = result(a), o = { [W + `wars/${a}/st`]: TS(), [W + `wars/${b}/st`]: TS() };
      const lb = +crew(lose)?.bk || 0, x = win ? spoilsOf(lb, S.wars[lose], S.wars[win]) : 0;
      if (win && x > 0) { o[W + `crews/${lose}/bk`] = lb - x; o[W + `crews/${win}/bk`] = (+crew(win).bk || 0) + x; }
      await up(o);
      // (whoever settles it may be in either crew, or neither: only our own crew's statement takes a line from us)
      if (win && x > 0 && myId() === win) logBk(`Won the war with ${label(lose)}`, x); else if (win && x > 0 && myId() === lose) logBk(`Lost the war with ${label(win)}`, -x);
    } catch (e) { console.warn('war settle', e); }
    return; // (one a go)
  }
  // settled over an hour ago: tidy up
  for (const [a, w] of Object.entries(S.wars)) if (w?.st && net.now() - w.st > 3600000 + 60000) { up({ [W + 'wars/' + a]: null }).catch(() => {}); break; }
}
// tell our crew how its war went (once per war)
function warNews() {
  const id = myId(), w = id && S.wars[id];
  if (!w || warActive(w) || !w.s) return;
  const key = `w${id}${w.s}`;
  if (seen[key]) return;
  if (!w.st) return; // (settled first, so the treasury line is right)
  seen[key] = Date.now(); keepSeen();
  const { win } = result(id), them = label(w.o);
  if (!win) ctx.announce?.('WAR DRAWN', `Your war with ${them} ended level`, '#cfd8dc');
  else if (win === id) {
    for (const f of hooks.warWon) try { f(id, w.s, crew(id)?.n); } catch (e) { /* (boards.js) */ }
    ctx.announce?.('WAR WON', `${them}${w.sr === w.o ? ' surrendered' : ''}: ${Math.round(spoilsFrac(S.wars[w.o], w) * 100)}% of their treasury is yours`, '#43a047');
  } else ctx.announce?.('WAR LOST', `${them} won${w.sr === id ? ': your crew surrendered' : ''}`, '#e53935');
}

// ---------- turf income into the treasury ----------
let bankTry = 0;
async function bankIncome() {
  const id = myId(), c = mine();
  if (!c || avail !== true || Date.now() - bankTry < 60000) return;
  const n = zonesOf(id).length, since = net.now() - (+c.bt || net.now());
  if (!n || since < BANK_EVERY) return;
  bankTry = Date.now();
  const el = Math.min(since, WAR_DUR) - 5000, a = Math.floor(Math.min(n, MAX_TURF) * RATE * (el / 60000));
  if (a < 1) return;
  try { await up({ [W + `crews/${id}/bk`]: (+c.bk || 0) + a, [W + `crews/${id}/bt`]: TS() }); logBk('Turf income', a); } catch { /* another member just did it */ }
}

// over the turf cap (zones taken past it in a war, or members gone): once no war is on, an officer's game lets the
// newest zones go until the crew is back at its cap (Dain, 2026-12-18: wars mustn't leave a crew over the cap)
let trimAt = 0;
async function capTrim() {
  const id = myId();
  if (!id || myRank() < 1 || avail !== true || Date.now() - trimAt < 5000) return;
  const w = S.wars[id]; if (w && !w.st) return; // (a war on, or not settled yet: the zones count for it)
  const zs = zonesOf(id), cap = turfCap(id);
  if (zs.length <= cap) return;
  trimAt = Date.now();
  const z = zs.sort((a, b) => (+S.turf[b]?.t || 0) - (+S.turf[a]?.t || 0))[0];
  try {
    await up({ [W + 'turf/' + z]: null });
    ctx.feed?.(`${byId.get(z)?.name || 'A zone'} went free: your crew is over its turf cap (${cap} zone${cap === 1 ? '' : 's'} with ${memberCount(id)} members)`);
  } catch (e) { console.warn('turf trim', e); }
}

// ---------- the loop ----------
let last = 0;
function tick() {
  if (!ctx || !online()) return;
  listen(); probe();
  const now = performance.now(), dt = last ? Math.min(3, (now - last) / 1000) : 1; last = now;
  if (!ready()) return;
  // a stale crewOf of ours (kicked while away, crew gone): clear it so we can join another
  const c = S.crewOf[net.uid];
  if (c && !crew(c)?.m?.[net.uid] && avail === true && !busy) { busy = true; up({ [W + 'crewOf/' + net.uid]: null }).catch(() => {}).finally(() => { busy = false; }); }
  turfTick(dt);
  capTrim();
  settle(); warNews(); bankIncome(); shoutCheck(); inboxCheck();
}

// ---------- for the HUD and the map ----------
// { line: the zone you just walked into, cap: { name, pct, contested, war } | null, war: { tag, them, us, they, left, color } | null }
export function hudState() {
  if (!online() || !ready()) return { line: '', cap: null, war: null };
  const war = myWar();
  let wv = null;
  if (war?.active) wv = { them: label(war.o), color: crew(war.o)?.c || '#e53935', us: +war.w.sc || 0, they: +(war.ow?.sc) || 0, left: Math.max(0, warEnd(war.w) - net.now()) };
  return { ...hud, war: wv };
}
// the pause map's TURF view: every zone with its holder (and a capture going on)
export function turfMap() {
  const id = myId();
  return ZONES.map((z) => {
    const h = holder(z.id), k = capOf(z.id), c = crew(h);
    return { z, h, color: c?.c || null, tag: c ? c.k : '', crewName: c?.n || '', mine: !!h && h === id, war: !!h && atWar(id, h), cap: k ? { color: crew(k.c)?.c || '#fff', tag: crew(k.c)?.k || '' } : null };
  });
}
export const turfOf = holder;
export const gps = (x, z) => ctx?.waypoint?.(x, z);
