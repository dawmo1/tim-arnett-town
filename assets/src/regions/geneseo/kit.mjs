// Building kit for downtown Geneseo (state-street.mjs): brick blocks with real shop fronts, straight to a GLB from node.
// Coordinates are the game's (x east, y up, z south) from the file's anchor. Every piece of wall says which of the city's
// surfaces it is (src/city/surf-table.js) in its vertex alpha (material lm_row, src/city/skins.js skinRow; 255 = paint), and
// every pane carries where it sits in its room (lm_shop, skinShop: rooms behind the glass, blinds, lit at night).
import { readFileSync, writeFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';
import { SF } from '../../../../src/city/surfaces.js';
import { writeGlb } from '../../../../tools/glb-lib.mjs';
const FONT = JSON.parse(readFileSync(new URL('./letters.json', import.meta.url)));
export const PAINT = 255;
export const lin = (h) => { const n = typeof h === 'string' ? parseInt(h.slice(1), 16) : h; return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };
export const mul = (c, k) => c.map((v) => Math.min(1, v * k));
export const rnd = (s) => { let q = Math.floor(Math.abs(s) * 7919) % 2147483646 + 1; return () => (q = (q * 16807) % 2147483647) / 2147483647; };
const surfOf = (s) => (s === undefined || s === 'paint' ? PAINT : SF[s]);

export class Buf { constructor() { this.p = []; this.c = []; this.uv = []; this.i = []; }
  poly(P, c, a, uv) { const v = this.p.length / 3; P.forEach((q, k) => { this.p.push(...q); this.c.push(c[0], c[1], c[2], a); if (uv) this.uv.push(...uv[k]); }); for (let k = 1; k + 1 < P.length; k++) this.i.push(v, v + k, v + k + 1); }
  tris(P, T, c, a, uv) { const v = this.p.length / 3; P.forEach((q, k) => { this.p.push(...q); this.c.push(c[0], c[1], c[2], a); if (uv) this.uv.push(...uv[k]); }); for (const t of T) this.i.push(v + t[0], v + t[1], v + t[2]); } }
export class Kit {
  constructor() { this.m = { lm_row: new Buf(), lm_shop: new Buf(), lm_neon: new Buf() }; }
  get tris() { return Object.values(this.m).reduce((s, b) => s + b.i.length / 3, 0); }
  face(P, col, surf) { this.m.lm_row.poly(P, typeof col === 'string' ? lin(col) : col, surfOf(surf) / 255); }
  neon(P, col) { this.m.lm_neon.poly(P, typeof col === 'string' ? lin(col) : col, 1); }
  // on a wall frame F (see frame): quad and box
  q(F, u0, u1, h0, h1, d, col, surf) { this.face([F(u0, h0, d), F(u1, h0, d), F(u1, h1, d), F(u0, h1, d)], col, surf); }
  // sides: which faces: f front, l left, r right, t top, b bottom
  box(F, u0, u1, h0, h1, d0, d1, col, surf, sides = 'flrtb') { const c = typeof col === 'string' ? lin(col) : col, f = (a, k = 1) => this.face(a, k === 1 ? c : mul(c, k), surf);
    if (sides.includes('f')) f([F(u0, h0, d1), F(u1, h0, d1), F(u1, h1, d1), F(u0, h1, d1)]);
    if (sides.includes('k')) f([F(u1, h0, d0), F(u0, h0, d0), F(u0, h1, d0), F(u1, h1, d0)]);
    if (sides.includes('l')) f([F(u0, h0, d0), F(u0, h0, d1), F(u0, h1, d1), F(u0, h1, d0)], 0.9); if (sides.includes('r')) f([F(u1, h0, d1), F(u1, h0, d0), F(u1, h1, d0), F(u1, h1, d1)], 0.9);
    if (sides.includes('t')) f([F(u0, h1, d1), F(u1, h1, d1), F(u1, h1, d0), F(u0, h1, d0)]); if (sides.includes('b')) f([F(u0, h0, d0), F(u1, h0, d0), F(u1, h0, d1), F(u0, h0, d1)], 0.6); }
  // a pane: room = { s seed 0-1, w room width, kind 0 upstairs / 1 shop, top, u offset, v floor }
  pane(F, O, d, R) { const P = O.map(([u, h]) => F(u, h, d)), c = [R.s, Math.min(1, R.w / 25), R.kind ? 1 : 0], uv = O.map(([u, h]) => [u - R.u, h - R.v]); this.m.lm_shop.tris(P, tri(O), c, R.kind ? 0 : Math.min(1, (R.top - R.v) / 5), uv); }
  // a flat wall: outline O and holes, [[u, h], ...] each
  wall(F, O, holes, d, col, surf) { const c = typeof col === 'string' ? lin(col) : col, all = [...O, ...holes.flat()]; this.m.lm_row.tris(all.map(([u, h]) => F(u, h, d)), tri(O, holes), c, surfOf(surf) / 255); }
  // letters: size = cap height, centred at u on baseline h; glow: lit at night
  text(F, str, u, h, d, size, col, { font = 'sans', glow = false, width = 1e9, slope = null } = {}) {
    const G = FONT[font]; let w = 0; for (const ch of str) w += (G[ch] || G[' '])[0]; size = Math.min(size, width / w); let x = u - w * size / 2; const c = typeof col === 'string' ? lin(col) : col, B = glow ? this.m.lm_neon : this.m.lm_row;
    for (const ch of str) { const [adv, cs] = G[ch] || G[' ']; const L = cs.map((a) => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i], a[i + 1]]); return r; }); const ar = (r) => ShapeUtils.area(r.map((q) => new Vector2(...q)));
      const areas = L.map(ar), big = areas.reduce((m, a) => Math.abs(a) > Math.abs(m) ? a : m, 0), outs = L.filter((r, i) => areas[i] * big > 0), ins = L.filter((r, i) => areas[i] * big < 0); 
      for (const o of outs) { const hs = ins.filter((q) => within(q[0], o)), O = big < 0 ? [...o].reverse() : o, H = big < 0 ? hs.map((q) => [...q].reverse()) : hs, all = [...O, ...H.flat()];
        B.tris(all.map(([a, b]) => { const uu = x + a * size, hh = h + b * size; return slope ? slope(uu, hh) : F(uu, hh, d); }), tri(O, H), c, glow ? 1 : PAINT / 255); }
      x += adv * size; }
    return w * size; }
  buf(name) { return (this.m[name] ||= new Buf()); }
}
function within(p, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }
export function tri(O, holes = []) { // triangles, wound the way O is when O runs counter-clockwise
  const v = (r) => r.map((q) => new Vector2(q[0], q[1])), all = [...O, ...holes.flat()], T = ShapeUtils.triangulateShape(v(O), holes.map(v));
  return T.map(([a, b, c]) => { const A = all[a], B = all[b], C = all[c]; return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0 ? [a, c, b] : [a, b, c]; }); }
// a wall's frame: A, B = its ends (x, z) with (nx, nz) outward; u runs to the right as seen from outside, h up from y0, d outwards
export function frame(A, B, nx, nz, y0) { const rx = nz, rz = -nx; if ((B[0] - A[0]) * rx + (B[1] - A[1]) * rz < 0) [A, B] = [B, A]; const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const F = (u, h, d) => [A[0] + rx * u + nx * d, y0 + h, A[1] + rz * u + nz * d]; F.L = L; F.n = [nx, nz]; F.A = A; F.r = [rx, rz]; F.uOf = (x, z) => (x - A[0]) * rx + (z - A[1]) * rz; return F; }
// F moved: sub(F, u, h, d); bay(F, u0, d0, u1, d1) a face at an angle between two points of the plan
export const bayF = (F, u0, d0, u1, d1) => { const L = Math.hypot(u1 - u0, d1 - d0), a = (u1 - u0) / L, b = (d1 - d0) / L; const G = (u, h, d) => F(u0 + a * u - b * d, h, d0 + b * u + a * d); G.L = L; return G; };

export function save(file, name, lods) { // lods: [Kit near, Kit far]
  const parts = [], json = { asset: { version: '2.0', generator: 'geneseo kit' }, scene: 0, scenes: [{ nodes: lods.map((_, i) => i) }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }, mats = {}; let off = 0;
  const add = (T, type, comp, target, norm, extra) => { const b = Buffer.from(T.buffer, T.byteOffset, T.byteLength), n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type]; json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); parts.push(b); off += b.length; const p = (4 - off % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: comp, count: T.length / n, type, ...(norm ? { normalized: true } : {}), ...extra }); return json.accessors.length - 1; };
  lods.forEach((K, l) => { const prims = [];
    for (const [k, b] of Object.entries(K.m)) { if (!b.i.length) continue; if (!(k in mats)) { mats[k] = json.materials.length; json.materials.push({ name: k, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.8, metallicFactor: 0 } }); }
      const P = Float32Array.from(b.p), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; P.forEach((v, i) => { mn[i % 3] = Math.min(mn[i % 3], v); mx[i % 3] = Math.max(mx[i % 3], v); });
      const row = k === 'lm_row', C = Uint8Array.from(b.c, (v, i) => { v = Math.min(1, Math.max(0, v)); return Math.round((row && i % 4 < 3 ? Math.sqrt(v) : v) * 255); }) /* (lm_row: gamma 2, so dark paint keeps its steps) */, at = { POSITION: add(P, 'VEC3', 5126, 34962, false, { min: mn, max: mx }), COLOR_0: add(C, 'VEC4', 5121, 34962, true) }; if (b.uv.length) at.TEXCOORD_0 = add(Float32Array.from(b.uv), 'VEC2', 5126, 34962);
      prims.push({ attributes: at, indices: add(P.length / 3 > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), 'SCALAR', P.length / 3 > 65535 ? 5125 : 5123, 34963), material: mats[k] }); }
    json.nodes.push({ name: `${name}_lod${l}`, mesh: json.meshes.length }); json.meshes.push({ name: `${name}_lod${l}`, primitives: prims }); });
  const bin = Buffer.concat(parts); json.buffers.push({ byteLength: bin.length }); writeFileSync(file, writeGlb(json, bin)); return bin.length;
}
