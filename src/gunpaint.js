// The patterns of the gun finishes and liveries (gunmods.js): camouflage, the engraved luxury plates and the liveries laid
// over a finish. All drawn here, original, tiling both ways; made the first time a gun wears one and kept.
// On the gun a finish repeats every 14 cm and a livery every 25 cm, x along the barrel, up is up (partmat.js).
import * as THREE from 'three';

const TAU = Math.PI * 2, cache = new Map();
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const sheet = (N) => { const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; };
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const once = (k, f) => { if (!cache.has(k)) cache.set(k, tex(f())); return cache.get(k); };
// smooth noise that tiles: nx by ny cells over the square
function field(seed, nx, ny) {
  const r = dice(seed), g = Float32Array.from({ length: nx * ny }, r), s = (t) => t * t * (3 - 2 * t);
  return (u, v) => { u = (((u % 1) + 1) % 1) * nx; v = (((v % 1) + 1) % 1) * ny; const i = u | 0, j = v | 0, a = s(u - i), b = s(v - j), i1 = (i + 1) % nx, j1 = (j + 1) % ny; return (g[j * nx + i] * (1 - a) + g[j * nx + i1] * a) * (1 - b) + (g[j1 * nx + i] * (1 - a) + g[j1 * nx + i1] * a) * b; };
}
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
function pixels(N, f) { const [c, x] = sheet(N), im = x.createImageData(N, N); for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) { const p = f(i / N, j / N); im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); return c; }

// ---------- camouflage ----------
export const camo = (kind) => once('camo ' + kind, () => {
  const P = { wood: [0x5c6a3a, 0x34431f, 0x6e5236, 0x15180f], urban: [0xa4a8ab, 0x6d7175, 0x3b3e42, 0xd4d7d9], digi: [0x7f8a5e, 0x4a5a34, 0xb0a67a, 0x23291b] }[kind].map(rgb);
  const n = [field(31, 3, 5), field(77, 4, 6), field(145, 4, 7)], w = field(9, 5, 5), fine = field(5, 13, 13), D = kind === 'digi' ? 52 : 0;
  return pixels(256, (u, v) => {
    if (D) { u = Math.floor(u * D) / D; v = Math.floor(v * D) / D; }
    // blotches with wandering edges, each colour over the last; the grey one is broken into straight-edged shards
    let a = u + (w(u, v) - 0.5) * 0.22, b = v + (w(v, u + 0.4) - 0.5) * 0.16; if (kind === 'urban') { a = u + Math.abs(((u * 4 + v * 2) % 1) - 0.5) * 0.16; b = v + Math.abs(((v * 5 + u * 3) % 1) - 0.5) * 0.12; }
    const e = (fine(u, v) - 0.5) * (D ? 0.3 : 0.1);
    let k = 0; if (n[0](a, b) + e > 0.52) k = 1; if (n[1](a, b) + e > 0.6) k = 2; if (n[2](a, b) + e > 0.68) k = 3;
    return P[k];
  });
});

// ---------- the luxury plates ----------
// a scroll of leaves: a spiral with leaf blades off its outside, cut dark with a bright lower lip
function scroll(x, N, cx, cy, r, turn, dark, light, a0 = 0) {
  for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N], [N, N], [-N, -N], [N, -N], [-N, N]]) {
    if (cx + ox < -r * 2 || cx + ox > N + r * 2 || cy + oy < -r * 2 || cy + oy > N + r * 2) continue;
    for (const [col, d] of [[light, 1.3], [dark, 0]]) {
      x.save(); x.translate(cx + ox + d, cy + oy + d); x.scale(turn, 1); x.rotate(a0); x.strokeStyle = x.fillStyle = col; x.lineCap = 'round';
      for (let a = 0; a < TAU * 1.9; a += 0.1) { const q = (t) => { const rr = r * (1 - t / (TAU * 2.1)) ** 1.1; return [Math.cos(t) * rr, Math.sin(t) * rr]; }; x.lineWidth = 0.8 + 2.6 * (1 - a / (TAU * 1.9)); x.beginPath(); x.moveTo(...q(a)); x.lineTo(...q(a + 0.11)); x.stroke(); }
      for (let k = 0; k < 7; k++) { const a = 0.15 + k * 0.72, L = r * (0.62 - k * 0.055); x.save(); x.rotate(a); x.translate(r * (1 - a / (TAU * 2.1)) ** 1.1, 0); x.rotate(-0.95); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.5, -L * 0.34, L, -L * 0.04); x.quadraticCurveTo(L * 0.55, L * 0.12, 0, 0); if (k % 2) x.fill(); else { x.lineWidth = 1.5; x.stroke(); x.beginPath(); x.moveTo(L * 0.15, -L * 0.03); x.lineTo(L * 0.8, -L * 0.06); x.stroke(); } x.restore(); }
      x.restore();
    }
  }
}
// scrolls packed on a brick grid, turning against each other, so there's no bare patch and no obvious repeat
function scrolls(x, N, seed, dark, light, r0 = 36) {
  const r = dice(seed), n = 5, s = N / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) scroll(x, N, (i + (j % 2) * 0.5 + 0.25) * s + (r() - 0.5) * 12, (j + 0.5) * s + (r() - 0.5) * 12, r0 * (0.8 + r() * 0.35), (i + j) % 2 ? 1 : -1, dark, light, r() * TAU);
}
export const plate = (kind) => once('plate ' + kind, () => {
  const N = 512, [c, x] = sheet(N), r = dice(kind.length * 7919 + 13);
  if (kind === 'dama') {
    // folded steel: many layers, pushed about, etched so every other one stands bright
    const a = field(3, 4, 5), b = field(8, 9, 8), d = field(21, 60, 60);
    return pixels(N, (u, v) => { const w = v * 15 + (a(u, v) - 0.5) * 9 + (b(u, v) - 0.5) * 3.2, t = Math.sin(w * TAU), k = 74 + 128 * Math.min(1, Math.max(0, 0.5 + t * 1.6)) + (d(u, v) - 0.5) * 20; return [k * 0.97, k, k * 1.05]; });
  }
  if (kind === 'royal') {
    x.fillStyle = '#0c0d12'; x.fillRect(0, 0, N, N);
    scrolls(x, N, 91, '#e2b04a', '#7a5414', 37);
    x.fillStyle = '#f4d680'; for (let i = 0; i < 90; i++) { x.beginPath(); x.arc(r() * N, r() * N, 1.7, 0, 7); x.fill(); }
    return c;
  }
  x.fillStyle = kind === 'gold' ? '#eec25a' : '#e4e7ea'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : kind === 'gold' ? '170,112,20' : '120,126,134'},${0.05 + r() * 0.08})`; x.fillRect(0, r() * N, N, 1); }
  if (kind === 'gold') { // stippled ground between the scrolls
    x.fillStyle = 'rgba(120,72,8,.4)'; for (let i = 0; i < 5200; i++) x.fillRect(r() * N, r() * N, 1.6, 1.6);
    scrolls(x, N, 47, '#6e4508', '#fff0b4', 38);
  } else { // brushed, with engraved bands between fine lines
    for (const y of [0, 256]) { x.fillStyle = 'rgba(70,78,88,.8)'; for (const d of [74, 80, 178, 184]) x.fillRect(0, y + d, N, 2); for (let i = 0; i < 6; i++) scroll(x, N, (i + 0.5) * (N / 6), y + 129, 34, i % 2 ? 1 : -1, '#4c545e', '#ffffff', i % 2 ? 0.5 : 0.5); }
  }
  return c;
});

// ---------- liveries: see-through where the finish shows ----------
// things on a brick grid with a little disorder: n across the square, each drawn at every wrap
function sprinkle(x, N, n, seed, draw) {
  const r = dice(seed), s = N / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const cx = (i + (j % 2) * 0.5 + 0.25) * s + (r() - 0.5) * s * 0.3, cy = (j + 0.5) * s + (r() - 0.5) * s * 0.3, k = 0.75 + r() * 0.5, a = (r() - 0.5) * 0.7, q = (i * 2 + j) % 3;
    for (const ox of [0, N, -N]) for (const oy of [0, N, -N]) { if (cx + ox < -s || cx + ox > N + s || cy + oy < -s || cy + oy > N + s) continue; x.save(); x.translate(cx + ox, cy + oy); x.rotate(a); x.scale(k, k); draw(q); x.restore(); }
  }
}
const path = (x, p, fill, line = '', w = 0) => { x.beginPath(); p.forEach((q, i) => (i ? (q.length === 2 ? x.lineTo(...q) : q.length === 4 ? x.quadraticCurveTo(...q) : x.bezierCurveTo(...q)) : x.moveTo(...q))); x.closePath(); if (line) { x.strokeStyle = line; x.lineWidth = w; x.lineJoin = 'round'; x.stroke(); } if (fill) { x.fillStyle = fill; x.fill(); } };
const LIV = {
  tiger(x, N) {
    const g = x.createLinearGradient(0, 0, 0, N); for (const [t, c] of [[0, '#f29a2e'], [0.3, '#e87a12'], [0.62, '#f6b04a'], [1, '#f29a2e']]) g.addColorStop(t, c); x.fillStyle = g; x.fillRect(0, 0, N, N);
    const r = dice(4243); // stripes running up and down, tapering to a point, some split
    for (let i = 0; i < 26; i++) { const cx = ((i + 0.5) / 26) * N * 1 + (r() - 0.5) * 8, y0 = r() * N, L = 120 + r() * 170, w = 6 + r() * 6, b = (r() - 0.5) * 44; for (const ox of [0, N, -N]) for (const oy of [0, N, -N]) { const X = cx + ox, Y = y0 + oy; path(x, [[X, Y], [X + b - w, Y + L * 0.45, X + b * 0.3, Y + L], [X + b + w, Y + L * 0.5, X, Y]], '#120d09'); if (i % 3 === 0) path(x, [[X + b * 0.5, Y + L * 0.3], [X + b + 22, Y + L * 0.3, X + b + 30, Y + L * 0.05], [X + b + 14, Y + L * 0.44, X + b * 0.5, Y + L * 0.48]], '#120d09'); } }
  },
  flames(x, N) {
    // three coats of tongues licking back along the barrel, red under orange under yellow
    for (const [k, col, L, w, dy] of [[0, '#c8160a', 250, 34, 0], [1, '#f2650c', 205, 25, 3], [2, '#ffc02a', 150, 15, 6], [3, '#fff2a0', 84, 7, 9]]) for (let row = 0; row < 6; row++) {
      const cy = (row + 0.5) * (N / 6), sh = (row % 2) * 128 + (row % 3) * 40;
      for (let i = -1; i < 4; i++) { const X = i * 256 + sh, l = L * (row % 2 ? 0.86 : 1), s = row % 2 ? 1 : -1; path(x, [[X, cy - w], [X - l * 0.35, cy - w * 0.9, X - l * 0.55, cy + s * w * 0.25], [X - l * 0.75, cy + s * w * 1.1, X - l, cy + s * w * 0.5], [X - l * 0.72, cy + s * w * 1.9 + dy * s * 0.2, X - l * 0.42, cy + w * 0.8 * s + w * 0.3], [X - l * 0.2, cy + w * 1.05, X, cy + w], [X + w * 0.95, cy, X, cy - w]], col); }
    }
  },
  skulls(x, N) { sprinkle(x, N, 6, 77, (q) => {
    if (q === 2) { x.scale(0.8, 0.8); x.rotate(0.7); for (const a of [0, Math.PI / 2]) { x.save(); x.rotate(a); x.fillStyle = '#d8d2c0'; x.fillRect(-20, -3, 40, 6); for (const e of [-1, 1]) for (const f of [-3.4, 3.4]) { x.beginPath(); x.arc(e * 21, f, 4.6, 0, 7); x.fill(); } x.restore(); } return; }
    path(x, [[-20, -4], [-20, -26, 0, -26], [20, -26, 20, -4], [20, 6, 12, 10], [11, 22], [-11, 22], [-12, 10], [-20, 6, -20, -4]], '#ece7d8', '#0d0d0f', 3);
    x.fillStyle = '#0d0d0f'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 8.4, -3, 5.6, 6.4, s * 0.25, 0, 7); x.fill(); } path(x, [[0, 4], [3, 10], [-3, 10]], '#0d0d0f'); for (const d of [-5.5, 0, 5.5]) x.fillRect(d - 0.9, 14, 1.8, 8);
  }); },
  race(x, N) {
    // a white coat with a navy band, a red one and a strip of checks along the gun
    x.fillStyle = '#eef0f1'; x.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 128) { x.fillStyle = '#12295e'; x.fillRect(0, y + 40, N, 28); x.fillStyle = '#d3182a'; x.fillRect(0, y + 74, N, 10); x.fillStyle = '#15171b'; for (let i = 0; i < 64; i++) x.fillRect(i * 8, y + 100 + (i % 2) * 8, 8, 8); }
  },
  hearts(x, N) { sprinkle(x, N, 8, 19, (q) => { const h = [[0, 18], [-26, -2, -15, -22, 0, -8], [15, -22, 26, -2, 0, 18]]; path(x, h, ['#ff3f86', '#ff9cc4', '#fff'][q], q === 2 ? '#ff3f86' : '#7d0f3c', 2.4); x.fillStyle = 'rgba(255,255,255,.75)'; if (q < 2) { x.beginPath(); x.ellipse(-7, -7, 3.4, 2, -0.7, 0, 7); x.fill(); } }); },
  bolt(x, N) {
    const r = dice(515); // forked lightning along the gun, a blue glow round a white core
    for (let i = 0; i < 9; i++) { let X = r() * N, Y = ((i + 0.5) / 9) * N; const p = [[X, Y]]; for (let k = 0; k < 9; k++) { X += 26 + r() * 22; Y += (k % 2 ? 1 : -1) * (10 + r() * 20); p.push([X, Y]); } const f = p[4], fork = [f, [f[0] + 26, f[1] + 26], [f[0] + 48, f[1] + 20], [f[0] + 78, f[1] + 44]];
      for (const [w, c] of [[13, 'rgba(30,110,255,.35)'], [7, 'rgba(80,190,255,.8)'], [2.6, '#fff']]) for (const ox of [0, -N]) for (const oy of [0, N, -N]) for (const q of [p, fork]) { x.strokeStyle = c; x.lineWidth = q === p ? w : w * 0.6; x.lineJoin = 'miter'; x.beginPath(); q.forEach((s, j) => (j ? x.lineTo(s[0] + ox, s[1] + oy) : x.moveTo(s[0] + ox, s[1] + oy))); x.stroke(); } }
  },
  stars(x, N) { sprinkle(x, N, 8, 63, (q) => { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, R = k % 2 ? 8 : 20; p.push([Math.cos(a) * R, Math.sin(a) * R]); } path(x, p, ['#ffffff', '#ffcb3a', '#e8303c'][q], '#101318', 2); }); },
};
export const livery = (kind) => once('livery ' + kind, () => { const [c, x] = sheet(512); LIV[kind](x, 512); return c; });
