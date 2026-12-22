// What stands about the field: the control tower and the big flight-centre hangar beside it, the radar, the windsock, the
// fuel farm, the fire station's rigs, the cargo shed, the tall apron lights, and the vehicle gates in the fence whose arms
// lift for whoever's allowed through. Each group is a Site (two draws), built when you're near and dropped once you're off.
import { tickSock } from '../city/flags.js';
import * as THREE from 'three';
import { Site, siteMat, siteNight, setSiteQuality, flat, glass, cell } from './site.js';
import { fieldY, points } from './field.js';
import { STANDS } from './layout.js';
import { curbCases } from './curb.js';
import { surf } from '../matlib.js';
import { addBoxes, removeBoxes } from '../city/collide.js';
import { STATIC_LAYER, staticChangedIn } from '../shadowcache.js';

let C = null, lamps = null, lampN = 0;
export const initGround = (ctx) => { C = ctx; };
export const setQuality = (q) => setSiteQuality(q);
export const allowed = { fn: () => true }; // security.js: may whoever's at the gate come through?

const PI = Math.PI, WHITE = 0xe6e4dc, GREY = 0x9da2a6, BLUE = 0x12325f, G = (x, z) => fieldY(x, z);
const LAMP = [1, 0.95, 0.84];
const moving = []; // things that turn: { o, fn(t, dt) }

// ---------- the control tower: a white shaft on a two-storey base, the glazed cab leaning out on top ----------
function tower(s, A) {
  const x = 5698, z = 8971, y = G(x, z), H = 27;
  s.box(x, y + 2.7, z, 15, 6.4, 13, 'concrete', WHITE, { bevel: 0.05 }).box(x, y + 6.05, z, 15.5, 0.4, 13.5, 'powder', BLUE); s.solid(x, z, 7.5, 6.5, y - 1, 7.3);
  for (let i = -2; i <= 2; i++) for (const d of [1, -1]) { s.quad(x + i * 2.7, y + 4.5, z + d * 6.53, 1.9, 1.3, d > 0 ? 0 : PI, glass(i + 2)); if (d < 0 || i) s.quad(x + i * 2.7, y + 1.7, z + d * 6.53, 1.9, 1.5, d > 0 ? 0 : PI, glass(i + 3)); }
  s.box(x, y + 1.15, z + 6.55, 1.6, 2.4, 0.14, 'powder', 0x2c3338); s.sign(x, y + 3.2, z + 6.6, 0.5, 0, 'QC INTERNATIONAL TOWER', { bg: '#12325f' });
  for (let k = 0; k < 4; k++) { const a = (k * PI) / 2, c = Math.cos(a), n = Math.sin(a); s.box(x + n * 3.05 + c * 2.55, y + 6 + H / 2, z + c * 3.05 - n * 2.55, 1.2, H, 1.2, 'concrete', WHITE, { ry: a, bevel: 0.12 }); s.box(x + n * 2.75, y + 6 + H / 2, z + c * 2.75, 4.4, H, 0.5, 'concrete', 0xcfccc2, { ry: a, bevel: 0 }); for (let f = 0; f < 8; f++) s.quad(x + n * 3.03, y + 8.4 + f * 3.1, z + c * 3.03, 0.85, 1.7, a, glass(f % 5)); }
  const cy = y + 6 + H; s.box(x, cy + 0.6, z, 8.6, 1.3, 8.6, 'concrete', WHITE, { bevel: 0.2 }); s.box(x, cy + 1.4, z, 10.4, 0.3, 10.4, 'powder', 0x4a5157); for (const d of [-1, 1]) for (const e of [0, 1]) { const a = e ? PI / 2 : 0; for (let i = 0; i < 2; i++) s.box(x + (e ? d * 5.1 : 0), cy + 2.0 + i * 0.5, z + (e ? 0 : d * 5.1), 10.3, 0.05, 0.05, 'steel', GREY, { ry: a, bevel: 0 }); }
  // the cab: eight leaning panes, a dark visor roof, aerials
  const R0 = 3.7, R1 = 4.4, y0 = cy + 1.55, y1 = cy + 5.2, P = [], U = []; const V = (r, a, q) => [x + Math.sin(a) * r, q, z + Math.cos(a) * r];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * PI / 4, b = (i + 1.5) * PI / 4; s.rod(V(R0 + 0.04, a, y0 + 0.9), V(R1 + 0.04, a, y1), 0.07, 'steel', 0xdadde0); const m = (a + b) / 2, r = (R0 + R1) / 2 * Math.cos(PI / 8), w = 2 * R1 * Math.sin(PI / 8); s.box(x + Math.sin(m) * R0 * Math.cos(PI / 8), y0 + 0.45, z + Math.cos(m) * R0 * Math.cos(PI / 8), 2 * R0 * Math.sin(PI / 8), 0.95, 0.16, 'concrete', WHITE, { ry: m, bevel: 0 }); const k = s.P.length / 3, u = cell('towerglass', 64, 64, (g, W, h, gl) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, gl ? '#0c1d18' : '#5c7f88'); q.addColorStop(1, gl ? '#1f3f33' : '#1c2c33'); g.fillStyle = q; g.fillRect(0, 0, W, h); }); void r; void w; void P; void U; for (const [aa, rr, yy, uu, vv] of [[a, R0, y0 + 0.9, u[0], u[1]], [b, R0, y0 + 0.9, u[2], u[1]], [b, R1, y1, u[2], u[3]], [a, R1, y1, u[0], u[3]]]) { const p = V(rr, aa, yy); s.P.push(p[0] - s.ax, p[1], p[2] - s.az); s.N.push(Math.sin(m) * 0.98, -0.18, Math.cos(m) * 0.98); s.U.push(uu, vv); } s.I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  s.cyl(x, y1 + 0.25, z, 5.0, 0.5, 'powder', 0x3a4046, { seg: 8, ry: PI / 8 }); s.cyl(x, y1 + 0.75, z, 4.2, 0.5, 'concrete', WHITE, { seg: 8, ry: PI / 8 }); for (const [a, b, h] of [[1.6, 1.2, 5], [-1.8, -1, 4], [0.4, -2, 6.4]]) s.cyl(x + a, y1 + 1 + h / 2, z + b, 0.05, h, 'steel', GREY, { seg: 5 }); s.ball(x - 0.6, y1 + 1.6, z + 1.4, 0.8, 'powder', 0xf1f1ec, { seg: 16 });
  s.solid(x, z, 3.6, 3.6, y, 34); s.solid(x, z, 5.2, 5.2, cy, 7);
  A.lamps.push([x + 0.4, y1 + 7.6, z - 2, [1, 0.05, 0.03], 2.2, 11, 0]);
}
// ---------- the flight centre: a big white hangar with a row of doors towards the ramp ----------
function hangar(s, A) {
  const x = 5892, z = 8990, hx = 34, hz = 58, y = G(x, z), H = 13.5; // (the ramp's on its north side)
  for (const [cx, cz, w, ry] of [[x, z + hz, hx * 2, 0], [x - hx, z, hz * 2, PI / 2], [x + hx, z, hz * 2, PI / 2]]) { s.box(cx, y + H / 2 - 1, cz, w, H + 2, 0.4, 'corrugated', 0xe9ebec, { ry, bevel: 0 }); s.box(cx, y + 0.5, cz, w + 0.16, 2.6, 0.56, 'concrete', 0xb9b6ac, { ry, bevel: 0 }); s.box(cx, y + H - 1.2, cz, w + 0.12, 1.1, 0.5, 'powder', BLUE, { ry, bevel: 0 }); }
  const n = 8, w = (hx * 2) / n; for (let i = 0; i < n; i++) { const X = x - hx + w * (i + 0.5); s.box(X, y + 4.9, z - hz + (i % 2) * 0.32, w - 0.06, 10.4, 0.24, 'corrugated', 0xd3d7da, { bevel: 0 }); for (let k = 0; k < 3; k++) s.quad(X + (k - 1) * w * 0.3, y + 7.6, z - hz + (i % 2) * 0.32 - 0.135, w * 0.26, 1.5, PI, glass((i + k) % 5)); }
  s.box(x, y + 11.8, z - hz, hx * 2 + 0.3, 3.4, 0.5, 'corrugated', 0xe9ebec, { bevel: 0 }); s.sign(x, y + 11.9, z - hz - 0.3, 2.0, PI, 'QUAD CITY FLIGHT CENTER', { bg: '#e9ebec', fg: '#12325f', h: 80, lit: 'text' });
  // the roof: two shallow slopes
  for (const d of [-1, 1]) s.box(x + d * hx / 2, y + H + 1.15, z, hx + 0.9, 0.25, hz * 2 + 1.2, 'corrugated', 0xaeb4b9, { rz: -d * 0.09, bevel: 0 }); for (const d of [-1, 1]) { const g = new THREE.BufferGeometry(); const P = [-hx, 0, 0, hx, 0, 0, 0, 3, 0]; g.setAttribute('position', new THREE.Float32BufferAttribute(d < 0 ? [P[3], 0, 0, P[0], 0, 0, 0, 3, 0] : P, 3)); g.computeVertexNormals(); s.add(g, x, y + H - 0.1, z + d * hz, 'corrugated', 0xe9ebec); }
  s.box(x - hx - 3.6, y + 2.2, z - 20, 7, 5.4, 26, 'concrete', 0xdad8d0).box(x - hx - 3.6, y + 5, z - 20, 7.5, 0.35, 26.6, 'powder', 0x4a5157); for (let i = 0; i < 7; i++) s.quad(x - hx - 7.13, y + 2.6, z - 31 + i * 3.6, 2.6, 1.7, -PI / 2, glass(i % 5));
  s.solid(x, z, hx, hz, y - 1, H + 3); s.solid(x - hx - 3.6, z - 20, 3.5, 13, y - 1, 6.2);
  for (const d of [-24, 0, 24]) A.lamps.push([x + d, y + 11, z - hz - 1.2, LAMP, 2.6, 0, 0]);
}
// ---------- cargo shed at the head of the freight ramp ----------
function cargo(s, A) {
  const x = 5687, z = 7552, hx = 32, hz = 11, y = G(5687, 7575), H = 8.2;
  s.box(x, y + H / 2 - 0.5, z, hx * 2, H + 1, hz * 2, 'corrugated', 0xd9dcdd, { bevel: 0 }).box(x, y + H + 0.2, z, hx * 2 + 0.8, 0.5, hz * 2 + 0.8, 'powder', 0x23314d).box(x, y + 0.6, z, hx * 2 + 0.2, 1.4, hz * 2 + 0.2, 'concrete', 0xb1aea4, { bevel: 0 }); s.solid(x, z, hx, hz, y - 1, H + 1.6);
  for (let i = 0; i < 7; i++) { const X = x - 27 + i * 9; s.quad(X, y + 2.35, z + hz + 0.13, 4.2, 4.5, 0, cell('dock', 128, 128, (g, w, h, gl) => { g.fillStyle = gl ? '#000' : '#eceeef'; g.fillRect(0, 0, w, h); if (gl) return; g.strokeStyle = '#aab0b5'; g.lineWidth = 3; for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(0, k * h / 7); g.lineTo(w, k * h / 7); g.stroke(); } g.fillStyle = '#26313c'; g.fillRect(18, h * 0.32, 34, 12); g.fillRect(76, h * 0.32, 34, 12); g.strokeStyle = '#f2b41a'; g.lineWidth = 8; g.strokeRect(2, 2, w - 4, h - 4); })); s.box(X, y + 0.6, z + hz + 0.25, 4.6, 1.0, 0.3, 'rubber', 0x1c1c1d); A.lamps.push([X, y + 6, z + hz + 0.6, LAMP, 1.3, 0, 0]); }
  s.sign(x - 13, y + 6.7, z + hz + 0.15, 1.5, 0, 'PARCEL PILOT AIR CARGO', { bg: '#23314d', fg: '#9ad14b' }); s.sign(x + 18, y + 6.7, z + hz + 0.15, 1.2, 0, 'GRAVY BOAT FREIGHT', { bg: '#6b4326', fg: '#f3e6c8' });
  // pallets and containers waiting on the ramp
  for (let i = 0; i < 9; i++) { const X = x - 27 + (i % 9) * 6.6 + (i % 2), Z = z + hz + 6.5 + (i % 3) * 0.6; if (Math.abs(X - 5662) < 5 || Math.abs(X - 5712) < 5) continue; if (i % 3 === 1) { s.box(X, G(X, Z) + 0.12, Z, 2.4, 0.16, 3.0, 'steel', 0xa8adb2); for (let k = 0; k < 6; k++) s.box(X + ((k % 2) - 0.5) * 1.1, G(X, Z) + 0.6 + (k >> 2) * 0.8, Z + ((k >> 1) % 2 - 0.5) * 1.3, 1.05, 0.78, 1.2, 'wood', 0xb58a58, { ry: 0.04 * k }); } else { s.box(X, G(X, Z) + 0.95, Z, 2.2, 1.7, 1.9, 'steel', 0xc3c8cc, { bevel: 0.03 }); s.box(X, G(X, Z) + 0.95, Z + 0.96, 1.8, 1.3, 0.03, 'fabric', i % 2 ? 0x2c4f8a : 0x59626b, { bevel: 0 }); } s.solid(X, Z, 1.2, 1.4, G(X, Z), 1.8); }
}
// ---------- the fuel farm: three white tanks in a bund, pumps and pipework ----------
function fuel(s) {
  const x = 6339, z = 7833, y = G(x, z); for (let i = 0; i < 3; i++) { const X = x - 11 + i * 11; s.cyl(X, y + 4, z, 4.3, 8, 'powder', 0xf1f1ec, { seg: 28 }).cyl(X, y + 8.15, z, 4.35, 0.5, 'powder', 0xdfe0da, { r2: 0.4, seg: 28 }).cyl(X, y + 1.4, z, 4.33, 0.5, 'powder', 0xc0262d, { seg: 28 }); s.solid(X, z, 3.7, 3.7, y, 8); s.rod([X + 3.2, y, z + 3.1], [X + 3.2, y + 8.6, z + 3.1], 0.05, 'steel', GREY); s.rod([X + 3.6, y, z + 2.7], [X + 3.6, y + 8.6, z + 2.7], 0.05, 'steel', GREY); for (let k = 1; k < 20; k++) s.rod([X + 3.2, y + k * 0.42, z + 3.1], [X + 3.6, y + k * 0.42, z + 2.7], 0.025, 'steel', GREY, 4); s.rod([X, y + 0.5, z + 4.2], [X, y + 0.5, z + 9], 0.13, 'powder', 0xd8d8d2); }
  s.sign(x, y + 5.2, z + 4.5, 0.9, 0, 'JET A', { bg: '#1b1b1b', fg: '#fff' }); for (const d of [-1, 1]) { s.box(x, y + 0.4, z + d * 6.4, 36, 1.0, 0.3, 'concrete', 0xb9b6ac); s.solid(x, z + d * 6.4, 18, 0.15, y, 0.9); s.box(x + d * 18, y + 0.4, z, 0.3, 1.0, 13, 'concrete', 0xb9b6ac); s.solid(x + d * 18, z, 0.15, 6.4, y, 0.9); }
  s.rod([x - 13, y + 0.5, z + 9], [x + 13, y + 0.5, z + 9], 0.16, 'powder', 0xd8d8d2); s.box(x, y + 1.1, z + 9.6, 3, 2.2, 1.4, 'powder', 0x4a5157); s.solid(x, z + 9.6, 1.5, 0.7, y, 2.2); s.sign(x, y + 1.5, z + 10.32, 0.5, 0, 'FUEL FARM · NO SMOKING', { bg: '#c0262d' });
}
// ---------- the fire station: rigs behind red doors, facing the taxiway ----------
function fire(s, A) {
  const x = 6674, z = 8027, y = G(x, z), H = 6.6, hx = 15, hz = 9; s.box(x, y + H / 2 - 0.5, z, hx * 2, H + 1, hz * 2, 'brick', null).box(x, y + H + 0.2, z, hx * 2 + 0.7, 0.45, hz * 2 + 0.7, 'powder', 0x4a5157); s.solid(x, z, hx, hz, y - 1, H + 1.6);
  for (let i = 0; i < 4; i++) { const X = x - 10.5 + i * 7; s.quad(X, y + 2.4, z + hz + 0.06, 5.2, 4.8, 0, cell('firedoor', 128, 128, (g, w, h, gl) => { g.fillStyle = gl ? '#1a0405' : '#b3202a'; g.fillRect(0, 0, w, h); g.strokeStyle = gl ? '#000' : '#7d141b'; g.lineWidth = 3; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(0, k * h / 6); g.lineTo(w, k * h / 6); g.stroke(); } g.fillStyle = gl ? '#c98f4b' : '#24303a'; for (let k = 0; k < 4; k++) for (let j = 1; j < 3; j++) g.fillRect(8 + k * 30, j * h / 6 + 4, 22, 13); })); A.lamps.push([X, y + 5.6, z + hz + 0.5, LAMP, 1.2, 0, 0]); }
  s.sign(x, y + 5.7, z + hz + 0.08, 0.85, 0, 'AIRPORT FIRE RESCUE', { bg: '#7a1118' }); s.box(x + hx - 3, y + 8.6, z - 4, 4, 5, 4, 'brick', null).box(x + hx - 3, y + 11.2, z - 4, 4.5, 0.4, 4.5, 'powder', 0x4a5157);
  s.box(x, y - 0.02, z + hz + 9, 30, 0.12, 18, 'concrete', 0x8f8b82, { bevel: 0 }); s.box(x + hx + 5, y + 1.9, z + 1, 10, 4.8, 13, 'brick', null).box(x + hx + 5, y + 4.4, z + 1, 10.6, 0.4, 13.6, 'powder', 0x4a5157); s.solid(x + hx + 5, z + 1, 5, 6.5, y - 1, 5.6); // (the apron in front; the crew's wing)
  // the crash tender out front
  const X = x - 3.5, Z = z + 19, yy = G(X, Z); const Y = 0xb7d334, GL = 0x131a20; s.box(X, yy + 2.0, Z - 1.5, 2.9, 2.0, 5.8, 'powder', Y, { bevel: 0.08 }).box(X, yy + 1.0, Z, 2.7, 0.4, 8.8, 'steel', 0x2b2e31).box(X, yy + 1.75, Z + 3.0, 2.9, 1.3, 2.7, 'powder', Y, { bevel: 0.1 }).box(X, yy + 2.75, Z + 2.9, 2.7, 0.95, 2.4, 'powder', GL, { bevel: 0.08 }).box(X, yy + 3.3, Z + 2.8, 2.8, 0.18, 2.6, 'powder', 0xf4f4f0, { bevel: 0.05 }).box(X, yy + 3.48, Z + 3.5, 1.9, 0.16, 0.36, 'powder', 0x2f6bff).box(X, yy + 1.2, Z + 4.45, 2.95, 0.55, 0.3, 'powder', 0x24282c).box(X, yy + 1.35, Z - 0.6, 2.96, 0.28, 7.4, 'powder', 0xf4f4f0, { bevel: 0 });
  for (const d of [-1, 1]) { for (const b of [0.95, 2.95, 4.05]) s.box(X + d * 1.33, yy + 2.75, Z + b, 0.1, 1.0, 0.12, 'powder', Y, { bevel: 0 }); for (let i = 0; i < 3; i++) s.box(X + d * 1.46, yy + 2.15, Z - 3.3 + i * 1.7, 0.03, 1.2, 1.5, 'steel', 0xaeb4b9, { bevel: 0 }); s.box(X + d * 1.0, yy + 1.25, Z + 4.62, 0.4, 0.22, 0.04, 'powder', 0xfff4d0, { bevel: 0 }); s.box(X + d * 1.6, yy + 2.6, Z + 4.0, 0.1, 0.5, 0.2, 'powder', GL); s.cyl(X + d * 1.0, yy + 3.12, Z - 1.5, 0.05, 5.2, 'steel', GREY, { rx: PI / 2, seg: 6 }); } s.cyl(X, yy + 3.55, Z + 2.1, 0.09, 1.7, 'steel', 0xc0262d, { rx: 1.35, seg: 10 }).cyl(X, yy + 3.3, Z + 1.35, 0.25, 0.5, 'steel', GREY, { seg: 12 }); for (const a of [-1.3, 1.3]) for (const b of [-2.6, -1.0, 2.6]) s.cyl(X + a, yy + 0.7, Z + b, 0.7, 0.5, 'rubber', 0x18181a, { rz: PI / 2 }); s.solid(X, Z, 1.5, 4.4, yy, 3.4); s.sign(X + 1.52, yy + 1.35, Z - 0.8, 0.24, PI / 2, 'QC AIRPORT FIRE', { bg: '#f4f4f0', fg: '#7a1118' }); s.sign(X - 1.52, yy + 1.35, Z - 0.8, 0.24, -PI / 2, 'QC AIRPORT FIRE', { bg: '#f4f4f0', fg: '#7a1118' });
}
// ---------- radar and windsock ----------
function radar(s, A, g) {
  const x = 6500, z = 8560, y = G(x, z); for (const [a, b] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) s.rod([x + a, y - 0.3, z + b], [x + a * 0.6, y + 14, z + b * 0.6], 0.14, 'steel', 0xd9402a); for (let i = 0; i < 5; i++) { const q = 2.2 - 0.88 * i / 5, r = 2.2 - 0.88 * (i + 1) / 5, h = i * 2.8, e = h + 2.8; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { s.rod([x + a * q, y + h, z + b * q], [x + c * r, y + e, z + d * r], 0.06, 'steel', i % 2 ? 0xf1f1ec : 0xd9402a, 4); s.rod([x + a * r, y + e, z + b * r], [x + c * r, y + e, z + d * r], 0.06, 'steel', 0xf1f1ec, 4); } } s.box(x, y + 14.1, z, 3.8, 0.2, 3.8, 'plate', null); s.box(x + 6, y + 1.3, z, 4, 3, 3, 'concrete', 0xdad8d0); s.solid(x, z, 2.2, 2.2, y, 14); s.solid(x + 6, z, 2, 1.5, y, 2.8);
  const d = new Site(0, 0); d.box(0, 0.6, 0, 0.9, 1.2, 0.9, 'powder', GREY); for (let i = 0; i < 9; i++) d.box((i - 4) * 0.72, 2.2, -0.35 + Math.abs(i - 4) ** 2 * 0.035, 0.74, 2.0, 0.09, 'powder', 0xe9682a, { ry: -(i - 4) * 0.09, bevel: 0 }); d.rod([0, 1.4, 0], [0, 1.9, 1.6], 0.06, 'steel', GREY); d.box(0, 1.95, 1.6, 1.4, 0.3, 0.3, 'powder', GREY); const m = d.mesh(); m.position.set(x, y + 14.2, z); g.add(m); m.userData.move = 1; moving.push({ o: m, g, fn: (t) => { m.rotation.y = -(t * 1.3) % (PI * 2); } });
  const wx = 6054, wz = 8641, wy = G(wx, wz); sock(s, g, wx, wy, wz); A.lamps.push([wx, wy + 7.4, wz, LAMP, 1.4, 0, 0]);
}
export function sock(s, g, x, y, z) {
  s.cyl(x, y + 3.5, z, 0.08, 7, 'steel', 0xd9402a, { seg: 6 }); s.solid(x, z, 0.12, 0.12, y, 7); const q = new Site(0, 0); for (let i = 0; i < 6; i++) q.cyl(0, 0, 0.35 + i * 0.6, 0.42 - i * 0.05, 0.62, 'fabric', i % 2 ? 0xf5f5f0 : 0xf2571a, { r2: 0.37 - i * 0.05, rx: PI / 2, seg: 10 }); const m = q.mesh(false); m.position.set(x, y + 6.9, z); g.add(m); m.userData.move = 1; m.rotation.order = 'YXZ'; moving.push({ o: m, g, fn: (t) => { const k = tickSock(m, 'z'); m.rotation.x = (1 - k) * 0.95 + Math.sin(t * 1.3) * 0.06; } });
}
// ---------- tall lights round the apron ----------
const MASTS = [[5648, 7700], [5735, 7672], [5790, 7850], [5865, 7905], [5985, 7955], [6062, 7880], [5730, 7560], [6200, 7990], [5650, 8842], [5800, 8842], [5925, 8842]];
function mast(s, A, [x, z]) { const y = G(x, z), H = 19; s.cyl(x, y + H / 2, z, 0.26, H, 'steel', GREY, { r2: 0.15, seg: 8 }).box(x, y + H, z, 3.4, 0.25, 0.4, 'steel', GREY); s.box(x, y + 0.5, z, 1.2, 1.2, 1.2, 'concrete', 0xc8b53a); s.solid(x, z, 0.6, 0.6, y, 19); for (const d of [-1.2, 0, 1.2]) s.box(x + d, y + H - 0.32, z, 0.8, 0.35, 0.7, 'powder', 0x2c3034).under(x + d, y + H - 0.505, z, 0.7, 0.6, 0, flat('#f6f2e4', '#fff3d2')); A.lamps.push([x, y + H - 0.7, z, LAMP, 5.5, 0, 0]); A.pools.push([x, z, 46], [x, z, 24]); }

// ---------- the gates: a booth, a pair of arms, a sign. h: the way in ----------
export const GATES = [
  { id: 'gA', x: 5780.6, z: 7581.7, h: 2.5 - PI, w: 7 }, { id: 'gB', x: 6185, z: 7882.4, h: 0.745, w: 7 }, { id: 'gC', x: 6735.9, z: 7978.2, h: 0.2, w: 7 }, { id: 'gD', x: 6161.2, z: 8940.4, h: PI, w: 7 }, { id: 'gE', x: 5113, z: 7768.4, h: 0.8, w: 7, pub: true },
];
function gate(s, g, G0, q) {
  const { x, z, h, w } = q, y = G(x, z), c = Math.cos(h), n = Math.sin(h), P = (a, b) => [x + a * c + b * n, z - a * n + b * c];
  let [X, Z] = P(w / 2 + 2.4, 0); s.box(X, y + 1.25, Z, 2.2, 2.7, 2.6, 'powder', 0xe8eaea, { ry: h, bevel: 0.04 }).box(X, y + 2.75, Z, 2.9, 0.22, 3.3, 'powder', BLUE, { ry: h }); for (const [a, b, r, l] of [[0, 1.31, 0, 1.7], [0, -1.31, PI, 1.7], [-1.11, 0, -PI / 2, 2]]) { const e = h + r, [u, v] = [X + a * c + b * n, Z - a * n + b * c]; s.quad(u, y + 1.75, v, l, 1.0, e, glass(1)); } s.solid(X, Z, 1.1, 1.3, y - 0.5, 3.4, h);
  for (const d of [-1, 1]) { const [u, v] = P(d * (w / 2 + 0.35), -1.6); s.box(u, y + 0.55, v, 0.42, 1.2, 0.5, 'powder', 0xf2b41a, { ry: h }); s.solid(u, v, 0.25, 0.3, y, 1.2, h); const a = new Site(0, 0), L = w / 2 + 0.2; for (let i = 0; i < 5; i++) a.box(-d * (0.35 + (i + 0.5) * L / 5), 0, 0, L / 5, 0.13, 0.06, 'powder', i % 2 ? 0xf5f5f0 : 0xd0242c, { bevel: 0 }); const m = a.mesh(); m.rotation.y = h; m.position.set(u, y + 1.02, v); g.add(m); m.userData.move = 1; G0.arms.push({ m, d, q, up: 0 }); }
  const [u, v] = P(-(w / 2 + 2.6), -2.5); s.board(u, G(u, v), v, 0.9, h + PI, 'AIRFIELD ACCESS', { bg: '#12325f', sub: q.pub ? 'TENANTS AND VISITORS' : 'BADGE HOLDERS AND TENANTS ONLY', h: 128, w: 420 }, 1.4); q.y = y;
}

// ---------- groups ----------
const GROUPS = [
  { id: 'tower', x: 5790, z: 8975, build: (s, A) => { tower(s, A); hangar(s, A); } }, { id: 'cargo', x: 5687, z: 7560, build: cargo }, { id: 'fuel', x: 6339, z: 7833, build: fuel }, { id: 'fire', x: 6674, z: 8030, build: fire }, { id: 'radar', x: 6280, z: 8600, build: radar },
  { id: 'masts', x: 5870, z: 7780, build: (s, A) => { MASTS.slice(0, 8).forEach((m) => mast(s, A, m)); for (const q of STANDS) A.pools.push([q.x, q.z, q.k === 'n' ? 30 : 22]); } }, { id: 'masts2', x: 5790, z: 8842, build: (s, A) => MASTS.slice(8).forEach((m) => mast(s, A, m)) },
  { id: 'road', x: 5950, z: 7650, near: 700, build: (s) => { // the signs on the way in, the taxi rank, the pay machine at the lot
    const bd = (x, z, h, t, o, H = 0.7, lift = 2) => { s.board(x, G(x, z), z, H, h, t, o, lift); s.solid(x, z, 0.2, 0.2, G(x, z) - 1, 4); }, K = { bg: '#15181b', fg: '#f0b51d' }, L = { bg: '#12325f', fg: '#fff' }, W0 = Math.atan2(-0.795, -0.606);
    bd(5894, 7616.5, W0, 'DEPARTURES  →    ARRIVALS  ↑', K); bd(5990, 7683.6, 0, 'TAXI RANK · FARES ARE FINAL', { bg: '#f0b51d', fg: '#15181b' }, 0.5, 1.7); bd(6028.5, 7647, PI, 'LONG TERM PARKING · $18 A DAY, SORRY', L); bd(5911.5, 7629.5, W0, 'SHORT TERM PARKING  ←', L, 0.6); bd(6052, 7737, PI / 2 + 0.2, 'THANKS FOR FLYING. DRIVE SAFE.', L, 0.6);
    for (const [x, z] of [[5999, 7668], [6024, 7668]]) { const y = G(x, z); s.box(x, y + 0.75, z, 0.5, 1.5, 0.4, 'powder', 0xf0b51d, { bevel: 0.04 }).box(x, y + 1.15, z + 0.21, 0.34, 0.26, 0.03, 'powder', 0x15181b); s.solid(x, z, 0.25, 0.2, y, 1.5); }
    for (const [x, z, h, i] of curbCases()) { const y = 8.02, c = [0x1f2a38, 0x7a1c22, 0x2f5a46, 0x4c4a52, 0xb06a1f][i % 5], H = 0.52 + (i % 3) * 0.09; s.box(x, y + H / 2 + 0.06, z, 0.4, H, 0.25, 'fabric', c, { ry: h, bevel: 0.02 }).box(x, y + H + 0.24, z, 0.22, 0.4, 0.03, 'steel', 0x9aa0a4, { ry: h, bevel: 0 }); }
  } },
  ...GATES.map((q) => ({ id: q.id, x: q.x, z: q.z, near: 420, build: (s, A, g) => gate(s, g, A, q) })),
];
export function addGroup(g) { GROUPS.push(g); }
let poolM = null; // light on the apron under the masts: a soft additive disc, night only
const poolMat = () => (poolM ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main() { q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float k; varying vec2 q; void main() { float r = 1.0 - min(1.0, length(q)); gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * r * r * k * 0.42, 1.0); }' }));
export const warmMats = () => [siteMat(), surf('powder'), poolMat()];
function pools(list, g) { const P = [], U = [], I = []; for (const [x, z, r] of list) { const n = 6, k = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const X = x + (i / n * 2 - 1) * r, Z = z + (j / n * 2 - 1) * r; P.push(X - g.position.x, G(X, Z) + 0.09, Z - g.position.z); U.push(i / n, j / n); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = k + j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); const m = new THREE.Mesh(q, poolMat()); m.renderOrder = 3; g.add(m); g.userData.pool = m; }

let turn = 0;
export function updateGround(dt, t, cam, night) {
  const p = cam.position, far = Math.min(cam.far, 2300); siteNight(night); poolMat().uniforms.k.value = Math.max(0, night - 0.1);
  let changed = false;
  { const Z = GROUPS[(turn = (turn + 1) % GROUPS.length)], d = Math.hypot(Z.x - p.x, Z.z - p.z), near = Math.min(Z.near || 1e9, far * 0.95); // (one a frame)
    if (!Z.g && d < near) { const s = new Site(Z.x, Z.z), A = { lamps: [], pools: [], arms: [] }, g = new THREE.Group(); g.name = 'airport-' + Z.id; g.position.set(0, 0, 0); Z.build(s, A, g); const m = s.mesh(); m.traverse((o) => { if (o.isMesh) o.layers.set(STATIC_LAYER); }); m.name = g.name; g.add(m); if (A.pools.length) { const h = new THREE.Group(); h.position.copy(m.position); g.add(h); pools(A.pools, h); g.userData.pool = h; } C.scene.add(g); if (s.boxes.length) addBoxes('ap-' + Z.id, s.boxes); Z.g = g; Z.A = A; changed = true; staticChangedIn(new THREE.Box3().setFromObject(m)); }
    else if (Z.g && d > near * 1.08 + 60) { C.scene.remove(Z.g); Z.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); removeBoxes('ap-' + Z.id); for (let i = moving.length - 1; i >= 0; i--) if (moving[i].g === Z.g) moving.splice(i, 1); Z.g = null; Z.A = null; changed = true; } }
  if (changed || !lamps) { if (!lamps) { lamps = points(240); lamps.name = 'airport-lamps'; C.scene.add(lamps); } const L = lamps.geometry.attributes; lampN = 0; for (const Z of GROUPS) if (Z.A) for (const [x, y, z, c, s, k, a] of Z.A.lamps) { if (lampN >= 240) break; L.position.setXYZ(lampN, x, y, z); L.lamp.setXYZW(lampN, c[0], c[1], c[2], s); L.kind.setXY(lampN, k, a); lampN++; } for (const k in L) L[k].needsUpdate = true; lamps.geometry.setDrawRange(0, lampN); lamps.visible = lampN > 0; }
  for (const m of moving) m.fn(t, dt);
  for (const Z of GROUPS) if (Z.g) { if (Z.g.userData.pool) Z.g.userData.pool.visible = night > 0.1; if (Z.A.arms.length) arms(Z, dt); Z.tick?.(dt, t, p, night); }
}
// the arms go up for a vehicle that may come through (or on its way out)
function arms(Z, dt) {
  const q = Z.A.arms[0].q, me = C.me(), v = me.veh; let want = false;
  if (v) { const d = Math.hypot(v.x - q.x, v.z - q.z), out = (v.x - q.x) * Math.sin(q.h) + (v.z - q.z) * Math.cos(q.h) > 0; want = d < 14 && (out || q.pub || allowed.fn(v)); }
  if (!want) for (const e of C.vehicles) if (e !== v && e.driver && Math.abs(e.x - q.x) < 13 && Math.abs(e.z - q.z) < 13) { want = true; break; }
  for (const a of Z.A.arms) { if (a.broken) continue; a.up += Math.max(-dt * 0.8, Math.min(dt * 1.1, (want ? 1 : 0) - a.up)); a.m.rotation.set(0, q.h, 0); a.m.rotateZ(-a.d * a.up * 1.4);
    if (v && a.up < 0.4 && Math.abs(v.speed) > 6) { const b = (v.x - q.x) * Math.sin(q.h) + (v.z - q.z) * Math.cos(q.h) + 1.6, l = (v.x - q.x) * Math.cos(q.h) - (v.z - q.z) * Math.sin(q.h); if (Math.abs(b) < 2.4 && Math.abs(l) < q.w / 2 + 1) { a.broken = true; a.m.rotation.x = 1.4; a.m.position.y = q.y + 0.1; C.smash?.(v.x, v.z); } } }
}
