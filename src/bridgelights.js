// The river bridges at night: the I-74's two arches glow blue-white from pier to pier with a slow shimmer running along
// them, and the Centennial's five arches carry a string of warm lamps. The lamps themselves are in the models; these are
// their glow, one draw of soft points for all of it, so the bridges read from miles off and in the water (the river's
// mirror draws them too). Built from the same numbers as the models (assets/src/landmarks.py i74(), centennial()).
import * as THREE from 'three';
import { scanHooks } from './landmarks.js';

const MAX = 1200;
let pts = null, mat = null, n = 0, seen = -1;
export function initBridgeLights(scene) {
  const g = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['lamp', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * s), s)); // lamp: r, g, b, place along the arch
  g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(2600, 30, 700), 6000);
  mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, px: { value: 500 } },
    vertexShader: `attribute vec4 lamp; uniform float t, k, px; varying vec3 c;
      void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float d = -v.z;
        float s = 3.4 * px / d; gl_PointSize = clamp(s, 2.6, 46.0);
        float w = lamp.a < 0.0 ? 1.0 : 0.72 + 0.28 * sin(lamp.a * 25.0 - t * 0.9) ;
        c = lamp.rgb * w * k * min(1.0, s / 2.6 + 0.25) * exp(-d * 0.00022); }`,
    fragmentShader: `varying vec3 c; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(c * (a * 0.55 + 1.6 * pow(a, 6.0)), 1.0); }`,
  });
  pts = new THREE.Points(g, mat); pts.visible = false; pts.renderOrder = 4; scene.add(pts);
}
export const bridgeLightMesh = () => pts; // (for the shader prewarm)
const E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), O = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
function put(x, y, z, r, g, b, s) {
  if (n >= MAX) return;
  const a = pts.geometry.attributes; V.set(x, y, z).applyMatrix4(M); a.position.setXYZ(n, V.x, V.y, V.z); a.lamp.setXYZW(n, r, g, b, s); n++;
}
function build(L) {
  n = 0;
  for (const m of L) {
    M.compose(O.set(m.x, m.y, m.z), Q.setFromEuler(E.set(-(m.pitch || 0), m.h || 0, 0)), ONE);
    if (m.file === 'i74') {
      for (const c of [-18.3, 18.3]) {
        for (const sd of [-1, 1]) for (let i = 0; i <= 60; i++) { const f = i / 30 - 1, t = 1 - f * f; put(c + sd * (12 - 10.2 * t), -14 + 64 * t - 1.8, f * 121, 0.28, 0.5, 1.25, f + 1); }
        for (const sd of [-1, 1]) for (let k = -10; k <= 10; k++) put(c + sd * 11.2, 1.6, k * 10.5, 0.8, 0.88, 1, -1);
      }
    } else { // (the span is stretched to fit: 100 m in the model, forward along +z)
      const kz = (m.len || 100) / 100;
      for (const x of [-8, 8]) for (let i = 1; i < 20; i++) { const t = i / 20; put(x, 120 * t * (1 - t) + 1.9, t * 100 * kz, 1.15, 0.82, 0.45, -1); }
      for (const x of [-6.6, 6.6]) for (const s of [25, 75]) put(x, 8, s * kz, 1.1, 0.95, 0.65, -1);
    }
  }
  const g = pts.geometry; g.attributes.position.needsUpdate = g.attributes.lamp.needsUpdate = true; g.setDrawRange(0, n);
}
// night 0..1 (they come on at dusk), hPx: how tall the picture is
export function updateBridgeLights(tSec, night, hPx, fov = 60) {
  if (!pts) return;
  const k = Math.max(0, Math.min(1, (night - 0.25) / 0.45));
  pts.visible = k > 0.01; if (!pts.visible) return;
  const all = scanHooks.MODELS; if (all.length !== seen) { seen = all.length; build(all.filter((m) => m.file === 'i74' || m.file === 'centennial')); } // (the Centennial's spans are placed once its roads are in)
  mat.uniforms.t.value = tSec % 6283; mat.uniforms.k.value = k; mat.uniforms.px.value = hPx * 0.5 / Math.tan(fov * Math.PI / 360);
}
