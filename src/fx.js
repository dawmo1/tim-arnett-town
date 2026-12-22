// Visual + sound effects: blood, tracers, explosions, fire. All local-only.
import * as THREE from 'three';
import { isLand, groundHeight, pushOutCircle, WATER_Y } from './world.js';
import * as snd from './sound.js';
import { initPuffs, emit, amount, updatePuffs, PIC } from './puffs.js';
import { initGlass, updateGlass } from './glassfx.js';
export { glass, glassPanes, chipMat } from './glassfx.js';
export * from './sound.js';

let scene, camera = null;
const parts = [];     // flying particles
const decals = [];    // blood on the ground
const tracers = [];
const fires = [];
const box = new THREE.BoxGeometry(1, 1, 1);
const decalGeo = new THREE.PlaneGeometry(2, 2); decalGeo.rotateX(-Math.PI / 2);
let decalMat = null; // (blood on the ground: a wet, ragged pool; made in initFx)
const R = Math.random, rr = (a, b) => a + Math.random() * (b - a);
const sphere = new THREE.SphereGeometry(1, 10, 8);

let skids;
const SKIDS = 500;
let skidI = 0;
export function initFx(s, cam) {
  scene = s; camera = cam; initPuffs(s); initGlass(s);
  decalMat = new THREE.MeshStandardMaterial({ map: splatTex('pool'), color: 0x9a9a9a, transparent: true, depthWrite: false, roughness: 0.22, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  skids = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.01, 0.5), new THREE.MeshBasicMaterial({ color: 0x1c1c1c, transparent: true, opacity: 0.55, depthWrite: false }), SKIDS);
  const o = new THREE.Object3D(); o.position.set(0, -50, 0); o.updateMatrix();
  for (let i = 0; i < SKIDS; i++) skids.setMatrixAt(i, o.matrix);
  skids.frustumCulled = false;
  scene.add(skids);
}
const so = new THREE.Object3D();
// A short dark tire mark under a wheel.
export function skid(x, z, h, y = 0) {
  so.position.set(x, y + 0.075, z); so.rotation.set(0, h, 0); so.updateMatrix();
  skids.setMatrixAt(skidI, so.matrix); skids.instanceMatrix.needsUpdate = true;
  skidI = (skidI + 1) % SKIDS;
}
export function smokePuff(x, y, z, light = false, size = 0.6) {
  const c = light ? 0.8 : 0.17; emit({ x, y, z, vx: rr(-0.4, 0.4), vy: rr(1, 2), vz: rr(-0.4, 0.4), size: size * 1.9, grow: 1.5, life: rr(1.4, 2.2), col: [c, c, c * 1.02], a: light ? 0.4 : 0.62, pic: R() * 3 | 0, spin: rr(-0.6, 0.6), drag: 0.9, windy: 1 });
}
// An RPG's back-blast: a flash and a cone of smoke blown out behind the tube (d = the way the rocket went).
export function backBlast(p, d) {
  emit({ x: p.x - d.x * 0.4, y: p.y - d.y * 0.4, z: p.z - d.z * 0.4, size: 1.3, life: 0.08, heat: 1.2, a: 0, pic: PIC.flash, in: 200 }, true);
  for (let i = 0; i < amount(18); i++) {
    const sp = rr(4, 15), c = rr(0.6, 0.85); emit({ x: p.x - d.x * 0.3, y: p.y - d.y * 0.3, z: p.z - d.z * 0.3, vx: -d.x * sp + rr(-1.6, 1.6), vy: -d.y * sp + rr(-0.5, 1.4), vz: -d.z * sp + rr(-1.6, 1.6), size: rr(0.3, 0.6), grow: rr(1.6, 2.8), life: rr(0.8, 1.9), col: [c, c, c], a: 0.5, pic: R() * 3 | 0, heat: i < 5 ? 0.8 : 0, cool: 0.18, drag: 3.2, spin: rr(-1, 1), windy: 1 });
  }
}
// Smoke from the engine of a badly damaged vehicle, worse the closer it is to going up: white steam, then grey,
// then thick black smoke with flames licking out from under the hood.
export function damageSmoke(v) {
  const k = Math.max(0, v.hp) / (v.T.hp || 100), stage = k > 0.2 ? 0 : k > 0.08 ? 1 : 2;
  if (Math.random() > [0.15, 0.3, 0.5][stage]) return;
  const f = v.T.len * 0.35, x = v.x + Math.sin(v.h) * f + (Math.random() - 0.5) * 0.4, z = v.z + Math.cos(v.h) * f + (Math.random() - 0.5) * 0.4, y = v.y + v.T.hgt * 0.8;
  smokePuff(x, y, z, stage === 0, [0.35, 0.5, 0.7][stage]);
  if (stage === 2 && Math.random() < 0.5) flameLick(x, y - 0.15, z, 0.5 + Math.random() * 0.4);
}
// a lick of flame: a tongue that rises, shrinks and goes out, now and then leaving a thread of dark smoke
function flameLick(x, y, z, size, vx = 0, vz = 0) {
  emit({ x, y, z, vx: vx + rr(-0.3, 0.3), vy: rr(1.2, 2.4), vz: vz + rr(-0.3, 0.3), size: size * rr(0.8, 1.25), grow: -size * 0.5, life: rr(0.28, 0.5), heat: rr(0.75, 1.05), cool: 0.75, a: 0.2, col: [0.05, 0.045, 0.04], pic: R() < 0.5 ? PIC.flame : PIC.flame2, rot: rr(-0.25, 0.25), in: 14 });
}
const hot = { col: [3.2, 1.9, 0.7], lit: 0, pic: PIC.streak }; // (metal sparks: brighter than white, so they glow)
export function sparks(x, y, z, n = 10, dx = 0, dz = 0) {
  for (let i = 0; i < n; i++) emit({ ...hot, x, y, z, vx: dx * 4 + rr(-4.5, 4.5), vy: rr(0.5, 5.5), vz: dz * 4 + rr(-4.5, 4.5), size: rr(0.012, 0.026), len: 0.03, life: rr(0.25, 0.75), g: 14, drag: 0.8, gy: floorAt(x, z, y), bounce: 0.35, in: 100 });
  if (n > 5) emit({ x, y, z, size: 0.5, life: 0.07, heat: 0.9, a: 0, pic: PIC.glow, in: 200 });
}
// the ground (or the water) under a spot, unless we're up on something or down in a room
function floorAt(x, z, y) { const g = isLand(x, z) ? groundHeight(x, z) : WATER_Y; return y - g > 25 || y < g - 1 ? undefined : g + 0.02; }
// Spray thrown up by a tire through a puddle.
export function splash(x, y, z, vx, vz, n = 4) {
  for (let i = 0; i < n; i++) emit({ x, y: y + 0.1, z, vx: vx * 0.3 + rr(-1.5, 1.5), vy: rr(1.5, 4), vz: vz * 0.3 + rr(-1.5, 1.5), size: rr(0.03, 0.06), len: 0.02, life: 0.6, g: 14, col: [0.75, 0.8, 0.84], a: 0.6, pic: PIC.drop, gy: y });
  emit({ x, y: y + 0.2, z, vx: vx * 0.25, vy: 0.8, vz: vz * 0.25, size: 0.5, grow: 1.6, life: 0.6, col: [0.8, 0.84, 0.88], a: 0.3, pic: PIC.mist, drag: 2 });
}
// A broken hydrant (breakables.js): g = { x, y, z, t, life, a, n, m, w } (n, m, w: what's owed of drops, mist, wet ground).
const WATER = [0.8, 0.87, 0.92];
export function hydrant(g, dt, amount, px, pz) {
  const d = Math.hypot(g.x - px, g.z - pz); if (d > 160) return; if (d > 60) amount *= 0.5;
  const left = g.life - g.t, k = Math.min(1, g.t * 4) * Math.min(1, Math.max(0, left) / 5) * (0.94 + Math.sin(g.t * 9) * 0.06); // (the pressure: up at once, dying off over the last 5 s)
  const V = 3 + 7.2 * k, G = 11, lean = 0.5, lx = Math.cos(g.a) * lean, lz = Math.sin(g.a) * lean;
  if (k > 0.03) {
    // the stream: long streaks of water close together, up from the pipe, spreading as they rise and falling in a ring
    for (g.n += dt * 95 * amount * (0.3 + 0.7 * k); g.n >= 1; g.n--) {
      const a = Math.random() * 6.283, s = Math.sqrt(Math.random()) * 0.95, v = V * rr(0.86, 1.03), up = Math.random() * dt * v;
      emit({ x: g.x + Math.cos(a) * 0.05, y: g.y + 0.05 + up, z: g.z + Math.sin(a) * 0.05, vx: lx + Math.cos(a) * s, vy: v, vz: lz + Math.sin(a) * s, size: rr(0.07, 0.13), grow: 0.05, len: 0.05, life: 2.6, g: G, col: WATER, a: 0.62, pic: PIC.drop, gy: g.y + 0.04, in: 60, windy: 0.3, drag: 0.15, land: Math.random() < 0.3 ? hydLand : null });
    }
    // white water at the pipe, and spray hanging round the top and drifting off
    for (g.m += dt * 13 * amount * k; g.m >= 1; g.m--) {
      const h = V * V / (2 * G), low = Math.random() < 0.45, y = low ? rr(0.1, 0.5) : h * rr(0.6, 1);
      emit({ x: g.x + rr(-0.15, 0.15) + lx * (low ? 0 : 0.8), y: g.y + y, z: g.z + rr(-0.15, 0.15) + lz * (low ? 0 : 0.8), vx: rr(-0.5, 0.5), vy: low ? V * 0.5 : rr(-0.6, 0.3), vz: rr(-0.5, 0.5), size: low ? 0.22 : rr(0.5, 0.9), grow: low ? 0.7 : 1, life: low ? 0.5 : 1.1, g: low ? 6 : 1.5, col: [0.85, 0.89, 0.93], a: low ? 0.4 : 0.2, pic: PIC.mist, drag: 1, windy: 1 });
    }
  }
  // the ground goes dark and wet, wider and wider, and dries after the water stops
  if (left > 2) for (g.w += dt * 0.7; g.w >= 1; g.w--) {
    const r = Math.min(2.6, 0.5 + g.t * 0.16), a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r, x = g.x + lx * 1.5 + Math.cos(a) * q, z = g.z + lz * 1.5 + Math.sin(a) * q;
    emit({ x, y: groundHeight(x, z) + 0.035, z, size: rr(0.9, 1.5), grow: 0.05, life: 16, col: [0.05, 0.055, 0.06], a: 0.3, pic: PIC.smoke, flat: true, lit: 0, in: 0.7, spin: 0 });
  }
}
const hydLand = (p) => { const y = p.gy + 0.02; if (Math.random() < 0.4) emit({ x: p.x, y, z: p.z, size: 0.08, grow: 0.8, life: 0.35, col: WATER, a: 0.35, pic: PIC.ring, flat: true }); else emit({ x: p.x, y, z: p.z, vx: rr(-0.8, 0.8), vy: rr(0.8, 1.8), vz: rr(-0.8, 0.8), size: 0.03, len: 0.03, life: 0.3, g: 12, col: WATER, a: 0.5, pic: PIC.drop }); };
// Water thrown up where something hits it or a swimmer's arm comes over (size 0..1): drops, a white crown and a ring
// that spreads over the surface
export function waterSplash(x, z, size = 0.5) {
  const y = WATER_Y + 0.03, n = amount(5 + size * 34), W = [0.86, 0.91, 0.94];
  for (let i = 0; i < n; i++) { const a = R() * 6.283, o = R() * (0.2 + size * 0.5), k = (0.5 + size * 2.8) * R(); emit({ x: x + Math.cos(a) * o, y, z: z + Math.sin(a) * o, vx: Math.cos(a) * k, vy: 1.5 + size * 6.5 * R(), vz: Math.sin(a) * k, size: rr(0.025, 0.05 + size * 0.07), len: 0.025, life: 1.4, g: 12, col: W, a: 0.75, pic: PIC.drop, gy: y - 0.02 }); }
  for (let i = 0; i < amount(2 + size * 9); i++) { const a = R() * 6.283, k = size * 1.4; emit({ x: x + Math.cos(a) * size * 0.4, y: y + 0.1, z: z + Math.sin(a) * size * 0.4, vx: Math.cos(a) * k, vy: 1 + size * 4.5 * R(), vz: Math.sin(a) * k, size: 0.25 + size * 0.7, grow: 0.8 + size, life: rr(0.5, 1), g: 5, col: W, a: 0.5, pic: PIC.mist, drag: 1 }); }
  for (let i = 0; i < 2; i++) emit({ x, y, z, size: 0.4 + size * 0.7, grow: 1.6 + size * 2.4, life: 1.3 + size, wait: i * 0.25, col: W, a: 0.4, pic: PIC.ring, flat: true, drag: 0 });
}
const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe8f4f2, transparent: true, opacity: 0.6, depthWrite: false });
// air bubbles rising from a swimmer underwater; they pop at the surface
export function bubbles(x, y, z, n = 3) {
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(sphere, bubbleMat); m.scale.setScalar(0.03 + Math.random() * 0.05);
    m.position.set(x + (Math.random() - 0.5) * 0.2, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.2); scene.add(m);
    parts.push({ m, vx: (Math.random() - 0.5) * 0.2, vy: 0.8 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.2, life: 6, kind: 'bubble', ph: Math.random() * 6 });
  }
}
// Loose car parts (bumpers, hoods, wheels) that tumble and then lie in the road for a while.
export const debrisList = [];
// How a loose part lies once it stops: on its flat side (a door or a wheel used to come to rest standing up, beside the
// car as if it were still on it). ax: its thinnest local axis; th: half that thickness; off: its middle along that axis.
const fbA = new THREE.Box3(), fbB = new THREE.Box3(), fmI = new THREE.Matrix4(), fmR = new THREE.Matrix4(), fUp = new THREE.Vector3(), fQ = new THREE.Quaternion(), Y1 = new THREE.Vector3(0, 1, 0);
function flat(m) {
  m.updateWorldMatrix(true, true); fmI.copy(m.matrixWorld).invert(); fbA.makeEmpty();
  m.traverse((o) => { if (!o.isMesh || !o.visible || o.isInstancedMesh) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); fbA.union(fbB.copy(g.boundingBox).applyMatrix4(fmR.multiplyMatrices(fmI, o.matrixWorld))); });
  if (fbA.isEmpty()) return { ax: 1, th: 0.05, off: 0 };
  const w = [0, 1, 2].map((k) => (fbA.max.getComponent(k) - fbA.min.getComponent(k)) * m.scale.getComponent(k)), ax = w[0] < w[1] && w[0] < w[2] ? 0 : w[2] < w[1] ? 2 : 1;
  return { ax, th: Math.min(0.4, w[ax] / 2), off: (fbA.max.getComponent(ax) + fbA.min.getComponent(ax)) / 2 * m.scale.getComponent(ax) };
}
// turn a part that has stopped onto its flat side, the short way round; true once it lies
function layDown(d, dt, gy) {
  fUp.set(0, 0, 0).setComponent(d.ax, 1).applyQuaternion(d.m.quaternion); const s = fUp.y < 0 ? -1 : 1; fUp.multiplyScalar(s);
  const a = fUp.angleTo(Y1), k = a < 0.02 ? 1 : Math.min(1, dt * (4 + 6 * (1.6 - Math.min(1.6, a))));
  fQ.setFromUnitVectors(fUp, Y1).multiply(d.m.quaternion); d.m.quaternion.slerp(fQ, k);
  d.m.position.y += (gy + d.th + 0.01 - s * d.off - d.m.position.y) * k;
  return k === 1;
}
export function debris(m, vx, vy, vz) {
  scene.add(m);
  debrisList.push({ m, vx, vy, vz, wx: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 8, life: 40, rest: false, ...flat(m) });
  if (debrisList.length > 40) { const d = debrisList.shift(); scene.remove(d.m); }
}
// A helicopter blown apart: two rotor blades and a handful of charred panels thrown out (vx, vz: how it was moving).
let wreckMat = null;
export function wreckDebris(x, y, z, vx = 0, vz = 0) {
  wreckMat = wreckMat || new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 1 });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(box, wreckMat), blade = i < 2;
    m.scale.set(blade ? 0.3 : 0.4 + Math.random() * 0.8, blade ? 0.06 : 0.08 + Math.random() * 0.3, blade ? 4 : 0.4 + Math.random() * 0.9);
    m.position.set(x, y + (blade ? 1.2 : 0.5), z); m.rotation.y = Math.random() * 6.3;
    debris(m, vx * 0.4 + (Math.random() - 0.5) * 18, 4 + Math.random() * 8, vz * 0.4 + (Math.random() - 0.5) * 18);
  }
}
// a part going back on its car (repair): stop treating it as debris
export function undebris(m) { const i = debrisList.findIndex((d) => d.m === m); if (i >= 0) debrisList.splice(i, 1); }
// Sparks thrown off metal grinding along a wall or the road: streaks lined up with how they fly, trailing the car.
export function scrapeSparks(x, y, z, vx, vz, n = 3) {
  for (let i = 0; i < n * 2; i++) { const k = rr(0.25, 0.85); emit({ ...hot, x, y, z, vx: vx * k + rr(-1.4, 1.4), vy: rr(0.4, 3.2), vz: vz * k + rr(-1.4, 1.4), size: rr(0.012, 0.024), len: 0.035, life: rr(0.2, 0.6), g: 12, gy: floorAt(x, z, y), bounce: 0.3, in: 100 }); }
}
// ---------- gunfight detail: bullet holes, wall blood, impact dust, shell casings ----------
function splatTex(kind) {
  const n = kind === 'hole' ? 64 : 256, h = n / 2, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), rad = (r0, r1, stops) => { const gr = g.createRadialGradient(h, h, r0, h, h, r1); for (const [q, col] of stops) gr.addColorStop(q, col); return gr; };
  const blob = (x, y, r, wob = 0.25, m = 14) => { g.beginPath(); const o = R() * 9; for (let i = 0; i <= m; i++) { const a = i / m * 6.2832, q = r * (1 + wob * (Math.sin(a * 3 + o) * 0.5 + Math.sin(a * 5 + o * 2) * 0.35 + Math.sin(a * 2 - o) * 0.4)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  if (kind === 'scorch') { // soot round a blast: rays thrown outwards, a pale burnt middle
    g.fillStyle = rad(0, h, [[0, 'rgba(44,38,32,0.7)'], [0.16, 'rgba(18,16,14,0.8)'], [0.45, 'rgba(20,18,16,0.5)'], [0.8, 'rgba(22,20,18,0.16)'], [1, 'rgba(30,28,25,0)']]); g.fillRect(0, 0, n, n);
    for (let k = 0; k < 90; k++) { const a = R() * 6.283, r0 = rr(0.2, 0.5) * h, r1 = r0 + rr(0.1, 0.45) * h, w = rr(1, 6); g.strokeStyle = `rgba(9,8,8,${rr(0.08, 0.3)})`; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(h + Math.cos(a) * r0, h + Math.sin(a) * r0); g.lineTo(h + Math.cos(a) * Math.min(r1, h - 4), h + Math.sin(a) * Math.min(r1, h - 4)); g.stroke(); }
  } else if (kind === 'hole') { // a hole with a chipped pale rim and hairline cracks
    g.fillStyle = rad(0, h * 0.95, [[0, 'rgba(40,38,36,0.55)'], [0.5, 'rgba(60,56,52,0.32)'], [1, 'rgba(60,56,52,0)']]); g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(196,188,174,0.85)'; blob(h, h, h * 0.4, 0.4, 18); g.fillStyle = 'rgba(120,112,102,0.9)'; blob(h, h, h * 0.29, 0.35, 16);
    g.strokeStyle = 'rgba(25,22,20,0.6)'; g.lineWidth = 1; for (let k = 0; k < 5; k++) { let a = R() * 6.283, x = h, y = h; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 4; i++) { a += rr(-0.5, 0.5); x += Math.cos(a) * h * 0.18; y += Math.sin(a) * h * 0.18; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(4,4,4,1)'; blob(h, h, h * 0.17, 0.25, 12);
  } else { // blood: a splash up a wall with thrown drops and runs, or a pool lying on the ground
    const pool = kind === 'pool', K = () => `rgba(${Math.round(rr(74, 112))},${Math.round(rr(2, 9))},${Math.round(rr(3, 10))},${pool ? 0.95 : 0.9})`;
    g.fillStyle = K(); if (pool) { blob(h, h, h * 0.66, 0.24, 40); for (let k = 0; k < 7; k++) { const a = R() * 6.283; blob(h + Math.cos(a) * h * 0.55, h + Math.sin(a) * h * 0.55, h * rr(0.1, 0.26), 0.3); } } else blob(h, h, h * 0.24, 0.5, 26);
    for (let k = 0; k < (pool ? 14 : 80); k++) { const a = R() * 6.283, d = (pool ? rr(0.72, 0.95) : 0.14 + 0.82 * Math.pow(R(), 0.8)) * h, s = pool ? rr(1, 4) : rr(1, 7) * (1.15 - d / h); g.fillStyle = K(); g.beginPath(); g.ellipse(h + Math.cos(a) * d, h + Math.sin(a) * d, s * rr(1, 2.8), s, a, 0, 7); g.fill(); }
    if (pool) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = rad(0, h * 0.8, [[0, 'rgba(38,0,2,0.55)'], [0.7, 'rgba(50,0,2,0.2)'], [1, 'rgba(150,20,16,0.25)']]); g.fillRect(0, 0, n, n); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const marks = {};
function markPool(kind, size) {
  if (marks[kind]) return marks[kind];
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: splatTex(kind), transparent: true, depthWrite: false, roughness: kind === 'hole' || kind === 'scorch' ? 0.95 : 0.3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), kind === 'scorch' ? 40 : 160);
  m.count = 0; m.frustumCulled = false; scene.add(m);
  return (marks[kind] = { m, i: 0 });
}
const mo = new THREE.Object3D(), nrm = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
// a mark on a surface at p facing along normal n (bullet hole or blood splatter)
export function mark(kind, p, n, scale = 1) {
  const pool = markPool(kind, kind === 'hole' ? 0.12 : kind === 'scorch' ? 5 : 0.9), cap = pool.m.instanceMatrix.count;
  nrm.set(n.x, n.y, n.z).normalize();
  mo.position.set(p.x + nrm.x * 0.01, p.y + nrm.y * 0.01, p.z + nrm.z * 0.01);
  mo.quaternion.setFromUnitVectors(zAxis, nrm); mo.rotateZ(Math.random() * 6.28);
  mo.scale.setScalar(scale * (0.8 + Math.random() * 0.5)); mo.updateMatrix();
  pool.m.setMatrixAt(pool.i, mo.matrix); pool.i = (pool.i + 1) % cap; pool.m.count = Math.max(pool.m.count, pool.i === 0 ? cap : pool.i);
  pool.m.instanceMatrix.needsUpdate = true;
}
// a bullet hitting something: kind 'wall' | 'ground' | 'metal' | 'water'
export function impact(p, n, kind) {
  if (kind === 'water') { snd.soundImpact(kind, p.x, p.z); waterSplash(p.x, p.z, 0.16); return; }
  snd.soundImpact(kind, p.x, p.z);
  if (kind === 'metal') { sparks(p.x, p.y, p.z, 12, n.x * 0.7, n.z * 0.7); return; }
  const G = kind === 'ground', c = G ? [0.42, 0.36, 0.28] : [0.72, 0.68, 0.6];
  for (let i = 0; i < amount(6); i++) { const k = rr(0.6, 3.4); emit({ x: p.x, y: p.y, z: p.z, vx: n.x * k + rr(-0.5, 0.5), vy: n.y * k + rr(0, 0.7), vz: n.z * k + rr(-0.5, 0.5), size: rr(0.07, 0.16), grow: rr(0.5, 1), life: rr(0.45, 1.1), col: c, a: 0.5, pic: R() * 4 | 0, drag: 4, windy: 1, spin: rr(-1, 1) }); } // the dust it knocks off
  for (let i = 0; i < amount(7); i++) emit({ x: p.x, y: p.y, z: p.z, vx: n.x * rr(1, 5) + rr(-2, 2), vy: n.y * rr(1, 5) + rr(0.4, 2.6), vz: n.z * rr(1, 5) + rr(-2, 2), size: rr(0.012, 0.04), life: rr(0.4, 1), col: c.map((v) => v * rr(0.5, 1)), pic: PIC.chip, g: 14, spin: rr(-20, 20), gy: floorAt(p.x, p.z, p.y), bounce: 0.3, in: 100 }); // and the chips
  if (!G && R() < 0.4) sparks(p.x, p.y, p.z, 3, n.x * 0.4, n.z * 0.4);
  mark('hole', p, n);
}
// brass flying out of the gun, bouncing on the ground
let casingGeo = null;
const casingMat = new THREE.MeshStandardMaterial({ color: 0xc89a3a, metalness: 0.9, roughness: 0.3 });
export function setCasingGeometry(g) { casingGeo = g; }
export function casing(p, side) {
  if (parts.length > 280) return;
  const m = new THREE.Mesh(casingGeo || box, casingMat); if (!casingGeo) m.scale.set(0.01, 0.02, 0.01);
  m.position.set(p.x, p.y, p.z); scene.add(m);
  parts.push({ m, vx: side.x * (1.5 + Math.random()) , vy: 1.6 + Math.random(), vz: side.z * (1.5 + Math.random()), life: 1.6, kind: 'casing', spin: 20 });
  snd.soundCasing(p.x, p.z); // the brass tinkling on the ground
}
// d (optional): the aim direction; the flash is a hot core plus a flame stretched along the barrel, a fresh size and
// twist each shot, and it always stays up for at least one drawn frame (at a low frame rate it used to vanish unseen)
export function muzzleFlash(p, d = null, big = 1) {
  const s = rr(0.3, 0.46) * big, F = { life: 0.055, a: 0, in: 400 };
  emit({ ...F, x: p.x, y: p.y, z: p.z, size: s, heat: 1.25, pic: PIC.star }, true); emit({ ...F, x: p.x, y: p.y, z: p.z, size: s * 2.6, heat: 0.42, pic: PIC.glow }, true);
  if (!d) return;
  emit({ ...F, x: p.x + d.x * s * 0.8, y: p.y + d.y * s * 0.8, z: p.z + d.z * s * 0.8, vx: d.x, vy: d.y, vz: d.z, size: s * 0.5, ln: s * rr(1.8, 2.6), heat: 1.2, pic: PIC.glow }, true);
  for (let i = 0; i < 2; i++) emit({ x: p.x + d.x * 0.15, y: p.y + d.y * 0.15, z: p.z + d.z * 0.15, vx: d.x * rr(1, 3) + rr(-0.2, 0.2), vy: d.y * 2 + rr(0.2, 0.6), vz: d.z * rr(1, 3) + rr(-0.2, 0.2), size: 0.09 * big, grow: 0.7, life: rr(0.4, 0.9), col: [0.7, 0.7, 0.72], a: 0.24, pic: PIC.wisp, drag: 4, windy: 1 }); // gun smoke
}

// Blood: a fine mist where the shot lands, and heavier drops that fly on and stain the ground where they fall.
export function blood(x, y, z, dx = 0, dz = 0, amount_ = 8) {
  for (let i = 0; i < 3; i++) emit({ x, y, z, vx: dx * rr(0.6, 2) + rr(-0.5, 0.5), vy: rr(0, 0.7), vz: dz * rr(0.6, 2) + rr(-0.5, 0.5), size: rr(0.12, 0.22), grow: 0.9, life: rr(0.25, 0.5), col: [0.3, 0.012, 0.014], a: 0.55, pic: PIC.mist, drag: 3 });
  for (let i = 0; i < amount_ * 1.6; i++) emit({ x, y, z, vx: dx * rr(0.5, 4.5) + rr(-1.6, 1.6), vy: rr(0.2, 3.4), vz: dz * rr(0.5, 4.5) + rr(-1.6, 1.6), size: rr(0.018, 0.05), len: 0.03, life: 1.6, g: 13, col: [0.26, 0.008, 0.01], a: 0.95, pic: PIC.drop, in: 100, gy: floorAt(x, z, y), land: R() < 0.35 ? dripLand : null });
}
const dripLand = (p) => { if (decals.length < 70) addDecal(p.x, p.z, rr(0.07, 0.22), 0); };
export function bloodPool(x, z, size = 1.2) { addDecal(x, z, 0.1, size); }
function addDecal(x, z, start, target) {
  if (!isLand(x, z)) return;
  const m = new THREE.Mesh(decalGeo, decalMat);
  m.position.set(x, groundHeight(x, z) + 0.01 + Math.random() * 0.01, z); m.rotation.y = Math.random() * 6.28; m.scale.setScalar(start);
  scene.add(m);
  decals.push({ m, target, life: 60 });
  if (decals.length > 80) { const d = decals.shift(); scene.remove(d.m); }
}

// 0.9.00 flamethrower: a stream of flame sprites out of the nozzle that slow, swell and burn out, the tail end curling up
export function flameJet(p, d, reach = 12, n = 3) {
  for (let i = 0; i < n + 1; i++) {
    const sp = reach * rr(2.1, 2.6) * (i === 0 ? 0.25 : 1), j = 0.09, k = R() * 0.25; // (the first one slow: the stream starts right at the nozzle)
    emit({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k, vx: (d.x + rr(-j, j)) * sp, vy: (d.y + rr(-j, j)) * sp, vz: (d.z + rr(-j, j)) * sp, size: 0.22, grow: 4.4, life: rr(0.55, 0.85), heat: 1.15, cool: 0.7, col: [0.07, 0.065, 0.06], a: 0.32, pic: R() < 0.5 ? PIC.fire : PIC.fire2, drag: 3.2, up: 4, spin: rr(-3, 3), in: 60 });
  }
  if (R() < 0.3) emit({ x: p.x + d.x * reach * 0.75, y: p.y + d.y * reach * 0.75 + 0.6, z: p.z + d.z * reach * 0.75, vy: 1.8, size: 1, grow: 1.8, life: 1.7, col: [0.08, 0.075, 0.07], a: 0.4, pic: R() * 3 | 0, drag: 1, windy: 1 });
}
// 0.9.00 taser: two thin blue wires to whoever it hit and a crackle of sparks there
const wireMat = new THREE.LineBasicMaterial({ color: 0x9fd8ff });
export function taserWire(a, b) {
  for (const o of [-0.03, 0.03]) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, a.y + o, a.z), new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.15 + o, (a.z + b.z) / 2), new THREE.Vector3(b.x, b.y + o, b.z)]);
    const l = new THREE.Line(g, wireMat); scene.add(l); tracers.push({ l, life: 1.2, frames: 2 });
  }
  sparks(b.x, b.y, b.z, 8);
}
// a round in flight: a thin line of light, brightest near the end it's heading for
// color: a tracer colour bought at the gun store (src/gunmods.js), which also lingers a little longer so it reads
const tcol = new THREE.Color();
export function tracer(a, b, color) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; let col = [1.7, 1.35, 0.75];
  if (color) { tcol.set(color); col = [tcol.r * 3 + 0.25, tcol.g * 3 + 0.25, tcol.b * 3 + 0.25]; }
  emit({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, vx: dx * 1e-4, vy: dy * 1e-4, vz: dz * 1e-4, size: color ? 0.028 : 0.018, ln: L, life: color ? 0.13 : 0.07, lit: 0, col, a: color ? 0.9 : 0.55, pic: PIC.streak, in: 400 }, true);
}

// size: 1 a car or a rocket; a crashing plane, a tank shell or a missile are bigger (a larger, longer fireball, more
// smoke and burning debris). On the ground it leaves a scorch mark; on the river it throws up a column of water.
export function explosion(x, y, z, size = 1) {
  const q = Math.sqrt(size), land = isLand(x, z), gy = land ? groundHeight(x, z) : WATER_Y, low = y - gy < 3, water = !land && low;
  // the flash, and a ring of dust (or spray) racing out along the ground
  emit({ x, y: y + 0.8, z, size: 13 * q, life: 0.13, heat: 1.3, a: 0, pic: PIC.flash, in: 400 }, true); emit({ x, y: y + 1, z, size: 26 * q, life: 0.3, heat: 0.55, a: 0, pic: PIC.glow, in: 400 }, true);
  if (low) {
    emit({ x, y: gy + 0.2, z, size: 30 * q, life: 0.9, heat: 0.4, a: 0, pic: PIC.glow, flat: true, in: 200 }, true); // its light on the ground
    emit({ x, y: gy + 0.15, z, size: 2 * q, grow: 62 * q, life: 0.32, col: [0.9, 0.88, 0.84], a: 0.35, pic: PIC.ring, flat: true, in: 100 }, true);
    const c = water ? [0.8, 0.85, 0.88] : [0.4, 0.35, 0.29], n = amount(20 * Math.min(1.6, q));
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rr(-0.15, 0.15), sp = rr(9, 19) * q; emit({ x: x + Math.cos(a) * q, y: gy + rr(0.2, 0.7), z: z + Math.sin(a) * q, vx: Math.cos(a) * sp, vy: rr(0.3, 1.8), vz: Math.sin(a) * sp, size: rr(1, 1.8) * q, grow: rr(1.6, 2.8) * q, life: rr(1.4, 2.8), col: c, a: 0.42, pic: R() * 3 | 0, drag: 3.4, windy: 1, spin: rr(-0.8, 0.8) }); }
  }
  // the fireball: a boil of flame that cools from white through orange into black smoke as it climbs
  for (let i = 0; i < amount(26 * Math.min(2, q)); i++) {
    const a = R() * 6.283, e = rr(-0.15, 1), o = Math.sqrt(Math.max(0, 1 - e * e)), sp = rr(3, 11) * q, k = rr(0.05, 0.15);
    emit({ x: x + rr(-0.6, 0.6) * q, y: y + 0.6 + rr(0, 0.9) * q, z: z + rr(-0.6, 0.6) * q, vx: Math.cos(a) * o * sp, vy: e * sp + 2.5, vz: Math.sin(a) * o * sp, size: rr(1.3, 2.4) * q, grow: rr(3, 5) * q, life: rr(1.6, 3.6) * (0.7 + 0.3 * q), heat: rr(0.95, 1.35), cool: rr(0.5, 1.05) * q, col: [k, k * 0.95, k * 0.92], a: 0.85, pic: R() < 0.5 ? PIC.fire : PIC.fire2, drag: 2.7, up: rr(2.5, 5), spin: rr(-1.3, 1.3), windy: 1, in: 30 }, i < 14);
  }
  // the column of smoke that stands over it afterwards
  for (let i = 0; i < amount(16 * Math.min(2.2, size)); i++) { const c = rr(0.06, 0.2); emit({ x: x + rr(-1.2, 1.2) * q, y: y + 1, z: z + rr(-1.2, 1.2) * q, wait: rr(0.15, 0.9), vx: rr(-0.8, 0.8), vy: rr(2.5, 7) * q, vz: rr(-0.8, 0.8), size: rr(1.4, 2.4) * q, grow: rr(1.2, 2) * q, life: rr(3, 6) * (0.75 + 0.25 * q), heat: R() < 0.4 ? 0.6 : 0, cool: 0.5, col: [c, c, c * 1.03], a: 0.72, pic: R() * 3 | 0, drag: 0.7, windy: 2.4, spin: rr(-0.5, 0.5) }); }
  // burning scraps on arcs, each with its glow; hot streaks; clods of earth
  for (let i = 0; i < amount(22 * Math.min(2, q)); i++) { const a = R() * 6.283, sp = rr(6, 22) * q; emit({ ...hot, x, y: y + 0.8, z, vx: Math.cos(a) * sp, vy: rr(4, 17) * q, vz: Math.sin(a) * sp, size: rr(0.03, 0.07) * q, len: 0.035, life: rr(0.6, 1.8), g: 14, drag: 0.5, gy: gy + 0.03, bounce: 0.3, in: 100 }); }
  for (let i = 0; i < amount(9 * Math.min(2.2, size)); i++) { const a = R() * 6.283, sp = rr(4, 13) * q; emit({ x, y: y + 1, z, vx: Math.cos(a) * sp, vy: rr(6, 13) * q, vz: Math.sin(a) * sp, size: rr(0.35, 0.8), grow: -0.15, life: rr(1, 2.1), heat: 1.1, cool: 2.6, col: [0.08, 0.075, 0.07], a: 0.55, pic: PIC.fire, g: 12, drag: 0.3, gy, in: 40 }); }
  if (low && !water) for (let i = 0; i < amount(26 * Math.min(1.6, q)); i++) { const a = R() * 6.283, sp = rr(2, 11) * q, k = rr(0.07, 0.2); emit({ x, y: gy + 0.3, z, vx: Math.cos(a) * sp, vy: rr(5, 14) * q, vz: Math.sin(a) * sp, size: rr(0.05, 0.22) * q, life: rr(1, 2.4), col: [k, k * 0.85, k * 0.7], pic: PIC.chip, g: 15, spin: rr(-14, 14), gy: gy + 0.03, bounce: 0.25, in: 100 }); }
  if (land) { if (low) mark('scorch', { x, y: gy + 0.03, z }, { x: 0, y: 1, z: 0 }, 1.6 * q); }
  else if (low) { // the river: a white column that hangs and falls back
    waterSplash(x, z, Math.min(1, 0.6 + size * 0.3));
    for (let i = 0; i < amount(26 * Math.min(1.8, q)); i++) emit({ x: x + rr(-1, 1) * q, y: WATER_Y + 0.4, z: z + rr(-1, 1) * q, vx: rr(-2.5, 2.5) * q, vy: rr(5, 17) * q, vz: rr(-2.5, 2.5) * q, size: rr(0.9, 1.8) * q, grow: rr(1, 2.2) * q, life: rr(1.2, 2.4), col: [0.86, 0.9, 0.93], a: 0.75, pic: R() < 0.5 ? PIC.mist : R() * 3 | 0, g: 10, drag: 0.35, gy: WATER_Y - 0.5, spin: rr(-1, 1) });
  }
}

// Fire that sits on a burning car until stopped.
export function startFire(obj) {
  const g = new THREE.Group(), car = !!obj.userData.parts; g.userData = { car, t: 0, sm: 0 };
  obj.add(g); fires.push(g); return g;
}
const fv = new THREE.Vector3();
function burnFires(dt) {
  for (const g of fires) {
    const U = g.userData, car = U.car; g.getWorldPosition(fv); const d = camera ? Math.hypot(fv.x - camera.position.x, fv.z - camera.position.z) : 0; if (d > 260) continue;
    const thin = d > 90 ? 0.4 : 1; U.t += dt * (car ? 34 : 22) * thin; U.sm += dt * (car ? 7 : 4) * thin;
    // a car burns hardest in the engine bay and along the cabin; anything else in a loose heap
    while (U.t > 1) { U.t--; const e = R() < 0.6; fv.set(rr(-0.75, 0.75), car ? rr(0.75, 1.15) : 0.35, car ? (e ? rr(0.7, 1.9) : rr(-1.4, 0.7)) : rr(-1, 1)); g.localToWorld(fv); emit({ x: fv.x, y: fv.y, z: fv.z, vx: rr(-0.3, 0.3), vy: rr(1.6, 3.4), vz: rr(-0.3, 0.3), size: rr(0.7, 1.3) * (car && e ? 1.35 : 1), grow: -0.5, life: rr(0.45, 0.85), heat: rr(0.8, 1.15), cool: 1, col: [0.05, 0.045, 0.04], a: 0.25, pic: R() < 0.7 ? (R() < 0.5 ? PIC.flame : PIC.flame2) : PIC.fire, rot: rr(-0.3, 0.3), spin: rr(-0.5, 0.5), windy: 0.6, drag: 0.6, in: 8 }); if (R() < 0.12) emit({ ...hot, x: fv.x, y: fv.y + 0.6, z: fv.z, vx: rr(-1, 1), vy: rr(2, 5), vz: rr(-1, 1), size: 0.02, len: 0.03, life: rr(0.8, 2), drag: 0.7, windy: 3, up: 1 }); }
    while (U.sm > 1) { U.sm--; fv.set(rr(-0.6, 0.6), car ? 1.8 : 1.2, car ? rr(-0.6, 1.6) : rr(-0.8, 0.8)); g.localToWorld(fv); const c = rr(0.04, 0.11); emit({ x: fv.x, y: fv.y, z: fv.z, vx: rr(-0.4, 0.4), vy: rr(2.2, 4), vz: rr(-0.4, 0.4), size: rr(0.8, 1.3), grow: rr(1, 1.7), life: rr(2.6, 4.6), col: [c, c, c * 1.04], a: 0.6, pic: R() * 3 | 0, spin: rr(-0.6, 0.6), drag: 0.35, windy: 2.6, in: 3 }); }
    if (R() < dt * 9) { fv.set(0, 1.3, car ? 0.9 : 0); g.localToWorld(fv); emit({ x: fv.x, y: fv.y, z: fv.z, size: rr(4, 5.5), life: 0.2, heat: 0.17, a: 0, pic: PIC.glow, in: 8 }); const gy = floorAt(fv.x, fv.z, fv.y); if (gy !== undefined) emit({ x: fv.x, y: gy + 0.12, z: fv.z, size: rr(11, 13), life: 0.22, heat: 0.2, a: 0, pic: PIC.glow, flat: true, in: 8 }); } // (and its light on the ground)
  }
}
export function stopFire(g) { if (!g) return; g.parent && g.parent.remove(g); const i = fires.indexOf(g); if (i >= 0) fires.splice(i, 1); }

export function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.kind === 'smoke') { p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; }
    else if (p.kind === 'bubble') { // wobble up and pop at the surface
      p.ph += dt * 9; p.m.position.x += (p.vx + Math.sin(p.ph) * 0.15) * dt; p.m.position.y += p.vy * dt; p.m.position.z += (p.vz + Math.cos(p.ph) * 0.15) * dt;
      if (p.m.position.y > WATER_Y - 0.03) p.life = 0;
    }
    else {
      p.vy -= 18 * dt;
      if (p.spin) { p.m.rotation.x += p.spin * dt; p.m.rotation.z += p.spin * 0.7 * dt; }
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.gy === undefined) p.gy = isLand(p.m.position.x, p.m.position.z) ? groundHeight(p.m.position.x, p.m.position.z) : WATER_Y; // (over water: the surface)
      if (p.m.position.y < p.gy + 0.05) {
        if (p.kind === 'casing' && p.vy < -1) { p.m.position.y = p.gy + 0.05; p.vy = -p.vy * 0.35; p.vx *= 0.5; p.vz *= 0.5; if (Math.random() < 0.3) snd.tink(); }
        else if (p.kind === 'casing') { p.m.position.y = p.gy + 0.02; p.vx = p.vy = p.vz = 0; p.spin = 0; }
        else p.life = 0;
      }
    }
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = debrisList.length - 1; i >= 0; i--) {
    const d = debrisList[i];
    d.life -= dt;
    if (d.life <= 0) { scene.remove(d.m); debrisList.splice(i, 1); continue; }
    if (d.rest) continue;
    if (d.lay !== undefined) { d.rest = layDown(d, dt, d.lay); continue; }
    d.vy -= 20 * dt;
    d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
    d.m.rotation.x += d.wx * dt; d.m.rotation.z += d.wz * dt;
    const pp = pushOutCircle(d.m.position.x, d.m.position.z, 0.3);
    if (pp.hit) { d.m.position.x = pp.x; d.m.position.z = pp.z; d.vx *= -0.4; d.vz *= -0.4; }
    const land = isLand(d.m.position.x, d.m.position.z);
    const gy = land ? groundHeight(d.m.position.x, d.m.position.z) + 0.15 : -1.5;
    if (d.m.position.y < gy) {
      d.m.position.y = gy; d.vy = -d.vy * 0.3; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wz *= 0.5;
      if (Math.abs(d.vy) < 0.8 && Math.hypot(d.vx, d.vz) < 0.5) { if (land) d.lay = gy - 0.15; else d.rest = true; }
    }
  }
  for (let i = decals.length - 1; i >= 0; i--) {
    const d = decals[i];
    if (d.target && d.m.scale.x < d.target) d.m.scale.setScalar(Math.min(d.target, d.m.scale.x + dt * 0.4));
    d.life -= dt;
    if (d.life <= 0) { scene.remove(d.m); decals.splice(i, 1); }
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].frames > 0) { tracers[i].frames--; continue; } // (updated before the frame it was made in is drawn)
    if (tracers[i].life <= 0) { scene.remove(tracers[i].l); if (!tracers[i].mesh) tracers[i].l.geometry.dispose(); tracers.splice(i, 1); }
  }
  updateGlass(dt); burnFires(dt); if (camera) updatePuffs(Math.min(dt, 0.1), camera);
  // burning cars crackle (the nearest three)
  if (fires.length) {
    const near = fires.map((g) => { g.getWorldPosition(firePos); return { g, x: firePos.x, z: firePos.z }; });
    if (near.length > 3) { const c = snd.listenerPos(); near.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); }
    for (const f of near.slice(0, 3)) snd.emit('fire' + f.g.id, 'amb_fire', { x: f.x, z: f.z, vol: 0.7, max: 70 });
  }
  snd.emitFlush();
}
const firePos = new THREE.Vector3();

// ---------- sound lives in sound.js (re-exported here, so callers keep using fx.soundX) ----------
// every effect material, so main.js can compile their shaders behind the loading screen (the first gunfight or
// explosion otherwise hitches while they compile); the explosion's own material is per-boom but shares this program
export const warmMats = () => [decalMat, casingMat, bubbleMat, wireMat];
// a little puff from the tailpipe (dark when flooring it, fire on a backfire)
export function exhaust(x, y, z, vx, vz, flame = false) {
  if (flame) emit({ x, y, z, vx: vx * 0.9, vy: 0.1, vz: vz * 0.9, size: 0.32, life: 0.09, heat: 1.1, a: 0, pic: PIC.flash, in: 200 });
  else emit({ x, y, z, vx: vx * 0.2 + rr(-0.2, 0.2), vy: rr(0.3, 0.6), vz: vz * 0.2 + rr(-0.2, 0.2), size: 0.14, grow: 0.9, life: 0.9, col: [0.5, 0.5, 0.51], a: 0.2, pic: PIC.wisp, windy: 1, drag: 1.4 });
}
