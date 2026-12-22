// The newer casino games' furniture (interiors.js kind 'casino'), built with fit.js like src/fitcasino.js: craps, baccarat
// and three card poker tables, video poker machines, the keno lounge and the race lounge with their big live screens.
//
// Placing one: F.at(x, z, turn, () => craps(F, rnd)). Every table has its players on -z and its dealer on +z; machines'
// screens face +z; the two lounges stand with their back (the big screen) on +z and are played from -z.
// FOOTPRINTS (metres, width x depth, round the piece's own middle unless it says otherwise; "with people" = room to leave):
//   crapsTable(F, rnd)       table 3.7 x 1.65      with people 4.9 x 4.6 (dealers at z +1.25, players at z -1.35 and at the ends)
//   baccaratTable(F, rnd)    3.9 x 1.65, z -1.65..0   with people 4.9 x 4.4 (z -3.0..+1.4; dealer z +0.6, player z -2.25)
//   threeCardTable(F, rnd)   3.4 x 1.7, z -1.7..0     with people 4.4 x 4.4 (z -3.0..+1.4; dealer z +0.6, player z -2.25)
//   videoPoker(F, k)         one machine 0.8 x 0.62, 1.35 high; put them 1 m apart; the chair's middle at z +0.98, player z +1.15
//   kenoLounge(F)            3.9 wide, z -1.75..+0.3 (screen wall z 0..+0.3, 3.35 high; a three seat desk, chairs z -1.5); player z -1.75
//   raceLounge(F)            4.3 wide, z -2.3..+0.3 (screen wall z 0..+0.3, 3.6 high; four terminals, chairs z -2.05); player z -2.3
// SPOTS says where the player of each stands. liveScreens(g, 'race' | 'keno', x, z, turn) hangs the moving picture on a
// lounge placed at the same x, z, turn; animateScreens(dt) redraws them (interiors.js animateCasino calls it).
import * as THREE from 'three';
import { oval, chips, card, chair, tableChairs } from './fitcasino.js';
import { withSeed } from './netsync.js';
import { makeRace, raceDraw, kenoDraw } from './minigames/rules2.js';
import { drawRace, banner, runRace, camFor, SILK } from './minigames/raceart.js';

const PI = Math.PI, GOLD = 0xd9b45a, CHIPS = [0xc62828, 0x1f5fc0, 0x2e8a3a, 0x1a1a1c, 0x7a2fa0, 0xf0b428, 0xf2f2f2];
export const SPOTS = { craps: [0, -1.4], baccarat: [0, -2.25], threecard: [0, -2.25], videopoker: [0, 1.15], keno: [0, -1.8], races: [0, -2.4] };

// a rounded rectangle's outline: [x, z] points, n to a corner
function track(w, d, r, n = 7) { const o = []; for (const [cx, cz, a] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]]) for (let i = 0; i <= n; i++) { const t = (a + i / n) * PI / 2; o.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); } return o; }
// a band standing on an outline: from height y0 to y1, leaning in by q; it faces out (s 1) or in (s -1)
function band(w, d, r, y0, y1, s = 1, q = 0) {
  const a = track(w, d, r), b = track(w - q * 2, d - q * 2, Math.max(0.02, r - q)), P = [], N = [], U = [], I = [], n = a.length; let u = 0;
  for (let i = 0; i <= n; i++) { const p = a[i % n], t = b[i % n], e = a[(i + 1) % n], f = a[(i + n - 1) % n]; let nx = e[1] - f[1], nz = f[0] - e[0]; const l = Math.hypot(nx, nz) || 1; nx = (nx / l) * s; nz = (nz / l) * s; if (i) u += Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]); P.push(p[0], y0, p[1], t[0], y1, t[1]); N.push(nx, 0, nz, nx, 0, nz); U.push(u, 0, u, y1 - y0); if (i < n) { const k = i * 2; if (s > 0) I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); else I.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// a flat plate of the same shape
function plate(w, d, r) { const a = track(w, d, r), P = [0, 0, 0], N = [0, 1, 0], I = []; a.forEach(([x, z], i) => { P.push(x, 0, z); N.push(0, 1, 0); I.push(0, 1 + ((i + 1) % a.length), 1 + i); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
// a padded rail along an outline
function rail(w, d, r, t) { const c = new THREE.CatmullRomCurve3(track(w, d, r, 4).map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.5); return new THREE.TubeGeometry(c, 56, t, 7, true); }

// craps: a deep tub of a table, the layout on its floor, chip racks in the rail
export function crapsTable(F, rnd) {
  F.box(0, 0.3, 0, 2.7, 0.6, 0.9, 'wood', 0x3a1a10, { bevel: 0.02 }).box(0, 0.05, 0, 2.86, 0.1, 1.06, 'steel', GOLD, { bevel: 0.015 });
  F.geo(band(3.66, 1.62, 0.52, 0.56, 1.0), 0, 0, 0, 'wood', 0x4a2214).geo(band(3.3, 1.26, 0.4, 0.62, 0.56), 0, 0, 0, 'wood', 0x2a120c).geo(band(3.68, 1.64, 0.53, 0.6, 0.64), 0, 0, 0, 'steel', GOLD).geo(band(3.68, 1.64, 0.53, 0.93, 0.96), 0, 0, 0, 'steel', GOLD);
  F.geo(plate(3.66, 1.62, 0.52), 0, 0.57, 0, 'wood', 0x2a120c, { rx: PI }).geo(plate(3.42, 1.38, 0.43), 0, 0.67, 0, 'powder', 0x0f4a88).geo(band(3.4, 1.36, 0.42, 0.68, 0.99, -1), 0, 0, 0, 'leather', 0x123f78);
  F.nb = true; for (let i = 0; i < 44; i++) F.geo(new THREE.ConeGeometry(0.026, 0.03, 4), -1.25 + i * 0.0581, 0.84, 0.664, 'powder', 0x1a5a9c, { rx: -PI / 2 }); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) F.geo(new THREE.ConeGeometry(0.026, 0.03, 4), s * 1.684, 0.84, -0.24 + i * 0.06, 'powder', 0x1a5a9c, { rz: s * PI / 2 }); F.nb = false; // (the rubber pyramids the dice bounce off)
  F.at(0, 0, PI, () => F.flat(F.pr, 0, 0.684, 0, 3.24, 1.215, 'cs2:craps')); F.geo(rail(3.54, 1.5, 0.47, 0.082), 0, 1.02, 0, 'leather', 0x24130e);
  for (const s of [-1, 1]) { const z = s * 0.752; F.box(0, 1.098, z, 2.3, 0.018, 0.075, 'wood', 0x120a08, { bevel: 0 }); if (s < 0) for (let i = 0; i < 15; i++) if (i % 5 !== 2) F.geo(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 10), -0.98 + i * 0.14, 1.118, z, 'powder', CHIPS[(i * 2 + 1) % 7], { rz: PI / 2 }); }
  // the bank's chips in front of the boxman, bets on the layout, the puck, the stick and the dice
  F.box(0, 0.7, 0.5, 0.96, 0.02, 0.17, 'steel', 0x23242a, { bevel: 0 }); for (let k = 0; k < 12; k++) for (const q of [0, 1]) chips(F, -0.42 + k * 0.0765, 0.71, 0.46 + q * 0.07, 9 + Math.floor(rnd() * 12), CHIPS[(k + q) % 7], 0.026);
  for (const s of [-1, 1]) for (const [x, z] of [[1.2, 0.3], [0.8, 0.32], [1.05, 0.03], [0.62, 0.08], [1.1, -0.16], [0.72, -0.44], [1.24, -0.45], [0.95, -0.42]]) if (rnd() < 0.72) for (let k = 0; k < 1 + Math.floor(rnd() * 2); k++) chips(F, s * x + k * 0.055, 0.685, z, 2 + Math.floor(rnd() * 9), CHIPS[Math.floor(rnd() * 7)], 0.025);
  for (const [x, z] of [[0.08, 0.27], [-0.17, 0.05], [0.12, -0.3]]) chips(F, x, 0.685, z, 2 + Math.floor(rnd() * 3), CHIPS[Math.floor(rnd() * 7)], 0.025);
  F.cyl(0.62, 0.692, 0.48, 0.045, 0.014, 'powder', 0xf4f4f0, { seg: 18 }); oval(F, F.pr, 0.62, 0.7, 0.48, 0.043, 0.043, 'cs2:puck', 0xffffff, 0, 2 * PI, null, 18);
  F.rod([0.28, 0.72, -0.12], [-0.12, 1.12, -0.86], 0.009, 'wood', 0xc99a5a).box(0.29, 0.697, -0.09, 0.15, 0.014, 0.03, 'wood', 0xc99a5a, { ry: 0.5, bevel: 0 });
  for (const [x, z, r] of [[-0.62, 0.03, 0.5], [-0.72, -0.06, 1.1]]) F.at(x, z, r, () => F.pack(0, 0.698, 0, 0.036, 0.026, 0.036, 'cs2:die', 0xffffff, 0xd02028).flat(F.pr, 0, 0.7205, 0, 0.036, 0.036, 'cs2:die'));
  return F.block(0, 0, 1.8, 0.8, 1.06);
}
// a half round table with a padded rail: k the felt, sx how much wider than deep
function moon(F, k, sx, wood, pad) {
  const H = (r0, r1, h) => new THREE.CylinderGeometry(r0, r1, h, 32, 1, false, PI / 2, PI).scale(sx, 1, 1);
  F.geo(H(0.95, 1.05, 0.74), 0, 0.37, 0.05, 'wood', wood).box(0, 0.37, 0.07, 2 * sx, 0.74, 0.06, 'wood', wood).geo(H(1.68, 1.6, 0.1), 0, 0.79, 0, 'wood', wood).geo(H(1.0, 1.0, 0.03), 0, 0.62, 0.03, 'steel', GOLD);
  F.geo(new THREE.TorusGeometry(1.64, 0.085, 10, 40, PI).scale(sx, 1, 1), 0, 0.865, 0, 'leather', pad, { rx: -PI / 2 }).geo(new THREE.TorusGeometry(1.548, 0.01, 5, 40, PI).scale(sx, 1, 1), 0, 0.858, 0, 'steel', GOLD, { rx: -PI / 2 });
  F.at(0, 0, PI, () => oval(F, F.pr, 0, 0.853, 0, 1.6 * sx, 1.6, k, 0xffffff, -PI / 2, PI / 2, [-1.6 * sx, 0, 1.6 * sx, 1.6], 32)); return F.box(0, 0.85, 0.045, 3.3 * sx, 0.06, 0.09, 'wood', wood, { bevel: 0.015 });
}
function rack(F, w, z) { F.box(0, 0.866, z, w, 0.03, 0.2, 'steel', 0x23242a, { bevel: 0.006 }); const n = Math.round(w / 0.1); for (let i = 0; i < n; i++) F.geo(new THREE.CylinderGeometry(0.0195, 0.0195, 0.16, 10), -w / 2 + 0.07 + (i * (w - 0.14)) / (n - 1), 0.885, z, 'powder', CHIPS[(i * 3) % 7], { rx: PI / 2 }); }
// baccarat: seven places in deep red, the shoe on the dealer's left, a hand of each out on the felt
export function baccaratTable(F, rnd) {
  tableChairs(F, 1.12, 0x5a0f1f); const S = 1.15; moon(F, 'cs2:bac', S, 0x2a1210, 0x1a0f0e); rack(F, 0.62, -0.12);
  F.box(1.02, 0.92, -0.22, 0.2, 0.13, 0.36, 'powder', 0x141416, { rx: -0.12, bevel: 0.015 }).box(1.02, 0.935, -0.415, 0.13, 0.012, 0.06, 'powder', 0xf4f2ec, { rx: 0.5, bevel: 0 }).box(-1.02, 0.9, -0.2, 0.15, 0.09, 0.15, 'powder', 0x5a0f1f, { bevel: 0.01 });
  for (const s of [-1, 1]) for (let k = 0; k < 2 + (s > 0 ? 1 : 0); k++) card(F, s * 0.55 - s * 0.02 + (k - 0.5) * 0.095, 0.8565, -0.13, (k * 2 + (s > 0 ? 1 : 0)) % 4, PI, 1.35);
  for (let i = 0; i < 7; i++) { if (i !== 3 && rnd() < 0.3) continue; const a = PI + (i - 3) * 0.39, r = rnd() < 0.5 ? 1.02 : 1.28, n = 3 + Math.floor(rnd() * 11); for (let k = 0; k < 2; k++) chips(F, Math.sin(a) * r * S + k * 0.055, 0.854, Math.cos(a) * r, n - k * 2, CHIPS[(i * 2 + k) % 7], 0.025); chips(F, Math.sin(a) * 1.5 * S - 0.03, 0.854, Math.cos(a) * 1.5 + 0.03, 6 + i, CHIPS[(i + 3) % 7], 0.022); }
  F.box(1.5, 0.95, -0.12, 0.24, 0.15, 0.012, 'steel', GOLD, { ry: 0.5, bevel: 0.003 }); return F.block(0, -0.8, 1.75, 0.8, 0.9);
}
// three card poker: five places in blue, three cards each, a shuffler by the dealer
export function threeCardTable(F, rnd) {
  tableChairs(F, 1, 0x1f3a6a); moon(F, 'cs2:three', 1, 0x3a1a10, 0x14182a); rack(F, 1.0, -0.14); F.box(0.86, 0.92, -0.2, 0.26, 0.14, 0.3, 'powder', 0x17181c, { bevel: 0.02 }).box(0.86, 0.996, -0.2, 0.12, 0.014, 0.18, 'steel', 0x8c9096, { bevel: 0.004 }).glowBox(0.86, 0.93, -0.354, 0.1, 0.02, 0.006, 0x50d0ff);
  for (let k = 0; k < 3; k++) card(F, -0.12 + k * 0.105, 0.8565, -0.32, k ? -1 : 1, PI, 1.35);
  for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.575, s = Math.sin(a), c = Math.cos(a); if (i !== 2 && rnd() < 0.3) continue; for (let k = 0; k < 3; k++) card(F, s * 1.43 + c * (k - 1) * 0.075, 0.8565 + k * 0.003, c * 1.43 - s * (k - 1) * 0.075, i === 2 ? k : -1, a + PI, 1.1); for (const [r, m] of [[0.875, 0], [1.13, 1], [1.31, 2]]) if (rnd() < (m ? 0.85 : 0.5)) chips(F, s * r, 0.862, c * r, 2 + Math.floor(rnd() * 8), CHIPS[(i + m) % 7], 0.024); chips(F, s * 1.42 + c * 0.2, 0.854, c * 1.42 - s * 0.2, 5 + i * 2, CHIPS[(i + 4) % 7], 0.022); }
  F.box(-1.3, 0.94, -0.16, 0.2, 0.13, 0.012, 'steel', GOLD, { ry: -0.5, bevel: 0.003 }); return F.block(0, -0.75, 1.5, 0.75, 0.85);
}
// a video poker machine: lower than a slot, its glass leant back, the five hold buttons under it
export function videoPoker(F, k) {
  F.plain = true; F.box(0, 0.06, -0.02, 0.72, 0.12, 0.54, 'powder', 0x0c0c0e).box(0, 0.4, -0.02, 0.76, 0.58, 0.56, 'powder', 0x10183a).glowBox(0, 0.4, 0.266, 0.6, 0.3, 0.012, 0xb0b0b0, 'cs2:vptop').box(0, 0.72, 0.13, 0.78, 0.07, 0.42, 'powder', 0x26272d, { rx: 0.14 });
  for (let i = 0; i < 6; i++) F.box(-0.27 + i * 0.105, 0.766, 0.2, 0.08, 0.016, 0.045, 'powder', i < 5 ? 0xf2f2f2 : 0xf2a030, { rx: 0.14 });
  F.box(0, 1.02, -0.13, 0.74, 0.62, 0.26, 'powder', 0x10183a, { rx: -0.24 }).at(0, 0, 0, () => F.lit(0, 1.035, 0.013, 0.62, 0.54, 'cs2:vp' + (k % 2), 0xe8e8e8, 0, -0.24));
  F.plain = false; F.box(0, 1.43, -0.26, 0.78, 0.2, 0.18, 'powder', 0x10183a, { bevel: 0.03 }).lit(0, 1.43, -0.166, 0.66, 0.15, 'cs2:vptop', 0xf0f0f0).box(0, 1.545, -0.26, 0.78, 0.03, 0.16, 'steel', GOLD); for (const s of [-1, 1]) F.glowBox(s * 0.385, 0.42, 0.268, 0.014, 0.5, 0.012, 0x40a8ff);
  F.lamp(0, 1.1, 0.6, 0x5078ff, 0.16, 1.1); return F.block(0, -0.02, 0.38, 0.3, 1.5);
}
// the frame round a live screen, standing on the floor: w x h, its middle at height y, the glass facing -z at z -0.02
function screenWall(F, w, h, y, col, topCell) {
  F.box(0, y, 0.12, w + 0.3, h + 0.3, 0.24, 'powder', 0x15161a, { bevel: 0.03 }).box(0, (y - h / 2 - 0.15) / 2, 0.14, w + 0.1, y - h / 2 - 0.15, 0.2, 'wood', 0x3a1a10, { bevel: 0.015 }).box(0, 0.06, 0.13, w + 0.2, 0.12, 0.26, 'steel', GOLD, { bevel: 0.01 });
  for (const s of [-1, 1]) F.box(s * (w / 2 + 0.1), y, -0.012, 0.05, h + 0.24, 0.03, 'steel', GOLD, { bevel: 0.008 }).glowBox(s * (w / 2 + 0.055), y, -0.012, 0.022, h + 0.06, 0.016, col).box(0, y + s * (h / 2 + 0.1), -0.012, w + 0.24, 0.05, 0.03, 'steel', GOLD, { bevel: 0.008 }).glowBox(0, y + s * (h / 2 + 0.055), -0.012, w + 0.13, 0.022, 0.016, col);
  if (topCell) F.at(0, 0, PI, () => F.box(0, y + h / 2 + 0.33, -0.12, 1.5, 0.42, 0.2, 'powder', 0x15161a, { bevel: 0.05 }).lit(0, y + h / 2 + 0.33, -0.016, 1.3, 0.32, topCell, 0xf0f0f0)); F.block(0, 0.12, w / 2 + 0.15, 0.18, y + h / 2 + 0.15); return F.lamp(0, y, -1, 0xcfd8ff, 0.35, 2.4);
}
// the keno lounge: the big board and a desk with three screens to pick your numbers on
export const KENO = { w: 3.4, h: 1.7, y: 2.2 }, RACE = { w: 3.84, h: 2.16, y: 2.05 };
export function kenoLounge(F) {
  screenWall(F, KENO.w, KENO.h, KENO.y, 0xa050ff, null);
  F.at(0, -0.72, PI, () => { F.box(0, 0.38, -0.05, 3.5, 0.72, 0.34, 'wood', 0x3a1a10, { bevel: 0.015 }).box(0, 0.05, -0.05, 3.4, 0.1, 0.36, 'steel', GOLD, { bevel: 0.01 }).box(0, 0.76, 0.02, 3.6, 0.06, 0.62, 'marbleDark', null, { bevel: 0.015 });
    for (const x of [-1.2, 0, 1.2]) { F.box(x, 0.92, -0.06, 0.6, 0.36, 0.09, 'powder', 0x1a1030, { rx: -0.45, bevel: 0.015 }).lit(x, 0.946, -0.0, 0.52, 0.3, 'cs2:keno', 0xe8e8e8, 0, -0.45).glowBox(x, 0.1, 0.13, 0.7, 0.03, 0.01, 0xa050ff); F.box(x + 0.42, 0.796, 0.12, 0.14, 0.012, 0.1, 'powder', 0xf4f2ec, { ry: 0.3, bevel: 0 }).rod([x + 0.46, 0.812, 0.2], [x + 0.55, 0.812, 0.08], 0.005, 'powder', 0x2a2a2e, 6); } });
  for (const x of [-1.2, 0, 1.2]) chair(F, x, -1.5, 0, 0x3a1a6a); F.lamp(0, 1.5, -1, 0xc090ff, 0.35, 2); return F.block(0, -0.72, 1.8, 0.32, 0.9);
}
// the race lounge: four betting terminals in front of the big screen, all on the same card
export function raceLounge(F) {
  screenWall(F, RACE.w, RACE.h, RACE.y, 0x40e06a, 'cs2:rtop');
  for (let i = 0; i < 4; i++) F.at(-1.65 + i * 1.1, -1.15, PI, () => { F.box(0, 0.05, -0.05, 0.7, 0.1, 0.5, 'powder', 0x0c0c0e, { bevel: 0 }).box(0, 0.37, -0.05, 0.74, 0.54, 0.46, 'powder', 0x0d3018, { bevel: 0.015 }).glowBox(0, 0.38, 0.186, 0.56, 0.28, 0.012, 0xa8a8a8, 'cs2:rtop').box(0, 0.69, 0.06, 0.78, 0.07, 0.5, 'powder', 0x26272d, { rx: 0.12, bevel: 0.015 });
    F.box(0, 0.93, -0.1, 0.66, 0.46, 0.09, 'powder', 0x0d3018, { rx: -0.42, bevel: 0.015 }).lit(0, 0.954, -0.044, 0.56, 0.4, 'cs2:race', 0xe8e8e8, 0, -0.42).box(0.26, 0.745, 0.2, 0.1, 0.02, 0.07, 'powder', 0x2fc05a, { rx: 0.12, bevel: 0.005 }).box(-0.26, 0.742, 0.2, 0.14, 0.02, 0.05, 'steel', 0x8c9096, { rx: 0.12, bevel: 0.005 }); for (const s of [-1, 1]) F.box(s * 0.385, 0.62, -0.05, 0.03, 0.84, 0.5, 'steel', GOLD, { bevel: 0.01 }); });
  for (let i = 0; i < 4; i++) chair(F, -1.65 + i * 1.1, -2.05, 0, 0x14502a); F.lamp(0, 1.4, -1.6, 0x90ffb0, 0.35, 2.2); return F.block(0, -1.12, 2.05, 0.3, 1.1);
}

// ---------- the live screens: one race card and one keno board for everyone, worked out from the clock ----------
let S = null;
function screens() {
  if (S) return S; const make = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.userData.keep = true; const mat = new THREE.MeshBasicMaterial({ map: tex }); mat.userData.keep = true; mat.name = 'casino screen'; return { cv, g: cv.getContext('2d'), tex, mat, w, h }; };
  S = { race: make(640, 360), keno: make(640, 320), t: 0, card: -1, draw: -1, shown: '' }; return S;
}
export const warmScreens = () => [screens().race.mat, screens().keno.mat];
export function liveScreens(g, which, x, z, ry) { const D = which === 'race' ? RACE : KENO, m = new THREE.Mesh(new THREE.PlaneGeometry(D.w, D.h), screens()[which].mat); m.position.set(x - Math.sin(ry) * 0.022, D.y, z - Math.cos(ry) * 0.022); m.rotation.y = ry + PI; m.name = which + ' screen'; g.add(m); S.on = true; return m; }
const BC = '"Barlow Condensed", "Arial Narrow", sans-serif', PD = '"Pricedown Bl", Pricedown, Impact, sans-serif', CARD = 52, BET = 24, DRAW = 34;
function board(g, w, h, R, no, left) { // the odds before the off
  g.fillStyle = '#07140b'; g.fillRect(0, 0, w, h); g.fillStyle = '#14502a'; g.fillRect(0, 0, w, 46); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd24a'; g.font = `32px ${PD}`; g.fillText('Race ' + no, 16, 25); g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = `700 24px ${BC}`; g.fillText(`Off in ${left} s`, w - 16, 25); g.font = `600 17px ${BC}`; g.fillStyle = '#9fd8ae'; g.fillText('WIN', w - 122, 60); g.fillText('PLACE', w - 22, 60);
  R.forEach((q, i) => { const y = 72 + i * 35; g.fillStyle = i % 2 ? '#0d2415' : '#113019'; g.fillRect(8, y, w - 16, 33); g.fillStyle = SILK[i][0]; g.fillRect(12, y + 3, 34, 27); g.fillStyle = SILK[i][1]; g.textAlign = 'center'; g.font = `700 24px ${BC}`; g.fillText(String(q.n), 29, y + 18); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `600 25px ${BC}`; g.fillText(q.name, 60, y + 18); g.textAlign = 'right'; g.fillStyle = '#7dff8a'; g.font = `700 25px ${BC}`; g.fillText(q.win.toFixed(q.win < 10 ? 2 : 1), w - 122, y + 18); g.fillText(q.place.toFixed(q.place < 10 ? 2 : 1), w - 22, y + 18); });
}
export function animateScreens(dt) {
  if (!S?.on) return; S.t -= dt; if (S.t > 0) return; S.t = 1 / 15; const now = Date.now() / 1000;
  { const n = Math.floor(now / CARD), t = now - n * CARD, { g, w, h, tex } = S.race; if (n !== S.card) { S.card = n; withSeed(n * 7 + 3, () => { S.R = makeRace(); S.o = raceDraw(S.R); S.r = runRace(S.o); }); }
    const no = (n % 24) + 1, k = t - BET; if (k < 0) { const left = Math.ceil(-k), key = n + ':' + left; if (S.shown !== key) { S.shown = key; board(g, w, h, S.R, no, left); tex.needsUpdate = true; } }
    else { const q = Math.min(k, S.r.end), d = S.r.at(q); S.shown = 'run'; if (k < S.r.end + 0.4 || !S.done) { drawRace(g, w, h, { d, t: q, run: k >= S.r.end ? 0 : Math.min(1, q / 0.8), cam: camFor(d), top: `RACE ${no}`, order: S.r.order(q) }); S.done = false; if (k >= S.r.end + 0.3) { banner(g, w, h, S.o.slice(0, 3).join('  -  '), S.R[S.o[0] - 1].name + ' takes it'); S.done = true; } tex.needsUpdate = true; } }
    if (k < 0) S.done = false; }
  { const n = Math.floor(now / DRAW), t = now - n * DRAW, { g, w, h, tex } = S.keno; if (n !== S.draw) { S.draw = n; S.kn = -1; withSeed(n * 11 + 5, () => { S.balls = kenoDraw(); }); }
    const c = Math.min(20, Math.max(0, Math.floor((t - 6) / 0.8) + 1)); if (c !== S.kn) { S.kn = c; const last = c ? S.balls[c - 1] : 0, up = new Set(S.balls.slice(0, c)); g.fillStyle = '#160a35'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd24a'; g.font = `34px ${PD}`; g.fillText('Keno', 14, 24); g.fillStyle = '#d8c8ff'; g.font = `600 20px ${BC}`; g.fillText('Game ' + ((n % 900) + 100), 96, 26); g.textAlign = 'right'; g.fillText(c === 0 ? 'Next draw coming up' : c === 20 ? 'All 20 drawn' : `Ball ${c} of 20`, w - 74, 26); if (last) { g.fillStyle = '#fff'; g.beginPath(); g.arc(w - 34, 25, 22, 0, 7); g.fill(); g.fillStyle = '#160a35'; g.textAlign = 'center'; g.font = `700 26px ${BC}`; g.fillText(String(last), w - 34, 27); }
      g.textAlign = 'center'; for (let i = 0; i < 80; i++) { const x = 10 + (i % 10) * 62.2, y = 52 + Math.floor(i / 10) * 32.8, on = up.has(i + 1); g.fillStyle = i + 1 === last ? '#fff3b0' : on ? '#f0b428' : '#3a2080'; g.fillRect(x, y, 59, 30); g.fillStyle = on ? '#1a0b40' : '#b9a4ee'; g.font = `700 22px ${BC}`; g.fillText(String(i + 1), x + 29.5, y + 16); } tex.needsUpdate = true; } }
}
