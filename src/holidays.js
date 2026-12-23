// Holidays by the real date in Central time (Phase 10, ACT-28). Everything is built only round the player and drawn
// instanced (a few draws each), so a holiday costs next to nothing away from it.
// - December: Christmas lights downtown (bulb strings slung across the streets of each town's middle, lit at dusk) and
//   a big lit tree in the plaza by the Dillon Memorial at the foot of Main St, Davenport.
// - July 3-4: fireworks over the river between downtown Davenport and Rock Island after dark (Red, White & Boom's spot).
// - October 20-31: jack-o'-lanterns on house porches (lit at night) and some townspeople in costumes.
// The admin console's `holiday <xmas|july4|halloween|auto|none>` forces one on this screen, for testing.
import * as THREE from 'three';
import * as W from './world.js';
import { G } from './city/data.js';
import { builtTiles } from './city/stream.js';
import { sky } from './daynight.js';
import { registerProp } from './character.js';
import { soundBoom } from './sound.js';

const CT = 6 * 3600000;
export const hol = { force: null, now: '' };
export const setForce = (h) => { hol.force = h || null; };
export function holidayAt(ms) {
  if (hol.force) return hol.force === 'none' ? '' : hol.force;
  const d = new Date(ms - CT), m = d.getUTCMonth(), day = d.getUTCDate();
  if (m === 11) return 'xmas';
  if (m === 6 && (day === 3 || day === 4)) return 'july4';
  if (m === 9 && day >= 20) return 'halloween';
  return '';
}
const hash = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
let scene = null;
export function initHolidays(s) { scene = s; }

// ---------- materials (prewarmed) ----------
let M = null;
function mats() {
  if (M) return M;
  const glow = (c) => { const k = document.createElement('canvas'); k.width = k.height = 32; const g = k.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.35, c); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const face = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'); g.fillStyle = '#ffd060';
    g.beginPath(); g.moveTo(14, 26); g.lineTo(26, 26); g.lineTo(20, 14); g.fill(); g.beginPath(); g.moveTo(38, 26); g.lineTo(50, 26); g.lineTo(44, 14); g.fill();
    g.beginPath(); g.moveTo(28, 36); g.lineTo(36, 36); g.lineTo(32, 30); g.fill();
    g.beginPath(); g.moveTo(10, 42); for (let i = 0; i <= 6; i++) g.lineTo(10 + i * 7.3, i % 2 ? 50 : 44); g.lineTo(54, 56); g.quadraticCurveTo(32, 64, 10, 56); g.fill();
    const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  M = {
    bulb: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), // (instance colours: the bulbs)
    wire: new THREE.MeshBasicMaterial({ color: 0x1a1c18 }),
    halo: new THREE.SpriteMaterial({ map: glow('rgba(255,220,150,0.6)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    tree: new THREE.MeshStandardMaterial({ color: 0x1d4a26, roughness: 0.9 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 }),
    star: new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }),
    pumpkin: new THREE.MeshStandardMaterial({ color: 0xe0761c, roughness: 0.7, emissive: 0x000000 }),
    stem: new THREE.MeshStandardMaterial({ color: 0x4d5a22, roughness: 1 }),
    face: new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, toneMapped: false }),
    spark: new THREE.PointsMaterial({ size: 6.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false }),
    hat: new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 0.8 }),
    sheet: new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.9 }),
  };
  return M;
}
export function warmMats() { return Object.values(mats()); }

// ---------- Christmas ----------
const TREE = { x: 167, z: 383 }; // the plaza at the foot of Main St, Davenport (by the Dillon Memorial, 167, 400)
const DOWNTOWNS = ['Davenport', 'Rock Island', 'Moline', 'Bettendorf', 'East Moline', 'Geneseo', 'Le Claire', 'Silvis', 'Milan', 'Colona', 'Port Byron'];
const XCOL = [0xff3b30, 0x34c759, 0x2f7bff, 0xffd60a, 0xffffff, 0xff9f0a];
let xmas = null; // { group, at: { x, z } }
const SPH = new THREE.SphereGeometry(1, 6, 4);
function townCentre(px, pz) {
  let best = null, bd = 700;
  for (const t of W.places?.towns || []) { if (!DOWNTOWNS.includes(t.name)) continue; const d = Math.hypot(t.x - px, t.z - pz); if (d < bd) { bd = d; best = t; } }
  if (Math.hypot(TREE.x - px, TREE.z - pz) < 500) best = best || { name: 'Davenport', x: 0, z: 0 };
  return best;
}
function buildXmas(px, pz) {
  mats();
  const g = new THREE.Group(); g.name = 'xmas';
  const bulbs = [], wires = [];
  // strings across the streets, about every 22 m, tied to a building's wall at both ends (Dain, 2026-12-23: strung kerb to
  // kerb they hung in the air on streets of houses): both walls within 7 m of the kerb, or no string
  const seen = new Set();
  for (const id of W.edgesNear ? W.edgesNear(px, pz, 260) : []) {
    if (seen.has(id)) continue; seen.add(id);
    const e = G.edges[id];
    if (!e || e.bridge || !['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(e.cls) || e.width < 6) continue;
    const pts = e.pts, n = e.cum.length;
    for (let s = 11; s < e.len - 8; s += 22) {
      let i = 1; while (i < n - 1 && e.cum[i] < s) i++;
      const t = (s - e.cum[i - 1]) / ((e.cum[i] - e.cum[i - 1]) || 1), ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1];
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (Math.hypot(x - px, z - pz) > 260 || W.noGo(x, z)) continue;
      const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L, half = e.width / 2 + 0.6;
      const y0 = W.groundHeight(x, z) + 6.2, sag = 0.9;
      const wall = (k) => { const r = half + 7, d = Math.min(W.rayBuildings(x, y0, z, nx * k, 0, nz * k, r), W.rayBuildings(x, y0 + 0.5, z, nx * k, 0, nz * k, r)); return d < half - 0.4 || d > r - 0.1 ? 0 : d; };
      const w0 = wall(1), w1 = w0 && wall(-1); if (!w1) continue;
      const p0 = { x: x + nx * w0, z: z + nz * w0 }, p1 = { x: x - nx * w1, z: z - nz * w1 };
      const N = Math.max(6, Math.round((w0 + w1) / 0.75)), ci = Math.floor(hash(x, z) * 3);
      for (let k = 0; k <= N; k++) {
        const u = k / N, y = y0 - sag * 4 * u * (1 - u);
        bulbs.push([p0.x + (p1.x - p0.x) * u, y - 0.1, p0.z + (p1.z - p0.z) * u, XCOL[(k + ci) % XCOL.length]]);
      }
      wires.push([p0, p1, y0, sag]);
      if (bulbs.length > 5000) break;
    }
  }
  if (bulbs.length) {
    const im = new THREE.InstancedMesh(SPH, M.bulb, bulbs.length), m4 = new THREE.Matrix4(), c = new THREE.Color();
    bulbs.forEach((b, i) => { m4.makeScale(0.07, 0.09, 0.07).setPosition(b[0], b[1], b[2]); im.setMatrixAt(i, m4); im.setColorAt(i, c.setHex(b[3])); });
    im.frustumCulled = false; g.add(im);
    // the wires: thin boxes along each span's chord in four pieces (close enough to the sag)
    const box = new THREE.BoxGeometry(1, 1, 1), wm = new THREE.InstancedMesh(box, M.wire, wires.length * 4), q = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3();
    let j = 0;
    for (const [p0, p1, y0, sag] of wires) for (let k = 0; k < 4; k++) {
      const u0 = k / 4, u1 = (k + 1) / 4, y = (u) => y0 - sag * 4 * u * (1 - u);
      const a = new THREE.Vector3(p0.x + (p1.x - p0.x) * u0, y(u0), p0.z + (p1.z - p0.z) * u0), b = new THREE.Vector3(p0.x + (p1.x - p0.x) * u1, y(u1), p0.z + (p1.z - p0.z) * u1);
      v.subVectors(b, a); const l = v.length(); q.setFromUnitVectors(up.set(1, 0, 0), v.normalize());
      m4.compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(l, 0.025, 0.025)); wm.setMatrixAt(j++, m4);
    }
    wm.frustumCulled = false; g.add(wm);
  }
  // the tree
  if (Math.hypot(TREE.x - px, TREE.z - pz) < 450) {
    const gy = W.groundHeight(TREE.x, TREE.z), t = new THREE.Group();
    t.position.set(TREE.x, gy, TREE.z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2, 8), M.trunk); trunk.position.y = 1; t.add(trunk);
    for (let k = 0; k < 6; k++) { const r = 4.2 - k * 0.65, c = new THREE.Mesh(new THREE.ConeGeometry(r, 3.2, 14), M.tree); c.position.y = 2.6 + k * 1.9; c.castShadow = true; t.add(c); }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), M.star); star.position.y = 14.6; t.add(star);
    const N = 260, im = new THREE.InstancedMesh(SPH, M.bulb, N), m4 = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < N; i++) { const u = i / N, y = 2 + u * 11.5, r = (4.3 - u * 4) * 0.98, a = i * 2.399; m4.makeScale(0.11, 0.11, 0.11).setPosition(Math.cos(a) * r, y, Math.sin(a) * r); im.setMatrixAt(i, m4); im.setColorAt(i, c.setHex(XCOL[i % XCOL.length])); }
    t.add(im);
    g.add(t);
  }
  scene.add(g);
  return { group: g, at: { x: px, z: pz }, n: builtTiles.size, t: performance.now() };
}

// ---------- Halloween ----------
let porch = null; // { group, at }
function buildHalloween(px, pz) {
  mats();
  const list = [];
  for (const rec of builtTiles.values()) {
    const t = rec.t; if (!rec.doors || Math.abs(t.ox + 100 - px) > 260 || Math.abs(t.oz + 100 - pz) > 260) continue;
    for (const d of rec.doors) {
      const h = d.house; if (!h || hash(h.x, h.z) > 0.55 || Math.hypot(h.x - px, h.z - pz) > 200) continue;
      const side = hash(h.z, h.x) < 0.5 ? -1 : 1, n = hash(h.x * 2, h.z) < 0.3 ? 2 : 1;
      for (let k = 0; k < n; k++) list.push({ x: h.x + h.ux * side * (0.85 + k * 0.5) + h.ox * 0.2, y: h.y, z: h.z + h.uz * side * (0.85 + k * 0.5) + h.oz * 0.2, h: Math.atan2(h.ox, h.oz), s: 0.85 + hash(h.x + k, h.z) * 0.4 });
      if (list.length > 600) break;
    }
  }
  const g = new THREE.Group(); g.name = 'halloween';
  if (list.length) {
    const body = new THREE.InstancedMesh(SPH, M.pumpkin, list.length), stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 5), M.stem, list.length);
    const face = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.3), M.face, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((p, i) => {
      const r = 0.25 * p.s;
      q.setFromEuler(e.set(0, p.h, 0));
      m4.compose(new THREE.Vector3(p.x, p.y + r * 0.8, p.z), q, new THREE.Vector3(r * 1.15, r * 0.85, r * 1.15)); body.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(p.x, p.y + r * 1.65 + 0.04, p.z), q, new THREE.Vector3(1, 1, 1)); stem.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(p.x + Math.sin(p.h) * r * 1.12, p.y + r * 0.8, p.z + Math.cos(p.h) * r * 1.12), q, new THREE.Vector3(p.s * 0.9, p.s * 0.9, 1)); face.setMatrixAt(i, m4);
    });
    body.castShadow = true;
    g.add(body, stem, face);
    g.userData.face = face;
  }
  scene.add(g);
  return { group: g, at: { x: px, z: pz } };
}
// costumes: a witch's hat, a pumpkin head or a sheet ghost, on about one walker in eight (from their seed, so mirrored
// walkers match)
let costumesReady = false;
function costumeProps() {
  if (costumesReady) return; costumesReady = true; mats();
  registerProp('xwitch', ['head', [0, 0.16, 0], [0, 0, 0]], () => { const o = new THREE.Group(); const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), M.hat); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 14), M.hat); cone.position.y = 0.19; cone.rotation.z = 0.12; o.add(brim, cone); return o; });
  registerProp('xpumpkin', ['head', [0, 0.06, 0], [0, 0, 0]], () => { const o = new THREE.Group(); const b = new THREE.Mesh(SPH, M.pumpkin); b.scale.set(0.2, 0.17, 0.2); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.24), M.face); f.position.z = 0.2; o.add(b, f); return o; });
  registerProp('xghost', ['chest', [0, 0.1, 0], [0, 0, 0]], () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 1.25, 12, 1, true), M.sheet); m.material.side = THREE.DoubleSide; m.position.y = -0.25; return m; });
}
const COSTUMES = ['xwitch', 'xpumpkin', 'xghost'];
const worn = new WeakMap(); // walker -> [costume, on] (kept off the walker objects: npc.js keeps their shape fixed)
function dressWalkers(walkers, on, setProp) {
  for (const w of walkers) {
    if (!w.ch || w.dead) continue;
    let r = worn.get(w);
    if (!r) { const u = hash((w.seed || 0) * 1.7 + 3); r = [u < 0.13 ? COSTUMES[Math.floor(hash(w.seed || 0, 5) * 3)] : '', '']; worn.set(w, r); }
    const want = on ? r[0] : '';
    if (r[1] === want) continue;
    if (r[1]) setProp(w.ch, r[1], false);
    if (want) setProp(w.ch, want, true);
    r[1] = want;
  }
}

// ---------- Fourth of July ----------
const SHOW = { x: -260, z: 650 }; // the river between the Davenport levee and Rock Island's riverfront
const shells = [];
let fwPts = null, fwPos = null, fwCol = null, fwNext = 0;
const FWN = 3000;
function fwInit() {
  mats();
  fwPos = new Float32Array(FWN * 3); fwCol = new Float32Array(FWN * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(fwPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
  fwPts = new THREE.Points(g, M.spark); fwPts.frustumCulled = false; fwPts.name = 'fireworks';
  scene.add(fwPts);
}
const FWC = [[1, 0.2, 0.2], [1, 1, 1], [0.25, 0.45, 1], [1, 0.8, 0.3], [0.4, 1, 0.5], [1, 0.4, 1]];
function launch() {
  const x = SHOW.x + (Math.random() - 0.5) * 260, z = SHOW.z + (Math.random() - 0.5) * 60, y = 110 + Math.random() * 90, c = FWC[Math.floor(Math.random() * FWC.length)];
  shells.push({ x, z, y0: 0, y, t: 0, up: 2.2 + Math.random() * 0.6, c, n: 90 + Math.floor(Math.random() * 80), p: null, boom: false });
}
function fwStep(dt) {
  let k = 0;
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i]; s.t += dt;
    if (s.t < s.up) { // the climb: one bright trail point
      if (k < FWN) { fwPos.set([s.x, s.y * (s.t / s.up), s.z], k * 3); fwCol.set([1, 0.85, 0.6], k * 3); k++; }
      continue;
    }
    if (!s.p) { s.p = []; for (let j = 0; j < s.n; j++) { const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), v = 34 + Math.random() * 12; s.p.push([Math.sin(b) * Math.cos(a) * v, Math.cos(b) * v, Math.sin(b) * Math.sin(a) * v]); } soundBoom(0, s.x, s.z); }
    const tb = s.t - s.up, fade = Math.max(0, 1 - tb / 2.6);
    if (fade <= 0) { shells.splice(i, 1); continue; }
    for (const v of s.p) {
      if (k >= FWN) break;
      const dr = 1 - Math.exp(-tb * 1.6);
      fwPos.set([s.x + v[0] * dr / 1.6, s.y + v[1] * dr / 1.6 - 4.9 * tb * tb * 0.5, s.z + v[2] * dr / 1.6], k * 3);
      fwCol.set([s.c[0] * fade, s.c[1] * fade, s.c[2] * fade], k * 3); k++;
    }
  }
  fwPts.geometry.setDrawRange(0, k);
  fwPts.geometry.attributes.position.needsUpdate = true; fwPts.geometry.attributes.color.needsUpdate = true;
}

// ---------- each frame ----------
// c: { now(), me: { x, z }, walkers, setProp(ch, name, on) }
let checkT = 0;
export function updateHolidays(dt, c) {
  if (!scene) return;
  const now = c.now(), h = holidayAt(now), p = c.me;
  if (h !== hol.now) { // switching: take the old one down
    if (xmas) { scene.remove(xmas.group); xmas = null; }
    if (porch) { scene.remove(porch.group); porch = null; }
    if (fwPts) { scene.remove(fwPts); fwPts = null; shells.length = 0; }
    if (hol.now === 'halloween') dressWalkers(c.walkers, false, c.setProp);
    hol.now = h;
  }
  const night = sky.night > 0.35 || sky.dusk > 0.5;
  if ((checkT -= dt) <= 0) {
    checkT = 1.5;
    if (h === 'xmas') {
      const tc = townCentre(p.x, p.z);
      if (!tc) { if (xmas) { scene.remove(xmas.group); xmas = null; } }
      else if (!xmas || Math.hypot(xmas.at.x - p.x, xmas.at.z - p.z) > 140 || (xmas.n !== builtTiles.size && performance.now() - xmas.t > 6000)) { // (new buildings in: more walls to tie to)
        if (xmas) scene.remove(xmas.group); xmas = buildXmas(p.x, p.z); }
    }
    if (h === 'halloween') {
      costumeProps();
      if (!porch || Math.hypot(porch.at.x - p.x, porch.at.z - p.z) > 90 || (porch.n || 0) < builtTiles.size) { if (porch) scene.remove(porch.group); porch = buildHalloween(p.x, p.z); porch.n = builtTiles.size; }
      dressWalkers(c.walkers, true, c.setProp);
    }
  }
  if (xmas) xmas.group.visible = night && !sky.indoors;
  if (porch) { M.pumpkin.emissive.setHex(night ? 0x6a2a00 : 0x000000); if (porch.group.userData.face) porch.group.userData.face.visible = night; }
  if (h === 'july4') {
    if (!fwPts) fwInit();
    fwPts.visible = !sky.indoors;
    if (night) { fwNext -= dt; if (fwNext <= 0) { launch(); if (Math.random() < 0.3) launch(); fwNext = 0.5 + Math.random() * 1.6; } }
    fwStep(dt);
  }
}
