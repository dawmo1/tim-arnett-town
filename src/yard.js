// Back-yard swings and trampolines you can use (Dain, 2026-12-22). E beside one gets you on; E again gets you off.
//   Swing: W / S (or just W) pumps, S brakes, Space jumps off with the speed you have.
//   Trampoline: Space as you land bounces higher, F flips, the arrow keys / WASD move you about inside the net.
// The seat moves by hiding the yard's own instance (stream.js skips a prop marked `used`) and drawing the same model here,
// cut into its frame and two swings. Other players see you move and sit through your ordinary position and pose.
import * as THREE from 'three';
import * as W from './world.js';
import { propLook, refreshProps } from './city/stream.js';
import * as anim from './anim.js';

const PIVOT = 2.24, LEN = 1.78, SEAT = 0.455, MAT = 0.9, RIM = 1.45, G = 9.8;
let C = null, on = null; // on: { kind, ref, ... }
export function initYard(c) { C = c; } // { scene, me, animate(ch, dt, st), sound(kind, x, z), feed(msg) }
export const active = () => !!on;

function near(kind, r) {
  let best = null, bd = r; const me = C.me;
  for (const b of W.builtTiles.values()) { if (!b.t || Math.abs(b.t.ox + 100 - me.x) > 112 || Math.abs(b.t.oz + 100 - me.z) > 112) continue;
    for (const j of b.junk || []) if (j.kind === kind && !j.broken) { const d = Math.hypot(j.x - me.x, j.z - me.z); if (d < bd && Math.abs(j.y - me.y) < 1.6) { bd = d; best = j; } } }
  return best;
}
let lookT = 0, spot = null;
export function hint() {
  if (on && (C.me.veh || C.me.dead)) leave();
  if (!C || on) return on ? (on.kind === 'swing' ? 'Press <kbd>E</kbd> to get off the swing' : 'Press <kbd>E</kbd> to get off the trampoline') : '';
  const now = performance.now(); if (now > lookT) { lookT = now + 250; const s = near('swing', 2.3), t = near('tramp', 2.9); spot = s || t; }
  return spot && !C.me.veh && !C.me.swim ? (spot.kind === 'swing' ? 'Press <kbd>E</kbd> to swing' : 'Press <kbd>E</kbd> to bounce on the trampoline') : '';
}

// the swing set's model cut into frame, left and right swing (triangles by where their middle is)
let cut = null;
function swingParts() {
  if (cut) return cut; const L = propLook('swing'); if (!L.geo) return null;
  const g = L.geo.index ? L.geo.toNonIndexed() : L.geo, P = g.attributes.position, n = P.count / 3, lists = [[], [], []];
  for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += P.getX(i * 3 + k) / 3; y += P.getY(i * 3 + k) / 3; z += P.getZ(i * 3 + k) / 3; } const s = Math.abs(Math.abs(x) - 0.7) < 0.3 && Math.abs(z) < 0.12 && y < 2.215 && y > 0.3; lists[s ? (x < 0 ? 1 : 2) : 0].push(i); }
  const parts = lists.map((l, w) => { const o = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) { const S = a.itemSize, arr = new a.array.constructor(l.length * 3 * S), src = a.isInterleavedBufferAttribute ? null : a.array; l.forEach((t, i) => { for (let k = 0; k < 3; k++) for (let c = 0; c < S; c++) arr[(i * 3 + k) * S + c] = src ? src[(t * 3 + k) * S + c] : a.data.array[(t * 3 + k) * a.data.stride + a.offset + c]; }); o.setAttribute(name, new THREE.BufferAttribute(arr, S, a.normalized)); } if (w) o.translate(0, -PIVOT, 0); return o; });
  return (cut = { parts, mat: L.mat });
}

export function use() {
  const me = C.me; if (on) { leave(); return true; }
  if (me.veh || me.swim || me.dead) return false; const s = near('swing', 2.3) || near('tramp', 2.9); if (!s) return false;
  if (s.kind === 'swing') {
    const K = swingParts(); if (!K) return false;
    const lx = (me.x - s.x) * Math.cos(s.h) - (me.z - s.z) * Math.sin(s.h), side = lx < 0 ? 0 : 1, g = new THREE.Group(), seats = [];
    g.position.set(s.x, s.y, s.z); g.rotation.y = s.h; K.parts.forEach((p, i) => { const m = new THREE.Mesh(p, K.mat); m.castShadow = m.receiveShadow = true; if (i) { m.position.y = PIVOT; seats.push(m); } g.add(m); });
    C.scene.add(g); s.used = true; refreshProps(); const front = (me.x - s.x) * Math.sin(s.h) + (me.z - s.z) * Math.cos(s.h) >= 0 ? 1 : -1; // (face the side you came from)
    on = { kind: 'swing', ref: s, g, seat: seats[side], x: side ? 0.7 : -0.7, dir: front, a: 0.08, w: 0, t: 0, sp: 0 }; anim.pose('swingSit', 0.3);
  } else on = { kind: 'tramp', ref: s, vy: 3.2, y: s.y + MAT, flip: 0, lx: 0, lz: 0, press: 9, t: 0 };
  me.crouch = false; me.gx = me.gz = 0; me.pushT = 0; me.jumpBuf = 0; return true;
}
// off: put down beside it, or thrown forward by the swing's speed
export function leave(fling = false) {
  if (!on) return; const o = on, me = C.me, s = o.ref; on = null; me.ch.g.rotation.order = 'XYZ';
  if (o.kind === 'swing') {
    C.scene.remove(o.g); s.used = false; refreshProps(); anim.stop('swingSit'); const v = o.w * LEN;
    if (fling && Math.abs(v) > 1) { me.vy = Math.max(1.5, Math.abs(v * Math.sin(o.a)) + 2.2); const f = v * Math.cos(o.a); me.gx = Math.sin(me.h) * f; me.gz = Math.cos(me.h) * f; me.grounded = false; me.jumped = true; me.y += 0.1; me.fallTop = me.y; me.spaceWas = true; }
    else { me.x += Math.sin(me.h) * 0.75; me.z += Math.cos(me.h) * 0.75; me.y = s.y; me.vy = 0; }
  } else { let dx = me.x - s.x, dz = me.z - s.z; const d = Math.hypot(dx, dz); if (d < 0.2) { dx = Math.sin(me.h); dz = Math.cos(me.h); } const k = 2.35 / Math.max(0.2, Math.hypot(dx, dz)); me.x = s.x + dx * k; me.z = s.z + dz * k; me.y = Math.max(me.y, s.y + 0.5); me.vy = 1; me.grounded = false; me.fallTop = me.y; me.spaceWas = true; }
}
// your turn on foot while you're on one; false = not on one
export function update(dt, keys, fwd, side, camYaw) {
  if (!on) return false; const me = C.me, o = on, s = o.ref, sp = keys.has('Space'), hop = sp && !o.sp0; o.t += dt;
  if (me.dead || me.veh || me.rag || me.ch.rag || me.swim || s.broken || Math.hypot(me.x - s.x, me.z - s.z) > 6) { leave(); return false; }
  o.sp0 = o.sp0 === undefined ? true : sp; if (o.t < 0.2) o.sp0 = true;
  if (o.kind === 'swing') {
    // a pendulum: pumping pushes the way you're already going, up to about 65 degrees
    const E = 0.5 * o.w * o.w * LEN * LEN + G * LEN * (1 - Math.cos(o.a)), top = G * LEN * (1 - Math.cos(1.13)); let acc = -(G / LEN) * Math.sin(o.a) - o.w * 0.09;
    if (fwd > 0 && E < top) acc += (Math.abs(o.w) < 0.05 && Math.abs(o.a) < 0.1 ? 1 : Math.sign(o.w)) * 0.95; if (fwd < 0) acc -= o.w * 1.6;
    const w0 = o.w; o.w += acc * dt; o.a += o.w * dt; if (w0 * o.w < 0 && Math.abs(o.a) > 0.35) C.sound('creak', s.x, s.z);
    o.seat.rotation.x = -o.a * o.dir; // (a + = towards where you face)
    const r = PIVOT - SEAT, f = Math.sin(o.a) * r * o.dir, up = PIVOT - Math.cos(o.a) * r - SEAT, c = Math.cos(s.h), n = Math.sin(s.h);
    me.h = s.h + (o.dir > 0 ? 0 : Math.PI); me.x = s.x + o.x * c + f * n; me.z = s.z - o.x * n + f * c; me.y = s.y + up; me.vy = 0; me.grounded = true; me.moveSpeed = 0; me.fallTop = me.y; me.netPose = 0; me.netK = 0;
    me.ch.g.visible = true; me.ch.g.rotation.order = 'YXZ'; me.ch.g.rotation.set(-o.a, me.h, 0);
    me.ch.g.position.set(me.x, me.y, me.z); const q = SEAT; me.ch.g.position.x += Math.sin(me.h) * Math.sin(o.a) * q; me.ch.g.position.z += Math.cos(me.h) * Math.sin(o.a) * q; me.ch.g.position.y += q * (1 - Math.cos(o.a)); // (turn about the seat, not the feet)
    { const bk = 0.15, cb = Math.cos(o.a) * bk; me.ch.g.position.x -= Math.sin(me.h) * cb; me.ch.g.position.z -= Math.cos(me.h) * cb; me.ch.g.position.y -= Math.sin(o.a) * bk; } // (back so the seat is under you: the legs start in front of the hips)
    anim.pose('swingSit', Math.max(0, Math.min(1, 0.35 + o.w * 0.4 + o.a * 0.25)));
    if (hop) { leave(true); return true; } C.animate(dt); return true;
  }
  // the trampoline: the mat throws you back up a little lower each time, higher if Space goes down as you land
  const floor = s.y + MAT; if (hop) o.press = 0; o.press += dt; o.vy -= 17 * dt; o.y += o.vy * dt;
  if (o.y < floor && o.vy < 0) { // into the mat: it gives, then lets go
    const dip = floor - o.y, most = Math.min(0.34, 0.04 + Math.abs(o.vy) * 0.035);
    if (dip >= most) { const hit = -o.vy + 17 * 0.02, boost = o.press < 0.28 || sp; o.vy = boost ? Math.min(11.2, Math.max(5.4, hit * 1.05 + 1.5)) : Math.max(2.1, hit * 0.8); o.press = 9; o.y = floor - most; C.sound('boing', s.x, s.z, o.vy); if (o.flip) { o.flip = 0; } }
  }
  if (keys.has('KeyF') && !o.f0 && !o.flip && o.vy > 3 && o.y > floor) { o.flip = 0.001; o.flipT = Math.max(0.55, (2 * o.vy) / 17 * 0.86); o.back = fwd < 0; } o.f0 = keys.has('KeyF');
  if (o.flip) { o.flip = Math.min(1, o.flip + dt / o.flipT); if (o.flip >= 1) o.flip = 0; }
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw); let mx = Math.sin(camYaw) * fwd + rx * side, mz = Math.cos(camYaw) * fwd + rz * side; const ml = Math.hypot(mx, mz); if (ml) { mx /= ml; mz /= ml; const d = Math.atan2(mx, mz) - me.h; if (!o.flip) me.h += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 6); }
  o.lx += mx * 1.9 * dt; o.lz += mz * 1.9 * dt; { const d = Math.hypot(o.lx, o.lz); if (d > RIM) { o.lx *= RIM / d; o.lz *= RIM / d; } }
  me.x = s.x + o.lx; me.z = s.z + o.lz; me.y = o.y; me.vy = o.vy; me.grounded = o.y <= floor; me.moveSpeed = 0; me.fallTop = me.y; me.netPose = 0; me.netK = 0;
  const g = me.ch.g, fl = o.flip * Math.PI * 2 * (o.back ? -1 : 1); g.visible = true; g.rotation.order = 'YXZ'; g.rotation.set(fl, me.h, 0); // (turn about the belly)
  const q = 0.95; g.position.set(me.x - Math.sin(me.h) * Math.sin(fl) * q, me.y + q * (1 - Math.cos(fl)), me.z - Math.cos(me.h) * Math.sin(fl) * q);
  C.animate(dt, me.grounded ? null : me.vy); return true;
}
