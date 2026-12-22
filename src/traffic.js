// Ambient traffic on the Quad Cities' real road graph (interstates with semis, quiet country roads). Alone you simulate
// your own traffic around you; in an online group the group host runs it around every player in the group and the
// others follow the host's cars (ambnet.js). A car somebody interacts with becomes a normal shared vehicle. Cars follow lanes with the IDM car-following
// model, obey traffic lights (shared clock, so every player sees the same lights), take turns at
// all-way stops, respect one-way streets, turn through junctions on smooth curves, change lanes,
// pass blockages, pull over for sirens and floor it away from gunfire.
import * as THREE from 'three';
import { density, busy, hourly, streetKind } from './density.js';
import * as W from './world.js';
import { G, pointOnEdge, canGo, district, kerbParking, PARK_W, PARK_GAP } from './city/data.js';
import { nodeRadius, junction } from './city/tile.js';
import * as fx from './fx.js';
import { spotClear } from './carspace.js';
import { typeIn } from './carmodel.js';
import { makeVehicle, V, CAR_COLORS, alignToGround, parkedColor } from './vehicles.js';
import { angDiff } from './util.js';
import { geometryOf } from './assets.js';
import { streetMat } from './partmat.js';
import { sky, dayAt } from './daynight.js';

export const traffic = [];
let scene, ctx;
let spawnT = 0, nextId = 0;
const N = () => G.nodes;
const hash = (n) => { const s = Math.sin(n * 91.345 + 7.13) * 43758.5453; return s - Math.floor(s); };

export function initTraffic(s, c) { scene = s; ctx = c; initSignals(); }

// ---------- lanes ----------
// lateral offset (along the a->b right-hand normal) of lane `lane` for travel direction dir
// (kept clear of the side or sides cars park on: city/data.js kerbParking)
function laneOffset(e, dir, lane) {
  const lanes = Math.max(1, e.lf + e.lb), pk = kerbParking(e), side = PARK_W + PARK_GAP;
  const lw = Math.max(2.1, pk === 1 ? Math.min(3.3, (e.width - side - 0.2) / lanes) : (e.width - pk * side) / lanes);
  const c0 = ((e.lb - e.lf) * lw) / 2 + (pk === 1 ? e.pkS * (e.width / 2 - side - (lanes * lw) / 2) : 0);
  return dir > 0 ? c0 + (lane + 0.5) * lw : c0 - (lane + 0.5) * lw;
}
const lanesOf = (e, dir) => Math.max(1, dir > 0 ? e.lf : e.lb);
const startNode = (e, dir) => (dir > 0 ? e.a : e.b);
const endNode = (e, dir) => (dir > 0 ? e.b : e.a);
// how far back from node k a lane on edge e ends: the paved junction's edge for that leg (tile.js trims a short leg to
// under half its length, so two junctions close together never overlap; the old one-radius-for-every-leg trim ran past
// the middle of a short link, and cars cut straight across the corner from one junction to the next)
const trimE = (e, k) => {
  if (G.adj[k].length < 3) return 0;
  const J = junction(k), t = J ? J.trim.get(e.id) ?? J.r : nodeRadius(k);
  return Math.min(t + 0.6, e.len * 0.46);
};
const RANK = { motor: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, minor: 2, residential: 1, service: 0, track: 0 };
function edgePose(e, dir, s, off) {
  const p = pointOnEdge(e, dir > 0 ? s : e.len - s);
  return { x: p.x - Math.cos(p.h) * off, z: p.z + Math.sin(p.h) * off, h: dir > 0 ? p.h : p.h + Math.PI, y: p.y };
}

// ---------- traffic lights: two phases per junction on the shared clock ----------
// green 21 s, amber 3 s, then 2 s with both ways red before the other way's green (offset 26 of 52)
const CYCLE = 52;
export function signalState(k, heading, tSec) {
  const e0 = G.edges[G.adj[k][0]], ax = Math.atan2(e0.pts[2] - e0.pts[0], e0.pts[3] - e0.pts[1]);
  const d = Math.abs(angDiff(ax, heading)) % Math.PI, group = d > Math.PI / 4 && d < (3 * Math.PI) / 4 ? 1 : 0;
  const ph = (tSec + hash(k) * CYCLE) % CYCLE, p = group ? (ph + 26) % CYCLE : ph;
  return p < 21 ? 'g' : p < 24 ? 'y' : 'r';
}

// ---------- picking cars ----------
const pick = (all, r) => { const list = all.filter(([v]) => typeIn(v)); let t = 0; for (const [, w] of list) t += w; let x = r * t; for (const [v, w] of list) { x -= w; if (x <= 0) return v; } return list[0][0]; };
function chooseType(x, z, night, r, e = null) {
  const k0 = streetKind(x, z), d = k0 === 'downtown' ? 'downtown' : k0 === 'strip' || k0 === 'river' || k0 === 'campus' ? 'village' : district(x, z);
  // interstates: semis (the box truck stands in until there's a tractor-trailer type) among the cars
  const day = !night, school = day && schoolRun();
  if (e && (e.cls === 'motor' || e.cls === 'trunk') && d !== 'downtown') return pick([[V.SEMI, 6], [V.TRUCK, 2.5], [V.SEDAN, 6], [V.SUV, 6], [V.PICKUP, 5], [V.MINIVAN, 2], [V.VAN, 2], [V.BUS, 0.4], [V.SPORTS, 0.5],
    [V.WAGON, 1.2], [V.COMPACT, 1], [V.LUXURY, 0.8], [V.DUALLY, 1], [V.RV, 0.8], [V.PARCEL, day ? 0.8 : 0.2], [V.SUPERCAR, 0.15], [V.COUPE, 0.6],
    [V.CROSSOVER, 4], [V.COMPSEDAN, 3], [V.FULLSUV, 2], [V.EVSEDAN, 1], [V.SEDAN90, 1], [V.WORKVAN, day ? 0.8 : 0.2], [V.CARGOVAN, 0.6], [V.DUMP, day ? 0.5 : 0],
    [V.MIXER, day ? 0.3 : 0], [V.ROLLBACK, 0.3], [V.STAKE, day ? 0.4 : 0], [V.SHUTTLE, 0.3], [V.GT, 0.15], [V.SPORTBIKE, 0.3], [V.CRUISER, 0.3], [V.HOTHATCH, 0.4], [V.PONY, 0.3]], r);
  // country roads: pickups, farm trucks, tractors and the odd combine (by day), quads and dirt bikes
  if (d === 'rural') return pick([[V.PICKUP, 10], [V.TRUCK, 1.2], [V.SUV, 4], [V.SEDAN, 3], [V.VAN, 0.6], [V.MUSCLE, 0.4], [V.BIKE, 0.3],
    [V.TRACTOR, day ? 2.5 : 0.2], [V.COMBINE, day ? 0.5 : 0], [V.DUALLY, 2.5], [V.LIFTED, 1.2], [V.OFFROAD, 1], [V.SEMI, 1.2], [V.ATV, day ? 0.5 : 0.1],
    [V.DIRTBIKE, 0.4], [V.SCHOOLBUS, school ? 1.2 : 0], [V.WAGON, 0.8], [V.CLASSIC, 0.2], [V.RV, 0.4],
    [V.OLDPICKUP, 4], [V.FARMTRUCK, day ? 3 : 1], [V.BEATER, 1.5], [V.SUV90, 2], [V.CROSSOVER, 2], [V.FULLSUV, 1.5], [V.SEDAN90, 1], [V.KEITRUCK, day ? 0.6 : 0.1],
    [V.STAKE, day ? 1 : 0.1], [V.DUMP, day ? 0.6 : 0], [V.MIXER, day ? 0.3 : 0], [V.CRUISER, 0.4], [V.RALLY, 0.15], [V.DONK, 0.1]], r);
  const everyday = [[V.SEDAN, 10], [V.HATCH, 5], [V.SUV, 8], [V.PICKUP, d === 'north' || d === 'west' ? 7 : 4], [V.MINIVAN, 3], [V.SPORTS, 1], [V.TAXI, d === 'downtown' ? 3 : 0.3], [V.VAN, 1.5], [V.TRUCK, d === 'riverfront' ? 2 : 0.7], [V.BUS, d === 'downtown' ? 1 : 0.3],
    [V.COMPACT, d === 'downtown' || d === 'village' ? 3 : 1.5], [V.WAGON, 1.5], [V.COUPE, 1.2], [V.LUXURY, d === 'hilltop' || d === 'downtown' ? 1.2 : 0.6], [V.OFFROAD, 0.9], [V.DUALLY, d === 'north' || d === 'west' || d === 'town' ? 0.8 : 0.3], [V.LIFTED, 0.4],
    [V.CROSSOVER, 7], [V.COMPSEDAN, d === 'downtown' || d === 'village' ? 5 : 4], [V.FULLSUV, d === 'hilltop' ? 3 : 2], [V.EVSEDAN, d === 'hilltop' || d === 'downtown' ? 1.5 : 0.8],
    [V.SEDAN90, 2], [V.BEATER, d === 'riverfront' || d === 'town' ? 1.2 : 0.6], [V.SUV90, 1.2], [V.OLDPICKUP, d === 'north' || d === 'west' ? 1.5 : 0.6], [V.HOTHATCH, 0.8],
    [V.CARGOVAN, 0.8], [V.WORKVAN, night ? 0.3 : 1.2]];
  const work = night ? [] : [[V.GARBAGE, 0.35], [V.TOW, 0.3], [V.PARCEL, 0.9], [V.SEMI, d === 'riverfront' ? 0.6 : 0.15], [V.SCHOOLBUS, school ? 1.4 : 0], [V.ICECREAM, summerAfternoon() ? 0.6 : 0.05],
    [V.DUMP, 0.35], [V.MIXER, 0.3], [V.BUCKET, 0.3], [V.ROLLBACK, 0.3], [V.STAKE, 0.3], [V.SHUTTLE, d === 'downtown' ? 0.5 : 0.15]];
  const fun = [[V.MUSCLE, 0.6], [V.CONVERTIBLE, 0.5], [V.LIMO, d === 'downtown' ? 0.4 : 0.1], [V.MONSTER, 0.08], [V.BIKE, 0.7], [V.SCOOTER, d === 'village' || d === 'downtown' ? 0.5 : 0.1],
    [V.SUPERCAR, d === 'downtown' || d === 'hilltop' ? 0.25 : 0.08], [V.CLASSIC, 0.3], [V.YACHT, 0.3], [V.HEARSE, 0.06], [V.RV, 0.15], [V.DIRTBIKE, 0.15], [V.GOLFCART, d === 'village' ? 0.15 : 0],
    [V.MUSCLE70, 0.4], [V.PONY, 0.6], [V.GT, d === 'downtown' || d === 'hilltop' ? 0.3 : 0.1], [V.VROADSTER, 0.15], [V.RALLY, 0.1], [V.DRIFT, 0.3], [V.LOWRIDER, 0.25], [V.DONK, 0.2],
    [V.STRETCHSUV, d === 'downtown' ? 0.25 : 0.05], [V.PARTYBUS, night ? 0.3 : 0.05], [V.CRUISER, 0.5], [V.SPORTBIKE, 0.5]];
  return pick([...everyday, ...work, ...fun], r);
}
// The game clock (daynight.js, the same sky for everyone): school buses run on weekday mornings and afternoons (game
// days 6 and 7 of each week are the weekend), the ice cream truck on afternoons.
const gameDay = () => dayAt(Date.now());
function schoolRun() { const h = sky.hour; return gameDay() % 7 < 5 && ((h >= 6.5 && h < 9) || (h >= 14.5 && h < 17)); }
function summerAfternoon() { return sky.hour >= 12 && sky.hour < 20 && !sky.snowing && sky.rain < 0.3; }
// police on patrol: the county sheriff out in the country, city cruisers, SUVs and the odd interceptor in town
export function patrolType(x, z, r) { return district(x, z) === 'rural' ? (r < 0.8 ? V.SHERIFF : V.POLICE_SUV) : r < 0.5 ? V.POLICE : r < 0.85 ? V.POLICE_SUV : V.INTERCEPTOR; }
function colorFor(ti, r) {
  if (ti === V.TAXI) return 0xf2c230;
  if (ti === V.BUS) return 0x1f5fa8;
  if (ti === V.LIMO) return r < 0.7 ? 0x111214 : 0xf2f2f0;
  if (ti === V.GARBAGE) return 0x2e7d32;
  if (ti === V.TOW) return 0xf9a825;
  if (ti === V.MONSTER) return [0x7cb342, 0xe53935, 0x1e88e5][Math.floor(r * 3)];
  if (ti === V.MUSCLE) return [0xc62828, 0x1565c0, 0xf9a825, 0x111111, 0x2e7d32][Math.floor(r * 5)];
  return parkedColor(ti, r);
}

// A parked car whose owner just got in: pull out into the nearest lane and join the traffic.
export function joinTraffic(v, check = false) {
  const q = W.nearestEdge(v.x, v.z, 30, (e) => drivable(e));
  if (!q) return false;
  const e = q.e, dirs = []; if (e.lf > 0) dirs.push(1); if (e.lb > 0) dirs.push(-1); if (!dirs.length) return false;
  const fwd = Math.cos(angDiff(v.h, q.h)) >= 0 ? 1 : -1;
  const dir = dirs.includes(fwd) ? fwd : dirs[0], lane = lanesOf(e, dir) - 1;
  const sAlong = dir > 0 ? q.s : e.len - q.s, off = laneOffset(e, dir, lane);
  // (a parked car pulling out waits for a gap: check = true)
  if (check && !laneClear(v, { e, dir, s: Math.max(1, Math.min(e.len - 1, sAlong)), speed: 0 }, lane, ctx.vehicles())) return false;
  v.mode = 'traffic'; v.npcDriver = false; v.localSim = false;
  v.ag = { e, dir, lane, s: Math.max(1, Math.min(e.len - 1, sAlong)), off: off * 1.6, offT: off, speed: 0, phase: 'edge', temper: 0.9, next: null, blockT: 0.6, honkT: 0, drunk: false, ...AG_LATE };
  // (someone just got in: the door, the belt, the key. Nobody pulls away the moment they sit down; Dain 2026-12-22)
  if (Math.abs(v.speed || 0) < 1 && Math.hypot(v.vx || 0, v.vz || 0) < 1) { v.ag.startT = 1.5 + Math.random() * 1.1; v.ag.crank = v.T.ebike ? 0 : 1; }
  traffic.push(v);
  return true;
}
// ---------- spawning ----------
const drivable = (e) => e.cls !== 'service' && e.cls !== 'track' && e.len > 25;
function trySpawn(fx, fz, R, cam, night, patrol = false) {
  const ids = [...W.edgesNear(fx, fz, R)];
  for (let tries = 0; tries < 12; tries++) {
    const e = G.edges[ids[Math.floor(Math.random() * ids.length)]];
    if (!e || !drivable(e)) continue;
    const dirs = []; if (e.lf > 0) dirs.push(1); if (e.lb > 0) dirs.push(-1); if (!dirs.length) continue;
    const dir = dirs[Math.floor(Math.random() * dirs.length)], lane = Math.floor(Math.random() * lanesOf(e, dir));
    const s0 = trimE(e, startNode(e, dir)), s1 = e.len - trimE(e, endNode(e, dir)); if (s1 - s0 < 12) continue;
    const s = s0 + 4 + Math.random() * (s1 - s0 - 8), off = laneOffset(e, dir, lane), p = edgePose(e, dir, s, off);
    const d = Math.hypot(p.x - fx, p.z - fz);
    if (d > R || d < 90) continue;
    // appear out of sight: behind the camera or far away
    if (cam && d < 220) { const dx = p.x - cam.x, dz = p.z - cam.z, l = Math.hypot(dx, dz) || 1; if ((dx * cam.fx + dz * cam.fz) / l > 0.35) continue; }
    if (ctx.vehicles().some((v) => Math.abs(v.x - p.x) < 14 && Math.abs(v.z - p.z) < 14)) continue;
    const r = Math.random(), ti = patrol ? patrolType(p.x, p.z, r) : chooseType(p.x, p.z, night, r, e);
    if (!spotClear(ctx.vehicles(), p.x, p.z, p.h, ti, { margin: 2, y: p.y })) continue; // (never inside or nose to tail with another car)
    const v = makeVehicle(ctx.newId ? ctx.newId('t') : 't' + nextId++, ti, patrol ? 0xffffff : colorFor(ti, Math.random()), { x: p.x, z: p.z, h: p.h });
    v.mode = 'traffic'; v.patrol = patrol;
    v.ag = { e, dir, lane, s, off, offT: off, speed: e.speed * 0.6, phase: 'edge', temper: 0.85 + Math.random() * 0.25, next: null, blockT: 0, honkT: 0, drunk: night && Math.random() < 0.05, ...AG_LATE };
    ctx.add(v);
    traffic.push(v);
    return true;
  }
  return false;
}

// ---------- route choice at a junction ----------
// fit(turn): only ways the car can take from the lane it's in (a car that couldn't get over in time goes the way its
// lane goes, rather than turning across the cars beside it)
function chooseNext(ag, fit = null) {
  const k = endNode(ag.e, ag.dir), inH = edgePose(ag.e, ag.dir, ag.e.len, 0).h;
  const opts = [];
  for (const id of G.adj[k]) {
    const e2 = G.edges[id];
    if (e2 === ag.e || !canGo(e2, k) || N().closed[e2.a === k ? e2.b : e2.a] && e2.len < 30) continue;
    const dir = e2.a === k ? 1 : -1, outH = edgePose(e2, dir, 0, 0).h, turn = angDiff(inH, outH);
    if (fit && !fit(turn)) continue;
    let w = e2.cls === 'service' ? 0.05 : e2.cls === 'residential' ? 0.6 : 1;
    w *= Math.abs(turn) < 0.5 ? 2.2 : 1;
    if (ag.goal) { const p = edgePose(e2, dir, e2.len, 0), d0 = Math.hypot(ag.goal.x - edgePose(e2, dir, 0, 0).x, ag.goal.z - edgePose(e2, dir, 0, 0).z), d1 = Math.hypot(ag.goal.x - p.x, ag.goal.z - p.z); w *= d1 < d0 - 5 ? 12 : d1 < d0 + 5 ? 1 : 0.15; } // (ag.goal: a car on a route, robtargets.js's armored truck: turns that close in on it win)
    opts.push([{ e: e2, dir, turn }, w]);
  }
  if (!opts.length) return fit ? null : { e: ag.e, dir: -ag.dir, turn: Math.PI, uturn: true }; // dead end or road closed: turn around
  return pick(opts, Math.random());
}
function laneFor(next, curLane) {
  const n = lanesOf(next.e, next.dir);
  if (next.turn > 0.5) return n - 1 - 0; // right turn: kerb lane is the last one
  if (next.turn < -0.5) return 0;
  return Math.min(curLane, n - 1);
}
// cubic curve through the junction
function makeTurn(ag, k) { ag.turn = turnPath(ag, k, ag.next); ag.turn.t0 = ++turnSeq; ag.phase = 'turn'; }
function turnPath(ag, k, nx) {
  const lane = nx.uturn ? 0 : laneFor(nx, ag.lane);
  const p0 = edgePose(ag.e, ag.dir, ag.s, ag.off), s2 = trimE(nx.e, startNode(nx.e, nx.dir)), off2 = laneOffset(nx.e, nx.dir, lane), p3 = edgePose(nx.e, nx.dir, s2, off2);
  const L = Math.hypot(p3.x - p0.x, p3.z - p0.z);
  // A real turn follows the kerb's arc: both handles point at the corner where the in lane and the out lane meet
  // (0.55 of the way there makes a near-circular quarter), so the car stays in its lane round the corner instead of
  // cutting the diagonal. Straight across (or lanes too close to parallel to meet) it's a gentle S of the lane offset.
  const d0x = Math.sin(p0.h), d0z = Math.cos(p0.h), d3x = Math.sin(p3.h), d3z = Math.cos(p3.h);
  const cr = d0x * d3z - d0z * d3x, rx = p3.x - p0.x, rz = p3.z - p0.z;
  let k0 = nx.uturn ? 6 : L * 0.4, k3 = k0;
  if (!nx.uturn && Math.abs(cr) > 0.25) {
    const t = (rx * d3z - rz * d3x) / cr, u = (rx * d0z - rz * d0x) / cr; // p0 + t d0 = p3 - u d3
    if (t > 0.3 && u > 0.3 && t < L * 2.5 && u < L * 2.5) { k0 = t * 0.55; k3 = u * 0.55; }
  }
  const P = [[p0.x, p0.z], [p0.x + d0x * k0, p0.z + d0z * k0], [p3.x - d3x * k3, p3.z - d3z * k3], [p3.x, p3.z]];
  let len = 0, px = p0.x, pz = p0.z; const tab = [0]; // arc length at t = i / 10 (so the car moves along it at an even speed)
  for (let i = 1; i <= 10; i++) { const q = bez(P, i / 10); len += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; tab.push(len); }
  // how fast round it: about 0.3 g sideways (a straight-on crossing keeps the road's speed)
  const ang = Math.abs(angDiff(p0.h, p3.h)), R = ang > 0.3 ? len / ang : Infinity;
  return { P, tab, len: Math.max(0.5, len), u: 0, node: k, lane, s2, off2, t0: 0, vmax: nx.uturn ? 4 : Math.max(4.5, Math.min(14, Math.sqrt(3 * R))) };
}
// Is the way through the junction clear? Points along the path I'd take, against every car near it: one standing or
// crossing on it blocks me (one driving off along it, the way I'm going, doesn't: I just follow it).
function pathClear(v, ag, k, nx, others) {
  const t = turnPath(ag, k, nx), P = t.P, wid = v.T.wid / 2 + 0.35;
  for (let i = 0; i < others.length; i++) {
    const o = others[i]; if (o === v || o.sinkT > 0) continue;
    if (o.ag && o.ag.phase === 'edge' && o.ag.held && o.ag.speed < 0.5) continue; // (waiting at its own line: it won't pull out in front of me)
    if (Math.abs(o.x - P[0][0]) > 45 || Math.abs(o.z - P[0][1]) > 45) continue;
    const ofx = Math.sin(o.h), ofz = Math.cos(o.h), ol = o.T.len / 2 + 0.25, ow = o.T.wid / 2;
    const osp = o.ag ? o.ag.speed : Math.hypot(o.vx || 0, o.vz || 0);
    for (let j = 2; j <= 10; j += 2) {
      const q = bez(P, j / 10), q2 = bez(P, Math.min(1, j / 10 + 0.05)), dx = q[0] - o.x, dz = q[1] - o.z;
      const al = dx * ofx + dz * ofz, la = dx * ofz - dz * ofx;
      if (Math.abs(al) > ol + wid || Math.abs(la) > ow + wid) continue;
      // moving off along my path, my way: I follow it (the car-following keeps the gap)
      const tx = q2[0] - q[0], tz = q2[1] - q[1], tl = Math.hypot(tx, tz) || 1;
      if (osp > 1.5 && (ofx * tx + ofz * tz) / tl > 0.6) break;
      return false;
    }
  }
  return true;
}
// a driver's later fields, declared up front (undefined: reads unchanged) so every agent keeps one hidden class
// (the timers start at 0, not undefined: a field that held undefined keeps every number written to it as a new heap
// object, so each car made a few hundred bytes of garbage a frame; 0 reads the same everywhere they are used)
const AG_LATE = { light: undefined, turn: undefined, panicT: 0, yieldT: 0, passT: 0, passShift: 0, stuckT: 0, ghostT: 0, stopDone: undefined, waitT: 0, laneT: 0, giveT: 0, boxT: 0, react: 0, startT: 0, crank: 0, sigT: 0, sigD: 0, pathT: 0, held: false, holdT: 0, parkT: 0, stopAt: undefined, hazard: false };
// is a person (now, or where they'll be in a second) within r of the part of turn t still ahead?
function onCurve(t, o, r) {
  const k0 = arcT(t, t.u), r2 = r * r;
  for (let i = 0; i <= 6; i++) {
    const q = bez(t.P, k0 + (1 - k0) * (i / 6));
    for (let j = 0; j < 2; j++) {
      const px = o.x + (j ? (o.vx || 0) * 1.3 : 0), pz = o.z + (j ? (o.vz || 0) * 1.3 : 0), dx = q[0] - px, dz = q[1] - pz;
      if (dx * dx + dz * dz < r2) return true;
    }
  }
  return false;
}
// the curve parameter at arc length u along a turn
function arcT(t, u) {
  const tab = t.tab; if (!tab) return Math.min(1, u / t.len);
  let i = 1; while (i < 10 && tab[i] < u) i++;
  const a = tab[i - 1], b = tab[i];
  return Math.min(1, (i - 1 + (b > a ? (u - a) / (b - a) : 0)) / 10);
}
function bez(P, t) { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]]; }

// ---------- per frame ----------
let turnSeq = 0;
const queues = new Map(); // all-way stop arrival order: node -> [vehicle]
const turningAt = (k, me) => traffic.some((o) => o !== me && o.ag && o.ag.phase === 'turn' && o.ag.turn.node === k); // o.ag is null for a patrol car that just joined a chase
export function bumpTraffic(v) { if (v.ag) { v.ag.speed = 0; v.ag.blockT = Math.max(v.ag.blockT, 1); } }
export function scareTraffic(x, z, r) { for (const v of traffic) if (v.ag && Math.hypot(v.x - x, v.z - z) < r) v.ag.panicT = 10 + Math.random() * 6; }

// obs: [{x, z, r, person, speed}] things to stop for. sirens: [{x, z}] emergency vehicles with sirens on.
// opts.foci: [{x, z, cam}] where traffic is wanted (default: just focus/cam). A group host passes every player in its
// group; bunched players share one lot of traffic, players far apart get one each (at most three).
let spawnI = 0;
// Is lane `lane` (my edge, my way) free for me to move into here? Nothing within a car and a bit alongside, nothing just
// ahead, and nothing coming up behind faster than I'd get out of its way.
function laneClear(v, ag, lane, others) {
  const off = laneOffset(ag.e, ag.dir, Math.min(lane, lanesOf(ag.e, ag.dir) - 1)), p = edgePose(ag.e, ag.dir, ag.s, off);
  const fx = Math.sin(p.h), fz = Math.cos(p.h), L = v.T.len;
  for (let i = 0; i < others.length; i++) {
    const o = others[i]; if (o === v || o.sinkT > 0) continue;
    const ax = o.x - p.x, az = o.z - p.z; if (Math.abs(ax) > 45 || Math.abs(az) > 45) continue;
    const along = ax * fx + az * fz, lat = Math.abs(ax * fz - az * fx);
    // (a car still gliding over into that same lane counts as in it: two cars merging into one gap overlapped)
    const into = o.ag && o.ag.phase === 'edge' && o.ag.e === ag.e && o.ag.dir === ag.dir && o.ag.lane === lane;
    if (!into && lat > 1.4 + (o.T ? o.T.wid / 2 : 1)) continue;
    const osp = o.ag ? o.ag.speed : (o.vx || 0) * fx + (o.vz || 0) * fz, ol = o.T ? o.T.len / 2 : 2.3;
    if (along > -(L / 2 + ol + 3 + Math.max(0, osp - ag.speed) * 2.5) && along < L / 2 + ol + 4 + ag.speed * 0.6) return false;
  }
  return true;
}
// Someone coming the other way into junction k that a left turn across their path would cut up (a car turning left
// from the far side passes me: no conflict; a car stopped at its line isn't coming).
function oncoming(v, ag, k, others) {
  const Nn = N(), nx = Nn.x[k], nz = Nn.z[k];
  for (let i = 0; i < others.length; i++) {
    const o = others[i]; if (o === v || o.sinkT > 0) continue;
    if (Math.abs(o.x - nx) > 70 || Math.abs(o.z - nz) > 70 || Math.cos(o.h - v.h) > -0.6) continue;
    const oag = o.ag;
    if (oag) {
      if (oag.phase === 'turn') { if (oag.turn.node === k && !(oag.next && oag.next.turn < -0.5)) return true; continue; }
      if (endNode(oag.e, oag.dir) !== k || (oag.next && oag.next.turn < -0.5)) continue;
      const d = oag.e.len - trimE(oag.e, k) - oag.s - o.T.len / 2;
      if (oag.speed > 1.2 && d < 4 + oag.speed * 4) return true;
    } else {
      const sp = Math.hypot(o.vx || 0, o.vz || 0); if (sp < 1.5) continue;
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * o.vx + dz * o.vz) / d > 0.5 * sp && d < 10 + sp * 4) return true;
    }
  }
  return false;
}
// a car close ahead in the oncoming lane (before pulling out round a blockage on a two-way street)
function oncomingNear(v, ag, others) {
  const fx = Math.sin(v.h), fz = Math.cos(v.h);
  for (let i = 0; i < others.length; i++) {
    const o = others[i]; if (o === v) continue;
    const ax = o.x - v.x, az = o.z - v.z, along = ax * fx + az * fz;
    if (along < -5 || along > 45 || Math.abs(ax * fz - az * fx) > 6) continue;
    if (Math.cos(o.h - v.h) < -0.5) return true; // (moving or queued: either way that lane isn't free)
  }
  return false;
}
// At a junction with no signs: give way when a car on a bigger road is about to come through.
function giveWay(v, ag, k, others) {
  const mine = RANK[ag.e.cls] ?? 1, Nn = N(), nx = Nn.x[k], nz = Nn.z[k];
  for (let i = 0; i < others.length; i++) {
    const o = others[i], oag = o.ag; if (o === v || !oag || o.sinkT > 0) continue;
    if (Math.abs(o.x - nx) > 60 || Math.abs(o.z - nz) > 60) continue;
    if (oag.phase === 'turn') { if (oag.turn.node === k && Math.cos(o.h - v.h) < 0.7) return true; continue; }
    if (oag.e === ag.e || endNode(oag.e, oag.dir) !== k || (RANK[oag.e.cls] ?? 1) <= mine) continue;
    const d = oag.e.len - trimE(oag.e, k) - oag.s - o.T.len / 2;
    if (d < 3 + oag.speed * 3.5 && oag.speed > 1) return true;
  }
  return false;
}
// No room on the far side of the junction for my whole car (the queue there reaches back to it).
function exitBlocked(v, ag, nx) {
  const s2 = trimE(nx.e, startNode(nx.e, nx.dir)), need = s2 + v.T.len + 2;
  if (nx.e.len - s2 - trimE(nx.e, endNode(nx.e, nx.dir)) < v.T.len + 4) return false; // (a stub between two junctions: just follow through)
  const lane = laneFor(nx, ag.lane), multi = lanesOf(nx.e, nx.dir) > 1;
  for (let i = 0; i < traffic.length; i++) {
    const o = traffic[i], oag = o.ag; if (o === v || !oag) continue;
    if (oag.phase === 'edge' && oag.e === nx.e && oag.dir === nx.dir) { if ((!multi || oag.lane === lane) && oag.s - o.T.len / 2 < need && oag.speed < 2.5) return true; }
    else if (oag.phase === 'turn' && oag.next && oag.next.e === nx.e && oag.next.dir === nx.dir && oag.speed < 1) return true;
  }
  return false;
}
// The nearest car, person or obstacle in my lane within 55 m ahead (more at speed): AHEAD.gap (m, Infinity = nothing), its speed, whether
// it's a person, and a stopped non-traffic vehicle to pass. A small function of its own so V8 optimises it early (this
// loop runs ~2,000 times a frame downtown; in the big per-car loop its numbers were boxed: ~120 KB of garbage a frame).
const AHEAD = { gap: 60.5, lead: 0.5, person: false, blocker: null, obj: null, fixedP: false };
// Vehicles bucketed into 64 m cells once a frame (parked cars included there are hundreds of them), so each car only
// looks at the cells its 55 m look-ahead crosses instead of every vehicle (same result: anything whose middle is in that
// strip is in those cells). The arrays are reused frame to frame.
// (review PRF-09) The cells hold indices, and each vehicle's numbers the look-ahead reads (place, heading, size, speed)
// are copied once a frame into flat arrays: read from the vehicle objects (many shapes, and their type tables more)
// every pair, each number came back boxed, ~2 KB of garbage per car a frame downtown. A traffic car writes its new
// place back as it moves (gSync), so the cars after it in the loop see it where it is now, as before.
const GCELL = 64, grid = new Map(), near = [], gObj = [], gIdx = new Map();
let gN = 0, GX = new Float64Array(256), GZ = new Float64Array(256), GH = new Float64Array(256), GL = new Float64Array(256), GW = new Float64Array(256), GS = new Float64Array(256), GK = new Uint8Array(256);
// The things to stop for (obs: the player, people, bodies, debris, closed crossings, trains: objects of half a dozen
// shapes) are copied into flat arrays once a frame too, for the same reason (every traffic car reads every one).
let oN = 0, OX = new Float64Array(128), OZ = new Float64Array(128), OR = new Float64Array(128), OHL = new Float64Array(128), OH = new Float64Array(128), OVX = new Float64Array(128), OVZ = new Float64Array(128), OSP = new Float64Array(128), OF = new Uint8Array(128);
function obsCache(obs) {
  oN = obs.length;
  if (oN > OX.length) {
    const m = Math.max(oN, OX.length * 2);
    OX = new Float64Array(m); OZ = new Float64Array(m); OR = new Float64Array(m); OHL = new Float64Array(m); OH = new Float64Array(m); OVX = new Float64Array(m); OVZ = new Float64Array(m); OSP = new Float64Array(m); OF = new Uint8Array(m);
  }
  for (let i = 0; i < oN; i++) {
    const o = obs[i];
    OX[i] = o.x; OZ[i] = o.z; OR[i] = o.r; OHL[i] = o.hl ?? o.r; OH[i] = o.h ?? NaN;
    OVX[i] = o.vx; OVZ[i] = o.vz; OSP[i] = o.speed || 0; // (a missing vx / vz stays NaN, which reads as no movement, as before)
    OF[i] = (o.person ? 1 : 0) | (o.fixed ? 2 : 0) | (o.body ? 4 : 0);
  }
}
function gridKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
function gGrow(n) {
  if (n <= GX.length) return;
  const m = Math.max(n, GX.length * 2), up = (A, T) => { const B = new T(m); B.set(A); return B; };
  GX = up(GX, Float64Array); GZ = up(GZ, Float64Array); GH = up(GH, Float64Array); GL = up(GL, Float64Array); GW = up(GW, Float64Array); GS = up(GS, Float64Array); GK = up(GK, Uint8Array);
}
function gSync(i, o) { const oag = o.ag; GX[i] = o.x; GZ[i] = o.z; GH[i] = o.h; GS[i] = oag ? oag.speed : Math.hypot(o.vx || 0, o.vz || 0); GK[i] = o.sinkT > 0 ? 1 : 0; }
function buildGrid(list) {
  if (grid.size > 600) grid.clear(); else for (const a of grid.values()) a.length = 0;
  gN = list.length; gGrow(gN); gObj.length = gN; gIdx.clear();
  for (let i = 0; i < gN; i++) {
    const o = list[i], T = o.T, k = gridKey(Math.floor(o.x / GCELL), Math.floor(o.z / GCELL));
    gObj[i] = o; gIdx.set(o, i); gSync(i, o); GL[i] = T.len; GW[i] = T.wid;
    let a = grid.get(k); if (!a) grid.set(k, (a = []));
    a.push(i);
  }
}
// everything in the cells round the strip from (x0, z0) to (x1, z1), widened by m (indices into the grid arrays)
function gatherNear(x0, z0, x1, z1, m) {
  near.length = 0;
  const ax = Math.floor((Math.min(x0, x1) - m) / GCELL), bx = Math.floor((Math.max(x0, x1) + m) / GCELL);
  const az = Math.floor((Math.min(z0, z1) - m) / GCELL), bz = Math.floor((Math.max(z0, z1) + m) / GCELL);
  for (let cx = ax; cx <= bx; cx++) for (let cz = az; cz <= bz; cz++) {
    const a = grid.get(gridKey(cx, cz)); if (!a) continue;
    for (let i = 0; i < a.length; i++) near.push(a[i]);
  }
  return near;
}
function aheadOf(v, ag, all, obs) {
  const T = v.T, fx = Math.sin(v.h), fz = Math.cos(v.h), vx = v.x, vz = v.z, vh = v.h, halfW = T.wid / 2, halfL = T.len / 2;
  // gap = Infinity: nothing ahead (a free road, so IDM runs at the road's speed). The look-ahead grows with speed so a
  // car at interstate speed sees a queue in time to brake for it.
  let gap = Infinity, lead = 0, person = false, blocker = null, obj = null, fixedP = false;
  const L = Math.max(55, ag.speed * 3.5);
  // (the lateral test below lets a middle through up to halfW + half the other's diagonal + 0.12 off the line: 12 m covers a bus)
  const others = gatherNear(vx, vz, vx + fx * L, vz + fz * L, 12);
  for (let n = 0; n < others.length; n++) {
    const i = others[n], o = gObj[i];
    if (o === v || GK[i]) continue;
    const ax = GX[i] - vx, az = GZ[i] - vz, aa = ax * fx + az * fz;
    if (aa <= 0 || aa > L || Math.abs(ax) > L || Math.abs(az) > L) continue;
    const oag = o.ag, sp = GS[i], oh = GH[i];
    // other traffic coming the other way in its own lane doesn't count
    if (oag && Math.sin(oh) * fx + Math.cos(oh) * fz < -0.5 && !(ag.passT > 0 && ag.passShift)) continue; // (unless I'm out in its lane)
    // inside a junction, whoever entered first has priority (no deadlocks)
    if (oag && ag.phase === 'turn' && oag.phase === 'turn' && oag.turn.node === ag.turn.node && oag.turn.t0 > ag.turn.t0) continue;
    if (ag.ghostT > 0 && (oag || o.mode !== 'traffic')) continue; // (squeezing past: other cars don't count for a moment)
    // hl/hw: the other thing's half length / half width along its own heading
    const hl = GL[i] / 2, hw = GW[i] / 2, c = Math.abs(Math.cos(oh - vh)), sn = Math.abs(Math.sin(oh - vh));
    // (a wide parked car whose side pokes a hand's width into my lane on a narrow street: drivers squeeze past it; that
    // test stopped cars behind it for good, a whole all-way-stop approach with them)
    if (Math.abs(ax * fz - az * fx) > halfW + sn * hl + c * hw + (o.mode === 'parked' ? -0.3 : 0.12)) continue;
    const g = aa - halfL - (c * hl + sn * hw);
    if (g < gap) { gap = g; lead = sp; person = false; blocker = (o.mode !== 'traffic' || (oag && oag.holdT > 0)) && sp < 0.5 ? o : null; obj = o; }
  }
  for (let i = 0; i < oN; i++) {
    const ax = OX[i] - vx, az = OZ[i] - vz, aa = ax * fx + az * fz, f = OF[i];
    if (ag.ghostT > 0 && (f & 6)) continue; // (squeezing past someone who won't move, or a body)
    const hl = OHL[i], hw = OR[i], ovx = OVX[i], ovz = OVZ[i];
    let l = Math.abs(ax * fz - az * fx);
    // someone walking: where they'll be in a second and a bit (stepping off the kerb in front of me counts already)
    if (ovx || ovz) { const bx = ax + ovx * 1.3, bz = az + ovz * 1.3, l2 = Math.abs(bx * fz - bz * fx); if (l2 < l) l = l2; }
    if (aa <= 0 || aa > L || l > halfW + hl + hw + 0.6) continue; // (the exact test below would drop it the same way)
    const h0 = OH[i], oh = h0 === h0 ? h0 : vh, c = Math.abs(Math.cos(oh - vh)), sn = Math.abs(Math.sin(oh - vh));
    if (l > halfW + sn * hl + c * hw + (f & 1 ? 0.6 : 0.12)) continue;
    // going round a corner the nose sweeps over the kerb: someone waiting on the corner is only in the way if they're
    // on the rest of the curve (or stepping onto it)
    if ((f & 1) && ag.phase === 'turn' && !onCurve(ag.turn, obs[i], halfW + 0.7)) continue;
    const g = aa - halfL - (c * hl + sn * hw);
    // (a body lying there is a blocker to pull round, like a stopped car; someone who never moves, fixedP, too in the end)
    if (g < gap) { gap = g; lead = OSP[i]; person = !!(f & 1); blocker = f & 4 ? obs[i] : null; obj = null; fixedP = !!(f & 2); }
  }
  AHEAD.gap = gap; AHEAD.lead = lead; AHEAD.person = person; AHEAD.blocker = blocker; AHEAD.obj = obj; AHEAD.fixedP = fixedP;
}
export function updateTraffic(dt, focus, cam, obs, sirens, tSec, opts) {
  const F = opts.foci || [{ x: focus.x, z: focus.z, cam }];
  const R = opts.radius;
  let groupsN = 0;
  for (let i = 0; i < F.length; i++) { let lone = true; for (let j = 0; j < i; j++) if (Math.hypot(F[i].x - F[j].x, F[i].z - F[j].z) < R * 1.5) { lone = false; break; } if (lone) groupsN++; }
  groupsN = Math.min(3, Math.max(1, groupsN));
  // how busy the roads are there (density.js: Dain's ranked map, quiet out in the country)
  const want = Math.max(2, Math.round(opts.count * density(focus.x, focus.z) * (0.35 + 0.65 * busy(focus.x, focus.z)) * hourly(sky.hour ?? 12, 'cars'))) * groupsN;
  // spawn / despawn
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = 0.25;
    const f = F[spawnI++ % F.length];
    if (traffic.length < want) trySpawn(f.x, f.z, R, f.cam, opts.night);
    // police on patrol (they see crimes in front of them)
    if ((opts.patrols || 0) * groupsN > traffic.filter((v) => v.patrol).length) trySpawn(f.x, f.z, R, f.cam, opts.night, true);
    for (let i = traffic.length - 1; i >= 0; i--) {
      const v = traffic[i];
      if (v.mode !== 'traffic') { traffic.splice(i, 1); v.ag = null; continue; } // knocked loose: now a normal car
      let d = Infinity, behind = true;
      for (const q of F) {
        d = Math.min(d, Math.hypot(v.x - q.x, v.z - q.z));
        const c = q.cam;
        if (c && behind) { const dx = v.x - c.x, dz = v.z - c.z; behind = (dx * c.fx + dz * c.fz) / (Math.hypot(dx, dz) || 1) < 0.2; }
      }
      // following another player's traffic (count 0): my own leftovers go as soon as no camera can see them
      const mine = opts.count === 0 && ((behind && d > 30) || d > 150);
      if (v.robKeep && d < 1500) continue; // (robtargets.js's armored truck: it drives its route however far off, and goes itself)
      if (mine || d > R + 160 || (d > R + 40 && behind) || traffic.length > want + 4 && d > 150 && behind) { traffic.splice(i, 1); ctx.remove(v); }
    }
  }
  const others = ctx.vehicles();
  buildGrid(others); obsCache(obs);
  for (const v of traffic) {
    const ag = v.ag; if (!ag) continue;
    const T = v.T;
    // ---- what's ahead of me? ----
    aheadOf(v, ag, others, obs);
    const gap = AHEAD.gap, lead = AHEAD.lead, person = AHEAD.person, blockerStill = AHEAD.blocker;
    // ---- desired speed ----
    let v0 = (ag.phase === 'turn' ? Math.min(ag.turn.vmax, ag.e.speed, ag.next ? ag.next.e.speed : 99) : ag.e.speed) * ag.temper;
    if (T.bus || T.cabbed || T.truck) v0 *= 0.85;
    v0 = Math.min(v0, T.max * 0.9); // tractors, combines and golf carts trundle along at their own top speed
    const panic = (ag.panicT = Math.max(0, (ag.panicT || 0) - dt)) > 0;
    if (panic) v0 = Math.min(26, v0 * 1.5);
    let stopGap = Infinity; // metres from my front bumper to where I have to stop (a stop line)
    ag.laneT = Math.max(0, ag.laneT - dt);
    // ---- junction control ahead ----
    if (ag.phase === 'edge') {
      const k = endNode(ag.e, ag.dir), sEnd = ag.e.len - trimE(ag.e, k), toEnd = sEnd - ag.s;
      const dStop = sEnd - 0.7 - ag.s - T.len / 2; // front bumper to the stop line, just short of the junction
      const look = Math.max(70, ag.speed * 4.5); // (from interstate speed the junction comes up sooner)
      if (!ag.next && toEnd < look) ag.next = chooseNext(ag);
      const nx = ag.next, deg = G.adj[k].length, ctrl = N().ctrl[k];
      // into the lane for the turn well before the corner: right turns from the kerb lane, left from the inside one
      if (nx && !nx.uturn && toEnd > 12 && ag.laneT <= 0 && !ag.passT) {
        const n = lanesOf(ag.e, ag.dir), want = nx.turn > 0.5 ? n - 1 : nx.turn < -0.5 ? 0 : Math.min(ag.lane, n - 1);
        if (want !== ag.lane) { const nl = ag.lane + Math.sign(want - ag.lane); if (laneClear(v, ag, nl, others)) { ag.sigD = nl > ag.lane ? 1 : -1; ag.lane = nl; ag.laneT = 2.2; ag.sigT = 2.5; } }
      }
      // slow for the corner in good time (a car doesn't take a right angle at road speed and brake inside it)
      if (nx && Math.abs(nx.turn) > 0.35 && dStop < look - 10) {
        const vt = nx.uturn ? 4 : Math.max(4.5, Math.min(14, 7.5 / Math.max(0.35, Math.abs(nx.turn)) + 1.5));
        v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, dStop + 2)));
      }
      if (deg >= 3 && toEnd < look && dStop > -0.6 && !panic && !(ag.drunk && hash(nextId + k) < 0.4)) {
        let hold = false, why = '';
        if (ctrl === 1) {
          const st = signalState(k, v.h, tSec), need = (ag.speed * ag.speed) / (2 * Math.max(0.25, dStop));
          // amber: decided once as it turns (stop if there's comfortable room, go if not) and kept to; red: stop, unless
          // the car went for it on amber (one that first sees the light on red always stops: they used to run it at speed)
          if (st === 'y' && ag.light !== 'y') ag.goAmber = need >= 4.5 && ag.speed >= 1;
          else if (st === 'g') ag.goAmber = false;
          if (st !== 'g') hold = !ag.goAmber;
          if (ag.light === 'r' && st === 'g') ag.react = 0.25 + Math.random() * 0.7; // a beat before pulling away on green
          ag.light = st;
        } else if (ctrl === 2 && !ag.stopDone) {
          hold = true; why = 'stop';
          if (dStop < 2.4 && ag.speed < 0.6) {
            ag.waitT = (ag.waitT || 0) + dt;
            // queue in arrival order (dropping cars that left or vanished)
            const q = (queues.get(k) || []).filter((o) => o.ag && o.mode === 'traffic' && o.ag.phase === 'edge' && endNode(o.ag.e, o.ag.dir) === k);
            if (!q.includes(v)) q.push(v);
            queues.set(k, q);
            if (ag.waitT > 1 && (q[0] === v || ag.waitT > 7) && (!turningAt(k, v) || ag.waitT > 12)) { ag.stopDone = true; const i = q.indexOf(v); if (i >= 0) q.splice(i, 1); hold = false; } // (in turn; nobody waits for ever on a car that's gone or stuck)
          }
        } else if (!ctrl) {
          // (not along an interstate past a ramp's split or merge: that slowed every car on I-74 / I-80 to 8 m/s there)
          if (!(ag.e.cls === 'motor' && nx && nx.e.cls === 'motor' && Math.abs(nx.turn) < 0.35)) v0 = Math.min(v0, Math.sqrt(64 + 2 * 2.2 * Math.max(0, dStop)));
          // no signs: the smaller road gives way to traffic on the bigger one, and nobody drives into a car turning there
          if (dStop < 7 && (turningAt(k, v) || giveWay(v, ag, k, others))) { hold = true; why = 'give'; }
        }
        // turning left across the oncoming lanes: wait for a gap (an opening, or after a long wait, just go)
        if (!hold && nx && nx.turn < -0.5 && !nx.uturn && dStop < 20 && ag.giveT < 12 && oncoming(v, ag, k, others)) { hold = true; why = 'give'; }
        // a turn from the wrong lane (it couldn't get over): go the way this lane goes instead
        const nLanes = lanesOf(ag.e, ag.dir);
        if (nx && !nx.uturn && nLanes > 1 && dStop < 10 && ((nx.turn > 0.5 && ag.lane !== nLanes - 1) || (nx.turn < -0.5 && ag.lane !== 0))) {
          const alt = chooseNext(ag, (turn) => (turn > 0.5 ? ag.lane === nLanes - 1 : turn < -0.5 ? ag.lane === 0 : true));
          if (alt) ag.next = alt;
        }
        // something standing (or crossing) where my path through the junction goes: wait at the line for it
        if (!hold && ag.next && dStop < 4 && ag.pathT < 8 && !pathClear(v, ag, k, ag.next, others)) { hold = true; why = 'path'; }
        // never stop in the middle of the junction: wait at the line until there's room on the far side
        if (!hold && nx && !nx.uturn && dStop < 14 && ag.boxT < 15 && exitBlocked(v, ag, nx)) { hold = true; why = 'box'; }
        if (hold) stopGap = Math.max(0, dStop);
        ag.giveT = why === 'give' && ag.speed < 0.5 ? ag.giveT + dt : why === 'give' ? ag.giveT : 0;
        ag.boxT = why === 'box' && ag.speed < 0.5 ? ag.boxT + dt : why === 'box' ? ag.boxT : 0;
        ag.pathT = why === 'path' && ag.speed < 0.5 ? ag.pathT + dt : why === 'path' ? ag.pathT : 0;
      }
      // a junction a few metres on, past a node that only splits the road (OSM often does that just before a junction):
      // its light or sign counts from here. Seen only from the stub, a car was too close to stop and ran the red.
      if (deg === 2 && nx && !nx.uturn && !panic && !(ag.drunk && hash(nextId + k) < 0.4)) {
        const e2 = nx.e, k2 = endNode(e2, nx.dir), c2 = N().ctrl[k2];
        if (e2.len < 30 && c2 && G.adj[k2].length >= 3) {
          const d2 = dStop + e2.len - trimE(e2, k2); // front bumper to that junction's stop line
          if (c2 === 1 && d2 < look) {
            const st = signalState(k2, v.h, tSec), need = (ag.speed * ag.speed) / (2 * Math.max(0.25, d2));
            if (st === 'y' && ag.light !== 'y') ag.goAmber = need >= 4.5 && ag.speed >= 1;
            else if (st === 'g') ag.goAmber = false;
            if (st !== 'g' && !ag.goAmber) stopGap = Math.min(stopGap, Math.max(0, d2));
            if (ag.light === 'r' && st === 'g') ag.react = 0.25 + Math.random() * 0.7;
            ag.light = st;
          } else if (c2 === 2) v0 = Math.min(v0, Math.sqrt(9 + 2 * 2.2 * Math.max(0, d2))); // (rolls up slow enough to stop on the stub)
        }
      }
      if (nx && nx.uturn) v0 = Math.min(v0, 5);
      // overtaking on a road with more than one lane my way: a slow car ahead, a clear lane beside, well short of a junction
      if (!nx || toEnd > 80) {
        const n = lanesOf(ag.e, ag.dir);
        if (n > 1 && ag.laneT <= 0 && !ag.passT && AHEAD.gap < 30 && AHEAD.lead < v0 * 0.75 && !AHEAD.person && ag.speed > 3) {
          const nl = ag.lane > 0 && laneClear(v, ag, ag.lane - 1, others) ? ag.lane - 1 : ag.lane < n - 1 && laneClear(v, ag, ag.lane + 1, others) ? ag.lane + 1 : -1;
          if (nl >= 0) { ag.sigD = nl > ag.lane ? 1 : -1; ag.lane = nl; ag.laneT = 6 + Math.random() * 6; ag.sigT = 2; }
        }
      }
    }
    if (ag.startT > 0) { // starting the engine
      ag.startT -= dt; v0 = 0;
      if (ag.crank && ag.startT < 0.9) { ag.crank = 0; fx.soundCrank(Math.hypot(v.x - focus.x, v.z - focus.z), 0.5); }
    }
    if (ag.react > 0) { ag.react -= dt; if (ag.speed < 0.5) v0 = 0; }
    // stopped on purpose (street.js: a bus at its stop, a bump, a breakdown, a traffic stop), over at the kerb
    if (ag.stopAt !== undefined) { const d = ag.stopAt - ag.s; if (ag.phase !== 'edge' || d < -6) ag.stopAt = undefined; else v0 = Math.min(v0, d < 0.6 ? 0 : Math.sqrt(2 * 1.7 * d)); }
    if (ag.holdT > 0) { ag.holdT -= dt; v0 = 0; if (ag.holdT <= 0) { ag.hazard = false; ag.stopAt = undefined; } }
    // ---- sirens behind or ahead: pull over and wait ----
    let pullOver = false;
    for (const s of sirens) if (Math.hypot(s.x - v.x, s.z - v.z) < 55) { pullOver = true; break; }
    if (pullOver) { ag.yieldT = 3; }
    ag.yieldT = Math.max(0, (ag.yieldT || 0) - dt);
    if (ag.yieldT > 0 && ag.phase === 'edge') v0 = 0;
    if (v.jackHold) v0 = 0;
    // ---- IDM ----
    const aMax = panic ? 3.5 : 2.2, b = 3.2, s0 = 2.2, Th = panic ? 0.7 : 1.3;
    // a stop line is a gap that ends with the front bumper on the line (IDM keeps s0 to whatever is ahead)
    const lineFirst = stopGap + s0 - 0.4 <= gap;
    const g = Math.min(gap, stopGap + s0 - 0.4);
    const sp = ag.speed, dv = sp - (lineFirst ? 0 : lead);
    const sStar = s0 + Math.max(0, sp * Th + (sp * dv) / (2 * Math.sqrt(aMax * b)));
    let acc = v0 > 0.1 ? aMax * (1 - (sp / v0) ** 4 - (sStar / Math.max(0.2, g)) ** 2) : -b * 2;
    if (ag.blockT > 0) { ag.blockT -= dt; acc = Math.min(acc, -b); }
    acc = Math.max(person ? -9 : -7, acc);
    ag.speed = Math.max(0, Math.min(v0 > 0 ? v0 * 1.05 : sp, sp + acc * dt));
    if (g < 0.3 || (lineFirst && stopGap < 0.15 && sp < 1.5)) ag.speed = 0;
    // ---- honk, pass a blockage ----
    // waiting in a queue for a light, a stop sign or a turn (the car ahead is waiting too) isn't being stuck: the old
    // test squeezed queued cars through the car ahead after 7 s of every red light
    const ao = AHEAD.obj;
    // (only while the line itself is what stops me: something standing between me and the line, a parked car's nose,
    // someone in the road, is a blockage to honk at and pass, or an all-way-stop queue waited on it for ever)
    ag.held = (stopGap < Infinity && lineFirst) || (!!ao && !!ao.ag && ao.ag.held && gap < 10);
    const stuck = ag.speed < 0.3 && gap < 8 && !ag.held && !(ag.holdT > 0);
    ag.stuckT = stuck ? (ag.stuckT || 0) + dt : 0;
    // jammed for ages behind other traffic (gridlock): squeeze through, but only out of a player's sight (cars sliding
    // through each other in front of you looked broken); near players it waits much longer first
    ag.ghostT = Math.max(0, (ag.ghostT || 0) - dt);
    // (a street-scene person standing in the way never moves on: past them too, after a while)
    if (stuck && (!person || (AHEAD.fixedP && ag.stuckT > 9)) && (!blockerStill || ag.phase === 'turn' || ag.stuckT > 15) && ag.stuckT > 7) {
      let near = false; for (let i = 0; i < F.length; i++) if (Math.abs(F[i].x - v.x) < 80 && Math.abs(F[i].z - v.z) < 80) { near = true; break; }
      if (!near || ag.stuckT > 40) { ag.ghostT = 2.5; ag.stuckT = 0; }
    }
    if (stuck && ((person && ag.stuckT > 1.6) || ag.stuckT > 4)) { ag.honkT -= dt; if (ag.honkT <= 0) { ag.honkT = 1.8 + Math.random() * 2; ctx.honk(v); } }
    if (ag.phase === 'edge' && blockerStill && ag.stuckT > 2.5 && !ag.passT) {
      // go around in the next lane over (or the oncoming lane on a two-way street, once it's clear)
      const n = lanesOf(ag.e, ag.dir), lw = ag.e.width / Math.max(1, ag.e.lf + ag.e.lb);
      if (ag.lane > 0 && laneClear(v, ag, ag.lane - 1, others)) { ag.lane--; ag.passT = 0.01; }
      else if (ag.lane < n - 1 && laneClear(v, ag, ag.lane + 1, others)) { ag.lane++; ag.passT = 0.01; }
      else if (ag.e.lf > 0 && ag.e.lb > 0 && !oncomingNear(v, ag, others)) { ag.passT = 6; ag.passShift = (ag.dir > 0 ? -1 : 1) * lw; }
    }
    if (ag.passT > 0) { ag.passT -= dt; if (ag.passT <= 0) { ag.passT = 0; ag.passShift = 0; } }
    // ---- move ----
    const step = ag.speed * dt;
    if (ag.phase === 'edge') {
      ag.s += step;
      // lateral: lane centre, plus kerb when pulling over, plus pass shift, plus a drunk weave
      const right = ag.dir > 0 ? 1 : -1, lw = ag.e.width / Math.max(1, ag.e.lf + ag.e.lb);
      ag.offT = laneOffset(ag.e, ag.dir, Math.min(ag.lane, lanesOf(ag.e, ag.dir) - 1)) + (ag.yieldT > 0 || ag.holdT > 0 || ag.stopAt !== undefined ? right * lw * (ag.holdT > 0 && ag.hazard ? 0.3 : 0.45) : 0) + (ag.passShift || 0) + (ag.drunk ? Math.sin(tSec * 0.8 + v.x) * 0.9 : 0);
      // a lane change is a smooth sideways glide, quicker at speed (about 3 s for a lane at town speeds)
      const lat = ag.drunk ? 0.8 : Math.min(2.2, 0.9 + ag.speed * 0.08);
      ag.off += Math.sign(ag.offT - ag.off) * Math.min(Math.abs(ag.offT - ag.off), dt * lat);
      const k = endNode(ag.e, ag.dir);
      if (ag.s >= ag.e.len - trimE(ag.e, k)) {
        if (!ag.next) ag.next = chooseNext(ag);
        makeTurn(ag, k);
        ag.stopDone = false; ag.waitT = 0; ag.giveT = 0; ag.boxT = 0; ag.pathT = 0;
        if (G.adj[k].length >= 3) { ag.goAmber = false; ag.light = null; } // (through a node that only splits the road: the light ahead still holds)
        const q = queues.get(k); if (q) { const i = q.indexOf(v); if (i >= 0) q.splice(i, 1); }
      }
    }
    if (ag.phase === 'turn') {
      const t = ag.turn;
      t.u += ag.phase === 'turn' && ag.s >= 0 ? step : 0;
      if (t.u >= t.len) {
        ag.e = ag.next.e; ag.dir = ag.next.dir; ag.lane = t.lane; ag.s = t.s2 + (t.u - t.len); ag.off = ag.offT = t.off2;
        ag.next = null; ag.phase = 'edge'; ag.turn = null; ag.passShift = 0; ag.passT = 0;
      }
    }
    // ---- pose ----
    let x, z, h, hy = v.y; // hy: the height of the road it's on (a bridge deck, or the street under one)
    if (ag.phase === 'turn') {
      const t = ag.turn, k = arcT(t, Math.min(t.u, t.len)), q = bez(t.P, k), q2 = bez(t.P, Math.min(1, k + 0.04));
      x = q[0]; z = q[1]; h = Math.hypot(q2[0] - q[0], q2[1] - q[1]) > 1e-4 ? Math.atan2(q2[0] - q[0], q2[1] - q[1]) : v.h;
    } else {
      const p = edgePose(ag.e, ag.dir, ag.s, ag.off); x = p.x; z = p.z; h = p.h; hy = p.y;
      h += Math.atan2((ag.offT - ag.off) * (ag.dir > 0 ? 1 : -1) * -1, Math.max(4, ag.speed * 1.5)) * 0.5;
    }
    v.vx = dt > 0 ? (x - v.x) / dt : 0; v.vz = dt > 0 ? (z - v.z) / dt : 0;
    if (Math.hypot(v.vx, v.vz) > 40) { v.vx = Math.sin(h) * ag.speed; v.vz = Math.cos(h) * ag.speed; } // first frame / teleport
    // lamps: brake lights when slowing or stopped, turn signal before a turn
    v.braking = ag.speed < 0.4 || ag.speed < (v.speed || 0) - dt * 1.2;
    ag.sigT = Math.max(0, ag.sigT - dt);
    v.signal = ag.hazard ? 2 : ag.stopAt !== undefined ? 1 : ag.next && !ag.next.uturn && Math.abs(ag.next.turn) > 0.5 && (ag.phase === 'turn' || ag.e.len - ag.s < 45) ? Math.sign(ag.next.turn) : ag.sigT > 0 ? ag.sigD : ag.passT > 0 ? -1 : 0;
    v.x = x; v.z = z; v.h += angDiff(v.h, h) * Math.min(1, dt * (v.T.bike ? 6 : 10)); v.speed = ag.speed;
    v.y = W.groundHeight(x, z, hy);
    { const gi = gIdx.get(v); if (gi !== undefined) gSync(gi, v); } // (the look-ahead arrays: where it is now)
    alignToGround(v, dt);
  }
}

// Patrol cars' view cones, for the wanted system.
export function patrolViewers(extra) {
  const out = extra || [];
  for (const v of traffic) if (v.patrol && v.mode === 'traffic') out.push({ x: v.x, y: v.y + 1.5, z: v.z, h: v.h, heli: false, range: 55, fov: 2.0 });
  return out;
}

// ---------- traffic lights + stop signs you can see ----------
let sig = null;
const sigList = []; // {k, heading, lampIdx}
function initSignals() {
  const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
  // the pieces are street.glb's (plain shapes stand in if it didn't load); each has a plain version for far off
  const piece = (name, stand, n, far) => { const g = geometryOf('street', 'p_' + name + (far ? '_far' : '')) || geometryOf('street', 'p_' + name) || stand; return mk(g, streetMat(), n); };
  const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(96).fill(0.4), 4)); g.setAttribute('uv1', g.attributes.uv.clone()); return g; };
  const P = box(0.24, 6.2, 0.24, 0, 3.1, 0), A = box(0.12, 0.12, 1, 0, 0, 0.5), Hd = box(0.42, 1.15, 0.32, 0, 0, 0), St = box(0.7, 0.7, 0.03, 0, 2.3, 0);
  sig = {
    pole: piece('sigpole', P, 600), poleF: piece('sigpole', P, 600, true), arm: piece('sigarm', A, 600),
    head: piece('signal', Hd, 600), headF: piece('signal', Hd, 600, true),
    lamp: mk(new THREE.CircleGeometry(0.13, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), 1800),
    stop: piece('stop', St, 800), stopF: piece('stop', St, 800, true),
  };
  W.onStream('built', () => { sigDirty = true; });
  W.onStream('unloaded', () => { sigDirty = true; });
}
let sigDirty = false, sigAt = -1e9;
const sigEye = { x: 0, z: 0 }; // where the near / far split was last made
// breakables.js: the poles you can knock down ({key, kind 'signal' | 'stop', x, y, z, h, armH, armLen}) and the broken ones
export const sigPosts = [], sigBroken = new Set();
export function setSignalBroken(key, on) { if (on) sigBroken.add(key); else sigBroken.delete(key); sigDirty = true; sigAt = -1e9; } // (at once)
function rebuildSignals() {
  const o = new THREE.Object3D();
  let na = 0, nl = 0;
  const n = { pole: 0, poleF: 0, head: 0, headF: 0, stop: 0, stopF: 0 }, put = (k) => { if (n[k] < sig[k].instanceMatrix.count) sig[k].setMatrixAt(n[k]++, o.matrix); };
  sigEye.x = W.propsAt.x; sigEye.z = W.propsAt.z;
  sigList.length = 0; sigPosts.length = 0;
  const loaded = (x, z) => W.builtTiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`);
  const Nn = N();
  for (let k = 0; k < Nn.n; k++) {
    const ctrl = Nn.ctrl[k]; if (!ctrl || G.adj[k].length < 3 || !loaded(Nn.x[k], Nn.z[k])) continue;
    const r = nodeRadius(k);
    for (const id of G.adj[k]) {
      const e = G.edges[id], fromA = e.a === k, inbound = fromA ? e.lb > 0 : e.lf > 0;
      if (!inbound || e.len < r + 8 || e.cls === 'service') continue;
      // the corner on the incoming driver's right, just before the stop line
      const p = pointOnEdge(e, fromA ? r + 1.2 : e.len - r - 1.2), travelH = fromA ? p.h + Math.PI : p.h;
      const rx = -Math.cos(travelH), rz = Math.sin(travelH), side = e.width / 2 + 0.9;
      const px = p.x + rx * side, pz = p.z + rz * side, py = W.terrainHeight(px, pz);
      const face = travelH + Math.PI; // faces oncoming traffic
      const key = k + ':' + id, armLen = Math.min(e.width * 0.6, 7);
      if (sigBroken.has(key)) continue;
      if (ctrl === 1 || ctrl === 2) sigPosts.push({ key, kind: ctrl === 1 ? 'signal' : 'stop', x: px, y: py, z: pz, h: face, armH: travelH + Math.PI / 2, armLen });
      const far = (px - sigEye.x) ** 2 + (pz - sigEye.z) ** 2 > 85 * 85 ? 'F' : '';
      if (ctrl === 1 && na < 600) {
        o.position.set(px, py, pz); o.rotation.set(0, travelH - Math.PI / 2, 0); o.scale.set(1, 1, 1); o.updateMatrix(); put('pole' + far);
        o.position.y = py + 6; o.rotation.y = travelH + Math.PI / 2; o.scale.set(1, 1, armLen); o.updateMatrix(); sig.arm.setMatrixAt(na++, o.matrix); // (out over the road, where the head hangs; the pole's button faces the sidewalk)
        const hx = px - rx * armLen, hz = pz - rz * armLen;
        o.position.set(hx, py + 5.35, hz); o.rotation.set(0, face, 0); o.scale.set(1, 1, 1); o.updateMatrix(); put('head' + far);
        const fx = Math.sin(face) * 0.17, fz = Math.cos(face) * 0.17;
        sigList.push({ k, heading: travelH, lamp: nl });
        for (const dy of [0.32, 0, -0.32]) { o.position.set(hx + fx, py + 5.35 + dy, hz + fz); o.rotation.set(0, face, 0); o.updateMatrix(); sig.lamp.setMatrixAt(nl++, o.matrix); }
      } else if (ctrl === 2) {
        o.position.set(px, py, pz); o.rotation.set(0, face, 0); o.scale.set(1, 1, 1); o.updateMatrix(); put('stop' + far);
      }
    }
  }
  sig.arm.count = na; sig.lamp.count = nl; for (const k in n) sig[k].count = n[k];
  for (const m of Object.values(sig)) m.instanceMatrix.needsUpdate = true;
}
const C_RED = new THREE.Color(0xff2a1a), C_YEL = new THREE.Color(0xffc21a), C_GRN = new THREE.Color(0x2bff6a), C_OFF = new THREE.Color(0x1d1f22);
export function updateSignals(tSec) {
  // (a rebuild walks every junction loaded: a fast car or a jet loads and drops tiles every few frames, so at most
  // twice a second; the lights on a tile that just streamed in, 250-500 m off, come a moment later)
  const now = performance.now();
  if (!sigDirty && (W.propsAt.x !== sigEye.x || W.propsAt.z !== sigEye.z)) sigDirty = true;
  if (sigDirty && now - sigAt > 500) { sigDirty = false; sigAt = now; rebuildSignals(); }
  for (const s of sigList) {
    const st = signalState(s.k, s.heading, tSec);
    sig.lamp.setColorAt(s.lamp, st === 'r' ? C_RED : C_OFF);
    sig.lamp.setColorAt(s.lamp + 1, st === 'y' ? C_YEL : C_OFF);
    sig.lamp.setColorAt(s.lamp + 2, st === 'g' ? C_GRN : C_OFF);
  }
  if (sig.lamp.instanceColor) sig.lamp.instanceColor.needsUpdate = true;
}
