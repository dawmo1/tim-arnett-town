// Ragdolls with Rapier physics. A ragdoll is six bodies (torso, head, 2 arms, 2 legs) joined at the
// shoulders, hips and neck. Each body's origin sits on the matching joint of the box character,
// so the character's existing groups can simply follow the bodies.
import * as THREE from 'three';
import { tiles, TILE, tileKey, GROUND_LIFT } from './city/data.js';
import { animate, BONES } from './people/pose.js';

let world = null, ready = false;
const active = [];
const STEP = 1 / 60;
let acc = 0;
const GROUP_WORLD = 0x0001, GROUP_RAG = 0x0002;
const groups = (member, filter) => (member << 16) | filter;

let RAPIER = null; // the 4 MB physics engine downloads once the menu is up (initPhysics), not before the first frame
// Its WebAssembly is a file of its own (tools/split-rapier.mjs): the gzipped copy unpacked here (GitHub Pages may send
// .wasm uncompressed), the plain one if that fails.
async function wasmBytes() {
  const url = new URL('../vendor/rapier.wasm', import.meta.url).href;
  if (typeof DecompressionStream !== 'undefined') {
    try { const r = await fetch(url + '.gz'); if (r.ok) return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
    catch (e) { console.warn('rapier.wasm.gz failed, loading the plain one', e); }
  }
  return (await fetch(url)).arrayBuffer();
}
export async function initPhysics() {
  const [mod, bytes] = await Promise.all([import('../vendor/rapier.js'), wasmBytes()]);
  RAPIER = mod.default;
  globalThis.__rapierWasm = bytes;
  await RAPIER.init();
  delete globalThis.__rapierWasm;
  world = new RAPIER.World({ x: 0, y: -14, z: 0 });
  warmUp();
  ready = true;
}
// the engine itself, once it's in (minigames/pins.js: the bowling pins have a small world of their own)
export const rapier = async () => { for (let i = 0; i < 300 && !ready; i++) await new Promise((r) => setTimeout(r, 100)); return ready ? RAPIER : null; };
// The engine's first steps are slow (its WebAssembly gets compiled and sized as it's first used): the first person to fall
// over froze the game for ~90 ms (~350 ms with the CPU throttled 4x). A throwaway scene of the same kinds of things (ground
// mesh, a box, two jointed bodies with CCD) is stepped a few times here instead, behind the menu.
function warmUp() {
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -5000, 0));
  const v = new Float32Array([-5, 0, -5, 5, 0, -5, -5, 0, 5, 5, 0, 5]), idx = new Uint32Array([0, 2, 3, 0, 3, 1]);
  world.createCollider(RAPIER.ColliderDesc.trimesh(v, idx), ground);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 1).setTranslation(2, 1, 0), ground);
  const mk = (y) => { const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -5000 + y, 0).setCcdEnabled(true)); world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.3, 0.15), b); return b; };
  const a = mk(1.5), b = mk(2.3);
  const j = world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0.4, z: 0 }, { x: 0, y: -0.4, z: 0 }, { x: 1, y: 0, z: 0 }), a, b, true);
  for (let i = 0; i < 12; i++) world.step();
  world.removeImpulseJoint(j, true); world.removeRigidBody(a); world.removeRigidBody(b); world.removeRigidBody(ground);
  world.step();
}

// (The ground mesh sits at the drawn ground, GROUND_LIFT over the raw heights: without it everyone lay sunk into the road.)
// The ground and walls only exist for the 3x3 tiles around the player (that's where people fall over).
const statics = new Map(); // tile key -> rigid body
export function syncPhysics(px, pz) {
  if (!ready) return;
  const cx = Math.floor(px / TILE), cz = Math.floor(pz / TILE), want = new Set();
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const key = tileKey(cx + dx, cz + dz), t = tiles.get(key);
    if (!t || !t.boxes) continue;
    want.add(key);
    if (statics.has(key)) continue;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const v = new Float32Array(26 * 26 * 3), idx = new Uint32Array(25 * 25 * 6);
    for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) { const k = j * 26 + i; v[k * 3] = t.ox + i * 8; v[k * 3 + 1] = t.h[k] / 100 + GROUND_LIFT; v[k * 3 + 2] = t.oz + j * 8; }
    let n = 0;
    for (let j = 0; j < 25; j++) for (let i = 0; i < 25; i++) { const a = j * 26 + i; idx.set([a, a + 26, a + 27, a, a + 27, a + 1], n); n += 6; }
    world.createCollider(RAPIER.ColliderDesc.trimesh(v, idx).setCollisionGroups(groups(GROUP_WORLD, 0xffff)).setFriction(0.9), body);
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const b of t.boxes) {
      q.setFromAxisAngle(up, b.rot);
      const h = (b.walk ?? b.y0 + b.h) - b.y0; // (a pitched roof's wall stops at the eaves: no fence round the roof)
      world.createCollider(RAPIER.ColliderDesc.cuboid(b.hu, h / 2, b.hv).setTranslation(b.cx, b.y0 + h / 2, b.cz).setRotation(q).setCollisionGroups(groups(GROUP_WORLD, 0xffff)).setFriction(0.9), body);
    }
    statics.set(key, body);
  }
  for (const [key, body] of statics) if (!want.has(key)) { world.removeRigidBody(body); statics.delete(key); }
}

// Roofs, landmark floors and decks aren't in this world (only the ground mesh and the walls): each ragdoll gets a small
// slab that follows under its torso at the height of whatever surface is below it (floorFn(x, z, y): main.js, the same
// roofs and model floors people stand on), so someone knocked down on a roof lands on it, and slides off its edge (the
// slab drops to the ground the moment the torso is past it) instead of falling into the building.
let floorFn = null, pushFn = null, groundFn = null;
export function setFloorFn(fn) { floorFn = fn; }
// for the stagger before a fall (main.js): pushFn(x, z, r, y) -> { x, z, hit } (walls: W.pushOutCircle), groundFn(x, z, y)
// -> what the feet stand on there (the ground, a roof, a room's floor, the water)
export function setStaggerFns(push, ground) { pushFn = push; groundFn = ground; }
const PAD = 1.4; // (as far as an arm or a leg reaches: at 0.9 m the hands hung over its edge and fell through the roof)
function placePad(rag) {
  if (!floorFn || !rag.map) return;
  const t = rag.map.body.translation(), f = floorFn(t.x, t.z, t.y);
  let y = isFinite(f) ? f - 0.1 : -9000;
  if (y > t.y - 0.25) y = -9000; // (a floor at or over the torso, a ledge it's sliding past: no slab inside the body, it would fire it off)
  if (!rag.pad) {
    rag.pad = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(t.x, y, t.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(PAD, 0.1, PAD).setCollisionGroups(groups(GROUP_WORLD, 0xffff)).setFriction(0.9), rag.pad);
  } else { // re-centred by a jump, not moved along (a moving kinematic slab is a conveyor belt: it would carry the body off)
    const c = rag.pad.translation();
    if (Math.abs(c.y - y) > 0.01 || Math.hypot(c.x - t.x, c.z - t.z) > 0.45) rag.pad.setTranslation({ x: t.x, y, z: t.z }, true);
  }
}

// Torso, head, two arms, two legs, joined with hinges at the neck, shoulders and hips (the forearms and shins: LOWER).
// All bodies start with the character's own heading (so the hinge frames line up); each remembers
// how its bone sat relative to it, and while the ragdoll runs the torso carries the whole character
// and the head/arms/legs set their bones' rotations.
const LIMITS = { head: [-0.7, 0.5], armL: [-2.9, 0.9], armR: [-2.9, 0.9], legL: [-1.7, 0.45], legR: [-1.7, 0.45] };
// Ten bodies since 2026-12-22: the forearms and shins are bodies of their own, hinged at the elbow and the knee. One stiff
// body from shoulder to hand kept the elbow bent the way it was at the moment of the fall, with the forearm outside its
// shape: hands stood up in the air or were pushed into the road and rattled there.
// part: [bone that is moved, bone where the part ends (for its length/direction), radius]
const LOWER = { foreL: ['armL', 'forearmL', 'handL', 0.05, 1], foreR: ['armR', 'forearmR', 'handR', 0.05, 1], shinL: ['legL', 'shinL', 'footL', 0.06, -1], shinR: ['legR', 'shinR', 'footR', 0.06, -1] };
const PART = { head: ['head', null, 0.12], armL: ['upper_armL', 'forearmL', 0.05], armR: ['upper_armR', 'forearmR', 0.05], legL: ['thighL', 'shinL', 0.07], legR: ['thighR', 'shinR', 0.07] };
const tv = new THREE.Vector3(), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0), tm = new THREE.Matrix4(), ts = new THREE.Vector3();

// Knock a character over. vel = {x,y,z} launch velocity; spin = extra tumble.
// opts: { dead: stays down, getUp: seconds before standing (alive), onUp(pos, heading) }
// How hard a body can be thrown (Dain, 2026-12-18: "people get flung from stuff tweak physics a little bit"). A launch is
// held to LAUNCH_H across and LAUNCH_UP up; once it's flopping, no body goes faster than its launch (at least CAP_MIN)
// or up faster than CAP_UP, so a body pushed into a wall, a kerb or the floor slab can't be shot off by the solver.
const LAUNCH_H = 15, LAUNCH_UP = 6, CAP_MIN = 7, CAP_UP = 6;
function tame(vel) {
  const h = Math.hypot(vel.x, vel.z), k = h > LAUNCH_H ? LAUNCH_H / h : 1;
  return { x: (vel.x || 0) * k, y: Math.min(LAUNCH_UP, vel.y || 0), z: (vel.z || 0) * k };
}
function capBody(b, lim) {
  const v = b.linvel(), h = Math.hypot(v.x, v.z);
  let x = v.x, y = v.y, z = v.z, ch = false;
  if (h > lim) { x *= lim / h; z *= lim / h; ch = true; }
  if (y > CAP_UP) { y = CAP_UP; ch = true; }
  if (ch) b.setLinvel({ x, y, z }, true);
  const w = b.angvel(), wl = Math.hypot(w.x, w.y, w.z);
  if (wl > 14) b.setAngvel({ x: w.x * 14 / wl, y: w.y * 14 / wl, z: w.z * 14 / wl }, true);
}
// ---- Phase 10 (RAG-01..03): a stagger before the fall, joint motors that brace and clutch, cars as solid shapes,
// and a launch other players can rebuild from two numbers ----

// A seeded random (the scatter of each limb's launch, the tumble): the same seed gives the same fall on every screen.
function rng(seed) {
  let a = (seed | 0) || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// The launch as it goes over the network (anim.js codes fall* / fallS* / fallC*): 16 directions, the speed in 0.5 m/s
// steps up to 15 m/s and three heights, packed into the action progress (0.00-0.92). The player's own ragdoll is
// launched with the decoded vector (opts.net), so both screens start the same fall.
export function fallPack(vel) {
  const h = Math.hypot(vel.x, vel.z);
  const dir = ((Math.round(Math.atan2(vel.x, vel.z) / (Math.PI / 8)) % 16) + 16) % 16;
  const mb = Math.min(30, Math.round(h / 0.5)), yb = (vel.y || 0) < 1.2 ? 0 : (vel.y || 0) < 3 ? 1 : 2;
  return { dir, k: (yb * 31 + mb) / 100 };
}
export function fallUnpack(dir, k) {
  const n = Math.max(0, Math.min(92, Math.round(k * 100))), yb = Math.floor(n / 31), mb = n % 31, a = (dir | 0) * Math.PI / 8, h = mb * 0.5;
  return { x: Math.sin(a) * h, y: [0.6, 2, 4.2][yb], z: Math.cos(a) * h };
}
const fallSeed = (dir, k, kind) => 1 + dir * 101 + Math.round(k * 100) + kind * 5003;

// A car that hit someone (carHit(v) just before the knock): for 2.5 s it's a solid convex shape in the physics world, so
// the body is swept off its feet, lands on the bonnet, slides up the windscreen and over the roof or off the side instead
// of passing through the car (ragdolls only met the ground and the walls).
let pendingCar = null;
export function carHit(v) { pendingCar = v && v.T ? { v, at: performance.now() } : null; }
const carBoxes = []; // { v, body, life, lx, ly, lz, lh }
function addCarBox(v) {
  let c = carBoxes.find((b) => b.v === v);
  if (c) { c.life = 2.5; return; }
  const T = v.T, L = T.len / 2, W2 = T.wid / 2, H = T.hgt, tall = H > 1.9;
  const hb = tall ? H * 0.85 : Math.min(1.05, Math.max(0.62, H * 0.6)); // bonnet height (a van or a truck: a flat front)
  const prof = tall ? [[L, 0.3], [L, hb], [L * 0.8, H], [-L, H], [-L, 0.3]]
    : [[L, 0.3], [L, hb * 0.88], [L * 0.4, hb], [L * 0.02, H], [-L * 0.35, H], [-L, hb * 1.02], [-L, 0.3]];
  const pts = new Float32Array(prof.length * 6);
  prof.forEach(([z, y], i) => { pts.set([-W2, y, z, W2, y, z], i * 6); });
  const desc = RAPIER.ColliderDesc.convexHull(pts);
  if (!desc) return;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, v.y ?? 0, v.z).setRotation(yawQ(v.h)));
  world.createCollider(desc.setCollisionGroups(groups(GROUP_WORLD, 0xffff)).setFriction(0.45), body);
  carBoxes.push({ v, body, life: 2.5, lx: v.x, ly: v.y ?? 0, lz: v.z, lh: v.h });
}
const yq = new THREE.Quaternion();
function yawQ(h) { yq.setFromAxisAngle(Y, h || 0); return { x: yq.x, y: yq.y, z: yq.z, w: yq.w }; }
function stepCarBoxes(dt, steps) {
  for (let i = carBoxes.length - 1; i >= 0; i--) {
    const c = carBoxes[i];
    c.life -= dt;
    if (c.life <= 0 || c.v.exploded || !Number.isFinite(c.v.x)) { world.removeRigidBody(c.body); carBoxes.splice(i, 1); continue; }
    c.from = { x: c.lx, y: c.ly, z: c.lz, h: c.lh }; c.n = steps; c.i = 0;
    c.lx = c.v.x; c.ly = c.v.y ?? 0; c.lz = c.v.z; c.lh = c.v.h;
  }
}
function moveCarBoxes() { // each physics step: a share of the way from last frame's spot to this frame's
  for (const c of carBoxes) {
    if (!c.from || c.i >= c.n) continue;
    const f = ++c.i / c.n, F = c.from;
    let dh = c.lh - F.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    c.body.setNextKinematicTranslation({ x: F.x + (c.lx - F.x) * f, y: F.y + (c.ly - F.y) * f, z: F.z + (c.lz - F.z) * f });
    c.body.setNextKinematicRotation(yawQ(F.h + dh * f));
  }
}

// How long someone fights to stay up before they go over (RAG-01): a shove, a punch, a shot that knocks them down
// first sends them stumbling the way it pushed, arms out, for a fraction of a second; a dying shot at walking pace makes
// them crumple. Cars, blasts and long falls go straight to physics.
function autoStagger(vel, opts) {
  if (opts.car || opts.noStagger) return 0;
  const h = Math.hypot(vel.x, vel.z);
  if ((vel.y || 0) > 4.5) return 0;
  if (opts.dead) return h < 4.5 ? 0.42 : 0;
  if (h < 1 || h > 9) return 0;
  return 0.3 + 0.28 * (1 - (h - 1) / 8);
}

// Knock a character over. vel = {x,y,z} launch velocity; spin = extra tumble.
// opts: { dead, getUp (seconds before standing), onUp(pos, heading), stagger (seconds; default: autoStagger),
//   net (the player's own fall: quantised so other screens can rebuild it), seed, car (a vehicle that hit them) }
export function ragdoll(ch, vel, opts = {}) {
  if (!ready || !ch.bones) return null;
  // a car that was just named as the cause (carHit): the body takes the car's speed and meets its shape
  let car = opts.car || null;
  if (!car && pendingCar && performance.now() - pendingCar.at < 150 && ch.g && Math.hypot(pendingCar.v.x - ch.g.position.x, pendingCar.v.z - ch.g.position.z) < 7) car = pendingCar.v;
  if (car) pendingCar = null;
  let kind = 0;
  if (car) { kind = 2; const vs = Math.hypot(car.vx || 0, car.vz || 0); if (vs > 0.5) vel = { x: car.vx, y: Math.max(0.6, vel.y * 0.3), z: car.vz }; }
  if (!ch.rag) ch.fallNet = null;
  let stag = opts.stagger ?? autoStagger(vel, { ...opts, car });
  if (stag > 0) kind = 1;
  if (opts.net && !ch.rag) { // (the player's own fall: the vector other screens will decode, and the stagger worked out from it)
    const p = fallPack(vel); vel = { ...fallUnpack(p.dir, p.k), ...(car ? { x: car.vx || 0, z: car.vz || 0 } : {}) };
    if (kind === 1) stag = autoStagger(vel, opts);
    if (!(stag > 0) && kind === 1) kind = 0;
    opts = { ...opts, seed: fallSeed(p.dir, p.k, kind) };
    ch.fallNet = { dir: p.dir, k: p.k, kind };
  }
  vel = car ? tameCar(vel) : tame(vel);
  if (ch.rag) { // already flopping: add the push as a change of speed (an impulse on a limb that weighs a few grams threw
    // the whole body across the street: a shot or a bump on someone already down)
    const r = ch.rag;
    if (opts.dead) r.dead = true;
    if (r.pre) { // still stumbling: the push adds to it, a big one ends the stagger
      r.pre.vx += vel.x * 0.5; r.pre.vz += vel.z * 0.5;
      if (Math.hypot(vel.x, vel.z) > 3 || opts.dead) r.pre.t = r.pre.dur;
      return r;
    }
    for (const b of r.bodies) { const v = b.linvel(); b.setLinvel({ x: v.x + vel.x * 0.4, y: v.y + vel.y * 0.4, z: v.z + vel.z * 0.4 }, true); }
    r.lim = Math.max(r.lim || CAP_MIN, Math.hypot(vel.x, vel.z) * 0.5);
    return r;
  }
  const rand = rng(opts.seed ?? (Math.random() * 1e9));
  ch.getUp = 0; // (knocked down again half way up)
  const rag = { ch, bodies: [], joints: [], dead: !!opts.dead, t: 0, tb: 0, lim: Math.max(CAP_MIN, Math.hypot(vel.x, vel.z) + 1), still: 0, getUp: opts.getUp ?? 2.2, onUp: opts.onUp, frozen: false, parts: [], rand, car, spin: opts.spin, mot: [] };
  ch.rag = rag;
  active.push(rag);
  if (stag > 0 && ch.g) { // stumble first (stepPre), then the bodies are built from wherever that left the pose
    ch.g.updateMatrixWorld(true);
    const h = Math.atan2(2 * (ch.g.quaternion.w * ch.g.quaternion.y), 1 - 2 * ch.g.quaternion.y * ch.g.quaternion.y);
    rag.pre = { t: 0, dur: stag * (0.9 + rand() * 0.2), vx: vel.x, vz: vel.z, vy: vel.y, h, y0: ch.g.position.y };
    return rag;
  }
  build(rag, vel);
  return rag;
}
function tameCar(vel) { // a car's own speed (up to 32 m/s) isn't a fling: the body rides on the bonnet at it
  const h = Math.hypot(vel.x, vel.z), k = h > 32 ? 32 / h : 1;
  return { x: vel.x * k, y: Math.min(LAUNCH_UP, vel.y || 0), z: vel.z * k };
}
// the six bodies, jointed, from the pose the character is in now
function build(rag, vel) {
  const ch = rag.ch, rand = rag.rand, car = rag.car;
  rag.pre = null; rag.tb = 0;
  ch.g.updateMatrixWorld(true);
  const q0 = new THREE.Quaternion(); ch.g.getWorldQuaternion(q0);
  const q0i = q0.clone().invert();
  const B = ch.bones;
  const map = {};
  if (car) { addCarBox(car); rag.lim = Math.max(rag.lim, Math.hypot(vel.x, vel.z) + 3); }
  const pos = (b) => b.getWorldPosition(new THREE.Vector3());
  const hipsP = pos(B.hips), neckP = pos(B.neck);
  // a car sweeps the legs at its own speed while the chest and head lag behind: the body folds onto the bonnet
  const CARK = { body: [0.55, 2.2], head: [0.4, 2.4], armL: [0.5, 2], armR: [0.5, 2], legL: [1, 1], legR: [1, 1], foreL: [0.5, 2], foreR: [0.5, 2], shinL: [1.05, 0.6], shinR: [1.05, 0.6] };
  const mk = (key, p, collider, density, damp) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.02, p.z).setRotation(q0).setLinearDamping(0.12).setAngularDamping(damp).setCcdEnabled(true));
    world.createCollider(collider.setDensity(density).setFriction(1.1).setRestitution(0).setCollisionGroups(groups(GROUP_RAG, GROUP_WORLD)), body);
    if (car) { const [m, up] = CARK[key]; body.setLinvel({ x: vel.x * m, y: up, z: vel.z * m }, true); }
    else { const s = key === 'body' ? 1 : 0.95 + rand() * 0.1; body.setLinvel({ x: vel.x * s, y: vel.y * s, z: vel.z * s }, true); }
    const sp = rag.spin ?? 1.2, hv = Math.hypot(vel.x, vel.z) || 1, tw = car ? 1.5 : Math.min(3, hv * 0.4);
    body.setAngvel({ x: (vel.z / hv) * tw + (rand() - 0.5) * sp, y: (rand() - 0.5) * sp * 0.5, z: -(vel.x / hv) * tw + (rand() - 0.5) * sp }, true);
    map[key] = body; rag.bodies.push(body);
    return body;
  };
  // collider oriented from a joint toward a point (in the body's frame)
  const along = (from, to, r, cap = true) => {
    const d = tv.copy(to).sub(from).applyQuaternion(q0i), len = Math.max(0.1, d.length()); d.normalize();
    const rot = new THREE.Quaternion().setFromUnitVectors(Y, d);
    const c = cap ? RAPIER.ColliderDesc.capsule(Math.max(0.02, len / 2 - r), r) : RAPIER.ColliderDesc.cuboid(0.16, len / 2, 0.11);
    return c.setTranslation(d.x * len / 2, d.y * len / 2, d.z * len / 2).setRotation(rot);
  };
  const torso = mk('body', hipsP, along(hipsP, neckP, 0, false), 3.2, 1.6);
  for (const key of ['head', 'armL', 'armR', 'legL', 'legR']) {
    const [bn, end, r] = PART[key], bone = B[bn], jp = pos(bone);
    const ep = end ? pos(B[end]) : jp.clone().add(tv2.set(0, 0.24, 0).applyQuaternion(q0));
    mk(key, jp, key === 'head' ? RAPIER.ColliderDesc.ball(r).setTranslation(...tv.copy(ep).sub(jp).applyQuaternion(q0i).multiplyScalar(0.45).toArray()) : along(jp, ep, r), 1.4, 2.6);
    const wq = new THREE.Quaternion(); bone.getWorldQuaternion(wq);
    rag.parts.push({ key, bone, off: q0i.clone().multiply(wq) });
    // hinge: anchor in the torso's frame, at the joint
    const a1 = tv.copy(jp).sub(hipsP).applyQuaternion(q0i);
    const jd = RAPIER.JointData.revolute({ x: a1.x, y: a1.y - 0.02, z: a1.z }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    const j = world.createImpulseJoint(jd, torso, map[key], true);
    j.setLimits(LIMITS[key][0], LIMITS[key][1]);
    if (rag.dead) j.configureMotorVelocity(0, 0.035); else j.configureMotorPosition(0, 6, 1.2);
    rag.joints.push(j); rag.mot.push(NaN);
    rag.limp = rag.dead;
  }
  for (const key in LOWER) { // forearms and shins: a hinge across the bend they're in now, that can straighten or fold but not bend the wrong way
    const [up, bn, end, r, dir] = LOWER[key], bone = B[bn], jp = pos(bone), root = pos(B[PART[up][0]]), ep = pos(B[end]);
    const a = jp.clone().sub(root).applyQuaternion(q0i).normalize(), f = ep.clone().sub(jp).applyQuaternion(q0i);
    f.multiplyScalar(key.startsWith('fore') ? 1.55 : 1.12); ep.copy(f).applyQuaternion(q0).add(jp); // (on to the fingertips; the heel)
    f.normalize();
    const bend = Math.acos(Math.max(-1, Math.min(1, a.dot(f)))), ax = new THREE.Vector3();
    if (bend > 0.3) ax.crossVectors(a, f); else { ax.crossVectors(a, tv2.set(0, 0, dir)); if (ax.lengthSq() < 0.04) ax.set(-1, 0, 0); }
    ax.normalize();
    mk(key, jp, along(jp, ep, r), 1.4, 3.2);
    const wq = new THREE.Quaternion(); bone.getWorldQuaternion(wq);
    rag.parts.push({ key, bone, off: q0i.clone().multiply(wq) });
    const a1 = tv.copy(jp).sub(root).applyQuaternion(q0i);
    const j = world.createImpulseJoint(RAPIER.JointData.revolute({ x: a1.x, y: a1.y, z: a1.z }, { x: 0, y: 0, z: 0 }, { x: ax.x, y: ax.y, z: ax.z }), map[up], map[key], true);
    j.setLimits(Math.min(-0.01, 0.08 - bend), Math.max(0.01, 2.2 - bend));
    j.configureMotorVelocity(0, 0.007);
    rag.joints.push(j); rag.mot.push(NaN);
  }
  // where every body was at the last two physics steps (drawn in between, so an uneven frame rate doesn't make them stutter)
  rag.p0 = new Float32Array(rag.bodies.length * 7); rag.p1 = new Float32Array(rag.bodies.length * 7); note(rag, rag.p1); rag.p0.set(rag.p1);
  // the whole character rides on the torso
  const t0 = new THREE.Matrix4().compose(new THREE.Vector3(hipsP.x, hipsP.y + 0.02, hipsP.z), q0, new THREE.Vector3(1, 1, 1));
  rag.gOff = t0.clone().invert().multiply(ch.g.matrixWorld);
  rag.map = map;
  placePad(rag);
  // keep the cost down: only the newest 14 ragdolls simulate
  if (active.filter((r) => !r.frozen && !r.pre).length > 14) freeze(active.find((r) => !r.frozen && !r.pre));
}

// One frame of the stumble: the feet scramble the way the push went (along the ground, out of walls), the arms go out
// for balance and then reach for the ground; running into a wall or off an edge ends it at once (they go over there).
const SST = { stagger: null, speed: 0, weapon: 'none' }, SSG = { k: 0, lx: 0, lz: 0, dead: false, brace: false };
function stepPre(rag, dt) {
  const ch = rag.ch, P = rag.pre, g = ch.g;
  P.t += dt;
  const k = Math.min(1, P.t / P.dur), slow = 1 - 0.55 * k;
  let nx = g.position.x + P.vx * slow * dt * 0.75, nz = g.position.z + P.vz * slow * dt * 0.75, end = k >= 1;
  if (pushFn) { const q = pushFn(nx, nz, 0.35, g.position.y + 0.3); if (q.hit) { nx = q.x; nz = q.z; P.wall = (P.wall || 0) + dt; if (P.wall > 0.08) end = true; } }
  const f = groundFn ? groundFn(nx, nz, g.position.y + 0.5) : g.position.y;
  if (Number.isFinite(f) && f > g.position.y - 0.9 && f < g.position.y + 0.45) g.position.set(nx, f, nz);
  else end = true; // (off a ledge, a kerb too high: physics from here)
  if (end) { build(rag, { x: P.vx * slow, y: Math.max(0.3, P.vy * 0.5), z: P.vz * slow }); return; }
  const c = Math.cos(P.h), s = Math.sin(P.h), l = Math.hypot(P.vx, P.vz) || 1;
  SSG.k = k; SSG.lx = (P.vx * c - P.vz * s) / l; SSG.lz = (P.vx * s + P.vz * c) / l; SSG.dead = rag.dead; SSG.brace = !!P.wall;
  SST.stagger = SSG;
  g.updateMatrixWorld();
  animate(ch, dt, SST);
}

function freeze(rag) {
  if (!rag || rag.frozen) return;
  rag.frozen = true; rag.pre = null;
  if (rag.pad) { world.removeRigidBody(rag.pad); rag.pad = null; }
  for (const j of rag.joints) world.removeImpulseJoint(j, true);
  for (const b of rag.bodies) world.removeRigidBody(b);
  rag.joints = []; rag.bodies = [];
}
// Remove a ragdoll and let the character animate normally again.
export function release(ch) {
  const rag = ch.rag; if (!rag) return;
  freeze(rag);
  const i = active.indexOf(rag); if (i >= 0) active.splice(i, 1);
  ch.rag = null;
  ch.g.quaternion.identity();
}
export function ragPos(ch) {
  if (ch.rag?.pre) { const p = ch.g.position; return { x: p.x, y: p.y + 0.9, z: p.z }; } // (still stumbling: the feet, plus hip height)
  const b = ch.rag && ch.rag.map && ch.rag.map.body; if (!b || ch.rag.frozen) return ch.g.position; const t = b.translation(); return { x: t.x, y: t.y, z: t.z };
}
// What the player's ragdoll sends (anim.js): [code name, progress] while down, or null (main.js actNet)
export function fallNet(ch) { const f = ch.rag && ch.fallNet; if (!f) return null; return [(f.kind === 2 ? 'fallC' : f.kind === 1 ? 'fallS' : 'fall') + f.dir, f.k]; }
// The launch a remote player's fall code stands for: { vel, opts } (main.js updateRemotes)
export function fallFrom(n, k) {
  const m = /^fall([SC]?)(\d+)$/.exec(n || ''); if (!m) return null;
  const dir = +m[2], kind = m[1] === 'C' ? 2 : m[1] === 'S' ? 1 : 0;
  return { vel: fallUnpack(dir, k), seed: fallSeed(dir, k, kind), stagger: kind === 1 ? undefined : 0, car: kind === 2 };
}

// Joint motors for someone alive (RAG-01): while they're going over, the arms reach out the way they fall (forward to
// catch themselves, back to break it) and the legs try to step; once down, a hand goes to the wound and the legs draw up
// and stir. Targets are angles about each hinge (negative swings a limb forward); a motor is only re-set when its target
// moves (each call crosses into the physics engine).
function setMot(rag, i, a, stiff, damp) {
  if (Math.abs(rag.mot[i] - a) < 0.04 && rag.motS === stiff) return;
  rag.mot[i] = a; rag.joints[i].configureMotorPosition(a, stiff, damp);
}
function loose(rag, i) { if (rag.mot[i] === 1e3) return; rag.mot[i] = 1e3; rag.joints[i].configureMotorVelocity(0, 0.035); }
const fw = new THREE.Vector3();
// the bodies' places as they are now: 7 numbers each
function note(rag, out) {
  for (let i = 0; i < rag.bodies.length; i++) { const t = rag.bodies[i].translation(), r = rag.bodies[i].rotation(), k = i * 7; out[k] = t.x; out[k + 1] = t.y; out[k + 2] = t.z; out[k + 3] = r.x; out[k + 4] = r.y; out[k + 5] = r.z; out[k + 6] = r.w; }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function rotAt(rag, i, f, out) { const k = i * 7 + 3; qa.fromArray(rag.p0, k); qb.fromArray(rag.p1, k); return out.slerpQuaternions(qa, qb, f); }
// The last word on hands, elbows, knees and feet: none of them under what they're lying on (the physics ground is a flat
// slab or an 8 m mesh; roads, kerbs and roofs under a hand can stand a few cm over it). The bone turns just enough to
// lift its far end out.
const RESTS = [['upper_armL', 'forearmL', 0.05], ['forearmL', 'handL', 0.05], ['upper_armR', 'forearmR', 0.05], ['forearmR', 'handR', 0.05], ['thighL', 'shinL', 0.07], ['shinL', 'footL', 0.055], ['thighR', 'shinR', 0.07], ['shinR', 'footR', 0.055]];
const ca = new THREE.Vector3(), cb = new THREE.Vector3(), cd = new THREE.Vector3(), ce = new THREE.Vector3();
function keepOut(ch, rag, dt) {
  if (!groundFn) return;
  const up = rag.up || (rag.up = new Float32Array(RESTS.length)); // how far each end is being lifted, eased: at a kerb's edge the ground under a hand flips between two heights
  for (let i = 0; i < RESTS.length; i++) {
    const R = RESTS[i], bone = ch.bones[R[0]], end = ch.bones[R[1]]; if (!bone || !end) continue;
    ca.setFromMatrixPosition(bone.matrixWorld); cb.setFromMatrixPosition(end.matrixWorld);
    cd.subVectors(cb, ca); const len = cd.length(); if (len < 0.05) continue;
    const reach = R[1] === 'handL' || R[1] === 'handR' ? 1.5 : 1; // (the fingers lie on past the wrist)
    let g = groundFn(cb.x, cb.z, cb.y + 0.35);
    if (!(g > cb.y - 1)) continue;
    let need = g + R[2] - ca.y;
    if (reach > 1) { const tx = ca.x + cd.x * reach, tz = ca.z + cd.z * reach, g2 = groundFn(tx, tz, cb.y + 0.35); if (g2 < cb.y + 0.4) need = Math.max(need, (g2 + 0.03 - ca.y) / reach); }
    const want = Math.max(0, need - cd.y), was = up[i];
    up[i] = want > was + 0.12 || !was ? want : was + (want - was) * Math.min(1, dt * (want > was ? 14 : 5));
    if (up[i] < 1e-3) { up[i] = 0; continue; }
    const dy = Math.min(Math.max(cd.y + up[i], cd.y), len * 0.95), h = Math.hypot(cd.x, cd.z) || 1e-4, k = Math.sqrt(Math.max(0, len * len - dy * dy)) / h;
    ce.set(cd.x * k, dy, cd.z * k).divideScalar(len); cd.divideScalar(len);
    qa.setFromUnitVectors(cd, ce); bone.getWorldQuaternion(qb).premultiply(qa);
    bone.parent.getWorldQuaternion(qa).invert(); bone.quaternion.copy(qa.multiply(qb));
    bone.updateMatrixWorld(true);
  }
}
function drive(rag, dt) {
  if (rag.pre || !rag.joints.length) return;
  if (rag.dead) { if (!rag.limp) { rag.limp = true; for (let i = 0; i < 5; i++) rag.joints[i].configureMotorVelocity(0, 0.035); } return; } // (died while down: the motors let go)
  rag.tb += dt;
  const b = rag.map.body, r = b.rotation(), v = b.linvel();
  fw.set(0, 0, 1).applyQuaternion(tq.set(r.x, r.y, r.z, r.w)); // the chest's facing
  const sp = Math.hypot(v.x, v.y, v.z), along = fw.x * v.x + fw.z * v.z;
  let phase;
  if (rag.tb < 1.3 && rag.still < 0.25 && sp > 0.7) phase = fw.y < -0.25 || (fw.y < 0.25 && along > 0.3) ? 1 : 2; // 1 falling forward, 2 back
  else phase = 3; // down
  const stiff = phase === 3 ? 2.2 : 11, damp = phase === 3 ? 0.9 : 1.6;
  if (phase !== rag.phase) { rag.phase = phase; rag.motS = -1; }
  if (phase === 1) { setMot(rag, 1, -1.65, stiff, damp); setMot(rag, 2, -1.5, stiff, damp); setMot(rag, 3, -0.5, stiff, damp); setMot(rag, 4, -0.15, stiff, damp); setMot(rag, 0, 0.35, stiff, damp); }
  else if (phase === 2) { setMot(rag, 1, 0.75, stiff, damp); setMot(rag, 2, 0.7, stiff, damp); setMot(rag, 3, -0.7, stiff, damp); setMot(rag, 4, -0.55, stiff, damp); setMot(rag, 0, -0.45, stiff, damp); }
  else { // down: a hand to the wound and the legs drawn up a little, stirring, but only face up. Face down the ground is
    // in the way: the motors would push the arms into the road, and road and motor took turns winning (the flicker)
    rag.wr = (rag.wr || 0) + dt;
    if (fw.y > 0.35) {
      const w = Math.sin(rag.wr * 1.7 + rag.ch.seed * 3) * 0.16;
      setMot(rag, 2, -0.55, stiff, damp); loose(rag, 1);
      setMot(rag, 3, -0.4 + w, stiff, damp); setMot(rag, 4, -0.2 - w, stiff, damp); setMot(rag, 0, -0.2, stiff, damp);
    } else for (let i = 0; i < 5; i++) loose(rag, i);
  }
  rag.motS = stiff;
}

export function updateRagdolls(dt) {
  if (!ready) return;
  if (!active.length && !carBoxes.length) { acc = 0; return; } // only ragdolls move in this world: with none, a step is pure overhead (~1 ms)
  for (let i = active.length - 1; i >= 0; i--) if (active[i].pre && !active[i].frozen) stepPre(active[i], dt);
  acc = Math.min(acc + dt, STEP * 4);
  let steps = 0;
  if (acc >= STEP) for (const rag of active) if (!rag.frozen && !rag.pre) { placePad(rag); drive(rag, dt); }
  if (carBoxes.length) stepCarBoxes(dt, Math.min(4, Math.floor(acc / STEP)));
  while (acc >= STEP && steps < 4) {
    moveCarBoxes();
    world.step(); acc -= STEP; steps++;
    for (const rag of active) if (!rag.frozen && !rag.pre) { const o = rag.p0; rag.p0 = rag.p1; rag.p1 = o; note(rag, o); for (const b of rag.bodies) capBody(b, rag.lim); rag.lim = Math.max(CAP_MIN, rag.lim - STEP * 6); } // (the launch allowance fades to CAP_MIN)
  }
  for (let i = active.length - 1; i >= 0; i--) {
    const rag = active[i], ch = rag.ch;
    if (rag.pre) continue;
    rag.t += dt;
    if (rag.frozen) { active.splice(i, 1); if (!rag.dead) finishUp(rag); continue; }
    const Bd = rag.map.body, f = Math.min(1, acc / STEP), p0 = rag.p0, p1 = rag.p1;
    tm.compose(tv.set(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f, p0[2] + (p1[2] - p0[2]) * f), rotAt(rag, 0, f, tq), ts.set(1, 1, 1)).multiply(rag.gOff);
    const by = p1[1];
    tm.decompose(ch.g.position, ch.g.quaternion, ts);
    ch.g.updateMatrixWorld(true);
    for (let k = 0; k < rag.parts.length; k++) {
      const p = rag.parts[k];
      rotAt(rag, k + 1, f, tq).multiply(p.off); // wanted world rotation of the bone
      p.bone.parent.getWorldQuaternion(tq2);
      p.bone.quaternion.copy(tq2.invert().multiply(tq));
      p.bone.updateMatrixWorld(true);
    }
    keepOut(ch, rag, dt);
    const v = Bd.linvel(), speed = Math.hypot(v.x, v.y, v.z);
    rag.still = speed < 0.4 ? rag.still + dt : 0;
    // settled: heavier and heavier damping, so nothing rattles in a corner between two surfaces
    const dq = rag.still > 0.8 ? 6 : rag.still > 0.35 ? 2.5 : 0;
    if (dq !== (rag.dq || 0)) { rag.dq = dq; for (const b of rag.bodies) { b.setLinearDamping(0.12 + dq); b.setAngularDamping((b.damp0 ??= b.angularDamping()) + dq); } }
    if (rag.dead && rag.still > 1.5) freeze(rag); // lies there without costing anything
    // (still sliding or rocking 3 s after they were due up: they get up anyway, unless they're falling; nobody stays down for good)
    if (!rag.dead && rag.t > rag.getUp && (rag.still > 0.4 || (rag.t > rag.getUp + 3 && Math.abs(v.y) < 1.5) || rag.t > rag.getUp + 20)) { active.splice(i, 1); finishUp(rag); }
    if (by < -20) { freeze(rag); }
  }
}
// How the body lies: face down or up, and the heading the get-up starts from (face down the head is in front, face up
// the feet are: people/pose.js getUpFront / getUpBack start from exactly that, so the hand-over doesn't spin the body)
const lv1 = new THREE.Vector3(), lv2 = new THREE.Vector3(), lv3 = new THREE.Vector3(), lv4 = new THREE.Vector3();
function lying(ch) {
  const B = ch.bones;
  if (!B?.upper_armL || !B.neck || !B.hips) { tv2.set(0, 0, 1).applyQuaternion(ch.g.quaternion); return { faceDown: tv2.y < 0, h: Math.atan2(tv2.x, tv2.z) }; }
  B.upper_armL.getWorldPosition(lv1); B.upper_armR.getWorldPosition(lv2); B.neck.getWorldPosition(lv3); B.hips.getWorldPosition(lv4);
  const up = lv3.clone().sub(lv4), faceDown = lv1.sub(lv2).cross(up).y < 0; // front = (left shoulder - right shoulder) x (neck - hips)
  const hx = faceDown ? up.x : -up.x, hz = faceDown ? up.z : -up.z;
  return { faceDown, h: Math.hypot(hx, hz) > 0.05 ? Math.atan2(hx, hz) : 0 };
}
// Remember where every bone is on screen at the hand-over: people/pose.js blends from it into the get-up (RAG-03)
function keepPose(ch) {
  if (!ch.bones?.hips) return;
  const K = ch.blendFrom || (ch.blendFrom = { q: BONES.map(() => new THREE.Quaternion()), p: new THREE.Vector3(), t: 0, dur: 0.4 });
  ch.g.updateMatrixWorld(true);
  BONES.forEach((n, i) => ch.bones[n].getWorldQuaternion(K.q[i]));
  ch.bones.hips.getWorldPosition(K.p);
  K.t = 0; K.on = true;
}
function finishUp(rag) {
  const ch = rag.ch, p = rag.map && !rag.frozen ? rag.map.body.translation() : ch.g.position;
  const pos = { x: p.x, y: p.y, z: p.z }; // (y: the torso, for what's under it: a roof, a deck)
  const L = lying(ch);
  if (rag.map && !rag.frozen) keepPose(ch);
  release(ch);
  ch.getUp = ch.getUpDur = 1.25; ch.getUpFace = L.faceDown; // push up / sit up, onto a knee, stand (people/pose.js)
  if (rag.onUp) rag.onUp(pos, L.h);
}
// Let go of a ragdoll and play the get-up (face down or face up) from where it lies: for bodies another computer
// simulates (remote players) or that are released early. face: true / false when the other screen said which (the
// getUpFront / getUpBack code), else worked out here. Returns the heading to stand up facing.
export function standUp(ch, face) {
  if (!ch.rag) return null;
  const L = ch.rag.pre ? { faceDown: false, h: null } : lying(ch);
  if (!ch.rag.pre && ch.rag.map) keepPose(ch);
  release(ch);
  ch.getUp = ch.getUpDur = 1.25; ch.getUpFace = typeof face === 'boolean' ? face : L.faceDown;
  return L.h;
}
// The pose a dead ragdoll ended in stays on screen; this lets the caller know where the body is.
