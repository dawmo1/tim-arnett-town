// Rain and snow (Phase 11.g), drawn by the graphics chip alone: each drop's place comes from its own seed and the clock,
// wrapped into a box that goes with the camera, so nothing is moved or uploaded a frame. Drops are thin soft streaks that
// lean with the wind; flakes are soft discs that flutter. Splashes ring the ground round you while it pours.
import * as THREE from 'three';

const BOX = 36, HIGH = 26, RAIN = 5200, SNOW = 6000, SPLASH = 260;
const U = { t: { value: 0 }, eye: { value: new THREE.Vector3() }, lean: { value: new THREE.Vector2(0.12, 0.05) }, col: { value: new THREE.Color() } };
const quads = (n) => { const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = 0; return g; };
const mat = (vs, fs, u = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
const HEAD = `attribute vec4 seed; uniform float t; uniform vec3 eye; uniform vec2 lean; varying vec2 vQ; varying float vA; const vec3 B = vec3(${BOX}.0, ${HIGH}.0, ${BOX}.0);
  vec3 wrap(vec3 p) { return mod(p - eye + B * vec3(0.5, 0.38, 0.5), B) - B * vec3(0.5, 0.38, 0.5) + eye; }`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
let rain, snow, splash, at = 0, born, scene = null;
export function initPrecip(s) {
  scene = s;
  rain = new THREE.Mesh(quads(RAIN), mat(`${HEAD} void main() {
    vec3 v = vec3(lean.x, -1.0, lean.y) * (19.0 + seed.w * 7.0), p = wrap(seed.xyz * B + v * t); vec3 up = -normalize(v), to = eye - p; float d = length(to); vec3 side = normalize(cross(up, to));
    float len = 0.75 + seed.w * 0.7, wide = max(0.013, d * 0.0014); p += up * position.y * len + side * position.x * wide;
    vQ = position.xy; vA = smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(14.0, 23.0, d)) * (0.35 + 0.65 * seed.x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
  `uniform vec3 col; varying vec2 vQ; varying float vA; void main() { float a = (1.0 - abs(vQ.x) * 2.0) * smoothstep(0.0, 0.25, vQ.y) * (1.0 - smoothstep(0.45, 1.0, vQ.y)); gl_FragColor = vec4(col, a * vA * 0.8); ${OUT} }`));
  snow = new THREE.Mesh(quads(SNOW), mat(`${HEAD} void main() {
    vec3 v = vec3(lean.x * 5.0, -(1.0 + seed.w * 0.9), lean.y * 5.0), p = seed.xyz * B + v * t; p.x += sin(t * (0.6 + seed.x) + seed.y * 40.0) * 0.45; p.z += cos(t * (0.5 + seed.z) + seed.x * 40.0) * 0.45; p = wrap(p);
    vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; mv.xy += (position.xy - vec2(0.0, 0.5)) * max(0.034 + seed.w * 0.045, d * 0.0028); vQ = position.xy - vec2(0.0, 0.5); vA = smoothstep(0.5, 1.6, d) * (1.0 - smoothstep(15.0, 22.0, d)); gl_Position = projectionMatrix * mv; }`,
  `uniform vec3 col; varying vec2 vQ; varying float vA; void main() { float a = smoothstep(0.5, 0.12, length(vQ)); gl_FragColor = vec4(col * 1.25, a * vA * 0.95); ${OUT} }`));
  // splashes: a flat ring opening on the ground, and a little crown standing on it
  const g = quads(SPLASH * 2); g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(SPLASH * 8), 4).setUsage(THREE.DynamicDrawUsage)); born = g.attributes.spot; for (let i = 3; i < born.array.length; i += 4) born.array[i] = -9;
  splash = new THREE.Mesh(g, mat(`attribute vec4 seed; attribute vec4 spot; uniform float t; uniform vec3 eye; varying vec2 vQ; varying float vA; varying float vK; void main() {
    float up = step(0.5, fract(float(gl_InstanceID) * 0.5) * 2.0), a = clamp((t - spot.w) / 0.32, 0.0, 1.0); vec3 p = spot.xyz; vK = up;
    if (up < 0.5) p += vec3(position.x, 0.0, position.y - 0.5) * (0.05 + 0.2 * a); else { vec3 s = normalize(vec3(eye.z - p.z, 0.0, p.x - eye.x)); p += s * position.x * (0.04 + 0.1 * a) + vec3(0.0, position.y * (0.05 + 0.13 * sin(a * 3.14)), 0.0); }
    vQ = vec2(position.x * 2.0, up < 0.5 ? position.y * 2.0 - 1.0 : position.y); vA = (1.0 - a) * step(0.001, a) * (1.0 - smoothstep(10.0, 20.0, distance(eye, p))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
  `uniform vec3 col; varying vec2 vQ; varying float vA; varying float vK; void main() { float r = length(vQ), a = vK < 0.5 ? smoothstep(0.55, 0.85, r) * smoothstep(1.0, 0.9, r) : (1.0 - vQ.y) * (1.0 - smoothstep(0.06, 0.3, abs(abs(vQ.x) - 0.25 - 0.55 * vQ.y))) * 0.8; gl_FragColor = vec4(col, a * vA * 0.6); ${OUT} }`));
  for (const m of [rain, snow, splash]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); }
}
// amount of rain and snow 0-1, light 0-1 (how bright the air is), ground(x, z) the height of what the rain lands on
export function updatePrecip(dt, sec, cam, k, ground) {
  U.t.value = sec % 3000; U.eye.value.copy(cam); const w = k.wind; U.lean.value.set((0.058 + 0.14 * w) * k.dir.x, (0.058 + 0.14 * w) * k.dir.y); // (down the wind: city/flags.js)
  const b = 0.16 + 0.62 * k.light; U.col.value.setRGB(b * 0.96, b, b * 1.05);
  rain.visible = k.rain > 0.05 && !k.indoors; rain.geometry.instanceCount = Math.floor(RAIN * Math.min(1, k.rain));
  snow.visible = k.snow > 0.05 && !k.indoors; snow.geometry.instanceCount = Math.floor(SNOW * Math.min(1, k.snow));
  splash.visible = rain.visible && k.rain > 0.25; if (!splash.visible) return;
  splash.geometry.instanceCount = SPLASH * 2; let n = Math.min(24, Math.ceil(dt * 700 * k.rain)); const a = born.array;
  while (n-- > 0) { const r = 1.5 + 15 * Math.sqrt(Math.random()), q = Math.random() * 6.283, x = cam.x + Math.cos(q) * r, z = cam.z + Math.sin(q) * r, y = ground(x, z) + 0.02; for (const j of [at * 8, at * 8 + 4]) { a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = U.t.value - Math.random() * 0.1; } at = (at + 1) % SPLASH; }
  born.needsUpdate = true;
}
export const precipMeshes = () => [rain, snow, splash].filter(Boolean);
