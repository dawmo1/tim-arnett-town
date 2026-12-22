// Riding (Dain, 2026-12-22: "they dont touch handles on bikes or mopeds", "it just slants one way or the other when
// turning"): everybody on a motorbike, scooter, dirt bike, cruiser, sport bike, ATV or jet ski: you, other players,
// townspeople, a passenger behind. The body is placed in the bike's own frame, so it leans, dips and wheelies with it;
// then the hands go onto the grips and the feet onto the pegs with two-bone IK, whatever the pose did.
//   ride(ch, v, dt, seat, child)  places the body and returns the animateCharacter state (add the weapon fields to it)
//   rideHands(ch, v, seat, aim)   after animateCharacter: hands and feet (aim: the right hand holds a gun)
//   leanBike(v, dt)               the lean: eased, from the speed and the turn rate, a little onto the side stand foot at rest
import * as THREE from 'three';
import { pull } from './ik.js';
import { restOf } from './pose.js';

// g: grip (x out, y up, z forward); f: where the ball of the foot goes; lean: torso, degrees forward; tuck: more at speed;
// knee: how far the inside knee comes out in a hard corner; foot: puts a foot down when it's stopped
const B = (g, f, lean, tuck, knee, foot = 1) => ({ g, f, lean, tuck, knee, foot });
const RIDE = {
  Motorbike: B([0.325, 1.098, 0.457], [0.19, 0.4, -0.13], 16, 16, 20),
  Scooter: B([0.325, 1.058, 0.522], [0.12, 0.32, 0.2], 3, 5, 5),
  'Dirt bike': B([0.345, 1.198, 0.507], [0.17, 0.415, -0.105], 14, 8, 16),
  'Cruiser bike': B([0.42, 1.154, 0.435], [0.25, 0.325, 0.44], -4, 3, 6),
  'Sport bike': B([0.295, 0.953, 0.405], [0.19, 0.445, -0.185], 38, 16, 34),
  ATV: B([0.415, 1.068, 0.368], [0.34, 0.37, 0.08], 12, 8, 4, 0),
  'Jet ski': B([0.29, 1.138, 0.188], [0.38, 0.57, 0.02], 8, 14, 4, 0),
};
export const rideOf = (v) => RIDE[v.T.name];

const tv = new THREE.Vector3(), tq = new THREE.Quaternion(), tw = new THREE.Vector3(), HL = Math.PI / 180;
const cl = (x, a, b) => (x < a ? a : x > b ? b : x), sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function leanBike(v, dt) {
  const sp = v.speed || 0, still = Math.abs(sp) < 0.9 && !(v.air > 0.05);
  const want = still ? (RIDE[v.T.name]?.foot || v.T.ebike ? -0.07 : 0) : cl(-Math.atan2((v.w || 0) * sp, 9.8) * 0.95, -0.72, 0.72) * sm((Math.abs(sp) - 0.6) / 3);
  v.lean = (v.lean ?? 0) + (want - (v.lean ?? 0)) * Math.min(1, dt * 7);
  return v.lean;
}

export function ride(ch, v, dt, seat = 0, child = false) {
  const R = RIDE[v.T.name], S = ch._rs || (ch._rs = { st: { sit: true, pedal: null, weapon: 'none', wmodel: null, seatAim: null }, pd: { legs: [-60, 80, -10, -60, 80, -10], lean: 0, roll: 0, out: [0, 0], reach: [-58, 6, -34], ride: true }, foot: 0, back: 0, tuck: 0 });
  const st = S.st, pd = S.pd; st.pedal = pd; st.seatAim = null; st.weapon = 'none'; st.wmodel = null; st.rifle = undefined;
  const P = v.mesh.userData.parts, root = v.mesh.userData.body?.children[0], D = P?.seats?.D;
  const sp = Math.abs(v.speed || Math.hypot(v.vx || 0, v.vz || 0)), k = Math.min(1, dt * 5), lean = v.tilt || 0;
  S.tuck += (sm(sp / (v.T.max * 0.8)) - S.tuck) * k; S.back += (((v.brk || 0) > 0.05 && sp > 3 ? 1 : 0) - S.back) * k;
  S.foot += ((R.foot && !seat && sp < 0.9 && !(v.air > 0.05) ? 1 : 0) - S.foot) * Math.min(1, dt * 7);
  const hard = cl(Math.abs(lean) / 0.6, 0, 1), sg = Math.sign(lean); // (+ leans to the right)
  pd.lean = seat ? 8 + R.lean * 0.4 : R.lean + R.tuck * S.tuck - (7 + R.lean * 0.15) * S.back + (seat ? 0 : (ch._gr || 0) * 17);
  pd.roll = -lean / HL * 0.75; pd.out[0] = sg < 0 ? R.knee * hard : 0; pd.out[1] = sg > 0 ? R.knee * hard : 0;
  // the hips: on the seat, over towards the inside of the corner, slid back under braking
  const hip = ch._hipL || (ch._hipL = new THREE.Vector3(0.09, 0.53, 0));
  const sy = D ? D.y : 0.85, sz = D ? D.z : -0.2, p = seat ? P?.seats?.P : null;
  const ox = -sg * hard * (R.knee > 10 ? 0.07 : 0.03), oy = (seat ? (p ? p.y : sy + 0.05) : sy) + 0.085 - hip.y, oz = (seat ? (p ? p.z : sz - 0.36) : sz - 0.05 * S.back + (ch._gr || 0) * 0.14) - hip.z;
  if (child) { ch.g.position.set(ox, oy, oz); ch.g.rotation.set(0, 0, 0); }
  else if (root) {
    v.mesh.position.set(v.x, v.y, v.z); v.mesh.rotation.y = v.h; root.updateWorldMatrix(true, false);
    root.localToWorld(tv.set(ox, oy, oz)); ch.g.position.copy(tv); ch.g.quaternion.copy(root.getWorldQuaternion(tq));
  }
  return st;
}

// a spot in the bike's frame to world
const at = (root, x, y, z) => root.localToWorld(tw.set(x, y, z));
const ax = new THREE.Vector3(), bx = new THREE.Vector3();
// The palm on (x, y, z) of the bike: the hand bone is the wrist, so the wrist is aimed short of it, twice (the hand turns
// as the arm bends)
function palm(ch, root, side, x, y, z) {
  const hd = ch.bones['hand' + side], lo = ch.bones['forearm' + side]; if (!hd || !lo) return;
  at(root, x, y, z); const X = tw.x, Y = tw.y, Z = tw.z;
  for (let i = 0; i < 2; i++) {
    lo.getWorldPosition(ax); hd.getWorldPosition(bx); ax.subVectors(bx, ax).normalize().multiplyScalar(0.075);
    pull(ch, 'upper_arm' + side, 'forearm' + side, 'hand' + side, X - ax.x, Y - ax.y + 0.012, Z - ax.z, side);
  }
}
// (short arms or far bars: what's missing brings the rider forward over the next few frames, bent further and up the seat)
export function gripHands(ch, root, g, aim) {
  const u = ch.bones.upper_armL, f = ch.bones.forearmL, h = ch.bones.handL;
  if (u && f && h) {
    u.getWorldPosition(ax); f.getWorldPosition(bx); const l1 = ax.distanceTo(bx); h.getWorldPosition(tv); const l2 = bx.distanceTo(tv);
    const miss = ax.distanceTo(at(root, g[0], g[1], g[2])) - (l1 + l2 + 0.075) * 0.975;
    ch._gr = cl((ch._gr || 0) + cl(miss, -0.03, 0.12) * 0.9, 0, 1);
  }
  palm(ch, root, 'L', g[0], g[1], g[2]); if (!aim) palm(ch, root, 'R', -g[0], g[1], g[2]);
}

export function rideHands(ch, v, seat = 0, aim = false) {
  const R = RIDE[v.T.name], root = v.mesh.userData.body?.children[0]; if (!R || !root || !ch.bones || !ch.g.visible) return;
  ch.g.updateMatrixWorld(true);
  // where the hip joint ended up, for the next frame's seat (it depends on the body's build and the pose)
  const t = ch.bones.thighL; if (!t) return;
  t.getWorldPosition(tv); ch.g.worldToLocal(tv);
  const h = ch._hipL; h.y += (tv.y - h.y) * 0.5; h.z += (tv.z - h.z) * 0.5;
  const D = v.mesh.userData.parts?.seats?.D, S = ch._rs, f = R.f;
  if (seat) { palm(ch, root, 'L', 0.17, (D?.y ?? 0.85) + 0.2, (D?.z ?? -0.2) + 0.02); if (!aim) palm(ch, root, 'R', -0.17, (D?.y ?? 0.85) + 0.2, (D?.z ?? -0.2) + 0.02); }
  else gripHands(ch, root, R.g, aim);
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, k = i ? 0 : sm(S.foot); // (the left one goes down at a stop)
    let x = f[0] * s, y = f[1] + 0.085, z = f[2] - 0.07; if (seat) { y += 0.06; z = (D?.z ?? -0.2) - 0.18; x = 0.2 * s; }
    if (k) { x += (0.34 - x) * k; y += (0.085 + 0.34 * 0.07 - y) * k + Math.sin(k * Math.PI) * 0.06; z += ((D?.z ?? 0) + 0.12 - z) * k; }
    at(root, x, y, z); pull(ch, i ? 'thighR' : 'thighL', i ? 'shinR' : 'shinL', i ? 'footR' : 'footL', tw.x, tw.y, tw.z, i ? 'R' : 'L');
  }
  // soles level with the bike again (the shins have moved)
  root.getWorldQuaternion(tq);
  for (const n of FEET) { const b = ch.bones[n]; b.parent.getWorldQuaternion(q2); b.quaternion.copy(q2.invert()).multiply(tq).multiply(restOf(n)); }
}
const FEET = ['footL', 'footR'], q2 = new THREE.Quaternion();
