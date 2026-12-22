// Shared townspeople and traffic. Alone you simulate your own crowd and traffic as always (nothing is sent). In a
// police group (players chained within ~1.2 km, net.group) the group host is the only one who spawns people and
// cars, around every player in the group, and everybody publishes the people and cars they simulate (the host's
// crowd, plus anyone's own leftovers: a driver they dragged out of a car, the walkers that were already around them
// when the group formed) to cells/{cell}/a/{uid} (netsync.js):
//   p/{id} = { k: "role|seed|group.member|extra", d: "x,z,h,vx,vz,pose,flags,shots" }
//   c/{id} = { k: "type|colour|patrol", d: "x,z,h,speed,turn rate,lamps" }
//   g/{id} = "role|edge|s|side|seed"  a street scene (bus stop, food cart, road crew...) rebuilt from its seed
//   t      = heartbeat (server ms)
// The others build the same person (same seed: same look, props and dog) or car and follow it, extrapolating between
// updates. An update is only sent when that extrapolation would be off (people walk straight along a block, cars
// drive arcs at their turn rate), so a calm street costs next to nothing. Shooting or running someone over on your
// screen sends a pedHit event to whoever simulates them; they run the reaction (flinch, flee, fight back, fall,
// die) and it comes back to everyone. A car you hit becomes a normal shared vehicle (vehicles/{id}), as before.
import { net, writeAmb, dropAmb, sendEvent } from './net.js';
import { stickyCell, packPed, unpackPed, packCar, unpackCar, carPredict, pedDue, carDue, POSE_KEYS, FL, r1, r2 } from './netsync.js';
import { walkers, groupsList, addMirror, mirrorScene, dropMirror, dropMirrorGroup, adoptMirror, adoptMirrorGroup } from './npc.js';
import { traffic, joinTraffic } from './traffic.js';
import { makeVehicle, alignToGround } from './vehicles.js';
import * as W from './world.js';
import { angDiff } from './util.js';

let ctx = null;
export function initAmb(c) { ctx = c; }
const cleanUid = (u) => String(u || 'me').replace(/[^A-Za-z0-9]/g, '').slice(0, 28);

// ---------- who does what ----------
// sharing: we're online in a group with someone else and the cells are on
export const sharing = () => net.cells && net.online && ctx.playing() && net.group.size > 1;
const seen = new Map(); // owner -> when we last got anything from them (performance.now ms)
// We're following someone else's crowd: we don't spawn our own. Only once their data is actually coming in (an old
// client as host, or rules that aren't published, would otherwise leave our streets empty): the host's, or that of
// anyone in the group who started before us (two screens can briefly disagree on who the host is while a group forms).
const joined = (u) => { const j = net.players[u]?.j; return typeof j === 'number' ? j : Infinity; };
export function mirroring() {
  if (!sharing() || ctx.isHost()) return false;
  const now = performance.now(), h = ctx.hostUid(), mine = joined(net.uid);
  for (const u of net.group) if (u !== net.uid && now - (seen.get(u) || -1e9) < 6000 && (u === h || joined(u) < mine)) return true;
  return false;
}
// where the host spawns people and traffic: around itself (its camera) and around each player in its group, each with
// their own view (people appear out of sight of all of them, and only go once none of them can see them)
export function foci() {
  const out = [ctx.focus()];
  if (!sharing()) return out;
  for (const r of ctx.remotes()) {
    if (!net.group.has(r.uid) || r.dead || r.away) continue;
    out.push({ x: r.x, z: r.z, cam: { x: r.x, z: r.z, fx: Math.sin(r.h), fz: Math.cos(r.h) } });
  }
  return out;
}

// ---------- publishing what we simulate ----------
const pubPeds = new Map(); // walker -> { nid, cell, last (unpacked), at, px, pz }
const pubCars = new Map(); // vehicle -> { key, cell, last, at, ph }
const pubGroups = new Map(); // group -> { gid, cell }
const cellsUsed = new Map(); // cell -> heartbeat time
let pubT = 0, nidN = 0, wasSharing = false;
// how often what we simulate is looked at for sending: 0.7 s (bandwidth: 0.25 until 2026-12-18, 0.5 until 2026-12-19;
// each look is one write per cell, with its ~45-byte ack, and the message's path costs about as much as what's in it,
// so fewer, fuller writes)
const PUB_TICK = 0.7;
const shotsOf = (w) => w.shots || 0;
export function poseBits(p) { let b = 0; if (p) for (let i = 0; i < POSE_KEYS.length; i++) if (p[POSE_KEYS[i]]) b |= 1 << i; return b; }
export function pedFlags(w) {
  const p = w.np || {};
  let f = 0;
  if (w.dead) f |= FL.dead; else if (w.ch.rag) f |= FL.down;
  if (w.mode === 'gone') f |= FL.gone;
  if (p.melee) f |= FL.swing;
  if (p.weapon === 'gun' || p.aim) f |= FL.gun; else if (p.weapon === 'bat') f |= FL.bat;
  return f;
}
function pedStatic(w) {
  const g = w.grp && pubGroups.get(w.grp);
  return `${w.role}|${w.seed | 0}|${g ? g.gid + '.' + w.grp.members.indexOf(w) : ''}|${w.skate ? 's' : ''}`;
}
function carKey(v) { const pre = 'a' + cleanUid(net.uid) + '_t'; return v.id.startsWith(pre) ? 't' + v.id.slice(pre.length) : v.id; }
function carBits(v) { return (v.braking ? 1 : 0) | (v.signal < 0 ? 2 : v.signal > 0 ? 4 : 0) | ((v.alarmUntil || 0) > performance.now() / 1000 ? 8 : 0); }
// How loose an update may be for something at x, z: 1 within 70 m of another player in the group, rising to 5 from
// 320 m (an error of a metre or two there is a pixel or two on their screen; bandwidth 2026-12-19)
let near = [];
const wrapH = (h) => Math.atan2(Math.sin(h), Math.cos(h)); // (headings kept in -pi..pi: a car that circled a few blocks sent 7.853)
function farK(x, z) {
  let d2 = Infinity;
  for (const p of near) { const dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) d2 = q; }
  const d = Math.sqrt(d2);
  return d < 70 ? 1 : d > 320 ? 5 : 1 + (d - 70) * 4 / 250;
}
// Who's within reach of anyone else in the group (review NET-04): a person more than PED_OFF from every other group
// player (dead or tabbed out ones included, so nothing pops in when they come back) is on nobody else's screen, so it
// isn't sent (a host's crowd round itself while its group mate is half a mile off was the biggest steady stream). From
// PED_ON it's sent again, whole, under the same id. Cars are seen from further off.
const PED_ON = 220, PED_OFF = 300, CAR_ON = 400, CAR_OFF = 500;
let all = [];
function minD(x, z) {
  let d2 = Infinity;
  for (const p of all) { const dx = p.x - x, dz = p.z - z, q = dx * dx + dz * dz; if (q < d2) d2 = q; }
  return Math.sqrt(d2);
}
function publish(dt) {
  const on = sharing();
  if (!on) {
    if (wasSharing) { for (const c of cellsUsed.keys()) dropAmb(c); cellsUsed.clear(); pubPeds.clear(); pubCars.clear(); pubGroups.clear(); }
    wasSharing = false;
    return;
  }
  wasSharing = true;
  if ((pubT -= dt) > 0) return;
  const tick = PUB_TICK - pubT; pubT = PUB_TICK;
  const now = performance.now() / 1000, upd = new Map(); // cell -> {path: value}
  const put = (cell, path, val) => { let u = upd.get(cell); if (!u) upd.set(cell, (u = {})); u[path] = val; };
  near = []; all = [];
  for (const r of ctx.remotes()) if (net.group.has(r.uid) && Number.isFinite(r.x) && Number.isFinite(r.z)) { all.push({ x: r.x, z: r.z }); if (!r.dead && !r.away) near.push({ x: r.x, z: r.z }); }
  const gate = all.length > 0;
  // street scenes
  for (const g of groupsList()) {
    if (g.net || !g.desc) continue;
    let G = pubGroups.get(g);
    if (!G) { G = { gid: 'g' + (++nidN).toString(36), cell: stickyCell(null, g.x, g.z) }; pubGroups.set(g, G); const d = g.desc; put(G.cell, 'g/' + G.gid, `${d.role}|${d.eid}|${r2(d.s)}|${d.side}|${d.seed | 0}`); }
  }
  for (const [g, G] of pubGroups) if (!groupsList().includes(g)) { put(G.cell, 'g/' + G.gid, null); pubGroups.delete(g); }
  // people
  const alive = new Set();
  for (const w of walkers) {
    if (w.mode === 'net' || w.scripted || w.mode === 'script' || w.yanked > 0) continue; // (yanked: still being pulled out of a car, every screen draws that itself)
    alive.add(w);
    let P = pubPeds.get(w);
    const cur = { x: w.x, z: w.z, h: wrapH(w.h), vx: 0, vz: 0, pose: poseBits(w.np), flags: pedFlags(w), shots: shotsOf(w) % 36 };
    if (P) { cur.vx = (w.x - P.px) / tick; cur.vz = (w.z - P.pz) / tick; if (Math.hypot(cur.vx, cur.vz) < 0.15 || Math.hypot(cur.vx, cur.vz) > 12) cur.vx = cur.vz = 0; }
    if (!P) { P = { nid: (++nidN).toString(36), cell: null, last: null, at: 0, px: w.x, pz: w.z }; pubPeds.set(w, P); w.nid = P.nid; }
    P.px = w.x; P.pz = w.z;
    if (gate && minD(w.x, w.z) > (P.cell ? PED_OFF : PED_ON)) { if (P.cell) { put(P.cell, 'p/' + P.nid, null); P.cell = null; } continue; }
    const cell = stickyCell(P.cell, w.x, w.z);
    if (cell !== P.cell) {
      if (P.cell) put(P.cell, 'p/' + P.nid, null);
      P.cell = cell; P.last = cur; P.at = now;
      put(cell, 'p/' + P.nid, { k: pedStatic(w), d: packPed(cur.x, cur.z, cur.h, cur.vx, cur.vz, cur.pose, cur.flags, cur.shots) });
    } else if (pedDue(P.last, roundPed(cur), now - P.at, farK(w.x, w.z))) {
      P.last = roundPed(cur); P.at = now;
      put(cell, 'p/' + P.nid + '/d', packPed(cur.x, cur.z, cur.h, cur.vx, cur.vz, cur.pose, cur.flags, cur.shots));
    }
  }
  for (const [w, P] of pubPeds) if (!alive.has(w)) { if (P.cell) put(P.cell, 'p/' + P.nid, null); pubPeds.delete(w); }
  // traffic
  const live = new Set();
  for (const v of traffic) {
    if (v.mode !== 'traffic' || !v.ag) continue;
    live.add(v);
    let C = pubCars.get(v);
    if (!C) { C = { key: carKey(v), cell: null, last: null, at: 0, ph: v.h }; pubCars.set(v, C); }
    const w = angDiff(C.ph, v.h) / tick; C.ph = v.h;
    const cur = { x: r1(v.x), z: r1(v.z), h: +wrapH(v.h).toFixed(3), sp: r1(v.speed || 0), w: Math.abs(w) < 0.02 ? 0 : +w.toFixed(3), bits: carBits(v) };
    if (gate && minD(v.x, v.z) > (C.cell ? CAR_OFF : CAR_ON)) { if (C.cell) { put(C.cell, 'c/' + C.key, null); C.cell = null; } continue; }
    const cell = stickyCell(C.cell, v.x, v.z);
    if (cell !== C.cell) {
      if (C.cell) put(C.cell, 'c/' + C.key, null);
      C.cell = cell; C.last = cur; C.at = now;
      put(cell, 'c/' + C.key, { k: `${v.ti}|${v.color}|${v.patrol ? 1 : 0}`, d: packCar(cur.x, cur.z, cur.h, cur.sp, cur.w, cur.bits) });
    } else if (carDue(C.last, cur, now - C.at, farK(v.x, v.z))) {
      C.last = cur; C.at = now;
      put(cell, 'c/' + C.key + '/d', packCar(cur.x, cur.z, cur.h, cur.sp, cur.w, cur.bits));
    }
  }
  for (const [v, C] of pubCars) if (!live.has(v)) { if (C.cell) put(C.cell, 'c/' + C.key, null); pubCars.delete(v); }
  // heartbeat in every cell we have something in (the others only follow a host whose data is coming in)
  const inUse = new Set();
  for (const P of pubPeds.values()) if (P.cell) inUse.add(P.cell);
  for (const C of pubCars.values()) if (C.cell) inUse.add(C.cell);
  for (const G of pubGroups.values()) inUse.add(G.cell);
  // (only into a cell nothing else was written to for 3 s: any write there keeps us fresh on the others' screens)
  for (const c of upd.keys()) if (inUse.has(c) && cellsUsed.has(c)) cellsUsed.set(c, now);
  for (const c of inUse) if (!cellsUsed.has(c) || now - cellsUsed.get(c) > 3) { cellsUsed.set(c, now); put(c, 't', Math.round(net.now())); }
  for (const c of [...cellsUsed.keys()]) if (!inUse.has(c) && !upd.has(c)) { dropAmb(c); cellsUsed.delete(c); }
  for (const [cell, u] of upd) writeAmb(cell, u);
}
// what the others will have unpacked (rounded), so the next comparison is against the same numbers
function roundPed(c) { return unpackPed(packPed(c.x, c.z, c.h, c.vx, c.vz, c.pose, c.flags, c.shots)); }

// ---------- following everyone else's ----------
const inbox = new Map(); // `${cell}|${owner}` -> value (or null)
let inboxDirty = false;
net.handlers.amb = (cell, owner, val) => { inbox.set(cell + '|' + owner, val); inboxDirty = true; if (val) seen.set(owner, performance.now()); };
const mPeds = new Map(); // `${owner}/${id}` -> { w, owner, d, missing }
const mCars = new Map(); // `${owner}/${key}` -> { v, owner, d, missing }
const mGroups = new Map(); // `${owner}/${gid}` -> { g, owner, desc, missing }
let syncT = 0, syncN = 0;
function sync() {
  const want = { p: new Map(), c: new Map(), g: new Map() };
  for (const [k, val] of inbox) {
    if (!val) { inbox.delete(k); continue; }
    const owner = k.slice(k.indexOf('|') + 1);
    if (!net.group.has(owner) || owner === net.uid || !sharing()) continue;
    if (val.p) for (const id in val.p) { const e = val.p[id]; if (e && typeof e.d === 'string') want.p.set(owner + '/' + id, { owner, id, k: String(e.k || ''), d: e.d }); }
    if (val.c) for (const id in val.c) { const e = val.c[id]; if (e && typeof e.d === 'string') want.c.set(owner + '/' + id, { owner, id, k: String(e.k || ''), d: e.d }); }
    if (val.g) for (const id in val.g) { const e = val.g[id]; if (typeof e === 'string') want.g.set(owner + '/' + id, { owner, id, desc: e }); }
  }
  const nowMs = performance.now();
  // scenes first (their people are bound to them by member number)
  for (const [key, G] of want.g) {
    if (mGroups.has(key)) { mGroups.get(key).missing = 0; continue; }
    const [role, eid, s, side, seed] = G.desc.split('|');
    const g = mirrorScene({ role, eid: +eid, s: +s, side: +side, seed: +seed });
    mGroups.set(key, { g, owner: G.owner, missing: 0 });
  }
  for (const [key, M] of mGroups) if (!want.g.has(key)) {
    if (!M.missing) M.missing = nowMs;
    else if (nowMs - M.missing > 1500) {
      // whoever ran it left the game: one in front of us stays (ours now), the rest go
      if (M.g) { if (!net.players[M.owner] && visible(M.g.x, M.g.z)) adoptMirrorGroup(M.g); else dropMirrorGroup(M.g); }
      mGroups.delete(key);
    }
  }
  for (const [key, E] of want.p) {
    let M = mPeds.get(key);
    if (!M) {
      const [role, seed, gref, extra] = E.k.split('|'), D = unpackPed(E.d);
      let w = null;
      if (gref) { const [gid, i] = gref.split('.'); const G = mGroups.get(E.owner + '/' + gid); w = G && G.g ? G.g.members[+i] || null : null; if (w && w.nid) w = null; }
      if (!w) w = addMirror(role || 'walk', +seed || 1, D.x, D.z, D.h, extra || '');
      if (!w) continue;
      w.owner = E.owner; w.nid = E.id;
      M = { w, owner: E.owner, d: '', missing: 0 };
      mPeds.set(key, M);
    }
    M.missing = 0;
    if (M.d !== E.d) { M.d = E.d; const N = unpackPed(E.d); N.at = nowMs; M.w.net = N; }
  }
  for (const [key, M] of mPeds) {
    if (want.p.has(key) || !walkers.includes(M.w)) { if (!walkers.includes(M.w)) mPeds.delete(key); continue; }
    if (M.w.grp && M.w.grp.net) continue; // (a scene member: its scene above decides, keep or drop, all together)
    if (!M.missing) { M.missing = nowMs; continue; }
    if (nowMs - M.missing < 1200) continue; // (moving to the next cell: gone from one, not yet in the other)
    mPeds.delete(key);
    // whoever ran them left the game: keep the ones in front of us (they walk on as ours), the rest just go
    if (!net.players[M.owner] && visible(M.w.x, M.w.z) && !M.w.dead) adoptMirror(M.w); else if (M.w.mode === 'net') dropMirror(M.w);
  }
  for (const [key, E] of want.c) {
    let M = mCars.get(key);
    // knocked loose or carjacked here since the last look (freeTraffic cleared v.amb): no longer a mirror. Its record can
    // still come in for a moment; writing to the missing v.amb threw every sync and cut those frames short.
    if (M && (!M.v.amb || M.v.mode !== 'traffic')) { mCars.delete(key); M = null; }
    if (!M || !ctx.vehById.get(M.v.id) || M.v !== ctx.vehById.get(M.v.id)) {
      const id = E.id[0] === 't' ? 'a' + cleanUid(E.owner) + '_' + E.id : E.id;
      if ((gaveUp.get(id) || 0) > nowMs) continue; // just became a police unit here (claimPatrol in main.js)
      const [ti, color, patrol] = E.k.split('|').map(Number), D = unpackCar(E.d);
      let v = ctx.vehById.get(id);
      if (v && (v.mode !== 'traffic' || !v.amb) && (v === ctx.myVeh() || v.driver || v.localSim || v.mode === 'free' && v.netRec && v.netRec.d)) continue; // a player has it now
      if (!v) {
        if (!Number.isInteger(ti) || ti < 0 || ti >= ctx.typeCount) continue;
        v = makeVehicle(id, ti, Number.isFinite(color) ? color : 0xffffff, { x: D.x, z: D.z, h: D.h });
        ctx.add(v);
      }
      v.mode = 'traffic'; v.ag = null; v.remote = false; v.netRec = null; v.tgt = null; v.patrol = !!patrol; v.npcDriver = false;
      v.amb = { owner: E.owner };
      M = { v, owner: E.owner, d: '', missing: 0 };
      mCars.set(key, M);
    }
    M.missing = 0;
    if (M.d !== E.d) { M.d = E.d; const N = unpackCar(E.d); N.at = nowMs; M.v.amb.c = N; }
  }
  for (const [key, M] of mCars) {
    const v = M.v;
    if (!v.amb || v.mode !== 'traffic') { mCars.delete(key); if (v.amb) v.amb = null; continue; } // knocked loose / carjacked here: a normal car now
    if (want.c.has(key)) continue;
    if (!M.missing) { M.missing = nowMs; continue; }
    if (nowMs - M.missing < 1200) continue;
    mCars.delete(key);
    if (v === ctx.myVeh()) { v.amb = null; continue; }
    if (!net.players[M.owner] && visible(v.x, v.z)) { v.amb = null; if (!joinTraffic(v)) ctx.remove(v); }
    else { v.amb = null; ctx.remove(v); }
  }
}
function visible(x, z) { const c = ctx.cam(); const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1; return d < 150 && (dx * c.fx + dz * c.fz) / d > 0.2; }
// every frame: mirrored traffic drives along the arc it was sent with, easing out the error
function followCars(dt) {
  const nowMs = performance.now();
  for (const M of mCars.values()) {
    const v = M.v, c = v.amb && v.amb.c;
    if (!c || v.mode !== 'traffic') continue;
    const P = carPredict(c, (nowMs - c.at) / 1000);
    const ex = P.x - v.x, ez = P.z - v.z;
    if (ex * ex + ez * ez > 400 || !v.ambSeen) { v.x = P.x; v.z = P.z; v.h = P.h; v.ambSeen = true; }
    else { const k = Math.min(1, dt * 3); v.x += ex * k; v.z += ez * k; v.h += angDiff(v.h, P.h) * Math.min(1, dt * 6); }
    const ox = v.prevX ?? v.x, oz = v.prevZ ?? v.z;
    v.vx = dt > 0 ? (v.x - ox) / dt : 0; v.vz = dt > 0 ? (v.z - oz) / dt : 0; v.prevX = v.x; v.prevZ = v.z;
    if (Math.hypot(v.vx, v.vz) > 40) { v.vx = Math.sin(v.h) * c.sp; v.vz = Math.cos(v.h) * c.sp; }
    v.speed = c.sp; v.braking = !!(c.bits & 1); v.signal = c.bits & 2 ? -1 : c.bits & 4 ? 1 : 0;
    if (c.bits & 8) v.alarmUntil = Math.max(v.alarmUntil || 0, nowMs / 1000 + 2);
    v.y = W.groundHeight(v.x, v.z, Number.isFinite(v.y) && v.ambY ? v.y + 2 : Infinity); v.ambY = true; // under an overpass stays under (the deck counts as a roof)
    alignToGround(v, dt);
  }
}
// A mirrored car that turned into something else here (a patrol car the host sent after a suspect: police.js now
// draws it): its record may still come in for a moment, and must not build a second copy of it.
const gaveUp = new Map();
export function released(id) { const t = performance.now(); for (const [k, at] of gaveUp) if (at < t) gaveUp.delete(k); gaveUp.set(id, t + 4000); }
// patrol cars in someone else's traffic still see your crimes (wanted.js)
export function patrolMirrors() {
  const out = [];
  for (const M of mCars.values()) { const v = M.v; if (v.patrol && v.mode === 'traffic' && v.amb) out.push({ x: v.x, y: v.y + 1.5, z: v.z, h: v.h, heli: false, range: 55, fov: 2.0 }); }
  return out;
}
// You hurt someone another player simulates: they get it and run the reaction; it comes back with their next update.
export function hitMirror(w, dmg, dx, dz, force, hy) {
  if (!w.owner || !w.nid) return;
  sendEvent('pedHit', { o: w.owner, id: w.nid, dmg: r1(dmg), dx: r2(dx), dz: r2(dz), f: r1(force), hy: r2(hy) });
}
// ...and the other way round: someone hurt one of ours
export function pedHitEvent(e) {
  if (e.o !== net.uid) return null;
  for (const w of walkers) if (w.nid === e.id && w.mode !== 'net') return w;
  return null;
}

export function updateAmb(dt) {
  if (!ctx) return;
  publish(dt);
  // new data: looked at within 0.1 s; nothing new: twice a second anyway (for the ones that went missing)
  if ((syncT -= dt) <= 0) { syncT = 0.1; if (inboxDirty || ++syncN % 5 === 0) { inboxDirty = false; sync(); } }
  followCars(dt);
}
export const stats = () => ({ pubPeds: [...pubPeds.values()].filter((P) => P.cell).length, pubCars: [...pubCars.values()].filter((C) => C.cell).length, mirrorPeds: mPeds.size, mirrorCars: mCars.size, groups: mGroups.size, cells: cellsUsed.size, mirroring: mirroring() });
