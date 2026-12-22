// The casino floor at Balmy's Quad Cities Casino (Rock Island; outside: src/balmys.js), built 400 m under the street
// when you walk in (interiors.js LAYOUTS). A sunset for a ceiling, palms, and a round bar in the middle under a ring of
// screens with the sportsbook's games on. Same spots as the other casinos (venues.js). Room coordinates: x, z in metres
// from the middle, the door on -z. Built with fit.js in a handful of draws; the pictures share one painted sheet.
import * as THREE from 'three';
import { Fit, seed, leafGeo as LEAF } from './fit.js';
import * as fs from './fitshop.js';
import * as fc from './fitcasino.js';
import * as fc2 from './fitcasino2.js';
import * as book from './book.js';
import { normLook, TOPS } from './people/looks.js';
import { LAYOUTS } from './interiors.js';
import { addBoxes, makeBox } from './city/collide.js';
import { mergeStatic } from './city/kit.js';

const PI = Math.PI, W = 54, D = 44, W2 = W / 2, D2 = D / 2, H = 5.2, GOLD = 0xd9b45a, COPPER = 0xc8602c, WOOD = 0x5a2c18;
const BAR = { x: 0, z: -3 };
// the name in neon script, stroke by stroke (as on the sign outside: assets/src/balmys.py)
const SCRIPT = [
 [[0.05,1.55],[0.12,1.95],[0.6,2.28],[1.25,2.25],[1.55,1.85],[1.3,1.38],[0.72,1.2]],
 [[0.72,1.2],[1.3,1.15],[1.62,0.68],[1.35,0.12],[0.7,-0.04],[0.12,0.14]],
 [[0.86,2.1],[0.74,1.3],[0.56,0.55],[0.3,-0.02]],
 [[2.95,0.86],[2.6,1.04],[2.18,0.72],[2.1,0.2],[2.4,-0.02],[2.78,0.35],[3.02,1.0]],
 [[3.02,1.0],[2.92,0.4],[3.02,0.02],[3.3,0.12],[3.66,0.85],[3.98,1.75],[3.9,2.24],[3.66,2.0],[3.52,1.1],[3.52,0.3],[3.7,0.0],[3.98,0.14],[4.3,0.7],[4.42,1.0]],
 [[4.42,1.0],[4.34,0.5],[4.26,0.0]],
 [[4.28,0.2],[4.5,0.75],[4.82,1.02],[5.0,0.8],[4.92,0.35],[4.86,0.0]],
 [[4.88,0.2],[5.1,0.75],[5.42,1.02],[5.62,0.8],[5.54,0.3],[5.66,0.0],[5.92,0.14],[6.2,0.7],[6.3,1.0]],
 [[6.3,1.0],[6.2,0.45],[6.3,0.05],[6.62,0.08],[6.92,0.5],[7.06,1.0]],
 [[7.06,1.0],[6.96,0.2],[6.74,-0.6],[6.36,-0.95],[6.12,-0.72],[6.4,-0.3],[7.0,0.05],[7.5,0.5],[7.74,1.02]],
 [[7.74,1.02],[7.84,0.7],[8.06,0.36],[7.9,0.04],[7.5,0.06]],
 [[7.5,2.2],[7.46,1.95],[7.34,1.7]],
 [[0.3,-0.62],[1.6,-0.5],[3.4,-0.52],[5.3,-0.74],[5.9,-0.84]],
];

// ---------- the painted sheet: the ceiling, the murals, the carpet ----------
let P = null;
const keep = (o) => { o.userData.keep = true; return o; };
function paint() {
  if (P) return P;
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const rnd = seed(77);
  const palm = (g, x, y, h, lean, col) => {
    g.strokeStyle = g.fillStyle = col; g.lineCap = 'round'; const tx = x + lean, ty = y - h;
    for (let i = 0; i < 14; i++) { const t = i / 14, q = (i + 1) / 14; g.lineWidth = h * 0.05 * (1 - t * 0.5); g.beginPath(); g.moveTo(x + lean * t * t, y - h * t); g.lineTo(x + lean * q * q, y - h * q); g.stroke(); }
    for (let i = 0; i < 9; i++) { const a = -PI * 0.5 + (i - 4) * 0.52, L = h * (0.42 + (i % 2) * 0.07), ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.62 + L * 0.42; for (let k = 0; k < 13; k++) { const t = (k + 1) / 13, px = tx + (ex - tx) * t, py = ty + (ey - ty) * t - Math.sin(t * PI) * L * 0.26, w = L * 0.24 * Math.sin(t * PI * 0.92 + 0.15); g.lineWidth = h * 0.012; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + (ex - tx) / L * w * 0.6, py + w * (s > 0 ? 0.9 : -0.25)); g.stroke(); } } }
  };
  const map = cv(2048, 2048, (g) => {
    // the ceiling (2048 x 1536): evening over the door, the sun going down over the cage
    let q = g.createLinearGradient(0, 0, 0, 1536); for (const [s, c] of [[0, '#1c1546'], [0.28, '#5a2470'], [0.5, '#b43a6c'], [0.7, '#ee6a44'], [0.86, '#ffa23e'], [1, '#ffc05a']]) q.addColorStop(s, c); g.fillStyle = q; g.fillRect(0, 0, 2048, 1536);
    for (let i = 0; i < 300; i++) { const y = rnd() ** 1.8 * 620; g.fillStyle = `rgba(255,246,214,${0.25 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * 2048, y, 0.7 + rnd() * 0.9, 0, 7); g.fill(); }
    q = g.createRadialGradient(1024, 1540, 40, 1024, 1540, 900); q.addColorStop(0, 'rgba(255,250,214,1)'); q.addColorStop(0.16, 'rgba(255,226,130,.85)'); q.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = q; g.fillRect(0, 0, 2048, 1536);
    for (let i = 0; i < 46; i++) { // long lit clouds
      const y = 330 + rnd() * 1100, x = rnd() * 2048, L = 160 + rnd() * 520, k = y / 1536; for (let j = 0; j < 16; j++) { const cx = x + (rnd() - 0.5) * L, cy = y + (rnd() - 0.5) * 26, r = 26 + rnd() * 60; const c = g.createRadialGradient(cx, cy, 0, cx, cy, r); c.addColorStop(0, k > 0.6 ? 'rgba(255,214,150,.17)' : 'rgba(255,130,150,.13)'); c.addColorStop(1, 'rgba(255,150,120,0)'); g.fillStyle = c; g.save(); g.translate(cx, cy); g.scale(2.8, 0.55); g.translate(-cx, -cy); g.fillRect(cx - r, cy - r, r * 2, r * 2); g.restore(); }
    }
    // the mural (2048 x 512): the beach the Mississippi never had
    g.save(); g.translate(0, 1536); g.beginPath(); g.rect(0, 0, 2048, 512); g.clip();
    q = g.createLinearGradient(0, 0, 0, 330); for (const [s, c] of [[0, '#43206a'], [0.45, '#d0486a'], [0.8, '#ff9444'], [1, '#ffd27a']]) q.addColorStop(s, c); g.fillStyle = q; g.fillRect(0, 0, 2048, 330);
    g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(1180, 322, 92, 0, 7); g.fill(); g.fillStyle = 'rgba(255,210,120,.25)'; g.beginPath(); g.arc(1180, 322, 150, 0, 7); g.fill();
    q = g.createLinearGradient(0, 322, 0, 440); q.addColorStop(0, '#f08a50'); q.addColorStop(1, '#2a3a7a'); g.fillStyle = q; g.fillRect(0, 322, 2048, 120);
    for (let i = 0; i < 240; i++) { const y = 326 + rnd() * 110, w = 10 + rnd() * 60, near = Math.abs((rnd() - 0.5) * 2); g.fillStyle = `rgba(255,226,160,${0.12 + rnd() * 0.4})`; g.fillRect((rnd() < 0.5 ? 1180 + (near - 0.5) * 260 : rnd() * 2048) - w / 2, y, w, 2 + (y - 322) / 60); }
    g.fillStyle = '#3a1c50'; g.beginPath(); g.moveTo(0, 322); for (let x = 0; x <= 760; x += 20) g.lineTo(x, 322 - Math.max(0, Math.sin(x / 760 * PI) * 46 + Math.sin(x * 0.03) * 6)); g.lineTo(760, 322); g.fill();
    { const bx = 1560, by = 372; g.fillStyle = '#2a1238'; g.beginPath(); g.moveTo(bx - 120, by - 16); g.lineTo(bx + 130, by - 16); g.lineTo(bx + 112, by + 12); g.lineTo(bx - 104, by + 12); g.fill(); g.fillRect(bx - 80, by - 40, 160, 24); g.fillRect(bx - 60, by - 60, 110, 20); for (const x of [-34, 14]) g.fillRect(bx + x, by - 100, 9, 44); for (let i = 0; i < 9; i++) { g.fillStyle = '#ffd27a'; g.fillRect(bx - 72 + i * 17, by - 34, 8, 9); } } // (a riverboat going by)
    q = g.createLinearGradient(0, 430, 0, 512); q.addColorStop(0, '#b06a48'); q.addColorStop(1, '#5a2c38'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 512); g.lineTo(0, 440); for (let x = 0; x <= 2048; x += 32) g.lineTo(x, 436 + Math.sin(x * 0.006) * 12); g.lineTo(2048, 512); g.fill();
    for (const [x, h, l] of [[150, 380, 60], [270, 270, -40], [560, 330, 70], [860, 240, -50], [1420, 300, -70], [1790, 400, -80], [1930, 290, 50]]) palm(g, x, 470, h, l, '#1f0f2c');
    for (const x of [700, 1300]) { g.fillStyle = '#c8382e'; g.beginPath(); g.arc(x, 420, 60, PI, 0); g.fill(); g.fillStyle = '#ffe0a0'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x, 360); g.arc(x, 420, 60, k < 0 ? PI * 1.15 : PI * 1.65, k < 0 ? PI * 1.35 : PI * 1.85); g.fill(); } g.strokeStyle = '#2a1430'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 420); g.lineTo(x, 486); g.stroke(); }
    g.restore();
  });
  // the carpet, 3 m of it: palm leaves and suns turning on deep red
  const carpet = cv(1024, 1024, (g) => {
    g.fillStyle = '#4a0d1a'; g.fillRect(0, 0, 1024, 1024);
    const wrap = (fn) => { for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
    const swirl = (cx, cy, r, a, col, w) => wrap(() => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, q = r * (1 - t * 0.86), b = a + t * 7.4; g.lineTo(cx + Math.cos(b) * q, cy + Math.sin(b) * q); } g.stroke(); });
    const frond = (cx, cy, L, a, col) => wrap(() => { g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = col; for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const t = i / 11, w = L * 0.4 * Math.sin((t * 0.86 + 0.12) * PI); g.save(); g.translate(t * L, 0); g.rotate(s * 0.75); g.beginPath(); g.ellipse(w / 2, 0, w / 2, L * 0.028, 0, 0, 7); g.fill(); g.restore(); } g.restore(); });
    for (const [x, y, r, a, c, w] of [[250, 250, 250, 0, '#6e1a1e', 50], [770, 770, 250, 2, '#6e1a1e', 50], [780, 240, 190, 4, '#350a18', 44], [250, 780, 190, 1, '#350a18', 44], [250, 250, 226, 0.12, '#a84a20', 12], [770, 770, 226, 2.12, '#a84a20', 12]]) swirl(x, y, r, a, c, w);
    for (let i = 0; i < 5; i++) { frond(780, 250, 190, i * 1.257 + 0.3, i % 2 ? '#94601f' : '#83381e'); frond(250, 780, 190, i * 1.257, i % 2 ? '#94601f' : '#83381e'); }
    for (const [x, y] of [[250, 250], [770, 770]]) wrap(() => { g.fillStyle = '#b87a28'; g.beginPath(); g.arc(x, y, 40, 0, 7); g.fill(); for (let i = 0; i < 12; i++) { g.save(); g.translate(x, y); g.rotate(i * PI / 6); g.beginPath(); g.moveTo(50, -9); g.lineTo(86, 0); g.lineTo(50, 9); g.fill(); g.restore(); } });
    for (let i = 0; i < 40000; i++) { g.fillStyle = i % 2 ? 'rgba(255,220,190,.05)' : 'rgba(0,0,0,.1)'; g.fillRect((i * 193) % 1024, (i * 71 + (i >> 4) * 3) % 1024, 2, 3); }
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
  P = { sky: keep(new THREE.MeshBasicMaterial({ map })), carpet: keep(new THREE.MeshStandardMaterial({ map: carpet, roughness: 1, vertexColors: true })) };
  return P;
}

// ---------- the screens: BETtendorf's games, live (src/book.js), and the jackpot; one picture in four parts ----------
let TV = null, tvAt = 0;
function screens() {
  if (TV) return TV;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (TV = { c, t, m: keep(new THREE.MeshBasicMaterial({ map: t })) });
}
const BG = { hockey: ['#0e3a5e', '#5aa6c8'], football: ['#124a1e', '#2f8a3a'], baseball: ['#3a4a16', '#7a9a34'], basketball: ['#5a2a10', '#b8702a'] };
function drawScreens() {
  if (performance.now() < tvAt) return; tvAt = performance.now() + 3000;
  const { c, t } = screens(), g = c.getContext('2d'), F = (n, w = 800) => `${w} ${n}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`, now = book.clock();
  // the live games first, then the next to start (a different one on each screen, moving on every 15 seconds)
  const G = []; for (const L of book.LEAGUES) { const r = book.roundAt(L, now); for (const k of [r, r + 1]) for (const x of book.round(L, k)) if (x.end > now) G.push(x); }
  G.sort((a, b) => a.k - b.k); const live = G.filter((x) => x.k <= now), pool = live.length >= 3 ? live : G.slice(0, 6), step = Math.floor(now / 15000);
  for (let i = 0; i < 3; i++) {
    const x = pool[(step + i) % pool.length], X = (i % 2) * 512, Y = i > 1 ? 256 : 0; if (!x) continue;
    const s = book.state(x, now), j = book.minuteAt(x, now), ch = book.chances(x, j) || { pHome: x.pHome }, [b0, b1] = BG[x.L.sport];
    g.save(); g.translate(X, Y); const q = g.createLinearGradient(0, 0, 512, 256); q.addColorStop(0, b0); q.addColorStop(1, b1); g.fillStyle = q; g.fillRect(0, 0, 512, 256);
    g.globalAlpha = 0.2; g.strokeStyle = '#fff'; g.lineWidth = 4; if (x.L.sport === 'football') for (let k = 1; k < 10; k++) { g.beginPath(); g.moveTo(k * 52, 0); g.lineTo(k * 52 - 26, 256); g.stroke(); } else if (x.L.sport === 'baseball') { g.beginPath(); g.moveTo(256, 40); g.lineTo(400, 140); g.lineTo(256, 240); g.lineTo(112, 140); g.closePath(); g.stroke(); } else { g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 256); g.moveTo(326, 128); g.arc(256, 128, 70, 0, 7); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = 'rgba(6,8,16,.82)'; g.fillRect(0, 0, 512, 40); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(26); g.fillStyle = '#ffd24a'; g.fillText(x.L.name.toUpperCase(), 16, 22); g.textAlign = 'right';
    g.fillStyle = s.st === 'live' ? '#ff5a4a' : '#cfd6e0'; g.fillText(s.st === 'live' ? '● ' + s.clock : s.st === 'final' ? 'FINAL' : `IN ${Math.max(1, Math.ceil((x.k - now) / 60000))} MIN`, 498, 22);
    for (const [k, side] of [[0, 'A'], [1, 'H']]) {
      const y = 86 + k * 70, p = side === 'H' ? ch.pHome : 1 - ch.pHome; g.fillStyle = 'rgba(6,8,16,.72)'; g.fillRect(20, y - 31, 472, 62); g.fillStyle = side === 'H' ? '#ff9a2e' : '#4ad0e0'; g.fillRect(20, y - 31, 10, 62);
      g.textAlign = 'left'; g.font = F(44, 900); g.fillStyle = '#fff'; g.fillText(book.teamShort(x, side), 44, y + 2); let n = book.teamName(x, side); g.font = F(24, 600); g.fillStyle = '#b8c2d0'; while (n.length > 4 && g.measureText(n).width > 196) n = n.slice(0, -1); g.fillText(n, 150, y + 3);
      g.textAlign = 'right'; g.font = F(24, 700); g.fillStyle = '#ffd24a'; g.fillText(Math.round(p * 100) + '%', 408, y + 3); g.font = F(52, 900); g.fillStyle = '#fff'; g.fillText(s.st === 'soon' ? '-' : String(side === 'H' ? s.h : s.a), 480, y + 2);
    }
    g.fillStyle = 'rgba(6,8,16,.82)'; g.fillRect(0, 214, 512, 42); g.textAlign = 'center'; g.font = F(23, 700); g.fillStyle = '#ff9a2e'; g.fillText(`BETtendorf.bet · over / under ${x.line}`, 256, 236); g.restore();
  }
  const n = 180000 + Math.floor((now / 1000) % 86400 * 9.3); g.save(); g.translate(512, 256); const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#3a0f52'); q.addColorStop(0.6, '#c8364a'); q.addColorStop(1, '#ff9a2e'); g.fillStyle = q; g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(255,220,110,.35)'; for (let i = 0; i < 13; i++) { g.beginPath(); g.moveTo(256, 270); g.arc(256, 270, 330, PI + (i * PI) / 13 + (step % 2) * 0.05, PI + ((i + 0.45) * PI) / 13 + (step % 2) * 0.05); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = F(46, 900); g.fillStyle = '#fff'; g.fillText('SUNSHINE JACKPOT', 256, 70); g.font = '400 92px "Pricedown Bl", Pricedown, Impact, sans-serif'; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillText('$' + n.toLocaleString('en-US'), 260, 166); g.fillStyle = '#ffe27a'; g.fillText('$' + n.toLocaleString('en-US'), 256, 162); g.restore();
  t.needsUpdate = true;
}
const PART = [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5]]; // (three games, the jackpot)

// flat pictures gathered into one mesh: { at: [x, y, z], w, h, ry, rx, uv: [u0, v0, u1, v1] }
class Sheet {
  constructor() { this.P = []; this.U = []; this.I = []; }
  add(x, y, z, w, h, uv, ry = 0, rx = 0) {
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), k = this.P.length / 3;
    for (const [a, b, u, v] of [[-w / 2, -h / 2, uv[0], uv[1]], [w / 2, -h / 2, uv[2], uv[1]], [w / 2, h / 2, uv[2], uv[3]], [-w / 2, h / 2, uv[0], uv[3]]]) { const yy = b * cx, zz = b * sx; this.P.push(x + a * cy + zz * sy, y + yy, z - a * sy + zz * cy); this.U.push(u, v); }
    this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  mesh(m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); g.computeVertexNormals(); return new THREE.Mesh(g, m); }
}

// the staff: a white shirt and black trousers
const staff = (skin) => { const L = normLook([skin, 0xffffff, 0x111111, 0x111111, 8 | 64]); L[6] = TOPS.indexOf('shirt_l'); L[9] = 1; L[13] = 0; return L; };
// ---------- pieces ----------
// a glass tube of light through points
function tubeOf(F, pts, r, col, seg = 24, rs = 6) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs), A = g.attributes.position, N = g.attributes.normal, S = F.gl, [u, v] = F.whiteUV(), C = F.rgb(col), k = S.n;
  for (let i = 0; i < A.count; i++) S.vert(F.pt(A.getX(i), A.getY(i), A.getZ(i)), F.dir(N.getX(i), N.getY(i), N.getZ(i)), u, v, C, 1);
  for (const q of g.index.array) S.I.push(k + q); g.dispose(); return F;
}
const ringPts = (r, y, n = 16) => Array.from({ length: n + 1 }, (_, i) => [Math.sin((i / n) * 2 * PI) * r, y, Math.cos((i / n) * 2 * PI) * r]);
// the name in red script, one unit s metres high, its middle at (0, y), facing +z
function script(F, y, s) { SCRIPT.forEach((st, i) => { const p = st.map(([a, b]) => [(a - 3.95) * s, y + b * s, i * 0.003]); tubeOf(F, p, 0.085 * s, 0xff3038, p.length * 4, 5); tubeOf(F, p.map(([a, b, c]) => [a, b, c + 0.07 * s]), 0.032 * s, 0xffeccc, p.length * 4, 3); }); return F; }
// a palm h metres tall: a ringed trunk with a bend in it, arching fronds cut into leaflets
export function palmTree(F, x, z, h, rnd, y0 = 0, n = 9) {
  const a0 = rnd() * 6.28, lean = h * 0.07, T = (t) => [x + Math.cos(a0) * lean * t * t, y0 + h * t, z + Math.sin(a0) * lean * t * t], m = Math.round(h * 3);
  F.plain = true;
  for (let i = 0; i < m; i++) { const p = T(i / m), q = T((i + 1) / m), r = 0.1 - 0.035 * (i / m); F.cyl((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, r * 0.86, q[1] - p[1] + 0.01, 'wood', i % 2 ? 0x8a6440 : 0x74522f, { r2: r * 1.12, seg: 7 }); }
  const top = T(1), L0 = Math.min(1.7, h * 0.42), POS = [], NOR = [], IDX = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + rnd() * 0.3, up = 0.35 + (i % 3) * 0.28, L = L0 * (0.85 + rnd() * 0.3), dx = Math.cos(a), dz = Math.sin(a), C = (t) => [top[0] + dx * L * t * (1 - 0.12 * t), top[1] + L * (up * t - (up + 0.42) * t * t), top[2] + dz * L * t * (1 - 0.12 * t)];
    for (let k = 0; k < 11; k++) for (const s of [-1, 1]) {
      const t = 0.1 + k * 0.085, p = C(t), q = C(t + 0.055), w = L * 0.36 * Math.sin((t * 0.82 + 0.16) * PI), e = C(Math.min(1.02, t + 0.17)), tip = [e[0] - dz * s * w, e[1] - w * 0.42, e[2] + dx * s * w];
      for (const f of [0, 1]) { const b = POS.length / 3; POS.push(...p, ...q, ...tip); for (let j = 0; j < 3; j++) NOR.push(0, f ? -1 : 1, 0); IDX.push(b, b + ((s > 0) === !f ? 2 : 1), b + ((s > 0) === !f ? 1 : 2)); }
    }
    for (let k = 0; k < 2; k++) F.rod(C(k / 2), C((k + 1) / 2), 0.012, 'leather', 0x5f7a2c, 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(POS, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NOR, 3)); g.setIndex(IDX); F.geo(g, 0, 0, 0, 'leather', 0x3f8a3c);
  for (let i = 0; i < 3; i++) F.ball(top[0] + Math.sin(i * 2.1) * 0.1, top[1] - 0.1, top[2] + Math.cos(i * 2.1) * 0.1, 0.085, 'wood', 0x6a4524, { seg: 6, seg2: 4 });
  F.plain = false; return F;
}
// a round copper planter with a ledge, gold bands and low leaves
function planter(F, x, z, r, h, rnd, leaves = 11) {
  F.lathe([[0.001, 0], [r - 0.08, 0], [r - 0.05, 0.06], [r, h * 0.5], [r - 0.02, h - 0.05], [r + 0.03, h - 0.04], [r + 0.03, h], [r - 0.07, h], [r - 0.07, h - 0.06]], x, 0, z, 'steel', COPPER, r > 0.5 ? 20 : 16).cyl(x, h - 0.05, z, r - 0.07, 0.02, 'dirt', null, { seg: 14 });
  F.geo(new THREE.TorusGeometry(r + 0.004, 0.014, 3, 18), x, h * 0.5, z, 'steel', GOLD, { rx: PI / 2 });
  for (let i = 0; i < leaves; i++) { const a = i * 2.4, q = r * 0.75 * Math.sqrt((i + 0.5) / leaves), l = 0.3 + rnd() * 0.22; F.geo(LEAF(), x + Math.sin(a) * q, h - 0.05, z + Math.cos(a) * q, 'leather', [0x3f7a35, 0x5a8f3c, 0xb8452e, 0x2f6a2c][i % 4], { sx: l * 1.1, sy: l, sz: l, lean: 0.35 + rnd() * 0.5, yaw: a }); }
  return F.block(x, z, r * 0.8, r * 0.8, h);
}
// a big round column: walnut with gold rings, opening out at the top into a ring of light
function column(F, x, z) {
  F.lathe([[0.001, 0], [0.56, 0], [0.56, 0.16], [0.46, 0.22], [0.42, 0.28], [0.42, H - 1.0], [0.5, H - 0.75], [0.74, H - 0.32], [1.05, H - 0.06], [1.05, H]], x, 0, z, 'wood', 0x6a3018, 24);
  for (let i = 0; i < 6; i++) F.geo(new THREE.TorusGeometry(0.424, 0.02, 3, 20), x, 0.7 + i * 0.6, z, 'steel', GOLD, { rx: PI / 2 });
  F.lathe([[0.57, 0], [0.585, 0.02], [0.585, 0.13], [0.57, 0.16]], x, 0, z, 'steel', GOLD, 24);
  F.at(x, z, 0, () => { tubeOf(F, ringPts(0.62, H - 0.5), 0.022, 0xff9a3a, 26, 5); tubeOf(F, ringPts(0.92, H - 0.2), 0.022, 0xff4f8a, 30, 5); });
  F.lamp(x, H - 1.1, z, 0xffa868, 0.5, 2.2); return F.block(x, z, 0.4, 0.4, 3);
}

// a casino chair (fitcasino.js's in fewer triangles: there are 70 of them): faces +z
function chair(F, x, z, ry, col, h = 0.6) {
  return F.at(x, z, ry, () => { F.cyl(0, 0.018, 0, 0.22, 0.036, 'steel', GOLD, { seg: 14, r2: 0.13 }).cyl(0, h / 2, 0, 0.028, h, 'steel', GOLD, { seg: 7 }).cyl(0, h, 0, 0.22, 0.1, 'leather', col, { seg: 14, r2: 0.235 }); for (const [r, y, H1, c, n] of [[0.245, h + 0.21, 0.34, col, 'leather'], [0.247, h + 0.385, 0.022, GOLD, 'steel']]) for (const k of [0, 1]) F.geo(shell(r - k * 0.03, H1, k), 0, y, 0.02, n, c); F.geo(rim(), 0, h + 0.396, 0.02, 'steel', GOLD); });
}
let RIM = null; const rim = () => (RIM ||= keep(new THREE.RingGeometry(0.215, 0.247, 8, 1, PI * 0.18, PI * 0.64).rotateX(-PI / 2)));
const SH = {}, shell = (r, h, inner) => (SH[`${r}|${h}|${inner}`] ||= (() => { const g = new THREE.CylinderGeometry(r, r * 0.97, h, 8, 1, true, PI * 0.68, PI * 0.64); if (inner) { const I = g.index.array, N = g.attributes.normal.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; for (let i = 0; i < N.length; i++) N[i] = -N[i]; } return keep(g); })());
// velvet rope between two gold posts
function rope(F, a, b, col = 0x9a1c2c) {
  for (const x of [a, b]) F.cyl(x, 0.015, 0, 0.15, 0.03, 'steel', GOLD, { seg: 14, r2: 0.09 }).cyl(x, 0.49, 0, 0.022, 0.94, 'steel', GOLD, { seg: 8 }).ball(x, 0.98, 0, 0.042, 'steel', GOLD, { seg: 8, seg2: 6 });
  const n = Math.max(1, Math.round((b - a) / 1.8)), l = (b - a) / n; for (let i = 0; i < n; i++) { const c = a + i * l; if (i) F.cyl(c, 0.015, 0, 0.15, 0.03, 'steel', GOLD, { seg: 14, r2: 0.09 }).cyl(c, 0.45, 0, 0.022, 0.9, 'steel', GOLD, { seg: 8 }); F.tube([[c, 0.86, 0], [c + l * 0.25, 0.72, 0], [c + l * 0.5, 0.67, 0], [c + l * 0.75, 0.72, 0], [c + l, 0.86, 0]], 0.02, 'carpetDeep', col, 10, 5); }
  return F;
}
// a round tub chair, facing +z
function tub(F, x, z, ry, col) {
  const L = (p, nm, c) => F.geo(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 16, PI * 0.42, PI * 1.16), 0, 0, 0, nm, c);
  F.at(x, z, ry, () => { F.cyl(0, 0.03, 0, 0.3, 0.05, 'steel', GOLD, { seg: 18 }).cyl(0, 0.2, 0, 0.36, 0.3, 'leather', col, { seg: 18, r2: 0.38 }); fs.cushion(F, 0, 0.42, 0.03, 0.66, 0.16, 0.66, 'leather', col); L([[0.43, 0.1], [0.44, 0.72], [0.38, 0.75], [0.34, 0.68], [0.33, 0.1]], 'leather', col); L([[0.44, 0.13], [0.45, 0.14], [0.45, 0.17], [0.44, 0.18]], 'steel', GOLD); });
  return F.block(x, z, 0.42, 0.42, 0.75);
}
// a curved banquette round (x, z), open towards -z by default; r = the seat's inner edge
function banquette(F, x, z, r, a0, a1, col) {
  const part = (p, nm, c) => F.geo(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(q[0] + r, q[1])), 26, a0, a1 - a0), x, 0, z, nm, c);
  part([[0.62, 0.02], [0.62, 0.3], [0.02, 0.3], [0.02, 0.02]], 'wood', 0x4a2214); part([[0.65, 0.02], [0.65, 1.02], [0.56, 1.06], [0.5, 1.0], [0.5, 0.55], [0.46, 0.47], [0.04, 0.48], [-0.02, 0.42], [0, 0.3]], 'leather', col); part([[0.54, 1.07], [0.67, 1.07], [0.67, 1.1], [0.54, 1.1], [0.54, 1.07]], 'steel', GOLD);
  for (const a of [a0, a1]) { const p = new THREE.Shape([[0, 0.02], [0, 0.45], [0.48, 0.5], [0.5, 1.06], [0.65, 1.04], [0.65, 0.02]].map((q) => new THREE.Vector2(q[0] + r, q[1]))); F.geo(new THREE.ExtrudeGeometry(p, { depth: 0.05, bevelEnabled: false, curveSegments: 1 }), x, 0, z, 'wood', 0x5a2816, { ry: a - PI / 2 + (a === a0 ? 0.03 : 0) }); }
  return F;
}

// ---------- craps, three card poker, baccarat, video poker, keno and the races (fitcasino2.js) ----------
// Four table pads (4 x 3 m, players on the -z side; the last one keeps its palm), and the right wall: the race lounge in
// the corner, the keno lounge, then the video poker machines.
const PADS = [[10.5, 0.8], [17, 0.8], [10.5, 7.2], [17, 7.2]];
function moreGames(F, { g, rnd, solid, cb, spot, person, some, neon, sign }) {
  const S = fc2.SPOTS, deal = (x, z, k) => person(staff([0xffdbac, 0xc68642, 0x8d5524, 0xf1c27d][k % 4]), x, z, PI, 'chat');
  PADS.forEach(([x, z], i) => F.box(x, 0.012, z, 4.6, 0.02, 3.6, 'carpetDeep', 0xc88a2c, { bevel: 0.006 }).box(x, 0.022, z, 4.3, 0.02, 3.3, 'carpetDeep', i % 2 ? 0x1f5a56 : 0x7a2140, { bevel: 0.006 }));
  const put = ([x, z], fn, act, hx, oz, name, col, crew) => { // (oz: the table's middle from where it is placed)
    F.at(x, z, 0, () => fn(F, rnd)); solid(x, z + oz, hx, 0.85, 1.15); spot(x + S[act][0], z + S[act][1], 1.7, act, 0); F.lamp(x, 2.9, z + oz, 0xffe6b8, 0.9, 2.4);
    crew.forEach(([u, v], k) => deal(x + u, z + v, k + name.length)); sign(g, name.toUpperCase(), 2.3, 0.46, x, 3.9, z + oz - 0.04, PI, '#1a0d08', col); F.box(x, 3.9, z + oz, 2.44, 0.6, 0.06, 'steel', GOLD, { bevel: 0.015 }); for (const s of [-1, 1]) F.rod([x + s * 0.9, 4.2, z + oz], [x + s * 0.9, H, z + oz], 0.012, 'steel', GOLD, 5);
  };
  put(PADS[0], fc2.crapsTable, 'craps', 1.85, 0, 'Craps', '#ff5a4a', [[-0.75, 1.3], [0.75, 1.3]]); some(0.7, PADS[0][0] - 1.45, PADS[0][1] - 1.3, 0.3); some(0.6, PADS[0][0] + 1.45, PADS[0][1] - 1.3, -0.3);
  put([PADS[1][0], PADS[1][1] + 0.7], fc2.threeCardTable, 'threecard', 1.7, -0.8, 'Three Card', '#59c8ff', [[0, 0.6]]); some(0.6, PADS[1][0] - 1.72, PADS[1][1] - 0.7, 0.9);
  put([PADS[2][0], PADS[2][1] + 0.7], fc2.baccaratTable, 'baccarat', 1.95, -0.8, 'Baccarat', '#ffc04a', [[0, 0.6]]); some(0.6, PADS[2][0] + 1.9, PADS[2][1] - 0.7, -0.9);
  { const [x, z] = PADS[3]; planter(F, x, z, 0.62, 0.55, rnd); palmTree(F, x, z, 2.7, rnd, 0.4); solid(x, z, 0.62, 0.62, 2.4); for (const s of [-1, 1]) { F.at(x, z + s * 1.4, 0, () => rope(F, -1.9, 1.9)); solid(x, z + s * 1.4, 1.95, 0.08, 0.95); } F.lamp(x, 3.4, z, 0xffdca8, 0.8, 2.4); }
  for (let i = 0; i < 6; i++) { const x = W2 - 0.49, z = -11.2 + i; F.at(x, z, -PI / 2, () => fc2.videoPoker(F, i)); fc.chair(F, x - 0.98, z, PI / 2, i % 2 ? 0xc8502c : 0x1f5a56); spot(x - 1.15, z, 0.95, 'videopoker', PI / 2); }
  cb(W2 - 0.49, -8.7, 0, 1, 3, 0.36, 1.4); neon(g, 'Video Poker', '#ff8ad0', 3.2, W2 - 0.26, 2.6, -8.7, -PI / 2); for (const v of [2.42, 2.78]) F.box(W2 - 0.2, v, -8.7, 0.1, 0.02, 3, 'steel', GOLD, { bevel: 0 }); F.lamp(W2 - 1.4, 2.8, -10, 0xffc890, 0.6, 2).lamp(W2 - 1.4, 2.8, -7.4, 0xffc890, 0.6, 2);
  for (const [z, fn, which, act, hx, oz, hz, back] of [[-18.5, fc2.raceLounge, 'race', 'races', 2.05, -1.12, 0.3, 2.1], [-14, fc2.kenoLounge, 'keno', 'keno', 1.8, -0.72, 0.32, 1.9]]) { // (their screens' backs on the wall)
    const x = W2 - 0.47, P = (a, b) => [x + b, z - a]; F.at(x, z, PI / 2, () => fn(F)); fc2.liveScreens(g, which, x, z, PI / 2);
    cb(...P(0, oz), 0, -1, hx, hz, 1.2); cb(...P(0, 0.12), 0, -1, back, 0.2, 3.4); spot(...P(...S[act]), 1.8, act, PI / 2); some(0.7, ...P(which === 'race' ? 1.65 : 1.2, S[act][1] - 0.15), PI / 2);
  }
}

// ---------- the floor ----------
// a big room full of small things: narrow bevels and fewer sides on the small round ones
function lite(f) {
  const { box, cyl } = Fit.prototype;
  f.box = function (x, y, z, w, h, d, n, c, o) { const b = o?.bevel, big = w * h * d > 0.06; return box.call(this, x, y, z, w, h, d, n, c, !big && b === undefined ? { ...o, bevel: 0 } : b > 0.018 ? { ...o, bevel: 0.018 } : b && b < 0.0125 ? { ...o, bevel: 0 } : o); };
  f.cyl = function (x, y, z, r, h, n, c, o) { const q = r < 0.05 ? 6 : r < 0.12 ? 8 : r < 0.3 ? 12 : r < 0.7 ? 18 : 40; return cyl.call(this, x, y, z, r, h, n, c, (o?.seg || 16) > q ? { ...o, seg: q } : o); };
  return f;
}
function build(store, y, K) {
  const { shared, sign, neon, basic, randomLook, makeCharacter, placeCharacter } = K, sh = shared(), { sky, carpet } = paint(), rnd = seed(4242); let F = null; const zones = [], zone = () => { const f = lite(new Fit()); if (zones.length) f.share(zones[0]); f.room = { W: W2, D: D2, h: H, y: 0 }; zones.push(f); F = f; }; // (a Fit per part of the floor: what's behind you isn't drawn)
  const x0 = store.x, z0 = store.z, g = new THREE.Group(); g.position.set(x0, y, z0); g.name = 'shop:casino'; g.visible = false; K.scene.add(g);
  const boxes = [], spots = [], people = [], pics = new Sheet(), tvs = new Sheet();
  const cb = (x, z, ux, uz, hu, hv, h) => { const b = makeBox(x0 + x, z0 + z, ux, uz, hu, hv, y - 1, h + 1); boxes.push(b); return b; }, solid = (x, z, hx, hz, h) => cb(x, z, 1, 0, hx, hz, h);
  const spot = (x, z, r, act, h, o) => spots.push({ x: x0 + x, z: z0 + z, r, act, h, ...o });
  const person = (look, x, z, h, pose) => { const ch = makeCharacter(look); g.add(ch.g); placeCharacter(ch, x, 0, z, h); const p = { ch, x: x0 + x, z: z0 + z, lx: x, lz: z, h, pose, y }; people.push(p); return p; };
  const some = (n, x, z, h, pose = 'stand') => { if (people.length < 12 && Math.random() < n) { person(randomLook(), x, z, h, pose); return true; } return false; };

  zone();
  // ---- the shell: coral walls over walnut, a gold rail, the sunset overhead inside a lit cove
  F.shell({ w: W - 0.3, d: D - 0.3, h: H, floor: null, ceil: null, wall: { all: ['plaster', 0xc85a3e], s: ['plaster', 0xb8482f] }, dado: [1.25, 'wood', 0x5a2816, undefined, ['steel', GOLD]], base: ['steel', GOLD], sides: 'nsew', step: 0.9 });
  F.room = { W: W2, D: D2, h: H, y: 0 };
  for (const [a, b, u, v, l] of [[0, D2 + 0.4, 0, -1, W2], [0, -D2 - 0.4, 0, 1, W2], [W2 + 0.4, 0, -1, 0, D2], [-W2 - 0.4, 0, 1, 0, D2]]) cb(a, b, u, v, 0.4, l + 0.8, 7);
  { const k = pics.P.length / 3, a = W2 - 0.15, b = D2 - 0.15; pics.P.push(-a, H, -b, a, H, -b, a, H, b, -a, H, b); pics.U.push(0, 1, 1, 1, 1, 0.25, 0, 0.25); pics.I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  for (const [a, b, w, d] of [[0, D2 - 0.75, W - 0.3, 1.2], [0, -D2 + 0.75, W - 0.3, 1.2], [W2 - 0.75, 0, 1.2, D - 2.7], [-W2 + 0.75, 0, 1.2, D - 2.7]]) {
    const s = w > d; F.box(a, H - 0.4, b, w, 0.34, d, 'plaster', 0x7a2a34, { bevel: 0.01 }).box(a - (s ? 0 : Math.sign(a) * 0.6), H - 0.4, b - (s ? Math.sign(b) * 0.6 : 0), s ? W - 2.6 : 0.05, 0.4, s ? 0.05 : D - 2.6, 'steel', GOLD, { bevel: 0.012 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(s ? W - 2.8 : 0.05, 0.05, s ? 0.05 : D - 2.8), sh.led2); m.position.set(a - (s ? 0 : Math.sign(a) * 0.52), H - 0.19, b - (s ? Math.sign(b) * 0.52 : 0)); g.add(m);
    const n = Math.round((s ? w : d) / 4.6); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * (s ? w : d); F.spot(a + (s ? t : 0), H - 0.57, b + (s ? 0 : t), 0xffd2a0, 0.45); }
  }
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) F.lamp(i * 7.4, H - 0.5, j * 8.4, 0xffd9b0, 0.55, 5);
  // pilasters with lamps between the panels
  const pil = (x, z, ry) => F.at(x, z, ry, () => { F.box(0, 2.35, 0.06, 0.42, 4.6, 0.12, 'wood', 0x5a2816, { bevel: 0 }).box(0, 2.35, 0.128, 0.16, 4.2, 0.016, 'steel', GOLD, { bevel: 0 }).box(0, 0.2, 0.1, 0.52, 0.4, 0.2, 'steel', GOLD, { bevel: 0.02 }); F.cyl(0, 2.42, 0.2, 0.035, 0.12, 'steel', GOLD, { seg: 8 }).cyl(0, 2.58, 0.2, 0.1, 0.2, 'steel', COPPER, { seg: 12, r2: 0.05 }).glowBall(0, 2.68, 0.2, 0.085, 0xffd8a0, 8); F.lamp(0, 2.6, 0.7, 0xffc080, 0.3, 1.5); });
  for (const x of [-26, -14.4, 14.4, 20, 26]) pil(x, -D2 + 0.15, 0); for (const x of [-13.2, -6, 6, 9.4, 26]) pil(x, D2 - 0.15, PI);
  for (const z of [-15.2, -4.6, 11.4]) pil(W2 - 0.15, z, -PI / 2); for (const z of [-15.4, 4.2, 8.4]) pil(-W2 + 0.15, z, PI / 2);
  // murals in gold frames
  const mural = (x, z, ry, w, h, yy, u0, u1) => { F.at(x, z, ry, () => { for (const s of [-1, 1]) F.box(0, yy + s * (h / 2 + 0.04), 0.03, w + 0.16, 0.08, 0.06, 'steel', GOLD, { bevel: 0.01 }).box(s * (w / 2 + 0.04), yy, 0.03, 0.08, h, 0.06, 'steel', GOLD, { bevel: 0.01 }); }); pics.add(x + Math.sin(ry) * 0.02, yy, z + Math.cos(ry) * 0.02, w, h, [u0, 0.002, u1, 0.248], ry); };
  mural(17.6, D2 - 0.15, PI, 15, 2.6, 2.95, 0.05, 0.98); mural(-20, D2 - 0.15, PI, 10, 2.6, 2.95, 0.0, 0.62); mural(-W2 + 0.15, -5.6, PI / 2, 14, 2.1, 3.35, 0.0, 1); mural(W2 - 0.15, -10, -PI / 2, 8.6, 2.4, 3.05, 0.42, 1); mural(8, -D2 + 0.15, 0, 9, 2.4, 3.0, 0.3, 0.96);
  // ---- in by the doors: a sun in marble on the floor, two palms, the name over your head
  F.at(0, -D2 + 0.15, 0, () => {
    F.box(0, 1.34, 0.03, 4.6, 2.68, 0.06, 'steel', GOLD, { bevel: 0.01 }); for (const s of [-1.5, -0.5, 0.5, 1.5]) { F.box(s * 1.08, 1.24, 0.065, 1.0, 2.4, 0.04, 'steel', 0xb98a34, { bevel: 0.01 }).print(s * 1.08, 1.32, 0.092, 0.74, 1.9, 'white', 0x24303a); const e = (Math.abs(s) < 1 ? -1 : 1) * Math.sign(s) * -0.36; F.cyl(s * 1.08 + e, 1.1, 0.14, 0.014, 0.8, 'steel', 0xf0d080, { seg: 8 }); for (const yy of [0.76, 1.44]) F.box(s * 1.08 + e, yy, 0.115, 0.02, 0.02, 0.05, 'steel', GOLD, { bevel: 0 }); }
    F.glowBox(0, 2.94, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit');
  });
  F.cyl(0, 0.006, -16.6, 3.1, 0.012, 'steel', GOLD, { seg: 56 }).cyl(0, 0.012, -16.6, 3.0, 0.014, 'marble', 0xe8d2b0, { seg: 56 });
  for (let i = 0; i < 16; i++) { const q = new THREE.CircleGeometry(i % 2 ? 2.4 : 2.85, 3, i * PI / 8 + 0.07, PI / 8 - 0.14); F.geo(q, 0, 0.0265, -16.6, 'marble', i % 2 ? 0xd8793a : 0xb03a2a, { rx: -PI / 2 }); } F.cyl(0, 0.024, -16.6, 1.0, 0.014, 'marble', 0xf0b040, { seg: 40 });
  for (const s of [-1, 1]) { planter(F, s * 4.2, -17.2, 0.7, 0.6, rnd); palmTree(F, s * 4.2, -17.2, 3.5, rnd, 0.45); solid(s * 4.2, -17.2, 0.72, 0.72, 2.4); }
  F.at(0, -12.4, PI, () => { // (hung over the aisle, read as you come in; a copper sun behind it)
    const sun = new THREE.CylinderGeometry(1.5, 1.5, 0.08, 40, 1, false, PI / 2, PI); F.geo(sun, 0, 3.62, -0.14, 'steel', COPPER, { rx: PI / 2 }).geo(new THREE.TorusGeometry(1.5, 0.035, 8, 40, PI), 0, 3.62, -0.1, 'steel', GOLD);
    for (let i = 0; i < 11; i++) { const a = (PI * (i + 0.5)) / 11, l = i % 2 ? 1.95 : 2.25; if (Math.sin(a) * l < 1.45) tubeOf(F, [[Math.cos(a) * 1.5, 3.62 + Math.sin(a) * 1.5, -0.12], [Math.cos(a) * l, 3.62 + Math.min(1.42, Math.sin(a) * l), -0.12]], 0.022, 0xffb02e, 1, 5); }
    F.box(0, 3.42, -0.14, 6.4, 0.1, 0.1, 'steel', GOLD, { bevel: 0.015 }); script(F, 3.72, 0.62); for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) F.rod([x, 3.42, -0.1], [x, 4.55, 0.0], 0.008, 'steel', GOLD, 4); F.rod([2.15, 4.02, -0.13], [2.15, 4.98, 0.0], 0.008, 'steel', GOLD, 4); F.rod([-3.1, 4.02, -0.14], [3.1, 4.02, -0.14], 0.012, 'steel', GOLD, 5); for (const s of [-1, 1]) F.rod([s * 3.1, 3.46, -0.14], [s * 3.1, H, -0.14], 0.014, 'steel', GOLD, 6);
  });
  zone();
  // ---- the Sunburn Bar: a ring of a counter round a tower of bottles, under a crown of screens
  F.at(BAR.x, BAR.z, 0, () => {
    F.lathe([[4.0, 0], [4.0, 0.14], [4.08, 0.16], [4.02, 1.02], [4.1, 1.08]], 0, 0, 0, 'wood', 0x6a3018, 64).lathe([[3.35, 1.08], [4.32, 1.08], [4.36, 1.11], [4.32, 1.145], [3.35, 1.145]], 0, 0, 0, 'marbleDark', null, 64).lathe([[3.4, 1.08], [3.4, 0]], 0, 0, 0, 'wood', 0x3a1a10, 48);
    for (const [r, yy] of [[4.085, 0.3], [4.075, 0.62], [4.065, 0.94]]) F.geo(new THREE.TorusGeometry(r, 0.016, 3, 48), 0, yy, 0, 'steel', GOLD, { rx: PI / 2 }); F.geo(new THREE.TorusGeometry(4.34, 0.028, 6, 56), 0, 0.22, 0, 'steel', GOLD, { rx: PI / 2 }); for (let i = 0; i < 16; i++) { const a = (i * PI) / 8 + 0.2; F.rod([Math.sin(a) * 4.02, 0.22, Math.cos(a) * 4.02], [Math.sin(a) * 4.34, 0.22, Math.cos(a) * 4.34], 0.012, 'steel', GOLD, 5); }
    F.cyl(0, 0.004, 0, 3.38, 0.012, 'rubber', 0x2a1a18, { seg: 40 });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI + 0.05; if (i % 6 === 0) continue; F.at(0, 0, a, () => chair(F, 0, 4.95, PI, i % 2 ? 0xc8502c : 0x1f6a64, 0.76)); } // (gaps to order at)
    for (const [r, yy] of [[1.25, 0], [1.05, 1.0], [0.8, 1.5], [0.55, 2.0]]) F.lathe([[0.001, 0], [r, 0], [r, yy ? 0.46 : 0.96], [r + 0.04, yy ? 0.47 : 0.97], [r + 0.04, yy ? 0.5 : 1.0], [0.001, yy ? 0.5 : 1.0]], 0, yy, 0, 'wood', 0x4a2214, 36);
    F.nb = true; const LQ = [0xc8801e, 0x8a3a12, 0xe8e0cc, 0x2a6a3a, 0x7a1420, 0x3a6fb0, 0xe0a030]; for (const [r, yy, n] of [[1.17, 1.0, 24], [0.93, 1.5, 19], [0.68, 2.0, 14], [0.4, 2.5, 8]]) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; F.can(Math.sin(a) * r, yy, Math.cos(a) * r, 0.034 + (i % 3) * 0.004, 0.27 + ((i * 7) % 5) * 0.016, 'white', LQ[(i * 3) % 7], { neck: true, glass: LQ[(i * 3) % 7], cap: i % 2 ? GOLD : 0x1a1a1a, seg: 6 }); } F.nb = false;
    for (const [r, yy] of [[1.27, 1.03], [1.02, 1.53], [0.77, 2.03]]) tubeOf(F, ringPts(r, yy - 0.05), 0.012, 0xffb04a, 32, 4);
    for (const a of [0.8, 2.4, 3.9, 5.5]) F.at(0, 0, a, () => { F.box(0, 1.33, 3.62, 0.34, 0.06, 0.12, 'steel', GOLD, { bevel: 0.01 }); for (const s of [-0.11, 0, 0.11]) F.cyl(s, 1.44, 3.64, 0.014, 0.17, 'wood', [0xc8302a, 0xe8a030, 0x1f6a64][Math.round(s * 9) + 1], { seg: 8 }); F.cyl(0, 1.22, 3.62, 0.03, 0.18, 'steel', GOLD, { seg: 10 }); });
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.35; F.at(0, 0, a, () => (i % 3 ? fs.beerGlass(F, 0.1, 1.145, 4.08, 1) : F.cyl(0.1, 1.23, 4.08, 0.02, 0.17, 'powder', 0xff7a3a, { r2: 0.042, seg: 12 }).geo(new THREE.TorusGeometry(0.03, 0.008, 5, 10), 0.14, 1.31, 4.08, 'powder', 0xffd05a))); }
    // the crown: a copper drum with ten screens looking out and down, rings of light, hung from the ceiling
    F.lathe([[2.9, 2.75], [3.3, 2.78], [3.75, 4.0], [3.6, 4.1], [2.9, 4.1], [2.9, 2.75]], 0, 0, 0, 'powder', 0x1c1a34, 50); for (const [r, yy] of [[3.32, 2.74], [3.78, 4.06]]) F.geo(new THREE.TorusGeometry(r, 0.05, 6, 48), 0, yy, 0, 'steel', COPPER, { rx: PI / 2 });
    tubeOf(F, ringPts(3.1, 2.71, 24), 0.03, 0xff9a3a, 60, 5); tubeOf(F, ringPts(3.76, 4.12, 24), 0.03, 0xff3f7a, 60, 5);
    for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; F.rod([Math.sin(a) * 3.2, 4.08, Math.cos(a) * 3.2], [Math.sin(a) * 3.2, H, Math.cos(a) * 3.2], 0.016, 'steel', GOLD, 6); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI; F.at(0, 0, a, () => F.box(0, 3.39, 3.565, 2.02, 1.12, 0.06, 'powder', 0x0c0c10, { rx: 0.35, bevel: 0.01 })); const r = 3.612; tvs.add(BAR.x + Math.sin(a) * r, 3.374, BAR.z + Math.cos(a) * r, 1.94, 1.04, PART[i % 4], a, 0.35); }
    for (const [x, z] of [[0, 0], [2, 2], [-2, 2], [2, -2], [-2, -2]]) F.lamp(x, 2.6, z, 0xffc888, 0.7, 2.4);
  });
  for (let i = 0; i < 6; i++) { const a = (i * PI) / 6; cb(BAR.x, BAR.z, Math.cos(a), Math.sin(a), 4.3, 1.16, 1.2); }
  cb(BAR.x, BAR.z, 1, 0, 1.0, 1.0, 2.6);
  for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + 0.05; spot(BAR.x + Math.sin(a) * 5.3, BAR.z + Math.cos(a) * 5.3, 1.7, 'drinks', a + PI); }
  person(staff(0xc68642), BAR.x, BAR.z - 2.4, PI, 'stand');
  for (const a of [1.36, 2.4, 4.24, 5.3]) some(0.5, BAR.x + Math.sin(a) * 5.35, BAR.z + Math.cos(a) * 5.35, a + PI, 'chat');
  for (const [x, z] of [[-6.9, -10], [6.9, -10], [-6.9, 4], [6.9, 4]]) { column(F, x, z); solid(x, z, 0.55, 0.55, 5); }
  zone();
  // ---- slots: a row down the left wall, and four islands of six round a palm
  let nS = 0; const slotAt = (x, z, ry, k, col) => { F.at(x, z, ry, () => fc.slot(F, k)); const c = Math.sin(ry), s = Math.cos(ry); chair(F, x + c * 0.98, z + s * 0.98, ry + PI, col); const o = nS++ % 5 === 2 && some(0.6, x + c * 1.32, z + s * 1.32, ry + PI); spot(x + c * 1.15, z + s * 1.15, 0.95, 'slots', ry + PI, o ? { busy: true } : null); };
  for (let i = 0; i < 12; i++) slotAt(-W2 + 0.64, -13.4 + i * 1.38, PI / 2, Math.floor(i / 3) + 1, 0xb8452a); cb(-W2 + 0.7, -5.6, 1, 0, 0.45, 8.6, 2);
  for (const z of [-14.4, 3.2]) { planter(F, -W2 + 0.8, z, 0.42, 0.6, rnd, 9); }
  [[-18, -10], [-18, -1.4], [-11, -5.8], [-11.2, 3.2]].forEach(([x, z], p) => {
    F.cyl(x, 0.635, z, 1.21, 1.27, 'wood', 0x4a2214, { seg: 24 }).cyl(x, 1.62, z, 1.2, 0.9, 'wood', 0x3a1a10, { seg: 24 }).geo(new THREE.TorusGeometry(1.2, 0.04, 5, 28), x, 2.07, z, 'steel', GOLD, { rx: PI / 2 }).cyl(x, 2.08, z, 1.17, 0.02, 'dirt', null, { seg: 24 });
    F.at(x, z, 0, () => tubeOf(F, ringPts(1.225, 2.0, 24), 0.02, [0xff9a3a, 0xff4f8a, 0x40e0d0, 0xffd24a][p], 32, 5));
    for (let i = 0; i < 10; i++) { const a = i * 0.63; F.geo(LEAF(), x + Math.sin(a) * 0.82, 2.07, z + Math.cos(a) * 0.82, 'leather', i % 3 ? 0x3f7a35 : 0xc8452e, { sx: 0.5, sy: 0.45, sz: 0.45, lean: 0.8, yaw: a }); }
    palmTree(F, x, z, 1.9, rnd, 2.0);
    for (let i = 0; i < 6; i++) { const a = (i * PI) / 3 + PI / 6; slotAt(x + Math.sin(a) * 1.4, z + Math.cos(a) * 1.4, a, p * 2 + (i >> 1), p % 2 ? 0x1f6a64 : 0xb8452a); }
    for (let i = 0; i < 3; i++) { const a = (i * PI) / 3 + PI / 6; cb(x, z, Math.cos(a), Math.sin(a), 1.0, 1.72, 2); }
    F.lamp(x, 3.1, z, 0xffc0a0, 0.5, 2.4);
  });
  tvs.add(-W2 + 0.3, 3.35, 6.3, 3.6, 1.8, PART[3], PI / 2); F.box(-W2 + 0.22, 3.35, 6.3, 0.12, 1.96, 3.76, 'steel', GOLD, { bevel: 0.02 });
  zone();
  // ---- the pit: three blackjack tables and roulette
  for (const [x, z] of [[9.6, -13.6], [16.2, -13.6], [10.4, -6.8]]) {
    F.at(x, z, 0, () => { fc.blackjack(F, rnd); fc.tableChairs(F, 1, 0x1f5a56); }); F.lamp(x, 2.5, z - 0.8, 0xffe6b8, 0.8, 1.9); cb(x, z - 0.8, 1, 0, 1.7, 0.85, 1.2);
    person(staff([0xffdbac, 0xc68642, 0x8d5524, 0xf1c27d][people.length % 4]), x, z + 0.6, PI, 'chat'); for (const a of [-0.9, 0.9]) some(0.35, x + Math.sin(a) * 2.2, z - Math.cos(a) * 2.2, -a);
    spot(x, z - 2.2, 1.6, 'blackjack', 0);
  }
  const rx = 17, rz = -6.6; F.at(rx, rz, 0, () => fc.roulette(F, rnd)); F.lamp(rx, 2.5, rz, 0xffe6b8, 0.9, 1.9);
  const spin = new THREE.Mesh(sh.disc, sh.wheel); spin.scale.setScalar(0.61); spin.rotation.x = -PI / 2; spin.position.set(rx + 1.02, 1.052, rz); g.add(spin);
  F.lathe([[0.001, 0], [0.09, 0], [0.05, 0.03], [0.03, 0.1], [0.045, 0.13], [0.001, 0.17]], rx + 1.02, 1.056, rz, 'steel', GOLD, 20);
  cb(rx, rz, 1, 0, 1.75, 0.85, 1.2); person(staff([0xffdbac, 0xc68642, 0x8d5524, 0xf1c27d][people.length % 4]), rx, rz + 1.3, PI, 'chat'); some(0.5, rx - 1.3, rz - 1.4, 0); spot(rx, rz - 1.5, 1.6, 'roulette', 0);
  // the Lucky Wheel, left of the doors
  const lx = -8.6, lz = -D2 + 0.45; F.at(lx, lz, 0, () => fc.luckyStand(F, 2.2, 1.3)); const face = new THREE.Mesh(sh.disc, sh.lucky); face.scale.setScalar(1.3); face.position.set(lx, 2.2, lz + 0.05); g.add(face);
  solid(lx, lz, 0.9, 0.3, 3.6); spot(lx, lz + 1.9, 1.3, 'wheel', PI);
  zone();
  // ---- hotel registration: black marble and gold, a winged sign over it
  F.at(-20.2, -18.6, 0, () => {
    F.box(0, 0.52, 0, 7.6, 1.04, 0.7, 'marbleDark', null, { bevel: 0.012 }).box(0, 1.08, 0.04, 7.9, 0.07, 0.95, 'marble', 0xf0dcc0, { bevel: 0.014 }).box(0, 0.06, 0.02, 7.64, 0.12, 0.74, 'steel', GOLD, { bevel: 0.01 });
    for (let i = 0; i < 9; i++) F.box(-3.6 + i * 0.9, 0.56, 0.36, 0.05, 0.86, 0.02, 'steel', GOLD, { bevel: 0.004 }); for (const x of [-2.4, 0, 2.4]) F.at(x, -0.1, PI, () => { F.box(0, 1.34, 0.02, 0.52, 0.34, 0.025, 'powder', 0x16181c, { bevel: 0.006 }).lit(0, 1.34, 0.035, 0.48, 0.3, 'white', 0x3a78a8).box(0, 1.14, 0, 0.05, 0.12, 0.04, 'powder', 0x16181c); });
    F.lathe([[0.001, 0], [0.07, 0], [0.065, 0.02], [0.03, 0.05], [0.001, 0.055]], 1.2, 1.115, 0.2, 'steel', GOLD, 16); fs.vase(F, -1.2, 1.115, 0.1, 0xd8693a);
    F.box(0, 1.65, -3.17, 7.4, 3.3, 0.12, 'wood', 0x5a2816, { bevel: 0.01 }); for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) { F.box(-2.2 + i * 0.4, 1.2 + r * 0.3, -3.09, 0.34, 0.25, 0.06, 'wood', 0x2a120a, { bevel: 0 }); if ((i * 5 + r * 3) % 7 < 5) F.box(-2.2 + i * 0.4, 1.19 + r * 0.3, -3.055, 0.05, 0.12, 0.01, 'steel', GOLD, { bevel: 0 }); }
    F.box(0, 3.34, -3.0, 8.2, 0.12, 0.5, 'steel', GOLD, { bevel: 0.02 }); F.pendant(-2.5, H, 0, 2.2, 0xb8452a, 0.2, 0xffd0a0, 0.9).pendant(0, H, 0, 2.2, 0xb8452a, 0.2, 0xffd0a0, 0.9).pendant(2.5, H, 0, 2.2, 0xb8452a, 0.2, 0xffd0a0, 0.9);
  });
  sign(g, 'HOTEL REGISTRATION', 5.2, 0.56, -20.2, 2.86, -21.7, 0, '#1a0d08', '#ffd27a'); solid(-20.2, -18.6, 3.95, 0.5, 1.1); person(staff(0x8d5524), -20.2, -19.9, 0, 'stand');
  for (const x of [-25.4, -15.3]) { planter(F, x, -18.6, 0.5, 0.6, rnd); palmTree(F, x, -18.6, 2.9, rnd, 0.45); solid(x, -18.6, 0.5, 0.5, 2.2); }
  zone();
  // ---- poker, and the high-limit salon behind a gold screen
  const pk = (x, z, hi) => {
    F.at(x, z, 0, () => fc.poker(F, rnd, hi)); F.lamp(x, 2.6, z, 0xffe6b8, 0.9, 2); const l = new THREE.Mesh(sh.pkRim, sh.led); l.scale.set(1.5, 0.92, 0.22); l.rotation.x = PI / 2; l.position.set(x, 0.735, z); g.add(l);
    for (const [a, b] of [[-1.55, -0.55], [-0.85, -1.05], [0, -1.18], [0.85, -1.05], [1.55, -0.55]]) chair(F, x + a * 1.12, z + b * 1.12, Math.atan2(-a, -b), hi ? 0x7a1a24 : 0x1f6a64, 0.5);
    cb(x, z, 1, 0, 1.6, 1.0, 1.1); person(staff([0xffdbac, 0xc68642, 0x8d5524, 0xf1c27d][people.length % 4]), x, z + 1.35, PI, 'chat'); spot(x, z - 1.55, 1.8, hi ? 'pokerhi' : 'poker', 0);
  };
  pk(-9.6, 12.6, false); pk(-20, 15.6, true);
  const screen = (x, z, L, ry) => { F.plain = true; F.at(x, z, ry, () => { F.box(0, 0.35, 0, L, 0.7, 0.16, 'wood', 0x5a2816).box(0, 0.72, 0, L + 0.04, 0.05, 0.2, 'steel', GOLD).box(0, 2.7, 0, L + 0.04, 0.1, 0.14, 'steel', GOLD); const n = Math.round(L / 0.2); for (let i = 0; i <= n; i++) F.box((i / n - 0.5) * (L - 0.06), 1.7, 0, 0.035, 1.92, 0.06, 'steel', i % 4 ? 0xc8963a : COPPER); for (const s of [-1, 1]) F.box(s * L / 2, 1.42, 0, 0.16, 2.84, 0.2, 'wood', 0x5a2816); }); F.plain = false; const c = Math.abs(Math.cos(ry)) > 0.5; solid(x, z, c ? L / 2 : 0.12, c ? 0.12 : L / 2, 2.8); };
  screen(-24.3, 9.6, 5.1, 0); screen(-15.9, 9.6, 4.6, 0); screen(-13.6, 12.1, 4.8, PI / 2); screen(-13.6, 19.4, 4.9, PI / 2);
  F.box(-20, 0.012, 15.6, 9, 0.02, 7.6, 'carpetDeep', 0xc8963a, { bevel: 0.006 }).box(-20, 0.022, 15.6, 8.7, 0.02, 7.3, 'carpetDeep', 0x3a1030, { bevel: 0.006 }); F.at(-20, 15.6, 0, () => { F.cyl(0, H - 0.03, 0, 0.12, 0.05, 'steel', GOLD, { seg: 16 }); for (const [R0, yy] of [[1.15, 3.55], [0.8, 3.8], [0.45, 4.05]]) { F.geo(new THREE.TorusGeometry(R0, 0.045, 6, 36), 0, yy, 0, 'steel', GOLD, { rx: PI / 2 }); tubeOf(F, ringPts(R0, yy - 0.055), 0.02, 0xffdca0, 32, 4); const n = Math.round(R0 * 16); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; F.glowBox(Math.sin(a) * R0, yy - 0.17, Math.cos(a) * R0, 0.018, 0.16, 0.018, 0xfff0d0); } for (let i = 0; i < 3; i++) { const a = i * 2.09 + R0; F.rod([Math.sin(a) * R0, yy, Math.cos(a) * R0], [0, H - 0.05, 0], 0.006, 'steel', GOLD, 4); } } });
  for (const s of [-1, 1]) F.at(-20 + s * 1.7, 9.0, s * 0.5, () => rope(F, -0.6, 0.6));
  neon(g, 'High Limit', '#ffcf5a', 2.8, -20, 3.4, 9.587, PI); neon(g, 'High Limit', '#ffcf5a', 2.8, -20, 3.4, 9.613, 0); F.box(-20, 2.78, 9.6, 3.5, 0.12, 0.16, 'steel', GOLD, { bevel: 0.012 }); for (const s of [-1, 1]) F.rod([-20 + s * 1.2, 2.84, 9.6], [-20 + s * 1.2, H, 9.6], 0.012, 'steel', GOLD, 6);
  banquette(F, -20, 18.9, 1.7, -PI * 0.36, PI * 0.36, 0x7a1a24); solid(-20, 21.1, 1.6, 0.4, 1.1); for (const q of [-1, 1]) solid(-20 + q * 1.75, 20.3, 0.35, 0.5, 1.1); for (const x of [-25.9, -14.6]) { planter(F, x, 20.8, 0.5, 0.6, rnd); palmTree(F, x, 20.8, 3.0, rnd, 0.45); solid(x, 20.8, 0.5, 0.5, 2.2); }
  for (const z of [12.4, 13.4, 17.6, 18.6]) slotAt(-W2 + 0.64, z, PI / 2, 5, 0x7a1a24); cb(-W2 + 0.7, 12.9, 1, 0, 0.45, 1.05, 2); cb(-W2 + 0.7, 18.1, 1, 0, 0.45, 1.05, 2);
  neon(g, 'Poker', '#40e0d0', 2.8, -9.6, 3.5, D2 - 0.17, PI);
  // ---- the cashier's cage at the back (rob it: aim at the cashier, main.js)
  F.at(0, D2 - 3, PI, () => fc.cage(F, 10)); cb(0, D2 - 3, 0, 1, 0.5, 5, 1.2); cb(0, D2 - 3, 0, 1, 0.5, 5, 4.2).thru = true; for (const s of [-1, 1]) { F.box(s * 5.12, 1.95, D2 - 1.65, 0.16, 3.9, 3.0, 'wood', 0x5a2816, { bevel: 0.01 }); solid(s * 5.12, D2 - 1.65, 0.1, 1.5, 4); }
  F.at(0, D2 - 0.15, PI, () => { // racks of chips, the vault's door, the board of rates
    F.plain = true; for (const s of [-1, 1]) { F.box(s * 3, 1.05, 0.16, 2.3, 2.1, 0.03, 'wood', 0x2a120a).box(s * 3, 2.12, 0.24, 2.4, 0.06, 0.5, 'wood', 0x5a2816); for (const k of [-1, 1]) F.box(s * 3 + k * 1.16, 1.05, 0.24, 0.06, 2.1, 0.46, 'wood', 0x5a2816); for (let r = 0; r < 4; r++) { F.box(s * 3, 0.3 + r * 0.46, 0.24, 2.28, 0.04, 0.44, 'wood', 0x5a2816); for (let i = 0; i < 13; i++) { const h = 0.16 + ((i * 5 + r * 3) % 4) * 0.045; F.box(s * 3 - 1.02 + i * 0.17, 0.32 + r * 0.46 + h / 2, 0.3, 0.11, h, 0.22, 'powder', [0xc62828, 0x1f5fc0, 0x2e8a3a, 0x1a1a1c, 0x7a2fa0, 0xf0b428, 0xf2f2f2][(i >> 1) % 7]); } } } F.plain = false;
    F.box(0, 1.1, 0.06, 2.1, 2.2, 0.12, 'steel', 0x6a6e74, { bevel: 0.02 }).cyl(0, 1.12, 0.16, 0.86, 0.12, 'steel', 0xb4b8bc, { seg: 32, rx: PI / 2 }).geo(new THREE.TorusGeometry(0.86, 0.035, 6, 32), 0, 1.12, 0.21, 'steel', GOLD); for (let i = 0; i < 3; i++) F.rod([Math.cos(i * 1.047) * 0.34, 1.12 + Math.sin(i * 1.047) * 0.34, 0.3], [-Math.cos(i * 1.047) * 0.34, 1.12 - Math.sin(i * 1.047) * 0.34, 0.3], 0.018, 'steel', GOLD, 6); F.cyl(0, 1.12, 0.26, 0.07, 0.12, 'steel', GOLD, { seg: 14, rx: PI / 2 }).geo(new THREE.TorusGeometry(0.34, 0.02, 5, 24), 0, 1.12, 0.3, 'steel', GOLD);
    F.box(0, 2.62, 0.04, 1.3, 0.62, 0.05, 'steel', GOLD, { bevel: 0.01 }).lit(0, 2.62, 0.07, 1.22, 0.54, 'cs:rates');
  }); F.lamp(0, 3, D2 - 1.6, 0xffe0b0, 0.8, 2.4);
  const clerk = person(staff(0xe0ac69), 0, D2 - 1.8, PI, 'stand');
  sign(g, 'CASHIER · CHIPS', 3.6, 0.44, 0, 0.62, D2 - 3.49, PI, '#ffb03a', '#4a1020'); F.at(0, D2 - 3.1, PI, () => { F.box(0, 4.0, 0, 10, 0.5, 0.12, 'steel', COPPER, { bevel: 0.02 }); }); sign(g, "BALMY'S QUAD CITIES CASINO", 7, 0.44, 0, 4.0, D2 - 3.175, PI, '#4a1020', '#ffd27a');
  spot(0, D2 - 4.1, 2.4, 'cage', 0);
  zone();
  // ---- the Snowbird Buffet: a green tiled line under glass, round booths in front of it
  F.box(17.8, 0.01, 16.7, 18, 0.018, 10.2, 'steel', GOLD, { bevel: 0 }).box(17.8, 0.02, 16.7, 17.84, 0.018, 10.04, 'checker', 0x9a8a74, { bevel: 0 });
  F.at(17.6, 19.6, PI, () => {
    F.box(0, 0.44, 0, 13, 0.88, 0.95, 'tileSmall', 0x2f7a5a, { bevel: 0.01 }).box(0, 0.06, 0.02, 13.04, 0.12, 0.98, 'steel', GOLD).box(0, 0.92, 0.02, 13.2, 0.06, 1.15, 'marble', 0xf0e2cc, { bevel: 0.012 }); for (const yy of [0.7, 0.76, 0.82]) F.geo(new THREE.CylinderGeometry(0.014, 0.014, 12.6, 8), 0, yy + 0.02, 0.68 - (yy - 0.76) * 0.2, 'steel', null, { rz: PI / 2 }); for (let i = 0; i < 9; i++) F.box(-6.2 + i * 1.55, 0.78, 0.6, 0.03, 0.15, 0.2, 'steel', null, { bevel: 0 });
    const FOOD = [[0xd8a23a, 0xb87a24], [0x6a3a1c, 0x8a4a22], [0xc83a22, 0xe05a2a], [0x3f7a34, 0x5a9a44], [0xf0e0b0, 0xe8cf8a], [0xb8602a, 0xd07a34], [0xe89a3a, 0xf0b85a], [0xf4efe0, 0xe8d8c0]];
    F.nb = true; for (let i = 0; i < 8; i++) { const x = -5.6 + i * 1.6; F.box(x, 0.955, 0.0, 1.3, 0.05, 0.62, 'steel', 0xc8ccd0, { bevel: 0.01 }).box(x, 0.975, 0, 1.2, 0.03, 0.52, 'powder', 0x2a1a10, { bevel: 0 }); for (let k = 0; k < 15; k++) F.ball(x - 0.52 + (k % 5) * 0.25 + rnd() * 0.03, 0.995 + rnd() * 0.02, -0.18 + Math.floor(k / 5) * 0.18 + rnd() * 0.04, 0.085 + rnd() * 0.03, 'leather', FOOD[i][k % 2], { seg: 6, seg2: 4, sy: 0.7 }); F.rod([x + 0.4, 1.03, 0.16], [x + 0.56, 1.14, 0.34], 0.01, 'steel', null, 5); } F.nb = false;
    for (let i = 0; i < 9; i++) F.rod([-6.4 + i * 1.6, 0.95, 0.42], [-6.4 + i * 1.6, 1.42, 0.3], 0.014, 'steel', GOLD, 6); F.pane(0, 1.22, 0.38, 12.8, 0.42, 0, -0.25); F.box(0, 1.46, 0.1, 13, 0.03, 0.62, 'steel', GOLD, { bevel: 0.006 });
    for (let i = 0; i < 6; i++) F.pendant(-5 + i * 2, H, 0.1, 2.15, COPPER, 0.2, 0xffb060, 0.7);
    F.box(6.9, 0.62, 0, 0.6, 1.24, 0.7, 'steel', 0xc8ccd0, { bevel: 0.02 }); for (let i = 0; i < 3; i++) for (let k = 0; k < 12; k++) F.cyl(6.9, 1.26 + k * 0.012, -0.2 + i * 0.2, 0.09, 0.01, 'powder', 0xf4f0e8, { seg: 16 });
  });
  solid(17.6, 19.6, 6.9, 0.62, 1.4); person(staff(0xf1c27d), 15.6, 20.9, PI, 'stand'); person(staff(0x5c3a21), 20.2, 20.9, PI, 'chat');
  for (const x of [13.4, 17.6, 21.8]) spot(x, 18.0, 1.7, 'menu', 0, { title: 'The Snowbird Buffet', menu: 'snowbird' });
  F.box(17.6, 4.35, 18.6, 5.4, 0.95, 0.1, 'steel', COPPER, { bevel: 0.03 }); sign(g, 'THE SNOWBIRD BUFFET', 5.1, 0.78, 17.6, 4.35, 18.54, PI, '#1f5a46', '#ffe2a0'); for (const s of [-1, 1]) F.rod([17.6 + s * 2.4, 4.8, 18.6], [17.6 + s * 2.4, H, 18.6], 0.014, 'steel', GOLD, 6);
  for (const x of [12.2, 17.6, 23]) { // a round booth, open towards the food
    const z = 14; banquette(F, x, z, 0.8, PI * 0.28, PI * 1.72, 0x2f8a5a);
    fs.roundTable(F, x, z, 0.62, 0.75, ['marble', 0xf0dcc0]); F.cyl(x, 0.78, z, 0.035, 0.09, 'powder', 0xff8a3a, { seg: 10 }).glowBall(x, 0.84, z, 0.02, 0xffd080); F.pendant(x, H, z, 1.95, 0x2f7a5a, 0.22, 0xffd2a0, 0.9); for (const a of [2.4, 3.9]) F.cyl(x + Math.sin(a) * 0.4, 0.756, z + Math.cos(a) * 0.4, 0.12, 0.012, 'powder', 0xf4f0e8, { seg: 18 });
    for (const [a, r, hx, hz] of [[PI, 1.1, 1.0, 0.36], [PI / 2, 1.1, 0.36, 0.7], [-PI / 2, 1.1, 0.36, 0.7]]) solid(x + Math.sin(a) * r, z + Math.cos(a) * r - (hx < 0.5 ? 0.3 : 0), hx, hz, 1.1); solid(x, z, 0.55, 0.55, 0.8);
  }
  for (const x of [9, 26]) { planter(F, x, 14, 0.42, 0.6, rnd, 9); palmTree(F, x, 14, 2.8, rnd, 0.45); solid(x, 14, 0.42, 0.42, 2.2); }
  zone();
  // ---- the sports side: three big screens on the right wall, armchairs and high tables in front
  for (const [i, z] of [[0, -1.8], [1, 2.9], [2, 7.6]]) { F.box(W2 - 0.24, 2.85, z, 0.14, 2.32, 4.42, 'powder', 0x101116, { bevel: 0.02 }); tvs.add(W2 - 0.33, 2.85, z, 4.26, 2.13, PART[i], -PI / 2); F.lamp(W2 - 1.6, 2.8, z, 0x9ac8ff, 0.35, 2); }
  F.at(W2 - 0.15, 2.9, -PI / 2, () => { for (const [yy, c] of [[1.55, 0x40e0d0], [4.2, 0xff4f8a]]) tubeOf(F, [[-7, yy, 0.016], [7, yy, 0.016]], 0.02, c, 1, 5); });
  neon(g, 'Sports', '#ff9a3a', 2.4, W2 - 0.17, 4.55, 2.9, -PI / 2);
  for (const z of [-2.4, 2.9, 8.2]) { tub(F, 23.7, z - 1, PI / 2, 0x1f5a56); tub(F, 23.7, z + 1, PI / 2, 0xb8452a); fs.roundTable(F, 23.9, z, 0.32, 0.55); fs.beerGlass(F, 23.95, 0.55, z + 0.08, 1); for (const s of [-1, 1]) solid(23.7, z + s, 0.42, 0.42, 0.9); solid(23.9, z, 0.32, 0.32, 0.6); }
  some(0.6, 22.6, 0.2, PI / 2); some(0.5, 22.5, 5.6, PI / 2, 'chat');
  moreGames(F, { g, rnd, solid, cb, spot, person, some, neon, sign });
  neon(g, 'Slots', '#ff5a7a', 2.6, -W2 + 0.17, 4.1, 10.2, PI / 2);

  // ---- put together
  const n0 = g.children.length; for (const f of zones) f.done(g, { amb: 0.5, gain: 1.02 }); const kept = g.children.slice(n0);
  { const q = new THREE.PlaneGeometry(W - 0.3, D - 0.3, 64, 52).rotateX(-PI / 2), A = q.attributes.position.array, N = q.attributes.normal.array, C = new Float32Array(A.length).fill(1.15), U = q.attributes.uv.array; for (let i = 0; i < A.length; i += 3) { F.run?.(A, N, C, i, i, true); U[(i / 3) * 2] = A[i] / 3; U[(i / 3) * 2 + 1] = -A[i + 2] / 3; } q.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(q, carpet); m.receiveShadow = true; m.name = 'casino carpet'; g.add(m); }
  const pm = pics.mesh(sky); pm.name = 'sunset'; g.add(pm); drawScreens(); const tm = tvs.mesh(screens().m); tm.name = 'screens'; tm.onBeforeRender = drawScreens; g.add(tm);
  const owner = `shop_${Math.round(x0)}_${Math.round(y)}_${Math.round(z0)}`; addBoxes(owner, boxes);
  mergeStatic(g, { keep: [spin, tm, ...kept] }); g.visible = true;
  return { kind: 'casino', store, group: g, near: null, owner, x: x0, y, z: z0, w: W, d: D, cs: 1, sn: 0, clerk, people, counter: { x: x0, z: z0 + D2 - 4, seg: [-4.6, 4.6, D2 - 3.9] }, spots, seats: [], spin, fx: null, under: true, exit: { x: x0, z: z0 - D2 + 1.4 }, ceil: H - 0.12, light: [0xffc890, 26], ly: 4.4 };
}
LAYOUTS.balmys = function* balmys(store, x, y, z, rot, under, bare, K) { return build(store, y, K); };
