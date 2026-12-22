// Nitro: which cars have it, and the flames it throws out of the tailpipes.
// A car has nitro only when a kit is fitted (v.mods.nitro: 0 none, 1 the big tank, 2 the plain kit) or when it came off
// the street with one: that is worked out from the car's id, so every player's game agrees without sending anything.
import * as THREE from 'three';

const QUICK = new Set(['Sports car', 'Supercar', 'Muscle car', 'Coupe', 'Pony car', 'Grand tourer', 'Rally car', 'Drift coupe', 'Hot hatch']);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// can this type take a kit at all: cars, SUVs, pickups and vans
export const takesNitro = (T) => !!T && !(T.bike || T.boat || T.heli || T.plane || T.tank || T.mil || T.bus || T.farm);
const plain = (T) => takesNitro(T) && !(T.truck || T.cabbed || T.police || T.siren || T.atv || T.taxi) && T.wid > 1.4 && T.len < 6;
const quick = (T) => QUICK.has(T.name);
export const ODDS = { quick: 1 / 5, other: 1 / 40 };
// only cars that belong to nobody: parked ones (k<tile>_<i>) and traffic (a<uid>_t...)
export function streetNitro(v) {
  const id = String(v.id || ''); if (!v.T || !plain(v.T) || v.personal !== undefined || !(/^k[-\d]/.test(id) || /^a[A-Za-z0-9]*_t/.test(id))) return 0;
  return hash('n2o' + id) < (quick(v.T) ? ODDS.quick : ODDS.other) ? 2 : 0;
}
// 0 none, 1 the big tank, 2 the plain kit
export function nitroOf(v) {
  if (!v || !takesNitro(v.T)) return 0;
  if (v.mods && v.mods.nitro !== undefined) return v.mods.nitro;
  return v._n2o ?? (v._n2o = streetNitro(v));
}

// ---------- the flames ----------
// Each pipe's jet is a row of soft round puffs of light along the pipe's axis, drawn in one instanced call and placed from
// the car's own matrix every frame, so it stays on the pipe at any speed and has a shape from every side (straight behind too).
const N = 14, MAX = 16 * 4 * N;
let mesh = null; const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color();
export function initNitro(scene) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vP; varying vec3 vCol; void main() { vP = position.xy * 2.0; vCol = instanceColor; vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * 2.0 * length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vCol; void main() { float a = max(0.0, 1.0 - dot(vP, vP)); a *= a; gl_FragColor = vec4(vCol * a, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX); mesh.name = 'nitro flames';
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
}
const GUESS = [[0, 0, 0]];
// cars: every vehicle; night 0..1; t seconds
export function updateNitro(cars, cam, night, dt, t) {
  if (!mesh) return; let n = 0;
  for (const v of cars) {
    const want = (v.boosting || v.netBoost) && v.mesh?.visible && !v.exploded ? 1 : 0;
    if (!want && !v.n2oK) continue;
    v.n2oK = want ? Math.min(1, (v.n2oK || 0) + dt * 9) : Math.max(0, (v.n2oK || 0) - dt * 7); // (it lights and dies in about a tenth of a second)
    if (!v.n2oK || !v.mesh.visible || (v.x - cam.x) ** 2 + (v.z - cam.z) ** 2 > 200 * 200) continue;
    const T = v.T, E = v.mesh.userData.parts?.exhaust, up = !!(T.truck || T.cabbed) && E?.some((e) => e[1] > 1.6);
    GUESS[0][0] = -T.wid * 0.3; GUESS[0][1] = 0.32; GUESS[0][2] = -T.len / 2 - 0.05;
    const P = E && E.length ? E : GUESS, body = v.mesh.userData.body || v.mesh; body.updateWorldMatrix(true, false);
    const np = Math.min(4, P.length), len = (0.62 + T.len * 0.035) * v.n2oK, day = 1 - night * 0.45;
    for (let i = 0; i < np; i++) {
      const e = P[i], fl = 0.82 + 0.18 * Math.sin(t * 71 + i * 2.1) * Math.sin(t * 43 + i), L = len * fl, r0 = np > 2 ? 0.045 : 0.058;
      for (let k = 0; k < N && n < MAX; k++) {
        const s = k / (N - 1), d = 0.03 + s * L, w = Math.sin(t * 38 + k * 0.9 + i * 3) * 0.022 * s; // (the tail wavers)
        if (up) p.set(e[0] + w, e[1] + d, e[2]); else p.set(e[0] + w, e[1] + s * s * 0.05, e[2] - d);
        p.applyMatrix4(body.matrixWorld);
        const r = r0 * (0.75 + 1.15 * Math.sin(Math.min(1, s * 1.7 + 0.25) * 2.2) * (1 - s * 0.72)), knot = 0.75 + 0.25 * Math.cos(s * 21 - 0.4); // (bright knots along the core)
        const a = (1 - s) * (1 - s * 0.35) * knot * v.n2oK * day * 0.62;
        c.setRGB(a * (0.42 + 1.1 * s), a * (0.8 - 0.1 * s), a * (2.3 - 1.4 * s)); // blue-white at the pipe, violet, a warm tip
        m4.makeScale(r, r, r); m4.setPosition(p); mesh.setMatrixAt(n, m4); mesh.setColorAt(n++, c);
      }
    }
  }
  mesh.count = n; if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
}
