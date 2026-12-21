// Player races (review ACT-IDEA-2, Phase 8): a point-to-point or lap race on real streets, made in the phone's Jobs
// app from a preset route (each preset has a best-times board, boards.js), a sprint to your map waypoint or a random
// sprint from where you are. Racers join at the start line (E in a car) or from the app, paying the entry fee; the
// host starts the countdown; checkpoints every ~250 m; each racer's game writes its own checkpoints and its finish
// time (the database's clock), so the order doesn't depend on anyone's game. The pot (fees) goes to the top finishers,
// less 5% (two players racing each other can't make money from nothing):
//   rooms/WORLD/races/{id} = { by, n, nm, rid (preset id or ''), pts ("x,z;..." checkpoints of one lap, the last is the
//     finish / the start of a loop), lp (laps), nc (checkpoints in all), fee, st (0 open, 1 started), t, u (heartbeat),
//     gs (go time, server ms), lim (ms allowed after gs), sx, sz (the start line),
//     p/{uid} = { n, cp (-1 on the grid, then checkpoints passed), fa (finish, server ms), pd (paid) } }
// Stamps: rl/{uid}/rc (a race made, 30 s), rl/{uid}/rw (a race prize, 20 s).
import * as lstats from './stats.js'; // lifetime stats (the menu Profile)
import { net, roomDb, fbDb } from './net.js';
import * as W from './world.js';
import { K, mission, clearMission, marker, dropMarker, moveMarker } from './events/kit.js';
import { payFromBank, addBank } from './economy.js';
import { STORY } from './story/mode.js';
import * as fx from './fx.js';
import * as ui from './ui.js';

// preset routes: [from, via..., to] on real streets (loops end where they start). Coordinates: metres, x east, z south.
export const PRESETS = [
  { id: 'river', name: 'River Drive Run', pts: [[520, 486], [3200, 330], [5898, 17]], note: 'Davenport riverfront to the Lucky Arnett, Bettendorf' },
  { id: 'brady', name: 'Brady Street Climb', pts: [[141, 157], [160, -900], [190, -2200]], note: 'Downtown Davenport up the hill' },
  { id: 'bridge', name: 'Centennial Sprint', pts: [[141, 157], [-300, 900], [-33, 1570]], note: 'Downtown Davenport over the river to Rock Island' },
  { id: 'bett', name: 'Bettendorf Blast', pts: [[5898, 17], [5900, -1300], [5950, -2600]], note: 'From the river north through Bettendorf' },
  { id: 'dloop', name: 'Downtown Loop', pts: [[141, 157], [900, 120], [900, -500], [141, -500], [141, 157]], loop: true, note: 'Around downtown Davenport' },
];
export const FEES = [0, 500, 2500, 10000];
export const CUT = 0.95, CP_GAP = 250, CP_R = 14, MAX_CP = 60;
export const prizeShares = (n) => (n <= 1 ? [] : n === 2 ? [1] : n === 3 ? [0.7, 0.3] : [0.6, 0.3, 0.1]);
const W_ = 'rooms/WORLD/';
const online = () => !STORY && net.online && !!roomDb() && !!net.uid;
const TS = () => fbDb()?.M.serverTimestamp();
const myName = () => String(K.ctx?.me?.()?.name || 'Player').slice(0, 24);
const dist = (x, z) => Math.hypot(x - K.P.x, z - K.P.z);
const up = (o) => { const d = fbDb(); return d ? d.M.update(d.M.ref(d.db), o) : Promise.reject(new Error('offline')); };
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export const races = {}; // id -> record
let listening = false;
export let avail = null;
function listen() {
  if (listening || !online()) return;
  const r = roomDb(); listening = true;
  r.M.onValue(r.M.child(r.room, 'races'), (s) => {
    const v = s.val() || {};
    for (const k of Object.keys(races)) if (!v[k]) delete races[k];
    for (const [k, x] of Object.entries(v)) if (x && typeof x === 'object') races[k] = x;
  }, () => { listening = false; });
}
const parsePts = (s) => String(s || '').split(';').map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
const fresh = (r) => r && typeof r.u === 'number' && net.now() - r.u < 60000;
export const entrants = (r) => Object.entries(r?.p || {}).filter(([, e]) => e && typeof e === 'object').map(([uid, e]) => ({ uid, n: String(e.n || 'Player').slice(0, 24), cp: +e.cp, fa: +e.fa || 0, pd: !!e.pd }));
// finishers in order (by the database's finish time)
export const results = (r) => entrants(r).filter((e) => e.fa).sort((a, b) => a.fa - b.fa);
const over = (r) => r.st === 1 && r.gs && (net.now() > r.gs + (+r.lim || 360000) || entrants(r).every((e) => e.fa || e.cp < 0 && net.now() > r.gs + 15000));
export const list = () => Object.entries(races).filter(([, r]) => fresh(r) || r.st === 1 && !over(r)).map(([id, r]) => ({ id, nm: String(r.nm || 'Race'), n: String(r.n || 'Player'), fee: +r.fee || 0, lp: +r.lp || 1, nc: +r.nc || 0, st: +r.st || 0, gs: +r.gs || 0, d: dist(+r.sx || 0, +r.sz || 0), mine: r.by === net.uid, inIt: !!r.p?.[net.uid], racers: entrants(r) })).sort((a, b) => (b.inIt - a.inIt) || a.d - b.d);

// ---------- making one ----------
// a route through pts on real streets (each leg by the GPS): the whole polyline, or null while roads are still loading
function legs(pts) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const R = W.route(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], { avoid: (x, z) => W.noGo(x, z) });
    if (!R || R.length < 2) return null;
    for (const p of R) if (!out.length || Math.hypot(out[out.length - 1][0] - p[0], out[out.length - 1][1] - p[1]) > 0.5) out.push([p[0], p[1]]);
  }
  return out;
}
// checkpoints every CP_GAP m along a polyline (the last is its end)
export function checkpoints(line) {
  const cps = []; let acc = 0, total = 0;
  for (let i = 1; i < line.length; i++) {
    const seg = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    total += seg; acc += seg;
    if (acc >= CP_GAP && i < line.length - 1) { cps.push([Math.round(line[i][0] * 10) / 10, Math.round(line[i][1] * 10) / 10]); acc = 0; }
  }
  const e = line[line.length - 1]; cps.push([Math.round(e[0] * 10) / 10, Math.round(e[1] * 10) / 10]);
  return { cps: cps.slice(-MAX_CP), total };
}
// kind: a preset id, 'wp' (to the map waypoint) or 'rand'; laps for loops (1-3); fee: one of FEES. '' = made.
export async function create(kind, laps = 1, fee = 0) {
  if (!online()) return 'Online only.';
  if (myRace()) return 'You\'re already in a race.';
  if (!FEES.includes(fee)) return 'Pick an entry fee.';
  let pts, nm, rid = '', loop = false;
  const P = PRESETS.find((p) => p.id === kind);
  if (P) { pts = P.pts; nm = P.name; rid = P.id; loop = !!P.loop; }
  else if (kind === 'wp') { const wp = K.ctx.getWaypoint?.(); if (!wp) return 'Set a waypoint on the map first.'; pts = [[K.P.x, K.P.z], [wp.x, wp.z]]; const [area, street] = W.areaAt(wp.x, wp.z); nm = `Sprint to ${street || area}`.slice(0, 40); }
  else {
    const h = K.ctx.me?.()?.veh?.h ?? 0;
    for (let i = 0; i < 6 && !pts; i++) { const a = h + (Math.random() - 0.5) * 1.6, d = 1600 + Math.random() * 1200; const ex = K.P.x + Math.sin(a) * d, ez = K.P.z + Math.cos(a) * d; if (!W.noGo(ex, ez) && W.isLand(ex, ez)) pts = [[K.P.x, K.P.z], [ex, ez]]; }
    if (!pts) return 'No road out of here: try somewhere else.';
    const [area] = W.areaAt(K.P.x, K.P.z); nm = `${area || 'Street'} sprint`.slice(0, 40);
  }
  const line = legs(pts); if (!line) return 'Still loading those streets: try again in a few seconds.';
  const { cps, total } = checkpoints(line);
  if (total < 500) return 'That route is too short (a third of a mile at least).';
  if (total > 12070) return 'That route is too long (7.5 miles at most).';
  const lp = loop ? Math.max(1, Math.min(3, laps | 0)) : 1, nc = cps.length * lp;
  if (nc > 180) return 'Too many checkpoints: fewer laps.';
  const sx = Math.round(line[0][0] * 10) / 10, sz = Math.round(line[0][1] * 10) / 10;
  if (dist(sx, sz) > 3219) return 'You need to be within 2 miles of that race\'s start.';
  if (fee && !payFromBank(fee, `Race entry: ${nm}`)) return `The entry fee is $${fee.toLocaleString('en-US')}.`;
  const id = 'r' + String(net.uid).replace(/[^A-Za-z0-9]/g, '').slice(0, 6) + Date.now().toString(36);
  const lim = Math.round(Math.min(900000, 120000 + total * lp * 90)); // (2 min + 90 s a km: a slow car finishes, a stuck one doesn't hold the rest up)
  const rec = { by: net.uid, n: myName(), nm, rid, pts: cps.map((p) => p.join(',')).join(';'), lp, nc, fee, st: 0, t: TS(), u: TS(), gs: 0, lim, sx, sz, p: { [net.uid]: { n: myName(), cp: -1 } } };
  try { await up({ [W_ + 'races/' + id]: rec, [`rl/${net.uid}/rc`]: { t: TS(), i: id } }); avail = true; }
  catch (e) { if (fee) addBank(fee, 'Race entry refunded'); avail = false; return 'Races are closed right now.'; }
  cur = { id, cp: 0, sent: -1, marks: { marks: [], props: [], people: [] }, mk: null, told: 0, fin: false, paid: false, refunded: false };
  K.ctx.waypoint?.(sx, sz);
  return '';
}
// ---------- joining, leaving, starting ----------
let cur = null; // the race we're in: { id, cp, mk, marks (stand-in event), told, fin, paid }
export const myRace = () => (cur && races[cur.id] ? cur.id : null);
export const busy = () => !!cur && races[cur?.id]?.st === 1;
export function joinBlock(id) {
  const r = races[id];
  if (!r || !fresh(r) || r.st !== 0) return 'That race has started or closed.';
  if (cur) return 'You\'re already in a race.';
  if (Object.keys(r.p || {}).length >= 8) return 'That race is full (8 racers).';
  if (dist(+r.sx, +r.sz) > 3219) return 'Get within 2 miles of the start line to join.';
  return '';
}
export async function join(id) {
  const why = joinBlock(id); if (why) return why;
  const r = races[id], fee = +r.fee || 0;
  if (fee && !payFromBank(fee, `Race entry: ${r.nm}`)) return `The entry fee is $${fee.toLocaleString('en-US')}.`;
  try { await up({ [W_ + `races/${id}/p/${net.uid}`]: { n: myName(), cp: -1 } }); }
  catch (e) { if (fee) addBank(fee, 'Race entry refunded'); return 'Couldn\'t join that race.'; }
  cur = { id, cp: 0, sent: -1, marks: { marks: [], props: [], people: [] }, mk: null, told: 0, fin: false, paid: false, refunded: false };
  K.ctx.waypoint?.(+r.sx, +r.sz);
  mission(cur.marks, `Joined *${r.nm}*. Drive to the *start line* and wait for ${r.n} to start it.`, 8);
  return '';
}
export async function leave() {
  if (!cur) return '';
  const r = races[cur.id], id = cur.id;
  if (r && r.st === 0) {
    try { await up(r.by === net.uid ? { [W_ + 'races/' + id]: null } : { [W_ + `races/${id}/p/${net.uid}`]: null }); } catch (e) { /* */ }
    if (+r.fee && !cur.refunded) { cur.refunded = true; addBank(+r.fee, 'Race entry refunded'); }
  }
  drop(r && r.st === 1 ? 'You left the race.' : '');
  return '';
}
export async function start() {
  const r = cur && races[cur.id];
  if (!r || r.by !== net.uid || r.st !== 0) return 'Only the host starts it.';
  const n = entrants(r).length;
  if (+r.fee && n < 2) return 'A race with an entry fee needs two racers.';
  if (dist(+r.sx, +r.sz) > 60) return 'Get to the start line first.';
  try { await up({ [W_ + `races/${cur.id}/st`]: 1, [W_ + `races/${cur.id}/gs`]: Math.round(net.now() + 9000), [W_ + `races/${cur.id}/u`]: TS() }); } catch (e) { return 'Couldn\'t start it.'; }
  return '';
}
function drop(text) {
  if (!cur) return;
  for (const m of [...cur.marks.marks]) dropMarker(cur.marks, m);
  const r = races[cur.id]; if (r) K.ctx.clearWaypoint?.(K.ctx.getWaypoint?.()?.x ?? 0, K.ctx.getWaypoint?.()?.z ?? 0);
  const ev = cur.marks; cur = null;
  if (text) { mission(ev, text, 6); setTimeout(() => clearMission(ev), 6200); } else clearMission(ev);
}

// ---------- every frame ----------
let tidyT = 15, beatT = 0;
let tickAt = 0;
export function tick(dt) {
  { const n = performance.now(); dt = Math.min(1, Math.max(0, (n - (tickAt || n)) / 1000)); tickAt = n; } // (real seconds: heartbeats and timers mustn't crawl when frames are slow)
  if (!online()) { if (cur) drop(''); return; }
  listen();
  if (cur) race(dt);
  if ((tidyT -= dt) <= 0) {
    tidyT = 60;
    const now = net.now(), del = {};
    for (const [id, r] of Object.entries(races)) if (typeof r.u !== 'number' || (r.st !== 1 && now - r.u > 600000) || (r.st === 1 && now > (+r.gs || 0) + (+r.lim || 360000) + 300000)) del[W_ + 'races/' + id] = null;
    if (Object.keys(del).length) up(del).catch(() => {});
  }
}
function race(dt) {
  const r = races[cur.id];
  if (!r) { drop(cur.fin ? '' : 'The race was called off.'); return; }
  const me = r.p?.[net.uid];
  if (!me) { drop('You\'re out of the race.'); return; }
  const pts = parsePts(r.pts), N = pts.length, nc = +r.nc || N, now = net.now();
  if (r.by === net.uid && (beatT -= dt) <= 0) { beatT = 15; up({ [W_ + `races/${cur.id}/u`]: TS() }).catch(() => {}); }
  if (r.st === 0) {
    if (!fresh(r) && r.by !== net.uid) { if (+r.fee && !cur.refunded) { cur.refunded = true; addBank(+r.fee, 'Race entry refunded'); } drop(`${r.n} left. The race is off.`); return; }
    if (!cur.mk) cur.mk = marker(cur.marks, +r.sx, +r.sz, 0x4aa3ff, 6, 4);
    return;
  }
  if (!N) return;
  // the countdown
  if (now < r.gs) {
    const n = Math.ceil((r.gs - now) / 1000);
    if (n !== cur.told && n <= 5) { cur.told = n; mission(cur.marks, n > 3 ? `${r.nm}: get on the *start line*` : `${n}`, 1.5); fx.soundClick?.(); }
    return;
  }
  if (!cur.go) {
    cur.go = true;
    if (me.cp < 0 && dist(+r.sx, +r.sz) > 60) { drop('You weren\'t on the start line. Did not start.'); return; }
    mission(cur.marks, 'GO!', 2); fx.soundGoal?.();
    if (cur.mk) { dropMarker(cur.marks, cur.mk); cur.mk = null; }
    if (me.cp < 0) { cur.cp = 0; up({ [W_ + `races/${cur.id}/p/${net.uid}/cp`]: 0 }).catch(() => {}); }
  }
  if (cur.fin) { results$(r); return; }
  if (me.cp >= 0 && cur.cp < me.cp) cur.cp = me.cp; // (a reload mid-race: carry on from what the database has)
  if (now > r.gs + (+r.lim || 360000)) { cur.fin = true; mission(cur.marks, 'Out of time. Did not finish.', 5); return; }
  const tgt = pts[cur.cp % N];
  if (!cur.mk) { cur.mk = marker(cur.marks, tgt[0], tgt[1], cur.cp === nc - 1 ? 0xffffff : 0xffd23f, 7, 9); K.ctx.waypoint?.(tgt[0], tgt[1]); }
  const veh = K.P.veh;
  if (veh && dist(tgt[0], tgt[1]) < CP_R) {
    cur.cp++; fx.soundClick?.();
    const last = cur.cp >= nc;
    const u = { [W_ + `races/${cur.id}/p/${net.uid}/cp`]: cur.cp };
    if (last) u[W_ + `races/${cur.id}/p/${net.uid}/fa`] = TS();
    up(u).catch(() => {});
    dropMarker(cur.marks, cur.mk); cur.mk = null; K.ctx.clearWaypoint?.(tgt[0], tgt[1]);
    if (last) { cur.fin = true; const secs = (now - r.gs) / 1000; mission(cur.marks, `Finished in *${fmt(secs)}*. Waiting for the others...`, 0); return; }
    const lap = Math.floor(cur.cp / N) + 1, lp = +r.lp || 1;
    mission(cur.marks, `Checkpoint *${cur.cp}/${nc}*${lp > 1 ? ` · lap ${lap}/${lp}` : ''} · ${placeNow(r)}`, 3);
  }
}
export const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
function placeNow(r) { const mine = cur.cp; const ahead = entrants(r).filter((e) => e.uid !== net.uid && (e.fa || e.cp > mine)).length; return ORD[ahead] || `${ahead + 1}th`; }
const doneHooks = [];
export const onRaceDone = (f) => doneHooks.push(f); // (f({ rid, ms, place, racers }) : dailies.js / boards.js)
let paidIds = new Set();
try { paidIds = new Set(JSON.parse(localStorage.getItem('tat-race-paid') || '[]')); } catch (e) { /* */ }
async function results$(r) {
  if (cur.paid || !over(r)) return;
  cur.paid = true;
  const id = cur.id, all = entrants(r), fin = results(r), place = fin.findIndex((e) => e.uid === net.uid);
  const pot = (+r.fee || 0) * all.length, shares = prizeShares(all.length), prize = place >= 0 && shares[place] ? Math.floor(pot * CUT * shares[place]) : 0;
  const mineR = fin[place], ms = mineR ? mineR.fa - r.gs : 0;
  const text = place < 0 ? 'Did not finish.' : `You finished ${ORD[place] || place + 1 + 'th'} of ${all.length}${ms ? ` in ${fmt(ms / 1000)}` : ''}.`;
  if (prize > 0 && !paidIds.has(id)) {
    paidIds.add(id); try { localStorage.setItem('tat-race-paid', JSON.stringify([...paidIds].slice(-30))); } catch (e) { /* */ }
    try {
      await up({ [W_ + `races/${id}/p/${net.uid}/pd`]: true, [`rl/${net.uid}/rw`]: { t: TS(), i: id } });
      addBank(prize, `Race prize: ${r.nm}`);
      ui.announce(place === 0 ? 'RACE WON' : 'RACE OVER', `${text} · +$${prize.toLocaleString('en-US')}`, '#7cf29a'); fx.soundCash?.();
    } catch (e) { ui.announce('RACE OVER', `${text} (prize refused: one every 20 seconds)`, '#ffd23f'); }
  } else ui.announce(place === 0 ? 'RACE WON' : 'RACE OVER', text, place === 0 ? '#7cf29a' : '#ffd23f');
  if (place >= 0) { lstats.add('rc'); if (place === 0 && all.length >= 2) lstats.add('rw'); }
  if (place >= 0) for (const f of doneHooks) try { f({ rid: r.rid || '', ms, place, racers: all.length }); } catch (e) { /* */ }
  const host = r.by === net.uid;
  drop('');
  if (host) setTimeout(() => up({ [W_ + 'races/' + id]: null }).catch(() => {}), 60000);
}
// the start line: E there in a car joins (or, for the host, starts)
function nearStart(x, z) {
  let best = null, bd = 9;
  for (const [id, r] of Object.entries(races)) { if (r.st !== 0 || !fresh(r)) continue; const d = Math.hypot(+r.sx - x, +r.sz - z); if (d < bd) { bd = d; best = id; } }
  return best;
}
export function hint(x, z) {
  const id = nearStart(x, z); if (!id) return '';
  const r = races[id], esc = (s) => String(s).replace(/[<>&]/g, '');
  if (cur?.id === id) return r.by === net.uid ? `Press <kbd>E</kbd> to start ${esc(r.nm)} (${entrants(r).length} racing)` : `Waiting for ${esc(r.n)} to start ${esc(r.nm)}`;
  if (cur) return '';
  return `Press <kbd>E</kbd> to join ${esc(r.nm)}${+r.fee ? ` ($${(+r.fee).toLocaleString('en-US')} entry)` : ''}`;
}
export function useHere(x, z) {
  const id = nearStart(x, z); if (!id) return false;
  const r = races[id];
  if (cur?.id === id) { if (r.by !== net.uid) return false; start().then((why) => { if (why) K.ctx.feed?.(why); }); return true; }
  if (cur) return false;
  join(id).then((why) => { if (why) K.ctx.feed?.(why); });
  return true;
}
export function blips() {
  const out = [];
  for (const [id, r] of Object.entries(races)) {
    if (r.st !== 0 || !fresh(r) || dist(+r.sx, +r.sz) > 2500) continue;
    out.push({ x: +r.sx, z: +r.sz, color: '#4aa3ff', size: 6, label: 'R', name: `${String(r.nm)} (race by ${String(r.n)}${+r.fee ? `, $${(+r.fee).toLocaleString('en-US')} entry` : ''})${cur?.id === id ? ' · yours' : ''}` });
  }
  return out;
}
export const stats = () => ({ races: Object.keys(races).length, cur: cur ? { id: cur.id, cp: cur.cp, fin: cur.fin } : null, avail });
