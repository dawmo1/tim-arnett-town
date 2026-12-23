// The scene pass for High and Ultra: draws the scene into its own target (edge smoothing on Ultra: 4 samples a pixel),
// works out ambient occlusion from the depth it left (soft dark where things meet: a chair leg on the floor, a corner, a
// car over the road), and hands the shaded picture on to the bloom. No extra draw of the scene: only the depth is read.
// Low and Medium keep the plain RenderPass (hub/graphics.js).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// A pixel that came out as no number at all (a normal of no length, a power of something below nothing at a triangle's
// edge): read by its bits, since a graphics chip may turn it into a real number in min() and may drop a `c != c` test (on
// Apple's it became full white, and the bloom blew it up into a flashing square). It takes the picture round it instead.
export const CLEAN = `bool bad(vec3 c) { return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
  vec4 clean(sampler2D t, vec2 uv) { vec4 c = texture2D(t, uv); if (!bad(c.rgb)) return vec4(clamp(c.rgb, 0.0, 40.0), c.a);
    vec2 px = 1.5 / vec2(textureSize(t, 0)); vec3 s = vec3(0.0); float n = 0.0;
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec3 q = texture2D(t, uv + vec2(cos(a), sin(a)) * px * (i > 3 ? 2.0 : 1.0)).rgb; if (!bad(q)) { s += clamp(q, 0.0, 4.0); n += 1.0; } }
    return vec4(s / max(n, 1.0), 1.0); }
`;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform highp sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
  float eyeZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }`;
const AO_FS = `precision highp float; varying vec2 vUv; uniform vec2 uPx; ${DEPTH}
  vec3 P(vec2 uv) { float z = eyeZ(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
  void main() {
    vec3 p = P(vUv); float z = -p.z; if (z > 90.0) { gl_FragColor = vec4(1.0); return; }
    vec3 r = P(vUv + vec2(uPx.x, 0.0)) - p, l = p - P(vUv - vec2(uPx.x, 0.0)), u = P(vUv + vec2(0.0, uPx.y)) - p, d = p - P(vUv - vec2(0.0, uPx.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)); // (the nearer neighbour each way: no false normals at edges)
    float rad = 0.55 + 0.012 * z, sc = min(rad / (z * uTan.y * 2.0), 0.22); // (metres, and that on the screen)
    float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, occ = 0.0;
    for (int i = 0; i < TAPS; i++) {
      float t = (float(i) + 0.5) / float(TAPS), a = a0 + float(i) * 2.3999632;
      vec3 v = P(vUv + vec2(cos(a) * uPx.x / uPx.y, sin(a)) * sc * t) - p; float q = dot(v, v);
      occ += max(0.0, dot(v, n) - 0.012 - 0.0022 * z) / (q + 0.015) * max(0.0, 1.0 - q / (rad * rad)) * rad;
    }
    gl_FragColor = vec4(mix(clamp(1.0 - occ * 2.1 / float(TAPS), 0.0, 1.0), 1.0, smoothstep(45.0, 90.0, z)));
  }`;
const MIX_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tCol, tAo; uniform vec2 uPx; uniform float uAo; ${DEPTH} ${CLEAN}
  void main() {
    vec4 c = clean(tCol, vUv);
    if (uAo > 0.0) {
      float z = eyeZ(vUv), s = 0.0, w = 0.0;
      if (z < 90.0) {
        for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = vUv + (vec2(float(x), float(y)) - 1.5) * uPx; float k = 1.0 / (0.02 + abs(eyeZ(q) - z) / z * 12.0); s += texture2D(tAo, q).r * k; w += k; }
        float a = s / w, lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        c.rgb *= mix(1.0, a, uAo * (1.0 - smoothstep(0.9, 2.2, lum))); // (lamps and lit signs stay as bright as they are)
      }
    }
    gl_FragColor = c;
  }`;

export class ScenePass extends Pass {
  constructor(scene, camera) {
    super(); this.scene = scene; this.camera = camera; this.enabled = false; this.w = this.h = 2; this.samples = 0; this.ao = false;
    const nf = { value: new THREE.Vector2() }, tan = { value: new THREE.Vector2() }, tDepth = { value: null };
    const mat = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, defines, uniforms: { tDepth, uNF: nf, uTan: tan, uPx: { value: new THREE.Vector2() }, ...uniforms }, depthTest: false, depthWrite: false });
    this.aoM = mat(AO_FS, {}, { TAPS: 9 }); this.mixM = mat(MIX_FS, { tCol: { value: null }, tAo: { value: null }, uAo: { value: 0.85 } });
    this.quad = new FullScreenQuad(this.aoM);
  }
  // samples: 0 or 4 (edge smoothing); ao: contact shadows, taps a pixel. Its targets exist only while it's on.
  set(on, { samples = 0, taps = 9 } = {}) {
    if (this.enabled === on && this.samples === samples && this.aoM.defines.TAPS === taps) return;
    this.enabled = on; this.samples = samples; if (this.aoM.defines.TAPS !== taps) { this.aoM.defines.TAPS = taps; this.aoM.needsUpdate = true; }
    this.drop();
  }
  drop() { if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.aoRt.dispose(); this.rt = this.aoRt = null; } }
  setSize(w, h) { this.w = Math.max(2, Math.floor(w)); this.h = Math.max(2, Math.floor(h)); this.drop(); }
  render(renderer, writeBuffer) {
    const { w, h, camera } = this;
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
      this.aoRt = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false });
    }
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, camera);
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; // (full-screen quads: no shadow maps again)
    const U = this.aoM.uniforms, t = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
    U.tDepth.value = this.rt.depthTexture; U.uNF.value.set(camera.near, camera.far); U.uTan.value.set(t * camera.aspect, t);
    U.uPx.value.set(2 / w, 2 / h); this.mixM.uniforms.uPx.value.set(2 / w, 2 / h); this.mixM.uniforms.tCol.value = this.rt.texture; this.mixM.uniforms.tAo.value = this.aoRt.texture;
    renderer.setRenderTarget(this.aoRt); this.quad.material = this.aoM; this.quad.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.material = this.mixM; this.quad.render(renderer);
    renderer.shadowMap.autoUpdate = auto;
  }
}
