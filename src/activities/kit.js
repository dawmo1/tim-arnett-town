// Shared bits for the activities (Phase 10): scenery built only near the player (built within NEAR, dropped past FAR,
// merged by material with city/kit.js mergeStatic), shared materials (so the prewarm covers them), glowing start
// rings, canvas signs and ground-hugging patches (the golf greens and fairways lie on the map's own terrain).
import * as THREE from 'three';
import * as W from '../world.js';
import { mergeStatic, dropStatic } from '../city/kit.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';

export const NEAR = 500, FAR = 700;
let scene = null;
export function initKit(s) { scene = s; }
export const sceneOf = () => scene;

// ---------- materials (one per colour, shared; all listed for main.js prewarmShaders) ----------
const mats = new Map(), basics = new Map();
export function mat(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o }));
  return mats.get(k);
}
export function glow(c) { if (!basics.has(c)) basics.set(c, new THREE.MeshBasicMaterial({ color: c })); return basics.get(c); }
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
const groundMat = (c) => mat(c, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 });
// the materials activity scenery uses (some are made on first use; these are the ones every build has)
const COMMON = [0xffffff, 0x2b2b2b, 0x8a8f94, 0x5a3a22, 0xd9a865, 0xc62828, 0x1b5e20, 0x9e9e98];
export function warmMats() { for (const c of COMMON) mat(c); for (const c of [0x6cc04a, 0x5aa33a, 0x4c9a33]) groundMat(c); return [...mats.values(), ...basics.values(), ringMat]; }

// ---------- builders ----------
export function box(g, w, h, d, x, y, z, m, ry = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m) : m);
  b.position.set(x, y + h / 2, z); b.rotation.y = ry; b.castShadow = h > 0.4; b.receiveShadow = true; g.add(b); return b;
}
export function cyl(g, r, h, x, y, z, m, seg = 12) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), typeof m === 'number' ? mat(m) : m);
  o.position.set(x, y + h / 2, z); o.castShadow = true; g.add(o); return o;
}
// a canvas texture
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a lit sign board (both faces) with text lines
export function sign(g, lines, w, h, x, y, z, ry = 0, { bg = '#14213d', fg = '#ffd23f', sub = '#ffffff' } = {}) {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, cw, ch) => {
    c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.strokeStyle = fg; c.lineWidth = 10; c.strokeRect(8, 8, cw - 16, ch - 16);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => { c.fillStyle = i ? sub : fg; c.font = `${i ? 600 : 900} ${Math.round(ch * (i ? 0.16 : 0.3))}px "Barlow Condensed", Impact, sans-serif`; c.fillText(l, cw / 2, ch * (lines.length === 1 ? 0.5 : i ? 0.5 + i * 0.2 : 0.34)); });
  });
  const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }); m.userData.own = true;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
  return p;
}
// a flat glowing ring on the ground (a start spot)
const ringGeo = new THREE.RingGeometry(0.85, 1.1, 32).rotateX(-Math.PI / 2); ringGeo.userData.keep = true; // (shared: never disposed)
export function ring(g, x, z, color = 0xffd23f, scale = 1) {
  const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.material.color.setHex(color); m.material.userData.own = true;
  m.position.set(x, Math.max(W.groundHeight(x, z), W.WATER_Y) + 0.12, z); // (on the water too: a floating target) m.scale.setScalar(scale); m.renderOrder = 2; g.add(m); return m;
}
// a patch that lies on the terrain: an outline (map metres) filled with a grid that follows the ground
export function groundPatch(g, pts, color, lift = 0.06, step = 3) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  const inside = (x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const nx = Math.max(1, Math.ceil((x1 - x0) / step)), nz = Math.max(1, Math.ceil((z1 - z0) / step)), pos = [], idx = [], id = new Map();
  const vtx = (i, j) => { const k = i * 100000 + j; if (!id.has(k)) { const x = x0 + (i / nx) * (x1 - x0), z = z0 + (j / nz) * (z1 - z0); id.set(k, pos.length / 3); pos.push(x, W.groundHeight(x, z) + lift, z); } return id.get(k); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const cx = x0 + ((i + 0.5) / nx) * (x1 - x0), cz = z0 + ((j + 0.5) / nz) * (z1 - z0);
    if (!inside(cx, cz)) continue;
    const a = vtx(i, j), b = vtx(i + 1, j), c = vtx(i + 1, j + 1), d = vtx(i, j + 1);
    idx.push(a, d, b, b, d, c);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, groundMat(color)); m.receiveShadow = true; g.add(m); return m;
}
// a ribbon along a polyline (a fairway), width w
export function ribbon(pts, w) {
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    L.push([pts[i][0] - (dz / l) * w / 2, pts[i][1] + (dx / l) * w / 2]); R.push([pts[i][0] + (dz / l) * w / 2, pts[i][1] - (dx / l) * w / 2]);
  }
  return [...L, ...R.reverse()];
}
export const circle = (x, z, r, n = 20) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r]);

// ---------- near-only scenery ----------
// zone({ x, z, build(g) -> boxes?, near?, far? }): built into its own group when you come within near, merged, dropped past far
const zones = [];
export function zone(z) { zones.push({ near: NEAR, far: FAR, g: null, ...z }); return zones[zones.length - 1]; }
let zi = 0;
export function tickZones(px, pz) {
  if (!scene || !zones.length) return;
  for (let k = 0; k < 2; k++) { // two zones a frame
    const Z = zones[(zi = (zi + 1) % zones.length)], d = Math.hypot(Z.x - px, Z.z - pz);
    if (!Z.g && d < Z.near && W.tiles.has(`${Math.floor(Z.x / 200)}_${Math.floor(Z.z / 200)}`)) {
      const g = new THREE.Group(); scene.add(g);
      const boxes = Z.build(g) || [];
      if (boxes.length) addBoxes('act-' + Z.id, boxes);
      mergeStatic(g, { keep: Z.keep?.(g) });
      Z.g = g; Z.boxes = boxes.length > 0;
    } else if (Z.g && d > Z.far) { Z.drop?.(); dropStatic(Z.g); scene.remove(Z.g); disposeGroup(Z.g); if (Z.boxes) removeBoxes('act-' + Z.id); Z.g = null; }
  }
}
function disposeGroup(g) { g.traverse((o) => { if (o.isMesh) { if (!o.geometry?.userData.keep) o.geometry?.dispose(); if (o.material?.map) o.material.map.dispose(); if (o.material?.userData.own) o.material.dispose(); } }); }
export const solid = (x, z, hw, hd, y0, h, ry = 0) => makeBox(x, z, Math.cos(ry), -Math.sin(ry), hw, hd, y0, h);
// the nearest spot from a list within r (spots: { x, z })
export function nearest(list, x, z, r) { let b = null, bd = r; for (const s of list) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b; }
