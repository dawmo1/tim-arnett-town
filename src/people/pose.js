// Animation for people. Every frame a target pose is built from what the person is doing (walking,
// running, aiming, smoking, cowering, climbing, swimming...), blended toward smoothly, and written to
// the skeleton. Angles are in degrees, in a "canonical" frame where the arms hang straight down:
//   x: swing forward/back (negative swings a limb forward; positive bends the spine/head forward,
//      and bends a knee back)   y: turn (positive = toward the character's left)
//   z: sideways (positive moves a limb tip toward the character's left, +X)
// Left bones (…L) are on +X; the character faces +Z.
import * as THREE from 'three';
import { T } from './rig.js';
import { isPlay, playPose } from './play.js';
import { gestPose } from './gest.js';

const DEG = Math.PI / 180;
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upper_armL', 'forearmL', 'handL', 'shoulderR', 'upper_armR', 'forearmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
export let REST = null;
const ARMS = new Set(['upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR']);

export function initPose() {
  if (REST || !T) return;
  const rig = T.rig; rig.updateMatrixWorld(true);
  const rigInv = new THREE.Quaternion(); rig.getWorldQuaternion(rigInv).invert();
  const C = {}, R = {};
  const down = new THREE.Vector3(0, -1, 0), y = new THREE.Vector3();
  const tpl = {}; for (const b of T.bones) tpl[b.name] = b;
  for (const n of BONES) {
    const b = tpl[n], q = new THREE.Quaternion(); b.getWorldQuaternion(q); q.premultiply(rigInv);
    R[n] = q;
    const c = q.clone();
    if (ARMS.has(n)) { y.set(0, 1, 0).applyQuaternion(q).normalize(); c.premultiply(new THREE.Quaternion().setFromUnitVectors(y, down)); }
    C[n] = c;
  }
  REST = {};
  for (const n of BONES) {
    const b = tpl[n], parent = b.parent && b.parent.isBone ? b.parent.name : null;
    REST[n] = { C: C[n], Cpi: parent ? C[parent].clone().invert() : new THREE.Quaternion(), p0: b.position.clone(), q0: b.quaternion.clone() };
  }
}

const e = new THREE.Euler(0, 0, 0, 'XYZ'), dq = new THREE.Quaternion(), wq = new THREE.Quaternion();
// write a pose (angles in degrees) to a character's bones
export const restOf = (n) => REST[n]?.C; // a bone's turn in the body's frame with the pose at zero
export function writePose(ch, P) {
  for (const n of BONES) {
    const b = ch.bones[n], r = REST[n], a = P[n];
    e.set(a[0] * DEG, a[1] * DEG, a[2] * DEG); dq.setFromEuler(e);
    b.quaternion.copy(wq.copy(r.Cpi).multiply(dq).multiply(r.C)); // (worked out aside: every write to a bone's own quaternion makes three.js redo its Euler angles)
  }
  const h = ch.bones.hips, p0 = REST.hips.p0;
  h.position.set(p0.x + P.root[0], p0.y + P.root[1], p0.z + P.root[2]);
}
export function blankPose() { const P = { root: [0, 0, 0] }; for (const n of BONES) P[n] = [0, 0, 0]; return P; }
function copyPose(dst, src) { for (const k in src) { const a = src[k], b = dst[k]; b[0] = a[0]; b[1] = a[1]; b[2] = a[2]; } }
// (bone angles ease the short way round: the crawl stroke's arm goes 180 -> -180 at the top of each stroke, the same
// angle, and a plain lerp swung the arm the whole way back round through the body in a frame or two)
const wrapD = (d) => d - 360 * Math.round(d / 360);
function lerpPose(cur, tgt, k) {
  for (const n in tgt) {
    const a = cur[n], b = tgt[n];
    if (n === 'root') { a[0] += (b[0] - a[0]) * k; a[1] += (b[1] - a[1]) * k; a[2] += (b[2] - a[2]) * k; continue; }
    for (let i = 0; i < 3; i++) { a[i] += wrapD(b[i] - a[i]) * k; if (a[i] > 540 || a[i] < -540) a[i] = wrapD(a[i]); }
  }
}
const add = (P, n, x, y = 0, z = 0) => { const a = P[n]; a[0] += x; a[1] += y; a[2] += z; };
const set = (P, n, x, y = 0, z = 0) => { const a = P[n]; a[0] = x; a[1] = y; a[2] = z; };
const sm = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

// relaxed standing: slight elbow bend, arms a touch out, breathing
function stand(P, t, ch) {
  const br = Math.sin(t * 1.6 + ch.seed) * 1.2;
  const ao = ch.armOut || 0; // heavier builds hold their arms out from the body
  set(P, 'upper_armL', 3, 0, 9 + ao); set(P, 'upper_armR', 3, 0, -9 - ao);
  set(P, 'forearmL', -13, -12); set(P, 'forearmR', -13, 12);
  set(P, 'handL', -3, -10, -4); set(P, 'handR', -3, 10, 4);
  add(P, 'chest', -br * 0.6); add(P, 'spine', 1);
  set(P, 'thighL', -2, 0, 2); set(P, 'thighR', 1, 0, -2); set(P, 'shinL', 3); set(P, 'shinR', 2);
  // weight shift
  const ws = Math.sin(t * 0.35 + ch.seed * 3) * 1.5;
  add(P, 'hips', 0, 0, ws); add(P, 'spine', 0, 0, -ws); P.root[0] += ws * 0.004;
}
// standing about like you own the pavement: the weight on one leg with that hip pushed out, the other knee loose and its
// foot turned, the shoulders tipped the other way, elbows soft and hanging clear of the body, the head cocked. Which leg,
// and how much, is each person's own (their seed); every half minute or so they swap.
function lounge(P, t, ch) {
  stand(P, t, ch);
  const w = Math.sin(t * 0.21 + ch.seed * 5), q = Math.max(-1, Math.min(1, w * 5)), k = ch.style === 'old' ? 0.5 : 1, a = Math.abs(q) * k * sm(clamp01(((ch.standT ?? 9) - 0.5) / 1.4)); // q 1: on the left leg (straight up at first: the hip goes out once you've stood a moment)
  const S = q > 0 ? 'L' : 'R', F = q > 0 ? 'R' : 'L', s = q > 0 ? 1 : -1, fem = ch.style === 'woman' ? 1.35 : 1, br = Math.sin(t * 1.6 + ch.seed);
  P.root[0] += s * 0.035 * a; P.root[1] -= 0.012 * a;
  add(P, 'hips', 0, -s * 5 * a, -s * 5.5 * fem * a); add(P, 'spine', -2.5, s * 3 * a, s * 7 * fem * a); add(P, 'chest', -2 - br * 0.4, s * 2 * a, s * 2.5 * a); add(P, 'neck', 3, 0, -s * 2 * a); add(P, 'head', 1, 0, -s * 3.5 * a);
  set(P, 'thigh' + S, 1, s * 4, s * (5.5 * fem - 1.5) * a - s * 1); set(P, 'shin' + S, 2); set(P, 'foot' + S, -2, s * 6);
  set(P, 'thigh' + F, -13 * a, -s * 14 * a, s * (5.5 * fem - 7) * a); set(P, 'shin' + F, 20 * a + 2); set(P, 'foot' + F, -7 * a, -s * 10 * a);
  const o = (ch.armOut || 0) - 1;
  set(P, 'upper_arm' + S, 7, s * 8, s * (11 + o)); set(P, 'forearm' + S, -15, -s * 14, -s * 2); set(P, 'hand' + S, -10, -s * 6, s * 7);
  set(P, 'upper_arm' + F, 1, -s * 10, -s * (12 + o)); set(P, 'forearm' + F, -24, s * 14, s * 2); set(P, 'hand' + F, -12, s * 6, -s * 7);
  set(P, 'shoulderL', 0, 0, -6); set(P, 'shoulderR', 0, 0, 6); // (shoulders down)
}
// how much a build's weight shows in the way it moves (bounce, sway, arm swing out from the body)
const HEFT = { heavy: 1.5, dad: 1.25, curvy: 1.2, muscle: 1.1, base: 1, female: 0.95, slim: 0.85, fit: 0.9 };
// ---- walking, running, sprinting ----
// The feet lead: each foot is planted for part of the stride and travels back exactly as fast as the body goes forward
// (nothing slides), rolls from the heel over the ball to the toes, then swings through; the legs are solved to reach it.
// On top of that the weight: the hips drop onto each heel, rise over the planted foot, shift and tip over it; shoulders
// turn against the hips; arms hang from loose shoulders and swing a little late.
// phase p: one stride = 2 pi, the left foot strikes at p = pi/2.
let LEG = null;
function legs() {
  const t = REST.shinL.p0.length(), s = REST.footL.p0.length(), h = REST.hips.p0.y;
  let y = 0; T.rig.updateMatrixWorld(true); for (const b of T.bones) if (b.name === 'thighL') { y = b.getWorldPosition(new THREE.Vector3()).y; } else if (b.name === 'footL') LEG = { ...(LEG || {}), a: b.getWorldPosition(new THREE.Vector3()).y };
  LEG = { ...LEG, t, s, y, h, wide: Math.abs(REST.thighL.p0.x) };
}
const cadence = (s, w, sty) => ((1 - w) * (0.58 + 0.27 * s) + w * (0.8 + 0.16 * s)) * (sty === 'old' ? 1.35 : sty === 'fat' ? 1.16 : sty === 'gang' ? 0.9 : sty === 'woman' ? 1.06 : 1); // strides a second
const mix = (a, b, k) => a + (b - a) * k;
const BALL = 0.115, HEEL = 0.055; // from the ankle, forward to the ball of the foot and back to the heel (m)
// where one ankle is at phase u (0 = its heel strikes) and how the foot is pitched (degrees, + = heel up)
function ankle(u, d, front, rear, w, spr, up, out) {
  const a0 = LEG.a;
  if (u < d) {
    const k = u / d, z = mix(front, rear, k), strike = (1 - w) * 20 * (1 - sm(clamp01(k / 0.22))), off = (52 + 8 * w) * sm(clamp01((k - 0.55) / 0.45)) ** 1.3, pit = off - strike, r = pit * DEG;
    if (off > strike) { const c = Math.cos(r), q = Math.sin(r); out.y = a0 * c + BALL * q; out.z = z + BALL - BALL * c + a0 * q; } else { const c = Math.cos(r), q = Math.sin(-r); out.z = z - HEEL + HEEL * c - a0 * q; out.y = a0 * c + HEEL * q; }
    out.p = pit; return;
  }
  const k = (u - d) / (1 - d); // the swing: heel up behind, the knee drives through, toes up to meet the ground
  ankle(d - 1e-4, d, front, rear, w, spr, up, out); const z0 = out.z, y0 = out.y, p0 = out.p; ankle(0, d, front, rear, w, spr, up, out); const z1 = out.z, y1 = out.y, p1 = out.p;
  const e = k * k * (3 - 2 * k), z = mix(z0, z1, mix(k, e, 0.55)) , kick = Math.sin(Math.PI * k ** 0.72);
  out.z = z - w * 0.10 * Math.sin(Math.PI * k) * (1 - k); out.y = mix(y0, y1, sm(k)) + up * kick * (1 - 0.35 * k); out.p = mix(p0, p1, sm(clamp01(k * 1.25))) + (12 + 34 * w) * Math.sin(Math.PI * clamp01(k * 1.6)) * (k < 0.625 ? 1 : 0) * 0.8;
}
const AK = { z: 0, y: 0, p: 0 };
function locomote(P, p, s, w, ch, spr = 0) {
  if (!LEG) legs();
  const sty = ch.style, hf = HEFT[ch.build] || 1, ws = 1 - w * 0.75, sd = Math.sin(ch.seed * 7.3), sd2 = Math.sin(ch.seed * 3.1 + 1), amp = Math.min(1, s / 1.1);
  const f = cadence(s, w, sty), d = mix(0.62, mix(0.34, 0.27, spr), w), reach = Math.min(mix(0.98, 1.06, w), s * d / f), front = reach * mix(0.44, 0.40, w), rear = front - reach;
  const s1 = Math.sin(p), c1 = Math.cos(p), two = Math.cos(2 * p); // s1 1: left foot in front; c1 -1: over the left foot
  const knee = sty === 'old' ? 0.045 : sty === 'gang' ? 0.014 : 0, up = mix(0.055, mix(0.20, 0.34, spr), w) * amp;
  // the pelvis: lowest just after each heel lands, highest over the planted foot (a run: highest in the air)
  const wl = 0.004 - knee - 0.004 * hf - (0.022 + 0.008 * hf) * amp * (0.5 - 0.5 * Math.cos(2 * p + 0.35 + Math.PI));
  const rl = -0.04 - 0.008 * hf + (0.034 + 0.006 * spr) * Math.cos(2 * (p - 0.62));
  let y0 = mix(wl, rl, w); P.root[2] = 0.012 * w;
  // (and never higher than the planted legs reach, all but straight)
  for (let i = 0; i < 2; i++) { let u = (p - Math.PI / 2) / (2 * Math.PI) + i * 0.5; u -= Math.floor(u); if (u > d) continue; ankle(u, d, front, rear, w, spr, up, AK); const m = (LEG.t + LEG.s) * 0.992; y0 = Math.min(y0, Math.sqrt(Math.max(0.3, m * m - AK.z * AK.z)) + AK.y - LEG.y); }
  P.root[1] = y0;
  const tip = -c1 * (sty === 'woman' ? 7.5 : sty === 'fat' ? 7 : 4.6) * amp * (1 - 0.45 * w), yaw = s1 * (sty === 'woman' ? 8 : 6 + 4 * w) * amp;
  P.root[0] = -c1 * (0.020 * hf + (sty === 'fat' ? 0.022 : 0)) * amp * (1 - 0.6 * w);
  const lean = mix(1.5 + sd * 1.5, 9 + 7 * spr, w);
  set(P, 'hips', lean * 0.35, yaw, tip); set(P, 'spine', lean * 0.5 - 1.5 * ws, -yaw * 1.1 - s1 * 2 * amp, -tip * 0.95); set(P, 'chest', lean * 0.3 + (1 - w) * 1.6 * hf * two * amp, -yaw * 0.55 - s1 * (3 + 5 * w) * amp, -tip * 0.35);
  // the legs, solved to the feet
  const hy = LEG.y + P.root[1], cross = sty === 'woman' ? 0.032 : sty === 'fat' ? -0.03 : sty === 'gang' ? -0.022 : 0.012;
  for (let i = 0; i < 2; i++) {
    const L = i === 0, S = L ? 'L' : 'R', g = L ? 1 : -1; let u = (p - Math.PI / 2) / (2 * Math.PI) + (L ? 0 : 0.5); u -= Math.floor(u);
    ankle(u, d, front, rear, w, spr, up, AK);
    const y = hy + g * Math.sin(tip * DEG) * LEG.wide - AK.y, z = AK.z - (g * -Math.sin(yaw * DEG) * LEG.wide) - P.root[2], D = Math.min(Math.hypot(y, z), (LEG.t + LEG.s) * 0.997);
    const A = Math.acos(Math.max(-1, Math.min(1, (LEG.t * LEG.t + D * D - LEG.s * LEG.s) / (2 * LEG.t * D)))), K = Math.PI - Math.acos(Math.max(-1, Math.min(1, (LEG.t * LEG.t + LEG.s * LEG.s - D * D) / (2 * LEG.t * LEG.s))));
    const th = -(Math.atan2(z, y) + A) / DEG, sh = K / DEG, planted = u < d ? 1 : 0.4;
    set(P, 'thigh' + S, th - P.hips[0], -yaw * 0.8 + g * (sty === 'gang' ? 8 : sty === 'fat' ? 10 : 4) * ws, -tip - g * (cross + 0.004 + P.root[0] * g * planted) / 0.82 / DEG * (1 - 0.3 * w)); set(P, 'shin' + S, sh); set(P, 'foot' + S, AK.p - th - sh);
  }
  // arms: hung from the shoulder, swinging against the legs and a touch behind them; the elbow opens at the back and
  // closes in front; running they fold and drive, fists coming in towards the chest
  const lag = p - 0.22, sw = (sty === 'old' ? 9 : 17 + 4 * sd2) * amp * Math.min(1.25, 0.6 + s * 0.3), ru = 42 + 14 * spr, o = (ch.armOut || 0) * 0.6 + (sty === 'gang' ? 7 : sty === 'fat' ? 6 : sty === 'woman' ? 1 : 3);
  for (let i = 0; i < 2; i++) {
    const g = i === 0 ? 1 : -1, S = i === 0 ? 'L' : 'R', q = -g * Math.sin(lag), q2 = -g * Math.sin(lag - 0.4), fwd = Math.max(0, q), bk = Math.max(0, -q); // q 1: this arm forward
    set(P, 'shoulder' + S, 0, g * q * -4 * amp, -g * (5 - 3 * w)); // (shoulders down, rolling with the arm)
    set(P, 'upper_arm' + S, mix(-q * sw * (q > 0 ? 1.15 : 0.95) + 3, -q * ru + 8, w), g * mix(4, 14 * fwd, w), g * mix(o + 2, 9 + o * 0.5 + 5 * bk, w));
    set(P, 'forearm' + S, mix(-15 - 15 * Math.max(0, q2) * amp - (sty === 'woman' ? 6 : 0), -88 - 22 * spr - 16 * q2, w), g * mix(-12, -10, w), g * -mix(1, 10 * fwd + 6, w));
    set(P, 'hand' + S, -4 - 5 * q2 * ws, -g * 14, -g * mix(5, 2, w));
  }
  // the head rides level, eyes ahead; the look drifts a little so nobody marches
  set(P, 'neck', 1.5 * ws - lean * 0.4, (yaw + s1 * 3 * amp) * 0.3); set(P, 'head', -lean * 0.65 - (1 - w) * 1.2 * two * amp + sd * 1.5, (yaw + s1 * 5 * amp) * 0.4 + sd2 * 2, tip * 0.25);
  const k = ws * amp;
  if (sty === 'gang') { add(P, 'spine', -5 * k, 0, c1 * 3 * k); add(P, 'chest', -4 * k, -s1 * 6 * k, c1 * 4 * k); add(P, 'head', 5 * k, s1 * 4 * k, -c1 * 5 * k + 3 * sd * k); add(P, 'upper_armL', s1 * 5 * k, 0, 3 * k); add(P, 'upper_armR', -s1 * 5 * k, 0, -3 * k); add(P, 'forearmL', -6 * k); add(P, 'forearmR', -6 * k); } // rolling off each leg, chest open, chin up
  else if (sty === 'fat') { add(P, 'spine', -5 * k); add(P, 'head', 3 * k); add(P, 'forearmL', -10 * k); add(P, 'forearmR', -10 * k); }
  else if (sty === 'old') { add(P, 'spine', 11 * k); add(P, 'chest', 9 * k); add(P, 'neck', 4 * k); add(P, 'head', -17 * k); add(P, 'forearmL', -14 * k); add(P, 'forearmR', -14 * k); }
  else if (sty === 'woman') { add(P, 'chest', -2 * k); add(P, 'forearmL', 0, 0, 5 * k); add(P, 'forearmR', 0, 0, -5 * k); }
  else { add(P, 'chest', -2.5 * k * (0.5 + 0.5 * sd2)); add(P, 'spine', 0, 0, c1 * 1.5 * k); }
}
// crouched: a low, bent-kneed sneak (moving) or a squat on the balls of the feet (still), hands up ready
function crouchPose(P, p, s, ch) {
  const amp = Math.min(1, s / 1.0), s1 = Math.sin(p), c1 = Math.cos(p);
  P.root[1] = -0.36 - 0.025 * amp * (1 - Math.abs(c1));
  const lift = (sg) => Math.max(0, sg * Math.cos(p - 0.4)) * amp;
  set(P, 'thighL', -62 - s1 * 24 * amp - 10 * lift(1), 0, 8); set(P, 'thighR', -62 + s1 * 24 * amp - 10 * lift(-1), 0, -8);
  set(P, 'shinL', 92 + 18 * lift(1)); set(P, 'shinR', 92 + 18 * lift(-1));
  set(P, 'footL', -(P.thighL[0] + P.shinL[0]) * 0.8 + 4); set(P, 'footR', -(P.thighR[0] + P.shinR[0]) * 0.8 + 4);
  set(P, 'hips', 8, s1 * 6 * amp, c1 * 3 * amp); set(P, 'spine', 20, -s1 * 5 * amp, -c1 * 2 * amp); set(P, 'chest', 6, -s1 * 3 * amp);
  set(P, 'neck', -6); set(P, 'head', -16, s1 * 3 * amp);
  armsUp(P, 'L', -30 + s1 * 14 * amp, 0, 12, -55); armsUp(P, 'R', -30 - s1 * 14 * amp, 0, 12, -55);
  set(P, 'handL', 0, 0, -8); set(P, 'handR', 0, 0, 8);
}
// stepping round on the spot while turning (yaw rate in rad/s, + = turning left)
function turnStep(P, ch, rate, dt) {
  const k = clamp01((Math.abs(rate) - 0.9) / 2.5);
  ch.turnPh = (ch.turnPh || 0) + dt * (7 + 3 * k);
  const ph = ch.turnPh, a = Math.max(0, Math.sin(ph)) * k, b = Math.max(0, Math.sin(ph + Math.PI)) * k, sg = Math.sign(rate);
  add(P, 'thighL', -16 * a, 10 * a * sg); add(P, 'shinL', 26 * a); add(P, 'footL', -6 * a);
  add(P, 'thighR', -16 * b, 10 * b * sg); add(P, 'shinR', 26 * b); add(P, 'footR', -6 * b);
  const lead = Math.max(-1, Math.min(1, rate / 3)) * k;
  add(P, 'hips', 0, 6 * lead); add(P, 'head', 0, 14 * lead); P.root[1] -= 0.012 * (a + b);
}
// in the air: tucked on the way up, reaching for the ground coming down; a long fall flails (vy in m/s, ta = time aloft)
// A jump off a run is a leap: the leg opposite the foot that pushed off drives through (airLead), the other trails, the
// arms work against them; a standing jump swings both arms up over tucked legs. Both reach for the ground at the end.
function airPose(P, vy, ta, t, ch) {
  const run = clamp01(((ch?.airSp || 0) - 2) / 3);
  if (ta < 0.9) {
    const up = clamp01((vy + 1) / 5), dn = clamp01((-vy - 1) / 4), mid = 1 - Math.max(up, dn), g = ch?.airLead || 1;
    for (let i = 0; i < 2; i++) {
      const S = i ? 'R' : 'L', sg = i ? -1 : 1, lead = sg === g;
      const th = lead ? -48 * up - 58 * mid - 40 * dn : 30 * up + 16 * mid - 8 * dn, sh = lead ? 62 * up + 48 * mid + 22 * dn : 28 * up + 62 * mid + 44 * dn;
      const th0 = 6 * up - 44 * mid - 24 * dn, sh0 = 10 * up + 72 * mid + 30 * dn;
      set(P, 'thigh' + S, mix(th0, th, run), 0, sg * 4); set(P, 'shin' + S, mix(sh0, sh, run)); set(P, 'foot' + S, 28 * up + 8 * mid - 6 * dn);
      armsUp(P, S, mix(-120 * up - 62 * mid - 38 * dn, lead ? 34 * up + 14 * mid - 20 * dn : -62 * up - 48 * mid - 34 * dn, run), 0, 14 + 16 * dn, mix(-30, -74, run) + 12 * dn);
    }
    set(P, 'spine', mix(-3 * up + 12 * mid + 9 * dn, 11, run)); set(P, 'chest', 3, run * g * 8 * (up + mid)); set(P, 'head', -7, -run * g * 5);
    return;
  }
  const up = clamp01(vy / 5), down = clamp01(-vy / 6), flail = clamp01((ta - 0.9) / 0.5) * down;
  set(P, 'thighL', -38 * up - 18 * down, 0, 4); set(P, 'shinL', 62 * up + 16 * down); set(P, 'footL', 12 - 20 * down);
  set(P, 'thighR', -10 * up - 30 * down, 0, -4); set(P, 'shinR', 40 * up + 30 * down); set(P, 'footR', 18 - 16 * down);
  set(P, 'spine', 6 * up - 4 * down); set(P, 'chest', 2); set(P, 'head', -6 * up + 6 * down);
  armsUp(P, 'L', -40 * up - 70 * down, 0, 18 + 30 * down, -40); armsUp(P, 'R', -30 * up - 60 * down, 0, 22 + 26 * down, -50);
  if (flail) { // windmilling arms and kicking legs
    const w1 = Math.sin(t * 11), w2 = Math.sin(t * 9 + 1);
    add(P, 'upper_armL', -60 * w1 * flail, 0, 20 * flail); add(P, 'upper_armR', 60 * w1 * flail, 0, 20 * flail);
    add(P, 'thighL', 25 * w2 * flail); add(P, 'thighR', -25 * w2 * flail); add(P, 'shinL', 20 * flail); add(P, 'shinR', 30 * flail);
  }
}
// ANI-01: weight in the movement, worked out from the speed and the heading alone (so other players show it too, from
// the speed and heading they send): the body leans into a start and sits back into a stop, a stop from a run plants the
// lead foot and rocks back over it, running round a corner leans into the turn, and a gun held while strafing or walking
// backwards keeps the weight over the trailing foot.
function moveFeel(P, ch, sp, dt, st) {
  const prev = ch.spS ?? sp;
  ch.spS = prev + (sp - prev) * Math.min(1, dt * 9);
  const acc = dt > 0 ? (ch.spS - prev) / dt : 0;
  ch.accS = (ch.accS || 0) + (acc - (ch.accS || 0)) * Math.min(1, dt * 7);
  if (st.crouch || st.coverPose || st.cover || st.swim || st.skate || ch.airT > 0 || st.melee || st.punch) { ch.stopT = 0; return; }
  // (letting go of the key stops you in one frame, so the size goes by how fast you were going: a walk barely leans, only a
  // run sits back; the same full lean for both looked like the character was nodding off, Dain 2026-12-22)
  const run01 = clamp01((Math.max(sp, ch.spS) - 2) / 5), a = Math.max(-0.8 - 3.2 * run01, Math.min(1.5 + 5.5 * run01, ch.accS * 0.4));
  add(P, 'spine', a * 0.9); add(P, 'chest', a * 0.35); add(P, 'head', -a * 0.8);
  // working up to a run and coming down off one: head down, leaning into it, the arms pumping; then sat back on short,
  // braking steps with the arms loose
  if (sp > 1.8) {
    const up = clamp01((ch.accS - 0.8) / 2.6) * clamp01((sp - 1.8) / 1.2), dn = clamp01((-ch.accS - 0.8) / 3.4) * clamp01((sp - 1.8) / 1.5), s = Math.sin(ch.walk || 0);
    ch.effort = (ch.effort || 0) + ((up > dn ? up : -dn) - (ch.effort || 0)) * Math.min(1, dt * 8);
    const u = Math.max(0, ch.effort), d = Math.max(0, -ch.effort);
    add(P, 'spine', 11 * u - 9 * d); add(P, 'chest', 5 * u - 3 * d); add(P, 'neck', -3 * u); add(P, 'head', -7 * u + 8 * d);
    if (!st.aim) { add(P, 'upper_armL', 16 * s * u + 12 * d, 0, 9 * d); add(P, 'upper_armR', -16 * s * u + 12 * d, 0, -9 * d); add(P, 'forearmL', -12 * u + 26 * d); add(P, 'forearmR', -12 * u + 26 * d); }
    P.root[1] -= 0.02 * u + 0.035 * d; P.root[2] -= 0.03 * d;
  } else ch.effort = 0;
  const pk = (ch.pkS = Math.max(sp, (ch.pkS || 0) - dt * 7)); // (the speed you're coming off: a run takes a few steps to stop)
  if (pk > 3.8 && sp <= 0.25 && !(ch.stopT > 0)) { ch.stopT = 0.5; ch.stopMag = clamp01((pk - 2.5) / 5); ch.pkS = 0; }
  if (sp > 0.25) ch.stopT = 0;
  if (ch.stopT > 0) { // the plant: lead foot out in front, the back knee bends, the body rocks back, the arms swing through
    ch.stopT = Math.max(0, ch.stopT - dt);
    const u = 1 - ch.stopT / 0.5, e = Math.sin(u * Math.PI) * ch.stopMag;
    add(P, 'thighL', -18 * e); add(P, 'shinL', 8 * e); add(P, 'footL', 10 * e); add(P, 'thighR', 8 * e); add(P, 'shinR', 20 * e); add(P, 'footR', -8 * e);
    add(P, 'spine', -3 * e); add(P, 'head', 2 * e); add(P, 'upper_armL', -14 * e, 0, 5 * e); add(P, 'upper_armR', 11 * e, 0, -5 * e);
    P.root[1] -= 0.045 * e; P.root[2] -= 0.02 * e;
  }
  if (sp > 1.5) { // into the turn (yawRate > 0 turning left; a lean left is a turn about -z)
    const roll = -Math.max(-12, Math.min(12, (ch.yawRate || 0) * sp * 0.9)); // (+z tips the top to the right)
    add(P, 'hips', 0, 0, roll * 0.35); add(P, 'spine', 0, 0, roll * 0.55); add(P, 'head', 0, 0, -roll * 0.6);
  }
  const mr = st.moveRel || 0;
  if (mr && sp > 0.25) {
    if (Math.abs(mr) > 1.95) { add(P, 'spine', -6); add(P, 'head', 4); P.root[2] -= 0.03; } // backing up: weight back, eyes on the aim
    else { const sg = Math.sign(mr) * clamp01((Math.abs(mr) - 0.5) / 0.9); add(P, 'spine', 0, 0, -6 * sg); add(P, 'hips', 0, 0, 4 * sg); P.root[1] -= 0.02 * Math.abs(sg); } // side-stepping: a little low, leaning off the lead foot
  }
}
// standing about: every so often a small idle gesture (look around, scratch the head, check the time, shift the weight,
// stretch, roll the neck, hands on hips), staggered by the person's seed so a crowd doesn't move in step
const IDLES = ['look', 'scratch', 'watch', 'shift', 'stretch', 'neck', 'hips', 'look', 'shift'];
const IDLE_DUR = { look: 3.2, scratch: 2.2, watch: 2.4, shift: 4, stretch: 2.6, neck: 2.2, hips: 4.5 };
// in a story cut-scene only the quiet ones (a look round, a weight shift): nobody stretches through a dramatic line
let calm = false;
export function calmIdles(on) { calm = !!on; }
const LOUD = new Set(['scratch', 'watch', 'stretch', 'neck', 'hips']);
function idleGesture(P, ch, t, dt) {
  if (ch.idle && calm && LOUD.has(ch.idle.n)) ch.idle = null;
  if (!ch.idle) {
    ch.idleWait = (ch.idleWait ?? 1.5 + (ch.seed % 4)) - dt; if (ch.idleWait > 0) return;
    ch.idleN = (ch.idleN ?? Math.floor(ch.seed * 7)) + 1; let n = IDLES[ch.idleN % IDLES.length]; if (calm && LOUD.has(n)) n = ch.idleN % 2 ? 'shift' : 'look'; ch.idle = { n, k: 0, dur: IDLE_DUR[n] };
  }
  const g = ch.idle; g.k += dt / g.dur;
  if (g.k >= 1) { ch.idle = null; ch.idleWait = 3 + ((ch.seed * 13.7 + t) % 6); return; }
  const k = g.k, e = sm(clamp01(k / 0.2)) * sm(clamp01((1 - k) / 0.2)), ie = 1 - e;
  switch (g.n) {
    case 'look': { const y = Math.sin(k * Math.PI * 2) * 38 * e; add(P, 'head', -3 * e, y * 0.7); add(P, 'neck', 0, y * 0.3); add(P, 'chest', 0, y * 0.12); break; }
    case 'scratch': armsUp(P, 'R', -150 * e + 3 * ie, 0, 30 * e + 6 * ie, -10 - 120 * e); add(P, 'forearmR', Math.sin(t * 18) * 8 * e); add(P, 'head', 8 * e, 10 * e, -8 * e); add(P, 'spine', 0, 0, 3 * e); break;
    case 'watch': armsUp(P, 'L', -62 * e + 3 * ie, 0, -26 * e + 6 * ie, -10 - 100 * e); set(P, 'handL', 0, 30 * e, -4); add(P, 'head', 26 * e, 12 * e); add(P, 'spine', 4 * e); break;
    case 'shift': add(P, 'hips', 0, 0, 7 * e); P.root[0] -= 0.035 * e; add(P, 'thighR', -6 * e, 0, -7 * e); add(P, 'shinR', 14 * e); add(P, 'thighL', 0, 0, -7 * e); add(P, 'spine', 0, 0, -6 * e); add(P, 'head', 0, 0, 3 * e); break;
    case 'stretch': armsUp(P, 'L', -170 * e + 3 * ie, 0, 20, -10 - 30 * e); armsUp(P, 'R', -170 * e + 3 * ie, 0, 20, -10 - 30 * e); add(P, 'spine', -10 * e); add(P, 'chest', -6 * e); add(P, 'head', -14 * e); P.root[1] += 0.01 * e; break;
    case 'neck': add(P, 'head', Math.sin(k * Math.PI * 2) * 14 * e, 0, Math.cos(k * Math.PI * 2) * 16 * e); break;
    case 'hips': armsUp(P, 'L', 10 * e + 3 * ie, 0, 48 * e + 6 * ie, -10 - 80 * e); armsUp(P, 'R', 10 * e + 3 * ie, 0, 48 * e + 6 * ie, -10 - 80 * e); set(P, 'handL', 0, 0, -20 * e); set(P, 'handR', 0, 0, 20 * e); add(P, 'spine', -4 * e); add(P, 'head', 0, Math.sin(t * 0.6) * 12 * e); break;
  }
}
// armsUp(P, side, x, outward, elbow) or armsUp(P, side, x, twist, outward, elbow); outward > 0 lifts the arm away from the body
function armsUp(P, side, ...a) {
  const [x, y, z, elbow] = a.length >= 4 ? a : [a[0], 0, a[1], a[2] ?? -10];
  set(P, 'upper_arm' + side, x, side === 'L' ? y : -y, side === 'L' ? z : -z); set(P, 'forearm' + side, elbow);
}

// on a bicycle: pd = { legs: [thighL, shinL, footL, thighR, shinR, footR] (x angles), lean, reach: [x, outward, elbow] }
function pedalPose(P, pd) {
  const L = pd.legs;
  set(P, 'thighL', L[0], 0, 3); set(P, 'shinL', L[1]); set(P, 'footL', L[2]);
  set(P, 'thighR', L[3], 0, -3); set(P, 'shinR', L[4]); set(P, 'footR', L[5]);
  if (pd.aim) return; // (twisted round with a gun out: the shoulders and the arm are the aim's)
  set(P, 'spine', pd.lean || 0); set(P, 'chest', (pd.lean || 0) * 0.3); set(P, 'head', -(pd.lean || 0) * 0.9);
  if (pd.ride) { // a motorbike and the like (people/ride.js): the inside knee out, the head kept level
    add(P, 'thighL', 0, 0, 5 + pd.out[0]); add(P, 'thighR', 0, 0, -5 - pd.out[1]);
    add(P, 'spine', 0, 0, -pd.roll * 0.12); add(P, 'head', 0, 0, pd.roll); set(P, 'neck', -(pd.lean || 0) * 0.3);
  }
  if (pd.reach) { const [x, o, el] = pd.reach; armsUp(P, 'L', x, o, el); armsUp(P, 'R', x, o, el); set(P, 'handL', 0, 0, -10); set(P, 'handR', 0, 0, 10); }
}

// talking and listening: one hand gesture at a time, held a moment, with small beats on the words; between them the
// hands drop. Each gesture is [seconds, what the arms do]; e = how far into it, b = the beat.
const TALK = [
  [2.6, (P, e, b) => { armsUp(P, 'R', -28 * e, -18 * e, 10, -12 - (68 + 10 * b) * e); set(P, 'handR', 0, -50 * e, 12 * e); add(P, 'head', 2 * b * e, -6 * e); }], // palm up, laying it out
  [2.2, (P, e, b) => { armsUp(P, 'L', -20 * e, -2 * e, 12, -12 - (62 + 9 * b) * e); armsUp(P, 'R', -22 * e, -2 * e, 12, -12 - (66 + 9 * b) * e); set(P, 'handL', 0, 45 * e, -10 * e); set(P, 'handR', 0, -45 * e, 10 * e); add(P, 'spine', 3 * e); }], // both hands
  [3.4, (P, e) => { armsUp(P, 'L', -30 * e, 58 * e, -4 * e + 6, -12 - 88 * e); armsUp(P, 'R', -34 * e, 60 * e, -4 * e + 6, -12 - 84 * e); add(P, 'spine', -3 * e); add(P, 'head', 2 * e, 0, 5 * e); }], // arms folded, listening
  [1.7, (P, e, b) => { add(P, 'shoulderL', 0, 0, 11 * e); add(P, 'shoulderR', 0, 0, -11 * e); armsUp(P, 'L', -4 * e, -22 * e, 12, -12 - 66 * e); armsUp(P, 'R', -4 * e, -22 * e, 12, -12 - 66 * e); set(P, 'handL', 0, 60 * e, -20 * e); set(P, 'handR', 0, -60 * e, 20 * e); add(P, 'head', -2 * e, 0, 10 * e); }], // a shrug
  [3.2, (P, e, b) => { armsUp(P, 'L', 16 * e, 26 * e, 8 + 34 * e, -12 - 78 * e); set(P, 'handL', 0, 0, -22 * e); add(P, 'head', 4 * b * e, 8 * e); }], // a hand on the hip, nodding along
  [1.9, (P, e, b) => { armsUp(P, 'R', -44 * e, 22 * e, 12, -12 - (84 - 16 * b) * e); add(P, 'spine', 5 * e); add(P, 'head', 5 * b * e); }], // driving a point home
  [1.8, (P, e) => { armsUp(P, 'R', -30 * e, -46 * e, 14 + 12 * e, -12 - 112 * e); add(P, 'chest', 0, -8 * e); add(P, 'head', 0, -26 * e); }], // a thumb back over the shoulder
];
function talkArms(P, ch, dt, sit) {
  const T_ = ch.tk || (ch.tk = { i: Math.floor((ch.seed * 11) % TALK.length), t: (ch.seed * 3) % 1.5, gap: 0 });
  T_.t += dt; const [dur, fn] = TALK[T_.i];
  const c = (ch.talk = (ch.talk ?? ch.seed) + dt), hd = Math.sin(c * 0.7), nod = Math.max(0, Math.sin(c * 5.2)) * clamp01(Math.sin(c * 0.9 + 1) * 3);
  add(P, 'head', nod * 5, hd * 9, Math.sin(c * 0.43) * 4);
  if (T_.t > dur + T_.gap) { T_.t = 0; T_.gap = 0.3 + ((c * 7.7) % 1) * 1.6; T_.i = (T_.i + 1 + Math.floor((c * 13.1) % (TALK.length - 1))) % TALK.length; return; }
  if (T_.t >= dur || (sit && T_.i === 4)) return;
  fn(P, sm(clamp01(T_.t / 0.38)) * sm(clamp01((dur - T_.t) / 0.45)), Math.sin(T_.t * 9));
}

// ---------- actions: key poses for the interactive moments (src/anim.js times them) ----------
// st.act = { n: name, k: 0..1 progress (or a looping phase), side: 1 | -1 }. side -1 mirrors the pose left/right
// (getting in on the passenger side, say). Poses are built from a few key poses with smooth, slightly overshooting
// blends: San Andreas-style, readable at a distance rather than subtle.
const PAIRS = [['shoulderL', 'shoulderR'], ['upper_armL', 'upper_armR'], ['forearmL', 'forearmR'], ['handL', 'handR'], ['thighL', 'thighR'], ['shinL', 'shinR'], ['footL', 'footR']];
function mirror(P) {
  for (const [a, b] of PAIRS) { const x = P[a]; P[a] = P[b]; P[b] = x; }
  for (const n of BONES) { P[n][1] = -P[n][1]; P[n][2] = -P[n][2]; }
  P.root[0] = -P.root[0];
}
const TA = blankPose(), TB = blankPose();
function clearPose(P) { for (const n in P) { P[n][0] = 0; P[n][1] = 0; P[n][2] = 0; } }
// key poses: [[k, fn(P)], ...] -> P at progress k (smoothstep between neighbours)
function keys(P, k, list) {
  let i = 0;
  while (i < list.length - 2 && k > list[i + 1][0]) i++;
  const [k0, f0] = list[i], [k1, f1] = list[i + 1];
  const u = sm(clamp01((k - k0) / Math.max(1e-6, k1 - k0)));
  clearPose(TA); f0(TA); clearPose(TB); f1(TB);
  for (const n in P) { const a = TA[n], b = TB[n], o = P[n]; o[0] = a[0] + (b[0] - a[0]) * u; o[1] = a[1] + (b[1] - a[1]) * u; o[2] = a[2] + (b[2] - a[2]) * u; }
}
function seated(P, t, ch, drive) {
  stand(P, t, ch);
  P.root[1] = -0.42; set(P, 'thighL', -88, 0, 4); set(P, 'thighR', -88, 0, -4); set(P, 'shinL', 85); set(P, 'shinR', 85); set(P, 'footL', -5); set(P, 'footR', -5);
  set(P, 'spine', -4);
  if (drive) { armsUp(P, 'L', -55, 8, -45); armsUp(P, 'R', -55, 8, -45); set(P, 'handL', 0, 0, -20); set(P, 'handR', 0, 0, 20); }
  else { armsUp(P, 'L', -18, 4, -55); armsUp(P, 'R', -18, 4, -55); }
}
function stool(P, t, ch) { // perched on a bar stool: higher seat, feet on the rail
  stand(P, t, ch);
  P.root[1] = -0.2; set(P, 'thighL', -72, 0, 8); set(P, 'thighR', -72, 0, -8); set(P, 'shinL', 95); set(P, 'shinR', 80); set(P, 'footL', -15); set(P, 'footR', -10);
  set(P, 'spine', 8); armsUp(P, 'L', -45, 6, -70); armsUp(P, 'R', -40, 6, -80);
}
function kneel(P) { // down on the right knee, left foot planted, a hand on the knee
  P.root[1] = -0.41; set(P, 'hips', 12); set(P, 'spine', 18); set(P, 'head', -10); // (-0.46 put the knee 5 cm into the ground)
  set(P, 'thighL', -100, 0, 6); set(P, 'shinL', 100); set(P, 'footL', -10);
  set(P, 'thighR', -12, 0, -4); set(P, 'shinR', 100); set(P, 'footR', 40);
  armsUp(P, 'L', -55, 0, 8, -50); armsUp(P, 'R', -25, 0, 12, -30);
}
function actPose(P, ch, a, t, st) {
  const k = a.k || 0, n = a.n;
  let rate = 18;
  const S = (fn) => (Q) => fn(Q); // (readability)
  if (isPlay(n)) { stand(P, t, ch); return playPose(P, ch, a, t); } // at a game, a bar or a table (people/play.js)
  switch (n) {
    case 'carOpen': // facing the door: reach for the handle, pull it open and step back with it
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.4, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -80, 0, 4, -25); set(Q, 'spine', 10, 8); set(Q, 'head', 8); })],
        [1, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -55, 0, 55, -55); set(Q, 'spine', 2, 28); set(Q, 'thighR', 14); set(Q, 'thighL', -10); Q.root[2] -= 0.12; })],
      ]);
      rate = 16; break;
    case 'carYank': { // facing the open door: lean in, both hands on the driver, haul them out leaning back, swing round, throw (src/jack.js holdOn puts the hands on them)
      const wide = (Q, a, b) => { set(Q, 'thighL', -a, 0, 9); set(Q, 'shinL', a * 1.25); set(Q, 'footL', -a * 0.25); set(Q, 'thighR', b, 0, -9); set(Q, 'shinR', 16); set(Q, 'footR', -b - 16); };
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); armsUp(Q, 'L', -45, 0, 10, -40); armsUp(Q, 'R', -45, 0, 10, -40); })],
        [0.16, S((Q) => { stand(Q, t, ch); wide(Q, 34, 14); Q.root[1] = -0.09; Q.root[2] = 0.14; set(Q, 'hips', 10); set(Q, 'spine', 32); set(Q, 'chest', 10); set(Q, 'head', -14); armsUp(Q, 'L', -92, 0, 6, -24); armsUp(Q, 'R', -92, 0, 6, -24); })],
        [0.27, S((Q) => { stand(Q, t, ch); wide(Q, 44, 6); Q.root[1] = -0.13; Q.root[2] = 0.05; set(Q, 'hips', -4); set(Q, 'spine', 10); set(Q, 'chest', 2); set(Q, 'head', 2); armsUp(Q, 'L', -80, 0, 10, -50); armsUp(Q, 'R', -80, 0, 10, -50); })],
        [0.42, S((Q) => { stand(Q, t, ch); wide(Q, 40, -8); Q.root[1] = -0.12; Q.root[2] = -0.08; set(Q, 'hips', -10); set(Q, 'spine', -8, 8); set(Q, 'chest', -4, 4); set(Q, 'head', 10); armsUp(Q, 'L', -66, 0, 12, -80); armsUp(Q, 'R', -66, 0, 12, -80); })],
        [0.6, S((Q) => { stand(Q, t, ch); wide(Q, 26, 16); Q.root[1] = -0.09; set(Q, 'hips', -4, 14); set(Q, 'spine', 0, 24); set(Q, 'chest', 2, 12); set(Q, 'head', 6, 10); armsUp(Q, 'L', -76, 0, 14, -60); armsUp(Q, 'R', -70, 0, 8, -70); })],
        [0.76, S((Q) => { stand(Q, t, ch); wide(Q, 40, 24); Q.root[1] = -0.13; Q.root[2] = 0.1; set(Q, 'hips', 8, -12); set(Q, 'spine', 22, -22); set(Q, 'chest', 8, -10); set(Q, 'head', -4, 14); armsUp(Q, 'L', -84, 0, 8, -10); armsUp(Q, 'R', -84, 0, 8, -10); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 6); })],
      ]);
      rate = 26; break;
    }
    case 'yanked': { // the one being pulled out: grabbed at the wheel, dragged sideways out of the seat, stumbling bent over, thrown
      const legs = (Q, a, b) => { const w = Math.sin(k * 46); set(Q, 'thighL', -a - 24 * w, 0, 8); set(Q, 'shinL', b + 22 * Math.max(0, w)); set(Q, 'thighR', -a + 24 * w, 0, -8); set(Q, 'shinR', b + 22 * Math.max(0, -w)); };
      keys(P, k, [
        [0, S((Q) => seated(Q, t, ch, true))],
        [0.15, S((Q) => { seated(Q, t, ch, true); set(Q, 'spine', -6, 14, -12); set(Q, 'head', -4, 44); armsUp(Q, 'L', -78, 0, 46, -80); })],
        [0.3, S((Q) => { seated(Q, t, ch, false); Q.root[1] = -0.38; set(Q, 'spine', 14, 10, -40); set(Q, 'chest', 0, 6, -14); set(Q, 'head', -8, 20, 22); armsUp(Q, 'L', -80, 0, 50, -50); armsUp(Q, 'R', -96, 0, 24, -20); set(Q, 'thighL', -78, 0, 14); set(Q, 'thighR', -92, 0, -2); set(Q, 'shinL', 70); set(Q, 'shinR', 62); })],
        [0.44, S((Q) => { Q.root[1] = -0.34; legs(Q, 66, 74); set(Q, 'hips', 16, 0, -8); set(Q, 'spine', 40, 0, -14); set(Q, 'chest', 12); set(Q, 'head', -22); armsUp(Q, 'L', -92, 0, 34, -40); armsUp(Q, 'R', -70, 0, 50, -36); })],
        [0.6, S((Q) => { Q.root[1] = -0.22; legs(Q, 34, 50); set(Q, 'hips', 22); set(Q, 'spine', 42, 10); set(Q, 'chest', 14); set(Q, 'head', -26, -10); armsUp(Q, 'L', -88, 0, 28, -30); armsUp(Q, 'R', -50, 0, 56, -30); })],
        [0.76, S((Q) => { Q.root[1] = -0.16; legs(Q, 14, 40); set(Q, 'hips', 34); set(Q, 'spine', 34); set(Q, 'chest', 10); set(Q, 'head', -34); armsUp(Q, 'L', -128, 0, 22, -26); armsUp(Q, 'R', -122, 0, 26, -30); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 30); })],
      ]);
      rate = 26; break;
    }
    case 'carIn': // duck under the roof, swing a leg in, drop into the seat (the body turns and slides in main.js)
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.45, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.14; set(Q, 'spine', 26); set(Q, 'chest', 10); set(Q, 'head', 16); set(Q, 'thighR', -72); set(Q, 'shinR', 75); set(Q, 'thighL', -15); set(Q, 'shinL', 25); armsUp(Q, 'L', -110, 0, 18, -35); armsUp(Q, 'R', -40, 0, 20, -40); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 16; break;
    case 'carShut': // sat in the seat: reach out for the door and pull it shut
      keys(P, k, [
        [0, S((Q) => seated(Q, t, ch, true))],
        [0.45, S((Q) => { seated(Q, t, ch, true); armsUp(Q, 'L', -60, 0, 62, -25); set(Q, 'chest', 0, 25); set(Q, 'head', 0, 30); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 18; break;
    case 'carTake': // sat at the wheel: reach out of the open driver's window for something and bring it back in
      keys(P, k, [
        [0, S((Q) => seated(Q, t, ch, true))],
        // (the arm out to the side at sill height, not forward: forward put the hand down through the door by the mirror)
        [0.35, S((Q) => { seated(Q, t, ch, true); armsUp(Q, 'L', -18, 0, 98, -22); set(Q, 'chest', 0, 18); set(Q, 'head', -6, 32); })],
        [0.6, S((Q) => { seated(Q, t, ch, true); armsUp(Q, 'L', -16, 0, 100, -26); set(Q, 'chest', 0, 16); set(Q, 'head', -6, 30); })],
        [1, S((Q) => { seated(Q, t, ch, true); armsUp(Q, 'L', -35, 0, 40, -65); set(Q, 'head', 6, 8); })],
      ]);
      rate = 14; break;
    case 'carOut': // push the door, swing the legs out, stand up beside the car
      keys(P, k, [
        [0, S((Q) => seated(Q, t, ch, true))],
        [0.3, S((Q) => { seated(Q, t, ch, false); armsUp(Q, 'L', -55, 0, 55, -15); set(Q, 'chest', 0, 20); })],
        [0.6, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.2; set(Q, 'spine', 28); set(Q, 'head', 12); set(Q, 'thighL', -70); set(Q, 'shinL', 80); set(Q, 'thighR', -40); set(Q, 'shinR', 60); armsUp(Q, 'L', -100, 0, 25, -30); armsUp(Q, 'R', -30, 0, 15, -40); })],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 16; break;
    case 'shutStand': // standing beside the car: shove the door shut with the near hand
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.4, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -20, 0, 70, -70); set(Q, 'spine', 0, -15); set(Q, 'head', 0, -25); })],
        [0.7, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -30, 0, 60, -5); set(Q, 'spine', 4, -25, -6); set(Q, 'head', 0, -30); })],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 20; break;
    case 'door': // shoulder a building door open and step through
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.45, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -88, 0, 4, -60); set(Q, 'spine', 6, 10); set(Q, 'thighL', -25); set(Q, 'shinL', 20); })],
        [1, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -85, 0, 6, -8); set(Q, 'spine', 12, 4); set(Q, 'thighL', -30); set(Q, 'shinL', 10); set(Q, 'thighR', 15); Q.root[2] += 0.1; })],
      ]);
      rate = 18; break;
    case 'give': case 'take': { // hand cash over a counter (give) / take a bag back (take), with a little nod
      const s = Math.sin(clamp01(k) * Math.PI), side = n === 'give' ? 'R' : 'L';
      stand(P, t, ch);
      armsUp(P, side, -72 * s - 6, 0, 4, -25 - 40 * (1 - s)); set(P, 'spine', 7 * s, (n === 'give' ? 8 : -8) * s); set(P, 'head', 10 * s);
      rate = 20; break;
    }
    case 'eat': { // hot dog / drink: bites, chew, look about
      const c = Math.max(0, Math.sin(k * Math.PI * 2 * 2));
      stand(P, t, ch);
      armsUp(P, 'R', -35 - 25 * c, 0, -12, -90 - 45 * c); set(P, 'handR', 0, 0, 20); set(P, 'head', -6 * c); set(P, 'spine', -2);
      rate = 16; break;
    }
    case 'fillBag': { // a clerk at gunpoint: scoop the till into a bag, hands shaking, glancing up
      const w = Math.sin(k * Math.PI * 2 * 3), sh = Math.sin(t * 25) * 2;
      stand(P, t, ch);
      set(P, 'spine', 22); set(P, 'chest', 8); set(P, 'head', 4 + Math.max(0, Math.sin(k * Math.PI * 2)) * -14);
      armsUp(P, 'L', -55 + 18 * w + sh, 0, 4, -50); armsUp(P, 'R', -55 - 18 * w - sh, 0, 4, -50);
      rate = 18; break;
    }
    case 'pool': { // bent over the table: bridge hand down, the cue arm draws back and strokes through
      const s = Math.sin(k * Math.PI * 2), strike = k > 0.85 ? Math.sin((k - 0.85) / 0.15 * Math.PI) : 0;
      stand(P, t, ch);
      P.root[1] = -0.08; set(P, 'hips', 8); set(P, 'spine', 34); set(P, 'chest', 12); set(P, 'head', -34); set(P, 'neck', -8);
      set(P, 'thighL', -30, 0, 4); set(P, 'shinL', 25); set(P, 'thighR', 10, 0, -6); set(P, 'shinR', 6);
      armsUp(P, 'L', -95, 0, 22, -12); set(P, 'handL', 0, 0, -30);
      armsUp(P, 'R', 12 + 16 * s - 30 * strike, 0, 14, -100 + 30 * s + 60 * strike);
      rate = 20; break;
    }
    case 'darts': { // sight, cock the wrist back, throw, follow through
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -100, 0, 6, -95); set(Q, 'thighL', -8); set(Q, 'thighR', 8); set(Q, 'spine', 4, 15); })],
        [0.55, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -110, 0, 6, -125); set(Q, 'thighL', -8); set(Q, 'thighR', 8); set(Q, 'spine', 2, 18); set(Q, 'head', 4); })],
        [0.7, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -95, 0, 4, -8); set(Q, 'thighL', -12); set(Q, 'thighR', 10); set(Q, 'spine', 10, 6); })],
        [1, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -100, 0, 6, -95); set(Q, 'thighL', -8); set(Q, 'thighR', 8); set(Q, 'spine', 4, 15); })],
      ]);
      rate = 22; break;
    }
    case 'bowl': { // ball at the chest; push away, four steps with the arm swinging back, slide and release low, the arm on through (minigames/bowling.js)
      const step = k > 0.06 && k < 0.8 ? Math.sin((k - 0.06) / 0.74 * Math.PI * 4) : 0, sl = clamp((k - 0.68) / 0.16, 0, 1), go = clamp(k / 0.2, 0, 1);
      stand(P, t, ch);
      const A = [[0, -52, -78], [0.2, -62, -28], [0.42, 0, -4], [0.62, 62, -6], [0.8, 4, -2], [0.88, -58, -6], [1, -128, -42]]; let i = 1; while (i < A.length - 1 && k > A[i][0]) i++; const u = clamp((k - A[i - 1][0]) / (A[i][0] - A[i - 1][0]), 0, 1), e = u * u * (3 - 2 * u), ax = A[i - 1][1] + (A[i][1] - A[i - 1][1]) * e, el = A[i - 1][2] + (A[i][2] - A[i - 1][2]) * e;
      P.root[1] = -0.05 - 0.27 * sl; set(P, 'hips', 6 + 8 * sl); set(P, 'spine', 10 + 22 * go * 0.6 + 14 * sl, 0, 0); set(P, 'chest', 4); set(P, 'neck', -6 - 8 * sl); set(P, 'head', -8 - 20 * sl);
      set(P, 'thighL', -12 - 26 * step - 62 * sl, 0, 3); set(P, 'shinL', 14 + 14 * Math.max(0, -step) + 74 * sl); set(P, 'footL', -2 - 20 * sl);
      set(P, 'thighR', -8 + 26 * step * (1 - sl) + 34 * sl, 0, -3 - 16 * sl); set(P, 'shinR', 14 + 14 * Math.max(0, step) + 26 * sl); set(P, 'footR', 30 * sl);
      armsUp(P, 'R', ax, 0, 6, el); if (k < 0.2) armsUp(P, 'L', -46 - 14 * go, 0, -14, -72 + 30 * go); else armsUp(P, 'L', -8 - 14 * sl, 0, 34 + 42 * sl, -20);
      rate = 26; break;
    }
    case 'dartThrow': { // k: 0 at the line, the dart at the eye; to 0.5 the arm draws back; to 0.62 it's thrown; then held out
      const b = clamp(k / 0.5, 0, 1), f = clamp((k - 0.5) / 0.12, 0, 1);
      stand(P, t, ch); set(P, 'thighL', 9, 0, 4); set(P, 'thighR', -11, 0, -4); set(P, 'shinR', 5); set(P, 'spine', 7 + 4 * f, 16 - 6 * f); set(P, 'chest', 2, 8); set(P, 'head', -4, -20); P.root[1] = -0.01;
      armsUp(P, 'R', -92 - 6 * b + 6 * f, 0, 5, -104 - 26 * b + 122 * f); set(P, 'handR', -10 * b + 34 * f); armsUp(P, 'L', -14, 0, 9, -34);
      rate = 26; break;
    }
    case 'cueAim': { // down on the shot, sighting along the cue; k = how far the cue arm is drawn back (0.5 = level, 1 = right back, 0 = followed through)
      const s = (k - 0.5) * 2;
      stand(P, t, ch); P.root[1] = -0.1; set(P, 'hips', 12, -12); set(P, 'spine', 40, -4); set(P, 'chest', 14); set(P, 'neck', -18); set(P, 'head', -38, 6);
      set(P, 'thighL', -36, 0, 6); set(P, 'shinL', 30); set(P, 'thighR', 4, 0, -9); set(P, 'shinR', 6); set(P, 'footR', 6);
      armsUp(P, 'L', -112, 0, 10, -8); set(P, 'handL', -10, 0, -24); armsUp(P, 'R', 26 + 14 * s, 0, 20, -92 + 26 * s);
      rate = 24; break;
    }
    case 'cueStand': { // waiting your turn, the cue's butt on the floor beside you
      stand(P, t, ch); armsUp(P, 'R', -34, 0, 12, -74); armsUp(P, 'L', -26, 0, -6, -96); set(P, 'head', 6, Math.sin(t * 0.5) * 8); set(P, 'thighL', -4, 0, 4); set(P, 'thighR', 3, 0, -5); rate = 8; break;
    }
    case 'batUp': { // in the box, side on: the bat up behind the back shoulder, weight on the back foot, a small waggle
      const w = Math.sin(t * 3.1) * 3;
      stand(P, t, ch); P.root[1] = -0.09; set(P, 'hips', 4, 0); set(P, 'spine', 14, -24 - k * 14); set(P, 'chest', 4, -14 - k * 8); set(P, 'neck', 0, 34); set(P, 'head', -6, 42 + k * 14);
      set(P, 'thighL', -24 - 10 * k, 0, 15 + 5 * k); set(P, 'shinL', 34 + 10 * k); set(P, 'footL', -10); set(P, 'thighR', -26, 0, -15); set(P, 'shinR', 38); set(P, 'footR', -10);
      armsUp(P, 'R', -62 + w, 0, 40, -112); armsUp(P, 'L', -84 + w, 0, -34, -78); rate = 14; break;
    }
    case 'batSwing': { // stride, the hips open, the bat comes flat through the zone and wraps round the front shoulder
      const q = clamp(k / 0.42, 0, 1), e = q * q * (3 - 2 * q), f = clamp((k - 0.42) / 0.4, 0, 1), y = -38 + 104 * e + 26 * f;
      stand(P, t, ch); P.root[1] = -0.1 + 0.02 * f; set(P, 'hips', 4, 46 * e); set(P, 'spine', 12 - 8 * f, y * 0.5); set(P, 'chest', 4, y * 0.36); set(P, 'neck', 0, 26 - 60 * e); set(P, 'head', 6 - 10 * f, 34 - 62 * e);
      set(P, 'thighL', -30 + 8 * e, 0, 20); set(P, 'shinL', 30 - 24 * e); set(P, 'footL', -4); set(P, 'thighR', -18 + 26 * e, 0, -14); set(P, 'shinR', 36 + 6 * e); set(P, 'footR', 10 + 26 * e);
      armsUp(P, 'R', -62 - 20 * e - 34 * f, 0, 40 - 62 * e - 8 * f, -112 + 92 * e - 66 * f); armsUp(P, 'L', -84 + 2 * e - 26 * f, 0, -34 + 58 * e + 6 * f, -78 + 62 * e - 84 * f); rate = 40; break;
    }
    // ---- the arcade, mini golf and axe throwing (src/activities/stage.js sets k: 0 = ready)
    case 'putt': { // bent over the ball, both hands on the grip; the club goes back to the right (0.45) and through to the left (0.75)
      const w = k < 0.45 ? -sm(k / 0.45) : k < 0.72 ? -1 + 1.9 * sm((k - 0.45) / 0.27) : 0.9 * (1 - sm((k - 0.72) / 0.28)), z = w * 24;
      stand(P, t, ch);
      P.root[1] = -0.035; set(P, 'hips', 8); set(P, 'spine', 24, w * 7); set(P, 'chest', 10, w * 9); set(P, 'neck', 8, -w * 6); set(P, 'head', 18, -w * 8 + (k > 0.7 ? 26 * (1 - Math.abs(k - 0.85) / 0.15) : 0));
      set(P, 'thighL', -12, 0, 8); set(P, 'shinL', 14); set(P, 'thighR', -12, 0, -8); set(P, 'shinR', 14);
      set(P, 'upper_armL', -34, 0, -10 + z); set(P, 'forearmL', -16, 0, -8); set(P, 'upper_armR', -30, 0, 12 + z); set(P, 'forearmR', -22, 0, 8);
      rate = 26; break;
    }
    case 'skee': // an underhand roll: the arm swings back past the hip, then through and up
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 12); set(Q, 'head', 2); armsUp(Q, 'R', -34, 0, 6, -50); armsUp(Q, 'L', -14, 0, 8, -30); set(Q, 'thighL', -10); })],
        [0.45, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.07; set(Q, 'hips', 10); set(Q, 'spine', 24, -10); set(Q, 'head', -18); armsUp(Q, 'R', 48, 0, 10, -8); armsUp(Q, 'L', -36, 0, 12, -30); set(Q, 'thighL', -38); set(Q, 'shinL', 34); set(Q, 'thighR', 10); set(Q, 'shinR', 26); set(Q, 'footR', 10); })],
        [0.66, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.08; set(Q, 'hips', 10); set(Q, 'spine', 22, 8); set(Q, 'head', -18); armsUp(Q, 'R', -48, 0, 2, -6); armsUp(Q, 'L', 10, 0, 18, -20); set(Q, 'thighL', -40); set(Q, 'shinL', 38); set(Q, 'thighR', 14); set(Q, 'shinR', 30); set(Q, 'footR', 14); })],
        [0.8, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 14, 10); set(Q, 'head', -10); armsUp(Q, 'R', -104, 0, 0, -22); armsUp(Q, 'L', 8, 0, 16, -20); set(Q, 'thighL', -22); set(Q, 'shinL', 18); set(Q, 'thighR', 8); set(Q, 'shinR', 12); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 12); set(Q, 'head', 2); armsUp(Q, 'R', -34, 0, 6, -50); armsUp(Q, 'L', -14, 0, 8, -30); set(Q, 'thighL', -10); })],
      ]);
      rate = 24; break;
    case 'hoop': // a set shot: ball at the chest, up over the forehead, the wrist snaps through
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); set(Q, 'head', -14); armsUp(Q, 'R', -48, 0, -4, -96); armsUp(Q, 'L', -48, 0, -4, -96); })],
        [0.42, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.05; set(Q, 'head', -20); set(Q, 'thighL', -20); set(Q, 'shinL', 32); set(Q, 'thighR', -20); set(Q, 'shinR', 32); armsUp(Q, 'R', -112, 0, -6, -104); armsUp(Q, 'L', -108, 0, 2, -100); })],
        [0.62, S((Q) => { stand(Q, t, ch); Q.root[1] = 0.02; set(Q, 'head', -22); set(Q, 'spine', -4); set(Q, 'footL', 26); set(Q, 'footR', 26); armsUp(Q, 'R', -152, 0, -4, -12); set(Q, 'handR', -40); armsUp(Q, 'L', -128, 0, 10, -52); })],
        [0.78, S((Q) => { stand(Q, t, ch); set(Q, 'head', -20); armsUp(Q, 'R', -146, 0, -2, -14); set(Q, 'handR', 55); armsUp(Q, 'L', -100, 0, 12, -60); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'head', -14); armsUp(Q, 'R', -48, 0, -4, -96); armsUp(Q, 'L', -48, 0, -4, -96); })],
      ]);
      rate = 26; break;
    case 'axethrow': // two hands: the axe up in front, back over the head, thrown with a step
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -72, 0, -8, -38); armsUp(Q, 'L', -72, 0, -14, -38); set(Q, 'thighL', -12); set(Q, 'thighR', 10); })],
        [0.48, S((Q) => { stand(Q, t, ch); set(Q, 'spine', -12); set(Q, 'chest', -6); set(Q, 'head', 8); armsUp(Q, 'R', -168, 0, -6, -92); armsUp(Q, 'L', -168, 0, -12, -92); set(Q, 'thighL', -8); set(Q, 'thighR', 14); set(Q, 'shinR', 14); })],
        [0.66, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.04; Q.root[2] = 0.08; set(Q, 'spine', 14); set(Q, 'chest', 6); set(Q, 'head', -10); armsUp(Q, 'R', -96, 0, -6, -6); armsUp(Q, 'L', -96, 0, -10, -6); set(Q, 'thighL', -34); set(Q, 'shinL', 28); set(Q, 'thighR', 22); set(Q, 'shinR', 14); set(Q, 'footR', 20); })],
        [0.82, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.04; Q.root[2] = 0.08; set(Q, 'spine', 24); set(Q, 'head', -18); armsUp(Q, 'R', -46, 0, 0, -10); armsUp(Q, 'L', -46, 0, -2, -10); set(Q, 'thighL', -34); set(Q, 'shinL', 28); set(Q, 'thighR', 22); set(Q, 'shinR', 14); set(Q, 'footR', 20); })],
        [1, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -30, 0, 2, -24); armsUp(Q, 'L', -22, 0, 4, -20); })],
      ]);
      rate = 26; break;
    case 'mallet': // one hand over the holes, whacks down
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 16); set(Q, 'head', 14); armsUp(Q, 'R', -112, 0, 0, -58); armsUp(Q, 'L', -52, 0, 2, -34); })],
        [0.5, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.03; set(Q, 'spine', 28); set(Q, 'head', 16); armsUp(Q, 'R', -66, 0, -4, -10); armsUp(Q, 'L', -58, 0, 2, -34); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 16); set(Q, 'head', 14); armsUp(Q, 'R', -112, 0, 0, -58); armsUp(Q, 'L', -52, 0, 2, -34); })],
      ]);
      rate = 34; break;
    case 'claw': // one hand on the stick, the other on the glass, peering in
    case 'joystick': { // both hands on a cabinet's panel, leaning into it
      const w = Math.sin(t * 5.3 + ch.seed), q = Math.sin(t * 11 + ch.seed * 2), c = n === 'claw';
      stand(P, t, ch);
      set(P, 'hips', 3); set(P, 'spine', c ? 14 : 10, w * 2, w * 2.4); set(P, 'head', c ? 8 : 10, c ? 14 * Math.sin(t * 0.9) : -w * 2); set(P, 'thighL', -9, 0, 4); set(P, 'shinL', 10); set(P, 'thighR', 4, 0, -4);
      armsUp(P, 'L', c ? -78 : -40, 0, c ? 8 : 0, c ? -40 : -58); armsUp(P, 'R', -42 + q * 2, 0, 0, -58 - q * 3);
      rate = 14; break;
    }
    case 'table': { // cards / roulette: lean on the table, tap and shuffle chips
      const c = Math.sin(t * 2.2), d = Math.max(0, Math.sin(t * 1.3));
      stand(P, t, ch);
      set(P, 'spine', 16); set(P, 'head', 10 + 4 * c);
      armsUp(P, 'L', -48, 0, -4, -62); armsUp(P, 'R', -52 - 8 * d, 0, -2, -58 + 10 * c);
      rate = 12; break;
    }
    case 'slots': // one hand on the machine, the other hauls the lever down
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 8); armsUp(Q, 'L', -55, 0, -2, -60); armsUp(Q, 'R', -130, 0, 14, -30); })],
        [0.35, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 12); armsUp(Q, 'L', -55, 0, -2, -60); armsUp(Q, 'R', -60, 0, 14, -25); })],
        [1, S((Q) => { stand(Q, t, ch); set(Q, 'spine', 8); set(Q, 'head', 6); armsUp(Q, 'L', -55, 0, -2, -60); armsUp(Q, 'R', -125, 0, 14, -30); })],
      ]);
      rate = 18; break;
    case 'game': { // holding a game controller at the chest, thumbs going, leaning into the turns and reacting
      const G = ch.game || {}, lean = G.lean || 0, r = G.react, rt = G.rt || 0;
      stand(P, t, ch);
      armsUp(P, 'L', -42, 0, -14, -100); armsUp(P, 'R', -42, 0, -14, -100);
      set(P, 'handL', 0, 0, -12 + Math.sin(t * 13) * 4); set(P, 'handR', 0, 0, 12 + Math.sin(t * 11 + 1) * 4);
      set(P, 'spine', 6, lean * 8, -lean * 12); set(P, 'head', 14, lean * 6, -lean * 6);
      if (r === 'cash' && rt > 0) { armsUp(P, 'R', -150, 0, 30, -40); set(P, 'head', -8); set(P, 'spine', -4); } // fist pump
      if (r === 'wall' && rt > 0) { set(P, 'spine', -6, 0, 0); set(P, 'head', -10); } // flinch back
      if (r === 'fail' && rt > 0) { armsUp(P, 'L', -10, 0, -8, -40); armsUp(P, 'R', -10, 0, -8, -40); set(P, 'head', -24); set(P, 'spine', -8); } // head back: no!
      rate = 12; break;
    }
    case 'swingSit': // on a swing: hands up on the chains, legs out in front swinging forward, tucked back (k: yard.js's place in the swing)
      seated(P, t, ch, false); armsUp(P, 'L', -58, 0, 16, -78); armsUp(P, 'R', -58, 0, 16, -78); set(P, 'spine', 10 - 22 * k); set(P, 'head', -4 + 8 * k);
      set(P, 'thighL', -84 - 8 * k, 0, 4); set(P, 'thighR', -84 - 8 * k, 0, -4); set(P, 'shinL', 104 - 86 * k); set(P, 'shinR', 104 - 86 * k); set(P, 'footL', 20); set(P, 'footR', 20); rate = 12; break;
    case 'sit': seated(P, t, ch, false); set(P, 'head', Math.sin(t * 0.4 + ch.seed) * 6, Math.sin(t * 0.23 + ch.seed) * 18); rate = 10; break;
    case 'stool': stool(P, t, ch); set(P, 'head', 0, Math.sin(t * 0.3 + ch.seed) * 20); rate = 10; break;
    case 'getUpFront': // face down: push up, get a knee under you, stand
      keys(P, k, [
        [0, S((Q) => { Q.root[1] = -0.73; set(Q, 'hips', 86); set(Q, 'head', -30); armsUp(Q, 'L', -90, 0, 30, -100); armsUp(Q, 'R', -90, 0, 30, -100); set(Q, 'shinL', 5); set(Q, 'shinR', 5); })],
        [0.3, S((Q) => { Q.root[1] = -0.46; set(Q, 'hips', 62); set(Q, 'head', -25); armsUp(Q, 'L', -80, 0, 14, -10); armsUp(Q, 'R', -80, 0, 14, -10); set(Q, 'thighL', -40); set(Q, 'shinL', 90); set(Q, 'thighR', -10); set(Q, 'shinR', 40); })],
        // half way to the kneel, the right knee coming down under the hips: blended straight from the push-up it swung
        // through the floor, and the ground clamp made that a 10 cm bob
        [0.48, S((Q) => { Q.root[1] = -0.36; set(Q, 'hips', 38); set(Q, 'spine', 8); set(Q, 'head', -18); set(Q, 'thighL', -70, 0, 3); set(Q, 'shinL', 95); set(Q, 'thighR', -11, 0, -2); set(Q, 'shinR', 70); set(Q, 'footR', 20); armsUp(Q, 'L', -68, 0, 11, -30); armsUp(Q, 'R', -52, 0, 13, -20); })],
        [0.65, S((Q) => kneel(Q))],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 18; break;
    case 'getUpBack': // face up: sit up, roll onto a knee, push off it and stand
      keys(P, k, [
        [0, S((Q) => { Q.root[1] = -0.8; set(Q, 'hips', -86); set(Q, 'head', 10); armsUp(Q, 'L', -15, 0, 40, -20); armsUp(Q, 'R', -15, 0, 40, -20); set(Q, 'shinL', 8); set(Q, 'shinR', 4); })],
        [0.3, S((Q) => { Q.root[1] = -0.74; set(Q, 'hips', -6); set(Q, 'spine', 22); set(Q, 'head', 8); set(Q, 'thighL', -86); set(Q, 'thighR', -80); set(Q, 'shinL', 30); set(Q, 'shinR', 10); armsUp(Q, 'L', 35, 0, 25, -5); armsUp(Q, 'R', 35, 0, 25, -5); })],
        // knees drawn up, heels in by the seat, leaning forward over them: the right leg folds under from here (straight
        // from legs-out to the kneel it swung down through the floor, and the ground clamp made that a hop)
        [0.46, S((Q) => { Q.root[1] = -0.6; set(Q, 'hips', 4); set(Q, 'spine', 34); set(Q, 'head', -6); set(Q, 'thighL', -118, 0, 10); set(Q, 'thighR', -112, 0, -10); set(Q, 'shinL', 140); set(Q, 'shinR', 150); set(Q, 'footL', -20); set(Q, 'footR', -10); armsUp(Q, 'L', -40, 0, 15, -30); armsUp(Q, 'R', -15, 0, 25, -10); })],
        [0.62, S((Q) => kneel(Q))],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 18; break;
    case 'carInLow': // ANI-03: a low sports car: duck right down, a hand on the sill, drop in bottom first
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.4, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.3; set(Q, 'spine', 44); set(Q, 'chest', 14); set(Q, 'head', 26); set(Q, 'thighR', -92); set(Q, 'shinR', 105); set(Q, 'thighL', -40); set(Q, 'shinL', 62); armsUp(Q, 'L', -70, 0, 26, -20); armsUp(Q, 'R', -30, 0, 24, -30); })],
        [0.7, S((Q) => { seated(Q, t, ch, false); Q.root[1] = -0.5; set(Q, 'spine', 30); set(Q, 'head', 18); armsUp(Q, 'L', -60, 0, 30, -20); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 16; break;
    case 'carInHigh': // a van, a truck, a bus: a foot up on the step, a hand high on the grab handle, haul up and in
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.35, S((Q) => { stand(Q, t, ch); set(Q, 'thighR', -78); set(Q, 'shinR', 92); set(Q, 'footR', -10); armsUp(Q, 'L', -160, 0, 10, -30); armsUp(Q, 'R', -100, 0, 18, -50); set(Q, 'spine', 8); set(Q, 'head', -10); })],
        [0.6, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.08; set(Q, 'thighR', -96); set(Q, 'shinR', 96); set(Q, 'thighL', 18); set(Q, 'shinL', 30); set(Q, 'footL', 24); armsUp(Q, 'L', -128, 0, 12, -70); armsUp(Q, 'R', -60, 0, 20, -60); set(Q, 'spine', 22); set(Q, 'head', 6); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 16; break;
    case 'carOutHigh': // down out of a cab: turn to the step, a hand on the handle, hop down
      keys(P, k, [
        [0, S((Q) => seated(Q, t, ch, true))],
        [0.35, S((Q) => { seated(Q, t, ch, false); armsUp(Q, 'L', -150, 0, 16, -40); set(Q, 'chest', 0, 20); set(Q, 'thighL', -40); set(Q, 'shinL', 50); })],
        [0.7, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.16; armsUp(Q, 'L', -140, 0, 14, -30); set(Q, 'thighL', -30); set(Q, 'shinL', 46); set(Q, 'thighR', -20); set(Q, 'shinR', 40); set(Q, 'spine', 10); })],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 16; break;
    case 'bikeOn': // a motorbike / bicycle: a hand to the bar, the right leg swung high over the seat, settle on
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.4, S((Q) => { stand(Q, t, ch); armsUp(Q, 'L', -70, 0, 16, -30); armsUp(Q, 'R', -60, 0, 10, -40); set(Q, 'spine', 18, -20); set(Q, 'hips', 0, 0, 14); set(Q, 'thighR', -60, 0, -60); set(Q, 'shinR', 40); })],
        [0.7, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.1; armsUp(Q, 'L', -64, 0, 14, -34); armsUp(Q, 'R', -64, 0, 14, -34); set(Q, 'spine', 14); set(Q, 'thighR', -50, 0, -28); set(Q, 'shinR', 50); set(Q, 'thighL', -14, 0, 10); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 18; break;
    case 'boatIn': // over the gunwale: hands on the rail, step down into the hull
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.4, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.18; armsUp(Q, 'L', -50, 0, 20, -20); armsUp(Q, 'R', -50, 0, 20, -20); set(Q, 'spine', 34); set(Q, 'head', 10); set(Q, 'thighR', -70); set(Q, 'shinR', 80); set(Q, 'thighL', -20); set(Q, 'shinL', 40); })],
        [1, S((Q) => seated(Q, t, ch, true))],
      ]);
      rate = 16; break;
    case 'dodgeL': case 'dodgeR': case 'dodgeB': { // ANI-04: a quick slip out of a punch's way, guard kept up
      const e = Math.sin(clamp01(k) * Math.PI), sgn = n === 'dodgeL' ? 1 : n === 'dodgeR' ? -1 : 0;
      stand(P, t, ch); guardFists(P);
      if (sgn) { add(P, 'spine', 6 * e, 10 * sgn * e, 26 * sgn * e); add(P, 'hips', 0, 0, 8 * sgn * e); add(P, 'head', 0, 0, -10 * sgn * e); set(P, sgn > 0 ? 'thighL' : 'thighR', -24 * e, 0, 18 * sgn * e); set(P, sgn > 0 ? 'shinL' : 'shinR', 30 * e); P.root[0] += 0.12 * sgn * e; }
      else { add(P, 'spine', -18 * e); add(P, 'head', 10 * e); set(P, 'thighR', 26 * e); set(P, 'shinR', 22 * e); set(P, 'thighL', -16 * e); set(P, 'shinL', 26 * e); P.root[2] -= 0.12 * e; }
      P.root[1] -= 0.1 * e; rate = 34; break;
    }
    case 'counter': // ANI-04: the left forearm knocks their punch aside, then a hard right straight back in
      stand(P, t, ch); stance(P);
      meleePose(P, k < 0.4 ? 'jab' : 'cross', k < 0.4 ? 0.0 : (k - 0.4) / 0.6, true);
      if (k < 0.4) { const e = sm(k / 0.25); armsUp(P, 'L', -110 * e - 50 * (1 - e), 0, 30 * e - 18 * (1 - e), -95); add(P, 'spine', -6 * e, 18 * e); add(P, 'head', 0, -10 * e); }
      rate = 36; break;
    case 'takedown': // ANI-04: from behind: the arm round the neck, a twist that takes their legs, shove them down
      keys(P, k, [
        [0, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.2; set(Q, 'spine', 20); armsUp(Q, 'L', -60, 0, 10, -40); armsUp(Q, 'R', -60, 0, 10, -40); set(Q, 'thighL', -40); set(Q, 'shinL', 50); set(Q, 'thighR', -30); set(Q, 'shinR', 50); })],
        [0.3, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -96, 0, -30, -110); armsUp(Q, 'L', -88, 0, -18, -95); set(Q, 'spine', 10); set(Q, 'head', 6); set(Q, 'thighL', -20); set(Q, 'shinL', 18); Q.root[2] += 0.08; })],
        [0.62, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -90, 30, -36, -118); armsUp(Q, 'L', -84, 0, -26, -100); set(Q, 'spine', 4, 36); set(Q, 'chest', 0, 14); set(Q, 'hips', 0, 12); set(Q, 'thighR', -24); set(Q, 'shinR', 30); Q.root[1] = -0.08; })],
        [0.8, S((Q) => { stand(Q, t, ch); armsUp(Q, 'R', -50, 0, 10, -30); armsUp(Q, 'L', -60, 0, -6, -40); set(Q, 'spine', 32, 10); set(Q, 'head', 18); Q.root[1] = -0.18; set(Q, 'thighL', -40); set(Q, 'shinL', 60); set(Q, 'thighR', -18); set(Q, 'shinR', 40); })],
        [1, S((Q) => stand(Q, t, ch))],
      ]);
      rate = 20; break;
    case 'takenDown': // the one taken down: grabbed from behind, clawing at the arm round their neck, the knees going
      keys(P, k, [
        [0, S((Q) => stand(Q, t, ch))],
        [0.3, S((Q) => { stand(Q, t, ch); armsUp(Q, 'L', -140, 0, -10, -130); armsUp(Q, 'R', -136, 0, -14, -126); set(Q, 'spine', -14); set(Q, 'head', -22); })],
        [0.7, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.3; armsUp(Q, 'L', -120, 0, 6, -120); armsUp(Q, 'R', -60, 0, 40, -30); set(Q, 'spine', -20, -24); set(Q, 'head', -18); set(Q, 'thighL', -40); set(Q, 'shinL', 80); set(Q, 'thighR', -10); set(Q, 'shinR', 70); })],
        [1, S((Q) => { stand(Q, t, ch); Q.root[1] = -0.4; set(Q, 'thighL', -60); set(Q, 'shinL', 100); set(Q, 'thighR', -30); set(Q, 'shinR', 90); armsUp(Q, 'L', -40, 0, 40, -20); armsUp(Q, 'R', -30, 0, 40, -20); set(Q, 'spine', 10); })],
      ]);
      rate = 22; break;
    case 'carTry': case 'carSmash': case 'carReach': case 'hotwire': case 'carHandsUp': rate = mechPose(P, ch, n, k, t); break;
    default: stand(P, t, ch);
  }
  if (a.side < 0) mirror(P);
  return rate;
}

// Breaking into cars (src/carjack.js), facing the driver's door like carOpen: rattle the locked handle, wind up and
// drive an elbow through the window, reach in for the lock; then hunched under the dash pulling wires (seated).
function mechPose(P, ch, n, k, t) {
  const reach = (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -80, 0, 4, -25); set(Q, 'spine', 10, 8); set(Q, 'head', 8); };
  const yank = (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -62, 0, 8, -55); set(Q, 'spine', -6, 16); set(Q, 'chest', -4); set(Q, 'thighL', -14); set(Q, 'thighR', 10); Q.root[2] -= 0.08; };
  switch (n) {
    case 'carTry': // grab the handle, haul on it twice; it won't give
      keys(P, k, [[0, (Q) => stand(Q, t, ch)], [0.25, reach], [0.42, yank], [0.58, reach], [0.74, yank], [1, (Q) => { stand(Q, t, ch); set(Q, 'head', 4, 20); }]]);
      return 20;
    case 'carSmash': // look about, turn side-on with the elbow cocked high, drive the point of it through the glass, shake it off
      // (the hips turn the right side to the car and the upper arm is raised out sideways, so whichever way the forearm
      // folds, what meets the window is the elbow)
      keys(P, k, [
        [0, (Q) => { stand(Q, t, ch); set(Q, 'head', 4, 20); }],
        [0.38, (Q) => { stand(Q, t, ch); set(Q, 'hips', 0, 18); set(Q, 'spine', -4, -26); set(Q, 'chest', 0, -12); set(Q, 'head', 0, 10); armsUp(Q, 'R', -25, 0, 75, -145); set(Q, 'handR', 0, 0, 30); armsUp(Q, 'L', -40, 0, 20, -90); set(Q, 'thighR', 12); set(Q, 'thighL', -6); Q.root[2] -= 0.06; }],
        [0.5, (Q) => { stand(Q, t, ch); set(Q, 'hips', 0, 55); set(Q, 'spine', 10, 32); set(Q, 'chest', 4, 10); set(Q, 'head', 6, -70); armsUp(Q, 'R', -12, 0, 84, -150); set(Q, 'handR', 0, 0, 30); armsUp(Q, 'L', -55, 0, 10, -110); set(Q, 'thighL', -20); set(Q, 'shinL', 14); set(Q, 'thighR', 10); Q.root[2] += 0.08; }],
        [0.68, (Q) => { stand(Q, t, ch); set(Q, 'hips', 0, 45); set(Q, 'spine', 8, 24); set(Q, 'head', 8, -55); armsUp(Q, 'R', -10, 0, 70, -130); armsUp(Q, 'L', -45, 0, 12, -95); set(Q, 'thighL', -16); set(Q, 'shinL', 10); Q.root[2] += 0.06; }],
        [1, (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -30, 0, 22, -40); set(Q, 'spine', 4, 6); }],
      ]);
      return 26;
    case 'carReach': // lean in through the broken window, feel for the lock, pop it
      keys(P, k, [
        [0, (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -30, 0, 22, -40); }],
        [0.4, (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -100, 0, 6, -20); set(Q, 'handR', 0, 0, 25); set(Q, 'spine', 24, 10); set(Q, 'chest', 8); set(Q, 'head', 14); set(Q, 'thighL', -18); set(Q, 'shinL', 12); Q.root[2] += 0.12; Q.root[1] -= 0.04; }],
        [0.65, (Q) => { stand(Q, t, ch); armsUp(Q, 'R', -112, 0, 2, -45); set(Q, 'handR', 30, 0, 25); set(Q, 'spine', 28, 6); set(Q, 'chest', 8); set(Q, 'head', 16); set(Q, 'thighL', -18); set(Q, 'shinL', 12); Q.root[2] += 0.14; Q.root[1] -= 0.05; }],
        [1, (Q) => stand(Q, t, ch)],
      ]);
      return 18;
    case 'hotwire': { // sat low, head under the steering column, both hands twisting wires (k loops)
      const a = Math.sin(t * 13), b = Math.sin(t * 9 + 1.3), spark = Math.max(0, Math.sin(k * Math.PI * 6)) ** 8;
      seated(P, t, ch, false);
      set(P, 'spine', 30); set(P, 'chest', 14, -8); set(P, 'neck', 10); set(P, 'head', 22 - spark * 14, -10);
      armsUp(P, 'L', -62 + a * 6, -10, 14, -85 + b * 10); armsUp(P, 'R', -58 - a * 6, 10, 10, -80 - b * 12);
      set(P, 'handL', b * 25, 0, -10); set(P, 'handR', -a * 25, 0, 10);
      return 22;
    }
    case 'carHandsUp': // a driver held up at gunpoint: sat in the seat, both hands high off the wheel
      seated(P, t, ch, false);
      armsUp(P, 'L', -160, 0, 30, -40); armsUp(P, 'R', -160, 0, 30, -40); set(P, 'spine', -8); set(P, 'head', -6 + Math.sin(t * 20) * 2);
      return 16;
  }
  stand(P, t, ch);
  return 14;
}

// ---------- melee (src/combat.js times them): key poses with a wind-up, a snap to the contact pose, and recovery ----------
// Each move is a list of [k, fn] keys over the pose underneath (legs from walking or standing), so a punch can be
// thrown on the move. Key times line up with the contact fraction in combat.js MOVES.
const guardFists = (Q) => { armsUp(Q, 'L', -58, 12, -6, -104); armsUp(Q, 'R', -40, 16, -4, -122); add(Q, 'shoulderL', 0, 0, 7); add(Q, 'shoulderR', 0, 0, -7); add(Q, 'neck', 6); set(Q, 'handL', 0, 0, -8); set(Q, 'handR', 0, 0, 8); add(Q, 'spine', 6, -10); add(Q, 'head', -6, 8); };
const guardKnife = (Q) => { armsUp(Q, 'L', -55, 0, -12, -100); armsUp(Q, 'R', -48, 0, 12, -62); add(Q, 'spine', 8, -14); add(Q, 'head', -4, 10); };
const guardBat = (Q) => { armsUp(Q, 'R', -100, 0, 15, -60); armsUp(Q, 'L', -90, 0, -20, -70); add(Q, 'spine', 5, -20); };
const stance = (Q) => { set(Q, 'thighL', -26, 0, 6); set(Q, 'shinL', 26); set(Q, 'footL', 0, 8); set(Q, 'thighR', 6, -18, -8); set(Q, 'shinR', 28); set(Q, 'footR', -14, -16); Q.root[1] -= 0.055; };
const MELEE = {
  jab: [[0, guardFists], [0.18, (Q) => { guardFists(Q); armsUp(Q, 'L', -55, 0, -14, -128); add(Q, 'spine', 0, 4); }],
    [0.4, (Q) => { guardFists(Q); armsUp(Q, 'L', -93, 0, -6, -3); add(Q, 'spine', 0, -20); add(Q, 'chest', 0, -10); add(Q, 'head', 0, 6); Q.root[2] += 0.05; }],
    [0.62, (Q) => { guardFists(Q); armsUp(Q, 'L', -86, 0, -10, -35); add(Q, 'spine', 0, -12); }], [1, guardFists]],
  cross: [[0, guardFists], [0.2, (Q) => { guardFists(Q); armsUp(Q, 'R', -48, 0, -14, -128); add(Q, 'spine', 0, -10); }],
    [0.42, (Q) => { guardFists(Q); armsUp(Q, 'L', -50, 0, -25, -120); armsUp(Q, 'R', -93, 0, -8, -3); add(Q, 'spine', 4, 32); add(Q, 'chest', 0, 12); add(Q, 'head', 0, -14); add(Q, 'thighR', 12); add(Q, 'footR', -12); Q.root[2] += 0.07; }],
    [0.66, (Q) => { guardFists(Q); armsUp(Q, 'R', -80, 0, -12, -45); add(Q, 'spine', 2, 18); }], [1, guardFists]],
  // (the hook's upper arm is twisted so the elbow bends level: the fist swings round, not up)
  hook: [[0, guardFists], [0.25, (Q) => { guardFists(Q); armsUp(Q, 'R', -72, 80, 52, -95); add(Q, 'spine', 0, -26); add(Q, 'chest', 0, -8); }],
    [0.48, (Q) => { guardFists(Q); armsUp(Q, 'R', -88, 85, 10, -95); add(Q, 'spine', 4, 46); add(Q, 'chest', 0, 16); add(Q, 'hips', 0, 10); add(Q, 'head', 0, -22); Q.root[2] += 0.04; }],
    [0.7, (Q) => { guardFists(Q); armsUp(Q, 'R', -82, 80, -6, -105); add(Q, 'spine', 2, 38); }], [1, guardFists]],
  upper: [[0, guardFists], [0.22, (Q) => { guardFists(Q); Q.root[1] -= 0.1; add(Q, 'thighL', -22); add(Q, 'shinL', 34); add(Q, 'thighR', -22); add(Q, 'shinR', 34); armsUp(Q, 'R', -12, 0, 6, -112); add(Q, 'spine', 16, -16); }],
    [0.42, (Q) => { guardFists(Q); Q.root[1] += 0.04; armsUp(Q, 'R', -165, 0, 2, -50); add(Q, 'spine', -14, 22); add(Q, 'chest', -6, 8); add(Q, 'head', -12, -10); set(Q, 'footR', 18); }],
    [0.66, (Q) => { guardFists(Q); armsUp(Q, 'R', -140, 0, 4, -70); add(Q, 'spine', -8, 14); }], [1, guardFists]],
  kick: [[0, guardFists], [0.22, (Q) => { guardFists(Q); set(Q, 'thighR', -88); set(Q, 'shinR', 105); set(Q, 'footR', 10); add(Q, 'spine', -4); }],
    [0.42, (Q) => { guardFists(Q); set(Q, 'thighR', -98); set(Q, 'shinR', 6); set(Q, 'footR', -25); add(Q, 'spine', -20); add(Q, 'head', 10); set(Q, 'thighL', 6); set(Q, 'shinL', 8); }],
    [0.7, (Q) => { guardFists(Q); set(Q, 'thighR', -70); set(Q, 'shinR', 90); add(Q, 'spine', -6); }], [1, guardFists]],
  stomp: [[0, guardFists], [0.3, (Q) => { armsUp(Q, 'L', -40, 0, 22, -60); armsUp(Q, 'R', -30, 0, 26, -50); set(Q, 'thighR', -88); set(Q, 'shinR', 88); set(Q, 'footR', 0); add(Q, 'spine', 12); add(Q, 'head', 24); }],
    [0.55, (Q) => { armsUp(Q, 'L', -30, 0, 30, -40); armsUp(Q, 'R', -20, 0, 30, -40); set(Q, 'thighR', -28); set(Q, 'shinR', 22); set(Q, 'footR', 4); add(Q, 'spine', 26); add(Q, 'head', 28); Q.root[1] -= 0.06; set(Q, 'thighL', -6); set(Q, 'shinL', 18); }],
    [0.78, (Q) => { armsUp(Q, 'L', -40, 0, 20, -70); armsUp(Q, 'R', -35, 0, 20, -70); set(Q, 'thighR', -14); set(Q, 'shinR', 18); add(Q, 'spine', 16); add(Q, 'head', 18); }], [1, guardFists]],
  slashR: [[0, guardKnife], [0.2, (Q) => { guardKnife(Q); armsUp(Q, 'R', -96, 0, 68, -55); add(Q, 'spine', 0, -26); }],
    [0.45, (Q) => { guardKnife(Q); armsUp(Q, 'R', -82, 0, -38, -10); add(Q, 'spine', 4, 32); add(Q, 'chest', 0, 10); Q.root[2] += 0.05; }],
    [0.7, (Q) => { guardKnife(Q); armsUp(Q, 'R', -62, 0, -46, -36); add(Q, 'spine', 4, 34); }], [1, guardKnife]],
  slashL: [[0, guardKnife], [0.2, (Q) => { guardKnife(Q); armsUp(Q, 'R', -92, 0, -42, -100); add(Q, 'spine', 0, 26); }],
    [0.45, (Q) => { guardKnife(Q); armsUp(Q, 'R', -86, 0, 58, -8); add(Q, 'spine', 4, -28); add(Q, 'chest', 0, -8); Q.root[2] += 0.05; }],
    [0.7, (Q) => { guardKnife(Q); armsUp(Q, 'R', -70, 0, 66, -30); add(Q, 'spine', 2, -30); }], [1, guardKnife]],
  stab: [[0, guardKnife], [0.22, (Q) => { guardKnife(Q); armsUp(Q, 'R', 12, 0, 16, -118); add(Q, 'spine', 0, -18); }],
    [0.45, (Q) => { guardKnife(Q); armsUp(Q, 'R', -90, 0, -6, -2); add(Q, 'spine', 14, 20); add(Q, 'chest', 4, 6); set(Q, 'thighL', -34); set(Q, 'shinL', 28); set(Q, 'thighR', 16); set(Q, 'shinR', 10); Q.root[1] -= 0.06; Q.root[2] += 0.12; }],
    [0.7, (Q) => { guardKnife(Q); armsUp(Q, 'R', -84, 0, -4, -20); add(Q, 'spine', 10, 14); set(Q, 'thighL', -24); set(Q, 'shinL', 22); }], [1, guardKnife]],
  swingR: [[0, guardBat], [0.3, (Q) => { armsUp(Q, 'R', -140, 0, 40, -100); armsUp(Q, 'L', -130, 0, -4, -110); add(Q, 'spine', 2, -55); add(Q, 'chest', 0, -20); add(Q, 'thighL', -10); }],
    [0.5, (Q) => { armsUp(Q, 'R', -85, 0, -10, -15); armsUp(Q, 'L', -80, 0, -36, -30); add(Q, 'spine', 6, 36); add(Q, 'chest', 0, 16); add(Q, 'hips', 0, 14); add(Q, 'head', 0, -26); }],
    [0.75, (Q) => { armsUp(Q, 'R', -96, 0, -42, -60); armsUp(Q, 'L', -90, 0, -52, -70); add(Q, 'spine', 4, 64); add(Q, 'chest', 0, 20); add(Q, 'head', 0, -40); }], [1, guardBat]],
  swingL: [[0, guardBat], [0.3, (Q) => { armsUp(Q, 'R', -130, 0, -50, -90); armsUp(Q, 'L', -125, 0, -62, -100); add(Q, 'spine', 2, 50); add(Q, 'chest', 0, 16); }],
    [0.5, (Q) => { armsUp(Q, 'R', -86, 0, 32, -10); armsUp(Q, 'L', -80, 0, 2, -25); add(Q, 'spine', 6, -32); add(Q, 'chest', 0, -12); add(Q, 'head', 0, 24); }],
    [0.75, (Q) => { armsUp(Q, 'R', -92, 0, 52, -50); armsUp(Q, 'L', -88, 0, 20, -60); add(Q, 'spine', 4, -56); add(Q, 'head', 0, 36); }], [1, guardBat]],
  smash: [[0, guardBat], [0.32, (Q) => { armsUp(Q, 'R', -176, 0, 14, -92); armsUp(Q, 'L', -170, 0, 4, -96); add(Q, 'spine', -12); add(Q, 'chest', -8); add(Q, 'head', -8); Q.root[1] += 0.02; }],
    [0.52, (Q) => { armsUp(Q, 'R', -68, 0, 4, -6); armsUp(Q, 'L', -64, 0, -10, -12); add(Q, 'spine', 32); add(Q, 'chest', 10); Q.root[1] -= 0.12; set(Q, 'thighL', -34); set(Q, 'shinL', 40); set(Q, 'thighR', -16); set(Q, 'shinR', 36); }],
    [0.76, (Q) => { armsUp(Q, 'R', -44, 0, 6, -20); armsUp(Q, 'L', -40, 0, -6, -24); add(Q, 'spine', 30); Q.root[1] -= 0.08; set(Q, 'thighL', -26); set(Q, 'shinL', 30); }], [1, guardBat]],
};
const PUNCH_N = ['jab', 'cross', 'hook', 'upper', 'kick'];
const MB = blankPose();
// pose a melee move over P (which holds the legs underneath); still: not walking, so plant a fighting stance
function meleePose(P, n, k, still) {
  const list = MELEE[n]; if (!list) return;
  copyPose(MB, P);
  keys(P, k, list.map(([kk, fn]) => [kk, (Q) => { copyPose(Q, MB); if (still) stance(Q); fn(Q); }]));
}

// ---------- swimming (src/swim.js): s = { style: tread | breast | crawl | under | dive, k (dive progress), pitch } ----------
// The body lies along the water by turning the hips (the whole skeleton) PRONE degrees; limbs are posed as if
// standing, so "arms overhead" is "arms reaching forward" once prone. Exaggerated San Andreas strokes.
const PRONE = 84;
const SWIM_RATE = { tread: 1.1, breast: 0.85, crawl: 1.25, under: 0.75, dive: 0 };
function swimPose(P, ch, s, t, dt, sp) {
  const style = s.style || (sp < 0.3 ? 'tread' : 'breast');
  if (style !== 'dive') ch.swimPh = ((ch.swimPh || 0) + dt * SWIM_RATE[style] * (style === 'tread' || sp > 0.2 ? 1 : 0.35)) % 1;
  const p = ch.swimPh || 0, w = p * Math.PI * 2;
  if (style === 'tread') { // upright, head out, legs eggbeating, hands sculling flat
    P.root[1] = -0.78 + Math.sin(w * 2) * 0.03;
    set(P, 'hips', 8); set(P, 'spine', 6); set(P, 'chest', 2); set(P, 'head', -6, Math.sin(t * 0.7) * 10);
    set(P, 'thighL', -38 + Math.sin(w) * 22, 0, 16 + Math.cos(w) * 10); set(P, 'shinL', 75 + Math.sin(w + 1.2) * 30);
    set(P, 'thighR', -38 - Math.sin(w) * 22, 0, -16 + Math.cos(w) * 10); set(P, 'shinR', 75 - Math.sin(w + 1.2) * 30);
    set(P, 'footL', 20); set(P, 'footR', 20);
    const sc = Math.sin(w * 2);
    armsUp(P, 'L', -38, 0, 52 + sc * 22, -28); armsUp(P, 'R', -38, 0, 52 - sc * 22, -28);
    set(P, 'handL', 0, 0, -20 * sc); set(P, 'handR', 0, 0, -20 * sc);
    return 16;
  }
  if (style === 'crawl') { // freestyle: alternating arms, body roll, flutter kick, a breath to the side every stroke
    P.root[1] = -0.04; P.root[2] = 0; // (the back just breaking the surface)
    const arm = (side, q) => {
      if (q < 0.5) { const u = q / 0.5; armsUp(P, side, -180 + 175 * u, 0, 10, -15 - 70 * Math.sin(u * Math.PI)); } // the pull, under the body
      else { const u = (q - 0.5) / 0.5; armsUp(P, side, -5 + 185 * u, 0, 14 + 55 * Math.sin(u * Math.PI), -20 - 95 * Math.sin(u * Math.PI)); } // high-elbow recovery over the water
    };
    arm('L', p); arm('R', (p + 0.5) % 1);
    const roll = Math.sin(w) * 28;
    set(P, 'hips', PRONE, roll * 0.6); set(P, 'spine', 0, roll * 0.4); set(P, 'chest', 0, roll * 0.2);
    set(P, 'head', -38, -roll * 0.3 + 45 * Math.pow(Math.max(0, Math.sin(w)), 4), 0); set(P, 'neck', -12);
    const f = Math.sin(w * 3);
    set(P, 'thighL', -22 + f * 14, 0, 3); set(P, 'thighR', -22 - f * 14, 0, -3); set(P, 'shinL', 8 + Math.max(0, f) * 14); set(P, 'shinR', 8 + Math.max(0, -f) * 14); set(P, 'footL', 45); set(P, 'footR', 45);
    return 22;
  }
  if (style === 'dive') { // duck dive: tuck the head, reach down, kick the legs up
    const k = clamp01(s.k ?? 1);
    P.root[1] = -0.42 - 0.3 * k;
    set(P, 'hips', PRONE * sm(Math.min(1, k * 1.6)) + 40 * k); set(P, 'head', -10 - 20 * (1 - k));
    armsUp(P, 'L', -175, 0, 8, -6); armsUp(P, 'R', -175, 0, 8, -6);
    set(P, 'thighL', -40 * Math.sin(k * Math.PI)); set(P, 'thighR', -40 * Math.sin(k * Math.PI)); set(P, 'shinL', 60 * Math.sin(k * Math.PI)); set(P, 'shinR', 60 * Math.sin(k * Math.PI)); set(P, 'footL', 50); set(P, 'footR', 50);
    return 14;
  }
  // breaststroke (surface: head up for the breath on the pull; underwater: a long pull to the thighs, pitched to where you're heading)
  const under = style === 'under', pitch = under ? Math.max(-70, Math.min(70, s.pitch || 0)) : 0;
  const B = (Q, ax, az, el, th, sh, tz, hd) => {
    Q.root[1] = under ? -0.42 : -0.1; set(Q, 'hips', PRONE - (under ? 0 : 14) + pitch); set(Q, 'head', hd); set(Q, 'neck', -10);
    armsUp(Q, 'L', ax, 0, az, el); armsUp(Q, 'R', ax, 0, az, el);
    set(Q, 'thighL', th, 0, tz); set(Q, 'thighR', th, 0, -tz); set(Q, 'shinL', sh); set(Q, 'shinR', sh); set(Q, 'footL', 40 - sh * 0.3); set(Q, 'footR', 40 - sh * 0.3);
  };
  const hd = under ? -30 : -48, up = under ? -34 : -68;
  keys(P, p, under ? [
    [0, (Q) => B(Q, -178, 6, -4, 4, 6, 3, hd)],
    [0.3, (Q) => B(Q, -120, 75, -15, 4, 6, 3, hd)],
    [0.5, (Q) => B(Q, -15, 22, -10, -40, 105, 22, up)], // the long pull, hands to the thighs, legs drawn up
    [0.68, (Q) => B(Q, -95, 14, -125, -50, 115, 26, hd)],
    [0.82, (Q) => B(Q, -178, 6, -6, 6, 4, 2, hd)], // shoot forward, kick
    [1, (Q) => B(Q, -178, 6, -4, 4, 6, 3, hd)],
  ] : [
    [0, (Q) => B(Q, -176, 8, -6, 4, 8, 3, hd)],
    [0.3, (Q) => B(Q, -122, 72, -18, 4, 8, 3, (hd + up) / 2)], // out-sweep
    [0.48, (Q) => B(Q, -72, 26, -118, -48, 112, 24, up)], // in-sweep, head up for air, knees drawn up and out
    [0.66, (Q) => B(Q, -150, 10, -60, -30, 70, 32, hd)], // hands forward, the frog kick
    [0.8, (Q) => B(Q, -176, 8, -6, 6, 6, 4, hd)], // glide
    [1, (Q) => B(Q, -176, 8, -6, 4, 8, 3, hd)],
  ]);
  return 18;
}

// ---------- cover (src/cover.js): cv = { high, wall (+1: the cover is on the body's left), peek 0..1, blind, hit, edge } ----------
// Low: a deep crouch, shoulder and head tucked in toward the cover, rising to a half crouch to aim over it.
// High: upright with the back turned into the wall and the head looking along it; leaning out to aim.
function coverBody(P, cv, sp, ch, dt) {
  const w = cv.wall, pk = cv.peek || 0, hit = cv.hit || 0;
  if (sp > 0.2) ch.walk = (ch.walk || 0) + dt * (4 + sp * 3.5);
  const sh = sp > 0.2 ? Math.sin(ch.walk || 0) : 0, lift = Math.max(0, sh), lift2 = Math.max(0, -sh);
  if (!cv.high) {
    const c = 1 - Math.max(pk * 0.7, (cv.blind || 0) * 0.3); // (blind fire: up a little, to get the gun over the top)
    P.root[1] = -0.55 * c; P.root[0] = 0.05 * w * c + 0.06 * w * hit;
    // the leg nearer the cover kneels, the outer one is planted ready to push off
    const kn = w > 0 ? 'L' : 'R', pl = w > 0 ? 'R' : 'L';
    set(P, 'thigh' + kn, (-38 - 20 * lift) * c, 0, 6 * w * c); set(P, 'shin' + kn, (128 - 20 * lift) * c); set(P, 'foot' + kn, 35 * c);
    set(P, 'thigh' + pl, (-100 + 18 * lift2) * c, 0, -14 * w * c); set(P, 'shin' + pl, (112 - 25 * lift2) * c); set(P, 'foot' + pl, -18 * c);
    set(P, 'hips', 6 * c, 14 * w * c, 0);
    set(P, 'spine', 26 * c, 18 * w * c, (14 * c + 12 * hit) * w); set(P, 'chest', 10 * c, 10 * w * c, 6 * w * c);
    set(P, 'neck', -6 * c); set(P, 'head', -14 * c, -34 * w * c, -8 * w * c);
  } else {
    const c = 1 - pk;
    P.root[0] = (0.07 + 0.06 * hit) * w * c;
    set(P, 'hips', 0, -34 * w * c, 3 * w * c);
    set(P, 'spine', -4 * c, -8 * w * c, (7 + 12 * hit) * w * c); set(P, 'chest', -6 * c, -6 * w * c, 4 * w * c);
    set(P, 'neck', 0, 18 * w * c); set(P, 'head', -2, 34 * w * c, 6 * w * c);
    set(P, 'thighL', -4 - 22 * lift, 0, 7); set(P, 'thighR', -4 - 22 * lift2, 0, -7); set(P, 'shinL', 6 + 35 * lift); set(P, 'shinR', 6 + 35 * lift2); set(P, 'footL', -4); set(P, 'footR', -4);
    if (pk > 0) { add(P, 'spine', 0, 0, -14 * w * pk); P.root[0] -= 0.08 * w * pk; }
  }
}
function coverArms(P, cv, st) {
  const w = cv.wall, gun = st.weapon === 'gun', near = w > 0 ? 'L' : 'R', far = w > 0 ? 'R' : 'L';
  if (cv.blind && gun) { // the gun held up over the top (low) or out round the side (high) without looking
    if (!cv.high) { armsUp(P, 'R', -172, 0, 6, -18); armsUp(P, 'L', st.rifle ? -160 : -40, 0, st.rifle ? -4 : 20, st.rifle ? -30 : -110); add(P, 'head', 22); add(P, 'neck', 10); add(P, 'spine', 8); }
    else { armsUp(P, 'R', -92, 0, -6, -4); armsUp(P, 'L', st.rifle ? -88 : -30, 0, st.rifle ? -26 : 10, st.rifle ? -12 : -100); add(P, 'head', 14, -30 * w); }
    return;
  }
  if (gun) { // ready: muzzle up by the shoulder, the other hand on it
    if (st.rifle) { armsUp(P, 'R', -38, 0, -8, -112); armsUp(P, 'L', -64, 0, -28, -104); set(P, 'handR', 0, 0, 14); }
    else { armsUp(P, 'R', -32, 0, 6, -138); armsUp(P, 'L', -44, 0, -22, -98); set(P, 'handR', 30, 0, 0); }
    return;
  }
  if (!cv.high) { armsUp(P, near, -48, 0, 34, -38); armsUp(P, far, -42, 0, -4, -78); } // a hand on the cover, the other on the knee
  else { armsUp(P, near, 12, 0, 26, -24); armsUp(P, far, -16, 0, -6, -40); } // palm flat to the wall
}

// ---------- RAG-01: fighting to stay up before a fall (ragdoll.js stepPre: st.stagger = { k 0..1, lx, lz, dead, brace }) ----------
// lx / lz: the push in the body's frame (lz > 0 pushed forward, hit from behind; lx > 0 pushed to their left). The feet
// scramble after the body the way it's going, the arms windmill for balance and, as it's lost (k -> 1) or a wall comes up
// (brace), reach out to break the fall. A dying shot: the knees go, a hand to the chest, the head drops.
function staggerPose(P, s, ch, t, dt) {
  const k = clamp01(s.k), back = s.lz < -0.35, side = Math.abs(s.lx) > Math.abs(s.lz) + 0.1;
  ch.stagPh = (ch.stagPh || 0) + dt * (10 - 4 * k) * (back ? -1 : 1);
  locomote(P, ch.stagPh, 2.6 * (1 - 0.45 * k), 0.5, ch);
  if (side) { const sg = Math.sign(s.lx); add(P, 'hips', 0, 55 * sg); add(P, 'spine', 0, -35 * sg); add(P, 'chest', 0, -15 * sg); } // (stepping across, the shoulders still square)
  const lean = 8 + 34 * k * k;
  add(P, 'spine', s.lz * lean, 0, s.lx * lean); add(P, 'chest', s.lz * lean * 0.4, 0, s.lx * lean * 0.3);
  add(P, 'head', -s.lz * lean * 0.5, 0, -s.lx * lean * 0.4); // (the head fights to stay level)
  P.root[1] -= 0.04 + 0.08 * k;
  if (s.dead) { // the knees give, a hand clutches the chest, the other arm goes limp
    const d = sm(k);
    P.root[1] -= 0.28 * d; add(P, 'thighL', -30 * d); add(P, 'thighR', -24 * d); add(P, 'shinL', 62 * d); add(P, 'shinR', 54 * d);
    armsUp(P, 'R', -42, 0, -30, -118); set(P, 'handR', 0, 0, 25); armsUp(P, 'L', -10 + 20 * d, 0, 14, -20);
    add(P, 'spine', 22 * d); add(P, 'head', 26 * d);
    return;
  }
  const reach = s.brace ? 1 : sm(clamp01((k - 0.45) / 0.45));
  const wm = Math.sin(t * 13 + ch.seed) * (1 - reach), wm2 = Math.sin(t * 11 + ch.seed + 1.7) * (1 - reach);
  const fwd = s.lz >= -0.35 ? 1 : 0; // going forward / sideways: hands out in front to catch themselves; going back: arms flung back
  armsUp(P, 'L', (-70 - 60 * wm) * (1 - reach) + (fwd ? -78 : 20) * reach, 0, 48 * (1 - reach) + (fwd ? 14 : 36) * reach, -30 - 20 * reach * fwd);
  armsUp(P, 'R', (-70 + 60 * wm2) * (1 - reach) + (fwd ? -72 : 24) * reach, 0, 48 * (1 - reach) + (fwd ? 16 : 34) * reach, -30 - 20 * reach * fwd);
  set(P, 'handL', 0, 0, -12); set(P, 'handR', 0, 0, 12);
}
// RAG-02: shot in the leg, they drop onto that knee, a hand on it, and stay there a beat before they get up again
// (k 0..1 over the reel; sx: which leg, 1 = the left)
function kneeDropPose(P, k, sx, ch, t) {
  const a = k < 0.16 ? sm(k / 0.16) : k < 0.7 ? 1 : 1 - sm((k - 0.7) / 0.3);
  stand(P, t, ch);
  clearPose(TA); kneel(TA);
  armsUp(TA, 'L', -58, 0, 10, -42); set(TA, 'handL', 0, 0, -14); add(TA, 'spine', 8); add(TA, 'head', 12 + Math.sin(t * 2.3) * 4);
  if (sx < 0) mirror(TA);
  for (const n in P) { const A = P[n], B = TA[n]; A[0] += (B[0] - A[0]) * a; A[1] += (B[1] - A[1]) * a; A[2] += (B[2] - A[2]) * a; }
  if (k < 0.16) P.root[1] -= 0.08 * Math.sin(k / 0.16 * Math.PI); // (the leg folds: a jolt down)
}
// Stand up from the get-up blend: the bones start where the ragdoll left them on screen and ease into the animation
// over 0.4 s (ragdoll.js keepPose fills ch.blendFrom), instead of popping to the get-up's first key pose
const bq = new THREE.Quaternion(), bp = new THREE.Quaternion(), bv = new THREE.Vector3();
function blendIn(ch, dt) {
  const B = ch.blendFrom; B.t += dt;
  const k = sm(clamp01(B.t / B.dur));
  if (k >= 1 || !ch.g) { B.on = false; return; }
  ch.g.updateMatrixWorld(true);
  const h = ch.bones.hips;
  h.getWorldPosition(bv); bv.lerpVectors(B.p, bv, k); h.parent.worldToLocal(bv); h.position.copy(bv);
  for (let i = 0; i < BONES.length; i++) {
    const b = ch.bones[BONES[i]];
    b.updateMatrixWorld(true);
    b.getWorldQuaternion(bq); bq.slerpQuaternions(B.q[i], bq, k);
    b.parent.getWorldQuaternion(bp);
    b.quaternion.copy(bp.invert().multiply(bq));
  }
  h.updateMatrixWorld(true);
}
// Hands up (ANI-05): the robbery's clerk, a held-up driver, anyone told to. handsUp(ch, true) holds them up over whatever
// the legs are doing until handsUp(ch, false); the pose eases in and out with the rest of the animation.
export function handsUp(ch, on) { if (ch) ch.forceHands = !!on; }

// ---------- staggering from a blow (npc.js: st.reel = { k 0..1, kind, sx }, or true from another player's screen) ----------
// A couple of quick steps backwards (the walk cycle run in reverse), the body thrown the way the blow went: a head shot
// snaps the head back and flings the arms out for balance, a gut shot folds them over with the arms round the middle, a
// side blow twists them away with one arm out.
function reelPose(P, r, ch, t, dt) {
  let k, kind = 'head', sx = 1;
  if (r === true) { ch.reelT = ((ch.reelT || 0) + dt) % 0.9; k = 0.15 + (ch.reelT / 0.9) * 0.5; } else { k = clamp01(r.k); kind = r.kind || 'head'; sx = r.sx || 1; }
  if (kind === 'leg') { kneeDropPose(P, k, sx, ch, t); return; }
  const a = k < 0.12 ? sm(k / 0.12) : 1 - sm((k - 0.12) / 0.88);
  ch.reelPh = (ch.reelPh || 0) + (kind === 'back' ? 1 : -1) * dt * (6 + 8 * a); // feet scrambling backwards (forwards, hit from behind), slowing as they catch themselves
  locomote(P, ch.reelPh, 1.1 + 1.6 * a, 0.25 * a, ch);
  P.root[1] -= 0.05 * a; add(P, 'thighL', -8 * a); add(P, 'thighR', -8 * a); add(P, 'shinL', 12 * a); add(P, 'shinR', 12 * a);
  if (kind === 'gut') {
    add(P, 'spine', 34 * a); add(P, 'chest', 14 * a); add(P, 'head', 6 * a);
    armsUp(P, 'L', -38 * a, 0, -14 * a, -60 - 50 * a); armsUp(P, 'R', -38 * a, 0, -14 * a, -60 - 50 * a);
  } else if (kind === 'side' || kind === 'back') {
    const f = kind === 'back' ? 1 : 0;
    add(P, 'spine', (6 + 20 * f) * a, 26 * sx * a * (1 - f), 16 * sx * a * (1 - f)); add(P, 'chest', 0, 14 * sx * a * (1 - f));
    add(P, 'head', -10 * a, -16 * sx * a * (1 - f), 14 * sx * a * (1 - f));
    armsUp(P, sx > 0 ? 'L' : 'R', -50 * a, 0, 60 * a, -30); armsUp(P, sx > 0 ? 'R' : 'L', -70 * a, 0, 20 * a, -70 * a);
  } else { // head
    add(P, 'spine', -14 * a, 0, 6 * sx * a); add(P, 'chest', -10 * a); add(P, 'neck', -8 * a); add(P, 'head', -22 * a, 10 * sx * a);
    armsUp(P, 'L', -46 * a, 0, 58 * a, -28 - 20 * a); armsUp(P, 'R', -46 * a, 0, 58 * a, -28 - 20 * a);
  }
}
// hands to the face after a punch to the head (st.holdFace), or dazed: one hand to the head, swaying (st.daze)
function faceHold(P, t, ch, daze) {
  if (daze) {
    const w = Math.sin(t * 2.6 + ch.seed);
    armsUp(P, 'R', -150, 0, 30, -132); add(P, 'head', 12 + Math.sin(t * 1.9) * 6, 0, w * 10); add(P, 'neck', 0, 0, w * 5);
    armsUp(P, 'L', -10, 0, 26, -30); add(P, 'hips', 0, 0, w * 5); add(P, 'spine', 6, 0, -w * 6); P.root[0] += w * 0.03;
    add(P, 'thighL', -6); add(P, 'thighR', -6); add(P, 'shinL', 10); add(P, 'shinR', 10); P.root[1] -= 0.03;
    return;
  }
  const tr = Math.sin(t * 17 + ch.seed) * 1.5;
  armsUp(P, 'L', -58 + tr, 0, -16, -138); armsUp(P, 'R', -58 - tr, 0, -16, -138);
  set(P, 'handL', 0, 0, 30); set(P, 'handR', 0, 0, -30);
  add(P, 'head', 22 + Math.sin(t * 1.3) * 4, Math.sin(t * 0.9) * 8); add(P, 'neck', 8); add(P, 'spine', 14); add(P, 'chest', 6);
}
// down on one knee tying a shoelace
function tiePose(P, t, ch) {
  stand(P, t, ch);
  P.root[1] = -0.5; set(P, 'thighL', -96, 0, 6); set(P, 'shinL', 98); set(P, 'footL', 0);
  set(P, 'thighR', -4, 0, -6); set(P, 'shinR', 104); set(P, 'footR', 40);
  set(P, 'spine', 38); set(P, 'chest', 12); set(P, 'head', 20);
  const f = Math.sin(t * 9 + ch.seed) * 6;
  armsUp(P, 'L', -64 + f, 0, -4, -24); armsUp(P, 'R', -64 - f, 0, -4, -24);
}

// ---------- hit reactions (combat.js react() sets ch.react = { kind, t, dur, mag, sx }) ----------
function reactPose(P, r) {
  const u = r.t / r.dur, a = (u < 0.14 ? sm(u / 0.14) : 1 - sm((u - 0.14) / 0.86)) * r.mag, sx = r.sx;
  switch (r.kind) {
    case 'head': add(P, 'head', -36 * a, 22 * sx * a); add(P, 'neck', -14 * a); add(P, 'spine', -12 * a); add(P, 'chest', -8 * a); add(P, 'upper_armL', 18 * a, 0, 10 * a); add(P, 'upper_armR', 18 * a, 0, -10 * a); P.root[2] -= 0.05 * a; break;
    case 'gut': add(P, 'spine', 32 * a); add(P, 'chest', 16 * a); add(P, 'head', 12 * a); P.root[1] -= 0.08 * a; P.root[2] -= 0.04 * a; add(P, 'thighL', -14 * a); add(P, 'thighR', -14 * a); add(P, 'shinL', 26 * a); add(P, 'shinR', 26 * a);
      add(P, 'upper_armL', -26 * a, 0, -12 * a); add(P, 'upper_armR', -26 * a, 0, 12 * a); add(P, 'forearmL', -45 * a); add(P, 'forearmR', -45 * a); break;
    case 'side': add(P, 'spine', 4 * a, 20 * sx * a, 22 * sx * a); add(P, 'chest', 0, 14 * sx * a, 12 * sx * a); add(P, 'head', 0, -18 * sx * a, 18 * sx * a); add(P, sx > 0 ? 'upper_armR' : 'upper_armL', -10 * a, 0, -30 * sx * a); P.root[0] += 0.06 * sx * a; P.root[1] -= 0.03 * a; break;
    case 'back': add(P, 'spine', 26 * a); add(P, 'chest', 10 * a); add(P, 'head', -22 * a); add(P, 'upper_armL', 28 * a, 0, 14 * a); add(P, 'upper_armR', 28 * a, 0, -14 * a); P.root[2] += 0.07 * a; break;
    case 'leg': P.root[1] -= 0.13 * a; add(P, 'thighL', -22 * a); add(P, 'shinL', 48 * a); add(P, 'hips', 0, 0, 9 * a); add(P, 'spine', 10 * a, 0, -8 * a); add(P, 'upper_armL', -20 * a, 0, 16 * a); break;
  }
}

// in the air? st.air = vertical speed (the local player knows it); st.inferAir: work it out from how fast the person's
// height changes (remote players: a steep rise or a fall, sustained, not a kerb or a stair)
function airState(ch, st, dt) {
  if (st.air != null) return { vy: st.air };
  if (!st.inferAir || !ch.g || dt <= 0) return null;
  const y = ch.g.position.y;
  if (ch.yPrev !== undefined) { const v = (y - ch.yPrev) / dt; ch.vyS = (ch.vyS || 0) + (Math.max(-30, Math.min(30, v)) - (ch.vyS || 0)) * Math.min(1, dt * 14); }
  ch.yPrev = y;
  const v = ch.vyS || 0;
  return v > 2.4 || v < -3.2 ? { vy: v } : null;
}

// aiming stance per weapon model: [spine lean, chest, head, blade (hips turned, degrees), knee dip (m)]
const STANCE = { pistol: [2, 0, 0, 8, 0.02], smg: [4, 2, 2, 18, 0.03], rifle: [5, 2, 4, 26, 0.03], shotgun: [9, 4, 3, 24, 0.045], sniper: [7, 3, 8, 30, 0.03], rpg: [2, -3, 2, 28, 0.05],
  microsmg: [3, 1, 1, 14, 0.025], sawnoff: [6, 3, 2, 14, 0.04], autoshotgun: [9, 4, 3, 24, 0.045], carbine: [5, 2, 4, 26, 0.03], marksman: [7, 3, 8, 30, 0.03],
  lmg: [7, 3, 3, 28, 0.05], launcher: [5, 1, 4, 26, 0.045], minigun: [10, 4, 2, 20, 0.08], flamer: [6, 3, 2, 20, 0.05] }; // (0.9.00 guns; the minigun's weight drops the knees)
// reloading, by weapon (k 0..1):
//   pistol: tip the gun in, drop the mag (left hand to the belt), slap a fresh one in, rack the slide
//   SMG / rifle / sniper: the gun held across the chest, the old mag pulled and tossed, a new one from the vest, the
//   charging handle (or the bolt) worked with the left hand
//   shotgun: shells fed in from the belt one after another, then the pump racked
function reloadPose(P, k, wm, long) {
  const C = (base, fn) => (Q) => { copyPose(Q, P); base(Q); fn(Q); };
  if (!long) {
    const base = (Q) => { armsUp(Q, 'R', -50, 0, -18, -85); set(Q, 'handR', 0, 0, 25); set(Q, 'head', 18); set(Q, 'spine', 6); };
    keys(P, k, [
      [0, C(base, (Q) => armsUp(Q, 'L', -60, 0, -28, -70))],
      [0.18, C(base, (Q) => { armsUp(Q, 'L', -40, 0, -10, -40); set(Q, 'handR', 0, 0, 40); })], // (flick the empty mag out)
      [0.36, C(base, (Q) => armsUp(Q, 'L', 5, 0, 18, -25))],
      [0.6, C(base, (Q) => armsUp(Q, 'L', -55, 0, -26, -80))],
      [0.7, C(base, (Q) => { armsUp(Q, 'L', -50, 0, -26, -95); add(Q, 'upper_armR', -6); })], // slap it home
      [0.84, C(base, (Q) => { armsUp(Q, 'L', -48, 0, -4, -60); set(Q, 'chest', 0, -8); })], // rack the slide
      [1, C(base, (Q) => armsUp(Q, 'L', -60, 0, -28, -70))],
    ]);
    return;
  }
  const base = (Q) => { armsUp(Q, 'R', -38, 0, -14, -80); set(Q, 'handR', 0, 0, 20); set(Q, 'head', 20, 6); set(Q, 'spine', 8, 6); set(Q, 'chest', 2, 6); };
  if (wm === 'shotgun') {
    const L = [[0, C(base, (Q) => armsUp(Q, 'L', -55, 0, -30, -80))]];
    for (let i = 0; i < 3; i++) { // three shells: hand to the belt, up into the loading port
      const k0 = 0.06 + i * 0.22;
      L.push([k0 + 0.08, C(base, (Q) => { armsUp(Q, 'L', 0, 0, 22, -30); add(Q, 'spine', 0, -4); })]);
      L.push([k0 + 0.18, C(base, (Q) => { armsUp(Q, 'L', -48, 0, -22, -100); add(Q, 'head', 4); })]);
    }
    L.push([0.84, C(base, (Q) => armsUp(Q, 'L', -64, 0, -26, -60))], [0.92, C(base, (Q) => { armsUp(Q, 'L', -50, 0, -26, -95); add(Q, 'chest', 0, -6); })], [1, C(base, (Q) => armsUp(Q, 'L', -60, 0, -28, -70))]);
    keys(P, k, L);
    return;
  }
  keys(P, k, [
    [0, C(base, (Q) => armsUp(Q, 'L', -55, 0, -30, -80))],
    [0.2, C(base, (Q) => { armsUp(Q, 'L', -38, 0, -22, -70); set(Q, 'handR', 0, 0, 36); })], // grab the mag
    [0.36, C(base, (Q) => { armsUp(Q, 'L', -20, 0, 40, -20); add(Q, 'spine', 0, -6); })], // pull it and toss it aside
    [0.52, C(base, (Q) => armsUp(Q, 'L', -40, 0, -30, -110))], // a fresh one off the vest
    [0.68, C(base, (Q) => { armsUp(Q, 'L', -42, 0, -24, -78); add(Q, 'upper_armR', -6); })], // seat it with a shove
    [0.82, C(base, (Q) => { armsUp(Q, 'L', -60, 0, -38, -118); add(Q, 'chest', 0, 8); add(Q, 'head', 0, -8); })], // charging handle / bolt
    [0.9, C(base, (Q) => { armsUp(Q, 'L', -52, 0, -34, -96); add(Q, 'chest', 0, 4); })],
    [1, C(base, (Q) => armsUp(Q, 'L', -55, 0, -30, -80))],
  ]);
}

// ---------- the state machine ----------
// st: { speed, aim, weapon, swim, sit, dead, lie, cower, reach, pull, phone, handsUp, look, chat, flinch, swing,
//       crouch, cover, smoke, drink, film, wave, point, beg, playDead, lean, preach, sign, dance, drive, climb, vault,
//       punch: {i, t}, kick: t, clutch, limp, cane, skate, getUp, sitGround, text, clap, shove, pitch (aim up/down) }
export function animate(ch, dt, st) {
  const t = (ch.time = (ch.time || 0) + dt);
  const P = ch.tgt || (ch.tgt = blankPose());
  const cur = ch.cur || (ch.cur = blankPose());
  for (const n in P) { P[n][0] = 0; P[n][1] = 0; P[n][2] = 0; }
  let rate = 14;
  const sp = st.speed || 0;
  const dead = st.dead || st.playDead;

  if (st.act && !dead) {
    rate = actPose(P, ch, st.act, t, st);
  } else if (dead) { // limp on the ground (used when there's no ragdoll)
    ch.deadT = Math.min(1, (ch.deadT || 0) + dt * 2.5);
    P.root[1] = -0.78 * sm(ch.deadT);
    set(P, 'hips', -88 * sm(ch.deadT), 0, ch.roll * 10);
    armsUp(P, 'L', -20, 60, -20); armsUp(P, 'R', -10, 75, -30);
    set(P, 'thighL', -6, 0, 10); set(P, 'thighR', 4, 0, -6); set(P, 'shinL', 14); set(P, 'shinR', 6);
    set(P, 'head', -10, 30 * ch.roll); rate = 8;
  } else if (st.stagger) { // stumbling before a fall (ragdoll.js)
    staggerPose(P, st.stagger, ch, t, dt); rate = 22; ch.idle = null;
  } else if (ch.getUp > 0) { // after a ragdoll: get up from lying face down or face up (ragdoll.js sets getUp / getUpFace)
    ch.getUp = Math.max(0, ch.getUp - dt);
    const dur = ch.getUpDur || 1.2;
    rate = actPose(P, ch, { n: ch.getUpFace ? 'getUpFront' : 'getUpBack', k: 1 - ch.getUp / dur }, t, st);
    if (ch.getUp <= 0) ch.getUpDur = 0;
  } else if (st.drive || st.sit) {
    stand(P, t, ch);
    P.root[1] = -0.42; set(P, 'thighL', -88, 0, 4); set(P, 'thighR', -88, 0, -4); set(P, 'shinL', 85); set(P, 'shinR', 85); set(P, 'footL', -5); set(P, 'footR', -5);
    set(P, 'spine', -4);
    if (st.drive) { armsUp(P, 'L', -55, 8, -45); armsUp(P, 'R', -55, 8, -45); set(P, 'handL', 0, 0, -20); set(P, 'handR', 0, 0, 20); if (st.steer) { add(P, 'upper_armL', st.steer * 12); add(P, 'upper_armR', -st.steer * 12); } }
    else {
      const v = Math.floor(ch.seed * 5.3) % 4, fem = ch.style === 'woman'; // back in the seat with a hand on each thigh, elbows on the knees, sprawled, or upright with the hands together
      add(P, 'head', Math.sin(t * 0.5 + ch.seed) * 2, Math.sin(t * 0.23 + ch.seed * 2) * 14); set(P, 'shinL', 85 + 6 * Math.sin(ch.seed * 3)); set(P, 'shinR', 85 - 12 * Math.sin(ch.seed * 3));
      if (v === 1 && !fem) { add(P, 'spine', 26); add(P, 'chest', 8); add(P, 'head', -20); armsUp(P, 'L', -44, 14, 6, -52); armsUp(P, 'R', -44, 14, 6, -52); add(P, 'thighL', 0, 0, 7); add(P, 'thighR', 0, 0, -7); }
      else if (v === 2 && !fem) { add(P, 'spine', -8); add(P, 'head', 6); add(P, 'thighL', 0, 0, 12); add(P, 'thighR', 0, 0, -12); armsUp(P, 'L', -4, 4, 14, -48); armsUp(P, 'R', -7, 4, 10, -50); }
      else if (v === 3 || fem) { add(P, 'spine', 2); add(P, 'thighL', 0, 0, -3); add(P, 'thighR', 0, 0, 3); armsUp(P, 'L', -12, 30, 4, -48); armsUp(P, 'R', -12, 30, 4, -48); }
      else { armsUp(P, 'L', -8, 8, 5, -46); armsUp(P, 'R', -5, 8, 6, -50); }
    }
    // ANI-03: bracing for a crash (st.brace 0..1, the hit's jolt): arms locked straight out, chin down, pressed back;
    // a passenger's hands go to the dash
    if (st.brace > 0) { const b = clamp01(st.brace); armsUp(P, 'L', -72 * b - 55 * (1 - b), 0, 8, -45 * (1 - b) - 4 * b); armsUp(P, 'R', -72 * b - 55 * (1 - b), 0, 8, -45 * (1 - b) - 4 * b); add(P, 'spine', -10 * b); add(P, 'head', 22 * b); add(P, 'neck', 10 * b); rate = 30; }
    if (st.sit && !st.drive && !st.seatAim && !st.pedal) { // what someone sitting on a bench does with their hands
      if (st.text) { armsUp(P, 'L', -26, 30, 5, -86); armsUp(P, 'R', -26, 30, 5, -86); set(P, 'head', 24); add(P, 'spine', 8); }
      else if (st.chat) talkArms(P, ch, dt, true);
      else if (st.drink) { const k = ch.sipK ?? sm(clamp01(Math.sin(t * 0.7 + ch.seed) * 2 - 1)); armsUp(P, 'L', -30 - 20 * k, 0, -10, -80 - 50 * k); set(P, 'head', -12 * k); }
    }
    // aiming from a seat (a drive-by, a passenger leaning out): st.seatAim = { yaw (radians from the car's nose, + left),
    // pitch (degrees, + up) }; the shoulders twist round (as far as a seat lets them) and the gun arm comes up
    if (st.seatAim) {
      const ry = st.seatAim.yaw / DEG, y = Math.max(-80, Math.min(80, ry)), pitch = st.seatAim.pitch || 0, over = Math.max(-40, Math.min(40, ry - y));
      armsUp(P, 'R', -88 - pitch, 0, 8, -4); set(P, 'handR', 0, 0, 0);
      add(P, 'spine', -2, y * 0.4); add(P, 'chest', 0, y * 0.35); set(P, 'head', -pitch * 0.4, y * 0.25 - 4);
      if (over) add(P, 'upper_armR', 0, over * 0.8); // (past the twist: the arm swings the rest of the way)
      if (!st.drive) armsUp(P, 'L', -30, 6, -60); // a passenger braces on the door; the driver keeps a hand on the wheel
    }
    if (st.pedal) { st.pedal.aim = !!st.seatAim; pedalPose(P, st.pedal); rate = 40; } // riding a bicycle (ebike.js works out the leg angles from the crank)
  } else if (st.sitGround) {
    P.root[1] = -0.72; set(P, 'thighL', -132, 0, 18); set(P, 'thighR', -132, 0, -18); set(P, 'shinL', 128); set(P, 'shinR', 128); set(P, 'footL', 10); set(P, 'footR', 10); set(P, 'spine', 8); // (knees up, feet flat by the seat) armsUp(P, 'L', -30, 15, -40); armsUp(P, 'R', -30, 15, -40);
  } else if (st.lie) {
    P.root[1] = -0.8; set(P, 'hips', -90); armsUp(P, 'L', -160, 20, -10); armsUp(P, 'R', -160, 20, -10); set(P, 'shinL', 5); set(P, 'shinR', 5); set(P, 'head', -10);
  } else if (st.cower) {
    P.root[1] = -0.5; set(P, 'hips', 30); set(P, 'spine', 25); set(P, 'chest', 15); set(P, 'head', 25);
    set(P, 'thighL', -100, 0, 8); set(P, 'thighR', -100, 0, -8); set(P, 'shinL', 125); set(P, 'shinR', 125); set(P, 'footL', -30); set(P, 'footR', -30);
    armsUp(P, 'L', -150, -25, -120); armsUp(P, 'R', -150, -25, -120);
    add(P, 'spine', Math.sin(t * 22) * 1.5); rate = 16;
  } else if (st.beg) {
    P.root[1] = -0.45; set(P, 'thighL', -10, 0, 4); set(P, 'thighR', -10, 0, -4); set(P, 'shinL', 100); set(P, 'shinR', 100); set(P, 'footL', 40); set(P, 'footR', 40);
    set(P, 'spine', 10); armsUp(P, 'L', -60, -18, -95); armsUp(P, 'R', -60, -18, -95);
    add(P, 'upper_armL', Math.sin(t * 6) * 6); add(P, 'upper_armR', Math.sin(t * 6) * 6); set(P, 'head', -8);
  } else if (st.skydive) { // freefall (src/parachute.js): face down, arched, arms and legs spread; dive = head down, arms back
    const d = st.skydive.dive || 0, tn = st.skydive.turn || 0, dv = Math.max(0, d), fl = Math.max(0, -d);
    P.root[1] = 0.1;
    set(P, 'hips', PRONE - 8 + 38 * dv - 6 * fl, 0, tn * 14); set(P, 'spine', -14 + 8 * dv); set(P, 'chest', -6); set(P, 'head', -40 + 15 * dv); set(P, 'neck', -10);
    armsUp(P, 'L', -95 + 70 * dv - 25 * fl, 0, 75 - 55 * dv + tn * 15, -70 + 50 * dv); armsUp(P, 'R', -95 + 70 * dv - 25 * fl, 0, 75 - 55 * dv - tn * 15, -70 + 50 * dv);
    const fl1 = Math.sin(t * 9) * 2; // flapping in the wind
    set(P, 'thighL', 8 - 8 * dv, 0, 18 - 10 * dv + fl1); set(P, 'thighR', 8 - 8 * dv, 0, -18 + 10 * dv - fl1); set(P, 'shinL', 55 - 40 * dv); set(P, 'shinR', 55 - 40 * dv); set(P, 'footL', 30); set(P, 'footR', 30);
    rate = 10;
  } else if (st.chute) { // hanging under a canopy: hands up on the toggles; pull one to turn, both down to brake, legs forward to flare
    const k = st.chute.k ?? 1, tn = st.chute.turn || 0, b = st.chute.brake || 0;
    const hand = (side, pullAmt) => armsUp(P, side, -165 + 105 * pullAmt, 0, 12 + 10 * pullAmt, -25 - 40 * pullAmt);
    hand('L', Math.min(1, b + Math.max(0, -tn) * 0.8)); hand('R', Math.min(1, b + Math.max(0, tn) * 0.8));
    set(P, 'spine', 4 * k); set(P, 'head', -6 - 10 * b);
    set(P, 'thighL', -12 - 45 * b, 0, 6); set(P, 'thighR', -6 - 45 * b, 0, -6); set(P, 'shinL', 18 + 10 * Math.sin(t * 1.3)); set(P, 'shinR', 12 + 10 * Math.sin(t * 1.1)); set(P, 'footL', 25); set(P, 'footR', 25);
    rate = k < 1 ? 6 : 10; // the jolt as it opens swings the body upright
  } else if (st.swim) {
    rate = swimPose(P, ch, st.swim === true ? {} : st.swim, t, dt, sp);
  } else if (st.climb !== undefined) {
    // 0..1 up a wall: jump and reach, hang on the ledge, haul the chest over, knee up, stand
    keys(P, st.climb, [
      [0, (Q) => { stand(Q, t, ch); Q.root[1] = -0.12; set(Q, 'thighL', -30); set(Q, 'shinL', 40); set(Q, 'thighR', -20); set(Q, 'shinR', 35); armsUp(Q, 'L', -120, 0, 10, -40); armsUp(Q, 'R', -120, 0, 10, -40); }],
      [0.25, (Q) => { armsUp(Q, 'L', -172, 0, 12, -12); armsUp(Q, 'R', -172, 0, 12, -12); set(Q, 'spine', 4); set(Q, 'head', -18); set(Q, 'thighL', -25); set(Q, 'shinL', 50); set(Q, 'thighR', 5); set(Q, 'shinR', 30); }],
      [0.55, (Q) => { armsUp(Q, 'L', -150, 0, 22, -95); armsUp(Q, 'R', -150, 0, 22, -95); set(Q, 'spine', 25); set(Q, 'head', -10); set(Q, 'thighL', -70); set(Q, 'shinL', 95); set(Q, 'thighR', -15); set(Q, 'shinR', 40); }],
      [0.8, (Q) => { Q.root[1] = -0.3; armsUp(Q, 'L', -70, 0, 25, -60); armsUp(Q, 'R', -70, 0, 25, -60); set(Q, 'spine', 35); set(Q, 'thighL', -100); set(Q, 'shinL', 110); set(Q, 'thighR', -30); set(Q, 'shinR', 60); }],
      [1, (Q) => stand(Q, t, ch)],
    ]);
    rate = 24;
  } else if (st.vault !== undefined) {
    // ANI-02: a speed vault: run in, plant the left hand on the top, the legs swing up and over to the right, land on
    // the far side with a knee giving (the body's arc and travel come from main.js / people/ledge.js)
    keys(P, clamp01(st.vault), [
      [0, (Q) => { stand(Q, t, ch); set(Q, 'thighL', -40); set(Q, 'shinL', 50); set(Q, 'thighR', 15); set(Q, 'shinR', 30); armsUp(Q, 'L', -70, 0, 10, -30); armsUp(Q, 'R', -50, 0, 14, -40); set(Q, 'spine', 14); }],
      [0.3, (Q) => { Q.root[1] = 0.02; set(Q, 'hips', 18, -30, 34); set(Q, 'spine', 24, 18); set(Q, 'head', -14, 20); armsUp(Q, 'L', -40, 0, -6, -6); set(Q, 'handL', 60, 0, 0); armsUp(Q, 'R', -100, 0, 58, -24); set(Q, 'thighL', -84, 0, -26); set(Q, 'shinL', 70); set(Q, 'thighR', -96, 0, -20); set(Q, 'shinR', 40); }],
      [0.6, (Q) => { Q.root[1] = 0; set(Q, 'hips', 10, -22, 26); set(Q, 'spine', 14, 10); armsUp(Q, 'L', -30, 0, 30, -20); armsUp(Q, 'R', -80, 0, 62, -26); set(Q, 'thighL', -52, 0, -6); set(Q, 'shinL', 46); set(Q, 'thighR', -70, 0, -14); set(Q, 'shinR', 36); set(Q, 'footL', 10); set(Q, 'footR', 10); }],
      [0.82, (Q) => { stand(Q, t, ch); Q.root[1] = -0.12; set(Q, 'thighL', -36); set(Q, 'shinL', 52); set(Q, 'thighR', -16); set(Q, 'shinR', 40); set(Q, 'spine', 16); armsUp(Q, 'L', -36, 0, 34, -24); armsUp(Q, 'R', -50, 0, 30, -30); }],
      [1, (Q) => stand(Q, t, ch)],
    ]);
    rate = 26;
  } else {
    // ---- on your feet: idle / walk / run / sprint (or the crouched sneak), then upper-body overlays ----
    const run = clamp01((sp - 2.6) / 2.4), spr = clamp01((sp - 5.6) / 2.2);
    // turning on the spot (the yaw rate from the body's heading) and time in the air
    const yaw = ch.g ? ch.g.rotation.y : 0;
    if (ch.yawPrev !== undefined && dt > 0) { let d = yaw - ch.yawPrev; d = Math.atan2(Math.sin(d), Math.cos(d)); ch.yawRate = (ch.yawRate || 0) + (d / dt - (ch.yawRate || 0)) * Math.min(1, dt * 12); }
    ch.yawPrev = yaw;
    const air0 = airState(ch, st, dt); // (only a real jump or fall: not the odd frame stepping down a stair)
    ch.airPend = air0 ? (ch.airPend || 0) + dt : 0;
    const air = air0 && (air0.vy > 1.5 || ch.airPend > 0.15) ? air0 : null;
    if (air) { ch.airT = (ch.airT || 0) + dt; ch.airVy = air.vy; } else if (ch.airT) { // touchdown: a dip that soaks up the landing
      if (ch.airT > 0.2) ch.land = { t: 0, mag: clamp01(-(ch.airVy || 0) / 9) * 0.8 + 0.25 };
      ch.airT = 0;
    }
    if (air && !st.swim) { if (ch.airT <= dt * 1.5) { ch.airSp = sp; ch.airLead = Math.cos(ch.walk || 0) < 0 ? -1 : 1; } airPose(P, air.vy, ch.airT, t, ch); rate = 20; }
    else if (st.reel) { reelPose(P, st.reel, ch, t, dt); rate = 24; ch.idle = null; }
    else if (st.tie) { tiePose(P, t, ch); rate = 10; ch.idle = null; }
    else if (st.crouch) {
      if (sp > 0.25) ch.walk = (ch.walk || 0) + dt * (2.2 + sp * 1.6);
      crouchPose(P, ch.walk || 0, sp > 0.25 ? sp : 0, ch);
    } else if (sp > 0.25) {
      ch.standT = 0;
      // st.moveRel: which way the feet go relative to where the body faces (aiming: strafing / backpedalling).
      // The hips turn toward the movement (or away from it, walking backwards) and the chest turns back to the aim.
      const mr = st.moveRel || 0, back = Math.abs(mr) > 1.95;
      ch.walk = (ch.walk || 0) + dt * 2 * Math.PI * cadence(sp, run, ch.style) * (back ? -1 : 1); ch.goT = Math.min(1, (ch.goT || 0) + dt * 4); rate = 14 + 26 * ch.goT; // (the legs follow closely once under way, or the feet would slide)
      locomote(P, ch.walk, sp, run, ch, back ? 0 : spr);
      if (mr) {
        let yaw = (back ? mr - Math.PI * Math.sign(mr) : mr) / DEG;
        yaw = Math.max(-62, Math.min(62, yaw));
        add(P, 'hips', 0, yaw); add(P, 'spine', 0, -yaw * 0.55); add(P, 'chest', 0, -yaw * 0.3); add(P, 'head', 0, -yaw * 0.15);
      }
      ch.idle = null;
    } else {
      ch.goT = 0; ch.standT = (ch.standT || 0) + dt; lounge(P, t, ch);
      if (Math.abs(ch.yawRate || 0) > 0.9 && !st.coverPose) { turnStep(P, ch, ch.yawRate, dt); ch.idle = null; }
    }
    if (st.push) { P.root[1] -= 0.1; for (const S of ['L', 'R']) { add(P, 'thigh' + S, -26); add(P, 'shin' + S, 46); add(P, 'foot' + S, -18); add(P, 'upper_arm' + S, sp > 3 ? 0 : 38); } add(P, 'spine', 14); rate = 45; } // the push before a jump
    if (ch.land) { // landing: knees give, the body drops and the arms come out for balance
      const L = ch.land; L.t += dt; const k = L.t / 0.38;
      if (k >= 1) ch.land = null;
      else { const e = (k < 0.25 ? sm(k / 0.25) : 1 - sm((k - 0.25) / 0.75)) * L.mag * (sp > 2 && L.mag < 0.75 ? 0.45 : 1); P.root[1] -= 0.16 * e;
        if (L.mag > 0.75) { const h = (L.mag - 0.75) * 4 * e; P.root[1] -= 0.14 * h; add(P, 'spine', 20 * h); add(P, 'upper_armL', -40 * h, 0, -10 * h); add(P, 'upper_armR', -44 * h, 0, 10 * h); add(P, 'forearmL', 20 * h); add(P, 'forearmR', 20 * h); } /* (a big drop: down into a crouch, hands to the ground) */
        add(P, 'thighL', -34 * e); add(P, 'thighR', -30 * e); add(P, 'shinL', 60 * e); add(P, 'shinR', 56 * e); add(P, 'footL', -22 * e); add(P, 'footR', -22 * e); add(P, 'spine', 18 * e); add(P, 'head', -12 * e); add(P, 'upper_armL', -20 * e, 0, 14 * e); add(P, 'upper_armR', -20 * e, 0, -14 * e); rate = Math.max(rate, 26); }
    }
    moveFeel(P, ch, sp, dt, st);
    if (st.limp) { add(P, 'hips', 0, 0, Math.sin(ch.walk || 0) * 6); P.root[1] -= Math.max(0, Math.sin(ch.walk || 0)) * 0.04; add(P, 'thighR', 10); }
    if (st.cane) { add(P, 'spine', 14); add(P, 'chest', 6); add(P, 'head', -10); armsUp(P, 'R', -25 + Math.sin(ch.walk || 0) * 10, 6, -10); }
    if (st.skate) { P.root[1] -= 0.08; set(P, 'thighL', -10, 0, 12); set(P, 'thighR', 10, 0, -12); set(P, 'shinL', 15); set(P, 'shinR', 15); set(P, 'hips', 0, 70); set(P, 'spine', 5, -50); armsUp(P, 'L', 0, 25, -10); armsUp(P, 'R', 0, 25, -10); }
    const pitch = st.pitch || 0;
    if (st.cover) { P.root[1] -= 0.4; add(P, 'thighL', -70); add(P, 'thighR', -70); add(P, 'shinL', 95); add(P, 'shinR', 95); add(P, 'spine', 15); }
    if (st.coverPose) { coverBody(P, st.coverPose, sp, ch, dt); rate = 20; }
    if (ch.forceHands && !st.melee && !st.punch) { // held up (handsUp): hands high over whatever the legs do
      armsUp(P, 'L', -170, 0, 22, -15); armsUp(P, 'R', -170, 0, 22, -15); set(P, 'handL', 0, 0, 20); set(P, 'handR', 0, 0, -20);
      add(P, 'upper_armL', Math.sin(t * 9) * 2); add(P, 'upper_armR', Math.sin(t * 9.4) * 2); add(P, 'head', 6); ch.idle = null;
    } else if (st.melee || st.punch) { // a combo move (src/combat.js) or an NPC's punches (punch: { i: 0 jab .. 3 uppercut, 4 kick, t: 0..1 })
      const m = st.melee || { n: PUNCH_N[st.punch.i] || 'jab', k: st.punch.t };
      meleePose(P, m.n, clamp01(m.k), sp <= 0.25);
      rate = 42;
    } else if (st.swing > 0) { // two-handed bat swing (or a big punch when unarmed); swing = progress 0..1
      const k = st.swing, s1 = Math.sin(clamp01(k) * Math.PI);
      const bat = st.weapon === 'bat';
      if (bat) {
        const a = -150 + k * 160;
        armsUp(P, 'R', a, 0, 20 - 40 * k); armsUp(P, 'L', a + 15, 0, -30 + 30 * k);
        set(P, 'forearmR', -30); set(P, 'forearmL', -60); set(P, 'spine', 5, -50 + k * 100); set(P, 'chest', 5, -20 + k * 40);
      } else {
        armsUp(P, 'R', -80 * s1 - 10, 0, 15 * s1, -20 - 60 * (1 - s1)); set(P, 'spine', 5, 30 * s1); armsUp(P, 'L', -40, 0, -10, -110);
      }
      rate = 30;
    } else if (st.shove) { const s1 = Math.sin(clamp01(st.shove) * Math.PI); armsUp(P, 'L', -80 * s1, 0, -10, -60 + 50 * s1); armsUp(P, 'R', -80 * s1, 0, -10, -60 + 50 * s1); set(P, 'spine', 10 * s1); rate = 28; }
    else if (st.aim && st.weapon === 'gun') {
      const rifle = st.rifle;
      // (character.js holdLong puts long guns against the shoulder and the hands on them; the head leans to the sights)
      if (rifle) { armsUp(P, 'R', -55 - pitch, 0, -10, -105); armsUp(P, 'L', -80 - pitch, 0, -25, -15); set(P, 'handR', 0, 0, 10); set(P, 'chest', 0, 15); set(P, 'neck', 0, 0, 6); set(P, 'head', 6 - pitch * 0.3, -12, st.wmodel === 'rpg' ? 14 : 8); }
      else { armsUp(P, 'R', -88 - pitch, 0, 8, -4); armsUp(P, 'L', -72 - pitch, 0, -32, -38); set(P, 'chest', 0, 8); set(P, 'head', -pitch * 0.4, -6); }
      set(P, 'spine', P.spine[0] - pitch * 0.3, P.spine[1] + 6);
      // stance by weapon class: a squared-up two-handed pistol grip; long guns bladed (the hips turned off the line, the
      // shoulders brought back square) and leaning into the gun, more for the kick of a shotgun, down to the scope for
      // a sniper rifle, braced under the weight of the RPG. Standing still the feet go wide and staggered, knees soft.
      const cls = STANCE[st.wmodel] || STANCE.pistol;
      add(P, 'spine', cls[0]); add(P, 'chest', cls[1]); add(P, 'head', cls[2]);
      if (sp <= 0.25 && !st.crouch && !st.coverPose && !st.cover && !(ch.airT > 0)) {
        const b = cls[3];
        add(P, 'hips', 0, -b); add(P, 'spine', 0, b * 0.6); add(P, 'chest', 0, b * 0.4);
        set(P, 'thighL', -12, b * 0.4, 7); set(P, 'shinL', 12); set(P, 'footL', -2);
        set(P, 'thighR', 9, b * 0.3, -8); set(P, 'shinR', 14); set(P, 'footR', -10);
        P.root[1] -= cls[4]; P.root[2] -= 0.02;
      }
      // the upper body leads where the camera looks while the feet catch up (st.aimYaw, radians, + = to the left)
      if (st.aimYaw) { const y = Math.max(-50, Math.min(50, st.aimYaw / DEG)); add(P, 'spine', 0, y * 0.45); add(P, 'chest', 0, y * 0.4); add(P, 'head', 0, y * 0.15); }
      if (st.recoil > 0) { // kick: the arms snap up and the shoulders rock back, then settle
        const r = st.recoil * (rifle ? 0.8 : 1);
        add(P, 'upper_armR', -r * 14); add(P, 'upper_armL', -r * 11); add(P, 'forearmR', -r * 10); add(P, 'chest', -r * 5); add(P, 'head', -r * 3); P.root[2] -= r * 0.02;
      }
      // raising the gun builds up over the first 0.15 s (at the full rate at once the hand jumped 30 cm in the first frame);
      // shots go where the camera aims, so this costs no aim, and the arm is 97% up by 0.2 s
      ch.aimT = (ch.aimT || 0) + dt;
      rate = 26 * Math.min(1, 0.2 + 0.8 * ch.aimT / 0.15);
    } else if (st.reload > 0) { reloadPose(P, st.reload, st.wmodel, st.rifle);
    } else if (st.coverPose) { coverArms(P, st.coverPose, st);
    } else if (st.holdFace || st.daze) { faceHold(P, t, ch, st.daze);
    } else if (st.panic && sp > 2) { // running scared: hands up over the head, hunched
      armsUp(P, 'L', -152, -12, -122); armsUp(P, 'R', -152, -12, -122); add(P, 'spine', 12); add(P, 'chest', 6); add(P, 'head', 14);
    } else if (st.browse) { // window shopping: hands clasped behind the back, head turning slowly along the display
      armsUp(P, 'L', 35, -80, -10, -80); armsUp(P, 'R', 35, -80, -10, -80); set(P, 'handL', 0, 0, 20); set(P, 'handR', 0, 0, -20);
      add(P, 'head', 6 + Math.sin(t * 0.7 + ch.seed) * 4, Math.sin(t * 0.45 + ch.seed * 2) * 22); add(P, 'chest', -3);
    } else if (st.handsUp) {
      armsUp(P, 'L', -170, 0, 22, -15); armsUp(P, 'R', -170, 0, 22, -15); set(P, 'handL', 0, 0, 20); set(P, 'handR', 0, 0, -20);
      add(P, 'upper_armL', Math.sin(t * 9) * 2); add(P, 'upper_armR', Math.sin(t * 9.4) * 2);
    } else if (st.reach || st.pull !== undefined) {
      const k = st.pull !== undefined ? Math.sin(Math.min(1, st.pull) * Math.PI) : 0;
      armsUp(P, 'L', -85 + k * 40, 0, -10, -25 - k * 50); armsUp(P, 'R', -85 + k * 40, 0, -10, -25 - k * 50);
      add(P, 'spine', 12 - 30 * k); add(P, 'thighL', -20 * k); add(P, 'shinL', 20 * k); add(P, 'thighR', 15 * k);
    } else if (st.preach) {
      armsUp(P, 'R', -150 + Math.sin(t * 2) * 25, 0, 15, -20); armsUp(P, 'L', -40 + Math.sin(t * 2 + 1) * 30, 0, 15, -60); set(P, 'head', -12);
    } else if (st.sign) {
      armsUp(P, 'L', -150 + Math.sin(t * 3) * 8, 0, -12, -15); armsUp(P, 'R', -150 + Math.sin(t * 3) * 8, 0, -12, -15);
      P.root[1] += Math.abs(Math.sin(t * 3)) * 0.03;
    } else if (st.dance) {
      const b = t * 7; P.root[1] -= 0.06 + Math.abs(Math.sin(b)) * 0.06; set(P, 'hips', 0, Math.sin(b / 2) * 25, Math.sin(b) * 8);
      armsUp(P, 'L', -60 + Math.sin(b) * 60, 0, 40, -60); armsUp(P, 'R', -60 - Math.sin(b) * 60, 0, 40, -60); add(P, 'thighL', -20 * Math.max(0, Math.sin(b))); add(P, 'shinL', 30 * Math.max(0, Math.sin(b)));
    } else if (st.sweep) { // pushing a broom
      const k = Math.sin(t * 2.2); armsUp(P, 'R', -35 + k * 15, 0, -15, -40); armsUp(P, 'L', -55 + k * 15, 0, -25, -60); set(P, 'spine', 22, -k * 10); set(P, 'head', -8);
    } else if (st.wash) { // wiping a car in circles
      const a = t * 3.2; armsUp(P, 'R', -70 + Math.sin(a) * 18, 0, 10 + Math.cos(a) * 18, -30); set(P, 'spine', 18, 10); set(P, 'head', 6);
    } else if (st.stretch) { // runner's lunge
      P.root[1] -= 0.25; set(P, 'thighL', -70); set(P, 'shinL', 75); set(P, 'thighR', 40); set(P, 'shinR', 10); set(P, 'footR', 30);
      set(P, 'spine', 12 + Math.sin(t * 1.5) * 4); armsUp(P, 'L', -40, 0, 10, -30); armsUp(P, 'R', -40, 0, 10, -30);
    } else if (st.clap) {
      const c = Math.abs(Math.sin(t * 9)); armsUp(P, 'L', -60, 0, -30 + 20 * c, -70); armsUp(P, 'R', -60, 0, -30 + 20 * c, -70);
    } else if (st.beckon || st.wave) {
      armsUp(P, 'R', -160, 0, 25 + Math.sin(t * 10) * 18, -20);
    } else if (st.point) {
      armsUp(P, 'R', -90, 0, 0, -2); set(P, 'head', 0, -5);
    } else {
      // one-arm overlays (can stack with walking)
      if (st.phone) { const w = sm(clamp01(Math.sin(t * 0.37 + ch.seed * 4) * 3)); armsUp(P, 'L', -30, 6, 16, -142); set(P, 'handL', 0, 0, -22); set(P, 'head', 4 + Math.sin(t * 1.1) * 2, 6 + Math.sin(t * 0.31 + ch.seed) * 10, 9); if (sp <= 0.25) { armsUp(P, 'R', -6 - 20 * w, 50 * w, 7, -14 - 74 * w); add(P, 'spine', 2); } }
      if (st.text || st.film) { if (st.film) { armsUp(P, 'L', -92, 14, 0, -44); armsUp(P, 'R', -92, 14, 0, -44); set(P, 'head', 0); } else { armsUp(P, 'L', -24, 30, 5, -92); armsUp(P, 'R', -24, 30, 5, -92); set(P, 'head', 25, Math.sin(t * 0.4 + ch.seed) * 5); } }
      if (st.smoke) { const k = sm(clamp01(Math.sin(t * 0.9 + ch.seed) * 2 - 1)); armsUp(P, 'R', -30 - 20 * k, 0, -10, -60 - 70 * k); set(P, 'handR', 0, 0, 20); if (k > 0.8) set(P, 'head', -6); }
      if (st.drink) { const k = ch.sipK ?? sm(clamp01(Math.sin(t * 0.7 + ch.seed) * 2 - 1)); armsUp(P, 'L', -30 - 20 * k, 0, -10, -80 - 50 * k); set(P, 'head', -12 * k); }
      if (st.chat) talkArms(P, ch, dt);
      if (st.lean) { add(P, 'hips', 0, 0, 0); P.root[2] -= 0.08; add(P, 'spine', -10); armsUp(P, 'L', 15, 0, -15, -20); armsUp(P, 'R', 15, 0, -15, -20); set(P, 'thighL', -15, 0, -8); set(P, 'shinL', 20); }
      if (st.aim && st.weapon === 'bat') { armsUp(P, 'R', -100, 0, 15, -60); armsUp(P, 'L', -90, 0, -20, -70); set(P, 'spine', 5, -20); }
      if (st.carry) { armsUp(P, 'R', 5, 0, -6, -12); }
      if (st.holdSign) { armsUp(P, 'L', -80, 0, -12, -70); armsUp(P, 'R', -80, 0, -12, -70); }
      // nothing in the hands and nothing to do: now and then an idle gesture
      if (sp <= 0.25 && !st.crouch && !st.aim && !ch.land && !(ch.airT > 0) && Math.abs(ch.yawRate || 0) < 0.6 && !st.look && !st.phone && !st.text && !st.film && !st.smoke && !st.drink && !st.chat && !st.lean && !st.carry && !st.holdSign && !st.cover && !st.coverPose && !st.cane && !st.skate && !st.limp && !st.holdFace && !st.daze && !st.browse && !st.wave && (!st.weapon || st.weapon === 'none') && !st.noIdle) idleGesture(P, ch, t, dt);
      else ch.idle = null;
    }
    if (st.clutch) { armsUp(P, 'L', -40, 0, -35, -110); add(P, 'spine', 18); }
    // look toward something (degrees relative to the body)
    if (st.look) { const lk = Math.max(-70, Math.min(70, st.look / DEG)); add(P, 'head', 0, lk * 0.6); add(P, 'neck', 0, lk * 0.3); }
    if (ch.flinch > 0) { ch.flinch = Math.max(0, ch.flinch - dt * 4); add(P, 'spine', -18 * ch.flinch); add(P, 'head', -25 * ch.flinch); add(P, 'upper_armL', -30 * ch.flinch); add(P, 'upper_armR', -30 * ch.flinch); }
    if (ch.hitT > 0) { // stagger from a hit (direction given by ch.hitX = sideways, ch.hitZ = front/back)
      ch.hitT = Math.max(0, ch.hitT - dt * 3); const k = ch.hitT;
      add(P, 'spine', ch.hitZ * 25 * k, 0, ch.hitX * 20 * k); add(P, 'head', ch.hitZ * 20 * k); P.root[1] -= 0.05 * k;
    }
    if (ch.react) { reactPose(P, ch.react); rate = Math.max(rate, 30); }
  }
  if (ch.react && (ch.react.t += dt) >= ch.react.dur) ch.react = null;
  if (st.flinch) ch.flinch = 1;
  if (st.over && !dead && !st.melee && !(st.swing > 0) && !st.act) { gestPose(P, st.over, st); rate = Math.max(rate, 22); ch.idle = null; } // a small hand job over the rest (people/gest.js)
  // ease toward the target pose
  if (!ch.posed) { copyPose(cur, P); ch.posed = true; } else lerpPose(cur, P, 1 - Math.exp(-dt * rate));
  writePose(ch, cur);
  // a low pose on the ground (crouching, kneeling, sitting on the ground, getting up, low cover, a stomp, a wide aiming
  // stance) never puts a foot, knee, hand or the seat through the floor: the body is lifted by what's under it (the
  // poses' hip drops were tuned by eye and sank feet 5-30 cm into the ground)
  if (!(st.aim && st.weapon === 'gun')) ch.aimT = 0;
  const low = (cur.root[1] < -0.07 && !(sp > 0.25 && !st.crouch)) || st.aim || st.melee; // (not walking or running: their bob dips in and out of it)
  const want = (low || st.stagger) && !dead && !st.swim && !st.drive && !st.sit && !st.skydive && !st.chute && !(ch.airT > 0) && !(st.act && !GROUNDED.has(st.act.n));
  // sitting down, getting into or out of a car seat: the hips drop before the thighs come round, so on the way the feet
  // went 3-8 cm through the floor. Only the feet count here (the seat is meant to be low), and only while the pose is
  // still on its way (a settled seat never needs it, so a driver isn't lifted off a low seat)
  const seating = !want && !dead && !st.swim && !st.pedal && !(ch.airT > 0) && (((st.sit || st.drive) && Math.abs(cur.root[1] - P.root[1]) > 0.01) || (st.act && SEATING.has(st.act.n)));
  groundClamp(ch, dt, want || seating, want ? CONTACT : FEET);
  if (ch.blendFrom?.on) blendIn(ch, dt);
}
// acts that go into, out of or stay in a seat (their feet are checked, not the seat)
const SEATING = new Set(['carInLow', 'carInHigh', 'carOutHigh', 'bikeOn', 'boatIn', 'carIn', 'carOut', 'carShut', 'carTake', 'yanked', 'sit', 'stool']);
// acts done standing or getting up off the ground (the others: in a car seat, on a chair or a stool)
const GROUNDED = new Set(['dodgeL', 'dodgeR', 'dodgeB', 'counter', 'takedown', 'takenDown', 'getUpFront', 'getUpBack', 'fillBag', 'hotwire', 'carHandsUp', 'carReach', 'carTry', 'carSmash', 'door', 'give', 'take', 'eat', 'darts', 'bowl', 'dartThrow', 'cueStand', 'batUp', 'batSwing', 'putt', 'skee', 'hoop', 'axethrow', 'mallet', 'joystick', 'claw']);
// how far each contact point's surface is from its joint (m): the sole under the ankle, the kneecap, the seat, the palm
const CONTACT = [['footL', 0.085], ['footR', 0.085], ['shinL', 0.06], ['shinR', 0.06], ['hips', 0.1], ['handL', 0.03], ['handR', 0.03]];
const FEET = CONTACT.slice(0, 2);
const gv = new THREE.Vector3(), gs = new THREE.Vector3();
// The lift goes up at once (nothing shows through the floor) and back down over a few frames (no drop when the pose
// stops needing it).
function groundClamp(ch, dt, want, pts = CONTACT) {
  const g = ch.g; if (!g) return;
  let need = 0;
  if (want) {
    g.updateMatrixWorld(true);
    let low = Infinity;
    for (const [n, r] of pts) { ch.bones[n].getWorldPosition(gv); low = Math.min(low, gv.y - r * (ch.rig?.scale.y || 1)); }
    need = Math.max(0, g.getWorldPosition(gs).y - low);
  }
  const L = ch.gLift || 0;
  ch.gLift = need >= L ? need : L + (need - L) * (1 - Math.exp(-dt * 10));
  if (ch.gLift < 0.0005) { ch.gLift = 0; return; }
  const h = ch.bones.hips; h.parent.getWorldScale(gs);
  h.position.y += ch.gLift / (gs.y || 1);
}
// make the pose snap (after a teleport, ragdoll release, etc.)
export const legInfo = () => LEG;
export function snapPose(ch) { ch.posed = false; }
