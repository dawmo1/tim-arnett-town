// Geometry helpers shared by the tile builder (tile.js) and the street/area detail (detail.js).
import * as THREE from 'three';

const col = new THREE.Color();
export const lin = (hex) => { col.setHex(hex); return [col.r, col.g, col.b]; };
export const hash = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

// growable vertex buffers -> one BufferGeometry (optional 'atlas' vec2 attribute; 'facade': the buildings', surfaces.js:
// each vertex carries its wall description (an `at`) and everything is packed small, 36 bytes a vertex)
// 'street' and 'terrain' are the ground's (ground.js): the same small packing with a strip description / layer weights.
// These three pack each vertex as it comes into scratch buffers that are used again for the next tile: collecting them in
// arrays first made so much garbage that it was the biggest part of building a tile.
const spare = [];
function scratch(n) { return { n, p: new Float32Array(n * 3), uv: new Float32Array(n * 2), N: new Int8Array(n * 4), C: new Uint8Array(n * 4).fill(255), A: new Uint8Array(n * 4), B: new Uint8Array(n * 4) }; }
function grow(s) { const g = scratch(s.n * 2); for (const k of ['p', 'uv', 'N', 'C', 'A', 'B']) g[k].set(s[k]); return g; }
export class Buf {
  constructor(withAtlas = false) {
    this.f = typeof withAtlas === 'string'; this.k = withAtlas; this.i = []; this.m = 0; // (m: how many vertices)
    this.kd = withAtlas === 'facade' ? 0 : withAtlas === 'terrain' ? 1 : 2;
    if (this.f) this.s = spare.pop() || scratch(4096); else { this.p = []; this.n = []; this.c = []; this.uv = []; this.a = withAtlas ? [] : null; }
  }
  v(x, y, z, nx, ny, nz, r, g, b, u, w, ax = 0, ay = 0) {
    const m = this.m++;
    if (!this.f) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(r, g, b); this.uv.push(u, w); if (this.a) this.a.push(ax, ay); return m; }
    if (m === this.s.n) this.s = grow(this.s);
    const { p, uv, N, C, A, B } = this.s, j = m * 4, k = m * 3, kd = this.kd, a = ax || (kd === 1 ? GRASSY : PLAIN);
    p[k] = x; p[k + 1] = y; p[k + 2] = z; uv[m * 2] = u; uv[m * 2 + 1] = w;
    N[j] = Math.round(nx * 127); N[j + 1] = Math.round(ny * 127); N[j + 2] = Math.round(nz * 127);
    if (kd === 0) { // (square root: dark colours keep their steps)
      C[j] = Math.sqrt(Math.min(1, r)) * 255 + 0.5; C[j + 1] = Math.sqrt(Math.min(1, g)) * 255 + 0.5; C[j + 2] = Math.sqrt(Math.min(1, b)) * 255 + 0.5;
      A[j] = a[0]; A[j + 1] = a[1]; A[j + 2] = a[2]; A[j + 3] = a[3];
      B[j] = Math.min(255, a[4] * 25 + 0.5); B[j + 1] = Math.min(255, a[5] * 40 + 0.5); B[j + 2] = Math.min(255, a[6]); B[j + 3] = Math.min(255, a[7]);
    } else {
      const q = kd === 1 ? 127.5 : 255; // (a terrain colour is a tint of its layers: 0-2)
      C[j] = Math.min(255, r * q + 0.5); C[j + 1] = Math.min(255, g * q + 0.5); C[j + 2] = Math.min(255, b * q + 0.5);
      if (kd === 1) for (let l = 0; l < 4; l++) { A[j + l] = a[l] * 255; B[j + l] = a[l + 4] * 255; } else { A[j] = a[0]; A[j + 1] = a[1]; A[j + 2] = a[2]; A[j + 3] = a[3]; }
    }
    return m;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  geometry() { // (once: a packed one hands its scratch buffers on)
    const g = this.i.length ? new THREE.BufferGeometry() : null, m = this.m;
    if (this.f) {
      const s = this.s, set = (name, arr, w, unit) => g.setAttribute(name, new THREE.BufferAttribute(arr.slice(0, m * w), w, unit)), T = this.kd === 1;
      if (g) {
        set('position', s.p, 3, false); set('normal', s.N, 4, true); set('color', s.C, 4, true); if (!T) set('uv', s.uv, 2, false);
        if (this.kd === 0) { set('fac', s.A, 4, false); set('win', s.B, 4, false); } else if (T) { set('ga', s.A, 4, true); set('gb', s.B, 4, true); } else set('gk', s.A, 4, false);
      }
      this.s = null; if (spare.length < 12) spare.push(s);
    } else if (g) {
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      if (this.a) g.setAttribute('atlas', new THREE.Float32BufferAttribute(this.a, 2));
    }
    if (g) { g.setIndex(m > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); }
    return g;
  }
}
// a quad facing n (corners in order round the quad), with per-corner uvs
export function face(B, P, n, tint, at, uv) {
  const id = P.map((p, k) => B.v(p[0], p[1], p[2], n[0], n[1], n[2], tint[0], tint[1], tint[2], uv[k][0], uv[k][1], B.f ? at : at[0], at[1]));
  const ax = P[1][0] - P[0][0], ay = P[1][1] - P[0][1], az = P[1][2] - P[0][2], bx = P[2][0] - P[0][0], by = P[2][1] - P[0][1], bz = P[2][2] - P[0][2];
  const d = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2];
  if (d > 0) B.quad(id[0], id[1], id[2], id[3]); else B.quad(id[3], id[2], id[1], id[0]);
}
// a triangle with its normal worked out, wound to face away from `inside` ([x,y,z] a point it should face away from)
export function tri(B, a, b, c, tint, at, uv, inside) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = (a[0] - inside[0]) * nx + (a[1] - inside[1]) * ny + (a[2] - inside[2]) * nz < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const P = [a, b, c].map((p, k) => B.v(p[0], p[1], p[2], nx, ny, nz, tint[0], tint[1], tint[2], uv[k][0], uv[k][1], B.f ? at : at[0], at[1]));
  if (flip) B.i.push(P[0], P[2], P[1]); else B.i.push(P[0], P[1], P[2]);
}
// a box turned to (ax, az): half-length ha along it, half-depth hp across, from y0 to y1
export function obox(B, x, z, ax, az, ha, hp, y0, y1, tint, at, S = 4, bottom = false) {
  if (B.f) S = 1; // (a building surface: metres)
  const px = -az, pz = ax;
  const C = (sa, sp, y) => [x + ax * ha * sa + px * hp * sp, y, z + az * ha * sa + pz * hp * sp];
  const side = (a0, p0, a1, p1, nx, nz, w) => face(B, [C(a0, p0, y0), C(a1, p1, y0), C(a1, p1, y1), C(a0, p0, y1)], [nx, 0, nz], tint, at, [[0, y0 / S], [w / S, y0 / S], [w / S, y1 / S], [0, y1 / S]]);
  side(-1, 1, 1, 1, px, pz, 2 * ha); side(-1, -1, 1, -1, -px, -pz, 2 * ha);
  side(1, -1, 1, 1, ax, az, 2 * hp); side(-1, -1, -1, 1, -ax, -az, 2 * hp);
  const top = [C(-1, -1, y1), C(1, -1, y1), C(1, 1, y1), C(-1, 1, y1)];
  face(B, top, [0, 1, 0], tint, at, top.map((p) => [p[0] / S, p[2] / S]));
  if (bottom) { const bt = [C(-1, -1, y0), C(1, -1, y0), C(1, 1, y0), C(-1, 1, y0)]; face(B, bt, [0, -1, 0], tint, at, bt.map((p) => [p[0] / S, p[2] / S])); }
}
// A vertical text panel (uv box from names.js) centred at (x, y, z), facing (nx, nz), w x h. Two-sided: the back
// gets the same text the right way round, or `back` uvs. vertical = text runs top to bottom (blade signs).
// glow = 1 lights it at night (neon, shop and pylon signs); 0 = painted / reflective (street signs, ghost signs).
const GRASSY = [1, 0, 0, 0, 0, 0, 0, 0];
export const PLAIN = [31, 0, 0, 0, 1, 1, 255, 255]; // no surface, just the vertex colour: solid-coloured parts in the building buffer (surfaces.js `at`)
export function panel(B, x, y, z, nx, nz, w, h, uv, back = uv, vertical = false, glow = 0) {
  if (!uv) return;
  const ux = nz, uz = -nx; // right-hand direction when looking at the front
  const P = (s, t) => [x - ux * w / 2 * s, y + h / 2 * t, z - uz * w / 2 * s];
  const W = [1, 1, 1];
  for (const side of [1, -1]) {
    const q = side > 0 ? uv : back; if (!q) continue;
    const [u0, v0, u1, v1] = q, o = 0.004 * side;
    const c = [P(1, -1), P(-1, -1), P(-1, 1), P(1, 1)].map((p) => [p[0] + nx * o, p[1], p[2] + nz * o]);
    // corner uvs: front reads left->right; back is mirrored so it also reads correctly
    let U = side > 0 ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] : [[u1, v0], [u0, v0], [u0, v1], [u1, v1]];
    if (vertical) U = side > 0 ? [[u0, v1], [u0, v0], [u1, v0], [u1, v1]] : [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
    face(B, c, [nx * side, 0, nz * side], W, [glow, 0], U);
  }
}
export const pick = (arr, s) => arr[Math.floor(hash(s) * arr.length) % arr.length];
