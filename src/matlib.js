// The shared surfaces every new room, shop, prop and building is made of (Phase 11.a, "the material library"): brick,
// plaster, wood, carpet, marble, steel... 32 photo-scanned CC0 surfaces (tools/matlib-build.py) in two texture arrays,
// so they all share one shader and one pair of textures, and a whole room can be ONE draw call:
//   surf('woodFloor')                          a material for one mesh (cached: ask again, get the same one)
//   surf('plaster', { color: 0x9fb0a0 })       tinted: the surface's own colour is taken out first (natural: true keeps it)
//   const b = new Batch(); b.box(x, y, z, w, h, d, 'wood', 0x8a5a30, { bevel: 0.01 }); group.add(b.mesh())
// No UVs needed: a surface is laid on from the side a face points, in metres, so it's the same size everywhere. By
// default it's fixed to the world's axes (rooms, buildings); { object: true } fixes it to the object (cars, held things).
import * as THREE from 'three';
import { SURF } from './matlib-table.js';

export const LAYER = Object.fromEntries(SURF.map((s, i) => [s[0], i]));
const N = SURF.length;
const one = (r, g, b) => { const d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) d.set([r, g, b, 255], i * 4); const t = new THREE.DataArrayTexture(d, 1, 1, N); t.needsUpdate = true; return t; };
// (one grey texel a layer until the sheets arrive; the uniforms are shared by every surface material)
export const U = {
  sfCol: { value: one(128, 128, 128) }, sfNr: { value: one(128, 128, 170) },
  sfTab: { value: SURF.map((s) => new THREE.Vector4(...s[3], s[1])) }, sfMetal: { value: SURF.map((s) => s[2]) },
};
let size = 0, loading = null;

// Loads the sheets: 'low' / 'medium' the half-size ones, else full size. Safe to call again on a quality change.
export function loadSurfaces(quality = 'medium') {
  const cell = quality === 'low' || quality === 'medium' ? 256 : 512;
  if (cell <= size || typeof document === 'undefined') return loading || Promise.resolve();
  size = cell; const suf = cell === 256 ? '_s' : '';
  const sheet = async (file, srgb) => {
    const im = new Image(); im.src = new URL(`../assets/textures/${file}`, import.meta.url).href; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = cell; const g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(cell * cell * 4 * N);
    for (let i = 0; i < N; i++) {
      g.drawImage(im, (i % 8) * cell, (i >> 3) * cell, cell, cell, 0, 0, cell, cell); d.set(g.getImageData(0, 0, cell, cell).data, i * cell * cell * 4);
      if (i % 8 === 7) await new Promise((r) => setTimeout(r)); // (a slice at a time: no long freeze)
    }
    const t = new THREE.DataArrayTexture(d, cell, cell, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // (the graphics chip has its copy: 6-32 MB less in memory)
    return t;
  };
  return (loading = Promise.all([sheet(`surf_col${suf}.webp`, true), sheet(`surf_nr${suf}.jpg`, false)]).then(([a, b]) => {
    if (size !== cell) { a.dispose(); b.dispose(); return; } // (a bigger set was asked for meanwhile)
    const o = [U.sfCol.value, U.sfNr.value]; U.sfCol.value = a; U.sfNr.value = b; o.forEach((t) => t.dispose());
  }, (e) => { size = 0; console.warn('surfaces', e?.message || e); }));
}

const VERT = `#include <begin_vertex>
  { vec4 sq = vec4(transformed, 1.0); vec3 sn = objectNormal;
  #ifdef USE_INSTANCING
    sq = instanceMatrix * sq; sn = mat3(instanceMatrix) * sn;
  #endif
  #ifdef SURF_WORLD
    vSfP = mat3(modelMatrix) * sq.xyz + mod(modelMatrix[3].xyz, 100.0); vSfN = mat3(modelMatrix) * sn; // (kept near 0: float precision 25 miles out)
  #else
    vSfP = sq.xyz; vSfN = sn;
  #endif
  vSfL = sl; }`;
const HEAD = `#include <common>
  precision highp sampler2DArray;
  uniform sampler2DArray sfCol, sfNr; uniform vec4 sfTab[${N}]; uniform float sfMetal[${N}]; uniform vec4 sfMat;
  #ifndef SURF_WORLD
  uniform mat3 normalMatrix;
  #endif
  varying vec3 vSfP, vSfN; varying float vSfL; vec3 sfNrm; float sfRough, sfMet;`;
// sfMat: x = layer (added to the vertex's own), y = tint 0 / 1, z = bump, w = tile size multiplier
const FRAG = `#include <color_fragment>
  { float sv = vSfL + 0.01, L = floor(sv) + sfMat.x, tint = max(sfMat.y, step(0.25, fract(sv))); int li = int(L); vec4 tab = sfTab[li];
    vec3 n0 = normalize(vSfN) * (gl_FrontFacing ? 1.0 : -1.0), an = abs(n0), q = vSfP / (tab.w * sfMat.w), T, B;
    if (an.y >= an.x && an.y >= an.z) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -sign(n0.y)); }
    else if (an.x >= an.z) { T = vec3(0.0, 0.0, -sign(n0.x)); B = vec3(0.0, 1.0, 0.0); }
    else { T = vec3(sign(n0.z), 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
    vec3 dx = dFdx(q), dy = dFdy(q); // (worked out before the side is picked: no seam where a round thing changes side)
    vec2 uv = vec2(dot(q, T), dot(q, B)), gx = vec2(dot(dx, T), dot(dx, B)), gy = vec2(dot(dy, T), dot(dy, B));
    vec3 c = textureGrad(sfCol, vec3(uv, L), gx, gy).rgb, nr = textureGrad(sfNr, vec3(uv, L), gx, gy).rgb;
    diffuseColor.rgb *= mix(c, c / max(tab.rgb, vec3(0.02)), tint);
    vec2 b = (nr.rg * 2.0 - 1.0) * sfMat.z; sfNrm = normalize(n0 + T * b.x + B * b.y); sfRough = nr.b; sfMet = sfMetal[li]; }`;
export function surfPatch(m, { layer = 0, tint = false, bump = 1, scale = 1, object = false } = {}) {
  const sfMat = { value: new THREE.Vector4(layer, tint ? 1 : 0, bump, scale) };
  if (!object) m.defines = { ...m.defines, SURF_WORLD: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { sfMat });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sl; varying vec3 vSfP, vSfN; varying float vSfL;').replace('#include <begin_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD).replace('#include <color_fragment>', FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * sfRough, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * sfMet;')
      .replace('#include <normal_fragment_maps>', object ? 'normal = normalize(normalMatrix * sfNrm);' : 'normal = normalize((viewMatrix * vec4(sfNrm, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => (object ? 'surf-o' : 'surf-w');
  return m;
}
const cache = new Map();
// opt: color (tints: see natural), natural (color multiplies the surface as it is), rough (x the scan's), bump (0-2),
// scale (x the tile's size), object, side, metal (0 turns a metal surface into paint), glow (emissive colour), glowK
export function surf(name, opt = {}) {
  const layer = LAYER[name]; if (layer === undefined) throw new Error('no such surface: ' + name);
  const k = JSON.stringify([name, opt]); let m = cache.get(k); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: opt.color ?? 0xffffff, roughness: opt.rough ?? 1, metalness: opt.metal ?? 1, side: opt.side ?? THREE.FrontSide });
  if (opt.glow) { m.emissive.set(opt.glow); m.emissiveIntensity = opt.glowK ?? 1; }
  surfPatch(m, { layer, tint: opt.color !== undefined && !opt.natural, bump: opt.bump, scale: opt.scale, object: opt.object });
  m.name = 'surf:' + name; m.userData.shared = true; cache.set(k, m); return m;
}
// the one material of every Batch: surface and colour come with the vertices
const multi = {};
export function surfAll(object = false) {
  const k = object ? 'o' : 'w';
  if (!multi[k]) { const m = multi[k] = surfPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), { object }); m.name = 'surf:batch'; m.userData.shared = true; }
  return multi[k];
}
// the same without the sun: a room seen through an open garage, shop or hangar door from the street (doorway.js), lit by
// what's worked into its colours, day and night. (its surfaces go by the room's own axes: a door can face any way)
export function surfLit() {
  if (!multi.l) { const m = multi.l = surfPatch(new THREE.MeshBasicMaterial({ vertexColors: true }), { object: true }), f = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { f(sh); sh.vertexShader = sh.vertexShader.replace('vec3 sn = objectNormal;', 'vec3 sn = normal;'); };
    m.customProgramCacheKey = () => 'surf-l'; m.name = 'surf:lit'; m.userData.shared = m.userData.keep = true; }
  return multi.l;
}
export const warmSurf = () => [surfAll(), surfAll(true), surfLit(), surf('plaster'), surf('plaster', { object: true }), surf('plaster', { side: THREE.DoubleSide })];

// Detail levels for a thing that stands in the world: new Detail([[near, 0], [mid, 18], [far, 60], [null, 160]]) (metres
// at Medium; null = nothing drawn). Low brings the switches closer, High and Ultra push them out.
let detailK = 1;
export let plainShapes = false; // (Low: rooms are built with square edges and fewer-sided round things)
const sides = (n, r) => (plainShapes && n > 6 && r < 0.4 ? Math.max(6, Math.round(n * 0.3) * 2) : n);
export const setDetail = (q) => { plainShapes = q === 'low'; detailK = q === 'low' ? 0.6 : q === 'high' ? 1.35 : q === 'ultra' ? 2 : 1; };
export class Detail extends THREE.LOD {
  constructor(levels) { super(); for (const [o, d] of levels) this.addLevel(o || new THREE.Object3D(), d, 0.08); }
  update(camera) {
    const L = this.levels, e = this.matrixWorld.elements, c = camera.matrixWorld.elements, d = Math.hypot(c[12] - e[12], c[13] - e[13], c[14] - e[14]) / (camera.zoom * detailK);
    let i = 0; for (let k = 1; k < L.length; k++) if (d >= L[k].distance * (L[k].object.visible ? 0.92 : 1)) i = k; // (a switch back in needs 8% nearer: no flicker on the line)
    if (i !== this._cur) { this._cur = i; L.forEach((l, k) => { l.object.visible = k === i; }); }
    this._currentLevel = i;
  }
}

// A box with its edges taken off (they catch the light; a perfectly sharp edge is what makes a thing look like a block).
// bevel 0 = a plain box. Origin in the middle, like BoxGeometry.
// The shape is worked out once for each of the three kinds of edge; a box is that shape with its corners moved out to size
// (a shop is thousands of boxes, put together while you drive past).
const BOXES = new Map();
export function bevelBox(w, h, d, bevel = 0.01) {
  const b = plainShapes ? (bevel < 0.02 ? 0 : Math.min(0.019, w * 0.45, h * 0.45, d * 0.45)) : Math.min(bevel, w * 0.45, h * 0.45, d * 0.45), kind = b >= 0.05 ? 3 : b >= 0.02 ? 2 : b > 0 ? 1 : 0;
  if (!kind) return shapeBox(w, h, d, 0);
  let T = BOXES.get(kind);
  if (!T) { // P = core + V * edge, core = the sign of each corner times what's left of the half size
    const e = [0, 0.01, 0.03, 0.1][kind], g = shapeBox(2, 2, 2, e), P = g.attributes.position.array, n = P.length, S = new Int8Array(n), V = new Float32Array(n);
    for (let i = 0; i < n; i++) { S[i] = Math.sign(P[i]); V[i] = (P[i] - S[i] * (1 - e)) / e; if (Math.abs(V[i]) < 1e-4) V[i] = 0; }
    BOXES.set(kind, (T = { S, V, N: g.attributes.normal.array, I: g.index.array }));
  }
  const n = T.S.length, P = new Float32Array(n), cx = w / 2 - b, cy = h / 2 - b, cz = d / 2 - b;
  for (let i = 0; i < n; i += 3) { P[i] = T.S[i] * cx + T.V[i] * b; P[i + 1] = T.S[i + 1] * cy + T.V[i + 1] * b; P[i + 2] = T.S[i + 2] * cz + T.V[i + 2] * b; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(T.N.slice(), 3)); g.setIndex(new THREE.BufferAttribute(T.I.slice(), 1));
  return g;
}
function shapeBox(w, h, d, b) {
  if (b >= 0.02) { // big enough to see round: a rounded box with smooth normals (cushions, bumpers, sofa arms)
    const k = b < 0.05 ? 2 : 3, n = 2 * k + 1, g = new THREE.BoxGeometry(2, 2, 2, n, n, n), P = g.attributes.position, Q = g.attributes.normal, v = new THREE.Vector3(), H = [w / 2, h / 2, d / 2];
    for (let i = 0; i < P.count; i++) {
      const c = [P.getX(i), P.getY(i), P.getZ(i)], core = c.map((x, a) => Math.sign(x) * (H[a] - b));
      v.set(...c.map((x) => { const j = Math.round((Math.abs(x) + 1) * n / 2) - k - 1; return Math.sign(x) * Math.tan((j / k) * Math.PI / 4); })).normalize();
      P.setXYZ(i, core[0] + v.x * b, core[1] + v.y * b, core[2] + v.z * b); Q.setXYZ(i, v.x, v.y, v.z);
    }
    g.deleteAttribute('uv'); return g;
  }
  if (!(b > 0)) { const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('uv'); return g; }
  const H = [w / 2, h / 2, d / 2], P = [], NO = [], I = [];
  const quad = (a, n) => { const k = P.length / 3; const e = [0, 1, 2].map((i) => a[1][i] - a[0][i]), f = [0, 1, 2].map((i) => a[2][i] - a[0][i]); const cr = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0; for (const p of a) { P.push(...p); NO.push(...n); } if (a.length === 4) I.push(...(flip ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3])); else I.push(...(flip ? [k, k + 2, k + 1] : [k, k + 1, k + 2])); };
  const r2 = Math.SQRT1_2, r3 = 1 / Math.sqrt(3), pt = (ax, v) => { const o = [0, 0, 0]; ax.forEach((a, i) => { o[a] = v[i]; }); return o; };
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[a] = s;
      quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => pt([a, u, v], [s * H[a], i * (H[u] - b), j * (H[v] - b)])), n); // the face
      for (const t of [-1, 1]) { const m = [0, 0, 0]; m[u] = s * r2; m[v] = t * r2; // the four edges along a
        quad([pt([a, u, v], [-(H[a] - b), s * H[u], t * (H[v] - b)]), pt([a, u, v], [H[a] - b, s * H[u], t * (H[v] - b)]), pt([a, u, v], [H[a] - b, s * (H[u] - b), t * H[v]]), pt([a, u, v], [-(H[a] - b), s * (H[u] - b), t * H[v]])], m); }
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) quad([[x * H[0], y * (H[1] - b), z * (H[2] - b)], [x * (H[0] - b), y * H[1], z * (H[2] - b)], [x * (H[0] - b), y * (H[1] - b), z * H[2]]], [x * r3, y * r3, z * r3]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setIndex(I);
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
// Collects static pieces into one mesh. Every piece: surface name, colour (null = the surface as it is; a number tints
// it), opt { rx, ry, rz, sx, sy, sz, bevel, natural }. Coordinates are the group's. mesh() once at the end.
export class Batch {
  constructor() { this.parts = []; this.nv = 0; this.ni = 0; }
  add(geo, x, y, z, name, color = null, o = {}) {
    const layer = LAYER[name]; if (layer === undefined) throw new Error('no such surface: ' + name);
    const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)); _n.getNormalMatrix(_m);
    const n = pos.count, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), I = new Uint32Array(idx ? idx.count : n);
    for (let i = 0; i < n; i++) { _p.fromBufferAttribute(pos, i).applyMatrix4(_m).toArray(P, i * 3); _p.fromBufferAttribute(nor, i).applyNormalMatrix(_n).toArray(Q, i * 3); }
    const flip = _m.determinant() < 0; for (let i = 0; i < I.length; i++) I[i] = idx ? idx.getX(i) : i; if (flip) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    _c.set(color ?? 0xffffff); this.parts.push({ P, Q, I, n, l: layer + (color !== null && !o.natural ? 0.5 : 0), r: _c.r, g: _c.g, b: _c.b }); this.nv += n; this.ni += I.length;
    if (!geo.userData.keep) geo.dispose();
    return this;
  }
  box(x, y, z, w, h, d, name, color = null, o = {}) { return this.add(bevelBox(w, h, d, o.bevel ?? 0.008), x, y, z, name, color, o); }
  cyl(x, y, z, r, h, name, color = null, o = {}) { return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, sides(o.seg ?? 16, r), 1), x, y, z, name, color, o); }
  ball(x, y, z, r, name, color = null, o = {}) { return this.add(new THREE.SphereGeometry(r, sides(o.seg ?? 14, r), sides(o.seg2 ?? 10, r)), x, y, z, name, color, o); }
  mesh({ object = false, cast = false, receive = true } = {}) {
    const P = new Float32Array(this.nv * 3), Q = new Float32Array(this.nv * 3), C = new Float32Array(this.nv * 3), L = new Float32Array(this.nv), I = this.nv > 65535 ? new Uint32Array(this.ni) : new Uint16Array(this.ni);
    let v = 0, k = 0;
    for (const p of this.parts) { P.set(p.P, v * 3); Q.set(p.Q, v * 3); for (let i = 0; i < p.n; i++) { const c = p.VC; C[(v + i) * 3] = c ? c[i * 3] : p.r; C[(v + i) * 3 + 1] = c ? c[i * 3 + 1] : p.g; C[(v + i) * 3 + 2] = c ? c[i * 3 + 2] : p.b; L[v + i] = p.VL ? p.VL[i] : p.l; } for (const i of p.I) I[k++] = i + v; v += p.n; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('sl', new THREE.BufferAttribute(L, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, surfAll(object)); m.castShadow = cast; m.receiveShadow = receive; m.name = 'batch'; this.parts = []; return m;
  }
}
