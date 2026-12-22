// The passenger terminal, in its own frame: a runs along the curb (south-east), b towards the ramp, y from the floor
// (FLOOR). ROOMS is the plan (the real building's: ticketing in the long north-west wing, bags at the south-east end, one
// corridor through security to the hub, concourse B to the left and A to the right); the outer walls, the walk-in halls,
// the collision and what's in each room all come from it. The outside is two draws (Site); each room is a Fit of its
// own, built a few milliseconds a frame when you come near and only drawn while you could see into it.
import * as THREE from 'three';
import { Site, siteMat, flat, glass, cell } from './site.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import { addHall, removeHall } from '../interiors.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { STATIC_LAYER, staticChangedIn } from '../shadowcache.js';
import { STANDS } from './layout.js';
import { AIRLINES, board } from './flights.js';
import { surf } from '../matlib.js';
import * as W from '../world.js';

export const FLOOR = 9.2, NAME = 'Quad City International';
const PI = Math.PI, OX = 5863.5, OZ = 7628, CS = 0.7953, SN = 0.6062, ROT = -Math.atan2(SN, CS); // (local x = along the curb)
export const T = (a, b) => [OX + CS * a - SN * b, OZ + SN * a + CS * b];
export const toT = (x, z) => { const dx = x - OX, dz = z - OZ; return [dx * CS + dz * SN, -dx * SN + dz * CS]; };
export const hd = (h) => h + ROT; // a heading in the building's frame as the map's
const BLUE = 0x12325f, WHITE = 0xe8e6de, TAN = 0xc9b697, STEEL = 0x9aa1a7, DARK = 0x33393f;
// id: [a0, a1, b0, b1, ceiling, light]
export const ROOMS = { tick: [0, 122, 0, 33, 6.4], bags: [122, 190, 0, 26, 5.2], sec: [132, 150, 26, 113, 3.7], hub: [130, 170, 113, 141, 5.2], conB: [13.5, 130, 126, 141, 4.2], conA: [170, 238, 122.8, 139.2, 4.2] };
export const DOORS = [30, 62, 100, 160]; // along the curb (b = 0)
const DW = 2.3, DH = 2.9;
const GATES = STANDS.filter((s) => s.bx).map((s) => { const [a, b] = toT(s.bx, s.bz), A = s.id[0] === 'A'; return { id: s.id, a: s.id === 'B15' ? 13.5 : s.id === 'B7' ? 127.5 : a, b: s.id === 'B15' ? 138.5 : b < 130 ? (A ? 122.8 : 126) : A ? 139.2 : 141, side: s.id === 'B15' ? 'w' : b < 130 ? 'n' : 's' }; });

// ---------- the walls: [from, to, height, look], walked clockwise so the outside is on the left ----------
const GL = { sill: 0.9, head: 3.6 };
const WALLS = [
  [[0, 0], [122, 0], 6.8, { sill: 0.12, head: 5.4, bay: 4, doors: DOORS.slice(0, 3) }], [[122, 33], [0, 33], 6.8, { sill: 3.0, head: 5.4, bay: 4.4 }], [[0, 33], [0, 0], 6.8, {}], [[122, 26], [122, 33], 6.8, {}],
  [[122, 0], [190, 0], 5.6, { sill: 0.12, head: 4.4, bay: 4, doors: DOORS.slice(3) }], [[190, 0], [190, 26], 5.6, { sill: 0.9, head: 4.4, bay: 4.3 }], [[190, 26], [150, 26], 5.6, {}], [[132, 26], [122, 26], 5.6, {}],
  [[150, 26], [150, 113], 4.1, { ...GL, head: 3.1, bay: 4.4, from: 46 }], [[132, 113], [132, 26], 4.1, { ...GL, head: 3.1, bay: 4.4, to: 46 }],
  [[130, 113], [132, 113], 5.6, {}], [[150, 113], [170, 113], 5.6, { ...GL, head: 4.4, bay: 4 }], [[170, 113], [170, 122.8], 5.6, {}], [[170, 139.2], [170, 141], 5.6, {}], [[170, 141], [130, 141], 5.6, { sill: 0.4, head: 4.6, bay: 4 }], [[130, 126], [130, 113], 5.6, {}],
  [[13.5, 126], [130, 126], 4.6, { ...GL, bay: 4.2 }], [[130, 141], [13.5, 141], 4.6, { ...GL, bay: 4.2 }], [[13.5, 141], [13.5, 126], 4.6, {}],
  [[170, 122.8], [238, 122.8], 4.6, { ...GL, bay: 4.2 }], [[238, 139.2], [170, 139.2], 4.6, { ...GL, bay: 4.2 }], [[238, 122.8], [238, 139.2], 4.6, { ...GL, bay: 4 }],
];
const roofY = (b) => 7.1 + 2.3 * Math.sin(Math.max(0, Math.min(1, (b + 13) / 47.5)) * PI) - (b < 0 ? 0.5 * (-b / 13) : 0); // the long hall's roof: one sweep from over the curb to the ramp
let S = null; // { root, ext, win, rooms, halls, doors, on }

function bays(w) { // the wall cut into bays: [t0, t1, kind: glass | wall | door]
  const [[a0, b0], [a1, b1], , o] = w, L = Math.hypot(a1 - a0, b1 - b0), out = []; let t = 0;
  const cuts = (o.doors || []).map((d) => [d - a0 - DW, d - a0 + DW]);
  const run = (from, to) => { if (to - from < 0.05) return; if (!o.bay) { out.push([from, to, 'wall']); return; } const lo = o.from !== undefined ? o.from - 26 : 0, hi = o.to !== undefined ? 113 - o.to : L; if (from < lo) { out.push([from, lo, 'wall']); from = lo; } const end = Math.min(to, hi), n = Math.max(1, Math.round((end - from) / o.bay)); for (let i = 0; i < n; i++) out.push([from + (end - from) * i / n, from + (end - from) * (i + 1) / n, 'glass']); if (hi < to) out.push([hi, to, 'wall']); };
  for (const [c, d] of cuts) { run(t, c); out.push([c, d, 'door']); t = d; } run(t, L); return out;
}
// ---------- the outside ----------
function outside(low) {
  const s = new Site(0, 0), w = new Site(0, 0); let v = 0; const base = -2.6;
  for (const wl of WALLS) {
    const [[a0, b0], [a1, b1], h, o] = wl, L = Math.hypot(a1 - a0, b1 - b0), ua = (a1 - a0) / L, ub = (b1 - b0) / L, na = ub, nb = -ua, ry = Math.atan2(na, nb), P = (t, d) => [a0 + ua * t + na * d, b0 + ub * t + nb * d], sill = o.sill ?? h, head = o.head ?? h;
    const slab = (t0, t1, y0, y1, d, th, m, c, op) => { const [x, z] = P((t0 + t1) / 2, d); s.box(x, (y0 + y1) / 2, z, t1 - t0, y1 - y0, th, m, c, { ry, bevel: 0, ...op }); };
    const list = bays(wl); let run = null; const flush = () => { if (run) { slab(run[0], run[1], base, h, 0.18, 0.36, 'siding', WHITE); slab(run[0], run[1], base, 0.95, 0.2, 0.44, 'brick', TAN); run = null; } };
    for (const [t0, t1, k] of list) {
      if (k === 'wall') { if (run) run[1] = t1; else run = [t0, t1]; continue; } flush();
      if (k === 'glass') { slab(t0, t1, base, sill, 0.18, 0.36, sill > 2 ? 'siding' : 'concrete', sill > 2 ? WHITE : 0xc4bfb3); if (sill > 2) slab(t0, t1, base, 0.95, 0.2, 0.44, 'brick', TAN); }
      else { slab(t0, t1, base, 0.0, 0.18, 0.5, 'concrete', 0xc4bfb3); slab(t0, t1, DH, DH + 0.24, 0.18, 0.5, 'powder', BLUE); }
      slab(t0, t1, head, h, 0.18, 0.36, 'siding', WHITE); const y0 = k === 'door' ? DH + 0.24 : sill, [gx, gz] = P((t0 + t1) / 2, 0.12); w.quad(gx, (y0 + head) / 2, gz, t1 - t0, head - y0, ry, glass(v++ % 5, head - y0 > 2.6));
      if (k === 'door') w.quad(gx, DH / 2, gz, t1 - t0, DH, ry, glass(v++ % 5));
      for (const t of [t0, t1]) { const [x, z] = P(t, 0.2); s.box(x, (Math.max(base, k === 'door' ? base : sill) + head) / 2, z, 0.12, head - (k === 'door' ? base : sill), 0.42, 'powder', DARK, { ry, bevel: 0 }); }
      if (head - y0 > 3.4) { const [x, z] = P((t0 + t1) / 2, 0.2); s.box(x, y0 + (head - y0) * 0.38, z, t1 - t0, 0.08, 0.34, 'powder', DARK, { ry, bevel: 0 }); }
    } flush();
    slab(0, L, h, h + 0.42, 0.22, 0.5, 'powder', 0x4a5157); slab(0, L, h - 0.42, h - 0.18, 0.24, 0.46, 'powder', BLUE);
  }
  // roofs: the sweep over the long hall, flat decks on the rest with plant, vents and rooflights
  { const n = low ? 9 : 18, b0 = -13, b1 = 34.4, P = [], q = (b) => roofY(b); for (let i = 0; i < n; i++) { const c = b0 + (b1 - b0) * i / n, d = b0 + (b1 - b0) * (i + 1) / n, y0 = q(c), y1 = q(d), a0 = -1.6, a1 = 122.4; P.push(a0, y0, c, a0, y1, d, a1, y1, d, a0, y0, c, a1, y1, d, a1, y0, c); P.push(a0, y0 - 0.3, c, a1, y1 - 0.3, d, a0, y1 - 0.3, d, a0, y0 - 0.3, c, a1, y0 - 0.3, c, a1, y1 - 0.3, d); for (const [a, f] of [[a0, 1], [a1, 0]]) { const K = [a, y0, c, a, y0 - 0.3, c, a, y1 - 0.3, d, a, y0, c, a, y1 - 0.3, d, a, y1, d]; if (f) P.push(...K); else for (let j = 0; j < 18; j += 9) P.push(...K.slice(j, j + 3), ...K.slice(j + 6, j + 9), ...K.slice(j + 3, j + 6)); } }
    const f = [b0, b1]; for (const c of f) { const y = q(c), a0 = -1.6, a1 = 122.4, K = [a0, y, c, a1, y, c, a1, y - 0.3, c, a0, y, c, a1, y - 0.3, c, a0, y - 0.3, c]; if (c === b0) P.push(...K); else for (let j = 0; j < 18; j += 9) P.push(...K.slice(j, j + 3), ...K.slice(j + 6, j + 9), ...K.slice(j + 3, j + 6)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); s.add(g, 0, 0, 0, 'powder', 0x9ba3a8); for (const a of [-1.6, 122.4]) { const m = [[a, 6.8, 0]]; for (let i = 0; i <= 8; i++) m.push([a, q(i * 4.12) - 0.28, i * 4.12]); m.push([a, 6.8, 33]); const V = []; for (let i = 1; i + 1 < m.length; i++) V.push(...(a > 0 ? [...m[0], ...m[i], ...m[i + 1]] : [...m[0], ...m[i + 1], ...m[i]])); const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(V.map((x, i) => (i % 3 === 0 ? (a > 0 ? 121.98 : 0.02) : x)), 3)); e.computeVertexNormals(); s.add(e, 0, 0, 0, 'siding', WHITE); }
    for (const b of [0.18, 33.18]) for (let i = 0; i < 30; i++) w.quad(2 + i * 4.07, (7.2 + q(b) - 0.32) / 2, b < 1 ? -0.02 : 33.22, 3.95, Math.max(0.1, q(b) - 0.3 - 7.2), b < 1 ? PI : 0, glass((i * 3) % 5)); }
  const flatRoof = (a0, a1, b0, b1, y) => { s.box((a0 + a1) / 2, y - 0.1, (b0 + b1) / 2, a1 - a0, 0.3, b1 - b0, 'gravel', 0xb9b6ae, { bevel: 0 }); };
  flatRoof(122, 190, 0, 26, 5.7); flatRoof(132, 150, 26, 113, 4.15); flatRoof(130, 170, 113, 141, 5.65); flatRoof(13.5, 130, 126, 141, 4.65); flatRoof(170, 238, 122.8, 139.2, 4.65);
  const unit = (a, b, y, k = 1) => { s.box(a, y + 0.75 * k, b, 3.2 * k, 1.5 * k, 2.2 * k, 'steel', 0xc9cdd0, { bevel: 0.04 }).box(a, y + 0.1, b, 3.4 * k, 0.24, 2.4 * k, 'powder', 0x555b60, { bevel: 0 }); for (const d of [-0.8, 0.8]) s.cyl(a + d * k, y + 1.55 * k, b, 0.55 * k, 0.14, 'powder', 0x2c3034, { seg: 14 }); };
  for (const [a, b, y] of [[172, 8, 5.7], [178, 17, 5.7], [160, 20, 5.7], [141, 60, 4.3], [141, 84, 4.3], [140, 120, 5.8], [160, 134, 5.8], [30, 133, 4.8], [56, 134, 4.8], [84, 132, 4.8], [112, 134, 4.8], [190, 131, 4.8], [214, 130, 4.8]]) unit(a, b, y);
  // the drum over the central hall: a ring of glass with the airport's name round it
  s.cyl(136, 7.2, 13, 9.4, 3.2, 'siding', WHITE, { seg: 32 }).cyl(136, 10.1, 13, 10.6, 0.5, 'powder', BLUE, { seg: 32 }).cyl(136, 10.5, 13, 9.6, 0.5, 'powder', 0xd6d9da, { seg: 32 }).cyl(136, 11.1, 13, 6, 1.0, 'powder', 0xd6d9da, { seg: 32, r2: 1 }); for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; w.quad(136 + Math.sin(a) * 9.46, 7.9, 13 + Math.cos(a) * 9.46, 2.3, 1.5, a, glass(i % 5)); }
  s.cyl(136, 17, 13, 0.09, 11, 'steel', 0xdadde0, { seg: 8 }); s.quad(137.7, 20.6, 13, 3.2, 1.9, 0, flag()).quad(137.7, 20.6, 12.98, 3.2, 1.9, PI, flag());
  // the canopy's posts, the curb, bollards, benches, bins
  for (let a = 3; a < 122; a += 8.5) for (const b of [-0.95, -10.6]) { const t = roofY(b) - 0.3; s.cyl(a, (t - 1.2) / 2, b, 0.17, t + 1.2, 'steel', 0xe6e8ea, { seg: 10 }); if (b < -5) for (const d of [-1.7, 1.7]) s.rod([a, t - 2.2, b], [a + d, roofY(b + 0.0) - 0.32, b], 0.07, 'steel', 0xe6e8ea); if (b < -5) block(a, b, 0.2, 0.2, -1.4, 7); }
  s.box(158, 3.7, -3.2, 14, 0.3, 6.2, 'powder', 0xd6d9da).box(158, 3.7, -6.4, 14.2, 0.44, 0.2, 'powder', BLUE); for (const a of [152, 164]) { s.cyl(a, 1.2, -5.8, 0.14, 4.8, 'steel', 0xe6e8ea, { seg: 10 }); block(a, -5.8, 0.2, 0.2, -1.4, 5); }
  // names: over the canopy to the road, on the ramp side, over the doors
  const big = { bg: '#12325f', fg: '#ffffff', h: 110, weight: 800 }, name = 'QUAD CITY INTERNATIONAL AIRPORT'; s.sign(61, 7.35, -13.35, 1.5, PI, name, big); s.box(61, 7.35, -13.2, 17.5, 1.75, 0.2, 'powder', BLUE); s.sign(75, 5.95, 141.55, 1.15, 0, 'WELCOME TO THE QUAD CITIES', { bg: '#e8e6de', fg: '#12325f', h: 90, lit: 'text' }); s.box(75, 5.95, 141.4, 15.6, 1.5, 0.2, 'siding', WHITE); for (const a of [68.5, 81.5]) s.box(a, 5.1, 141.4, 0.16, 0.6, 0.14, 'steel', STEEL);
  for (const [a, t] of [[30, 'DOOR 1 · TICKETING'], [62, 'DOOR 2 · TICKETING'], [100, 'DOOR 3 · TICKETING'], [160, 'DOOR 4 · BAGGAGE CLAIM']]) s.sign(a, DH + 0.72, -0.43, 0.62, PI, t, { bg: '#f0b51d', fg: '#15181b' });
  s.sign(14, 4.2, -10.85, 0.6, PI, 'DEPARTURES', { bg: '#15181b', fg: '#f0b51d' });
  s.sign(172, 2.4, -0.43, 0.8, PI, 'ARRIVALS · TAXIS', { bg: '#15181b', fg: '#f0b51d' });
  for (const g of GATES) { const ry = g.side === 's' ? 0 : g.side === 'n' ? PI : -PI / 2, [x, z] = [g.a + Math.sin(ry) * 0.48, g.b + Math.cos(ry) * 0.48]; s.sign(x + (g.side === 'w' ? 0 : 3.4), 4.35, z + (g.side === 'w' ? -4 : 0), 0.8, ry, g.id, { bg: '#f0b51d', fg: '#15181b', h: 80 }); }
  // curbside things
  for (const a of [14, 46, 80, 114]) { s.box(a, 0.02, -1.35, 2.2, 0.1, 0.5, 'planks', 0x9c6b3f); for (const d of [-0.9, 0.9]) s.box(a + d, -0.35, -1.35, 0.1, 0.8, 0.42, 'steel', DARK); }
  for (const d of DOORS) for (const k of [-3.4, -1.7, 0, 1.7, 3.4]) { s.cyl(d + k, -0.05, -1.75, 0.11, 1.3, 'steel', 0xc9cdd0, { seg: 10 }); block(d + k, -1.75, 0.12, 0.12, -1, 1.6); }
  return { s, w };
}
const flag = () => cell('flag', 96, 58, (g, w, h, gl) => { if (gl) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); return; } for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f4f4f4' : '#b22234'; g.fillRect(0, i * h / 13, w, h / 13 + 1); } g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, w * 0.4, h * 7 / 13); g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) g.fillRect(4 + i * 7, 4 + j * 7, 2.4, 2.4); });
let solids = []; // the building's collision, collected while it's drawn: middle (a, b), half sizes, from the floor, height
const block = (a, b, ha, hb, y0, h, ry = 0, high = false) => { const [x, z] = T(a, b), A = ROT + ry, q = makeBox(x, z, Math.cos(A), -Math.sin(A), ha, hb, FLOOR + y0, h); if (high) q.high = true; solids.push(q); };

// the paving round the building (where the old building's outline stuck out, and the curbside walks), lying on the ground
function paving() {
  const POLY = [[[-1, -2.2], [124, -2.2], [150, -13.5], [183, -26], [193, -6], [205, 19], [153, 42], [128, 62], [121, 34], [-1, 34]]], P = [], I = [], st = 2.5, id = new Map();
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const v = (i, j) => { const k = i * 1000 + j; if (!id.has(k)) { id.set(k, P.length / 3); const a = i * st, b = j * st - 30, [x, z] = T(a, b); P.push(a, W.groundHeight(x, z) - FLOOR + 0.045, b); } return id.get(k); };
  for (let i = -1; i < 84; i++) for (let j = 0; j < 40; j++) if (POLY.some((p) => inside(p, (i + 0.5) * st, (j + 0.5) * st - 30))) { const q = v(i + 1, j), r = v(i + 2, j), t = v(i + 2, j + 1), u = v(i + 1, j + 1); I.push(q, u, r, r, u, t); }
  const p2 = []; for (const i of I) p2.push(P[i * 3] - st, P[i * 3 + 1], P[i * 3 + 2]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g.computeVertexNormals(); return g;
}

// ---------- inside ----------
const seats = (F, x, z, ry, n, c = 0x26303a) => F.at(x, z, ry, () => { const L = n * 0.62; F.plain = true; F.box(0, 0.36, 0, L, 0.05, 0.06, 'steel', STEEL); for (const d of [-L / 2 + 0.25, L / 2 - 0.25]) F.box(d, 0.17, 0, 0.06, 0.34, 0.5, 'steel', STEEL); for (let i = 0; i < n; i++) { const X = -L / 2 + 0.31 + i * 0.62; F.box(X, 0.43, 0.02, 0.54, 0.08, 0.5, 'leather', c); F.box(X, 0.74, -0.25, 0.54, 0.56, 0.07, 'leather', c, { rx: -0.16 }); F.box(X - 0.29, 0.6, 0.02, 0.05, 0.04, 0.4, 'powder', 0x15171a); } F.box(L / 2 - 0.02, 0.6, 0.02, 0.05, 0.04, 0.4, 'powder', 0x15171a); F.plain = false; F.block(0, 0, L / 2, 0.3, 0.6); });
const stanchions = (F, pts) => { for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; F.cyl(x, 0.02, z, 0.17, 0.04, 'steel', STEEL, { seg: 14 }).cyl(x, 0.5, z, 0.028, 0.96, 'steel', STEEL, { seg: 8 }); const n = pts[i + 1]; if (n && !n[2]) F.box((x + n[0]) / 2, 0.93, (z + n[1]) / 2, Math.hypot(n[0] - x, n[1] - z), 0.05, 0.008, 'fabric', BLUE, { ry: -Math.atan2(n[1] - z, n[0] - x), bevel: 0 }); } };
const lights = (F, w, d, h, nx, nz, k = 1) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) F.troffer(-w / 2 + (i + 0.5) * w / nx, h, -d / 2 + (j + 0.5) * d / nz, 2.4, 0.5, 0xfff6e6, k); };
// a skin on the inside of an outer wall: paint under the sill, over the glass and on solid parts; the panes themselves
function innerWall(F, wl, ox, oz, H, col) {
  const [[a0, b0], [a1, b1], , o] = wl, L = Math.hypot(a1 - a0, b1 - b0), ua = (a1 - a0) / L, ub = (b1 - b0) / L, na = ub, nb = -ua, ry = Math.atan2(-na, -nb), P = (t, d) => [a0 + ua * t + na * d - ox, b0 + ub * t + nb * d - oz], sill = o.sill ?? H, head = Math.min(H, o.head ?? H);
  const sheet = (t0, t1, y0, y1) => { if (y1 - y0 < 0.02) return; const [x, z] = P(t0, -0.012); F.sheet([x, y0, z], [ua * (t1 - t0), 0, ub * (t1 - t0)], [0, y1 - y0, 0], 'plaster', col, 1.4); };
  for (const [t0, t1, k] of bays(wl)) { if (k === 'wall') { sheet(t0, t1, 0, H); const [x, z] = P((t0 + t1) / 2, -0.03); F.box(x, 0.08, z, t1 - t0, 0.16, 0.04, 'powder', 0x5c646b, { ry, bevel: 0 }); continue; } if (k === 'glass') sheet(t0, t1, 0, sill); sheet(t0, t1, head, H); const y0 = k === 'door' ? DH + 0.24 : sill, [x, z] = P((t0 + t1) / 2, 0.14); F.pane(x, (y0 + head) / 2, z, t1 - t0, head - y0, ry); }
}
const wallsOf = (id) => { const [a0, a1, b0, b1] = ROOMS[id], e = 0.06; return WALLS.filter(([[p, q], [r, s]]) => [p, r].every((x) => x > a0 - e && x < a1 + e) && [q, s].every((x) => x > b0 - e && x < b1 + e)); };
// flights on a screen: part of one shared picture, drawn again while you're in the building
const BW = 1024, BH = 1024; let bcv = null, btx = null, bmat = null, bAt = 0;
function boardMat() { if (bmat) return bmat; bcv = document.createElement('canvas'); bcv.width = BW; bcv.height = BH; btx = new THREE.CanvasTexture(bcv); btx.colorSpace = THREE.SRGBColorSpace; btx.anisotropy = 4; bmat = new THREE.MeshBasicMaterial({ map: btx }); bmat.name = 'airport-board'; return bmat; }
const hhmm = (at, now, clock) => clock(at - now);
export function drawBoards(t, clock) {
  boardMat(); if (performance.now() - bAt < 4000) return; bAt = performance.now(); const g = bcv.getContext('2d'), F = (p, w = 600) => { g.font = `${w} ${p}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; }; g.fillStyle = '#05080c'; g.fillRect(0, 0, BW, BH);
  const tab = (y0, dep) => { g.fillStyle = dep ? '#f0b51d' : '#5ec8f2'; F(40, 800); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(dep ? 'DEPARTURES' : 'ARRIVALS', 20, y0 + 28); F(22); g.fillStyle = '#7d8a96'; const X = [20, 130, 500, 690, 800]; ['Time', dep ? 'To' : 'From', 'Flight', 'Gate', 'Status'].forEach((s, i) => g.fillText(s, X[i], y0 + 66)); board(t, dep, 8).forEach((r, i) => { const y = y0 + 98 + i * 37; if (i % 2) { g.fillStyle = '#0e151d'; g.fillRect(0, y - 18, BW, 37); } F(31); g.fillStyle = '#ffd98a'; g.fillText(hhmm(r.at, t, clock), X[0], y); g.fillStyle = '#fff'; g.fillText(r.city, X[1], y, 360); g.fillStyle = '#cfd8df'; g.fillText(r.code, X[2], y); g.fillText(r.gate, X[3], y); g.fillStyle = /On time|Arrived|Landed/.test(r.st) ? '#7fe08a' : /Final|closed/.test(r.st) ? '#ff7d6b' : '#ffd23f'; g.fillText(r.st, X[4], y, 215); }); };
  tab(0, true); tab(396, false);
  GATES.forEach((q, i) => { const x = (i % 4) * 256, y = 792 + (i >> 2) * 116, r = board(t, true, 24).find((e) => e.gate === q.id); g.fillStyle = '#0b2347'; g.fillRect(x + 2, y + 2, 252, 112); g.fillStyle = '#f0b51d'; F(46, 800); g.fillText(q.id, x + 12, y + 30); if (r) { g.fillStyle = '#fff'; F(26); g.fillText(r.code + '  ' + hhmm(r.at, t, clock), x + 84, y + 30, 165); F(30, 700); g.fillText(r.city, x + 12, y + 66, 232); g.fillStyle = '#9fe08a'; F(24); g.fillText(r.st, x + 12, y + 96, 232); } });
  btx.needsUpdate = true;
}
const BU = { dep: [0, 1 - 394 / BH, 1, 1], arr: [0, 1 - 790 / BH, 1, 1 - 396 / BH] }; GATES.forEach((q, i) => { const x = (i % 4) * 256, y = 792 + (i >> 2) * 116; BU[q.id] = [(x + 3) / BW, 1 - (y + 113) / BH, (x + 253) / BW, 1 - (y + 3) / BH]; });
class Screens { constructor() { this.P = []; this.U = []; this.I = []; } put(x, y, z, w, h, ry, u) { const c = Math.cos(ry), s = Math.sin(ry), k = this.P.length / 3; for (const [a, b, uu, vv] of [[-1, -1, u[0], u[1]], [1, -1, u[2], u[1]], [1, 1, u[2], u[3]], [-1, 1, u[0], u[3]]]) { this.P.push(x + a * w / 2 * c, y + b * h / 2, z - a * w / 2 * s); this.U.push(uu, vv); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); } mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); return new THREE.Mesh(g, boardMat()); } }
// a big screen hung from the ceiling, both sides
const hung = (F, B, x, z, y, H, w, h, a, b = a, ry = 0) => F.at(x, z, ry, () => { F.box(0, y, 0, w + 0.12, h + 0.12, 0.16, 'powder', 0x14171a); for (const d of [-w * 0.35, w * 0.35]) F.cyl(d, (H + y + h / 2) / 2, 0, 0.02, H - y - h / 2, 'steel', STEEL, { seg: 6 }); const p = (d) => F.pt(0, y, d); let q = p(0.095); B.put(q[0], q[1], q[2], w, h, ry, BU[a] || a); q = p(-0.095); B.put(q[0], q[1], q[2], w, h, ry + PI, BU[b] || b); });
const way = (F, G, x, z, y, H, t, ry = 0, o = {}) => { const w = G.sign(x + Math.sin(ry) * 0.09, y, z + Math.cos(ry) * 0.09, 0.5, ry, t, { bg: '#15181b', fg: '#f0b51d', ...o }); G.sign(x - Math.sin(ry) * 0.09, y, z - Math.cos(ry) * 0.09, 0.5, ry + PI, o.back || t, { bg: '#15181b', fg: '#f0b51d', ...o }); F.box(x, y, z, Math.max(w, 1) + 0.12, 0.6, 0.12, 'powder', 0x15181b, { ry }); for (const d of [-w * 0.35, w * 0.35]) F.cyl(x + Math.cos(ry) * d, (H + y + 0.3) / 2, z - Math.sin(ry) * d, 0.018, H - y - 0.3, 'steel', STEEL, { seg: 6 }); };
const FLOORC = ['terrazzo', 0xd9d5cc];

// each: (F the fittings, G the signs, B the screens, spot(x, z, r, act, title, menu), who(x, z, heading, pose, role), sol(x, z, hx, hz, h))
const FILL = {
  tick(F, G, B, q) { // 122 x 33, the counters along the ramp side
    const H = 6.4, rnd = seed(7), W2 = 61, D2 = 16.5; lights(F, 122, 26, H, 12, 3, 1.1); F.sheet([-W2, 0.004, -3.2], [122, 0, 0], [0, 0, -2.4], 'carpetDeep', 0x2b4a78, 1.6);
    const al = [['QJ', '#5b2a86'], ['CB', '#1f7a3a'], ['AG', '#e2552b'], ['QJ', '#5b2a86']]; al.forEach(([k, c], i) => { const x = -48 + i * 19.5, A = AIRLINES[k], col = parseInt(c.slice(1), 16); F.box(x, 1.9, D2 - 0.12, 17.6, 3.8, 0.12, 'wood', 0xb78f62, { bevel: 0 }).box(x, 4.1, D2 - 0.3, 17.8, 0.8, 0.5, 'powder', col, { bevel: 0.02 }); G.sign(x, 4.1, D2 - 0.56, 0.62, PI, A.n.toUpperCase(), { bg: c, fg: '#fff' });
      for (let j = 0; j < 5; j++) { const X = x - 7 + j * 3.5; F.box(X, 0.54, D2 - 3.6, 1.7, 1.08, 0.7, 'powder', 0xe9e7e1, { bevel: 0.02 }).box(X, 1.1, D2 - 3.6, 1.8, 0.05, 0.84, 'marbleDark', null).box(X, 0.6, D2 - 3.97, 1.5, 0.7, 0.03, 'powder', col, { bevel: 0 }).box(X + 1.75, 0.16, D2 - 3.5, 1.5, 0.3, 1.0, 'steel', 0xaeb4b9); fs.till(F, X - 0.3, 1.12, D2 - 3.5); q.sol(X + 0.6, D2 - 3.55, 1.7, 0.5, 1.15); B.put(X, 2.55, D2 - 0.2, 1.7, 0.75, PI, BU.dep); }
      F.box(x, 0.02, D2 - 2.0, 17.5, 0.03, 0.9, 'rubber', 0x1d1f21); // (the bag belt behind)
      const z0 = D2 - 6.2; stanchions(F, [[x - 6, z0], [x + 4, z0], [x + 4, z0 - 1.6, 1], [x - 4, z0 - 1.6], [x - 6, z0 - 3.2, 1], [x + 4, z0 - 3.2]]); for (const d of [6.4, 7.6]) kiosk(F, B, x + d, z0 - 1.4, q); q.who(x - 7, D2 - 2.7, PI, 'stand', 'office'); q.spot(x, D2 - 4.4, 7.5, 'fly'); });
    hung(F, B, -28, -1, 4.6, H, 5.2, 2.0, 'dep', 'arr'); hung(F, B, 18, -1, 4.6, H, 5.2, 2.0, 'dep', 'arr');
    // the bar and the shop at the south-east end
    F.at(41, D2 - 4.2, PI, () => { fs.barCounter(F, 9, { taps: 5 }); }); F.at(41, D2 - 0.1, PI, () => fs.backBar(F, 8.4, rnd)); q.sol(41, D2 - 4.2, 4.6, 0.55, 1.2); for (let i = 0; i < 7; i++) fs.stool(F, 37.6 + i * 1.15, D2 - 5.2, 0x7a1a22); F.box(41, 4.3, D2 - 3.6, 10.5, 0.7, 0.3, 'wood', 0x4a2a1a); G.sign(41, 4.3, D2 - 3.78, 0.5, PI, 'THE HOLDING PATTERN', { bg: '#3a1f12', fg: '#ffcf7a' }); q.spot(41, D2 - 5.3, 4.6, 'menu', 'The Holding Pattern', 'airport'); q.who(40, D2 - 2.6, PI, 'stand', 'vendor'); q.who(38.8, D2 - 5.0, 0, 'chat', 'traveller'); for (const x of [36.5, 40.5, 44.5]) { fs.roundTable(F, x, D2 - 8, 0.42, 0.75); fs.beerGlass(F, x + 0.1, 0.75, D2 - 8); for (const d of [-1, 1]) fs.chair(F, x + d * 0.75, D2 - 8, -d * PI / 2); q.sol(x, D2 - 8, 0.45, 0.45, 0.8); }
    F.box(54, 4.1, D2 - 6.4, 12, 0.8, 0.3, 'powder', 0x1d6a52); G.sign(54, 4.1, D2 - 6.57, 0.6, PI, 'CORN TO GO  ·  GIFTS & NEWS', { bg: '#1d6a52', fg: '#fff' }); for (const x of [48.2, 59.8]) F.box(x, 2.2, D2 - 6.4, 0.3, 4.4, 0.3, 'powder', 0x1d6a52); F.box(48.2, 2.2, D2 - 3.2, 0.16, 4.4, 6.2, 'plaster', 0xe7e2d6); q.sol(48.2, D2 - 3.2, 0.1, 3.1, 4); F.at(54, D2 - 0.3, PI, () => fs.magRack(F, 8, rnd)); F.at(51.4, D2 - 3.4, PI / 2, () => fs.gondola(F, 3, [['chips', 'candy'], ['candy', 'chips']], rnd)); F.at(56, D2 - 3.4, PI / 2, () => fs.gondola(F, 3, [['candy', 'tins'], ['chips', 'candy']], rnd)); q.sol(51.4, D2 - 3.4, 0.45, 1.6, 1.5); q.sol(56, D2 - 3.4, 0.45, 1.6, 1.5); F.at(59.4, D2 - 3, -PI / 2, () => fs.cooler(F, 3, rnd)); q.spot(54, D2 - 4.4, 3.2, 'menu', 'Corn To Go', 'airport');
    for (const x of [-52, -40, -20, -8, 8, 22, 34]) { for (const d of [-0.36, 0.36]) seats(F, x, -8.6 + d, d > 0 ? 0 : PI, 5, 0x24425f); q.sol(x, -8.6, 1.6, 0.6, 0.8); } for (const x of [-57, -30, 0, 28, 57]) { fs.plant(F, x, -14.6, 1.9, { potR: 0.3 }); fs.trashCan(F, x + 1.6, -15.2); q.sol(x, -14.6, 0.35, 0.35, 1.2); }
    way(F, G, 50, 2, 4.2, H, 'ALL GATES · SECURITY  →', PI, { back: '←  ALL GATES · SECURITY' }); way(F, G, -5, -9, 4.2, H, 'TICKETING  A–D', PI);
    for (const [x, z, h, p] of [[-46, 6.2, 0, 'stand'], [-28, 7, 0, 'phone'], [-10, 4, 1.2, 'walk'], [-20.9, -8.3, 0, 'sit'], [9.2, -8.3, 0, 'sit'], [28, -3, -1.6, 'walk']]) q.who(x, z, h, p);
  },
  bags(F, G, B, q) { // 68 x 26: the central hall under the drum, then the carousels and the car desks
    const H = 5.2, D2 = 13; lights(F, 60, 22, H, 7, 3, 1.1); // (x: a - 156, z: b - 13)
    F.cyl(-20, 0.012, 0, 6.2, 0.02, 'marbleDark', 0x1c3f73, { seg: 40 }).cyl(-20, 0.022, 0, 5.6, 0.02, 'marble', 0xe9e4d8, { seg: 40 }).cyl(-20, 0.032, 0, 1.6, 0.02, 'marbleDark', 0x1c3f73, { seg: 32 }); for (let i = 0; i < 8; i++) F.box(-20 + Math.sin(i * PI / 4) * 3, 0.036, Math.cos(i * PI / 4) * 3, i % 2 ? 0.16 : 0.42, 0.012, 3.0, 'marbleDark', i % 2 ? 0xb98d2f : 0x1c3f73, { ry: i * PI / 4, bevel: 0 });
    // the old biplane hung over it
    F.at(-20, 0, 0.7, () => { const y = 3.7, r = 0xc4352b, cr = 0xf1e6c8; F.cyl(0, y, 0.2, 0.36, 4.6, 'powder', r, { rx: PI / 2, r2: 0.2, seg: 14 }).cyl(0, y, 2.6, 0.42, 0.5, 'steel', 0x8d9499, { rx: PI / 2, seg: 16 }); for (const h of [-0.32, 0.72]) F.box(0, y + h, 1.1, 6.4, 0.07, 1.0, 'powder', h > 0 ? r : cr); for (const x of [-2.6, -1.2, 1.2, 2.6]) for (const z of [0.75, 1.45]) F.rod([x, y - 0.3, z], [x, y + 0.7, z], 0.02, 'wood', 0x9a6b3a, 5); F.box(0, y + 0.1, -2.0, 2.0, 0.05, 0.55, 'powder', cr).box(0, y + 0.45, -2.1, 0.05, 0.75, 0.55, 'powder', r).box(0, y, 2.95, 1.9, 0.14, 0.04, 'wood', 0x8a5a2c, { rz: 0.5 }); for (const x of [-0.55, 0.55]) { F.cyl(x, y - 0.75, 1.5, 0.26, 0.1, 'rubber', 0x1b1b1d, { rz: PI / 2, seg: 14 }).rod([x, y - 0.75, 1.5], [x * 0.4, y - 0.25, 1.4], 0.025, 'steel', STEEL); } for (const [x, z] of [[-2.4, 1.1], [2.4, 1.1], [0, -1.8]]) F.rod([x, y + 0.7, z], [x, H, z], 0.008, 'steel', STEEL, 4); }); G.sign(-20, 0.6, 6.55, 0.22, 0, 'CURTISS OX-5 REPLICA · FLEW THE RIVER MAIL, MOSTLY', { bg: '#15181b' });
    way(F, G, -15, 10.4, 3.4, H, '↑  SECURITY · GATES A1–A4 · B7–B15', PI, { back: 'TICKETING  →    ←  BAGGAGE CLAIM' }); way(F, G, 2, 1, 3.4, H, 'BAGGAGE CLAIM  →', -PI / 2, { back: '←  TICKETING' });
    q.belts.push([10, -2, 5.2, 1.5], [24, -2, 5.2, 1.5]); for (const [x, z, l, r] of q.belts) { F.box(x, 0.2, z, l * 2, 0.4, r * 2 - 0.9, 'steel', 0xb9bec2); for (const d of [-1, 1]) F.cyl(x + d * l, 0.2, z, r - 0.45, 0.4, 'steel', 0xb9bec2, { seg: 20 }); F.box(x, 0.75, z, l * 2, 0.7, 0.7, 'powder', 0x33393f).box(x, 1.8, z, 0.12, 1.6, 0.12, 'steel', STEEL); G.sign(x, 2.7, z + 0.09, 0.6, 0, `CLAIM ${x < 15 ? 1 : 2}`, { bg: '#f0b51d', fg: '#15181b' }); G.sign(x, 2.7, z - 0.09, 0.6, PI, `CLAIM ${x < 15 ? 1 : 2}`, { bg: '#f0b51d', fg: '#15181b' }); q.sol(x, z, l + r, r, 0.8); }
    hung(F, B, 17, 5.2, 3.6, H, 4.2, 1.6, 'arr', 'arr'); [['HURTS RENT-A-CAR', '#f2c21a', '#15181b'], ['AVERAGE CAR RENTAL', '#b3202a', '#fff'], ['ENTERPRISING CARS', '#1f7a3a', '#fff']].forEach(([n, c, f], i) => { const x = 2 + i * 9; F.box(x, 0.54, D2 - 2.6, 6, 1.08, 0.7, 'powder', parseInt(c.slice(1), 16), { bevel: 0.02 }).box(x, 1.1, D2 - 2.6, 6.1, 0.05, 0.84, 'marbleDark', null).box(x, 2.9, D2 - 0.2, 6.6, 0.8, 0.2, 'powder', parseInt(c.slice(1), 16)); G.sign(x, 2.9, D2 - 0.32, 0.55, PI, n, { bg: c, fg: f }); fs.till(F, x - 1.4, 1.12, D2 - 2.5); fs.till(F, x + 1.4, 1.12, D2 - 2.5); q.sol(x, D2 - 2.6, 3, 0.4, 1.15); if (i < 2) q.who(x, D2 - 1.6, PI, 'stand', 'office'); });
    for (const x of [-4, 31]) for (const z of [-9]) { seats(F, x, z, 0, 5, 0x24425f); } for (const [x, z] of [[-31, -11], [32, 11], [-10, -11.5]]) fs.plant(F, x, z, 1.8, { potR: 0.3 }); F.box(-33.3, 5.7, 0, 0.5, 1.4, 26, 'plaster', 0xe7e2d6, { bevel: 0 });
    q.who(8, 1.2, PI, 'stand'); q.who(26, 1, PI, 'phone'); q.who(15.5, -5, 0, 'walk');
  },
  sec(F, G, B, q) { // 18 x 87: security across it, then the long walk
    const H = 3.7; for (let z = -41; z < 43; z += 5.2) F.troffer(-4, H, z, 2.4, 0.5, 0xf4f8ff, 1).troffer(4, H, z, 2.4, 0.5, 0xf4f8ff, 1); const z0 = -30; // (z: b - 69.5)
    G.sign(0, 3.1, z0 - 7.1, 0.7, PI, 'SECURITY CHECKPOINT · HAVE YOUR ID READY', { bg: '#12325f', w: 760 }); F.box(0, 3.1, z0 - 7, 18, 0.95, 0.14, 'powder', BLUE); G.sign(0, 3.1, z0 + 9.9, 0.7, 0, 'NO RE-ENTRY · BAGGAGE CLAIM AHEAD', { bg: '#7a1118', w: 700 }); F.box(0, 3.1, z0 + 9.8, 18, 0.95, 0.14, 'powder', 0x7a1118);
    for (const x of [-5.6, 0, 5.6]) { // a lane: the belt through the scanner, the arch beside it
      F.box(x - 1.4, 0.42, z0 + 1, 0.9, 0.84, 11, 'steel', 0xb4babf, { bevel: 0.01 }).box(x - 1.4, 0.86, z0 + 1, 0.7, 0.03, 10.8, 'rubber', 0x1a1c1e).box(x - 1.4, 1.2, z0 + 1, 1.25, 1.1, 2.6, 'powder', 0xe4e7ea, { bevel: 0.05 }).box(x - 1.4, 1.62, z0 + 1, 1.28, 0.12, 2.64, 'powder', BLUE); for (const d of [-1.32, 1.32]) F.box(x - 1.4, 1.1, z0 + 1 + d, 0.76, 0.46, 0.03, 'rubber', 0x0c0d0e); F.box(x - 2.35, 1.35, z0 + 1.6, 0.1, 0.5, 0.7, 'powder', 0x15171a).quad(F.gl, x - 2.41, 1.35, z0 + 1.6, 0.62, 0.42, 'white', 0x5fb4e8, -PI / 2); q.sol(x - 1.4, z0 + 1, 0.6, 5.5, 1.8);
      for (let i = 0; i < 3; i++) F.box(x - 1.4, 0.95, z0 - 3.4 + i * 1.1, 0.42, 0.13, 0.6, 'powder', 0x8f979d, { bevel: 0.01 });
      for (const d of [-0.52, 0.52]) { F.box(x + 0.9 + d, 1.1, z0 + 1, 0.16, 2.2, 0.5, 'powder', 0xdfe2e5, { bevel: 0.02 }); q.sol(x + 0.9 + d, z0 + 1, 0.09, 0.25, 2.2); } F.box(x + 0.9, 2.3, z0 + 1, 1.2, 0.24, 0.5, 'powder', BLUE, { bevel: 0.02 }).quad(F.gl, x + 0.9, 2.3, z0 + 0.74, 0.5, 0.08, 'white', 0x3ce06a, PI); F.box(x + 2.2, 1.0, z0 + 1, 0.06, 2.0, 10, 'steel', STEEL, { bevel: 0 }); q.sol(x + 2.2, z0 + 1, 0.05, 5, 2);
      F.box(x + 0.9, 0.55, z0 - 5.4, 0.7, 1.1, 0.5, 'powder', BLUE); fs.till(F, x + 0.9, 1.12, z0 - 5.4); q.sol(x + 0.9, z0 - 5.4, 0.36, 0.26, 1.2); q.who(x + 1.6, z0 + 3.2, PI, 'stand', 'office'); }
    stanchions(F, [[-8, z0 - 8.5], [5, z0 - 8.5], [8, z0 - 10, 1], [-5, z0 - 10]]);
    for (let i = 0; i < 5; i++) { const z = -8 + i * 11; for (const d of [-1, 1]) if (i < 4) { seats(F, d * 7.9, z + 5, -d * PI / 2, 4, 0x24425f); } fs.plant(F, 8.2, z, 1.5, { potR: 0.26 }); } // the walk
    way(F, G, 0, 12, 3.05, H, '↑  GATES B7–B15   ·   GATES A1–A4  ↑', PI, { back: 'TICKETING · BAGGAGE CLAIM · EXIT' });
    for (let i = 0; i < 4; i++) { const t = [['THE CAPITAL OF SWEET CORN', '#f0b51d', '#1d4a2a'], ['COME SEE THE RIVER. IT IS LARGE.', '#12325f', '#fff'], ['MOSTLY MUTUAL · WE MIGHT COVER THAT', '#7a1118', '#fff'], ['ARNETT AUTO · LAND, THEN DRIVE', '#15181b', '#f0b51d']][i], s = i % 2 ? 1 : -1; F.box(s * 8.9, 2.3, 41 - i * 0.01 - (i >> 1) * 5.4, 0.08, 1.2, 4.6, 'powder', 0x15181b); G.sign(s * 8.84, 2.3, 41 - (i >> 1) * 5.4, 1.0, -s * PI / 2, t[0], { bg: t[1], fg: t[2], w: 420, h: 96 }); }
    q.who(-2, 20, 0, 'walk');
  },
  hub(F, G, B, q) { // 40 x 28
    const H = 5.2, D2 = 14, rnd = seed(31); lights(F, 40, 26, H, 5, 3, 1.1); F.cyl(0, 0.012, -2, 5, 0.02, 'marble', 0x1c3f73, { seg: 40 }).cyl(0, 0.022, -2, 4.4, 0.02, 'marble', 0xe9e4d8, { seg: 40 });
    hung(F, B, 0, -2, 3.9, H, 4.6, 1.75, 'dep', 'dep', PI); way(F, G, -14, 4, 3.6, H, '←  GATES B7–B15', PI, { back: 'GATES B7–B15  →' }); way(F, G, 14, 4, 3.6, H, 'GATES A1–A4  →', PI, { back: '←  GATES A1–A4' });
    F.at(12, -D2 + 0.9 + 1.8, 0, () => fs.counter(F, 6, { front: ['wood', 0x7a4a2a], top: ['marbleDark', null] })); q.sol(12, -D2 + 2.7, 3, 0.45, 1.1); F.at(12, -D2 + 0.3, 0, () => fs.coffeeBar(F, 5.4, rnd)); F.box(12, 3.6, -D2 + 2.4, 7.4, 0.8, 0.3, 'wood', 0x3a2214); G.sign(12, 3.6, -D2 + 2.58, 0.55, 0, 'GROUNDED COFFEE', { bg: '#3a2214', fg: '#f3e2c2' }); q.spot(12, -D2 + 3.6, 3.4, 'menu', 'Grounded Coffee', 'coffee'); q.who(11.5, -D2 + 1.7, 0, 'stand', 'vendor'); for (const x of [6, 10, 14]) { fs.roundTable(F, x, -6.5, 0.4, 0.74); for (const d of [-1, 1]) fs.chair(F, x + d * 0.72, -6.5, -d * PI / 2); q.sol(x, -6.5, 0.4, 0.4, 0.8); }
    for (const x of [-15, -10, 10, 15]) seats(F, x, D2 - 2.6, 0, 6, 0x24425f); for (const x of [-19, 19]) fs.plant(F, x, D2 - 1.4, 2, { potR: 0.32 }); q.who(-14.6, D2 - 2.45, 0, 'sit'); q.who(-3, 5, 1.6, 'walk'); q.who(6.72, -6.5, -PI / 2, 'sit'); q.who(1.5, 0, PI, 'stand');
  },
  conB(F, G, B, q) { concourse(F, G, B, q, 'conB', 0x24425f); },
  conA(F, G, B, q) { concourse(F, G, B, q, 'conA', 0x3f2a55); },
};
function kiosk(F, B, x, z, q) { F.box(x, 0.55, z, 0.5, 1.1, 0.34, 'powder', 0xdfe2e5, { bevel: 0.03 }).box(x, 1.32, z - 0.02, 0.56, 0.5, 0.08, 'powder', 0x15181b, { rx: 0.25 }).quad(F.gl, x, 1.325, z - 0.075, 0.48, 0.4, 'white', 0x6fb7ea, PI, 0.25); q.sol(x, z, 0.28, 0.2, 1.5); }
function concourse(F, G, B, q, id, c) {
  const [a0, a1, b0, b1, H] = ROOMS[id], w = a1 - a0, d = b1 - b0, ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; const n = Math.round(w / 8); for (let i = 0; i < n; i++) for (const z of [-d * 0.28, d * 0.28]) F.troffer(-w / 2 + (i + 0.5) * w / n, H, z, 2.4, 0.5, 0xfff6e6, 1.1);
  F.sheet([-w / 2, 0.004, d / 2 - 0.3], [w, 0, 0], [0, 0, -(d / 2 - 1.9)], 'carpet', 0x34506f, 2); F.sheet([-w / 2, 0.004, -1.6], [w, 0, 0], [0, 0, -(d / 2 - 1.9)], 'carpet', 0x34506f, 2);
  const mine = GATES.filter((g) => (g.id[0] === 'A') === (id === 'conA')); let k = 0; for (const g of mine) { const x = g.a - ca, s = g.side === 's' ? 1 : g.side === 'n' ? -1 : 0, z = g.b - cb;
    if (s) { const f = s > 0 ? PI : 0, dx = x > w / 2 - 6 ? -3.4 : 3.4; F.box(x, 1.15, z - s * 0.06, 1.7, 2.3, 0.1, 'powder', 0x2c4f8a).box(x, 2.42, z - s * 0.06, 2.0, 0.2, 0.14, 'powder', 0xd6d9da).box(x + 0.6, 1.05, z - s * 0.13, 0.06, 0.3, 0.05, 'steel', STEEL); G.sign(x, 2.95, z - s * 0.16, 0.6, f, 'GATE ' + g.id, { bg: '#f0b51d', fg: '#15181b' }); F.box(x + dx, 0.55, z - s * 2.4, 1.9, 1.1, 0.7, 'wood', 0x7a4a2a).box(x + dx, 1.12, z - s * 2.4, 2.0, 0.05, 0.84, 'marbleDark', null); fs.till(F, x + dx, 1.15, z - s * 2.4); B.put(x + dx, 2.35, z - s * 0.2, 1.9, 0.86, f, BU[g.id]); F.box(x + dx, 2.35, z - s * 0.12, 2.0, 0.96, 0.1, 'powder', 0x15181b); q.sol(x + dx, z - s * 2.4, 0.95, 0.4, 1.2); if (k++ % 2 === 0) q.who(x + dx, z - s * 1.6, f, 'stand', 'office'); }
    else { F.box(-w / 2 + 0.06, 1.15, z, 0.1, 2.3, 1.7, 'powder', 0x2c4f8a); G.sign(-w / 2 + 0.14, 2.95, z, 0.6, PI / 2, 'GATE ' + g.id, { bg: '#f0b51d', fg: '#15181b' }); B.put(-w / 2 + 0.2, 2.2, z - 3.2, 1.9, 0.86, PI / 2, BU[g.id]); F.box(-w / 2 + 0.12, 2.2, z - 3.2, 0.1, 0.96, 2.0, 'powder', 0x15181b); } }
  const clear = (x, z) => mine.every((g) => Math.abs(g.a - ca - x) > 5.4 || Math.sign(g.b - cb) !== Math.sign(z)); let m = 0;
  for (let x = -w / 2 + 5; x < w / 2 - 4; x += 5.2) for (const s of [-1, 1]) if (clear(x, s)) { for (const e of [0, 1]) { const z = s * (d / 2 - 1.3 - e * 2.6); seats(F, x, z + (e ? -s * 0 : 0), e ? (s > 0 ? 0 : PI) : (s > 0 ? PI : 0), 6, c); q.sol(x, z, 1.9, 0.35, 0.8); } if (m++ % 5 === 2 && q.n < 7) q.who(x + 0.93 - 0.62, s * (d / 2 - 1.3) - s * 0.05, s > 0 ? PI : 0, m % 2 ? 'sit' : 'phone'); }
  for (let x = -w / 2 + 14; x < w / 2 - 6; x += 26) { fs.trashCan(F, x, -1.9); q.sol(x, -1.9, 0.2, 0.2, 0.9); F.box(x + 1.2, 0.6, -1.9, 0.3, 1.2, 0.3, 'powder', 0x15181b).quad(F.gl, x + 1.2, 1.0, -1.74, 0.2, 0.1, 'white', 0x5fe08a); }
  q.who(-w * 0.2, 0.4, PI / 2, 'walk'); q.who(w * 0.25, -0.5, -PI / 2, 'walk');
}

// a room, in steps: { group, solids, belts, crowd, spots }
export function* build(id) {
  const [a0, a1, b0, b1, H] = ROOMS[id], ca = (a0 + a1) / 2, cb = (b0 + b1) / 2, F = new Fit(), G = new Site(0, 0), B = new Screens(), g = new THREE.Group(), R = { id, g, sol: [], belts: [], crowd: [], spots: [], n: 0 }; g.position.set(ca, 0, cb);
  F.shell({ w: a1 - a0, d: b1 - b0, h: H, floor: FLOORC, wall: null, ceil: ['ceiling', 0xf4f2ec], sides: '', step: 2.2, fstep: 1.6 }); for (const w of wallsOf(id)) innerWall(F, w, ca, cb, H, 0xe7e2d6); yield;
  if (id === 'hub') for (const [z0, z1, x, hh] of [[126, 141, -20, 4.2], [122.8, 139.2, 20, 4.2]]) F.box(x, (hh + H) / 2, (z0 + z1) / 2 - cb, 0.3, H - hh, z1 - z0, 'plaster', 0xe7e2d6, { bevel: 0 }); if (id === 'hub') F.box(1, (3.7 + H) / 2, 113 - cb, 18, H - 3.7, 0.3, 'plaster', 0xe7e2d6, { bevel: 0 }); if (id === 'bags') F.box(141 - ca, (3.7 + H) / 2, 26 - cb, 18, H - 3.7, 0.3, 'plaster', 0xe7e2d6, { bevel: 0 });
  const q = { belts: R.belts, get n() { return R.crowd.length; }, sol: (x, z, hx, hz, h) => { const [X, Z] = T(ca + x, cb + z); R.sol.push(makeBox(X, Z, Math.cos(ROT), -Math.sin(ROT), hx, hz, FLOOR, h)); }, spot: (x, z, r, act, title, menu) => { const [X, Z] = T(ca + x, cb + z); R.spots.push([X, Z, r, act, title, menu]); }, who: (x, z, h, pose, role = 'traveller') => { const [X, Z] = T(ca + x, cb + z); R.crowd.push([X, Z, hd(h), pose, 0, role]); } };
  FILL[id](F, G, B, q); yield; yield* F.doneSteps(g, { amb: 0.62 }); if (G.I.length || G.b.parts.length) { const m = G.mesh(false); g.add(m); } if (B.I.length) g.add(B.mesh()); if (R.belts.length) carousel(R); return R;
}
// the bags going round, and the belt's plates
const BAGC = [0x1b1d20, 0x2c3f66, 0x7a1118, 0x3f5d3a, 0x5b5f64, 0xb5532b, 0x15171a, 0x6b4a2c];
function carousel(R) {
  const nb = 22, np = 44, N = R.belts.length, bag = new THREE.BoxGeometry(0.72, 0.26, 0.46), plate = new THREE.BoxGeometry(0.62, 0.05, 0.8), M = surf('powder'); const c = new THREE.Color();
  R.bag = new THREE.InstancedMesh(bag, M, N * nb); R.plate = new THREE.InstancedMesh(plate, M, N * np); for (let i = 0; i < N * nb; i++) R.bag.setColorAt(i, c.setHex(BAGC[(i * 7) % BAGC.length])); for (let i = 0; i < N * np; i++) R.plate.setColorAt(i, c.setHex(i % 2 ? 0x24282c : 0x2d3237)); R.bag.frustumCulled = R.plate.frustumCulled = false; R.g.add(R.bag, R.plate); R.nb = nb; R.np = np;
}
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), V3 = new THREE.Vector3(), V1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
function turnBelts(R, t) {
  const put = (m, n, y, sp, sc, skip) => { let k = 0; R.belts.forEach(([x, z, l, r], bi) => { const rr = r - 0.4, per = 4 * l + 2 * PI * rr; for (let i = 0; i < n; i++, k++) { let s = ((i / n) * per + t * sp) % per, X, Z, a; if (s < 2 * l) { X = -l + s; Z = -rr; a = 0; } else if ((s -= 2 * l) < PI * rr) { const q = s / rr; X = l + Math.sin(q) * rr; Z = -Math.cos(q) * rr; a = -q; } else if ((s -= PI * rr) < 2 * l) { X = l - s; Z = rr; a = PI; } else { const q = (s - 2 * l) / rr; X = -l - Math.sin(q) * rr; Z = Math.cos(q) * rr; a = PI - q; } const on = !skip || ((i * 7 + bi * 3) % 5 < 2); m.setMatrixAt(k, M4.compose(V3.set(x + X, on ? y : -20, z + Z), QT.setFromAxisAngle(UP, a + (skip ? (i % 5) * 0.2 : 0)), V1)); } }); m.instanceMatrix.needsUpdate = true; };
  put(R.plate, R.np, 0.43, 0.55, 1, false); put(R.bag, R.nb, 0.6, 0.55, 1, true);
}

// ---------- on and off ----------
let C = null, low = false; export const setLow = (v) => { low = v; }; export const initTerminal = (ctx) => { C = ctx; };
const NEAR = 1500, IN = 150; // the outside; the rooms
export const roomAt = (x, z, pad = 0) => { const [a, b] = toT(x, z); for (const k in ROOMS) { const [a0, a1, b0, b1] = ROOMS[k]; if (a > a0 - pad && a < a1 + pad && b > b0 - pad && b < b1 + pad) return k; } return null; };
function open() {
  const { s, w } = (solids = [], outside(low)), root = new THREE.Group(); root.name = 'airport-terminal'; root.position.set(OX, FLOOR, OZ); root.rotation.y = ROT; s.add(paving(), 0, 0, 0, 'concrete', 0xbdb9ae);
  for (const wl of WALLS) { const [[a0, b0], [a1, b1], h, o] = wl, L = Math.hypot(a1 - a0, b1 - b0), ua = (a1 - a0) / L, ub = (b1 - b0) / L, na = ub, nb = -ua, ry = Math.atan2(na, nb), cut = (o.doors || []).map((d) => [d - a0 - DW + 0.1, d - a0 + DW - 0.1]); let t = 0; const seg = (p, q) => { if (q > p) block(a0 + ua * (p + q) / 2 + na * 0.18, b0 + ub * (p + q) / 2 + nb * 0.18, (q - p) / 2, 0.2, -3, h + 3.4, ry); }; for (const [c, d] of cut) { seg(t, c); t = d; } seg(t, L); }
  const ext = s.mesh(), win = w.mesh(false); for (const o of [ext, win]) { o.traverse((m) => { if (m.isMesh) m.layers.set(STATIC_LAYER); }); root.add(o); } C.scene.add(root); root.updateMatrixWorld(true); addBoxes('ap-terminal', solids);
  // sliding doors
  const doors = DOORS.map((a) => { const L = [-1, 1].map((d) => { const F = new Fit(), g = new THREE.Group(), w2 = DW - 0.06; for (const e of [-1, 1]) F.box(e * (w2 / 2 - 0.05), DH / 2, 0, 0.1, DH, 0.06, 'powder', DARK, { bevel: 0 }); F.box(0, 0.09, 0, w2, 0.18, 0.06, 'powder', DARK, { bevel: 0 }).box(0, DH - 0.06, 0, w2, 0.12, 0.06, 'powder', DARK, { bevel: 0 }).pane(0, DH / 2, 0, w2 - 0.2, DH - 0.3); F.done(g, { amb: 1 }); g.position.set(a + d * w2 / 2, 0, -0.18); root.add(g); return g; }); return { a, L, k: 0 }; });
  S = { root, ext, win, doors, rooms: {}, halls: [], job: null, in: false, box: new THREE.Box3().setFromObject(ext) }; staticChangedIn(S.box);
  for (const k in ROOMS) { const [a0, a1, b0, b1, H] = ROOMS[k], [x, z] = T((a0 + a1) / 2, (b0 + b1) / 2), R = addHall({ name: NAME, kind: 'hall', x, z, w: a1 - a0 + 0.5, d: b1 - b0 + 0.5, rot: ROT, y: FLOOR, ly: H - 0.8, light: [0xfff2dc, 16], crowd: null, spots: [] }); R.ceil = H - 0.1; R.indoor = true; R.airport = k; S.halls.push(R); }
}
function shut() { dropRooms(); C.scene.remove(S.root); S.root.traverse((o) => { if (o.isMesh && !o.geometry.userData.keep) o.geometry.dispose(); }); removeBoxes('ap-terminal'); for (const R of S.halls) removeHall(R); staticChangedIn(S.box); S = null; }
function dropRooms() { if (!S) return; for (const k in S.rooms) { const R = S.rooms[k]; S.root.remove(R.g); R.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh && !o.geometry.userData.keep) o.geometry.dispose(); }); removeBoxes('ap-room-' + k); } S.rooms = {}; S.job = null; for (const h of S.halls) { h.crowd = null; h.spots.length = 0; } }
export const inside = () => S && S.at; // which room you're in
export function updateTerminal(dt, t, cam, night) {
  const p = cam.position, me = C.me(), px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z, d = Math.hypot(p.x - 5905, p.z - 7750);
  if (!S) { if (d < Math.min(NEAR, cam.far)) open(); return; } if (d > NEAR + 150) { shut(); return; }
  const [a, b] = toT(px, pz), dist = (k) => { const [a0, a1, b0, b1] = ROOMS[k]; return Math.hypot(Math.max(a0 - a, 0, a - a1), Math.max(b0 - b, 0, b - b1)); }; let near = 1e9; for (const k in ROOMS) near = Math.min(near, dist(k));
  S.at = near < 0.3 && me.y > FLOOR - 1 && me.y < FLOOR + 3 && !me.veh ? roomAt(px, pz) : null;
  // the rooms: built nearest first while you're within IN, dropped at twice that
  if (near < (low ? 60 : IN)) { if (!S.job) { let best = null, bd = 1e9; for (const k in ROOMS) if (!S.rooms[k] && dist(k) < bd) { bd = dist(k); best = k; } if (best) S.job = { k: best, it: build(best) }; } if (S.job) { const t0 = performance.now(); let r; try { do r = S.job.it.next(); while (!r.done && (near < 3 || performance.now() - t0 < 3)); } catch (e) { S.rooms[S.job.k] = { id: S.job.k, g: new THREE.Group(), sol: [], belts: [], crowd: [], spots: [] }; S.job = null; throw e; } if (r.done) { const R = r.value, k = S.job.k; S.rooms[k] = R; S.job = null; R.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; } }); S.root.add(R.g); R.g.updateMatrixWorld(true); addBoxes('ap-room-' + k, R.sol); const h = S.halls.find((q) => q.airport === k); h.crowd = low ? R.crowd.filter((_, i) => i % 2 === 0) : R.crowd; for (const [x, z, rr, act, title, menu] of R.spots) h.spots.push({ x, z, r: rr, act, title, menu }); } } } else if (near > 300 && Object.keys(S.rooms).length) dropRooms();
  // see-through windows while you're inside, or outside in daylight and close; painted ones the rest of the time
  const ca = toT(p.x, p.z), cd = (k) => { const [a0, a1, b0, b1] = ROOMS[k]; return Math.hypot(Math.max(a0 - ca[0], 0, ca[0] - a1), Math.max(b0 - ca[1], 0, ca[1] - b1)); }; const all = Object.keys(S.rooms).length === 6, see = all && (S.at || (night < 0.35 ? near < 70 : near < 6)); if (S.win.visible === !!see) { S.win.visible = !see; staticChangedIn(S.box); }
  for (const k in S.rooms) S.rooms[k].g.visible = !!see && cd(k) < (S.at ? 75 : 55); if (see && S.rooms.bags.g.visible) turnBelts(S.rooms.bags, t); if (see) drawBoards(t, C.clockAt);
  for (const D of S.doors) { const o = Math.hypot(a - D.a, b) < 4.2; D.k += Math.max(-dt * 1.4, Math.min(dt * 1.8, (o ? 1 : 0) - D.k)); D.L.forEach((g, i) => { g.visible = near < 60; g.position.x = D.a + (i ? 1 : -1) * ((DW - 0.06) / 2 + D.k * (DW - 0.4)); }); }
}
export const warmMats = () => [boardMat(), siteMat()];
