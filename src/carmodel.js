// Vehicles built from the Blender models (assets/src/cars.py -> assets/models/cars.glb).
// Each type is a node "car_<key>" whose children are named "<key>__<part>": body, cabin, doors,
// hood, trunk, bumpers, details, interior, cargo, rotor... plus empties for wheels (w_FL...; trucks
// add w_RL2... for duals and tandems), seats (seat_D...) and lamps (lamp_head_L...). Paint, glass and
// lamps get game materials; everything else keeps the shared materials from the file.
// Every part holds a high and a low detail mesh (<part>_hi / <part>_lo); a per-car switch shows one
// or the other by camera distance (see LodSwitch). Models without _lo meshes just stay as they are.
import * as THREE from 'three';
import { gltf } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHADOW_ONLY_LAYER } from './shadowcache.js';

export const KEYS = ['sedan', 'sports', 'truck', 'van', 'bike', 'scooter', 'police', 'bus', 'boat', 'heli', 'hatch', 'suv', 'pickup', 'minivan',
  'muscle', 'convertible', 'limo', 'monster', 'taxi', 'garbage', 'tow', 'ambulance', 'fire'];
const SECOND = { police: 0xf2f2f0, truck: 0xf2f2f0, ambulance: 0xf4f4f4, garbage: 0x2e7d32, bus: 0xf2f2f0, boat: 0xf4f4f4, heli: 0xf4f4f4, fire: 0xd8d8d8 };
// The types added in the 2026-12-08 overhaul (TYPES 28 on) live in a second file, assets/src/cars2.py -> cars2.glb,
// with the same parts contract (and cars.glb's shared wheel).
KEYS.length = 28;
KEYS.push('compact', 'coupe', 'wagon', 'luxury', 'supercar', 'classic', 'landyacht', 'offroad', 'lifted', 'dually', 'policesuv', 'interceptor',
  'sheriff', 'hearse', 'schoolbus', 'stepvan', 'icecream', 'rv', 'semi', 'tractor', 'combine', 'atv', 'dirtbike', 'golfcart', 'jetski', 'pontoon');
Object.assign(SECOND, { policesuv: 0xf2f2f0, interceptor: 0xf2f2f0, sheriff: 0xf2f2f0, rv: 0xf4f2ec, schoolbus: 0x1c1d20, golfcart: 0xf2f2f0, pontoon: 0xf2f2f0, jetski: 0xf2f2f0, icecream: 0xf7f3ea, compact: 0xf2f2f0, classic: 0xf2efe6, tractor: 0xf2f2f0, combine: 0xf2f2f0 });
// liveries that don't take the car's colour: black-and-white police, the county's green, school bus yellow, the parcel van's brown
const FIXED = { police: 0x15171b, policesuv: 0x15171b, interceptor: 0x15171b, sheriff: 0x284a2c, schoolbus: 0xf0b21a, stepvan: 0x5a3b22 };
const POLICE_KEYS = new Set(['police', 'policesuv', 'interceptor', 'sheriff']);
const BIKE_KEYS = new Set(['bike', 'scooter', 'dirtbike']);
const BIG_WHEELS = new Set(['truck', 'bus', 'garbage', 'tow', 'ambulance', 'fire', 'schoolbus', 'stepvan', 'icecream', 'rv', 'semi']);
const FARM_KEYS = new Set(['tractor', 'combine']); // yellow rims
let T = null;
function templates() {
  if (T && T.n2) return T;
  const g = gltf('cars'); if (!g) return null;
  if (!T) {
    T = { types: new Map(), wheel: null, n2: false };
    for (const c of g.scene.children) {
      if (c.name.startsWith('car_')) T.types.set(c.name.slice(4), c);
      else if (c.name === 'wheel') T.wheel = c;
    }
  }
  const g2 = gltf('cars2');
  if (g2) { for (const c of g2.scene.children) if (c.name.startsWith('car_')) T.types.set(c.name.slice(4), c); T.n2 = true; }
  return T;
}

// ---------- materials ----------
const paints = new Map();
// glossy paint with a little dirt: level 0 clean .. 3 grimy (darker, rougher, browner low down)
export function paintMaterial(color, dirt = 0) {
  const key = color * 4 + dirt;
  let m = paints.get(key);
  if (!m) {
    const c = new THREE.Color(color);
    if (dirt) c.lerp(new THREE.Color(0x6b5a45), dirt * 0.07);
    m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 + dirt * 0.12, metalness: 0.12, envMapIntensity: 0.9 - dirt * 0.15 });
    if (dirt) {
      const k = dirt * 0.18;
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDirtY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDirtY = position.y;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDirtY;')
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat dk = ${k.toFixed(3)} * (1.0 - smoothstep(0.2, 0.75, vDirtY));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.27, 0.2), dk);\nroughnessFactor = mix(roughnessFactor, 0.9, dk);`);
      };
      m.customProgramCacheKey = () => 'dirt' + dirt;
    }
    paints.set(key, m);
  }
  return m;
}
export const GLASS = new THREE.MeshStandardMaterial({ color: 0x1a232c, roughness: 0.04, metalness: 0.4, transparent: true, opacity: 0.5, envMapIntensity: 1.6, depthWrite: false });
export const LAMP = {
  headOff: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.5 }),
  headOn: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 2.2, roughness: 0.1 }),
  tailOff: new THREE.MeshStandardMaterial({ color: 0x7a0c0c, roughness: 0.15, metalness: 0.3, envMapIntensity: 1.2 }),
  tailOn: new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.1, roughness: 0.2 }),
  // braking: clearly brighter than plain tail lights, so the lens itself flares up (bloom does the glow)
  tailBrake: new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff1a12, emissiveIntensity: 3.2, roughness: 0.2 }),
};
let decalTex = null;
// one small atlas: plate, taxi sign, ambulance stripe and cross, tow hazard stripes, bus sign (glTF UVs: v=0 at the top)
function decals() {
  if (decalTex) return decalTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  // Blender uvbox (u0,v0,u1,v1) -> canvas x = u*512, y = (1 - v)*512
  const R = (u0, v0, u1, v1) => [u0 * 512, (1 - v1) * 512, (u1 - u0) * 512, (v1 - v0) * 512];
  // cars.py lays its UVs out to read left to right from outside, so text is drawn the normal way round
  const mirrorText = (t, cx, ty) => g.fillText(t, cx, ty);
  let [x, y, w, h] = R(0, 0, 0.5, 0.25); // Iowa-style plate
  g.fillStyle = '#f4f1e6'; g.fillRect(x, y, w, h); g.fillStyle = '#2a4e8a'; g.fillRect(x, y, w, h * 0.22);
  g.fillStyle = '#fff'; g.font = `bold ${h * 0.16}px Arial`; g.textAlign = 'center'; mirrorText('IOWA', x + w / 2, y + h * 0.17);
  g.fillStyle = '#16233d'; g.font = `bold ${h * 0.42}px Arial Narrow, Arial`; mirrorText('TIM 2026', x + w / 2, y + h * 0.75);
  [x, y, w, h] = R(0.5, 0.75, 1, 1); // taxi roof sign
  g.fillStyle = '#ffd23a'; g.fillRect(x, y, w, h); g.fillStyle = '#111'; g.font = `900 ${h * 0.55}px Arial Black, Arial`; mirrorText('TAXI', x + w / 2, y + h * 0.72);
  [x, y, w, h] = R(0, 0.25, 0.5, 0.5); // ambulance stripe
  g.fillStyle = '#d32f2f'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * 0.5}px Arial Black, Arial`; g.fillText('AMBULANCE', x + w / 2, y + h * 0.68);
  [x, y, w, h] = R(0.5, 0.25, 0.75, 0.5); // star-ish cross
  g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.fillStyle = '#1e5fbf';
  for (const r of [0, Math.PI / 3, -Math.PI / 3]) { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(r); g.fillRect(-w * 0.1, -h * 0.42, w * 0.2, h * 0.84); g.restore(); }
  [x, y, w, h] = R(0.75, 0.25, 1, 0.5); // hazard stripes
  g.fillStyle = '#f6c21c'; g.fillRect(x, y, w, h); g.fillStyle = '#111';
  for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(x + k * 20, y + h); g.lineTo(x + k * 20 + 10, y + h); g.lineTo(x + k * 20 + 10 + h, y); g.lineTo(x + k * 20 + h, y); g.fill(); }
  [x, y, w, h] = R(0, 0.5, 1, 0.625); // bus destination
  g.fillStyle = '#111'; g.fillRect(x, y, w, h); g.fillStyle = '#ffb300'; g.font = `bold ${h * 0.6}px monospace`; mirrorText('12  ARNETT AVE', x + w / 2, y + h * 0.72);
  decalTex = new THREE.CanvasTexture(c); decalTex.colorSpace = THREE.SRGBColorSpace; decalTex.flipY = false; decalTex.anisotropy = 4;
  return decalTex;
}
const DECAL = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
// the second atlas (cars2.py 'decal2', same box layout as its UV_* constants): school bus, sheriff, parcel van, ice cream, Doe badges
let decal2Tex = null;
function decals2() {
  if (decal2Tex) return decal2Tex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  const R = (u0, v0, u1, v1) => [u0 * 512, (1 - v1) * 512, (u1 - u0) * 512, (v1 - v0) * 512];
  const word = (t, x, y, w, h, bg, fg, font, k = 0.62) => { g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; g.font = `${font} ${h * k}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 2, y + h / 2 + h * 0.04, w * 0.94); };
  word('SCHOOL BUS', ...R(0, 0.875, 1, 1), '#f0b21a', '#111', '900');
  word('SHERIFF', ...R(0, 0.75, 1, 0.875), '#284a2c', '#e8c35a', '900');
  word('PDQ PARCEL', ...R(0, 0.625, 1, 0.75), '#5a3b22', '#f0c419', 'italic 900');
  word('Mr. Scoops', ...R(0, 0.5, 0.5, 0.625), '#f7c6d9', '#c2185b', 'italic 900', 0.55);
  let [x, y, w, h] = R(0.5, 0.5, 0.75, 0.625); // the menu board: a cone, a popsicle and prices
  g.fillStyle = '#bfe3f5'; g.fillRect(x, y, w, h);
  g.fillStyle = '#d9a04a'; g.beginPath(); g.moveTo(x + w * 0.2, y + h * 0.45); g.lineTo(x + w * 0.4, y + h * 0.45); g.lineTo(x + w * 0.3, y + h * 0.92); g.fill();
  g.fillStyle = '#f48fb1'; g.beginPath(); g.arc(x + w * 0.3, y + h * 0.36, w * 0.11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffb74d'; g.fillRect(x + w * 0.58, y + h * 0.2, w * 0.2, h * 0.5); g.fillStyle = '#8d6e63'; g.fillRect(x + w * 0.66, y + h * 0.7, w * 0.04, h * 0.2);
  [x, y, w, h] = R(0.75, 0.5, 1, 0.625); // Doe: a leaping deer on green
  g.fillStyle = '#2f6b2a'; g.fillRect(x, y, w, h); g.fillStyle = '#f2c21a';
  g.beginPath(); g.ellipse(x + w * 0.5, y + h * 0.5, w * 0.24, h * 0.13, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x + w * 0.68, y + h * 0.38); g.lineTo(x + w * 0.82, y + h * 0.18); g.lineTo(x + w * 0.86, y + h * 0.26); g.lineTo(x + w * 0.74, y + h * 0.44); g.fill();
  for (const [a, b] of [[0.32, 0.6], [0.4, 0.62], [0.58, 0.58], [0.66, 0.55]]) { g.save(); g.translate(x + w * a, y + h * b); g.rotate(a < 0.5 ? 0.7 : -0.5); g.fillRect(-w * 0.015, 0, w * 0.03, h * 0.28); g.restore(); }
  g.font = `900 ${h * 0.2}px Arial Black, Arial`; g.textAlign = 'center'; g.fillText('DOE', x + w * 0.5, y + h * 0.92);
  word('POLICE', ...R(0, 0.375, 1, 0.5), '#15171b', '#fff', '900');
  word('DAVENPORT COMMUNITY SCHOOLS', ...R(0, 0.25, 1, 0.375), '#f0b21a', '#111', 'bold', 0.5);
  [x, y, w, h] = R(0, 0, 0.25, 0.25); // STOP: white letters on a red octagon (the octagon itself is the mesh)
  g.fillStyle = '#c62828'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * 0.3}px Arial Black, Arial`; g.textAlign = 'center'; g.fillText('STOP', x + w / 2, y + h * 0.6);
  [x, y, w, h] = R(0.25, 0, 1, 0.125); // the motorhome's swoosh with its maker
  g.fillStyle = '#f4f2ec'; g.fillRect(x, y, w, h);
  for (const [col, o] of [['#8d2a1e', 0], ['#c9772b', 0.22], ['#e6b84a', 0.44]]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + h * (0.55 + o * 0.5)); g.bezierCurveTo(x + w * 0.4, y + h * (0.1 + o), x + w * 0.7, y + h * (0.9 - o * 0.3), x + w, y + h * (0.3 + o)); g.lineTo(x + w, y + h * (0.42 + o)); g.bezierCurveTo(x + w * 0.7, y + h, x + w * 0.4, y + h * (0.25 + o), x, y + h * (0.7 + o * 0.5)); g.fill(); }
  g.fillStyle = '#5a2a1e'; g.font = `italic 900 ${h * 0.34}px Arial Black, Arial`; g.textAlign = 'left'; g.fillText('Wanderlust', x + w * 0.04, y + h * 0.32);
  [x, y, w, h] = R(0.25, 0.125, 0.5, 0.25); // slow-moving vehicle triangle
  g.fillStyle = '#ff6d00'; g.fillRect(x, y, w, h);
  decal2Tex = new THREE.CanvasTexture(c); decal2Tex.colorSpace = THREE.SRGBColorSpace; decal2Tex.flipY = false; decal2Tex.anisotropy = 4;
  return decal2Tex;
}
const DECAL2 = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
const IMPLEMENT = new THREE.MeshStandardMaterial({ color: 0xf2c21a, roughness: 0.45, metalness: 0.2 });

// ---------- level of detail ----------
// High detail within lodDist metres of the camera, low beyond (with a little hysteresis so a car on the
// edge doesn't flicker). The renderer calls update(camera) on anything flagged isLOD while drawing, so no
// per-frame bookkeeping is needed elsewhere. Far cars are drawn as instanced boxes by vehicles.js anyway.
const lodDist = 30;
const LOD_RE = /_(hi|lo)(?:_\d+)?$/, lodTmp = new THREE.Vector3(), camTmp = new THREE.Vector3();
class LodSwitch extends THREE.Object3D {
  constructor(hi, lo) { super(); this.isLOD = true; this.autoUpdate = true; this.hi = hi; this.lo = lo; this.near = null; this.mode = -1; this.mg = null; }
  update(camera) {
    const g = this.parent; if (!g) return;
    lodTmp.setFromMatrixPosition(g.matrixWorld); camTmp.setFromMatrixPosition(camera.matrixWorld);
    const d = lodTmp.distanceTo(camTmp) * (camera.zoom ? 1 / camera.zoom : 1);
    const near = d < lodDist * (this.near === false ? 0.9 : 1.1);
    this.near = near;
    // While the car is untouched (no dent, open door, lost bumper, smashed window or odd material) merged models
    // stand in for its parts: far away the merged low-detail model is the car (a draw call per material instead of one
    // per part and material: mode 2). Up close the merged high-detail body is drawn (mode 4: the wheels stay separate
    // parts so they can spin and steer; mode 5: a car whose wheels haven't turned yet, like most parked cars, has them
    // merged too), and the merged low-detail model throws the shadow in place of ~40 detailed shadow draws (soft
    // shadows hide the difference; mode 3 is that shadow with the separate detailed parts). Otherwise the parts as
    // before: detailed (0) or low detail (1).
    const mg = this.mg, ok = mg && mergedOk(mg);
    if (ok && near && mg.near === undefined && readyForNear(mg)) setupNear(mg); // built the first time the car is near and as built
    let mode = near ? 0 : 1;
    if (ok) mode = !near ? 2 : !mg.near || !nearOk(mg.near) ? 3 : wheelsAtRest(mg.near) ? 5 : 4;
    if (ok) syncMerged(mg, mode >= 4);
    if (mode === this.mode) return;
    const was = this.mode; this.mode = mode;
    const hiOn = mode === 0 || mode === 3, wheelOn = hiOn || mode === 4;
    for (const o of this.hi) o.visible = o.userData.inWheel ? wheelOn : hiOn;
    for (const o of this.lo) o.visible = mode === 1;
    if (!mg) return;
    mg.holder.visible = mode >= 2;
    for (const C of mg.classes) C.mesh.visible = mode === 2;
    if (mg.near) { for (const C of mg.near.classes) C.mesh.visible = C.wheel ? mode === 5 : mode >= 4; }
    if (mg.proxy) mg.proxy.visible = mode >= 3;
    if ((mode >= 3) !== (was >= 3)) for (const m of mg.hiCast) m.castShadow = mode < 3;
  }
}
// ---------- merged far model ----------
const mergeCache = new Map(); // car key -> { classes: [{ cast, glass, geo, names: [material name per group] }] }
const NODE_TOL = 1e-4;
// draws nothing in the main pass, only into the shadow map (its layer keeps it out of the main pass: shadowcache.js)
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
// plain indexed position / normal / uv copy of a mesh's geometry in body space (mirrored wheels get their winding flipped)
function bakeGeo(m, mtx) {
  const src = m.geometry, P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, n = P.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i);
    if (N) { nrm[i * 3] = N.getX(i); nrm[i * 3 + 1] = N.getY(i); nrm[i * 3 + 2] = N.getZ(i); }
    if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
  }
  const idx = src.index ? Array.from({ length: src.index.count }, (_, i) => src.index.getX(i)) : Array.from({ length: n }, (_, i) => i);
  if (mtx.determinant() < 0) for (let i = 0; i + 2 < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.applyMatrix4(mtx);
  return g;
}
const classOf = (m, name) => (name === 'glass' ? 2 : m.castShadow ? 0 : 1);
const matKey = (m) => m.userData.mn ?? (m.material.name || m.material.uuid); // wheel parts have no template name: their file material
// meshes -> [{ c, geo, keys }]: merged in body space, one mesh per class (classify), one group per material key
function mergeClasses(meshes, inv, classify) {
  const groups = new Map(), mtx = new THREE.Matrix4();
  for (const m of meshes) {
    const k = matKey(m), c = classify(m, k);
    let G = groups.get(c); if (!G) groups.set(c, (G = new Map()));
    let a = G.get(k); if (!a) G.set(k, (a = []));
    a.push(bakeGeo(m, mtx.multiplyMatrices(inv, m.matrixWorld)));
  }
  const out = [];
  for (const [c, G] of [...groups].sort((a, b) => a[0] - b[0])) {
    const keys = [...G.keys()], geo = mergeGeometries(keys.map((k) => mergeGeometries(G.get(k), false)), true);
    if (!geo) continue;
    geo.computeBoundingSphere();
    out.push({ c, geo, keys });
  }
  return out;
}
// one mesh per class for this car, wearing the car's own materials (the first part mesh with each material key);
// members: every part mesh, paired with the one whose material its group shows (they must keep matching)
function classMeshes(tplClasses, meshes, classify, holder, cast) {
  const out = [];
  for (const C of tplClasses) {
    const reps = C.keys.map((k) => meshes.find((m) => matKey(m) === k && classify(m, k) === C.c));
    if (reps.some((r) => !r)) return null;
    const mats = reps.map((r) => r.material), mesh = new THREE.Mesh(C.geo, mats.slice());
    mesh.castShadow = cast(C); mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
    if (C.c === 2) mesh.renderOrder = 2;
    holder.add(mesh);
    const members = meshes.filter((m) => classify(m, matKey(m)) === C.c).map((m) => [m, reps[C.keys.indexOf(matKey(m))]]);
    out.push({ mesh, reps, mats: mesh.material, members, c: C.c, wheel: !!C.wheel });
  }
  return out;
}
const inWheel = (o) => { for (let p = o; p; p = p.parent) if (p.userData.spin || p.userData.caliper || p.userData.front !== undefined) return true; return false; };
function setupMerged(sw, g, body, key) {
  const meshes = [];
  for (const n of sw.lo) n.traverse((m) => { if (m.isMesh) meshes.push(m); });
  if (!meshes.length || meshes.some((m) => Array.isArray(m.material))) return;
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  let tpl = mergeCache.get(key);
  if (!tpl) { tpl = mergeClasses(meshes, inv, classOf); mergeCache.set(key, tpl); }
  // what must stay as built for the merged model to match: every node from the low-detail meshes up to the body
  const nodes = new Set();
  for (const m of meshes) for (let o = m; o && o !== body; o = o.parent) nodes.add(o);
  // (wheels may spin, steer and ride the suspension: animateWheels)
  const rec = [...nodes].map((o) => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), wheel: o.parent?.userData?.spin === o || !!o.userData.spin, lo: sw.lo.includes(o) }));
  const holder = new THREE.Object3D(); holder.visible = false;
  const classes = classMeshes(tpl, meshes, classOf, holder, (C) => C.c === 0);
  if (!classes) return;
  const mg = { holder, body, rec, geos: meshes.map((m) => [m, m.geometry, sw.lo.includes(m)]), classes };
  const cast = classes.find((C) => C.c === 0);
  if (cast) { mg.proxy = new THREE.Mesh(cast.mesh.geometry, SHADOW_ONLY); mg.proxy.castShadow = true; mg.proxy.matrixAutoUpdate = false; mg.proxy.visible = false; mg.proxy.layers.set(SHADOW_ONLY_LAYER); holder.add(mg.proxy); } // (only the shadow pass draws that layer)
  mg.hiCast = [];
  for (const n of sw.hi) { n.userData.inWheel = inWheel(n); n.traverse((m) => { if (m.isMesh && m.castShadow) mg.hiCast.push(m); }); }
  sw.add(holder); sw.mg = mg;
  mg.sw = sw; mg.key = key; mg.near = undefined; // the near model waits until the car is first seen up close (most never are)
}
// ---------- merged near model ----------
// The high-detail parts merged the same way: the body (doors, hood, glass, interior...) as one mesh per material
// (glass apart, it draws last), and the wheels with their calipers as another, used only while every wheel still
// sits as built (they can't spin or steer once merged). Made the first time the car is up close and exactly as built
// (wheels included: the template bakes them where they sit), so a car type nobody walks up to costs nothing.
const nearCache = new Map();
const nearClass = (m, k) => (inWheel(m) ? 3 : k === 'glass' ? 2 : 0);
function readyForNear(mg) {
  for (const r of mg.rec) if (!sameNode(r)) return false; // (wheels too: not turned, steered or riding the suspension)
  for (const n of mg.sw.hi) { let bad = false; n.traverse((m) => { if (m.isMesh && (m.userData.pos0 || (!m.visible && !m.userData.lodNode))) bad = true; }); if (bad) return false; }
  return true;
}
function setupNear(mg) {
  const { sw, body, key } = mg, hiMeshes = [];
  mg.near = null;
  for (const n of sw.hi) n.traverse((m) => { if (m.isMesh) hiMeshes.push(m); });
  if (!hiMeshes.length || hiMeshes.some((m) => Array.isArray(m.material))) return;
  body.updateMatrixWorld(true); // (hidden parts' world matrices aren't kept up to date: main.js sceneMatrices)
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  let tpl = nearCache.get(key);
  if (!tpl) { tpl = mergeClasses(hiMeshes, inv, nearClass).map((C) => ({ ...C, wheel: C.c === 3 })); nearCache.set(key, tpl); }
  const classes = classMeshes(tpl, hiMeshes, nearClass, mg.holder, () => false);
  if (!classes) return;
  const snap = (o) => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  const nodes = new Set(), wnodes = new Set();
  for (const m of hiMeshes) for (let o = m; o && o !== body; o = o.parent) (inWheel(o) ? wnodes : nodes).add(o);
  mg.near = { classes, rec: [...nodes].map(snap), wrec: [...wnodes].map(snap), geos: hiMeshes.map((m) => [m, m.geometry, !!m.userData.lodNode]) };
}
function sameNode(r) {
  const o = r.o;
  if (o.parent !== r.parent) return false;
  if (Math.abs(o.position.x - r.p.x) + Math.abs(o.position.y - r.p.y) + Math.abs(o.position.z - r.p.z) > NODE_TOL) return false;
  if (Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL) return false;
  return Math.abs(o.quaternion.x - r.q.x) + Math.abs(o.quaternion.y - r.q.y) + Math.abs(o.quaternion.z - r.q.z) + Math.abs(o.quaternion.w - r.q.w) <= NODE_TOL;
}
// every part mesh still wears the material its merged group shows (paint jobs, mods, one cracked pane...)
function sameMats(classes) {
  for (const C of classes) for (const [m, rep] of C.members) if (m.material !== rep.material) return false;
  return true;
}
function nearOk(N) {
  for (const [m, geo, node] of N.geos) if (m.geometry !== geo || (!node && !m.visible)) return false; // (switch nodes: shown and hidden by the switch)
  for (const r of N.rec) if (!sameNode(r) || (!r.o.visible && !r.o.userData.lodNode)) return false;
  for (const r of N.wrec) { const o = r.o; if (o.parent !== r.parent || Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL || (!o.visible && !o.userData.lodNode)) return false; } // rims swapped, scaled or hidden
  return sameMats(N.classes);
}
function wheelsAtRest(N) { for (const r of N.wrec) if (!sameNode(r)) return false; return true; }
function mergedOk(mg) {
  for (const [m, geo, lo] of mg.geos) if (m.geometry !== geo || (!m.visible && !lo)) return false; // (lo nodes: shown and hidden by the switch)
  for (const r of mg.rec) {
    const o = r.o;
    if (o.parent !== r.parent || (!r.lo && !o.visible)) return false;
    if (Math.abs(o.position.x - r.p.x) + (r.wheel ? 0 : Math.abs(o.position.y - r.p.y)) + Math.abs(o.position.z - r.p.z) > NODE_TOL) return false;
    if (Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL) return false;
    if (!r.wheel && Math.abs(o.quaternion.x - r.q.x) + Math.abs(o.quaternion.y - r.q.y) + Math.abs(o.quaternion.z - r.q.z) + Math.abs(o.quaternion.w - r.q.w) > NODE_TOL) return false;
  }
  return sameMats(mg.classes);
}
// follow the body (suspension, tilt) and wear whatever materials the parts wear now (paint, lamps, glass, burnt)
function syncMerged(mg, near) {
  const h = mg.holder, b = mg.body;
  h.position.copy(b.position); h.quaternion.copy(b.quaternion); h.scale.copy(b.scale); h.updateMatrixWorld(true);
  for (const C of near ? mg.near.classes : mg.classes) {
    for (let i = 0; i < C.reps.length; i++) C.mats[i] = C.reps[i].material;
    if (C.mesh.material !== C.mats) C.mesh.material = C.mats;
  }
}
// pair up <part>_hi / <part>_lo siblings (and the brake calipers, which only exist in high detail)
function lodSwitch(g) {
  const hi = [], lo = [];
  g.traverse((o) => {
    const m = LOD_RE.exec(o.name); if (!m || !o.parent) return;
    const other = m[1] === 'hi' ? 'lo' : 'hi', sib = o.parent.children.some((c) => { const n = LOD_RE.exec(c.name); return n && n[1] === other; });
    if (sib) (m[1] === 'hi' ? hi : lo).push(o);
    else if (o.userData.caliper) hi.push(o);
    else return;
    o.userData.lodNode = true;
  });
  return lo.length ? new LodSwitch(hi, lo) : null;
}

// ---------- build one vehicle mesh ----------
const WHEEL_R = 0.33;
export function buildCarMesh(ti, color, opts = {}) {
  const t = templates(); if (!t) return null;
  const key = KEYS[ti], src = t.types.get(key); if (!src) return null;
  if (!DECAL.map) DECAL.map = decals();
  const dirt = opts.dirt ?? 0;
  if (FIXED[key] !== undefined) color = FIXED[key]; // (police: black and white)
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const root = src.clone(true);
  root.position.set(0, 0, 0);
  body.add(root);
  const parts = { model: true, wheels: [], seats: {}, lamps: { head: [], tail: [] }, meshes: [], lampMeshes: [], glass: [], key, parts: {} };
  const glassMat = GLASS; // replaced by a per-car copy the first time it cracks
  parts.glassMat = glassMat;
  const p1 = paintMaterial(color, dirt), p2 = paintMaterial(SECOND[key] ?? 0xf2f2f0, dirt);
  for (const c of [...root.children]) {
    const part = c.name.split('__')[1] || c.name;
    if (!c.isMesh && !c.isGroup && c.children.length === 0) {
      // empties: wheels, seats, lamps
      const p = c.position;
      if (part.startsWith('w_')) parts.wheels.push(makeWheel(t.wheel, p, part, key));
      else if (part.startsWith('seat_')) parts.seats[part.slice(5)] = p.clone();
      else if (part.startsWith('lamp_head')) parts.lamps.head.push([p.x, p.y, p.z]);
      else if (part.startsWith('lamp_tail')) parts.lamps.tail.push([p.x, p.y, p.z]);
      root.remove(c);
      continue;
    }
    parts.parts[part] = c;
    c.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = false;
      const n = m.material.name; m.userData.mn = n; // template material name (LodSwitch's merged far model groups by it)
      if (n === 'paint') m.material = p1;
      else if (n === 'paint2') m.material = p2;
      else if (n === 'glass') { m.material = glassMat; parts.glass.push(m); m.castShadow = false; m.renderOrder = 2; }
      else if (n === 'lamp_head') { m.material = LAMP.headOff; parts.lampMeshes.push([m, 'head']); }
      else if (n === 'lamp_tail') { m.material = LAMP.tailOff; parts.lampMeshes.push([m, 'tail']); }
      else if (n === 'decal' || n === 'plate') m.material = DECAL;
      else if (n === 'decal2') { if (!DECAL2.map) DECAL2.map = decals2(); m.material = DECAL2; }
      else if (n === 'interior') m.castShadow = false;
      // small bits inside the body's own shadow (lamps, plates, chrome) skip the shadow pass: a draw call each, per car
      if (SHADOWLESS.has(n)) m.castShadow = false;
      parts.meshes.push(m);
    });
  }
  for (const w of parts.wheels) body.add(w);
  const sw = lodSwitch(g); if (sw) { g.add(sw); parts.lod = sw; setupMerged(sw, g, body, key); }
  const P = parts.parts;
  parts.hood = P.hood; parts.trunk = P.trunk; parts.bumpF = P.bumpF; parts.bumpR = P.bumpR;
  parts.doorL = P.doorL; parts.doorR = P.doorR; parts.doorL2 = P.doorL2; parts.doorR2 = P.doorR2;
  if (key === 'monster') { for (const c of root.children) c.position.y += 0.95; for (const w of parts.wheels) { w.scale.multiplyScalar(2.3); w.position.y = 0.95; w.position.x *= 1.12; } for (const k in parts.seats) parts.seats[k].y += 0.95; }
  if (P.rotor) g.userData.rotor = P.rotor;
  // light bars (police, ambulance, fire) get flare spots on the roof
  if (POLICE_KEYS.has(key) || key === 'ambulance' || key === 'fire') {
    const box = new THREE.Box3().setFromObject(P.cabin || P.body || root);
    const y = box.max.y + 0.12, z = POLICE_KEYS.has(key) ? (box.min.z + box.max.z) / 2 : box.max.z - 0.35;
    g.userData.lights = [{ color: { setHex() {} } }, { color: { setHex() {} } }]; // the old light-bar API (now drawn by carlights.js)
    parts.lamps.bar = [[0.35, y, z], [-0.35, y, z]];
  }
  // a stand-in for the old "driver head" (people are seated in cars by main.js now)
  const head = new THREE.Object3D(); head.visible = false; body.add(head);
  g.userData.driverHead = head;
  g.userData.body = body;
  g.userData.parts = parts;
  g.userData.lamps = { head: parts.lamps.head, tail: parts.lamps.tail, bar: parts.lamps.bar || null, size: ti === 4 || ti === 5 || ['dirtbike', 'atv', 'golfcart', 'jetski'].includes(key) ? 0.9 : 1.25 };
  return g;
}
const SHADOWLESS = new Set(['lamp_head', 'lamp_tail', 'decal', 'plate', 'chrome', 'rim', 'caliper']);
function makeWheel(src, p, part, key) {
  const w = new THREE.Group(); // steering pivot
  const spin = src.clone(true); spin.position.set(0, 0, 0);
  w.add(spin); w.userData.spin = spin;
  const r = Math.max(0.2, p.y);
  let sx = r / WHEEL_R, sw = sx;
  if (BIKE_KEYS.has(key)) sw = 0.4;
  else if (BIG_WHEELS.has(key)) sw = sx * 0.95;
  else if (FARM_KEYS.has(key)) sw = sx * (p.y > 0.7 ? 0.85 : 0.8); // (big, but not as wide as they are tall)
  // the rim's face is modelled on +x (the car's left); right-side wheels are mirrored so it faces out
  spin.scale.set(p.x < -0.01 ? -sw : sw, sx, sx);
  w.position.copy(p);
  // brake caliper: steers with the wheel but doesn't spin
  const cal = spin.children.find((c) => /^caliper/.test(c.name));
  if (cal) { spin.remove(cal); cal.scale.multiply(spin.scale); cal.userData.caliper = true; w.add(cal); }
  w.userData.front = part.includes('F');
  w.userData.r = r;
  spin.traverse((m) => { if (m.isMesh) m.castShadow = !SHADOWLESS.has(m.material?.name); }); // the tyre's shadow covers the rim
  if (FARM_KEYS.has(key)) spin.traverse((m) => { if (m.isMesh && m.material?.name === 'rim') m.material = IMPLEMENT; }); // Doe yellow wheels
  return w;
}

// headlights / tail lamps glow when the lights are on, brighter when braking (swapped per car only when it changes)
export function setCarLamps(v, on, braking) {
  const P = v.mesh.userData.parts; if (!P || !P.lampMeshes) return;
  const hs = on ? 1 : 0, ts = braking ? 2 : on ? 1 : 0, st = hs * 3 + ts;
  if (P.lampState === st) return;
  P.lampState = st;
  const tail = v.brokenTail ? LAMP.tailOff : [LAMP.tailOff, LAMP.tailOn, LAMP.tailBrake][ts];
  for (const [m, kind] of P.lampMeshes) m.material = kind === 'head' ? (hs && !v.brokenHead ? LAMP.headOn : LAMP.headOff) : tail;
}

// spin the wheels and turn the front ones
export function animateWheels(v, dt) {
  const P = v.mesh.userData.parts; if (!P || !P.model) return;
  const yawRate = v.prevH === undefined ? 0 : ((v.h - v.prevH + Math.PI * 3) % (Math.PI * 2) - Math.PI) / Math.max(dt, 1e-3);
  v.prevH = v.h;
  const sp = v.speed || 0;
  const steer = v.steerIn !== undefined && v.steerIn !== null ? -v.steerIn * 0.5 : Math.max(-0.5, Math.min(0.5, yawRate * v.T.len * 0.5 / Math.max(2, Math.abs(sp)) * Math.sign(sp || 1)));
  v.steerVis = (v.steerVis || 0) + (steer - (v.steerVis || 0)) * Math.min(1, dt * 8);
  for (const w of P.wheels) {
    if (w.userData.y0 === undefined) w.userData.y0 = w.position.y;
    w.position.y = w.userData.y0 - (v.sy || 0); // wheels stay on the road while the body bounces
    w.userData.spin.rotation.x += (sp * dt) / w.userData.r;
    if (w.userData.front) w.rotation.y = v.steerVis;
  }
}

// ---------- damage: dents, a crumpled hood ----------
// A dented mesh gets its own copy of the geometry plus the factory positions / normals, so repair can undo it.
// freeCarMesh: when a car goes for good, those copies are freed (they stayed on the GPU for every dented car before).
export function freeCarMesh(root) { root?.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); }
function own(m) {
  if (m.userData.pos0) return;
  m.geometry = m.geometry.clone(); m.userData.own = true;
  m.userData.pos0 = m.geometry.attributes.position.array.slice();
  if (m.geometry.attributes.normal) m.userData.nrm0 = m.geometry.attributes.normal.array.slice();
}
const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
const MAX_DENT = 0.4; // no point sinks further than this from where it started, however many hits
// push vertices of every panel near car-local point (lx, ly, lz) inward along (nx, ny, nz), with falloff
export function dent(v, lx, ly, lz, nx, nz, depth, radius = 1.0, ny = -0.15) {
  const P = v.mesh.userData.parts; if (!P || !P.model) return;
  const root = v.mesh.userData.body.children[0];
  root.updateWorldMatrix(true, true);
  for (const m of P.meshes) {
    if (!m.parent || m.material.name === 'interior') continue;
    tmp.set(lx, ly, lz); root.localToWorld(tmp); m.worldToLocal(tmp);
    dir.set(lx + nx, ly + ny, lz + nz); root.localToWorld(dir); m.worldToLocal(dir); dir.sub(tmp).normalize(); // push direction in this mesh's frame
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.center.distanceTo(tmp) > g.boundingSphere.radius + radius) continue;
    own(m);
    const pos = m.geometry.attributes.position, a = pos.array, o = m.userData.pos0, r2 = radius * radius;
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      const i3 = i * 3, dx = a[i3] - tmp.x, dy = a[i3 + 1] - tmp.y, dz = a[i3 + 2] - tmp.z, d2 = dx * dx + dy * dy * 0.6 + dz * dz;
      if (d2 > r2) continue;
      const k = (1 - d2 / r2) * depth * (0.8 + Math.random() * 0.4);
      let ex = a[i3] + dir.x * k - o[i3], ey = a[i3 + 1] + dir.y * k - o[i3 + 1], ez = a[i3 + 2] + dir.z * k - o[i3 + 2];
      const e = Math.hypot(ex, ey, ez);
      if (e > MAX_DENT) { const c = MAX_DENT / e; ex *= c; ey *= c; ez *= c; }
      a[i3] = o[i3] + ex; a[i3 + 1] = o[i3 + 1] + ey; a[i3 + 2] = o[i3 + 2] + ez;
      moved = true;
    }
    if (moved) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
  }
}
// The hood folds as the front caves in (amt 0..1, absolute): it shortens and buckles up in the middle.
export function crumple(v, amt) {
  const P = v.mesh.userData.parts, hood = P && P.hood; if (!hood || !v.mesh.visible) return;
  hood.traverse((m) => {
    if (!m.isMesh) return;
    const d = amt - (m.userData.crumple || 0); if (d < 0.02) return;
    own(m); m.userData.crumple = amt;
    const a = m.geometry.attributes.position.array, o = m.userData.pos0;
    let z0 = Infinity, z1 = -Infinity;
    for (let i = 2; i < o.length; i += 3) { z0 = Math.min(z0, o[i]); z1 = Math.max(z1, o[i]); }
    const L = z1 - z0 || 1;
    for (let i = 0; i < a.length; i += 3) {
      const t = (o[i + 2] - z0) / L; // 0 at the windshield, 1 at the nose
      a[i + 1] += d * Math.sin(Math.PI * t) * 0.16 * L;
      a[i + 2] -= d * t * 0.3 * L;
    }
    m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
  });
}
// back to factory shape (Arnett Auto)
export function unDent(v) {
  v.mesh.userData.body.traverse((m) => {
    const o = m.userData && m.userData.pos0; if (!o) return;
    const g = m.geometry; g.attributes.position.array.set(o); g.attributes.position.needsUpdate = true;
    if (m.userData.nrm0) { g.attributes.normal.array.set(m.userData.nrm0); g.attributes.normal.needsUpdate = true; }
    m.userData.crumple = 0;
  });
}
