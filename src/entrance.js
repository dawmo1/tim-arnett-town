// Walking into places (Dain, 2026-12-22: "animate scenes of people walking into places like the casinos", "for entering all
// places like the arcades too"): casinos, arcades, lanes, halls in full, small shops a push on the door and one camera
// move. The first time each session you're seen from outside walking up to the doors, then a cut inside: you come in and the camera swings round
// over the floor to its usual place behind you. After that only a short walk under the fade. Any key or click skips it;
// it runs on the clock, not on frames, and gives up by itself (CAP), so nothing here can hold you.
//   walkIn(st, go, me) / walkOut(st, go, me): go() is the caller's own swap of rooms (main.js enterRoom / leaveRoom)
//   tick(me, room): also the places you walk into by yourself (shops on the street, The Lucky Arnett, the terminal): only
//   the camera move, once a session. Rooms under the street all go through walkIn: a new kind of place needs nothing here.
import * as W from './world.js';
import { letterbox } from './cutscene.js';

let X = null, C = null; const seen = new Set();
const FADE = 0.35, CAP = 7;
export function initEntrance(c) { X = c; } // { fade(on), lock(), quiet() (nothing going on: wanted, a fight, a job...), pose(x, y, z, h, speed, dt), place(h), dead(), headroom() }
export const active = () => !!C;
const now = () => performance.now() / 1000, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), mix = (a, b, k) => a + (b - a) * k;
const key = (st) => st.pid || st.name || 'x';
const BIG = (st, R) => st?.big || st?.kind === 'casino' || (R && R.w * R.d > 260); // the full scene
function begin(c) { C = { t0: now(), pt: now(), ...c }; X.lock(); if (C.full) letterbox(true); }
function to(ph) { C.ph = ph; C.pt = now(); }

export function walkIn(st, go, me) {
  if (C || !X || me.veh || me.swim || me.ch.rag || !X.quiet()) return false;
  const casino = BIG(st), full = !seen.has(key(st)); seen.add(key(st));
  const o = st.face + Math.PI, ox = Math.sin(o), oz = Math.cos(o); // out into the street from the door
  let ax = me.x, az = me.z; const d = (ax - st.x) * ox + (az - st.z) * oz;
  if (full && d < 1.2) { ax = st.x + ox * 1.8; az = st.z + oz * 1.8; } // (seen from the street: a step or two to walk)
  begin({ kind: 'in', me, go, full, casino, ph: 'out', T: full ? (casino ? 1.6 : 0.85) : FADE, a: [ax, az], b: full ? [st.x - ox * 0.4, st.z - oz * 0.4] : [me.x - ox * 0.35, me.z - oz * 0.35], y: me.y, h: st.face });
  if (full) C.cam = street(st.x, st.z, me.y, ox, oz, casino ? 9 : 6); else X.fade(true);
  return true;
}
// a camera out front, to one side, with nothing in the way
function street(x, z, y, ox, oz, far) {
  let best = null;
  for (const s of [0.45, -0.45, 0.9, -0.9, 0.1]) {
    const cs = Math.cos(s), sn = Math.sin(s), dx = ox * cs + oz * sn, dz = oz * cs - ox * sn, r = Math.min(far, W.rayBuildings(x + ox * 0.6, y + 1.8, z + oz * 0.6, dx, 0.05, dz, far + 0.5) - 0.4);
    if (!best || r > best.r + 0.8) best = { r, dx, dz };
  }
  if (best.r < 2) return null;
  const px = x + ox * 0.6 + best.dx * best.r, pz = z + oz * 0.6 + best.dz * best.r; return { x: px, y: Math.max(y + 1.5, W.groundHeight(px, pz) + 1.3), z: pz };
}
function inside() { // the other side of the doors: you're on the room's own spot now
  const c = C, me = c.me; if (!C) return;
  const h = me.h, fx = Math.sin(h), fz = Math.cos(h), k = c.full ? 1.15 : 0.9; c.h = h; c.y = me.y; c.b = [me.x, me.z]; c.a = [me.x - fx * k, me.z - fz * k]; c.T = c.full ? (c.casino ? 2.1 : 0.8) : 0.55; c.cam = null; c.sweep = c.full; to('in');
}
// not into a counter or a shelf on the way in
function free(c) { const dx = c.b[0] - c.a[0], dz = c.b[1] - c.a[1], l = Math.hypot(dx, dz); if (l < 0.05) return; const d = Math.max(0, Math.min(l, W.rayBuildings(c.a[0], c.y + 0.7, c.a[1], dx / l, 0, dz / l, l + 0.6) - 0.45)); c.b = [c.a[0] + (dx / l) * d, c.a[1] + (dz / l) * d]; }
function hall(R, me) {
  const k = key(R.store || R); if (C || !X || R.own || R.storey || R.story || seen.has(k) || me.veh || me.ch.rag || me.weapon || !X.quiet()) return;
  seen.add(k); const big = BIG(R, R), h = me.h, fx = Math.sin(h), fz = Math.cos(h);
  begin({ kind: 'in', me, go: null, full: true, casino: big, ph: 'in', T: big ? 2.1 : 1.0, a: [me.x, me.z], b: [me.x + fx * 1.1, me.z + fz * 1.1], y: Math.max(me.y, R.y), h, sweep: true }); free(C);
}
export function walkOut(st, go, me) {
  if (C || !X || me.ch.rag || !X.quiet()) return false;
  begin({ kind: 'out', me, go, full: false, ph: 'black', T: FADE, a: [me.x, me.z], b: [me.x, me.z], y: me.y, h: me.h, casino: BIG(st) }); X.fade(true); return true;
}
function swap() { const c = C; if (c.did) return true; c.did = true; try { c.go(); } catch (e) { finish(); throw e; } if (X.dead()) { finish(); return false; } return true; }
function finish() { const c = C; C = null; if (!c) return; letterbox(false); X.fade(false); }
function land() { const c = C; if (c.go && !swap()) return; if (c.ph === 'out' || c.ph === 'black') { finish(); return; } if (!X.dead()) X.place(c.b[0], c.y, c.b[1], c.h); finish(); }
export function skip() { if (C) land(); }

// moves you; true while it has the body (main.js updatePlayer)
export function walk(dt) {
  const c = C; if (!c) return false;
  if (X.dead() || c.me.veh || c.me.ch.rag) { if (!c.did && c.go && !X.dead()) swap(); finish(); return false; }
  if (now() - c.t0 > CAP) { land(); return false; }
  const t = now() - c.pt, k = Math.min(1, t / c.T);
  if (c.ph === 'out' && c.full && !c.dark && t > c.T - FADE) { c.dark = true; X.fade(true); }
  if (k >= 1) {
    if (c.ph === 'out') { if (!swap()) return false; X.fade(false); inside(); return walk(dt); }
    if (c.ph === 'black') {
      if (!swap()) return false; X.fade(false); const m = c.me, fx = Math.sin(m.h), fz = Math.cos(m.h);
      c.h = m.h; c.y = m.y; c.b = [m.x, m.z]; c.a = [m.x - fx * 1.1, m.z - fz * 1.1]; c.T = c.casino ? 1.0 : 0.55; c.cam = c.casino ? street(m.x, m.z, m.y, fx, fz, 6) : null; to('in'); return walk(dt);
    }
    land(); return false;
  }
  const x = mix(c.a[0], c.b[0], k), z = mix(c.a[1], c.b[1], k), l = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
  X.pose(x, c.y, z, l > 0.05 ? Math.atan2(c.b[0] - c.a[0], c.b[1] - c.a[1]) : c.h, l / c.T, dt, c.ph === 'out' && c.full && t > c.T - 0.6 ? Math.min(1, (t - c.T + 0.6) / 0.6) : 0); return true;
}
// every frame, whatever else is going on: dead, down or too long = let go
let was = null, lx = 0, lz = 0;
export function tick(me, room) {
  if (room !== was) { was = room; if (room && !room.under && Math.hypot(me.x - lx, me.z - lz) < 1.5) hall(room, me); } lx = me.x; lz = me.z; // (walked in, not put there)
  if (C && (X.dead() || C.me.veh || C.me.ch.rag || now() - C.t0 > CAP)) walk(0);
}
// true: the camera is ours this frame (hub/camera.js)
export function cam(camera) {
  const c = C; if (!c) return false; const me = c.me;
  if (c.cam) { const q = ease((now() - c.pt) / c.T); camera.position.set(c.cam.x, c.cam.y + q * 0.25, c.cam.z); camera.lookAt(mix(c.cam.x, me.x, 0.999), c.y + 1.55, me.z); fov(camera, 52 - q * 5); return true; }
  if (!c.sweep || c.ph !== 'in') return false;
  // from ahead and above, round over the floor, to behind the shoulder
  const k = ease((now() - c.pt) / c.T), fx = Math.sin(c.h), fz = Math.cos(c.h), sx = Math.cos(c.h), sz = -Math.sin(c.h), a = mix(0.5, Math.PI * 0.94, k), r = mix(3.6, 2.0, k), top = Math.min(2.9, X.headroom() - 0.35);
  let ux = Math.sin(a) * r, uf = Math.cos(a) * r; // (sideways, forward)
  const px = me.x, pz = me.z, dx = (sx * ux + fx * uf) / r, dz = (sz * ux + fz * uf) / r, q = Math.max(0.7, Math.min(r, W.rayBuildings(px, c.y + 1.7, pz, dx, 0, dz, r + 0.4) - 0.25)); ux *= q / r; uf *= q / r;
  camera.position.set(px + sx * ux + fx * uf, c.y + mix(top, 1.95, k), pz + sz * ux + fz * uf);
  const g = ease(k * 1.5 - 0.15); camera.lookAt(px + fx * 7 * g, c.y + mix(1.25, 1.35, g), pz + fz * 7 * g); fov(camera, 62); return true;
}
function fov(camera, f) { if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); } }
if (typeof addEventListener === 'function') for (const t of ['keydown', 'mousedown']) addEventListener(t, (e) => { if (!C || e.repeat || now() - C.t0 < 0.25) return; if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); skip(); }, { capture: true });
