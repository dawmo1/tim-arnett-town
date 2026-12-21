// Visual + sound effects: blood, tracers, explosions, fire. All local-only.
import * as THREE from 'three';
import { isLand, groundHeight, pushOutCircle, WATER_Y } from './world.js';
import * as snd from './sound.js';
export * from './sound.js';

let scene;
const parts = [];     // flying particles
const decals = [];    // blood on the ground
const tracers = [];
const booms = [];
const fires = [];
const box = new THREE.BoxGeometry(1, 1, 1);
const bloodMat = new THREE.MeshLambertMaterial({ color: 0xa00000 });
const decalGeo = new THREE.CircleGeometry(1, 10); decalGeo.rotateX(-Math.PI / 2);
const decalMat = new THREE.MeshLambertMaterial({ color: 0x7a0000, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
const smokeMat = new THREE.MeshLambertMaterial({ color: 0x555555, transparent: true, opacity: 0.7 });
const sphere = new THREE.SphereGeometry(1, 10, 8);

let skids;
const SKIDS = 500;
let skidI = 0;
export function initFx(s) {
  scene = s;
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
const lightSmoke = new THREE.MeshLambertMaterial({ color: 0xdddddd, transparent: true, opacity: 0.55 });
export function smokePuff(x, y, z, light = false, size = 0.6) {
  if (parts.length > 260) return;
  const s = new THREE.Mesh(sphere, light ? lightSmoke : smokeMat);
  s.position.set(x, y, z); s.scale.setScalar(size);
  scene.add(s);
  parts.push({ m: s, vx: (Math.random() - 0.5) * 0.8, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 0.8, life: 1.4, kind: 'smoke' });
}
// An RPG's back-blast: a flash and a cone of smoke blown out behind the tube (d = the way the rocket went).
export function backBlast(p, d) {
  const m = new THREE.Mesh(sphere, flashMat);
  m.position.set(p.x - d.x * 0.3, p.y - d.y * 0.3, p.z - d.z * 0.3); m.scale.setScalar(0.28);
  scene.add(m);
  tracers.push({ l: m, life: 0.06, mesh: true, frames: 2 });
  for (let i = 0; i < 9 && parts.length < 280; i++) {
    const s = new THREE.Mesh(sphere, i < 4 ? smokeMat : lightSmoke), k = 0.2 + i * 0.22, sp = 1.5 + Math.random() * 2.5;
    s.position.set(p.x - d.x * k, p.y - d.y * k, p.z - d.z * k); s.scale.setScalar(0.25 + i * 0.06);
    scene.add(s);
    parts.push({ m: s, vx: -d.x * sp + (Math.random() - 0.5) * 1.5, vy: -d.y * sp + 0.4 + Math.random() * 0.6, vz: -d.z * sp + (Math.random() - 0.5) * 1.5, life: 0.9 + Math.random() * 0.6, kind: 'smoke' });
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
// ---------- flames: soft additive sprites that flicker (burning cars, fires, licks from a dying engine) ----------
let flameTex = null;
function flameMat() {
  if (!flameTex) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 44, 1, 16, 40, 30);
    gr.addColorStop(0, 'rgba(255,250,215,1)'); gr.addColorStop(0.25, 'rgba(255,196,80,0.95)'); gr.addColorStop(0.55, 'rgba(255,96,16,0.55)'); gr.addColorStop(1, 'rgba(180,30,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(16, 0); g.bezierCurveTo(30, 26, 32, 50, 16, 64); g.bezierCurveTo(0, 50, 2, 26, 16, 0); g.fill();
    flameTex = new THREE.CanvasTexture(c); flameTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffffff, fog: true });
}
let FLAME = null;
const flame = () => FLAME || (FLAME = flameMat());
function flameLick(x, y, z, size) {
  if (parts.length > 260) return;
  const s = new THREE.Sprite(flame()); s.position.set(x, y, z); s.scale.set(size * 0.6, size, 1); scene.add(s);
  parts.push({ m: s, vx: 0, vy: 1.6, vz: 0, life: 0.3, kind: 'smoke' });
}
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffe082 });
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
const glassMat = new THREE.MeshLambertMaterial({ color: 0xcfefff, transparent: true, opacity: 0.8 });
export function sparks(x, y, z, n = 10, dx = 0, dz = 0) {
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, sparkMat); m.scale.set(0.05, 0.05, 0.2);
    m.position.set(x, y, z); scene.add(m);
    parts.push({ m, vx: dx * 4 + (Math.random() - 0.5) * 9, vy: 1 + Math.random() * 4, vz: dz * 4 + (Math.random() - 0.5) * 9, life: 0.35 + Math.random() * 0.3, kind: 'spark' });
  }
}
const dropMat = new THREE.MeshBasicMaterial({ color: 0xc8d6e0, transparent: true, opacity: 0.55, depthWrite: false });
// Spray thrown up by a tire through a puddle.
export function splash(x, y, z, vx, vz, n = 4) {
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, dropMat); m.scale.setScalar(0.06 + Math.random() * 0.06);
    m.position.set(x, y + 0.1, z); scene.add(m);
    parts.push({ m, vx: vx * 0.3 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2.5, vz: vz * 0.3 + (Math.random() - 0.5) * 3, life: 0.6, kind: 'spark' });
  }
}
// Water thrown up where something hits it or a swimmer's arm comes over (size 0..1); drops fall back to the surface
export function waterSplash(x, z, size = 0.5) {
  const n = Math.round(3 + size * 14), y = WATER_Y;
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, dropMat); m.scale.setScalar(0.05 + Math.random() * (0.05 + size * 0.08));
    const a = Math.random() * Math.PI * 2, r = Math.random() * (0.2 + size * 0.5);
    m.position.set(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); scene.add(m);
    parts.push({ m, vx: Math.cos(a) * (0.5 + size * 2.5) * Math.random(), vy: 1.5 + size * 5 * Math.random(), vz: Math.sin(a) * (0.5 + size * 2.5) * Math.random(), life: 0.9, kind: 'drop' });
  }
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
export function glass(x, y, z, n = 12) {
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, glassMat); const s = 0.04 + Math.random() * 0.08; m.scale.set(s, 0.01, s);
    m.position.set(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5)); scene.add(m);
    parts.push({ m, vx: (Math.random() - 0.5) * 5, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 5, life: 6, kind: 'glass' });
  }
}
// Loose car parts (bumpers, hoods, wheels) that tumble and then lie in the road for a while.
export const debrisList = [];
export function debris(m, vx, vy, vz) {
  scene.add(m);
  debrisList.push({ m, vx, vy, vz, wx: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 8, life: 40, rest: false });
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
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, sparkMat); m.scale.set(0.03, 0.03, 0.3 + Math.random() * 0.3);
    const k = 0.3 + Math.random() * 0.5, svx = vx * k + (Math.random() - 0.5) * 2, svz = vz * k + (Math.random() - 0.5) * 2;
    m.position.set(x, y, z); m.rotation.y = Math.atan2(svx, svz); scene.add(m);
    parts.push({ m, vx: svx, vy: 0.5 + Math.random() * 2.5, vz: svz, life: 0.2 + Math.random() * 0.25, kind: 'spark' });
  }
}
// ---------- gunfight detail: bullet holes, wall blood, impact dust, shell casings ----------
function splatTex(kind) {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  if (kind === 'scorch') { // soot round a blast, ragged at the edge
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31); gr.addColorStop(0, 'rgba(8,8,8,0.95)'); gr.addColorStop(0.45, 'rgba(18,16,14,0.8)'); gr.addColorStop(1, 'rgba(30,28,25,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(10,10,10,0.6)';
    for (let k = 0; k < 10; k++) { const a = Math.random() * 7, r = 14 + Math.random() * 12; g.beginPath(); g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 2 + Math.random() * 4, 0, 7); g.fill(); }
  } else if (kind === 'hole') {
    let gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.18, 'rgba(10,10,10,1)'); gr.addColorStop(0.3, 'rgba(60,60,60,0.7)'); gr.addColorStop(1, 'rgba(60,60,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
  } else {
    g.fillStyle = 'rgba(110,0,0,0.92)';
    for (let k = 0; k < 14; k++) { const a = Math.random() * 7, r = Math.random() * 18; g.beginPath(); g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 3 + Math.random() * 9, 0, 7); g.fill(); }
    for (let k = 0; k < 7; k++) { const a = Math.random() * 7; g.beginPath(); g.ellipse(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22, 1.5, 4, a, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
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
const dustMat = new THREE.MeshLambertMaterial({ color: 0xb8ae9c, transparent: true, opacity: 0.32, depthWrite: false });
// a bullet hitting something: kind 'wall' | 'ground' | 'metal'
export function impact(p, n, kind) {
  snd.soundImpact(kind, p.x, p.z);
  if (kind === 'metal') { sparks(p.x, p.y, p.z, 6, n.x * 0.5, n.z * 0.5); return; }
  for (let i = 0; i < 4 && parts.length < 300; i++) {
    const s = new THREE.Mesh(sphere, dustMat); s.position.set(p.x, p.y, p.z); s.scale.setScalar(0.025 + Math.random() * 0.025); scene.add(s);
    parts.push({ m: s, vx: n.x * 1.2 + (Math.random() - 0.5) * 0.6, vy: n.y * 1.2 + 0.3 + Math.random() * 0.4, vz: n.z * 1.2 + (Math.random() - 0.5) * 0.6, life: 0.4, kind: 'smoke' });
  }
  for (let i = 0; i < 3 && parts.length < 300; i++) {
    const m = new THREE.Mesh(box, dustMat); m.scale.setScalar(0.025); m.position.set(p.x, p.y, p.z); scene.add(m);
    parts.push({ m, vx: n.x * 3 + (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: n.z * 3 + (Math.random() - 0.5) * 3, life: 0.5, kind: 'spark' });
  }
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
const flashGeo = new THREE.OctahedronGeometry(1, 0);
export function muzzleFlash(p, d = null, big = 1) {
  const m = new THREE.Mesh(sphere, flashMat);
  m.position.set(p.x, p.y, p.z); m.scale.setScalar((0.1 + Math.random() * 0.06) * big);
  scene.add(m);
  tracers.push({ l: m, life: 0.05, mesh: true, frames: 2 });
  if (d) {
    const f = new THREE.Mesh(flashGeo, flashMat), s = (0.08 + Math.random() * 0.05) * big;
    f.position.set(p.x + d.x * s * 1.6, p.y + d.y * s * 1.6, p.z + d.z * s * 1.6);
    f.lookAt(p.x + d.x * 2, p.y + d.y * 2, p.z + d.z * 2); f.rotateZ(Math.random() * Math.PI);
    f.scale.set(s * 0.9, s * 0.9, s * (2.6 + Math.random() * 1.4));
    scene.add(f); tracers.push({ l: f, life: 0.04, mesh: true, frames: 2 });
  }
}

export function blood(x, y, z, dx = 0, dz = 0, amount = 8) {
  for (let i = 0; i < amount; i++) {
    const m = new THREE.Mesh(box, bloodMat);
    const s = 0.05 + Math.random() * 0.08; m.scale.set(s, s, s);
    m.position.set(x, y, z); scene.add(m);
    parts.push({ m, vx: dx * 3 + (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: dz * 3 + (Math.random() - 0.5) * 4, life: 1.2, kind: 'blood' });
  }
}
export function bloodPool(x, z, size = 1.2) { addDecal(x, z, 0.1, size); }
function addDecal(x, z, start, target) {
  if (!isLand(x, z)) return;
  const m = new THREE.Mesh(decalGeo, decalMat);
  m.position.set(x, groundHeight(x, z) + 0.01 + Math.random() * 0.01, z); m.scale.setScalar(start);
  scene.add(m);
  decals.push({ m, target, life: 60 });
  if (decals.length > 80) { const d = decals.shift(); scene.remove(d.m); }
}

// 0.9.00 flamethrower: a stream of flame sprites out of the nozzle that slow, swell and burn out, the tail end curling up
export function flameJet(p, d, reach = 12, n = 3) {
  for (let i = 0; i < n && parts.length < 330; i++) {
    const s = new THREE.Sprite(flame()), sp = reach * (2.1 + Math.random() * 0.5) * (i === 0 ? 0.25 : 1), j = 0.09; // (the first one slow: the stream starts right at the nozzle)
    const k = Math.random() * 0.25; s.position.set(p.x + d.x * k, p.y + d.y * k, p.z + d.z * k);
    s.scale.set(0.25, 0.3, 1); scene.add(s);
    parts.push({ m: s, vx: (d.x + (Math.random() - 0.5) * j) * sp, vy: (d.y + (Math.random() - 0.5) * j) * sp, vz: (d.z + (Math.random() - 0.5) * j) * sp, life: 0.5 + Math.random() * 0.12, kind: 'jet', g: 0.25 + Math.random() * 0.2 });
  }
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
const lineMat = new THREE.LineBasicMaterial({ color: 0xfff3a0 });
// color: a tracer colour bought at the gun store (src/gunmods.js), which also lingers a little longer so it reads
const tracerMats = new Map();
export function tracer(a, b, color) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z)]);
  let m = lineMat;
  if (color) { m = tracerMats.get(color); if (!m) { m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }); tracerMats.set(color, m); } }
  const l = new THREE.Line(g, m);
  scene.add(l); tracers.push({ l, life: color ? 0.1 : 0.06, frames: color ? 4 : 2 });
}

// size: 1 a car or a rocket; a crashing plane, a tank shell or a missile are bigger (a larger, longer fireball, more
// smoke and burning debris). On the ground it leaves a scorch mark; on the river it throws up a column of water.
export function explosion(x, y, z, size = 1) {
  const m = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 1 }));
  m.position.set(x, y + 1, z); scene.add(m);
  booms.push({ m, t: 0, s: size });
  if (size > 1.2) { // a second, darker fireball rolling up out of the first
    const m2 = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 1 }));
    m2.position.set(x, y + 1 + size, z); scene.add(m2);
    booms.push({ m: m2, t: -0.08, s: size * 0.8 });
  }
  const ns = Math.round(14 * Math.min(2.5, size)), nd = Math.round(12 * Math.min(2.5, size));
  for (let i = 0; i < ns && parts.length < 320; i++) {
    const s = new THREE.Mesh(sphere, smokeMat);
    s.position.set(x + (Math.random() - 0.5) * 3 * size, y + 1, z + (Math.random() - 0.5) * 3 * size); s.scale.setScalar((0.8 + Math.random()) * Math.sqrt(size));
    scene.add(s);
    parts.push({ m: s, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3 * size, vz: (Math.random() - 0.5) * 3, life: 2.5 + size * 0.8, kind: 'smoke' });
  }
  for (let i = 0; i < nd && parts.length < 340; i++) {
    const d = new THREE.Mesh(box, fireMat); d.scale.setScalar(0.2 + Math.random() * 0.25);
    d.position.set(x, y + 1, z); scene.add(d);
    parts.push({ m: d, vx: (Math.random() - 0.5) * 16 * Math.sqrt(size), vy: 4 + Math.random() * 8 * Math.sqrt(size), vz: (Math.random() - 0.5) * 16 * Math.sqrt(size), life: 1.2 + size * 0.2, kind: 'debris' });
  }
  if (isLand(x, z)) { const gy = groundHeight(x, z); if (y - gy < 3) mark('scorch', { x, y: gy + 0.03, z }, { x: 0, y: 1, z: 0 }, 1.4 * Math.sqrt(size)); }
  else if (y < WATER_Y + 3) waterSplash(x, z, Math.min(1, 0.6 + size * 0.3));
}

// Fire that sits on a burning car until stopped.
export function startFire(obj) {
  const g = new THREE.Group(), car = !!obj.userData.parts;
  // a car burns hardest in the engine bay and along the cabin; anything else in a loose heap
  for (let i = 0; i < (car ? 9 : 6); i++) {
    const f = new THREE.Sprite(flame()), z = car ? 1.4 - i * 0.32 : (Math.random() - 0.5) * 2;
    f.position.set((Math.random() - 0.5) * 1.1, car ? 1.0 + Math.random() * 0.3 : 0.6, z);
    f.userData.k = car ? (i < 4 ? 1.5 : 1.0) : 1.2; f.userData.ph = Math.random() * 10; f.userData.y0 = f.position.y;
    g.add(f);
  }
  obj.add(g); fires.push(g);
  return g;
}
export function stopFire(g) { if (!g) return; g.parent && g.parent.remove(g); const i = fires.indexOf(g); if (i >= 0) fires.splice(i, 1); }

export function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.kind === 'jet') { // flame: slows, swells, rises a little, burns out
      const f = Math.exp(-dt * 3.2); p.vx *= f; p.vz *= f; p.vy = p.vy * f + dt * 9 * p.g;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      const k = Math.min(1, (0.62 - p.life) / 0.6); p.m.scale.set(0.25 + k * 1.9, 0.3 + k * 2.3, 1);
      if (p.life < 0.12 && !p.sm && Math.random() < 0.35) { p.sm = 1; smokePuff(p.m.position.x, p.m.position.y + 0.3, p.m.position.z, false, 0.5); }
    }
    else if (p.kind === 'smoke') { p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.scale.multiplyScalar(1 + dt * 0.6); }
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
        if (p.kind === 'blood' && Math.random() < 0.5) addDecal(p.m.position.x, p.m.position.z, 0.15 + Math.random() * 0.25, 0);
        if (p.kind === 'glass') { p.m.position.y = p.gy + 0.06; p.vx = p.vy = p.vz = 0; }
        else if (p.kind === 'casing' && p.vy < -1) { p.m.position.y = p.gy + 0.05; p.vy = -p.vy * 0.35; p.vx *= 0.5; p.vz *= 0.5; if (Math.random() < 0.3) snd.tink(); }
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
    d.vy -= 20 * dt;
    d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
    d.m.rotation.x += d.wx * dt; d.m.rotation.z += d.wz * dt;
    const pp = pushOutCircle(d.m.position.x, d.m.position.z, 0.3);
    if (pp.hit) { d.m.position.x = pp.x; d.m.position.z = pp.z; d.vx *= -0.4; d.vz *= -0.4; }
    const land = isLand(d.m.position.x, d.m.position.z);
    const gy = land ? groundHeight(d.m.position.x, d.m.position.z) + 0.15 : -1.5;
    if (d.m.position.y < gy) {
      d.m.position.y = gy; d.vy = -d.vy * 0.3; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wz *= 0.5;
      if (Math.abs(d.vy) < 0.8 && Math.hypot(d.vx, d.vz) < 0.5) { d.rest = true; d.m.rotation.x = Math.round(d.m.rotation.x / Math.PI) * Math.PI; d.m.rotation.z = Math.round(d.m.rotation.z / Math.PI) * Math.PI; }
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
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i]; b.t += dt;
    const bs = b.s || 1, bt = Math.max(0, b.t) / Math.sqrt(bs);
    b.m.visible = b.t >= 0;
    b.m.scale.setScalar((1 + bt * 14) * Math.sqrt(bs));
    b.m.material.opacity = Math.max(0, 1 - bt * 2.2);
    if (bt > 0.5) { scene.remove(b.m); b.m.material.dispose(); booms.splice(i, 1); }
  }
  const ft = performance.now() / 1000;
  for (const g of fires) g.children.forEach((f) => { const k = f.userData.k || 1, ph = f.userData.ph || 0, s = k * (0.75 + 0.25 * Math.sin(ft * 11 + ph) + Math.random() * 0.25); f.scale.set(s * 0.65, s * 1.5, 1); f.position.y = (f.userData.y0 ?? 1.2) + s * 0.45; });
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
const exhaustMat = new THREE.MeshLambertMaterial({ color: 0x9a9a9a, transparent: true, opacity: 0.35, depthWrite: false });
// every effect material, so main.js can compile their shaders behind the loading screen (the first gunfight or
// explosion otherwise hitches while they compile); the explosion's own material is per-boom but shares this program
export const warmMats = () => [flame(), bloodMat, decalMat, fireMat, smokeMat, flashMat, sparkMat, glassMat, dropMat, dustMat, casingMat, exhaustMat, lineMat, new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 1 })];
// a little puff from the tailpipe (dark when flooring it, fire on a backfire)
export function exhaust(x, y, z, vx, vz, flame = false) {
  if (parts.length > 270) return;
  const s = new THREE.Mesh(sphere, flame ? fireMat : exhaustMat); s.position.set(x, y, z); s.scale.setScalar(flame ? 0.12 : 0.08); scene.add(s);
  parts.push({ m: s, vx: vx * 0.2 + (Math.random() - 0.5) * 0.4, vy: 0.3 + Math.random() * 0.3, vz: vz * 0.2 + (Math.random() - 0.5) * 0.4, life: flame ? 0.12 : 0.8, kind: 'smoke' });
}

