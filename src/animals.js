// The town's animals: dogs, cats, squirrels, rabbits, deer, the possum, farm animals and birds (Dain, 2026-12-23: "improve
// the dog models and all other animals"). The bodies are assets/models/animals.bin (built by assets/src/animals.py: one
// smooth skin on a real skeleton, a near and a far version of each), fetched once play starts.
//
// How it's drawn: one instanced draw per kind on screen (two if some are far off). Every animal has a row in one float
// texture: its bones' matrices and its colours. The vertex shader bends the skin, the fragment shader paints the coat
// (ragged edges between colours, tabby stripes, grizzled fur, eyes with a pupil), so one Labrador model is yellow, black
// or chocolate and no textures are downloaded.
//
// How it moves: poseQuad / poseBird work out the bones from what the animal is doing. Feet are planted: the stride comes
// from the distance really covered (walk, trot, gallop or a bound), the legs are bent to reach it (two-bone IK).
//
// makeAnimal(kind, { coat, collar }) -> A. Whoever owns it moves A.g (position, rotation.y) and sets A.act:
//   four legs: 'stand' 'sit' 'sniff' 'graze' 'up' (on its haunches) 'groom' 'lie'; birds: 'stand' 'peck' 'fly' 'swim' 'dabble'
//   A.look (yaw to look at), A.wag 0-1, A.pant 0-1, A.alert 0-1. Speed comes from A.g's movement. dropAnimal(A) when done
//   (one whose A.g left the scene goes by itself). A tipped-over A.g (rotation x / z) hangs limp.
import { liteMaterial } from './city/surfaces.js';
import * as THREE from 'three';
import * as W from './world.js';
import { binary } from './assets.js';

const MAX = 72, BN = 25, PAL = 7, TW = BN * 3 + PAL;
const SP = {}; // kind -> { J, near, far, ... } once the file is in
let state = 0, scene = null;
const live = new Set();
const data = new Float32Array(TW * MAX * 4), tex = new THREE.DataTexture(data, TW, MAX, THREE.RGBAFormat, THREE.FloatType);
tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
export const animalsReady = () => state === 2;
export function initAnimals(s) { scene = s; }

// ---------- coats: A the main colour, B and C the marked parts (assets/src/animals.py), g how grizzled, p pattern (1 tabby, 2 iridescent C, 3 iridescent B) ----------
const L = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // (hex is sRGB; Color hands back linear)
const coat = (a, b, c, o = {}) => ({ a: L(a), b: L(b), c: L(c), e: L(o.eye ?? 0x4a2a12), n: L(o.skin ?? 0x17120f), h: L(o.horn ?? 0x2b2622), g: o.g ?? 0.25, p: o.p ?? 0, w: o.w ?? 1, slit: o.slit ? 1 : 0, s: o.s ?? 0 });
export const COATS = {
  lab: [coat(0xc79a5c, 0xc79a5c, 0xe6cfa3, { s: 1 }), coat(0x1b1918, 0x1b1918, 0x2a2624, { s: 1 }), coat(0x4e2d1a, 0x4e2d1a, 0x6a4227, { s: 1, skin: 0x3c2218, eye: 0x8a5a24 })],
  shepherd: [coat(0xa66f38, 0x201b18, 0xc79c68, { s: 0.5, g: 0.5 }), coat(0x8a7760, 0x26221f, 0xb8a68c, { s: 0.5, g: 0.6 })],
  husky: [coat(0x9a9a98, 0x3a3c40, 0xe9e7e2, { g: 0.45, eye: 0x7fb4d8 }), coat(0xb98a5e, 0x8c4f2a, 0xefe9df, { g: 0.4, eye: 0x7fb4d8 }), coat(0x55565a, 0x1c1d20, 0xe9e7e2, { g: 0.35, eye: 0x7a4a20 })],
  beagle: [coat(0xa3622f, 0x1f1a18, 0xece6da), coat(0xb5793f, 0x7a4726, 0xeee8dc)],
  terrier: [coat(0xe9e3d6, 0x9a5b2c, 0x2a2320), coat(0xe9e3d6, 0x2a2320, 0x2a2320)],
  pitbull: [coat(0x63676c, 0x63676c, 0xdedad2, { eye: 0x7a6a40 }), coat(0x9c6a3c, 0x9c6a3c, 0xe4ddd0), coat(0x2a2624, 0x2a2624, 0xdedad2), coat(0x6d4a2c, 0x33241a, 0xe0d9cc, { p: 1 })],
  golden: [coat(0xb9813f, 0xb9813f, 0xdcb57c, { s: 1 }), coat(0x9a5f2a, 0x9a5f2a, 0xc48f52, { s: 1 })],
  corgi: [coat(0xb87838, 0xb87838, 0xece6da), coat(0x6d4a2e, 0x231d1a, 0xece6da, { g: 0.4 })],
  cat: [coat(0x8f7d66, 0x2f2720, 0xb7a68e, { p: 1, eye: 0x9aa53a, slit: 1, skin: 0x7c4a40 }), coat(0xc9843f, 0x96531d, 0xe8cda6, { p: 1, eye: 0xb8912c, slit: 1, skin: 0xb8776a }), coat(0x1c1a1a, 0x1c1a1a, 0x1c1a1a, { eye: 0xb5a52e, slit: 1 }), coat(0x1f1d1d, 0x1f1d1d, 0xe9e6df, { eye: 0x9aa53a, slit: 1, skin: 0xb8776a }), coat(0x7d7f82, 0x4b4d50, 0xe4e2dc, { p: 1, eye: 0x9aa53a, slit: 1, skin: 0x9c6a60 }), coat(0xe6e1d6, 0xe6e1d6, 0xe6e1d6, { eye: 0x7fb4d8, slit: 1, skin: 0xc98d80 })],
  squirrel: [coat(0x7d6a52, 0x6a4a30, 0xcfa66e, { s: 0.5, g: 0.7 }), coat(0x84807a, 0x6d5c48, 0xdedad2, { s: 0.5, g: 0.7 })], // (fox and grey squirrels, the two the Quad Cities have)
  rabbit: [coat(0x8c7a63, 0x5d4c3c, 0xe2dcd0, { s: 0.7, g: 0.75, eye: 0x2a1a0e })], // (eastern cottontail)
  deer: [coat(0x7f5b3d, 0x65472f, 0xd9d0bf, { s: 0.35, g: 0.45, eye: 0x24140a }), coat(0x6e6052, 0x574a3e, 0xd9d0bf, { s: 0.35, g: 0.45, eye: 0x24140a })], // (summer red, winter grey)
  possum: [coat(0x8f8b86, 0x3a3634, 0xe6dfd6, { s: 0.6, g: 0.85, eye: 0x0c0a0a, skin: 0x2a2626 })],
  raccoon: [coat(0x7a756d, 0x221f1e, 0xd9d3c8, { g: 0.8, eye: 0x120d0a })],
  goat: [coat(0xd9d0c0, 0x8a7358, 0xd9d0c0, { s: 1, eye: 0xb8903a, horn: 0x5f5244 }), coat(0x7a5236, 0x2a211c, 0xd9d0c0, { s: 1, eye: 0xb8903a, horn: 0x4a4038 })],
  sheep: [coat(0xd8d0bd, 0x24201e, 0xd8d0bd, { g: 0.35, eye: 0x9a7a30 })],
  pig: [coat(0xc99487, 0xc99487, 0xc99487, { g: 0.12, skin: 0xc9837c, eye: 0x3a2a1c, horn: 0x6a5048 })],
  llama: [coat(0xb98f62, 0xb98f62, 0xe0d2b8, { s: 1, g: 0.5, eye: 0x20140c }), coat(0xd9cdb6, 0xd9cdb6, 0xe6ddca, { s: 1, g: 0.5, eye: 0x20140c })],
  pigeon: [coat(0x8b929c, 0x2c2f36, 0x4d6a5e, { p: 2, skin: 0xb0483c, horn: 0x35322f, eye: 0xc8641e, g: 0.15 }), coat(0x5c626c, 0x25272d, 0x4b5f66, { p: 2, skin: 0xb0483c, horn: 0x35322f, eye: 0xc8641e, g: 0.2 }), coat(0x9a7a68, 0x6a4636, 0x8a6a70, { p: 2, skin: 0xb0483c, horn: 0x4a423a, eye: 0xc8641e, g: 0.15 })],
  gull: [coat(0xeceae4, 0x1d1d20, 0xa4abb3, { s: 0.4, horn: 0xd9a92a, eye: 0xd8c65a, g: 0.05 })],
  duck: [coat(0xa39f97, 0x1d4a34, 0xe4e2da, { p: 3, horn: 0xb9a636, eye: 0x1a120c, g: 0.2 }), coat(0x7d6145, 0x6a5038, 0x8f7355, { horn: 0xa8743a, eye: 0x1a120c, g: 0.95 })], // (mallards: drake, hen)
  goose: [coat(0x7a6a58, 0x1b1a1a, 0xe2ddd2, { s: 0.2, horn: 0x1b1a1a, skin: 0x222020, eye: 0x1a120c, g: 0.4 })],
  emu: [coat(0x5a4a3a, 0x2a2420, 0x6f8494, { s: 1, horn: 0x3a3632, skin: 0x4d463e, eye: 0xa8642a, g: 1.0 })],
};
COATS.pigeonfly = COATS.pigeon;
export const DOGS = ['lab', 'shepherd', 'beagle', 'terrier', 'husky', 'pitbull', 'golden', 'corgi'];
// how a kind goes: q = quickness of its turns and idles, bound = it hops, wag = tail habit, tl = tail raised at a run
const WAY = {
  lab: { wag: 1 }, shepherd: { wag: 0.5 }, husky: { wag: 0.35 }, beagle: { wag: 1.1 }, terrier: { wag: 1.4 }, pitbull: { wag: 1 }, golden: { wag: 1.1 }, corgi: { wag: 0.5 },
  cat: { wag: 0.25, slow: 1, head: 0.16 }, squirrel: { bound: 1, tail: 1 }, rabbit: { bound: 1 }, deer: { flag: 1, head: 0.05 }, possum: { low: 1 }, raccoon: { low: 1 }, goat: { wag: 0.8 }, pig: { wag: 1.2 }, sheep: {}, llama: {},
};

// ---------- the material ----------
const HEAD = `attribute vec4 aM; attribute vec4 aB; attribute vec4 aW; attribute float aRow; uniform highp sampler2D uAn;
  varying vec3 vAP; varying vec4 vAM; flat varying float vARow;
  mat4 anB(float b) { int r = int(aRow + 0.5), c = int(b + 0.5) * 3; vec4 x = texelFetch(uAn, ivec2(c, r), 0), y = texelFetch(uAn, ivec2(c + 1, r), 0), z = texelFetch(uAn, ivec2(c + 2, r), 0);
    return mat4(x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, x.w, y.w, z.w, 1.0); }
  mat4 anSkin() { mat4 m = anB(aB.x) * aW.x; if (aW.y > 0.0) m += anB(aB.y) * aW.y; if (aW.z > 0.0) m += anB(aB.z) * aW.z; if (aW.w > 0.0) m += anB(aB.w) * aW.w; return m; }`;
const FRAG = `uniform highp sampler2D uAn; varying vec3 vAP; varying vec4 vAM; flat varying float vARow;
  float anR = 0.9;
  float anH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float anN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(anH(i), anH(i + vec3(1, 0, 0)), f.x), mix(anH(i + vec3(0, 1, 0)), anH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(anH(i + vec3(0, 0, 1)), anH(i + vec3(1, 0, 1)), f.x), mix(anH(i + vec3(0, 1, 1)), anH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  vec4 anT(int i) { return texelFetch(uAn, ivec2(${BN * 3} + i, int(vARow + 0.5)), 0); }
  vec3 anPaint(vec3 nrm, vec3 vw) {
    vec4 A = anT(0), B = anT(1), C = anT(2), E = anT(3), N = anT(4), H = anT(5), K = anT(6); float k = vAM.w; vec3 col;
    if (k < 0.5) { // fur or feathers
      float sz = H.w; vec3 q = vAP * sz + N.w; float n1 = anN(q * vec3(62.0, 44.0, 21.0));
      #ifdef LITE
        float n2 = n1;
      #else
        vec3 q2 = q * vec3(290.0, 210.0, 80.0); float n2 = mix(0.5, anN(q2 + 7.0), smoothstep(1.3, 0.35, length(fwidth(q2)))); // (single hairs, gone before they'd shimmer)
      #endif
      float rag = (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.3, b = smoothstep(0.42, 0.58, vAM.x + rag), c = smoothstep(0.42, 0.58, vAM.y + rag), g = B.w; b = mix(b, clamp(vAM.x + rag * 0.4, 0.0, 1.0), C.w * 0.6); c = mix(c, clamp(vAM.y + rag * 0.4, 0.0, 1.0), C.w); // (C.w: colours that run into each other)
      if (A.w > 0.5 && A.w < 1.5) { // tabby
        float s = sin(q.z * 96.0 + n1 * 3.4 + sin(q.y * 34.0) * 1.3) * 0.5 + 0.5; b = smoothstep(0.35, 0.85, s + (n2 - 0.5) * 0.3) * smoothstep(0.02, 0.4, vAM.x) * 0.6; }
      if (A.w > 1.5 && A.w < 2.5 && vAP.z > -0.15 && abs(vAP.x) < 0.1) b = smoothstep(0.2, 0.35, vAM.x) * smoothstep(0.35, 0.6, sin((vAP.z - vAP.y * 0.5) * 190.0)); // (a pigeon's two wing bars)
      col = mix(A.rgb, B.rgb, b);
      vec3 cc = C.rgb; float ir = 0.5 + 0.5 * sin(dot(nrm, vec3(1.0, 1.6, 0.8)) * 1.6 + dot(nrm, vw) * 4.0);
      if (A.w > 1.5 && A.w < 2.5) cc = mix(vec3(0.05, 0.16, 0.10), vec3(0.17, 0.06, 0.17), ir); // (a pigeon's neck)
      if (A.w > 2.5 && vAP.y > 0.112) { col = mix(col, mix(vec3(0.012, 0.09, 0.045), vec3(0.02, 0.05, 0.12), ir * 0.6), b); anR = 0.45; } else if (A.w > 2.5) col = mix(col, vec3(0.085, 0.035, 0.02), b); // (a drake's head, and his chestnut breast)
      col = mix(col, cc, c);
      col *= (1.0 + (n1 - 0.5) * (0.12 + g * 0.4) + (n2 - 0.5) * (0.30 + g * 0.8)) * vAM.z;
      float rim = 1.0 - max(0.0, dot(nrm, vw)); col += col * rim * rim * 0.5; // (light in the tips of the fur)
    } else if (k < 1.5) { // an eye
      vec3 d = vAM.xyz * 2.0 - 1.0; float r = length(d.xy), pu = K.w > 0.5 ? max(abs(d.x) * 2.6, abs(d.y) * 0.75) : r;
      col = mix(E.rgb * (0.65 + 0.6 * smoothstep(0.75, 0.2, r)), vec3(0.004), smoothstep(0.52, 0.42, pu)); col = mix(col, vec3(0.006), smoothstep(0.70, 0.84, r)); anR = 0.12;
      if (length(d.xy - vec2(-0.26, 0.34)) < 0.15) col = vec3(0.85);
      if (d.y > E.w) { col = A.rgb * 0.45; anR = 0.9; } // (the lid)
    } else if (k < 2.5) { col = N.rgb * (0.6 + 0.4 * vAM.z); anR = 0.42; }
    else if (k < 3.5) { col = H.rgb * (0.6 + 0.4 * vAM.z); anR = 0.5; }
    else if (k < 4.5) { col = K.rgb; anR = 0.6; }
    else { col = vec3(0.42, 0.13, 0.12) * vAM.z; anR = 0.45; }
    return col;
  }`;
const U = { value: tex };
function patch(m, depth) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAn = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD);
    const pos = 'transformed = (anM * vec4(position, 1.0)).xyz; vAP = position; vAM = vec4(aM.xyz / 255.0, aM.w); vARow = aRow; if (aM.w > 3.5 && aM.w < 4.5 && texelFetch(uAn, ivec2(' + (BN * 3 + 6) + ', int(aRow + 0.5)), 0).x < 0.0) transformed = vec3(0.0, -99.0, 0.0);';
    if (depth) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 anM = anSkin(); ' + pos);
    else {
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 anM = anSkin(); objectNormal = mat3(anM) * objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + pos);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ndiffuseColor.rgb = anPaint(normalize(vNormal), normalize(vViewPosition)); roughnessFactor = anR;');
    }
  };
  m.customProgramCacheKey = () => (depth ? 'animal-d' : 'animal'); return m;
}
const mat = liteMaterial(patch(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.7 }), false)), matD = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true);

// the leashes: one draw for all of them, each a sagging cord from a hand to a collar
const LN = 24; let leash = null, leashN = 0;
const leashMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
leashMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 l0; attribute vec4 l1; attribute vec3 lc; varying vec3 vLc;\nvec3 lsh(float t) { vec3 p = mix(l0.xyz, l1.xyz, t); p.y -= 4.0 * t * (1.0 - t) * l0.w; return p; }')
    .replace('#include <begin_vertex>', `vLc = lc; vec3 lT = normalize(l1.xyz - l0.xyz + vec3(0.0001, 0.0, 0.0002)), lS = normalize(cross(vec3(0.0, 1.0, 0.0), lT) + vec3(0.0001)), lU = cross(lT, lS); vec3 transformed = lsh(position.x) + (lS * position.y + lU * position.z) * l1.w;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLc;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLc;');
};
leashMat.customProgramCacheKey = () => 'leash';
function makeLeash() {
  const g = new THREE.InstancedBufferGeometry(), p = [], n = [], ix = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j < 3; j++) { const a = j * 2.094; p.push(i / 10, Math.cos(a), Math.sin(a)); n.push(0, 1, 0); if (i < 10) { const q = i * 3 + j, r = i * 3 + (j + 1) % 3; ix.push(q, r, q + 3, r, r + 3, q + 3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  for (const [k, s] of [['l0', 4], ['l1', 4], ['lc', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(LN * s), s).setUsage(THREE.DynamicDrawUsage));
  leash = new THREE.Mesh(g, leashMat); leash.frustumCulled = false; leash.visible = false; leash.receiveShadow = true; scene.add(leash);
}
// for the shader warm-up (hub/graphics.js)
export function animalWarm() {
  const geo = new THREE.BoxGeometry(0.01, 0.01, 0.01), a = new THREE.Mesh(geo, mat), l = new THREE.Mesh(geo, leashMat); a.customDepthMaterial = matD; a.castShadow = a.receiveShadow = l.receiveShadow = true; return [a, l];
}

// ---------- the file ----------
export async function loadAnimals() {
  if (state || !scene) return; state = 1;
  try { build(await binary('animals.bin')); state = 2; } catch (e) { console.warn('animals failed', e); state = 0; await new Promise((r) => setTimeout(r, 20000)); }
}
function build(buf) {
  const n = new Uint32Array(buf, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at0 = 4 + n;
  for (const e of H) {
    const S = SP[e.n] = { n: e.n, J: e.J, i: e.i, bird: !!e.i.bird, way: WAY[e.n] || {}, lod: [] };
    e.L.forEach(([at, nv, ni, q], lod) => {
      const g = new THREE.InstancedBufferGeometry(), o = at0 + at, p = new Int16Array(buf, o, nv * 3), nn = new Int8Array(buf, o + nv * 6, nv * 3), mm = new Uint8Array(buf, o + nv * 9, nv * 3), kk = new Uint8Array(buf, o + nv * 12, nv);
      const P = new Float32Array(nv * 3), N4 = new Int8Array(nv * 4), M4 = new Uint8Array(nv * 4), B4 = new Uint8Array(buf.slice(o + nv * 13, o + nv * 17)), W4 = new Uint8Array(buf.slice(o + nv * 17, o + nv * 21));
      for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = p[i * 3 + c] * q; N4[i * 4 + c] = nn[i * 3 + c]; M4[i * 4 + c] = mm[i * 3 + c]; }
      for (let i = 0; i < nv; i++) M4[i * 4 + 3] = kk[i];
      const io = o + nv * 21 + (nv * 21 % 2);
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N4, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(M4, 4)); g.setAttribute('aB', new THREE.BufferAttribute(B4, 4)); g.setAttribute('aW', new THREE.BufferAttribute(W4, 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(io, io + ni * 2)), 1));
      const row = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.castShadow = !lod; m.receiveShadow = true; m.customDepthMaterial = matD; m.name = 'animal-' + e.n; scene.add(m); S.lod[lod] = { m, row, c: 0, tris: ni / 3 };
      if (!lod) measure(S, P, B4, nv);
    });
  }
}
// what the poses need to know of a body: how tall, where the nose is, how far it has to bend to sit or to sniff the ground
function measure(S, P, B, nv) {
  const J = S.J; S.nose = [0, 0, -9]; S.top = 0;
  for (let i = 0; i < nv; i++) { if (P[i * 3 + 1] > S.top) S.top = P[i * 3 + 1]; if (B[i * 4] === (S.bird ? 2 : 4) && P[i * 3 + 2] > S.nose[2]) S.nose = [0, P[i * 3 + 1], P[i * 3 + 2]]; }
  S.size = Math.max(S.top, S.nose[2] - (S.bird ? -0.1 : J[17][2])); S.fur = Math.min(4.5, Math.max(0.6, 0.62 / S.size)) ** 0.7; // (finer fur on the small ones, in their own scale)
  if (S.bird) { S.h = J[8][1] || 0.05; return; }
  const h = S.h = J[17][1], hz = J[17][2], sy = J[11][1], sz = J[11][2], dy = sy - h, dz = sz - hz;
  S.sitY = h * (S.way.bound ? 0.62 : 0.34); let th = 0; while (th < 1 && S.sitY + dy * Math.cos(th) + dz * Math.sin(th) < sy * 1.0) th += 0.01; S.sitA = th; S.sitZ = sz - (-dy * Math.sin(th) + dz * Math.cos(th));
  const [, ny, nz] = J[3], [, hy, hhz] = J[4]; let a = 0; // neck down to the ground, the head level with it
  const nose = (t) => { const c = Math.cos(t), s = Math.sin(t), y = hy - ny, z = hhz - nz, c2 = Math.cos(t * 0.72), s2 = Math.sin(t * 0.72), u = S.nose[1] - hy, v = S.nose[2] - hhz; return ny + y * c - z * s + u * c2 - v * s2; };
  while (a < (S.top > 1 ? 1.75 : 1.2) && nose(a) > 0.035 * S.top) a += 0.02; S.sniffA = a; S.sniffDrop = Math.max(0, nose(a) - 0.035 * S.top);
}

// ---------- an animal ----------
export const dogKind = (u) => DOGS[Math.min(DOGS.length - 1, Math.floor(u * DOGS.length))]; // (one random number picks breed and coat, so every screen draws the same dog)
// (with a coat given it draws no random number: a townsperson is built from a seed and one draw more would change everybody after)
export function makeAnimal(kind, o = {}) {
  const u = o.coat ?? Math.random(), r = (k) => (u * k + 0.13) % 1;
  const cs = COATS[kind], c = cs[Math.min(cs.length - 1, Math.floor(u * cs.length))], g = new THREE.Group();
  const A = { kind, c, g, collar: o.collar == null ? null : L(o.collar), act: 'stand', look: 0, lookV: 0, wag: 0, pant: 0, alert: 0, seed: r(9.7) * 6, ph: r(53.3), v: 0, t: r(211.7) * 50, w: { sit: 0, sniff: 0, up: 0, groom: 0, lie: 0, peck: 0, fly: 0 }, px: NaN, pz: 0, gone: 0, L: new Float32Array(BN * 12), tick: Math.floor(r(717.1) * 4), slope: 0, slopeT: 0, size: (o.size ?? 1), turn: 0, ph2: 0, row: -1, flapK: 1 };
  live.add(A); return A;
}
export const dropAnimal = (A) => { if (A) { live.delete(A); A.g.parent?.remove(A.g); } };

// ---------- matrices: 3x4, row by row ----------
const T0 = new Float32Array(12);
// out[b] = out[p] * T(j + t) * Ry * Rx * Rz * T(-j)
function bone(M, b, p, j, rx, ry, rz, tx = 0, ty = 0, tz = 0) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const a = cy * cz + sy * sx * sz, d = -cy * sz + sy * sx * cz, g = sy * cx, e = cx * sz, f = cx * cz, h = -sx, i = -sy * cz + cy * sx * sz, k = sy * sz + cy * sx * cz, l = cy * cx;
  const [x, y, z] = j, u = x + tx - (a * x + d * y + g * z), v = y + ty - (e * x + f * y + h * z), w = z + tz - (i * x + k * y + l * z), o = b * 12;
  if (p < 0) { M[o] = a; M[o + 1] = d; M[o + 2] = g; M[o + 3] = u; M[o + 4] = e; M[o + 5] = f; M[o + 6] = h; M[o + 7] = v; M[o + 8] = i; M[o + 9] = k; M[o + 10] = l; M[o + 11] = w; return; }
  const q = p * 12;
  for (let r = 0; r < 3; r++) { const A = M[q + r * 4], B = M[q + r * 4 + 1], C = M[q + r * 4 + 2], D = M[q + r * 4 + 3], s = o + r * 4; M[s] = A * a + B * e + C * i; M[s + 1] = A * d + B * f + C * k; M[s + 2] = A * g + B * h + C * l; M[s + 3] = A * u + B * v + C * w + D; }
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, frac = (x) => x - Math.floor(x), TAU = Math.PI * 2;
const ease = (A, k, to, dt, r) => { A.w[k] += (to - A.w[k]) * Math.min(1, dt * r); return A.w[k]; };
const ik = [0, 0];
// two bones a-b-c in the y-z plane, to put c at (y, z); s = which way the middle joint points (1 back, -1 forward): the turn of each
function bend(a, b, c, y, z, s) {
  const l1 = Math.hypot(b[1] - a[1], b[2] - a[2]), l2 = Math.hypot(c[1] - b[1], c[2] - b[2]); let dy = y - a[1], dz = z - a[2]; const d0 = Math.hypot(dy, dz) || 1e-6, d = clamp(d0, Math.abs(l1 - l2) * 1.02 + 1e-5, (l1 + l2) * 0.999);
  dy *= d / d0; dz *= d / d0;
  const a1 = Math.atan2(dz, dy) + s * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), by = Math.cos(a1) * l1, bz = Math.sin(a1) * l1, a2 = Math.atan2(dz - bz, dy - by);
  const w = (x) => (x > Math.PI ? x - TAU : x < -Math.PI ? x + TAU : x);
  ik[0] = w(a1 - Math.atan2(b[2] - a[2], b[1] - a[1])); ik[1] = w(a2 - Math.atan2(c[2] - b[2], c[1] - b[1]));
}
// a point of the animal's own space, in a bone's rest space
const pt = [0, 0, 0];
function into(M, b, x, y, z) { const o = b * 12; x -= M[o + 3]; y -= M[o + 7]; z -= M[o + 11]; pt[0] = M[o] * x + M[o + 4] * y + M[o + 8] * z; pt[1] = M[o + 1] * x + M[o + 5] * y + M[o + 9] * z; pt[2] = M[o + 2] * x + M[o + 6] * y + M[o + 10] * z; }

// ---------- four legs ----------
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5], GALLOP = [0.45, 0.56, 0, 0.11], BOUND = [0.46, 0.51, 0, 0.03]; // LF RF LH RH: when each foot lands
function poseQuad(A, S, dt, limp) {
  const M = A.L, J = S.J, way = S.way, h = S.h, v = A.v, x = v / Math.sqrt(9.8 * h), t = A.t, w = A.w;
  const mv = sm(0.02, 0.12, x), run = way.bound ? mv : sm(1.55, 2.1, x), trot = way.bound ? 1 : sm(0.62, 0.95, x), duty = way.bound ? clamp(0.42 - 0.05 * x, 0.2, 0.42) : clamp(0.74 - 0.2 * x, 0.24, 0.68);
  const stride = h * (way.bound ? 2.2 + 1.0 * x : 1 + 1.08 * x), amp = stride * duty / 2, ph = A.ph, c1 = Math.cos(TAU * ph), s1 = Math.sin(TAU * ph);
  const still = limp ? 0 : 1 - mv, act = limp || mv > 0.6 ? 'stand' : A.act, sit = ease(A, 'sit', act === 'sit' || act === 'groom' ? 1 : 0, dt, 5), up = ease(A, 'up', act === 'up' ? 1 : 0, dt, 7), lie = ease(A, 'lie', act === 'lie' ? 1 : 0, dt, 3), groom = ease(A, 'groom', act === 'groom' ? 1 : 0, dt, 5);
  const sniff = ease(A, 'sniff', !limp && (act === 'sniff' || act === 'graze' || (A.act === 'sniff' && v < 1.2)) ? 1 : 0, dt, act === 'graze' ? 2 : 4);
  const br = Math.sin(t * (A.pant > 0.3 ? 11 : 2.2 / Math.sqrt(S.top))) * still * (1 + A.pant);
  // the body: bob, pitch and the back's flex at a gallop, and down on its haunches
  const flex = run * (way.bound ? 0.32 : 0.2) * Math.cos(TAU * (ph - 0.95)) * clamp(x / 2, 0.5, 1.15), hop = way.bound ? h * 0.42 * clamp(x / 2, 0.4, 1.2) * mv * Math.max(0, Math.cos(TAU * (ph - 0.93))) : run * h * 0.09 * Math.cos(TAU * (ph - 0.9));
  let bob = (1 - run) * mv * h * lerp(0.012, 0.035, trot) * Math.cos(TAU * (ph * 2 - 0.12 - trot * 0.2)) + hop;
  const pit = run * 0.11 * Math.sin(TAU * (ph - 0.2)) * (way.bound ? 1.6 : 1), a = Math.max(sit * S.sitA, up * 1.12), hipY = J[17][1], hipZ = J[17][2];
  // (the pelvis turns about the hips; sitting puts them down and forward so the front feet stay where they are)
  const k = Math.max(sit, up), bz = lerp(0, (up > sit ? hipZ + h * 0.1 : S.sitZ) - hipZ, k), by = lerp(0, (up > sit ? h * 0.74 : S.sitY) - hipY, k) - lie * (h - S.sitY) * 0.86;
  const roll = (1 - trot) * mv * 0.05 * s1, sway = (1 - run) * mv * 0.07 * s1, tn = clamp(A.turn * 0.12, -0.3, 0.3);
  const pj = [0, hipY, hipZ], neckUp = way.head || 0;
  bone(M, 0, -1, pj, -a - flex + pit + A.slope, sway - tn * 0.4, roll, 0, by + bob - sniff * S.sniffDrop * 0.45, bz);
  bone(M, 1, 0, J[1], flex + sniff * 0.05 + up * 0.1, -sway + tn * 0.6, -roll * 0.6);
  bone(M, 2, 1, J[2], flex * 1.1 + a * 0.06 + sniff * Math.min(0.32, S.sniffDrop * 0.6 / (J[11][2] - hipZ + 0.01)), -sway * 0.6 + tn * 0.6, -roll * 0.6 + br * 0.004);
  // neck and head: level gaze, a nod at a walk, down to sniff, turned to look
  const lk = A.lookV, nod = (1 - run) * mv * (0.035 + 0.03 * (1 - trot)) * Math.cos(TAU * (ph * 2 + 0.1)), low = mv * (way.low ? 0 : 0.12 + run * 0.22) + neckUp * mv, snf = sniff * (S.sniffA + 0.05 * Math.sin(t * 1.3) + 0.03 * Math.sin(t * 9));
  bone(M, 3, 2, J[3], a * 0.55 - flex * 0.6 - pit * 0.6 + nod + low + snf + groom * 0.5 - A.alert * 0.18 + (limp ? 0.5 : 0) - A.slope * 0.6 + up * 0.25, lk * 0.45 * (1 - groom) + sniff * 0.25 * Math.sin(t * 0.7) + tn * 0.7, 0);
  bone(M, 4, 3, J[4], a * 0.42 - flex * 0.6 - pit * 0.5 - nod * 1.2 - low * 0.75 - snf * 0.28 + groom * 0.75 + A.alert * 0.16 + (act === 'graze' ? sniff * 0.05 * Math.sin(t * 7) : 0) + (limp ? 0.3 : 0) + up * 0.1, lk * 0.6 * (1 - groom), 0.12 * Math.sin(t * 0.31 + A.seed) * still * (1 - sniff) * (A.tilt || 0.3));
  const chew = act === 'graze' || up > 0.5 ? 0.08 * (0.5 + 0.5 * Math.sin(t * (up > 0.5 ? 22 : 7))) : 0;
  bone(M, 5, 4, J[5], Math.max(A.pant * (0.24 + 0.05 * Math.sin(t * 13)), chew, limp ? 0.2 : 0, A.bark > 0 ? 0.45 * Math.abs(Math.sin(A.bark * 14)) : 0), 0, 0);
  // ears: back and bouncing at a run, a flick now and then
  const fk = (o) => { const q = frac(t * 0.19 + A.seed + o); return q < 0.03 ? Math.sin(q / 0.03 * Math.PI * 3) * 0.35 : 0; }, eb = run * 0.12 * Math.sin(TAU * (ph - 0.1)) + (1 - run) * mv * 0.07 * Math.sin(TAU * ph * 2);
  bone(M, 6, 4, J[6], -run * (way.bound && S.n === 'rabbit' ? 0.7 : 0.22) - eb * 1.5, fk(0) * 0.6, fk(0) * 0.4 + eb * 1.6);
  bone(M, 7, 4, J[7], -run * (way.bound && S.n === 'rabbit' ? 0.7 : 0.22) - eb * 1.5, fk(0.47) * 0.6, -fk(0.47) * 0.4 - eb * 1.6);
  // tail: wag about the axis across it, up at a run, and trailing the body
  const wg = limp ? 0 : A.wag * (way.wag ?? 0) * 0.55 * Math.sin(t * (way.slow ? 3 : 15)) + mv * 0.12 * s1 + still * 0.05 * Math.sin(t * 1.1 + A.seed);
  for (let i = 0; i < 3; i++) {
    const b = 8 + i, p = i ? b - 1 : 0, r = i < 2 ? [J[b + 1][1] - J[b][1], J[b + 1][2] - J[b][2]] : [J[10][1] - J[9][1], J[10][2] - J[9][2]], l = Math.hypot(r[0], r[1]) || 1, g = wg * (0.6 + i * 0.45);
    let lift = i ? 0.12 * run - 0.1 * Math.sin(TAU * (ph * (run > 0.5 ? 1 : 2) - 0.15 * i)) * mv : run * 0.45 + A.wag * 0.25 + A.alert * 0.2 + a * (way.tail ? 0.3 : -0.25);
    if (way.flag) lift = i ? 0 : A.alert * 0.7 + run * 2.1; if (way.tail) lift = i ? -run * 0.35 + (frac(t * 0.37 + A.seed) < 0.12 ? 0.22 * Math.sin(t * 24) : 0) : -run * 0.95 + a * 1.1; if (way.slow) lift = i ? (0.35 * Math.sin(t * 0.9 - i) + 0.2) * still + run * 0.1 : run * 0.4 + mv * (1 - run) * 1.0 + sit * 0.35;
    if (limp) lift = 0;
    bone(M, b, p, J[b], lift, g * -r[1] / l * -1, g * -r[0] / l);
  }
  // the legs
  for (let i = 0; i < 4; i++) {
    const front = i < 2, s = i % 2 ? -1 : 1, o = front ? (i ? 14 : 11) : (i === 2 ? 17 : 21), par = front ? 2 : 0;
    const a_ = lerp(WALK[i], TROT[i], trot), off = lerp(a_, GALLOP[i], run), f = frac(ph - (way.bound ? BOUND[i] : off)), st = f < duty, u = st ? f / duty : (f - duty) / (1 - duty), sw = st ? 0 : Math.sin(Math.PI * u);
    const e = u * u * (3 - 2 * u), z0 = (front ? S.i.fz : S.i.hz) + (front ? 0.02 : 0.04) * h * run; let fz = z0 + mv * (st ? amp * (1 - 2 * u) : -amp + 2 * amp * e), fy = mv * sw * h * (0.13 + 0.14 * clamp(x, 0, 1.6)) + (way.bound ? hop * 0.9 : 0), roll_ = mv * (sw * (front ? 1.25 : 0.8) * (0.6 + 0.4 * trot) + (st ? sm(0.75, 1, u) * 0.4 : (1 - u) * (1 - u) * 0.4));
    let sp = 0;
    const shift = still * (1 - k) * 0.006 * h * Math.sin(t * 0.5 + i * 2); fz += shift; // (never frozen)
    if (front) {
      const P0 = J[o + 2], C = J[o + 2]; // wrist
      if (sit > 0 || lie > 0) { fz = lerp(fz, S.i.fz + h * 0.04 + lie * h * 0.32, Math.max(sit, lie)); roll_ *= 1 - k; }
      if (groom && s > 0) { fy += groom * h * 1.05; fz += groom * h * 0.12; roll_ += groom * (1.2 + 0.35 * Math.sin(t * 9)); }
      let cy = C[1], cz = C[2] - S.i.fz, wy = fy + cy * Math.cos(roll_) - cz * Math.sin(roll_), wz = fz + cy * Math.sin(roll_) + cz * Math.cos(roll_);
      if (up > 0.01) { const m = M, ho = 4 * 12, nx = S.nose[1], nz = S.nose[2], hy = m[ho + 5] * nx + m[ho + 6] * nz + m[ho + 7], hz_ = m[ho + 9] * nx + m[ho + 10] * nz + m[ho + 11]; wy = lerp(wy, hy - h * 0.12 + h * 0.03 * Math.sin(t * 20), up); wz = lerp(wz, hz_ - h * 0.05, up); roll_ = lerp(roll_, 0.4, up); sp = up * 0.35; }
      if (limp) { bone(M, o, par, J[o], 0.35, 0, 0); bone(M, o + 1, o, J[o + 1], 0.3, 0, 0); bone(M, o + 2, o + 1, J[o + 2], 0.7, 0, 0); continue; }
      into(M, par, P0[0], wy, wz); bend(J[o], J[o + 1], C, pt[1], pt[2], 1);
      const bodyA = Math.atan2(M[par * 12 + 9], M[par * 12 + 5]); // (how far the chest itself is tipped)
      const t1 = ik[0], t2 = ik[1]; bone(M, o, par, J[o], t1, 0, s * (-0.05 * mv - sp)); bone(M, o + 1, o, J[o + 1], t2 - t1, 0, 0); bone(M, o + 2, o + 1, C, roll_ - t2 - bodyA, 0, 0);
    } else {
      const C = J[o + 2], R = J[o + 3]; let ps = mv * (clamp(-(fz - z0) / h * 0.75, -0.4, 0.5) + sw * 0.45);
      const down = Math.max(k, lie); if (down > 0) { const ml = Math.hypot(C[1] - R[1], C[2] - R[2]), flat = -Math.PI / 2 - Math.atan2(C[2] - R[2], C[1] - R[1]) + 0.12; fz = lerp(fz, hipZ + bz + ml * (up > sit ? 1.0 : 1.05) + lie * h * 0.1, down); ps = lerp(ps, flat, down); sp = down * 0.16; roll_ *= 1 - down; }
      const ry = R[1] + fy, rz = fz + R[2] - S.i.hz, cy = C[1] - R[1], cz = C[2] - R[2], ty = ry + cy * Math.cos(ps) - cz * Math.sin(ps), tz = rz + cy * Math.sin(ps) + cz * Math.cos(ps);
      if (limp) { bone(M, o, par, J[o], -0.3, 0, 0); bone(M, o + 1, o, J[o + 1], 0.5, 0, 0); bone(M, o + 2, o + 1, J[o + 2], -0.2, 0, 0); bone(M, o + 3, o + 2, J[o + 3], 0.6, 0, 0); continue; }
      into(M, par, C[0], ty, tz); bend(J[o], J[o + 1], C, pt[1], pt[2], -1);
      const bodyA = Math.atan2(M[par * 12 + 9], M[par * 12 + 5]), t1 = ik[0], t2 = ik[1]; bone(M, o, par, J[o], t1, 0, s * (sp - 0.03 * mv)); bone(M, o + 1, o, J[o + 1], t2 - t1, 0, 0); bone(M, o + 2, o + 1, C, ps - t2 - bodyA, 0, 0); bone(M, o + 3, o + 2, R, roll_ * 0.8 - ps, 0, 0);
    }
  }
}

// ---------- birds ----------
function poseBird(A, S, dt) {
  const M = A.L, J = S.J, t = A.t, v = A.v, h = S.h, fly = A.act === 'fly', swim = A.act === 'swim' || A.act === 'dabble', mv = fly || swim ? 0 : sm(0.03, 0.25, v), s1 = Math.sin(TAU * A.ph), c1 = Math.cos(TAU * A.ph);
  const peck = ease(A, 'peck', A.act === 'peck' ? 1 : 0, dt, 6), tip = ease(A, 'sniff', A.act === 'dabble' ? 1 : 0, dt, 3), big = S.n === 'emu' || S.n === 'goose', pk = peck * (0.6 + 0.4 * Math.sin(t * 13));
  const flapF = S.n === 'gull' ? 2.7 : 8.5, k = A.flapK, fp = A.ph2 += dt * flapF, fl = Math.sin(TAU * fp), amp = S.n === 'gull' ? 0.42 : 0.85;
  bone(M, 0, -1, J[0], pk * (big ? 0.12 : 0.62) + (fly ? -0.12 + (A.climb || 0) : 0) + tip * 1.25 + (swim ? 0.03 * Math.sin(t * 1.7) : 0) + mv * (big ? 0 : 0.03 * s1), mv * 0.05 * c1, (A.bank || 0) + (swim ? 0.04 * Math.sin(t * 1.3 + A.seed) : 0) + mv * (S.n === 'goose' ? 0.07 : 0.03) * s1, 0, fly ? -fl * 0.012 * k : -tip * 0.05 + mv * Math.abs(c1) * h * 0.06, 0);
  // a pigeon's head stays put and then catches up, twice a stride
  const q = frac(A.ph * 2), jb = mv * (q < 0.65 ? 0.5 - q / 0.65 : (q - 0.65) / 0.35 - 0.5) * 0.045 * (S.top / 0.22);
  bone(M, 1, 0, J[1], pk * (big ? 1.7 : 0.75) + tip * 0.3 - (big ? 0.1 * mv : 0), A.lookV * 0.4, 0, 0, 0, jb);
  bone(M, 2, 1, J[2], pk * (big ? -0.5 : 0.35), A.lookV * 0.7, 0);
  for (const s of [1, -1]) {
    const o = s > 0 ? 3 : 5; if (!J[o][0]) { bone(M, o, 0, J[o], 0, 0, 0); bone(M, o + 1, 0, J[o + 1], 0, 0, 0); continue; }
    bone(M, o, 0, J[o], fl * -0.12 * k, s * 0.12 * k * Math.cos(TAU * fp), s * (0.1 + amp * k * fl + (1 - k) * 0.06)); bone(M, o + 1, o, J[o + 1], 0, s * -0.1 * k, s * (-0.08 + amp * 0.9 * k * Math.sin(TAU * fp - 1.1) - (1 - k) * 0.12));
  }
  bone(M, 7, 0, J[7], fly ? 0.1 : -pk * 0.25, 0, (A.bank || 0) * -0.3);
  for (const s of [1, -1]) {
    const o = s > 0 ? 8 : 10, f = frac(A.ph + (s > 0 ? 0 : 0.5)), st = f < 0.6, u = st ? f / 0.6 : (f - 0.6) / 0.4, am = mv * clamp(A.stride / (J[o][1] || 1) * 0.32, 0, 0.75), an = st ? am * (2 * u - 1) : am * (1 - 2 * u * u * (3 - 2 * u)), sw = st ? 0 : Math.sin(Math.PI * u) * mv;
    // (the body tips over its feet: the legs turn back by as much)
    bone(M, o, 0, J[o], an - pk * (big ? 0.12 : 0.62) - sw * 0.55, 0, 0); bone(M, o + 1, o, J[o + 1], sw * 1.35, 0, 0);
  }
}

// ---------- every frame: who's in view, their bones, the draws ----------
const DIST = { low: [11, 70], medium: [18, 110], high: [28, 150], ultra: [45, 200] };
const list = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), qt = new THREE.Quaternion(), org = new THREE.Vector3(), R = new Float32Array(12), v3 = new THREE.Vector3(), lcol = new THREE.Color();
const leashes = [];
// a leash this frame, from a world point (the walker's hand) to A's collar
export function tie(A, x, y, z, len, hex = 0x2a2522) { if (leashes.length < LN) leashes.push([A, x, y, z, len, hex]); }
export function drawAnimals(dt, camera, quality) {
  if (state !== 2) { leashes.length = 0; return; }
  const D = DIST[quality] || DIST.medium, c = camera.position; list.length = 0;
  camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
  org.set(Math.round(c.x / 32) * 32, Math.round(c.y / 32) * 32, Math.round(c.z / 32) * 32);
  for (const A of live) {
    if (!A.g.parent) { if ((A.gone += dt) > 3) live.delete(A); continue; } A.gone = 0;
    const S = SP[A.kind], p = A.g.position; if (!S || !A.g.visible) { A.px = NaN; continue; }
    // how fast it really goes, from where it was
    if (dt > 0) {
      const dx = p.x - A.px, dz = p.z - A.pz, d = Math.hypot(dx, dz), sp = d < 3 ? d / dt : NaN; A.px = p.x; A.pz = p.z;
      if (sp === sp) { A.v += (Math.min(sp, 14) - A.v) * Math.min(1, dt * 10); const x = A.v / Math.sqrt(9.8 * S.h); A.stride = S.bird ? S.h * (S.n === 'pigeon' ? 1.6 : 1.5) * (0.7 + 0.4 * x) : S.h * (S.way.bound ? 2.2 + x : 1 + 1.08 * x); A.ph = frac(A.ph + d / A.stride); }
      const ry = A.g.rotation.y; let dh = ry - (A.ry ?? ry); dh -= Math.round(dh / TAU) * TAU; A.ry = ry; A.turn += (clamp(dh / dt, -5, 5) - A.turn) * Math.min(1, dt * 5); A.lookV += (clamp(A.look, -1.5, 1.5) - A.lookV) * Math.min(1, dt * 5); A.t += dt; if (A.bark > 0) A.bark -= dt;
    }
    const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z), far = D[1] * clamp(S.size * 1.3, S.n === 'gull' ? 1.6 : 0.45, 2); if (d > far) continue;
    sph.center.copy(p); sph.center.y += S.top / 2; sph.radius = S.size + 1.5; if (!fr.intersectsSphere(sph)) continue;
    A.d = d; A.S = S; list.push(A);
  }
  if (list.length > MAX) { list.sort((a, b) => a.d - b.d); list.length = MAX; }
  for (const k in SP) for (const l of SP[k].lod) l.c = 0;
  let row = 0;
  for (const A of list) {
    const S = A.S, g = A.g, limp = Math.abs(g.rotation.x) + Math.abs(g.rotation.z) > 0.3 && !S.bird, up = !limp && !S.bird;
    if (up && A.d < 45 && (A.slopeT -= dt) < 0) { A.slopeT = 0.12; const s = Math.sin(g.rotation.y), q = Math.cos(g.rotation.y), b = -S.J[17][2], f = S.J[11][2]; if (!A.level) A.sl = clamp(Math.atan2(W.groundHeight(g.position.x - s * b, g.position.z - q * b) - W.groundHeight(g.position.x + s * f, g.position.z + q * f), b + f), -0.5, 0.5); }
    A.slope += ((up ? A.sl || 0 : 0) - A.slope) * Math.min(1, dt * 6);
    const every = A.d > 60 ? 3 : A.d > 30 ? 2 : 1; A.skip = (A.skip || 0) + dt;
    if (++A.tick % every === 0 || A.row < 0) { if (S.bird) poseBird(A, S, A.skip); else poseQuad(A, S, A.skip, limp); A.skip = 0; }
    A.row = row;
    // the group's own place and turn, relative to a point near the camera (so nothing trembles 30 km from the middle)
    qt.copy(g.quaternion); const { x, y, z, w } = qt, k = A.size, L_ = A.L, nb = S.J.length; let o = row * TW * 4;
    R[0] = (1 - 2 * (y * y + z * z)) * k; R[1] = 2 * (x * y - z * w) * k; R[2] = 2 * (x * z + y * w) * k; R[3] = g.position.x - org.x; R[4] = 2 * (x * y + z * w) * k; R[5] = (1 - 2 * (x * x + z * z)) * k; R[6] = 2 * (y * z - x * w) * k; R[7] = g.position.y - org.y; R[8] = 2 * (x * z - y * w) * k; R[9] = 2 * (y * z + x * w) * k; R[10] = (1 - 2 * (x * x + y * y)) * k; R[11] = g.position.z - org.z;
    for (let b = 0; b < nb; b++) { const q = b * 12; for (let r = 0; r < 12; r += 4) { const a = R[r], e = R[r + 1], f = R[r + 2]; for (let i = 0; i < 4; i++) data[o++] = a * L_[q + i] + e * L_[q + 4 + i] + f * L_[q + 8 + i] + (i === 3 ? R[r + 3] : 0); } }
    o = (row * TW + BN * 3) * 4; const C = A.c, bl = frac(A.t * 0.23 + A.seed), lid = limp ? -1 : bl < 0.025 ? -1 : A.act === 'lie' ? 0.1 : A.alert > 0.5 ? 0.95 : 0.72, col = A.collar;
    const put = (a, e) => { data[o++] = a[0]; data[o++] = a[1]; data[o++] = a[2]; data[o++] = e; };
    put(C.a, C.p); put(C.b, C.g); put(C.c, C.s); put(C.e, lid); put(C.n, A.seed); put(C.h, S.fur); if (col) put(col, C.slit); else { data[o++] = -1; data[o++] = 0; data[o++] = 0; data[o++] = C.slit; }
    const l = S.lod[A.d < D[0] * clamp(S.size, 0.4, 1.6) ? 0 : 1]; l.row.array[l.c++] = row; row++;
  }
  tex.needsUpdate = row > 0;
  for (const k in SP) for (const l of SP[k].lod) { l.m.visible = l.c > 0; if (l.c) { l.m.geometry.instanceCount = l.c; l.row.needsUpdate = true; l.m.position.copy(org); l.m.updateMatrixWorld(); } }
  // leashes
  if (leashes.length && !leash) makeLeash();
  let n = 0;
  if (leash) {
    const a0 = leash.geometry.attributes.l0, a1 = leash.geometry.attributes.l1, ac = leash.geometry.attributes.lc;
    for (const [A, x, y, z, len, hex] of leashes) {
      if (!list.includes(A) || A.d > 45) continue; const cp = A.S.i.collar; if (!cp) continue;
      const o = (A.row * TW + 9) * 4, q = (r) => data[o + r * 4] * cp[0] + data[o + r * 4 + 1] * cp[1] + data[o + r * 4 + 2] * cp[2] + data[o + r * 4 + 3], bx = q(0), by = q(1), bz = q(2), d = Math.hypot(bx + org.x - x, by + org.y - y, bz + org.z - z);
      a0.setXYZW(n, x - org.x, y - org.y, z - org.z, Math.min(0.15, Math.sqrt(Math.max(0, len * len - d * d)) * 0.12)); a1.setXYZW(n, bx, by, bz, 0.0065); lcol.setHex(hex); ac.setXYZ(n, lcol.r, lcol.g, lcol.b); n++;
    }
    leash.visible = n > 0; if (n) { leash.geometry.instanceCount = n; a0.needsUpdate = a1.needsUpdate = ac.needsUpdate = true; leash.position.copy(org); leash.updateMatrixWorld(); }
  }
  leashes.length = 0;
}
export const animalStats = () => ({ live: live.size, drawn: list.length, draws: Object.values(SP).reduce((s, k) => s + k.lod.filter((l) => l.m.visible).length, 0) + (leash?.visible ? 1 : 0), tris: Object.values(SP).reduce((s, k) => s + k.lod.reduce((q, l) => q + (l.m.visible ? l.c * l.tris : 0), 0), 0) });
export const kinds = () => SP;
