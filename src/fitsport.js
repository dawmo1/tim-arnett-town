// What the sports are played with, for every place that has them: bowling lanes with their pins, ball returns and seats, a
// pool table with real pockets and its balls, a dartboard to regulation, cues, darts, balls. The fixed pieces go into a
// room's Fit (fit.js); the pieces that move in a game are plain meshes on `sportMat` (colours on their vertices).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plainShapes } from './matlib.js';
import { lineMat } from './minigames/stage.js';
import { PIN_PROFILE, SPOTS, LANE, HALF, GUT_W, GUT_D, BALL_R, DECK_END } from './minigames/pins.js';
const PI = Math.PI, _c = new THREE.Color();

export const sportMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.02, side: THREE.DoubleSide }); sportMat.name = 'sport';
const mapMats = new Map(), mapMat = (k, make, { glow = 0, ...o }) => { let m = mapMats.get(k); if (!m) { mapMats.set(k, (m = new THREE.MeshStandardMaterial({ map: make(), metalness: 0, ...o }))); if (glow) { m.emissive.setHex(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = glow; } } return m; }; // (glow: lit a little by itself, as under its own lamp)
export const warmMats = () => { const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); return [sportMat, lineMat, new THREE.MeshStandardMaterial({ map, roughness: 0.2 }), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff })]; };
const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// a geometry with a colour on each vertex: col = a colour, or (x, y, z) => colour
export function tint(g, col) { if (g.index) g = g.toNonIndexed(); const P = g.attributes.position, C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { _c.set(typeof col === 'function' ? col(P.getX(i), P.getY(i), P.getZ(i)) : col); C[i * 3] = _c.r; C[i * 3 + 1] = _c.g; C[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); return g; }
export const join = (a) => mergeGeometries(a, false);
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), seg);

// ---------- bowling ----------
// Every lane is described from its foul line: { x, y, z, a } = the middle of the foul line at the lane's top, a = the way
// down the lane (world heading). In a lane's own frame (F.at(x, z, a + PI)) +x is the bowler's right and -z is down the lane.
const pinGeos = {};
export function pinGeo(hi) { return (pinGeos[hi] ||= (() => { const pr = hi ? PIN_PROFILE : PIN_PROFILE.filter((_, i) => i === 0 || i === 16 || [1, 5, 6, 8, 10, 13].includes(i)), g = lathe(pr, hi ? 24 : 7), r = (y, d) => lathe([[y < 0.27 ? 0.0246 : 0.0244, y], [0.0262, y + d / 2], [y < 0.27 ? 0.0238 : 0.0252, y + d]], hi ? 24 : 8); return join([tint(g, 0xf7f5ec), tint(r(0.248, 0.012), 0xc4202a), tint(r(0.279, 0.012), 0xc4202a)]); })()); }
// The pins standing on every lane that nobody plays on, as one mesh; .lane(i, show) puts one lane's away.
export function standingPins(lanes, cx, cy, cz) {
  const base = pinGeo(false), n = base.attributes.position.count, N = n * 10 * lanes.length, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), C = new Float32Array(N * 3), B = base.attributes; let k = 0;
  for (const L of lanes) { const dx = Math.sin(L.a), dz = Math.cos(L.a); for (const s of SPOTS) { const x = L.x - dz * s.x + dx * s.z - cx, z = L.z + dx * s.x + dz * s.z - cz, y = L.y - cy; for (let i = 0; i < n; i++, k += 3) { P[k] = B.position.getX(i) + x; P[k + 1] = B.position.getY(i) + y; P[k + 2] = B.position.getZ(i) + z; for (let a = 0; a < 3; a++) { Q[k + a] = B.normal.array[i * 3 + a]; C[k + a] = B.color.array[i * 3 + a]; } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const idx = new Uint32Array(N); for (let i = 0; i < N; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, sportMat), per = n * 10; m.userData.lane = (i, show) => { for (let j = 0; j < per; j++) idx[i * per + j] = show ? i * per + j : i * per; g.index.needsUpdate = true; }; return m;
}
const BALLS = [0x1650b4, 0xb51f2a, 0x5b2390, 0xd9791a, 0x15803f, 0x15151b, 0xc91f73, 0x0f93a6, 0x7d1522, 0x3333b0];
export function bowlBall(i = 0) {
  const c1 = new THREE.Color(BALLS[i % 10]), c2 = c1.clone().multiplyScalar(0.35).lerp(new THREE.Color(0xffffff), 0.12), t = new THREE.Color();
  const s = tint(new THREE.SphereGeometry(BALL_R, plainShapes ? 24 : 40, plainShapes ? 16 : 28), (x, y, z) => { const q = Math.sin(x * 46 + Math.sin(z * 38) * 2.2) + Math.sin(y * 52 + x * 30 + Math.sin(z * 25) * 1.6); return t.copy(c1).lerp(c2, Math.max(0, Math.min(1, 0.5 + q * 0.38))); });
  const parts = [s]; for (const [a, b, r] of [[-0.12, 0.14, 0.0125], [0.12, 0.14, 0.0125], [0, -0.42, 0.015]]) { const h = new THREE.CircleGeometry(r, 16); h.rotateX(-PI / 2).translate(0, BALL_R + 0.0007, 0).rotateX(b).rotateZ(a); parts.push(tint(h, 0x050506)); }
  const m = new THREE.Mesh(join(parts), sportMat); m.castShadow = true; return m;
}
export const ballColor = (i) => BALLS[i % 10];
// one lane from the foul line to the pit, drawn in its own frame. side: half the pitch to the next lane (what's between
// the gutters is the cap with its light line)
export function lane(F, { half = 1, led = 0x2ee6ff, wood = 0xd2a468, no = 0 } = {}) {
  const len = DECK_END, zc = -len / 2, bev = { bevel: 0 };
  F.box(0, -0.05, zc, HALF * 2, 0.1, len, 'woodFloor', wood, { bevel: 0.003 });
  for (const s of [-1, 1]) {
    const gx = s * (HALF + GUT_W / 2);
    F.geo(new THREE.CylinderGeometry(GUT_W / 2 + 0.004, GUT_W / 2 + 0.004, len, plainShapes ? 6 : 10, 1, true, -PI / 2, PI).rotateX(PI / 2).scale(-1, 0.66, 1), gx, 0, zc, 'powder', 0x33353d);
    const x0 = HALF + GUT_W, w = half - x0; if (w > 0.03) { F.box(s * (x0 + w / 2), -0.02, zc, w, 0.12, len, 'powder', 0x1b1a30, { bevel: 0.006 }); F.glowBox(s * (x0 + Math.min(0.06, w / 2)), 0.044, zc, 0.022, 0.008, len - 0.3, led); }
  }
  F.box(0, 0.0045, -0.03, HALF * 2, 0.005, 0.05, 'powder', 0x17171a, bev); // the foul line
  const dk = 0x5a2408; // the range finders and arrows a bowler aims with (USBC spots: 7 arrows from 12 to 16 ft, 10 dots at 7 ft)
  for (let k = -3; k <= 3; k++) { const az = -4.88 + Math.abs(k) * 0.29, ax = k * 0.133; for (const s of [-1, 1]) F.box(ax + s * 0.013, 0.0045, az, 0.017, 0.005, 0.15, 'powder', dk, { bevel: 0, ry: s * 0.24 }); }
  for (const x of [-0.4, -0.332, -0.266, -0.2, -0.133, 0.133, 0.2, 0.266, 0.332, 0.4]) F.cyl(x, 0.0045, -2.1, 0.01, 0.005, 'powder', dk, { seg: 8 });
  F.box(0, 0.0045, -(LANE - 0.1 + len) / 2, HALF * 2, 0.005, len - LANE + 0.1, 'wood', 0xd9b67c, bev); // the pin deck
}
// The end of a run of lanes, from x0 to x1 across: the kickbacks, the pit curtain, the machines' masking wall over the
// deck (left for the caller to picture: returns its face { z, y, h }).
export function deckEnd(F, xs, x0, x1, { h = 2.6, col = 0x17142c, glow = 0xffffff } = {}) {
  for (const x of xs) { F.box(x, 0.285, -DECK_END - 0.62, HALF * 2 + GUT_W * 2, 1.01, 0.05, 'fabric', 0x0d0d11); F.box(x, -0.2, -DECK_END - 0.3, HALF * 2 + GUT_W * 2, 0.04, 0.66, 'carpet', 0x111114, { bevel: 0 }); F.lamp(x, 0.95, -LANE - 0.1, 0xfff8ee, 1.5, 1.2).glowBox(x, 1.008, -LANE + 0.17, HALF * 2 + 0.3, 0.03, 0.05, glow); }
  const E = [x0, ...xs.flatMap((x) => [x - HALF - GUT_W, x + HALF + GUT_W]), x1]; for (let i = 0; i < E.length; i += 2) { const w = E[i + 1] - E[i]; if (w > 0.02) F.box((E[i] + E[i + 1]) / 2, 0.42, -DECK_END + 0.35, w, 1.1, 2.0, 'powder', 0x24223a, { bevel: 0.008 }); }
  F.box((x0 + x1) / 2, 1.02 + h / 2, -LANE + 0.2 - 0.95, x1 - x0, h, 1.9, 'powder', col, { bevel: 0 });
  return { z: -LANE + 0.2, y: 1.02 + h / 2, h };
}
// the ball return standing between a pair of lanes, on the approach (origin between the lanes, at the foul line)
export function ballReturn(F, c = 0x221d44, led = 0x2ee6ff, n = 8, off = 0) {
  F.at(0, 2.9, 0, () => {
    F.box(0, 0.3, 0, 0.44, 0.6, 1.7, 'powder', c, { bevel: 0.019 }).box(0, 0.655, 0.04, 0.66, 0.1, 2.05, 'powder', 0x14141a, { bevel: 0.019 }).box(0, 0.78, -0.86, 0.6, 0.42, 0.42, 'powder', c, { bevel: 0.049 }).box(0, 0.76, -0.645, 0.3, 0.26, 0.02, 'rubber', 0x050506, { bevel: 0.006 });
    for (const s of [-1, 1]) { F.rod([s * 0.075, 0.735, -0.62], [s * 0.075, 0.735, 0.98], 0.012, 'steel', null, 8).rod([s * 0.3, 0.77, -0.62], [s * 0.3, 0.77, 1.0], 0.016, 'steel', null, 8).glowBox(s * 0.225, 0.34, 0, 0.012, 0.045, 1.45, led); }
    F.rod([-0.3, 0.77, 1.0], [0.3, 0.77, 1.0], 0.016, 'steel', null, 8);
    for (let k = 0; k < n; k++) F.ball(k % 2 ? 0.125 : -0.125, 0.842, -0.46 + Math.floor(k / 2) * 0.27 + (k % 2) * 0.09, BALL_R, 'marble', BALLS[(k * 3 + off) % 10], { seg: 14, seg2: 9 });
  });
}
// the bowlers' bench round a pair of lanes: seats facing the pins and a table (origin at its middle, facing -z)
export function bowlSeat(F, c = 0xd8327f, c2 = 0x3a2f90) {
  for (const s of [-1, 0, 1]) F.at(s * 0.93, 0, 0, () => { F.box(0, 0.17, 0, 0.9, 0.34, 0.6, 'powder', 0x17142c, { bevel: 0.015 }).box(0, 0.4, -0.03, 0.91, 0.12, 0.66, 'leather', s ? c : c2, { bevel: 0.045 }).box(0, 0.7, 0.29, 0.91, 0.56, 0.13, 'leather', s ? c : c2, { bevel: 0.019, rx: 0.12 }); });
}

// ---------- pool ----------
export const PU = 0.0222, BED = 0.84; // metres a table unit (100 x 50 of them), the cloth's height
const PK = [[-0.4, -0.4, 2.9], [50, -1, 2.25], [100.4, -0.4, 2.9], [100.4, 50.4, 2.9], [50, 51, 2.25], [-0.4, 50.4, 2.9]];
// a table's own frame: x = across (units 0-50), z = along (units 0-100)
export const poolXZ = (x, y) => [(y - 25) * PU, (x - 50) * PU];
let tableGeo = null;
function tableShapes() {
  if (tableGeo) return tableGeo;
  const W = 0.555 + 0.05, D = 1.11 + 0.05, seg = plainShapes ? 5 : 9, C = PK.map(([x, y, r]) => { const p = poolXZ(x, y); return [p[0], p[1], r * PU + 0.004]; }), V = (x, z) => new THREE.Vector2(x, -z);
  // the opening in the rails: the inside rectangle with a bite at each pocket
  const hole = [], push = (x, z) => hole.push(V(x, z)), arc = (c, a0, a1) => { for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; push(c[0] + Math.sin(a) * c[2], c[1] + Math.cos(a) * c[2]); } };
  // corners in order round the table: (-x, -z), (-x, +z), (+x, +z), (+x, -z); between them the side pockets on ±x
  const bite = (c, sx, sz) => { const ax = Math.asin(Math.min(1, (W - Math.abs(c[0])) / c[2])), az = Math.acos(Math.min(1, (D - Math.abs(c[1])) / c[2])); return [Math.atan2(sx * Math.sin(ax), -sz * Math.cos(ax)), Math.atan2(-sx * Math.sin(az), sz * Math.cos(az))]; }; // (where the circle meets the side rail's line, the end rail's line)
  const corner = (sx, sz, fromSide) => { const c = C.find((q) => q[2] > 0.06 && Math.sign(q[0]) === sx && Math.sign(q[1]) === sz); let [a, b] = bite(c, sx, sz); const out = Math.atan2(sx, sz); const n = (v) => { while (v - out > PI) v -= 2 * PI; while (v - out < -PI) v += 2 * PI; return v; }; a = n(a); b = n(b); fromSide ? arc(c, a, b) : arc(c, b, a); };
  const side = (sx, up) => { const c = C.find((q) => q[2] < 0.06 && Math.sign(q[0]) === sx), h = Math.acos((W - Math.abs(c[0])) / c[2]); arc(c, sx * PI / 2 - h * up * sx, sx * PI / 2 + h * up * sx); };
  corner(-1, -1, false); side(-1, -1); corner(-1, 1, true); corner(1, 1, false); side(1, -1); corner(1, -1, true);
  const rr = (w, d, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.absarc(w - r, -d + r, r, -PI / 2, 0); s.lineTo(w, d - r); s.absarc(w - r, d - r, r, 0, PI / 2); s.lineTo(-w + r, d); s.absarc(-w + r, d - r, r, PI / 2, PI); s.lineTo(-w, -d + r); s.absarc(-w + r, -d + r, r, PI, PI * 1.5); return s; };
  const ex = (s, h, b = 0) => { const g = new THREE.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6 }); g.rotateX(-PI / 2); if (b) g.translate(0, b, 0); return g; };
  const rail = rr(0.76, 1.315, 0.07); rail.holes.push(new THREE.Path(hole.slice().reverse()));
  const bed = rr(0.62, 1.175, 0.02); for (const c of C) { const p = new THREE.Path(); p.absarc(c[0], -c[1], c[2] - 0.002, 0, 2 * PI, true); bed.holes.push(p); }
  // the six cushions: the nose shorter than the back, so the jaws open towards the table
  const cush = [], cu = (pts) => { const s = new THREE.Shape(pts.map(([x, z]) => V(x, z))); return ex(s, 0.0435, plainShapes ? 0 : 0.005); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cush.push(cu([[sx * 0.555, sz * 0.053], [sx * 0.555, sz * 1.036], [sx * 0.606, sz * 1.082], [sx * 0.606, sz * 0.043]]));
  for (const sz of [-1, 1]) cush.push(cu([[-0.481, sz * 1.11], [0.481, sz * 1.11], [0.527, sz * 1.161], [-0.527, sz * 1.161]]));
  return (tableGeo = { rail: ex(rail, 0.062, plainShapes ? 0 : 0.009), bed: ex(bed, 0.03), cush, C, plain: plainShapes });
}
const dim = (c, k) => { const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
export function poolTable(F, x, z, ry = 0, felt = 0x1c6a3e, { bare = false, wood = 0x6b3a1e } = {}) { // long along z, 2.63 x 1.52
  if (tableGeo && tableGeo.plain !== plainShapes) tableGeo = null; const T = tableShapes(), dk = dim(wood, 0.62);
  F.at(x, z, ry, () => {
    F.geo(T.bed.clone(), 0, BED - 0.03, 0, 'fabric', felt).geo(T.rail.clone(), 0, 0.826, 0, 'wood', wood); for (const c of T.cush) F.geo(c.clone(), 0, BED - 0.006, 0, 'fabric', dim(felt, 0.86));
    for (const [px, pz, r] of T.C) { // the pockets: a leather bucket under each hole, its collar on the rail
      F.geo(new THREE.CylinderGeometry(r, r * 0.86, 0.15, plainShapes ? 10 : 18, 1, true).scale(-1, 1, 1), px, 0.766, pz, 'leather', 0x0d0b0a).cyl(px, 0.7, pz, r * 0.86, 0.012, 'rubber', 0x050505, { seg: 14 });
      const a = Math.atan2(px, r > 0.06 ? pz : 0), h = r > 0.06 ? 1.75 : 1.05, n = 9, pts = []; for (let i = 0; i <= n; i++) { const q = a - h + 2 * h * i / n; pts.push([px + Math.sin(q) * (r + 0.004), 0.891, pz + Math.cos(q) * (r + 0.004)]); } F.tube(pts, 0.009, 'leather', 0x17120f, plainShapes ? 8 : 11, 5);
    }
    F.box(0, 0.735, 0, 1.36, 0.17, 2.47, 'wood', dk, { bevel: 0.012 }).box(0, 0.64, 0, 1.26, 0.03, 2.36, 'wood', dim(wood, 0.45), { bevel: 0.008 });
    for (const s of [-1, 1]) { for (let i = 1; i < 8; i++) if (i !== 4) F.cyl(s * 0.683, 0.8895, -1.11 + i * 0.2775, 0.0075, 0.005, 'powder', 0xf4ecd8, { seg: 8 }); for (let i = 1; i < 4; i++) F.cyl(-0.555 + i * 0.2775, 0.8895, s * 1.238, 0.0075, 0.005, 'powder', 0xf4ecd8, { seg: 8 });
      for (const t of [-1, 1]) F.lathe([[0.05, 0], [0.07, 0.015], [0.07, 0.04], [0.046, 0.075], [0.06, 0.16], [0.094, 0.36], [0.07, 0.5], [0.058, 0.53], [0.085, 0.56], [0.09, 0.64]], s * 0.52, 0, t * 1.02, 'wood', dk, plainShapes ? 8 : 14).box(s * 0.52, 0.645, t * 1.02, 0.2, 0.05, 0.2, 'wood', dk, { bevel: 0.01 }); }
    for (const s of [-1, 1]) F.box(0, 0.735, s * 1.2395, 0.24, 0.045, 0.012, 'steel', 0xc9a04a, { bevel: 0.004 });
    for (const [q, w] of [[0.72, 0.0065]]) F.cyl(0, BED + 0.003, (q - 0.5) * 100 * PU, w, 0.005, 'powder', 0xe8e4d8, { seg: 8 }); // the foot spot
    if (!bare) rackBalls(F); if (!bare) F.rod([0.3, 0.905, -0.95], [0.42, 0.905, 0.5], 0.0075, 'wood', 0xd8b070, 6);
  }); return F.block(x, z, 0.76, 1.31, 0.88);
}
const PC = [0xf6f3e8, 0xf0b918, 0x1a49b0, 0xcf2027, 0x52247f, 0xef6f14, 0x0e6f35, 0x7a1719, 0x101012];
const RACK = [1, 11, 3, 14, 8, 6, 9, 4, 15, 13, 12, 2, 10, 7, 5];
function rackBalls(F) { const r = 0.0277; let k = 0; F.ball(0.04, BED + r, -0.555, r, 'powder', PC[0], { seg: 11, seg2: 7 }); for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) { const n = RACK[k++], x = (i - row / 2) * r * 2.03, z = 0.488 + row * r * 1.77; F.ball(x, BED + r, z, r, 'powder', n > 8 ? PC[0] : PC[n], { seg: 11, seg2: 7 }); if (n > 8) F.cyl(x, BED + r, z, r + 0.0011, r * 1.05, 'powder', PC[n - 8], { seg: 14, rz: 1.1, ry: i }); } }
// the balls lying on a table nobody's playing on: their own meshes, put away when a game starts
export function idleBalls(Fit, g, x, z, ry, lamps) { const F = new Fit(); if (lamps) F.share(lamps); F.at(x, z, ry, () => rackBalls(F)); return F.done(g, { amb: 0.95 }); }
const ballTex = () => canvasTex(1024, 1024, (c) => {
  for (let n = 0; n < 16; n++) { const x = (n % 4) * 256, y = Math.floor(n / 4) * 256, css = (h) => '#' + h.toString(16).padStart(6, '0'); c.save(); c.beginPath(); c.rect(x, y, 256, 256); c.clip(); c.fillStyle = css(n === 0 || n > 8 ? PC[0] : PC[n]); c.fillRect(x, y, 256, 256); if (n > 8) { c.fillStyle = css(PC[n - 8]); c.fillRect(x, y + 74, 256, 108); }
    if (n) for (const u of [64, 192]) { c.fillStyle = '#f8f5ea'; c.beginPath(); c.ellipse(x + u, y + 128, 21, 42, 0, 0, 7); c.fill(); c.save(); c.translate(x + u, y + 130); c.scale(0.5, 1); c.fillStyle = '#111'; c.font = `800 ${n > 9 ? 46 : 54}px "Barlow Condensed", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 0, 0); c.restore(); }
    else for (const [u, v] of [[64, 128], [192, 128], [128, 30], [10, 226]]) { c.fillStyle = '#c22a30'; c.beginPath(); c.ellipse(x + u, y + v, 5, 9, 0, 0, 7); c.fill(); } c.restore(); }
});
export function poolBall(n) { const g = new THREE.SphereGeometry(1.25 * PU, plainShapes ? 18 : 28, plainShapes ? 12 : 18), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, ((n % 4) + 0.004 + U.getX(i) * 0.992) / 4, 1 - (Math.floor(n / 4) + 1 - (0.004 + U.getY(i) * 0.992)) / 4); const m = new THREE.Mesh(g, mapMat('pool', ballTex, { roughness: 0.09 })); m.castShadow = true; return m; }
// a cue, its tip at the origin and the butt towards +z
export function cue(c = 0x5a1a14) { const g = lathe([[0.001, 0], [0.0058, 0.001], [0.0062, 0.006], [0.0062, 0.0062], [0.0063, 0.03], [0.0064, 0.0302], [0.0092, 0.74], [0.0094, 0.7402], [0.0098, 0.76], [0.0099, 0.7602], [0.0115, 1.0], [0.0115, 1.0002], [0.013, 1.28], [0.013, 1.2802], [0.0142, 1.44], [0.012, 1.455], [0.001, 1.456]], 14); const m = new THREE.Mesh(tint(g, (x, y) => (y < 0.0061 ? 0x3f7fc0 : y < 0.0301 ? 0xf4f0e4 : y < 0.7401 ? 0xdcb67c : y < 0.7601 ? 0xd8c060 : y < 1.0001 ? c : y < 1.2801 ? 0x17171a : c)).rotateX(PI / 2), sportMat); m.castShadow = true; return m; }

// ---------- darts ----------
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]; const BMM = 228; // the board's radius, mm
const boardTex = () => canvasTex(1024, 1024, (g, W) => {
  const C = W / 2, k = C / BMM, ring = (r0, r1, a0, a1, col) => { g.fillStyle = col; g.beginPath(); g.arc(C, C, r1 * k, a0, a1); g.arc(C, C, r0 * k, a1, a0, true); g.closePath(); g.fill(); };
  g.fillStyle = '#0d0d0e'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 20; i++) { const a0 = (i * 18 - 99) * PI / 180, a1 = a0 + PI / 10, e = i % 2 === 0; ring(15.9, 170, a0, a1, e ? '#17171a' : '#e9d9b0'); ring(99, 107, a0, a1, e ? '#b8202a' : '#17713a'); ring(162, 170, a0, a1, e ? '#b8202a' : '#17713a'); }
  ring(0, 15.9, 0, 7, '#17713a'); ring(0, 6.35, 0, 7, '#b8202a');
  for (let i = 0; i < 26000; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 170 * k; g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,200,.09)'; g.fillRect(C + Math.sin(a) * r, C + Math.cos(a) * r, 1.6, 1.6); } // the sisal's grain
  g.strokeStyle = 'rgba(214,218,224,.95)'; g.lineWidth = 2.2; g.shadowColor = '#000'; g.shadowBlur = 3; g.shadowOffsetY = 1.5; for (const r of [6.35, 15.9, 99, 107, 162, 170]) { g.beginPath(); g.arc(C, C, r * k, 0, 7); g.stroke(); }
  for (let i = 0; i < 20; i++) { const a = (i * 18 - 9) * PI / 180; g.beginPath(); g.moveTo(C + Math.sin(a) * 15.9 * k, C - Math.cos(a) * 15.9 * k); g.lineTo(C + Math.sin(a) * 176 * k, C - Math.cos(a) * 176 * k); g.stroke(); }
  g.fillStyle = '#e9ecef'; g.font = '700 74px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ORDER.forEach((n, i) => { const a = i * 18 * PI / 180; g.fillText(n, C + Math.sin(a) * 199 * k, C - Math.cos(a) * 199 * k + 4); });
});
// the board itself (faces +z, its middle at the origin): the fixed one in a room and the one played on are the same
export function dartboard() { const m = new THREE.Mesh(new THREE.CircleGeometry(BMM / 1000, 48), mapMat('board', boardTex, { roughness: 0.85, glow: 0.5 })); m.name = 'dartboard'; return m; }
// a dart, its point at the origin and its flight towards +z
export function dart(c = 0x2f7fff) {
  const b = tint(lathe([[0.0002, 0], [0.0011, 0.004], [0.0011, 0.03], [0.0034, 0.033], [0.0037, 0.05], [0.0034, 0.082], [0.0021, 0.084], [0.0021, 0.128], [0.0005, 0.13]], 10), (x, y) => (y < 0.031 ? 0xc9ced4 : y < 0.083 ? (Math.floor(y * 700) % 2 ? 0x8d9399 : 0xb9bfc6) : 0x17171a)).rotateX(PI / 2), out = [b];
  for (let i = 0; i < 4; i++) { const s = new THREE.Shape([[0, 0.108], [0.012, 0.122], [0.021, 0.128], [0.021, 0.15], [0, 0.155]].map((q) => new THREE.Vector2(...q))), f = new THREE.ShapeGeometry(s); f.rotateX(PI / 2).scale(1, 1, 1).rotateZ(i * PI / 2 + PI / 4); out.push(tint(f, i % 2 ? c : dim(c, 0.8))); }
  const m = new THREE.Mesh(join(out), sportMat); m.castShadow = true; return m;
}
// a board in its cabinet on a wall, front +z, with chalk doors, a rubber mat and the throw line (7 ft 9 1/4 in off the face)
export function dartCabinet(F, { mat = true, wood = 0x2a170d } = {}) {
  F.box(0, 1.73, 0.02, 0.6, 0.86, 0.04, 'wood', wood, { bevel: 0.01 }).cyl(0, 1.73, 0.055, 0.2285, 0.034, 'rubber', 0x111111, { rx: PI / 2, seg: 32 }).geo(new THREE.TorusGeometry(0.2285, 0.006, 6, 32), 0, 1.73, 0.07, 'steel', 0x23252a);
  for (const s of [-1, 1]) F.box(s * 0.52, 1.73, 0.018, 0.42, 0.86, 0.03, 'wood', wood).box(s * 0.52, 1.73, 0.038, 0.35, 0.76, 0.012, 'powder', 0x1b2420, { bevel: 0 });
  if (mat) F.box(0, 0.004, 1.5, 0.62, 0.008, 2.6, 'rubber', 0x1c1d20, { bevel: 0 }); F.box(0, 0.0105, 2.44, 0.62, 0.007, 0.045, 'powder', 0xf4f4f0, { bevel: 0 }).lamp(0, 2.4, 0.8, 0xffdca8, 0.9, 1.3);
  F.box(0, 2.3, 0.3, 0.5, 0.05, 0.09, 'powder', 0x17181b, { bevel: 0.01 }).rod([0, 2.3, -0.04], [0, 2.3, 0.3], 0.012, 'powder', 0x17181b, 6).glowBox(0, 2.272, 0.3, 0.44, 0.008, 0.06, 0xffeccb);
}
export const BOARD_Z = 0.0795, BOARD_Y = 1.73, THROW = 2.37; // the board mesh's place in the cabinet, the throwing distance
// a table and a board somebody can play on. R = the room's { x, y, z, rot }; what they return goes on the spot (venues.js, poolhall.js)
export function playTable(Fit, F, g, R, lx, lz, ry = 0, felt, o = {}) {
  poolTable(F, lx, lz, ry, felt, { ...o, bare: true }); const c = Math.cos(R.rot), s = Math.sin(R.rot), n0 = g.children.length; idleBalls(Fit, g, lx, lz, ry);
  return { x: R.x + lx * c + lz * s, y: R.y, z: R.z - lx * s + lz * c, ry: ry + R.rot, idle: g.children.slice(n0) };
}
export function playBoard(F, g, R, lx, lz, ry, o = {}) {
  F.at(lx, lz, ry, () => dartCabinet(F, o)); const m = dartboard(), c = Math.cos(R.rot), s = Math.sin(R.rot); m.position.set(lx + Math.sin(ry) * BOARD_Z, BOARD_Y, lz + Math.cos(ry) * BOARD_Z); m.rotation.y = ry; g.add(m);
  return { x: R.x + lx * c + lz * s, y: R.y, z: R.z - lx * s + lz * c, h: ry + R.rot, side: o.side || 1 };
}
