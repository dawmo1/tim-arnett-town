// The ground under everything (2026-12-22): the whole map as one patch per tile, draped over the coarse heights with a
// baked picture of the ground cover (data/far.webp, tools/far-ground.mjs). A patch is drawn wherever its tile isn't
// built and goes in the same frame the tile comes in, so there is never a hole, and never two grounds fighting. Every
// patch is the same little grid (an instance: 4 numbers); its heights come out of a texture in the vertex shader. The
// patches, like the built tiles (tile.js), have a skirt hanging down round them, so a step between a coarse edge and a
// detailed one shows earth instead of a slit. Bigger patches carry the land on past the edge of the map.
import * as THREE from 'three';
import { D, TILE, tileKey } from './data.js';
import { M } from './mats.js';

const CHUNK = 8, CELLS = 4, SKIRT = 9; // tiles in a chunk (one draw), cells across a patch, m the skirt hangs
const U = { fgH: { value: null }, fgC: { value: null }, fgB: { value: new THREE.Vector4() }, fgR: { value: new THREE.Vector4() } };
const at = new Map(); // tile key -> [its chunk's attribute, index]
function grid() {
  const n = CELLS + 1, p = [], ix = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.push(i / CELLS, 0, j / CELLS);
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * n + i; ix.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  for (const [x0, z0, dx, dz] of [[0, 1, 1, 0], [1, 1, 0, -1], [1, 0, -1, 0], [0, 0, 0, 1]]) for (let i = 0; i <= CELLS; i++) { // (counter-clockwise seen from outside)
    const b = p.length / 3; p.push(x0 + dx * i / CELLS, 0, z0 + dz * i / CELLS, x0 + dx * i / CELLS, 1, z0 + dz * i / CELLS); if (i < CELLS) ix.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  return [new THREE.Float32BufferAttribute(p, 3), new THREE.Uint16BufferAttribute(ix, 1)];
}
// M.far's shader (mats.js weatherPatch comes on top of it: snow, rain, winter lawns)
export function farGroundPatch(m) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 fgT; uniform sampler2D fgH; uniform vec4 fgB, fgR; varying vec2 vFgU;
      float fgY(vec2 p) { return texture2D(fgH, ((p - fgB.xy) * fgB.z + 0.5) / vec2(textureSize(fgH, 0))).r; }
      vec3 fgAt(vec3 q) { vec2 p = fgT.xy + q.xz * fgT.z; return vec3(p.x, fgY(p) - q.y * ${SKIRT.toFixed(1)} * max(1.0, fgT.z * 0.004), p.y); }`)
      .replace('#include <beginnormal_vertex>', `vec3 fg0 = fgAt(position); vec3 objectNormal = normalize(vec3(fgY(fg0.xz - vec2(50.0, 0.0)) - fgY(fg0.xz + vec2(50.0, 0.0)), 100.0, fgY(fg0.xz - vec2(0.0, 50.0)) - fgY(fg0.xz + vec2(0.0, 50.0))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = fgT.w > 0.5 ? vec3(fgT.x, -500.0, fgT.y) : fg0; vFgU = (fg0.xz - fgR.xy) * fgR.zw;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D fgC; varying vec2 vFgU;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(texture2D(fgC, vFgU).rgb, vec3(0.13, 0.135, 0.06), smoothstep(0.0, 0.004, max(max(-vFgU.x, vFgU.x - 1.0), max(-vFgU.y, vFgU.y - 1.0))));');
  };
  m.customProgramCacheKey = () => 'farGround';
}
// (weatherPatch reads the world spot from `position`: here it's the draped one)
export function farGroundFix(m) { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('(modelMatrix * vec4(position, 1.0)).xz', 'fg0.xz'); }; }

export function buildFarGround(scene) {
  const c = D.coarse, I = D.index, h = new Uint16Array(c.w * c.h);
  for (let k = 0; k < h.length; k++) h[k] = THREE.DataUtils.toHalfFloat(c.kind[k] === 1 ? -1.5 : Math.max(0.4, c.heights[k] / 10));
  const ht = new THREE.DataTexture(h, c.w, c.h, THREE.RedFormat, THREE.HalfFloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true;
  U.fgH.value = ht; U.fgB.value.set(c.x0, c.z0, 1 / c.step, 0);
  const X0 = I.tx0 * TILE, Z0 = I.tz0 * TILE, NX = I.tx1 - I.tx0 + 1, NZ = I.tz1 - I.tz0 + 1;
  U.fgR.value.set(X0, Z0, 1 / (NX * TILE), 1 / (NZ * TILE));
  const px = new THREE.DataTexture(new Uint8Array([98, 104, 70, 255]), 1, 1); px.colorSpace = THREE.SRGBColorSpace; px.needsUpdate = true; U.fgC.value = px;
  if (typeof Image !== 'undefined') new THREE.TextureLoader().load(new URL('../../data/far.webp', import.meta.url).href, (t) => {
    if (navigator.deviceMemory <= 4) { const c2 = document.createElement('canvas'); c2.width = t.image.width >> 1; c2.height = t.image.height >> 1; c2.getContext('2d').drawImage(t.image, 0, 0, c2.width, c2.height); t.image = c2; } // (24 MB of video memory, 6 on a small computer)
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; U.fgC.value = t; }, undefined, () => {});
  const [pos, idx] = grid(), group = new THREE.Group(); group.matrixAutoUpdate = false;
  const add = (L) => { // L: [x, z, size, key]
    const a = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 4), 4), g = new THREE.InstancedBufferGeometry(), box = new THREE.Box3();
    L.forEach(([x, z, s, key], i) => {
      a.setXYZW(i, x, z, s, 0); if (key) at.set(key, [a, i]);
      for (const [dx, dz] of [[0, 0], [s, 0], [0, s], [s, s]]) { const ci = Math.max(0, Math.min(c.w - 1, Math.round((x + dx - c.x0) / c.step))), cj = Math.max(0, Math.min(c.h - 1, Math.round((z + dz - c.z0) / c.step))), y = c.heights[cj * c.w + ci] / 10; box.expandByPoint(new THREE.Vector3(x + dx, y - 45, z + dz)); box.expandByPoint(new THREE.Vector3(x + dx, y + 45, z + dz)); }
    });
    g.setAttribute('position', pos); g.setAttribute('fgT', a); g.setIndex(idx); g.instanceCount = L.length; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, M.far); m.matrixAutoUpdate = false; m.renderOrder = 7; m.receiveShadow = false; m.name = 'farground'; group.add(m); // (with the terrain: after everything that covers it)
  };
  for (let j = 0; j < NZ; j += CHUNK) for (let i = 0; i < NX; i += CHUNK) {
    const L = []; for (let b = j; b < Math.min(NZ, j + CHUNK); b++) for (let a = i; a < Math.min(NX, i + CHUNK); a++) L.push([X0 + a * TILE, Z0 + b * TILE, TILE, tileKey(I.tx0 + a, I.tz0 + b)]);
    add(L);
  }
  // past the edge of the map: three rings of 1.6 km patches (whole tiles over the map's own size, so they only ever meet it outside)
  const S = CHUNK * TILE, rx = Math.ceil(NX / CHUNK), rz = Math.ceil(NZ / CHUNK), ex = X0 + NX * TILE, ez = Z0 + NZ * TILE;
  for (let s = 0; s < 4; s++) {
    const n = s < 2 ? rx + 6 : rz, L = [];
    for (let q = 0; q < n; q++) for (let r = 0; r < 3; r++) L.push(s === 0 ? [X0 + (q - 3) * S, Z0 - (r + 1) * S, S] : s === 1 ? [X0 + (q - 3) * S, ez + r * S, S] : s === 2 ? [X0 - (r + 1) * S, Z0 + q * S, S] : [ex + r * S, Z0 + q * S, S]);
    for (let q = 0; q < L.length; q += 12) add(L.slice(q, q + 12).map((l) => (s > 1 && l[1] + S > ez ? [l[0], ez - S, S] : l)));
  }
  scene.add(group); return group;
}
export function hideFarGround(key, hide) { const p = at.get(key); if (p && (p[0].getW(p[1]) > 0.5) !== hide) { p[0].setW(p[1], hide ? 1 : 0); p[0].needsUpdate = true; } }
export const farGroundShown = (key) => { const p = at.get(key); return !p || p[0].getW(p[1]) < 0.5; };
