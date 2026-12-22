// Cars past the last real model (main.js farCarDist): one of eight small shapes each (100-260 triangles: body, glass,
// wheels, lamps), stretched to the type's own size and painted its colour. One instanced draw a shape, one material for
// all of them, so a full car park costs a handful of draws. They were two boxes.
import * as THREE from 'three';

const MAX = 260, GLASS = [0.1, 0.13, 0.17], DARK = [0.045, 0.045, 0.05], HUB = [0.42, 0.43, 0.45], WHITE = [0.95, 0.95, 0.9], RED = [0.55, 0.03, 0.03], TRIM = [0.07, 0.07, 0.075];
// shapes are built 1 long (z, front +), 1 wide, 1 high on the ground; PAINT takes the car's colour
const PAINT = null;
class Shape {
  constructor(len, hgt, wid) { this.p = []; this.c = []; this.t = []; this.len = len; this.hgt = hgt; this.wid = wid; }
  tri(a, b, c, m, col) { // turned to face away from m, the middle of its piece
    const S = [this.wid, this.hgt, this.len], v = (q, k) => (q[k] - a[k]) * S[k], ux = v(b, 0), uy = v(b, 1), uz = v(b, 2), wx = v(c, 0), wy = v(c, 1), wz = v(c, 2);
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) < 1e-9) return;
    const out = nx * (a[0] + b[0] + c[0] - 3 * m[0]) * S[0] + ny * (a[1] + b[1] + c[1] - 3 * m[1]) * S[1] + nz * (a[2] + b[2] + c[2] - 3 * m[2]) * S[2] >= 0;
    for (const q of out ? [a, b, c] : [a, c, b]) { this.p.push(q[0], q[1], q[2]); this.c.push(...(col || [1, 1, 1])); this.t.push(col ? 0 : 1); }
  }
  quad(a, b, c, d, m, col) { this.tri(a, b, c, m, col); this.tri(a, c, d, m, col); }
  // a hull along the car: rings [z, y0, y1, width at the bottom, width at the top], sides / top / ends each their colour
  hull(R, side = PAINT, top = side, end = side) {
    const at = (r) => [[-r[3] / 2, r[1], r[0]], [-r[4] / 2, r[2], r[0]], [r[4] / 2, r[2], r[0]], [r[3] / 2, r[1], r[0]]];
    for (let i = 0; i < R.length - 1; i++) {
      const A = at(R[i]), B = at(R[i + 1]), m = [0, (R[i][1] + R[i][2] + R[i + 1][1] + R[i + 1][2]) / 4, (R[i][0] + R[i + 1][0]) / 2];
      this.quad(A[0], A[1], B[1], B[0], m, side); this.quad(A[3], A[2], B[2], B[3], m, side); this.quad(A[1], A[2], B[2], B[1], m, typeof top === 'function' ? top(i) : top);
    }
    const A = at(R[0]), B = at(R[R.length - 1]), m = [0, (R[0][1] + R[0][2]) / 2, (R[0][0] + R[R.length - 1][0]) / 2]; this.quad(A[0], A[1], A[2], A[3], m, end); this.quad(B[0], B[1], B[2], B[3], m, end); return this;
  }
  // the glasshouse: foot from z0 to z1 at y0, roof from t0 to t1 at y1
  cabin(z0, z1, t0, t1, y0, y1, w0 = 0.9, w1 = 0.72, posts = []) {
    const m = [0, (y0 + y1) / 2, (z0 + z1) / 2], b = [[-w0 / 2, y0, z0], [w0 / 2, y0, z0], [w0 / 2, y0, z1], [-w0 / 2, y0, z1]], t = [[-w1 / 2, y1, t0], [w1 / 2, y1, t0], [w1 / 2, y1, t1], [-w1 / 2, y1, t1]];
    for (let i = 0; i < 4; i++) this.quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], m, GLASS);
    this.quad(t[0], t[1], t[2], t[3], m, PAINT); const e = 0.006, d = 0.022;
    for (const [zb, zt] of [[z0 + d, t0 + d], [z1 - d, t1 - d], ...posts]) for (const s of [-1, 1]) this.quad([s * (w0 / 2 + e), y0, zb - d], [s * (w0 / 2 + e), y0, zb + d], [s * (w1 / 2 + e), y1, zt + d], [s * (w1 / 2 + e), y1, zt - d], [0, m[1], zb], PAINT);
    return this;
  }
  wheels(zs, r, x = 0.47, w = 0.1) {
    const ry = r / this.hgt, rz = r / this.len, n = 8;
    for (const z of zs) for (const s of [-1, 1]) {
      const P = (k, u, x1) => { const a = (k + 0.5) / n * Math.PI * 2; return [s * x1, ry + Math.cos(a) * ry * u, z + Math.sin(a) * rz * u]; }, m = [s * (x - w / 2), ry, z];
      for (let k = 0; k < n; k++) { this.quad(P(k, 1, x), P(k + 1, 1, x), P(k + 1, 1, x - w), P(k, 1, x - w), m, DARK); this.quad(P(k, 1, x), P(k + 1, 1, x), P(k + 1, 0.62, x), P(k, 0.62, x), m, DARK); }
      for (let k = 1; k < n - 1; k += 1) this.tri(P(0, 0.62, x), P(k, 0.62, x), P(k + 1, 0.62, x), m, HUB);
    }
    return this;
  }
  lamps(y0, y1, z0, z1, w = 0.86, l = 0.22) { // white in front, red behind
    for (const s of [-1, 1]) for (const [z, c] of [[z1 + 0.003, WHITE], [z0 - 0.003, RED]]) { const a = s * w / 2, b = s * (w / 2 - l), o = Math.sign(z) * 0.004; this.quad([a, y0, z - o], [b, y0, z + o * 0], [b, y1, z + o * 0], [a, y1, z - o], [0, (y0 + y1) / 2, 0], c); }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('pt', new THREE.Float32BufferAttribute(this.t, 1));
    // (normals worked out at the shape's real size: an instance is stretched, and three.js undoes that)
    const q = g.clone().scale(this.wid, this.hgt, this.len); q.computeVertexNormals(); const n = q.attributes.normal; for (let i = 0; i < n.count; i++) { const x = n.getX(i) * this.wid, y = n.getY(i) * this.hgt, z = n.getZ(i) * this.len, l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
    g.setAttribute('normal', n); return g;
  }
}
const SHAPES = {
  sedan: () => new Shape(4.86, 1.45, 1.85).hull([[-0.5, 0.24, 0.6, 0.82, 0.78], [-0.46, 0.15, 0.66, 0.95, 0.88], [-0.3, 0.13, 0.68, 1, 0.92], [0.2, 0.13, 0.65, 1, 0.92], [0.44, 0.14, 0.53, 0.96, 0.86], [0.5, 0.2, 0.44, 0.8, 0.74]]).cabin(-0.36, 0.24, -0.22, 0.06, 0.66, 1, 0.88, 0.66, [[-0.06, -0.06]]).wheels([-0.3, 0.31], 0.33).lamps(0.42, 0.55, -0.488, 0.478),
  suv: () => new Shape(5.05, 1.8, 2).hull([[-0.5, 0.24, 0.6, 0.9, 0.86], [-0.47, 0.17, 0.62, 0.98, 0.92], [0.2, 0.17, 0.61, 1, 0.94], [0.45, 0.18, 0.55, 0.97, 0.9], [0.5, 0.22, 0.48, 0.86, 0.82]]).cabin(-0.49, 0.24, -0.44, 0.08, 0.6, 1, 0.92, 0.76, [[-0.04, -0.05], [-0.26, -0.26]]).wheels([-0.3, 0.31], 0.37).lamps(0.42, 0.54, -0.496, 0.486),
  pickup: () => new Shape(5.89, 1.96, 2.03).hull([[-0.5, 0.26, 0.56, 0.96, 0.94], [-0.49, 0.2, 0.57, 0.98, 0.96], [-0.09, 0.2, 0.57, 1, 0.96], [0.24, 0.2, 0.58, 1, 0.94], [0.47, 0.2, 0.55, 0.98, 0.92], [0.5, 0.24, 0.48, 0.92, 0.88]], PAINT, (i) => (i < 2 ? TRIM : PAINT)).cabin(-0.1, 0.27, -0.06, 0.14, 0.57, 1, 0.92, 0.76, [[0.08, 0.05]]).wheels([-0.31, 0.32], 0.4).lamps(0.42, 0.54, -0.5, 0.488),
  van: () => new Shape(5.7, 2.2, 2.03).hull([[-0.5, 0.17, 0.95, 0.96, 0.84], [-0.48, 0.14, 1, 0.98, 0.84], [0.16, 0.14, 1, 1, 0.84], [0.22, 0.14, 0.97, 1, 0.82]]).hull([[0.22, 0.14, 0.54, 1, 0.92], [0.46, 0.14, 0.44, 0.97, 0.88], [0.5, 0.2, 0.4, 0.88, 0.82]]).cabin(0.215, 0.4, 0.2, 0.235, 0.5, 0.95, 0.9, 0.78).hull([[0.05, 0.56, 0.86, 1.004, 0.9], [0.2, 0.56, 0.86, 1.004, 0.9]], GLASS).wheels([-0.31, 0.32], 0.35).lamps(0.34, 0.48, -0.5, 0.482),
  box: () => new Shape(7.3, 3.2, 2.44).hull([[-0.5, 0.26, 1, 1, 1], [0.18, 0.26, 1, 1, 1]]).hull([[-0.49, 0.15, 0.25, 0.5, 0.5], [0.3, 0.15, 0.25, 0.5, 0.5]], DARK).hull([[0.2, 0.16, 0.42, 0.94, 0.9], [0.46, 0.16, 0.4, 0.94, 0.88], [0.5, 0.18, 0.34, 0.88, 0.84]]).cabin(0.2, 0.42, 0.2, 0.33, 0.41, 0.72, 0.88, 0.78).wheels([-0.29, 0.34], 0.46).lamps(0.26, 0.33, -0.5, 0.484),
  flat: () => new Shape(7.6, 2.7, 2.4).hull([[-0.5, 0.33, 0.42, 1, 1], [0.12, 0.33, 0.42, 1, 1]], TRIM).hull([[-0.48, 0.2, 0.33, 0.5, 0.5], [0.3, 0.2, 0.33, 0.5, 0.5]], DARK).hull([[0.14, 0.2, 0.56, 0.96, 0.92], [0.45, 0.2, 0.52, 0.94, 0.88], [0.5, 0.23, 0.44, 0.88, 0.84]]).cabin(0.14, 0.4, 0.15, 0.3, 0.55, 0.95, 0.9, 0.78).wheels([-0.28, 0.34], 0.47).lamps(0.34, 0.43, -0.5, 0.484),
  bus: () => new Shape(10.5, 3.2, 2.5).hull([[-0.5, 0.12, 0.96, 0.98, 0.94], [-0.49, 0.1, 1, 1, 0.94], [0.485, 0.1, 1, 1, 0.94], [0.5, 0.12, 0.94, 0.97, 0.92]]).hull([[-0.45, 0.48, 0.8, 1.01, 0.985], [0.503, 0.44, 0.84, 1.0, 0.97]], GLASS, PAINT).wheels([-0.29, 0.32], 0.48).lamps(0.24, 0.31, -0.501, 0.501, 0.88, 0.14),
  bike: () => new Shape(2.1, 1.1, 0.8).hull([[-0.42, 0.62, 0.74, 0.2, 0.28], [-0.05, 0.55, 0.72, 0.26, 0.3], [0.12, 0.5, 0.86, 0.24, 0.26], [0.26, 0.6, 0.8, 0.14, 0.14]]).hull([[-0.12, 0.2, 0.55, 0.28, 0.26], [0.14, 0.2, 0.55, 0.28, 0.24]], DARK).hull([[0.22, 0.88, 0.95, 0.9, 0.9], [0.26, 0.88, 0.95, 0.9, 0.9]], DARK).hull([[0.24, 0.3, 0.92, 0.12, 0.12], [0.32, 0.3, 0.86, 0.12, 0.12]], HUB).wheels([-0.34, 0.34], 0.31, 0.08, 0.16),
};
const kind = (T) => T.farKind ||= T.bike || T.open ? 'bike' : T.bus ? 'bus' : T.pickup ? 'pickup' : /Stake|Rollback|Bucket|Farm truck|Mixer|mixer|Semi|Dump|Tractor|Mudcat/.test(T.name) || T.cabbed === 'tow' ? 'flat' : T.van && T.hgt > 1.95 ? 'van' : T.truck || T.cabbed ? 'box'
  : T.suv || T.minivan || T.van || T.hearse || T.monster || T.hgt > 1.7 || /Station|Compact$|Hatch|hatch/.test(T.name) ? 'suv' : 'sedan';
const M = {}; let list = null; const c = new THREE.Color();
export function initFarCars(scene) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15, vertexColors: true });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float pt;').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz = mix(color.xyz, instanceColor.xyz, pt);\n#endif'); };
  mat.customProgramCacheKey = () => 'farcar';
  for (const k in SHAPES) { const m = M[k] = new THREE.InstancedMesh(SHAPES[k]().geo(), mat, MAX); m.name = 'farcar ' + k; m.setColorAt(0, c.setHex(0xffffff)); m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); }
  list = Object.values(M);
}
export function farCarsBegin() { if (list) for (const m of list) m.count = 0; }
// position, rotation (Euler order YXZ, as three.js makeRotationFromEuler) and scale written straight into an instance
// matrix array: the Object3D / Euler / Quaternion route boxed its numbers every call (review PRF-09)
function putTRS(a, i, px, py, pz, rx, ry, rz, sx, sy, sz) {
  const A = Math.cos(rx), B = Math.sin(rx), C = Math.cos(ry), D = Math.sin(ry), E = Math.cos(rz), F = Math.sin(rz);
  const ce = C * E, cf = C * F, de = D * E, df = D * F;
  a[i] = (ce + df * B) * sx; a[i + 1] = A * F * sx; a[i + 2] = (cf * B - de) * sx; a[i + 3] = 0;
  a[i + 4] = (de * B - cf) * sy; a[i + 5] = A * E * sy; a[i + 6] = (df + ce * B) * sy; a[i + 7] = 0;
  a[i + 8] = A * D * sz; a[i + 9] = -B * sz; a[i + 10] = A * C * sz; a[i + 11] = 0;
  a[i + 12] = px; a[i + 13] = py; a[i + 14] = pz; a[i + 15] = 1;
}
export function farCarAdd(v) {
  const T = v.T; if (!list || T.heli || T.boat || T.plane || T.tank) return false;
  const m = M[kind(T)], n = m.count; if (n >= MAX) return false;
  putTRS(m.instanceMatrix.array, n * 16, v.x, v.y, v.z, v.gp || 0, v.h, v.gr || 0, T.wid, T.hgt, T.len);
  m.setColorAt(n, c.setHex(v.exploded ? 0x2b2b2b : v.color)); m.count = n + 1; return true;
}
export function farCarsEnd() {
  if (list) for (const m of list) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
}
export const farCarMeshes = () => list || [];
