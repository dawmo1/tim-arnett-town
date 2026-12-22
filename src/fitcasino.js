// What stands on a casino floor (interiors.js kind 'casino'), built with fit.js: slot machines, blackjack, roulette and
// poker tables, chips and cards, the cashier's cage, the Lucky Wheel's stand, the turntable. Fronts face +z.
import * as THREE from 'three';

const PI = Math.PI, GOLD = 0xd9b45a, CHIPS = [0xc62828, 0x1f5fc0, 0x2e8a3a, 0x1a1a1c, 0x7a2fa0, 0xf0b428, 0xf2f2f2];

// a pie slice or oval lying flat at height y (S: F.pr or F.gl), the picture laid over the whole oval; from angle a0 to a1
// (0 = +z, going towards +x).
export function oval(F, S, x, y, z, rx, rz, cell, col = 0xffffff, a0 = 0, a1 = 2 * PI, box = null, n = 36) {
  const W = box || [-rx, -rz, rx, rz], [u0, v0, u1, v1] = F.uv(cell), C = F.rgb(col), N = [0, 1, 0], k = S.n;
  const V = (X, Z) => S.vert(F.pt(x + X, y, z + Z), N, u0 + ((X - W[0]) / (W[2] - W[0])) * (u1 - u0), v1 - ((Z - W[1]) / (W[3] - W[1])) * (v1 - v0), C, F.nb);
  V(0, 0); for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; V(Math.sin(a) * rx, Math.cos(a) * rz); }
  for (let i = 0; i < n; i++) S.I.push(k, k + 1 + i, k + 2 + i); return F;
}
export function chips(F, x, y, z, n, col, r = 0.0195) { F.cyl(x, y + n * 0.0017, z, r, n * 0.0034, 'powder', col, { seg: 12 }); return oval(F, F.pr, x, y + n * 0.0034 + 0.001, z, r, r, 'cs:chip', col, 0, 2 * PI, null, 10); }
export function card(F, x, y, z, k, ry = 0, s = 1.35) { return F.at(x, z, ry, () => F.flat(F.pr, 0, y, 0, 0.064 * s, 0.089 * s, k < 0 ? 'cs:back' : 'cs:card' + (k % 4))); }

// a video slot machine, 0.8 wide; k picks the game
export function slot(F, k) {
  F.plain = true;
  const q = k % 6, L = [0x40e06a, 0x40a8ff, 0xff4a3a, 0xff9a30, 0x30e8d0, 0xc060ff][q];
  F.box(0, 0.06, -0.02, 0.72, 0.12, 0.6, 'powder', 0x0c0c0e, { bevel: 0 }).box(0, 0.42, 0, 0.76, 0.62, 0.62, 'powder', 0x1a1b20, { bevel: 0.015 }).glowBox(0, 0.42, 0.312, 0.56, 0.4, 0.012, 0xb8b8b8, 'cs:top' + q);
  for (const s of [-1, 1]) F.box(s * 0.325, 0.42, 0.317, 0.03, 0.5, 0.02, 'steel', GOLD, { bevel: 0.006 }).box(s * 0.385, 1.23, -0.025, 0.03, 0.98, 0.49, 'steel', 0x8c9096, { bevel: 0.01 }).glowBox(s * 0.385, 1.25, 0.23, 0.016, 0.9, 0.012, L);
  F.box(0, 0.79, 0.2, 0.78, 0.07, 0.4, 'powder', 0x26272d, { rx: 0.14, bevel: 0.02 }); for (let i = 0; i < 5; i++) F.box(-0.24 + i * 0.09, 0.834, 0.27, 0.066, 0.016, 0.044, 'powder', [0xf2f2f2, 0xf2f2f2, 0xf2c030, 0xf2c030, 0x3aa0ff][i], { rx: 0.14, bevel: 0.005 });
  F.cyl(0.26, 0.838, 0.27, 0.045, 0.02, 'steel', 0xc9cdd1, { seg: 12, rx: 0.14 }).cyl(0.26, 0.85, 0.272, 0.036, 0.016, 'powder', 0xd81e28, { seg: 12, rx: 0.14 }).box(-0.29, 0.856, 0.12, 0.13, 0.05, 0.09, 'powder', 0x111113, { rx: 0.14, bevel: 0.008 }).box(-0.29, 0.875, 0.166, 0.09, 0.008, 0.012, 'steel', 0x5fe08a, { bevel: 0 });
  F.box(0, 1.25, -0.07, 0.75, 0.94, 0.42, 'powder', 0x15161a, { bevel: 0.02 }).box(0, 1.25, 0.145, 0.68, 0.78, 0.03, 'powder', 0x050507, { bevel: 0.012 }).lit(0, 1.25, 0.1645, 0.62, 0.7, 'cs:slot' + q, 0xe4e4e4);
  F.plain = false; F.box(0, 1.9, -0.07, 0.8, 0.34, 0.36, 'powder', 0x1a1b20, { bevel: 0.045 }).lit(0, 1.9, 0.1145, 0.68, 0.25, 'cs:top' + q, 0xf0f0f0).geo(new THREE.CylinderGeometry(0.028, 0.028, 0.8, 14), 0, 2.095, -0.07, 'steel', GOLD, { rz: PI / 2 });
  F.cyl(0, 2.15, -0.07, 0.035, 0.08, 'steel', GOLD, { seg: 14 }); F.glowBall(0, 2.21, -0.07, 0.042, L, 8);
  F.lamp(0, 1.25, 0.6, L, 0.16, 1.1); F.plain = false; return F.block(0, 0, 0.38, 0.3, 1.9);
}
// a casino chair: a round foot, a padded seat and a low back; faces +z
export function chair(F, x, z, ry, col = 0x7a1420, h = 0.6) {
  return F.at(x, z, ry, () => { F.lathe([[0.22, 0], [0.22, 0.018], [0.05, 0.04], [0.03, 0.08], [0.03, h - 0.04]], 0, 0, 0, 'steel', GOLD, 14).cyl(0, h, 0, 0.23, 0.1, 'leather', col, { seg: 18, r2: 0.21 });
    F.geo(new THREE.CylinderGeometry(0.235, 0.225, 0.32, 10, 1, false, PI * 0.68, PI * 0.64), 0, h + 0.21, 0.02, 'leather', col).geo(new THREE.TorusGeometry(0.235, 0.02, 5, 10, PI * 0.64).rotateZ(-PI * 0.82), 0, h + 0.375, 0.02, 'steel', GOLD, { rx: PI / 2 }); });
}
// three of them round a half-moon table (playact.js knows the places)
export function tableChairs(F, sx = 1, col = 0x7a1420) { for (const t of [-0.9, 0, 0.9]) chair(F, Math.sin(t) * 2.05 * sx, -Math.cos(t) * 2.05, -t, col); }
// blackjack: a half round table, the players on -z round the curve, the dealer on +z
export function blackjack(F, rnd) {
  const H = (r0, r1, h, rx = 1) => new THREE.CylinderGeometry(r0, r1, h, 32, 1, false, PI / 2, PI).scale(1, 1, rx);
  F.geo(H(0.95, 1.05, 0.74), 0, 0.37, 0.05, 'wood', 0x4a2416).box(0, 0.37, 0.07, 2.0, 0.74, 0.06, 'wood', 0x3a1a10).geo(H(1.68, 1.6, 0.1), 0, 0.79, 0, 'wood', 0x3a1a10).geo(H(1.0, 1.0, 0.03), 0, 0.62, 0.03, 'steel', GOLD);
  F.geo(new THREE.TorusGeometry(1.64, 0.085, 10, 40, PI), 0, 0.865, 0, 'leather', 0x231410, { rx: -PI / 2 }); oval(F, F.pr, 0, 0.853, 0, 1.6, 1.6, 'cs:bj', 0xffffff, PI / 2, PI * 1.5, [-1.6, -1.6, 1.6, 0], 32);
  F.box(0, 0.85, 0.045, 3.3, 0.06, 0.09, 'wood', 0x5a2e1a, { bevel: 0.015 });
  F.box(0, 0.866, -0.13, 1.0, 0.03, 0.2, 'steel', 0x23242a, { bevel: 0.006 }); for (let i = 0; i < 10; i++) F.geo(new THREE.CylinderGeometry(0.0195, 0.0195, 0.16, 10), -0.43 + i * 0.096, 0.885, -0.13, 'powder', CHIPS[(i * 3) % 7], { rx: PI / 2 });
  F.box(0.85, 0.905, -0.2, 0.17, 0.1, 0.3, 'powder', 0x141416, { rx: -0.12, bevel: 0.015 }).box(-0.85, 0.9, -0.2, 0.13, 0.09, 0.13, 'powder', 0x3a1a10, { bevel: 0.01 });
  card(F, -0.05, 0.8565, -0.45, 0, PI); card(F, 0.07, 0.8565, -0.45, -1, PI);
  for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.575, s = Math.sin(a), c = Math.cos(a), n = 2 + Math.floor(rnd() * 9); if (i === 2 || rnd() < 0.75) { card(F, s * 1.06 - 0.03, 0.8565, c * 1.06, i, a + PI + 0.06); card(F, s * 1.06 + 0.05, 0.8605, c * 1.06 - 0.03, i + 1, a + PI - 0.05); chips(F, s * 1.35, 0.854, c * 1.35, n, CHIPS[i], 0.024); } }
  F.box(1.3, 0.94, -0.16, 0.2, 0.13, 0.012, 'steel', GOLD, { ry: 0.5, bevel: 0.003 });
  return F.block(0, -0.75, 1.5, 0.75, 0.85);
}
// roulette: 3.4 long along x, the wheel's bowl at x = 1.1 (interiors.js turns the wheel in it), players on -z
export function roulette(F, rnd) {
  F.box(0, 0.36, 0, 2.7, 0.72, 1.0, 'wood', 0x4a2416, { bevel: 0.02 }); for (const s of [-1, 1]) for (let i = -2; i < 3; i++) F.box(i * 0.52, 0.36, s * 0.506, 0.44, 0.5, 0.02, 'wood', 0x6a3a22, { bevel: 0.01 });
  F.box(0, 0.76, 0, 3.4, 0.1, 1.55, 'wood', 0x3a1a10, { bevel: 0.03 }).box(0, 0.08, 0, 2.8, 0.05, 1.1, 'steel', GOLD, { bevel: 0.01 });
  F.at(-0.62, 0, PI, () => F.flat(F.pr, 0, 0.8145, 0, 2.04, 1.3, 'cs:roul', 0xffffff, 1)); // (reads right for the players)
  for (const s of [-1, 1]) F.geo(new THREE.CapsuleGeometry(0.065, 3.2, 6, 14), 0, 0.835, s * 0.735, 'leather', 0x231410, { rz: PI / 2 }).geo(new THREE.CapsuleGeometry(0.065, 1.35, 6, 14), s * 1.665, 0.835, 0, 'leather', 0x231410, { rx: PI / 2 });
  F.lathe([[0.001, 0], [0.5, 0], [0.64, 0.12], [0.7, 0.22], [0.7, 0.26], [0.66, 0.27], [0.62, 0.235], [0.6, 0.22]], 1.02, 0.81, 0, 'wood', 0x5a2a16, 44).geo(new THREE.TorusGeometry(0.68, 0.014, 8, 48), 1.02, 1.08, 0, 'steel', GOLD, { rx: PI / 2 });
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2; F.box(1.02 + Math.sin(a) * 0.64, 1.066, Math.cos(a) * 0.64, 0.02, 0.014, 0.05, 'steel', GOLD, { ry: a, bevel: 0.004 }); }
  for (let i = 0; i < 16; i++) chips(F, -1.35 + rnd() * 1.5, 0.8155, -0.42 + rnd() * 0.62, 1 + Math.floor(rnd() * 6), CHIPS[i % 7], 0.023);
  for (let i = 0; i < 6; i++) chips(F, 0.1 + (i % 3) * 0.055, 0.8155, 0.52 + Math.floor(i / 3) * 0.055, 20, CHIPS[i], 0.023);
  F.rod([-0.9, 0.83, 0.55], [-0.15, 0.83, 0.42], 0.008, 'wood', 0xb07a40).box(-0.92, 0.828, 0.553, 0.03, 0.02, 0.16, 'wood', 0xb07a40, { ry: 0.17, bevel: 0.004 });
  return F.block(0, 0, 1.6, 0.75, 0.8);
}
// a poker table, an oval 3.1 x 1.9, the dealer on +z
export function poker(F, rnd, hi) {
  const w = hi ? 0x2a1210 : 0x4a2416, E = (r, t) => new THREE.TorusGeometry(r, t, 10, 56).scale(1.55, 0.95, 1);
  F.geo(new THREE.CylinderGeometry(0.42, 0.62, 0.74, 28).scale(1.5, 1, 0.9), 0, 0.38, 0, 'wood', w).geo(new THREE.CylinderGeometry(0.65, 0.68, 0.05, 28).scale(1.5, 1, 0.9), 0, 0.03, 0, 'steel', GOLD).geo(new THREE.CylinderGeometry(1, 0.96, 0.09, 56).scale(1.55, 1, 0.95), 0, 0.785, 0, 'wood', w);
  oval(F, F.pr, 0, 0.8335, 0, 1.5, 0.92, 'cs:poker' + (hi ? 'hi' : ''), 0xffffff, 0, 2 * PI, [1.5, 0.92, -1.5, -0.92], 44); F.geo(E(1, 0.085), 0, 0.85, 0, 'leather', hi ? 0x1a0f0e : 0x241510, { rx: PI / 2 }).geo(E(0.9, 0.012), 0, 0.837, 0, 'steel', GOLD, { rx: PI / 2 });
  F.box(0, 0.85, 0.62, 0.9, 0.035, 0.17, 'steel', 0x23242a, { bevel: 0.006 }); for (let i = 0; i < 9; i++) F.geo(new THREE.CylinderGeometry(0.0195, 0.0195, 0.13, 10), -0.38 + i * 0.095, 0.871, 0.62, 'powder', CHIPS[(i * 2) % 7], { rx: PI / 2 });
  for (let i = 0; i < 4; i++) card(F, -0.52 + i * 0.26, 0.837, -0.03, i, PI, 1.7); card(F, 0.62, 0.85, 0.45, -1, 0.1); F.box(0.62, 0.842, 0.45, 0.086, 0.014, 0.12, 'powder', 0xf4f2ec, { ry: 0.1, bevel: 0 });
  [[-1.1, -0.15], [-0.7, -0.55], [0, -0.66], [0.7, -0.55], [1.1, -0.15]].forEach(([x, z], i) => { const a = Math.atan2(x, z); for (let k = 0; k < 3; k++) chips(F, x + (k - 1) * 0.055, 0.834, z + (k % 2) * 0.03, 3 + Math.floor(rnd() * 12), CHIPS[(i + k * 2) % 7], 0.024); card(F, x * 0.8 - 0.02, 0.837, z * 0.72, -1, a); card(F, x * 0.8 + 0.03, 0.839, z * 0.72 + 0.01, -1, a + 0.2); });
  for (let k = 0; k < 7; k++) chips(F, -0.1 + rnd() * 0.3, 0.834, 0.2 + rnd() * 0.14, 1 + Math.floor(rnd() * 5), CHIPS[k], 0.024);
  return F.block(0, 0, 1.4, 0.85, 0.85);
}
// the cashier's cage: a counter 10 long with four windows behind gold bars; customers on +z
export function cage(F, L = 10) {
  F.box(0, 0.07, 0, L - 0.1, 0.14, 0.86, 'powder', 0x120a08, { bevel: 0 }).box(0, 0.62, 0, L, 0.98, 0.9, 'wood', 0x3a1a10, { bevel: 0.01 }).box(0, 1.16, 0.02, L + 0.06, 0.08, 1.06, 'marbleDark', null, { bevel: 0.015 }).box(0, 1.105, 0.46, L, 0.03, 0.03, 'steel', GOLD);
  const n = 8; for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n; F.box(x, 0.62, 0.455, L / n - 0.16, 0.74, 0.022, 'wood', 0x5a2a18, { bevel: 0.01 }).box(x, 0.62, 0.468, L / n - 0.4, 0.5, 0.016, 'wood', 0x4a2214, { bevel: 0.008 }); }
  const W = L / 4; for (let i = 0; i <= 4; i++) { const x = -L / 2 + i * W + (i === 0 ? 0.07 : i === 4 ? -0.07 : 0); F.box(x, 2.45, 0, 0.14, 2.5, 0.16, 'wood', 0x3a1a10, { bevel: 0.012 }).box(x, 2.45, 0.085, 0.04, 2.3, 0.016, 'steel', GOLD); }
  F.box(0, 3.1, 0, L, 0.12, 0.14, 'wood', 0x3a1a10, { bevel: 0.01 }).box(0, 3.72, 0, L, 0.1, 0.18, 'steel', GOLD, { bevel: 0.01 }); F.nb = true;
  for (let i = 0; i < 4; i++) { const x = -L / 2 + (i + 0.5) * W; for (let k = -7; k <= 7; k++) { const X = x + k * (W - 0.24) / 15, y0 = Math.abs(k) < 3 ? 1.62 : 1.2; F.cyl(X, (y0 + 3.04) / 2, 0, 0.011, 3.04 - y0, 'steel', GOLD, { seg: 6 }).cyl(X, 3.42, 0, 0.011, 0.52, 'steel', GOLD, { seg: 6 }); } F.box(x, 1.62, 0, 0.86, 0.03, 0.03, 'steel', GOLD).box(x, 2.3, 0, W - 0.2, 0.026, 0.026, 'steel', GOLD); for (const s of [-1, 1]) F.box(x + s * 0.43, 1.41, 0, 0.03, 0.42, 0.03, 'steel', GOLD); F.box(x, 1.208, 0.1, 0.5, 0.016, 0.3, 'steel', 0x8c9096, { bevel: 0.004 }); }
  F.nb = false; for (let i = 0; i < 4; i++) { const x = -L / 2 + (i + 0.5) * W; F.glowBox(x, 3.42, 0.03, 0.34, 0.2, 0.04, 0xffc860); for (let k = 0; k < 6; k++) chips(F, x - 0.7 + (k % 3) * 0.05, 1.2, -0.2 + Math.floor(k / 3) * 0.05, 18, CHIPS[(k + i) % 7], 0.023); F.lamp(x, 2.4, 0.5, 0xffd9a0, 0.4, 1.7); }
  return F.block(0, 0, L / 2, 0.45, 1.2);
}
// behind the cage: shelves of racked chips, a safe, the rates board; the back on the wall
export function cageBack(F) {
  for (const s of [-1, 1]) { F.box(s * 3.2, 1.1, 0.02, 2.6, 2.2, 0.04, 'wood', 0x3a1a10).box(s * 3.2, 2.22, 0.18, 2.7, 0.05, 0.38, 'wood', 0x3a1a10); for (const q of [-1, 1]) F.box(s * 3.2 + q * 1.28, 1.1, 0.18, 0.05, 2.2, 0.34, 'wood', 0x3a1a10); for (let j = 0; j < 4; j++) { const y = 0.3 + j * 0.5; F.box(s * 3.2, y, 0.18, 2.5, 0.03, 0.32, 'wood', 0x5a2a18); F.nb = true; for (let i = 0; i < 15; i++) for (let k = 0; k < 2; k++) F.cyl(s * 3.2 - 1.12 + i * 0.16, y + 0.115, 0.12 + k * 0.12, 0.045, 0.2, 'powder', CHIPS[(i + j * 2) % 7], { seg: 10 }); F.nb = false; } }
  F.print(-1.35, 1.9, 0.034, 0.9, 0.45, 'cs:rates').box(-1.35, 1.9, 0.015, 0.98, 0.53, 0.03, 'steel', GOLD);
}
// the Lucky Wheel's stand (the wheel itself is interiors.js's): a pedestal, two posts, the pointer and a ring of bulbs
export function luckyStand(F, y, r) {
  F.box(0, 0.12, 0, 1.6, 0.24, 0.7, 'wood', 0x3a1a10, { bevel: 0.02 }).box(0, 0.45, 0, 1.2, 0.44, 0.5, 'wood', 0x5a2a18, { bevel: 0.03 }).box(0, 0.68, 0, 1.3, 0.05, 0.56, 'steel', GOLD, { bevel: 0.012 });
  F.geo(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.07, 56), 0, y, 0, 'wood', 0x2a120c, { rx: PI / 2 }).geo(new THREE.TorusGeometry(r + 0.07, 0.085, 10, 60), 0, y, 0.03, 'steel', GOLD);
  for (const q of [-1, 1]) F.box(q * 0.42, 0.95, -0.06, 0.12, 0.6, 0.08, 'steel', GOLD, { bevel: 0.01 });
  for (let i = 0; i < 24; i++) { const a = i * PI / 12; F.glowBall(Math.sin(a) * (r + 0.07), y + Math.cos(a) * (r + 0.07), 0.118, 0.028, i % 2 ? 0xfff2c0 : 0xff6a5a, 8); }
  for (let i = 0; i < 20; i++) { const a = (i + 0.5) * PI / 10; F.geo(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 6), Math.sin(a) * (r - 0.05), y + Math.cos(a) * (r - 0.05), 0.085, 'steel', GOLD, { rx: PI / 2 }); }
  F.geo(new THREE.ConeGeometry(0.075, 0.26, 4), 0, y + r - 0.02, 0.15, 'powder', 0xe02020, { rx: PI }).lathe([[0.001, 0.1], [0.1, 0.06], [0.13, 0], [0.001, 0]], 0, y, 0.06, 'steel', GOLD, 24, { rx: PI / 2 }); return F.lamp(0, y, 0.8, 0xffe0a0, 0.5, 1.8);
}
export function turntable(F, r = 2.4) { F.lathe([[0.001, 0], [r + 0.12, 0], [r + 0.12, 0.05], [r, 0.1], [r - 0.04, 0.3], [r - 0.12, 0.32], [0.001, 0.32]], 0, 0, 0, 'marbleDark', null, 64); for (let i = 0; i < 40; i++) { const a = i * PI / 20; F.glowBall(Math.sin(a) * (r + 0.02), 0.13, Math.cos(a) * (r + 0.02), 0.02, 0xfff0c0, 6); } return F.block(0, 0, r, r, 0.3); }
// a wall lamp: a gold bracket and two lit candles
export function sconce(F, y) { F.box(0, y, 0.02, 0.1, 0.34, 0.03, 'steel', GOLD, { bevel: 0.01 }); for (const s of [-1, 1]) { F.tube([[0, y - 0.06, 0.03], [s * 0.07, y - 0.09, 0.09], [s * 0.1, y, 0.1]], 0.009, 'steel', GOLD, 8, 6).cyl(s * 0.1, y + 0.05, 0.1, 0.014, 0.1, 'powder', 0xf6efe0, { seg: 8 }); F.glowBall(s * 0.1, y + 0.125, 0.1, 0.026, 0xffe0a0, 8); } return F.lamp(0, y + 0.1, 0.35, 0xffc890, 0.5, 1.6); }
