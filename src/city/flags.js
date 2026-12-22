// Flags in the wind (Dain, 2026-12-22): every flag points the way the wind blows, hangs on its pole on a still day, lifts
// and snaps in a gust or a storm. One wind for the whole map (the clock works it out, so every player sees the same one):
// its direction WDIR here, its strength GUST (trees.js, set by daynight.js from the weather).
import * as THREE from 'three';
import { WIND, GUST } from './trees.js';

export const WDIR = { value: new THREE.Vector2(1, 0) }; // where it blows to: x east, z south
export function setWind(ms) { // mostly out of the west and north-west, wandering over minutes, twitching over seconds
  const s = (ms / 1000) % 1e6, a = 0.37 + 0.55 * Math.sin(s / 197) + 0.4 * Math.sin(s / 83 + 2) + 0.12 * Math.sin(s / 6.1) + 0.07 * Math.sin(s / 2.3 + 1);
  WDIR.value.set(Math.cos(a), Math.sin(a));
}
// how far a flag lifts: 0 hangs, 1 flies straight out
const lift = () => { const k = Math.min(1, Math.max(0, (GUST.value - 0.35) / 1.25)); return k * k * (3 - 2 * k); };

// ---------- the flagpoles and feather flags of street.glb (instanced: the shader turns the cloth) ----------
// fl: how far along the cloth a corner is from its pole (0: the pole itself), and how far it bends the way the cloth was
// modelled (its folds)
const KIND = { flagpole: 0, flagpole_far: 0, featherflag: 1, featherflag_far: 1 };
export const isFlag = (name) => name in KIND;
export function flagGeometry(name, geo) {
  if (geo.attributes.aFl) return geo;
  const p = geo.attributes.position, a = new Float32Array(p.count * 2), feather = KIND[name];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (feather) { if (y > 0.35) { a[i * 2] = Math.max(0, z); a[i * 2 + 1] = 2; } } // (the whole sail swivels on its spike)
    else if (z > 0.075 && y > 4.9 && y < 6.42) { a[i * 2] = z - 0.05; a[i * 2 + 1] = 1; }
  }
  geo.setAttribute('aFl', new THREE.BufferAttribute(a, 2));
  return geo;
}
const VERT = `
#ifdef USE_INSTANCING
  if (aFl.y > 0.5) {
    vec2 wL = normalize(vec2(dot(instanceMatrix[0].xz, flW), dot(instanceMatrix[2].xz, flW)) + 1e-5), sL = vec2(-wL.y, wL.x);
    float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23, g = clamp((flG - 0.35) / 1.25, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
    float t = aFl.x, sp = 3.2 + 4.5 * g, w1 = t * 5.0 - flT * sp + ph, w2 = t * 9.0 - flT * sp * 1.6 + ph * 2.0 + position.y * 1.5;
    if (aFl.y < 1.5) {
      float dr = mix(1.28, 0.1, g) + 0.07 * sin(flT * 1.3 + ph), am = min(1.0, t * 1.6) * mix(0.05, 0.11, g);
      float off = am * (sin(w1) + 0.45 * sin(w2)) + (1.0 - g) * 0.09 * sin(t * 8.0 + position.y * 3.0) * min(1.0, t * 2.0);
      vec2 h = wL * (t * cos(dr) + 0.05) + sL * (off + position.x * 0.25);
      transformed = vec3(h.x, position.y - t * sin(dr) * 0.92, h.y);
    } else {
      float b = clamp((position.y - 0.35) / 4.0, 0.0, 1.0), off = 0.05 * (0.4 + g) * t * (sin(w1 * 0.8) + 0.4 * sin(w2)) + position.x, le = b * b * (0.1 + 0.5 * g) * (1.0 + 0.12 * sin(flT * 2.1 + ph));
      vec2 h = wL * (position.z + le) + sL * off; transformed = vec3(h.x, position.y - le * le * 0.35, h.y);
    }
  }
#endif`;
const NORM = `
#ifdef USE_INSTANCING
  if (aFl.y > 0.5) { // (its face turns with it; the fold's slope from the same wave)
    vec2 wL = normalize(vec2(dot(instanceMatrix[0].xz, flW), dot(instanceMatrix[2].xz, flW)) + 1e-5), sL = vec2(-wL.y, wL.x);
    float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23, g = clamp((flG - 0.35) / 1.25, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
    float sl = mix(0.05, 0.11, g) * 5.0 * cos(aFl.x * 5.0 - flT * (3.2 + 4.5 * g) + ph), sd = objectNormal.x < 0.0 ? 1.0 : -1.0;
    vec2 n2 = (aFl.y < 1.5 ? (sL - wL * sl) * sd : sL * -objectNormal.x + wL * objectNormal.z); objectNormal = normalize(vec3(n2.x, objectNormal.y * 0.3, n2.y));
  }
#endif`;
let mat = null;
export function flagMat(base) {
  if (mat) return mat;
  mat = base.clone(); mat.name = 'flags'; mat.userData = { ...base.userData, shared: true };
  mat.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r);
    Object.assign(sh.uniforms, { flW: WDIR, flG: GUST, flT: WIND });
    sh.vertexShader = 'attribute vec2 aFl; uniform vec2 flW; uniform float flG, flT;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + NORM).replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
  };
  mat.customProgramCacheKey = () => 'partmat-flag';
  return mat;
}

// ---------- a flag or a windsock that is its own mesh (the Arsenal, the airport, the bank) ----------
// A plane w x h, the pole at its left edge. o.pivot turns with the wind; tick(ms) once a frame while it's near.
export function clothFlag(w, h, material, { nx = 12, ny = 4 } = {}) {
  const geo = new THREE.PlaneGeometry(w, h, nx, ny); geo.translate(w / 2, 0, 0);
  const m = new THREE.Mesh(geo, material), P = geo.attributes.position, R = P.array.slice(), ph = Math.random() * 6;
  m.frustumCulled = false; m.castShadow = true;
  const pivot = new THREE.Group(); pivot.add(m);
  const tick = () => {
    const g = lift(), T = WIND.value, sp = 3 + 4.5 * g, dr = 1.28 + (0.1 - 1.28) * g + 0.07 * Math.sin(T * 1.3 + ph), c = Math.cos(dr), s = Math.sin(dr) * 0.92, am = 0.05 + 0.06 * g;
    for (let i = 0; i < P.count; i++) {
      const x = R[i * 3], y = R[i * 3 + 1], q = Math.min(1, x * 1.6);
      P.array[i * 3] = x * c; P.array[i * 3 + 1] = y - x * s;
      P.array[i * 3 + 2] = q * (am * (Math.sin(x * 3.2 - T * sp + ph) + 0.45 * Math.sin(x * 6.4 - T * sp * 1.6 + y * 1.5)) + (1 - g) * 0.1 * Math.sin(x * 5 + y * 2.4));
    }
    P.needsUpdate = true; geo.computeVertexNormals();
    pivot.rotation.y = windYaw(pivot);
  };
  tick();
  return { pivot, mesh: m, tick };
}
// the turn that points something's +x down the wind (inside a parent that may be turned itself)
const q = new THREE.Quaternion(), v = new THREE.Vector3();
export function windYaw(o) {
  v.set(WDIR.value.x, 0, WDIR.value.y);
  if (o?.parent) v.applyQuaternion(o.parent.getWorldQuaternion(q).invert());
  return Math.atan2(-v.z, v.x);
}
// a windsock: turned down the wind, drooping when it drops
export function tickSock(s, axis = 'x') { s.rotation.y = windYaw(s) - (axis === 'z' ? Math.PI / 2 : 0); return lift(); }

// a flag hung by its top edge from a pole out over the street (the bank's two): it swings with the wind across it
export function swayFlag(m) {
  const P = m.geometry.attributes.position, H = m.geometry.parameters.height, g = lift(), T = WIND.value, ph = m.parent.position.x;
  v.set(WDIR.value.x, 0, WDIR.value.y).applyQuaternion(m.getWorldQuaternion(q).invert());
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), d = H / 2 - P.getY(i);
    P.setZ(i, d * (v.z * (0.12 + 0.75 * g) + 0.09 * (0.5 + g) * Math.sin(T * (1.6 + 2.6 * g) + ph - d * 2) + 0.1 * (0.4 + g) * Math.sin(x * 3.4 - T * (2.4 + 3 * g) + ph)));
  }
  P.needsUpdate = true; m.geometry.computeVertexNormals();
}
