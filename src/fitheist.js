// The pieces of a vault level (heistbank.js's bank vault, heistcasino.js's back of house): straight wall runs, deposit
// boxes, the round door, cash carts, gold, the security room's machines. A piece's front is +z unless it says otherwise.
import * as THREE from 'three';
import { Fit, seed } from './fit.js';

const PI = Math.PI, GOLD = 0xe2b64a, UP = (g) => { const m = new THREE.Group(); g(m); return m; };
export { UP as part };
// a wall's inner face from (x0, z0) to (x1, z1), going clockwise round the room as you look down on it. low: a panelled lower
// part [height, surface, colour, rail colour]; y0: where it starts (over a doorway)
export function run(F, x0, z0, x1, z1, h, wall, { low, y0 = 0, base = 0x2a1c12, crown, step = 0.45, course = 0 } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0); if (L < 0.02) return F;
  return F.at((x0 + x1) / 2, (z0 + z1) / 2, ry, () => {
    const a = low && !y0 ? low[0] : y0; F.sheet([-L / 2, a, 0], [L, 0, 0], [0, h - a, 0], wall[0], wall[1], step);
    if (low && !y0) {
      F.sheet([-L / 2, 0, 0.012], [L, 0, 0], [0, a, 0], low[1], low[2], step).box(0, a, 0.03, L, 0.05, 0.06, low[4] || 'steel', low[3], { bevel: 0.008 });
      const n = Math.max(1, Math.round(L / 0.95)); if (low[1] === 'wood') for (let i = 0; i < n; i++) F.box(-L / 2 + ((i + 0.5) * L) / n, a * 0.54, 0.02, L / n - 0.16, a - 0.34, 0.02, 'wood', low[5] || low[2], { bevel: 0.007 });
    }
    if (!y0 && base !== null) F.box(0, 0.06, 0.018, L, 0.12, 0.036, 'wood', base, { bevel: 0.005 });
    if (course) for (let y = a + course, k = 0; y < h - 0.3; y += course, k++) { F.print(0, y, 0.004, L, 0.02, 'white', 0xb9ad93); const n = Math.max(1, Math.round(L / (course * 1.9))), q = L / n; for (let i = 0; i <= n; i++) { const X = -L / 2 + (i + (k % 2 ? 0.5 : 0)) * q; if (X > -L / 2 + 0.05 && X < L / 2 - 0.05) F.print(X, y - course / 2, 0.004, 0.012, course - 0.02, 'white', 0xb9ad93); } } // (blocks of cut stone)
    if (crown) F.box(0, h - 0.05, 0.04, L, 0.1, 0.08, 'plaster', crown, { bevel: 0.02 }).box(0, h - 0.12, 0.02, L, 0.03, 0.04, 'steel', GOLD, { bevel: 0 });
  });
}
export const floor = (F, x0, z0, x1, z1, name, col = null, y = 0, step = 0.4) => F.sheet([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], name, col, step);
export const ceil = (F, x0, z0, x1, z1, h, name, col = null) => F.sheet([x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], name, col, 0.5);
// a doorway's trim through a wall t thick that runs along x (gap w wide, h high)
export function jamb(F, x, z, ry, w, h, t, name = 'wood', col = 0x3a2416) { F.at(x, z, ry, () => { for (const s of [-1, 1]) F.box(s * (w / 2 - 0.02), h / 2, 0, 0.06, h, t + 0.06, name, col, { bevel: 0.008 }); F.box(0, h - 0.01, 0, w + 0.1, 0.08, t + 0.07, name, col, { bevel: 0.008 }); }); }
// steps going up away from you: n treads w wide, and the well's side walls, back and ceiling (the room's wall is at z = 0)
export function stairs(F, w, len, n, rise, h, wall, tread, rail = GOLD) {
  const d = len / n; for (let i = 0; i < n; i++) F.box(0, ((i + 1) * rise) / 2, -(i + 0.5) * d, w, (i + 1) * rise, d, tread[0], tread[1], { bevel: 0 }).box(0, (i + 1) * rise + 0.006, -(i + 0.06) * d, w - 0.02, 0.014, 0.05, 'rubber', 0x2a2a2c, { bevel: 0 });
  for (const s of [-1, 1]) { F.sheet([s * w / 2, 0, s < 0 ? 0 : -len], [0, 0, s < 0 ? -len : len], [0, h, 0], wall[0], wall[1]); F.rod([s * (w / 2 - 0.09), 0.95, 0], [s * (w / 2 - 0.09), 0.95 + n * rise, -len], 0.024, 'steel', rail); for (const t of [0.12, 0.6]) F.rod([s * (w / 2), 0.93 + t * n * rise, -len * t], [s * (w / 2 - 0.09), 0.95 + t * n * rise, -len * t], 0.012, 'steel', rail, 6); }
  F.sheet([-w / 2, 0, -len], [w, 0, 0], [0, h, 0], wall[0], wall[1]).sheet([-w / 2, h, -len], [w, 0, 0], [0, 0, len], 'plaster', 0x8a867c);
}
// a wall of deposit boxes, L wide, from y0 up in rows of the heights given
const ROWS = [0.42, 0.42, 0.3, 0.3, 0.22, 0.22, 0.22, 0.16, 0.16, 0.16];
export function deposit(F, L, y0, rnd, { col = 0xb9bec4, trim = GOLD, rows = ROWS } = {}) {
  const H = rows.reduce((a, b) => a + b, 0); F.box(0, y0 + H / 2, 0.02, L, H + 0.08, 0.04, 'steel', 0x3a3e43, { bevel: 0 }); for (const y of [y0 - 0.03, y0 + H + 0.03]) F.box(0, y, 0.045, L, 0.06, 0.09, 'steel', trim, { bevel: 0.008 });
  let y = y0; for (const h of rows) {
    const w = h > 0.35 ? 0.5 : h > 0.2 ? 0.34 : 0.27, n = Math.max(1, Math.round((L - 0.04) / w)), q = (L - 0.04) / n;
    for (let i = 0; i < n; i++) { const x = -L / 2 + 0.02 + (i + 0.5) * q, k = 0.86 + rnd() * 0.2, c = (Math.min(255, ((col >> 16) & 255) * k) << 16) | (Math.min(255, ((col >> 8) & 255) * k) << 8) | Math.min(255, (col & 255) * k);
      F.box(x, y + h / 2, 0.049, q - 0.014, h - 0.014, 0.02, 'steel', c, { bevel: 0 }).print(x, y + h * 0.7, 0.0605, Math.min(0.09, q * 0.4), Math.min(0.035, h * 0.2), 'white', 0xc9a24a).print(x - q * 0.2, y + h * 0.36, 0.0605, 0.022, 0.022, 'white', 0x1b1c1e).print(x + q * 0.2, y + h * 0.36, 0.0605, 0.022, 0.022, 'white', 0x1b1c1e); }
    y += h;
  }
}
// a round opening in a wall at the origin (its room side is -z): the plate, the lined hole through to z1, rivets, rings,
// the hinge's knuckles. HR the hole's radius, CY its middle, w half the plate's width, h its height, hx / hz the hinge
export function roundHole(F, { HR, CY, FZ, Z1, w, h, hx, hz, plate = 0x767d84, trim = null, jw, rings }) {
  const holed = (a, b, d, z, c) => { const s = new THREE.Shape(); s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, 0); const p = new THREE.Path(); p.absarc(0, CY, HR, 0, PI * 2, true); s.holes.push(p); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 40 }); F.geo(g, 0, 0, z, 'steel', c); };
  holed(w, h, 0.12, FZ, plate); holed(jw, h, Z1 - FZ - 0.12, FZ + 0.12, 0x7c8389);
  F.geo(new THREE.CylinderGeometry(HR - 0.005, HR - 0.005, Z1 - FZ, 56, 1, true).scale(-1, 1, 1), 0, CY, (FZ + Z1) / 2, 'steel', 0xb9c0c6, { rx: PI / 2 });
  for (const [r, t, z] of rings || [[HR + 0.32, 0.09, FZ - 0.01], [HR + 0.5, 0.03, FZ - 0.005]]) F.geo(new THREE.TorusGeometry(r, t, 10, 56), 0, CY, z, 'steel', trim);
  for (let k = 0; k < 28; k++) { const a = (k / 28) * PI * 2, X = Math.cos(a) * (HR + 0.66), Y = CY + Math.sin(a) * (HR + 0.66); if (Y > 0.12 && Y < h - 0.1 && Math.abs(X) < w - 0.05) F.cyl(X, Y, FZ - 0.015, 0.045, 0.05, 'steel', trim, { rx: PI / 2, seg: 10, r2: 0.05 }); }
  for (const s of [-1, 1]) for (let k = 0; k < Math.floor((h - 0.3) / 0.35); k++) F.cyl(s * (w - 0.13), 0.25 + k * 0.35, FZ - 0.015, 0.045, 0.05, 'steel', trim, { rx: PI / 2, seg: 10, r2: 0.05 });
  for (const s of [-1, 1]) F.cyl(hx, CY + s * 0.85, hz, 0.15, 0.62, 'steel', null, { seg: 20 }).box(hx + 0.05, CY + s * 0.85, FZ - 0.09, 0.5, 0.7, 0.2, 'steel', 0x3a3f45, { bevel: 0.02 }).cyl(hx, CY + s * 0.85 + 0.33, hz, 0.17, 0.05, 'steel', trim || 0x3a3f45, { seg: 20 }).cyl(hx, CY + s * 0.85 - 0.33, hz, 0.17, 0.05, 'steel', trim || 0x3a3f45, { seg: 20 });
  F.cyl(hx, CY, hz, 0.06, 2.4, 'steel', 0x55595e, { seg: 12 });
}
// the round door itself, in its own group: its middle the origin, its face towards -z; hx, sz: the hinge from there
export function roundDoor(g, { DR, HR, DT, hx, sz, trim = null, bolts = 16, face }) {
  const F = new Fit(), Z = -DT / 2; F.nb = true;
  F.geo(new THREE.CylinderGeometry(DR, DR, DT, 64), 0, 0, 0, 'steel', 0xaab1b7, { rx: PI / 2 });
  for (let k = 0; k < 6; k++) F.geo(new THREE.TorusGeometry(DR + 0.001, 0.012, 5, 56), 0, 0, Z + 0.12 + k * 0.08, 'steel', 0x3a3f45);
  F.geo(new THREE.LatheGeometry([[HR + 0.2, 0.03], [HR + 0.2, 0], [HR + 0.12, -0.03], [HR - 0.06, -0.045], [HR - 0.09, -0.012]].map((p) => new THREE.Vector2(p[0], p[1])), 64), 0, 0, Z, 'steel', trim, { rx: PI / 2 });
  F.geo(new THREE.RingGeometry(DR - 0.1, HR + 0.2, 56), 0, 0, Z + 0.03, 'steel', 0x3a3f45); // (the seal behind the flange)
  for (let k = 0; k < 20; k++) { const a = (k / 20) * PI * 2; F.cyl(Math.cos(a) * (HR + 0.05), Math.sin(a) * (HR + 0.05), Z - 0.035, 0.035, 0.05, 'steel', null, { rx: -PI / 2, seg: 8, r2: 0.04 }); }
  for (let k = 0; k < bolts; k++) { const a = (k / bolts) * PI * 2, c = Math.cos(a), s = Math.sin(a); F.rod([c * (DR - 0.1), s * (DR - 0.1), 0.06], [c * (DR + 0.25), s * (DR + 0.25), 0.06], 0.065, 'steel', 0xdfe3e6, 12); }
  // on the face: the boss, bars out to the bolts, a gear box, the dial, the strap arms to the hinge
  F.geo(new THREE.CylinderGeometry(0.62, 0.7, 0.07, 48), 0, 0, Z - 0.06, 'steel', 0xc4cace, { rx: -PI / 2 }).geo(new THREE.TorusGeometry(0.66, 0.025, 8, 48), 0, 0, Z - 0.075, 'steel', trim);
  for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * PI * 2, c = Math.cos(a), s = Math.sin(a); F.rod([c * 0.6, s * 0.6, Z - 0.075], [c * (DR - 0.14), s * (DR - 0.14), Z - 0.075], 0.032, 'steel', 0xd4d9dd, 10).box(c * 1.02, s * 1.02, Z - 0.06, 0.16, 0.12, 0.09, 'steel', trim, { rz: a, bevel: 0.012 }); }
  F.cyl(0, 0, Z - 0.17, 0.24, 0.24, 'steel', 0x9aa1a8, { rx: PI / 2, seg: 28, r2: 0.2 }).cyl(0, 0, Z - 0.35, 0.1, 0.12, 'steel', GOLD, { rx: PI / 2, seg: 20 });
  F.cyl(0, 0.78, Z - 0.09, 0.17, 0.1, 'steel', 0x26292d, { rx: PI / 2, seg: 28 }).geo(new THREE.TorusGeometry(0.17, 0.02, 8, 28), 0, 0.78, Z - 0.12, 'steel', GOLD).cyl(0, 0.78, Z - 0.17, 0.05, 0.07, 'steel', null, { rx: PI / 2, seg: 16 });
  for (let k = 0; k < 20; k++) { const a = (k / 20) * PI * 2; F.box(Math.cos(a) * 0.12, 0.78 + Math.sin(a) * 0.12, Z - 0.142, k % 5 ? 0.018 : 0.035, 0.007, 0.004, 'powder', 0xffffff, { rz: a, bevel: 0 }); }
  for (const s of [-1, 1]) F.box((hx + 0.9) / 2, s * 0.85, sz, hx - 0.9, 0.24, 0.14, 'steel', 0x8d949a, { bevel: 0.02 }).cyl(0.98, s * 0.85, sz - 0.08, 0.05, 0.05, 'steel', trim, { rx: PI / 2, seg: 12 }).cyl(hx - 0.32, s * 0.85, sz - 0.08, 0.05, 0.05, 'steel', trim, { rx: PI / 2, seg: 12 });
  F.done(g); if (face) { const m = new THREE.Mesh(new THREE.CircleGeometry(DR - 0.08, 56), face); m.position.z = Z - 0.035; m.rotation.y = PI; g.add(m); }
}
export function doorWheel(g, trim = null, n = 6) { const F = new Fit(); F.nb = true; F.geo(new THREE.TorusGeometry(0.5, 0.03, 10, 44), 0, 0, 0, 'steel', trim).cyl(0, 0, 0, 0.13, 0.09, 'steel', trim, { rx: PI / 2, seg: 20 }); for (let k = 0; k < n; k++) { const a = (k / n) * PI * 2, c = Math.cos(a), s = Math.sin(a); F.rod([c * 0.06, s * 0.06, 0], [c * 0.72, s * 0.72, 0], 0.024, 'steel', 0xdfe3e6, 10).ball(c * 0.76, s * 0.76, 0, 0.055, 'steel', trim, { seg: 12, seg2: 8 }); } F.done(g); }
// a steel cart on castors, 1.2 x 0.75 (the shelves at 0.37 and 0.93), and the money that sits on it
export function cart(F, x, z) {
  F.at(x, z, 0, () => {
    for (const y of [0.345, 0.905]) { F.box(0, y, 0, 1.2, 0.04, 0.75, 'steel', 0xa8aeb4, { bevel: 0.006 }); for (const s of [-1, 1]) F.box(0, y + 0.045, s * 0.365, 1.2, 0.06, 0.014, 'steel', 0x8d949a, { bevel: 0 }).box(s * 0.592, y + 0.045, 0, 0.014, 0.056, 0.7, 'steel', 0x8d949a, { bevel: 0 }); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) F.rod([a * 0.57, 0.12, b * 0.345], [a * 0.57, 0.95, b * 0.345], 0.018, 'steel', null, 8).cyl(a * 0.57, 0.055, b * 0.345, 0.055, 0.035, 'rubber', 0x1b1c1e, { rz: PI / 2, seg: 16 }).box(a * 0.57, 0.1, b * 0.345, 0.055, 0.06, 0.05, 'steel', 0x6a7076, { bevel: 0 });
    F.tube([[0.57, 0.9, -0.345], [0.7, 1.06, -0.33], [0.7, 1.06, 0.33], [0.57, 0.9, 0.345]], 0.016, 'rubber', 0x26282b, 20, 8).block(0, 0, 0.6, 0.38, 0.95);
  });
}
// strapped bundles of bills on a shelf nx by nz, h layers high (about 0.31 x 0.13 each)
export function bricks(F, x, y, z, nx, nz, h, rnd, { w = 0.31, d = 0.2, t = 0.085, miss = 0.12 } = {}) {
  for (let k = 0; k < h; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (k === h - 1 && rnd() < miss * 2) continue; const X = x + (i - (nx - 1) / 2) * w, Z = z + (j - (nz - 1) / 2) * d, Y = y + (k + 0.5) * t, a = (rnd() - 0.5) * 0.06;
    F.box(X, Y, Z, w - 0.025, t - 0.004, d - 0.034, 'powder', 0xa5bd8f, { bevel: 0, ry: a }).box(X, Y, Z, 0.045, t, d - 0.018, 'powder', [0xf4efe0, 0xe8c860, 0xb8d0e8][Math.floor(rnd() * 3)], { bevel: 0, ry: a });
    F.flat(F.pr, X - w * 0.24, Y + t / 2 + 0.0015, Z, w * 0.36, d - 0.04, 'cash').flat(F.pr, X + w * 0.24, Y + t / 2 + 0.0015, Z, w * 0.36, d - 0.04, 'cash');
  }
}
export function cartCash(k) { return UP((g) => { const F = new Fit(), r = seed(71 + k * 13); F.nb = true; bricks(F, 0, 0.927, 0, 3, 3, 3, r); bricks(F, 0, 0.367, 0, 3, 3, 2, r); F.done(g); }); }
// a gold bar, long along x (0.25 m), sloped sides
let BAR = null;
const barGeo = () => { if (BAR) return BAR; const s = new THREE.Shape(); s.moveTo(-0.045, 0); s.lineTo(0.045, 0); s.lineTo(0.033, 0.045); s.lineTo(-0.033, 0.045); s.lineTo(-0.045, 0); BAR = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.125).rotateY(PI / 2); BAR.userData.keep = true; return BAR; };
export function bars(F, x, y, z, nx, nz, h) { for (let k = 0; k < h; k++) { const t = k % 2, A = t ? nz : nx, B = t ? nx : nz, W = nx * 0.27, D = nz * 0.1; void A; void B; for (let i = 0; i < (t ? Math.floor(W / 0.1) : nx); i++) for (let j = 0; j < (t ? Math.max(1, Math.floor(D / 0.27)) : nz); j++) { const X = t ? x - W / 2 + 0.05 + i * 0.1 : x + (i - (nx - 1) / 2) * 0.27, q = Math.max(1, Math.floor(D / 0.27)), Z = t ? z + (j - (q - 1) / 2) * (D / q) : z + (j - (nz - 1) / 2) * 0.1; F.geo(barGeo().clone(), X, y + k * 0.047, Z, 'steel', 0xf0b429, t ? { ry: PI / 2 } : undefined); } } }
export function palletGold() { return UP((g) => { const F = new Fit(); F.nb = true; bars(F, 0, 0.149, 0, 4, 8, 5); F.done(g); }); }
// a machine rack (1 x 0.7 x 2.1): vents, drives, little lights
export function serverRack(F, rnd, w = 1) {
  F.box(0, 1.05, 0, w, 2.1, 0.7, 'powder', 0x1a1c20, { bevel: 0.01 }).box(0, 1.05, 0.352, w - 0.1, 1.94, 0.012, 'powder', 0x0c0d0f, { bevel: 0 });
  for (let k = 0; k < 11; k++) { const y = 0.18 + k * 0.17, s = k % 4; F.box(0, y, 0.364, w - 0.14, 0.145, 0.02, 'steel', s === 2 ? 0x4a5058 : 0x2c3036, { bevel: 0.004 }); for (let i = 0; i < 7; i++) if (rnd() < 0.7) F.lit(-w / 2 + 0.13 + i * 0.035, y + 0.035, 0.3755, 0.014, 0.012, 'white', [0x2dff7a, 0x2dff7a, 0x35a0ff, 0xffb020][Math.floor(rnd() * 4)]); for (let i = 0; i < 6; i++) F.print(w / 2 - 0.13 - i * 0.05, y, 0.3755, 0.034, 0.1, 'white', 0x0a0b0c); }
  F.block(0, 0, w / 2, 0.35, 2.1);
}
// a money counter with a little stack in it; a caged ceiling light; a wire shelf of bricks
export function counterMachine(F, x, y, z, ry = 0) { F.at(x, z, ry, () => { F.box(0, 0.09, 0, 0.3, 0.18, 0.26, 'powder', 0xd9dcde, { bevel: 0.02 }).box(0, 0.235, -0.05, 0.28, 0.12, 0.14, 'powder', 0x3a3f45, { bevel: 0.012, rx: 0.25 }).box(0, 0.2, 0.06, 0.17, 0.05, 0.08, 'powder', 0xa5bd8f, { bevel: 0, rx: 0.4 }).box(0, 0.045, 0.16, 0.2, 0.012, 0.09, 'powder', 0x26282b, { bevel: 0 }).lit(0.09, 0.14, 0.1315, 0.09, 0.03, 'white', 0x39e07a).print(-0.08, 0.13, 0.1315, 0.08, 0.05, 'keys', 0xffffff); }, y); }
export function cagedLight(F, x, z, top) { F.box(x, top - 0.03, z, 0.56, 0.06, 0.56, 'powder', 0x3a3e43, { bevel: 0.008 }); F.flat(F.gl, x, top - 0.064, z, 0.48, 0.48, 'lens', 0xfff6e6, -1); for (const s of [-1.55, -0.5, 0.5, 1.55]) F.rod([x - 0.27, top - 0.12, z + s * 0.17], [x + 0.27, top - 0.12, z + s * 0.17], 0.008, 'steel', null, 5).rod([x + s * 0.17, top - 0.12, z - 0.27], [x + s * 0.17, top - 0.121, z + 0.27], 0.008, 'steel', null, 5); for (const a of [-1, 1]) for (const b of [-1, 1]) F.rod([x + a * 0.27, top - 0.125, z + b * 0.27], [x + a * 0.27, top - 0.02, z + b * 0.27], 0.01, 'steel', null, 5); F.lamp(x, top - 0.15, z, 0xfff2dc, 1, 2.6); }
export function brickShelf(F, L, rnd) { for (const s of [-1, 0, 1]) for (const q of [-1, 1]) F.rod([s * (L / 2 - 0.02), 0, q * 0.22], [s * (L / 2 - 0.02), 2.2, q * 0.22], 0.016, 'steel', null, 7); for (const y of [0.18, 0.7, 1.22, 1.74]) { F.box(0, y, 0, L, 0.03, 0.48, 'steel', 0x8d949a, { bevel: 0 }); for (let i = 0; i < Math.floor(L / 0.75); i++) if (rnd() < 0.86) bricks(F, -L / 2 + 0.42 + i * 0.75, y + 0.016, 0, 2, 2, 1 + Math.floor(rnd() * 3), rnd); } F.block(0, 0, L / 2, 0.25, 2.1); }
// a wall security camera's bracket out to where it hangs from (dx, dy, dz)
export function camBracket(g, arm) { const F = new Fit(), [x, y, z] = arm, up = Math.abs(y) > Math.hypot(x, z); F.nb = true; F.rod([0, -0.04, 0], [x, y, z], 0.022, 'powder', 0xd4d6d8, 8).ball(0, -0.05, 0, 0.045, 'powder', 0xb4b8bc, { seg: 12, seg2: 8 }); if (up) F.cyl(x, y - 0.012, z, 0.08, 0.024, 'powder', 0xd4d6d8, { seg: 18 }); else F.ball(x, y, z, 0.07, 'powder', 0xd4d6d8, { seg: 12, seg2: 8 }); F.done(g); }
