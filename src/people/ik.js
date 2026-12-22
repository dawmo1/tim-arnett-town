// Hands that touch things (Phase 10, ANI-05): a two-bone IK for the arms, run after the pose is written. The pose puts the
// hand roughly where it should be; this pulls it onto the exact spot (a counter top, a car door's handle, a door, the mouth,
// the card table) by bending the elbow to the right length and swinging the upper arm at it, faded in and out by a weight.
//
// Targets come either from the caller (st.ik = { L, R }, each a world point { x, y, z, w? } or a spot relative to the body
// { f (m forward), u (m up from the feet), s (m to the left), w? }, or 'mouth' / 'ear'), or from the action playing (ACT:
// paying at a counter, taking a bag, opening a car door, shouldering a door, eating and drinking, the chips at a table),
// so NPCs and other players doing those actions get it too at no network cost. Only while an action (or st.ik) asks for
// it: nothing runs for everyone else, and nothing allocates.
import * as THREE from 'three';
import { isPlay, playHands } from './play.js';
import { frame } from './gest.js';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
const u1 = new THREE.Vector3(), u2 = new THREE.Vector3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), qw = new THREE.Quaternion();
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const bell = (k, a, b) => sm((k - a) / 0.15) * sm((b - k) / 0.15); // in by a, out by b

// rotate bone b by the world rotation r (keeping its parent): b.world = r * b.world
function turnWorld(b, r) {
  b.getWorldQuaternion(qw); qw.premultiply(r);
  b.parent.getWorldQuaternion(qp);
  b.quaternion.copy(qp.invert().multiply(qw));
  b.updateMatrixWorld(true);
}

// Put the hand (side 'L' | 'R') at the world point (tx, ty, tz), weight w 0..1. The elbow bends in the plane it's already
// bent in (the pose's own bend picks which way it points); a straight arm bends outward and down.
const UP = { L: 'upper_armL', R: 'upper_armR' }, LO = { L: 'forearmL', R: 'forearmR' }, HD = { L: 'handL', R: 'handR' };
export function reach(ch, side, tx, ty, tz, w = 1) { pull(ch, UP[side], LO[side], HD[side], tx, ty, tz, side, w); }
// the same for any two bones and what's on the end of them (a leg: thigh, shin, foot)
export function pull(ch, a, b, c, tx, ty, tz, side, w = 1) {
  if (!(w > 0.001) || !ch.bones) return;
  const up = ch.bones[a], lo = ch.bones[b], hd = ch.bones[c];
  if (!up || !lo || !hd) return;
  up.getWorldPosition(A); lo.getWorldPosition(B); hd.getWorldPosition(C);
  T.set(tx, ty, tz);
  if (w < 1) T.lerpVectors(C, T, w);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  if (l1 < 1e-4 || l2 < 1e-4) return;
  const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, A.distanceTo(T)));
  // 1. the elbow: the angle at B that makes the shoulder-to-hand distance d
  u1.subVectors(A, B).normalize(); u2.subVectors(C, B).normalize();
  const cur = Math.acos(Math.max(-1, Math.min(1, u1.dot(u2))));
  const want = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
  N.crossVectors(u1, u2);
  if (N.lengthSq() < 1e-8) { // a straight arm: bend about the body's sideways axis
    N.set(side === 'L' ? 1 : -1, 0, 0).applyQuaternion(ch.g.getWorldQuaternion(qw)).cross(u1);
    if (N.lengthSq() < 1e-8) N.set(0, 1, 0);
  }
  N.normalize();
  q.setFromAxisAngle(N, want - cur); // (turning the forearm on about N opens the elbow)
  turnWorld(lo, q);
  // 2. the shoulder: swing the whole arm so the hand points at the target
  hd.getWorldPosition(C);
  u1.subVectors(C, A).normalize(); u2.subVectors(T, A).normalize();
  q.setFromUnitVectors(u1, u2);
  turnWorld(up, q);
}

// a spot given relative to the body, or by name, to world coordinates (into out)
const out = new THREE.Vector3(), hq = new THREE.Quaternion();
function resolve(ch, side, t) {
  if (typeof t === 'string') { // 'mouth' / 'ear': off the head bone
    if (t === 'strap') { const c = ch.bones.chest; c.getWorldPosition(out); return out.add(N.set(0.02, 0.06, 0.2).applyQuaternion(c.getWorldQuaternion(hq))); }
    if (t === 'horn' || t === 'dash') { // off the hands on the wheel: its middle, or the radio beside it
      const b = ch.bones; b.handL.getWorldPosition(out); b.handR.getWorldPosition(N); ch.g.getWorldQuaternion(hq);
      if (t === 'horn') return out.lerp(N, 0.55).add(N.set(0, -0.02, 0.04).applyQuaternion(hq));
      return out.copy(N).add(N.set(-0.2, -0.12, 0.07).applyQuaternion(hq));
    }
    const h = ch.bones.head; if (!h) return null;
    h.getWorldPosition(out); ch.g.getWorldQuaternion(hq);
    if (t === 'mouth') out.add(N.set(0, -0.03, 0.12).applyQuaternion(hq));
    else if (t === 'crown') out.add(N.set(side === 'L' ? 0.12 : -0.12, 0.17, 0.04).applyQuaternion(ch.bones.head.getWorldQuaternion(hq)));
    else if (t === 'eyes') out.add(N.set(side === 'L' ? 0.09 : -0.09, 0.07, 0.1).applyQuaternion(ch.bones.head.getWorldQuaternion(hq)));
    else if (t === 'face') out.add(N.set(side === 'L' ? 0.07 : -0.07, 0.03, 0.13).applyQuaternion(ch.bones.head.getWorldQuaternion(hq)));
    else out.add(N.set(side === 'L' ? 0.1 : -0.1, 0.02, 0.02).applyQuaternion(hq));
    return out;
  }
  if (t.x !== undefined) return out.set(t.x, t.y, t.z);
  const g = ch.g; g.getWorldQuaternion(hq);
  out.set(t.s || 0, t.u || 0, t.f || 0).applyQuaternion(hq).add(g.getWorldPosition(N));
  return out;
}

// Where each action puts the hands: [side, spot, weight(k)] (spots relative to the body, see resolve)
const MS = { f: 0, u: 0, s: 0 };
const ACT = {
  give: [['R', { f: 0.52, u: 1.0, s: -0.1 }, (k) => bell(k, 0.15, 0.85)]],
  take: [['L', { f: 0.52, u: 1.0, s: 0.1 }, (k) => bell(k, 0.15, 0.85)]],
  carOpen: [['R', { f: 0.46, u: 0.98, s: -0.2 }, (k) => bell(k, 0.25, 1.15)]], // the handle (doorSpot stands an arm's length off the door)
  door: [['R', { f: 0.5, u: 1.1, s: -0.16 }, (k) => bell(k, 0.25, 1.15)]],
  eat: [['R', 'mouth', (k) => 0.85 * Math.max(0, Math.sin(k * Math.PI * 4)) ** 2]],
  table: [['L', { f: 0.44, u: 0.86, s: 0.18 }, () => 0.9], ['R', { f: 0.46, u: 0.86, s: -0.16 }, () => 0.9]], // chips on the felt
  joystick: [['L', { f: 0.36, u: 1.0, s: 0.2 }, () => 0.95], ['R', { f: 0.38, u: 0.98, s: -0.15 }, () => 0.95]], // a cabinet's stick and buttons
  claw: [['R', { f: 0.42, u: 0.95, s: -0.1 }, () => 0.95]],
  swingSit: [['L', { f: 0.15, u: 1.12, s: 0.225 }, () => 1], ['R', { f: 0.15, u: 1.12, s: -0.225 }, () => 1]], // a swing's chains (yard.js)
  call: [['L', 'ear', () => 1]],
  face: [['L', 'face', () => 0.9], ['R', 'face', () => 0.9]], // hands to a hurt face
};
// Run after the pose is written (character.js animateCharacter). st.ik wins over the action's own spots.
// Punches: where the fist goes (forward, up, to the left), from k0 to the hit and back out, so every one lands out in
// front at the other one's head or ribs whatever the body's doing; the pose does the wind-up, the hips and the shoulders.
const FIST = {
  jab: ['L', 0.3, 0.42, 0.6, 0.35, 1.38, 0.1, 0.72, 1.46, 0],
  cross: ['R', 0.3, 0.42, 0.62, 0.3, 1.38, -0.12, 0.76, 1.46, 0],
  hook: ['R', 0.3, 0.48, 0.66, 0.34, 1.4, -0.46, 0.52, 1.45, 0.08],
  upper: ['R', 0.24, 0.42, 0.62, 0.3, 0.92, -0.14, 0.46, 1.5, -0.02],
};
const FT = { f: 0, u: 0, s: 0 };
function punch(ch, m) {
  const F = FIST[m.n]; if (!F) return;
  const k = m.k, w = k < F[2] ? sm((k - F[1] + 0.1) / 0.12) : 1 - sm((k - F[2] - 0.05) / (F[3] - F[2] - 0.05)); if (w <= 0.001) return;
  const e = sm((k - F[1]) / (F[2] - F[1]));
  FT.f = F[4] + (F[7] - F[4]) * e; FT.u = F[5] + (F[8] - F[5]) * e; FT.s = F[6] + (F[9] - F[6]) * e;
  ch.g.updateMatrixWorld(true);
  const p = resolve(ch, F[0], FT); if (p) reach(ch, F[0], p.x, p.y, p.z, w);
}
// a small hand job (gest.js): each hand between its two key spots, let go where a key frame leaves it out
const P0 = new THREE.Vector3(), GT = { f: 0, u: 0, s: 0 };
function spot(ch, S, p) { if (typeof p === 'string') return resolve(ch, S, p); GT.f = p[0]; GT.u = p[1]; GT.s = p[2]; return resolve(ch, S, GT); }
function gestHands(ch, a, st) {
  const F = frame(a), fa = F.a, fb = F.b, u = F.u, low = (st.speed || 0) > 0.3 || st.crouch; ch.g.updateMatrixWorld(true);
  for (let i = 0; i < 2; i++) {
    const S = i ? 'R' : 'L', p = fa[S], r = fb[S], w = (p ? 1 - u : 0) + (r ? u : 0); if (w < 0.001) continue;
    spot(ch, S, p || r); P0.copy(out);
    if (p && r && p !== r) { spot(ch, S, r); P0.lerp(out, u); }
    if (low && P0.y < ch.g.position.y + 0.5) P0.y = ch.g.position.y + 0.5; // (on the move: a stoop, the hand as low as it goes)
    reach(ch, S, P0.x, P0.y, P0.z, w);
  }
}
export function handIK(ch, st) {
  if (!ch.g || !ch.g.visible) return;
  if (st.melee) return punch(ch, st.melee);
  if (st.over && !st.act && !st.dead && !(st.swing > 0)) { gestHands(ch, st.over, st); if (!st.ik) return; }
  const ik = st.ik, a = st.act;
  if (a && isPlay(a.n)) { ch.g.updateMatrixWorld(true); playHands(ch, reach); return; }
  const list = !ik && (a ? ACT[a.n] : st.holdFace && !st.daze && ACT.face);
  if (!ik && !list) return;
  ch.g.updateMatrixWorld(true);
  if (ik) {
    for (const side of ['L', 'R']) { const t = ik[side]; if (!t) continue; const p = resolve(ch, side, t); if (p) reach(ch, side, p.x, p.y, p.z, t.w ?? 1); }
    return;
  }
  const mir = a?.side < 0;
  for (const [s0, spot, wf] of list) {
    const w = wf(a?.k || 0); if (w <= 0.001) continue;
    const side = mir ? (s0 === 'L' ? 'R' : 'L') : s0;
    let sp = spot;
    if (mir && typeof spot === 'object') { MS.f = spot.f; MS.u = spot.u; MS.s = -(spot.s || 0); sp = MS; }
    const p = resolve(ch, side, sp); if (p) reach(ch, side, p.x, p.y, p.z, w);
  }
}
