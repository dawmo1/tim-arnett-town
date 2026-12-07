// Skydiving and parachutes, GTA V-style.
//  - getting out of a plane, the jet or a helicopter high up: freefall (face-down, arms and legs spread); A / D turn,
//    W dives head-down (faster, further), S flattens out (slower); the speed builds to about 50 m/s
//  - Space or left click pulls the chute (only from MIN_PULL up); it snaps open in about a second
//  - under the canopy: about 5 m/s down, A / D turn (banking), W speeds up, S brakes (flare: hold it to land soft)
//  - landing: soft under an open canopy (the canopy collapses and goes), hard in freefall (hurts, kills from high up);
//    water works too (swim.js takes over); flying into a wall collapses the canopy
// Every aircraft gives you a parachute (me.hasChute) until you pull it. main.js runs step() each frame while me.sky;
// other players see the pose and the canopy through pose bits in the player state (s[17]: 32 freefall, 64 canopy,
// s[18] bank in degrees, s[19] canopy open 0..1 / 1 + brake), see remote() below.
import * as THREE from 'three';
import * as W from './world.js';
import { standHeight } from './modelfloors.js';

export const MIN_EXIT = 18; // m above the ground: lower than this, bailing out is the old tumble
export const MIN_PULL = 10; // the chute can't be pulled lower than this
const G = 20; // the game's gravity
const OPEN_T = 1.0; // s for the canopy to open
const SHOULDER = 1.45, HC = 4.3; // risers at the shoulders; canopy this far above them
const PIVOT = SHOULDER + HC; // a banking jumper swings under the canopy, not around their feet

// ---------- the canopy: a ram-air wing of colourful cells (one mesh) and its lines (one line set) ----------
const canopyMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
const lineMat = new THREE.LineBasicMaterial({ color: 0x202020 });
const PALETTES = [
  [0xe8312a, 0xf5f5f0, 0xe8312a, 0x1f4fb8, 0xf5f5f0, 0x1f4fb8, 0xe8312a, 0xf5f5f0, 0xe8312a], // red white blue
  [0xffc21a, 0x111111, 0xffc21a, 0x111111, 0xffc21a, 0x111111, 0xffc21a, 0x111111, 0xffc21a], // yellow black
  [0x7b2cbf, 0xff5fa2, 0xff9f1c, 0x2ec4b6, 0xf5f5f0, 0x2ec4b6, 0xff9f1c, 0xff5fa2, 0x7b2cbf], // rainbow
  [0x2a9d3f, 0xf5f5f0, 0x2a9d3f, 0xf5f5f0, 0xe8312a, 0xf5f5f0, 0x2a9d3f, 0xf5f5f0, 0x2a9d3f], // green white red
];
const CELLS = 9, SPAN = 7.4, CHORD = 2.7, THICK = 0.34, ARC_R = 7.2;
const geos = new Map();
let lineGeo = null;
function cellFrame(i) { // centre and "up" of cell i on the arched wing (tips lower: anhedral)
  const ang = SPAN / ARC_R, a = -ang / 2 + (i + 0.5) * ang / CELLS;
  return { a, x: Math.sin(a) * ARC_R, y: HC + (Math.cos(a) - 1) * ARC_R, ux: Math.sin(a), uy: Math.cos(a) };
}
function canopyGeo(pal) {
  if (geos.has(pal)) return geos.get(pal);
  const P = PALETTES[pal % PALETTES.length], pos = [], nrm = [], col = [], c = new THREE.Color(), m = new THREE.Matrix4();
  for (let i = 0; i < CELLS; i++) {
    const g = new THREE.BoxGeometry(SPAN / CELLS * 1.06, THICK, CHORD).toNonIndexed(), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { // a wing section: thick at the nose (+z), thin at the tail
      const z = p.getZ(j), t = (z / CHORD + 0.5); p.setY(j, p.getY(j) * (0.3 + 0.7 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5)) + (t - 0.5) * 0.25);
    }
    g.computeVertexNormals();
    const f = cellFrame(i);
    m.makeRotationZ(-f.a).setPosition(f.x, f.y, 0);
    g.applyMatrix4(m);
    const gp = g.attributes.position, gn = g.attributes.normal;
    c.setHex(P[i % P.length]);
    for (let j = 0; j < gp.count; j++) {
      pos.push(gp.getX(j), gp.getY(j), gp.getZ(j)); nrm.push(gn.getX(j), gn.getY(j), gn.getZ(j));
      const under = gn.getX(j) * f.ux + gn.getY(j) * f.uy < -0.5 ? 0.72 : 1; // the underside a shade darker
      col.push(c.r * under, c.g * under, c.b * under);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  geos.set(pal, geo);
  return geo;
}
function linesGeo() {
  if (lineGeo) return lineGeo;
  const v = [];
  for (let i = 0; i < CELLS; i += 2) {
    const f = cellFrame(i), bx = f.x - f.ux * THICK * 0.4, by = f.y - f.uy * THICK * 0.4, rx = f.x < -0.1 ? -0.2 : f.x > 0.1 ? 0.2 : 0;
    for (const z of [CHORD * 0.38, 0, -CHORD * 0.3]) v.push(bx, by, z, rx, 0, 0.05);
  }
  // brake lines from the tail tips down to the hands
  for (const i of [0, CELLS - 1]) { const f = cellFrame(i); v.push(f.x, f.y, -CHORD * 0.45, f.x < 0 ? -0.3 : 0.3, 0.6, -0.05); }
  lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  lineGeo.computeBoundingSphere();
  return lineGeo;
}
// a canopy (with its lines) to hang over a jumper; pal: colour scheme (anyone's canopy looks the same on every screen)
let scene = null;
export function initChute(sc) { scene = sc; }
function makeRig(pal) {
  const rig = new THREE.Group(), inner = new THREE.Group();
  inner.position.y = SHOULDER;
  const mesh = new THREE.Mesh(canopyGeo(pal), canopyMat), lines = new THREE.LineSegments(linesGeo(), lineMat);
  inner.add(mesh, lines); rig.add(inner);
  rig.userData = { inner, lines };
  scene?.add(rig);
  return rig;
}
export const paletteOf = (id) => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) % PALETTES.length; };
// for main.js prewarmShaders: one of each so the first canopy doesn't stutter
export function warmObjects() { return [new THREE.Mesh(canopyGeo(0), canopyMat), new THREE.LineSegments(linesGeo(), lineMat)]; }

// pose a jumper (and their canopy) at x, y, z facing h, banked (radians) under the canopy; k = how open it is
const E = new THREE.Euler(), OFF = new THREE.Vector3();
export function place(ch, rig, x, y, z, h, bank, k) {
  E.set(0, h, bank);
  OFF.set(0, PIVOT, 0).applyEuler(E);
  ch.g.position.set(x - OFF.x, y + PIVOT - OFF.y, z - OFF.z); ch.g.rotation.copy(E);
  if (!rig) return;
  rig.position.copy(ch.g.position); rig.rotation.copy(E);
  const e = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3), wob = k < 1 ? Math.sin(k * Math.PI * 3) * (1 - k) * 0.12 : 0;
  rig.userData.inner.scale.set(0.12 + 0.88 * e + wob, 0.22 + 0.78 * e, 0.3 + 0.7 * e - wob * 0.5);
}

// after landing: the canopy is let go, drifts down and collapses, then goes
const drops = [];
export function drop(rig, vx = 0, vz = 0) {
  if (!rig) return;
  rig.userData.lines.visible = false;
  drops.push({ rig, vx: vx * 0.5, vz: vz * 0.5, t: 0 });
}
export function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i], r = d.rig, s = r.userData.inner.scale;
    d.t += dt;
    r.position.x += d.vx * dt; r.position.z += d.vz * dt; d.vx *= 1 - dt; d.vz *= 1 - dt;
    const gy = W.isLand(r.position.x, r.position.z, r.position.y) ? W.surfaceHeight(r.position.x, r.position.z, r.position.y + 1) : W.SWIM_Y;
    r.position.y = Math.max(gy - SHOULDER - 0.5, r.position.y - dt * 4);
    r.rotation.x += (0.9 - r.rotation.x) * Math.min(1, dt * 1.5); // folds over
    s.y = Math.max(0.05, s.y - dt * 0.6);
    if (d.t > 2) s.x = s.z = Math.max(0.01, s.x - dt * 0.8);
    if (d.t > 3.4) { scene?.remove(r); drops.splice(i, 1); }
  }
}

// ---------- the jumper ----------
export function heightAbove(x, y, z) {
  const land = W.isLand(x, z, y);
  return y - (land ? W.surfaceHeight(x, z, y) : W.SWIM_Y);
}
export function start(me, vx, vy, vz) {
  me.sky = { mode: 'free', vx, vy, vz, k: 0, dive: 0, turn: 0, brake: 0, bank: 0, rig: null, t: 0 };
}
// pull the chute; false if it can't be (too low, already open)
export function pull(me, pal) {
  const s = me.sky;
  if (!s || s.mode !== 'free' || heightAbove(me.x, me.y, me.z) < MIN_PULL) return false;
  s.mode = 'chute'; s.k = 0; s.rig = makeRig(pal);
  return true;
}
// One frame. i: { fwd, side }. Moves me (x, y, z, h). Returns { land: 'ground' | 'water' | 'wall', impact, gy, mode }
// when it ends, else null. The pose for people/pose.js is in me.sky.pose.
export function step(dt, me, i) {
  const s = me.sky;
  s.t += dt;
  const fwd = i.fwd, side = i.side;
  if (s.mode === 'free') {
    s.dive += (fwd - s.dive) * Math.min(1, dt * 3); s.turn += (side - s.turn) * Math.min(1, dt * 4);
    me.h -= s.turn * 1.5 * dt;
    const term = 50 + 14 * Math.max(0, s.dive) - 8 * Math.max(0, -s.dive), glide = 9 + 13 * Math.max(0, s.dive) - 7 * Math.max(0, -s.dive);
    // gravity against drag (terminal speed term); the plane's speed bleeds off into a glide where you face
    if (s.vy > -term) s.vy = Math.max(-term, s.vy - G * (1 - (s.vy < 0 ? (s.vy / term) ** 2 : 0)) * dt);
    else s.vy += (-term - s.vy) * Math.min(1, dt * 1.2);
    const tx = Math.sin(me.h) * glide, tz = Math.cos(me.h) * glide, k = Math.min(1, dt * 0.7);
    s.vx += (tx - s.vx) * k; s.vz += (tz - s.vz) * k;
    s.bank = 0;
    s.pose = { skydive: { dive: s.dive, turn: s.turn } };
  } else {
    s.k = Math.min(1, s.k + dt / OPEN_T);
    s.turn += (side - s.turn) * Math.min(1, dt * 2.5);
    s.brake += ((fwd < 0 ? 1 : 0) - s.brake) * Math.min(1, dt * 3);
    const fast = fwd > 0 ? 1 : 0;
    me.h -= s.turn * 0.85 * dt * s.k;
    s.bank += (s.turn * 0.38 * s.k - s.bank) * Math.min(1, dt * 3);
    const sink = 5 + 2 * fast + 1.5 * Math.abs(s.turn) - 2.5 * s.brake, speed = 10 + 4 * fast - 7 * s.brake;
    const kk = Math.min(1, dt * (0.6 + 2.6 * s.k * s.k)); // the opening shock: the drag comes on as it fills
    s.vy += (-sink - s.vy) * kk;
    s.vx += (Math.sin(me.h) * speed - s.vx) * kk; s.vz += (Math.cos(me.h) * speed - s.vz) * kk;
    s.pose = { chute: { k: s.k, turn: s.turn, brake: s.brake } };
  }
  const ox = me.x, oz = me.z;
  me.x += s.vx * dt; me.z += s.vz * dt; me.y += s.vy * dt;
  if (W.offMap(me.x, me.z)) { me.x = ox; me.z = oz; s.vx = s.vz = 0; }
  const land = W.isLand(me.x, me.z, me.y), gy = land ? standHeight(me.x, me.z, me.y, W.surfaceHeight(me.x, me.z, me.y)) : W.SWIM_Y; // (a roof, or a model's roof or deck)
  const p = W.pushOutCircle(me.x, me.z, 0.45, me.y);
  if (p.hit && me.y > gy + 1) { me.x = p.x; me.z = p.z; const hs = Math.hypot(s.vx, s.vz); return { land: 'wall', impact: hs, gy, mode: s.mode }; }
  if (me.y <= gy) { me.y = gy; return { land: land ? 'ground' : 'water', impact: -s.vy, gy, mode: s.mode }; }
  return null;
}
// what other players are sent: pose bits (32 freefall, 64 canopy), s[18] = bank / turn in degrees, s[19] = k
export function netFields(me) {
  const s = me.sky;
  if (s.mode === 'free') return [32, Math.round(s.turn * 30), Math.round(s.dive * 10) / 10];
  return [64, Math.round(s.bank * 57.3), s.k < 1 ? Math.floor(s.k * 10) / 10 : 1 + Math.round(s.brake * 10) / 10];
}
// another player in the air: their pose and canopy. r: the remote record (r.rig holds their canopy).
export function remote(r, bits, s18, s19) {
  const DEG = Math.PI / 180;
  if (bits & 64) {
    const k = s19 < 1 ? s19 : 1, brake = s19 > 1 ? s19 - 1 : 0, bank = s18 * DEG;
    if (!r.rig) { r.rig = makeRig(paletteOf(r.uid)); r.rigK = k; }
    r.rigK = Math.max(k, Math.min(1, (r.rigK || 0) + 0.016 / OPEN_T)); // smooth between updates
    return { pose: { chute: { k: r.rigK, turn: bank / 0.38, brake } }, bank, k: r.rigK };
  }
  if (r.rig) { drop(r.rig, r.vx, r.vz); r.rig = null; }
  return { pose: { skydive: { dive: s19 || 0, turn: (s18 || 0) / 30 } }, bank: 0, k: 0 };
}
export function remoteEnd(r) { if (r.rig) { drop(r.rig, r.vx || 0, r.vz || 0); r.rig = null; } }
