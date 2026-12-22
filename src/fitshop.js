// Shop fittings (Phase 11.c), drawn into a Fit (fit.js): shelving runs full of packets, lit drinks coolers, counters with
// a till, lottery and cigarettes behind, a coffee bar, magazine racks; gun walls and glass cases with the game's own gun
// models; clothes rails, mannequins, folded stacks, fitting rooms; bars with a lit back bar, booths, stools, a pool
// table; barbers' and tattooists' chairs. Used by interiors.js (storefronts), walkin.js (shops in region models) and
// the rooms under the street. Every fixture stands in its own frame: length along x, its front at +z, back at z = 0.
import * as THREE from 'three';
import { SETS, colOf } from './fitprint.js';
import { weaponModel } from './character.js';
import { seed, leafGeo, cushionGeo } from './fit.js';

const PI = Math.PI;
// ---------- goods on shelves ----------
// [width, height, depth, how it's drawn] by kind of packet
const SIZE = { chips: [0.2, 0.26, 0.1, 'pack'], candy: [0.15, 0.055, 0.07, 'pack'], grocery: [0.17, 0.25, 0.08, 'pack'], house: [0.2, 0.25, 0.13, 'pack'], tins: [0.08, 0.11, 0.08, 'can'], soda: [0.068, 0.125, 0.068, 'can'], beer: [0.068, 0.125, 0.068, 'can'], water: [0.075, 0.25, 0.075, 'bottle'], milk: [0.1, 0.27, 0.1, 'bottle'], liquor: [0.085, 0.3, 0.085, 'bottle'], auto: [0.12, 0.26, 0.09, 'pack'], cigs: [0.075, 0.1, 0.03, 'pack'], ammo: [0.13, 0.09, 0.1, 'pack'], gungear: [0.13, 0.19, 0.025, 'pack'], shoes: [0.32, 0.13, 0.2, 'pack'], mags: [0.21, 0.27, 0.012, 'pack'] };
// a row of one shelf from x0 to x1: each product gets a few facings; clear = the height there is (tins stack)
export function row(F, x0, x1, y, z, set, rnd, { clear = 0.3, fill = 0.96, deep = 1, k = 1 } = {}) {
  const L = SETS[set], [w0, h0, d0, how] = SIZE[set], w = w0 * k, h = h0 * k, d = d0 * k, gap = (how === 'pack' ? 0.012 : 0.014) + (F.sparse || 0) * w; let x = x0 + w / 2 + 0.01, it = null, left = 0;
  while (x + w / 2 < x1) {
    if (left-- <= 0) { it = L[Math.floor(rnd() * L.length)]; left = 1 + Math.floor(rnd() * (w < 0.1 ? 5 : 3)); }
    const stack = Math.max(1, Math.min(how === 'can' ? 2 : set === 'candy' ? 3 : set === 'ammo' ? 3 : 1, Math.floor(clear / (h + 0.004))));
    if (rnd() < fill) for (let s = 0; s < stack; s++) for (let q = 0; q < deep; q++) {
      const zz = z - 0.013 - d / 2 - q * (d + 0.01) - (how === 'pack' ? rnd() * 0.012 : 0), yy = y + 0.0015 + s * (h + 0.003);
      if (how === 'pack') F.pack(x, yy + h / 2, zz, w, h * (s === stack - 1 ? 1 - rnd() * 0.05 : 1), d, it, 0xffffff, colOf(it), { ry: (rnd() - 0.5) * 0.06 }); else F.can(x, yy, zz, w / 2, h, it, 0xffffff, { neck: how === 'bottle', glass: colOf(it), cap: how === 'bottle' ? [0x1b1b1b, 0xb8202a, 0xd8a83a, 0xf0f0f0][Math.floor(rnd() * 4)] : 0xc9cdd1, seg: how === 'bottle' && F.sparse ? 6 : 8 });
    }
    x += w + gap;
  }
}
// ---------- the corner store ----------
// a two-sided shelving run, L long, its middle at the frame's origin
export function gondola(F, L, sets, rnd, { h = 1.52, w = 0.78 } = {}) {
  const m = 0xe7e3d8, D = w / 2; F.box(0, 0.07, 0, L, 0.14, w - 0.06, 'powder', 0x3a3d42, { bevel: 0.004 }).box(0, h / 2 + 0.05, 0, L - 0.02, h - 0.1, 0.03, 'powder', 0xd9d5ca, { bevel: 0 });
  const ys = [0.15, 0.5, 0.84, 1.16];
  for (const s of [-1, 1]) F.at(0, 0, s > 0 ? 0 : PI, () => {
    ys.forEach((y, i) => {
      const dp = i ? D - 0.06 : D - 0.015; F.box(0, y, 0.015 + dp / 2, L, 0.024, dp, 'powder', m, { bevel: 0.003 }).print(0, y - 0.006, 0.018 + dp, L - 0.02, 0.034, 'white', 0xf4f2ea);
      for (let x = -L / 2 + 0.3; x < L / 2 - 0.2; x += 0.42 + rnd() * 0.25) F.print(x, y - 0.006, 0.022 + dp, 0.07, 0.03, 'white', rnd() < 0.3 ? 0xffd83a : 0xffffff);
      const n = Math.max(1, Math.round(L / 1.3)), set = sets[s > 0 ? 0 : 1]; for (let k = 0; k < n; k++) row(F, -L / 2 + (k * L) / n + 0.02, -L / 2 + ((k + 1) * L) / n - 0.02, y + 0.012, 0.005 + dp, set[(i + k) % set.length], rnd, { clear: (ys[i + 1] ?? h) - y - 0.03 });
    });
  });
  for (const s of [-1, 1]) F.box(s * (L / 2 + 0.008), h / 2 + 0.03, 0, 0.02, h, w - 0.02, 'powder', 0xc8232c, { bevel: 0.004 });
  F.box(0, h + 0.03, 0, L + 0.03, 0.03, 0.16, 'powder', 0xc8232c, { bevel: 0.004 });
  // an end cap: a dump bin of crisps on the door end
  return F.block(0, 0, L / 2, D, h);
}
// a small stand of chips / sweets on the end of a run (front +z)
export function endcap(F, set, rnd, cell) {
  F.box(0, 0.08, 0.14, 0.7, 0.16, 0.28, 'powder', 0x3a3d42).box(0, 0.8, 0.012, 0.7, 1.44, 0.02, 'powder', 0xe7e3d8);
  for (const y of [0.17, 0.55, 0.92]) { F.box(0, y, 0.14, 0.7, 0.02, 0.26, 'powder', 0xe7e3d8, { bevel: 0.003 }).print(0, y, 0.275, 0.68, 0.035, 'white', 0xffd83a); row(F, -0.34, 0.34, y + 0.01, 0.26, set, rnd, { clear: 0.34 }); }
  F.pack(0, 1.42, 0.03, 0.7, 0.26, 0.02, cell || 'sale', 0xffffff, 0xd01f3a);
}
// a run of glass-door coolers against a wall: doors of ~0.76 m, lit inside
export function cooler(F, L, rnd, { h = 2.15, d = 0.78, sign = 'cold', sets = ['soda', 'water', 'beer', 'milk'] } = {}) {
  const n = Math.max(1, Math.round(L / 0.78)), W = L / n, body = 0x1d2024;
  F.box(0, 0.09, d / 2 - 0.03, L, 0.18, d - 0.1, 'powder', 0x24272b, { bevel: 0 }).box(0, h + 0.17, d / 2, L, 0.34, d, 'powder', body, { bevel: 0.006 }).box(0, h / 2, 0.02, L, h, 0.04, 'powder', 0xf0f2f4, { bevel: 0 });
  for (const s of [-1, 1]) F.box(s * (L / 2 - 0.02), h / 2, d / 2, 0.04, h, d, 'powder', body, { bevel: 0.004 });
  const cw = Math.min(L - 0.3, 3.4); F.lit(0, h + 0.17, d + 0.006, cw, 0.28, sign, 0xffffff); if (L > cw + 1) for (const s of [-1, 1]) F.lit(s * (L / 2 + cw / 2) / 2, h + 0.17, d + 0.005, (L - cw) / 2 - 0.1, 0.28, 'white', sign === 'cold' ? 0x0d4f9e : 0x8a4a0c);
  F.lit(0, 1.16, 0.05, L - 0.1, h - 0.36, 'white', 0xc4dbe6); F.nb = true;
  for (let i = 0; i < n; i++) {
    const cx = -L / 2 + (i + 0.5) * W, set = sets[Math.floor((i / n) * sets.length) % sets.length];
    for (let k = 0; k < 5; k++) { const y = 0.22 + k * 0.385; F.box(cx, y, d / 2 - 0.05, W - 0.06, 0.014, d - 0.22, 'steel', 0xc9d2d8, { bevel: 0 }); row(F, cx - W / 2 + 0.05, cx + W / 2 - 0.05, y + 0.008, d - 0.17, set, rnd, { clear: 0.35, deep: 1, k: SIZE[set][3] === 'can' ? 1.15 : 1.1 }); }
    if (i) F.lit(cx - W / 2, 1.16, d - 0.022, 0.03, h - 0.4, 'white', 0xffffff);
  }
  F.nb = false;
  for (let i = 0; i < n; i++) F.at(-L / 2 + (i + 0.5) * W, 0, 0, () => { // the doors
    const a = W / 2 - 0.012, H = h - 0.21; for (const s of [-1, 1]) F.box(s * (a - 0.025), 0.2 + H / 2, d + 0.004, 0.05, H, 0.045, 'powder', 0x15171a, { bevel: 0.005 }); for (const y of [0.225, h - 0.035]) F.box(0, y, d + 0.004, 2 * a - 0.1, 0.05, 0.045, 'powder', 0x15171a, { bevel: 0.004 });
    F.pane(0, 0.2 + H / 2, d + 0.004, 2 * a - 0.1, H - 0.1); F.cyl((i % 2 ? -1 : 1) * (a - 0.075), 1.12, d + 0.06, 0.011, 0.5, 'steel', null, { seg: 8 }); for (const y of [0.9, 1.34]) F.box((i % 2 ? -1 : 1) * (a - 0.075), y, d + 0.04, 0.018, 0.018, 0.04, 'steel', null, { bevel: 0 });
  });
  for (let x = -L / 2 + W; x < L / 2; x += W * 2) F.lamp(x, 1.4, d + 0.3, 0xcfe8ff, 0.22, 1.2);
  return F.block(0, d / 2, L / 2, d / 2, h + 0.3);
}
// the till: a screen, keys, a drawer, a card reader (front +z = the customer's side)
export function till(F, x, y, z) {
  F.at(x, z, 0, () => { F.box(0, 0.05, 0, 0.42, 0.1, 0.4, 'powder', 0x26282c).box(0, 0.052, -0.203, 0.36, 0.06, 0.006, 'steel').box(0, 0.16, 0.02, 0.05, 0.14, 0.05, 'powder', 0x1b1c1f).box(0, 0.29, 0.0, 0.36, 0.25, 0.035, 'powder', 0x1b1c1f, { rx: 0.18 }); F.lit(0, 0.294, -0.022, 0.32, 0.21, 'register', 0xffffff, PI, 0.18); F.flat(F.pr, 0, 0.103, -0.1, 0.3, 0.14, 'keys');
    F.box(0.13, 0.19, 0.09, 0.02, 0.18, 0.02, 'powder', 0x1b1c1f).box(0.13, 0.29, 0.09, 0.2, 0.07, 0.03, 'powder', 0x1b1c1f).lit(0.13, 0.29, 0.107, 0.17, 0.045, 'white', 0x39e07a); F.box(-0.34, 0.03, 0.1, 0.1, 0.05, 0.17, 'powder', 0x1f2124, { rx: 0.3 }); F.flat(F.pr, -0.34, 0.073, 0.1, 0.07, 0.1, 'keypad'); }, y);
}
// a counter: L x d, its customer side at +z (the middle of the counter = the origin)
export function counter(F, L, { h = 1.05, d = 0.8, front = ['powder', 0xb2262c], top = ['powder', 0x6b7076], panel, name = null } = {}) {
  F.box(0, 0.06, -0.02, L - 0.06, 0.12, d - 0.12, 'powder', 0x1d1e20, { bevel: 0 }).box(0, h / 2 + 0.03, 0, L, h - 0.14, d - 0.05, front[0], front[1], { bevel: 0.006 }).box(0, h - 0.02, 0, L + 0.06, 0.045, d + 0.05, top[0], top[1], { bevel: 0.012 });
  if (panel) { const n = Math.max(1, Math.round(L / 0.95)); for (let i = 0; i < n; i++) F.box(-L / 2 + ((i + 0.5) * L) / n, h / 2 + 0.02, d / 2 - 0.02, L / n - 0.1, h - 0.36, 0.02, panel[0], panel[1], { bevel: 0.007 }); }
  return F.block(0, 0, L / 2, d / 2, h);
}
export function storeCounter(F, L, rnd, { fuel = false, liquor = false } = {}) {
  counter(F, L, { front: ['powder', 0xe9e4d8], top: ['powder', 0x6b7076] }); const D = 0.4, f = D + 0.0;
  F.box(0, 0.86, f - 0.014, L, 0.12, 0.012, 'powder', 0xc8232c, { bevel: 0.003 });
  // the counter's front: sweets on three little steps
  for (const y of [0.24, 0.46, 0.68]) { F.box(0, y, f + 0.05, L - 0.9, 0.014, 0.14, 'powder', 0x3a3d42, { bevel: 0.002 }).print(0, y, f + 0.1225, L - 0.92, 0.03, 'white', 0xffd83a); row(F, -L / 2 + 0.47, L / 2 - 0.47, y + 0.008, f + 0.11, 'candy', rnd, { clear: 0.18 }); }
  till(F, 0.5, 1.055, -0.05); if (L > 4.6) till(F, -L / 2 + 0.75, 1.055, -0.05);
  // the scratch tickets in their clear dispenser, the lottery sign over them
  if (!liquor) { const n = 6, x0 = L / 2 - 1.1; F.box(x0, 1.2, 0.05, 0.86, 0.3, 0.26, 'powder', 0x2a2c30, { bevel: 0.006 }); for (let i = 0; i < n; i++) F.print(x0 - 0.335 + i * 0.134, 1.2, 0.187, 0.12, 0.26, SETS.lotto[i]); F.box(x0, 1.49, 0.05, 0.72, 0.28, 0.05, 'powder', 0x14351f).lit(x0, 1.49, 0.08, 0.68, 0.25, 'lottosign'); F.lit(x0, 1.49, 0.02, 0.68, 0.25, 'lottosign', 0xffffff, PI); }
  for (let i = 0; i < 4; i++) { const x = -0.65 + i * 0.13; F.can(x, 1.052, 0.24, 0.045, 0.13, SETS.candy[i], 0xffffff, { seg: 10, cap: 0xf4f4f4 }); } // (jars of sweets)
  F.box(1.25, 1.13, 0.2, 0.2, 0.17, 0.2, 'powder', 0xf0ece0).print(1.25, 1.14, 0.302, 0.18, 0.13, 'nosmoke'); void fuel;
  F.box(-1.15, 1.054, 0.12, 0.42, 0.006, 0.3, 'rubber', 0x1f5a2a);
}
// the cigarette wall / the spirits behind the counter: back against the wall, L wide, from y0 up
export function backWall(F, L, rnd, { y0 = 1.0, set = 'cigs', rows = 6, head = 'nosmoke' } = {}) {
  const tall = set === 'liquor', dy = tall ? 0.42 : 0.158, n = tall ? 3 : rows, H = n * dy + 0.04, dp = tall ? 0.2 : 0.12;
  F.box(0, 0.45, 0.2, L, 0.9, 0.4, 'powder', 0x4a4d52, { bevel: 0.006 }).box(0, 0.92, 0.2, L + 0.04, 0.04, 0.44, 'powder', 0x6b7076).box(0, y0 + H / 2, 0.012, L, H + 0.06, 0.024, 'powder', 0x1f2125, { bevel: 0 });
  for (let k = 0; k <= n; k++) { const y = y0 + k * dy; F.box(0, y, 0.02 + dp / 2, L, 0.012, dp, 'powder', 0x2c2f34, { bevel: 0 }); if (k === n) break; F.print(0, y + 0.0, 0.024 + dp, L, 0.026, 'white', 0xf4f2ea); row(F, -L / 2 + 0.02, L / 2 - 0.02, y + 0.007, 0.015 + dp, set, rnd, { clear: dy - 0.02, fill: 0.93 }); }
  for (const s of [-1, 0, 1]) F.box(s * (L / 2 - 0.01), y0 + H / 2, 0.02 + dp / 2, 0.02, H + 0.05, dp + 0.012, 'powder', 0x2c2f34, { bevel: 0 });
  F.lit(0, y0 + H + 0.06, 0.03 + dp, L, 0.05, 'white', 0xfff3d8); F.box(0, y0 + H + 0.06, 0.02 + dp / 2, L, 0.06, dp, 'powder', 0x2c2f34, { bevel: 0 }); F.lamp(0, y0 + H, 0.5, 0xffeccc, 0.25, 1.4);
  if (head) F.pack(-L / 2 + 0.35, 0.92 + 0.02 + 0.0 - 0.3, 0.412, 0.5, 0.25, 0.01, head);
}
// coffee, fountain drinks and the hot case along a wall
export function coffeeBar(F, L, rnd) {
  F.box(0, 0.44, 0.3, L, 0.88, 0.6, 'wood', 0x7a4a2a, { bevel: 0.006 }).box(0, 0.9, 0.31, L + 0.04, 0.05, 0.66, 'marbleDark', null, { bevel: 0.01 }).box(0, 0.06, 0.32, L - 0.1, 0.12, 0.6, 'powder', 0x1b1b1b, { bevel: 0 });
  const n = Math.round(L / 0.6); for (let i = 0; i < n; i++) F.box(-L / 2 + ((i + 0.5) * L) / n, 0.5, 0.602, L / n - 0.05, 0.68, 0.02, 'wood', 0x8a5a34, { bevel: 0.006 }).box(-L / 2 + ((i + 0.5) * L) / n + L / n / 2 - 0.09, 0.74, 0.622, 0.015, 0.11, 0.015, 'steel');
  for (let i = 0; i < 3; i++) F.at(-L / 2 + 0.32 + i * 0.36, 0.3, 0, () => { // coffee urns
    F.box(0, 1.21, 0, 0.3, 0.56, 0.36, 'steel', null, { bevel: 0.012 }).box(0, 0.955, 0.1, 0.28, 0.06, 0.3, 'powder', 0x1b1b1b).cyl(0, 1.12, 0.21, 0.014, 0.06, 'powder', 0x111111, { seg: 8 }).box(0, 1.18, 0.2, 0.03, 0.05, 0.06, 'powder', 0x111111).print(0, 1.33, 0.182, 0.2, 0.12, 'white', [0x4a2412, 0x8a1a1a, 0x1f4f2a][i]).cyl(0, 1.02, 0.2, 0.036, 0.09, 'powder', 0xf4f0e6, { r2: 0.044, seg: 12 });
  });
  const x = -L / 2 + 1.75; F.box(x, 1.28, 0.24, 0.9, 0.72, 0.42, 'powder', 0x2a2c30, { bevel: 0.012 }).box(x, 0.955, 0.3, 0.9, 0.06, 0.56, 'steel').lit(x, 1.47, 0.453, 0.86, 0.3, 'cold', 0xffffff); // the fountain
  for (let i = 0; i < 6; i++) F.box(x - 0.36 + i * 0.145, 1.24, 0.475, 0.05, 0.1, 0.05, 'powder', 0x15161a).print(x - 0.36 + i * 0.145, 1.24, 0.502, 0.045, 0.08, SETS.soda[i]);
  if (L > 2.9) { const hx = L / 2 - 0.45; F.box(hx, 0.95, 0.32, 0.74, 0.06, 0.5, 'steel'); for (let i = 0; i < 7; i++) F.geo(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 8), hx, 1.0, 0.14 + i * 0.056, 'steel', null, { rz: PI / 2 }); for (let i = 0; i < 9; i++) F.geo(new THREE.CapsuleGeometry(0.014, 0.12, 3, 8), hx - 0.22 + (i % 3) * 0.2, 1.027, 0.168 + Math.floor(i / 3) * 0.112, 'leather', 0x9a4a2a, { rz: PI / 2 }); F.glassBox(hx, 1.13, 0.32, 0.72, 0.28, 0.46); F.lamp(hx, 1.3, 0.4, 0xffb060, 0.25, 0.9); }
  for (let i = 0; i < 3; i++) F.cyl(L / 2 - 1.05 - i * 0.12, 1.02, 0.42, 0.04, 0.2, 'powder', [0xf4f0e6, 0xc8232c, 0x2a6fc0][i], { r2: 0.045, seg: 12 });
  F.pack(0, 2.12, 0.03, Math.min(2.4, L - 0.2), 0.42, 0.04, 'coffee', 0xffffff, 0x3a1d0e, { S: F.gl }); return F.block(0, 0.3, L / 2, 0.3, 1.5);
}
// a sloped magazine rack against a wall
export function magRack(F, L, rnd, set = 'mags') {
  F.box(0, 0.75, 0.02, L, 1.5, 0.04, 'wood', 0x6b4a2c, { bevel: 0.004 }).box(0, 0.05, 0.16, L, 0.1, 0.3, 'powder', 0x26282c);
  for (let r = 0; r < 4; r++) { const y = 0.12 + r * 0.33, z = 0.29 - r * 0.055; F.box(0, y, z - 0.08, L, 0.016, 0.16, 'wood', 0x6b4a2c, { bevel: 0.002 }).box(0, y + 0.05, z, L, 0.08, 0.012, 'steel', null, { bevel: 0 }); const n = Math.floor(L / 0.235); for (let i = 0; i < n; i++) { const c = SETS[set][Math.floor(rnd() * SETS[set].length)]; F.print(-L / 2 + (i + 0.5) * (L / n), y + 0.15, z - 0.055, 0.21, 0.27, c, 0xffffff, 0, -0.18); } }
  for (const s of [-1, 1]) F.box(s * (L / 2 - 0.012), 0.75, 0.16, 0.024, 1.5, 0.3, 'wood', 0x5a3c22, { bevel: 0.004 });
  return F.block(0, 0.15, L / 2, 0.15, 1.5);
}
// a chest freezer of ice cream
export function iceChest(F, L, rnd) {
  F.box(0, 0.42, 0.35, L, 0.78, 0.7, 'powder', 0xf4f6f8, { bevel: 0.03 }).box(0, 0.05, 0.35, L - 0.1, 0.1, 0.6, 'powder', 0x2a2c30).print(0, 0.45, 0.7025, L - 0.2, 0.4, 'cold').box(0, 0.83, 0.02, L, 0.07, 0.05, 'powder', 0x2a6fc0).box(0, 0.83, 0.68, L, 0.07, 0.05, 'powder', 0x2a6fc0); for (const s of [-1, 1]) F.box(s * (L / 2 - 0.025), 0.83, 0.35, 0.05, 0.07, 0.62, 'powder', 0x2a6fc0);
  F.nb = true; for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { const c = SETS.candy[(i * 3 + k) % 8]; F.flat(F.pr, -L / 2 + 0.13 + (i * (L - 0.26)) / 7, 0.8155 + ((i + k) % 2) * 0.004, 0.13 + k * 0.145, (L - 0.3) / 7.4, 0.125, c); } F.nb = false; F.flat(F.gs, 0, 0.862, 0.35, L - 0.1, 0.62); return F.block(0, 0.35, L / 2, 0.35, 0.85);
}
// cases of soda stacked on the floor
export function sodaStack(F, rnd, nx = 3, ny = 4) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx - (j === ny - 1 ? 1 : 0); i++) { const c = SETS[(i + j) % 2 ? 'soda' : 'beer'][(i * 2 + j) % 6]; F.pack((i - (nx - 1) / 2) * 0.415 + (j % 2) * 0.01, 0.068 + j * 0.135, 0.14, 0.4, 0.132, 0.27, c, 0xffffff, colOf(c)); } return F.block(0, 0.14, nx * 0.21, 0.14, ny * 0.135); }
// a tub of iced cans standing on the floor, a cardboard sign over it
export function iceTub(F, rnd) {
  F.cyl(0, 0.36, 0, 0.42, 0.72, 'powder', 0xc8232c, { r2: 0.5, seg: 28 }).cyl(0, 0.725, 0, 0.475, 0.02, 'powder', 0xdfeef6, { seg: 28 }).geo(new THREE.TorusGeometry(0.495, 0.02, 6, 28), 0, 0.735, 0, 'steel', null, { rx: PI / 2 }); for (let i = 0; i < 6; i++) F.print(Math.sin(i * 1.047) * 0.452, 0.42, Math.cos(i * 1.047) * 0.452, 0.36, 0.36, 'po:fizz', 0xffffff, i * 1.047, -0.11);
  for (let i = 0; i < 19; i++) { const a = i * 2.4, r = 0.095 * Math.sqrt(i); F.can(Math.cos(a) * r, 0.7, Math.sin(a) * r, 0.034, 0.13, SETS[i % 3 ? 'soda' : 'water'][i % 3], 0xffffff, { seg: 8 }); }
  F.cyl(0, 1.1, 0, 0.012, 0.8, 'steel', null, { seg: 6 }); F.at(0, 0, 0, () => F.pack(0, 1.62, 0, 0.66, 0.34, 0.02, 'cold', 0xffffff, 0x0d4f9e, { back: true })); return F.block(0, 0, 0.45, 0.45, 0.75);
}
export const poster = (F, x, y, z, cell, w = 0.62, h = 0.62, ry = 0, frame = 0x1b1b1b) => F.at(x, z, ry, () => { F.box(0, y, 0.012, w + 0.05, h + 0.05, 0.022, 'powder', frame, { bevel: 0.004 }).print(0, y, 0.029, w, h, cell); });

// ---------- the gun store ----------
const LONG_GUNS = ['rifle', 'shotgun', 'carbine', 'marksman', 'sniper', 'smg', 'autoshotgun', 'lmg', 'sawnoff', 'microsmg', 'launcher', 'rpg'], HAND_GUNS = ['pistol', 'heavypistol', 'revolver', 'taser', 'microsmg', 'knife', 'machete'];
const GSURF = { gun_metal: ['steel', 0x4a4d52], gun_poly: ['powder', 0x24262a], steel: ['steel', 0xb8bcc2], grip_rubber: ['rubber', 0x1b1b1c], gun_wood: ['wood', 0x7a4a26], olive: ['powder', 0x565c3a], gun_tan: ['powder', 0x9a8660], brass: ['steel', 0xd0a040], lens: ['powder', 0x203a5a] };
// one of the game's guns lying on its side or hung on a wall: its middle at x, y, z; lie: flat on a shelf; dir 1 / -1 which way it points along x
export function gun(F, name, x, y, z, { lie = false, dir = 1, s = 1, ry = 0 } = {}) {
  const m = weaponModel(name); if (!m) { F.box(x, y, z, 0.7 * s, 0.09, 0.04, 'steel', 0x34373c); return false; }
  const h = new THREE.Group(), q = new THREE.Group(); q.add(m); q.rotation.y = (dir * PI) / 2; if (lie) h.rotation.x = -PI / 2; h.add(q); const o = new THREE.Group(); o.add(h); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3());
  h.position.set(-c.x, lie ? -b.min.y : -c.y, -c.z); F.at(x, z, ry, () => F.model(o, 0, 0, 0, { s, map: (mt) => GSURF[mt.name?.replace(/\.\d+$/, '')] }), y); return b.getSize(new THREE.Vector3());
}
// the wall of long guns: slats, hooks, three rows (front +z, back on the wall), from y0 to y0 + H
export function gunWall(F, L, { y0 = 1.15, H = 1.95, rows = 3, names = LONG_GUNS, off = 0 } = {}) {
  F.box(0, y0 + H / 2, 0.015, L, H, 0.03, 'wood', 0x5a3a22, { bevel: 0 }); for (let y = y0 + 0.08; y < y0 + H - 0.02; y += 0.14) F.box(0, y, 0.034, L - 0.02, 0.1, 0.012, 'wood', 0x7d5432, { bevel: 0.003 });
  for (const s of [-1, 1]) F.box(s * (L / 2), y0 + H / 2, 0.03, 0.08, H + 0.14, 0.09, 'wood', 0x3c2414); for (const y of [y0 - 0.03, y0 + H + 0.03]) F.box(0, y, 0.045, L + 0.08, 0.08, 0.12, 'wood', 0x3c2414);
  const n = Math.max(1, Math.floor(L / 1.18)); let k = off;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++, k++) { const x = -L / 2 + ((i + 0.5) * L) / n, y = y0 + 0.36 + (r * (H - 0.45)) / Math.max(1, rows - 1 || 1), sz = gun(F, names[k % names.length], x, y, 0.105, { dir: (i + r) % 2 ? -1 : 1 }), hw = Math.min(0.2, (sz?.x || 0.6) * 0.25); for (const s of [-1, 1]) F.box(x + s * hw, y - 0.035, 0.075, 0.012, 0.012, 0.09, 'steel', null, { bevel: 0 }).box(x + s * hw, y - 0.022, 0.119, 0.012, 0.035, 0.008, 'steel', null, { bevel: 0 }); F.print(x, y - 0.17, 0.0425, 0.12, 0.05, 'white', 0xfff6d8); }
  for (let x = -L / 2 + 0.8; x < L / 2 - 0.3; x += 1.5) F.lamp(x, y0 + H + 0.3, 0.7, 0xffe2b0, 0.4, 1.5);
  F.lit(0, y0 + H + 0.03, 0.108, L - 0.2, 0.025, 'white', 0xffe2b0);
}
// a glass case: a wood base, a lit shelf of pistols under glass (middle at the origin; seen from both sides)
export function gunCase(F, L, { d = 0.8, h = 1.05, names = HAND_GUNS, off = 0, wood = 0x5a3820 } = {}) {
  F.box(0, 0.05, 0, L - 0.06, 0.1, d - 0.1, 'powder', 0x1b1b1b, { bevel: 0 }).box(0, 0.35, 0, L, 0.52, d, 'wood', wood, { bevel: 0.008 }).box(0, 0.625, 0, L - 0.04, 0.03, d - 0.04, 'fabric', 0x274a2e, { bevel: 0 });
  const n = Math.max(1, Math.round(L / 1.0)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) F.box(-L / 2 + ((i + 0.5) * L) / n, 0.35, s * (d / 2 + 0.004), L / n - 0.12, 0.38, 0.016, 'wood', 0x6e4728, { bevel: 0.006 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) F.box(s * (L / 2 - 0.014), (h + 0.62) / 2, t * (d / 2 - 0.014), 0.028, h - 0.62, 0.028, 'steel', 0xc9a45a, { bevel: 0.003 });
  for (const t of [-1, 1]) F.box(0, h - 0.014, t * (d / 2 - 0.014), L, 0.028, 0.028, 'steel', 0xc9a45a, { bevel: 0.003 }); for (const s of [-1, 1]) F.box(s * (L / 2 - 0.014), h - 0.014, 0, 0.028, 0.028, d - 0.056, 'steel', 0xc9a45a, { bevel: 0.003 });
  F.glassBox(0, (h + 0.62) / 2, 0, L - 0.03, h - 0.66, d - 0.03); F.nb = true; F.lit(0, h - 0.05, d / 2 - 0.05, L - 0.1, 0.015, 'white', 0xfff2d6); F.nb = false;
  const m = Math.max(1, Math.floor((L - 0.2) / 0.36)); for (let i = 0; i < m; i++) { const x = -L / 2 + 0.1 + ((i + 0.5) * (L - 0.2)) / m; F.box(x, 0.65, 0.02, 0.3, 0.02, d - 0.2, 'fabric', 0x7a1a1f, { bevel: 0.004 }); gun(F, names[(i + off) % names.length], x, 0.662, 0.08, { lie: true, dir: i % 2 ? 1 : -1, ry: 0.35 }); F.print(x, 0.69, d / 2 - 0.09, 0.09, 0.045, 'white', 0xfff6d8, 0, -0.5); }
  F.lamp(0, h, 0, 0xfff0d0, 0.3, 1); return F.block(0, 0, L / 2, d / 2, h);
}
// shelves against a wall, any goods: rows [height, set]
export function wallShelf(F, L, rnd, rows, { d = 0.36, h = 2.0, col = 0x3c2414, name = 'wood', back = 0x7d5432, k = 1 } = {}) {
  F.box(0, h / 2, 0.015, L - 0.04, h, 0.03, name, back, { bevel: 0 }); for (const s of [-1, 1]) F.box(s * (L / 2 - 0.02), h / 2, d / 2, 0.04, h, d, name, col); F.box(0, h - 0.02, d / 2, L - 0.08, 0.04, d, name, col); F.box(0, 0.05, d / 2 - 0.02, L - 0.08, 0.1, d - 0.04, name, col, { bevel: 0 });
  rows.forEach(([y, set], i) => { F.box(0, y, d / 2 + 0.01, L - 0.08, 0.028, d - 0.03, name, col, { bevel: 0.004 }); const top = rows[i + 1]?.[0] ?? h - 0.06; const parts = Array.isArray(set) ? set : [set]; parts.forEach((s, q) => row(F, -L / 2 + 0.05 + (q * (L - 0.1)) / parts.length, -L / 2 + 0.03 + ((q + 1) * (L - 0.1)) / parts.length, y + 0.014, d - 0.02, s, rnd, { clear: top - y - 0.04, k })); });
  return F.block(0, d / 2, L / 2, d / 2, h);
}
// pegboard hung with blister packs
export function pegs(F, L, rnd, set = 'gungear', y0 = 0.5, H = 1.6) {
  F.box(0, y0 + H / 2, 0.012, L, H, 0.024, 'powder', 0xd9cdb4, { bevel: 0.003 }); const n = Math.floor(L / 0.19), m = Math.floor(H / 0.27);
  for (let r = 0; r < m; r++) for (let i = 0; i < n; i++) { if (rnd() < 0.08) continue; const c = SETS[set][Math.floor((i + r * 2) / 3) % SETS[set].length], x = -L / 2 + ((i + 0.5) * L) / n, y = y0 + 0.14 + r * 0.27; F.box(x, y + 0.085, 0.055, 0.006, 0.006, 0.075, 'steel', null, { bevel: 0 }); F.pack(x, y, 0.075, 0.14, 0.2, 0.02, c, 0xffffff, 0xe8e8e8, { ry: (rnd() - 0.5) * 0.1 }); }
}
// a deer's head on a shield (back on the wall)
export function deerHead(F, y) {
  const fur = 0x8a5f3a; F.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 6), 0, y, 0.016, 'wood', 0x4a2a16, { rx: PI / 2, sz: 1.25 }); F.lathe([[0.15, 0], [0.13, 0.12], [0.1, 0.24], [0.085, 0.32]], 0, y - 0.06, 0.03, 'fabric', fur, 14, { rx: 0.95 }).ball(0, y + 0.17, 0.32, 0.105, 'fabric', fur, { sz: 1.25, sy: 0.95 }).geo(new THREE.CylinderGeometry(0.045, 0.085, 0.2, 12), 0, y + 0.12, 0.45, 'fabric', 0xa07a52, { rx: PI / 2 + 0.35 }).ball(0, y + 0.085, 0.545, 0.043, 'leather', 0x1b1512);
  for (const s of [-1, 1]) { F.ball(s * 0.085, y + 0.2, 0.37, 0.017, 'powder', 0x0c0a08).geo(new THREE.ConeGeometry(0.045, 0.16, 8), s * 0.15, y + 0.24, 0.27, 'fabric', 0x7a5232, { rz: -s * 1.15, sz: 0.5 }); F.tube([[s * 0.05, y + 0.25, 0.28], [s * 0.16, y + 0.4, 0.22], [s * 0.3, y + 0.52, 0.28], [s * 0.27, y + 0.7, 0.42]], 0.016, 'wood', 0xc9b48a, 12, 6); for (const [a, b, c] of [[0.17, 0.42, 0.24], [0.27, 0.5, 0.27], [0.3, 0.6, 0.34]]) F.rod([s * a, y + b, c], [s * (a - 0.02), y + b + 0.17, c + 0.05], 0.009, 'wood', 0xd8c8a0, 6); }
}

// ---------- clothes ----------
const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), GAR = {};
function garment(kind) { // flat, hanging from the origin down, facing +z
  if (GAR[kind]) return GAR[kind]; const T = kind === 'coat' ? 0.06 : 0.03, h = kind === 'coat' ? 0.98 : kind === 'dress' ? 1.05 : 0.7;
  const P = kind === 'pants' ? [[-0.17, 0], [0.17, 0], [0.18, -0.35], [0.15, -0.92], [0.02, -0.92], [0, -0.34], [-0.02, -0.92], [-0.15, -0.92], [-0.18, -0.35]] : kind === 'dress' ? [[-0.05, 0], [0.05, 0], [0.13, -0.03], [0.16, -0.16], [0.12, -0.4], [0.27, -h], [-0.27, -h], [-0.12, -0.4], [-0.16, -0.16], [-0.13, -0.03]]
    : [[-0.06, 0], [0.06, 0], [0.2, -0.05], [0.29, -0.5], [0.22, -0.53], [0.175, -0.24], [0.185, -h], [-0.185, -h], [-0.175, -0.24], [-0.22, -0.53], [-0.29, -0.5], [-0.2, -0.05]];
  const g = new THREE.ExtrudeGeometry(shape(P), { depth: T - 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -T / 2); g.deleteAttribute('uv'); g.userData.keep = true; return (GAR[kind] = g);
}
const CLOTH = [0x24364f, 0xb23a48, 0xe3d9c6, 0x3f5d45, 0x1f1f24, 0xd8a13a, 0x7b8fa6, 0xf2efe8, 0x6a4a3a, 0x8a3f6a, 0x4a7f8c, 0xc9785a];
// a rail along x: garments every 9 cm, in blocks of one colour (y = the rail's height)
export function rail(F, L, y, rnd, { posts = true, kinds = ['shirt', 'coat', 'dress', 'pants'], step = 0.1 } = {}) {
  F.geo(new THREE.CylinderGeometry(0.014, 0.014, L, 10), 0, y, 0, 'steel', null, { rz: PI / 2 }); if (posts) for (const s of [-1, 1]) { F.cyl(s * (L / 2 - 0.02), y / 2, 0, 0.016, y, 'steel', null, { seg: 10 }).box(s * (L / 2 - 0.02), 0.025, 0, 0.05, 0.04, 0.5, 'steel', null, { bevel: 0.006 }); for (const t of [-1, 1]) F.cyl(s * (L / 2 - 0.02), 0.012, t * 0.21, 0.02, 0.024, 'rubber', 0x1b1b1b, { seg: 8 }); }
  let left = 0, c = 0, k = 'shirt'; for (let x = -L / 2 + 0.12; x < L / 2 - 0.08; x += step + rnd() * 0.03) { if (left-- <= 0) { left = 3 + Math.floor(rnd() * 5); c = CLOTH[Math.floor(rnd() * CLOTH.length)]; k = kinds[Math.floor(rnd() * kinds.length)]; } F.geo(garment(k), x, y - 0.075, 0, k === 'coat' ? 'leather' : 'fabric', c, { ry: PI / 2 + (rnd() - 0.5) * 0.25 }).rod([x, y - 0.075, 0], [x, y + 0.012, 0], 0.003, 'steel', null, 5); }
  return F.block(0, 0, L / 2, 0.28, y);
}
// a folded pile
export function pile(F, x, y, z, n, c, w = 0.3, d = 0.24) { for (let i = 0; i < n; i++) F.box(x, y + 0.018 + i * 0.036, z, w - (i % 2) * 0.012, 0.034, d - (i % 3) * 0.008, 'fabric', Array.isArray(c) ? c[i % c.length] : c, { bevel: 0.009 }); }
export function cubby(F, L, rnd, { h = 2.1, d = 0.4, shoes = false } = {}) { // pigeonholes of folded things against a wall
  const nx = Math.round(L / 0.42), ny = 5, w = L / nx; F.box(0, h / 2, 0.012, L, h, 0.024, 'planks', 0xb08a60, { bevel: 0 }); for (let i = 0; i <= nx; i++) F.box(-L / 2 + i * w, h / 2, d / 2, 0.025, h, d, 'wood', 0xc9a478, { bevel: 0.003 });
  for (let j = 0; j <= ny; j++) { const y = 0.1 + (j * (h - 0.12)) / ny; F.box(0, y, d / 2, L, 0.025, d, 'wood', 0xc9a478, { bevel: 0.003 }); if (j < ny) for (let i = 0; i < nx; i++) { const x = -L / 2 + (i + 0.5) * w, q = rnd(); if (q < 0.1) continue; if (shoes || q > 0.86) shoePair(F, x, y + 0.013, d / 2 + 0.03, CLOTH[Math.floor(rnd() * 12)]); else pile(F, x, y + 0.013, d / 2 + 0.02, 3 + Math.floor(rnd() * 5), CLOTH[Math.floor(rnd() * 12)]); } }
  F.box(0, 0.045, d / 2, L - 0.02, 0.09, d - 0.04, 'wood', 0x8a6a4a, { bevel: 0 }); return F.block(0, d / 2, L / 2, d / 2, h);
}
function shoePair(F, x, y, z, c) { for (const s of [-1, 1]) F.box(x + s * 0.06, y + 0.012, z, 0.085, 0.022, 0.26, 'rubber', 0xf0eee8, { bevel: 0.008 }).box(x + s * 0.06, y + 0.05, z + 0.03, 0.078, 0.06, 0.19, 'leather', c, { bevel: 0.018 }).box(x + s * 0.06, y + 0.075, z - 0.06, 0.074, 0.09, 0.12, 'leather', c, { bevel: 0.018 }); }
export function mannequin(F, x, z, ry, top, leg, rnd, { coat = false, h0 = 0.12 } = {}) {
  F.at(x, z, ry, () => {
    const sk = 0xe9e4dc; F.cyl(0, h0 / 2, 0, 0.42, h0, 'powder', 0xf4f1ea, { seg: 28 }).cyl(0, h0 + 0.008, 0, 0.16, 0.016, 'steel', null, { seg: 18 }); const y = h0 + 0.016;
    for (const s of [-1, 1]) F.geo(new THREE.CylinderGeometry(0.085, 0.052, 0.86, 12), s * 0.09, y + 0.47, s * 0.02, 'fabric', leg, { rz: s * 0.025 }).box(s * 0.105, y + 0.035, 0.05 + s * 0.02, 0.09, 0.07, 0.25, 'leather', 0x2a1c14, { bevel: 0.028 });
    F.lathe([[0.001, 0], [0.155, 0.01], [0.15, 0.12], [0.125, 0.24], [0.16, 0.42], [0.185, 0.52], [0.13, 0.6], [0.055, 0.63]], 0, y + (coat ? 0.78 : 0.86), 0, 'fabric', top, 18, { sz: 0.66, sy: coat ? 1.12 : 1 }).cyl(0, y + 1.51, 0, 0.045, 0.1, 'powder', sk, { seg: 12 }).ball(0, y + 1.66, 0.01, 0.095, 'powder', sk, { sy: 1.28, sz: 1.08 });
    for (const s of [-1, 1]) { F.rod([s * 0.175, y + 1.4, 0], [s * 0.25, y + 1.12, -0.02], 0.045, 'fabric', top, 10).rod([s * 0.25, y + 1.13, -0.02], [s * 0.22, y + 0.88, 0.08], 0.036, 'fabric', top, 10).ball(s * 0.178, y + 1.4, 0, 0.056, 'fabric', top, { seg: 10, seg2: 8 }).ball(s * 0.218, y + 0.84, 0.095, 0.038, 'powder', sk, { sy: 1.5, seg: 8, seg2: 6 }); }
  }); return F.block(x, z, 0.4, 0.4, 1.8);
}
export function displayTable(F, L, d, rnd) { F.box(0, 0.78, 0, L, 0.05, d, 'planks', 0xb08a60, { bevel: 0.008 }).box(0, 0.24, 0, L - 0.1, 0.03, d - 0.1, 'planks', 0xb08a60); for (const s of [-1, 1]) for (const t of [-1, 1]) F.box(s * (L / 2 - 0.05), 0.38, t * (d / 2 - 0.05), 0.05, 0.76, 0.05, 'steel', 0x2a2a2c); const n = Math.floor((L - 0.1) / 0.36); for (let i = 0; i < n; i++) for (const t of [-1, 1]) { pile(F, -L / 2 + 0.05 + ((i + 0.5) * (L - 0.1)) / n, 0.805, (t * d) / 4, 2 + Math.floor(rnd() * 4), CLOTH[Math.floor(rnd() * 12)], 0.29, 0.26); if (rnd() < 0.7) pile(F, -L / 2 + 0.05 + ((i + 0.5) * (L - 0.1)) / n, 0.256, (t * d) / 4.4, 3, CLOTH[Math.floor(rnd() * 12)], 0.29, 0.26); } return F.block(0, 0, L / 2, d / 2, 0.8); }
// a curtain, w wide, from a rail at y down to near the floor, in folds
export function curtain(F, x, z, w, y, c, { bot = 0.06, open = 0, ry = 0, name = 'fabric' } = {}) {
  const n = Math.max(6, Math.round(w / 0.035)), W = w * (1 - open), P = [], N = [], I = []; for (let i = 0; i <= n; i++) { const a = i / n, f = a * W * 26, px = -w / 2 + a * W, pz = Math.sin(f) * 0.035, sl = Math.cos(f) * 0.9; const l = Math.hypot(sl, 1); for (const yy of [bot, y]) { P.push(px, yy, pz); N.push(-sl / l, 0, 1 / l); } if (i < n) { const k = i * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); } }
  const g = new THREE.BufferGeometry(), m = P.length / 3; for (let i = 0; i < m; i++) { P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2] - 0.004); N.push(-N[i * 3], 0, -N[i * 3 + 2]); } const q = I.length; for (let i = 0; i < q; i += 3) I.push(I[i] + m, I[i + 2] + m, I[i + 1] + m); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  F.at(x, z, ry, () => { F.geo(g, 0, 0, 0, name, c).geo(new THREE.CylinderGeometry(0.014, 0.014, w + 0.1, 8), 0, y + 0.01, 0, 'steel', 0xc9a45a, { rz: PI / 2 }); });
}
export function mirrorPanel(F, x, z, ry, w = 0.9, h = 2.0, col = 0x1b1b1b, y0 = 0.14) { F.at(x, z, ry, () => { F.box(0, y0 + h / 2, 0.018, w + 0.1, h + 0.1, 0.036, 'wood', col, { bevel: 0.008 }).mirror(0, y0 + h / 2, 0.042, w, h); }); }

// ---------- the bar ----------
export function stool(F, x, z, c = 0x7a1a22, h = 0.76) { F.cyl(x, 0.012, z, 0.19, 0.024, 'steel', null, { seg: 20 }).cyl(x, h / 2, z, 0.026, h - 0.06, 'steel', null, { seg: 10 }).cyl(x, h - 0.045, z, 0.17, 0.03, 'steel', null, { seg: 20 }).geo(new THREE.CylinderGeometry(0.185, 0.195, 0.07, 20, 1), x, h + 0.003, z, 'leather', c).geo(new THREE.TorusGeometry(0.17, 0.02, 6, 20), x, h + 0.034, z, 'leather', c, { rx: PI / 2 }).geo(new THREE.TorusGeometry(0.15, 0.01, 6, 20), x, 0.3, z, 'steel', null, { rx: PI / 2 }); for (let i = 0; i < 3; i++) F.rod([x, 0.3, z], [x + Math.cos(i * 2.09) * 0.15, 0.3, z + Math.sin(i * 2.09) * 0.15], 0.006, 'steel', null, 5); }
export function barCounter(F, L, { h = 1.12, d = 0.8, wood = 0x5a3220, top = 0x3a1f12, taps = 6, rail = true, tx = 0 } = {}) { // front +z, middle at the origin
  F.box(0, 0.07, 0, L - 0.04, 0.14, d - 0.14, 'wood', 0x1c120b, { bevel: 0 }).box(0, h / 2 + 0.02, 0, L, h - 0.2, d - 0.08, 'wood', wood, { bevel: 0.006 }).box(0, h - 0.035, 0.04, L + 0.1, 0.07, d + 0.2, 'wood', top, { bevel: 0.022 }).box(0, h - 0.095, d / 2 - 0.01, L, 0.05, 0.05, 'wood', top, { bevel: 0.012 });
  const n = Math.round(L / 0.8); for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n; F.box(x, h / 2 + 0.01, d / 2 - 0.034, L / n - 0.16, h - 0.44, 0.022, 'wood', 0x74452a, { bevel: 0.009 }); } for (let i = 0; i <= n; i++) F.box(-L / 2 + (i * L) / n, h / 2, d / 2 - 0.032, 0.07, h - 0.24, 0.034, 'wood', top, { bevel: 0.008 });
  if (rail) { F.geo(new THREE.CylinderGeometry(0.022, 0.022, L, 10), 0, 0.2, d / 2 + 0.13, 'steel', 0xd9a93f, { rz: PI / 2 }); for (let x = -L / 2 + 0.3; x < L / 2; x += 1.4) F.rod([x, 0.2, d / 2 - 0.05], [x, 0.2, d / 2 + 0.13], 0.012, 'steel', 0xd9a93f, 6); }
  if (taps) F.at(tx, -0.05, 0, () => { const W = taps * 0.1; F.box(0, h + 0.19, 0, W + 0.12, 0.09, 0.09, 'steel', 0xd9a93f, { bevel: 0.022 }); for (const s of [-1, 1]) F.cyl(s * (W / 2 - 0.02), h + 0.07, 0, 0.026, 0.15, 'steel', 0xd9a93f, { seg: 12 }); for (let i = 0; i < taps; i++) { const x = (i - (taps - 1) / 2) * 0.1; F.cyl(x, h + 0.16, -0.075, 0.009, 0.07, 'steel', null, { seg: 8 }).box(x, h + 0.32, -0.02, 0.042, 0.17, 0.024, 'powder', [0x1f4f9a, 0x8a1a1a, 0xe0b03a, 0x2a2a2e, 0xf0f0f0, 0x2f7a3a][i % 6], { bevel: 0.008 }).print(x, h + 0.34, -0.005, 0.036, 0.1, SETS.beer[i % 6]); } });
  return F.block(0, 0, L / 2, d / 2, h);
}
// the back bar: cupboards and bottle fridges, a mirror, three lit shelves of bottles, arched top (back on the wall)
export function backBar(F, L, rnd, { wood = 0x4a2a1a, h = 2.75 } = {}) {
  F.box(0, 0.45, 0.24, L, 0.9, 0.46, 'wood', wood, { bevel: 0.006 }).box(0, 0.925, 0.25, L + 0.04, 0.05, 0.52, 'marbleDark', null, { bevel: 0.01 }); const n = Math.max(2, Math.round(L / 0.8));
  for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n, w = L / n - 0.08; if (i % 3 === 1) { F.lit(x, 0.47, 0.473, w - 0.06, 0.62, 'white', 0x5a7484); for (const y of [0.18, 0.48]) row(F, x - w / 2 + 0.05, x + w / 2 - 0.05, y, 0.52, 'beer', rnd, { clear: 0.27, k: 1 }); F.box(x, 0.47, 0.475, w, 0.012, 0.07, 'steel', null, { bevel: 0 }); for (const s of [-1, 1]) F.box(x + s * (w / 2 - 0.015), 0.47, 0.53, 0.03, 0.74, 0.03, 'steel').box(x, 0.47 + s * 0.355, 0.53, w, 0.03, 0.03, 'steel'); F.pane(x, 0.47, 0.53, w - 0.06, 0.68); } else F.box(x, 0.47, 0.478, w, 0.72, 0.022, 'wood', 0x64391f, { bevel: 0.009 }).box(x + w / 2 - 0.05, 0.6, 0.498, 0.018, 0.1, 0.018, 'steel', 0xd9a93f); }
  F.box(0, 0.95 + (h - 0.95) / 2, 0.02, L, h - 0.95, 0.04, 'wood', wood, { bevel: 0 }).mirror(0, 1.75, 0.044, L - 0.3, 1.4);
  for (let i = 0; i <= n; i += Math.max(1, Math.floor(n / 4))) F.box(-L / 2 + (i * L) / n * 1 + (i === 0 ? 0.05 : i >= n ? -0.05 : 0), 0.95 + (h - 0.95) / 2, 0.15, 0.1, h - 0.95, 0.28, 'wood', wood, { bevel: 0.014 });
  for (let k = 0; k < 3; k++) { const y = 1.13 + k * 0.46; F.box(0, y, 0.15, L - 0.12, 0.025, 0.2, 'wood', 0x64391f, { bevel: 0.004 }).lit(0, y - 0.0, 0.254, L - 0.14, 0.018, 'white', 0xffb65a); F.nb = true; row(F, -L / 2 + 0.12, L / 2 - 0.12, y + 0.013, 0.225, 'liquor', rnd, { clear: 0.42, fill: 0.9, k: 1.02 }); F.nb = false; }
  F.box(0, h + 0.04, 0.17, L + 0.1, 0.12, 0.36, 'wood', 0x3a1f12, { bevel: 0.03 }).box(0, h - 0.07, 0.17, L, 0.1, 0.3, 'wood', wood, { bevel: 0.01 }); for (let x = -L / 2 + 0.6; x < L / 2; x += 1.5) F.lamp(x, 1.9, 0.6, 0xffb870, 0.4, 1.5);
  return F.block(0, 0.2, L / 2, 0.24, h);
}
// a booth: a table between two tufted benches facing each other along z; w = how deep it is from the wall (x from 0 out)
export function booth(F, w = 1.8, c = 0x6e1420) {
  for (const s of [-1, 1]) F.at(w / 2, s * 1.0, s > 0 ? PI : 0, () => { F.box(0, 0.16, -0.02, w, 0.32, 0.56, 'wood', 0x4a2a1a, { bevel: 0.008 }).box(0, 0.4, 0.02, w, 0.17, 0.62, 'leather', c, { bevel: 0.05 }); const n = Math.round(w / 0.36); for (let i = 0; i < n; i++) F.box(-w / 2 + ((i + 0.5) * w) / n, 0.85, -0.27, w / n - 0.004, 0.78, 0.17, 'leather', c, { bevel: 0.055 }); F.box(0, 1.27, -0.33, w + 0.02, 0.07, 0.2, 'wood', 0x3a1f12, { bevel: 0.02 }).box(0, 0.62, -0.39, w, 1.24, 0.05, 'wood', 0x4a2a1a, { bevel: 0.006 }); });
  F.box(0.02 + w / 2, 0.74, 0, w - 0.1, 0.05, 0.86, 'wood', 0x5a3420, { bevel: 0.014 }).box(w / 2, 0.7, 0, w - 0.3, 0.05, 0.6, 'wood', 0x3a1f12).cyl(w / 2 + 0.1, 0.36, 0, 0.045, 0.68, 'powder', 0x1b1b1b, { seg: 12 }).cyl(w / 2 + 0.1, 0.02, 0, 0.26, 0.04, 'powder', 0x1b1b1b, { seg: 20 });
  F.can(0.3, 0.765, 0.1, 0.035, 0.18, SETS.liquor[1], 0xffffff, { neck: true, glass: 0xa01818, cap: 0xf0f0f0, seg: 8 }).can(0.3, 0.765, -0.02, 0.032, 0.17, SETS.liquor[0], 0xffffff, { neck: true, glass: 0xd8a01a, cap: 0xd8a01a, seg: 8 }).box(0.25, 0.83, -0.16, 0.12, 0.13, 0.08, 'steel', 0x3a3c40); beerGlass(F, w * 0.65, 0.765, 0.2); return F.block(w / 2, 0, w / 2, 1.35, 1.2);
}
export function beerGlass(F, x, y, z, k = 0.8) { F.cyl(x, y + 0.075 * k + 0.004, z, 0.033, 0.13 * k, 'powder', 0xd98a1e, { r2: 0.038, seg: 12 }).cyl(x, y + 0.14 * k + 0.008, z, 0.039, 0.022, 'fabric', 0xfff6e0, { seg: 12 }); }
export function poolTable(F, x, z, ry = 0, felt = 0x1c6a3e) { // long along z, 2.6 x 1.45
  F.at(x, z, ry, () => {
    F.box(0, 0.74, 0, 1.1, 0.14, 2.25, 'wood', 0x3a1f12, { bevel: 0.006 }).box(0, 0.815, 0, 1.24, 0.05, 2.4, 'fabric', felt, { bevel: 0 });
    for (const s of [-1, 1]) { F.box(s * 0.655, 0.84, 0, 0.15, 0.09, 2.6, 'wood', 0x6b3a1e, { bevel: 0.022 }).box(0, 0.84, s * 1.225, 1.16, 0.09, 0.15, 'wood', 0x6b3a1e, { bevel: 0.022 }).box(s * 0.56, 0.86, 0, 0.045, 0.04, 2.26, 'fabric', dim(felt, 0.84), { bevel: 0.014 }).box(0, 0.86, s * 1.13, 1.08, 0.04, 0.045, 'fabric', dim(felt, 0.84), { bevel: 0.014 }); for (const t of [-1, 0, 1]) F.cyl(s * 0.565, 0.887, t * 1.135, 0.062, 0.006, 'rubber', 0x0a0a0a, { seg: 16 }); for (let i = 0; i < 6; i++) F.cyl(s * 0.665, 0.886, -0.95 + i * 0.38, 0.008, 0.003, 'powder', 0xf4ecd8, { seg: 6 }); for (const t of [-1, 1]) F.lathe([[0.05, 0], [0.075, 0.02], [0.05, 0.08], [0.085, 0.3], [0.06, 0.5], [0.09, 0.68]], s * 0.5, 0, t * 1.0, 'wood', 0x4a2614, 14).box(s * 0.655, 0.82, t * 1.225, 0.17, 0.1, 0.17, 'steel', 0xc9a04a, { bevel: 0.03 }); }
    const C = [0xf4f1ea, 0xf0c020, 0x1f4fb0, 0xc8202a, 0x5a2a8a, 0xf07a1a, 0x1f7a3a, 0x111111, 0x7a1a1a]; for (let i = 0; i < 9; i++) F.ball(i ? -0.13 + ((i * 7) % 5) * 0.13 - 0.05 : 0.1, 0.868, i ? -0.75 + ((i * 11) % 9) * 0.16 : 0.75, 0.0285, 'powder', C[i], { seg: 12, seg2: 8 }); F.rod([0.1, 0.875, 0.95], [0.2, 0.93, 1.45], 0.008, 'wood', 0xd8b070, 6);
  }); return F.block(x, z, 0.72, 1.3, 0.85);
}
export function poolLamp(F, x, z, top, y = 2.05) { F.box(x, y + 0.13, z, 0.34, 0.03, 1.5, 'steel', 0xc9a04a).geo(new THREE.CylinderGeometry(0.12, 0.3, 0.2, 4, 1, true).rotateY(PI / 4).scale(1, 1, 3.4), x, y + 0.02, z, 'powder', 0x1f5a34).geo(new THREE.CylinderGeometry(0.115, 0.295, 0.2, 4, 1, true).rotateY(PI / 4).scale(-1, 1, 3.4), x, y + 0.018, z, 'powder', 0xf4e6c0); for (const s of [-1, 1]) F.rod([x, y + 0.14, z + s * 0.6], [x, top, z + s * 0.6], 0.006, 'steel', 0xc9a04a, 5); for (const s of [-1, 0, 1]) { F.glowBall(x, y - 0.02, z + s * 0.4, 0.05, 0xffe2ae); F.lamp(x, y - 0.1, z + s * 0.4, 0xffd9a0, 0.6, 1.4); } }
export function jukebox(F, x, z, ry) { F.at(x, z, ry, () => { F.box(0, 0.5, 0, 0.92, 1.0, 0.56, 'wood', 0x6a3018, { bevel: 0.02 }).geo(new THREE.CylinderGeometry(0.46, 0.46, 0.56, 28, 1, false, PI / 2, PI), 0, 1.0, 0, 'wood', 0x6a3018, { rx: PI / 2 }); for (const [r, c] of [[0.42, 0xff7a2a], [0.36, 0xffd23f], [0.3, 0xff3b6a]]) { const n = 20; for (let i = 0; i < n; i++) { const a = (i / n) * PI, b = ((i + 1) / n) * PI; F.quadTo(F.gl, [Math.cos(b) * (r - 0.035), 1 + Math.sin(b) * (r - 0.035), 0.288], [Math.cos(a) * (r - 0.035), 1 + Math.sin(a) * (r - 0.035), 0.288], [Math.cos(a) * r, 1 + Math.sin(a) * r, 0.288], [Math.cos(b) * r, 1 + Math.sin(b) * r, 0.288], [0, 0, 1], 'white', c); } for (const s of [-1, 1]) F.lit(s * (r - 0.0175), 0.62, 0.288, 0.035, 0.76, 'white', c); } F.print(0, 1.0, 0.289, 0.46, 0.22, 'books2').box(0, 0.44, 0.3, 0.5, 0.5, 0.03, 'corrugated', 0xc9a04a, { bevel: 0.006 }).box(0, 0.79, 0.31, 0.52, 0.09, 0.06, 'steel').lamp(0, 1, 0.6, 0xff9a4a, 0.35, 1.2); }); return F.block(x, z, 0.46, 0.3, 1.45); }
export function chair(F, x, z, ry, wood = 0x6b4326, seat = 0x2a2a2a) { F.at(x, z, ry, () => { F.box(0, 0.45, 0, 0.42, 0.05, 0.42, 'leather', seat, { bevel: 0.018 }).box(0, 0.415, 0, 0.4, 0.03, 0.4, 'wood', wood); for (const s of [-1, 1]) F.box(s * 0.18, 0.205, 0.18, 0.038, 0.41, 0.038, 'wood', wood).box(s * 0.18, 0.46, -0.19, 0.038, 0.92, 0.038, 'wood', wood, { rx: -0.05 }); for (const y of [0.62, 0.76, 0.88]) F.box(0, y, -0.2 - (y - 0.46) * 0.05, 0.36, 0.06, 0.022, 'wood', wood, { rx: -0.05, bevel: 0.006 }); }); }
export function roundTable(F, x, z, r = 0.42, h = 0.75, top = ['wood', 0x5a3420]) { F.cyl(x, h - 0.02, z, r, 0.04, top[0], top[1], { seg: 28 }).cyl(x, h / 2, z, 0.035, h - 0.04, 'powder', 0x1b1b1b, { seg: 12 }).cyl(x, 0.018, z, r * 0.6, 0.036, 'powder', 0x1b1b1b, { seg: 22 }); return F.block(x, z, r, r, h); }
export function tv(F, x, y, z, ry, w, cell) { F.at(x, z, ry, () => { F.box(0, y, 0.05, w, w * 0.5 + 0.05, 0.045, 'powder', 0x0f1012, { bevel: 0.008 }).box(0, y, 0.014, 0.3, 0.3, 0.028, 'powder', 0x1b1b1b).lit(0, y, 0.0745, w - 0.04, w * 0.5, cell); }); }

// ---------- plants, odds and ends ----------
// a leafy plant in a pot, h tall
export function plant(F, x, z, h = 1.2, { pot = 0xd8d2c6, seedN = 3, potR = 0.17, kind = 'broad' } = {}) {
  const rnd = seed(seedN * 97 + 5), ph = Math.min(0.34, h * 0.3); F.lathe([[0.001, 0], [potR * 0.74, 0], [potR, ph], [potR * 1.05, ph], [potR * 1.05, ph + 0.02], [potR * 0.92, ph + 0.02], [potR * 0.9, ph - 0.03]], x, 0, z, 'concrete', pot, 20).cyl(x, ph - 0.025, z, potR * 0.9, 0.02, 'dirt', null, { seg: 14 });
  const n = kind === 'spike' ? 16 : 20; for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd() * 0.4, t = i / n, L = (h - ph) * (kind === 'spike' ? 0.75 + rnd() * 0.25 : 0.42 + rnd() * 0.22), y0 = kind === 'spike' ? ph - 0.02 : ph + (h - ph) * 0.62 * t, lean = kind === 'spike' ? 0.06 + rnd() * 0.22 : 0.25 + (1 - t) * 0.75, c = [0x3f7a35, 0x2f6a2c, 0x558f3f, 0x35683a][i % 4]; if (kind !== 'spike' && i % 4 === 0) F.rod([x, ph - 0.02, z], [x + Math.sin(a) * 0.05, y0 + 0.02, z + Math.cos(a) * 0.05], 0.007, 'wood', 0x5a6a35, 5); F.geo(leafGeo(), x + Math.sin(a) * 0.03, y0, z + Math.cos(a) * 0.03, 'leather', c, { sx: L * (kind === 'spike' ? 0.45 : 1.05), sy: L, sz: L, lean, yaw: a }); }
  return F.block(x, z, potR, potR, ph);
}
export function mat(F, x, z, w, d, c = 0x3a3c40) { return F.box(x, 0.008, z, w, 0.012, d, 'carpetDeep', c, { bevel: 0.004 }); }
export function trashCan(F, x, z, c = 0x3a3d42) { F.cyl(x, 0.33, z, 0.19, 0.66, 'steel', c, { seg: 20 }).cyl(x, 0.675, z, 0.2, 0.03, 'powder', 0x1b1b1b, { seg: 20 }).cyl(x, 0.692, z, 0.1, 0.006, 'rubber', 0x050505, { seg: 16 }); return F.block(x, z, 0.19, 0.19, 0.68); }
// a letter sign lit from behind, on a board: tex = a canvas texture's material (made by the caller), returned as a mesh
export function signBoard(F, x, y, z, ry, w, h, col = 0x17181b) { return F.at(x, z, ry, () => { F.box(0, y, 0.035, w + 0.12, h + 0.12, 0.07, 'powder', col, { bevel: 0.012 }); }); }
export { SETS, CLOTH };

// ---------- furniture for the home ----------
const dim = (c, k) => { const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
// a plump cushion: w x h x d, its middle at x, y, z
export const cushion = (F, x, y, z, w, h, d, name, col, o = {}) => F.geo(cushionGeo(), x, y, z, name, col, { sx: w, sy: h, sz: d, ...o });
// a sofa, back at -z, len wide, 0.9 deep
export function sofa(F, len, col, leather, pil) {
  const s = leather ? 'leather' : 'fabric', dk = dim(col, 0.86), n = Math.max(1, Math.round((len - 0.4) / 0.78)), cw = (len - 0.4) / n; pil = pil ?? 0xe9dfc8;
  for (const a of [-1, 1]) for (const b of [-1, 1]) F.cyl(a * (len / 2 - 0.12), 0.05, b * 0.36, 0.018, 0.1, 'wood', 0x2a1a10, { r2: 0.028, seg: 10 });
  F.box(0, 0.2, 0, len - 0.02, 0.2, 0.86, s, dk, { bevel: 0.03 }).box(0, 0.5, -0.37, len - 0.3, 0.62, 0.17, s, dk, { bevel: 0.05 });
  for (const a of [-1, 1]) F.box(a * (len / 2 - 0.1), 0.36, 0, 0.2, 0.52, 0.9, s, dk, { bevel: 0.06 });
  for (let k = 0; k < n; k++) { const cx = -len / 2 + 0.2 + cw * (k + 0.5); F.box(cx, 0.385, 0.08, cw - 0.012, 0.17, 0.72, s, col, { bevel: 0.05 }); cushion(F, cx, 0.665, -0.2, cw - 0.02, 0.46, 0.22, s, col, { rx: -0.16 }); }
  for (const a of [-1, 1]) cushion(F, a * (len / 2 - 0.4), 0.63, -0.02, 0.42, 0.42, 0.15, 'fabric', pil, { rx: -0.3, rz: a * 0.18 }); if (len > 2) cushion(F, len / 2 - 0.72, 0.6, 0.05, 0.34, 0.34, 0.13, 'fabric', dim(pil, 0.6), { rx: -0.35, rz: -0.2 });
}
// a bed, its head at -z: w wide, 2.1 long; soft: an upholstered frame and a tall padded headboard
export function bed(F, w, col, frame, soft) {
  const l = 2.1, m = soft ? 'fabric' : 'wood', lin = 0xf4f1ea, wide = w > 1.6;
  for (const a of [-1, 1]) for (const b of [-1, 1]) F.cyl(a * (w / 2 - 0.05), 0.05, b * (l / 2 - 0.12), 0.025, 0.1, 'wood', 0x1a1410, { seg: 10 }); F.box(0, 0.21, 0, w + 0.1, 0.24, l, m, frame, { bevel: soft ? 0.03 : 0.012 }).box(0, 0.42, 0.02, w - 0.02, 0.24, l - 0.1, 'fabric', lin, { bevel: 0.05 });
  if (soft) { F.box(0, 0.7, -l / 2 - 0.02, w + 0.14, 1.3, 0.09, 'fabric', dim(frame, 0.85), { bevel: 0.03 }); const n = Math.round(w / 0.24); for (let i = 0; i < n; i++) for (const y of [0.72, 1.06]) F.box(-(w + 0.04) / 2 + ((i + 0.5) * (w + 0.04)) / n, y, -l / 2 + 0.05, (w + 0.04) / n - 0.004, 0.335, 0.08, 'fabric', frame, { bevel: 0.035 }); }
  else { F.box(0, 0.98, -l / 2, w + 0.14, 0.12, 0.09, 'wood', frame, { bevel: 0.02 }); for (const a of [-1, 1]) F.box(a * (w / 2 + 0.03), 0.52, -l / 2, 0.09, 1.04, 0.09, 'wood', frame, { bevel: 0.015 }); const n = Math.round(w / 0.2); for (let i = 0; i < n; i++) F.box(-w / 2 + ((i + 0.5) * w) / n, 0.62, -l / 2, 0.11, 0.66, 0.03, 'wood', dim(frame, 1.15), { bevel: 0.008 }); }
  // the duvet: puffy squares hanging over the sides, the sheet turned down over it, a throw across the foot
  F.box(0, 0.53, 0.33, w + 0.1, 0.16, l * 0.68, 'fabric', col, { bevel: 0.06 }); for (const a of [-1, 1]) F.box(a * (w / 2 + 0.045), 0.4, 0.33, 0.05, 0.28, l * 0.67, 'fabric', dim(col, 0.94), { bevel: 0.022 }); const nx = wide ? 4 : 3; for (let i = 0; i < nx; i++) for (let j = 0; j < 3; j++) cushion(F, -w / 2 + ((i + 0.5) * w) / nx, 0.59, -0.18 + j * 0.44, w / nx + 0.01, 0.13, 0.46, 'fabric', col);
  F.box(0, 0.585, -0.38, w + 0.11, 0.12, 0.2, 'fabric', lin, { bevel: 0.045 }).box(0, 0.6, l / 2 - 0.42, w + 0.13, 0.135, 0.42, 'fabric', dim(col, 0.55), { bevel: 0.04 }); for (const a of [-1, 1]) F.box(a * (w / 2 + 0.07), 0.42, l / 2 - 0.42, 0.022, 0.3, 0.42, 'fabric', dim(col, 0.55), { bevel: 0.008 });
  for (const x of wide ? [-0.46, 0.46] : [0]) { cushion(F, x, 0.68, -l / 2 + 0.2, 0.66, 0.4, 0.2, 'fabric', dim(col, 1.25), { rx: -0.5 }); cushion(F, x, 0.63, -l / 2 + 0.36, 0.64, 0.38, 0.18, 'fabric', 0xffffff, { rx: -0.85 }); } if (wide) cushion(F, 0, 0.7, -l / 2 + 0.52, 0.42, 0.28, 0.14, 'fabric', dim(col, 0.75), { rx: -0.6 });
}
export function tableLamp(F, x, y, z, col = 0xffe6bf) { F.lathe([[0.001, 0], [0.07, 0], [0.075, 0.015], [0.05, 0.05], [0.075, 0.12], [0.06, 0.2], [0.014, 0.25], [0.012, 0.3]], x, y, z, 'marbleDark', 0xb9a88c, 16); shadeLit(F, x, y + 0.38, z, 0.1, 0.15, 0.2, col); F.lamp(x, y + 0.42, z, 0xffd9a0, 0.35, 1.3); }
// a glowing lampshade
export function shadeLit(F, x, y, z, r0, r1, h, col) { const S = F.gl, n = 18, W = F.whiteUV(), k0 = S.n, C = F.rgb(col), D2 = F.rgb(dim(col, 0.72)); for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI, s = Math.sin(a), c = Math.cos(a); S.vert(F.pt(x + s * r1, y - h / 2, z + c * r1), [0, 1, 0], ...W, C, 1); S.vert(F.pt(x + s * r0, y + h / 2, z + c * r0), [0, 1, 0], ...W, D2, 1); if (i < n) { const k = k0 + i * 2; S.I.push(k, k + 2, k + 3, k, k + 3, k + 1); S.I.push(k, k + 3, k + 2, k, k + 1, k + 3); } } }
export function floorLamp(F, x, z, col = 0xfff1d0) { F.cyl(x, 0.012, z, 0.15, 0.024, 'steel', 0x2a2a2c, { seg: 24 }).cyl(x, 0.78, z, 0.011, 1.5, 'steel', 0x2a2a2c, { seg: 8 }).ball(x, 1.5, z, 0.02, 'steel', 0x2a2a2c); shadeLit(F, x, 1.6, z, 0.16, 0.23, 0.3, col); F.lamp(x, 1.75, z, 0xffdfb0, 0.6, 1.8); }
// a cupboard front: doors with a raised frame and a handle, w x h, on the plane z (facing +z)
export function doors(F, w, h, x, y, z, col, { each = 0.55, name = 'wood', metal = 0xc9cdd1, drawer = 0 } = {}) {
  const n = Math.max(1, Math.round(w / each)), dw = w / n, dh = h - drawer; for (let i = 0; i < n; i++) { const cx = x - w / 2 + (i + 0.5) * dw; const pan = (cy, hh, knob) => { const a = dw - 0.012, b = hh - 0.012; F.box(cx, cy, z + 0.008, a, b, 0.016, name, dim(col, 0.93), { bevel: 0 }); for (const s of [-1, 1]) F.box(cx + s * (a / 2 - 0.03), cy, z + 0.019, 0.06, b, 0.012, name, col, { bevel: 0.003 }).box(cx, cy + s * (b / 2 - 0.03), z + 0.019, a - 0.12, 0.06, 0.012, name, col, { bevel: 0.003 }); if (knob) F.box(cx + (i % 2 ? -1 : 1) * (a / 2 - 0.035), cy + (y > 1.4 ? -b / 2 + 0.16 : b / 2 - 0.16), z + 0.04, 0.012, 0.14, 0.012, 'steel', metal, { bevel: 0.003 }); else F.box(cx, cy, z + 0.04, 0.16, 0.012, 0.012, 'steel', metal, { bevel: 0.003 }); }; pan(y - drawer / 2, dh, true); if (drawer) pan(y + h / 2 - drawer / 2, drawer, false); }
}
// a kitchen run, back at z = -0.32: base cupboards, a worktop, tiles, wall cupboards, sink, hob, hood; a fridge at the +x end
export function kitchen(F, len, body, top, marble, fridge) {
  const M = marble ? 'marble' : 'terrazzo', st = 0xcfd3d6; F.box(0, 0.05, 0.0, len, 0.1, 0.52, 'powder', 0x1a1a1a, { bevel: 0 }).box(0, 0.49, -0.02, len, 0.8, 0.58, 'wood', dim(body, 0.9), { bevel: 0 }); doors(F, len, 0.79, 0, 0.495, 0.27, body, { drawer: 0.17 });
  F.box(0, 0.918, 0.0, len + 0.04, 0.05, 0.68, M, top, { bevel: 0.01 }).box(0, 1.25, -0.315, len, 0.62, 0.02, 'tileSmall', 0xf2efe8, { bevel: 0 }).box(0, 1.92, -0.15, len, 0.72, 0.34, 'wood', dim(body, 0.9), { bevel: 0 }); doors(F, len, 0.71, 0, 1.92, 0.02, body); F.lit(0, 1.555, -0.1, len - 0.1, 0.01, 'white', 0xfff1d6); for (let x = -len / 2 + 0.5; x < len / 2; x += 1) F.lamp(x, 1.5, 0.05, 0xfff1d6, 0.22, 0.8);
  const sx = -len / 4; F.box(sx, 0.947, 0.03, 0.56, 0.012, 0.42, 'steel', st, { bevel: 0.004 }).box(sx, 0.955, 0.03, 0.5, 0.004, 0.36, 'steel', 0x7b8186, { bevel: 0 }).tube([[sx, 0.94, -0.22], [sx, 1.2, -0.22], [sx, 1.3, -0.14], [sx, 1.24, -0.03]], 0.013, 'steel', st, 14, 8).rod([sx + 0.05, 0.95, -0.2], [sx + 0.12, 1.02, -0.18], 0.008, 'steel', st);
  if (len >= 1.8) { const hx = len / 4; F.box(hx, 0.948, 0.02, 0.6, 0.012, 0.52, 'powder', 0x121316, { bevel: 0.004 }); for (const [a, b, r] of [[-0.15, -0.12, 0.09], [0.15, -0.12, 0.075], [-0.15, 0.13, 0.075], [0.15, 0.13, 0.09]]) F.geo(new THREE.TorusGeometry(r, 0.006, 5, 20), hx + a, 0.96, 0.02 + b, 'steel', 0x5a5e63, { rx: PI / 2 }); F.box(hx, 0.5, 0.302, 0.6, 0.72, 0.03, 'steel', 0x3a3d41, { bevel: 0.006 }).print(hx, 0.46, 0.3185, 0.46, 0.34, 'white', 0x0c0e10).box(hx, 0.72, 0.345, 0.5, 0.018, 0.018, 'steel', st); for (let i = 0; i < 5; i++) F.cyl(hx - 0.2 + i * 0.1, 0.82, 0.325, 0.016, 0.02, 'steel', st, { rx: PI / 2, seg: 10 }); if (len >= 2.6) F.box(hx, 1.6, -0.05, 0.62, 0.1, 0.5, 'steel', st, { bevel: 0.01 }).lit(hx, 1.549, 0.19, 0.4, 0.004, 'white', 0xfff1d6); }
  F.lathe([[0.001, 0], [0.085, 0], [0.09, 0.02], [0.07, 0.13], [0.03, 0.17], [0.001, 0.18]], len / 2 - 0.25, 0.945, -0.1, 'powder', 0xb71c1c, 16).lathe([[0.001, 0.01], [0.05, 0.005], [0.13, 0.07], [0.125, 0.07], [0.05, 0.02]], -len / 2 + 0.28, 0.945, 0.05, 'powder', 0xe8e2d6, 18); for (let k = 0; k < 4; k++) F.ball(-len / 2 + 0.23 + (k % 2) * 0.08, 1.0, 0.02 + Math.floor(k / 2) * 0.07, 0.042, 'powder', [0xd8352a, 0xf2b01e, 0x7cb342, 0xe8782a][k], { seg: 12, seg2: 8 });
  for (let k = 0; k < 3; k++) F.cyl(sx - 0.42 + k * 0.09, 1.0, -0.2, 0.034, 0.12, ['marble', 'wood', 'steel'][k], [null, 0x8a5a34, st][k], { seg: 14 }); F.box(0.05, 1.08, -0.25, 0.22, 0.3, 0.025, 'wood', 0xa8763f, { rx: -0.12, bevel: 0.008 });
  if (fridge) { const x = len / 2 + 0.43; F.box(x, 0.99, -0.02, 0.8, 1.94, 0.62, 'steel', 0xaab0b5, { bevel: 0.012 }); for (const s of [-1, 1]) F.box(x + s * 0.2, 1.29, 0.32, 0.392, 1.32, 0.05, 'steel', st, { bevel: 0.012 }).cyl(x + s * 0.04, 1.3, 0.375, 0.011, 0.8, 'steel', 0xf0f2f4, { seg: 8 }); F.box(x, 0.33, 0.32, 0.792, 0.58, 0.05, 'steel', st, { bevel: 0.012 }).geo(new THREE.CylinderGeometry(0.011, 0.011, 0.6, 8), x, 0.56, 0.375, 'steel', 0xf0f2f4, { rz: PI / 2 }).print(x - 0.2, 1.45, 0.3465, 0.12, 0.18, 'white', 0x15181b); }
}
// a bookcase (back at -z 0.18): shelves of books and things
export function bookcase(F, w, h, col, rnd) { const n = Math.max(3, Math.round(h / 0.4)); F.box(0, h / 2, -0.165, w - 0.02, h, 0.02, 'wood', dim(col, 0.8), { bevel: 0 }); for (const s of [-1, 1]) F.box(s * (w / 2 - 0.02), h / 2, 0, 0.04, h, 0.34, 'wood', col); for (let k = 0; k <= n; k++) { const y = 0.05 + (k * (h - 0.07)) / n; F.box(0, y, 0, w - 0.08, 0.03, 0.32, 'wood', col); if (k === n) break; let x = -w / 2 + 0.07; const H = (h - 0.07) / n - 0.05; while (x < w / 2 - 0.12) { const q = rnd(); if (q < 0.07) { F.lathe([[0.001, 0], [0.045, 0], [0.06, 0.06], [0.03, 0.13], [0.035, 0.16]], x + 0.07, y + 0.015, 0, ['marble', 'steel', 'powder'][Math.floor(rnd() * 3)], [null, 0xd9b45a, 0x3f6a8a][Math.floor(rnd() * 3)], 14); x += 0.16; continue; } if (q < 0.12) { x += 0.1; continue; } const m = 3 + Math.floor(rnd() * 6); for (let i = 0; i < m && x < w / 2 - 0.08; i++) { const bw = 0.022 + rnd() * 0.03, bh = Math.min(H, 0.2 + rnd() * 0.1), bd = 0.17 + rnd() * 0.05; F.box(x + bw / 2, y + 0.015 + bh / 2, 0.13 - bd / 2, bw - 0.002, bh, bd, 'leather', [0x7a1f1f, 0x1f3a5f, 0x2e5e3a, 0xb08a2a, 0x5a3a6e, 0xd8d0c0, 0x8a4b2a, 0x203040, 0xb0472e, 0x2a2a2a][Math.floor(rnd() * 10)], { bevel: 0.003 }); x += bw; } } } }
// chairs for the table: a shaped seat, a curved back, splayed legs
export function dining(F, c, up) { F.box(0, 0.46, 0.0, 0.45, 0.045, 0.43, up ? 'fabric' : 'wood', up || c, { bevel: 0.018 }).box(0, 0.42, 0, 0.4, 0.035, 0.38, 'wood', c); for (const s of [-1, 1]) { F.rod([s * 0.18, 0.42, 0.17], [s * 0.2, 0, 0.2], 0.016, 'wood', c, 8).rod([s * 0.18, 0.44, -0.18], [s * 0.2, 0, -0.23], 0.016, 'wood', c, 8).rod([s * 0.185, 0.44, -0.18], [s * 0.19, 0.95, -0.25], 0.015, 'wood', c, 8); } for (const y of [0.64, 0.77, 0.9]) F.box(0, y, -0.205 - (y - 0.44) * 0.13, 0.36, y > 0.85 ? 0.1 : 0.05, 0.018, 'wood', c, { rx: -0.13, bevel: 0.006 }); }
export function tableTop(F, w, d, h, name, col, leg = ['wood', col]) { F.box(0, h, 0, w, 0.045, d, name, col, { bevel: 0.012 }); if (h > 0.6) F.box(0, h - 0.06, 0, w - 0.16, 0.07, d - 0.16, leg[0], leg[1]); for (const s of [-1, 1]) for (const t of [-1, 1]) F.cyl(s * (w / 2 - 0.09), h / 2 - 0.01, t * (d / 2 - 0.09), 0.018, h - 0.03, leg[0], leg[1], { r2: 0.028, seg: 10 }); }
export function vase(F, x, y, z, col = 0xe8e2d6) { F.lathe([[0.001, 0], [0.05, 0], [0.075, 0.07], [0.045, 0.16], [0.055, 0.2], [0.045, 0.2], [0.035, 0.16]], x, y, z, 'marble', col, 16); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.03 + (i % 3) * 0.03, X = x + Math.cos(a) * r * 1.6, Z = z + Math.sin(a) * r * 1.6, Y = y + 0.34 + (i % 3) * 0.035; F.rod([x, y + 0.15, z], [X, Y, Z], 0.003, 'powder', 0x4a7a3a, 4).ball(X, Y, Z, 0.032, 'fabric', [0xe57373, 0xfff2c8, 0xf0a0b8][i % 3], { seg: 8, seg2: 6, sy: 0.7 }); } }
export function barStool(F, x, z, seat = 0x1d1d1d) { F.cyl(x, 0.01, z, 0.17, 0.02, 'steel', null, { seg: 22 }).cyl(x, 0.36, z, 0.024, 0.7, 'steel', null, { seg: 10 }).cyl(x, 0.725, z, 0.185, 0.07, 'leather', seat, { seg: 22, r2: 0.19 }).geo(new THREE.TorusGeometry(0.175, 0.022, 6, 22), x, 0.755, z, 'leather', seat, { rx: PI / 2 }).geo(new THREE.TorusGeometry(0.13, 0.009, 6, 20), x, 0.3, z, 'steel', null, { rx: PI / 2 }); }
// a tyre lying flat (its middle at x, y, z), 0.62 across; stand: on its tread, its axle along x
export function tyre(F, x, y, z, { r = 0.33, w = 0.2, stand = false, col = 0x1b1b1c } = {}) {
  const h = w / 2, p = [[r * 0.6, -h * 0.75], [r * 0.66, -h * 0.95], [r * 0.8, -h], [r * 0.94, -h * 0.92], [r, -h * 0.72]]; for (const t of [-0.45, -0.05, 0.4]) p.push([r, h * t - 0.006], [r * 0.965, h * t], [r * 0.965, h * t + 0.012], [r, h * t + 0.018]); p.push([r, h * 0.72], [r * 0.94, h * 0.92], [r * 0.8, h], [r * 0.66, h * 0.95], [r * 0.6, h * 0.75], [r * 0.6, -h * 0.75]);
  return F.lathe(p, x, y, z, 'rubber', col, 26, stand ? { rz: PI / 2 } : undefined);
}
export function pallet(F) { for (const z of [-0.45, 0, 0.45]) { F.box(0, 0.013, z, 1.2, 0.024, 0.1, 'planks', 0xa88656); for (const x of [-0.52, 0, 0.52]) F.box(x, 0.065, z, 0.14, 0.08, 0.1, 'planks', 0xa08050); F.box(0, 0.116, z, 1.2, 0.02, 0.1, 'planks', 0xa88656); } for (let i = 0; i < 8; i++) F.box(-0.545 + i * 0.1557, 0.137, 0, 0.11, 0.02, 1.0, 'planks', [0xb08c5a, 0xa07c4c, 0xb8955f][i % 3]); }
// a room's door in its casing, facing +z on the wall at z = 0: two let-in panels, a lever, hinges (steel: a flush fire door with a kick plate and a push bar)
export function roomDoor(F, col, trim, { w = 0.98, h = 2.12, steel = false, metal = 0xc9a45a } = {}) {
  const n = steel ? 'powder' : 'wood'; F.box(0, h / 2, 0.02, w, h, 0.04, n, col, { bevel: 0.004 });
  if (steel) { F.box(0, 0.17, 0.043, w - 0.08, 0.26, 0.005, 'steel', null, { bevel: 0 }).box(0, 1.02, 0.075, w - 0.16, 0.055, 0.05, 'steel', 0xb8bcc0, { bevel: 0.012 }).box(w / 2 - 0.12, 1.02, 0.06, 0.1, 0.13, 0.05, 'steel', 0x8d9296, { bevel: 0.008 }).box(-0.0, 1.66, 0.043, 0.26, 0.42, 0.006, 'powder', dim(col, 0.6), { bevel: 0 }).pane(0, 1.66, 0.049, 0.2, 0.36); }
  else { for (const [y, hh] of [[0.55, 0.76], [1.5, 0.92]]) { F.box(0, y, 0.04, w - 0.26, hh, 0.012, n, dim(col, 0.8), { bevel: 0 }).box(0, y, 0.05, w - 0.36, hh - 0.1, 0.016, n, col, { bevel: 0.007 }); for (const s of [-1, 1]) F.box(s * (w / 2 - 0.13), y, 0.05, 0.022, hh + 0.02, 0.02, n, col, { bevel: 0.006 }).box(0, y + s * hh / 2, 0.05, w - 0.24, 0.022, 0.02, n, col, { bevel: 0.006 }); } F.cyl(w / 2 - 0.08, 1.02, 0.05, 0.028, 0.02, 'steel', metal, { rx: PI / 2, seg: 16 }).rod([w / 2 - 0.08, 1.02, 0.05], [w / 2 - 0.08, 1.02, 0.095], 0.01, 'steel', metal).rod([w / 2 - 0.08, 1.02, 0.092], [w / 2 - 0.2, 1.02, 0.092], 0.01, 'steel', metal).cyl(w / 2 - 0.08, 1.16, 0.045, 0.024, 0.014, 'steel', metal, { rx: PI / 2, seg: 14 }); }
  for (const y of [0.25, 1.1, 1.9]) F.cyl(-w / 2 + 0.005, y, 0.05, 0.009, 0.1, 'steel', metal, { seg: 8 }); for (const s of [-1, 1]) F.box(s * (w / 2 + 0.055), h / 2 + 0.03, 0.035, 0.11, h + 0.06, 0.075, n, trim, { bevel: 0.012 }); F.box(0, h + 0.075, 0.04, w + 0.24, 0.13, 0.085, n, trim, { bevel: 0.014 });
}
// a flush ceiling light: a trim ring and a glowing dome
export function flushLight(F, x, y, z, r = 0.19, col = 0xfff4e2, k = 1.1) { F.cyl(x, y - 0.012, z, r + 0.025, 0.024, 'steel', 0xc9b48a, { seg: 28 }); const S = F.gl, W = F.whiteUV(), n = 24, k0 = S.n; for (let j = 0; j <= 4; j++) for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI, t = (j / 4) * PI / 2, q = r * Math.cos(t); S.vert(F.pt(x + Math.cos(a) * q, y - 0.024 - Math.sin(t) * 0.075, z + Math.sin(a) * q), [0, -1, 0], ...W, F.rgb(dim(col, 0.8 + 0.05 * j)), 1); if (i < n && j < 4) { const v = k0 + j * (n + 1) + i; S.I.push(v, v + 1, v + n + 2, v, v + n + 2, v + n + 1); } } F.lamp(x, y - 0.2, z, col, k, 2.8); }
// a TV console: legs, doors and an open shelf with a player and books; the set on it is the room's
export function mediaUnit(F, w, col) { for (const a of [-1, 1]) for (const b of [-1, 1]) F.cyl(a * (w / 2 - 0.07), 0.05, b * 0.15, 0.014, 0.1, 'wood', dim(col, 0.6), { r2: 0.022, seg: 10 }); F.box(0, 0.115, 0, w, 0.03, 0.42, 'wood', col).box(0, 0.51, 0, w + 0.02, 0.035, 0.44, 'wood', col).box(0, 0.31, -0.195, w, 0.37, 0.02, 'wood', dim(col, 0.8), { bevel: 0 }); const o = Math.min(0.5, w * 0.36); for (const s of [-1, 1]) { F.box(s * (w / 2 - 0.013), 0.31, 0, 0.026, 0.37, 0.42, 'wood', col).box(s * o / 2, 0.31, 0, 0.022, 0.37, 0.4, 'wood', col); const dw = (w - o) / 2 - 0.03; F.box(s * (o / 2 + dw / 2 + 0.013), 0.312, 0.196, dw, 0.355, 0.022, 'wood', dim(col, 1.1), { bevel: 0.005 }).box(s * (o / 2 + 0.045), 0.312, 0.218, 0.01, 0.12, 0.014, 'steel', 0xc9a45a, { bevel: 0.003 }); } F.box(0, 0.32, 0, o - 0.03, 0.018, 0.38, 'wood', col).box(0, 0.365, 0.03, o * 0.75, 0.06, 0.26, 'powder', 0x15161a, { bevel: 0.006 }).lit(o * 0.22, 0.365, 0.1615, 0.04, 0.008, 'white', 0x4ac8ff); for (let i = 0; i < 6; i++) F.box(-o * 0.3 + i * 0.03, 0.2, 0.05, 0.024, 0.14 - (i % 3) * 0.015, 0.16, 'leather', [0x7a2a22, 0x24405a, 0xb08a2a, 0x2e5e3a][i % 4], { bevel: 0.003 }); }
export function tvSet(F, y, size) { F.box(0, y, -0.06, size, size * 0.58, 0.04, 'powder', 0x0b0b0c, { bevel: 0.008 }).box(0, y, -0.09, size * 0.6, size * 0.3, 0.05, 'powder', 0x141416, { bevel: 0.015 }); const b = y - size * 0.29; for (const s of [-1, 1]) F.rod([s * size * 0.3, b, -0.06], [s * size * 0.36, 0.535, 0.06], 0.008, 'powder', 0x18181a, 6).rod([s * size * 0.3, b, -0.06], [s * size * 0.36, 0.535, -0.14], 0.008, 'powder', 0x18181a, 6); F.box(0, 0.56, 0.12, size * 0.55, 0.055, 0.075, 'fabric', 0x1c1c1f, { bevel: 0.012 }); }
export function wardrobe(F, w, h, d, col) { F.box(0, h / 2 + 0.03, -0.01, w, h - 0.06, d - 0.03, 'wood', dim(col, 0.88), { bevel: 0.004 }).box(0, 0.035, -0.02, w - 0.04, 0.07, d - 0.08, 'wood', dim(col, 0.6), { bevel: 0 }).box(0, h + 0.025, 0, w + 0.05, 0.05, d + 0.03, 'wood', col, { bevel: 0.014 }); doors(F, w, h - 0.1, 0, h / 2 + 0.03, d / 2 - 0.025, col, { each: 0.55 }); }
export function nightstand(F, x, z, col) { F.at(x, z, 0, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) F.cyl(a * 0.2, 0.06, b * 0.17, 0.012, 0.12, 'wood', dim(col, 0.6), { r2: 0.018, seg: 8 }); F.box(0, 0.33, 0, 0.46, 0.42, 0.4, 'wood', dim(col, 0.9)).box(0, 0.555, 0, 0.5, 0.03, 0.44, 'wood', col, { bevel: 0.008 }); for (const y of [0.23, 0.43]) F.box(0, y, 0.207, 0.42, 0.18, 0.018, 'wood', col, { bevel: 0.004 }).ball(0, y, 0.228, 0.014, 'steel', 0xc9a45a, { seg: 10, seg2: 6 }); tableLamp(F, -0.08, 0.57, -0.04); F.box(0.13, 0.583, 0.06, 0.13, 0.025, 0.18, 'leather', 0x7a2a22, { ry: 0.3, bevel: 0.004 }); }); }
// a kitchen island with a hanging worktop, a sink of fruit and stools' knee room on +z
export function island(F, w, body, top, marble) { const M = marble ? 'marble' : 'terrazzo'; F.box(0, 0.05, -0.08, w - 0.08, 0.1, 0.6, 'powder', 0x1a1a1a, { bevel: 0 }).box(0, 0.49, -0.08, w - 0.02, 0.8, 0.66, 'wood', dim(body, 0.9), { bevel: 0 }).box(0, 0.925, 0, w + 0.1, 0.055, 1.0, M, top, { bevel: 0.012 }); F.at(0, -0.08, PI, () => doors(F, w - 0.02, 0.79, 0, 0.495, 0.33, body, { drawer: 0.18 })); const n = Math.max(2, Math.round(w / 0.8)); for (let i = 0; i < n; i++) F.box(-w / 2 + ((i + 0.5) * w) / n, 0.5, 0.262, w / n - 0.06, 0.74, 0.02, 'wood', body, { bevel: 0.006 }); for (const s of [-1, 1]) F.box(s * (w / 2 + 0.02), 0.45, 0, 0.055, 0.9, 1.0, M, top, { bevel: 0.01 });
  F.lathe([[0.001, 0.01], [0.06, 0.004], [0.17, 0.09], [0.163, 0.09], [0.06, 0.025]], 0, 0.952, -0.1, 'marble', 0xf2efe8, 20); for (let i = 0; i < 6; i++) F.ball(Math.cos(i * 1.05) * 0.075 * (i < 5 ? 1 : 0), 1.0 + (i === 5 ? 0.045 : 0), -0.1 + Math.sin(i * 1.05) * 0.075 * (i < 5 ? 1 : 0), 0.043, 'powder', [0x8fbf3f, 0xe8a01e, 0xd8352a][i % 3], { seg: 12, seg2: 8 }); F.box(w * 0.3, 0.966, -0.05, 0.36, 0.025, 0.24, 'wood', 0xa8763f, { bevel: 0.006 }); }
export function lowTable(F, w, d, h, name, col) { F.box(0, h - 0.02, 0, w, 0.04, d, name, col, { bevel: 0.012 }).box(0, h * 0.34, 0, w - 0.16, 0.02, d - 0.14, 'wood', dim(0x6b4a30, 1)); for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * (w / 2 - 0.06), h / 2 - 0.02, b * (d / 2 - 0.06), 0.035, h - 0.04, 0.035, 'powder', 0x1a1a1c, { bevel: 0.004 }); F.lathe([[0.001, 0.008], [0.05, 0.003], [0.11, 0.06], [0.104, 0.06], [0.05, 0.02]], w * 0.24, h, 0, 'marble', 0xe9dfcc, 18); for (let i = 0; i < 3; i++) F.box(-w * 0.2, h + 0.016 + i * 0.03, 0, 0.29 - i * 0.03, 0.028, 0.21 - i * 0.02, 'leather', [0x24405a, 0xb8a88a, 0x7a2a22][i], { ry: i * 0.12 - 0.1, bevel: 0.004 }); F.cyl(0, h + 0.045, d * 0.2, 0.038, 0.09, 'marble', 0xf4f1ea, { seg: 14 }); }
// ---------- the garage ----------
// a pegboard of real tools, w x h, its middle at y, on the wall at z = 0
export function toolBoard(F, w, h, y, rnd = seed(5)) {
  F.box(0, y, 0.012, w, h, 0.024, 'wood', 0xb8986a, { bevel: 0 }); for (const s of [-1, 1]) F.box(0, y + s * h / 2, 0.02, w + 0.04, 0.03, 0.04, 'steel', 0x5a5f65).box(s * w / 2, y, 0.02, 0.03, h, 0.04, 'steel', 0x5a5f65);
  const G = [0xb3261e, 0xe0b416, 0x1f5fa8, 0x222326], z = 0.045, T = [
    (x, t) => { for (let i = 0; i < 5; i++) { const L = 0.15 + i * 0.028, X = x + i * 0.062, r = 0.011 + i * 0.002; F.box(X, t - L / 2 - 0.02, z, r * 0.9, L, 0.006, 'steel', 0xc4c9ce, { bevel: 0.002 }).geo(new THREE.TorusGeometry(r, r * 0.42, 6, 12), X, t - 0.01, z, 'steel', 0xc4c9ce).box(X - r * 0.8, t - L - 0.03, z, r * 0.7, r * 2.4, 0.007, 'steel', 0xc4c9ce, { bevel: 0.002, rz: 0.3 }).box(X + r * 0.8, t - L - 0.03, z, r * 0.7, r * 2.4, 0.007, 'steel', 0xc4c9ce, { bevel: 0.002, rz: -0.3 }); } return 0.34; },
    (x, t) => { for (let i = 0; i < 2; i++) { const X = x + 0.05 + i * 0.17; F.box(X, t - 0.02, z, 0.13, 0.035, 0.032, 'steel', 0x8d9399, { bevel: 0.006 }).cyl(X, t - 0.19, z, 0.012, 0.31, 'wood', 0xb88848, { seg: 8 }).cyl(X, t - 0.3, z, 0.016, 0.11, 'rubber', G[i], { seg: 10 }); } return 0.36; },
    (x, t) => { for (let i = 0; i < 5; i++) { const X = x + i * 0.05; F.cyl(X, t - 0.05, z, 0.014, 0.1, 'powder', G[i % 3], { seg: 8 }).cyl(X, t - 0.16 - i * 0.008, z, 0.0035, 0.13 + i * 0.016, 'steel', null, { seg: 6 }); } return 0.29; },
    (x, t) => { F.box(x + 0.2, t - 0.05, z, 0.36, 0.09, 0.003, 'steel', 0xd4d8db, { bevel: 0, rz: -0.06 }).box(x + 0.03, t - 0.045, z, 0.1, 0.12, 0.02, 'wood', 0x8a5a2c, { bevel: 0.01 }); return 0.44; },
    (x, t) => { for (let i = 0; i < 3; i++) { const X = x + 0.03 + i * 0.1; for (const s of [-1, 1]) F.rod([X + s * 0.006, t - 0.04, z], [X + s * 0.024, t - 0.19, z], 0.008, 'rubber', G[(i + 1) % 3], 6); F.box(X, t - 0.02, z, 0.02, 0.05, 0.012, 'steel', 0x9aa0a6, { bevel: 0.004 }); } return 0.34; },
    (x, t) => { F.geo(new THREE.TorusGeometry(0.1, 0.014, 6, 24), x + 0.12, t - 0.12, z + 0.006, 'rubber', 0xe07a1a).geo(new THREE.TorusGeometry(0.085, 0.012, 6, 24), x + 0.12, t - 0.12, z + 0.022, 'rubber', 0xe07a1a); return 0.3; },
    (x, t) => { F.box(x + 0.16, t - 0.03, z, 0.32, 0.035, 0.022, 'powder', 0xe0b416, { bevel: 0.003 }).box(x + 0.16, t - 0.12, z, 0.3, 0.025, 0.02, 'powder', 0x1f5fa8, { bevel: 0.003 }).box(x + 0.16, t - 0.2, z, 0.26, 0.012, 0.01, 'steel', null, { bevel: 0 }); return 0.4; }];
  let k = Math.floor(rnd() * 7); for (let r = 0; r < Math.round(h / 0.5); r++) { let x = -w / 2 + 0.09; const t = y + h / 2 - 0.09 - r * (h / Math.round(h / 0.5)); while (x < w / 2 - 0.42) x += T[k++ % 7](x, t) + 0.03; }
}
// a workbench, its back at z = -d / 2: a thick top on a steel cabinet with drawers, a vice, odds and ends
export function workbench(F, L, col, { d = 0.62, wood = 0xa87c4c, vice = true, clear = false } = {}) {
  const wd = typeof col === 'object', n = wd ? 'wood' : 'powder', c = wd ? col.body : col; F.box(0, 0.05, -0.02, L - 0.08, 0.1, d - 0.1, 'powder', 0x17181a, { bevel: 0 }).box(0, 0.49, 0, L - 0.02, 0.78, d - 0.04, n, dim(c, 0.85), { bevel: 0.004 }).box(0, 0.912, 0.01, L + 0.05, 0.058, d + 0.05, 'planks', wood, { bevel: 0.008 });
  const m = Math.max(2, Math.round(L / 0.62)), w = (L - 0.02) / m; for (let i = 0; i < m; i++) { const x = -L / 2 + 0.01 + (i + 0.5) * w; if (i % 2) { F.box(x, 0.49, d / 2 - 0.012, w - 0.02, 0.74, 0.02, n, c, { bevel: 0.004 }).box(x - w / 2 + 0.07, 0.62, d / 2 + 0.012, 0.014, 0.16, 0.02, 'steel'); } else for (let j = 0; j < 4; j++) { const h = [0.24, 0.2, 0.15, 0.12][j], y = [0.24, 0.47, 0.655, 0.8][j]; F.box(x, y, d / 2 - 0.012, w - 0.02, h - 0.012, 0.02, n, c, { bevel: 0.004 }).box(x, y + h / 2 - 0.035, d / 2 + 0.008, w * 0.72, 0.014, 0.018, 'steel'); } }
  if (vice) { const x = -L / 2 + 0.24; F.box(x, 0.965, 0.12, 0.15, 0.05, 0.2, 'powder', 0x1f4f8a, { bevel: 0.01 }).box(x, 1.03, 0.06, 0.13, 0.09, 0.07, 'powder', 0x1f4f8a, { bevel: 0.014 }).box(x, 1.03, 0.2, 0.13, 0.09, 0.06, 'powder', 0x1f4f8a, { bevel: 0.014 }).rod([x, 1.0, 0.23], [x, 1.0, 0.36], 0.011, 'steel', null).rod([x - 0.08, 1.0, 0.35], [x + 0.08, 1.0, 0.35], 0.006, 'steel', null, 6); }
  if (!clear) { const x = L / 2 - 0.3; F.box(x, 1.03, -0.06, 0.4, 0.17, 0.2, 'powder', 0xb3261e, { bevel: 0.012 }).box(x, 1.125, -0.06, 0.41, 0.03, 0.21, 'powder', 0x8f1d17, { bevel: 0.01 }).tube([[x - 0.12, 1.14, -0.06], [x - 0.1, 1.2, -0.06], [x + 0.1, 1.2, -0.06], [x + 0.12, 1.14, -0.06]], 0.009, 'steel', null, 12, 6); F.can(x - 0.34, 0.942, -0.12, 0.034, 0.17, 'white', 0x2a6ab0, { cap: 0xe8e8e8 }).can(x - 0.43, 0.942, -0.14, 0.034, 0.17, 'white', 0xe0a01e, { cap: 0xb3261e }).box(x - 0.36, 0.955, 0.12, 0.2, 0.02, 0.14, 'fabric', 0xb8433a, { bevel: 0.008, ry: 0.4 }); }
}
// a rolling tool chest with a top box, front +z
export function toolChest(F, w, col, { h = 1.0, top = true, d = 0.5 } = {}) { for (const a of [-1, 1]) for (const b of [-1, 1]) F.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 16), a * (w / 2 - 0.08), 0.05, b * (d / 2 - 0.08), 'rubber', 0x1a1a1a, { rz: PI / 2 }); const stack = (y0, hh, dd, n, ww) => { F.box(0, y0 + hh / 2, 0, ww, hh, dd, 'powder', dim(col, 0.8), { bevel: 0.01 }); let y = y0 + 0.02; const q = (hh - 0.04) / n; for (let i = 0; i < n; i++) { F.box(0, y + q / 2, dd / 2 + 0.006, ww - 0.05, q - 0.01, 0.018, 'powder', col, { bevel: 0.005 }).box(0, y + q - 0.028, dd / 2 + 0.022, ww - 0.12, 0.013, 0.016, 'steel', 0xd4d8db, { bevel: 0.003 }); y += q; } }; stack(0.1, h - 0.12, d, 5, w); F.box(0, h - 0.005, 0, w + 0.01, 0.022, d + 0.01, 'rubber', 0x1b1b1d); if (top) stack(h + 0.006, 0.36, d * 0.72, 3, w * 0.94); else F.box(-w * 0.2, h + 0.03, 0.02, 0.2, 0.05, 0.12, 'steel', 0x8d9399, { bevel: 0.01 }); F.rod([w / 2 + 0.05, h - 0.12, -d / 2 + 0.08], [w / 2 + 0.05, h - 0.12, d / 2 - 0.08], 0.012, 'steel', null); for (const s of [-1, 1]) F.box(w / 2 + 0.025, h - 0.12, s * (d / 2 - 0.09), 0.055, 0.02, 0.02, 'steel'); }
export function extinguisher(F, x, y, z) { F.lathe([[0.001, 0], [0.07, 0.004], [0.075, 0.02], [0.075, 0.36], [0.06, 0.41], [0.026, 0.44], [0.022, 0.47]], x, y, z, 'powder', 0xc4161c, 18).box(x, y + 0.49, z, 0.035, 0.04, 0.05, 'steel').box(x, y + 0.53, z + 0.03, 0.018, 0.014, 0.14, 'powder', 0x18181a, { rx: 0.25 }).tube([[x + 0.02, y + 0.48, z + 0.01], [x + 0.1, y + 0.44, z + 0.02], [x + 0.1, y + 0.2, z + 0.03]], 0.01, 'rubber', 0x141414, 12, 6).print(x, y + 0.24, z + 0.077, 0.09, 0.13, 'white', 0xf2efe6); }
// bottles standing along x from x0 to x1 at y
export function bottles(F, x0, x1, y, z, rnd, set = 'liquor') { let x = x0 + 0.05; const L = SETS[set]; F.nb = true; while (x < x1 - 0.04) { const c = L[Math.floor(rnd() * L.length)], h = 0.26 + rnd() * 0.07; F.can(x, y, z + (rnd() - 0.5) * 0.03, 0.036 + rnd() * 0.008, h, c, 0xffffff, { neck: true, glass: [0x7a3a10, 0x2a5a2c, 0xd8c8a0, 0xb8d0d8, 0x5a1414][Math.floor(rnd() * 5)], cap: [0x1a1a1a, 0xc9a45a, 0xb3261e][Math.floor(rnd() * 3)], seg: 10 }); x += 0.09 + rnd() * 0.02; } F.nb = false; }
