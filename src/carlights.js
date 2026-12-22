// Car lights. Every lamp in town (headlights, tail and brake lights, reverse lights, turn signals and
// police/ambulance light bars) is one camera-facing flare in a single instanced draw call; a flare is
// brightest when you look straight into the lamp, like GTA. At night each car also paints a pool of
// light on the road ahead (one more draw call). A small, fixed set of real lights goes to the cars
// nearest the camera so they actually light up the street, walls and people; the count never changes
// while playing, so shaders don't recompile.
import * as THREE from 'three';
import * as W from './world.js';

const MAX_FLARES = 900, MAX_POOLS = 90, MAX_STREAKS = 300;
let scene, flares, pools, streaks, spots = [], bars = [], quality = 'medium';
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
const up = new THREE.Vector3(0, 1, 0);

function radialTex(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

// A lamp's glow follows its lens: strongest right at the glass and falling off smoothly with the distance from the lens's
// own outline, to nothing at the edge of the quad. (2026-12-22: it was a round picture with a white-hot disc in the middle
// and a line through it, drawn 0.4 m in front of the car: balls floating before the lamps, and white lines flicking across
// the road whenever a car's headlights swung past.) The instance's x / y / z scales are the lens's half width, half height
// and how far the glow reaches; +100 on z marks a lamp seen from all sides (light bars, aircraft lights).
const flareMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: `
    varying vec2 vP; varying vec2 vH; varying float vR; varying vec3 vCol;
    void main() {
      mat4 M = modelMatrix * instanceMatrix; vec4 c = M * vec4(0.0, 0.0, 0.0, 1.0);
      float reach = length(M[2].xyz), omni = step(50.0, reach); reach -= omni * 100.0;
      vec3 toCam = cameraPosition - c.xyz; float d = length(toCam);
      float k = mix(smoothstep(0.02, 0.62, dot(normalize(M[2].xyz), toCam / d)), 1.0, omni);
      reach *= (0.55 + 0.45 * k) * (1.0 + clamp((d - 12.0) / 70.0, 0.0, 3.0)); // (far lamps still read as points of light)
      vec2 ax = (viewMatrix * vec4(M[0].xyz, 0.0)).xy, ay = (viewMatrix * vec4(M[1].xyz, 0.0)).xy; // the lens as it's seen from here
      vH = vec2(max(length(ax), 0.012), max(length(ay), 0.012)); vec2 dx = length(ax) > 0.004 ? normalize(ax) : vec2(1.0, 0.0), dy = vec2(-dx.y, dx.x);
      vP = position.xy * 2.0 * (vH + reach); vR = reach; vCol = instanceColor * k;
      vec4 mv = viewMatrix * c; vec4 near = projectionMatrix * vec4(mv.xyz + normalize(-mv.xyz) * min(0.3, d * 0.5), 1.0);
      mv.xy += dx * vP.x + dy * vP.y; gl_Position = projectionMatrix * mv;
      gl_Position.z = near.z / near.w * gl_Position.w; // (the depth of a point just before the lens: its own trim doesn't cut the glow in half)
    }`,
  fragmentShader: `
    varying vec2 vP; varying vec2 vH; varying float vR; varying vec3 vCol;
    void main() {
      float rr = min(vH.x, vH.y) * 0.8, d = length(max(abs(vP) - vH + rr, 0.0)) - rr;
      float a = 1.0 - clamp(d / vR, 0.0, 1.0); a = a * a * a; if (a < 0.004) discard;
      gl_FragColor = vec4(vCol * a, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// Wet-road reflections: a soft streak on the ground under a light, stretched toward the camera
// (instance scale x = width, z = length; color = brightness). Used for headlights and streetlights.
export const wetUniform = { value: 0 };
export function makeStreakMesh(count, tint = null) {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
    polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color(tint ?? 0xffffff) } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float wet; varying vec2 vUv; varying vec3 vCol;
      void main() {
        vUv = uv;
        vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float w = length(instanceMatrix[0].xyz), len = length(instanceMatrix[2].xyz);
        vec2 d = cameraPosition.xz - c.xz; float dl = max(length(d), 0.001); d /= dl;
        vec2 side = vec2(-d.y, d.x);
        vec3 p = vec3(c.x + side.x * position.x * w + d.x * position.y * min(len, dl * 0.8), c.y, c.z + side.y * position.x * w + d.y * position.y * min(len, dl * 0.8));
        #ifdef USE_INSTANCING_COLOR
        vCol = instanceColor;
        #else
        vCol = vec3(1.0);
        #endif
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float wet; uniform vec3 tint; varying vec2 vUv; varying vec3 vCol;
      void main() {
        float a = (1.0 - abs(vUv.x * 2.0 - 1.0)); a = a * a * smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.5) * wet;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vCol * tint * a, a);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.uniforms.wet = wetUniform;
  const mesh = new THREE.InstancedMesh(g, m, count);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 4;
  return mesh;
}

export function initCarLights(s0) {
  scene = s0;
  const mk = () => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), flareMat(), MAX_FLARES);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLARES * 3), 3);
    m.frustumCulled = false; m.count = 0; m.renderOrder = 5; m.userData.n = 0; scene.add(m); return m;
  };
  flares = mk();
  // pool of light on the road: long soft oval, brighter near the car
  const pt = radialTex(128, [[0, 0.9], [0.35, 0.45], [0.7, 0.12], [1, 0]]);
  const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  pools = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: pt, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: true }), MAX_POOLS);
  pools.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 3), 3); // warm white ahead, red behind
  pools.frustumCulled = false; pools.count = 0; pools.renderOrder = 4;
  scene.add(pools);
  streaks = makeStreakMesh(MAX_STREAKS);
  streaks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STREAKS * 3), 3);
  scene.add(streaks);
  setLightQuality(quality);
}

// headlight colour: stock warm white, or a headlights mod (v.mods.xenon), as [r, g, b] with the brightest at 1
const STOCK_HEAD = [1, 0.94, 0.82];
function headCol(v) {
  const c = v.mods?.xenon;
  if (c === null || c === undefined) return STOCK_HEAD;
  if (v._xen?.[0] !== c) { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = Math.max(r, g, b, 1); v._xen = [c, [r / m, g / m, b / m]]; }
  return v._xen[1];
}
// Real lights by graphics level: two spots per car (one per headlamp). Low: only your own car, no light-bar lights.
// slotsQ: the level whose number of light slots to use (default qq). The number of lights is part of every lit shader, so a
// change recompiles them all: auto quality stepping Medium <-> High keeps High's slots (the spare ones stay dark)
export function setLightQuality(qq, slotsQ = qq) {
  quality = qq;
  if (!scene) return;
  const ns = slotsQ === 'low' ? 2 : slotsQ === 'medium' ? 6 : 8, nb = slotsQ === 'low' ? 0 : slotsQ === 'medium' ? 2 : 3;
  if (ns === spots.length && nb === bars.length) return;
  for (const l of spots) { scene.remove(l, l.target); l.dispose(); }
  for (const l of bars) { scene.remove(l); l.dispose(); }
  spots = []; bars = [];
  for (let i = 0; i < ns; i++) { const l = new THREE.SpotLight(0xfff0d0, 0, 48, 0.5, 0.55, 1.6); l.position.set(0, -999, 0); scene.add(l, l.target); spots.push(l); }
  for (let i = 0; i < nb; i++) { const l = new THREE.PointLight(0xff2030, 0, 30, 1.6); l.position.set(0, -999, 0); scene.add(l); bars.push(l); }
}

// Lamp layout for a vehicle: from its model if it has one, else from its size.
export function lampsOf(v) {
  const ud = v.mesh.userData;
  if (ud.lamps) return ud.lamps;
  if (v.T.plane) return (ud.lamps = planeLamps(v));
  const T = v.T, fz = T.len / 2 + 0.04, y = T.bike ? 0.95 : T.cabbed || T.truck || T.bus ? 0.78 : 0.3 + T.hgt * 0.32;
  const xs = T.bike ? [0] : [T.wid / 2 - 0.32, -T.wid / 2 + 0.32];
  const L = { head: xs.map((x) => [x, y, fz]), tail: xs.map((x) => [x, y + 0.02, -fz]), bar: null, size: T.bike ? 0.9 : 1.25 };
  if (ud.lights) L.bar = [[0.35, T.hgt + 0.12, T.cabbed ? T.len / 2 - 1.1 : -0.1], [-0.35, T.hgt + 0.12, T.cabbed ? T.len / 2 - 1.1 : -0.1]];
  ud.lamps = L;
  return L;
}

// Propeller planes and airliners have no lamps of their own in the model files: a landing light in each wing's leading
// edge, red and green at the wingtips, white at the tail, a beacon on the fin, found on the model once per type (they used to hang in the air
// where a car's lamps would be).
const planeL = new Map();
function planeLamps(v) {
  const body = v.mesh.userData.body, T = v.T; let L = planeL.get(T.name); if (L) return L;
  const inv = new THREE.Matrix4(), V = new THREE.Vector3(), P = []; body.updateWorldMatrix(true, true); inv.copy(body.matrixWorld).invert();
  body.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes.position || /prop/i.test(o.name + (o.parent?.name || ''))) return; const a = o.geometry.attributes.position; m4.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < a.count; i++) { V.fromBufferAttribute(a, i).applyMatrix4(m4); P.push([V.x, V.y, V.z]); } });
  let hx = 0, back = P[0] || [0, 1, -T.len / 2], top = back; for (const q of P) { hx = Math.max(hx, Math.abs(q[0])); if (q[2] < back[2]) back = q; if (q[1] > top[1]) top = q; }
  // the front-most point of the wing about x = at (the wing's own height, not the wheels under it)
  const tip = P.filter((q) => q[0] > hx - 0.25), ty = tip.reduce((a, q) => a + q[1], 0) / (tip.length || 1), tz = tip.reduce((a, q) => Math.max(a, q[2]), -99);
  const at = hx * 0.45; let edge = null, da = 1e9; for (const q of P) { const d = Math.abs(q[0] - at) - q[2] * 0.6 + Math.abs(q[1] - ty) * 2; if (d < da) { da = d; edge = q; } }
  edge ||= [1, 1, T.len / 2];
  L = { head: [[edge[0], edge[1], edge[2] + 0.03, 0.09, 0.07], [-edge[0], edge[1], edge[2] + 0.03, 0.09, 0.07]], tail: [], bar: null, size: 1, nav: [[hx, ty, tz - 0.1, 1, 0.06, 0.04], [-hx, ty, tz - 0.1, 0.08, 1, 0.2], [0, back[1], back[2] - 0.03, 0.9, 0.9, 0.85]], beacon: [[top[0], top[1] + 0.05, top[2]]], strobe: [[hx, ty, tz - 0.4], [-hx, ty, tz - 0.4]] };
  if (P.length) planeL.set(T.name, L); return L;
}
let np = 0, ns = 0;
// where the lamps sit: on the body, which pitches and rolls on its own inside the vehicle's group (climbing and banking
// aircraft, a car on a hill or leaning on its springs)
function tilted(mesh) {
  mesh.updateWorldMatrix(false, false); const b = mesh.userData.body; if (!b || b.parent !== mesh) return mesh.matrixWorld;
  b.updateWorldMatrix(false, false); return b.matrixWorld;
}
// h: the lamp [x, y, z, half width, half height] (carmodel.js measures the lens); reach: how far the glow spreads (m)
function flare(M, h, back, reach, r, g, b, omni = false) {
  const n = flares.userData.n; if (n >= MAX_FLARES) return;
  p.set(h[0], h[1], h[2]).applyMatrix4(M);
  q.setFromRotationMatrix(M); if (back) q.multiply(flipY);
  s.set(omni ? 0.03 : h[3] || 0.07, omni ? 0.03 : h[4] || 0.05, omni ? reach + 100 : reach);
  m4.compose(p, q, s); flares.setMatrixAt(n, m4);
  col.setRGB(r, g, b); flares.setColorAt(n, col); flares.userData.n = n + 1;
}
function streak(M, v, h, r, g, b) {
  if (ns >= MAX_STREAKS) return;
  p.set(h[0], h[1], h[2]).applyMatrix4(M); p.y = v.y + 0.05;
  m4.makeScale(0.55, 1, 7); m4.setPosition(p); streaks.setMatrixAt(ns, m4);
  col.setRGB(r, g, b); streaks.setColorAt(ns++, col);
}
const sig = [0, 0, 0, 0, 0];
const flipY = new THREE.Quaternion().setFromAxisAngle(up, Math.PI);

// cars: [{ v, on, braking, reversing, signal, bar }], camPos: camera position, night 0..1, mine: your vehicle
export function updateCarLights(cars, camPos, night, mine, t) {
  flares.userData.n = 0; np = 0; ns = 0;
  const blink = Math.floor(t * 2.6) % 2 === 0, flash = Math.floor(t * 7) % 2;
  const lit = night > 0.05;
  const cand = [];
  for (const c of cars) {
    const v = c.v, mesh = v.mesh;
    if (!mesh.visible || v.exploded || v.hp <= 0) continue;
    const dx = v.x - camPos.x, dz = v.z - camPos.z, d2 = dx * dx + dz * dz;
    if (d2 > 260 * 260) continue;
    const M = tilted(mesh); // (the car's own matrix: updateMatrixWorld() went through all ~160 parts of every lit car, every frame)
    const L = lampsOf(v), sz = L.size, on = c.on;
    if (on && wetUniform.value > 0.02 && d2 < 120 * 120) for (const h of L.head) streak(M, v, h, 0.6 * (0.3 + night), 0.56 * (0.3 + night), 0.46 * (0.3 + night));
    const hc = headCol(v), hk = 0.3 + night * 0.25;
    if (on && !v.brokenHead) for (const h of L.head) {
      flare(M, h, false, 0.13 + night * 0.12, hk * hc[0], hk * hc[1], hk * hc[2]);
      if (night > 0.2) flare(M, h, false, 0.62 * sz, 0.11 * night * hc[0], 0.11 * night * hc[1], 0.11 * night * hc[2]); // the wide, faint glare of a lamp shining at you
    }
    const tailK = v.brokenTail ? 0 : (on ? 0.35 + night * 0.4 : 0) + (c.braking ? 0.9 : 0);
    if (tailK > 0.6 && wetUniform.value > 0.02 && d2 < 90 * 90) for (const h of L.tail) streak(M, v, h, 0.8 * tailK, 0.03, 0.02);
    // (the lens itself glows, see setCarLamps; this is only the light spilling past its edge)
    const tk = c.braking ? 0.34 + night * 0.26 : 0.12 + night * 0.16;
    if (tailK > 0) for (const h of L.tail) flare(M, h, true, c.braking ? 0.14 + night * 0.16 : 0.08 + night * 0.12, tk, 0.03 * tk, 0.02 * tk);
    if (c.reversing) for (const h of L.rev || L.tail) flare(M, h, true, 0.1 + night * 0.1, 0.3 + night * 0.2, 0.3 + night * 0.2, 0.28 + night * 0.19);
    if (c.signal && blink) {
      const side = c.signal === 2 ? 0 : c.signal > 0 ? -1 : 1; // + = right turn; car-local +x is the left side; 2 = hazards
      const sk = 0.55 + night * 0.2, ss = 0.1 + night * 0.08;
      for (const [A, back] of [[L.head, false], [L.tail, true]]) for (const h of A) if (!side || Math.sign(h[0]) === side) { const o = Math.sign(h[0]) * (h[3] || 0.07) * 0.75; sig[0] = h[0] + o; sig[1] = h[1]; sig[2] = h[2]; sig[3] = Math.min(0.045, (h[3] || 0.07) * 0.4); sig[4] = Math.min(0.045, h[4] || 0.04); flare(M, sig, back, ss, sk, 0.42 * sk, 0.03 * sk); } // (the outer end of the lamp)
    }
    if (c.bar && L.bar) {
      const bk = 0.75 + night * 0.35;
      flare(M, L.bar[0], false, 0.32, flash ? 1.1 * bk : 0.06, flash ? 0.04 : 0.01, flash ? 0.05 : 0.01, true);
      flare(M, L.bar[1], false, 0.32, flash ? 0.02 : 0.08 * bk, flash ? 0.03 : 0.17 * bk, flash ? 0.08 : 1.2 * bk, true);
    }
    // aircraft: nav lights (steady, seen from all sides), a red anti-collision beacon and white wingtip strobes
    if (L.nav) {
      const nk = 0.35 + night * 0.5, ph = (t + (v.id ? v.id.length * 0.37 : 0)) % 1.3;
      for (const n of L.nav) flare(M, n, false, 0.12 + night * 0.06, n[3] * nk, n[4] * nk, n[5] * nk, true);
      if (L.beacon && ph < 0.12) for (const b of L.beacon) flare(M, b, false, 0.24, 1.1, 0.05, 0.03, true);
      if (L.strobe && ((ph > 0.55 && ph < 0.62) || (ph > 0.7 && ph < 0.77))) for (const b of L.strobe) flare(M, b, false, 0.34, 1.2, 1.2, 1.3, true);
    }
    if (on && lit) cand.push({ c, v, d2, mine: v === mine });
  }
  // real lights: your car first, then the nearest cars in front of the camera
  cand.sort((a, b) => (b.mine - a.mine) || a.d2 - b.d2);
  let si = 0;
  for (const k of cand) {
    const v = k.v, fx = Math.sin(v.h), fz = Math.cos(v.h), L = lampsOf(v), mw = tilted(v.mesh);
    const real = si + L.head.length <= spots.length && (k.mine || quality !== 'low') && k.d2 < 140 * 140;
    if (real) for (const h of L.head) {
      // one spot per headlamp, just ahead of the lens, aimed down the road and a little outward
      const l = spots[si++], out = Math.sign(h[0]) * 2.5;
      l.position.set(h[0], h[1] + 0.05, h[2] + 0.3).applyMatrix4(mw);
      l.target.position.set(h[0] + out, h[1] - 1.8, h[2] + 22).applyMatrix4(mw);
      l.intensity = 170 * night * (k.mine ? 1.2 : 1); l.color.setRGB(...headCol(v));
    } else if (!v.T.boat && !v.T.heli && k.d2 < 200 * 200) for (const h of L.head) {
      // painted pools for the rest: one narrow oval per headlamp, overlapping in the middle
      if (np >= MAX_POOLS) break;
      const lx = h[0] * 1.5, cx = v.x + fx * (v.T.len / 2 + 6) + fz * lx, cz = v.z + fz * (v.T.len / 2 + 6) - fx * lx;
      const gy = W.isLand(cx, cz) ? W.groundHeight(cx, cz) : v.y;
      if (v.y - gy > 3) break; // (a plane in the air: no pool on the ground under it)
      p.set(cx, Math.max(gy, v.y - 0.6) + 0.06, cz);
      q.setFromAxisAngle(up, v.h); s.set(v.T.bike ? 3 : 3.4, 1, 11);
      m4.compose(p, q, s); pools.setMatrixAt(np, m4); col.setRGB(...headCol(v)); pools.setColorAt(np++, col);
    }
    // the tail lamps' red wash on the road behind (2026-12-10), brighter while braking
    if (np < MAX_POOLS && k.d2 < 110 * 110 && (quality !== 'low' || k.mine) && !v.T.boat && !v.T.heli && !v.T.plane && !v.brokenTail && L.tail.length) {
      const back = v.T.len / 2 + 1.1, cx = v.x - fx * back, cz = v.z - fz * back;
      const gy = W.isLand(cx, cz) ? W.groundHeight(cx, cz) : v.y;
      if (v.y - gy < 1.5) {
        const b = k.c.braking ? 0.7 : 0.22;
        p.set(cx, Math.max(gy, v.y - 0.6) + 0.05, cz); q.setFromAxisAngle(up, v.h); s.set(v.T.wid * 1.25, 1, 2.6);
        m4.compose(p, q, s); pools.setMatrixAt(np, m4); col.setRGB(0.9 * b, 0.03 * b, 0.02 * b); pools.setColorAt(np++, col);
      }
    }
  }
  for (let i = si; i < spots.length; i++) spots[i].intensity = 0;
  // light bars light the street around them (nearest first)
  const barCars = cars.filter((c) => c.bar && c.v.mesh.visible && !c.v.exploded).map((c) => ({ v: c.v, d2: (c.v.x - camPos.x) ** 2 + (c.v.z - camPos.z) ** 2 })).sort((a, b) => a.d2 - b.d2);
  for (let i = 0; i < bars.length; i++) {
    const l = bars[i], b = barCars[i];
    if (!b || b.d2 > 120 * 120) { l.intensity = 0; continue; }
    l.position.set(b.v.x, b.v.y + b.v.T.hgt + 0.6, b.v.z);
    const red = (flash + i) % 2 === 0;
    l.color.setHex(red ? 0xff1a2a : 0x2a5bff);
    l.intensity = 35 + night * 130;
  }
  for (const im of [flares]) { im.count = im.userData.n; im.instanceMatrix.needsUpdate = true; if (im.count) im.instanceColor.needsUpdate = true; }
  pools.count = np; pools.instanceMatrix.needsUpdate = true; if (np) pools.instanceColor.needsUpdate = true;
  streaks.count = ns; streaks.instanceMatrix.needsUpdate = true; if (ns) streaks.instanceColor.needsUpdate = true;
  pools.material.opacity = Math.min(1, night * 0.42); // two ovals overlap in the middle, so each is a bit fainter
}
