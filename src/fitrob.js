// What a hold-up needs in a shop (robbery.js dress): the camera, the back-office safe behind its STAFF ONLY partition, the
// glass jewellery cases and the pawn shop's guitars. A piece's front is +z.
import * as THREE from 'three';
import { Fit } from './fit.js';

const PI = Math.PI, GOLD = 0xe8c45a;
// a glass case's cabinet, 1.7 x 0.75; what's in it (own group: gone once it's grabbed) and its glass (own group: gone once
// it's smashed) are made separately
export function caseBase(F, L, D, pawn) {
  const wood = pawn ? 0x4a2c1a : 0x1a1412; F.box(0, 0.05, 0, L - 0.1, 0.1, D - 0.1, 'powder', 0x111113, { bevel: 0 }).box(0, 0.5, 0, L, 0.8, D, 'wood', wood, { bevel: 0.01 }).box(0, 0.915, 0, L + 0.03, 0.035, D + 0.03, 'steel', pawn ? 0x9a7a3a : GOLD, { bevel: 0.006 }).box(0, 0.94, 0, L - 0.06, 0.016, D - 0.06, 'fabric', pawn ? 0x5a1420 : 0x1b2350, { bevel: 0 });
  for (const q of [-1, 1]) for (let i = 0; i < 3; i++) F.box(-L / 3 + (i * L) / 3, 0.5, q * (D / 2 + 0.004), L / 3 - 0.09, 0.62, 0.016, 'wood', pawn ? 0x5e3a22 : 0x2a211c, { bevel: 0.006 }); for (const q of [-1, 1]) F.cyl(L / 3 - 0.2, 0.62, q * (D / 2 + 0.018), 0.014, 0.02, 'steel', GOLD, { rx: PI / 2, seg: 10 });
}
export function caseItems(rnd, L, D) {
  const F = new Fit(), g = new THREE.Group(), y = 0.95; F.nb = true;
  for (let i = 0; i < 5; i++) for (const q of [-1, 1]) {
    const x = -L / 2 + ((i + 0.5) * L) / 5, z = q * D * 0.21, k = Math.floor(rnd() * 4), G = rnd() < 0.65 ? GOLD : 0xe4e8ec, J = [0xffffff, 0xff4a6a, 0x4aa8ff, 0x3ad08a][Math.floor(rnd() * 4)];
    if (k === 0) { F.lathe([[0.001, 0], [0.05, 0], [0.05, 0.012], [0.022, 0.05], [0.045, 0.12], [0.028, 0.18], [0.001, 0.19]], x, y, z, 'fabric', 0x15161c, 12).geo(new THREE.TorusGeometry(0.042, 0.0045, 5, 20), x, y + 0.125, z + 0.012, 'steel', G, { rx: 0.5 }).ball(x, y + 0.095, z + 0.052, 0.011, 'steel', J, { seg: 8, seg2: 6 }); }
    else if (k === 1) { F.box(x, y + 0.015, z, 0.26, 0.03, 0.2, 'fabric', 0xeee8da, { bevel: 0.008 }); for (let n = 0; n < 6; n++) { const X = x - 0.08 + (n % 3) * 0.08, Z = z - 0.045 + Math.floor(n / 3) * 0.09; F.geo(new THREE.TorusGeometry(0.015, 0.0035, 5, 14), X, y + 0.042, Z, 'steel', G).ball(X, y + 0.061, Z, 0.0075, 'steel', J, { seg: 7, seg2: 5 }); } }
    else if (k === 2) for (const s of [-0.07, 0.07]) F.cyl(x + s, y + 0.03, z, 0.028, 0.06, 'fabric', 0x23252c, { rx: PI / 2, seg: 12 }).cyl(x + s, y + 0.063, z, 0.021, 0.012, 'steel', G, { seg: 16 }).cyl(x + s, y + 0.0705, z, 0.016, 0.003, 'powder', 0xf4f2ea, { seg: 14 }).geo(new THREE.TorusGeometry(0.03, 0.007, 5, 16), x + s, y + 0.03, z, 'leather', 0x4a2a18);
    else { F.box(x, y + 0.045, z - 0.03, 0.24, 0.012, 0.17, 'fabric', 0x7a1a2c, { rx: 0.45, bevel: 0.004 }).box(x, y + 0.02, z - 0.07, 0.2, 0.04, 0.02, 'fabric', 0x5a1020, { bevel: 0 }); for (const r of [0.055, 0.032]) F.geo(new THREE.TorusGeometry(r, 0.004, 5, 22), x, y + 0.058, z - 0.028, 'steel', G, { rx: PI / 2 + 0.45 }); F.ball(x, y + 0.04, z + 0.028, 0.009, 'steel', J, { seg: 8, seg2: 6 }); }
  }
  F.done(g); return g;
}
export function caseGlass(L, D, pawn) {
  const F = new Fit(), g = new THREE.Group(), c = pawn ? 0x9a7a3a : GOLD; for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * (L / 2 - 0.012), 1.125, b * (D / 2 - 0.012), 0.022, 0.38, 0.022, 'steel', c, { bevel: 0 });
  for (const b of [-1, 1]) F.box(0, 1.312, b * (D / 2 - 0.012), L, 0.022, 0.022, 'steel', c, { bevel: 0 }).box(b * (L / 2 - 0.012), 1.312, 0, 0.022, 0.022, D - 0.05, 'steel', c, { bevel: 0 }); F.glassBox(0, 1.125, 0, L - 0.02, 0.37, D - 0.02); F.done(g); return g;
}
// the safe's body (its open front on +x), the door on its hinge and the dial; the partition in front of it
export function safeBody(F, x, z) {
  F.box(x, 0.06, z, 0.84, 0.12, 0.74, 'powder', 0x17181a, { bevel: 0 }); for (const s of [-1, 1]) F.box(x, 0.61 + s * 0.5, z, 0.9, 0.1, 0.8, 'powder', 0x3a4440, { bevel: 0.015 }).box(x, 0.61, z + s * 0.36, 0.89, 0.92, 0.08, 'powder', 0x3a4440, { bevel: 0.006 });
  F.box(x - 0.4, 0.61, z, 0.08, 0.92, 0.66, 'powder', 0x3a4440, { bevel: 0 }).box(x + 0.02, 0.62, z, 0.76, 0.02, 0.64, 'steel', 0x8a9096, { bevel: 0 }); F.nb = true; for (let i = 0; i < 6; i++) F.box(x + 0.1 + (i % 2) * 0.02, 0.65 + Math.floor(i / 3) * 0.05, z - 0.2 + (i % 3) * 0.2, 0.3, 0.045, 0.14, 'fabric', 0x6a9a62, { bevel: 0.004 }); F.box(x + 0.1, 0.2, z - 0.12, 0.34, 0.16, 0.26, 'powder', 0x2a2d31, { bevel: 0.01 }); F.nb = false;
}
export function safeDoor() { // (its origin: the hinge; shut, it runs -z from it, its face +x)
  const F = new Fit(), g = new THREE.Group(); F.box(0, 0, -0.34, 0.09, 0.92, 0.66, 'powder', 0x4a5650, { bevel: 0.012 }).box(0.05, 0, -0.34, 0.012, 0.76, 0.5, 'powder', 0x3a4440, { bevel: 0.004 }).box(-0.05, 0, -0.34, 0.03, 0.8, 0.54, 'steel', 0x8a9096, { bevel: 0.004 }); for (const y of [-0.32, 0.32]) F.cyl(0.03, y, 0.0, 0.026, 0.14, 'steel', 0x9aa0a6, { seg: 12 });
  F.cyl(0.075, -0.12, -0.34, 0.03, 0.05, 'steel', GOLD, { rz: PI / 2, seg: 14 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; F.rod([0.095, -0.12, -0.34], [0.1, -0.12 + Math.sin(a) * 0.12, -0.34 + Math.cos(a) * 0.12], 0.009, 'steel', GOLD, 6).ball(0.1, -0.12 + Math.sin(a) * 0.12, -0.34 + Math.cos(a) * 0.12, 0.016, 'steel', GOLD, { seg: 8, seg2: 6 }); }
  F.done(g); return g;
}
export function safeDial() { const F = new Fit(), g = new THREE.Group(); F.cyl(0, 0, 0, 0.072, 0.02, 'powder', 0x111214, { rz: PI / 2, seg: 26 }).cyl(0.02, 0, 0, 0.036, 0.03, 'steel', 0xd4d8dc, { rz: PI / 2, seg: 20 }); for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; F.box(0.011, Math.sin(a) * 0.058, Math.cos(a) * 0.058, 0.002, 0.004, i % 5 ? 0.012 : 0.022, 'powder', 0xffffff, { rx: -a, bevel: 0 }); } F.done(g); return g; }
export function partition(F, x, z, sign) { F.box(x, 1.2, z, 0.1, 2.4, 1.6, 'wood', 0x5a4636, { bevel: 0.006 }).box(x, 2.42, z, 0.14, 0.05, 1.62, 'wood', 0x3a2a1e).box(x, 0.06, z, 0.13, 0.12, 1.61, 'wood', 0x3a2a1e, { bevel: 0.004 }); for (const s of [-1, 1]) F.box(x + s * 0.053, 1.75, z, 0.012, 1.1, 1.36, 'wood', 0x6a5442, { bevel: 0.004 }).box(x + s * 0.053, 0.62, z, 0.012, 0.9, 1.36, 'wood', 0x6a5442, { bevel: 0.004 }); F.at(x + 0.061, z, PI / 2, () => F.box(0, 1.9, 0.004, 0.72, 0.24, 0.012, 'powder', 0x8b1a1a, { bevel: 0.003 }).print(0, 1.9, 0.0125, 0.68, 0.2, sign)); }
// a small camera on a bracket: [the part that droops when it's shot, the bracket]; the red light is the caller's
export function cam(F) { F.box(0, -0.06, 0.1, 0.13, 0.12, 0.3, 'powder', 0xe4e6e8, { bevel: 0.02 }).box(0, 0.012, 0.13, 0.16, 0.014, 0.38, 'powder', 0xd4d6d8, { bevel: 0.004 }).cyl(0, -0.06, 0.262, 0.045, 0.03, 'powder', 0x111214, { rx: PI / 2, seg: 18 }).cyl(0, -0.06, 0.279, 0.03, 0.006, 'steel', 0x3a4a6a, { rx: PI / 2, seg: 16 }); }
export function camMount(F) { F.cyl(0, 0.235, 0, 0.07, 0.03, 'powder', 0xd4d6d8, { seg: 18 }).rod([0, 0.23, 0], [0, 0.0, 0.03], 0.018, 'powder', 0xd4d6d8, 8); }
