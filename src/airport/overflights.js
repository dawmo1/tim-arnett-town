// Planes over the whole map: airliners high up drawing their trails, business jets and turboprops in between, light
// aircraft pottering from town to town, one going round and round the pattern at Davenport, and the timetable's own
// airliners on their way in and out of Quad Cities International long before they're near enough for traffic.js.
// Every place is worked out from the shared clock, so everyone online sees the same planes and nothing is sent.
// Whatever is past the drawing distance is drawn closer and smaller along the same line of sight (it looks the same).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as FL from './flights.js';
import { planeGeo, planeMat } from './planes3d.js';
import { live, gone } from './traffic.js';
import { planeMesh } from '../planes.js';
import { TYPES } from '../vehicles.js';
import * as W from '../world.js';
import * as snd from '../sound.js';
import { sky } from '../daynight.js';

const hash = (n) => { let h = (n * 374761393) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// ---------- where they are ----------
// each lane has one plane on it at a time: a straight line past a town, `T` seconds from one side of the map to the other
const OVER = [[0, 300], [1700, -900], [5800, 600], [5200, 2600], [9400, 900], [2600, 3400], [-4200, 300], [-400, -6200], [15800, 700], [17000, -7600], [21500, 5200], [28500, 3500], [36000, 8400], [6000, 8000], [10500, -1500], [35400, 7600]]; // the towns
const LANES = [
  ...[0, 1, 2].map(() => ({ kind: 'high', T: 430, v: 165, y0: 3000, y1: 4300, see: 26000 })),
  ...[0, 1, 2, 3].map(() => ({ kind: 'mid', T: 430, v: 92, y0: 850, y1: 1700, see: 13000 })),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(() => ({ kind: 'small', T: 560, v: 50, y0: 260, y1: 560, see: 5200 })),
];
const SMALLC = [0xf4f4f0, 0xb71c1c, 0x1f4e9a, 0xf2c230, 0x2f6b46];
// lane i at t seconds: { id, kind, k, al, x, y, z, h, v, roll }
export function lane(i, t, o = {}) {
  const L = LANES[i], s = t + i * 137.3, n = Math.floor(s / L.T), u = s - n * L.T, r = (k) => hash(n * 31 + i * 977 + k * 7919), at = OVER[Math.floor(r(1) * OVER.length)], a = r(2) * Math.PI * 2, off = (r(3) - 0.5) * (L.kind === 'small' ? 1400 : 5000), d = (u - L.T * (0.35 + r(4) * 0.3)) * L.v;
  o.id = i + '_' + n; o.kind = L.kind; o.see = L.see; o.h = a; o.v = L.v; o.x = at[0] + Math.sin(a) * d + Math.cos(a) * off; o.z = at[1] + Math.cos(a) * d - Math.sin(a) * off;
  o.y = L.y0 + (L.y1 - L.y0) * r(5); o.pitch = 0; o.roll = 0; o.trail = L.kind === 'high' ? Math.min(1, u / 14) : 0; o.edge = Math.min(1, u / 8, (L.T - u) / 8);
  if (L.kind === 'high') { o.k = r(6) < 0.75 ? 'n' : 'r'; o.al = r(6) < 0.4 ? 'QJ' : r(6) < 0.75 ? 'AG' : 'CB'; } else if (L.kind === 'mid') { o.k = r(6) < 0.55 ? 'b' : r(6) < 0.8 ? 'c' : 'r'; o.al = o.k === 'b' ? 'W' + (1 + Math.floor(r(7) * 4)) : o.k === 'c' ? (r(7) < 0.6 ? 'PP' : 'GR') : 'CB'; } else { o.k = 's'; o.col = SMALLC[Math.floor(r(6) * SMALLC.length)]; o.y += Math.sin(t * 0.11 + i) * 8; o.roll = Math.sin(t * 0.23 + i * 2) * 0.05; }
  return o;
}
// the pattern at Davenport: off runway 15, left turns, round and down again, a touch and straight off
const P0 = [-1316, -10140], PL = 1655, PU = [841 / PL, 1426 / PL], PW = [[170, 0, 0], [420, 0, 0], [820, 0, 0], [1250, 0, 24], [1700, 0, 60], [2500, 40, 120], [3050, 380, 165], [3150, 950, 205], [2700, 1450, 235], [1655, 1600, 245], [0, 1600, 245], [-1300, 1580, 205], [-2050, 1350, 165], [-2350, 800, 128], [-2150, 260, 102], [-1600, 0, 78], [-800, 0, 39], [-250, 0, 13], [0, 0, 4], [110, 0, 0.6]];
const PAT = []; let patT = 0;
{ const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), n = PW.length, q = (i) => PW[(i + n) % n]; let px = null;
  for (let i = 0; i < n; i++) for (let j = 0; j < 16; j++) { const t = j / 16, [l, w, h] = [0, 1, 2].map((c) => cr(q(i - 1)[c], q(i)[c], q(i + 1)[c], q(i + 2)[c], t)), x = P0[0] + PU[0] * l + PU[1] * w, z = P0[1] + PU[1] * l - PU[0] * w; if (px) patT += Math.hypot(x - px[0], z - px[1]) / (h < 3 ? 31 : h < 60 ? 36 : 42); PAT.push([patT, x, z, i < 2 || (i === 2 && t < 0.2) ? 0 : Math.max(0, h)]); px = [x, z]; }
  patT += Math.hypot(PAT[0][1] - px[0], PAT[0][2] - px[1]) / 31; }
export function pattern(t, o = {}) {
  const s = ((t % patT) + patT) % patT; let a = 0, b = PAT.length; while (b - a > 1) { const m = (a + b) >> 1; if (PAT[m][0] <= s) a = m; else b = m; }
  const A = PAT[a], B = PAT[(a + 1) % PAT.length], C2 = PAT[(a + 2) % PAT.length], e = B[0] > A[0] ? B[0] : patT, u = (s - A[0]) / Math.max(0.01, e - A[0]), h0 = Math.atan2(B[1] - A[1], B[2] - A[2]); let d = Math.atan2(C2[1] - B[1], C2[2] - B[2]) - h0; d = ((d + 9.42478) % 6.28319) - 3.14159;
  o.id = 'dvn'; o.kind = 'small'; o.k = 's'; o.col = 0xf4f4f0; o.see = 5200; o.edge = 1; o.trail = 0; o.x = A[1] + (B[1] - A[1]) * u; o.z = A[2] + (B[2] - A[2]) * u; o.up = A[3] + (B[3] - A[3]) * u; o.h = h0 + d * u; o.v = Math.hypot(B[1] - A[1], B[2] - A[2]) / Math.max(0.01, e - A[0]);
  o.roll = Math.max(-0.5, Math.min(0.5, d * 4)); o.pitch = Math.max(-0.05, Math.min(0.12, (B[3] - A[3]) / Math.max(1, Math.hypot(B[1] - A[1], B[2] - A[2])))) + (o.up < 6 ? 0.03 : 0); const f = Math.min(1, o.up / 60); o.y = (1 - f) * W.groundHeight(o.x, o.z) + f * 56 + o.up; return o;
}

// ---------- drawing ----------
let C = null, group = null, lows = false; const shown = new Map(), pool = {}, states = [], fl = new Map();
export const initOver = (ctx) => { C = ctx; };
export const setLow = (q) => { lows = q; };
const mats = new Map(); // the liveries again, without the haze (a plane up there isn't lost in the ground's)
function clear(m, k) { let c = mats.get(k); if (!c) { c = m.clone(); c.fog = false; c.userData.keep = c.userData.shared = true; mats.set(k, c); } return c; }
let smallG = null;
function smallGeo() { // a light aircraft from far off: body, high wing, tail
  if (smallG) return smallG; const L = [], add = (g, c) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); L.push(q); };
  const b = new THREE.CylinderGeometry(0.25, 0.68, 5.2, 8); b.rotateX(-Math.PI / 2); b.translate(0, 1.4, -1.7); add(b, 0xffffff); const n = new THREE.CylinderGeometry(0.68, 0.45, 2.2, 8); n.rotateX(-Math.PI / 2); n.scale(1, 1, -1); n.scale(1, 1, -1); n.translate(0, 1.35, 2); add(n, 0xffffff);
  for (const [w, h, d, x, y, z, c] of [[11, 0.16, 1.5, 0, 2.2, 0.5, 0xffffff], [3.6, 0.1, 0.9, 0, 1.6, -4, 0xffffff], [0.1, 1.5, 1.0, 0, 2.3, -4, 0x8a9098], [1.1, 0.6, 1.8, 0, 1.85, 0.7, 0x26323f], [2.4, 0.4, 0.4, 0, 0.35, 0.3, 0x222222]]) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); add(g, c); }
  smallG = mergeGeometries(L); smallG.userData.keep = true; return smallG;
}
const smallMat = (c) => { const k = 's' + c; if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.45, metalness: 0.1, fog: false }); m.userData.keep = m.userData.shared = true; mats.set(k, m); } return mats.get(k); };
let trailM = null, trailG = null, dots = null; const FAR = 'gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99994);';
const trailMat = () => (trailM ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(1, 1, 1) }, a: { value: 1 } }, vertexShader: `varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${FAR} }`, fragmentShader: 'uniform vec3 col; uniform float a; varying vec2 q; void main() { float e = 1.0 - abs(q.x * 2.0 - 1.0), k = e * (0.55 + 0.45 * smoothstep(0.0, 0.5, abs(q.x - 0.5) * 2.0 + q.y * 0.8)); gl_FragColor = vec4(col, k * a * smoothstep(0.0, 0.012, q.y) * pow(1.0 - q.y, 1.3)); }' }));
function trailGeo() { if (trailG) return trailG; const P = [], U = [], I = []; for (let i = 0; i <= 8; i++) { const v = i / 8, w = 0.12 + v * 0.88; P.push(-w, 0, -v, 0, 0, -v, w, 0, -v); U.push(0, v, 0.5, v, 1, v); if (i) { const a = i * 3 - 3; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); } } trailG = new THREE.BufferGeometry(); trailG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); trailG.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); trailG.setIndex(I); trailG.userData.keep = true; return trailG; }
const ND = 96; let nd = 0;
function makeDots(n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setDrawRange(0, 0); const p = new THREE.Points(g, dotMat()); p.frustumCulled = false; p.renderOrder = 5; p.name = 'overflight-lights'; return p; }
let dotM = null; const dotMat = () => (dotM ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 1 } }, vertexShader: `attribute vec4 lamp; uniform float px; varying vec3 c; void main() { c = lamp.rgb; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${FAR} gl_PointSize = lamp.a * px; }`, fragmentShader: 'varying vec3 c; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(c * (a * 0.5 + 1.5 * pow(a, 5.0)), 1.0); }' }));
export const warmMats = () => [clear(planeMat('n', 'QJ'), 'nQJ'), smallMat(SMALLC[0]), trailMat()];
let warmP = null; export const warmDots = () => (warmP ||= Object.assign(makeDots(1), {}));
const dot = (p, c, s) => { if (nd >= ND) return; const A = dots.geometry.attributes; A.position.setXYZ(nd, p.x, p.y, p.z); A.lamp.setXYZW(nd, c[0], c[1], c[2], s); nd++; };
const RED = [1, 0.08, 0.05], GRN = [0.1, 1, 0.35], WHT = [1, 0.98, 0.95], WARM = [1, 0.93, 0.8], V = new THREE.Vector3(), M4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const SPAN = { n: 17.4, r: 12.2, c: 13.6, b: 7.7, s: 5.5 };

function show(o, p, lim, night, t, dt) {
  const dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z, D = Math.hypot(dx, dy, dz), hazy = Math.max(sky.fog, sky.rain * 0.7, sky.snowing || 0);
  if (D > o.see * (lows ? 0.75 : 1) * (1 - hazy * 0.75) || dy < -D * 0.5) return false;
  if (o.kind === 'high' && sky.cloud > 0.7) return false; // (above the overcast)
  const near = o.k === 's' && D < 420, s = near ? 1 : Math.min(1, lim / D), key = o.id; let e = shown.get(key);
  if (!e || e.near !== near) { if (e) put(key, e); const kk = near ? 'near' + o.col : o.k + (o.al || o.col); let g = pool[kk]?.pop();
    if (!g) { if (near) g = planeMesh(TYPES.find((q) => q.name === 'Prop plane'), o.col); else { g = new THREE.Group(); g.add(new THREE.Mesh(o.k === 's' ? smallGeo() : planeGeo(o.k, 2).body, o.k === 's' ? smallMat(o.col) : clear(planeMat(o.k, o.al), o.k + o.al))); if (o.kind === 'high') { const q = new THREE.Mesh(trailGeo(), trailMat()); q.matrixAutoUpdate = false; q.frustumCulled = false; q.renderOrder = 3; g.userData.trail = q; } } }
    e = { g, kk, near }; shown.set(key, e); group.add(g); if (g.userData.trail) group.add(g.userData.trail); }
  const g = e.g, m = near ? g.userData.body : g.children[0]; e.seen = t; e.o = o; e.D = D;
  g.position.set(p.x + dx * s, p.y + dy * s, p.z + dz * s); g.scale.setScalar(s * (near ? 1 : 1 + Math.min(1.6, D / 4000))); g.rotation.y = o.h; m.rotation.set(-o.pitch, 0, -o.roll, 'YXZ'); if (near && g.userData.prop) g.userData.prop.rotation.z += dt * 50;
  if (!near && o.k !== 's') { const l = D < 260 ? 0 : D < 700 ? 1 : 2; if (e.l !== l) { e.l = l; m.geometry = planeGeo(o.k, l).body; } }
  const q = g.userData.trail; // the trail: a ribbon turned to face you
  if (q) { const len = 3400 * s * o.trail, w = 30 * s; q.visible = o.trail > 0.05; Z.set(Math.sin(o.h), 0, Math.cos(o.h)); V.set(dx, dy, dz).normalize(); X.crossVectors(Z, V).normalize(); Y.crossVectors(Z, X); q.matrix.makeBasis(X.multiplyScalar(w), Y, Z.multiplyScalar(len)).setPosition(g.position.x - Math.sin(o.h) * 14 * s, g.position.y, g.position.z - Math.cos(o.h) * 14 * s); q.matrixWorldNeedsUpdate = true; }
  // lights: steady red / green / white, a red beacon and a white flash (you see the flash by day as well, faintly)
  const c = Math.cos(o.h), n = Math.sin(o.h), S = SPAN[o.k] * s, at = (l, f, u) => V.set(g.position.x + l * c + f * n, g.position.y + u * s, g.position.z - l * n + f * c), b = 0.25 + night * 0.75, z = Math.max(0.35, Math.min(1, 1800 / D)), id = hash(o.id.length * 7 + (o.k.charCodeAt(0) + (parseInt(o.id, 10) || 0) * 13)), q1 = (t + id * 3) % 1.25;
  if (night > 0.12) { dot(at(S, 0, 2), RED.map((v) => v * b), 4.5 * z); dot(at(-S, 0, 2), GRN.map((v) => v * b), 4.5 * z); dot(at(0, -S, 2), WHT.map((v) => v * b * 0.7), 4 * z); }
  if (q1 < 0.1) dot(at(0, 0, 1), RED.map((v) => v * b), 7 * z); if ((q1 > 0.6 && q1 < 0.66) || (q1 > 0.74 && q1 < 0.8)) dot(at(0, 0, 2), WHT.map((v) => v * b), 8 * z);
  if (o.land) { const f = Math.max(0, -(dx * n + dz * c) / D) ** 4; if (f > 0.05) dot(at(0, S * 0.3, 1), WARM.map((v) => v * f * (0.45 + 0.55 * night)), 13 * Math.max(0.5, z)); }
  return true;
}
function put(key, e) { group.remove(e.g); if (e.g.userData.trail) group.remove(e.g.userData.trail); (pool[e.kk] ||= []).push(e.g); shown.delete(key); }

export function updateOver(dt, t, cam, night) {
  if (!C) return; const p = cam.position; if (!group) { group = new THREE.Group(); group.name = 'overflights'; C.scene.add(group); group.add((dots = makeDots(ND))); }
  const under = p.y < -60; group.visible = !under; if (under) return; nd = 0; const lim = cam.far * 0.72;
  trailMat().uniforms.a.value = (0.62 - night * 0.5) * (1 - sky.cloud * 0.6); trailMat().uniforms.col.value.setRGB(1, 1 - sky.dusk * 0.22, 1 - sky.dusk * 0.4).multiplyScalar(1 - night * 0.6); dotMat().uniforms.px.value = Math.max(1, C.height() / 800);
  for (let i = 0; i < LANES.length; i++) show(lane(i, t, (states[i] ||= {})), p, lim, night, t, dt);
  const d = pattern(t, (states[90] ||= {})); d.land = d.up < 200; show(d, p, lim, night, t, dt);
  { const me = C.me(); if (d.up < 3 && !me.veh && !me.dead && Math.hypot(me.x - d.x, me.z - d.z) < 3 && Math.abs(me.y - d.y) < 3 && t > (d.hitT || 0)) { d.hitT = t + 2; C.knock(Math.sin(d.h) * 14, 3, Math.cos(d.h) * 14); C.hurt(60, 'a light aircraft'); } }
  // the timetable's airliners out of traffic.js's reach
  for (const f of FL.active(t)) {
    if (live.has(f.n) || gone.has(f.n)) continue; const o = FL.where(f, t, fl.get(f.n) || {}); if (!o || o.g) continue; fl.set(f.n, o);
    o.id = 'f' + f.n; o.kind = 'liner'; o.k = f.k; o.al = f.al; o.see = 15000; o.up = o.y; o.y += 2.3; o.land = o.up < 760; o.trail = 0; show(o, p, lim, night, t, dt);
  }
  if (fl.size > 24) fl.clear();
  for (const [k, e] of [...shown]) if (e.seen !== t) put(k, e);
  const g = dots.geometry; g.setDrawRange(0, nd); dots.visible = nd > 0; if (nd) for (const k of ['position', 'lamp']) g.attributes[k].needsUpdate = true;
  // the sound of the nearest few: a drone overhead from the light ones, a far rumble from the high ones
  const L = [...shown.values()].filter((e) => e.D < (e.o.kind === 'high' ? 5200 : e.o.kind === 'small' ? 1500 : 3000)).sort((a, b) => a.D - b.D).slice(0, 3);
  for (const e of L) { const o = e.o, prop = o.k === 's' || o.k === 'c', hi = o.kind === 'high', max = hi ? 5200 : prop && o.k === 's' ? 1500 : 2600; snd.emit('ov' + o.id, prop ? 'eng_plane' : 'eng_jet', { x: o.x, y: o.y, z: o.z, vx: Math.sin(o.h) * o.v, vz: Math.cos(o.h) * o.v, vol: (hi ? 0.2 : prop ? 0.5 : 0.5) * Math.max(0, 1 - e.D / (max * 1.15)), rate: hi ? 0.55 : o.k === 's' ? 0.95 : 0.85, cut: hi ? 420 : prop ? 1700 : 1400, max }); }
}
export const overAll = () => [...shown.values()].map((e) => ({ id: e.o.id, k: e.o.k, kind: e.o.kind, D: Math.round(e.D) })); // (for checks)
export const at = (id) => shown.get(id)?.o;
