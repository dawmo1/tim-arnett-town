// Fitting out a room (Phase 11.c): everything in a shop, a bar or a back room that stands still goes into one Fit, which
// ends up as at most five draws: the surfaces (matlib.js Batch), printed things (one shared sheet of packets, labels,
// posters and signs: fitprint.js), lit things, and glass. The room's own lamps are worked into the colours when it's
// built (pools of light under each lamp, soft dark corners, contact shadows at the foot of things): no lights are added.
//   const F = new Fit(); F.shell({...}); F.lamp(...); F.box(...); F.at(x, z, turn, () => { F.pack(...); }); F.done(group)
// Everything takes the room's coordinates (metres), or the frame given to at(): local +z is a thing's front.
import * as THREE from 'three';
import { Batch, surfAll, plainShapes } from './matlib.js';
import { cellOf, printTex } from './fitprint.js';

const _c = new THREE.Color(), rgb = (h) => { _c.set(h ?? 0xffffff); return [_c.r, _c.g, _c.b]; };
// (light paint hides the grain: pale 'wood' is painted, so it takes the smooth surface)
const paint = (n, c) => (n === 'wood' && c !== null && ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 172 ? 'powder' : n);
const keep = (m, n) => { m.userData.keep = true; m.userData.shared = true; m.name = n; return m; };
let MT = null;
export function fitMats() {
  if (MT) return MT;
  const map = printTex();
  MT = {
    print: keep(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.55, metalness: 0 }), 'fit:print'),
    glow: keep(new THREE.MeshBasicMaterial({ map, vertexColors: true }), 'fit:glow'),
    glass: keep(new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.4, depthWrite: false }), 'fit:glass'),
    mirror: keep(new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.03, metalness: 1 }), 'fit:mirror'),
  };
  return MT;
}
export const warmFit = () => Object.values(fitMats());

// a leaf, 1 m long, growing up and bending over towards -z; a plump cushion 1 x 1 x 1 (both kept, never freed)
let LEAF = null, CUSH = null;
export function leafGeo() {
  if (LEAF) return LEAF; const P = [], N = [], I = [], n = 5; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.min(1, t * 1.08) * Math.PI) * 0.13 + 0.004, z = -t * t * 0.42; for (const s of [-1, 0, 1]) { P.push(s * w, t, z + (s ? -0.03 : 0.012)); N.push(s * 0.35, 0.3, 0.9); } }
  const m = P.length / 3; for (let i = 0; i < n; i++) for (const s of [0, 1]) { const k = i * 3 + s; I.push(k, k + 1, k + 4, k, k + 4, k + 3); } for (let i = 0; i < m; i++) { P.push(P[i * 3] * 0.96, P[i * 3 + 1] * 0.98, P[i * 3 + 2] - 0.003); N.push(-N[i * 3], 0.3, -N[i * 3 + 2]); } const q = I.length; for (let i = 0; i < q; i += 3) I.push(I[i] + m, I[i + 2] + m, I[i + 1] + m);
  LEAF = new THREE.BufferGeometry(); LEAF.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); LEAF.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); LEAF.setIndex(I); LEAF.userData.keep = true; return LEAF;
}
export function cushionGeo() {
  if (CUSH) return CUSH; const g = new THREE.SphereGeometry(0.5, 20, 12), P = g.attributes.position, sg = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 2, y = P.getY(i) * 2, z = P.getZ(i) * 2, r = Math.hypot(x, z) || 1; P.setXYZ(i, 0.5 * sg(x / r, 0.42) * Math.pow(r, 0.42), 0.5 * sg(y, 0.5), 0.5 * sg(z / r, 0.42) * Math.pow(r, 0.42)); }
  g.computeVertexNormals(); g.deleteAttribute('uv'); g.userData.keep = true; return (CUSH = g);
}
// a growing pile of textured triangles
class Soup {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.nb = []; }
  get n() { return this.P.length / 3; }
  vert(p, n, u, v, c, nb) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.U.push(u, v); this.C.push(c[0], c[1], c[2]); this.nb.push(nb ? 1 : 0); }
  mesh(mat, col = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setIndex(this.I); const m = new THREE.Mesh(g, mat); m.name = mat.name; m.receiveShadow = mat.isMeshStandardMaterial && !mat.transparent; return m;
  }
}

export class Fit {
  constructor() { this.b = new Batch(); this.pr = new Soup(); this.gl = new Soup(); this.gs = new Soup(); this.mi = new Soup(); this.fr = [0, 0, 0, 1, 0]; this.lamps = []; this.blk = []; this.nb = false; this.room = null; this.planes = new Map(); }
  // two Fits in one room (say, the shell and what's in it) share their lamps, shadows and faces
  share(o) { this.lamps = o.lamps; this.blk = o.blk; this.planes = o.planes; return this; }
  // everything fn draws stands at (x, z), turned by ry (radians, about the up axis), y up
  at(x, z, ry, fn, y = 0) {
    const o = this.fr, [ox, oy, oz, c, s] = o, c2 = Math.cos(ry), s2 = Math.sin(ry);
    this.fr = [ox + x * c + z * s, oy + y, oz - x * s + z * c, c * c2 - s * s2, s * c2 + c * s2]; fn(this); this.fr = o; return this;
  }
  pt(x, y, z) { const [ox, oy, oz, c, s] = this.fr; return [ox + x * c + z * s, oy + y, oz - x * s + z * c]; }
  dir(x, y, z) { const f = this.fr; return [x * f[3] + z * f[4], y, -x * f[4] + z * f[3]]; }
  fix(k0) { // puts what the batch has just been given into the frame
    const [ox, oy, oz, c, s] = this.fr, L = this.b.parts;
    for (let k = k0; k < L.length; k++) { const { P, Q } = L[k]; if (this.nb) L[k].nb = true; for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2], a = Q[i], b = Q[i + 2]; P[i] = ox + x * c + z * s; P[i + 1] += oy; P[i + 2] = oz - x * s + z * c; Q[i] = a * c + b * s; Q[i + 2] = -a * s + b * c; } }
    return this;
  }
  // surfaces (matlib.js names): the middle of the thing at x, y, z
  box(x, y, z, w, h, d, name, col = null, o) { const k = this.b.parts.length; this.b.box(x, y, z, w, h, d, paint(name, col), col, this.plain ? { ...o, bevel: 0 } : o); return this.fix(k); } // (plain: square edges, for things drawn dozens of times)
  cyl(x, y, z, r, h, name, col = null, o) { const k = this.b.parts.length; this.b.cyl(x, y, z, r, h, paint(name, col), col, o); return this.fix(k); }
  ball(x, y, z, r, name, col = null, o) { const k = this.b.parts.length; this.b.ball(x, y, z, r, name, col, o); return this.fix(k); }
  // (yaw / lean: turned about the up axis, then leant over that way: leaves, tilted things)
  geo(g, x, y, z, name, col = null, o) { if (o?.yaw !== undefined) { const { yaw, lean, ...r } = o; return this.at(x, z, yaw + Math.PI, () => this.geo(g, 0, 0, 0, name, col, { ...r, rx: -lean }), y); } const k = this.b.parts.length; this.b.add(g, x, y, z, paint(name, col), col, o); return this.fix(k); }
  // a rod from one point to another
  rod(a, b, r, name, col = null, seg = 8) {
    const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
    return this.cyl((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, name, col, { seg, rx: e.x, ry: e.y, rz: e.z });
  }
  // a bent tube through points
  tube(pts, r, name, col = null, seg = 20, rs = 8) { return this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs), 0, 0, 0, name, col); }
  // a shape turned on a lathe: [[radius, height], ...]
  lathe(pts, x, y, z, name, col = null, seg = 20, o) { return this.geo(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), x, y, z, name, col, o); }
  // ---- printed (S = the pile: pr lit by the room, gl glowing, gs glass, mi mirror)
  quadTo(S, a, b, c, d, n, cell, col) { // corners: bottom left, bottom right, top right, top left as you look at it
    const [u0, v0, u1, v1] = cellOf(cell), k = S.n, N = this.dir(...n), C = rgb(col), nb = this.nb;
    S.vert(this.pt(...a), N, u0, v0, C, nb); S.vert(this.pt(...b), N, u1, v0, C, nb); S.vert(this.pt(...c), N, u1, v1, C, nb); S.vert(this.pt(...d), N, u0, v1, C, nb); S.I.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  // a flat picture facing local +z, turned by ry and leant back by rx
  quad(S, x, y, z, w, h, cell = 'white', col, ry = 0, rx = 0) {
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), p = (a, b) => { const yy = b * cx, zz = b * sx; return [x + a * cy + zz * sy, y + yy, z - a * sy + zz * cy]; };
    return this.quadTo(S, p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2), [sy * cx, -sx, cy * cx], cell, col);
  }
  print(x, y, z, w, h, cell, col, ry, rx) { return this.quad(this.pr, x, y, z, w, h, cell, col, ry, rx); }
  lit(x, y, z, w, h, cell, col, ry, rx) { return this.quad(this.gl, x, y, z, w, h, cell, col, ry, rx); }
  flat(S, x, y, z, w, d, cell = 'white', col, up = 1) { return up > 0 ? this.quadTo(S, [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], [0, 1, 0], cell, col) : this.quadTo(S, [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [0, -1, 0], cell, col); }
  // a box whose front (+z) carries the print, its other sides the packet's own colour. back: print the back as well
  pack(x, y, z, w, h, d, cell, col = 0xffffff, side = 0xcccccc, o = {}) {
    const S = o.S || this.pr, a = w / 2, b = h / 2, c = d / 2, q = (A, B, C, D, n, ce, k) => this.quadTo(S, A, B, C, D, n, ce, k);
    this.at(x, z, o.ry || 0, () => {
      q([-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c], [0, 0, 1], cell, col);
      q([a, -b, c], [a, -b, -c], [a, b, -c], [a, b, c], [1, 0, 0], 'white', side); q([-a, -b, -c], [-a, -b, c], [-a, b, c], [-a, b, -c], [-1, 0, 0], 'white', side);
      if (!o.notop) q([-a, b, c], [a, b, c], [a, b, -c], [-a, b, -c], [0, 1, 0], o.top || 'white', o.topCol ?? side);
      if (o.back) q([a, -b, -c], [-a, -b, -c], [-a, b, -c], [a, b, -c], [0, 0, -1], cell, col);
    }, y); return this;
  }
  // something round with a label round it: a can, a jar, a bottle (neck: true). y = its foot
  can(x, y, z, r, h, cell, col = 0xffffff, o = {}) {
    const S = o.S || this.pr, n = plainShapes ? 6 : o.seg || 10, [u0, v0, u1, v1] = cellOf(cell), C = rgb(col), W = cellOf('white'), wu = (W[0] + W[2]) / 2, wv = (W[1] + W[3]) / 2, rot = o.ry || 0;
    const ring = (rows, cc) => { const k = S.n; for (const [rr, yy, ny] of rows) for (let i = 0; i <= n; i++) { const a = rot + (i / n) * 6.28319, s = Math.sin(a), c = Math.cos(a); S.vert(this.pt(x + s * rr, y + yy, z + c * rr), this.dir(s, ny || 0, c), wu, wv, cc, this.nb); }
      const m = n + 1; for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const q = k + j * m + i; S.I.push(q, q + 1, q + m + 1, q, q + m + 1, q + m); } };
    const body = (hh) => { const H = n / 2; for (let i = 0; i < n; i++) { const k = S.n, f = (i % H) / H, t = f + 1 / H; for (const [a, u] of [[i, f], [i + 1, t]]) { const g = rot + (a / n) * 6.28319 - Math.PI / 2, s = Math.sin(g), c = Math.cos(g), N = this.dir(s, 0, c); for (const [yy, v] of [[0, v0], [hh, v1]]) S.vert(this.pt(x + s * r, y + yy, z + c * r), N, u0 + (u1 - u0) * u, v, C, this.nb); } S.I.push(k, k + 2, k + 3, k, k + 3, k + 1); } }; // (the label goes round twice: one facing out, one at the back)
    const bodyH = o.neck ? h * 0.62 : h;
    body(bodyH);
    const top = rgb(o.cap ?? 0xc9cdd1), gl = rgb(o.glass ?? 0x5a3a18);
    if (o.neck) { ring([[r, bodyH, 0.5], [r * 0.36, h * 0.8, 0.6], [r * 0.33, h * 0.93, 0]], gl); ring([[r * 0.42, h * 0.92, 0], [r * 0.42, h, 0.3], [0, h, 1]], top); }
    else ring([[r, h, 0.7], [r * 0.86, h + r * 0.08, 1], [0, h + r * 0.08, 1]], top);
    return this;
  }
  // a pane of glass (both sides show) / a mirror facing +z
  pane(x, y, z, w, h, ry = 0, rx = 0) { this.quad(this.gs, x, y, z, w, h, 'white', 0xffffff, ry, rx); return this.quad(this.gs, x, y, z, w, h, 'white', 0xffffff, ry + Math.PI, -rx); }
  mirror(x, y, z, w, h, ry = 0) { return this.quad(this.mi, x, y, z, w, h, 'white', 0xffffff, ry); }
  glassBox(x, y, z, w, h, d) { this.pane(x, y, z + d / 2, w, h); this.pane(x - w / 2, y, z, d, h, Math.PI / 2); this.pane(x + w / 2, y, z, d, h, Math.PI / 2); return this.flat(this.gs, x, y + h / 2, z, w, d, 'white', 0xffffff, 1); }
  rgb(c) { return rgb(c); }
  uv(cell) { return cellOf(cell); }
  whiteUV() { const W = cellOf('white'); return [(W[0] + W[2]) / 2, (W[1] + W[3]) / 2]; }
  // a lamp for the light that's worked in: k = how strong, r = how far it carries (it draws nothing: see troffer / pendant)
  lamp(x, y, z, col = 0xfff4e2, k = 1, r = 2.6) { const p = this.pt(x, y, z); this.lamps.push({ x: p[0], y: p[1], z: p[2], c: rgb(col), k, r2: r * r }); return this; }
  // something that throws a shadow on the floor and walls: middle, half sizes, from the floor up
  block(x, z, hx, hz, h, y0 = 0) { const a = this.pt(x - hx, y0, z - hz), b = this.pt(x + hx, h, z + hz); this.blk.push([Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])]); return this; }
  // a big flat face cut into pieces so the light can fall across it: a corner, the two directions (metres), facing u x v
  sheet(o, u, v, name, col = null, step = 0.45, opt = {}) {
    const L = (a) => Math.hypot(...a), nu = Math.max(1, Math.round(L(u) / step)), nv = Math.max(1, Math.round(L(v) / step)), P = [], N = [], I = [];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = L(n); n.forEach((_, i) => { n[i] /= l; });
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, b = j / nv; P.push(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b); N.push(...n); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const k = this.b.parts.length; this.b.add(g, 0, 0, 0, name, col, opt); this.b.parts[k].shell = true; return this.fix(k);
  }
  // Another model (a gun, a prop) put in as surfaces: each of its meshes in its material's colour. map(material) may
  // pick the surface: [name, colour] or null to leave a mesh out.
  model(o, x, y, z, { rx = 0, ry = 0, rz = 0, s = 1, map } = {}) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)); o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), k0 = this.b.parts.length;
    o.traverse((m) => {
      if (!m.isMesh || !m.visible || m.isSkinnedMesh) return; const mt = m.material, c = mt.color?.getHex() ?? 0xffffff, got = map ? map(mt, m) : undefined; if (got === null) return;
      const [nm, col] = got || (mt.metalness > 0.45 ? ['steel', c] : ['powder', c]), g = m.geometry.clone(); g.userData = {}; g.applyMatrix4(M.clone().multiply(inv).multiply(m.matrixWorld)); if (!g.attributes.normal) g.computeVertexNormals();
      // a model whose colours and surfaces ride on its vertices (partmat.js: guns, street props, held things): taken over as they are
      const V = !got && g.attributes.uv1 && g.attributes.color, C = V && new Float32Array(V.count * 3), L = V && new Float32Array(V.count);
      if (V) for (let i = 0; i < V.count; i++) { const k = V.getW(i) * 0.4 + 0.6; C[i * 3] = V.getX(i) * k; C[i * 3 + 1] = V.getY(i) * k; C[i * 3 + 2] = V.getZ(i) * k; L[i] = Math.floor(g.attributes.uv1.getX(i)) + 0.5; }
      this.b.add(g, 0, 0, 0, nm, col); const p = this.b.parts[this.b.parts.length - 1], e = V ? 0 : (nm === 'steel' && (col ?? 0) > 0x808080 ? 0.0011 : nm === 'wood' ? -0.0011 : 0); p.asis = true; if (V) { p.VC = C; p.VL = L; } for (let i = 0; i < p.P.length; i++) p.P[i] += p.Q[i] * e; // (its materials a hair apart, so none of them flicker on each other)
    });
    return this.fix(k0);
  }
  // ---- the room itself: floor, ceiling, walls as [name, colour]; walls: which of n (door side) s (back) e (+x) w (-x) to draw
  // (n / s / e / w may each be their own [name, colour]); base: skirting; dado: [height, name, colour] a lower wall band
  shell({ w, d, h, floor, wall, ceil = ['ceiling', null], base = ['wood', 0xe9e4da], baseH = 0.12, dado, sides = 'sew', y = 0, step = 0.45, fstep = 0.32, crown }) {
    const W = w / 2, D = d / 2, T = (k) => (Array.isArray(wall) ? wall : wall[k] || wall.all); this.room = { W, D, h, y };
    if (floor) this.sheet([-W, y, D], [w, 0, 0], [0, 0, -d], floor[0], floor[1], fstep, floor[2]);
    if (ceil) this.sheet([-W, y + h, -D], [w, 0, 0], [0, 0, d], ceil[0], ceil[1], step, ceil[2]);
    const S = { s: [[W, D], [-1, 0], w], n: [[-W, -D], [1, 0], w], e: [[W, -D], [0, 1], d], w: [[-W, D], [0, -1], d] };
    for (const k of sides) {
      const [[x, z], [ux, uz], L] = S[k], [nm, c, o] = T(k), nx = -uz, nz = ux, y1 = dado ? dado[0] : 0; // (n: into the room)
      if (dado) this.sheet([x + nx * 0.012, y, z + nz * 0.012], [ux * L, 0, uz * L], [0, y1, 0], dado[1], dado[2], step, dado[3]);
      this.sheet([x, y + y1, z], [ux * L, 0, uz * L], [0, h - y1, 0], nm, c, step, o);
      const strip = (yy, t, hh, s) => { const mx = x + ux * L / 2 + nx * t / 2, mz = z + uz * L / 2 + nz * t / 2; this.box(mx, yy, mz, Math.abs(ux) > 0.5 ? L : t, hh, Math.abs(ux) > 0.5 ? t : L, s[0], s[1], { bevel: 0.004 }); };
      if (base) strip(y + baseH / 2, 0.028, baseH, base); if (dado) strip(y + y1 + 0.02, 0.05, 0.05, dado[4] || base || ['wood', null]); if (crown) strip(y + h - 0.06, 0.07, 0.12, crown);
    }
    return this;
  }
  // ceiling lights: a 2 x 4 ft panel let into the ceiling / a shop's long tube light / a hanging lamp / a can light
  troffer(x, y, z, w = 1.2, d = 0.6, col = 0xfffaf0, k = 1) {
    for (const s of [-1, 1]) this.box(x + s * (w / 2 + 0.02), y - 0.012, z, 0.04, 0.03, d + 0.08, 'powder', 0xf2f2f2, { bevel: 0 }).box(x, y - 0.012, z + s * (d / 2 + 0.02), w, 0.03, 0.04, 'powder', 0xf2f2f2, { bevel: 0 });
    this.flat(this.gl, x, y - 0.014, z, w, d, 'lens', col, -1); return this.lamp(x, y - 0.05, z, col, k, 2.8);
  }
  tubeLight(x, y, z, len = 2.4, ry = 0, col = 0xf6fbff, k = 1) {
    return this.at(x, z, ry, () => { this.box(0, y + 0.05, 0, len, 0.06, 0.16, 'powder', 0xe8e8e8); for (const s of [-0.05, 0.05]) this.geo(new THREE.CylinderGeometry(0.016, 0.016, len - 0.08, 8), 0, y + 0.012, s, 'powder', 0xffffff, { rz: Math.PI / 2 }); this.flat(this.gl, 0, y - 0.006, 0, len - 0.06, 0.13, 'white', col, -1); for (const s of [-len / 3, len / 3]) this.lamp(s, y - 0.05, 0, col, k * 0.6, 2.6); });
  }
  pendant(x, top, z, y, shade = 0x1b1b1b, r = 0.2, col = 0xffd9a0, k = 0.8) {
    this.cyl(x, top - 0.012, z, 0.05, 0.024, 'powder', shade, { seg: 12 }).cyl(x, (top + y + 0.2) / 2, z, 0.006, top - y - 0.2, 'rubber', 0x151515, { seg: 6 });
    this.geo(new THREE.CylinderGeometry(0.035, r, 0.2, 20, 1, true), x, y + 0.1, z, 'powder', shade).geo(new THREE.CylinderGeometry(r - 0.01, 0.03, 0.19, 20, 1, true).scale(-1, 1, 1), x, y + 0.1, z, 'powder', 0xf4e6cc, { rx: Math.PI });
    this.glowBall(x, y + 0.06, z, 0.05, col); return this.lamp(x, y, z, col, k, 2.0);
  }
  spot(x, y, z, col = 0xfff0d8, k = 0.7) { this.cyl(x, y - 0.008, z, 0.075, 0.02, 'powder', 0xf4f4f4, { seg: 16 }); this.disc(x, y - 0.022, z, 0.055, col); return this.lamp(x, y - 0.05, z, col, k, 2.2); }
  disc(x, y, z, r, col, n = 12) { const S = this.gl, W = cellOf('white'), u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2, C = rgb(col), k = S.n; S.vert(this.pt(x, y, z), [0, -1, 0], u, v, C, 1); for (let i = 0; i <= n; i++) { const a = (i / n) * 6.28319; S.vert(this.pt(x + Math.cos(a) * r, y, z + Math.sin(a) * r), [0, -1, 0], u, v, C, 1); } for (let i = 1; i <= n; i++) S.I.push(k, k + i, k + i + 1); return this; }
  glowBall(x, y, z, r, col, seg = 10) { const g = new THREE.SphereGeometry(r, seg, seg < 7 ? 4 : 7), P = g.attributes.position, S = this.gl, W = cellOf('white'), u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2, C = rgb(col), k = S.n; for (let i = 0; i < P.count; i++) S.vert(this.pt(x + P.getX(i), y + P.getY(i), z + P.getZ(i)), [0, 1, 0], u, v, C, 1); for (const i of g.index.array) S.I.push(k + i); g.dispose(); return this; }
  glowBox(x, y, z, w, h, d, col, cell = 'white') { return this.pack(x, y, z, w, h, d, cell, col, col, { S: this.gl, back: true }).flat(this.gl, x, y - h / 2, z, w, d, 'white', col, -1); }
  // ---- the light
  light(amb = 0.5, gain = 1) { for (const _ of this.lightSteps(amb, gain)); return this; }
  * lightSteps(amb, gain) { // (in steps, so a shop can be built over many frames: interiors.js)
    const L = this.lamps, B = this.blk, R = this.room, X0 = R?.cx || 0, Z0 = R?.cz || 0; if (!L.length) return;
    const E = (x, y, z, nx, ny, nz, out, shade) => {
      let r = 0, g = 0, b = 0;
      for (const l of L) {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, q = dx * dx + dy * dy + dz * dz, d = Math.sqrt(q) || 1; let e = l.k * Math.max(0, 0.3 + 0.7 * (dx * nx + dy * ny + dz * nz) / d) * Math.max(0.12, dy / d) / (1 + q / l.r2); if (e < 0.004) continue;
        if (shade) for (const k of B) if (hit(k, x, y, z, dx, dy, dz)) { e *= 0.28; break; }
        r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2];
      }
      out[0] = r; out[1] = g; out[2] = b;
    };
    // how bright the open floor is on average: the light is set so that comes to 1
    const o = [0, 0, 0]; let s = 0, n = 0; if (R) for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { E(X0 + (i / 4 - 1) * R.W * 0.9, R.y + 0.4, Z0 + (j / 4 - 1) * R.D * 0.9, 0, 1, 0, o, false); s += (o[0] + o[1] + o[2]) / 3; n++; }
    const K = ((1.06 - amb) * gain) / Math.max(1e-3, n ? s / n : 1);
    const run = (P, N, C, i, j, shell) => {
      const x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2]; E(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, nx, ny, nz, o, shell);
      let a = 1;
      if (shell && R) { // darker into the corners, and where something stands on the floor
        const e = [R.W - Math.abs(x - X0), R.D - Math.abs(z - Z0), y - R.y, R.y + R.h - y].map((v) => Math.max(0, v)); const near = (v) => 0.66 + 0.34 * Math.min(1, v / 0.65);
        if (Math.abs(nx) < 0.5) a *= near(e[0]); if (Math.abs(nz) < 0.5) a *= near(e[1]); if (Math.abs(ny) < 0.5) a *= near(e[2]) * near(e[3]);
        for (const k of B) { const dx = Math.max(k[0] - x, 0, x - k[3]), dy = Math.max(k[1] - y, 0, y - k[4]), dz = Math.max(k[2] - z, 0, z - k[5]), q = Math.sqrt(dx * dx + dy * dy + dz * dz); if (q < 0.42) a = Math.min(a, 0.42 + 0.58 * (q / 0.42)); }
      } else if (R && ny < 0.5) a = 0.7 + 0.3 * Math.min(1, Math.max(0, y - R.y) / 0.7);
      const up = ny < -0.5 && shell, am = amb + (up ? 1.45 : ny < -0.5 ? 0.24 : 0); C[j] *= (am + o[0] * K) * a; C[j + 1] *= (am + o[1] * K) * a * (up ? 1.07 : 1); C[j + 2] *= (am + o[2] * K) * a * (up ? 1.24 : 1); // (a ceiling only gets the warm light off the floor: made up for here)
    };
    this.run = run; for (const p of this.b.parts) { if (p.nb) continue; p.C = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) { if ((i & 63) === 63) yield; p.C[i * 3] = p.VC ? p.VC[i * 3] : p.r; p.C[i * 3 + 1] = p.VC ? p.VC[i * 3 + 1] : p.g; p.C[i * 3 + 2] = p.VC ? p.VC[i * 3 + 2] : p.b; run(p.P, p.Q, p.C, i * 3, i * 3, p.shell); } yield; }
    const S = this.pr; for (let i = 0; i < S.n; i++) { if ((i & 63) === 63) yield; if (!S.nb[i]) run(S.P, S.N, S.C, i * 3, i * 3, false); }
  }
  // the finished meshes, added to the group
  done(group, o) { const it = this.doneSteps(group, o); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  * doneSteps(group, { cast = false, amb = 0.5, gain = 1 } = {}) {
    settle(this.b.parts, this.planes); yield; yield* this.lightSteps(amb, gain); const M = fitMats(), out = []; const lit = this.b.parts;
    if (lit.length) { const m = this.b.mesh({ cast }); const C = m.geometry.attributes.color.array; let v = 0; for (const p of lit) { if (p.C) C.set(p.C, v * 3); v += p.n; } m.name = 'fit'; m.material = surfAll(false); out.push(m); }
    if (this.pr.n) out.push(this.pr.mesh(M.print)); if (this.gl.n) out.push(this.gl.mesh(M.glow)); if (this.mi.n) out.push(this.mi.mesh(M.mirror, false)); if (this.gs.n) { const g = this.gs.mesh(M.glass, false); g.renderOrder = 2; out.push(g); }
    for (const m of out) { m.userData.fit = true; group.add(m); } this.pr = this.gl = this.gs = this.mi = null; return out;
  }
}
// Pieces built flush with each other would flicker where their faces meet in one plane: each piece whose outer faces share
// a plane with an earlier one's is drawn in by a hair (1-9 mm at most), which nobody sees
export function settle(parts, B = new Map()) {
  const q = (v) => Math.floor(v / 0.0011), D = [0, 0.0011, 0.0022, 0.0033, 0.0044, 0.0055, 0.0066, 0.0077, 0.0088];
  const clash = (k, u0, u1, v0, v1) => { for (let i = -1; i < 2; i++) { const L = B.get(k + i); if (L) for (let j = 0; j < L.length; j += 4) if (u0 < L[j + 1] - 0.003 && u1 > L[j] + 0.003 && v0 < L[j + 3] - 0.003 && v1 > L[j + 2] + 0.003) return true; } return false; };
  for (const p of parts) {
    if (p.asis) continue; const P = p.P, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const a = i % 3; if (P[i] < lo[a]) lo[a] = P[i]; if (P[i] > hi[a]) hi[a] = P[i]; }
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, h = (hi[a] - lo[a]) / 2, c = (hi[a] + lo[a]) / 2, K = (e, s) => (a * 2 + (s > 0 ? 1 : 0)) * 4e6 + 2e6 + q(c + s * (h - e)); let e = 0;
      if (!p.shell && h > 0.0015) for (const t of D) { if (t > h * 0.5) break; e = t;  if (!clash(K(t, 1), lo[u], hi[u], lo[v], hi[v]) && !clash(K(t, -1), lo[u], hi[u], lo[v], hi[v])) break; }
      if (e) { const f = 1 - e / h; for (let i = a; i < P.length; i += 3) P[i] = c + (P[i] - c) * f; }
      for (const s of [1, -1]) { const k = K(e, s), L = B.get(k); if (L) L.push(lo[u], hi[u], lo[v], hi[v]); else B.set(k, [lo[u], hi[u], lo[v], hi[v]]); }
    }
  }
}
function hit(b, x, y, z, dx, dy, dz) { // does the way from a point to a lamp go through the box
  let t0 = 0.02, t1 = 0.98;
  for (let a = 0; a < 3; a++) { const o = a === 0 ? x : a === 1 ? y : z, d = a === 0 ? dx : a === 1 ? dy : dz, lo = b[a] + 0.01, hi = b[a + 3] - 0.01; if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) { const t = p; p = q; q = t; } if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) return false; }
  return true;
}
// the same dice for everyone: rnd = seed(12); rnd() 0-1
export const seed = (s) => { let a = (s | 0) || 1; return () => { a = (a * 1664525 + 1013904223) | 0; return ((a >>> 8) & 0xffffff) / 0x1000000; }; };
