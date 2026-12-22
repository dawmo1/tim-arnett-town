// The scratch-off tickets' printing (src/scratch.js holds the games, src/minigames/scratch.js the scratching): every
// ticket is drawn on a canvas, original art for each game, with what's under the foil printed for real underneath.
//   TW x TH            the ticket's own units
//   spotRects(t)       where each spot of deal(t).spots is: { x, y, w, h, r }
//   drawPaper(g, t, L, serial)   the ticket and everything under the foil
//   drawFoil(g, t)     the foil over the spots; foilOf(t) = its colours (the dust)
//   fonts()            the lettering, loaded (canvas text needs it before it draws)
export const TW = 960, TH = 600;
const IMP = '"Barlow Condensed", "Arial Narrow", sans-serif', ULT = 'Ultra, "Rockwell Extra Bold", Georgia, serif', FAT = '"Abril Fatface", Georgia, serif', SCR = 'Pacifico, "Brush Script MT", cursive', MRK = '"Permanent Marker", "Comic Sans MS", cursive', BC = IMP, TYP = '"Courier New", Courier, monospace';
export const fonts = () => Promise.race([Promise.all(['Ultra', 'Abril Fatface', 'Pacifico', 'Permanent Marker', '600 Barlow Condensed'].map((f) => { const m = /^(\d+) (.*)$/.exec(f); return document.fonts?.load(`${m ? m[1] + ' ' : ''}40px "${m ? m[2] : f}"`).catch(() => {}); })), new Promise((r) => setTimeout(r, 1500))]);

// ---------- small tools ----------
const hash = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const lin = (g, x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const rad = (g, x, y, r, ...c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const box = (g, x, y, w, h, r = 0) => { g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const ell = (g, x, y, a, b, c, rot = 0) => { g.beginPath(); g.ellipse(x, y, a, b, rot, 0, 7); g.fillStyle = c; g.fill(); };
const poly = (g, c, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = c; g.fill(); };
// a line of text no wider than `max`
function fit(g, s, x, y, max, size, font, weight = '', align = 'center') {
  if (!weight && font === IMP) weight = 600; // (the only cut of it the page loads)
  g.textAlign = align; g.textBaseline = 'middle'; g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(s).width; if (w > max) g.font = `${weight} ${size * max / w}px ${font}`;
  g.fillText(s, x, y);
}
// big lettering: a dark block behind, an outline, a gradient face with a shine
function title(g, s, x, y, max, size, font, face, edge, block, o = {}) {
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.skew) g.transform(1, 0, o.skew, 1, 0, 0);
  g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; const wt = font === IMP ? '600 ' : ''; g.font = `${wt}${size}px ${font}`; const w = g.measureText(s).width, z = Math.min(size, size * max / w); g.font = `${wt}${z}px ${font}`; g.lineJoin = 'round';
  const d = o.deep ?? Math.max(4, z * 0.09), lw = o.lw ?? Math.max(4, z * 0.13);
  g.lineWidth = lw + 5; g.strokeStyle = 'rgba(0,0,0,.28)'; g.strokeText(s, d * 0.6, d + 5);
  g.lineWidth = lw; g.strokeStyle = block; g.fillStyle = block; for (let i = d; i > 0; i -= 1) g.strokeText(s, i * 0.35, i);
  g.strokeStyle = edge; g.strokeText(s, 0, 0);
  g.fillStyle = lin(g, 0, -z * 0.5, 0, z * 0.5, ...face); g.fillText(s, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.restore();
}
function rays(g, x, y, n, a, b, r = 1300, off = 0) { g.fillStyle = a; g.fillRect(0, 0, TW, TH); g.fillStyle = b; for (let i = 0; i < n; i++) { const t = (i + off) / n * 6.2832, d = 3.1416 / n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); g.lineTo(x + Math.cos(t + d) * r, y + Math.sin(t + d) * r); g.fill(); } }
function halftone(g, x, y, w, h, c, step = 11) { g.fillStyle = c; for (let j = 0; j * step < h; j++) for (let i = 0; i * step < w; i++) { const r = step * 0.42 * (1 - j * step / h); if (r > 0.4) { g.beginPath(); g.arc(x + (i + (j % 2) / 2) * step, y + j * step, r, 0, 7); g.fill(); } } }
function burst(g, x, y, r, n, fill, edge, k = 0.8) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * 3.1416, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); } }
// the "win up to" flash every ticket has
function flash(g, x, y, r, amt, a, b, ink, rot = -0.12) {
  g.save(); g.translate(x, y); g.rotate(rot); burst(g, 3, 6, r, 18, 'rgba(0,0,0,.3)'); burst(g, 0, 0, r, 18, a, b);
  g.fillStyle = ink; fit(g, 'WIN UP TO', 0, -r * 0.34, r * 1.2, r * 0.25, BC, 600); fit(g, '$' + amt.toLocaleString('en-US'), 0, r * 0.06, r * 1.45, r * 0.5, IMP); fit(g, 'TOP PRIZE', 0, r * 0.44, r, r * 0.19, BC, 600); g.restore();
}
const money = (n) => '$' + n.toLocaleString('en-US');
const cash = (n) => (n >= 1e6 ? `$${n / 1e6} MILLION` : money(n));

// ---------- pictures ----------
function cob(g, x, y, k, rot = 0) { // the corn with sunglasses
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k);
  for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.beginPath(); g.moveTo(6, 150); g.bezierCurveTo(120, 120, 118, 0, 96, -62); g.bezierCurveTo(60, -10, 66, 70, 6, 150); g.fillStyle = lin(g, 0, -60, 110, 150, '#8ed04a', '#2f8a2c', '#17601f'); g.fill(); g.strokeStyle = '#0f3d14'; g.lineWidth = 5; g.stroke(); g.beginPath(); g.moveTo(22, 128); g.quadraticCurveTo(86, 70, 92, -30); g.strokeStyle = 'rgba(220,255,170,.5)'; g.lineWidth = 3; g.stroke(); g.restore(); }
  const body = () => { g.beginPath(); g.moveTo(0, -152); g.bezierCurveTo(66, -140, 66, 80, 0, 150); g.bezierCurveTo(-66, 80, -66, -140, 0, -152); };
  body(); g.fillStyle = '#f0a81c'; g.fill(); g.save(); body(); g.clip();
  for (let j = 0; j < 20; j++) for (let i = -3; i <= 3; i++) { const cx = i * 17 * (1 - Math.abs(i) * 0.02), cy = -146 + j * 15.5 + Math.abs(i) * 3; g.beginPath(); g.roundRect(cx - 7.6, cy, 15.2, 13.4, 5); g.fillStyle = i < 0 ? '#ffe36a' : i < 2 ? '#ffd23a' : '#f7b526'; g.fill(); ell(g, cx - 2.6, cy + 4, 3, 2.2, 'rgba(255,255,255,.75)'); }
  g.fillStyle = lin(g, -60, 0, 60, 0, 'rgba(255,255,255,.18)', 'rgba(255,255,255,0)', 'rgba(150,70,0,.45)'); g.fillRect(-70, -160, 140, 320); g.restore();
  body(); g.strokeStyle = '#6b3a05'; g.lineWidth = 5; g.stroke();
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, -148); g.quadraticCurveTo(-34 + i * 8, -190 - (i % 3) * 12, -46 + i * 12, -172 - (i % 2) * 20); g.strokeStyle = i % 2 ? '#c98a2c' : '#8a5516'; g.lineWidth = 3.4; g.stroke(); }
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s < 0 ? -60 : 5, -62, 55, 36, [6, 6, 20, 20]); g.fillStyle = lin(g, 0, -62, 0, -26, '#101218', '#3a4258'); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 4; g.stroke(); poly(g, 'rgba(255,255,255,.55)', (s < 0 ? -50 : 15), -56, (s < 0 ? -36 : 29), -56, (s < 0 ? -46 : 19), -34, (s < 0 ? -54 : 11), -40); }
  g.fillStyle = '#000'; g.fillRect(-8, -58, 16, 7);
  g.beginPath(); g.moveTo(-32, 4); g.quadraticCurveTo(0, 42, 34, -2); g.quadraticCurveTo(0, 20, -32, 4); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#6b3a05'; g.lineWidth = 4; g.stroke();
  g.restore();
}
function wreck(g, x, y, k) { // a small car nose down in a pothole
  g.save(); g.translate(x, y); g.scale(k, k);
  ell(g, 74, 62, 104, 26, '#17181b'); ell(g, 74, 58, 92, 20, '#050506'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; poly(g, '#4a4d54', 74 + Math.cos(a) * 100, 61 + Math.sin(a) * 24, 74 + Math.cos(a + 0.3) * 112, 61 + Math.sin(a + 0.3) * 27, 74 + Math.cos(a + 0.42) * 94, 61 + Math.sin(a + 0.42) * 22); }
  g.save(); g.rotate(0.3); g.translate(-10, -20);
  g.beginPath(); g.moveTo(-124, 30); g.bezierCurveTo(-134, -10, -110, -18, -84, -20); g.bezierCurveTo(-62, -62, -30, -66, 10, -64); g.bezierCurveTo(44, -62, 58, -40, 72, -18); g.bezierCurveTo(116, -14, 124, 0, 120, 30); g.closePath(); g.fillStyle = lin(g, 0, -66, 0, 34, '#ff7a5c', '#d6281e', '#7d0f12'); g.fill(); g.strokeStyle = '#2a0507'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
  poly(g, '#bfe6f7', -70, -20, -52, -48, -14, -52, -14, -20); poly(g, '#9fd2ea', -4, -20, -4, -52, 18, -51, 38, -38, 50, -20); g.strokeStyle = '#2a0507'; g.lineWidth = 4; g.strokeRect(-9, -52, 1, 50);
  ell(g, 112, 2, 9, 7, '#fff3b0'); ell(g, -120, 2, 6, 8, '#ff5a4a');
  for (const wx of [-72, 70]) { ell(g, wx, 32, 28, 28, '#15161a'); ell(g, wx, 32, 15, 15, '#c9ced6'); ell(g, wx, 32, 6, 6, '#5a606a'); }
  g.restore();
  for (let i = 0; i < 4; i++) { g.save(); g.translate(150 + i * 4, -36 - i * 26); g.rotate(i); g.fillStyle = '#c9ced6'; g.fillRect(-7, -7, 14, 14); g.restore(); }
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; for (const [a, b, c, d] of [[128, 20, 156, 2], [118, 2, 134, -26], [134, 40, 170, 34]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  g.restore();
}
function cone(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, k); poly(g, '#ff6a13', -26, 40, -8, -44, 8, -44, 26, 40); poly(g, '#fff', -18.5, 6, -14, -14, 14, -14, 18.5, 6); poly(g, '#ff8f3f', -26, 40, -8, -44, -2, -44, -10, 40); box(g, -38, 38, 76, 12, 4); g.fillStyle = '#d94c00'; g.fill(); g.restore(); }
function sandwich(g, x, y, k) { // the loose meat sandwich
  g.save(); g.translate(x, y); g.scale(k, k);
  ell(g, 0, 98, 152, 30, 'rgba(0,0,0,.35)'); ell(g, 0, 90, 146, 28, '#f7f3ea'); ell(g, 0, 86, 126, 22, '#e2dccd');
  g.beginPath(); g.roundRect(-104, 42, 208, 44, [12, 12, 34, 34]); g.fillStyle = lin(g, 0, 40, 0, 88, '#e8a850', '#b5691f'); g.fill(); g.strokeStyle = '#4a2408'; g.lineWidth = 5; g.stroke();
  for (let i = 0; i < 90; i++) { const a = hash(i), b = hash(i + 200); ell(g, -118 + a * 236, 14 + b * 36 - Math.abs(a - 0.5) * 14, 9 + hash(i + 9) * 7, 7 + hash(i + 31) * 4, ['#7a3d1c', '#9a5429', '#5f2c12', '#b3683a'][i % 4], a * 3); }
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, a = 112 + hash(i) * 46; ell(g, s * a, 82 + hash(i + 3) * 14, 8, 6, i % 3 ? '#8a4a24' : '#5f2c12', i); }
  g.strokeStyle = '#f7f1dc'; g.lineWidth = 5; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-78 + i * 38, 14 + (i % 2) * 6, 13, 0.3, 2.9); g.stroke(); }
  for (const px of [-52, 22, 74]) { ell(g, px, 6, 25, 9, '#3f7d22'); ell(g, px, 4, 19, 6, '#8cbf45'); }
  g.beginPath(); g.moveTo(-112, 2); g.bezierCurveTo(-120, -96, 120, -96, 112, 2); g.quadraticCurveTo(0, 18, -112, 2); g.fillStyle = lin(g, 0, -78, 0, 10, '#ffd98a', '#e39a3c', '#b8681c'); g.fill(); g.strokeStyle = '#4a2408'; g.lineWidth = 5; g.stroke();
  for (let i = 0; i < 26; i++) { const a = hash(i + 50) * 2 - 1, b = hash(i + 90); ell(g, a * 82, -58 + b * 38 + a * a * 22, 5.5, 3.2, '#fff3cf', a); }
  for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * 40, -94); g.bezierCurveTo(i * 40 + 22, -114, i * 40 - 18, -128, i * 40 + 6, -152); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 6; g.lineCap = 'round'; g.stroke(); }
  g.restore();
}
function catfish(g, x, y, k, crown = true) { // the kingpin
  g.save(); g.translate(x, y); g.scale(k, k);
  poly(g, '#3f5a63', 118, -6, 188, -62, 172, 0, 190, 58);
  g.beginPath(); g.moveTo(-138, 6); g.bezierCurveTo(-128, -74, -10, -86, 60, -44); g.bezierCurveTo(96, -24, 120, -12, 134, -4); g.bezierCurveTo(116, 24, 60, 52, -10, 58); g.bezierCurveTo(-90, 64, -140, 44, -138, 6); g.fillStyle = lin(g, 0, -80, 0, 62, '#7fa5ad', '#4a6d78', '#d9d3bd', '#f2ead0'); g.fill(); g.strokeStyle = '#13232a'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
  poly(g, '#3f5a63', 6, -66, 42, -108, 58, -46); poly(g, '#3f5a63', -4, 52, 30, 88, 44, 42); g.strokeStyle = '#13232a'; g.lineWidth = 4; for (const p of [[6, -66, 42, -108, 58, -46], [-4, 52, 30, 88, 44, 42]]) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.stroke(); }
  for (let i = 0; i < 16; i++) ell(g, -40 + hash(i) * 140, -48 + hash(i + 40) * 44, 5, 3.6, 'rgba(19,35,42,.4)');
  g.beginPath(); g.moveTo(-136, 14); g.quadraticCurveTo(-96, 40, -58, 18); g.stroke();
  ell(g, -86, -22, 15, 14, '#fff8dc'); ell(g, -90, -20, 7, 8, '#111'); g.beginPath(); g.moveTo(-108, -40); g.lineTo(-68, -30); g.lineWidth = 8; g.stroke();
  g.lineWidth = 5; g.lineCap = 'round'; for (const [ax, ay, bx, by, cx, cy] of [[-132, 0, -186, -30, -196, 18], [-126, 26, -168, 66, -196, 52], [-104, 34, -120, 88, -152, 96], [-84, 34, -76, 92, -104, 112]]) { g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(bx, by, cx, cy); g.stroke(); }
  g.strokeStyle = '#e8d9a0'; g.lineWidth = 12; g.beginPath(); g.arc(-88, 40, 0.1, 0, 1); g.stroke();
  g.save(); g.translate(-52, -16); g.rotate(0.1); g.beginPath(); g.roundRect(-104, 30, 54, 13, 5); g.fillStyle = '#6a3d1c'; g.fill(); g.fillStyle = '#ff7a2a'; g.fillRect(-108, 31, 8, 11); g.restore();
  if (crown) { g.save(); g.translate(-56, -74); g.rotate(-0.16); g.beginPath(); g.moveTo(-44, 12); g.lineTo(-52, -40); g.lineTo(-24, -14); g.lineTo(0, -50); g.lineTo(24, -14); g.lineTo(52, -40); g.lineTo(44, 12); g.closePath(); g.fillStyle = lin(g, 0, -50, 0, 14, '#fff3a8', '#f5bf2a', '#b87a08'); g.fill(); g.strokeStyle = '#4a2d00'; g.lineWidth = 5; g.stroke(); for (const [a, c] of [[-22, '#e0304a'], [0, '#2f8fe0'], [22, '#e0304a']]) ell(g, a, 0, 6, 6, c); for (const a of [-52, 0, 52]) ell(g, a, a ? -42 : -52, 6, 6, '#fff0a0'); g.restore(); }
  g.restore();
}
function skyline(g, x, y, w, c, k = 1) { g.fillStyle = c; let q = x, i = 0; while (q < x + w) { const bw = 20 + hash(i + 3) * 34, bh = (30 + hash(i + 70) * 90) * k; g.fillRect(q, y - bh, bw, bh); if (i % 4 === 1) g.fillRect(q + bw / 2 - 2, y - bh - 24, 4, 24); if (i % 5 === 2) poly(g, c, q, y - bh, q + bw / 2, y - bh - 22, q + bw, y - bh); q += bw + 3; i++; } }
function arches(g, x, y, k, c) { g.strokeStyle = c; g.lineWidth = 9 * k; for (const a of [0, 1]) { g.beginPath(); g.ellipse(x + a * 190 * k, y, 86 * k, 96 * k, 0, Math.PI, 0); g.stroke(); g.lineWidth = 2.5 * k; for (let i = -3; i <= 3; i++) { const dx = i * 24 * k, hy = 96 * k * Math.sqrt(1 - (dx / (86 * k)) ** 2); g.beginPath(); g.moveTo(x + a * 190 * k + dx, y - hy); g.lineTo(x + a * 190 * k + dx, y); g.stroke(); } g.lineWidth = 9 * k; } g.fillStyle = c; g.fillRect(x - 130 * k, y - 5 * k, 450 * k, 11 * k); }
function mayor(g, x, y, r) { // the Mayor on a gold coin
  ell(g, x + 3, y + 8, r, r, 'rgba(0,0,0,.45)'); ell(g, x, y, r, r, lin(g, x - r, y - r, x + r, y + r, '#fff4b8', '#e0a92a', '#8a5a08', '#ffdf7a')); g.strokeStyle = '#5a3a02'; g.lineWidth = r * 0.03; g.beginPath(); g.arc(x, y, r * 0.86, 0, 7); g.stroke();
  for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93); g.lineTo(x + Math.cos(a) * r * 0.99, y + Math.sin(a) * r * 0.99); g.lineWidth = r * 0.02; g.stroke(); }
  g.save(); g.translate(x, y + r * 0.06); g.scale(r / 100, r / 100); const D = '#6b4604', M = '#c48a18', H = '#ffe99a';
  g.beginPath(); g.moveTo(-58, 74); g.bezierCurveTo(-54, 40, -26, 34, -14, 30); g.lineTo(16, 30); g.bezierCurveTo(30, 34, 54, 40, 60, 74); g.arc(0, -5, 85, 1.080, 2.060); g.closePath(); g.fillStyle = M; g.fill(); g.strokeStyle = D; g.lineWidth = 3; g.stroke();
  poly(g, H, -14, 32, 0, 52, 14, 32, 6, 28, -6, 28); poly(g, D, -4, 44, 4, 44, 7, 74, 0, 80, -7, 74);
  g.beginPath(); g.moveTo(-30, -22); g.bezierCurveTo(-32, 14, -18, 34, 0, 36); g.bezierCurveTo(18, 34, 32, 14, 30, -22); g.bezierCurveTo(28, -50, -28, -50, -30, -22); g.fillStyle = '#e9b840'; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-33, -14); g.bezierCurveTo(-42, -56, -10, -66, 8, -60); g.bezierCurveTo(34, -62, 40, -34, 33, -14); g.bezierCurveTo(28, -34, 14, -38, 4, -38); g.bezierCurveTo(-14, -36, -28, -34, -33, -14); g.fillStyle = D; g.fill();
  for (const s of [-1, 1]) { ell(g, s * 12, -10, 5, 3.6, '#fff6cf'); ell(g, s * 12, -10, 2.4, 2.8, D); g.beginPath(); g.moveTo(s * 5, -19); g.lineTo(s * 20, -21); g.lineWidth = 4; g.stroke(); }
  g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, -8); g.lineTo(-4, 5); g.lineTo(3, 6); g.stroke(); g.beginPath(); g.moveTo(-14, 13); g.quadraticCurveTo(0, 28, 15, 12); g.closePath(); g.fillStyle = '#fffbe6'; g.fill(); g.stroke(); g.restore();
}
// under the foil: Loose Meat Loot's symbols and the cities
const FOOD = ['BUN', 'PICKLE', 'ONION', 'SPOON', 'ROOT BEER', 'NAPKIN', 'SKILLET'];
function food(g, i, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineWidth = 2.6; g.strokeStyle = '#1b1108'; g.lineJoin = g.lineCap = 'round';
  const st = (c) => { g.fillStyle = c; g.fill(); g.stroke(); };
  if (i === 0) { g.beginPath(); g.moveTo(-22, 0); g.bezierCurveTo(-24, -26, 24, -26, 22, 0); g.closePath(); st('#e8a24a'); g.beginPath(); g.roundRect(-23, 3, 46, 6, 3); st('#7a3d1c'); g.beginPath(); g.roundRect(-21, 11, 42, 10, [2, 2, 9, 9]); st('#d38a34'); for (const a of [-10, 0, 10]) ell(g, a, -11 + Math.abs(a) * 0.3, 2.2, 1.4, '#fff3cf'); }
  if (i === 1) { g.rotate(-0.6); g.beginPath(); g.roundRect(-24, -9, 48, 18, 9); st('#5f9e2f'); for (const a of [-14, -5, 5, 14]) ell(g, a, (a % 2) * 3 - 1, 2, 2, '#b9dd7a'); }
  if (i === 2) { g.beginPath(); g.moveTo(0, -24); g.bezierCurveTo(6, -14, 24, -8, 22, 8); g.bezierCurveTo(20, 24, -20, 24, -22, 8); g.bezierCurveTo(-24, -8, -6, -14, 0, -24); st('#f3e6f2'); for (const a of [8, 15]) { g.beginPath(); g.ellipse(0, 6, a, 14, 0, -1.4, 1.4); g.strokeStyle = '#a46aa0'; g.stroke(); g.beginPath(); g.ellipse(0, 6, a, 14, 0, 1.75, 4.5); g.stroke(); } }
  if (i === 3) { g.rotate(0.7); g.beginPath(); g.roundRect(-3, -4, 6, 30, 3); st('#c3cad2'); g.beginPath(); g.ellipse(0, -13, 10, 13, 0, 0, 7); st('#dfe5ea'); ell(g, -3, -16, 3, 5, '#fff'); }
  if (i === 4) { g.beginPath(); g.roundRect(12, -10, 13, 20, 6); g.stroke(); g.beginPath(); g.roundRect(-17, -16, 32, 37, 4); st('#6b3413'); g.beginPath(); g.arc(-10, -17, 7, 0, 7); g.arc(0, -20, 8, 0, 7); g.arc(9, -17, 7, 0, 7); g.fillStyle = '#fff8e8'; g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-12, -8, 5, 24); }
  if (i === 5) { g.beginPath(); g.moveTo(-20, -18); g.lineTo(20, -18); g.lineTo(16, 20); g.lineTo(6, 14); g.lineTo(-4, 22); g.lineTo(-20, 16); g.closePath(); st('#fdfdf8'); g.strokeStyle = '#d8362c'; g.lineWidth = 3; for (const a of [-10, 0, 10]) { g.beginPath(); g.moveTo(a, -16); g.lineTo(a, 10); g.stroke(); } }
  if (i === 6) { g.beginPath(); g.roundRect(14, -4, 22, 8, 3); st('#2a2b30'); g.beginPath(); g.ellipse(-6, 0, 22, 19, 0, 0, 7); st('#3a3c43'); ell(g, -6, 0, 16, 13, '#15161a'); for (let j = 0; j < 7; j++) ell(g, -14 + hash(j) * 16, -6 + hash(j + 5) * 12, 3.6, 2.8, '#9a5429'); }
  g.restore();
}
const CITY = ['DAVENPORT', 'BETTENDORF', 'ROCK ISLAND', 'MOLINE', '5TH CITY'];
function city(g, i, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineWidth = 3; g.lineCap = g.lineJoin = 'round';
  if (i === 0) { g.strokeStyle = '#c2352b'; g.beginPath(); g.arc(0, -4, 20, 0, 7); g.stroke(); for (let j = 0; j < 8; j++) { const a = j / 8 * 6.2832; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, -4); g.lineTo(Math.cos(a) * 20, -4 + Math.sin(a) * 20); g.stroke(); ell(g, Math.cos(a) * 20, -4 + Math.sin(a) * 20, 3.4, 3.4, ['#f0b020', '#2f7de1'][j % 2]); } g.lineWidth = 3; g.beginPath(); g.moveTo(-14, 24); g.lineTo(0, -4); g.lineTo(14, 24); g.stroke(); }
  if (i === 1) { g.strokeStyle = '#2f6fb3'; g.lineWidth = 4; for (const a of [-13, 13]) { g.beginPath(); g.ellipse(a, 14, 12, 28, 0, Math.PI, 0); g.stroke(); } g.lineWidth = 1.5; for (let a = -24; a <= 24; a += 5) { g.beginPath(); g.moveTo(a, 14); g.lineTo(a, 4 - Math.abs((Math.abs(a) - 13)) * -0.6 - 8); g.stroke(); } g.fillStyle = '#2f6fb3'; g.fillRect(-30, 12, 60, 5); g.strokeStyle = '#7fc4ea'; g.lineWidth = 2.5; g.beginPath(); for (let a = -28; a <= 28; a += 2) g.lineTo(a, 23 + Math.sin(a * 0.5) * 1.8); g.stroke(); }
  if (i === 2) { g.fillStyle = '#cdb98f'; g.fillRect(-11, -12, 22, 36); g.fillStyle = '#8a6f43'; g.fillRect(-14, 20, 28, 5); poly(g, '#5a6b4a', -15, -12, 0, -30, 15, -12); ell(g, 0, -2, 7.5, 7.5, '#fff'); g.strokeStyle = '#3a2c12'; g.lineWidth = 1.8; g.beginPath(); g.arc(0, -2, 7.5, 0, 7); g.moveTo(0, -7); g.lineTo(0, -2); g.lineTo(4, 0); g.stroke(); }
  if (i === 3) { ell(g, -12, 10, 14, 14, '#1b1b1b'); ell(g, -12, 10, 7, 7, '#f2c21b'); ell(g, 17, 16, 8, 8, '#1b1b1b'); ell(g, 17, 16, 3.6, 3.6, '#f2c21b'); g.fillStyle = '#2f8a3a'; g.fillRect(-6, -6, 28, 14); g.fillRect(-18, -24, 4, 22); g.fillRect(4, -24, 4, 22); g.fillRect(-21, -26, 32, 5); g.fillStyle = '#444'; g.fillRect(16, -18, 3, 13); }
  if (i === 4) { burst(g, 0, 0, 30, 14, '#ffc62e', '#b36a00', 0.76); g.fillStyle = '#8a1030'; fit(g, '5', 0, 2, 40, 34, ULT); }
  g.restore();
}
const SUIT = ['♠', '♥', '♣', '♦'], FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
function card(g, x, y, w, h, n, su, him) {
  box(g, x, y, w, h, 7); g.fillStyle = him ? '#f3e2b4' : '#fff'; g.fill(); g.strokeStyle = '#3a2a08'; g.lineWidth = 2; g.stroke();
  g.fillStyle = su % 2 ? '#c81e2c' : '#17171c'; const s = FACE[n] || String(n); fit(g, s, x + w / 2, y + h * 0.36, w * 0.8, h * 0.5, FAT); g.font = `${h * 0.3}px Arial, sans-serif`; g.textAlign = 'center'; g.fillText(SUIT[su], x + w / 2, y + h * 0.77);
}
const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'], TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY'];
const word = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));

// ---------- where the spots are (the order deal() makes them in) ----------
const grid = (x, y, nx, ny, w, h, gx, gy, r = 10) => Array.from({ length: nx * ny }, (_, i) => ({ x: x + (i % nx) * (w + gx), y: y + Math.floor(i / nx) * (h + gy), w, h, r }));
const RECTS = {
  corn: () => grid(424, 176, 3, 3, 160, 108, 12, 12, 14),
  pothole: () => [...[0, 1, 2].map((i) => ({ x: 548 + i * 128, y: 128, w: 96, h: 96, r: 48 })), ...grid(330, 292, 5, 2, 112, 118, 10, 12, 12)],
  meat: () => Array.from({ length: 5 }, (_, j) => [0, 1, 2, 3].map((i) => ({ x: i < 3 ? 420 + i * 96 : 736, y: 158 + j * 77, w: i < 3 ? 88 : 184, h: 68, r: 10 }))).flat(),
  fifth: () => [...grid(284, 190, 4, 3, 118, 112, 10, 11, 12), { x: 816, y: 312, w: 116, h: 116, r: 58 }],
  catfish: () => [...[0, 1, 2, 3].map((i) => ({ x: 420 + i * 104, y: 132, w: 84, h: 84, r: 42 })), ...grid(281, 264, 5, 3, 100, 88, 8, 8, 10), { x: 836, y: 306, w: 104, h: 196, r: 14 }],
  gold: () => [...Array.from({ length: 6 }, (_, k) => { const x = 330 + (k % 2) * 246, y = 158 + Math.floor(k / 2) * 126; return [{ x: x + 10, y: y + 26, w: 62, h: 82, r: 8 }, { x: x + 82, y: y + 26, w: 62, h: 82, r: 8 }, { x: x + 152, y: y + 40, w: 76, h: 54, r: 8 }]; }).flat(), { x: 832, y: 292, w: 108, h: 108, r: 54 }],
};
const cached = {};
export const spotRects = (t) => cached[t.id] || (cached[t.id] = RECTS[t.id]());

// ---------- the paper ----------
const panel = (g, x, y, w, h, fill, edge, r = 16) => { box(g, x + 2, y + 5, w, h, r); g.fillStyle = 'rgba(0,0,0,.25)'; g.fill(); box(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); g.strokeStyle = edge; g.lineWidth = 4; g.stroke(); };
const ART = {
  corn(g, t) {
    rays(g, 205, 330, 22, '#1f9a4a', '#35b85c'); halftone(g, 0, 0, TW, 260, 'rgba(255,240,120,.35)');
    g.fillStyle = lin(g, 0, 470, 0, 600, '#0f6a34', '#07401f'); g.beginPath(); g.moveTo(0, 520); g.quadraticCurveTo(240, 440, 480, 520); g.quadraticCurveTo(720, 590, 960, 500); g.lineTo(960, 600); g.lineTo(0, 600); g.fill();
    for (let i = 0; i < 40; i++) { const x = i * 25 + hash(i) * 12, y = 520 + hash(i + 8) * 30; g.strokeStyle = i % 2 ? '#2f9a3f' : '#1c7a35'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y + 70); g.quadraticCurveTo(x + 4, y + 20, x + (hash(i + 5) - 0.5) * 40, y - 6); g.stroke(); }
    cob(g, 200, 350, 1.18, -0.1);
    title(g, 'CORN CASH', 545, 78, 740, 128, ULT, ['#fff9c4', '#ffe14d', '#ff9d0a'], '#7a2a02', '#3a1300', { rot: -0.03 });
    panel(g, 408, 160, 536, 380, '#fff8dc', '#ffd23a', 20); flash(g, 96, 130, 92, 5000, '#ffe14d', '#c8201a', '#c8201a', -0.2);
  },
  pothole(g, t) {
    g.fillStyle = lin(g, 0, 0, 0, TH, '#4a4e57', '#2a2c32'); g.fillRect(0, 0, TW, TH); for (let i = 0; i < 1500; i++) { g.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.18)'; g.fillRect(hash(i + 1) * TW, hash(i + 7) * TH, 2.5, 2); }
    g.save(); g.translate(0, 0); for (const y of [0, TH - 26]) { g.save(); box(g, 0, y, TW, 26); g.clip(); for (let i = -2; i < 50; i++) poly(g, i % 2 ? '#111' : '#ffcc18', i * 26, y, i * 26 + 26, y, i * 26 + 4, y + 26, i * 26 - 22, y + 26); g.restore(); } g.restore();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); let x = 20 + k * 200, y = 40; g.moveTo(x, y); for (let i = 0; i < 9; i++) { x += (hash(k * 9 + i) - 0.4) * 60; y += 30 + hash(k + i) * 40; g.lineTo(x, y); } g.stroke(); }
    wreck(g, 142, 430, 1.05); cone(g, 44, 500, 0.9); cone(g, 292, 262, 0.7);
    title(g, 'POTHOLE', 24, 74, 470, 128, IMP, ['#fff', '#ffe14d', '#ffb300'], '#111', '#000', { align: 'left', skew: -0.08 });
    title(g, 'PAYDAY', 26, 172, 420, 116, IMP, ['#b9ff9a', '#4fd34a', '#1a9a2e'], '#0b2b0e', '#041207', { align: 'left', skew: -0.08 });
    panel(g, 520, 44, 416, 196, '#1f7a3f', '#fff', 14); g.fillStyle = '#fff'; fit(g, 'CITY LIST', 728, 82, 380, 46, BC, 600); fit(g, 'WINNING NUMBERS', 728, 111, 380, 20, BC, 600);
    panel(g, 314, 252, 622, 300, '#f4f2ea', '#ffcc18', 14); g.fillStyle = '#222'; fit(g, 'YOUR POTHOLES', 625, 273, 580, 27, BC, 600);
    flash(g, 78, 282, 78, 25000, '#ffcc18', '#111', '#111', -0.16);
  },
  meat(g, t) {
    const s = 46; for (let j = 0; j * s < TH; j++) for (let i = 0; i * s < TW; i++) { g.fillStyle = (i + j) % 2 ? '#d8362c' : '#fff3e2'; g.fillRect(i * s, j * s, s, s); } g.fillStyle = rad(g, 480, 300, 700, 'rgba(120,10,0,0)', 'rgba(70,5,0,.55)'); g.fillRect(0, 0, TW, TH);
    panel(g, 18, 16, 924, 122, '#7d1414', '#ffd98a', 22); title(g, 'Loose Meat Loot', 480, 68, 860, 92, SCR, ['#fff8dc', '#ffe08a', '#ffb83a'], '#3a0a05', '#1c0402');
    sandwich(g, 206, 372, 1.18); panel(g, 404, 146, 534, 400, '#fff8ea', '#7d1414', 18); flash(g, 96, 214, 80, 50000, '#ffd23a', '#7d1414', '#7d1414', -0.18);
    g.fillStyle = '#7d1414'; for (let j = 0; j < 5; j++) { g.save(); g.translate(413, 192 + j * 77); g.rotate(-Math.PI / 2); fit(g, `ORDER ${j + 1}`, 0, 0, 66, 15, BC, 600); g.restore(); g.fillStyle = '#7d1414'; }
    panel(g, 34, 498, 344, 50, '#fff8ea', '#7d1414', 25); g.fillStyle = '#7d1414'; fit(g, t.tag.toUpperCase(), 206, 524, 318, 24, BC, 600);
  },
  fifth(g, t) {
    g.fillStyle = lin(g, 0, 0, 0, TH, '#1a0d4a', '#5a1a7a', '#e0457a', '#ffb347'); g.fillRect(0, 0, TW, TH); for (let i = 0; i < 90; i++) ell(g, hash(i) * TW, hash(i + 50) * 230, 1.2 + hash(i + 9), 1.2 + hash(i + 9), `rgba(255,255,255,${0.3 + hash(i + 3) * 0.6})`);
    ell(g, 150, 380, 116, 116, lin(g, 0, 264, 0, 496, '#fff3a0', '#ff8a3a')); skyline(g, 0, 500, 960, '#3a1050', 1.3); skyline(g, 0, 512, 960, '#1d0a33', 0.9); arches(g, 60, 512, 0.7, '#14062a');
    g.fillStyle = lin(g, 0, 510, 0, 600, '#2a1a6a', '#0d0726'); g.fillRect(0, 510, TW, 90); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,190,110,.35)'; g.fillRect(hash(i) * TW, 516 + hash(i + 9) * 76, 20 + hash(i + 4) * 50, 2); }
    title(g, 'THE', 92, 52, 120, 52, FAT, ['#fff', '#ffe3a0'], '#2a0a3a', '#14041f'); title(g, 'FIFTH CITY', 520, 82, 720, 128, FAT, ['#fff6c0', '#ffcf3a', '#ff8a1a'], '#3a0a4a', '#1a0426');
    g.fillStyle = '#ffe9c0'; fit(g, t.tag.toUpperCase(), 520, 160, 640, 24, BC, 600);
    panel(g, 270, 178, 526, 374, '#fff6e4', '#ffcf3a', 18); panel(g, 802, 250, 144, 206, '#8a1030', '#ffcf3a', 18); g.fillStyle = '#fff'; fit(g, 'MULTIPLIER', 874, 280, 128, 26, BC, 600); fit(g, 'TIMES ALL PRIZES', 874, 442, 126, 16, BC, 600);
    flash(g, 108, 212, 84, 150000, '#fff', '#8a1030', '#8a1030', -0.14);
  },
  catfish(g, t) {
    g.fillStyle = lin(g, 0, 0, 0, TH, '#0d5a74', '#0a3a52', '#04182a'); g.fillRect(0, 0, TW, TH); for (let i = 0; i < 12; i++) { poly(g, 'rgba(160,240,255,.07)', i * 95 - 40, 0, i * 95 + 20, 0, i * 95 - 90, TH, i * 95 - 220, TH); } for (let i = 0; i < 46; i++) { const r = 2 + hash(i) * 9; g.beginPath(); g.arc(hash(i + 5) * TW, hash(i + 60) * TH, r, 0, 7); g.strokeStyle = 'rgba(190,240,255,.4)'; g.lineWidth = 1.5; g.stroke(); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? '#0f6a5a' : '#0a4a45'; g.lineWidth = 9; g.lineCap = 'round'; const x = i * 40; g.beginPath(); g.moveTo(x, 610); g.bezierCurveTo(x + 24, 570, x - 24, 540, x + 6, 500 - hash(i) * 30); g.stroke(); }
    catfish(g, 160, 436, 0.76); title(g, 'CATFISH KINGPIN', 480, 66, 890, 112, ULT, ['#fffbd0', '#ffd84a', '#d98a08'], '#04182a', '#010810');
    panel(g, 270, 122, 550, 106, '#c79a22', '#fff0a8', 16); g.fillStyle = '#241500'; g.textAlign = 'center'; fit(g, 'KINGPIN', 346, 160, 128, 34, BC, 600); fit(g, 'NUMBERS', 346, 190, 128, 34, BC, 600);
    panel(g, 270, 236, 551, 316, '#eef6f2', '#c79a22', 16); g.fillStyle = '#0a3a52'; fit(g, 'YOUR LINES', 545, 251, 400, 20, BC, 600);
    panel(g, 826, 236, 124, 316, '#7a1020', '#c79a22', 16); g.fillStyle = '#fff'; fit(g, 'BONUS', 888, 264, 108, 30, BC, 600); fit(g, 'CATCH', 888, 290, 108, 24, BC, 600); fit(g, 'PAYS ON ITS OWN', 888, 526, 108, 17, BC, 600);
    flash(g, 122, 222, 88, 500000, '#ffd84a', '#7a1020', '#7a1020', -0.12);
  },
  gold(g, t) {
    g.fillStyle = lin(g, 0, 0, TW, TH, '#17120a', '#3a2a0c', '#120d06'); g.fillRect(0, 0, TW, TH); g.strokeStyle = 'rgba(230,185,80,.13)'; g.lineWidth = 1.5; for (let i = 0; i < 38; i++) for (const s of [1, -1]) { g.beginPath(); for (let x = 0; x <= TW; x += 16) g.lineTo(x, 300 + s * Math.sin(x * 0.012 + i * 0.165) * (40 + i * 7)); g.stroke(); }
    const G = lin(g, 0, 0, TW, TH, '#fff4b8', '#d9a02a', '#fff0a0', '#a87210', '#ffe48a'); g.strokeStyle = G; g.lineWidth = 9; box(g, 12, 12, TW - 24, TH - 24, 18); g.stroke(); g.lineWidth = 2.5; box(g, 24, 24, TW - 48, TH - 48, 11); g.stroke();
    title(g, "The Mayor's Gold", 480, 80, 840, 104, FAT, ['#fffbe0', '#ffd95a', '#b87a10', '#ffe88a'], '#2a1a02', '#000');
    mayor(g, 168, 300, 128); g.fillStyle = '#ffe9a0'; g.save(); g.translate(168, 520); g.rotate(-0.07); fit(g, 'Tim Arnett', 0, -6, 220, 40, SCR); g.restore(); g.strokeStyle = 'rgba(255,233,160,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(58, 542); g.lineTo(278, 542); g.stroke();
    for (let k = 0; k < 6; k++) { const x = 330 + (k % 2) * 246, y = 158 + Math.floor(k / 2) * 126; panel(g, x, y, 238, 116, '#0f4a30', '#d9a02a', 12); g.fillStyle = '#ffe9a0'; fit(g, 'YOU', x + 41, y + 15, 60, 17, BC, 600); fit(g, 'MAYOR', x + 113, y + 15, 60, 17, BC, 600); fit(g, `HAND ${k + 1}`, x + 190, y + 26, 76, 17, BC, 600); }
    panel(g, 822, 232, 128, 206, '#5a0f16', '#d9a02a', 16); g.fillStyle = '#ffe9a0'; fit(g, 'MULTIPLIER', 886, 262, 114, 24, BC, 600); fit(g, 'TIMES ALL PRIZES', 886, 422, 114, 15, BC, 600);
    g.fillStyle = '#ffe9a0'; fit(g, 'TOP PRIZE', 630, 137, 200, 18, BC, 600, 'right'); g.fillStyle = '#fff'; fit(g, '$1,000,000', 642, 137, 240, 27, FAT, '', 'left');
  },
};
// a printed amount
const amount = (g, v, x, y, max, size, c = '#17181c') => { g.fillStyle = c; fit(g, cash(v), x, y, max, size, BC, 600); };
const UNDER = {
  corn(g, s, r) { amount(g, s.amt, r.x + r.w / 2, r.y + r.h / 2 - 8, r.w - 20, 48); g.fillStyle = '#8a7a5a'; fit(g, s.amt >= 1000 ? `${word(s.amt / 1000)} THOUSAND` : s.amt >= 100 ? `${word(Math.floor(s.amt / 100))} HUND${s.amt % 100 ? ' FIFTY' : ''}` : word(s.amt), r.x + r.w / 2, r.y + r.h - 26, r.w - 24, 15, BC, 600); },
  numbers(g, s, r, t) {
    const cx = r.x + r.w / 2;
    if (s.key) { g.fillStyle = '#17181c'; fit(g, String(s.n), cx, r.y + r.h * 0.44, r.w * 0.62, r.h * 0.52, IMP); g.fillStyle = '#666'; fit(g, word(s.n), cx, r.y + r.h * 0.76, r.w * 0.6, 12, BC, 600); return; }
    if (s.g === 'x') { if (s.bonus) { catfish(g, cx + 2, r.y + 64, 0.23); amount(g, s.bonus, cx, r.y + 118, r.w - 12, 34, '#0a6a34'); g.fillStyle = '#0a6a34'; fit(g, 'WINNER', cx, r.y + 146, r.w - 14, 22, BC, 600); } else { g.save(); g.translate(cx, r.y + 78); g.strokeStyle = '#5a6a70'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -40); g.lineTo(0, 12); g.arc(-14, 12, 14, 0, 3.4); g.stroke(); g.restore(); g.fillStyle = '#5a6a70'; fit(g, 'GOT AWAY', cx, r.y + 142, r.w - 12, 24, BC, 600); } return; }
    if (s.cat) { catfish(g, cx + 2, r.y + r.h * 0.35, r.w / 440); g.fillStyle = '#7a1020'; fit(g, 'DOUBLE', cx, r.y + r.h * 0.65, r.w - 10, 14, BC, 600); amount(g, s.amt, cx, r.y + r.h - 14, r.w - 10, 21); return; }
    g.fillStyle = '#17181c'; fit(g, String(s.n), cx, r.y + r.h * 0.32, r.w * 0.7, r.h * 0.46, IMP); g.fillStyle = '#777'; fit(g, word(s.n), cx, r.y + r.h * 0.6, r.w - 14, 11, BC, 600); amount(g, s.amt, cx, r.y + r.h - 18, r.w - 10, 23);
  },
  rows(g, s, r) { const cx = r.x + r.w / 2; if (s.amt) { amount(g, s.amt, cx, r.y + r.h / 2 + 5, r.w - 20, 38); g.fillStyle = '#8a7a6a'; fit(g, 'PRIZE', cx, r.y + 12, 80, 13, BC, 600); return; } food(g, s.sym, cx, r.y + r.h / 2 - 6, 0.86); g.fillStyle = '#5a4a3a'; fit(g, FOOD[s.sym], cx, r.y + r.h - 9, r.w - 10, 12, BC, 600); },
  find(g, s, r) { const cx = r.x + r.w / 2; if (s.mult) { mult(g, s.mult, r); return; } city(g, s.city, cx, r.y + 36, 1.02); g.fillStyle = s.city === 4 ? '#8a1030' : '#555'; fit(g, CITY[s.city], cx, r.y + 74, r.w - 12, 14, BC, 600); amount(g, s.amt, cx, r.y + r.h - 18, r.w - 10, 24); },
  beat(g, s, r) { if (s.mult) { mult(g, s.mult, r); return; } if (s.card) card(g, r.x + 4, r.y + 4, r.w - 8, r.h - 8, s.card, s.suit, s.him); else { g.fillStyle = '#8a7a4a'; fit(g, 'PRIZE', r.x + r.w / 2, r.y + 11, 60, 12, BC, 600); amount(g, s.amt, r.x + r.w / 2, r.y + r.h / 2 + 7, r.w - 8, 24); } },
};
UNDER.match = UNDER.corn;
function mult(g, m, r) { g.fillStyle = m > 1 ? '#c81e2c' : '#444'; fit(g, m + 'X', r.x + r.w / 2, r.y + r.h / 2 + 1, r.w * 0.7, r.h * 0.5, IMP); }

export function drawPaper(g, t, L, serial = '') {
  g.save(); g.lineJoin = 'round'; box(g, 0, 0, TW, TH, 16); g.clip();
  ART[t.id](g, t);
  const R = spotRects(t);
  L.spots.forEach((s, i) => {
    const r = R[i]; box(g, r.x, r.y, r.w, r.h, r.r); g.fillStyle = t.kind === 'beat' ? '#f8efd2' : '#fdfcf6'; g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(60,110,90,.13)'; g.lineWidth = 1; for (let y = r.y - r.w; y < r.y + r.h; y += 6) { g.beginPath(); g.moveTo(r.x, y); g.lineTo(r.x + r.w, y + r.w); g.stroke(); } // (the security lines real tickets print under the foil)
    UNDER[t.kind](g, s, r, t); g.restore(); g.lineCap = 'butt';
    box(g, r.x, r.y, r.w, r.h, r.r); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.stroke();
  });
  // the strip along the bottom: how it's played, the price, the serial number and a bar code
  box(g, 0, TH - 40, TW, 40); g.fillStyle = 'rgba(8,8,12,.86)'; g.fill();
  g.fillStyle = '#fff'; fit(g, t.how, 16, TH - 19, 640, 17, BC, 600, 'left');
  g.fillStyle = '#ffd84a'; fit(g, money(t.price), 716, TH - 19, 80, 28, IMP); g.fillStyle = 'rgba(255,255,255,.75)'; fit(g, serial || 'No. 000000', 768, TH - 20, 90, 15, TYP, '', 'left');
  g.fillStyle = '#fff'; g.fillRect(866, TH - 34, 84, 28); g.fillStyle = '#111'; for (let i = 0, x = 870; x < 944; i++) { const w = 1 + Math.floor(hash(i + serial.length * 3 + (parseInt(serial.slice(-4), 10) || 0)) * 3); if (i % 2 === 0) g.fillRect(x, TH - 31, w, 22); x += w + 0.6; }
  // paper: a soft light across it and a hair of grain
  g.fillStyle = lin(g, 0, 0, TW, TH, 'rgba(255,255,255,.12)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.12)'); g.fillRect(0, 0, TW, TH);
  g.restore();
}

// ---------- the foil ----------
const FOIL = {
  corn: ['#f7d24a', '#d99a1c', '#fff0a0', '$', '#b87408'], pothole: ['#c3c8cf', '#868d97', '#f2f5f8', '⚠', '#6a717b'], meat: ['#e8b98a', '#b8783c', '#ffe6c4', '★', '#9a5c26'],
  fifth: ['#d9a8f0', '#8f5fc4', '#f8e4ff', '5', '#7440a8'], catfish: ['#7fd6cf', '#2f8f95', '#d4fffa', '$', '#1f7078'], gold: ['#f2ca5a', '#a87410', '#fff6c4', 'A', '#8a5c06'],
};
export const foilOf = (t) => FOIL[t.id];
export function drawFoil(g, t) {
  const [a, b, hi, mark, dk] = FOIL[t.id];
  spotRects(t).forEach((r, k) => {
    g.save(); box(g, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, r.r + 1.5); g.clip();
    g.fillStyle = lin(g, r.x, r.y, r.x + r.w, r.y + r.h, a, hi, a, b, a); g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    g.globalAlpha = 0.34; g.fillStyle = dk; g.font = `700 19px ${mark === '★' || mark === '⚠' ? 'Arial, sans-serif' : IMP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let j = 0, y = r.y + 10; y < r.y + r.h + 10; y += 21, j++) for (let x = r.x + 6 + (j % 2) * 13; x < r.x + r.w + 10; x += 26) g.fillText(mark, x, y);
    g.globalAlpha = 1; for (let i = 0; i < r.w * r.h / 42; i++) { const v = hash(i * 3 + k * 91); g.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.25 + (v - 0.5) * 1.1})` : `rgba(0,0,0,${0.06 + v * 0.16})`; g.fillRect(r.x + hash(i * 5 + k * 17 + 1) * r.w, r.y + hash(i * 7 + k * 29 + 2) * r.h, 1.5, 1.5); }
    box(g, r.x, r.y, r.w, r.h, r.r); g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2.5; g.stroke(); box(g, r.x + 2, r.y + 2, r.w - 2, r.h - 2, r.r); g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke();
    g.restore();
  });
}
// the coin you scratch with: the Mayor's own dollar
export const drawCoin = (g, x, y, r) => mayor(g, x, y, r);
