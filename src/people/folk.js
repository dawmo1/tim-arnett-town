// The people themselves: bodies, faces, clothes, hair and hats from assets/models/folk.bin (built by assets/src/people/
// build.py from the CC0 MakeHuman base) and their painted layers (assets/textures/folk_l.webp, folk_m.webp).
// Everyone is put together on the CPU when they're made: the skin of their body type and face, minus what their clothes
// cover, plus their garments, hair and so on, stretched to that same body, all in one skinned geometry with three levels of
// detail (one index range each). So a person is one draw, near or far, and shares one shader with everybody else.
import * as THREE from 'three';
import { normLook, SKIN, HAIRC, CLOTH, BODIES, FACES, FEMALE_BODIES, MASKS } from './looks.js';
import { wear, SLOTS } from './wardrobe.js';

let H = null, buf = null, near = null, sheets = null; // (near: the second file, what only the finest level needs)
const TEX = { value: null }; // the sheets, shared by everybody's material: the small ones first, the full ones once they're in
export const ready = () => !!H;
const TA = { i1: Int8Array, u1: Uint8Array, i2: Int16Array, u2: Uint16Array, u4: Uint32Array, f4: Float32Array };
// [at, type, count, at in the second file, count there]
const arr = (r) => { const T = TA[r[1]], a = new T(buf, r[0], r[2]); if (!near || !r[4]) return a; const b = new T(r[2] + r[4]); b.set(a); b.set(new T(near, r[3], r[4]), r[2]); return b; };
const image = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });

// fetched with the other models behind the loading screen (assets.js loadAssets)
export async function loadFolk(bytes) {
  if (H) return;
  const [b, l, m] = await Promise.all([bytes('folk.bin'), image('assets/textures/folk_ls.webp'), image('assets/textures/folk_ms.webp')]);
  const n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  buf = b.slice(4 + n); sheets = [l, m]; H = h; getBytes = bytes;
}
// the rest (finer bodies, sharper paint) comes once everything needed to play is in; Low never fetches it
let getBytes = null, quality = '', asked = false, may = false;
export function loadRest() {
  may = true; if (asked || !H || !TEX.value || quality === 'low') return; asked = true;
  getBytes('folk_near.bin').then((b) => { const n = new Uint32Array(b, 0, 1)[0]; near = b.slice(4 + n); parts.clear(); skin = null; }).catch((e) => console.warn('finer people failed', e));
  Promise.all([image('assets/textures/folk_l.webp'), image('assets/textures/folk_m.webp')]).then((s) => layers(s, CELLS[quality] || 384, true)).then((t) => { const o = TEX.value; TEX.value = t; o.dispose(); }).catch((e) => console.warn('sharper people failed', e));
}
export const layerOf = (name) => { const i = H.layers.indexOf(H.small?.[name] || name); return i < 0 ? 0 : i; };
export const hasPart = (n) => !!H.parts[n];

// ---- the layers: a texture array, two bytes a texel (lightness, mask) ----
const CELLS = { medium: 384, high: 512, ultra: 512 };
async function layers(sheets, S, slow) {
  const n = H.layers.length, cols = H.cols, d = new Uint8Array(S * S * 2 * n);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  for (let k = 0; k < 2; k++) { const im = sheets[k], w = im.width / cols; for (let i = 0; i < n; i++) { if (slow) await new Promise((ok) => setTimeout(ok, 24)); x.drawImage(im, (i % cols) * w, Math.floor(i / cols) * w, w, w, 0, 0, S, S); const p = x.getImageData(0, 0, S, S).data, o = i * S * S * 2 + k; for (let j = 0, e = S * S; j < e; j++) d[o + j * 2] = p[j * 4]; } }
  const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = slow ? 4 : 2; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };
  c.width = c.height = 1; return t;
}
let first = 0;  // the finest level anyone is built with (Low leaves the finest out: half the work and memory a person)
let bmap = null; // the file's bone order -> the skeleton's
export function initFolk(q, bones) {
  quality ||= q; bmap = H.bones.map((n) => Math.max(0, bones.indexOf(n)));
  if (!TEX.value) { TEX.value = blank(); const s = sheets; sheets = null; layers(s, quality === 'low' ? 160 : s[0].width / H.cols, false).then((t) => { TEX.value.dispose(); TEX.value = t; if (may) loadRest(); }); } // (an async function: it's done before the next frame)
}
const blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array(H.layers.length * 2), 1, 1, H.layers.length); t.format = THREE.RGFormat; t.needsUpdate = true; return t; };
const boned = (a) => a.map((b) => bmap[b]); // (a copy: the file's own bytes are read again when the second file comes)

// ---- putting a body together ----
const parts = new Map();
function part(name) {
  let p = parts.get(name); if (p) return p;
  const s = H.parts[name]; if (!s) return null;
  p = { ...s }; for (const k of ['p', 'n', 'uv', 'bi', 'bw', 'weld', 'bind', 'bindw', 'mor']) if (s[k]) p[k] = arr(s[k]);
  p.bi = boned(p.bi); p.idx = s.idx.map(arr); p.cover = s.cover && s.cover.map(arr); parts.set(name, p); return p;
}
let skin = null;
function skinData() {
  if (skin) return skin;
  const s = H.skin; skin = { ...s }; for (const k of ['p', 'uv', 'slot', 'bi', 'bw', 'weld', 'mor', 'hv']) skin[k] = arr(s[k]);
  skin.bi = boned(skin.bi); skin.idx = s.idx.map(arr); skin.body = s.body.map(arr); skin.face = s.face.map(arr); return skin;
}
const cache = new Map(); // key -> { geo, n (people using it), at }
const U = 1e-4; // positions are in tenths of a millimetre
let CAGE = null, DLT = [null, null], fn = null;

function build(W, L, from) {
  const K = skinData(), nS = from ? K.at1 : K.p.length / 3, n3 = nS * 3, body = K.body[L[1]] || K.body[0], face = K.face[L[2] % FACES] || K.face[0], fem = FEMALE_BODIES.includes(L[1]);
  if (!CAGE || CAGE.length < n3) { CAGE = new Float32Array(n3); DLT[0] = new Float32Array(n3); DLT[1] = new Float32Array(n3); }
  for (let i = 0; i < n3; i++) CAGE[i] = (K.p[i] + body[i]) * U;
  const hv = K.hv; for (let j = 0; j < hv.length && hv[j] < nS; j++) { const v = hv[j] * 3; CAGE[v] += face[j * 3] * U; CAGE[v + 1] += face[j * 3 + 1] * U; CAGE[v + 2] += face[j * 3 + 2] * U; }
  const ref = [K.body[0], K.body[3]], d0 = DLT[0], d1 = DLT[1];
  for (let i = 0; i < n3; i++) { const p = K.p[i]; d0[i] = CAGE[i] - (p + ref[0][i]) * U; d1[i] = CAGE[i] - (p + ref[1][i]) * U; }
  const list = W.parts.map(([n, slot, o, sq]) => { const p = part(n); return p && { p, slot, o, sq }; }).filter(Boolean);
  // which skin triangles the clothes leave showing, per level
  const cov = K.idx.map((ix, l) => { if (l < from) return null; const m = new Uint8Array(ix.length / 3); for (const { p } of list) { const c = p.cover?.[l]; if (c) for (let t = 0; t < m.length; t++) if (c[t >> 3] & (1 << (t & 7))) m[t] = 1; } if (W.noHead) for (let t = 0; t < m.length; t++) if (!K.slot[ix[t * 3]]) m[t] = 1; return m; });
  const map = new Int32Array(nS).fill(-1); let nv = 0; const use = [];
  for (let l = 2; l >= from; l--) { const ix = K.idx[l], c = cov[l]; for (let t = 0; t < c.length; t++) if (!c[t]) for (let k = 0; k < 3; k++) { const v = ix[t * 3 + k]; if (map[v] < 0) { map[v] = nv++; use.push(v); } } }
  const nSk = nv; for (const q of list) { q.at = nv; nv += q.n = from ? q.p.at1 : q.p.p.length / 3; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), UV = new Uint16Array(nv * 4), BI = new Uint8Array(nv * 4), BW = new Uint8Array(nv * 4), M = new Int16Array(nv * 4);
  // skin
  const sn = normals(CAGE, K.idx[from], K.weld, nS);
  for (let i = 0; i < nSk; i++) {
    const v = use[i]; for (let k = 0; k < 3; k++) { P[i * 3 + k] = CAGE[v * 3 + k]; N[i * 4 + k] = sn[v * 3 + k] * 127; }
    UV[i * 4] = K.uv[v * 2]; UV[i * 4 + 1] = K.uv[v * 2 + 1]; UV[i * 4 + 2] = K.slot[v]; for (let k = 0; k < 4; k++) { BI[i * 4 + k] = K.bi[v * 4 + k]; BW[i * 4 + k] = K.bw[v * 4 + k]; M[i * 4 + k] = K.mor[v * 4 + k]; }
  }
  for (const { p, slot, at, o, sq, n } of list) {
    const D = p.ref === 3 ? d1 : d0, q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = p.bindw[i * 4 + k]; if (!w) continue; const v = p.bind[i * 4 + k] * 3; x += D[v] * w; y += D[v + 1] * w; z += D[v + 2] * w; }
      q[i * 3] = p.p[i * 3] * U + x / 255; q[i * 3 + 1] = p.p[i * 3 + 1] * U + y / 255; q[i * 3 + 2] = p.p[i * 3 + 2] * U + z / 255;
    }
    if (sq) for (let i = 0; i < n; i++) { // hair under a hat lies flat
      const y = q[i * 3 + 1], k = Math.max(0, Math.min(1, (y - 1.655) / 0.03)); if (!k) continue; const a = q[i * 3], b = y - 1.645, c = q[i * 3 + 2] + 0.012, e = Math.hypot(Math.hypot(a / 0.081, b / 0.122), c / 0.106); if (e <= 1) continue; const f = 1 - k * (1 - 1 / e); q[i * 3] = a * f; q[i * 3 + 1] = 1.645 + b * f; q[i * 3 + 2] = c * f - 0.012;
    }
    P.set(q, at * 3); const nn = p.weld ? normals(q, p.idx[from] || p.idx[0], p.weld, n) : null, s = SLOTS[slot];
    for (let i = 0; i < n; i++) {
      const a = (at + i) * 4; for (let k = 0; k < 3; k++) N[a + k] = nn ? nn[i * 3 + k] * 127 : p.n[i * 3 + k];
      UV[a] = p.uv[i * 2]; UV[a + 1] = p.uv[i * 2 + 1]; UV[a + 2] = s; UV[a + 3] = o || 0; for (let k = 0; k < 4; k++) { BI[a + k] = p.bi[i * 4 + k]; BW[a + k] = p.bw[i * 4 + k]; if (p.mor) M[a + k] = p.mor[i * 4 + k]; }
    }
  }
  // indices: level 0, 1, 2 one after another; hair and other thin sheets again from behind
  let ni = 0; const lod = [], cnt = [];
  for (let l = 0; l < 3; l++) { if (l < from) { lod.push(null); continue; } let t = 0; for (const c of cov[l]) if (!c) t++; t *= 3; for (const { p } of list) t += (p.idx[l] || p.idx[p.idx.length - 1]).length; lod.push([ni, t]); ni += t; }
  const I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let w = 0;
  if (from) lod[0] = lod[1];
  for (let l = from; l < 3; l++) {
    const ix = K.idx[l], c = cov[l]; for (let t = 0; t < c.length; t++) if (!c[t]) { I[w++] = map[ix[t * 3]]; I[w++] = map[ix[t * 3 + 1]]; I[w++] = map[ix[t * 3 + 2]]; }
    for (const { p, at } of list) { const j = p.idx[l] || p.idx[p.idx.length - 1]; for (let t = 0; t < j.length; t++) I[w++] = j[t] + at; }
  }
  const g = new THREE.BufferGeometry(), at = (name, a, s, norm) => { const t = new THREE.BufferAttribute(a, s, norm); t.onUpload(drop); g.setAttribute(name, t); };
  at('position', P, 3); at('normal', N, 4, true); at('pUv', UV, 4); at('skinIndex', BI, 4); at('skinWeight', BW, 4, true); at('pMor', M, 4);
  const ia = new THREE.BufferAttribute(I, 1); ia.onUpload(drop); g.setIndex(ia);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); g.userData.lod = lod; g.userData.fem = fem; return g;
}
function drop() { this.array = new this.array.constructor(0); } // (the graphics chip has it now; `count` stays)
function normals(P, I, weld, n) {
  if (!fn || fn.length < n * 3) fn = new Float32Array(n * 3); const N = fn; N.fill(0, 0, n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [I[t], I[t + 1], I[t + 2]]) { const w = weld[v] * 3; N[w] += x; N[w + 1] += y; N[w + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const w = weld[i] * 3; if (w !== i * 3) continue; const l = 1 / (Math.sqrt(N[w] * N[w] + N[w + 1] * N[w + 1] + N[w + 2] * N[w + 2]) || 1); N[w] *= l; N[w + 1] *= l; N[w + 2] *= l; }
  for (let i = 0; i < n; i++) { const w = weld[i] * 3, v = i * 3; if (w === v) continue; N[v] = N[w]; N[v + 1] = N[w + 1]; N[v + 2] = N[w + 2]; }
  return N;
}
const KEEP_IDLE = 24;
// one shape is put together at a time, with a breath in between (a weak laptop would stutter when a street fills up); whoever
// is on screen goes first, and nobody is drawn until their own shape is there
export const EMPTY = new THREE.BufferGeometry(); EMPTY.userData.lod = [[0, 0], [0, 0], [0, 0]]; EMPTY.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); EMPTY.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(4), 4)); EMPTY.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0]), 4)); EMPTY.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
const queue = []; let done = -1e9; const REST = 14;
export function pump(e) {
  if (!queue.length || performance.now() - done < REST) return;
  if (e && e.geo === EMPTY) { const i = queue.indexOf(e); if (i > 0) { queue.splice(i, 1); queue.unshift(e); } }
  const q = queue.shift(); if (q.n > 0) { q.geo = build(q.W, q.L, 1); q.W = q.L = null; } else if (cache.get(q.key) === q) cache.delete(q.key); done = performance.now();
}
// you, and the person in the creator: at once, not in turn
export function hurry(e) { const i = queue.indexOf(e); if (i < 0) return; queue.splice(i, 1); queue.unshift(e); done = -1e9; pump(e); }
export function bodyFor(L) {
  const W = wear(L), key = L[1] + '|' + (L[2] % FACES) + '|' + W.parts.map((p) => p.join('.')).join('|') + (W.noHead ? 'h' : '');
  let e = cache.get(key); if (!e) { e = { key, geo: EMPTY, fine: null, n: 0, W, L }; cache.set(key, e); queue.push(e); } else if (e.geo === EMPTY && !queue.includes(e)) queue.push(e);
  e.n++; pump(e); cache.delete(key); cache.set(key, e); return { e, W };
}
export function letGo(e) {
  if (!e || --e.n > 0) return; let idle = 0; for (const x of cache.values()) if (x.n <= 0) idle++;
  if (idle > KEEP_IDLE) for (const [k, x] of cache) if (x.n <= 0) { if (x.geo !== EMPTY) x.geo.dispose(); x.fine?.dispose(); cache.delete(k); if (--idle <= KEEP_IDLE) break; }
}
export const folkStats = () => ({ geos: cache.size, layers: H?.layers.length, waiting: queue.length, sheet: TEX.value?.image.width, near: !!near });

// ---- the material ----
const NS = Object.keys(SLOTS).length;
const VERT_HEAD = `attribute vec4 pUv; attribute vec4 pMor; uniform float pW[8]; varying vec2 vPuv; varying float vSlot; varying vec2 vTat;`;
const VERT_MOVE = `{ int r = int(pMor.w + 0.5); if (r > 0 && r < 7) transformed += pMor.xyz * (0.15 / 32767.0) * pW[r]; vPuv = pUv.xy / 65535.0; vSlot = pUv.z; vTat = r == 7 ? pMor.xy / 32767.0 : vec2(-1.0); }`;
// a waistband (and the skin under it) sits a little further off for the depth test, so it never cuts through the hem of the shirt over it
const VERT_TUCK = `{ float ts = pUv.z, tk = abs(ts - ${SLOTS.bottom}.0) < 0.5 ? 0.035 : abs(ts - ${SLOTS.skin}.0) < 0.5 && abs(position.x) < 0.24 ? 0.07 * (1.0 - smoothstep(1.05, 1.15, position.y)) : 0.0;
  if (tk > 0.0) { vec4 pz = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - tk * smoothstep(0.76, 0.84, position.y), 1.0); gl_Position.z = pz.z / pz.w * gl_Position.w; } }`;
const FRAG_HEAD = `varying vec2 vPuv; varying float vSlot; varying vec2 vTat; uniform highp sampler2DArray pTex; uniform float pLay[${NS}]; uniform vec3 pA[${NS}]; uniform vec3 pB[${NS}]; uniform vec3 pN[${NS}]; uniform float pR[${NS}]; uniform float pTat; uniform vec3 pScalp; uniform vec3 pBeard; float pWrap = 0.0;`;
const FRAG_MAP = `
  int ps = int(vSlot + 0.5); vec2 pt = texture(pTex, vec3(vPuv, pLay[ps])).rg;
  bool pHair = ps == ${SLOTS.hair} || ps == ${SLOTS.beard};
  if (pHair && pt.g < 0.42) discard;
  float pl = pow(pt.r * 2.0, ps < 2 ? 1.6 : pHair ? 1.3 : 1.75); vec3 ps3 = ps < 2 ? pow(vec3(pl), vec3(0.80, 1.08, 1.26)) : vec3(pl); float wb = pHair ? 0.0 : clamp(1.0 - 2.0 * pt.g, 0.0, 1.0), wn = pHair ? 0.0 : clamp(2.0 * pt.g - 1.0, 0.0, 1.0);
  vec3 pc = (pA[ps] * (1.0 - wb - wn) + pB[ps] * wb + pN[ps] * wn) * ps3;
  if (pTat >= 0.0 && vTat.x >= 0.0) { vec2 tt = texture(pTex, vec3(vTat, pTat)).rg; pc = mix(pc, vec3(0.012, 0.02, 0.03) + pA[1] * 0.1 * tt.r, tt.g * 0.86); }
  if (ps == 0) { // roots painted into the skin where the hair starts, and beards
    float pr = 0.0; if (pScalp.x + pScalp.y > 0.0) pr = dot(texture(pTex, vec3(vPuv, pScalp.z)).rg, pScalp.xy);
    if (pBeard.x + pBeard.y > 0.0) pr = max(pr, dot(texture(pTex, vec3(vPuv, pBeard.z)).rg, pBeard.xy));
    pc = mix(pc, pA[5] * (0.45 + 0.5 * pl), min(1.0, pr) * 0.92); }
  if (!pHair && !gl_FrontFacing) pc *= 0.7; // (up a sleeve, inside a collar)
  diffuseColor.rgb *= pc; pWrap = ps < 2 ? 0.34 : pHair ? 0.2 : 0.12;`;
const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;';
// skin (and a little, cloth) lets light round the edge of the shadow, reddest last: people don't look like plastic
const WRAP = `float pDot = dot( geometryNormal, directLight.direction ); float dotNL = saturate( pDot ); vec3 pk = pWrap * vec3( 1.0, 0.42, 0.3 );
  vec3 irradiance = saturate( ( vec3( pDot ) + pk ) / ( 1.0 + pk ) ) * directLight.color;`;
let PHYS = null;
export function makeMaterial(L, W) {
  const vec = () => Array.from({ length: NS }, () => new THREE.Color(1, 1, 1));
  const u = { pTex: TEX, pLay: { value: new Float32Array(NS) }, pA: { value: vec() }, pB: { value: vec() }, pN: { value: vec() }, pR: { value: new Float32Array(NS).fill(0.85) }, pW: { value: new Float32Array(8) }, pTat: { value: -1 }, pScalp: { value: new THREE.Vector3() }, pBeard: { value: new THREE.Vector3() } };
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (!PHYS) { PHYS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(DOT, WRAP).replace('directSpecular += irradiance *', 'directSpecular += dotNL * directLight.color *'); // (the soft edge is for the skin, not its shine)
      if (PHYS === THREE.ShaderChunk.lights_physical_pars_fragment) console.warn('people: the light chunk changed, no soft skin'); }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MOVE).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_TUCK);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD).replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', 'pHair || gl_FrontFacing ? 1.0 : - 1.0')) // (hair is lit from its own side whichever way a strand faces)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pR[ps];').replace('#include <lights_physical_pars_fragment>', PHYS)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  if (pR[ps] > 0.88) { material.specularColor *= 0.3; }'); // (cloth has next to no shine)
  };
  m.customProgramCacheKey = () => 'folk5'; m.userData.U = u; dress(m, L, W); return m;
}
const col = (pal, i) => pal[((i % pal.length) + pal.length) % pal.length];
const EYES = [0x4b2e1e, 0x55371f, 0x5a7d96, 0x5a3a20, 0x5c5c38, 0x4e3220, 0x66603e, 0x5c3a22, 0x4a3020, 0x6b7f8c, 0x5a7d96, 0x5a3c22, 0x66747c, 0x5d7044, 0x3a2617];
// (the palette's skin tones are what's saved; painted skin wants them a little tanned, or pale people look like wax)
const warm = (h) => { const c = new THREE.Color(h), g = c.g, k = 0.5 + g * 0.5, up = 1 + 1.15 * Math.max(0, 1 - c.g / 0.14); c.r *= (1 - 0.39 * k) * up; c.g *= (1 - 0.60 * k) * up; c.b *= (1 - 0.64 * k) * up; const p = 1 - Math.max(0, g - 0.5); c.r *= p; c.g *= p ** 1.7; c.b *= p ** 1.9; return c; }; // (the palest skin keeps some blood in it)
// clothes: the palette pulled down a little (dyed cotton, not plastic), and denim that's always denim whatever its blue
const hsl = {}; const cloth = (h) => { const c = new THREE.Color(h); c.getHSL(hsl); return c.setHSL(hsl.h, hsl.s * 0.74, hsl.l * 0.92); };
const dull = (c) => { c.getHSL(hsl); return c.setHSL(hsl.h, hsl.s * 0.78, hsl.l * 0.86); }; // (trousers sit back a little)
const denim = (h) => { const c = cloth(h); c.getHSL(hsl); return hsl.s > 0.25 && hsl.h > 0.5 && hsl.h < 0.72 ? c.setHSL(0.6, Math.min(hsl.s, 0.42), Math.min(hsl.l, 0.27)) : c; };
// colours, layers and how shiny each piece is
export function dress(m, L, W = wear(L)) {
  const u = m.userData.U, A = u.pA.value, B = u.pB.value, N = u.pN.value, lay = u.pLay.value, R = u.pR.value, f = L[2] % FACES;
  const skinC = warm(col(SKIN, L[3])), hairC = col(HAIRC, L[5]);
  const set = (s, layer, a, b, n, r = 0.85) => { const i = SLOTS[s]; lay[i] = layerOf(layer); A[i].set(a); B[i].set(b); N[i].set(n); R[i] = r; };
  const red = new THREE.Color(skinC); red.r = Math.min(1, red.r * 1.02); red.g *= 0.36; red.b *= 0.38;
  set('face', 'face' + f, skinC, hairC, red, 0.68); set('skin', FEMALE_BODIES.includes(L[1]) ? 'skin_f' : 'skin_m', skinC, hairC, red, 0.74);
  B[0].lerp(new THREE.Color(0x120c08), 0.35); // brows run darker than the hair
  set('eye', 'eye', (L[3] > 4 && !BROWN.has(f)) ? 0x3a2416 : EYES[f] ?? EYES[0], 0x080606, L[3] > 4 ? 0xdcd2c8 : 0xeae4db, 0.3);
  set('hair', W.hairLayer || 'hair_a', hairC, hairC, hairC, /_[bcdf]$/.test(W.hairLayer) ? 0.86 : 0.6); set('beard', 'beard', hairC, hairC, hairC, 0.7);
  const c = { a: cloth(col(CLOTH, L[7])), b: cloth(col(CLOTH, L[8])), c: dull(cloth(col(CLOTH, L[10]))), denim: denim(col(CLOTH, L[10])), d: cloth(col(CLOTH, L[19])), s: dull(dull(cloth(col(CLOTH, L[12])))), h: cloth(col(CLOTH, L[14])), trim: cloth(col(CLOTH, L[19])).lerp(cloth(col(CLOTH, L[12])), 0.55), skin: skinC };
  const tint = (t, d) => (typeof t === 'string' ? c[t] : t ?? d);
  for (const s of ['top', 'bottom', 'shoe', 'hat', 'over', 'neck', 'glass', 'mask']) { const w = W[s]; if (w) set(s, w.layer, tint(w.a, 0xffffff), tint(w.b, 0xffffff), tint(w.n, 0xe9e6de), w.r ?? 0.95); }
  u.pScalp.value.set(W.scalp[0], W.scalp[1], layerOf('scalp'));
  const bd = mask(L) ? 0 : L[16] | 0; u.pBeard.value.set(bd ? bd & 1 : 0, bd && !(bd & 1) ? 1 : 0, bd ? layerOf('beards' + ((bd - 1) >> 1)) : 0);
  u.pTat.value = L[17] ? layerOf('tat' + Math.max(1, Math.min(H.tats || 9, Math.round(+L[17]) || 1))) : -1;
}
const BROWN = new Set([0, 1, 3, 5, 7, 8]), mask = (L) => !!MASKS[L[18]];
// how far each level of detail is drawn (metres at a normal field of view); the quality menu scales it
const REACH = { low: 0.6, medium: 1, high: 1.4, ultra: 2 }; let reach = 1;
export const setReach = (q) => { reach = REACH[q] || 1; first = q === 'low' ? 1 : 0; quality = q; if (may) loadRest(); }; // (also called when the quality setting changes)
const V = new THREE.Vector3(), C = new THREE.Vector3(); let made = -1;
export function pickLevel(r, s, cam, g) { // (Mesh.onBeforeRender)
  const l = g.userData.lod; V.setFromMatrixPosition(this.matrixWorld); C.setFromMatrixPosition(cam.matrixWorld); const e = cam.projectionMatrix.elements, d = e[11] ? V.distanceTo(C) * 1.6 / e[5] : 0;
  const k = d < 9 * reach ? 0 : d < 27 * reach ? 1 : 2, b = this.userData.folk;
  if (b && this.geometry === EMPTY) { if (b.geo === EMPTY) pump(b); if (b.geo === EMPTY) return; this.geometry = b.geo; return; } // (drawn from the next frame)
  // the finest level is only put together for people you come close to, one a frame (and never on Low); it's drawn from the next frame
  if (b && this.geometry === b.geo) { if (b.fine) this.geometry = b.fine; else if (k === 0 && !first && near && !queue.length && performance.now() - done > REST && r.info.render.frame !== made) { done = performance.now(); made = r.info.render.frame; b.fine = build(wear(this.userData.look), this.userData.look, 0); this.geometry = b.fine; } }
  g.setDrawRange(l[k][0], l[k][1]); this.userData.lod = k;
}
export function shadowLevel(r, o, cam, sh, g) { const l = g.userData.lod; g.setDrawRange(l[2][0], l[2][1]); } // (a shadow never needs more than the far shape)
