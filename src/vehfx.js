// Vehicle effects (2026-12-08 overhaul): skid marks that follow the tyres and fade away, tyre smoke off burnouts and
// drifts, dust off grass, dirt and sand, spray off wet roads, exhaust puffs, a boat's bow spray and wake.
// Two draw calls for all of it: one ribbon mesh for every skid mark (a ring buffer of quads, each with its birth
// time; the shader fades them), one instanced billboard mesh for every puff (soft round sprites, CPU-moved).
// Quality setting: low keeps fewer marks and spawns fewer, shorter-lived puffs.
// vehicleFx(v, dt, near) runs per drawn vehicle (yours, other players', police and freed traffic: whatever its
// state says: v.slip, v.spin, v.surf, v.burnout, plus the network's v.netSlide for other players' cars).
import * as THREE from 'three';
import { WATER_Y, classAt, C } from './world.js';
import { spec } from './handling.js';
import { sky } from './daynight.js';

let scene = null, quality = 'medium', t0 = performance.now();
const now = () => (performance.now() - t0) / 1000;
const Q = { low: { marks: 700, puffs: 160, rate: 0.45, life: 0.7 }, medium: { marks: 1400, puffs: 340, rate: 0.75, life: 0.9 }, high: { marks: 2200, puffs: 520, rate: 1, life: 1 } };

// ---------- skid marks ----------
const MARK_FADE = [25, 55]; // fully dark for 25 s, gone by 55 s
const SK = { mesh: null, n: 2200, i: 0, last: new Map(), dirty: false, pos: null, born: null, k: null };
function initMarks() {
  const n = SK.n, g = new THREE.BufferGeometry();
  SK.pos = new Float32Array(n * 4 * 3); SK.born = new Float32Array(n * 4).fill(-1e6); SK.k = new Float32Array(n * 4);
  const idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) { const b = i * 4; idx.set([b, b + 2, b + 1, b + 2, b + 3, b + 1], i * 6); } // (wound to face up: the other way round they were culled and never showed)
  g.setAttribute('position', new THREE.BufferAttribute(SK.pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('born', new THREE.BufferAttribute(SK.born, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('kk', new THREE.BufferAttribute(SK.k, 1).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uFade: { value: new THREE.Vector2(MARK_FADE[0], MARK_FADE[1]) } }]),
    vertexShader: `attribute float born; attribute float kk; uniform float uTime; uniform vec2 uFade; varying float vA;
      #include <common>
      #include <fog_pars_vertex>
      void main() { float age = uTime - born; vA = kk * (1.0 - smoothstep(uFade.x, uFade.y, age));
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying float vA;
      #include <common>
      #include <fog_pars_fragment>
      void main() { if (vA < 0.01) discard; gl_FragColor = vec4(0.07, 0.07, 0.075, vA * 0.5);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  SK.mesh = new THREE.Mesh(g, m); SK.mesh.frustumCulled = false; SK.mesh.renderOrder = 1; SK.mesh.name = 'skidmarks';
  scene.add(SK.mesh);
}
// One tyre's mark from where it last was to (x, y, z), w wide, k dark (0..1). key: one per tyre track.
export function skidMark(key, x, y, z, w = 0.24, k = 1) {
  if (!SK.mesh) return;
  const t = now(), L = SK.last.get(key);
  if (!L || t - L.t > 0.15 || Math.hypot(x - L.x, z - L.z) > 4) { SK.last.set(key, { x, y, z, t, k }); return; }
  const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
  if (d < 0.3) return;
  const cap = Q[quality].marks, i = SK.i % cap, b = i * 4, nx = (-dz / d) * w * 0.5, nz = (dx / d) * w * 0.5;
  const P = SK.pos, y0 = L.y + 0.035, y1 = y + 0.035;
  P.set([L.x + nx, y0, L.z + nz, L.x - nx, y0, L.z - nz, x + nx, y1, z + nz, x - nx, y1, z - nz], b * 3);
  SK.born.fill(t, b, b + 4);
  SK.k[b] = SK.k[b + 1] = L.k; SK.k[b + 2] = SK.k[b + 3] = k;
  SK.i = (SK.i + 1) % cap; SK.dirty = true;
  L.x = x; L.y = y; L.z = z; L.t = t; L.k = k;
}
export function clearMarks() { if (!SK.mesh) return; SK.born.fill(-1e6); SK.dirty = true; SK.last.clear(); }

// ---------- puffs: smoke, dust, spray, exhaust ----------
const PF = { mesh: null, n: 520, list: [], free: [], alpha: null, col: null, m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3() };
const KIND = {
  //        colour             alpha life grow  rise drag  gravity
  smoke:   [[0.84, 0.84, 0.86], 0.32, 1.6, 0.8, 0.35, 1.6, 0],
  burn:    [[0.88, 0.88, 0.9], 0.55, 2.2, 1.1, 0.3, 1.6, 0],
  dust:    [[0.6, 0.54, 0.43], 0.26, 1.2, 0.7, 0.2, 2.2, 0],
  sand:    [[0.78, 0.7, 0.54], 0.28, 1.1, 0.65, 0.15, 2.2, 0],
  spray:   [[0.82, 0.86, 0.9], 0.18, 0.6, 1.0, 0.1, 2.5, 0],
  exhaust: [[0.55, 0.56, 0.58], 0.14, 0.7, 0.7, 0.3, 1.5, 0],
  dark:    [[0.3, 0.3, 0.31], 0.25, 0.9, 0.8, 0.35, 1.5, 0],
  water:   [[0.93, 0.96, 1.0], 0.65, 0.9, 0.8, 0, 0.6, 9],
  foam:    [[0.95, 0.97, 1.0], 0.5, 4.0, 0.35, 0, 3, 0],
  // a damaged engine: steam first, then grey, then thick black smoke (2026-12-10)
  steam:   [[0.92, 0.93, 0.95], 0.22, 1.3, 1.1, 1.1, 1.2, 0],
  grey:    [[0.5, 0.5, 0.52], 0.34, 2.2, 1.0, 0.9, 1.0, 0],
  black:   [[0.13, 0.13, 0.14], 0.5, 2.8, 1.1, 1.2, 0.9, 0],
  // flames (self-lit: not dimmed at night): a pipe's backfire, a burning engine
  flame:   [[1.0, 0.55, 0.16], 0.85, 0.12, 2.2, 0.4, 6, 0, 1],
  fire:    [[1.0, 0.45, 0.1], 0.6, 0.45, 0.6, 1.6, 1.5, 0, 1],
};
function initPuffs() {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 } }]),
    vertexShader: `attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec2 vUv; varying vec3 vCol;
      #include <common>
      #include <fog_pars_vertex>
      void main() { vA = aAlpha; vUv = uv; vCol = aCol;
        vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(instanceMatrix[0].xyz);
        vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += position.xy * s; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uLight; varying float vA; varying vec2 vUv; varying vec3 vCol;
      #include <common>
      #include <fog_pars_fragment>
      void main() { vec2 d = vUv - 0.5; float r = dot(d, d) * 4.0; float a = vA * (1.0 - r) * (1.0 - r); if (a < 0.01) discard;
        gl_FragColor = vec4(vCol * uLight * (0.85 + 0.3 * (0.5 - d.y)), a);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, PF.n);
  PF.alpha = new THREE.InstancedBufferAttribute(new Float32Array(PF.n), 1).setUsage(THREE.DynamicDrawUsage);
  PF.col = new THREE.InstancedBufferAttribute(new Float32Array(PF.n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlpha', PF.alpha); geo.setAttribute('aCol', PF.col);
  mesh.count = 1; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'vehpuffs';
  PF.mesh = mesh; scene.add(mesh);
}
// one puff of `kind` at (x, y, z) moving (vx, vy, vz), starting `size` m across
export function puff(kind, x, y, z, vx = 0, vy = 0, vz = 0, size = 0.6, col = null) {
  if (!PF.mesh) return;
  const Qq = Q[quality];
  if (PF.list.length >= Qq.puffs) return;
  const K = KIND[kind] || KIND.smoke;
  PF.list.push({ K, x, y, z, vx, vy: vy + K[4], vz, s: size, life: K[2] * Qq.life * (0.8 + Math.random() * 0.4), age: 0, col });
}
const wind = { x: 0.4, z: 0.25 };
// a tyre smoke mod (v.mods.smoke, a colour): cached per car as an [r, g, b] array
function smokeCol(v) {
  const c = v.mods?.smoke;
  if (c === null || c === undefined) return null;
  if (v._smk?.[0] !== c) v._smk = [c, [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]];
  return v._smk[1];
}
function stepPuffs(dt) {
  const L = PF.list, M = PF.mesh, light = 0.3 + 0.7 * (1 - sky.night * 0.85) * (1 - 0.25 * (sky.cloud || 0));
  let n = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i];
    p.age += dt;
    if (p.age >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
    const K = p.K, dr = Math.exp(-K[5] * dt);
    p.vx = (p.vx - wind.x) * dr + wind.x; p.vz = (p.vz - wind.z) * dr + wind.z; p.vy = p.vy * dr - K[6] * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += K[3] * dt * (1 - p.age / p.life * 0.5);
  }
  for (const p of L) {
    if (n >= PF.n) break;
    const k = p.age / p.life, K = p.K, a = K[1] * Math.min(1, p.age * 8) * (1 - k) * (1 - k * 0.4);
    PF.s.setScalar(p.s); PF.p.set(p.x, p.y, p.z); PF.m.compose(PF.p, PF.q, PF.s);
    M.setMatrixAt(n, PF.m); PF.alpha.array[n] = a; PF.col.array.set(p.col || K[0], n * 3);
    if (K[7]) { const c = n * 3, f = 1 / light; PF.col.array[c] *= f; PF.col.array[c + 1] *= f; PF.col.array[c + 2] *= f; } // (self-lit)
    n++;
  }
  if (!n) { PF.alpha.array[0] = 0; n = 1; } // (always one, invisible: the shader is compiled at load, not at the first burnout)
  M.count = n;
  if (n) { M.instanceMatrix.needsUpdate = true; PF.alpha.needsUpdate = true; PF.col.needsUpdate = true; }
  M.material.uniforms.uLight.value = light;
}

export function initVehFx(s) { scene = s; initMarks(); initPuffs(); }
export function setVehFxQuality(q) { if (Q[q]) quality = q; }
export function updateVehFx(dt) {
  if (!SK.mesh) return;
  SK.mesh.material.uniforms.uTime.value = now();
  if (SK.dirty) { const g = SK.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.born.needsUpdate = true; g.attributes.kk.needsUpdate = true; SK.dirty = false; }
  stepPuffs(Math.min(dt, 0.1));
}
export const vehFxMaterials = () => [SK.mesh?.material, PF.mesh?.material].filter(Boolean);
export const vehFxStats = () => ({ marks: SK.i, puffs: PF.list.length, quality });

// ---------- what one vehicle throws off this frame ----------
// v: the vehicle. Its state (from handling.js on the driver's computer, or the network bits on everyone else's):
//   its velocity against its heading (the sideways slide), spin (launch wheelspin 0..1), burnout, surf (1 road,
//   2 grass / dirt, 3 sand), netSlide (another player's car is sliding / spinning its wheels).
const rnd = Math.random;
// who: 1 = simulated here (its own state), 2 = another player's (the network's bits), 0 = parked / traffic (nothing).
export function vehicleFx(v, dt, who = 1) {
  const T = v.T; if (!T || !who || v.exploded || T.heli || T.plane || v.sinkT > 0) return;
  const R = Q[quality].rate, sp = Math.hypot(v.vx || 0, v.vz || 0);
  const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = Math.cos(v.h), rz = -Math.sin(v.h); // forward, left
  if (T.boat) { boatFx(v, dt, sp, fx, fz, rx, rz, R); return; }
  if (v.air > 0 || v.upset) return;
  // (2026-12-08, Dain: "the particle effects are weird"): nothing in normal driving. Rubber and smoke only in a real
  // slide (handbrake, or sideways well past what a turn does), a burnout or a wheel-spinning launch; dust only off the
  // road at speed; spray only on a wet road at speed. Small, short-lived, and from the rear wheels.
  const remote = who === 2, sideways = Math.abs((v.vx || 0) * rx + (v.vz || 0) * rz); // sliding sideways, m/s
  const slide = remote ? (v.netSlide && sp > 5 ? 0.8 : 0) : Math.max(0, Math.min(1, (sideways - 3) / 5)) * (sp > 5 ? 1 : 0);
  const spin = remote ? (v.netSlide && sp < 4 ? 0.8 : 0) : v.burnout ? 1 : (v.spin || 0) > 0.45 && sp < 12 ? v.spin : 0; // wheelspin pulling away
  let surf = v.surf || 1; const y = v.y || 0;
  if (remote) { const c = sp > 6 ? classAt(v.x, v.z) : -1; surf = c === C.sand ? 3 : c === C.lawn || c === C.park || c === C.wood || c === C.cemetery || c === C.pitch ? 2 : 1; }
  const half = T.len / 2 - (T.bike ? 0.35 : T.bus ? 2 : T.truck || T.cabbed ? 1 : 0.85), side = T.bike ? 0 : T.wid / 2 - 0.22;
  const wheels = T.bike ? [[-half, 0]] : [[-half, side], [-half, -side], [half, side], [half, -side]];
  const drive = T.bike ? 'rwd' : spec(T).drive;
  const dusty = surf > 1 && sp > 7, wet = surf === 1 && sky.wet > 0.4 && sp > 12;
  if (slide <= 0 && spin <= 0 && !dusty && !wet) return;
  for (let i = 0; i < wheels.length; i++) {
    const [lz, lx] = wheels[i], front = lz > 0, wx = v.x + fx * lz + rx * lx, wz = v.z + fz * lz + rz * lx;
    const driven = front ? drive !== 'rwd' : drive !== 'fwd';
    // rubber on the road: a slide marks the rears (all four once it's well sideways), wheelspin the driven wheels
    let k = 0;
    if (surf === 1) {
      if (slide > 0 && (!front || slide > 0.85)) k = 0.35 + 0.5 * slide;
      if (spin > 0 && driven) k = Math.max(k, 0.3 + 0.5 * spin);
    }
    if (k > 0) skidMark((v.id || 'v') + ':' + i, wx, y, wz, T.bike ? 0.16 : T.bus || T.truck || T.cabbed ? 0.3 : 0.22, k);
    // tyre smoke: a thin trail off the rears in a slide, more off the driven wheels in a burnout (light grey, small,
    // gone in a second or two)
    const smoke = surf === 1 ? Math.max(front ? 0 : slide * 0.7, driven ? (v.burnout ? 1 : spin * 0.6) : 0) : 0;
    if (smoke > 0.1 && rnd() < dt * (v.burnout ? 18 : 12) * smoke * R) puff(v.burnout ? 'burn' : 'smoke', wx + (rnd() - 0.5) * 0.3, y + 0.2, wz + (rnd() - 0.5) * 0.3, (v.vx || 0) * 0.3 + (rnd() - 0.5) * 0.6, 0.1, (v.vz || 0) * 0.3 + (rnd() - 0.5) * 0.6, v.burnout ? 0.55 + rnd() * 0.35 : 0.35 + smoke * 0.3, smokeCol(v));
    if (front) continue;
    // dust off the dirt at speed (more in a slide); spray off a wet road
    if (dusty && rnd() < dt * (sp * 0.25 + slide * 6) * R) puff(surf === 3 ? 'sand' : 'dust', wx - fx * 0.3, y + 0.15, wz - fz * 0.3, (v.vx || 0) * 0.2 + (rnd() - 0.5), 0.35 + rnd() * 0.3, (v.vz || 0) * 0.2 + (rnd() - 0.5), 0.35 + Math.min(0.35, sp / 60));
    else if (wet && rnd() < dt * sp * 0.15 * sky.wet * R) puff('spray', wx - fx * 0.3, y + 0.12, wz - fz * 0.3, (v.vx || 0) * 0.5 + (rnd() - 0.5), 0.5, (v.vz || 0) * 0.5 + (rnd() - 0.5), 0.3);
  }
}
function boatFx(v, dt, sp, fx, fz, rx, rz, R) {
  const T = v.T, wy = WATER_Y + 0.05;
  if (sp < 1.5) return;
  const plane = Math.min(1, sp / 14);
  // bow spray: thrown up and out to both sides, falling back
  if (rnd() < dt * (6 + sp * 1.6) * R) {
    const s = rnd() < 0.5 ? 1 : -1, bz = T.len * (0.15 + 0.2 * (1 - plane)), out = 2 + sp * 0.18;
    puff('water', v.x + fx * bz + rx * s * T.wid * 0.45, wy + 0.25, v.z + fz * bz + rz * s * T.wid * 0.45, (v.vx || 0) * 0.5 + rx * s * out, 1.2 + sp * 0.12 + rnd() * 1.5, (v.vz || 0) * 0.5 + rz * s * out, 0.35 + plane * 0.4);
  }
  // the wake: foam left on the water behind the stern, spreading out
  if (rnd() < dt * (5 + sp) * R) {
    const bx = v.x - fx * T.len * 0.5, bz = v.z - fz * T.len * 0.5, s = (rnd() - 0.5) * T.wid;
    puff('foam', bx + rx * s, wy, bz + rz * s, rx * Math.sign(s) * 0.8, 0, rz * Math.sign(s) * 0.8, 0.8 + plane * 0.8);
  }
  // slapping down off a wave: a sheet of spray out both sides
  if (v.slam > 0.15) {
    const n = Math.round((4 + v.slam * 10) * R);
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, o = 2 + rnd() * 3; puff('water', v.x + rx * s * T.wid * 0.5, wy + 0.2, v.z + rz * s * T.wid * 0.5, (v.vx || 0) * 0.4 + rx * s * o, 1.5 + rnd() * 2.5 * v.slam, (v.vz || 0) * 0.4 + rz * s * o, 0.5 + rnd() * 0.4); }
    v.slam = 0;
  }
  // carving a turn: a curtain thrown off the outside
  if ((v.slip || 0) > 2.5 && rnd() < dt * v.slip * 4 * R) {
    const s = Math.sign((v.vx || 0) * rx + (v.vz || 0) * rz) || 1;
    puff('water', v.x + rx * s * T.wid * 0.5, wy + 0.2, v.z + rz * s * T.wid * 0.5, rx * s * (1.5 + v.slip * 0.4), 1 + rnd() * 1.5, rz * s * (1.5 + v.slip * 0.4), 0.45);
  }
  // the prop's rooster tail when it's flying
  if (plane > 0.6 && rnd() < dt * 14 * R) puff('water', v.x - fx * T.len * 0.52, wy + 0.3, v.z - fz * T.len * 0.52, -fx * 2 + (rnd() - 0.5), 2.5 + rnd() * 2, -fz * 2 + (rnd() - 0.5), 0.45);
}
// the tailpipe tips in the world: the model's exh_N empties (carmodel.js parts.exhaust), else a guess at the back
const PIPES = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], guess = [[0, 0, 0]];
export function pipes(v) {
  const T = v.T, E = v.mesh?.userData?.parts?.exhaust, s = Math.sin(v.h), c = Math.cos(v.h), y = v.y || 0;
  const src = E && E.length ? E : (guess[0] = [-(T.bike ? 0.18 : T.wid * 0.3), T.truck || T.cabbed ? 3.2 : 0.32, -(T.len / 2 + 0.1)], guess);
  const n = Math.min(4, src.length), out = PIPES.slice(0, n);
  for (let i = 0; i < n; i++) { const e = src[i]; out[i][0] = v.x + e[0] * c + e[2] * s; out[i][1] = y + e[1]; out[i][2] = v.z - e[0] * s + e[2] * c; }
  return out;
}
// a puff of exhaust at a vehicle's tailpipe(s) (dark = flooring it / a diesel)
export function exhaustPuff(v, dark = false) {
  const T = v.T, fx = Math.sin(v.h), fz = Math.cos(v.h), up = T.truck || T.cabbed ? 1.2 : 0.15;
  for (const p of pipes(v)) puff(dark ? 'dark' : 'exhaust', p[0], p[1], p[2], -fx * 1.2 + (v.vx || 0) * 0.3, up, -fz * 1.2 + (v.vz || 0) * 0.3, dark ? 0.35 : 0.22);
}
// a backfire: a short flame out of every pipe and a puff of dark smoke after it
export function backfire(v, big = 1) {
  const fx = Math.sin(v.h), fz = Math.cos(v.h), vx = v.vx || 0, vz = v.vz || 0;
  for (const p of pipes(v)) {
    puff('flame', p[0] - fx * 0.12, p[1], p[2] - fz * 0.12, vx - fx * 3, 0, vz - fz * 3, 0.22 * big);
    puff('flame', p[0] - fx * 0.3, p[1], p[2] - fz * 0.3, vx - fx * 4.5, 0.1, vz - fz * 4.5, 0.16 * big);
    puff('dark', p[0] - fx * 0.25, p[1], p[2] - fz * 0.25, vx * 0.6 - fx, 0.2, vz * 0.6 - fz, 0.25);
  }
}
// a damaged engine (hp below a third): steam out of the hood, then grey smoke, then black with flames licking out.
// Rate-based (dt), so it looks the same at any frame rate; the puff cap and quality setting apply.
export function engineSmoke(v, dt) {
  const T = v.T; if (!T || v.exploded || T.boat) return;
  const k = Math.max(0, v.hp) / (T.hp || 100), stage = k > 0.2 ? 0 : k > 0.08 ? 1 : 2, R = Q[quality].rate;
  const fx = Math.sin(v.h), fz = Math.cos(v.h), f = T.len * (T.name === 'Supercar' || T.name === 'Sports car' ? -0.3 : 0.32); // (mid-engined: behind the seats)
  const x = v.x + fx * f, z = v.z + fz * f, y = (v.y || 0) + T.hgt * (T.truck || T.cabbed || T.bus ? 0.5 : 0.62);
  const sp = Math.hypot(v.vx || 0, v.vz || 0), drag = Math.min(1, sp / 20);
  const rate = [5, 8, 11][stage] * R;
  if (rnd() < dt * rate) {
    const kind = stage === 0 ? 'steam' : stage === 1 ? 'grey' : 'black';
    puff(kind, x + (rnd() - 0.5) * 0.5, y, z + (rnd() - 0.5) * 0.5, (v.vx || 0) * (1 - drag * 0.7) + (rnd() - 0.5) * 0.4, 0.2, (v.vz || 0) * (1 - drag * 0.7) + (rnd() - 0.5) * 0.4, [0.45, 0.55, 0.7][stage]);
  }
  if (stage === 2 && rnd() < dt * 6 * R) puff('fire', x + (rnd() - 0.5) * 0.4, y - 0.1, z + (rnd() - 0.5) * 0.4, (v.vx || 0) * 0.9, 0.3, (v.vz || 0) * 0.9, 0.35 + rnd() * 0.25);
}
