// Grass tufts round your feet and shrubs along the house fronts (Phase 11.g). Nothing here is in the map data: every
// spot comes from its own hash, so everyone sees the same yard. What's paved is read off the tile's own finished
// meshes (roads, sidewalks, lots, driveways) and its footprints, drawn once into a half-metre mask per tile.
import * as THREE from 'three';
import { C, TILE, WATER_Y, terrainHeight, inDug } from './data.js';
import { M, WX } from './mats.js';
import { hash } from './geom.js';
import { coreAt } from './areas.js';
import { SEASON } from '../season.js';
import { growTuft, leafMaterial, treesReady } from './trees.js';

const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const N = 400, CW = 4; // mask cells a side (0.5 m), grass cell size (m)
function maskOf(rec) {
  if (rec.mask) return rec.mask;
  const m = rec.mask = new Uint8Array(N * N), { ox, oz } = rec.t;
  const tri = (ax, az, bx, bz, cx, cz, g = 0.35) => { // (a little wider than the triangle, so nothing pokes through an edge)
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - g) * 2)), x1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx, cx) + g) * 2)), z0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - g) * 2)), z1 = Math.min(N - 1, Math.ceil((Math.max(az, bz, cz) + g) * 2)); if (x1 < x0 || z1 < z0) return;
    const s = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0 ? 1 : -1, E = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]].map(([px, pz, qx, qz]) => { const l = Math.hypot(qx - px, qz - pz) || 1, nx = (-(qz - pz) / l) * s, nz = ((qx - px) / l) * s; return [nx, nz, -(nx * px + nz * pz) + g]; });
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = (i + 0.5) / 2, z = (j + 0.5) / 2; if (E[0][0] * x + E[0][1] * z + E[0][2] >= 0 && E[1][0] * x + E[1][1] * z + E[1][2] >= 0 && E[2][0] * x + E[2][1] * z + E[2][2] >= 0) m[j * N + i] = 1; }
  };
  const hard = new Set([M.road, M.roadLo, M.walk, M.lot, M.crop, M.rail].filter(Boolean));
  for (const o of rec.group?.children || []) {
    if (!hard.has(o.material) || !o.geometry?.attributes.position) continue;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, at = (k) => (ix ? ix.getX(k) : k);
    for (let k = 0; k + 2 < n; k += 3) { const a = at(k), b = at(k + 1), c = at(k + 2); tri(p.getX(a) - ox, p.getZ(a) - oz, p.getX(b) - ox, p.getZ(b) - oz, p.getX(c) - ox, p.getZ(c) - oz); }
  }
  for (const f of (rec.foot || []).map(pairs)) if (f.length > 2) { // buildings: a scanline fill
    let z0 = Infinity, z1 = -Infinity; for (const q of f) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    for (let j = Math.max(0, Math.floor((z0 - oz) * 2) - 1); j <= Math.min(N - 1, Math.ceil((z1 - oz) * 2)); j++) {
      const z = (j + 0.5) / 2 + oz, xs = []; for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.floor((xs[k] - ox) * 2) - 1); i <= Math.min(N - 1, Math.floor((xs[k + 1] - ox) * 2) + 1); i++) m[j * N + i] = 1;
    }
  }
  return m;
}
const paved = (rec, x, z) => { const i = Math.floor((x - rec.t.ox) * 2), j = Math.floor((z - rec.t.oz) * 2); return i < 0 || j < 0 || i >= N || j >= N || maskOf(rec)[j * N + i] === 1; };
const clsAt = (t, x, z) => t.c[Math.max(0, Math.min(49, Math.floor((z - t.oz) / 4))) * 50 + Math.max(0, Math.min(49, Math.floor((x - t.ox) / 4)))];

// shrubs: along the long sides of a house, clear of its doors and the drive
const isCore = (rec) => (rec.coreTile ??= coreAt(rec.t.ox + 100, rec.t.oz + 100)); // the same test as tile.js: downtown tiles have pavement where the map says lawn
export function shrubsOf(rec) {
  if (rec.shrubs) return rec.shrubs;
  const out = rec.shrubs = [];
  for (const f of rec.foot.map(pairs)) {
    if (f.length < 4 || f.length > 14) continue; let A = 0; for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; A += a[0] * b[1] - b[0] * a[1]; } const ar = Math.abs(A) / 2; if (ar < 55 || ar > 330) continue;
    const hs = hash(f[0][0] * 1.7 + f[0][1] * 3.3); if (hs < 0.3) continue; const cls = clsAt(rec.t, f[0][0], f[0][1]); if (![C.lawn, C.residential, C.building, C.park].includes(cls) || (isCore(rec) && cls !== C.park)) continue;
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4.5 || hash(hs * 97 + i * 5.1) < 0.45) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, s = A > 0 ? 1 : -1, nx = uz * s, nz = -ux * s, step = 1.05 + hs * 0.5;
      for (let d = 0.8; d < L - 0.6; d += step) {
        const x = a[0] + ux * d + nx * 1.05, z = a[1] + uz * d + nz * 1.05, h = hash(x * 5.3 + z * 2.9); if (h < 0.16 || paved(rec, x, z) || (rec.doors || []).some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 5.3)) continue;
        out.push({ x, z, y: terrainHeight(x, z), h: h * 6.28, s: 0.75 + h * 0.5 });
      }
    }
  }
  return out;
}

const sc = new THREE.Color();
export const shrubTint = (j) => { const u = hash(j.x * 1.9 + j.z * 4.7), k = 0.85 + u * 0.4; return u > 0.86 ? sc.setRGB(0.34 * k, 0.3 * k, 0.07) : sc.setRGB(0.13 * k, 0.25 * k, 0.065 * k); }; // (box and yew, now and then a golden one)

// ---------- grass ----------
// four kinds of tuft, one draw each: lawn, tall grass gone to seed, daisies / dandelions, cattails at the water's edge
const KIND = [[4200, 0.52, 0.19], [900, 0.7, 0.62], [240, 0.42, 0.28], [260, 0.9, 1.75]];
let meshes = null, reach = 26; let at = { x: 1e9, z: 1e9 }, seasonDay = -1; const cells = new Map();
export const replant = () => { cells.clear(); at.x = 1e9; }; // (a tile came in or went)
export function setGrass(q) { reach = q === 'low' ? 0 : q === 'medium' ? 20 : q === 'high' ? 28 : 36; at.x = 1e9; }
const TINT = [[0.28, 0.42, 0.1], [0.26, 0.3, 0.1], [0.24, 0.36, 0.1], [0.2, 0.3, 0.08]], DEAD = [[0.42, 0.37, 0.2], [0.5, 0.4, 0.22], [0.36, 0.31, 0.17], [0.42, 0.33, 0.18]];
function cellOf(rec, ci, cj) {
  const key = ci + ',' + cj; let L = cells.get(key); if (L) return L;
  L = []; const x0 = ci * CW, z0 = cj * CW, c = clsAt(rec.t, x0 + 2, z0 + 2), wild = c === C.wood || c === C.meadow || c === C.scrub || c === C.wetland || c === C.farmyard, core = isCore(rec), ok = wild || (c === C.lawn && !core) || c === C.residential || c === C.park || c === C.cemetery || c === C.orchard || c === C.golf || (c === C.building && !core && [[-2, 2], [6, 2], [2, -2], [2, 6]].some(([a, b]) => { const n = clsAt(rec.t, x0 + a, z0 + b); return n === C.lawn || n === C.residential || n === C.park; }));
  const patchy = hash(Math.floor(ci / 3) * 7.7 + Math.floor(cj / 3) * 3.1), bank = terrainHeight(x0 + 2, z0 + 2) < WATER_Y + 1.1;
  if (ok || bank) for (let k = 0; k < (wild ? 14 : 26); k++) {
    const r = hash(ci * 12.7 + cj * 5.9 + k * 31.3), r2 = hash(ci * 3.3 + cj * 17.1 + k * 11.9), x = x0 + r * CW, z = z0 + r2 * CW; if (paved(rec, x, z) || inDug(x, z) || (x > 35142 && x < 35171 && z > 7575 && z < 7985)) continue; // (nor on State Street's walks in Geneseo, which belong to its storefront models)
    const y = terrainHeight(x, z), d = y - WATER_Y; if (d < -0.45) continue;
    const kind = d < 0.5 ? (r > 0.3 ? 3 : 1) : d < 0.9 && bank ? 1 : wild ? (r2 < 0.8 ? 1 : 2) : patchy > 0.72 && r2 < 0.24 ? 2 : r2 > 0.994 ? 1 : 0; L.push({ x, z, y, k: kind, r });
  }
  cells.set(key, L); return L;
}
const o = new THREE.Object3D(), col = new THREE.Color();
export function updatePlants(px, pz, recAt, scene) {
  if (!treesReady()) return;
  if (!meshes) {
    const mat = leafMaterial(new THREE.Vector4(-2, -1, reach * 0.55, reach), 'position.y * 3.0'); mat.userData.depth.dispose();
    meshes = KIND.map(([cap, w, h], k) => { const m = new THREE.InstancedMesh(growTuft(k, w, h, k === 3 ? 2 : 3), mat, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, col.setRGB(1, 1, 1)); scene.add(m); return m; });
  }
  if ((px - at.x) ** 2 + (pz - at.z) ** 2 < 9 && seasonDay === SEASON.day) return;
  at = { x: px, z: pz }; seasonDay = SEASON.day; meshes[0].material.userData.range.value.set(-2, -1, reach * 0.55, Math.max(1, reach));
  if (cells.size > 1500) cells.clear();
  const n = [0, 0, 0, 0], R = reach / CW, ci0 = Math.floor(px / CW), cj0 = Math.floor(pz / CW), D = WX.dormant.value, order = [];
  for (let dj = -Math.ceil(R); dj <= R; dj++) for (let di = -Math.ceil(R); di <= R; di++) if (di * di + dj * dj <= R * R) order.push([di, dj]);
  order.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  for (const [di, dj] of order) {
    const rec = recAt((ci0 + di) * CW + 2, (cj0 + dj) * CW + 2); if (!rec) continue;
    for (const g of cellOf(rec, ci0 + di, cj0 + dj)) {
      const m = meshes[g.k]; if (n[g.k] >= KIND[g.k][0] || (g.k === 2 && D > 0.6)) continue; const s = 0.75 + g.r * 0.6;
      o.position.set(g.x, g.y, g.z); o.rotation.set(0, g.r * 40, 0); o.scale.set(s, s, s); o.updateMatrix(); const i = n[g.k]++; m.setMatrixAt(i, o.matrix);
      const a = TINT[g.k], b = DEAD[g.k], q = D * (g.k === 0 ? 0.75 : 1), v = 0.85 + g.r * 0.3; m.setColorAt(i, col.setRGB((a[0] + (b[0] - a[0]) * q) * v, (a[1] + (b[1] - a[1]) * q) * v, (a[2] + (b[2] - a[2]) * q) * v));
    }
  }
  meshes.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
}
