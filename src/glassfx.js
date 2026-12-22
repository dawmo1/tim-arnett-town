// Broken glass (Dain, 2026-12-22: "it looks weird as mini squares ... similar to GTA"). Car windows are safety glass: a pane
// bursts into hundreds of small chips where it stood, they rain down, skitter over the road and lie there glittering,
// with a few bigger pieces among them. One instanced mesh draws them all; a chip at rest costs nothing until it goes.
import * as THREE from 'three';
import { isLand, groundHeight, WATER_Y } from './world.js';
import { emit, amount, PIC } from './puffs.js';

const CAP = 2400, R = Math.random, rr = (a, b) => a + R() * (b - a);
let mesh = null, scene = null, n = 0, dirty = false, tint = false;
const S = []; // the chips, in the mesh's order
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), ax = new THREE.Vector3(), eu = new THREE.Euler();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), col = new THREE.Color();

// a chip: an uneven five-sided flake, thick in the middle, so its facets catch the light one after another as it turns
function chipGeo() {
  const rim = [[0.55, 0.05], [0.2, 0.5], [-0.42, 0.34], [-0.5, -0.24], [0.16, -0.48]], P = [];
  for (let i = 0; i < 5; i++) { const a = rim[i], b = rim[(i + 1) % 5]; P.push(b[0], 0, b[1], a[0], 0, a[1], 0.06, 0.24, -0.04, a[0], 0, a[1], b[0], 0, b[1], -0.03, -0.2, 0.05); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
export const chipMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.6, envMapIntensity: 1.7, side: THREE.DoubleSide });
chipMat.name = 'glasschips';
export function initGlass(sc) {
  scene = sc;
  mesh = new THREE.InstancedMesh(chipGeo(), chipMat, CAP); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, col.set(0xffffff)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
}
const TINT = { clear: [0.8, 0.93, 0.9], red: [0.75, 0.06, 0.04], amber: [0.9, 0.45, 0.08] };

function add(x, y, z, vx, vy, vz, size, kind) {
  let i = n;
  if (n >= CAP) { i = 0; for (let k = 0, t = 1e9; k < 24; k++) { const j = (R() * n) | 0; if (S[j].t < t) { t = S[j].t; i = j; } } } else n++; // (full: one of the oldest gives up its place)
  const c = S[i] || (S[i] = { q: new THREE.Quaternion(), a: new THREE.Vector3() });
  c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.t = rr(24, 40); c.rest = false; c.hops = 0; c.gy = undefined;
  c.sx = size * rr(0.7, 1.35); c.sz = size * rr(0.6, 1.15); c.sy = size > 0.03 ? size * 0.3 : size * rr(0.6, 1);
  c.q.setFromEuler(eu.set(R() * 6.28, R() * 6.28, R() * 6.28)); c.a.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(); c.w = rr(6, 26);
  const k = rr(0.75, 1.1), t = TINT[kind] || TINT.clear; mesh.setColorAt(i, col.setRGB(t[0] * k, t[1] * k, t[2] * k)); tint = true;
  put(i, c, 1);
}
function put(i, c, k) { mesh.setMatrixAt(i, m4.compose(pos.set(c.x, c.y, c.z), c.q, scl.set(c.sx * k, c.sy * k, c.sz * k))); dirty = true; }
// mostly crumbs, some pieces, now and then a proper shard
const chipSize = () => { const r = R(); return r < 0.7 ? rr(0.016, 0.03) : r < 0.95 ? rr(0.032, 0.056) : rr(0.055, 0.08); };
const dust = (x, y, z, vx, vz, s) => emit({ x, y, z, vx, vy: -0.2, vz, size: 0.25 * s, grow: 1.3 * s, life: 0.45, col: [0.82, 0.87, 0.88], a: 0.16, pic: PIC.mist, drag: 2, g: 1.5 });

// glass breaking at one spot (a lamp, a bullet through a window, a bottle): count is the old "how much" number
export function glass(x, y, z, count = 12, kind = 'clear') {
  if (!mesh) return;
  const k = Math.min(0.55, 0.08 + count * 0.02);
  for (let i = amount(count * 4); i > 0; i--) { const a = R() * 6.283, sp = rr(0.2, 2.6); add(x + rr(-k, k), y + rr(-k, k) * 0.6, z + rr(-k, k), Math.cos(a) * sp, rr(-0.5, 2.4), Math.sin(a) * sp, chipSize(), kind); }
  if (count > 5) dust(x, y, z, 0, 0, Math.min(1, count / 20));
}
// whole panes bursting: chips start all over each pane's own surface, carry the car's speed and spill mostly outwards.
// o: { x, z the car's middle, vx, vz its speed, per chips a square metre }
export function glassPanes(meshes, o) {
  if (!mesh) return;
  let left = amount(1000);
  for (const m of meshes) {
    const g = m.geometry, P = g?.attributes.position; if (!P || left <= 0) continue;
    m.updateWorldMatrix(true, false);
    const I = g.index, T = (I ? I.count : P.count) / 3, cum = []; let area = 0;
    const tri = (t) => { const v = [A, B, C]; for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, I ? I.getX(t * 3 + j) : t * 3 + j).applyMatrix4(m.matrixWorld); };
    for (let t = 0; t < T; t++) { tri(t); area += N.subVectors(B, A).cross(ax.subVectors(C, A)).length() / 2; cum.push(area); }
    if (!(area > 0.001)) continue;
    const cnt = Math.min(left, Math.ceil(amount(area * (o.per || 300)))); left -= cnt;
    let mx = 0, my = 0, mz = 0;
    for (let i = 0; i < cnt; i++) {
      const r = R() * area; let lo = 0, hi = cum.length - 1; while (lo < hi) { const h = (lo + hi) >> 1; if (cum[h] < r) lo = h + 1; else hi = h; }
      tri(lo); let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const x = A.x + (B.x - A.x) * u + (C.x - A.x) * v, y = A.y + (B.y - A.y) * u + (C.y - A.y) * v, z = A.z + (B.z - A.z) * u + (C.z - A.z) * v;
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || 1, out = R() < 0.8 ? rr(0.4, 2.4) : rr(-0.9, 0.2);
      add(x, y, z, (o.vx || 0) * rr(0.55, 0.95) + dx / d * out + rr(-0.5, 0.5), rr(-0.6, 1.3), (o.vz || 0) * rr(0.55, 0.95) + dz / d * out + rr(-0.5, 0.5), chipSize(), 'clear');
      mx += x; my += y; mz += z;
    }
    if (cnt > 8) dust(mx / cnt, my / cnt, mz / cnt, (o.vx || 0) * 0.5, (o.vz || 0) * 0.5, 1);
  }
}
const ground = (c) => { const g = isLand(c.x, c.z) ? groundHeight(c.x, c.z) : WATER_Y; return c.y - g > 25 || c.y < g - 1 ? c.y - 1.1 : g; }; // (up on something high or down in a room: a floor about where it should be)
export function updateGlass(dt) {
  if (!n) return;
  dt = Math.min(dt, 0.05);
  for (let i = n - 1; i >= 0; i--) {
    const c = S[i]; c.t -= dt;
    if (c.t <= 0) { n--; const e = S[n]; S[n] = c; S[i] = e; if (i !== n) { mesh.getColorAt(n, col); mesh.setColorAt(i, col); tint = true; put(i, e, e.t < 1 ? e.t : 1); } dirty = true; continue; }
    if (c.rest) { if (c.t < 1) put(i, c, c.t); continue; }
    if (c.gy === undefined) c.gy = ground(c);
    c.vy -= 11 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    c.q.premultiply(dq.setFromAxisAngle(c.a, c.w * dt));
    if (c.y < c.gy + 0.012) {
      if (!c.hops) { c.gy = ground(c); if (c.gy < WATER_Y + 0.01) c.t = 0.001; }
      const v = -c.vy; c.y = c.gy + 0.012;
      if (++c.hops > 3 || v < 0.7) { // lies down nearly flat, each at its own small tilt (that's what makes a patch of it glitter)
        c.rest = true; c.y = c.gy + 0.006 + c.sy * 0.2; c.q.setFromEuler(eu.set(rr(-0.38, 0.38), R() * 6.28, rr(-0.38, 0.38)));
      } else { c.vy = v * rr(0.12, 0.34); c.vx *= rr(0.45, 0.75); c.vz *= rr(0.45, 0.75); c.w *= 0.7; }
    }
    put(i, c, 1);
  }
  mesh.count = n; mesh.visible = n > 0;
  if (dirty) { const a = mesh.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, n * 16); a.needsUpdate = true; dirty = false; }
  if (tint) { const a = mesh.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true; tint = false; }
}
