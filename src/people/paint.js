// The people atlas: every face, outfit, shoe, hair and hat texture painted once at startup into one
// 2048x2048 texture (8x8 cells of 256 px), so a whole crowd shares one texture.
// RGB holds the painted detail; alpha says how each pixel is coloured in the shader:
//   255 = the region's main colour (tint A)   204 = its second colour (tint B)
//   153 = the person's skin tone              102 = no tint (the painted colour as is)
// Body UVs: u = region + local u, v = local v (see assets/src/people.py).
import * as THREE from 'three';

// 8 x 12 cells: the first 64 are the original layout, the rest hold the newer faces, tops, bottoms and hats
export const ROWS = 12;
export const CELL = {
// (tops from 30 on go in the free cells 85-95)
  face: (f, scared) => (f < 10 ? (scared ? 10 : 0) + f : f === 14 ? 29 + (scared ? 1 : 0) : 64 + (f - 10) * 2 + (scared ? 1 : 0)), ski: 20, tim: 21, mascotFace: 22, skin: 23, hair: 24, hat: 25, hatPolice: 26, // (face 14 = Tim Arnett, story mode: cells 29-30)
  fixed: 27, tattoo: 28, shoeBoot: 31, top: (i) => (i < 20 ? 32 + i : i < 30 ? 72 + i - 20 : 85 + i - 30), bottom: (i) => (i < 10 ? 52 + i : 82 + i - 10), shoe: (i) => (i === 2 ? 31 : 62 + i),
  trucker: 84,
  // tattoo designs (L[17]): 1 = the arm sleeves (cell 28, what old clients show for any design), 2-9 in the free cells 86-93
  tat: (i) => (i >= 2 && i <= 9 ? 86 + (i - 2) : 28),
};
// the tattoo designs by L[17] (the shop's names; 0 = none). They show where the outfit leaves skin bare (rig.js).
export const TATTOOS = ['None', 'Arm sleeves', 'Anchors', 'Chest eagle', 'Roses', 'Tribal bands', 'QC across the back', 'Swallows', 'Corn vine', 'Skulls'];
const S = 256, N = 8, SIZE = S * N, SIZEY = S * ROWS;
const A = 255, B = 204, K = 153, F = 102;

let g, m; // colour + mask contexts
let ox = 0, oy = 0; // current cell origin
const rnd = mulberry(1234);
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gray = (v) => `rgb(${v},${v},${v})`;
// each cell keeps a PAD border (filled by stretching its edge pixels) so mipmaps don't bleed in the neighbouring cell
export const PAD = 0.06;
const X = (u) => ox + (PAD + u * (1 - 2 * PAD)) * S, Y = (v) => oy + (PAD + (1 - v) * (1 - 2 * PAD)) * S;
// (drawn from a snapshot: a canvas drawing onto itself copies the whole 2048 x 3072 atlas on every call, which was
// ~400 copies and several seconds of a frozen page during the boot intro; the side pass goes first, then a fresh
// snapshot for the top / bottom pass, so the corners come out exactly as before)
function bleed(c, cols, rows) {
  const p = Math.round(PAD * S), q = S - 2 * p, snap = document.createElement('canvas'), sc = snap.getContext('2d');
  snap.width = c.canvas.width; snap.height = c.canvas.height;
  const take = () => { sc.clearRect(0, 0, snap.width, snap.height); sc.drawImage(c.canvas, 0, 0); };
  take();
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * S, y = r * S;
    c.drawImage(snap, x + p, y, 1, S, x, y, p, S); c.drawImage(snap, x + p + q - 1, y, 1, S, x + p + q, y, p, S);
  }
  take();
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * S, y = r * S;
    c.drawImage(snap, x, y + p, S, 1, x, y, S, p); c.drawImage(snap, x, y + p + q - 1, S, 1, x, y + p + q, S, p);
  }
  snap.width = snap.height = 0;
}
function cell(i) { ox = (i % N) * S; oy = Math.floor(i / N) * S; }
// paint a shape into both canvases: col = css colour (or grey level 0-255), lvl = mask level
function paint(lvl, col, fn) {
  g.fillStyle = typeof col === 'number' ? gray(col) : col; m.fillStyle = gray(lvl);
  g.strokeStyle = g.fillStyle; m.strokeStyle = m.fillStyle;
  fn(g); fn(m);
}
// (snapped to whole pixels: anti-aliased edges between two fills would blend mask levels into a different tint)
const rect = (lvl, col, u0, v0, u1, v1) => paint(lvl, col, (c) => { const x0 = Math.round(X(u0)), y0 = Math.round(Y(v1)); c.fillRect(x0, y0, Math.round(X(u1)) - x0, Math.round(Y(v0)) - y0); });
const ell = (lvl, col, u, v, ru, rv, rot = 0) => paint(lvl, col, (c) => { c.beginPath(); c.ellipse(X(u), Y(v), ru * S, rv * S, rot, 0, 7); c.fill(); });
const line = (lvl, col, pts, w) => paint(lvl, col, (c) => { c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.stroke(); });
const poly = (lvl, col, pts) => paint(lvl, col, (c) => { c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.closePath(); c.fill(); });
// colour-only touches (shading, folds, noise) that keep the mask as is
function shade(fn, alpha = 1, op = 'source-over') { g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = op; fn(g); g.restore(); }
const darken = (u0, v0, u1, v1, a) => shade((c) => { c.fillStyle = '#000'; c.fillRect(X(u0), Y(v1), X(u1) - X(u0), Y(v0) - Y(v1)); }, a);
function grad(u0, v0, u1, v1, stops, a = 1) { shade((c) => { const gr = c.createLinearGradient(X(u0), Y(v0), X(u1), Y(v1)); for (const [o, col] of stops) gr.addColorStop(o, col); c.fillStyle = gr; c.fillRect(ox, oy, S, S); }, a); }
function radial(u, v, r, col, a = 1) { shade((c) => { const gr = c.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), r * S); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(ox, oy, S, S); }, a); }
let noiseCanvas;
function noise(a = 0.12, scale = 1) {
  shade((c) => { c.drawImage(noiseCanvas, 0, 0, 256 / scale, 256 / scale, ox, oy, S, S); }, a, 'overlay');
}
function makeNoise() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = 90 + rnd() * 76; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}
// soft fabric folds: a few darker bands
function folds(u0, u1, v0, v1, n = 5, a = 0.12, diag = 0.3) {
  shade((c) => {
    for (let k = 0; k < n; k++) {
      const u = u0 + (u1 - u0) * rnd(), v = v0 + (v1 - v0) * rnd(), len = 0.06 + rnd() * 0.12;
      const gr = c.createLinearGradient(X(u - 0.02), 0, X(u + 0.02), 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.strokeStyle = gr; c.lineWidth = 3 + rnd() * 5; c.beginPath(); c.moveTo(X(u), Y(v)); c.lineTo(X(u + (rnd() - 0.5) * diag * len), Y(v - len)); c.stroke();
    }
  }, a);
}
const stitch = (pts) => shade((c) => { c.setLineDash([3, 3]); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.2; c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.stroke(); });

// ---------------- faces ----------------
const FACE = [ // eye spacing, eye size, brow thick, nose width, lip width, lip full, age, stubble, iris
  { es: 0.105, ez: 1.0, bt: 1.2, nw: 1.0, lw: 1.0, lf: 0.8, age: 0, stub: 0.6, iris: '#4b2e1e' },
  { es: 0.11, ez: 0.9, bt: 1.5, nw: 1.2, lw: 1.1, lf: 1.0, age: 0.2, stub: 0, iris: '#2d1d14' },
  { es: 0.1, ez: 1.05, bt: 1.0, nw: 0.9, lw: 0.9, lf: 0.7, age: 0, stub: 0, iris: '#46596a' },
  { es: 0.112, ez: 0.95, bt: 1.3, nw: 1.25, lw: 1.15, lf: 1.2, age: 0.4, stub: 0.9, iris: '#2a1a10' },
  { es: 0.104, ez: 0.85, bt: 1.4, nw: 1.05, lw: 1.0, lf: 0.8, age: 1, stub: 0.3, iris: '#4a5232' },
  { es: 0.108, ez: 1.0, bt: 1.1, nw: 1.0, lw: 1.05, lf: 0.9, age: 0.6, stub: 0, iris: '#3b2a1d' },
  { es: 0.106, ez: 1.12, bt: 0.75, nw: 0.85, lw: 0.95, lf: 1.1, age: 0, stub: 0, iris: '#4a3020', fem: 1 },
  { es: 0.11, ez: 1.08, bt: 0.8, nw: 0.95, lw: 1.05, lf: 1.3, age: 0, stub: 0, iris: '#2b1b12', fem: 1 },
  { es: 0.104, ez: 1.15, bt: 0.7, nw: 0.85, lw: 0.9, lf: 1.0, age: 0.1, stub: 0, iris: '#4a5d6e', fem: 1 },
  { es: 0.108, ez: 1.0, bt: 0.85, nw: 0.95, lw: 1.0, lf: 0.9, age: 0.8, stub: 0, iris: '#5a4a35', fem: 1 },
  // 10 teen boy (smooth, no stubble, a few freckles), 11 teen girl, 12 older man (lined, heavy brows), 13 woman with freckles
  { es: 0.11, ez: 1.08, bt: 0.95, nw: 0.92, lw: 0.95, lf: 0.85, age: 0, stub: 0, iris: '#46596a', teen: 1, freck: 0.5 },
  { es: 0.11, ez: 1.14, bt: 0.7, nw: 0.85, lw: 0.92, lf: 1.05, age: 0, stub: 0, iris: '#4b3524', fem: 1, teen: 1 },
  { es: 0.112, ez: 0.88, bt: 1.6, nw: 1.15, lw: 1.05, lf: 0.75, age: 1.2, stub: 0.4, iris: '#4f5a63' },
  { es: 0.112, ez: 1.05, bt: 0.8, nw: 0.9, lw: 1.0, lf: 1.1, age: 0.15, stub: 0, iris: '#4d5a38', fem: 1, freck: 1 },
  // 14 Tim Arnett (story mode only, from Dain's photo 2026-12-14): mid-40s, thick dark brows, warm brown eyes that crinkle
  // when he smiles, a big friendly smile, a straight nose, light stubble, a few forehead lines
  { es: 0.109, ez: 1.0, bt: 1.45, nw: 1.08, lw: 1.25, lf: 0.78, age: 0.42, stub: 0.12, iris: '#3a2617', tim: 1 },
];
for (const f of FACE) f.es = 0.112 + (f.es - 0.106) * 0.4; // eyes sit in the sculpted sockets (people.py)
// face cell coordinates (u around the head, 0.5 = front; v up). Key heights:
const EYE = 0.54, BROW = 0.6, NOSE = 0.45, MOUTH = 0.37, CHIN = 0.27;
// Each face has its own fixed expression, so a crowd reads as different people (bold PS2-era caricatures)
const EXPR = ['smirk', 'scowl', 'grin', 'frown', 'tired', 'raise', 'smile', 'pout', 'smile', 'stern', 'grin', 'smile', 'scowl', 'smirk', 'grin'];
const LIPSTICK = ['#a8384c', '#8e2b3a', '#b4524c', '#94404a', '#7f3540', '#a8384c', '#b05a5a', '#9a3c50'];
const SH = (a) => `rgba(80,36,26,${a})`; // painted shadow (multiplied by the skin tone in the shader)
const HI = (a) => `rgba(255,248,240,${a})`;
const soft = (pts, col, w) => shade((c) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.stroke(); });
const curve = (c, p0, p1, p2) => { c.moveTo(X(p0[0]), Y(p0[1])); c.quadraticCurveTo(X(p1[0]), Y(p1[1]), X(p2[0]), Y(p2[1])); };
function faceBase(f, ex) {
  rect(K, 238, 0, 0, 1, 1);
  noise(0.06, 1.5);
  const k = f.fem ? 0.7 : 1;
  // the big planes: the front of the face lit, falling off into the sides of the head
  shade((c) => { const gr = c.createLinearGradient(X(0), 0, X(1), 0); for (const [o, a] of [[0, 0.3], [0.18, 0.26], [0.28, 0.1], [0.36, 0], [0.64, 0], [0.72, 0.1], [0.82, 0.26], [1, 0.3]]) gr.addColorStop(o, SH(a * k)); c.fillStyle = gr; c.fillRect(ox, oy, S, S); });
  radial(0.5, 0.72, 0.22, HI(0.24)); // forehead
  for (const s of [-1, 1]) radial(0.5 + s * 0.17, 0.47, 0.07, HI(0.2)); // cheekbones
  for (const s of [-1, 1]) radial(0.5 + s * 0.112, 0.548, 0.095, SH(0.55 * k)); // eye sockets
  shade((c) => { c.fillStyle = SH(0.3 * k); c.beginPath(); c.ellipse(X(0.5), Y(0.585), 0.2 * S, 0.02 * S, 0, 0, 7); c.fill(); }); // under the brow ridge
  for (const s of [-1, 1]) radial(0.5 + s * 0.21, 0.6, 0.08, SH(0.3 * k)); // temples
  for (const s of [-1, 1]) radial(0.5 + s * 0.19, 0.385, 0.07, SH(0.34 * k)); // under the cheekbones
  for (const s of [-1, 1]) radial(0.5 + s * 0.23, 0.29, 0.1, SH(0.38 * k)); // jaw corners
  grad(0.5, 0.17, 0.5, 0.3, [[0, SH(0.55 * k)], [1, 'rgba(0,0,0,0)']]); // under the jaw and chin
  radial(0.5, 0.3, 0.045, HI(0.22)); // chin
  radial(0.5, 0.31, 0.03, SH(0.0)); // (keeps the chin highlight round)
  // nasolabial folds: deeper with a smile and with age
  const nl = (ex === 'smile' || ex === 'grin' ? 0.5 : 0.28) + 0.2 * (f.age || 0) - (f.teen ? 0.15 : 0);
  for (const s of [-1, 1]) {
    const up = ex === 'smile' || ex === 'grin' || (ex === 'smirk' && s > 0) ? 0.012 : 0;
    soft([[0.5 + s * 0.05, 0.445], [0.5 + s * 0.082, 0.4], [0.5 + s * 0.092, 0.352 + up]], SH(nl * k), 3);
    soft([[0.5 + s * 0.058, 0.445], [0.5 + s * 0.09, 0.4]], HI(0.12), 2);
  }
}
function almond(c, cu, v, w, h, s, tilt) { // an eye opening: inner corner low, outer corner a touch higher
  c.beginPath(); c.moveTo(X(cu - s * w), Y(v - 0.003));
  c.bezierCurveTo(X(cu - s * w * 0.55), Y(v + h * 1.45), X(cu + s * w * 0.45), Y(v + h * 1.5), X(cu + s * w), Y(v + tilt));
  c.bezierCurveTo(X(cu + s * w * 0.5), Y(v - h * 1.15), X(cu - s * w * 0.5), Y(v - h * 1.1), X(cu - s * w), Y(v - 0.003));
  c.closePath();
}
function upperLid(c, cu, v, w, h, s, tilt) { c.beginPath(); c.moveTo(X(cu - s * w * 1.04), Y(v - 0.004)); c.bezierCurveTo(X(cu - s * w * 0.55), Y(v + h * 1.45), X(cu + s * w * 0.45), Y(v + h * 1.5), X(cu + s * w * 1.06), Y(v + tilt - 0.002)); }
function eye(cu, v, f, scared, s, ex) {
  const w = 0.062 * f.ez * (scared ? 1.06 : 1);
  const h = 0.024 * f.ez * (scared ? 1.5 : ex === 'tired' ? 0.72 : ex === 'scowl' ? 0.78 : ex === 'smirk' ? 0.88 : 1);
  const tilt = f.fem ? 0.007 : 0.003, look = ex === 'smirk' ? 0.007 : 0; // the smirk glances sideways
  if (f.fem) radial(cu + s * 0.006, v + 0.02, 0.05, 'rgba(95,50,80,0.35)'); // eyeshadow
  paint(F, '#f1ece3', (c) => { almond(c, cu, v, w, h, s, tilt); c.fill(); }); // the white
  g.save(); almond(g, cu, v, w, h, s, tilt); g.clip();
  const iu = cu + look, iv = v - h * 0.05, r = h * 1.3;
  g.fillStyle = f.iris; g.beginPath(); g.arc(X(iu), Y(iv), r * S, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2; g.stroke(); // limbal ring
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(X(iu), Y(iv - r * 0.35), r * 0.55 * S, 0, 7); g.fill();
  g.fillStyle = '#080605'; g.beginPath(); g.arc(X(iu), Y(iv), r * 0.45 * S, 0, 7); g.fill();
  const lg = g.createLinearGradient(0, Y(v + h * 1.5), 0, Y(v)); lg.addColorStop(0, 'rgba(50,25,20,0.6)'); lg.addColorStop(1, 'rgba(50,25,20,0)');
  g.fillStyle = lg; g.fillRect(ox, oy, S, S); // the upper lid's shadow on the eyeball
  g.restore();
  g.save(); g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(X(iu - 0.006), Y(iv + r * 0.35), r * 0.28 * S, 0, 7); g.fill(); g.restore(); // catch light
  // upper lid: a heavy dark line (lashes and a wing on women), the crease above it; lower lid and its light rim
  paint(F, f.fem ? '#0e0807' : '#1e130e', (c) => { c.lineWidth = f.fem ? 8 : 6.5; c.lineCap = 'round'; upperLid(c, cu, v, w, h, s, tilt); c.stroke(); });
  if (f.fem) paint(F, '#0e0807', (c) => { c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(cu + s * w * 0.95), Y(v + tilt)); c.lineTo(X(cu + s * (w + 0.018)), Y(v + tilt + 0.014)); c.stroke(); });
  shade((c) => { c.lineWidth = 2.2; c.strokeStyle = SH(0.6); c.beginPath(); curve(c, [cu - s * w * 0.8, v + h * 1.9], [cu, v + h * 3.0], [cu + s * w * 0.95, v + h * 1.7 + tilt]); c.stroke(); }); // crease
  shade((c) => { c.lineWidth = 1.8; c.strokeStyle = 'rgba(70,30,25,0.55)'; c.beginPath(); curve(c, [cu - s * w * 0.85, v - h * 0.35], [cu, v - h * 1.45], [cu + s * w * 0.95, v - h * 0.2 + tilt]); c.stroke(); });
  shade((c) => { c.lineWidth = 2; c.strokeStyle = HI(0.3); c.beginPath(); curve(c, [cu - s * w * 0.7, v - h * 0.95], [cu, v - h * 2.1], [cu + s * w * 0.8, v - h * 0.8 + tilt]); c.stroke(); });
  if (ex === 'tired' || (f.age || 0) > 0.5) { // bags under the eyes
    shade((c) => { c.lineWidth = 2.2; c.strokeStyle = SH(0.45); c.beginPath(); curve(c, [cu - s * w * 0.6, v - h * 2.2], [cu + s * w * 0.1, v - h * 3.6], [cu + s * w * 0.9, v - h * 2.0]); c.stroke(); });
    radial(cu, v - h * 2.6, 0.03, SH(0.22));
  }
  radial(cu - s * w * 0.95, v, 0.008, SH(0.4)); // tear duct corner
}
function brow(cu, v, f, scared, s, ex) { // a bold tapered brow: full at the inner end, thinning to a point at the outer end
  const t = (f.fem ? 0.016 : 0.027) * Math.min(1.4, f.bt), w = 0.076;
  let inner = 0, outer = 0.002, lift = 0;
  if (scared || ex === 'frown' || ex === 'tired') { inner = scared ? 0.028 : 0.014; outer = -0.006; }
  if (ex === 'scowl') { inner = -0.026; outer = 0.012; }
  if (ex === 'stern') { inner = -0.012; outer = 0.006; }
  if (ex === 'raise' && s > 0) { lift = 0.026; outer = -0.004; }
  if (ex === 'smirk' && s < 0) { inner = -0.01; }
  const at = (k) => [cu - s * w + s * 2 * w * k, v + lift + inner + (outer - inner) * k + 0.02 * Math.sin(k * Math.PI * 0.9) * (f.fem ? 1.3 : 0.9) * (ex === 'raise' && s > 0 ? 1.6 : 1)];
  const top = [], bot = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8, [u, vv] = at(k), hh = t * (1 - 0.72 * k ** 1.3); top.push([u, vv + hh * 0.55]); bot.push([u, vv - hh * 0.45]); }
  shade((c) => { c.fillStyle = HI(0.2); c.beginPath(); [...top].forEach(([u, vv], i) => (i ? c.lineTo(X(u), Y(vv + 0.012)) : c.moveTo(X(u), Y(vv + 0.012)))); c.lineTo(X(top[8][0]), Y(top[8][1])); c.lineTo(X(top[0][0]), Y(top[0][1])); c.fill(); }); // lit skin above
  poly(B, f.fem ? 70 : 44, [...top, ...bot.reverse()]);
  shade((c) => { c.lineWidth = 1.2; for (let i = 0; i < 10; i++) { const [u, vv] = at(i / 10 + 0.03); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.moveTo(X(u), Y(vv - t * 0.4)); c.lineTo(X(u + s * 0.014), Y(vv + t * 0.45)); c.stroke(); } }); // hairs
}
function nose(f) {
  const nw = 0.036 * f.nw;
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) radial(0.5 + s * (0.026 + k * 0.002), 0.575 - k * 0.028, 0.022, SH(0.22)); // the sides of the bridge
  soft([[0.5, 0.58], [0.5, 0.465]], HI(0.32), 3.5); // the ridge
  radial(0.5, 0.452, 0.022, HI(0.4)); // the tip
  radial(0.5, 0.44, 0.04, 'rgba(190,80,70,0.12)');
  for (const s of [-1, 1]) {
    shade((c) => { c.lineWidth = 2.2; c.strokeStyle = SH(0.6); c.beginPath(); curve(c, [0.5 + s * nw * 0.55, 0.462], [0.5 + s * nw * 1.15, 0.452], [0.5 + s * nw * 0.85, 0.425]); c.stroke(); }); // nose wings
    ell(K, 60, 0.5 + s * nw * 0.44, 0.427, 0.014, 0.007, -s * 0.3); // nostrils
  }
  shade((c) => { c.fillStyle = SH(0.6); c.beginPath(); c.ellipse(X(0.5), Y(0.42), 0.036 * S, 0.009 * S, 0, 0, 7); c.fill(); }); // under the nose
  for (const s of [-1, 1]) soft([[0.5 + s * 0.011, 0.415], [0.5 + s * 0.014, 0.392]], SH(0.25), 2); // philtrum
}
function mouth(f, i, scared, ex) {
  const lw = 0.07 * f.lw * (ex === 'scowl' || ex === 'stern' ? 0.9 : ex === 'grin' ? 1.08 : 1), lf = f.lf * (ex === 'pout' ? 1.25 : 1) * (f.fem ? 1.1 : 1);
  const M = MOUTH;
  if (scared) {
    paint(F, '#3a1414', (c) => { c.beginPath(); c.ellipse(X(0.5), Y(M - 0.006), lw * 0.7 * S, 0.03 * S, 0, 0, 7); c.fill(); });
    rect(F, '#efeae0', 0.5 - lw * 0.45, M + 0.012, 0.5 + lw * 0.45, M + 0.02);
    paint(K, f.fem ? 175 : 185, (c) => { c.lineWidth = 3.5; c.beginPath(); c.ellipse(X(0.5), Y(M - 0.006), lw * 0.74 * S, 0.034 * S, 0, 0, 7); c.stroke(); });
    return;
  }
  const dy = { smile: [0.012, 0.012], grin: [0.016, 0.016], smirk: [0, 0.016], frown: [-0.013, -0.013], scowl: [-0.006, -0.006], stern: [-0.004, -0.004], tired: [-0.006, -0.006], raise: [0.004, 0], pout: [-0.002, -0.002] }[ex] || [0, 0];
  const L = [0.5 - lw, M + dy[0]], R = [0.5 + lw, M + dy[1]], mid = M - (dy[0] + dy[1]) * 0.25 - 0.002;
  const lipA = f.fem ? LIPSTICK[i % LIPSTICK.length] : 'rgb(150,84,78)', lipB = f.fem ? LIPSTICK[i % LIPSTICK.length] : 'rgb(186,112,102)';
  const lvl = f.fem ? F : K;
  const upper = [L, [0.5 - lw * 0.62, M + 0.011 * lf + dy[0] * 0.5], [0.5 - lw * 0.28, M + 0.018 * lf], [0.5, M + 0.013 * lf], [0.5 + lw * 0.28, M + 0.018 * lf], [0.5 + lw * 0.62, M + 0.011 * lf + dy[1] * 0.5], R, [0.5 + lw * 0.5, mid + 0.001], [0.5, mid], [0.5 - lw * 0.5, mid + 0.001]];
  const lower = [L, [0.5 - lw * 0.5, mid], [0.5, mid - 0.001], [0.5 + lw * 0.5, mid], R, [0.5 + lw * 0.55, M - 0.017 * lf + dy[1] * 0.3], [0.5, M - 0.024 * lf], [0.5 - lw * 0.55, M - 0.017 * lf + dy[0] * 0.3]];
  shade((c) => { c.fillStyle = SH(0.45); c.beginPath(); c.ellipse(X(0.5), Y(M - 0.035 * lf), 0.04 * S, 0.01 * S, 0, 0, 7); c.fill(); }); // under the lower lip
  poly(lvl, lipB, lower);
  if (ex === 'grin') { // an open grin: dark mouth and a row of teeth
    poly(F, '#3a1514', [L, [0.5 - lw * 0.5, mid + 0.006], [0.5, mid + 0.006], [0.5 + lw * 0.5, mid + 0.006], R, [0.5 + lw * 0.5, mid - 0.016], [0.5, mid - 0.02], [0.5 - lw * 0.5, mid - 0.016]]);
    poly(F, '#efe9dc', [[0.5 - lw * 0.78, mid + 0.004 + dy[0] * 0.5], [0.5, mid + 0.007], [0.5 + lw * 0.78, mid + 0.004 + dy[1] * 0.5], [0.5 + lw * 0.6, mid - 0.009], [0.5, mid - 0.011], [0.5 - lw * 0.6, mid - 0.009]]);
    shade((c) => { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; for (const du of [-0.5, -0.28, -0.1, 0.1, 0.28, 0.5]) { c.beginPath(); c.moveTo(X(0.5 + du * lw), Y(mid + 0.006)); c.lineTo(X(0.5 + du * lw), Y(mid - 0.009)); c.stroke(); } });
  }
  poly(lvl, lipA, upper);
  shade((c) => { c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); upper.forEach(([u, v], k) => (k ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.fill(); }); // the upper lip in shadow
  radial(0.5, M - 0.012 * lf, 0.022, HI(f.fem ? 0.45 : 0.3)); // lower lip highlight
  paint(F, f.fem ? '#3e1219' : '#3a1a18', (c) => { c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(L[0]), Y(L[1])); c.quadraticCurveTo(X(0.5 - lw * 0.4), Y(mid + 0.001), X(0.5), Y(mid)); c.quadraticCurveTo(X(0.5 + lw * 0.4), Y(mid + 0.001), X(R[0]), Y(R[1])); c.stroke(); });
  for (const [P, s] of [[L, -1], [R, 1]]) { // mouth corners: a dimple when they turn up, a crease when they turn down
    const d = s < 0 ? dy[0] : dy[1];
    radial(P[0], P[1], 0.01, SH(0.5));
    if (d > 0.008) soft([[P[0] + s * 0.004, P[1] + 0.006], [P[0] + s * 0.012, P[1] - 0.004]], SH(0.45), 2.2);
    if (d < -0.008 || ex === 'frown') soft([[P[0], P[1] - 0.002], [P[0] + s * 0.006, P[1] - 0.022]], SH(0.4), 2);
  }
}
function paintFace(i, scared) {
  const f = FACE[i], ex = EXPR[i] || 'smile';
  faceBase(f, ex);
  if (f.stub) { // stubble: a blue-grey shadow over the jaw and upper lip with a coarse grain
    shade((c) => { c.fillStyle = `rgba(40,42,58,${0.1 * f.stub})`; for (const k of [1, 0.94, 0.88]) { c.beginPath(); c.ellipse(X(0.5), Y(0.3), 0.23 * S * k, 0.12 * S * k, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(X(0.5), Y(0.4), 0.075 * S * k, 0.022 * S * k, 0, 0, 7); c.fill(); } }); // (stepped: a soft edge)
    shade((c) => { c.fillStyle = 'rgba(20,20,30,0.2)'; for (let k = 0; k < 2200 * f.stub; k++) { const u = 0.5 + (rnd() - 0.5) * 0.46, v = 0.18 + rnd() * 0.24, dx = (u - 0.5) / 0.23, dv = (v - 0.3) / 0.12; if (v < 0.39 && dx * dx + dv * dv > 1.2) continue; if (v >= 0.39 && Math.abs(u - 0.5) > 0.075) continue; c.fillRect(X(u), Y(v), 1.2, 1.2); } });
  }
  if (f.age) {
    for (let k = 0; k < 3; k++) soft([[0.41, 0.7 + k * 0.026], [0.5, 0.708 + k * 0.026], [0.59, 0.7 + k * 0.026]], SH(0.25 + 0.2 * f.age), 1.6);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) soft([[0.5 + s * 0.17, 0.545 + (k - 1) * 0.012], [0.5 + s * 0.2, 0.55 + (k - 1) * 0.02]], SH(0.3 * f.age), 1.3); // crow's feet
  }
  if (ex === 'scowl' || ex === 'stern') for (const s of [-1, 1]) soft([[0.5 + s * 0.012, 0.6], [0.5 + s * 0.016, 0.635]], SH(0.45), 2); // a frown line between the brows
  for (const s of [-1, 1]) {
    const cu = 0.5 + s * f.es;
    eye(cu, EYE, f, scared, s, ex);
    brow(cu, BROW, f, scared, s, ex);
  }
  nose(f);
  if (f.freck) for (let k = 0; k < 180 * f.freck; k++) { const u = 0.5 + (rnd() - 0.5) * 0.36, v = 0.43 + rnd() * 0.1; if (Math.abs(u - 0.5) < 0.03 && v > 0.47) continue; ell(K, 140 + rnd() * 30, u, v, 0.003, 0.003); }
  if (f.teen) radial(0.5, 0.45, 0.2, HI(0.06));
  for (const s of [-1, 1]) radial(0.5 + s * 0.12, 0.44, 0.07, f.fem ? 'rgba(215,80,85,0.32)' : 'rgba(200,90,80,0.14)'); // cheeks
  if (f.tim && !scared) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) soft([[0.5 + s * 0.165, 0.548 + (k - 1) * 0.014], [0.5 + s * 0.198, 0.552 + (k - 1) * 0.024]], SH(0.32), 1.4); // smile lines at the eyes
      radial(0.5 + s * 0.13, 0.47, 0.05, HI(0.16)); // cheeks lifted by the smile
      soft([[0.5 + s * 0.06, 0.505], [0.5 + s * 0.11, 0.498]], SH(0.22), 1.6); // the cheek pushing up under the eye
    }
    soft([[0.47, 0.285], [0.5, 0.278], [0.53, 0.285]], SH(0.25), 1.8); // the chin's cleft line
  }
  mouth(f, i, scared, ex);
}
function paintSkiMask() {
  rect(F, '#202124', 0, 0, 1, 1); noise(0.35, 3);
  for (let k = 0; k < 40; k++) shade((c) => { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(X(rnd()), oy, 2, S); });
  for (const s of [-1, 1]) { ell(K, 225, 0.5 + s * 0.105, EYE, 0.065, 0.04); }
  const f = FACE[1];
  for (const s of [-1, 1]) eye(0.5 + s * 0.105, EYE, f, false, s, 'stern');
  ell(K, 210, 0.5, MOUTH, 0.06, 0.03); line(K, 150, [[0.45, MOUTH], [0.55, MOUTH]], 2);
}
function paintTimMask() {
  rect(F, '#f2c9a5', 0, 0, 1, 1); noise(0.05);
  rect(F, '#3a2412', 0, 0.68, 1, 1); // painted-on slick hair
  poly(F, '#3a2412', [[0.3, 0.68], [0.6, 0.66], [0.75, 0.7], [0.3, 0.72]]);
  line(F, '#f2c9a5', [[0.43, 0.97], [0.47, 0.72]], 3); // parting
  for (const s of [-1, 1]) {
    ell(F, '#ffffff', 0.5 + s * 0.1, EYE, 0.05, 0.035); ell(F, '#3b6fb0', 0.5 + s * 0.1, EYE, 0.022, 0.022); ell(F, '#000', 0.5 + s * 0.1, EYE, 0.01, 0.01);
    line(F, '#3a2412', [[0.5 + s * 0.05, BROW + 0.02], [0.5 + s * 0.15, BROW + 0.035]], 6);
    ell(F, '#f0a090', 0.5 + s * 0.13, 0.43, 0.04, 0.025);
  }
  ell(F, '#e8a88f', 0.5, NOSE + 0.01, 0.03, 0.045);
  paint(F, '#7a1d1d', (c) => { c.beginPath(); c.ellipse(X(0.5), Y(MOUTH + 0.01), 0.12 * S, 0.07 * S, 0, 0, Math.PI); c.fill(); });
  rect(F, '#ffffff', 0.4, MOUTH - 0.005, 0.6, MOUTH + 0.01);
  g.save(); g.fillStyle = '#1d3c78'; g.font = `900 ${S * 0.09}px Impact, Arial Black`; g.textAlign = 'center';
  g.fillText('VOTE TIM', X(0.05), Y(0.55)); g.fillText('VOTE TIM', X(0.95), Y(0.55)); g.restore();
}
function paintMascotFace() {
  rect(F, '#8c8f94', 0, 0, 1, 1); noise(0.3, 2);
  ell(F, '#d9d4cb', 0.5, 0.42, 0.13, 0.14);
  for (const s of [-1, 1]) { ell(F, '#ffffff', 0.5 + s * 0.08, 0.6, 0.06, 0.06); ell(F, '#111', 0.5 + s * 0.07, 0.59, 0.03, 0.035); ell(F, '#fff', 0.5 + s * 0.06, 0.61, 0.01, 0.01); }
  ell(F, '#e07a8a', 0.5, 0.47, 0.035, 0.025);
  rect(F, '#fff8e8', 0.47, 0.3, 0.495, 0.37); rect(F, '#fff8e8', 0.505, 0.3, 0.53, 0.37);
  line(F, '#2a2a2a', [[0.42, 0.38], [0.5, 0.36], [0.58, 0.38]], 3);
}

// ---------------- tops (torso u 0..0.6, front at 0.3; left arm 0.6..0.8, right 0.8..1; v up) ----------------
const ARM_L = [0.6, 0.8], ARM_R = [0.8, 1.0];
function topBase(lvl = A, col = 225, sleeve = 1) {
  rect(lvl, col, 0, 0, 0.6, 1);
  for (const [a0, a1] of [ARM_L, ARM_R]) { rect(lvl, col, a0, 1 - sleeve, a1, 1); if (sleeve < 1) rect(K, 232, a0, 0, a1, 1 - sleeve); }
  noise(0.035);
  folds(0.08, 0.52, 0.2, 0.85, 4, 0.14); // a few broad baked folds; bold flat colour otherwise
  // baked PS2-style shading: lit chest, darker sides and armpits, the back a touch darker
  shade((c) => { const gr = c.createLinearGradient(X(0), 0, X(0.6), 0); for (const [o, a] of [[0, 0.22], [0.25, 0.3], [0.38, 0.05], [0.5, 0.0], [0.62, 0.05], [0.75, 0.3], [1, 0.22]]) gr.addColorStop(o, `rgba(0,0,0,${a})`); c.fillStyle = gr; c.fillRect(X(0), Y(1), X(0.6) - X(0), Y(0) - Y(1)); });
  radial(0.3, 0.72, 0.16, 'rgba(255,255,255,0.16)');
  for (const u of [0.15, 0.45]) radial(u, 0.9, 0.07, 'rgba(0,0,0,0.3)');
  for (const [a0, a1] of [ARM_L, ARM_R]) shade((c) => { const gr = c.createLinearGradient(X(a0), 0, X(a1), 0); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); c.fillStyle = gr; c.fillRect(X(a0), Y(1), X(a1) - X(a0), Y(1 - sleeve) - Y(1)); });
  for (const s of [0.15, 0.45]) stitch([[s, 0.02], [s, 0.95]]); // side seams
  darken(0, 0, 0.6, 0.04, 0.12); // hem
  // armpit / sleeve creases
  if (sleeve > 0.2) for (const [a0, a1] of [ARM_L, ARM_R]) folds(a0 + 0.03, a1 - 0.03, 1 - sleeve + 0.05, 0.95, 2, 0.12, 0.8); // (never on bare arms)
  creases(sleeve);
}
// a soft crease: a wide faint stroke under a narrow one (canvas blur filters are far too slow for hundreds of strokes)
const crease = (pts, col, w) => shade((c) => { c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.globalAlpha = 0.45; c.lineWidth = w * 2.2; c.stroke(); c.globalAlpha = 0.6; c.lineWidth = w * 0.9; c.stroke(); });
// bold painted fabric: drag lines from the armpits, bunching at the waist, elbow creases, shoulder seams, hems
function creases(sleeve) {
  const dk = (a) => `rgba(0,0,0,${a})`, lt = (a) => `rgba(255,255,255,${a})`;
  for (const [u, s] of [[0.15, 1], [0.45, -1]]) for (let k = 0; k < 3; k++) { // armpit drag lines toward the chest
    const v0 = 0.9 - k * 0.04;
    crease([[u, v0], [u + s * 0.05, v0 - 0.06 - k * 0.02], [u + s * 0.09, v0 - 0.1 - k * 0.04]], dk(0.2), 2.4);
    crease([[u + s * 0.006, v0 - 0.012], [u + s * 0.056, v0 - 0.072 - k * 0.02]], lt(0.12), 1.6);
  }
  for (let k = 0; k < 4; k++) { // waist bunching: wavy folds above the hem
    const v = 0.09 + k * 0.045, pts = [];
    for (let j = 0; j <= 12; j++) pts.push([0.04 + j * 0.043, v + 0.012 * Math.sin(j * 1.7 + k * 2.1)]);
    crease(pts, dk(0.18 - k * 0.03), 2.2); crease(pts.map(([u, vv]) => [u, vv + 0.01]), lt(0.1), 1.5);
  }
  stitch([[0, 0.045], [0.6, 0.045]]); // hem stitching
  for (const [a0, a1] of [ARM_L, ARM_R]) {
    crease([[a0, 0.975], [a1, 0.975]], dk(0.28), 1.6); // shoulder seam
    if (sleeve > 0.9) { // long sleeves: elbow creases on the inside (front) of the arm, bunching above the cuff
      const c = a0 + 0.1;
      for (let k = 0; k < 3; k++) { const v = 0.46 + k * 0.035; crease([[c - 0.06, v + 0.02], [c, v - 0.01], [c + 0.06, v + 0.02]], dk(0.3), 2.4); crease([[c - 0.05, v + 0.03], [c, v], [c + 0.05, v + 0.03]], lt(0.14), 1.5); }
      for (let k = 0; k < 2; k++) crease([[a0 + 0.02, 0.1 + k * 0.04], [c, 0.11 + k * 0.04 + 0.01], [a1 - 0.02, 0.1 + k * 0.04]], dk(0.18), 2);
    } else if (sleeve > 0.2) { // short sleeves: a turned-up hem
      const v = 1 - sleeve;
      darken(a0, v, a1, v + 0.014, 0.35);
      shade((cc) => { cc.fillStyle = lt(0.22); cc.fillRect(X(a0), Y(v + 0.05), X(a1) - X(a0), 2); });
      stitch([[a0, v + 0.04], [a1, v + 0.04]]);
    }
  }
}
// original prints (Quad Cities flavour), drawn in the second colour with a dark keyline
function printText(str, u, v, size, lvl = B, col = 236, font = 'Arial Black', stretch = 1) {
  for (const c of [g, m]) { c.save(); c.font = `900 ${size * S}px ${font}, Impact, "Liberation Sans", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(X(u), Y(v)); c.scale(-stretch, 1);
    if (c === g) { c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.strokeText(str, 0, 0); c.fillStyle = typeof col === 'number' ? gray(col) : col; } else c.fillStyle = gray(lvl);
    c.fillText(str, 0, 0); c.restore(); }
}
function bridgePrint(u, v, w, lvl = B, col = 236) { // the arches of a river bridge over waves
  paint(lvl, col, (c) => { c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); for (let k = 0; k < 4; k++) { const a = u - w / 2 + (k + 0.5) * (w / 4); c.moveTo(X(a - w / 8), Y(v)); c.quadraticCurveTo(X(a), Y(v + w * 0.22), X(a + w / 8), Y(v)); } c.moveTo(X(u - w / 2), Y(v)); c.lineTo(X(u + w / 2), Y(v)); c.stroke(); });
  paint(lvl, col, (c) => { c.lineWidth = 2.5; for (let r = 0; r < 2; r++) { c.beginPath(); for (let j = 0; j <= 10; j++) { const uu = u - w / 2 + j * w / 10; c[j ? 'lineTo' : 'moveTo'](X(uu), Y(v - 0.03 - r * 0.025 + 0.008 * Math.sin(j * 1.6))); } c.stroke(); } });
}
function emblem(u, v, r = 0.028, lvl = B, col = 236) { // a small chest badge: a ring round a paddle wheel
  paint(lvl, col, (c) => { c.lineWidth = 2.5; c.beginPath(); c.arc(X(u), Y(v), r * S, 0, 7); c.stroke(); c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.moveTo(X(u), Y(v)); c.lineTo(X(u) + Math.cos(a) * r * 0.75 * S, Y(v) + Math.sin(a) * r * 0.75 * S); } c.stroke(); });
}
function collar(lvl = A, col = 200, depth = 0.05) { poly(lvl, col, [[0.25, 1], [0.3, 1 - depth], [0.35, 1]]); }
function vneck(depth = 0.14, lvl = K, col = 232) { poly(lvl, col, [[0.26, 1], [0.3, 1 - depth], [0.34, 1]]); }
function buttons(col = '#e8e6e0', n = 7, top = 0.92, v0 = 0.05) { for (let k = 0; k < n; k++) ell(F, col, 0.3, top - k * (top - v0) / (n - 1), 0.006, 0.006); }
function placket() { line(A, 200, [[0.3, 0.98], [0.3, 0.02]], 5); shade((c) => { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(0.307), Y(0.98)); c.lineTo(X(0.307), Y(0.02)); c.stroke(); }); }
function shirtCollar(lvl = A, col = 238) { for (const s of [-1, 1]) poly(lvl, col, [[0.3, 0.985], [0.3 + s * 0.08, 1], [0.3 + s * 0.065, 0.92]]); }
function cuffs(v = 0.0, h = 0.05, lvl = A, col = 200) { for (const [a0, a1] of [ARM_L, ARM_R]) rect(lvl, col, a0, v, a1, v + h); }
function pocket(u, v, w = 0.05, h = 0.07, lvl = A, col = 210) { rect(lvl, col, u - w / 2, v - h, u + w / 2, v); stitch([[u - w / 2, v], [u - w / 2, v - h], [u + w / 2, v - h], [u + w / 2, v]]); }
function text(str, u, v, size, col = '#fff', lvl = F, font = 'Arial Black') {
  // (u runs right-to-left across the front of the body and hats, so text is drawn mirrored to read the right way)
  for (const c of [g, m]) { c.save(); c.font = `900 ${size * S}px ${font}, Impact, "Liberation Sans", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = c === g ? col : gray(lvl); c.translate(X(u), Y(v)); c.scale(-1, 1); c.fillText(str, 0, 0); c.restore(); }
}
function reflective(v0, v1, col = '#d8dbe0', armsToo = true) {
  rect(F, col, 0, v0, 0.6, v1);
  if (armsToo) for (const [a0, a1] of [ARM_L, ARM_R]) rect(F, col, a0, v0 - 0.25, a1, v1 - 0.25);
  shade((c) => { c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(X(0), Y(v1), X(0.6) - X(0), 2); });
}
const TOP_PAINT = {
  tee: () => { topBase(A, 228, 0.3); collar(K, 232, 0.035); line(A, 205, [[0.24, 1], [0.3, 0.955], [0.36, 1]], 4); for (const [a0, a1] of [ARM_L, ARM_R]) darken(a0, 0.7, a1, 0.72, 0.2); pocket(0.22, 0.84, 0.075, 0.09, A, 214); soft([[0.1825, 0.84], [0.2575, 0.84]], 'rgba(0,0,0,0.45)', 2.5); soft([[0.1825, 0.75], [0.2575, 0.75]], 'rgba(0,0,0,0.25)', 2); }, // a pocket tee
  tank: () => { topBase(A, 228, 0); for (const s of [0, 0.45]) rect(K, 232, s, 0.82, s + 0.15, 1); vneck(0.12); },
  polo: () => { topBase(A, 225, 0.3); shirtCollar(B, 230); placket(); buttons('#f4f2ec', 3, 0.94, 0.78); cuffs(0.7, 0.04, B, 225); emblem(0.22, 0.82, 0.02); },
  shirt_s: () => { topBase(A, 232, 0.3); shirtCollar(); placket(); buttons(); pocket(0.37, 0.8); },
  shirt_l: () => { topBase(A, 235, 1); shirtCollar(); placket(); buttons(); cuffs(0, 0.06); pocket(0.37, 0.8); if (rnd() < 0.5) { poly(B, 140, [[0.29, 0.96], [0.31, 0.96], [0.32, 0.5], [0.3, 0.45], [0.28, 0.5]]); } },
  hoodie: () => { topBase(A, 222, 1); rect(A, 200, 0, 0.88, 0.12, 1); rect(A, 200, 0.48, 0.88, 0.6, 1); poly(A, 190, [[0.18, 0.4], [0.42, 0.4], [0.45, 0.12], [0.15, 0.12]]); stitch([[0.18, 0.4], [0.15, 0.12], [0.45, 0.12], [0.42, 0.4]]); for (const s of [-1, 1]) { soft([[0.3 + s * 0.12, 0.4], [0.3 + s * 0.15, 0.12]], 'rgba(0,0,0,0.35)', 3); line(F, '#eeeeee', [[0.3 + s * 0.02, 0.97], [0.3 + s * 0.025, 0.78]], 3.5); ell(F, '#d8d8d8', 0.3 + s * 0.025, 0.775, 0.006, 0.01); } printText('QC', 0.3, 0.63, 0.15, B, 236, 'Arial Black', 1.15); printText('MISSISSIPPI', 0.3, 0.505, 0.042); cuffs(0, 0.06, A, 195); rect(A, 195, 0, 0, 0.6, 0.06); for (const v of [0.02, 0.035, 0.05]) soft([[0, v], [0.6, v]], 'rgba(0,0,0,0.15)', 1); },
  zip: () => { topBase(A, 215, 1); rect(B, 230, 0.27, 0.0, 0.33, 0.98); line(F, '#9aa0a6', [[0.27, 0.98], [0.27, 0.02]], 2.2); shirtCollar(A, 200); cuffs(0, 0.06, A, 190); pocket(0.2, 0.35, 0.06, 0.12, A, 205); pocket(0.4, 0.35, 0.06, 0.12, A, 205); },
  suit: () => { topBase(A, 205, 1); poly(B, 245, [[0.24, 1], [0.36, 1], [0.32, 0.55], [0.3, 0.5], [0.28, 0.55]]); poly(F, '#6b1d24', [[0.293, 0.96], [0.307, 0.96], [0.314, 0.6], [0.3, 0.55], [0.286, 0.6]]); for (const s of [-1, 1]) line(A, 160, [[0.3 + s * 0.07, 1], [0.3 + s * 0.04, 0.55]], 3); buttons('#222', 2, 0.42, 0.3); pocket(0.2, 0.75, 0.05, 0.01, A, 170); cuffs(0, 0.03, B, 245); },
  sweater: () => { topBase(A, 220, 1); collar(K, 232, 0.03); line(A, 195, [[0.24, 1], [0.3, 0.96], [0.36, 1]], 6); rect(A, 190, 0, 0, 0.6, 0.08); cuffs(0, 0.08, A, 190); shade((c) => { c.fillStyle = 'rgba(0,0,0,0.1)'; for (let x = 0; x < S; x += 4) c.fillRect(ox + x, oy, 1.5, S); }); // knit ribs
    rect(B, 225, 0, 0.62, 0.6, 0.72); for (let k = 0; k < 15; k++) { const u = 0.02 + k * 0.04; poly(A, 215, [[u, 0.635], [u + 0.02, 0.67], [u + 0.04, 0.635]]); poly(A, 215, [[u, 0.705], [u + 0.02, 0.67], [u + 0.04, 0.705]]); } // a zigzag yoke
    for (const v of [0.6, 0.74]) soft([[0, v], [0.6, v]], 'rgba(0,0,0,0.3)', 2); },
  flannel: () => { topBase(A, 225, 1); for (let k = 0; k < 5; k++) { rect(B, 215, 0, 0.05 + k * 0.2, 1, 0.05 + k * 0.2 + 0.07); rect(B, 215, 0.04 + k * 0.2, 0, 0.04 + k * 0.2 + 0.06, 1); }
    shade((c) => { for (let k = 0; k < 5; k++) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(X(0.04 + k * 0.2), Y(0.12 + k * 0.2), X(0.1 + k * 0.2) - X(0.04 + k * 0.2), Y(0.05 + k * 0.2) - Y(0.12 + k * 0.2)); for (let j = 0; j < 5; j++) c.fillRect(X(0.04 + j * 0.2), Y(0.12 + k * 0.2), X(0.1 + j * 0.2) - X(0.04 + j * 0.2), Y(0.05 + k * 0.2) - Y(0.12 + k * 0.2)); }
      c.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 5; k++) { c.fillRect(ox, Y(0.155 + k * 0.2), S, 1.5); c.fillRect(X(0.145 + k * 0.2), oy, 1.5, S); } c.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 5; k++) { c.fillRect(ox, Y(0.02 + k * 0.2), S, 1.5); c.fillRect(X(0.015 + k * 0.2), oy, 1.5, S); } }); // a real plaid: darker crossings, fine light and dark lines
    shirtCollar(A, 210); placket(); buttons('#d8d0c0'); cuffs(0, 0.05); pocket(0.22, 0.82, 0.07, 0.09, A, 225); pocket(0.38, 0.82, 0.07, 0.09, A, 225); },
  track: () => { topBase(A, 225, 1); line(F, '#bfc3c8', [[0.3, 0.98], [0.3, 0.02]], 3); emblem(0.22, 0.82, 0.02); for (const [a0, a1] of [ARM_L, ARM_R]) { const c = (a0 + a1) / 2; rect(B, 240, c - 0.03, 0, c - 0.018, 1); rect(B, 240, c + 0.018, 0, c + 0.03, 1); } for (const s of [0.15, 0.45]) rect(B, 240, s - 0.012, 0, s + 0.012, 1); shirtCollar(A, 210); },
  blouse: () => { topBase(A, 238, 0.45); vneck(0.12); for (let k = 0; k < 4; k++) line(A, 250, [[0.22 + k * 0.01, 0.95 - k * 0.05], [0.38 - k * 0.01, 0.95 - k * 0.05]], 1.5); for (const [a0, a1] of [ARM_L, ARM_R]) line(A, 205, [[a0, 0.56], [a1, 0.56]], 3); },
  police: () => { topBase(F, '#1f2c4f', 0.3); shirtCollar(F, '#1a2442'); placket(); buttons('#c8c8c8', 6); pocket(0.22, 0.8, 0.06, 0.08, F, '#24325a'); pocket(0.38, 0.8, 0.06, 0.08, F, '#24325a'); paint(F, '#e3c25b', (c) => { c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, r = (k % 2 ? 0.012 : 0.026) * S; c.lineTo(X(0.38) + Math.sin(a) * r, Y(0.86) - Math.cos(a) * r); } c.fill(); }); rect(F, '#cfd3d6', 0.18, 0.86, 0.26, 0.88); for (const [a0, a1] of [ARM_L, ARM_R]) { ell(F, '#2b3f78', (a0 + a1) / 2, 0.88, 0.04, 0.05); ell(F, '#e3c25b', (a0 + a1) / 2, 0.88, 0.025, 0.03); } rect(F, '#111', 0, 0, 0.6, 0.06); rect(F, '#c9a648', 0.28, 0.01, 0.32, 0.05); },
  medic: () => { topBase(F, '#f1f4f7', 0.3); shirtCollar(F, '#e2e6ea'); placket(); buttons('#bbb', 6); rect(F, '#2a5fae', 0, 0.62, 0.6, 0.66); for (const [a0, a1] of [ARM_L, ARM_R]) { ell(F, '#2a5fae', (a0 + a1) / 2, 0.86, 0.035, 0.05); text('+', (a0 + a1) / 2, 0.86, 0.07); } text('PARAMEDIC', 0.08, 0.84, 0.035, '#2a5fae'); text('PARAMEDIC', 0.52, 0.84, 0.035, '#2a5fae'); },
  fire: () => { topBase(F, '#5e5135', 1); noise(0.2); reflective(0.18, 0.23, '#e8e070'); reflective(0.25, 0.28, '#d8dbe0', false); rect(F, '#e8e070', 0, 0.62, 0.6, 0.66); text('FIRE', 0.08, 0.8, 0.07, '#e8e070'); text('FIRE', 0.52, 0.8, 0.07, '#e8e070'); line(F, '#222', [[0.3, 0.98], [0.3, 0.02]], 4); cuffs(0, 0.06, F, '#222'); },
  swat: () => { topBase(F, '#2a2e33', 1); rect(F, '#1b1e22', 0.0, 0.08, 0.6, 0.85); for (const u of [0.2, 0.3, 0.4]) rect(F, '#23272c', u - 0.035, 0.12, u + 0.035, 0.3); text('POLICE', 0.3, 0.66, 0.07, '#e8e8e8'); text('SWAT', 0.06, 0.62, 0.06, '#e8e8e8'); text('SWAT', 0.54, 0.62, 0.06, '#e8e8e8'); stitch([[0, 0.85], [0.6, 0.85]]); },
  hivis: () => { topBase(B, 228, 0.3); rect(A, 235, 0.0, 0.05, 0.6, 0.93); vneck(0.15, B, 228); reflective(0.3, 0.36, '#e4e6e8', false); reflective(0.5, 0.56, '#e4e6e8', false); for (const u of [0.22, 0.38]) rect(F, '#e4e6e8', u - 0.02, 0.56, u + 0.02, 0.93); },
  varsity: () => { topBase(A, 220, 1); for (const [a0, a1] of [ARM_L, ARM_R]) rect(B, 238, a0, 0.06, a1, 1); cuffs(0, 0.06, A, 200); for (let k = 0; k < 3; k++) rect(B, 240, 0, 0.015 + k * 0.025, 0.6, 0.025 + k * 0.025); text('D', 0.38, 0.78, 0.13, '#ffffff', B); buttons('#e8e6e0', 5, 0.9, 0.12); collar(B, 240, 0.04); },
  coat: () => { topBase(A, 210, 1); rect(A, 195, 0.28, 0.0, 0.32, 1); buttons('#2a2a2a', 5, 0.88, 0.2); for (let k = 0; k < 5; k++) ell(F, '#2a2a2a', 0.36, 0.88 - k * 0.17, 0.006, 0.006); shirtCollar(B, 235); pocket(0.18, 0.35, 0.08, 0.02, A, 175); pocket(0.42, 0.35, 0.08, 0.02, A, 175); cuffs(0, 0.06, A, 185); },
  mascot: () => { rect(F, '#8c8f94', 0, 0, 1, 1); noise(0.4, 2); ell(F, '#d9d4cb', 0.3, 0.45, 0.14, 0.35); for (let k = 0; k < 400; k++) shade((c) => { c.fillStyle = `rgba(255,255,255,${rnd() * 0.15})`; c.fillRect(ox + rnd() * S, oy + rnd() * S, 1, 4); }); },  // ---- newer tops (appended to TOPS) ----
  puffer: () => { topBase(A, 226, 1); rect(F, '#202022', 0.2, 0.8, 0.25, 0.835); printText('RIVER', 0.225, 0.818, 0.022, F, '#e8e8e8'); for (let k = 0; k < 9; k++) { const v = k * 0.115; shade((c) => { const gr = c.createLinearGradient(0, Y(v + 0.115), 0, Y(v)); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(0.92, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0.5)'); c.fillStyle = gr; c.fillRect(ox, Y(v + 0.115), S, Y(v) - Y(v + 0.115)); }); } line(F, '#2a2a2a', [[0.3, 0.98], [0.3, 0.02]], 2.5); rect(B, 230, 0.27, 0.9, 0.33, 1); cuffs(0, 0.05, F, '#1d1d1f'); rect(F, '#1d1d1f', 0, 0, 0.6, 0.04); },
  denim: () => { topBase(A, 214, 1); shade((c) => { c.fillStyle = 'rgba(255,255,255,0.07)'; for (let k = 0; k < 500; k++) c.fillRect(ox + rnd() * S, oy + rnd() * S, 1, 3); }); shirtCollar(A, 200); placket(); buttons('#b08d57', 6); for (const u of [0.2, 0.4]) { pocket(u, 0.82, 0.08, 0.1, A, 205); line(A, 196, [[u - 0.06, 0.65], [u - 0.06, 0.05]], 1.5); stitch([[u - 0.06, 0.65], [u - 0.06, 0.05]]); } rect(A, 205, 0, 0, 0.6, 0.07); cuffs(0, 0.07, A, 205); stitch([[0, 0.07], [0.6, 0.07]]); },
  jersey: () => { topBase(A, 230, 0.32); vneck(0.1, B, 235); for (const [a0, a1] of [ARM_L, ARM_R]) { rect(B, 235, a0, 0.72, a1, 0.76); rect(B, 235, a0, 0.79, a1, 0.81); } text('23', 0.3, 0.6, 0.2, '#fff', B, 'Arial Black'); text('23', 0.05, 0.55, 0.16, '#fff', B); text('23', 0.55, 0.55, 0.16, '#fff', B); text('QC', 0.3, 0.84, 0.06, '#fff', B); for (const s of [0.15, 0.45]) rect(B, 238, s - 0.008, 0.0, s + 0.008, 0.9); },
  scrubs: () => { topBase(A, 232, 0.3); vneck(0.16, K, 232); line(A, 205, [[0.24, 1], [0.3, 0.84], [0.36, 1]], 3); pocket(0.38, 0.8, 0.06, 0.08, A, 215); line(F, '#e8e8e8', [[0.37, 0.82], [0.37, 0.74]], 2); rect(A, 215, 0, 0, 0.6, 0.05); },
  apron: () => { topBase(B, 228, 0.3); collar(K, 232, 0.035); rect(A, 225, 0.17, 0.0, 0.43, 0.78); poly(A, 225, [[0.2, 0.78], [0.4, 0.78], [0.37, 0.98], [0.23, 0.98]]); for (const u of [0.0, 0.5]) rect(A, 215, u + 0.02, 0.35, u + 0.08, 0.38); pocket(0.3, 0.42, 0.18, 0.12, A, 210); text('HY-WAY', 0.3, 0.68, 0.045, '#fff', F); line(F, '#d03a2f', [[0.22, 0.62], [0.38, 0.62]], 2); stitch([[0.17, 0.0], [0.17, 0.78], [0.43, 0.78], [0.43, 0.0]]); },
  chore: () => { topBase(A, 212, 1); noise(0.18, 0.7); shirtCollar(B, 200); for (let k = 0; k < 14; k++) line(B, 185, [[0.22 + k * 0.012, 1], [0.22 + k * 0.012, 0.93]], 1); placket(); buttons('#3a2a1a', 5, 0.9, 0.2); for (const u of [0.18, 0.42]) { pocket(u, 0.38, 0.1, 0.13, A, 200); pocket(u, 0.82, 0.07, 0.09, A, 200); } cuffs(0, 0.05, A, 195); for (const [a0, a1] of [ARM_L, ARM_R]) radial((a0 + a1) / 2, 0.5, 0.06, 'rgba(0,0,0,0.15)'); },
  graphic: () => { topBase(A, 228, 0.3); collar(K, 232, 0.035); line(A, 205, [[0.24, 1], [0.3, 0.955], [0.36, 1]], 4); bridgePrint(0.3, 0.8, 0.26); printText('QUAD CITIES', 0.3, 0.66, 0.056, B, 236, 'Arial Black', 0.95); printText('IOWA \u2022 ILLINOIS', 0.3, 0.585, 0.03); for (const [a0, a1] of [ARM_L, ARM_R]) darken(a0, 0.7, a1, 0.72, 0.2); },
  camo: () => { topBase(A, 205, 1); for (let k = 0; k < 70; k++) ell(B, 215, rnd(), rnd(), 0.02 + rnd() * 0.05, 0.015 + rnd() * 0.03, rnd() * 3); for (let k = 0; k < 50; k++) ell(F, '#3a3222', rnd(), rnd(), 0.015 + rnd() * 0.035, 0.01 + rnd() * 0.025, rnd() * 3); for (let k = 0; k < 40; k++) ell(F, '#6b6a3e', rnd(), rnd(), 0.015 + rnd() * 0.03, 0.01 + rnd() * 0.02, rnd() * 3); line(F, '#2a2a2a', [[0.3, 0.98], [0.3, 0.02]], 2); shirtCollar(F, '#3e3a2a'); rect(F, '#e0782c', 0, 0.52, 0.6, 0.56); },
  cardigan: () => { topBase(A, 220, 1); for (let k = 0; k < 60; k++) shade((c) => { c.fillStyle = 'rgba(0,0,0,0.05)'; c.fillRect(ox + rnd() * S, oy, 1, S); }); poly(B, 232, [[0.24, 1], [0.36, 1], [0.33, 0.45], [0.27, 0.45]]); for (const s_ of [-1, 1]) line(A, 200, [[0.3 + s_ * 0.06, 1], [0.3 + s_ * 0.03, 0.45], [0.3 + s_ * 0.03, 0]], 5); buttons('#d8cfc0', 4, 0.42, 0.08); rect(A, 195, 0, 0, 0.6, 0.06); cuffs(0, 0.07, A, 195); },
  torn: () => { // a worn-out tee: rips showing skin, a ragged hem, grime
    topBase(A, 222, 0.26); collar(K, 232, 0.04); line(A, 200, [[0.24, 1], [0.3, 0.95], [0.36, 1]], 3);
    for (const [u, v, r] of [[0.22, 0.42, 0.03], [0.4, 0.62, 0.022], [0.05, 0.3, 0.028], [0.52, 0.2, 0.03], [0.33, 0.12, 0.02], [0.64, 0.83, 0.02]]) {
      const pts = []; for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, rr = r * (0.6 + rnd() * 0.7); pts.push([u + Math.cos(a) * rr, v + Math.sin(a) * rr * 1.4]); }
      poly(K, 232, pts); shade((c) => { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; c.beginPath(); pts.forEach(([pu, pv], i) => (i ? c.lineTo(X(pu), Y(pv)) : c.moveTo(X(pu), Y(pv)))); c.closePath(); c.stroke(); });
    }
    const hem = [[0, 0]]; for (let k = 0; k <= 24; k++) hem.push([k / 40, 0.02 + rnd() * 0.06]); hem.push([0.6, 0]); poly(K, 232, hem);
    for (let k = 0; k < 14; k++) radial(rnd() * 0.6, rnd(), 0.03 + rnd() * 0.04, 'rgba(70,55,35,0.25)');
    for (const [a0, a1] of [ARM_L, ARM_R]) { const sl = []; for (let k = 0; k <= 8; k++) sl.push([a0 + (a1 - a0) * k / 8, 0.74 + rnd() * 0.03]); sl.push([a1, 0.7]); sl.push([a0, 0.7]); poly(K, 232, sl); }
  },
  trap: () => { // a sublimated trap-shooting team tee (story mode: Flynn's Geneseo trap team shirt): mottled print, chest badge
    topBase(A, 214, 0.3); collar(K, 232, 0.035); line(A, 200, [[0.24, 1], [0.3, 0.955], [0.36, 1]], 4);
    const spot = () => { const arm = rnd() < 0.2, u = arm ? 0.6 + rnd() * 0.4 : rnd() * 0.6, v = arm ? 0.72 + rnd() * 0.26 : 0.05 + rnd() * 0.9; return [u, v]; };
    for (let k = 0; k < 260; k++) { const [u, v] = spot(); ell(B, 222, u, v, 0.004 + rnd() * 0.012, 0.004 + rnd() * 0.01, rnd() * 3); }
    ell(F, '#14301c', 0.3, 0.7, 0.085, 0.15); ell(F, '#f2efe6', 0.3, 0.7, 0.076, 0.135); ell(F, '#1d5c2e', 0.3, 0.7, 0.068, 0.12);
    printText('GENESEO', 0.3, 0.725, 0.06, F, '#f0c850', 'Arial Black', 0.55); printText('TRAP TEAM', 0.3, 0.66, 0.036, F, '#ffffff', 'Arial Black', 0.55);
    ell(F, '#e0782c', 0.3, 0.79, 0.016, 0.02); // a clay target
    for (const [a0, a1] of [ARM_L, ARM_R]) darken(a0, 0.7, a1, 0.72, 0.2);
  },
};
// ---------------- bottoms (pelvis band v 0.8..1 around; legs: left u 0..0.5, right 0.5..1, v 0 ankle .. 0.8 hip) ----------------
const KNEE = 0.376;
function botBase(lvl = A, col = 220, to = 0) {
  rect(lvl, col, 0, 0.8, 1, 1);
  for (const l0 of [0, 0.5]) { rect(lvl, col, l0, to, l0 + 0.5, 0.8); if (to > 0) rect(K, 232, l0, 0, l0 + 0.5, to); }
  noise(0.035);
  for (const l0 of [0, 0.5]) shade((c) => { const gr = c.createLinearGradient(X(l0), 0, X(l0 + 0.5), 0); gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)'); c.fillStyle = gr; c.fillRect(X(l0), Y(0.8), X(l0 + 0.5) - X(l0), Y(to) - Y(0.8)); });
  for (const l0 of [0, 0.5]) { folds(l0 + 0.05, l0 + 0.45, to + 0.05, 0.78, 6, 0.17, 0.4); shade((c) => { c.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 4; k++) c.fillRect(X(l0 + 0.15 + rnd() * 0.2), Y(KNEE + 0.02 * k), S * 0.12, 2); }); }
  // (no painted leg seams: at a distance they read as stray lines)
  legCreases(to);
}
// knees (front: creases; back: deep folds), the crotch, bunching over the shoes, the waistband and fly
function legCreases(to) {
  const dk = (a) => `rgba(0,0,0,${a})`, lt = (a) => `rgba(255,255,255,${a})`;
  for (const l0 of [0, 0.5]) {
    const fr = l0 + 0.25;
    if (to < KNEE - 0.05) {
      for (let k = 0; k < 3; k++) { const v = KNEE - 0.03 + k * 0.03; crease([[fr - 0.12, v + 0.01], [fr - 0.04, v - 0.008], [fr + 0.05, v + 0.006], [fr + 0.12, v - 0.004]], dk(0.14), 2.4); crease([[fr - 0.1, v + 0.02], [fr, v + 0.004], [fr + 0.1, v + 0.016]], lt(0.14), 1.5); }
      for (const b of [l0 + 0.03, l0 + 0.47]) for (let k = 0; k < 3; k++) crease([[b - 0.03, KNEE + 0.02 - k * 0.025], [b + 0.03, KNEE + 0.03 - k * 0.025]], dk(0.2), 2.4); // behind the knee
    }
    if (to < 0.1) for (let k = 0; k < 3; k++) { const v = 0.035 + k * 0.035, pts = []; for (let j = 0; j <= 8; j++) pts.push([l0 + 0.02 + j * 0.057, v + 0.01 * Math.sin(j * 2.2 + k)]); crease(pts, dk(0.2), 2); } // bunching at the ankle
    for (let k = 0; k < 3; k++) crease([[fr + (l0 ? -0.14 : 0.14), 0.78 - k * 0.03], [fr + (l0 ? -0.04 : 0.04), 0.74 - k * 0.035]], dk(0.18), 2); // drag lines from the crotch
  }
  crease([[0, 0.93], [1, 0.93]], dk(0.25), 1.6); stitch([[0, 0.925], [1, 0.925]]); // the waistband
  stitch([[0.5, 0.93], [0.5, 0.82]]); stitch([[0.53, 0.93], [0.53, 0.84], [0.5, 0.815]]); // the fly
}
function belt(col = '#2a1d14', buckle = '#c9a648') { rect(F, col, 0, 0.955, 1, 0.995); rect(F, buckle, 0.48, 0.95, 0.52, 1); for (const u of [0.15, 0.35, 0.65, 0.85]) rect(F, col, u - 0.006, 0.93, u + 0.006, 1); }
const BOT_PAINT = {
  jeans: () => { botBase(A, 215);
    shade((c) => { c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.09)'; c.beginPath(); for (let k = -S; k < S; k += 3) { c.moveTo(ox + k, oy + S); c.lineTo(ox + k + S, oy); } c.stroke(); }); // twill
    for (const l0 of [0, 0.5]) { const fr = l0 + 0.25; for (let k = 0; k < 5; k++) { const v = 0.7 - k * 0.022, d = l0 ? -1 : 1; soft([[fr + d * 0.16, v + 0.01], [fr + d * 0.06, v - 0.012]], 'rgba(255,255,255,0.3)', 2.5); } radial(fr, 0.62, 0.09, 'rgba(255,255,255,0.14)'); } // whiskers and worn fronts
    for (const u of [0.13, 0.87]) { const pk = [[u - 0.055, 0.93], [u + 0.055, 0.93], [u + 0.05, 0.84], [u, 0.825], [u - 0.05, 0.84]]; poly(A, 205, pk); shade((c) => { c.setLineDash([3, 3]); c.strokeStyle = 'rgba(230,170,80,0.6)'; c.lineWidth = 1.2; c.beginPath(); pk.forEach(([pu, pv], i) => (i ? c.lineTo(X(pu), Y(pv)) : c.moveTo(X(pu), Y(pv)))); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(X(u - 0.04), Y(0.88)); c.quadraticCurveTo(X(u), Y(0.85), X(u + 0.04), Y(0.88)); c.stroke(); }); } // back pockets
    belt(); shade((c) => { c.fillStyle = 'rgba(255,255,255,0.06)'; for (let k = 0; k < 400; k++) c.fillRect(ox + rnd() * S, oy + rnd() * S, 1, 3); }); for (const s of [-1, 1]) { poly(A, 200, [[0.5 + s * 0.06, 0.95], [0.5 + s * 0.16, 0.95], [0.5 + s * 0.16, 0.86]]); stitch([[0.5 + s * 0.06, 0.95], [0.5 + s * 0.16, 0.86]]); } stitch([[0.5, 0.95], [0.505, 0.82]]); for (const l0 of [0, 0.5]) { radial(l0 + 0.25, 0.55, 0.12, 'rgba(255,255,255,0.12)'); darken(l0, 0, l0 + 0.5, 0.025, 0.25); } },
  slacks: () => { botBase(A, 212); belt('#151515', '#bbb'); for (const l0 of [0, 0.5]) line(A, 228, [[l0 + 0.25, 0.78], [l0 + 0.25, 0.02]], 1.4); },
  shorts: () => { botBase(A, 218, 0.47); belt(); for (const l0 of [0, 0.5]) darken(l0, 0.47, l0 + 0.5, 0.49, 0.25); },
  cargo: () => { botBase(A, 214); belt('#333', '#888'); for (const l0 of [0, 0.5]) { rect(A, 196, l0 + 0.04, 0.42, l0 + 0.16, 0.58); rect(A, 186, l0 + 0.04, 0.56, l0 + 0.16, 0.58); stitch([[l0 + 0.04, 0.42], [l0 + 0.16, 0.42], [l0 + 0.16, 0.58], [l0 + 0.04, 0.58], [l0 + 0.04, 0.42]]); } },
  sweats: () => { botBase(A, 222); rect(A, 200, 0, 0.94, 1, 1); for (const l0 of [0, 0.5]) { rect(B, 240, l0 + 0.115, 0.03, l0 + 0.135, 0.8); rect(A, 196, l0, 0, l0 + 0.5, 0.04); } line(F, '#eee', [[0.49, 0.96], [0.485, 0.88]], 2); line(F, '#eee', [[0.51, 0.96], [0.515, 0.88]], 2); },
  police: () => { botBase(F, '#1c2747'); for (const l0 of [0, 0.5]) rect(F, '#151d36', l0 + 0.115, 0, l0 + 0.135, 0.8); rect(F, '#111', 0, 0.94, 1, 1); rect(F, '#2b2b2b', 0.68, 0.86, 0.78, 0.98); rect(F, '#2b2b2b', 0.2, 0.86, 0.3, 0.98); },
  work: () => { botBase(A, 205); belt('#3b2a18', '#999'); for (const l0 of [0, 0.5]) { rect(F, '#d8dbe0', l0, 0.07, l0 + 0.5, 0.11); rect(A, 190, l0 + 0.18, 0.33, l0 + 0.32, 0.42); } },
  fire: () => { botBase(F, '#5e5135'); noise(0.2); for (const l0 of [0, 0.5]) { rect(F, '#e8e070', l0, 0.12, l0 + 0.5, 0.17); rect(F, '#d8dbe0', l0, 0.17, l0 + 0.5, 0.19); } rect(F, '#2a2a2a', 0, 0.93, 1, 1); },
  skirt: () => { botBase(A, 220, 0.5); for (const l0 of [0, 0.5]) { darken(l0, 0.5, l0 + 0.5, 0.52, 0.3); for (let k = 0; k < 5; k++) line(A, 205, [[l0 + 0.05 + k * 0.1, 0.78], [l0 + 0.05 + k * 0.1, 0.52]], 2); } rect(A, 200, 0, 0.95, 1, 1); },
  mascot: () => { rect(F, '#8c8f94', 0, 0, 1, 1); noise(0.4, 2); for (let k = 0; k < 400; k++) shade((c) => { c.fillStyle = `rgba(255,255,255,${rnd() * 0.15})`; c.fillRect(ox + rnd() * S, oy + rnd() * S, 1, 4); }); rect(F, '#5a3b26', 0, 0, 1, 0.08); },  leggings: () => { botBase(A, 214, 0.06); rect(A, 200, 0, 0.95, 1, 1); for (const l0 of [0, 0.5]) { radial(l0 + 0.25, 0.55, 0.14, 'rgba(255,255,255,0.18)'); radial(l0 + 0.25, 0.25, 0.1, 'rgba(255,255,255,0.12)'); } },
  scrubs: () => { botBase(A, 226); rect(A, 210, 0, 0.94, 1, 1); line(F, '#eee', [[0.5, 0.96], [0.49, 0.86]], 2); for (const l0 of [0, 0.5]) { pocket(l0 + 0.1, 0.6, 0.1, 0.1, A, 215); rect(A, 205, l0, 0, l0 + 0.5, 0.03); } },
};
// ---------------- shoes (left u 0..0.5, right 0.5..1; within a shoe u goes round from the sole; v heel..toe) ----------------
function shoe(kind) { // u goes round the shoe from the middle of the sole (sole: u < 2/9 and > 7/9); v heel (0) to toe (1)
  for (const l0 of [0, 0.5]) {
    const U = (u) => l0 + u * 0.5, sole = 2 / 9;
    rect(A, kind === 'dress' ? 200 : 232, l0, 0, l0 + 0.5, 1);
    const soleCol = kind === 'sneaker' ? '#ecebe6' : '#1c1715'; // white rubber or dark leather
    rect(F, soleCol, U(0), 0, U(sole), 1); rect(F, soleCol, U(1 - sole), 0, U(1), 1);
    shade((c) => { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(X(U(sole)), Y(1), 2, Y(0) - Y(1)); c.fillRect(X(U(1 - sole)) - 2, Y(1), 2, Y(0) - Y(1)); }); // where the sole meets the upper
    if (kind === 'sneaker') { rect(B, 236, U(0.3), 0.68, U(0.7), 1); for (const u of [0.3, 0.7]) line(B, 236, [[U(u), 0.15], [U(u), 0.5]], 6); } // toe cap and side panels in the second colour
    if (kind === 'boot') { rect(A, 205, U(0.25), 0.72, U(0.75), 1); }
    // tread on the sole, a midsole line, toe stitching, a heel counter
    shade((c) => { c.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 12; k++) for (const u of [0.04, 0.12, 0.88, 0.96]) c.fillRect(X(U(u)) - 1.5, Y(0.05 + k * 0.08), 3, 5); });
    for (const u of [sole + 0.025, 1 - sole - 0.025]) soft([[U(u), 0.02], [U(u), 0.98]], kind === 'sneaker' ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.12)', 1.5);
    stitch([[U(0.3), 0.7], [U(0.5), 0.74], [U(0.7), 0.7]]);
    for (const u of [0.3, 0.7]) darken(U(u - 0.07), 0, U(u + 0.07), 0.14, 0.18);
    if (kind === 'sneaker') for (const u of [0.32, 0.68]) paint(B, 236, (c) => { c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(U(u)), Y(0.18)); c.lineTo(X(U(u + (u < 0.5 ? 0.06 : -0.06))), Y(0.36)); c.lineTo(X(U(u)), Y(0.42)); c.lineTo(X(U(u + (u < 0.5 ? 0.06 : -0.06))), Y(0.6)); c.stroke(); }); // a lightning-flash side stripe
    if (kind !== 'dress') { // eyelets and criss-cross laces
      const lc = kind === 'boot' ? '#c8b48a' : '#f4f4f4', n = kind === 'boot' ? 6 : 5;
      for (let k = 0; k < n; k++) { const v = 0.3 + k * 0.07; for (const u of [0.42, 0.58]) ell(F, '#2a2a2a', U(u), v, 0.006, 0.006); }
      paint(F, lc, (c) => { c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); for (let k = 0; k < n - 1; k++) { const v = 0.3 + k * 0.07; c.moveTo(X(U(0.42)), Y(v)); c.lineTo(X(U(0.58)), Y(v + 0.07)); c.moveTo(X(U(0.58)), Y(v)); c.lineTo(X(U(0.42)), Y(v + 0.07)); } c.stroke(); });
      if (kind === 'boot') { rect(A, 190, U(0.3), 0, U(0.7), 0.06); rect(F, '#3a2a1a', U(0.46), 0, U(0.54), 0.05); } // padded collar, pull tab
    }
    if (kind === 'dress') { radial(U(0.5), 0.8, 0.08, 'rgba(255,255,255,0.35)'); stitch([[U(0.35), 0.62], [U(0.5), 0.66], [U(0.65), 0.62]]); }
    grad(0, 0.5, 0, 0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.18)']]);
  }
}

// ---------------- the rest ----------------
function paintSkin() {
  rect(K, 236, 0, 0, 1, 1); noise(0.05, 1.5);
  // hand region (u .55-.95, v .55-.95): knuckle lines and nails
  for (let k = 0; k < 4; k++) line(K, 205, [[0.6 + k * 0.08, 0.9], [0.6 + k * 0.08, 0.6]], 1.2);
  // ears (u .1-.4): the back of the ear (v .62), the lit rim (v .72) and the dark bowl (v .84), a little flushed
  rect(K, 212, 0.08, 0.57, 0.42, 0.67); rect(K, 250, 0.08, 0.67, 0.42, 0.77); rect(K, 150, 0.08, 0.77, 0.42, 0.92);
  shade((c) => { c.fillStyle = 'rgba(210,90,80,0.16)'; c.fillRect(X(0.08), Y(0.92), X(0.42) - X(0.08), Y(0.57) - Y(0.92)); });
  // neck (u .1-.4, v .2 base .. .5 under the jaw): in the jaw's shadow at the top
  grad(0.25, 0.5, 0.25, 0.3, [[0, 'rgba(70,32,24,0.5)'], [1, 'rgba(0,0,0,0)']]);
}
function paintHair() { // chunky painted locks: dark parting lines between clumps, lit strands, a sheen band (beards too)
  rect(A, 196, 0, 0, 1, 1);
  shade((c) => { // clumps: broad soft bands, alternately lit and shaded
    for (let k = 0; k < 26; k++) { const x = ox + (k / 26) * S + rnd() * 4, w = S / 26 + 2; const gr = c.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); c.fillStyle = gr; c.fillRect(x, oy, w, S); }
  });
  shade((c) => { for (let k = 0; k < 1500; k++) { const x = ox + rnd() * S, y = oy + rnd() * S; c.strokeStyle = rnd() < 0.55 ? `rgba(0,0,0,${0.15 + rnd() * 0.25})` : `rgba(255,255,255,${0.1 + rnd() * 0.2})`; c.lineWidth = 0.8 + rnd() * 1.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (rnd() - 0.5) * 6, y + 12, x + (rnd() - 0.5) * 8, y + 18 + rnd() * 40); c.stroke(); } });
  shade((c) => { const gr = c.createLinearGradient(0, Y(0.74), 0, Y(0.56)); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(ox, Y(0.74), S, Y(0.56) - Y(0.74)); }); // sheen
  grad(0, 1, 0, 0, [[0, 'rgba(255,255,255,0.1)'], [1, 'rgba(0,0,0,0.3)']]);
}
function paintHat(police) {
  if (police) {
    rect(F, '#1a2442', 0, 0, 1, 1); noise(0.15);
    rect(F, '#0d0d0d', 0, 0, 1, 0.2); rect(F, '#0d0d0d', 0.4, 0, 0.6, 0.15);
    rect(F, '#111', 0, 0.3, 1, 0.36);
    paint(F, '#e3c25b', (c) => { c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, r = (k % 2 ? 0.02 : 0.045) * S; c.lineTo(X(0.5) + Math.sin(a) * r, Y(0.5) - Math.cos(a) * r); } c.fill(); });
    return;
  }
  rect(A, 225, 0, 0, 1, 1); noise(0.12);
  for (let k = 1; k < 6; k++) stitch([[k / 6, 1], [k / 6, 0.3]]);
  ell(B, 215, 0.5, 0.6, 0.035, 0.03); // small logo patch on the front
  rect(A, 205, 0, 0.0, 1, 0.12);
}
function paintTrucker() { // mesh-back seed cap: solid front panel with a patch, mesh behind, coloured brim
  rect(B, 238, 0, 0, 1, 1);
  shade((c) => { c.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < S; y += 4) for (let x = (y / 4) % 2 * 2; x < S; x += 4) c.fillRect(ox + x, oy + y, 2, 2); });
  rect(A, 225, 0.32, 0.25, 0.68, 1); noise(0.1); rect(A, 215, 0, 0, 1, 0.16);
  ell(F, '#f4f1e6', 0.5, 0.58, 0.11, 0.08); text('QC SEED', 0.5, 0.6, 0.045, '#2f7a3f', F); paint(F, '#e8c547', (c) => { c.beginPath(); c.ellipse(X(0.5), Y(0.53), 0.02 * S, 0.01 * S, 0, 0, 7); c.fill(); });
  for (let k = 1; k < 6; k++) stitch([[k / 6, 1], [k / 6, 0.3]]);
}
function paintFixed() {
  rect(F, '#1b1c1f', 0, 0.5, 0.5, 1); radial(0.18, 0.85, 0.12, 'rgba(255,255,255,0.25)'); // black plastic / dark lenses
  rect(F, '#7c838a', 0.5, 0.5, 1, 1); // metal
  rect(F, '#a9bccb', 0, 0, 0.5, 0.5); // clear lens / phone glass
  rect(F, '#7a4f2c', 0.5, 0, 1, 0.5); noise(0.15); // wood / cardboard
}
function paintTattoo() {
  // cleared mask (0) = no tattoo; ink is painted with level 102
  const ink = '#1f2b3a';
  for (const [a0, a1] of [ARM_L, ARM_R]) {
    const c = (a0 + a1) / 2;
    for (let k = 0; k < 6; k++) line(F, ink, [[a0 + 0.02, 0.62 - k * 0.04], [c, 0.66 - k * 0.04], [a1 - 0.02, 0.62 - k * 0.04]], 3);
    ell(F, ink, c, 0.4, 0.03, 0.05);
    ell(F, '#8a2131', c, 0.4, 0.016, 0.03);
  }
  line(F, ink, [[0.18, 0.9], [0.24, 0.84], [0.3, 0.86], [0.36, 0.84], [0.42, 0.9]], 3);
}
// the other designs (Phase 10, ACT-24; original, drawn here): torso u 0-0.6 (the chest's middle at 0.3, the back's at the
// wrap 0 / 0.6), arms ARM_L / ARM_R (v 1 at the shoulder); ink in the old-school flash colours
const INK = '#1f2b3a', TRED = '#9a2232', TGRN = '#2f6b3a', TYEL = '#c79a2a', TBLU = '#2f5a8a';
const armMid = ([a0, a1]) => (a0 + a1) / 2;
const TAT_PAINT = [
  function anchors() { for (const A of [ARM_L, ARM_R]) { const c = armMid(A); line(F, INK, [[c, 0.42], [c, 0.22]], 4); line(F, INK, [[c - 0.035, 0.24], [c - 0.02, 0.2], [c, 0.19], [c + 0.02, 0.2], [c + 0.035, 0.24]], 4); line(F, INK, [[c - 0.025, 0.38], [c + 0.025, 0.38]], 4); ell(F, INK, c, 0.44, 0.012, 0.016); line(F, TRED, [[c - 0.04, 0.33], [c + 0.04, 0.3]], 3); } },
  function eagle() { poly(F, INK, [[0.3, 0.86], [0.12, 0.92], [0.06, 0.82], [0.18, 0.8], [0.26, 0.74], [0.3, 0.68], [0.34, 0.74], [0.42, 0.8], [0.54, 0.82], [0.48, 0.92]]); poly(F, TYEL, [[0.3, 0.86], [0.27, 0.8], [0.3, 0.72], [0.33, 0.8]]); ell(F, TRED, 0.3, 0.89, 0.014, 0.014); line(F, TBLU, [[0.1, 0.86], [0.22, 0.83]], 2); line(F, TBLU, [[0.38, 0.83], [0.5, 0.86]], 2); },
  function roses() { for (const A of [ARM_L, ARM_R]) { const c = armMid(A); ell(F, TRED, c, 0.78, 0.035, 0.045); ell(F, '#6e1422', c, 0.78, 0.018, 0.024); line(F, INK, [[c - 0.03, 0.75], [c, 0.79], [c + 0.03, 0.75]], 2); line(F, TGRN, [[c, 0.73], [c - 0.01, 0.62]], 3); poly(F, TGRN, [[c - 0.01, 0.68], [c - 0.05, 0.66], [c - 0.01, 0.65]]); } },
  function tribal() { for (const A of [ARM_L, ARM_R]) { const [a0, a1] = A; for (const v of [0.72, 0.62]) { poly(F, INK, [[a0, v], [a0 + 0.05, v + 0.05], [(a0 + a1) / 2, v], [a1 - 0.05, v + 0.05], [a1, v], [a1, v - 0.03], [a1 - 0.05, v + 0.01], [(a0 + a1) / 2, v - 0.04], [a0 + 0.05, v + 0.01], [a0, v - 0.03]]); } } },
  function qcBack() { for (const [u0, s] of [[0.0, 1], [0.6, -1]]) { const x = (k) => u0 + s * k; line(F, INK, [[x(0.005), 0.86], [x(0.07), 0.86]], 5); } paint(F, INK, (c) => { c.font = `900 ${Math.round(0.11 * S)}px "Barlow Condensed", Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('QC', X(0.04), Y(0.74)); c.fillText('QC', X(0.56), Y(0.74)); }); line(F, TRED, [[0.01, 0.64], [0.08, 0.64]], 3); line(F, TRED, [[0.52, 0.64], [0.59, 0.64]], 3); },
  function swallows() { for (const [u, sgn] of [[0.2, 1], [0.4, -1]]) { poly(F, TBLU, [[u, 0.86], [u + sgn * 0.05, 0.9], [u + sgn * 0.08, 0.86], [u + sgn * 0.05, 0.84], [u + sgn * 0.03, 0.8], [u - sgn * 0.01, 0.82]]); poly(F, TRED, [[u, 0.86], [u - sgn * 0.02, 0.84], [u, 0.83]]); line(F, INK, [[u - sgn * 0.03, 0.81], [u - sgn * 0.05, 0.78]], 2); } },
  function cornVine() { const [a0, a1] = ARM_R, c = (a0 + a1) / 2; line(F, TGRN, [[c, 0.98], [c - 0.03, 0.8], [c + 0.02, 0.6], [c - 0.02, 0.4], [c + 0.01, 0.2]], 4); for (let k = 0; k < 5; k++) { const v = 0.9 - k * 0.16, d = k % 2 ? 1 : -1; poly(F, TGRN, [[c, v], [c + d * 0.06, v - 0.03], [c + d * 0.02, v - 0.05]]); } for (const v of [0.72, 0.4]) { ell(F, TYEL, c + 0.02, v, 0.018, 0.045); line(F, INK, [[c + 0.012, v - 0.03], [c + 0.012, v + 0.03]], 1); } },
  function skulls() { for (const A of [ARM_L, ARM_R]) { const c = armMid(A); ell(F, '#e8e4d6', c, 0.34, 0.04, 0.045); ell(F, INK, c - 0.016, 0.34, 0.01, 0.013); ell(F, INK, c + 0.016, 0.34, 0.01, 0.013); rect(F, '#e8e4d6', c - 0.022, 0.27, c + 0.022, 0.3); for (let k = -1; k <= 1; k++) line(F, INK, [[c + k * 0.012, 0.27], [c + k * 0.012, 0.3]], 1); line(F, INK, [[c - 0.05, 0.22], [c + 0.05, 0.4]], 3); line(F, INK, [[c + 0.05, 0.22], [c - 0.05, 0.4]], 3); } },
];

// the mask at a smaller size: each texel takes the most common level under it (a plain nearest-pixel shrink drops
// every other row of thin print and lines; a filtered shrink would invent in-between levels, i.e. the wrong tint)
const pri = (a) => (a === 0 ? 999 : a); // on a tie the lower level wins: print, lids and trim survive the shrink
const qz = (a) => (a > 229 ? 255 : a > 178 ? 204 : a > 127 ? 153 : a > 51 ? 102 : 0);
function downMask(size, sizeY) {
  const src = m.getImageData(0, 0, SIZE, SIZEY).data, f = SIZE / size, out = new Uint8Array(size * sizeY * 4);
  const sv = [0, 0, 0, 0], off = [0.25, 0.75];
  for (let y = 0; y < sizeY; y++) for (let x = 0; x < size; x++) {
    let n = 0;
    for (const oy_ of off) for (const ox_ of off) sv[n++] = qz(src[(Math.min(SIZEY - 1, Math.floor((y + oy_) * f)) * SIZE + Math.min(SIZE - 1, Math.floor((x + ox_) * f))) * 4]);
    let best = sv[0], bc = 0;
    for (let i = 0; i < 4; i++) { let c = 0; for (let j = 0; j < 4; j++) if (sv[j] === sv[i]) c++; if (c > bc || (c === bc && pri(sv[i]) < pri(best))) { bc = c; best = sv[i]; } }
    out[(y * size + x) * 4] = best;
  }
  return out;
}
export function paintAtlas(size = SIZE) {
  const cv = document.createElement('canvas'), mk = document.createElement('canvas');
  cv.width = mk.width = SIZE; cv.height = mk.height = SIZEY;
  g = cv.getContext('2d'); m = mk.getContext('2d');
  m.fillStyle = '#000'; m.fillRect(0, 0, SIZE, SIZEY);
  g.fillStyle = '#ccc'; g.fillRect(0, 0, SIZE, SIZEY);
  noiseCanvas = makeNoise();
  for (let i = 0; i < FACE.length; i++) { cell(CELL.face(i, false)); paintFace(i, false); cell(CELL.face(i, true)); paintFace(i, true); }
  cell(CELL.trucker); paintTrucker();
  cell(CELL.ski); paintSkiMask(); cell(CELL.tim); paintTimMask(); cell(CELL.mascotFace); paintMascotFace();
  cell(CELL.skin); paintSkin(); cell(CELL.hair); paintHair(); cell(CELL.hat); paintHat(false); cell(CELL.hatPolice); paintHat(true);
  cell(CELL.fixed); paintFixed(); cell(CELL.tattoo); paintTattoo();
  TAT_PAINT.forEach((f, i) => { cell(CELL.tat(i + 2)); f(); });
  const tops = Object.keys(TOP_PAINT);
  tops.forEach((k, i) => { cell(CELL.top(i)); TOP_PAINT[k](); });
  Object.keys(BOT_PAINT).forEach((k, i) => { cell(CELL.bottom(i)); BOT_PAINT[k](); });
  ['sneaker', 'dress', 'boot'].forEach((k, i) => { cell(CELL.shoe(i)); shoe(k); });
  for (const c of [g, m]) { c.save(); c.imageSmoothingEnabled = false; bleed(c, N, ROWS); c.restore(); }
  // combine colour + mask into one RGBA texture (canvas alpha would be premultiplied and lose colour)
  let cw = cv, mw = mk;
  const sizeY = size * ROWS / N;
  if (size !== SIZE) {
    cw = document.createElement('canvas'); mw = document.createElement('canvas'); cw.width = mw.width = size; cw.height = mw.height = sizeY;
    cw.getContext('2d').drawImage(cv, 0, 0, size, sizeY);
  }
  const cd = cw.getContext('2d').getImageData(0, 0, size, sizeY).data, md = size === SIZE ? m.getImageData(0, 0, size, sizeY).data : downMask(size, sizeY);
  const out = new Uint8Array(size * sizeY * 4);
  for (let y = 0; y < sizeY; y++) {
    const src = y * size * 4, dst = (sizeY - 1 - y) * size * 4; // flip: canvas top = v 1
    for (let x = 0; x < size * 4; x += 4) {
      out[dst + x] = cd[src + x]; out[dst + x + 1] = cd[src + x + 1]; out[dst + x + 2] = cd[src + x + 2]; out[dst + x + 3] = qz(md[src + x]);
    }
  }
  const t = new THREE.DataTexture(out, size, sizeY, THREE.RGBAFormat);
  // our own mip chain: colour averaged, the mask by majority (averaged mask levels would pick the wrong tint far off)
  const mips = [{ data: out, width: size, height: sizeY }];
  for (let l = 1; l < 6; l++) {
    const p = mips[l - 1], w = p.width >> 1, h = p.height >> 1, d = new Uint8Array(w * h * 4), sd = p.data, sv = [0, 0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i0 = ((2 * y) * p.width + 2 * x) * 4, i1 = i0 + 4, i2 = i0 + p.width * 4, i3 = i2 + 4, o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) d[o + c] = (sd[i0 + c] + sd[i1 + c] + sd[i2 + c] + sd[i3 + c] + 2) >> 2;
      sv[0] = sd[i0 + 3]; sv[1] = sd[i1 + 3]; sv[2] = sd[i2 + 3]; sv[3] = sd[i3 + 3];
      let best = sv[0], bc = 0;
      for (let i = 0; i < 4; i++) { let c = 0; for (let j = 0; j < 4; j++) if (sv[j] === sv[i]) c++; if (c > bc || (c === bc && pri(sv[i]) < pri(best))) { bc = c; best = sv[i]; } }
      d[o + 3] = best;
    }
    mips.push({ data: d, width: w, height: h });
  }
  t.mipmaps = mips;
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4; t.needsUpdate = true;
  t.userData.debugCanvas = cv;
  return t;
}

// the held props' texture: the dyed cloth (tinted per vertex, rig.js propMesh) on the left, the fixed plastics, metals
// and woods on the right
export function propTexture() {
  const cv = document.createElement('canvas'), mk = document.createElement('canvas'); cv.width = mk.width = 512; cv.height = mk.height = 256;
  g = cv.getContext('2d'); m = mk.getContext('2d'); noiseCanvas ||= makeNoise(); g.fillStyle = '#ccc'; g.fillRect(0, 0, 512, 256);
  ox = oy = 0; paintHat(false); ox = S; paintFixed(); ox = 0;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
