// Getting to a car's door, and pulling somebody out through it (Dain, 2026-12-22: "carjacking should also show the
// player ripping out the person", "people when carjacking just walking right through cars to the driver door").
//  - doorSpot / routeTo / follow: where to stand at a door, and a way there round the cars and walls in between. Used by
//    you, townspeople walking to their car, police going back to theirs and a driver coming back for theirs.
//  - pull: one choreography for every carjacking: both hands on the driver, dragged out of the seat through the door
//    opening, swung round and thrown down behind the door. main.js plays it with you as the jacker (or as the victim),
//    carjack.js with a driver taking their car back, hub/remotes.js for other players on your screen.
// Everything here is in the car's own frame: `out` = metres out from its middle on the door's side, `fw` = metres forward.
import * as THREE from 'three';
import * as W from './world.js';
import { boxOf } from './vehicles.js';
import { reach } from './people/ik.js';
import { angDiff } from './util.js';

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const SEATS = ['D', 'P', 'RL', 'RR', 'R2L', 'R2R'];
const KEYS = ['doorL', 'doorR', 'doorL2', 'doorR2'];

// ---------- doors ----------
const bb = new THREE.Box3(), bt = new THREE.Box3(), mt = new THREE.Matrix4();
// a door's hinge, length and outer face, measured once off the model: { hx, hz, len, face } or null (no such door)
export function doorGeom(v, seat = 0) {
  const U = v.mesh.userData, P = U.parts, d = P?.[KEYS[seat]], root = U.body?.children[0];
  if (!d || !root) return null;
  const G = P.doorGeo || (P.doorGeo = {}); if (G[seat] !== undefined) return G[seat];
  const r = d.rotation.y; d.rotation.y = 0; d.updateWorldMatrix(true, true); mt.copy(root.matrixWorld).invert(); bb.makeEmpty();
  d.traverse((o) => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.union(bt.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(mt)); } });
  d.rotation.y = r; d.updateWorldMatrix(false, true);
  if (bb.isEmpty()) return (G[seat] = null);
  const hz = d.position.z, len = Math.max(0.5, Math.min(1.6, hz - bb.min.z));
  // (a handle, a mirror or a step can stand out past the panel: the face is held to the car's own width)
  return (G[seat] = { hx: Math.abs(d.position.x), hz, len, y: bb.min.y + (bb.max.y - bb.min.y) * 0.56, face: Math.max(Math.abs(d.position.x), Math.min(v.T.wid / 2 + 0.03, Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)))) });
}
// where you stand to work a door: by its handle, at the back edge, clear of its swing (bikes and open things: beside the seat)
export function standAt(v, seat, o) {
  const T = v.T, g = T.bike || T.open ? null : doorGeom(v, seat);
  if (T.bike || T.open) { o.out = T.bike && !T.open ? 0.62 : T.wid / 2 + 0.34; o.fw = (v.mesh.userData.parts?.seats?.D?.z ?? 0) + 0.05; o.sill = T.bike ? 0.3 : T.wid / 2; }
  else if (g) { o.out = Math.max(g.face, T.wid / 2 - 0.05) + 0.42; o.fw = g.hz - g.len - 0.08; o.sill = g.face; }
  else { o.out = T.wid / 2 + 0.42; { const D = v.mesh.userData.parts?.seats?.[SEATS[seat]]; o.fw = T.doorZ ? T.doorZ : D ? D.z + 0.25 : seat > 1 ? 0.25 - (seat >> 1) * Math.min(1.1, T.len * 0.2) : 0.25; } // (no door that opens: beside the seat itself; a jet's cockpit is 4 m ahead of its middle)
    o.sill = T.wid / 2; }
  o.S = seat & 1 ? -1 : 1;
  return o;
}
const sp0 = {};
export function doorSpot(v, seat = 0) {
  const s = standAt(v, seat, sp0), ch = Math.cos(v.h), sh = Math.sin(v.h);
  return { x: v.x + ch * s.S * s.out + sh * s.fw, z: v.z - sh * s.S * s.out + ch * s.fw };
}

// where a door's handle is right now (it swings with the door); false: no such door
export function handleAt(v, seat, o) {
  const g = doorGeom(v, seat), d = g && v.mesh.userData.parts[KEYS[seat]]; if (!g) return false;
  d.updateWorldMatrix(true, false);
  o.set((seat & 1 ? -1 : 1) * (g.face - g.hx + 0.03), g.y - d.position.y, -g.len + 0.13); d.localToWorld(o); return true;
}
// put a hand on the handle (call after the pose); k: how far through the opening
export function handOnDoor(ch, v, seat, w) {
  if (w > 0.01 && handleAt(v, seat, T3)) { ch.g.updateMatrixWorld(true); const s = seat & 1 ? 'L' : 'R'; if (T3.distanceTo(ch.bones['upper_arm' + s].getWorldPosition(T2)) < 0.85) reach(ch, s, T3.x, T3.y, T3.z, w); }
}

// ---------- the way there ----------
const R = 0.33, GAP = 0.52, MAXC = 7; // a body's half width; how far round the corners people walk; cars looked at
const boxes = []; let nb = 0;
const nodes = Array.from({ length: 2 + MAXC * 4 }, () => ({ x: 0, z: 0, g: 0, f: 0, from: -1, done: false, ok: true }));
function addBox(v) { const b = boxOf(v), o = boxes[nb] || (boxes[nb] = {}); o.x = b.x; o.z = b.z; o.ax = b.ax; o.az = b.az; o.bx = b.bx; o.bz = b.bz; o.ha = b.ha; o.hb = b.hb; nb++; }
// does the straight line cross a car's body (grown by r)?
function crosses(b, x0, z0, x1, z1, r) {
  const px = x0 - b.x, pz = z0 - b.z, dx = x1 - x0, dz = z1 - z0; let lo = 0, hi = 1;
  for (let k = 0; k < 2; k++) {
    const ux = k ? b.bx : b.ax, uz = k ? b.bz : b.az, h = (k ? b.hb : b.ha) + r, p = px * ux + pz * uz, d = dx * ux + dz * uz;
    if (Math.abs(d) < 1e-6) { if (Math.abs(p) >= h) return false; continue; }
    let a = (-h - p) / d, c = (h - p) / d; if (a > c) { const t = a; a = c; c = t; }
    if (a > lo) lo = a; if (c < hi) hi = c; if (lo >= hi) return false;
  }
  return hi - lo > 1e-3;
}
function inside(b, x, z, r) { const px = x - b.x, pz = z - b.z; return Math.abs(px * b.ax + pz * b.az) < b.ha + r && Math.abs(px * b.bx + pz * b.bz) < b.hb + r; }
const free = (x, z, y) => { const p = W.pushOutCircle(x, z, 0.3, y); return Math.abs(p.x - x) + Math.abs(p.z - z) < 0.06; };
function clear(a, b, y, rs) {
  for (let i = 0; i < nb; i++) if (crosses(boxes[i], a.x, a.z, b.x, b.z, rs)) return false;
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.45);
  for (let i = 1; i < n; i++) if (!free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, y)) return false;
  return true;
}
// A way on foot from (x, z) to (tx, tz) past v and the cars near it: corner points in order, or null when there's none.
export function routeTo(x, z, y, v, tx, tz, cars) {
  nb = 0; addBox(v);
  const rad = v.T.len / 2 + 3.5;
  for (const c of cars) { if (nb >= MAXC) break; if (c !== v && !c.T.plane && !c.T.heli && Math.abs(c.y - y) < 3 && Math.hypot(c.x - v.x, c.z - v.z) < rad + c.T.len / 2) addBox(c); }
  for (let i = 1; i < nb; i++) if (inside(boxes[i], tx, tz, 0.22)) return null; // (another car stands right against that door)
  if (!free(tx, tz, y)) return null;
  const A = nodes[0], B = nodes[1]; A.x = x; A.z = z; B.x = tx; B.z = tz;
  // (standing pressed against a car already: the test shape shrinks so the start isn't inside it)
  let rs = R; for (let i = 0; i < nb; i++) while (rs > 0.02 && inside(boxes[i], x, z, rs)) rs -= 0.06; for (let i = 0; i < nb; i++) while (rs > 0.02 && inside(boxes[i], tx, tz, rs)) rs -= 0.06;
  let n = 2;
  for (let i = 0; i < nb; i++) { const b = boxes[i]; for (let k = 0; k < 4; k++) { const sa = (k & 1 ? 1 : -1) * (b.ha + GAP), sb = (k & 2 ? 1 : -1) * (b.hb + GAP), N = nodes[n++]; N.x = b.x + b.ax * sa + b.bx * sb; N.z = b.z + b.az * sa + b.bz * sb; } }
  for (let i = 0; i < n; i++) { const N = nodes[i]; N.g = i ? Infinity : 0; N.f = i ? Infinity : Math.hypot(tx - x, tz - z); N.from = -1; N.done = false; N.ok = i < 2; }
  for (let i = 2; i < n; i++) { const N = nodes[i]; N.ok = W.isLand(N.x, N.z) && free(N.x, N.z, y); for (let k = 0; k < nb && N.ok; k++) if (inside(boxes[k], N.x, N.z, rs)) N.ok = false; }
  for (;;) {
    let c = -1, f = Infinity; for (let i = 0; i < n; i++) if (!nodes[i].done && nodes[i].f < f) { f = nodes[i].f; c = i; }
    if (c < 0) return null;
    if (c === 1) break;
    const C = nodes[c]; C.done = true;
    for (let i = 1; i < n; i++) {
      const N = nodes[i]; if (N.done || !N.ok) continue;
      const g = C.g + Math.hypot(N.x - C.x, N.z - C.z); if (g >= N.g || !clear(C, N, y, rs)) continue;
      N.g = g; N.f = g + Math.hypot(tx - N.x, tz - N.z); N.from = c;
    }
  }
  const out = []; for (let i = 1; i > 0; i = nodes[i].from) out.unshift({ x: nodes[i].x, z: nodes[i].z });
  out.len = nodes[1].g; out.v = v; out.i = 0; out.vx = v.x; out.vz = v.z; out.vh = v.h; out.t = 0;
  return out;
}
// One step along a route: moves p ({ x, z, h }) at speed sp and returns the distance left (0 = there). The route is worked
// out again when the car has moved. p.route holds it between calls.
export function follow(p, v, seat, sp, dt, cars, turn = 10) {
  let r = p.route;
  if (!r || r.v !== v || r.seat !== seat || ((r.t += dt) > 0.3 && Math.abs(v.x - r.vx) + Math.abs(v.z - r.vz) + Math.abs(angDiff(v.h, r.vh)) > 0.05)) {
    const d = doorSpot(v, seat), was = r; r = routeTo(p.x, p.z, p.y || 0, v, d.x, d.z, cars);
    if (!r) { if (!was || was.v !== v) { p.route = null; return -1; } r = was; r.t = 0; } else { r.seat = seat; p.route = r; }
  }
  let step = sp * dt, left = 0;
  while (r.i < r.length) {
    const c = r[r.i], dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
    if (d > step) { p.x += dx / d * step; p.z += dz / d * step; p.h += angDiff(p.h, Math.atan2(dx, dz)) * Math.min(1, dt * turn); left = d - step; for (let i = r.i + 1; i < r.length; i++) left += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return left; }
    p.x = c.x; p.z = c.z; step -= d; r.i++;
  }
  return 0;
}

// ---------- the pull ----------
export const PULL = 1.35, TAKE = 0.17, THROW = 0.74; // seconds; when the driver leaves the seat; when they're let go (0..1)
// victim: k, out, fw, height (1 = seat, 0 = ground), heading off the car's (degrees, towards the door side)
const VIC = [[TAKE, 0, 0, 1, 0], [0.3, 0.42, 0.2, 0.92, 28], [0.42, 0.85, 0.45, 0.6, 72], [0.54, 1.25, 0.8, 0.12, 112], [0.64, 1.42, 1.25, 0, 145], [THROW, 1.5, 1.75, 0, 172], [1, 1.5, 1.75, 0, 180]];
// jacker: k, out past the stand spot, fw off it, heading off facing the car (degrees, towards the back)
const JCK = [[0, 0, 0, 0], [TAKE, -0.2, 0.16, 6], [0.3, -0.04, 0.12, 4], [0.42, 0.24, 0.05, 6], [0.54, 0.48, 0.1, 34], [0.64, 0.52, 0.02, 66], [THROW, 0.44, -0.18, 78], [0.86, 0.3, -0.08, 40], [1, 0, 0, 0]];
function at(tab, k, o) { let i = 0; while (i < tab.length - 2 && k > tab[i + 1][0]) i++; const a = tab[i], b = tab[i + 1], u = Math.max(0, Math.min(1, (k - a[0]) / (b[0] - a[0]))); for (let j = 1; j < a.length; j++) o[j] = a[j] + (b[j] - a[j]) * u; return o; }
const tmp = [], S0 = {}, sv = new THREE.Vector3();
// the driver's seat, where a seated body's origin goes, in the car's frame
function seatLocal(v, o) { const s = v.mesh.userData.parts?.seats?.D; o.x = s ? s.x : v.T.bike ? 0 : v.T.wid * 0.22; o.y = s ? s.y - 0.5 : 0.1; o.z = s ? s.z : 0; return o; }
const SL = {};
function place(v, S, out, fw, o) { const c = Math.cos(v.h), s = Math.sin(v.h); o.x = v.x + c * S * out + s * fw; o.z = v.z - s * S * out + c * fw; }
// where the one being pulled is at k: fills o { x, y, z, h }
export function victimAt(v, seat, k, o) {
  const st = standAt(v, seat, S0), sl = seatLocal(v, SL), S = st.S, a = at(VIC, k, tmp);
  const so = sl.x * S, end = st.sill + 0.42, u = a[1] / 1.5; // (0 at the seat, 1.0 where they're thrown)
  // (out through the opening first, straight across from the seat, then back along the car, inside the jacker's turn)
  const out = so + (end - so) * Math.min(1, u * 1.12), fwT = st.fw - 0.15 - (a[2] - 0.8) * 0.95, f = sm((a[1] - 0.35) / 0.9);
  place(v, S, out, sl.z + (fwT - sl.z) * f, o);
  const g = W.groundHeight(o.x, o.z, v.y + 1); o.y = g + Math.max(0, v.y + sl.y - g) * sm(a[3]);
  o.h = v.h + S * a[4] * Math.PI / 180;
  return o;
}
export function jackerAt(v, seat, k, o) {
  const st = standAt(v, seat, S0), S = st.S, a = at(JCK, k, tmp);
  place(v, S, st.out + a[1], st.fw + a[2], o);
  o.h = v.h - S * (90 + a[3]) * Math.PI / 180;
  return o;
}
// how they fly off when they're let go: away behind the door, a little outwards
export function throwVel(v, seat, hard = 1) {
  const S = seat & 1 ? -1 : 1, c = Math.cos(v.h), s = Math.sin(v.h);
  return { x: (c * S * 0.9 - s * 3.1) * hard + (v.vx || 0), y: 1.1, z: (-s * S * 0.9 - c * 3.1) * hard + (v.vz || 0) };
}
// The jacker's hands on the other one: the near upper arm and the collar. Call after both are posed.
export function holdOn(jch, vch, seat, k) {
  if (!jch?.bones || !vch?.bones || !jch.g.visible) return;
  const w = sm((k - 0.05) / 0.11) * (1 - sm((k - THROW + 0.03) / 0.06)); if (w < 0.01) return;
  const S = seat & 1 ? -1 : 1, near = S > 0 ? 'L' : 'R', nh = S > 0 ? 'R' : 'L';
  vch.g.updateWorldMatrix(true, true); jch.g.updateMatrixWorld(true);
  const a = vch.bones['upper_arm' + near], f = vch.bones['forearm' + near], c = vch.bones.chest, n = vch.bones.neck;
  if (!a || !c) return;
  // (never grabs thin air: the hand only closes on them within arm's reach, a body lagging on another screen isn't)
  a.getWorldPosition(sv); if (f) sv.lerp(f.getWorldPosition(T2), 0.4); if (sv.distanceTo(jch.bones['upper_arm' + nh].getWorldPosition(T3)) < 1.0) reach(jch, nh, sv.x, sv.y, sv.z, w);
  c.getWorldPosition(sv); if (n) sv.lerp(n.getWorldPosition(T2), 0.55); T2.set(S * 0.1, 0, 0.13).applyQuaternion(vch.g.getWorldQuaternion(Q)); sv.add(T2);
  if (sv.distanceTo(jch.bones['upper_arm' + near].getWorldPosition(T3)) < 1.0) reach(jch, near, sv.x, sv.y, sv.z, w);
}
const T2 = new THREE.Vector3(), T3 = new THREE.Vector3(), Q = new THREE.Quaternion();
