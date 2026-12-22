// Streams Davenport around the player: fetches tile data, builds tiles a slice at a time under a per-frame budget,
// unloads far tiles, and draws a cheap version of the rest of the city out to the horizon.
import { CY, loadCitySurfaces } from './surfaces.js';
import * as THREE from 'three';
import { makeStreakMesh } from '../carlights.js';
import { D, TILE, WATER_Y, tiles, fetchTile, isFetching, inRange, tileKey, terrainHeight } from './data.js';
import { addBoxes, removeBoxes, makeBox } from './collide.js';
import { doorsIn, doorHit } from './doors.js';
import { buildTileSteps, buildTileLiteSteps } from './tile.js';
import { M, initMaterials, GLOW } from './mats.js';
import { applyArchetypes } from './areas.js';
import { streetMat } from '../partmat.js';
import { releaseNames, flushNames } from './names.js';
import { gltf } from '../assets.js';
import { STATIC_LAYER, staticChanged, staticChangedIn } from '../shadowcache.js';
import { setQuiet } from '../matrices.js';

let scene;
const built = new Map(); // key -> {t, group, trees, lights, foot}
let R = 420; // tiles are built out to here (main.js setDetailRadius by quality)
let RD = 250; // full detail inside this; past it a tile is its far LOD (tile.js buildTileLite: plain building shells, no props)
const listeners = { built: [], unloaded: [] };
export const on = (ev, fn) => listeners[ev].push(fn);
export const builtTiles = built;
export function setDetailRadius(r) { R = r; }
// Low draws small props and full tree canopies over a shorter range
let propScale = 1, treeNear = 110;
export function setPropQuality(q) { propScale = q === 'low' ? 0.55 : q === 'high' ? 1.25 : q === 'ultra' ? 1.7 : 1; treeNear = q === 'low' ? 55 : q === 'high' ? 150 : q === 'ultra' ? 220 : 110; loadCitySurfaces(q); RD = q === 'low' ? 150 : q === 'high' ? 320 : q === 'ultra' ? 420 : 250; instDirty = true; }

// ---------- collision walls straight from tile data (so far-off tiles still block police cars) ----------
function pointInPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; } return c; }
function tileBoxes(t) {
  const boxes = [];
  for (const rec of t.b) {
    const [rel, baseY, hgt, pitched, , , kind] = rec;
    if (kind === 1 || rec.arch?.canopy) continue; // parking ramps and canopies are open: drive or walk in
    const n = rel.length / 2, pts = new Float32Array(rel.length);
    for (let i = 0; i < n; i++) { pts[i * 2] = rel[i * 2] + t.ox; pts[i * 2 + 1] = rel[i * 2 + 1] + t.oz; }
    for (let i = 0; i < n; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[((i + 1) % n) * 2], z1 = pts[((i + 1) % n) * 2 + 1];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue;
      let ox = (z1 - z0) / L, oz = -(x1 - x0) / L;
      if (pointInPoly((x0 + x1) / 2 + ox * 0.3, (z0 + z1) / 2 + oz * 0.3, pts)) { ox = -ox; oz = -oz; }
      const bx = makeBox((x0 + x1) / 2 - ox * 0.6, (z0 + z1) / 2 - oz * 0.6, ox, oz, 0.6, L / 2 + 0.05, baseY - 2.5, hgt + 2.5 + (pitched ? 1.5 : 0));
      if (pitched) bx.walk = baseY + hgt; // (see collide.js pushOutCircle: you can step off the eaves)
      boxes.push(bx);
    }
  }
  const DL = doorsIn(t.ox - 10, t.oz - 10, t.ox + TILE + 10, t.oz + TILE + 10); // (tile.js doesn't plant a tree in a doorway: no trunk to bump into there either)
  for (let i = 0; i < t.t.length; i += 4) {
    const x = t.t[i] + t.ox, z = t.t[i + 1] + t.oz, r = 0.22 * t.t[i + 3] / 10;
    if (doorHit(DL, x, z, 0.6)) continue;
    boxes.push(makeBox(x, z, 1, 0, r, r, terrainHeight(x, z) - 1, 6));
  }
  return boxes;
}
function onData(t) {
  if (t.boxes) return;
  applyArchetypes(t); // building heights by archetype first, so walls and roofs match what's drawn
  t.boxes = tileBoxes(t);
  addBoxes(t.key, t.boxes);
}

// ---------- far city ----------
let coarse = null, water = null;
const farBoxes = []; // one instanced mesh per FAR_CELL x FAR_CELL tiles, so the camera's far plane and frustum skip the rest
const FAR_CELL = 8; // tiles (1.6 km)
const COARSE_CELL = 24; // coarse ground cells per chunk (64 m each: about 1.5 km)
const farIdx = new Map(); // tile key -> [chunk, instance index] pairs
const farMats = [];
const discard = { center: { value: new THREE.Vector2() }, radius: { value: 0 } };
function discardPatch(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCenter = discard.center; sh.uniforms.uRadius = discard.radius;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uCenter; uniform float uRadius; varying vec2 vWXZ;').replace('void main() {', 'void main() {\n if (distance(vWXZ, uCenter) < uRadius) discard;');
  };
  m.customProgramCacheKey = () => 'farDiscard';
}
function buildFar() {
  const c = D.coarse, w = c.w, h = c.h;
  const pos = new Float32Array(w * h * 3), colr = new Float32Array(w * h * 3), idx = [];
  const land = new THREE.Color(0x66763f), water0 = new THREE.Color(0x4a4a3a), off = new THREE.Color(0x64733f), city = new THREE.Color(0x73706a);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, kind = c.kind[k], y = c.heights[k] / 10;
    pos[k * 3] = c.x0 + i * c.step; pos[k * 3 + 1] = (kind === 1 ? -3 : y) - 1.2; pos[k * 3 + 2] = c.z0 + j * c.step;
    const cc = kind === 1 ? water0 : kind === 2 ? off : land.clone().lerp(city, 0.35);
    colr[k * 3] = cc.r; colr[k * 3 + 1] = cc.g; colr[k * 3 + 2] = cc.b;
    if (i < w - 1 && j < h - 1) idx.push(k, k + w, k + w + 1, k, k + w + 1, k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = M.far.clone(); discardPatch(m); farMats.push(m);
  // the whole region is ~600k triangles: cut it into chunks so only what's in view (and inside the far plane) is drawn
  const nrm = g.attributes.normal.array; g.dispose();
  coarse = new THREE.Group(); coarse.matrixAutoUpdate = false;
  for (let j0 = 0; j0 < h - 1; j0 += COARSE_CELL) for (let i0 = 0; i0 < w - 1; i0 += COARSE_CELL) {
    const cw = Math.min(COARSE_CELL, w - 1 - i0) + 1, chh = Math.min(COARSE_CELL, h - 1 - j0) + 1;
    const P = new Float32Array(cw * chh * 3), N = new Float32Array(cw * chh * 3), Cl = new Float32Array(cw * chh * 3), I = [];
    for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) {
      const k = (j0 + j) * w + i0 + i, q = (j * cw + i) * 3;
      for (let a = 0; a < 3; a++) { P[q + a] = pos[k * 3 + a]; N[q + a] = nrm[k * 3 + a]; Cl[q + a] = colr[k * 3 + a]; }
      if (i < cw - 1 && j < chh - 1) { const v = j * cw + i; I.push(v, v + cw, v + cw + 1, v, v + cw + 1, v + 1); }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(P, 3)); cg.setAttribute('normal', new THREE.BufferAttribute(N, 3)); cg.setAttribute('color', new THREE.BufferAttribute(Cl, 3));
    cg.setIndex(I); cg.computeBoundingSphere();
    const cm = new THREE.Mesh(cg, m); cm.receiveShadow = false; cm.matrixAutoUpdate = false;
    coarse.add(cm);
  }
  scene.add(coarse);
  // one box per building (hidden where the detailed tile is loaded) + the Illinois skyline
  const b = D.overview.b, sky = D.overview.skyline, nb = b.length / 6, ns = sky.length / 4;
  const o = new THREE.Object3D(), cl = new THREE.Color(), boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const cells = new Map(); // chunk key -> [{ m: matrix array, c: colour, key: tile key | null }]
  const put = (x, z, key) => { const ck = Math.floor(x / TILE / FAR_CELL) + ',' + Math.floor(z / TILE / FAR_CELL); let a = cells.get(ck); if (!a) cells.set(ck, (a = [])); a.push({ m: o.matrix.toArray(), c: cl.getHex(), key }); };
  const STYLE = [0x8a5a49, 0xa99c80, 0xb4b2a8, 0x66798a, 0xaea38f, 0x8b8c8a];
  for (let i = 0; i < nb; i++) {
    const [x, z, y, hh, r, st] = [b[i * 6], b[i * 6 + 1], b[i * 6 + 2], b[i * 6 + 3], b[i * 6 + 4], b[i * 6 + 5]];
    o.position.set(x, y - 1, z); o.scale.set(r * 1.7, hh + 1, r * 1.7); o.updateMatrix();
    cl.setHex(STYLE[st] || 0xcccccc).multiplyScalar(0.85 + ((i * 7919) % 100) / 400);
    put(x, z, tileKey(Math.floor(x / TILE), Math.floor(z / TILE)));
  }
  for (let i = 0; i < ns; i++) {
    const [x, z, hh, r] = [sky[i * 4], sky[i * 4 + 1], sky[i * 4 + 2], sky[i * 4 + 3]];
    o.position.set(x, terrainHeight(x, z) - 1, z); o.scale.set(r * 1.8, hh + 1, r * 1.8); o.updateMatrix();
    cl.setHex(STYLE[(i * 3) % 6]).multiplyScalar(0.8);
    put(x, z, null);
  }
  for (const list of cells.values()) {
    const fb = new THREE.InstancedMesh(boxGeo, M.farBox, list.length);
    list.forEach((e, i) => {
      fb.instanceMatrix.array.set(e.m, i * 16); fb.setColorAt(i, cl.setHex(e.c));
      if (e.key) { let arr = farIdx.get(e.key); if (!arr) farIdx.set(e.key, (arr = [])); arr.push(fb, i); }
    });
    fb.castShadow = false; fb.matrixAutoUpdate = false;
    fb.computeBoundingSphere(); // from every box (hidden ones too), so hiding never needs a recompute
    fb.userData.saved = fb.instanceMatrix.array.slice();
    farBoxes.push(fb); scene.add(fb);
  }
  // one river surface over the whole region (every river sits at y = 0 in the data; ponds up on the land are class pond)
  const I = D.index, wx0 = I.tx0 * TILE - 2000, wx1 = (I.tx1 + 1) * TILE + 2000, wz0 = I.tz0 * TILE - 2000, wz1 = (I.tz1 + 1) * TILE + 2000;
  water = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wz1 - wz0).rotateX(-Math.PI / 2), M.water);
  water.position.set((wx0 + wx1) / 2, WATER_Y, (wz0 + wz1) / 2); water.receiveShadow = true; water.matrixAutoUpdate = true; water.layers.set(STATIC_LAYER);
  scene.add(water);
}
function hideFar(key, hide) {
  const arr = farIdx.get(key); if (!arr) return;
  for (let n = 0; n < arr.length; n += 2) {
    const fb = arr[n], i = arr[n + 1], a = fb.instanceMatrix.array, s = fb.userData.saved;
    for (let k = 0; k < 16; k++) a[i * 16 + k] = hide ? 0 : s[i * 16 + k];
    fb.instanceMatrix.needsUpdate = true;
  }
}

// ---------- trees + street lights (instanced, rebuilt when the loaded set changes) ----------
const inst = {};
let instDirty = false, instT = 0;
const instAt = { x: 0, z: 0 };
// how far away each kind of prop is still drawn (m)
const PROP_FAR = { fesc: 260, ac: 240, tank: 320, busstop: 220, dumpster: 150, bag: 110, picket: 150, chainlink: 150, hedge: 160, flowers: 110, bench: 140, bin: 120, newsbox: 100, hydrant: 120, meter: 90, mailbox: 110,
  upole: 320, upolet: 320, shed: 160, swing: 120, tramp: 120, flagpole: 160, gnome: 45, corral: 140, banner: 150, planter: 110, featherflag: 150, balloons: 150, ruralbox: 100, menuboard: 100, pump: 180, haybale: 180 };
// Blender props: every kind is one instanced mesh. The street, yard and rooftop pieces are assets/models/street.glb
// (assets/src/street.py, material partmat.js streetMat), the trees assets/models/props.glb. A kind with a p_<name>_far
// in street.glb swaps to that plain version past NEAR_PROP m (and casts no shadow there).
const NEAR_PROP = 85;
export const WIND = { value: 0 };
// (A stand-in shape, FALLBACK, is used only until props.glb has loaded: the map data usually arrives first, and the
// stand-ins used to be kept for good, so the street trees were plain low-poly balls instead of the modelled canopies.
// Once the file is in, the answer is final and the instanced meshes swap to it at their next rebuild, see ensure.)
const PROP_GEO = new Map(), FALLBACK = new Map();
function propGeometry(name) {
  if (PROP_GEO.has(name)) return PROP_GEO.get(name);
  if (name.endsWith('_trunk_far')) { const g = propGeometry(name.replace('_far', '')); if (gltf('props')) PROP_GEO.set(name, g); return g; }
  const st = gltf('street'), g = gltf('props');
  if (!st || !g) return FALLBACK.get(name) || null;
  let geo = null;
  for (const f of [st, g]) f.scene.traverse((o) => { if (!geo && o.isMesh && o.name === 'p_' + name) { geo = o.geometry; geo.userData.street = f === st; } });
  geo = geo || FALLBACK.get(name) || null;
  PROP_GEO.set(name, geo);
  if (geo && FALLBACK.has(name) && geo !== FALLBACK.get(name)) instDirty = true;
  return geo;
}
// leaves sway with the wind: the higher up the tree, the more it moves; each tree on its own phase
// Canopy shading (graphics pass, 2026-12-19): the leaves' normals lean out from the crown's middle (a round, soft
// crown instead of a faceted ball), the underside and the inside of the crown are darker, the sunny top a little
// lighter and yellower, and each tree gets its own small shift of hue. `crown` = the geometry's middle and half-size
// (one material per leaf geometry, all sharing one program). All in the vertex shader.
function swayPatch(m, amt, crown = null) {
  const uCrown = { value: crown || new THREE.Vector4(0, 5, 0, 3) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND; sh.uniforms.uCrown = uCrown;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind; uniform vec4 uCrown;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { vec3 cd = (position - uCrown.xyz) / vec3(uCrown.w, uCrown.w * 1.15, uCrown.w);
          objectNormal = normalize(mix(objectNormal, normalize(cd + vec3(0.0, 0.25, 0.0)), 0.9)); }`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING
        { vec3 cd = (position - uCrown.xyz) / uCrown.w; vec3 ip = instanceMatrix[3].xyz;
          float th = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float up = clamp(cd.y * 0.5 + 0.5, 0.0, 1.0), out_ = clamp(length(cd), 0.0, 1.2);
          vColor.rgb *= (0.58 + 0.42 * up) * (0.72 + 0.32 * out_);
          vColor.rgb *= mix(vec3(0.92, 1.0, 0.94), vec3(1.08, 1.04, 0.86), th) * (1.0 + 0.12 * up * up);
          vColor.rgb *= 0.86 + 0.28 * fract(sin(dot(floor(position * 1.7), vec3(12.9898, 78.233, 37.719))) * 43758.5453); // leaf clumps
        }
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float h = max(0.0, position.y - 1.5); vec3 ip = instanceMatrix[3].xyz; float ph = ip.x * 0.13 + ip.z * 0.11;
          float sw = sin(uWind * 1.3 + ph) * 0.6 + sin(uWind * 2.9 + ph * 1.7) * 0.25;
          transformed.x += sw * ${amt} * h; transformed.z += cos(uWind * 1.05 + ph) * ${amt * 0.7} * h;
          transformed += normalize(position - uCrown.xyz + vec3(0.0, 0.001, 0.0)) * sin(uWind * 7.0 + dot(position, vec3(3.1, 2.3, 2.7))) * 0.04; }`); // (out from the crown, not along each face: faces never part)
  };
  m.customProgramCacheKey = () => 'sway2' + amt;
  return m;
}
let PROP_MAT, LENS_MAT;
const LEAF_MATS = new Map();
function leafMat(geo) {
  let m = LEAF_MATS.get(geo); if (m) return m;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  m = swayPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), 0.012, new THREE.Vector4(c.x, c.y, c.z, Math.max(0.5, Math.max(sz.x, sz.z) * 0.5)));
  LEAF_MATS.set(geo, m); return m;
}
const SHADOW = new Set(['dumpster', 'tank', 'fesc', 'busstop', 'streetlight', 'bench', 'ac', 'upole', 'upolet', 'shed', 'swing', 'tramp', 'corral', 'haybale']);
const matOf = (name, geo) => (name.includes('_leaves') ? leafMat(geo) : name === 'streetlight_lens' ? LENS_MAT : geo.userData.street ? streetMat() : PROP_MAT);
function propMesh(name, cap = 16) {
  const geo = propGeometry(name); if (!geo) return null;
  const leaves = name.includes('_leaves'), mat = matOf(name, geo);
  const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0;
  m.castShadow = leaves || name.endsWith('_trunk') || SHADOW.has(name); m.receiveShadow = !leaves; m.frustumCulled = false; m.layers.set(STATIC_LAYER);
  scene.add(m); inst[name] = m;
  return m;
}
function makeInstanced() {
  PROP_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 });
  M.lamp = M.lamp || new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  LENS_MAT = M.lamp;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const mk = (geo, mat, shadow) => { const m = new THREE.InstancedMesh(geo, mat, 16); m.count = 0; m.castShadow = shadow; m.receiveShadow = false; m.frustumCulled = false; m.layers.set(STATIC_LAYER); scene.add(m); return m; };
  // at night each streetlight throws a warm pool on the ground; in the wet it also reflects as a streak
  { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    M.lpool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }); }
  inst.lpool = mk(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), M.lpool, false);
  inst.lstreak = makeStreakMesh(16, 0xffc98a); scene.add(inst.lstreak);
  // fallbacks if props.glb is missing: the old simple shapes
  const fb = {
    streetlight: new THREE.BoxGeometry(0.16, 7.5, 0.16).translate(0, 3.75, 0), streetlight_lens: new THREE.BoxGeometry(0.5, 0.16, 0.8).translate(0, 7.3, 2.1),
    oak_trunk: new THREE.CylinderGeometry(0.16, 0.24, 4, 6).translate(0, 2, 0), oak_leaves: new THREE.IcosahedronGeometry(3, 1).translate(0, 5.4, 0),
    pine_trunk: new THREE.CylinderGeometry(0.12, 0.2, 3, 6).translate(0, 1.5, 0), pine_leaves: new THREE.ConeGeometry(2.6, 8.5, 8).translate(0, 5.6, 0),
    small_trunk: new THREE.CylinderGeometry(0.1, 0.14, 2.5, 6).translate(0, 1.25, 0), small_leaves: new THREE.IcosahedronGeometry(1.8, 0).translate(0, 3.2, 0),
    bag: new THREE.IcosahedronGeometry(0.4, 0).scale(1, 0.75, 1).translate(0, 0.28, 0), dumpster: new THREE.BoxGeometry(1.9, 1.3, 1.1).translate(0, 0.65, 0),
  };
  fb.maple_trunk = fb.oak_trunk; fb.maple_leaves = fb.oak_leaves;
  for (const [k, g] of Object.entries(fb)) { g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(k.endsWith('_trunk') ? 0.3 : k === 'dumpster' ? 0.2 : 0.8), 3)); FALLBACK.set(k, g); }
  void leafMat;
}
// The sun's shadow box only covers ~70 m around you, so the shadow pass draws just the instances that can reach it:
// every list is sorted nearest first and the shadow pass draws its first nearN (the main pass still draws them all).
const SHADOW_R2 = 150 * 150; // 70 m box corner + the 40 m walk between re-picks + tall things, with room to spare
function shadowBefore() { this.userData.full = this.count; this.count = Math.min(this.count, this.userData.nearN ?? this.count); }
function shadowAfter() { this.count = this.userData.full; }
function nearFirst(m, list) { // (a partition, not a sort: the order within each part doesn't matter)
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if ((o.x - instAt.x) ** 2 + (o.z - instAt.z) ** 2 < SHADOW_R2) { list[i] = list[n]; list[n++] = o; }
  }
  m.userData.nearN = n;
}
function ensure(name, n) {
  let m = inst[name] || propMesh(name);
  if (!m) return null;
  { const geo = propGeometry(name); if (geo && m.geometry !== geo && m.geometry === FALLBACK.get(name.replace('_far', ''))) { m.geometry = geo; m.material = matOf(name, geo); } } // (the files arrived)
  if (m.instanceMatrix.count < n) {
    const cap = Math.ceil(n * 1.4);
    const nm = new THREE.InstancedMesh(m.geometry, m.material, cap);
    nm.castShadow = m.castShadow; nm.receiveShadow = m.receiveShadow; nm.frustumCulled = false; nm.layers.mask = m.layers.mask;
    scene.remove(m); scene.add(nm); m.dispose(); inst[name] = m = nm;
  }
  if (m.onBeforeShadow !== shadowBefore) { m.onBeforeShadow = shadowBefore; m.onAfterShadow = shadowAfter; }
  return m;
}
// ---------- what's behind you isn't drawn ----------
// Every instanced mesh keeps the instances within 150 m (the ones the shadow pass draws, nearFirst) at the front, and
// the rest sorted into 12 bearing sectors round where the lists were last built. Each frame (scene.onBeforeRender)
// the sectors whose bounds are out of the camera's view are left out: the visible ones are copied in after the near
// part and count shrinks to match. No extra draw calls; the far half of the trees and props behind you go.
const SECT = 12;
const sectBox = Array.from({ length: SECT }, () => new THREE.Box3()), sectSph = Array.from({ length: SECT }, () => new THREE.Sphere());
const culled = new Set();
let sectMask = (1 << SECT) - 1;
const sectorOf = (x, z) => Math.min(SECT - 1, Math.floor((Math.atan2(x - instAt.x, z - instAt.z) + Math.PI) / (2 * Math.PI) * SECT));
function sectorize(m, list) {
  const n0 = Math.min(list.length, m.userData.nearN ?? 0), farN = list.length - n0, c = m.userData.cull || (m.userData.cull = {});
  c.near = n0; c.n = farN; c.mask = -1; culled.add(m);
  if (!farN) return;
  const sec = new Uint8Array(farN), start = new Int32Array(SECT + 1), fill = new Int32Array(SECT);
  for (let i = 0; i < farN; i++) {
    const o = list[n0 + i], k = sectorOf(o.x, o.z); sec[i] = k; start[k + 1]++;
    sectBox[k].expandByPoint(tmpV.set(o.x, o.y ?? 0, o.z));
  }
  for (let k = 0; k < SECT; k++) start[k + 1] += start[k];
  const src = m.instanceMatrix.array, col = m.instanceColor?.array;
  c.mat = new Float32Array(farN * 16); c.col = col ? new Float32Array(farN * 3) : null; c.start = start;
  for (let i = 0; i < farN; i++) {
    const at = start[sec[i]] + fill[sec[i]]++;
    c.mat.set(src.subarray((n0 + i) * 16, (n0 + i + 1) * 16), at * 16);
    if (col) c.col.set(col.subarray((n0 + i) * 3, (n0 + i + 1) * 3), at * 3);
  }
}
function showSectors(m, mask) {
  const c = m.userData.cull; if (!c || c.mask === mask) return;
  c.mask = mask;
  let w = c.near;
  if (c.n) {
    const dst = m.instanceMatrix.array, dc = c.col && m.instanceColor ? m.instanceColor.array : null;
    for (let k = 0; k < SECT; k++) {
      const a = c.start[k], b = c.start[k + 1]; if (b === a || !(mask & (1 << k))) continue;
      dst.set(c.mat.subarray(a * 16, b * 16), w * 16); if (dc) dc.set(c.col.subarray(a * 3, b * 3), w * 3);
      w += b - a;
    }
    m.instanceMatrix.needsUpdate = true; if (dc) m.instanceColor.needsUpdate = true;
  }
  m.count = w;
}
const tmpV = new THREE.Vector3(), frustum = new THREE.Frustum(), projView = new THREE.Matrix4();
function cullSectors(camera) {
  projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projView);
  let mask = 0;
  for (let k = 0; k < SECT; k++) if (!sectBox[k].isEmpty() && frustum.intersectsSphere(sectSph[k])) mask |= 1 << k;
  if (mask === sectMask) return;
  sectMask = mask;
  for (const m of culled) showSectors(m, mask);
}
const GREENS = [0x4f7d32, 0x5b8a38, 0x46702c, 0x6a9440, 0x3f6a2c, 0x7a9a3c, 0x557f3a];
function rebuildInstances() {
  for (const b of sectBox) b.makeEmpty();
  for (const m of culled) m.userData.cull = null;
  culled.clear();
  const all = { trees: [], lights: [], junk: [] };
  for (const b of built.values()) { all.trees.push(...b.trees); all.lights.push(...b.lights); all.junk.push(...(b.junk || [])); }
  // props by kind (rooftop units, fire escapes, dumpsters, benches, ...)
  const byKind = new Map(), oj = new THREE.Object3D(), near2 = NEAR_PROP * NEAR_PROP;
  const lod = (j, k = j.kind) => (j.x - instAt.x) ** 2 + (j.z - instAt.z) ** 2 > near2 && !!propGeometry(k + '_far');
  for (const j of all.junk) {
    if (j.broken) continue; // knocked over (breakables.js) until the tile is rebuilt or it respawns
    const far = (PROP_FAR[j.kind] || 200) * propScale; if ((j.x - instAt.x) ** 2 + (j.z - instAt.z) ** 2 > far * far) continue;
    const kind = lod(j) ? j.kind + '_far' : j.kind;
    let a = byKind.get(kind); if (!a) byKind.set(kind, a = []); a.push(j);
  }
  for (const name of Object.keys(inst)) if (!byKind.has(name) && PROP_GEO.has(name) && !/_(trunk|leaves|lens|lo|trunk_far)$|^streetlight(_far)?$/.test(name)) inst[name].count = 0;
  for (const [kind, list] of byKind) {
    const m = ensure(kind, list.length); if (!m) continue;
    nearFirst(m, list);
    list.forEach((j, i) => { oj.position.set(j.x, j.y, j.z); oj.rotation.set(0, j.h || 0, 0); oj.scale.setScalar(j.s || 1); oj.updateMatrix(); m.setMatrixAt(i, oj.matrix); });
    m.count = list.length; m.instanceMatrix.needsUpdate = true;
    sectorize(m, list);
  }
  // trees: oak or maple for broadleaf, pine for conifers, a small ornamental for street trees
  const T = all.trees, o = new THREE.Object3D(), c = new THREE.Color();
  // broadleaf trees past ~110 m swap to a lighter canopy (and stop casting shadows)
  const SPEC = ['oak', 'maple', 'pine', 'small', 'oak_lo', 'maple_lo'], groups = { oak: [], maple: [], pine: [], small: [], oak_lo: [], maple_lo: [] };
  const hasLo = !!propGeometry('oak_leaves_lo');
  for (const t of T) {
    let sp = t.kind === 1 ? 'pine' : t.kind === 2 ? 'small' : t.seed < 0.55 ? 'oak' : 'maple';
    if (hasLo && (sp === 'oak' || sp === 'maple') && (t.x - instAt.x) ** 2 + (t.z - instAt.z) ** 2 > treeNear * treeNear) sp += '_lo';
    groups[sp].push(t);
  }
  for (const sp of SPEC) {
    const G = groups[sp], lo = sp.endsWith('_lo'), base = lo ? sp.slice(0, -3) : sp;
    if (lo && !hasLo) continue;
    const tr = ensure(lo ? base + '_trunk_far' : sp + '_trunk', G.length), lv = ensure(lo ? base + '_leaves_lo' : sp + '_leaves', G.length);
    if (!tr || !lv) continue;
    if (lo) { tr.castShadow = false; lv.castShadow = false; }
    nearFirst(lv, G); tr.userData.nearN = lv.userData.nearN;
    G.forEach((t, i) => {
      const s = t.s * (sp === 'pine' ? 1.0 : sp === 'small' ? 1.1 : 1.05);
      o.rotation.set(0, t.seed * 6.28, 0); o.position.set(t.x, t.y - 0.15, t.z); o.scale.set(s, s * (0.9 + t.seed * 0.25), s); o.updateMatrix();
      tr.setMatrixAt(i, o.matrix); lv.setMatrixAt(i, o.matrix);
      c.setHex(GREENS[Math.floor(t.seed * GREENS.length)]).multiplyScalar(0.85 + t.seed * 0.3);
      if (sp === 'maple' && t.seed > 0.9) c.setHex(0x9a6a2a); // the odd turning maple
      if (sp === 'pine') c.multiplyScalar(0.7);
      lv.setColorAt(i, c);
    });
    tr.count = lv.count = G.length; tr.instanceMatrix.needsUpdate = lv.instanceMatrix.needsUpdate = true; if (lv.instanceColor) lv.instanceColor.needsUpdate = true;
    sectorize(tr, G); sectorize(lv, G);
  }
  const L = all.lights.filter((l) => !l.broken), pole = ensure('streetlight', L.length), lamp = ensure('streetlight_lens', L.length), lpool = ensure('lpool', L.length), lstreak = ensure('lstreak', L.length);
  if (lamp) { nearFirst(lamp, L); lpool.userData.nearN = lstreak.userData.nearN = lamp.userData.nearN; }
  const Ln = [], Lf = []; for (const l of L) (lod(l, 'streetlight') ? Lf : Ln).push(l);
  const poleF = ensure('streetlight_far', Lf.length);
  for (const [m, list] of [[pole, Ln], [poleF, Lf]]) {
    if (!m) continue;
    if (m === pole) nearFirst(m, list);
    list.forEach((l, i) => { o.rotation.set(0, l.h, 0); o.position.set(l.x, l.y, l.z); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.count = list.length; m.instanceMatrix.needsUpdate = true; sectorize(m, list);
  }
  L.forEach((l, i) => {
    o.rotation.set(0, l.h, 0); o.position.set(l.x, l.y, l.z); o.scale.set(1, 1, 1); o.updateMatrix(); lamp.setMatrixAt(i, o.matrix);
    o.position.set(l.x + Math.sin(l.h) * 2.4, l.y + 0.07, l.z + Math.cos(l.h) * 2.4); o.scale.set(13, 1, 13); o.updateMatrix(); lpool.setMatrixAt(i, o.matrix);
    o.rotation.set(0, 0, 0); o.scale.set(1.3, 1, 11); o.updateMatrix(); lstreak.setMatrixAt(i, o.matrix);
  });
  lamp.count = lpool.count = lstreak.count = L.length;
  for (const m of [lamp, lpool, lstreak]) m.instanceMatrix.needsUpdate = true;
  for (const m of [lamp, lpool, lstreak]) sectorize(m, L);
  // sector bounds: the instances' feet, widened for canopies, poles and the light pools
  for (let k = 0; k < SECT; k++) { const b = sectBox[k]; if (!b.isEmpty()) { b.min.x -= 9; b.min.z -= 9; b.min.y -= 3; b.max.x += 9; b.max.z += 9; b.max.y += 30; b.getBoundingSphere(sectSph[k]); } }
  sectMask = -1; // (shown in full until the next frame's check)
  for (const m of culled) showSectors(m, sectMask);
  staticChanged(); // (the cached city shadows, shadowcache.js)
}

// ---------- the streaming loop ----------
export function initStream(s, quality) {
  scene = s;
  scene.onBeforeRender = (r, sc, camera) => cullSectors(camera); // (before three looks at the instance buffers)
  initMaterials(quality);
  buildFar();
  makeInstanced();
}
const dist2 = (tx, tz, x, z) => { const cx = (tx + 0.5) * TILE, cz = (tz + 0.5) * TILE; return (cx - x) ** 2 + (cz - z) ** 2; };
function neighboursReady(tx, tz) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, z = tz + dz; if (inRange(x, z) && !tiles.has(tileKey(x, z))) return false; }
  return true;
}
// ---------- going fast, or flying ----------
// main.js tells us how you're moving (setStreamMotion). Moving fast, the tiles you're heading for come first and the
// built area reaches ahead of you (look-ahead `ahead` m: about 2.5 s of travel, up to 60% of the radius). Up in an aircraft
// (`high`) nothing is built at full detail (no props, signs, yard life: you can't see them from up there), so the same
// time builds the plain far-LOD version twice as far out, and the jet doesn't outrun the city.
const mot = { dx: 0, dz: 0, sp: 0, ahead: 0, high: false };
let Rw = R, RDw = RD; // this frame's build radius and full-detail radius (R and RD, or the flight versions)
export function setStreamMotion(vx, vz, high) {
  const sp = Math.hypot(vx, vz);
  mot.high = !!high; mot.dx = sp > 0.1 ? vx / sp : 0; mot.dz = sp > 0.1 ? vz / sp : 0;
  mot.sp = sp;
}
function applyMotion() {
  Rw = mot.high ? R * 2 : R; RDw = mot.high ? 0 : RD;
  mot.ahead = mot.sp > 15 ? Math.min(mot.sp * 2.5, Rw * 0.6) : 0;
}
export const streamRadius = () => Rw;
let fetching = 0;
// The tiles to have within rad: round you, and (moving fast) round the point `ahead` m in front of you. Nearest first,
// measured from a point half that far ahead, so what you're flying into comes before what's beside and behind you.
// d2 is from you (full detail or far LOD); r2 from the nearer of you and the point ahead (wanted / kept or not).
function wantData(px, pz, rad) {
  const L = mot.ahead, ax = px + mot.dx * L, az = pz + mot.dz * L, bx = px + mot.dx * L * 0.5, bz = pz + mot.dz * L * 0.5;
  const r = Math.ceil((rad + L) / TILE) + 1, cx = Math.floor(bx / TILE), cz = Math.floor(bz / TILE), out = [], rr = rad * rad;
  for (let tz = cz - r; tz <= cz + r; tz++) for (let tx = cx - r; tx <= cx + r; tx++) {
    if (!inRange(tx, tz)) continue;
    const d2 = dist2(tx, tz, px, pz), r2 = L ? Math.min(d2, dist2(tx, tz, ax, az)) : d2; if (r2 > rr) continue;
    out.push({ tx, tz, d2, r2, s: L ? dist2(tx, tz, bx, bz) : d2, key: tileKey(tx, tz) });
  }
  return out.sort((a, b) => a.s - b.s);
}
const reach2 = (tx, tz, px, pz) => { const d2 = dist2(tx, tz, px, pz); return mot.ahead ? Math.min(d2, dist2(tx, tz, px + mot.dx * mot.ahead, pz + mot.dz * mot.ahead)) : d2; };
function pumpFetch(px, pz) {
  const max = mot.high ? 10 : 6;
  for (const w of wantData(px, pz, Rw + 340)) {
    if (fetching >= max) break;
    if (tiles.has(w.key) || isFetching(w.key)) continue;
    fetching++;
    fetchTile(w.tx, w.tz).then(onData).catch((e) => console.warn('tile', w.key, e.message)).finally(() => { fetching--; });
  }
}
// a tile's room in the world, for the shadow cache: its ground square plus 25 m round it (eaves, signs, trees), and up
// past the tallest towers
const tbox = new THREE.Box3();
const tileBox = (t) => tbox.set(tbox.min.set(t.ox - 25, -60, t.oz - 25), tbox.max.set(t.ox + TILE + 25, 400, t.oz + TILE + 25));
// Swap a finished tile (full detail or its far LOD) in for the version that was there, in the same frame.
function place(key, t, rec) {
  const old = built.get(key);
  rec.t = t; t.used = performance.now();
  // the city never moves: its shadows are cached (shadowcache.js), and its matrices are worked out once, not every frame
  rec.group.traverse((o) => { o.layers.set(STATIC_LAYER); o.updateMatrix(); o.matrixAutoUpdate = false; });
  scene.add(rec.group);
  // (worked out here, once; matrices.js then leaves what's under the group alone until something is added to it)
  rec.group.updateMatrixWorld(true); setQuiet(rec.group, true);
  staticChangedIn(tileBox(t));
  if (old) dropRec(key, old);
  if (rec.solid?.length) addBoxes(key + '#d', rec.solid); // poles, walls, billboards, silos, sheds (tile.js)
  built.set(key, rec);
  hideFar(key, true);
  instDirty = true;
  for (const fn of listeners.built) fn(t, rec);
}
// One tile is built at a time, as a job that runs a slice per frame (tile.js buildTileSteps yields every ~1 ms), so a
// 10-25 ms tile never lands in one frame. deadline = Infinity runs it to the end (preload).
let job = null;
function runJob(deadline) {
  for (;;) {
    const r = job.gen.next();
    if (r.done) { const j = job; job = null; place(j.key, j.t, r.value); return; }
    if (performance.now() >= deadline) return;
  }
}
function startJob(key, t, lite, deadline) {
  job = { key, t, lite, gen: lite ? buildTileLiteSteps(t) : buildTileSteps(t) };
  runJob(deadline);
}
// a job the player has left behind (or that the tile no longer needs) is dropped; its shop names go back to the atlas
function jobStale(px, pz) {
  const d2 = dist2(job.t.tx, job.t.tz, px, pz), have = built.get(job.key);
  if (reach2(job.t.tx, job.t.tz, px, pz) > (Rw + 160) ** 2) return true;
  if (!job.lite && d2 > (RDw + 90) ** 2) return true; // (took off: full detail isn't wanted any more)
  if (!have) return false;
  return job.lite ? have.lite || d2 < (RDw + 90) ** 2 : !have.lite;
}
function dropJob() { if (!job.lite) releaseNames(job.key); job = null; }
function dropRec(key, rec) {
  scene.remove(rec.group); staticChangedIn(tileBox(rec.t));
  rec.group.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
  removeBoxes(key + '#d'); if (!rec.lite) releaseNames(key);
  for (const fn of listeners.unloaded) fn(rec.t, rec);
}
function buildOne(px, pz, deadline = Infinity, want = wantData(px, pz, Rw)) {
  if (job) {
    if (jobStale(px, pz)) dropJob();
    else { runJob(deadline); return true; }
  }
  for (const w of want) {
    if (!D.tileSet.has(w.key)) continue;
    const lite = w.d2 > RDw * RDw, have = built.get(w.key);
    if (have && (lite || !have.lite)) continue; // a full tile stays full until it's well past RD (below)
    const t = tiles.get(w.key);
    if (!t || !neighboursReady(w.tx, w.tz)) continue;
    startJob(w.key, t, lite, deadline);
    return true;
  }
  // full tiles left behind go back to their far LOD (hysteresis: 90 m), so a drive doesn't pile up draw calls
  const lim = (RDw + 90) ** 2;
  for (const [key, rec] of built) { const d2 = dist2(rec.t.tx, rec.t.tz, px, pz); if (!rec.lite && d2 > lim && reach2(rec.t.tx, rec.t.tz, px, pz) < Rw * Rw) { startJob(key, rec.t, true, deadline); return true; } }
  return false;
}
function unloadFar(px, pz) {
  const lim = (Rw + 160) ** 2;
  for (const [key, rec] of built) {
    if (reach2(rec.t.tx, rec.t.tz, px, pz) < lim) continue;
    dropRec(key, rec);
    built.delete(key); hideFar(key, false); instDirty = true;
  }
  // forget tile data far away (keeps memory small on Chromebooks)
  if (tiles.size > (mot.high ? 420 : 260)) {
    const far = (Rw + 900) ** 2;
    for (const [key, t] of tiles) if (!built.has(key) && dist2(t.tx, t.tz, px, pz) > far) { removeBoxes(key); tiles.delete(key); }
  }
}
// How far from the player everything is detailed (the far terrain is hidden inside this).
function solidRadius(want) {
  let r = Rw;
  for (const w of want) if (w.d2 < Rw * Rw && D.tileSet.has(w.key) && !built.has(w.key)) { r = Math.min(r, Math.sqrt(w.d2) - TILE * 0.72); }
  return Math.max(0, r - 30);
}
const frameBudget = 4; let nameT = 0;
export const streamStats = { ms: 0, built: 0 }; // last frame's streaming time (admin netinfo, tools/fly-sim.mjs)
export function updateStream(px, pz, dt) {
  const t0 = performance.now();
  applyMotion();
  pumpFetch(px, pz);
  const end = performance.now() + frameBudget, want = wantData(px, pz, Rw);
  while (performance.now() < end) if (!buildOne(px, pz, end, want)) break;
  unloadFar(px, pz);
  WIND.value += dt;
  // night life on houses and lit signs follow the town's night lighting (daynight.js drives M.signs)
  GLOW.time.value += dt; GLOW.night.value = Math.min(1, (M.signs?.emissiveIntensity || 0) / 1.2);
  if (M.names) M.names.emissiveIntensity = GLOW.night.value * 1.3;
  nameT -= dt; if (nameT <= 0) { nameT = 0.5; flushNames(); }
  instT -= dt;
  // small props only draw near the player: re-pick them after a walk or drive of 40 m
  if (!instDirty && (px - instAt.x) ** 2 + (pz - instAt.z) ** 2 > 1600) instDirty = true;
  if (instDirty && instT <= 0) { instDirty = false; instT = mot.high ? 1.5 : 0.4; instAt.x = px; instAt.z = pz; rebuildInstances(); } // (up high: trees only, and seldom)
  CY.cyOrg.value.set(Math.round(px / 400) * 400, Math.round(pz / 400) * 400); discard.center.value.set(px, pz); discard.radius.value = solidRadius(want);
  streamStats.ms = performance.now() - t0; streamStats.built = built.size;
}
// Download (but don't build) the tiles around a point, e.g. where you'll spawn, while the menu is up.
export function prefetch(px, pz, rad) {
  return Promise.all(wantData(px, pz, rad + TILE * 1.5).map((w) => fetchTile(w.tx, w.tz).then(onData).catch(() => {})));
}
// Load and build everything within `rad` of a point before the game starts.
export async function preload(px, pz, rad, onProgress) {
  const need = wantData(px, pz, rad + TILE * 1.5);
  let done = 0;
  await Promise.all(need.map((w) => fetchTile(w.tx, w.tz).then(onData).catch(() => {}).finally(() => { done++; onProgress?.(done / need.length * 0.6); })));
  const toBuild = wantData(px, pz, rad).filter((w) => D.tileSet.has(w.key));
  let b = 0, tYield = performance.now();
  const saveR = R; R = Math.max(R, rad); setStreamMotion(0, 0, false); applyMotion(); // (a spawn: standing still)
  while (true) {
    if (!buildOne(px, pz)) break;
    b++; onProgress?.(0.6 + Math.min(1, b / Math.max(1, toBuild.length)) * 0.4);
    if (performance.now() - tYield > 40) { await new Promise((r) => setTimeout(r, 0)); tYield = performance.now(); } // keep the spinner turning
  }
  R = saveR; applyMotion();
  instAt.x = px; instAt.z = pz; rebuildInstances(); instDirty = false; flushNames();
  CY.cyOrg.value.set(Math.round(px / 400) * 400, Math.round(pz / 400) * 400); discard.center.value.set(px, pz); discard.radius.value = solidRadius(wantData(px, pz, Rw));
}
// breakables.js: a prop's look for its debris, and a redraw once it's broken or respawned
export const propLook = (name) => ({ geo: propGeometry(name), mat: name === 'streetlight_lens' ? LENS_MAT : propGeometry(name)?.userData.street ? streetMat() : PROP_MAT });
export const propsAt = instAt; // where the near / far lists were last picked (traffic.js does its signals by it)
export function refreshProps() { instDirty = true; instT = 0; }
export function footprintsNear(x, z, r) {
  const out = [];
  for (const rec of built.values()) { const t = rec.t; if (Math.abs(t.ox + 100 - x) < r + 100 && Math.abs(t.oz + 100 - z) < r + 100) out.push(...rec.foot); }
  return out;
}
// the nearest tile door (tile.js: shop doors, house front doors, truck docks) within r of (x, z), or null
export function doorNear(x, z, r) {
  let best = null, bd = r * r;
  for (const rec of built.values()) {
    const t = rec.t; if (!rec.doors || Math.abs(t.ox + 100 - x) > r + 110 || Math.abs(t.oz + 100 - z) > r + 110) continue;
    for (const c of rec.doors) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; best = c; } }
  }
  return best;
}
export { farMats };
