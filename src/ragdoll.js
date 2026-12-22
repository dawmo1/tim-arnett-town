// Ragdolls with Rapier physics. A ragdoll is six bodies (torso, head, 2 arms, 2 legs) joined at the
// shoulders, hips and neck. Each body's origin sits on the matching joint of the box character,
// so the character's existing groups can simply follow the bodies.
import * as THREE from 'three';
import { tiles, TILE, tileKey } from './city/data.js';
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
    for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) { const k = j * 26 + i; v[k * 3] = t.ox + i * 8; v[k * 3 + 1] = t.h[k] / 100; v[k * 3 + 2] = t.oz + j * 8; }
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
const PAD = 0.9;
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
    if (Math.abs(c.y - y) > 0.01 || Math.hypot(c.x - t.x, c.z - t.z) > PAD * 0.5) rag.pad.setTranslation({ x: t.x, y, z: t.z }, true);
  }
}

// Six bodies: torso, head, two arms, two legs, joined with hinges at the neck, shoulders and hips.
// All bodies start with the character's own heading (so the hinge frames line up); each remembers
// how its bone sat relative to it, and while the ragdoll runs the torso carries the whole character
// and the head/arms/legs set their bones' rotations.
const LIMITS = { head: [-0.7, 0.5], armL: [-2.9, 0.9], armR: [-2.9, 0.9], legL: [-1.7, 0.45], legR: [-1.7, 0.45] };
// part: [bone that is moved, bone where the part ends (for its length/direction), radius]
const PART = { head: ['head', null, 0.12], armL: ['upper_armL', 'handL', 0.05], armR: ['upper_armR', 'handR', 0.05], legL: ['thighL', 'footL', 0.07], legR: ['thighR', 'footR', 0.07] };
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
  const CARK = { body: [0.55, 2.2], head: [0.4, 2.4], armL: [0.5, 2], armR: [0.5, 2], legL: [1, 1], legR: [1, 1] };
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
    if (key.startsWith('arm')) { const hand = B[end]; ep.add(tv3.set(0, 0, 0).add(pos(hand)).sub(pos(B[end === 'handL' ? 'forearmL' : 'forearmR'])).multiplyScalar(0.6)); }
    mk(key, jp, key === 'head' ? RAPIER.ColliderDesc.ball(r).setTranslation(...tv.copy(ep).sub(jp).applyQuaternion(q0i).multiplyScalar(0.45).toArray()) : along(jp, ep, r), 1.4, 2.6);
    const wq = new THREE.Quaternion(); bone.getWorldQuaternion(wq);
    rag.parts.push({ key, bone, off: q0i.clone().multiply(wq) });
    // hinge: anchor in the torso's frame, at the joint
    const a1 = tv.copy(jp).sub(hipsP).applyQuaternion(q0i);
    const jd = RAPIER.JointData.revolute({ x: a1.x, y: a1.y - 0.02, z: a1.z }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    const j = world.createImpulseJoint(jd, torso, map[key], true);
    j.setLimits(LIMITS[key][0], LIMITS[key][1]);
    if (rag.dead) j.configureMotorVelocity(0, 0.25); else j.configureMotorPosition(0, 6, 1.2);
    rag.joints.push(j); rag.mot.push(NaN);
    rag.limp = rag.dead;
  }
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
const fw = new THREE.Vector3();
function drive(rag, dt) {
  if (rag.pre || !rag.joints.length) return;
  if (rag.dead) { if (!rag.limp) { rag.limp = true; for (const j of rag.joints) j.configureMotorVelocity(0, 0.25); } return; } // (died while down: the motors let go)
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
  else { // a hand to the wound, the other arm loose, the legs drawn up a little and stirring
    rag.wr = (rag.wr || 0) + dt;
    const w = Math.sin(rag.wr * 1.7 + rag.ch.seed * 3) * 0.22;
    setMot(rag, 2, -1.15, stiff, damp); setMot(rag, 1, -0.25, stiff, damp);
    setMot(rag, 3, -0.45 + w, stiff, damp); setMot(rag, 4, -0.2 - w, stiff, damp); setMot(rag, 0, -0.2, stiff, damp);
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
    for (const rag of active) if (!rag.frozen && !rag.pre) { for (const b of rag.bodies) capBody(b, rag.lim); rag.lim = Math.max(CAP_MIN, rag.lim - STEP * 6); } // (the launch allowance fades to CAP_MIN)
  }
  for (let i = active.length - 1; i >= 0; i--) {
    const rag = active[i], ch = rag.ch;
    if (rag.pre) continue;
    rag.t += dt;
    if (rag.frozen) { active.splice(i, 1); if (!rag.dead) finishUp(rag); continue; }
    const Bd = rag.map.body, bt = Bd.translation(), br = Bd.rotation();
    tm.compose(tv.set(bt.x, bt.y, bt.z), tq.set(br.x, br.y, br.z, br.w), ts.set(1, 1, 1)).multiply(rag.gOff);
    tm.decompose(ch.g.position, ch.g.quaternion, ts);
    ch.g.updateMatrixWorld(true);
    for (const p of rag.parts) {
      const r = rag.map[p.key].rotation();
      tq.set(r.x, r.y, r.z, r.w).multiply(p.off); // wanted world rotation of the bone
      p.bone.parent.getWorldQuaternion(tq2);
      p.bone.quaternion.copy(tq2.invert().multiply(tq));
      p.bone.updateMatrixWorld(true);
    }
    const v = Bd.linvel(), speed = Math.hypot(v.x, v.y, v.z);
    rag.still = speed < 0.4 ? rag.still + dt : 0;
    if (rag.dead && rag.still > 1.5) freeze(rag); // lies there without costing anything
    if (!rag.dead && rag.t > rag.getUp && rag.still > 0.4) { active.splice(i, 1); finishUp(rag); }
    if (bt.y < -20) { freeze(rag); }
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
