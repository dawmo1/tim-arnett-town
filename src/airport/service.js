// The ramp at work: jet bridges that run out to a parked airliner's door and dock, belt loaders with bags riding up them,
// baggage tugs and carts shuttling to the terminal, a fuel truck, the pushback tug, cones, and a few of the crew. All of it
// follows from the timetable (flights.js), so everyone sees the same. Every kind of thing is one instanced draw.
import * as THREE from 'three';
import { STANDS } from './layout.js';
import { SPEC } from './planes3d.js';
import { Batch, surfAll } from '../matlib.js';
import { fieldY } from './field.js';
import { local, live } from './traffic.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addScripted, dropScripted } from '../npc.js';
import * as FL from './flights.js';

export const FLOOR = 9.2; // the concourse floor (terminal.js): where a jet bridge starts
let C = null, K = null, group = null;
export function initService(ctx) { C = ctx; }

// ---------- the models (nose +z, wheels on y = 0) ----------
const wheels = (b, xs, zs, r, w = 0.24) => { for (const x of xs) for (const z of zs) { b.cyl(x, r, z, r, w, 'rubber', 0x1a1a1b, { rz: Math.PI / 2, seg: 14 }); b.cyl(x + Math.sign(x) * (w / 2 + 0.005), r, z, r * 0.5, 0.02, 'steel', 0xb9bdc0, { rz: Math.PI / 2, seg: 10 }); } };
const MODELS = {
  tug: () => { const b = new Batch(); b.box(0, 0.62, 0.1, 1.36, 0.5, 2.7, 'powder', 0xf0f1ee, { bevel: 0.05 }); b.box(0, 0.98, 0.85, 1.3, 0.3, 1.1, 'powder', 0xf0f1ee, { bevel: 0.06 }); b.box(0, 0.9, -0.95, 1.3, 0.1, 0.75, 'rubber', 0x2a2b2d); for (const x of [-0.3, 0.3]) { b.box(x, 1.05, -0.35, 0.48, 0.12, 0.5, 'rubber', 0x1b1b1d, { bevel: 0.03 }); b.box(x, 1.32, -0.6, 0.48, 0.5, 0.1, 'rubber', 0x1b1b1d, { bevel: 0.03 }); } for (const x of [-0.62, 0.62]) for (const z of [0.35, -1.2]) b.box(x, 1.55, z, 0.06, 1.2, 0.06, 'steel', 0x3a3c3f); b.box(0, 2.16, -0.42, 1.36, 0.06, 1.75, 'powder', 0xf0f1ee); b.cyl(0, 1.32, 0.12, 0.17, 0.03, 'rubber', 0x111112, { rx: 1.0, seg: 14 }); b.box(0, 0.5, 1.5, 1.4, 0.22, 0.14, 'rubber', 0x1a1a1b); for (const x of [-0.45, 0.45]) b.box(x, 0.86, 1.42, 0.2, 0.13, 0.04, 'powder', 0xfff4d0); b.box(0, 2.24, -0.4, 0.18, 0.12, 0.18, 'powder', 0xff9a1a); b.box(0, 0.62, 0.1, 1.38, 0.09, 2.72, 'powder', 0xf2a21a, { bevel: 0 }); wheels(b, [-0.6, 0.6], [-0.85, 0.95], 0.34); return b; },
  cart: () => { const b = new Batch(); b.box(0, 0.52, 0, 1.5, 0.1, 2.5, 'steel', 0x8b9196); for (const x of [-0.7, 0.7]) for (const z of [-1.18, 1.18]) b.box(x, 1.2, z, 0.05, 1.3, 0.05, 'steel', 0x8b9196); b.box(0, 1.88, 0, 1.56, 0.06, 2.56, 'powder', 0x2d5c8f); b.box(0, 1.2, 0, 0.03, 1.28, 2.4, 'powder', 0x2d5c8f); const col = [0x232730, 0x7a1f24, 0x2b4a77, 0x4b4f55, 0x8a6b3e, 0x1f5a45]; for (let i = 0; i < 12; i++) { const x = i % 2 ? 0.38 : -0.38, z = -0.95 + (i >> 1 >> 0) % 3 * 0.8, y = i < 6 ? 0.76 : 1.16; b.box(x + (i % 3) * 0.03, y, z, 0.56, 0.36, 0.66 - (i % 3) * 0.08, 'fabric', col[i % 6], { bevel: 0.05 }); } b.box(0, 0.42, 1.55, 0.07, 0.06, 0.7, 'steel', 0x55595d); wheels(b, [-0.6, 0.6], [-0.85, 0.85], 0.24, 0.16); return b; },
  belt: () => { const b = new Batch(); b.box(-0.55, 0.62, -0.3, 0.75, 0.42, 5.2, 'powder', 0xeceeea, { bevel: 0.04 }); b.box(0.35, 0.58, -0.3, 1.1, 0.34, 5.2, 'powder', 0xeceeea, { bevel: 0.03 }); b.box(-0.6, 1.0, -1.6, 0.5, 0.12, 0.5, 'rubber', 0x1b1b1d); b.box(-0.6, 1.26, -1.86, 0.5, 0.5, 0.1, 'rubber', 0x1b1b1d); b.box(-0.6, 1.0, -0.8, 0.6, 0.5, 0.2, 'powder', 0xeceeea); b.box(0.4, 1.55, 0.3, 0.86, 0.16, 7.4, 'powder', 0xf2a21a, { rx: -0.21, bevel: 0.02 }); b.box(0.4, 1.645, 0.3, 0.66, 0.03, 7.36, 'rubber', 0x17181a, { rx: -0.21, bevel: 0 }); for (const s of [-1, 1]) b.box(0.4 + s * 0.42, 1.74, 0.3, 0.05, 0.12, 7.3, 'powder', 0xeceeea, { rx: -0.21, bevel: 0 }); b.box(0.4, 1.3, 2.1, 0.1, 1.2, 0.1, 'steel', 0x777b80); b.box(0.05, 0.62, -0.3, 1.98, 0.08, 5.24, 'powder', 0xf2a21a, { bevel: 0 }); wheels(b, [-0.8, 0.8], [-2.1, 1.6], 0.34); return b; },
  fuel: () => { const b = new Batch(); b.box(0, 0.75, 0, 1.0, 0.24, 8.4, 'steel', 0x33363a); b.box(0, 1.65, 3.2, 2.3, 1.7, 1.9, 'powder', 0xf5f5f2, { bevel: 0.12 }); b.box(0, 2.05, 3.9, 2.1, 0.75, 0.6, 'powder', 0x11161c, { bevel: 0.05, rx: -0.12 }); b.box(0, 2.0, 3.25, 2.34, 0.6, 1.1, 'powder', 0x11161c, { bevel: 0.05 }); b.cyl(0, 2.05, -0.9, 1.18, 6.0, 'powder', 0xf5f5f2, { rx: Math.PI / 2, seg: 24 }); for (const z of [-3.92, 2.12]) b.ball(0, 2.05, z, 1.17, 'powder', 0xf5f5f2, { sz: 0.18, seg: 20 }); b.cyl(0, 2.05, -0.9, 1.19, 0.6, 'powder', 0xc0262d, { rx: Math.PI / 2, seg: 24 }); for (const s of [-1, 1]) b.box(s * 1.02, 1.05, -0.4, 0.4, 0.7, 2.0, 'steel', 0xa8adb2); b.cyl(-1.25, 1.1, -0.4, 0.34, 0.24, 'rubber', 0x151516, { rz: Math.PI / 2, seg: 16 }); b.box(0, 0.7, 4.15, 2.3, 0.35, 0.16, 'steel', 0x33363a); b.box(0, 2.62, 3.1, 0.8, 0.14, 0.2, 'powder', 0xff9a1a); wheels(b, [-1.0, 1.0], [-3.2, -2.1, 3.0], 0.5, 0.3); return b; },
  push: () => { const b = new Batch(); b.box(0, 0.72, 0, 2.5, 0.62, 5.6, 'powder', 0xf2c230, { bevel: 0.07 }); b.box(0, 0.5, 0, 2.56, 0.2, 5.7, 'rubber', 0x1c1d1f); b.box(-0.55, 1.45, 1.5, 1.2, 0.95, 1.5, 'powder', 0x141a20, { bevel: 0.08 }); b.box(-0.55, 1.96, 1.5, 1.28, 0.08, 1.6, 'powder', 0xf2c230); b.box(-0.55, 2.07, 1.5, 0.2, 0.14, 0.2, 'powder', 0xff9a1a); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s * 1.262, 0.86, -2.2 + i * 0.85, 0.012, 0.2, 0.42, 'powder', 0x17181a, { bevel: 0 }); wheels(b, [-1.05, 1.05], [-1.8, 1.8], 0.5, 0.34); b.cyl(0, 0.55, 4.2, 0.07, 3.0, 'steel', 0xd9402a, { rx: Math.PI / 2, seg: 8 }); return b; },
  cone: () => { const b = new Batch(); b.box(0, 0.03, 0, 0.42, 0.05, 0.42, 'rubber', 0x1b1b1c); b.cyl(0, 0.38, 0, 0.16, 0.7, 'powder', 0xf2571a, { r2: 0.03, seg: 10 }); b.cyl(0, 0.44, 0, 0.115, 0.14, 'powder', 0xf6f6f4, { r2: 0.09, seg: 10 }); return b; },
  bag: () => { const b = new Batch(); b.box(0, 0.2, 0, 0.5, 0.34, 0.66, 'fabric', 0x30343c, { bevel: 0.05 }); return b; },
  // a jet bridge: the round end at the wall, two tunnels (one metre long, stretched), the cab at the door, the driven leg
  hub: () => { const b = new Batch(); b.cyl(0, -1.6, 0, 0.55, 3.4, 'concrete', 0xb9b8b2, { seg: 16 }); b.cyl(0, 1.4, 0, 2.05, 2.75, 'powder', 0xdfe2e4, { seg: 24 }); b.cyl(0, 2.85, 0, 2.2, 0.18, 'powder', 0x8d949b, { seg: 24 }); b.cyl(0, 0, 0, 2.2, 0.2, 'powder', 0x8d949b, { seg: 24 }); return b; },
  tunA: () => { const b = new Batch(); b.box(0, 1.35, 0.5, 2.7, 2.7, 1, 'powder', 0xdfe2e4, { bevel: 0 }); for (const s of [-1, 1]) { b.box(s * 1.36, 1.55, 0.5, 0.03, 0.8, 0.94, 'powder', 0x1c2630, { bevel: 0 }); b.box(s * 1.36, 0.5, 0.5, 0.04, 0.22, 1, 'powder', 0x12325f, { bevel: 0 }); } b.box(0, -0.1, 0.5, 1.4, 0.22, 1, 'steel', 0x6d7378, { bevel: 0 }); return b; },
  tunB: () => { const b = new Batch(); b.box(0, 1.33, 0.5, 2.42, 2.46, 1, 'powder', 0xd2d6d9, { bevel: 0 }); for (const s of [-1, 1]) b.box(s * 1.22, 1.5, 0.5, 0.03, 0.75, 0.94, 'powder', 0x1c2630, { bevel: 0 }); return b; },
  cab: () => { const b = new Batch(); b.cyl(0, 1.32, 0, 1.75, 2.7, 'powder', 0xdfe2e4, { seg: 20 }); b.box(0, 1.35, 1.35, 2.7, 2.6, 1.5, 'powder', 0xdfe2e4, { bevel: 0.03 }); for (let i = 0; i < 3; i++) b.box(0, 1.4, 2.12 + i * 0.13, 2.9 - (i % 2) * 0.16, 2.7 - (i % 2) * 0.16, 0.12, 'rubber', 0x24272b, { bevel: 0.02 }); b.box(0, 1.35, 2.52, 1.6, 2.1, 0.03, 'powder', 0x15181b, { bevel: 0 }); b.box(1.37, 1.7, 1.3, 0.03, 0.9, 1.0, 'powder', 0x1c2630, { bevel: 0 }); return b; },
  leg: () => { const b = new Batch(); for (const s of [-1, 1]) { b.box(s * 1.75, 0.5, 0, 0.34, 1, 0.34, 'powder', 0xe9b21c, { bevel: 0 }); } return b; },
  bogie: () => { const b = new Batch(); b.box(0, 0.62, 0, 3.9, 0.36, 0.5, 'powder', 0xe9b21c); wheels(b, [-1.4, -0.9, 0.9, 1.4], [0], 0.5, 0.3); return b; },
};
const MAX = { tug: 12, cart: 36, belt: 12, fuel: 12, push: 12, cone: 80, bag: 72, hub: 8, tunA: 8, tunB: 8, cab: 8, leg: 8, bogie: 8 };

function build() {
  group = new THREE.Group(); group.name = 'ramp'; K = {};
  for (const n in MODELS) { const g = MODELS[n]().mesh({ object: true }).geometry, m = new THREE.InstancedMesh(g, surfAll(true), MAX[n]); m.name = 'ramp-' + n; m.count = 0; m.frustumCulled = false; m.castShadow = !['bag', 'cone', 'leg'].includes(n); m.receiveShadow = true; group.add(m); K[n] = m; }
  C.scene.add(group);
}
let warm = null;
export const warmMesh = () => { if (!warm) { const b = new Batch(); b.box(0, 0, 0, 0.1, 0.1, 0.1, 'powder', 0xffffff); warm = new THREE.InstancedMesh(b.mesh({ object: true }).geometry, surfAll(true), 1); warm.setMatrixAt(0, new THREE.Matrix4()); warm.castShadow = warm.receiveShadow = true; } return warm; };
const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), ps = new THREE.Vector3(), sc = new THREE.Vector3();
const put = (n, x, y, z, h, sx = 1, sy = 1, sz = 1, rx = 0) => { const m = K[n]; if (m.count >= MAX[n]) return; mt.compose(ps.set(x, y, z), q.setFromEuler(eu.set(rx, h, 0, 'YXZ')), sc.set(sx, sy, sz)); m.setMatrixAt(m.count++, mt); };
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
// along a path of points at u 0..1: [x, z, heading]
function along(P, u) { let L = 0; const l = []; for (let i = 1; i < P.length; i++) { l.push(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); L += l[i - 1]; } let d = Math.max(0, Math.min(1, u)) * L; for (let i = 0; i < l.length; i++) { if (d <= l[i] || i === l.length - 1) { const k = Math.min(1, d / (l[i] || 1)), a = P[i], b = P[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1])]; } d -= l[i]; } return [...P[0], 0]; }

const bridgeSt = STANDS.filter((s) => s.bx).map((s) => ({ s, e: 0, box: '' }));
const crew = new Map(); // stand id -> people
// how far a stand's bridge is out (1 docked), with its own numbers; also what the terminal's inside shows at the gate
export function docked(o) { return !o || o.ph !== 'gate' ? 0 : Math.min(ease((o.tph - 14) / 20), ease((o.left - 40) / 20)); }

export function updateService(dt, t, cam) {
  const p = cam.position, d = Math.hypot(p.x - 5850, p.z - 7780), low = cam.far < 1000, on = d < (low ? 620 : 950);
  if (!on) { if (group?.visible) { group.visible = false; for (const b of bridgeSt) if (b.box) { removeBoxes('jb-' + b.s.id); b.box = ''; } for (const k of [...crew.keys()]) sack(k); } return; }
  if (!K) build(); group.visible = true; for (const n in K) K[n].count = 0;
  const at = new Map(); for (const e of live.values()) if (!e.dead) at.set(e.f.st.id, at.get(e.f.st.id)?.o.ph === 'gate' ? at.get(e.f.st.id) : e);
  const me = C.me(), mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
  for (const b of bridgeSt) bridge(b, at.get(b.s.id), mx, mz);
  const fine = low ? 260 : 520;
  for (const s of STANDS) {
    const e = at.get(s.id), ds = Math.hypot(s.x - p.x, s.z - p.z); if (ds > fine) { sack(s.id); continue; }
    if (e) work(s, e, t); staff(s, e, dt, Math.hypot(s.x - mx, s.z - mz));
  }
  for (const n in K) { const m = K[n]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; } }
}

function bridge(b, e, mx, mz) {
  const s = b.s, S = SPEC[s.k], o = e?.o, k = docked(o), st = { x: s.x - Math.sin(s.h) * (S.nose), z: s.z - Math.cos(s.h) * (S.nose), h: s.h };
  // where it goes: just off the front left door. Away from an aircraft it's drawn back to half that and swung clear
  const [ax, az] = local(st, S.R + 2.6, S.door), dx = ax - s.bx, dz = az - s.bz, L1 = Math.hypot(dx, dz), a1 = Math.atan2(dx, dz), L = 11 + (L1 - 11) * (0.42 + 0.58 * k), a = a1 + (1 - k) * 0.12 * (Math.sin(a1 - s.h) > 0 ? -1 : 1), gy = fieldY(ax, az), top = gy + S.sill - 0.06, endY = FLOOR - 0.1 + (top - FLOOR + 0.1) * (L / L1), sx = s.bx, sz = s.bz;
  const X = (l) => sx + Math.sin(a) * l, Z = (l) => sz + Math.cos(a) * l, slope = Math.atan2(endY - FLOOR + 0.1, L), Y = (l) => FLOOR - 0.1 + Math.tan(slope) * l, cs = Math.cos(slope);
  put('hub', sx, FLOOR - 0.1, sz, a); const la = Math.min(L * 0.62, L1 * 0.52); put('tunA', X(1.6), Y(1.6), Z(1.6), a, 1, 1, (la - 1.6) / cs, -slope); const l0 = Math.max(la - 4, 2); put('tunB', X(l0), Y(l0) + 0.02, Z(l0), a, 1, 1, (L - 0.8 - l0) / cs, -slope);
  const face = s.h - Math.PI / 2, ch = k > 0.02 ? face : a + (face - a) * 0.6; put('cab', X(L), endY, Z(L), Math.atan2(Math.sin(ch), Math.cos(ch))); const lg = L - 4.2, lgY = fieldY(X(lg), Z(lg)); put('bogie', X(lg), lgY, Z(lg), a); put('leg', X(lg), lgY + 0.6, Z(lg), a, 1, Math.max(0.3, Y(lg) + 1.4 - lgY - 0.6), 1);
  const near = Math.hypot(X(L / 2) - mx, Z(L / 2) - mz) < 90, key = near ? L.toFixed(1) + a.toFixed(2) : '';
  if (key !== b.box) { if (b.box) removeBoxes('jb-' + s.id); if (near) { const c = Math.cos(a), sn = Math.sin(a), q = [makeBox(X(L / 2), Z(L / 2), c, -sn, 1.35, L / 2, Math.min(FLOOR, endY) - 0.2, 2.9 + Math.abs(endY - FLOOR)), makeBox(sx, sz, 1, 0, 1.6, 1.6, FLOOR - 4, 7), makeBox(X(L), Z(L), c, -sn, 1.6, 1.6, endY, 2.7), makeBox(X(lg), Z(lg), c, -sn, 1.9, 0.5, lgY, 3)]; q[0].high = q[2].high = true; addBoxes('jb-' + s.id, q); } b.box = key; }
}

const GSE = new Map(); // stand id -> solid boxes key
function work(s, e, t) {
  const o = e.o, S = SPEC[s.k], g = (x, z) => fieldY(x, z), T = o.ph === 'gate' ? o.tph : -1, left = o.left ?? 0;
  const putL = (n, lx, lz, dh = 0, y = 0) => { const [x, z] = local(o, lx, lz); put(n, x, g(x, z) + y, z, o.h + dh); };
  if (o.ph === 'gate' && T > 6 && left > 14) for (const [x, z] of s.k === 'r' ? [[13, -3], [-13, -3], [1.5, S.nose + 1.4]] : [[18.5, -4], [-18.5, -4], [7.6, 9.6], [-7.6, 9.6], [1.8, S.nose + 1.6]]) putL('cone', s.k === 'c' ? x * 0.8 : x, z);
  // the belt loader at the hold on the right side, bags riding up (or down, while it's being emptied)
  const hold = { n: [-S.R - 4.9, 6.6], r: [-S.R - 4.6, -10.5], c: [S.R + 4.8, 5.6] }[s.k], side = Math.sign(hold[0]), hh = -side * Math.PI / 2;
  if (T > 22 && left > 70) {
    const k = Math.min(ease((T - 22) / 12), ease((left - 70) / 12)), hx = hold[0] + side * (1 - k) * 12; putL('belt', hx, hold[1], hh);
    if (k > 0.99) for (let i = 0; i < 5; i++) { const down = T < 200, u = (((t * 0.42 + i * 1.45) % 7) + 7) % 7, l = down ? 3.6 - u : -3.4 + u, [x, z] = local(o, hx - side * l + (side > 0 ? 0 : 0), hold[1] + (side < 0 ? 0.4 : -0.4)); put('bag', x, g(x, z) + 1.66 + (l - 0.3) * 0.213, z, o.h + hh, 0.9 + (i % 3) * 0.12, 0.9 + (i % 2) * 0.2, 0.9 + (i % 2) * 0.14, -0.21); }
    // the bag train: loaded by the hold, away to the terminal and back
    const A = local(o, hold[0] + side * 4.4, hold[1] - 9), B = local(o, hold[0] + side * 4.4, hold[1] + 5), D = local(o, hold[0] + side * 7, S.nose + 9), E = s.bx ? [s.bx + (A[0] - s.x) * 0.25, s.bz + (A[1] - s.z) * 0.25] : local(o, hold[0] + side * 6, S.nose + 26), F = local(o, hold[0] + side * 11, S.nose + 4), G = local(o, hold[0] + side * 11, hold[1] - 12), H = local(o, hold[0] + side * 7, hold[1] - 16), P = [A, B, D, E, F, G, H, A], PL = P.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
    const w = (T + s.x) % 130, u = w < 70 ? (B[0] - A[0] ? Math.hypot(B[0] - A[0], B[1] - A[1]) : 0) : 14 + ease((w - 70) / 60) * PL; for (let i = 0; i < 4; i++) { const [x, z, h] = along(P, ((u - i * (i ? 3.1 : 0) - (i ? 0.2 : 0) + PL) % PL) / PL); put(i ? 'cart' : 'tug', x, g(x, z), z, h); }
  }
  if (s.k !== 'c' && T > 50 && T < 330 && left > 60) { const k = Math.min(ease((T - 50) / 14), ease((330 - T) / 14)), w = s.k === 'n' ? 11.5 : 9; putL('fuel', -w - (1 - k) * 3, -2 - (1 - k) * 18, 0.12); }
  // the pushback tug: on the nose for the last minute, then all the way back with it, then away
  if ((o.ph === 'gate' && left < 60) || o.ph === 'push') { const k = o.ph === 'push' ? 1 : ease((60 - left) / 16), l = S.wb + 5.9 + (1 - k) * 14; const [x, z] = local(o, (1 - k) * -9, l); put('push', x, g(x, z), z, o.h + Math.PI + (1 - k) * 0.6); }
  else if (o.ph === 'start') { const k = o.tph / 30, [x, z] = local(o, -ease(k) * 16, S.wb + 5.9 + Math.sin(Math.min(1, k) * Math.PI) * 5); if (k < 1) put('push', x, g(x, z), z, o.h + Math.PI + Math.min(1.5, k * 2.4)); }
  void GSE;
}

// a couple of the ramp crew at each stand near you
function sack(id) { const w = crew.get(id); if (!w) return; for (const p of w) dropScripted(p); crew.delete(id); }
function staff(s, e, dt, dm) {
  const o = e?.o, want = o && dm < 110 && ['gate', 'in', 'push', 'start'].includes(o.ph) && !(o.ph === 'in' && o.tph < 60);
  if (!want || dm > 140) { if (dm > 130 || !o) sack(s.id); if (!want) return; }
  let w = crew.get(s.id); if (!w) { w = []; crew.set(s.id, w); for (let i = 0; i < 3; i++) { const [x, z] = local({ x: s.x, z: s.z, h: s.h }, [0, -7, -9][i], [6.5, -9, -13][i]), p = addScripted('worker', x, z, s.h + Math.PI); p.ramp = true; w.push(p); } }
  const S = SPEC[s.k];
  w.forEach((p, i) => {
    if (p.dead || p.mode !== 'script') return; let tx, tz, face, pose = null; const side = s.k === 'c' ? 1 : -1;
    if (i === 0) { const m = o.ph === 'in'; [tx, tz] = m ? local({ x: s.x, z: s.z, h: s.h }, 0, 8) : o.ph === 'push' || o.ph === 'start' ? local(o, 5.5, S.wb + 3) : local(o, 3.2, S.nose + 2.5); face = o.h + Math.PI; if (m) pose = 'wave'; }
    else { const L = { n: [6.6, 9.3], r: [-10.5, 7.8], c: [5.6, 8] }[s.k]; [tx, tz] = o.ph === 'gate' ? local(o, side * (L[1] + i * 0.6), L[0] + (i === 1 ? 1.5 : -1.5)) : local({ x: s.x, z: s.z, h: s.h }, side * 16, -4 - i * 2); face = o.h + (i === 1 ? Math.PI : 0); if (o.ph === 'gate' && o.tph > 34 && o.left > 70) pose = 'work'; }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 0.5) { p.h = Math.atan2(dx, dz); p.script.speed = d > 8 ? 3 : 1.3; p.script.pose = {}; } else { p.script.speed = 0; p.h += Math.atan2(Math.sin(face - p.h), Math.cos(face - p.h)) * Math.min(1, dt * 4); p.script.pose = pose === 'wave' ? { cheer: true } : pose === 'work' ? { sweep: true } : {}; }
  });
}
void FL;
