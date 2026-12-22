// The airfield itself, at Quad Cities International and Davenport Municipal: the concrete, the paint, the lights, the
// signs. Everything flat was laid on the map's terrain ahead of time (tools/airport-build.mjs -> data/airport.bin.gz), so
// a runway shows from the air before the ground under it has streamed in. It uses the city's own road and road-paint
// materials (nothing new to compile); the lights are one draw of soft points (no real lights), the lamp posts, sign boxes
// and masts are one mesh a square, drawn only close by. All of it goes when you're a couple of miles off.
import * as THREE from 'three';
import { M } from '../city/mats.js';
import { terrainHeight } from '../city/data.js';
import { Batch } from '../matlib.js';

const NEAR = 2600, FAR = 3300; // built within / dropped past (metres; the view ends at 0.9-3.2 km)
const FIELDS = [{ id: 'mli', x: 5930, z: 8250, r: 1700 }, { id: 'dvn', x: -760, z: -9500, r: 1000 }];
let scene = null, data = null, loading = false, failed = false;
export const F = {}; // id -> the built field
export function initField(s) { scene = s; }

// ---------- lights ----------
const COL = [[1, 0.93, 0.78], [1, 0.62, 0.12], [0.95, 0.95, 1], [0.1, 1, 0.35], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 0.95, 0.85], [0.85, 0.93, 1], [0.1, 0.25, 1], [1, 0.7, 0.05]];
const SIZE = [3.2, 3.2, 1.3, 3.0, 3.2, 3.2, 3.2, 3.2, 2.4, 4.4, 1.7, 1.8]; // (a real one is a hand's width: far bigger here, or a runway at night is a dark strip from the air)
let lightM = null;
function lightMat() {
  return (lightM ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, px: { value: 500 }, far: { value: 1500 } },
    vertexShader: `attribute vec4 lamp; attribute vec2 kind; uniform float t, k, px, far; varying vec3 c;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vec4 v = viewMatrix * w; float d = max(1.0, -v.z); gl_Position = projectionMatrix * vec4(v.xyz * (1.0 - min(0.06, 5.0 / d)), 1.0); vec3 q = cameraPosition - w.xyz; float flat_ = length(q.xz);
        c = lamp.rgb; float n = k, id = kind.x; vec2 dir = vec2(sin(kind.y), cos(kind.y)); float face = dot(q.xz / max(flat_, 0.01), dir);
        if (id > 3.5 && id < 7.5) { float el = degrees(atan(q.y, flat_)), lim = 3.5 - (id - 4.0) * 0.33; c = el > lim ? vec3(1.0, 0.97, 0.9) : vec3(1.0, 0.05, 0.03); n = max(k, 0.55) * smoothstep(0.75, 0.95, face); } // the PAPI: white from above its beam, red from under it
        else if (id == 3.0) { c = face > 0.0 ? vec3(0.08, 1.0, 0.35) : vec3(1.0, 0.04, 0.03); } // green to land over, red at the far end
        else if (id == 9.0) { float ph = fract(t * 0.5) * 2.0 - (13.0 - kind.y) * 0.04; n = max(k, 0.4) * smoothstep(0.0, 0.01, ph) * smoothstep(0.09, 0.03, ph) * 1.6; } // the flash that runs in to the runway
        else if (id == 11.0) { n = max(k, 0.35) * (fract(t * 0.8 + kind.y * 0.5) < 0.5 ? 1.0 : 0.08); }
        else if (id == 12.0) { n = 1.0; } // an aircraft's own, day and night
        else if (id == 13.0) { n = pow(max(face, 0.0), 6.0) * 1.8 + 0.1; } // a landing light: blinding from in front
        float s = lamp.a * px / d; gl_PointSize = clamp(s, 2.8, 44.0);
        c *= n * min(1.0, s / 2.0 + 0.45) * (1.0 - smoothstep(far * 0.55, far * 0.95, d)); if (n < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'varying vec3 c; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(c * (a * 0.5 + 1.7 * pow(a, 6.0)), 1.0); }',
  }));
}
// extra lamps other parts of the airport hang up (apron floods, aircraft): the same soft point
export function points(n) {
  const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['lamp', 4], ['kind', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
  g.setDrawRange(0, 0); const p = new THREE.Points(g, lightMat()); p.frustumCulled = false; p.renderOrder = 4; p.matrixAutoUpdate = false; p.userData.look = 'ok'; return p;
}
let warmP = null;
export function warmLights() { if (!warmP) { warmP = points(1); warmP.geometry.setDrawRange(0, 1); } return warmP; }

// ---------- signs ----------
let signM = null; const cellAt = new Map();
function signMat() {
  if (signM) return signM;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; signM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }); signM.map.colorSpace = THREE.SRGBColorSpace; signM.map.anisotropy = 4; signM.userData.g = c.getContext('2d'); signM.userData.n = 0; return signM;
}
function signCell(kind, text) { // kind: l a location (yellow on black), r a runway (white on red)
  const key = kind + text; if (cellAt.has(key)) return cellAt.get(key);
  const m = signMat(), g = m.userData.g, n = m.userData.n++, x = (n % 4) * 256, y = Math.floor(n / 4) * 64; if (y > 960) return cellAt.values().next().value;
  g.fillStyle = kind === 'r' ? '#b3121a' : '#0b0b0b'; g.fillRect(x, y, 256, 64); if (kind === 'l') { g.strokeStyle = '#f2c211'; g.lineWidth = 4; g.strokeRect(x + 6, y + 5, 244, 54); }
  g.fillStyle = kind === 'r' ? '#ffffff' : '#f2c211'; g.font = 'bold 52px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + 128, y + 34, 220); m.map.needsUpdate = true;
  const u = [x / 1024, 1 - (y + 64) / 1024, (x + 256) / 1024, 1 - y / 1024]; cellAt.set(key, u); return u;
}
export const warmMats = () => [signMat()];

// ---------- loading ----------
async function load() {
  loading = true;
  try {
    const r = await fetch(new URL('../../data/airport.bin.gz', import.meta.url)); if (!r.ok) throw new Error('airport ' + r.status);
    const u = new Uint8Array(await r.arrayBuffer()); let b = u.buffer;
    if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // (a server that unpacks it itself is fine too)
    const n = new DataView(b).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
    data = { js, at: (T, [off, len]) => new T(b, o + off, len) };
  } catch (e) { failed = true; console.warn('airport field', e.message); }
  loading = false;
}
// the field's own ground, from its 16 m grid, for whatever moves out there while the map's tiles aren't in
export function fieldY(x, z) {
  for (const f of data ? data.js : []) {
    const g = f.grid, a = (x - g.x) / 16, b = (z - g.z) / 16; if (a < 0 || b < 0 || a >= g.w - 1 || b >= g.h - 1) continue;
    const H = (g.H ||= data.at(Int16Array, g.d)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * g.w + i;
    return ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + g.w] * (1 - u) + H[k + g.w + 1] * u) * v) / 100;
  }
  return terrainHeight(x, z);
}
export const fieldReady = () => !!data;

function* build(f) {
  const g = new THREE.Group(); g.name = 'airfield-' + f.name; const near = [];
  const flat = (geo, m, name) => { const o = new THREE.Mesh(geo, m); o.name = name; o.receiveShadow = true; o.renderOrder = m.userData.last || 0; o.matrixAutoUpdate = false; g.add(o); return o; };
  const up = (n) => { const a = new Int8Array(n * 4); for (let i = 0; i < n; i++) a[i * 4 + 1] = 127; return new THREE.BufferAttribute(a, 4, true); };
  for (const c of f.chunks) {
    const pp = data.at(Int16Array, c.pp), pg = data.at(Uint8Array, c.pg), n = pp.length / 5;
    if (n) {
      const P = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Uint8Array(n * 4), C = new Uint8Array(n * 4).fill(255);
      for (let i = 0; i < n; i++) { const a = i * 5; P[i * 3] = pp[a] / 80 + c.x; P[i * 3 + 1] = pp[a + 1] / 100 + 0.05; P[i * 3 + 2] = pp[a + 2] / 80 + c.z; U[i * 2] = pp[a + 3] / 10; U[i * 2 + 1] = pp[a + 4] / 10 + 1400; for (let k = 0; k < 4; k++) K[i * 4 + k] = pg[a + k]; let v = pg[a + 4]; if (pg[a] % 32 === 1) { const X = P[i * 3], Z = P[i * 3 + 2]; v *= 0.6 + 0.05 * Math.sin(X * 0.031 + Math.sin(Z * 0.021) * 2) + 0.04 * Math.sin(Z * 0.047 - X * 0.017); } /* (old, traffic-worn concrete, not fresh white) */ C[i * 4] = v; C[i * 4 + 1] = v * 0.985; C[i * 4 + 2] = v * 0.94; }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', up(n)); q.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); q.setAttribute('uv', new THREE.BufferAttribute(U, 2)); q.setAttribute('gk', new THREE.BufferAttribute(K, 4));
      q.setIndex(new THREE.BufferAttribute(data.at(n > 65535 ? Uint32Array : Uint16Array, c.pi), 1)); q.computeBoundingSphere(); flat(q, M.road, 'runway');
    }
    yield;
    const mp = data.at(Int16Array, c.mp), mc = data.at(Uint8Array, c.mc), k = mp.length / 3;
    if (k) {
      const P = new Float32Array(k * 3), C = new Float32Array(k * 3), U = new Float32Array(k * 2);
      for (let i = 0; i < k; i++) { P[i * 3] = mp[i * 3] / 80 + c.x; P[i * 3 + 1] = mp[i * 3 + 1] / 100 + 0.06; P[i * 3 + 2] = mp[i * 3 + 2] / 80 + c.z; for (let j = 0; j < 3; j++) C[i * 3 + j] = (mc[i * 3 + j] / 255) ** 2; }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', up(k)); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      q.setIndex(new THREE.BufferAttribute(data.at(k > 65535 ? Uint32Array : Uint16Array, c.mi), 1)); q.computeBoundingSphere(); flat(q, M.mark, 'runway-paint');
    }
    yield;
  }
  // lights: one draw
  const L = f.lights, pts = points(L.length), A = pts.geometry.attributes; L.forEach(([x, y, z, k, a], i) => { const h = k === 8 || k === 9 ? 1.6 : k >= 4 && k <= 7 ? 0.9 : k === 2 ? 0.1 : 0.42; A.position.setXYZ(i, x, y + 0.06 + h, z); A.lamp.setXYZW(i, ...COL[k], SIZE[k]); A.kind.setXY(i, k, a); }); pts.geometry.setDrawRange(0, L.length); g.add(pts);
  yield;
  // lamp bodies and sign boxes by 400 m square; sign faces in one mesh
  const sq = new Map(), at = (x, z) => { const k = Math.floor(x / 400) + '_' + Math.floor(z / 400); if (!sq.has(k)) sq.set(k, { b: new Batch(), x: (Math.floor(x / 400) + 0.5) * 400, z: (Math.floor(z / 400) + 0.5) * 400, n: 0 }); const s = sq.get(k); s.n++; return s.b; };
  for (const [x, y, z, k, a] of L) {
    if (k === 2) continue; const b = at(x, z);
    if (k >= 4 && k <= 7) { b.box(x, y + 0.75, z, 1.0, 0.5, 0.7, 'powder', 0xe07a1a, { ry: a, bevel: 0 }); for (const s of [-0.35, 0.35]) b.cyl(x + s * Math.cos(a), y + 0.25, z - s * Math.sin(a), 0.03, 0.6, 'steel', 0x9aa0a4, { seg: 4 }); } else if (k === 8 || k === 9) b.cyl(x, y + 0.8, z, 0.035, 1.6, 'steel', 0xd87a1e, { seg: 4 }); else if (k === 11) { b.box(x, y + 0.25, z, 0.35, 0.55, 0.3, 'powder', 0xd9a514, { bevel: 0 }); } else { b.cyl(x, y + 0.2, z, 0.045, 0.34, 'powder', k === 10 ? 0x23408a : 0xc9b23a, { seg: 5 }); b.cyl(x, y + 0.42, z, 0.07, 0.12, 'powder', k === 10 ? 0x3355dd : 0xe8e4d6, { seg: 5 }); }
  }
  yield;
  const SP = [], SU = [], SI = [], face = (x, y, z, h, x0, w, u, back) => { const c = Math.cos(h), s = Math.sin(h), k = SP.length / 3, d = back ? -0.13 : 0.13, sg = back ? -1 : 1; for (const [a, b, uu, vv] of [[0, 0, u[0], u[1]], [1, 0, u[2], u[1]], [1, 1, u[2], u[3]], [0, 1, u[0], u[3]]]) { const lx = sg * (x0 + a * w); SP.push(x + lx * c + d * s, y + 0.35 + b * 0.72, z - lx * s + d * c); SU.push(uu, vv); } SI.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const s of f.signs) {
    const parts = s.t[0] === '*' ? [['l', s.t.slice(1)]] : s.t.includes('|') ? [['l', s.t.split('|')[0]], ['r', s.t.split('|')[1]]] : [['r', s.t]], w = parts.map((p) => (p[1].length > 3 ? 2.2 : 1.1)), W = w.reduce((a, b) => a + b, 0);
    const b = at(s.x, s.z); b.box(s.x, s.y + 0.71, s.z, W + 0.14, 0.86, 0.24, 'powder', 0x1a1a1c, { ry: s.h, bevel: 0 }); for (const e of [-1, 1]) b.box(s.x + e * (W / 2 - 0.2) * Math.cos(s.h), s.y + 0.14, s.z - e * (W / 2 - 0.2) * Math.sin(s.h), 0.1, 0.3, 0.1, 'steel', 0x888c90, { ry: s.h, bevel: 0 });
    for (const back of [false, true]) { let x0 = -W / 2; parts.forEach((p, i) => { const u = signCell(...p); face(s.x, s.y, s.z, s.h, x0, w[i], u, back); x0 += w[i]; }); }
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2)); sg.setIndex(SI); sg.computeBoundingSphere(); const sm = new THREE.Mesh(sg, signMat()); sm.matrixAutoUpdate = false; sm.name = 'airfield-signs'; g.add(sm);
  for (const s of sq.values()) { const m = s.b.mesh(); m.matrixAutoUpdate = false; m.visible = false; m.name = 'airfield-lamps'; g.add(m); near.push({ m, x: s.x, z: s.z }); yield; }
  return { g, near, sm, pts };
}

// each frame: px, pz the camera; night 0..1; hPx / fov the picture (for the size of a lamp)
export function updateField(px, py, pz, t, night, hPx, fov, far) {
  if (!scene || failed) return;
  let any = false;
  for (const f of FIELDS) {
    const d = Math.hypot(px - f.x, pz - f.z) - f.r, B = F[f.id];
    if (!B && d < NEAR) {
      if (!data) { if (!loading) load(); continue; }
      if (!f.it) f.it = build(data.js.find((q) => q.name === f.id));
      const t0 = performance.now(); let r; do r = f.it.next(); while (!r.done && performance.now() - t0 < 2.5); // (a couple of milliseconds a frame)
      if (r.done) { f.it = null; F[f.id] = r.value; scene.add(r.value.g); }
    } else if (B && d > FAR) { scene.remove(B.g); B.g.traverse((o) => o.geometry?.dispose()); F[f.id] = null; }
    if (B) { any = true; B.g.visible = d < far + 200; for (const n of B.near) n.m.visible = Math.abs(n.x - px) < 520 && Math.abs(n.z - pz) < 520 && py < 260; B.sm.visible = py < 300; }
  }
  if (!any) return;
  const U = lightMat().uniforms; U.t.value = t % 4096; U.k.value = Math.max(0, Math.min(1, (night - 0.15) / 0.4)); U.px.value = hPx * 0.5 / Math.tan(fov * Math.PI / 360); U.far.value = far;
  const s = 0.95 - 0.1 * night; signMat().color.setRGB(s, s, s);
}
