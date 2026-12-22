// The nine holes of Li'l Mississippi Golf, as numbers only (rolling.js golfStep plays them, minigolf.js builds them, a node
// script can play them too). Each hole's own frame: x along the hole (the tee near x -5, the cup near +5), z across it.
// at = [x, z, ry]: where its middle stands on the map; par; aim = where the camera looks from the tee (and `turn`, the
// spot to look at next once past it).
import { rails } from './rolling.js';

const flat = () => 0, clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const W = -808.9, E = -792.1, ROW = [-4165, -4156.5, -4148, -4139.5, -4131], P = Math.PI;
// the lock's gates: how far open each is (0..1): one opens as the other shuts
export const gate = (t, i) => { const k = ((t + i * 3.4) % 6.8) / 6.8; return ease(k < 0.5 ? (k - 0.06) * 9 : (0.56 - k) * 12); };
export const pend = (t) => Math.sin(t * 2.1) * 0.42;
export const WHEEL = { x: 2.15, r: 0.52, w: 1.5, n: 6 };
export const wheelA = (t) => t * WHEEL.w;
export const bale = (t) => [0.3, 2 + Math.sin(t * 1.25) * 0.52, Math.cos(t * 1.25) * 0.52 * 1.25];
const H = [
  { n: 'Corn Row', par: 2, at: [E, ROW[1], P], rects: [[-5.5, -0.8, 5.5, 0.8]], h: flat, posts: [[-1.4, 0.34, 0.13], [0.9, -0.34, 0.13], [3.0, 0.38, 0.13]], cup: [4.7, 0.1], tee: [-5, 0] },
  { n: 'Grain Silo', par: 2, at: [E, ROW[0], 0], rects: [[-5.5, -0.8, 5.5, 0.8]], h: flat, walls: [[0.4, -0.8, 0.7, -0.17], [0.4, 0.8, 0.7, 0.17], [0.7, -0.17, 2.3, -0.17], [0.7, 0.17, 2.3, 0.17], [2.3, -0.17, 2.3, -0.8], [2.3, 0.17, 2.3, 0.8]], cup: [4.6, -0.35], tee: [-5, 0] },
  { n: 'The I-74 Arch', par: 3, at: [W, ROW[0], P], rects: [[-5.5, -0.8, -2.6, 0.8], [-2.6, -0.42, 2.6, 0.42], [2.6, -1.1, 5.5, 1.1]], h: (x) => 0.5 * ease((x + 2.5) / 1.4) * ease((2.5 - x) / 1.4), cup: [4.7, 0.6], tee: [-5, 0] },
  { n: 'Clock Tower', par: 3, at: [W, ROW[1], 0], rects: [[-5.5, -0.9, 5.5, 0.9]], h: flat, walls: [[0.6, -0.9, 0.6, -0.3], [0.6, 0.9, 0.6, 0.3], [0.6, -0.3, 1.8, -0.3], [0.6, 0.3, 1.8, 0.3], [1.8, -0.3, 1.8, -0.9], [1.8, 0.3, 1.8, 0.9]], posts: [[3.5, 0, 0.14]], moving: (t) => ({ posts: [[1.2, pend(t), 0.13, 0, Math.cos(t * 2.1) * 0.88]] }), cup: [4.8, 0], tee: [-5, 0] },
  { n: 'The Paddlewheeler', par: 3, at: [W, ROW[2], P], rects: [[-5.5, -1.35, 5.5, 1.35]], h: flat, walls: [[-2.6, 0, -1.6, -0.55], [-2.6, 0, -1.6, 0.55], [-1.6, -0.55, 1.5, -0.55], [-1.6, 0.55, 1.5, 0.55], [1.5, -0.55, 1.5, 0.55]], moving: (t) => { const s = []; for (let i = 0; i < WHEEL.n; i++) { const a = wheelA(t) + (i / WHEEL.n) * P * 2, c = Math.cos(a); if (c < -0.86) { const u = WHEEL.x - Math.sin(a) * WHEEL.r; s.push([u, -1.35, u, 1.35, WHEEL.r * WHEEL.w * -c, 0]); } } return { segs: s }; }, cup: [4.6, -0.7], tee: [-5, 0.9] },
  { n: 'Lock & Dam 15', par: 3, at: [W, ROW[3], 0], rects: [[-5.5, -0.8, -1.4, 0.8], [-1.4, -0.45, 2.2, 0.45], [2.2, -0.9, 5.5, 0.9]], h: (x) => 0.3 * (1 - ease((x - 2.3) / 1.3)), moving: (t) => { const s = []; for (const [i, x] of [[0, -1.2], [1, 1.9]]) { const o = gate(t, i), a = o * 1.45, l = 0.47; for (const q of [-1, 1]) s.push([x, q * 0.45, x + Math.sin(a) * l, q * (0.45 - Math.cos(a) * l), 0, 0]); } return { segs: s }; }, cup: [4.7, -0.3], tee: [-5, 0] },
  { n: 'Big Green', par: 3, at: [W, ROW[4], P], rects: [[-5.5, 1.2, 5.5, 2.8], [3.9, -2.6, 5.5, 1.2]], h: flat, walls: [[4.3, 2.8, 5.5, 1.6]], moving: (t) => { const [x, z, v] = bale(t); return { posts: [[x, z, 0.24, 0, v]] }; }, cup: [4.7, -2.0], tee: [-5, 2], aim: [4.6, 2], turn: [4.7, -2] },
  { n: 'Bluff Drop', par: 3, at: [E, ROW[4], 0], rects: [[-5.5, -0.75, -1.2, 0.75], [-1.2, -0.5, 1.4, 0.5], [1.4, -1.5, 5.5, 1.5]], h: (x) => 0.85 * (1 - ease((x + 1.2) / 2.5)), posts: [[2.5, 0.1, 0.24], [3.5, -0.75, 0.2]], cup: [4.7, 0.9], tee: [-5, 0] },
  { n: 'The Big Catfish', par: 2, at: [E, ROW[3], P], rects: [[-5.5, -0.8, 2.9, 0.8], [2.9, -0.62, 5.5, 0.62]], h: (x, z) => 0.34 * ease((x + 0.8) / 2.4) - (x > 2.6 ? 0.12 * ease(1 - Math.hypot(x - 4.3, z) / 1.1) : 0), walls: [[2.9, -0.8, 3.2, -0.62], [2.9, 0.8, 3.2, 0.62]], cup: [4.3, 0], tee: [-5, 0] },
];
for (const h of H) { h.E = rails(h.rects); h.aim ||= h.cup; }
export const HOLES = H, PAR = H.reduce((n, h) => n + h.par, 0);
