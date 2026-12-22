// The ways into the places you walk into (Dain, 2026-12-22: "the doors look still and like they cant be entered"): one
// list of door sets, drawn and moved here for all of them. A set is a frame with a pair of leaves (glass sliders or
// swing doors), side lights, a transom, handles and a mat. They open when anybody on foot comes up, and close after.
//   addEntry({ id, x, z, h, y?, w, dh, n?, kind, ... }): the opening's bottom middle on the wall, h = heading out to the street
//     w: the whole width, side lights and all; dh: the leaves' height; top: up to where glass fills the opening over them
//     n: how many pairs side by side (each in an equal part of w); pair: how wide a pair is (the rest of its part: fixed glass)
//     kind: 'slide' (runs aside behind the side lights) or 'swing' (away from whoever comes, or `out` to the street)
//     one: one leaf instead of a pair; col: the frame; leaf: { col, wood } a wooden or painted leaf round a smaller pane
//     lobby: 0 none (you walk straight through: there's a real room behind) or what shows behind the glass of a door on a
//       solid wall that E takes you through: 1 a shop, 2 a casino or arcade, 3 a pub, 4 a bright hall; tint: its colour
//     lvl: true = the hall's floor may stand over the ground outside: steps lead up to it (steps: false: never)
//     mat: its colour (false: none); on(): shown at all?; solid: true = the fixed glass stops you (its own boxes)
// Everything near is three draws in all: every solid piece a copy of one box, every pane one of another, and one flat
// picture per lobby whose shader works out a room behind it (no holes, no lights, nothing else to draw).
import * as THREE from 'three';
import * as W from './world.js';
import { soundEntry } from './sound.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { addFloors, removeFloors, floorsOf } from './modelfloors.js';

const NEAR = 130, FAR = 160, REACH = 4.2, MAXS = 3000, MAXG = 700, MAXL = 60;
const list = new Map(); // id -> entry
let scene = null, S = null, G = null, L = null, dirty = false, scanT = 0, seeT = 0, people = () => [];
const near = []; // the ones built, nearest first

const solidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.24, depthWrite: false });
const lobbyMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
lobbyMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    #ifdef USE_INSTANCING
    attribute vec4 aL;
    #endif
    varying vec3 vP; varying vec3 vD; varying vec4 vL; varying vec2 vS;`)
    .replace('#include <project_vertex>', `#include <project_vertex>
    { mat4 V = modelViewMatrix; vL = vec4(1.0);
    #ifdef USE_INSTANCING
      V = modelViewMatrix * instanceMatrix; vL = aL;
    #endif
      vS = vec2(length(V[0].xyz), length(V[1].xyz)); vP = vec3(position.x * vS.x, (position.y + 0.5) * vS.y, 0.0);
      vD = vec3(dot(mvPosition.xyz, V[0].xyz / vS.x), dot(mvPosition.xyz, V[1].xyz / vS.y), dot(mvPosition.xyz, normalize(V[2].xyz))); }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vP; varying vec3 vD; varying vec4 vL; varying vec2 vS;
    float edR(vec2 p, vec2 c, vec2 h) { vec2 q = step(abs(p - c), h); return q.x * q.y; }`)
    .replace('#include <color_fragment>', `{
      vec3 d = normalize(vD); d.z = min(d.z, -0.02); float hw = vS.x * 0.5 + 1.3, H = vS.y + 0.45, D = 6.0, k = vL.a;
      float tx = ((d.x > 0.0 ? hw : -hw) - vP.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ty = ((d.y > 0.0 ? H : 0.0) - vP.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), tz = -D / d.z, t = min(tz, min(tx, ty));
      vec3 q = vP + d * t, tint = vL.rgb, c; float z = -q.z, casino = step(1.5, k) * step(k, 2.5), pub = step(2.5, k) * step(k, 3.5), hall = step(3.5, k);
      vec3 wall = mix(vec3(0.62, 0.59, 0.53), tint, 0.5);
      if (t == ty && d.y < 0.0) { // the floor: tiles or boards, a runner in from the door
        vec2 g = pub > 0.5 ? vec2(fract(q.x * 5.0), 0.5) : fract(q.xz * 1.6); float ln = step(0.96, max(g.x, g.y));
        c = mix(vec3(0.34, 0.32, 0.29), vec3(0.22, 0.12, 0.06), pub) * (1.0 - 0.35 * ln); c = mix(c, tint * 0.5, casino); c = mix(c, vec3(0.5), hall * 0.6);
        c = mix(c, vec3(0.05, 0.05, 0.055), step(abs(q.x), vS.x * 0.28) * step(z, 1.6)); c *= 0.85 + 0.35 * exp(-abs(q.x) * 1.2);
      } else if (t == ty) { // the ceiling with its lights
        c = mix(vec3(0.5), vec3(0.1, 0.07, 0.06), max(casino, pub)); vec2 g = vec2(abs(fract(q.x / 1.7 + 0.5) - 0.5) * 1.7, abs(fract(z / 1.5) - 0.5) * 1.5);
        c = mix(c, mix(vec3(1.25, 1.2, 1.05), vec3(1.3, 0.85, 0.4), max(casino, pub)), pub > 0.5 ? step(length(g), 0.12) : step(g.x, 0.42) * step(g.y, 0.13));
      } else { // the walls: a skirting, a dado; the back one with what kind of a place it is
        float u = t == tz ? q.x : z, y = q.y; c = wall; c = mix(c, wall * mix(vec3(0.55), vec3(0.5, 0.3, 0.18), pub), step(y, 1.0)); c *= 1.0 - 0.6 * step(y, 0.12) - 0.3 * step(abs(y - 1.0), 0.03);
        if (casino > 0.5) { c = tint * 0.28; float i = floor(u / 0.62), f = fract(u / 0.62) - 0.5; vec3 n = 0.55 + 0.45 * cos(6.2832 * (i * 0.27 + vec3(0.0, 0.33, 0.67))); // rows of machines
          c = mix(c, vec3(0.04), step(abs(f), 0.42) * step(y, 1.75)); c = mix(c, n * 0.95, edR(vec2(f, y), vec2(0.0, 1.28), vec2(0.3, 0.2))); c = mix(c, n * 1.3, edR(vec2(f, y), vec2(0.0, 1.63), vec2(0.36, 0.07)));
          c += vec3(1.0, 0.72, 0.3) * step(abs(y - 2.15), 0.03) * 0.9; }
        else if (t == tz && pub > 0.5) { c = vec3(0.16, 0.08, 0.04); float s = fract((y - 1.15) / 0.42), i = floor(u / 0.11); // the back bar's bottles over the counter
          c = mix(c, 0.35 + 0.35 * cos(i * 1.9 + vec3(0.0, 1.4, 2.6)), step(0.3, fract(u / 0.11)) * step(s, 0.62) * step(1.15, y) * step(y, 2.35)); c = mix(c, vec3(0.3, 0.16, 0.08), step(y, 1.05)); c += vec3(0.5, 0.3, 0.12) * exp(-abs(y - 2.3) * 3.0); }
        else if (t == tz && hall < 0.5) { float s = fract((y - 0.2) / 0.45), i = floor(u / 0.17); // shelves of goods
          c = mix(c, vec3(0.75), step(0.93, s) * step(y, 2.1)); c = mix(c, 0.5 + 0.35 * cos(i * 2.3 + floor((y - 0.2) / 0.45) * 1.7 + vec3(0.0, 2.0, 4.0)), step(0.12, fract(u / 0.17)) * step(s, 0.7) * step(0.2, y) * step(y, 2.1)); }
        else if (t == tz) { c = mix(c, tint, step(1.35, y) * step(y, 2.2) * step(abs(u), 1.3)); c = mix(c, vec3(0.3, 0.2, 0.13), step(y, 1.1) * step(abs(u), 1.6)); }
      }
      diffuseColor.rgb = c * mix(1.05, 0.62, z / D); }`);
};
lobbyMat.customProgramCacheKey = () => 'entryLobby';
export const warmLobby = () => lobbyMat;
const box = new THREE.BoxGeometry(1, 1, 1);
export const warmInst = () => [solidMat, glassMat];
const pool = (mat, geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.visible = false; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.name = 'entrydoors'; scene.add(m); return m; };
export function init(s, who) {
  scene = s; people = who; S = pool(solidMat, box, MAXS); G = pool(glassMat, box, MAXG); S.receiveShadow = true; G.renderOrder = 2;
  const q = new THREE.PlaneGeometry(1, 1); q.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4)); L = pool(lobbyMat, q, MAXL); L.instanceColor = null;
}
export function addEntry(e) { removeEntry(e.id); list.set(e.id, { n: 1, kind: 'slide', w: 4, dh: 2.4, col: 0x2b2f34, mat: 0x2a2c30, lobby: 0, tint: 0xd8cdb8, ...e, k: 0, v: 0, want: false }); scanT = 0; return e.id; }
export function removeEntry(id) { const e = list.get(id); if (!e) return; list.delete(id); const i = near.indexOf(e); if (i >= 0) { near.splice(i, 1); dirty = true; } if (e.boxed) removeBoxes('ed-' + id); if (e.floors) removeFloors('ed-' + id); }
// the door set at a spot (for whoever films someone going in): { x, y, z, h, w, open 0..1 }
export function entryAt(x, z, r = 6) { let b = null, bd = r; for (const e of near) { const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; b = e; } } return b && { x: b.x, y: b.gy, z: b.z, h: b.h, w: b.w, open: b.k }; }

// ---------- the pieces of one set (local: x along the wall, y up, +z out): [glass?, sx, sy, sz, x, y, z, colour, leaf, hinge x] ----------
function pieces(e) {
  const P = [], c = new THREE.Color(e.col), put = (g, sx, sy, sz, x, y, z, col = c, leaf = 0, hx = 0) => P.push({ g, s: [sx, sy, sz], p: [x, y, z], c: col.isColor ? col : new THREE.Color(col), leaf, hx }), f = 0.07;
  const { w, dh, n } = e, B = w / n, pair = e.pair || (e.kind === 'slide' ? B / 2 : B), top = e.top || 0, gl = new THREE.Color(e.glass ?? 0xbfd6dd), steel = new THREE.Color(0xcfd3d7), H = top > dh + 0.25 ? top : dh, dp = e.deep ?? 0.14, z0 = e.dz || 0, side = (B - pair) / 2;
  if (e.lobby) put(2, w - 0.02, H - 0.02, 1, 0, H / 2, z0 + 0.012);
  for (const s of [-1, 1]) put(0, f, H, dp, s * (w / 2 - f / 2), H / 2, z0 + dp / 2);
  put(0, w, 0.1, dp, 0, dh + 0.05, z0 + dp / 2); if (H > dh) { put(0, w, 0.08, dp, 0, H - 0.04, z0 + dp / 2); put(1, w - 0.1, H - dh - 0.16, 0.012, 0, (H + dh) / 2 + 0.02, z0 + dp * 0.4, gl); for (let i = 1; i < n * 2; i++) put(0, 0.045, H - dh - 0.1, dp * 0.6, -w / 2 + (i * w) / n / 2, (H + dh) / 2, z0 + dp * 0.4); }
  put(0, w - 0.04, 0.02, dp + 0.1, 0, 0.012, z0 + dp / 2, steel); // the threshold
  for (const [u0, u1, fh, col] of e.fill || []) put(0, u1 - u0, fh, 0.3, (u0 + u1) / 2, fh / 2, z0 - 0.05, col); // (wall either side of it, where the model's opening is wider)
  if (e.front != null) { const fw = 0.62, ft = 3.5; for (const s of [-1, 1]) put(0, fw, ft, 0.2, s * (w / 2 + fw / 2), ft / 2, 0.08, e.front); put(0, w, ft - H, 0.2, 0, (ft + H) / 2, 0.08, e.front); put(0, w + fw * 2 + 0.16, 0.12, 0.3, 0, ft + 0.06, 0.12, c); } // (a shop front round it, on a plain wall)
  for (const q of e.treads || []) put(0, q.w, q.top + q.dep, q.d, 0, (q.top - q.dep) / 2, q.z, e.stone ?? 0xaaa59a);
  if (e.reveal) { const r = e.reveal, rc = e.rc ?? e.col; for (const s of [-1, 1]) put(0, 0.05, H, r, s * (w / 2 - 0.025), H / 2, z0 - r / 2, rc); put(0, w, 0.05, r, 0, H - 0.025, z0 - r / 2, rc); put(0, w, 0.02, r, 0, 0.012, z0 - r / 2, 0x6f6b64); } // (the thickness of the wall it's in)
  if (e.mat !== false) { const mw = Math.min(w - 0.4, pair * n + 0.5); put(0, mw, 0.022, 1.15, 0, 0.014, z0 + dp + 0.72, 0x15161a); put(0, mw - 0.14, 0.006, 1.01, 0, 0.028, z0 + dp + 0.72, e.mat); }
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + (i + 0.5) * B; if (i) put(0, f * 1.4, dh, dp, cx - B / 2, dh / 2, z0 + dp / 2);
    if (side > 0.12) for (const s of [-1, 1]) { // the side lights
      const m = cx + s * (pair / 2 + side / 2); put(1, side - 0.04, dh - 0.1, 0.012, m, dh / 2 + 0.05, z0 + dp * 0.3, gl); put(0, side, 0.12, 0.05, m, 0.07, z0 + dp * 0.3); put(0, 0.05, dh, dp * 0.6, cx + s * (pair / 2 + 0.02), dh / 2, z0 + dp * 0.3); }
    if (e.kind === 'slide') put(0, 0.26, 0.09, 0.07, cx, dh + 0.05, z0 + dp + 0.035, 0x17191c), put(0, 0.05, 0.03, 0.01, cx, dh + 0.045, z0 + dp + 0.073, 0x58e08a); // (the sensor over the door)
    const lw = e.one ? pair : pair / 2, lz = z0 + (e.kind === 'slide' ? dp * 0.72 : dp * 0.5), W0 = e.leaf, lc = W0 ? new THREE.Color(W0.col) : c;
    for (const s of e.one ? [1] : [-1, 1]) { // the leaves: a frame round a pane, a rail, a handle
      const hx = cx + s * (e.one ? lw / 2 : pair / 2), lx = cx + (e.one ? 0 : s * lw / 2), st = W0 ? 0.13 : 0.06, lf = s, L2 = (g, sx, sy, sz, x, y, z, col) => put(g, sx, sy, sz, x, y, z, col, lf, hx), t = 0.045;
      for (const q of [-1, 1]) L2(0, st, dh - 0.03, t, lx + q * (lw / 2 - st / 2 - 0.004), dh / 2, lz, lc);
      const lo = W0?.wood ? 0.95 : W0 ? 0.4 : 0.22; L2(0, lw - st * 2, lo, t, lx, 0.02 + lo / 2, lz, lc); L2(0, lw - st * 2, W0 ? 0.16 : 0.08, t, lx, dh - 0.015 - (W0 ? 0.08 : 0.04), lz, lc);
      if (W0?.wood) L2(0, lw - st * 2 - 0.14, lo - 0.3, t + 0.02, lx, 0.04 + lo / 2, lz, lc.clone().multiplyScalar(0.82));
      const gb = 0.02 + lo, gt = dh - (W0 ? 0.17 : 0.09); L2(1, lw - st * 2, gt - gb, 0.012, lx, (gb + gt) / 2, lz, gl); if (e.neon) L2(0, lw - st * 2, 0.03, t + 0.012, lx, gb + 0.02, lz, e.neon);
      const ex = e.one ? lx - lw / 2 + 0.13 : lx - s * (lw / 2 - st - 0.045); for (const q of [-1, 1]) { if (q < 0 && e.lobby) continue; const hz = lz + q * 0.075, hc = W0?.metal ?? steel; // the pull handles
        L2(0, 0.032, 0.62, 0.032, ex, 1.12, hz, hc); for (const y of [0.88, 1.36]) L2(0, 0.024, 0.024, 0.06, ex, y, lz + q * 0.045, hc); }
      if (!W0) L2(0, lw - st * 2, 0.075, 0.004, lx, 1.5, lz + 0.01, 0xe8ecee); // (the white band on the glass)
    }
  }
  return P;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ease = (k) => k * k * (3 - 2 * k);
let ax = 0, ay = 0, az = 0;
function set(e, q) { // one piece in its place
  let [x, y, z] = q.p, a = 0; const k = ease(e.k);
  if (q.leaf && k > 0) {
    if (e.kind === 'slide') { x += q.leaf * k * ((e.pair || e.w / e.n / 2) / (e.one ? 1 : 2) - 0.09); z -= 0; } else { a = q.leaf * (e.dir || -1) * 1.5 * k; const dx = x - q.hx, lz = (e.dz || 0) + (e.deep ?? 0.14) * 0.5, dz = z - lz, c = Math.cos(a), s = Math.sin(a); x = q.hx + dx * c + dz * s; z = lz - dx * s + dz * c; }
  }
  const c = Math.cos(e.h), s = Math.sin(e.h); V.set(e.x + x * c + z * s - ax, e.gy + y - ay, e.z - x * s + z * c - az); Q.setFromAxisAngle(UP, e.h + a); SC.set(...q.s);
  const m = q.g === 2 ? L : q.g ? G : S; m.setMatrixAt(q.i, M.compose(V, Q, SC)); m.instanceMatrix.needsUpdate = true;
}
function rebuild() {
  dirty = false; const n = [0, 0, 0], T = L.geometry.attributes.aL, C = new THREE.Color(), pools = [S, G, L], cap = [MAXS, MAXG, MAXL];
  if (near.length) { ax = Math.round(near[0].x); ay = Math.round(near[0].gy); az = Math.round(near[0].z); for (const m of pools) { m.position.set(ax, ay, az); m.updateMatrixWorld(); } }
  for (const e of near) for (const q of e.P) { if (n[q.g] >= cap[q.g]) { q.i = -1; continue; } q.i = n[q.g]++; set(e, q); if (q.g === 2) { C.set(e.tint); T.setXYZW(q.i, C.r, C.g, C.b, e.lobby); } else pools[q.g].setColorAt(q.i, q.c); }
  pools.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); T.needsUpdate = true;
}
function build(e) {
  if (e.wall && !e.found) { // on whatever wall stands behind that spot: found once
    e.found = true; const sx = Math.sin(e.h), sz = Math.cos(e.h), ox = e.x + sx, oz = e.z + sz, y = W.groundHeight(ox, oz) + 1.3, d = W.rayBuildings(ox, y, oz, -sx, 0, -sz, e.wall + 1);
    if (d > 0.3 && d < e.wall + 0.9) { const n = W.wallNormal(ox - sx * d, y, oz - sz * d); if (n.y < 0.5 && n.x * sx + n.z * sz > 0.6) { e.h = Math.atan2(n.x, n.z); e.x = ox - sx * d; e.z = oz - sz * d; e.onFound?.(e); } }
  }
  e.gy = typeof e.y === 'function' ? e.y() : e.y ?? W.groundHeight(e.x + Math.sin(e.h) * 0.6, e.z + Math.cos(e.h) * 0.6);
  e.treads = null; if (!e.lobby && e.steps !== false && e.lvl) { // the floor stands over the ground outside: a landing and steps down to it
    const sx = Math.sin(e.h), sz = Math.cos(e.h), z0 = (e.dz || 0) + (e.deep ?? 0.14), low = (v) => Math.min(...[-0.4, 0, 0.4].map((k) => W.groundHeight(e.x + sx * v + sz * k * e.w, e.z + sz * v - sx * k * e.w))); let n = 0;
    while (n < 14 && e.gy - n * 0.18 - low(z0 + 1.35 + n * 0.34) > 0.2) n++;
    if (n && n < 14) {
      const dep = e.gy - low(z0 + 1.4 + n * 0.34) + 0.5, wd = Math.min(e.w, 9), T = []; for (let i = 0; i < n; i++) T.push(i ? { w: wd, top: -i * 0.18, dep, d: 0.34, z: z0 + 1.35 + (i - 0.5) * 0.34 } : { w: wd, top: -0.006, dep, d: 1.35, z: z0 + 0.675 }); e.treads = T;
      const M2 = T.map((q) => { const m = new THREE.Mesh(new THREE.BoxGeometry(q.w, 0.1, q.d).translate(0, q.top - 0.05, q.z)); m.position.set(e.x, e.gy, e.z); m.rotation.y = e.h; m.updateMatrixWorld(true); return m; }); addFloors('ed-' + e.id, floorsOf(M2)); for (const m of M2) m.geometry.dispose(); e.floors = true;
    }
  }
  e.P = pieces(e);
  if (e.block) { addBoxes('ed-' + e.id, [makeBox(e.x - Math.sin(e.h) * 0.2, e.z - Math.cos(e.h) * 0.2, Math.cos(e.h), -Math.sin(e.h), e.w / 2, 0.15, e.gy - 1, 4)]); e.boxed = true; }
  if (e.solid) { // the fixed glass either side of each pair
    const B = e.w / e.n, pair = e.pair || (e.kind === 'slide' ? B / 2 : B), sd = (B - pair) / 2, c = Math.cos(e.h), s = Math.sin(e.h), out = [];
    if (sd > 0.12) for (let i = 0; i < e.n; i++) for (const q of [-1, 1]) { const x = -e.w / 2 + (i + 0.5) * B + q * (pair / 2 + sd / 2); out.push(makeBox(e.x + x * c, e.z - x * s, c, -s, sd / 2, 0.06, e.gy - 1, e.dh + 1)); }
    if (out.length) { addBoxes('ed-' + e.id, out); e.boxed = true; }
  }
}
export function tick(dt, me) {
  if (!scene) return; const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  if ((scanT -= dt) <= 0) {
    scanT = 0.5;
    for (const e of list.values()) {
      const d = Math.hypot(e.x - px, e.z - pz), i = near.indexOf(e); if (d > FAR && i < 0) continue; const ok = !e.on || e.on(e);
      if (i < 0 && d < NEAR && ok && W.tiles.has(`${Math.floor(e.x / 200)}_${Math.floor(e.z / 200)}`)) { build(e); near.push(e); dirty = true; }
      else if (i >= 0 && (d > FAR || !ok)) { near.splice(i, 1); if (e.boxed) { removeBoxes('ed-' + e.id); e.boxed = false; } if (e.floors) { removeFloors('ed-' + e.id); e.floors = false; } e.k = 0; e.want = false; dirty = true; }
    }
    if (dirty && near.length > 1) near.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
  }
  if (dirty) rebuild();
  if (!near.length) return;
  if ((seeT -= dt) <= 0) { // who's at a door?
    seeT = 0.1; const who = people();
    for (const e of near) {
      const c = Math.cos(e.h), s = Math.sin(e.h), hw = e.w / 2 + 0.8; let by = null;
      for (const o of who) { const dx = o.x - e.x, dz = o.z - e.z; if (Math.abs(dx) > 12 || Math.abs(dz) > 12 || Math.abs((o.y ?? e.gy) - e.gy) > 2.6) continue; const u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < hw && Math.abs(v) < (e.want ? REACH + 0.5 : REACH) && (!e.lobby || v > -0.6)) { by = v; if (Math.abs(v) < 1.5) break; } }
      if ((by !== null) !== e.want) { e.want = by !== null; if (e.want && e.k < 0.02) e.dir = e.lobby || e.out ? 1 : by > 0 ? -1 : 1; if (Math.hypot(e.x - px, e.z - pz) < 45) soundEntry(e.kind, e.want, e.x, e.z); }
    }
  }
  for (const e of near) { const to = e.want ? 1 : 0; if (e.k === to) continue; e.k = to ? Math.min(1, e.k + dt * 2.1) : Math.max(0, e.k - dt * 1.25); for (const q of e.P) if (q.leaf && q.i >= 0) set(e, q); }
}
