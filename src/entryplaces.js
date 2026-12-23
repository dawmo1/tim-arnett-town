// Where the door sets of entrydoors.js stand: the landmarks' ways in (their models drew a solid wall or a painted panel
// across nearly all of them: you had to walk through it, so nobody tried), the casinos and the other places E takes you
// into. The street stores' and Geneseo shops' doors come with their rooms (interiors.js, walkin.js).
import * as THREE from 'three';
import * as W from './world.js';
import { addDoor } from './city/doors.js';
import { addEntry, init as initDoors, tick } from './entrydoors.js';
import { RHYTHM_SITE, at } from './regions/rhythm-ditty.js';
import { STORY } from './story/mode.js';
export { entryAt } from './entrydoors.js';

const PI = Math.PI, WOOD = { col: 0x5a3820, wood: true, metal: 0xc9a45a }, OAK = { col: 0x6e4a2a, wood: true, metal: 0xc9a45a }, STONE = 0xb9b0a0;
// file (landmarks.js MODELS, with its _int), x, z on the line of the hall's wall, h out, w, top; f: how far out the model's
// face stands, up: the floor over the model's base, v1: how far out the cut reaches; the rest goes to addEntry
const ROWS = [
  ['tbk', 9421.5, -7579, 0, 15, 3.22, { f: 0.06, n: 3, dh: 2.45, pair: 3.2, col: 0x23304a, mat: 0x1f3d7a, rc: 0x3a4660 }],
  ['tbk', 9418, -7630.15, 0, 16, 3.6, { f: 0.16, n: 3, dh: 2.6, pair: 3.6, col: 0x23304a, mat: 0x1f3d7a, deep: 0.12, inside: true, on: () => !STORY }], // (through to the fieldhouse)
  ['isle', 5916.5, 28, PI / 2, 8, 3.95, { f: -0.36, n: 2, dh: 2.6, pair: 2.4, col: 0x7a5a1a, mat: 0x5a1218, rc: 0xb8a890, fill: [[4, 6.4, 4.0, 0xb3a68c]] }],
  ['blackhawk', 451.6, 118.4, 0, 4, 3.2, { v1: 0.75, dh: 2.45, kind: 'swing', n: 2, col: 0x8a6a2c, mat: 0x5a1a20 }],
  ['adler', 342.4, 109.4, 0, 6, 3.12, { v0: -1.95, dh: 2.45, kind: 'swing', n: 3, col: 0x8a6a2c, mat: 0x5a1a20 }],
  ['adler', 342.4, 99, 0, 7.4, 3.3, { f: 0.24, v1: 0.45, v0: -0.85, dh: 2.6, kind: 'swing', n: 3, col: 0x6a4a1c, leaf: WOOD, mat: false, deep: 0.12, inside: true }],
  ['figge', 109, 322, PI, 6, 3.2, { n: 2, dh: 2.45, pair: 1.8, col: 0x9aa4aa }],
  ['cityhall', 81.5, -9.2, 0, 3, 3.3, { f: 0.45, v0: -1.7, dh: 2.5, kind: 'swing', col: 0x3a2a1a, leaf: WOOD, rc: STONE, pair: 2.0 }],
  ['ambrose', -292.15, -1711.3, PI, 1.9, 2.75, { f: 0.44, v0: -2.3, v1: 0.7, dh: 2.3, kind: 'swing', col: 0x3a2a1a, leaf: OAK, rc: STONE }],
  ['conservatory', 229, -2394, PI / 2, 2.9, 2.9, { f: 1.0, v1: 1.3, dh: 2.4, kind: 'swing', pair: 1.9, col: 0xe8ece8, mat: 0x2f4a34, rc: 0xd8dcd4 }],
  ['rivercenter', 415.5, 142.5, PI, 6, 3.2, { f: 1.0, v0: -1.2, v1: 1.3, dh: 2.45, pair: 2.9, rc: 0x8a8f94 }],
  ['buffalobill', 19580.79, -8257.19, -0.11 - PI / 2, 3.9, 2.95, { f: 1.0, v1: 1.3, dh: 2.4, kind: 'swing', pair: 2.0, col: 0x3a2a1a, leaf: OAK, rc: 0xc8bca4 }],
  ['antique', 19428.6, -7966.6, 0, 1.95, 2.55, { f: 0.42, v1: 0.6, dh: 2.25, kind: 'swing', col: 0xf0f0ea, leaf: { col: 0x3d5f8a, metal: 0xc9a45a }, rc: 0xeeeeea }],
  ['pavilion', 4972.98, 1763.63, 0.4545 + PI, 6, 3.1, { f: 0.1, dh: 2.45, pair: 2.9, col: 0x2a6b24, mat: 0x23401f }],
  ['circa21', 334.95, 1522.6, PI, 3.5, 3.9, { f: 0.26, v1: 0.75, dh: 2.45, kind: 'swing', n: 2, col: 0x8a6a2c, mat: 0x5a1a20, up: 0.12 }],
  ['oldmain', 2332.9, 2114.9, PI, 3.0, 3.4, { f: 0.1, dh: 2.5, kind: 'swing', pair: 2.2, col: 0x3a2a1a, leaf: OAK, rc: STONE, up: 0.45 }],
  ['lodge', 400.2, 6547.7, PI, 2.35, 3.2, { f: -0.36, dh: 2.35, kind: 'swing', col: 0x3a2a1a, leaf: OAK, rc: STONE, up: 1.0 }],
  ['clocktower', 1131.2, 764.52, 0.624 + PI, 2.45, 3.3, { f: -0.36, dh: 2.5, kind: 'swing', col: 0x3a2a1a, leaf: WOOD, rc: STONE, up: 0.5 }],
  ['deerehq', 12784.5, 5171.08, 1.489, 3.8, 3.15, { f: -0.1, dh: 2.45, pair: 2.0, col: 0x5a3222, up: 14, steps: false }],
  ['northpark', 131.57, -4247.54, -0.2672, 11.7, 3.35, { f: -0.2, n: 3, dh: 2.45, pair: 2.2, col: 0x9aa4aa }],
  ['arena', 4839.6, 1740, PI / 2, 4.0, 3.15, { f: 0.1, v1: 0.6, n: 2, dh: 2.45, kind: 'swing', col: 0x2b2b2b }],
  ['balmys', -3033, 7089.55, PI + 0.0972, 9.9, 2.92, { f: 0.2, v0: -1.5, v1: 1.8, n: 3, dh: 2.55, pair: 2.2, col: 0xb08a3a, lobby: 2, tint: 0xd06a2a, mat: 0x7a1f16, up: 0.05, block: true, on: () => !STORY }],
];
// ---------- the landmark models: whatever they draw across the doorway goes ----------
export function cutEntries(L, root) {
  if (L.file === 'figge_int') cutBox(root, { x: 109, z: 322, h: PI, hw: 8, v0: -0.25, v1: -0.004, y0: L.y + 4.4, y1: L.y + 6 }); // (its lobby's name showed backwards through the glass over the door)
  const file = L.file?.replace(/_int$/, ''); let n = 0;
  for (const [f, x, z, h, w, top, o] of ROWS) if (f === file && (o.on?.() ?? true)) {
    cutBox(root, { x, z, h, hw: w / 2, v0: o.v0 ?? -0.9, v1: o.v1 ?? Math.max(o.f || 0, 0) + 0.35, y0: L.y + (o.up ?? 0.02) + 0.03, y1: L.y + (o.up ?? 0.02) + top });
    if (!o.block) (L.open ||= []).push([x + Math.sin(h) * 0.4, z + Math.cos(h) * 0.4, ...(Math.abs(Math.sin(h)) > 0.7 ? [0.9, w / 2 - 0.6] : [w / 2 - 0.6, 0.9])]); n++;
  }
  return n;
}
// takes a turned box out of every mesh under root: a triangle that crosses it is split along the box's planes
export function cutBox(root, { x, z, h, hw, v0, v1, y0, y1 }) {
  root.updateMatrixWorld(true); const c = Math.cos(h), s = Math.sin(h), v = new THREE.Vector3(), P = [[0, -1, -hw], [0, 1, hw], [2, -1, v0], [2, 1, v1], [1, -1, y0], [1, 1, y1]]; // (outside: (q[axis] - at) * dir > 0)
  root.traverse((o) => {
    const g = o.isMesh && !o.isInstancedMesh && o.geometry, idx = g?.index, pos = idx && g.attributes.position; if (!pos) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); v.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); if (Math.hypot(v.x - x, v.z - z) > g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() + hw + 3) return;
    const n0 = pos.count, Q = new Float32Array(n0 * 3), hit = [], add = [];
    for (let i = 0; i < n0; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const dx = v.x - x, dz = v.z - z; Q[i * 3] = dx * c - dz * s; Q[i * 3 + 1] = v.y; Q[i * 3 + 2] = dx * s + dz * c; }
    for (let t = 0; t < idx.count; t += 3) {
      const ii = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (P.some(([a, d, w]) => (Q[ii[0] * 3 + a] - w) * d >= 0 && (Q[ii[1] * 3 + a] - w) * d >= 0 && (Q[ii[2] * 3 + a] - w) * d >= 0)) continue;
      let poly = ii.map((i, k) => ({ q: [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], w: [+(k === 0), +(k === 1), +(k === 2)] })); const parts = [];
      for (const [a, d, w] of P) { // the part past this plane stays, the rest goes on to the next
        const keep = [], rest = [];
        for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], da = (A.q[a] - w) * d, db = (B.q[a] - w) * d; (da >= 0 ? keep : rest).push(A); if ((da >= 0) !== (db >= 0)) { const f = da / (da - db), M = { q: A.q.map((e, j) => e + (B.q[j] - e) * f), w: A.w.map((e, j) => e + (B.w[j] - e) * f) }; keep.push(M); rest.push(M); } }
        for (let k = 1; k + 1 < keep.length; k++) parts.push([ii, keep[0].w, keep[k].w, keep[k + 1].w]);
        poly = rest; if (poly.length < 3) break;
      }
      hit.push(t); if (poly.length >= 3 || parts.length) add.push(...parts);
    }
    if (!hit.length) return;
    const I = Array.from(idx.array); for (const t of hit) I[t + 1] = I[t + 2] = I[t]; for (let k = 0; k < add.length * 3; k++) I.push(n0 + k);
    if (add.length) for (const nm of Object.keys(g.attributes)) {
      const A = g.attributes[nm], m = A.itemSize, B = new Float32Array((n0 + add.length * 3) * m); for (let i = 0; i < n0; i++) for (let j = 0; j < m; j++) B[i * m + j] = A.getComponent(i, j);
      add.forEach(([ii, ...W3], q) => W3.forEach((w, k) => { for (let j = 0; j < m; j++) B[(n0 + q * 3 + k) * m + j] = A.getComponent(ii[0], j) * w[0] + A.getComponent(ii[1], j) * w[1] + A.getComponent(ii[2], j) * w[2]; })); g.setAttribute(nm, new THREE.BufferAttribute(B, m));
    }
    g.setIndex(I);
  });
}

// ---------- the list ----------
const FIXED = [ // the ways in that E takes you through: a door set on the building's own wall
  { id: 'rhythm', x: at(1, 6)[0], z: at(1, 6)[1], h: -RHYTHM_SITE.a, w: 6, n: 2, pair: 2.2, dh: 2.55, dz: 0.1, lobby: 2, tint: 0x5a3aa8, col: 0x1c1f26, mat: 0x23204a },
  { id: 'arcade-g', x: 35265, z: 9138.42, h: 0, y: 1.2, w: 2.14, dh: 2.52, dz: 0.12, kind: 'swing', lobby: 2, tint: 0xff3fa4, col: 0x3a3d44, neon: 0x5cff6a, mat: 0x2a1a4a },
  { id: 'arcade-np', x: 193.55, z: -4295.15, h: 2.8585 - PI, y: 1.2, w: 2.14, dh: 2.52, dz: 0.12, kind: 'swing', lobby: 2, tint: 0x2e8bff, col: 0x3a3d44, neon: 0x2ee6ff, mat: 0x2a1a4a },
  { id: 'axes', x: 279.06, z: 105, h: PI / 2, y: 1.2, w: 2.12, dh: 2.46, dz: 0.1, kind: 'swing', lobby: 3, tint: 0xb87a3a, col: 0x1f140c, leaf: { col: 0x6a3a1c, wood: true, metal: 0x1b1b1c } },
  { id: 'poolhall', x: 11365, z: 3650.6, h: 0, w: 2.24, dh: 2.3, dz: 0.08, kind: 'swing', lobby: 3, tint: 0x3a8a5a, col: 0x1b1512, leaf: { col: 0x3a1f14, wood: true, metal: 0xc9a45a }, mat: 0x14402c },
  { id: 'bowl', x: 8317, z: 3850, h: PI, w: 4.6, n: 2, pair: 1.5, dh: 2.45, dz: 0.02, wall: 6, lobby: 4, tint: 0x2f7ad0, mat: 0x8a1f24 },
];
let ctx = null, belle = false;
export function initEntries(c) {
  ctx = c; initDoors(c.scene, c.people);
  for (const [f, x, z, h, w, top, o] of ROWS) {
    const { f: out = 0, v0, v1, up, inside, rc, on: _on, ...rest } = o, d = out - 0.16, sx = Math.sin(h), sz = Math.cos(h), id = `${f}${inside ? '-in' : ''}`;
    addEntry({ id, x: x + sx * d, z: z + sz * d, h, w, top, solid: !o.lobby, lvl: !inside, reveal: o.lobby ? 0 : inside ? 0.3 : d + 0.75, rc, y: o.lobby ? undefined : () => c.floor(x - sx * 1.6, z - sz * 1.6), on: () => (o.on?.() ?? true) && (!!o.lobby || c.floor(x - sx * 1.6, z - sz * 1.6) != null), ...rest });
    if (!inside) addDoor(x + sx * (Math.max(out, 0) + 1.4), z + sz * (Math.max(out, 0) + 1.4), Math.min(w / 2 + 0.4, 4));
  }
  if (!STORY) for (const e of FIXED) { const { y: off, ...r } = e; addEntry({ ...r, y: off ? () => W.groundHeight(e.x + Math.sin(e.h) * off, e.z + Math.cos(e.h) * off) : undefined }); }
}
export function tickEntries(dt, me) {
  const b = ctx?.casino; if (!belle && b?.door && b.z) { belle = true; addEntry({ id: 'belle', x: b.x, z: b.z - 7.6, h: PI, y: () => ctx.belleY + 0.04, w: 3.3, dh: 2.5, dz: 0.15, kind: 'swing', lobby: 2, tint: 0xc02a3a, col: 0xc9a227, leaf: { col: 0x8a1a22, metal: 0xf0d080 }, mat: false }); }
  tick(dt, me);
}
