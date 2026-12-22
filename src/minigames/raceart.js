// The horse races' picture: a home stretch drawn on a canvas (sky, grandstand, rails, eight galloping horses with their
// jockeys and number cloths). Used by the betting terminals (races.js) and by the big screen over them in the casino
// (src/fitcasino2.js). No game rules in here: runRace() only turns a finishing order into where each horse is when.
const TAU = Math.PI * 2, BC = '"Barlow Condensed", "Arial Narrow", sans-serif', PD = '"Pricedown Bl", Pricedown, Impact, sans-serif', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SILK = [['#d3202c', '#fff'], ['#f2f2ee', '#111'], ['#2456c8', '#fff'], ['#f4cf2b', '#111'], ['#178a43', '#fff'], ['#1b1b1f', '#f4cf2b'], ['#ee7a1c', '#111'], ['#ef8fb8', '#111']]; // (the saddle cloth colours of a real race)
const COAT = [['#6b3d1e', '#2b1709'], ['#8a5529', '#3a1d0b'], ['#4a2a17', '#1c0f08'], ['#b9b2a6', '#7d776d'], ['#7a4522', '#e0c08a'], ['#2d2220', '#120c0b'], ['#a4662f', '#5a3013'], ['#5b3319', '#1f1008']];
export const LEN = 60; // the race in horse lengths

// the whole race from its finishing order (horse numbers): { T, at(t) -> [distance per horse number 1-8], order(t) }
export function runRace(order) {
  const ends = []; let t = 12.6 + Math.random() * 0.8; for (const n of order) { ends[n - 1] = t; t += 0.07 + Math.random() ** 1.6 * 0.5; }
  const w = order.map(() => ({ a: (Math.random() - 0.5) * 0.12, b: (Math.random() - 0.5) * 0.05, p: Math.random() * TAU }));
  const at = (s) => ends.map((e, i) => { const u = s / e; if (u <= 0) return 0; const k = w[i], c = Math.min(u, 1), jump = Math.min(1, s / 0.9); let d = c + k.a * Math.sin(Math.PI * c) * (1 - c * 0.3) + k.b * Math.sin(TAU * 1.5 * c) * (1 - c); d *= 0.4 + 0.6 * jump; return LEN * (u > 1 ? 1 + (u - 1) * 0.92 : Math.max(0, d)); });
  return { ends, T: ends[order[0] - 1], end: Math.max(...ends) + 0.5, at, order: (s) => { const d = at(s); return order.map((_, i) => i + 1).sort((a, b) => (s >= ends[a - 1] || s >= ends[b - 1] ? ends[a - 1] - ends[b - 1] : d[b - 1] - d[a - 1])); } };
}

// one horse, its feet at x, y; s: its size; ph: where in its stride; run: 0 standing to 1 flat out
function horse(g, x, y, s, i, ph, run) {
  const [c, dk] = COAT[i], [silk, ink] = SILK[i], bob = Math.sin(ph) * 0.05 * run;
  g.save(); g.fillStyle = 'rgba(30,14,4,.35)'; g.beginPath(); g.ellipse(x, y, s * 0.95, s * 0.09, 0, 0, TAU); g.fill(); g.translate(x, y - s * (0.86 + bob)); g.rotate(Math.sin(ph + 0.9) * 0.05 * run); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  // the legs: two bones each, the hind pair half a stride off the front
  const leg = (hx, off, back, col) => { const a = Math.sin(ph + off) * 0.85 * run + (back ? -0.06 : 0.04), b = back ? 0.35 + 0.75 * run * Math.max(0, Math.sin(ph + off + 1.9)) : -(0.05 + 1.15 * run * Math.max(0, Math.sin(ph + off - 1.2 + Math.PI))), kx = hx + Math.sin(a) * 0.36, ky = 0.2 + Math.cos(a) * 0.36, fx = kx + Math.sin(a - b) * 0.36, fy = ky + Math.cos(a - b) * 0.36; g.strokeStyle = col; g.lineWidth = 0.15; g.beginPath(); g.moveTo(hx, 0.1); g.lineTo(kx, ky); g.stroke(); g.lineWidth = 0.075; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke(); g.lineWidth = 0.1; g.strokeStyle = '#17100c'; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + 0.05, fy + 0.03); g.stroke(); };
  leg(-0.5, 0.55, true, dk); leg(0.42, 2.5, false, dk);
  g.strokeStyle = dk; g.lineWidth = 0.13; g.beginPath(); g.moveTo(-0.72, -0.18); g.quadraticCurveTo(-1.02, -0.24 - 0.12 * run, -1.18, 0.12 - 0.28 * run); g.stroke(); // tail
  g.fillStyle = c; g.beginPath(); g.moveTo(-0.74, -0.16); g.bezierCurveTo(-0.7, -0.42, -0.35, -0.36, -0.1, -0.3); g.bezierCurveTo(0.15, -0.28, 0.35, -0.42, 0.52, -0.52); g.lineTo(0.98, -0.86); g.lineTo(1.1, -0.72); g.bezierCurveTo(0.95, -0.5, 0.78, -0.3, 0.7, -0.08); g.bezierCurveTo(0.62, 0.22, 0.35, 0.2, 0.1, 0.18); g.bezierCurveTo(-0.15, 0.17, -0.3, 0.1, -0.45, 0.16); g.bezierCurveTo(-0.72, 0.2, -0.8, 0.02, -0.74, -0.16); g.fill(); // body and neck
  g.beginPath(); g.moveTo(0.9, -0.9); g.lineTo(0.98, -1.04); g.lineTo(1.06, -0.93); g.lineTo(1.42, -0.68); g.quadraticCurveTo(1.44, -0.56, 1.32, -0.56); g.lineTo(1.04, -0.64); g.closePath(); g.fill(); // head
  g.strokeStyle = dk; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0.4, -0.45); g.quadraticCurveTo(0.7, -0.74, 0.96, -0.95); g.stroke(); g.fillStyle = '#0c0705'; g.beginPath(); g.arc(1.12, -0.78, 0.025, 0, TAU); g.fill();
  leg(-0.58, 0, true, c); leg(0.5, 3.0, false, c);
  g.strokeStyle = '#221712'; g.lineWidth = 0.02; g.beginPath(); g.moveTo(1.24, -0.62); g.quadraticCurveTo(0.8, -0.55, 0.36, -0.62); g.stroke();
  g.fillStyle = silk; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.015; g.beginPath(); g.roundRect(-0.3, -0.35, 0.42, 0.36, 0.04); g.fill(); g.stroke(); g.fillStyle = ink; g.font = `700 0.34px ${BC}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, -0.09, -0.15);
  // the jockey, up in the irons
  const u = -0.08 + bob * 0.6; g.strokeStyle = '#f4f1ea'; g.lineWidth = 0.13; g.beginPath(); g.moveTo(-0.12, -0.62 + u); g.lineTo(0.12, -0.44 + u); g.lineTo(-0.02, -0.22); g.stroke(); g.strokeStyle = '#14100e'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(-0.02, -0.22); g.lineTo(-0.05, -0.08); g.stroke();
  g.strokeStyle = silk; g.lineWidth = 0.25; g.beginPath(); g.moveTo(-0.08, -0.7 + u); g.lineTo(0.2, -0.86 + u); g.stroke(); g.lineWidth = 0.09; g.beginPath(); g.moveTo(0.2, -0.82 + u); g.lineTo(0.42, -0.62 + u + Math.sin(ph) * 0.03); g.stroke(); g.fillStyle = '#e8b891'; g.beginPath(); g.arc(0.36, -0.97 + u, 0.075, 0, TAU); g.fill(); g.fillStyle = silk; g.beginPath(); g.arc(0.33, -1.02 + u, 0.11, Math.PI * 0.95, TAU * 1.02); g.fill(); g.fillStyle = ink; g.fillRect(0.4, -1.03 + u, 0.09, 0.03);
  g.restore();
}

let crowd = null; // the stand's crowd, drawn once
function stand() { if (crowd) return crowd; crowd = document.createElement('canvas'); crowd.width = 520; crowd.height = 96; const g = crowd.getContext('2d'); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#54616e'; g.fillRect(0, 10, 520, 86); g.fillStyle = '#e9ecef'; g.beginPath(); g.moveTo(0, 0); g.lineTo(520, 0); g.lineTo(505, 14); g.lineTo(15, 14); g.fill(); for (let row = 0; row < 7; row++) { g.fillStyle = row % 2 ? '#3c4650' : '#46525e'; g.fillRect(0, 20 + row * 11, 520, 11); for (let x = 4; x < 516; x += 5.4) if (r() < 0.86) { g.fillStyle = ['#c9473f', '#e6e2d5', '#3a63b4', '#d8b13c', '#4c8f58', '#8a5aa8', '#2b2b30'][Math.floor(r() * 7)]; g.fillRect(x + r() * 2, 24 + row * 11, 4, 7); g.fillStyle = ['#e8b891', '#8d5a3a', '#c98f66'][Math.floor(r() * 3)]; g.fillRect(x + 1, 21 + row * 11, 2.6, 3); } } g.fillStyle = '#c3cad1'; for (let x = 0; x <= 520; x += 65) g.fillRect(x - 2, 12, 4, 84); return crowd; }

// the picture at w x h. o: { d: distances, t: seconds, run: 0-1, cam: distance at the left edge's middle, top: words, order }
export function drawRace(g, w, h, o) {
  const hs = h * 0.082, L = hs * 2.7, cam = o.cam, X = (d) => w * 0.62 + (d - cam) * L, sc = h / 360;
  const sky = g.createLinearGradient(0, 0, 0, h * 0.5); sky.addColorStop(0, '#3f8fd6'); sky.addColorStop(1, '#cfe7f5'); g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.5);
  g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 5; i++) { const x = ((i * 0.27 * w - cam * L * 0.02) % (w * 1.4) + w * 1.4) % (w * 1.4) - w * 0.2; for (const [a, b, r] of [[0, 0, 16], [16, 3, 12], [-17, 4, 11]]) { g.beginPath(); g.ellipse(x + a * sc, h * (0.09 + (i % 3) * 0.045) + b * sc, r * 1.7 * sc, r * 0.62 * sc, 0, 0, TAU); g.fill(); } }
  // far trees, the stand, near hedge: each moves by its own share
  const tile = (k, step, f) => { const off = cam * L * k; for (let i = Math.floor(off / step) - 1; i * step - off < w + step; i++) f(i * step - off, i); };
  g.fillStyle = '#4f7f4b'; tile(0.12, 46 * sc, (x, i) => { g.beginPath(); g.ellipse(x, h * 0.4, 34 * sc, (20 + ((i * 7) % 5) * 5) * sc, 0, 0, TAU); g.fill(); });
  tile(0.3, 760 * sc, (x) => g.drawImage(stand(), x, h * 0.19, 520 * sc, 96 * sc));
  g.fillStyle = '#5aa04e'; g.fillRect(0, h * 0.44, w, h * 0.1); g.fillStyle = '#2f6e35'; g.fillRect(0, h * 0.44, w, h * 0.025);
  const y0 = h * 0.52, y1 = h * 0.93, dirt = g.createLinearGradient(0, y0, 0, y1); dirt.addColorStop(0, '#a5825b'); dirt.addColorStop(1, '#8a6540'); g.fillStyle = dirt; g.fillRect(0, y0, w, y1 - y0); g.fillStyle = 'rgba(60,36,16,.18)'; tile(1, 37 * sc, (x, i) => { for (let k = 0; k < 4; k++) g.fillRect(x + ((i * 53 + k * 17) % 30) * sc, y0 + ((i * 31 + k * 97) % 100) / 100 * (y1 - y0), 9 * sc, 1.6 * sc); });
  const rail = (y, k, t) => { g.fillStyle = '#fff'; tile(k, 74 * sc, (x) => g.fillRect(x, y, t, 20 * sc * (t / 3))); g.fillRect(0, y, w, t); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y + t, w, 1.5); };
  rail(h * 0.47, 0.94, 3 * sc);
  for (const [d, col] of [[LEN * 0.25, '#e8c02a'], [LEN * 0.5, '#e8c02a'], [LEN * 0.75, '#e8c02a']]) { const x = X(d); if (x > -20 && x < w + 20) { g.fillStyle = '#fff'; g.fillRect(x - 2 * sc, h * 0.38, 4 * sc, h * 0.1); g.fillStyle = col; g.beginPath(); g.arc(x, h * 0.38, 7 * sc, 0, TAU); g.fill(); } }
  // the finish: a chequered line across the dirt and the post
  { const x = X(LEN) + hs * 1.42; if (x > -40 && x < w + 40) { const n = 12, c = (y1 - y0) / n; for (let i = 0; i < n; i++) for (const j of [0, 1]) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(x + j * c * 0.7, y0 + i * c, c * 0.7, c + 0.5); } g.fillStyle = '#d3202c'; g.fillRect(x - 3 * sc, h * 0.22, 6 * sc, h * 0.3); g.fillStyle = '#fff'; g.fillRect(x - 3 * sc, h * 0.28, 6 * sc, h * 0.04); g.fillRect(x - 3 * sc, h * 0.38, 6 * sc, h * 0.04); g.fillStyle = '#d3202c'; g.beginPath(); g.arc(x, h * 0.2, 14 * sc, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${11 * sc}px ${BC}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WIN', x, h * 0.202); } }
  // the gate at the start
  { const x = X(0) + hs * 1.5; if (x > -w * 0.4) { g.fillStyle = '#1c5c33'; g.fillRect(x - hs * 3.4, h * 0.4, hs * 3.4, 10 * sc); for (let i = 0; i <= 8; i++) { const y = y0 + (i / 8) * (y1 - y0) * 0.97; g.fillStyle = i % 2 ? '#e8ece9' : '#1c5c33'; g.fillRect(x - hs * 3.4 + i * 3 * sc, y - 34 * sc, 5 * sc, 34 * sc); } } }
  const run = o.run; for (let i = 0; i < o.d.length; i++) { const x = X(o.d[i]) , y = y0 + ((i + 0.75) / 8) * (y1 - y0) * 0.97; if (x < -hs * 3 || x > w + hs * 3) continue; if (run > 0.3) for (let k = 0; k < 3; k++) { const a = (o.t * 3 + k * 0.33 + i * 0.21) % 1; g.fillStyle = `rgba(196,160,118,${0.4 * (1 - a) * run})`; g.beginPath(); g.arc(x - hs * (0.7 + a * 1.4), y - hs * a * 0.45, hs * (0.12 + a * 0.3), 0, TAU); g.fill(); } horse(g, x, y, hs * (0.94 + i * 0.022), i, o.t * 13.5 + i * 1.7, run); }
  g.fillStyle = '#4b9443'; g.fillRect(0, y1, w, h - y1); rail(h * 0.905, 1.08, 5 * sc);
  // what's on the glass: the race so far
  if (o.order) { g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(0, 0, w, 27 * sc); g.font = `600 ${15 * sc}px ${BC}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd24a'; g.fillText(o.top || '', 10 * sc, 14 * sc); let x = w - 8 * 24 * sc - 6 * sc; o.order.forEach((n) => { const [a, b] = SILK[n - 1]; g.fillStyle = a; g.beginPath(); g.roundRect(x, 4 * sc, 21 * sc, 19 * sc, 3); g.fill(); g.fillStyle = b; g.textAlign = 'center'; g.font = `700 ${15 * sc}px ${BC}`; g.fillText(n, x + 10.5 * sc, 14.5 * sc); x += 24 * sc; });
    const bx = 10 * sc, bw = w - 20 * sc, by = h - 9 * sc; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(bx, by, bw, 4 * sc); o.d.forEach((d, i) => { g.fillStyle = SILK[i][0]; g.beginPath(); g.arc(bx + clamp(d / LEN, 0, 1) * bw, by + 2 * sc, 4.5 * sc, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); }); }
}
export function banner(g, w, h, a, b, col = '#ffd24a') { const s = h / 360; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h * 0.3, w, h * 0.3); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.font = `${48 * s}px ${PD}`; g.lineWidth = 6 * s; g.strokeStyle = '#000'; g.strokeText(a, w / 2, h * 0.41, w * 0.94); g.fillText(a, w / 2, h * 0.41, w * 0.94); g.fillStyle = '#fff'; g.font = `600 ${21 * s}px ${BC}`; g.fillText(b, w / 2, h * 0.53, w * 0.94); }
// where the camera looks: the leaders, and still at the line once they're home
export const camFor = (d) => { const s = [...d].sort((a, b) => b - a); return Math.min(LEN + 1.5, Math.max(1.2, s[0] * 0.75 + s[3] * 0.25)); };
