// Getting in and out of every kind of vehicle (Dain, 2026-12-22: "better getting-in animations for every kind of
// vehicle"). Three things on top of the poses (people/pose.js carIn, carInHigh, boatIn, bikeOn ...):
//  - a way in: into a car through the door; up the steps of a truck, a bus or a tractor; up a boarding ladder to a jet or
//    an airliner; over the hull and in through the hatch of a tank; over a boat's side; a leg over a bike. The body never
//    goes through the vehicle's side, and it climbs before it goes across.
//  - feet and hands: each foot stays where it was put down until it's lifted to the next step, the sill or the floor, and
//    the hands hold the rails, the door, the bars (two-bone IK, people/ik.js).
//  - getting out is the same thing played backwards.
// Everything's in the vehicle's own frame: out = metres from its middle on the door's side, y up, fw forward.
import * as THREE from 'three';
import * as jack from './jack.js';
import { pull, reach } from './people/ik.js';
import { gripHands, rideOf } from './people/ride.js';
import { RIG } from './ebikemodel.js';

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), cl = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k;
// what the shapes can't tell: sill = how far out you climb, F = the floor (or rim) you climb to, top = a rim or roof you
// stand on before going down into the seat, fw = where along it, lad = bring a ladder, inside = then out of sight
const SPECIAL = {
  'Fighter jet': { sill: 0.95, F: 2.35, top: 2.45, fw: 0.1, lad: 1 },
  Tank: { sill: 1.75, F: 1.45, top: 2.5, fw: 0.2, hatch: 1 },
  'Business jet': { sill: 1.0, F: 1.05, door: 5.2, lad: 1, inside: 1 },
  Helicopter: { sill: 0.8 }, 'Riverhawk UH-6': { sill: 1.12 }, 'Prop plane': { sill: 0.6 },
  'Crop duster': { sill: 0.55, F: 1.62, fw: -0.55 }, // (behind the wing, up the two steps in its side)
  Tractor: { sill: 0.92, fw: 1.21 }, Combine: { sill: 1.62, fw: 0.45 }, // (where their ladders are)
  Airliner: { sill: 1.95, F: 2.95, door: 12.6, lad: 1, inside: 1 },
};
export const noDoor = (v) => !!SPECIAL[v.T.name] || (!v.T.bike && !v.T.open && !v.mesh.userData.parts?.doorL); // (no door that opens: straight up or in)
const st0 = {}, C = Math.cos, N = Math.sin;
// how this seat is reached from the door on side `door`; cached on the vehicle
export function planOf(v, seat, door, root) {
  const c = v.brd || (v.brd = {}), key = seat * 10 + door; if (c[key]) return c[key];
  const T = v.T, X = SPECIAL[T.name] || {}, st = jack.standAt(v, door, st0), S = st.S, sx = (root.x - v.x) * C(v.h) - (root.z - v.z) * N(v.h), sz = (root.x - v.x) * N(v.h) + (root.z - v.z) * C(v.h), sy = root.y - v.y; // (the body's origin when seated)
  const P = { S, so: sx * S, sz, sy, kind: T.bike ? 'bike' : T.boat ? 'boat' : 'car', sill: X.sill ?? st.sill, st: { out: st.out, fw: st.fw } };
  const hip = sy + 0.5; P.F = X.F ?? (P.kind === 'boat' ? Math.max(0.2, hip - 0.45) : Math.max(0.15, hip - 0.28 - 0.16 * cl((hip - 0.55) / 0.5, 0, 1)));
  P.fw = X.door ?? (X.fw !== undefined ? sz + X.fw : Math.max(st.fw, Math.min(sz + 0.3, st.fw + 0.6)));
  P.top = X.top || 0; P.lad = X.lad; P.inside = X.inside; P.rim = P.kind === 'boat' ? Math.max(P.F + 0.12, T.hull === 'disp' ? 0.62 : T.name === 'Jet ski' ? 0.6 : 0.85) : 0;
  P.n = P.kind === 'car' && P.F > 0.55 ? Math.max(2, Math.round(P.F / (X.lad ? 0.3 : 0.38))) : 0; P.h = P.n ? P.F / P.n : 0;
  P.duck = P.n && !P.top && !P.inside ? 0.52 : 0; // (up the last step with the knees bent: the head goes in under the roof)
  P.up = P.n ? 0.25 + P.n * (X.lad ? 0.19 : 0.26) : 0; // (seconds on the steps)
  P.over = P.inside ? 1.1 : P.top ? 1.5 : P.kind === 'boat' ? 1 : T.bike ? 0.75 : T.hgt < 1.32 ? 1 : 0.9;
  P.door = door; P.seat = seat; P.floor = P.kind === 'car' && !X.F ? P.F : sy + 0.08;
  if (v.mesh.userData.parts?.seats?.D || !T.truck) c[key] = P; // (a stand-in body: measured again once its own is in)
  return P;
}
// place out / y / fw in the world (into o)
function put(v, P, out, y, fw, o) { o.x = v.x + C(v.h) * P.S * out + N(v.h) * fw; o.z = v.z - N(v.h) * P.S * out + C(v.h) * fw; o.y = v.y + y; return o; }

// Where the feet are on the steps, r = how many steps up: one foot at a time, two steps each.
const footA = (r, n) => Math.min(n, r < 1 ? sm(r) : 1 + 2 * (Math.floor((r - 1) / 2) + sm(((r - 1) / 2 % 1) * 2 - 1)));
const footB = (r, n) => Math.min(n, 2 * (Math.floor(r / 2) + sm((r / 2 % 1) * 2 - 1)));

// The body at time t (seconds) of getting in from the ground spot g ({ x, y, z } world): fills o { x, y, z, h, k (0..1 of
// going across), up (steps climbed or -1), hide, done }.
export function inAt(v, P, t, g, o) {
  const c = C(v.h), s = N(v.h), go = ((g.x - v.x) * c - (g.z - v.z) * s) * P.S, gf = (g.x - v.x) * s + (g.z - v.z) * c, gy = g.y - v.y, face = -P.S * Math.PI / 2;
  o.hide = false; o.done = t >= P.up + P.over; o.up = -1; o.k = 0;
  if (t < P.up) { // up the steps, facing them
    const u = t / P.up, r = u * P.n, a = sm(u * P.n * 0.9);
    put(v, P, mix(go, P.sill + 0.27, a), mix(gy, 0, a) + Math.max(0, P.h * (r - 0.4 * Math.min(1, r) * Math.min(1, P.n - r)) - P.duck * sm(u * 1.4 - 0.4)), mix(gf, P.fw, a), o);
    o.h = v.h + face; o.up = r; o.gy = gy; return o;
  }
  const k = o.k = Math.min(1, (t - P.up) / P.over), out0 = P.n ? P.sill + 0.27 : go, f0 = P.n ? P.fw : gf, y0 = P.n ? P.F - P.duck : gy;
  if (P.inside) { // in through the door and forward to the seat, out of sight once inside
    const a = sm(k / 0.4), b = sm((k - 0.4) / 0.6); o.hide = k > 0.42;
    put(v, P, mix(mix(out0, P.sill - 0.75, a), P.so, b), mix(P.F, P.sy, sm((k - 0.7) / 0.3)), mix(P.fw, P.sz, b), o); o.h = v.h + face * (1 - b); return o;
  }
  if (P.top) { // onto the rim (a step or two across), turn, and down into the seat
    const a = sm(k / 0.5), b = sm((k - 0.5) / 0.5);
    put(v, P, mix(out0, P.so, a), k < 0.5 ? mix(y0, P.top, sm(k / 0.3)) : mix(P.top, P.sy, b), mix(f0, P.sz, a), o); o.h = v.h + face * (1 - sm((k - 0.35) / 0.3)); return o;
  }
  if (P.kind === 'boat') { // a foot on the side, over it, down
    const a = sm(k / 0.45), b = sm((k - 0.35) / 0.65), mid = Math.max(P.so, P.sill - 0.15);
    const y = k < 0.45 ? mix(y0, P.rim - 0.12, sm(k / 0.42)) : mix(P.rim - 0.12, P.sy, sm((k - 0.45) / 0.55));
    put(v, P, mix(mix(out0, mid, a), P.so, b), y, mix(f0, P.sz, sm(k / 0.8)), o); o.h = v.h + face * (1 - sm((k - 0.3) / 0.5)); return o;
  }
  if (P.kind === 'bike') { const u = sm((k - 0.15) / 0.75); put(v, P, mix(out0, P.so, u), mix(y0, P.sy, sm((k - 0.45) / 0.5)) + 0.1 * Math.sin(Math.PI * cl((k - 0.2) / 0.6, 0, 1)), mix(f0, P.sz, u), o); o.h = v.h + face * (1 - sm((k - 0.05) / 0.4)); return o; }
  // a car seat: turn your back to it first, in under the roof, then drop; along the car before into it (through the middle
  // of the opening, not across its back edge)
  const u = sm((k - 0.18) / 0.7), uf = Math.min(1, u * 1.6), uy = P.n ? sm((k - 0.25) / 0.55) : sm((k - 0.12) / 0.45); // (down before across: the head goes in under the roof)
  put(v, P, mix(out0, P.so, u), mix(y0, P.sy, uy), mix(f0, P.sz, uf), o); o.h = v.h + face * (1 - sm(k / 0.55)); return o;
}

// ---------- feet and hands (after animateCharacter) ----------
const q = new THREE.Vector3(), HL = ['footL', 'footR'], TH = ['thighL', 'thighR'], SH = ['shinL', 'shinR'], SD = ['L', 'R'];
function foot(ch, i, v, P, out, y, fw, w) { if (w <= 0.01) return; put(v, P, out, y + 0.09, fw, q); pull(ch, TH[i], SH[i], HL[i], q.x, q.y, q.z, SD[i], w); }
function hand(ch, i, v, P, out, y, fw, w) { if (w <= 0.01) return; put(v, P, out, y, fw, q); reach(ch, SD[i], q.x, q.y, q.z, w); }
// g: the ground spot, o: what inAt gave, wheel: a driver (hands to the wheel at the end)
export function limbs(ch, v, P, g, o, wheel) {
  if (!ch.bones || o.hide || !ch.g.visible) return;
  ch.g.updateMatrixWorld(true);
  const near = P.S > 0 ? 1 : 0, far = 1 - near; // (facing it from its left, the right foot goes in first)
  const c = C(v.h), s = N(v.h), go = ((g.x - v.x) * c - (g.z - v.z) * s) * P.S, gf = (g.x - v.x) * s + (g.z - v.z) * c, gy = g.y - v.y;
  // your left is the vehicle's front or back depending on which side you're facing it from
  const side = (i) => (i === near ? 0.13 : -0.13);
  if (o.up >= 0) {
    const r = o.up, n = P.n, a = footA(r, n), b = footB(r, n), out = P.sill + 0.13, in0 = Math.min(1, r);
    foot(ch, near, v, P, mix(go, out, sm(a * 2)), a < 1 ? mix(gy, P.h, a) + 0.08 * Math.sin(a * Math.PI) : a * P.h, mix(gf, P.fw, sm(a * 2)) + side(near), 1);
    foot(ch, far, v, P, mix(go, out, sm(b)), b < 1 ? mix(gy, P.h, b) : b * P.h, mix(gf, P.fw, sm(b)) + side(far), 1);
    const hy = 1.32, wk = Math.min(1, r * 2.5); // (the hands go up the rails opposite the feet)
    hand(ch, near, v, P, P.sill + 0.05, b * P.h + hy, P.fw + 0.2, wk); hand(ch, far, v, P, P.sill + 0.05, a * P.h + hy, P.fw - 0.2, wk);
    return;
  }
  const k = o.k;
  if (P.inside) return;
  if (P.kind === 'bike') {
    foot(ch, far, v, P, go, gy, gf - 0.02, 1 - sm((k - 0.72) / 0.2)); // the standing leg
    const R = rideOf(v), root = v.mesh.userData.body?.children[0], G = R ? R.g : v.T.ebike ? EG : null;
    if (G && root && !P.seat) { if (v.T.ebike) { EG[0] = RIG.grip.x; EG[1] = RIG.grip.y; EG[2] = RIG.grip.z; } root.updateWorldMatrix(true, false);
      const w = sm((k - 0.05) / 0.2), w2 = sm((k - 0.4) / 0.3); q.set(P.S * G[0], G[1] + 0.02, G[2] - 0.06); root.localToWorld(q); reach(ch, SD[far], q.x, q.y, q.z, w); q.set(-P.S * G[0], G[1] + 0.02, G[2] - 0.06); root.localToWorld(q); reach(ch, SD[near], q.x, q.y, q.z, w2); }
    return;
  }
  const y0 = P.n ? P.F : gy, out0 = P.n ? P.sill + 0.13 : go, f0 = (P.n ? P.fw : gf);
  if (P.top) { // a step across the rim, then both feet down inside
    const e = (d) => sm((k - d) / 0.22), w = 1 - sm((k - 0.6) / 0.2);
    foot(ch, near, v, P, mix(out0, P.so - 0.12, e(0.06)), mix(y0, P.top, e(0.06)) + 0.12 * Math.sin(Math.PI * e(0.06)), mix(f0, P.sz + 0.05, e(0.06)) + side(near) * (1 - e(0.06)), w);
    foot(ch, far, v, P, mix(out0, P.so + 0.12, e(0.24)), mix(y0, P.top, e(0.24)) + 0.12 * Math.sin(Math.PI * e(0.24)), mix(f0, P.sz, e(0.24)) + side(far) * (1 - e(0.24)), w);
    const hw = Math.sin(Math.PI * cl((k - 0.5) / 0.5, 0, 1)); // hands on the rim going down
    hand(ch, near, v, P, P.so - 0.36, P.top + 0.06, P.sz + 0.18, hw); hand(ch, far, v, P, P.so + 0.36, P.top + 0.06, P.sz + 0.18, hw);
    return;
  }
  const fl = P.floor, a = sm((k - 0.06) / 0.28), b = sm((k - 0.4) / 0.3), w = 1 - sm((k - 0.78) / 0.2), rim = P.rim;
  if (rim) { // a boat: the first foot on the side, then in
    const a2 = sm((k - 0.5) / 0.25);
    foot(ch, near, v, P, mix(mix(out0, P.sill - 0.08, a), P.so - 0.1, a2), mix(mix(y0, rim, a), fl, a2) + 0.1 * Math.sin(Math.PI * a) * (1 - a2), mix(f0 + side(near), P.sz + 0.35, a2), w);
    foot(ch, far, v, P, mix(out0, P.so + 0.12, b), mix(y0, fl, b) + (rim - Math.min(y0, fl) + 0.12) * Math.sin(Math.PI * b) * 0.9, mix(f0 + side(far), P.sz + 0.3, b), w);
    return;
  }
  const lift = P.n ? 0.12 : 0.24;
  foot(ch, near, v, P, mix(out0, P.so - 0.1, a), mix(y0, fl, a) + lift * Math.sin(Math.PI * a), mix(f0 + side(near), P.sz + 0.5, a), w);
  foot(ch, far, v, P, mix(out0, P.so + 0.12, b), mix(y0, fl, b) + lift * Math.sin(Math.PI * b), mix(f0 + side(far), P.sz + 0.45, b), w);
  if (!wheel) return;
  const h = P.sy + 0.5; // the near hand to the wheel, the other off the door (jack.handleAt) and onto it last
  hand(ch, near, v, P, P.so - 0.12, h + 0.34, P.sz + 0.42, sm((k - 0.3) / 0.25) * (1 - sm((k - 0.88) / 0.12)));
  if (k < 0.5 && P.S > 0 && jack.handleAt(v, 0, q)) { q.y += 0.15; const ua = ch.bones['upper_arm' + SD[far]].getWorldPosition(q2); if (ua.distanceTo(q) < 0.8) reach(ch, SD[far], q.x, q.y, q.z, sm(k / 0.12) * (1 - sm((k - 0.36) / 0.14))); }
}
// sat in a helicopter: feet on the pedals, not through its belly
export function cabinFeet(ch, v) {
  if (!v.T.heli || !ch.bones || !ch.g.visible) return;
  ch.g.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) { q.set(i ? -0.13 : 0.13, 0.27, 0.5); ch.g.localToWorld(q); pull(ch, TH[i], SH[i], HL[i], q.x, q.y, q.z, SD[i]); }
}
const q2 = new THREE.Vector3(), EG = [0, 0, 0];

// ---------- the boarding ladder (a jet, an airliner): there while you're on it ----------
let lad = null, ladT = 0;
export function ladder(v, P, scene) {
  ladT = 0.6;
  if (!lad) {
    lad = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.55, metalness: 0.4 }), b = new THREE.BoxGeometry(1, 1, 1);
    const add = (x, y, z, X, Y, Z) => { const o = new THREE.Mesh(b, m); o.scale.set(x, y, z); o.position.set(X, Y, Z); o.castShadow = true; lad.add(o); return o; };
    lad.rails = [add(0.05, 1, 0.05, 0, 0, -0.24), add(0.05, 1, 0.05, 0, 0, 0.24)]; lad.rungs = []; for (let i = 0; i < 12; i++) lad.rungs.push(add(0.07, 0.035, 0.46, 0, 0, 0));
  }
  if (!lad.parent) scene.add(lad);
  lad.visible = true; put(v, P, P.sill + 0.06, 0, P.fw, lad.position); lad.rotation.y = v.h;
  for (const r of lad.rails) { r.scale.y = P.F + 0.95; r.position.y = (P.F + 0.95) / 2; }
  lad.rungs.forEach((r, i) => { r.visible = i < P.n; r.position.y = (i + 1) * P.h - 0.02; });
}
export function ladderTick(dt) { if (lad?.visible && (ladT -= dt) <= 0) { lad.visible = false; lad.removeFromParent(); } }
