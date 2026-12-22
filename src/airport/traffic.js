// Draws the timetable (flights.js): every airliner near enough to see, on the ground or in the air, with its lights, tyre
// smoke and shadow, solid while you're close, blowing whatever stands behind its engines away. One that's hit by a blast
// burns out where it stands (in your game only) and is cleared away; the next one in the timetable takes its place.
import * as THREE from 'three';
import * as FL from './flights.js';
import { Liner, SPEC, planeNight } from './planes3d.js';
import { fieldY, points } from './field.js';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { planeMesh } from '../planes.js';
import { TYPES } from '../vehicles.js';
import { emit } from '../puffs.js';
import { startFire, stopFire, explosion, smokePuff } from '../fx.js';

let C = null, pts = null, nL = 0;
export const live = new Map(); // flight number -> { f, o, L, y, d }
export const gone = new Map(); // flights blown up here: number -> when
const small = [];              // the light aircraft
const free = {};               // models to use again
const LAMPS = 260;
export function initTraffic(ctx) { C = ctx; }

const lamp = (x, y, z, c, s, kind = 12, a = 0) => { if (nL >= LAMPS) return; const A = pts.geometry.attributes; A.position.setXYZ(nL, x, y, z); A.lamp.setXYZW(nL, c[0], c[1], c[2], s); A.kind.setXY(nL, kind, a); nL++; };
const RED = [1, 0.06, 0.04], GRN = [0.08, 1, 0.3], WHT = [1, 0.98, 0.95], WARM = [1, 0.93, 0.8];
const TIP = { n: [17.4, 5.2, -3.6], r: [12.2, 2.9, -3.2], c: [13.6, 4.0, 0.9], b: [7.7, 2.2, -1.9] };
// an aircraft's lights: e { x, y, z, h, pitch, air (off the ground), eng, land (landing lights on), t }
export function lights(k, e) {
  const c = Math.cos(e.h), s = Math.sin(e.h), S = SPEC[k], P = (lx, ly, lz) => { const y = ly + lz * Math.sin(e.pitch || 0) + lx * Math.sin(e.roll || 0); return [e.x + lx * c + lz * s, e.y + y, e.z - lx * s + lz * c]; }, q = e.t % 1.2, T = TIP[k];
  if (e.eng > 0.02) { lamp(...P(T[0], T[1], T[2]), RED, 0.5); lamp(...P(-T[0], T[1], T[2]), GRN, 0.5); lamp(...P(0, S.cy + S.R * 0.7, S.tail), WHT, 0.45); if (q < 0.09) { lamp(...P(0, S.cy + S.R + 0.15, 0), RED, 1.5); lamp(...P(0, S.cy - S.R - 0.1, 0), RED, 1.3); } if (e.air && ((e.t + 0.5) % 1.2 < 0.05 || (e.t + 0.62) % 1.2 < 0.05)) { lamp(...P(T[0], T[1], T[2] - 0.4), WHT, 2.2); lamp(...P(-T[0], T[1], T[2] - 0.4), WHT, 2.2); } }
  if (e.land) for (const d of [1, -1]) lamp(...P(d * S.R * 1.15, S.cy - S.R * 0.5, 4), WARM, e.land * 3.4, 13, e.h);
}
// where a spot on the aircraft is: lx to its left, lz forward
export const local = (o, lx, lz) => { const c = Math.cos(o.h), s = Math.sin(o.h); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };

function solids(k, o, y) {
  const S = SPEC[k], c = Math.cos(o.h), s = Math.sin(o.h), b = [], add = (lx, lz, hu, hv, y0, h, high) => { const [x, z] = local(o, lx, lz), q = makeBox(x, z, c, -s, hu, hv, y + y0, h); q.high = high; b.push(q); };
  add(0, (S.nose + S.tail) / 2 + S.tl * 0.18, S.R * 0.96, (S.nose - S.tail) / 2 - S.tl * 0.2, S.cy - S.R, S.R * 2); add(0, S.tail + S.tl * 0.3, S.R * 0.6, S.tl * 0.3, S.cy, S.R + 3);
  if (k === 'n') { for (const d of [5.7, -5.7]) add(d, 6, 1.2, 2.5, 0.5, 2.4); for (const d of [9.5, -9.5]) add(d, 1.4, 8, 2.2, 3, 0.7, true); add(3.6, 0, 0.6, 0.7, 0, 2); add(-3.6, 0, 0.6, 0.7, 0, 2); add(0, S.wb, 0.3, 0.5, 0, 1.6); }
  else if (k === 'r') { for (const d of [6.4, -6.4]) add(d, 0.4, 5.6, 1.6, 1.4, 0.8); for (const d of [2.35, -2.35]) add(d, -8.6, 0.8, 1.8, 2.2, 1.6, true); }
  else if (k === 'c') { for (const d of [7, -7]) add(d, 1.2, 6.4, 1.3, 3.6, 0.6, true); for (const d of [4.1, -4.1]) add(d, 2.2, 0.6, 2.6, 2.6, 1.2, true); }
  else { for (const d of [4, -4]) add(d, 0.6, 3.6, 1.2, 0.8, 0.7); }
  return b;
}

const dark = new Map(); // burnt: the same paint, black
function burnt(m) { if (!dark.has(m)) { const d = m.clone(); d.color.setHex(0x1c1a18); d.emissiveIntensity = 0; d.emissive.setHex(0); d.userData.keep = true; dark.set(m, d); } return dark.get(m); }

function get(f) { const k = f.k + f.al, L = free[k]?.pop(); if (L) return L; return new Liner(f.k, f.al); }
function drop(e, n) { removeBoxes('air-' + n); if (e.fires) e.fires.forEach(stopFire); C.scene.remove(e.L.g); if (e.dead) e.L.dispose(); else (free[e.f.k + e.f.al] ||= []).push(e.L); live.delete(n); }

export function updateTraffic(dt, t, cam, night) {
  const p = cam.position, far = cam.far * 0.92 + 40;
  if (!pts) { pts = points(LAMPS); pts.name = 'aircraft-lights'; C.scene.add(pts); }
  nL = 0; const own = C.vehicles.filter((v) => v.T.liner && !v.exploded && Math.hypot(v.x - p.x, v.z - p.z) < 1600), inWay = own.length || Math.abs(p.z - 8260) < far + 900 && p.x < 37000 + far && p.x > -9500 - far;
  if (!inWay) { if (live.size) for (const [n, e] of [...live]) drop(e, n); for (const g of small) if (g) g.g.visible = false; pts.visible = false; return; }
  planeNight(Math.max(night, C.murk() * 0.5)); const me = C.me(), seen = new Set();
  for (const v of own) { const h = v.y - W.groundHeight(v.x, v.z); if (v.driver || h > 2 || v === me.veh) lights(v.T.liner, { x: v.x, y: v.y, z: v.z, h: v.h, pitch: v.pitch || 0, roll: v.roll || 0, air: h > 2 || Math.abs(v.speed || 0) > 20, eng: 1, land: h < 500 }, t, night); }
  for (const f of FL.active(t)) {
    if (gone.has(f.n) && !live.get(f.n)?.dead) continue;
    let e = live.get(f.n); if (e?.dead) { seen.add(f.n); wreck(e, f.n, dt, t); continue; }
    const o = FL.where(f, t, e?.o || {}); if (!o) continue;
    const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > far + (e ? 30 : 0)) continue;
    if (!e) { e = { f, o, L: get(f), y: 0, was: o.ph }; live.set(f.n, e); C.scene.add(e.L.g); }
    seen.add(f.n); const S = SPEC[f.k], gy = fieldY(o.x, o.z), H = local(o, 0, S.wb); // (rolling: it sits on its wheels, nose and mains on the ground under them)
    if (o.g) { e.y = gy; o.pitch += Math.atan2(fieldY(H[0], H[1]) - gy, S.wb); e.rw = gy; }
    else { if (e.rw === undefined || o.ph === 'final') e.rw = o.ph === 'final' ? (e.r0 ??= fieldY(6880, 8281)) : (e.r0 ??= fieldY(6060, 8265)); e.y = e.rw + o.y; }
    const dd = Math.hypot(d, e.y - p.y); e.d = dd; e.L.g.position.set(o.x, e.y, o.z); e.L.g.rotation.y = o.h; e.L.set(o, dd, dt);
    lights(f.k, { x: o.x, y: e.y, z: o.z, h: o.h, pitch: o.pitch, roll: o.roll, air: !o.g || o.ph === 'line' || o.ph === 'takeoff', eng: o.ph === 'gate' && o.tph > 20 ? 0 : 1, land: !o.g && o.y < 700 || o.ph === 'line' || o.ph === 'takeoff' || o.ph === 'roll' ? 1 : (o.ph === 'in' || o.ph === 'out') && night > 0.3 ? 0.4 : 0, t: t + f.n * 0.37 });
    if (o.ph === 'roll' && o.tph < 0.9 && dd < 900 && (e.was === 'final' || o.tph < 0.3)) for (const s of [1, -1]) for (let i = 0; i < 2; i++) { const [x, z] = local(o, s * (f.k === 'n' ? 3.6 : 2), -1); emit({ x, y: e.y + 0.3, z, vx: Math.sin(o.h) * 14, vy: 1.2, vz: Math.cos(o.h) * 14, size: 1.2, grow: 3.5, life: 1.8, col: [0.82, 0.82, 0.84], a: 0.5, drag: 1.4 }); }
    e.was = o.ph;
    const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z, my = me.veh ? me.veh.y : me.y, md = Math.hypot(o.x - mx, o.z - mz), still = o.ph === 'gate' || o.v === 0;
    if (md < 130 && !(me.veh?.T.plane && !me.seat && o.v > 15)) { const key = still ? 1 : 2; if (key === 2 || e.box !== 1) { removeBoxes('air-' + f.n); addBoxes('air-' + f.n, solids(f.k, o, e.y + (o.g ? 0 : 0))); } e.box = key; } else if (e.box) { removeBoxes('air-' + f.n); e.box = 0; }
    if (md < 70 && o.g && Math.abs(my - e.y) < 5) near(e, o, S, me, mx, mz, dt);
  }
  for (const [n, e] of [...live]) if (!seen.has(n)) drop(e, n);
  for (const n of gone.keys()) if (t - gone.get(n) > 2400) gone.delete(n);
  lightPlanes(dt, t, p, far, me);
  pts.visible = nL > 0; const g = pts.geometry; g.setDrawRange(0, nL); for (const k of ['position', 'lamp', 'kind']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, nL * a.itemSize); a.needsUpdate = true; }
}

// close by on the ground: being run into, and the blast behind the engines
let hitT = 0;
function near(e, o, S, me, mx, mz, dt) {
  const c = Math.cos(o.h), s = Math.sin(o.h), dx = mx - o.x, dz = mz - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c; hitT = Math.max(0, hitT - dt); if (me.dead) return;
  const v = Math.abs(o.v), body = Math.abs(lx) < S.R + 1.1 && lz < S.nose + 1.5 + v * 0.1 && lz > S.tail; if (body && v > 2.5 && hitT <= 0 && !me.veh) { hitT = 1.2; C.knock(s * v * 0.8, 2.5, c * v * 0.8); C.hurt(Math.min(80, v * 6), 'an airliner'); }
  if (o.eng < 0.18) return; const back = (e.f.k === 'r' ? -10 : e.f.k === 'c' ? -1 : 3) - lz, side = e.f.k === 'n' ? 5.7 : e.f.k === 'c' ? 4.1 : 2.35, off = Math.min(Math.abs(lx - side), Math.abs(lx + side)), reach = 14 + o.eng * 38; if (back < 0 || back > reach || off > 3 + back * 0.12) return;
  const k = (1 - back / reach) * o.eng, V = me.veh;
  if (V) { const m = 22 * k / Math.max(0.7, V.T.mass || 1); V.vx -= s * m * dt; V.vz -= c * m * dt; V.x -= s * m * dt * 0.35; V.z -= c * m * dt * 0.35; if (k > 0.5 && V.T.mass < 4) V.h += (lx > 0 ? 1 : -1) * dt * 0.5 * k; }
  else if (k > 0.4) { if (hitT <= 0) { hitT = 2.5; C.knock(-s * (6 + 8 * k), 3, -c * (6 + 8 * k)); C.hurt(6 + 14 * k, 'jet blast'); } } else { me.x -= s * 5 * k * dt; me.z -= c * 5 * k * dt; }
}

function lightPlanes(dt, t, p, far, me) {
  const near_ = Math.hypot(p.x - 5700, p.z - 9000) < 5200 + far;
  for (let i = 0; i < 2; i++) {
    let g = small[i]; if (!near_) { if (g) g.g.visible = false; continue; }
    const o = FL.light(i, t, g?.o || {}), d = Math.hypot(o.x - p.x, o.z - p.z); if (d > far) { if (g) { g.g.visible = false; if (g.box) { removeBoxes('air-ga' + i); g.box = 0; } } continue; }
    if (!g) { const T = TYPES.find((q) => q.name === 'Prop plane'), m = planeMesh(T, i ? 0xb71c1c : 0xf4f4f4); g = small[i] = { g: m, o, box: 0 }; C.scene.add(m); }
    g.g.visible = true; g.r0 ??= fieldY(5300, 8930); const y = o.g ? fieldY(o.x, o.z) : g.r0 + o.y, u = g.g.userData; g.g.position.set(o.x, y, o.z); g.g.rotation.y = o.h; u.body.rotation.set(-o.pitch, 0, o.roll); if (u.prop) u.prop.rotation.z += dt * (o.eng > 0 ? 14 + 50 * o.eng : 0);
    if (o.eng > 0) { const c = Math.cos(o.h), s = Math.sin(o.h); lamp(o.x + 5.4 * c, y + 2.2, o.z - 5.4 * s, RED, 0.35); lamp(o.x - 5.4 * c, y + 2.2, o.z + 5.4 * s, GRN, 0.35); if ((t + i * 0.4) % 1.1 < 0.09) lamp(o.x - 3.8 * s, y + 2.9, o.z - 3.8 * c, RED, 1); if (!o.g) lamp(o.x + 1.6 * s, y + 1.2, o.z + 1.6 * c, WARM, 1.6, 13, o.h); }
    g.x = o.x; g.y = y; g.z = o.z; const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
    if (Math.hypot(o.x - mx, o.z - mz) < 40) { removeBoxes('air-ga' + i); addBoxes('air-ga' + i, [makeBox(o.x, o.z, Math.cos(o.h), -Math.sin(o.h), 0.6, 3.8, y + 0.4, 1.7)]); g.box = 1; } else if (g.box) { removeBoxes('air-ga' + i); g.box = 0; }
  }
}

// ---------- blown up ----------
// every blast in the game comes through here (main.js explode)
export function blast(x, y, z, size = 1) {
  if (size < 0.7) return;
  for (const [n, e] of live) {
    if (e.dead || Math.abs(e.o.x - x) > 60 || Math.abs(e.o.z - z) > 60) continue;
    const o = e.o, S = SPEC[e.f.k], c = Math.cos(o.h), s = Math.sin(o.h), dx = x - o.x, dz = z - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c, u = Math.max(0, Math.abs(lx) - (lz < 6 && lz > -6 ? TIP[e.f.k][0] : S.R)), w = Math.max(0, lz - S.nose, S.tail - lz), h = Math.max(0, y - e.y - S.cy - S.R, e.y - y);
    if (Math.hypot(u, w, h) > 3.5 * Math.sqrt(size)) continue;
    e.dead = 0.01; e.at = FL.where(e.f, C.now() / 1000, {}); gone.set(n, C.now() / 1000); e.vy = 0; e.sp = o.v; removeBoxes('air-' + n);
    e.L.g.traverse((m) => { if (m.isMesh && m.material === e.L.mat) m.material = burnt(e.L.mat); });
    setTimeout(() => { for (const q of [3, -3]) { const [a, b] = local(o, q, 1); explosion(a, e.y + 2.5, b, 2.6); } C.boomSound?.(o.x, o.z, 3); }, 180);
    e.fires = []; if (o.g) addBoxes('air-' + n, solids(e.f.k, o, e.y));
  }
}
function wreck(e, n, dt, t) {
  const o = e.o; e.dead += dt; const g = e.L.g;
  if (!o.g) { // shot down: it falls away burning, and goes up where it lands
    e.vy -= 6 * dt; o.x += Math.sin(o.h) * e.sp * dt; o.z += Math.cos(o.h) * e.sp * dt; e.y += e.vy * dt; o.pitch = Math.max(-0.7, o.pitch - 0.25 * dt); o.roll += 0.3 * dt; const gy = fieldY(o.x, o.z); if (Math.random() < dt * 25) smokePuff(o.x, e.y + 3, o.z, false, 3);
    if (e.y <= gy) { e.y = gy; o.g = true; o.pitch = 0; o.roll = 0.16; o.v = 0; for (let i = -1; i < 2; i++) { const [a, b] = local(o, i * 4, i * 5); explosion(a, gy + 2, b, 3); } C.boomSound?.(o.x, o.z, 4); addBoxes('air-' + n, solids(e.f.k, o, e.y)); e.dead = 0.01; }
  } else {
    if (e.sp > 0.3) { e.sp = Math.max(0, e.sp - 7 * dt); o.x += Math.sin(o.h) * e.sp * dt; o.z += Math.cos(o.h) * e.sp * dt; e.y = fieldY(o.x, o.z); }
    if (!e.fires.length && e.dead > 0.3) for (const [a, b, h] of [[3.5, 1, 2.6], [-3.5, 0, 2.6], [0, -5, 4], [0, 7, 4]]) { const q = new THREE.Object3D(); q.position.set(a, h, b); g.add(q); const f = startFire(q); if (f) e.fires.push(f); }
    if (Math.random() < dt * 9 && e.d < 600) emit({ x: o.x + Math.random() * 6 - 3, y: e.y + 5, z: o.z + Math.random() * 6 - 3, vy: 4, size: 3, grow: 3, life: 5, col: [0.05, 0.05, 0.05], a: 0.75, up: 1, windy: 1 });
    if (e.dead > 48) { for (let i = 0; i < 26; i++) { const [a, b] = local(o, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 34); emit({ x: a, y: e.y + 2 + Math.random() * 3, z: b, vy: 1, size: 6, grow: 3, life: 3.5, col: [0.55, 0.55, 0.55], a: 0.95, in: 3 }, true); } e.dead = -1e9; e.end = 1; }
    if (e.end && (e.end += dt) > 2) { drop({ ...e, dead: true }, n); return; }
  }
  g.position.set(o.x, e.y, o.z); g.rotation.y = o.h; e.d = Math.hypot(o.x - C.camera.position.x, o.z - C.camera.position.z); o.eng = 0; e.L.set(o, e.d, dt);
}
export const flying = () => [...live.values()];
