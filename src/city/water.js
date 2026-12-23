// The Mississippi (Phase 11.g): brown-green river water that goes clear and sandy at the banks, foam where it laps the
// shore, whitecaps when it blows, rings when it rains, the sun's glitter, and the far bank standing on its own
// reflection. A 1 km height map of the bed round the player (4 m cells, filled a few rows a frame) gives the depth.
// High and Ultra also draw the still city mirrored into a small picture; Medium reflects the sky only.
import * as THREE from 'three';
import { terrainHeight, WATER_Y } from './data.js';
import { WX } from './mats.js';
import { STATIC_LAYER } from '../shadowcache.js';
import { rng } from '../util.js';

const N = 256, STEP = 4, SPAN = N * STEP;
const bed = new THREE.DataTexture(new Uint16Array(N * N).fill(THREE.DataUtils.toHalfFloat(-6)), N, N, THREE.RedFormat, THREE.HalfFloatType); bed.minFilter = bed.magFilter = THREE.LinearFilter; bed.needsUpdate = true;
const U = { bed: { value: bed }, at: { value: new THREE.Vector3(1e6, 1e6, 0) }, refl: { value: null }, rm: { value: new THREE.Matrix4() }, ron: { value: 0 }, blow: { value: 0 } };
const next = new Uint16Array(N * N), want = { x: 1e9, z: 1e9 }; let row = -1, stale = 0, near = false, nearN = 0, high = false, every = 2;
export const bedChanged = () => { stale = 1.5; }; // (a map tile came in: look again once they stop coming)
export function updateWater(px, pz, dt, wind) {
  U.blow.value += (wind - U.blow.value) * Math.min(1, dt * 0.5);
  if (stale > 0) { stale -= dt; if (stale <= 0) want.x = 1e9; }
  if (row < 0) { if (Math.abs(px - want.x) < 160 && Math.abs(pz - want.z) < 160) return; want.x = Math.round(px / 32) * 32; want.z = Math.round(pz / 32) * 32; row = 0; nearN = 0; }
  for (let k = 0; k < 14 && row < N; k++, row++) for (let i = 0; i < N; i++) { const h = terrainHeight(want.x + (i + 0.5) * STEP - SPAN / 2, want.z + (row + 0.5) * STEP - SPAN / 2); if (h < WATER_Y - 0.1) nearN++; next[row * N + i] = THREE.DataUtils.toHalfFloat(h); }
  if (row >= N) { row = -1; bed.image.data.set(next); bed.needsUpdate = true; U.at.value.set(want.x - SPAN / 2, want.z - SPAN / 2, 1 / SPAN); near = nearN > 40; }
}
function waves() { // tileable: height sums of whole-number waves, straight to a normal map (alpha: a lumpy pattern for foam)
  const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), f = new Float32Array(n * n), r = rng(321), W = [], F = [];
  for (let k = 0; k < 22; k++) { const a = r() * 6.283, q = 1 + Math.floor(r() * (k < 6 ? 4 : 17)), x = Math.round(Math.cos(a) * q), y = Math.round(Math.sin(a) * q); W.push([x, y, r() * 6.28, 1 / (1 + 0.55 * Math.hypot(x, y))]); }
  for (let k = 0; k < 30; k++) F.push([Math.round((r() - 0.5) * 34), Math.round((r() - 0.5) * 34), r() * 6.28]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, q = 0; for (const [a, b, p, m] of W) { const t = ((a * x + b * y) / n) * 6.28319 + p; s += (1 - Math.abs(Math.sin(t * 0.5 + p) * Math.cos(t * 0.5 + p) * 2)) * m * 0.6 + Math.sin(t) * m; } for (const [a, b, p] of F) q += Math.sin(((a * x + b * y) / n) * 6.28319 + p); h[y * n + x] = s; f[y * n + x] = 1 - Math.min(1, Math.abs(q) / 3.2); }
  const H = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * 2.4, dy = (H(x, y - 1) - H(x, y + 1)) * 2.4, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = f[y * n + x] * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function waterMaterial(quality) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0, transparent: true, opacity: 1, envMapIntensity: 1.0 });
  m.normalMap = waves();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { wTime: WX.time, wWet: WX.wet, wBed: U.bed, wAt: U.at, wRefl: U.refl, wRM: U.rm, wRon: U.ron, wBlow: U.blow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterP; varying vec4 vRefC; uniform mat4 wRM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 wp = modelMatrix * vec4(position, 1.0); vWaterP = wp.xyz; vRefC = wRM * wp; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWaterP; varying vec4 vRefC; uniform float wTime, wWet, wRon, wBlow; uniform sampler2D wBed, wRefl; uniform vec3 wAt; vec3 wN; float wDist, wFoam;`)
      .replace('#include <color_fragment>', `
        wDist = length(vViewPosition); vec2 wp = vWaterP.xz, bu = (wp - wAt.xy) * wAt.z; vec2 be = step(abs(bu - 0.5), vec2(0.495));
        float dep = mix(6.0, vWaterP.y - texture2D(wBed, bu).r, be.x * be.y);
        vec4 fa = texture2D(normalMap, wp * 0.11 + vec2(wTime * 0.012, -wTime * 0.009)), fb = texture2D(normalMap, wp * 0.047 - vec2(wTime * 0.007, wTime * 0.01));
        float lace = fa.a * fb.a, big = texture2D(normalMap, wp * 0.0043 + vec2(wTime * 0.0012, 0.0)).a;
        // the lap of the water: a line of foam at the very edge and a second one coming in behind it
        float lap = 0.5 + 0.5 * sin(wTime * 0.9 + (fb.r + big) * 9.0), edge = 1.0 - smoothstep(0.05, 0.28 + 0.22 * lap, dep), inn = smoothstep(0.55, 0.95, sin(dep * 7.0 + wTime * 0.8 + fb.r * 7.0)) * (1.0 - smoothstep(0.35, 1.3, dep));
        wFoam = clamp(edge * (0.35 + 0.9 * lace) + inn * smoothstep(0.3, 0.7, lace) * 0.7, 0.0, 1.0);
        { vec2 cw = wp * vec2(0.07, 0.13) + vec2(wTime * 0.03, wTime * 0.012); float cap = texture2D(normalMap, cw).a * texture2D(normalMap, wp * 0.021 - vec2(wTime * 0.008)).a; // (short crests breaking across the wind)
          wFoam = max(wFoam, smoothstep(0.25, 1.1, wBlow) * smoothstep(0.8, 0.95, cap) * (0.35 + 0.65 * fa.a) * smoothstep(0.3, 0.7, big)); } wFoam *= 1.0 - smoothstep(120.0, 420.0, wDist);
        float dk = smoothstep(0.0, 2.6, dep); vec3 wc = mix(vec3(0.19, 0.165, 0.095), vec3(0.05, 0.075, 0.056), dk) * (0.85 + 0.3 * big);
        diffuseColor.rgb = diffuse * mix(wc, vec3(0.72, 0.74, 0.72), wFoam); diffuseColor.a = max(mix(0.25, 0.97, smoothstep(0.0, 1.5, dep)), max(wFoam, smoothstep(150.0, 600.0, wDist) * 0.97));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.2, smoothstep(60.0, 900.0, wDist)), 0.55, wFoam);')
      .replace('#include <normal_fragment_maps>', `{
          vec2 q = vWaterP.xz; float tm = wTime, nr = 1.0 - smoothstep(12.0, 70.0, wDist);
          vec2 s = (texture2D(normalMap, q * 0.0123 + vec2(tm * 0.0045, tm * 0.002)).xy - 0.5) * 0.9 + (texture2D(normalMap, q * 0.037 + vec2(tm * 0.012, tm * 0.005)).xy - 0.5) + (texture2D(normalMap, q * vec2(-0.083, 0.071) + vec2(-tm * 0.009, tm * 0.017)).xy - 0.5) * 0.8
            + (texture2D(normalMap, q.yx * 0.29 + vec2(tm * 0.05, -tm * 0.035)).xy - 0.5) * nr * (0.55 + wBlow * 0.5);
          if (wWet > 0.05) { vec2 c = floor(q * 1.6), f = fract(q * 1.6) - 0.5; float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5), ag = fract(tm * 1.3 + h), rr = length(f - (vec2(h, fract(h * 7.7)) - 0.5) * 0.4); s += normalize(f + 0.001) * sin((rr - ag * 0.45) * 42.0) * smoothstep(0.1, 0.0, abs(rr - ag * 0.45)) * (1.0 - ag) * nr * wWet * 0.9; }
          s *= (0.17 + 0.09 * wBlow) * (1.0 - 0.8 * smoothstep(40.0, 500.0, wDist)); wN = normalize(vec3(s.x, 1.0, s.y)); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
        }`)
      // (a steep ripple mirrored the sky picture's green ground, below the horizon: specks of green all over the river)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(reflectVec = inverseTransformDirection\( ?reflectVec, viewMatrix ?\);)/, '$1 reflectVec.y = abs(reflectVec.y) + 0.03;'))
      .replace('#include <opaque_fragment>', `if (wRon > 0.0) {
          vec3 vd = normalize(vViewPosition); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(vd, normal), 0.0), 5.0);
          vec4 rc = texture2D(wRefl, vRefC.xy / vRefC.w + wN.xz * vec2(0.09, 0.16)); outgoingLight = mix(outgoingLight, rc.rgb, rc.a * clamp(fr * 1.15, 0.0, 0.85) * wRon * (1.0 - wFoam));
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'river4'; return m;
}

// ---------- the mirror ----------
let rt = null, cam = null, tick = 0; const M4 = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), dir = new THREE.Vector3(), tgt = new THREE.Vector3(), up = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4();
export function setWaterQuality(k) { high = k === 'high' || k === 'ultra'; every = k === 'ultra' ? 1 : 2; if (!high) U.ron.value = 0; }
export const isMirror = (c) => c === cam;
export function drawMirror(renderer, scene, camera, water) {
  if (!high) return;
  camera.updateMatrixWorld(); pos.setFromMatrixPosition(camera.matrixWorld);
  if (!near || !water?.visible || pos.y < WATER_Y + 0.2 || pos.y > 160) { U.ron.value = 0; return; }
  if (++tick % every && U.ron.value > 0) return; // (High: every other frame; the ripples hide it)
  if (!rt) { rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, samples: 0 }); cam = new THREE.PerspectiveCamera(); cam.layers.set(STATIC_LAYER); U.refl.value = rt.texture; }
  camera.getWorldDirection(dir); up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(q)); tgt.copy(pos).add(dir);
  cam.position.set(pos.x, 2 * WATER_Y - pos.y, pos.z); cam.up.set(up.x, -up.y, up.z); cam.lookAt(tgt.x, 2 * WATER_Y - tgt.y, tgt.z); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = Math.min(camera.far, 1600); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  U.rm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  // (cut off what's under the water: the near plane is tilted onto the surface, Lengyel's trick)
  plane.setFromNormalAndCoplanarPoint(tgt.set(0, 1, 0), pos.set(0, WATER_Y - 0.05, 0)).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix, e = P.elements;
  qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam.projectionMatrixInverse.copy(P).invert();
  const old = renderer.getRenderTarget(), bg = scene.background, sh = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate, wv = water.visible, ca = renderer.getClearAlpha(), au = scene.matrixWorldAutoUpdate;
  scene.background = null; renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; water.visible = false; scene.matrixWorldAutoUpdate = false; renderer.setClearAlpha(0);
  try { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); U.ron.value = 1; } finally { renderer.setRenderTarget(old); renderer.setClearAlpha(ca); scene.background = bg; renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = nu; water.visible = wv; scene.matrixWorldAutoUpdate = au; }
}
