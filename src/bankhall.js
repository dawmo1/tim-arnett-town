// The Davenport Bank's banking hall (Dain 2026-12-19: "the inside is still super bad, the ground is inside the bank and
// you just walk through it ... everything just needs to look way way way better"). Built here whenever you're near the
// bank (heistbank.js frontTick), replacing the landmark's old walk-in model (landmarks.js no longer loads banktower_int):
// - a level floor slab over the highest ground in the hall (the street climbs north, the old floor sat up to 0.9 m
//   under it, so the ground showed through and you waded in it)
// - checkered marble with a dark border and a seal by the door, walnut wainscot with a brass rail, ashlar limestone
//   walls with pilasters, a cornice and a coffered, gilded ceiling with three brass chandeliers
// - four tall arched windows on Main St with light falling across the floor, a riverfront mural on the south wall,
//   a clock and the name over the door, the bank's seal behind the tellers
// - the teller line (six windows behind brass and glass), three writing desks with banker's lamps, a security podium,
//   benches, palms, a queue rope
// The heist (heistbank.js / heist.js) still relies on where things stand: the four columns, the counter down the west
// side (x 130.5-131.5, z 150-167), the desks at x ~140.5 (z 152 / 157 / 162), the staff door at the east end of the
// south wall, the cameras in the north-east / south-west corners. All original design.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fit } from './fit.js';
import { plant } from './fitshop.js';
import * as fh from './fitheist.js';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { addHall, removeHall } from './interiors.js';
import { STATIC_LAYER, staticChangedIn } from './shadowcache.js';

export const NAME = 'Davenport Bank';
const X0 = 127.5, X1 = 154.5, Z0 = 144, Z1 = 170, CX = 141, CZ = 157; // the hall's inside faces
const HH = 12;                    // floor to ceiling
const DOOR = [139, 143, 4.0];     // the front doorway in the north wall: x from, to, height
const STAFF = [150.85, 152.35, 2.45]; // the staff door's opening in the south wall (heistbank.js hangs the door in it)
export const COLS = [[136.5, 150], [136.5, 164], [148.5, 150], [148.5, 164]];
const WINS = [147.5, 153.5, 159.5, 165.5]; // the arched windows on the east wall (z of their middles)
const PIL = [144.6, 150.5, 156.5, 162.5, 169.4]; // pilasters between them (east and west walls)

// ---------- textures ----------
let M = null;
function canvasTex(w, h, draw, rep = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.keep = true; return t;
}
// marble veins over a base colour
function veins(x, w, h, col, n, a = 0.18) {
  x.strokeStyle = col; x.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    x.lineWidth = 0.6 + Math.random() * 1.6; x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py);
    for (let k = 0; k < 7; k++) { px += (Math.random() - 0.3) * w * 0.18; py += (Math.random() - 0.5) * h * 0.18; x.lineTo(px, py); }
    x.stroke();
  }
  x.globalAlpha = 1;
}
function serif(x, sz, w = 700) { x.font = `${w} ${sz}px Georgia, "Times New Roman", serif`; }
export function mats() {
  if (M) return M;
  const floor = canvasTex(512, 512, (x, w) => { // 2 x 2 tiles of a metre: cream and deep green marble on the diagonal, brass inlay dots
    const s = w / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const dark = (i + j) % 2 === 1;
      x.fillStyle = dark ? '#1d2b26' : '#ece3d1'; x.fillRect(i * s, j * s, s, s);
      x.save(); x.beginPath(); x.rect(i * s, j * s, s, s); x.clip();
      veins(x, w, w, dark ? '#7fa392' : '#a8977a', 10, dark ? 0.22 : 0.25);
      x.restore();
    }
    x.strokeStyle = '#8f7b55'; x.lineWidth = 2; for (let k = 0; k <= 2; k++) { x.beginPath(); x.moveTo(k * s, 0); x.lineTo(k * s, w); x.stroke(); x.beginPath(); x.moveTo(0, k * s); x.lineTo(w, k * s); x.stroke(); }
    x.fillStyle = '#c9a552'; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { x.beginPath(); x.arc(i * s, j * s, 7, 0, 7); x.fill(); }
  }, true);
  const ashlar = canvasTex(512, 512, (x, w) => { // limestone blocks, 4 courses, staggered
    x.fillStyle = '#e4d8bf'; x.fillRect(0, 0, w, w);
    const ch = w / 4;
    for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
      const bw = w / 2, ox = c * bw + (r % 2 ? bw / 2 : 0);
      const v = 222 + Math.round((Math.random() - 0.5) * 16); x.fillStyle = `rgb(${v},${v - 10},${v - 34})`; x.fillRect(ox + 2, r * ch + 2, bw - 4, ch - 4);
    }
    veins(x, w, w, '#b9a684', 14, 0.12);
    x.strokeStyle = '#bfae8c'; x.lineWidth = 3;
    for (let r = 0; r <= 4; r++) { x.beginPath(); x.moveTo(0, r * ch); x.lineTo(w, r * ch); x.stroke(); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const xx = c * (w / 2) + (r % 2 ? w / 4 : 0); x.beginPath(); x.moveTo(xx, r * ch); x.lineTo(xx, (r + 1) * ch); x.stroke(); }
  }, true);
  const panel = canvasTex(256, 256, (x, w) => { // walnut raised panel
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#4a2c18'); g.addColorStop(0.5, '#5a3820'); g.addColorStop(1, '#46291a'); x.fillStyle = g; x.fillRect(0, 0, w, w);
    x.globalAlpha = 0.18; x.strokeStyle = '#2a170c'; for (let i = 0; i < 40; i++) { x.lineWidth = 1; x.beginPath(); const yy = Math.random() * w; x.moveTo(0, yy); x.bezierCurveTo(w * 0.3, yy + 6, w * 0.6, yy - 6, w, yy + 3); x.stroke(); } x.globalAlpha = 1;
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(22, 22, w - 44, 6); x.fillRect(22, 22, 6, w - 44);
    x.fillStyle = 'rgba(255,220,170,0.12)'; x.fillRect(22, w - 28, w - 44, 6); x.fillRect(w - 28, 22, 6, w - 44);
    x.strokeStyle = '#2f1b0e'; x.lineWidth = 4; x.strokeRect(36, 36, w - 72, w - 72);
  }, true);
  const coffer = canvasTex(256, 256, (x, w) => { // one coffer: a deep blue well, gilded frame, a rosette
    x.fillStyle = '#efe4c8'; x.fillRect(0, 0, w, w);
    const st = [[18, '#d9c79d'], [34, '#b8923a'], [44, '#1f2f52'], [56, '#263a63']];
    for (const [i, c] of st) { x.fillStyle = c; x.fillRect(i, i, w - 2 * i, w - 2 * i); }
    x.strokeStyle = '#d4af37'; x.lineWidth = 3; x.strokeRect(46, 46, w - 92, w - 92);
    x.fillStyle = '#d4af37'; const c = w / 2;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.beginPath(); x.ellipse(c + Math.cos(a) * 22, c + Math.sin(a) * 22, 16, 7, a, 0, 7); x.fill(); }
    x.fillStyle = '#f3d77a'; x.beginPath(); x.arc(c, c, 10, 0, 7); x.fill();
  }, true);
  const sky = canvasTex(128, 256, (x, w, h) => { // a window: bright sky through leaded glass, mullions
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff6e2'); g.addColorStop(0.55, '#e7f0f4'); g.addColorStop(1, '#cfe0e8'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(70,60,40,0.85)'; x.lineWidth = 3;
    for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo((i * w) / 4, 0); x.lineTo((i * w) / 4, h); x.stroke(); }
    for (let j = 1; j < 10; j++) { x.beginPath(); x.moveTo(0, (j * h) / 10); x.lineTo(w, (j * h) / 10); x.stroke(); }
    x.lineWidth = 7; x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
  });
  const mural = canvasTex(1024, 448, (x, w, h) => { // the riverfront, painted: bluffs, the river, a stern-wheeler, the bridge
    let g = x.createLinearGradient(0, 0, 0, h * 0.55); g.addColorStop(0, '#9cb9cf'); g.addColorStop(1, '#f1dcb0'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,240,210,0.6)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(Math.random() * w, 40 + Math.random() * 90, 90, 18, 0, 0, 7); x.fill(); }
    x.fillStyle = '#7d8f6a'; x.beginPath(); x.moveTo(0, h * 0.5); for (let i = 0; i <= 20; i++) x.lineTo((i / 20) * w, h * 0.42 + Math.sin(i * 1.3) * 18 + Math.sin(i * 0.4) * 22); x.lineTo(w, h * 0.62); x.lineTo(0, h * 0.62); x.fill();
    x.fillStyle = '#5d7050'; x.beginPath(); x.moveTo(0, h * 0.56); for (let i = 0; i <= 20; i++) x.lineTo((i / 20) * w, h * 0.52 + Math.sin(i * 2.1) * 10); x.lineTo(w, h * 0.64); x.lineTo(0, h * 0.64); x.fill();
    g = x.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, '#6f8fa6'); g.addColorStop(1, '#3e5a6e'); x.fillStyle = g; x.fillRect(0, h * 0.62, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; for (let i = 0; i < 40; i++) { const yy = h * 0.66 + Math.random() * h * 0.3, xx = Math.random() * w; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 30 + Math.random() * 40, yy); x.stroke(); }
    x.strokeStyle = '#3b3a36'; x.lineWidth = 6; x.beginPath(); x.moveTo(w * 0.58, h * 0.6); x.lineTo(w, h * 0.6); x.stroke(); // the bridge deck and its trusses
    x.lineWidth = 3; for (let i = 0; i < 12; i++) { const bx = w * 0.58 + i * 36; x.beginPath(); x.moveTo(bx, h * 0.6); x.lineTo(bx + 18, h * 0.53); x.lineTo(bx + 36, h * 0.6); x.stroke(); }
    for (const px of [0.62, 0.78, 0.94]) { x.fillStyle = '#56544c'; x.fillRect(w * px, h * 0.6, 14, h * 0.14); }
    const bx = w * 0.24, by = h * 0.74; // the stern-wheeler
    x.fillStyle = '#f4efe4'; x.fillRect(bx, by - 26, 190, 26); x.fillRect(bx + 30, by - 48, 120, 22); x.fillStyle = '#8b2c22'; x.fillRect(bx - 6, by, 206, 10);
    x.fillStyle = '#2b2b2b'; x.fillRect(bx + 60, by - 96, 9, 48); x.fillRect(bx + 100, by - 96, 9, 48); x.fillStyle = '#7a2c1e'; x.beginPath(); x.arc(bx + 205, by - 8, 20, 0, 7); x.fill();
    x.fillStyle = 'rgba(200,200,200,0.5)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(bx + 70 - i * 18, by - 110 - i * 10, 10 + i * 3, 0, 7); x.fill(); }
    x.fillStyle = '#a89270'; for (let i = 0; i < 9; i++) x.fillRect(30 + i * 34, h * 0.48 - (i % 3) * 14, 26, 40 + (i % 3) * 14); // the town on the bluff
    g = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.6); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,40,10,0.35)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#2b2116'; x.fillRect(w / 2 - 210, h - 44, 420, 34); x.fillStyle = '#e3c26a'; serif(x, 22); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('THE RIVER BUILT THIS CITY', w / 2, h - 27);
  });
  const clock = canvasTex(256, 256, (x, w) => {
    const c = w / 2; x.fillStyle = '#f6f0e0'; x.beginPath(); x.arc(c, c, 120, 0, 7); x.fill();
    x.strokeStyle = '#b8923a'; x.lineWidth = 10; x.beginPath(); x.arc(c, c, 118, 0, 7); x.stroke();
    x.fillStyle = '#2a2116'; serif(x, 26); x.textAlign = 'center'; x.textBaseline = 'middle';
    const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    R.forEach((r, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; x.fillText(r, c + Math.cos(a) * 92, c + Math.sin(a) * 92); });
    x.lineCap = 'round'; x.strokeStyle = '#1a1510'; x.lineWidth = 7; x.beginPath(); x.moveTo(c, c); x.lineTo(c + 38, c - 30); x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(c, c); x.lineTo(c - 12, c - 78); x.stroke();
    x.fillStyle = '#b8923a'; x.beginPath(); x.arc(c, c, 8, 0, 7); x.fill();
  });
  const words = canvasTex(1024, 96, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; serif(x, 58);
    const g = x.createLinearGradient(0, 18, 0, 80); g.addColorStop(0, '#f6df98'); g.addColorStop(0.5, '#d4ab4c'); g.addColorStop(1, '#a37a2c');
    x.fillStyle = 'rgba(60,40,10,0.6)'; x.fillText('THRIFT  ·  INTEGRITY  ·  SERVICE', w / 2 + 2, h / 2 + 3); x.fillStyle = g; x.fillText('THRIFT  ·  INTEGRITY  ·  SERVICE', w / 2, h / 2);
  });
  const seal = canvasTex(512, 512, (x, w) => {
    const c = w / 2, g = x.createRadialGradient(c, c * 0.85, 20, c, c, c); g.addColorStop(0, '#e9c86a'); g.addColorStop(0.75, '#b08a3e'); g.addColorStop(1, '#7a5a22');
    x.fillStyle = g; x.beginPath(); x.arc(c, c, c - 4, 0, 7); x.fill();
    x.strokeStyle = '#5a4218'; x.lineWidth = 8; for (const r of [c - 14, c - 70]) { x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
    x.fillStyle = '#4a3512'; serif(x, 40); x.textAlign = 'center'; x.textBaseline = 'middle';
    const arc = (txt, r, top) => { const n = txt.length, span = Math.min(2.6, n * 0.13); for (let i = 0; i < n; i++) { const a = (top ? -Math.PI / 2 : Math.PI / 2) + (top ? 1 : -1) * (i - (n - 1) / 2) * (span / n); x.save(); x.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); x.rotate(a + (top ? Math.PI / 2 : -Math.PI / 2)); x.fillText(txt[i], 0, 0); x.restore(); } };
    arc('DAVENPORT BANK', c - 42, true); arc('AND TRUST', c - 42, false);
    serif(x, 150); x.fillText('DB', c, c - 6); serif(x, 34); x.fillText('1927', c, c + 92);
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(c + s * 150, c); x.lineTo(c + s * 135, c - 10); x.lineTo(c + s * 120, c); x.lineTo(c + s * 135, c + 10); x.fill(); }
  });
  const nums = canvasTex(768, 128, (x, w, h) => { // teller window numbers 1-6, one cell each
    for (let i = 0; i < 6; i++) { const cx = (i + 0.5) * (w / 6); x.fillStyle = '#1e1a14'; x.fillRect(i * (w / 6) + 4, 4, w / 6 - 8, h - 8); x.strokeStyle = '#c9a552'; x.lineWidth = 4; x.strokeRect(i * (w / 6) + 10, 10, w / 6 - 20, h - 20); x.fillStyle = '#e3c26a'; serif(x, 70); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx, h / 2 + 4); }
  });
  const runner = canvasTex(128, 256, (x, w, h) => { x.fillStyle = '#7a1c1c'; x.fillRect(0, 0, w, h); x.fillStyle = '#c9a552'; x.fillRect(8, 0, 6, h); x.fillRect(w - 14, 0, 6, h); x.fillStyle = '#5c1212'; for (let j = 0; j < h; j += 32) { x.beginPath(); x.moveTo(w / 2, j + 4); x.lineTo(w / 2 + 16, j + 16); x.lineTo(w / 2, j + 28); x.lineTo(w / 2 - 16, j + 16); x.fill(); } }, true);
  const wait = canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#1e1a14'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a552'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12); x.fillStyle = '#e3c26a'; serif(x, 26); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PLEASE WAIT HERE', w / 2, h / 2 - 12); serif(x, 18, 400); x.fillText('for the next teller', w / 2, h / 2 + 18); });
  const shaft = canvasTex(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,240,200,0.55)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const screen = canvasTex(128, 80, (x, w, h) => { x.fillStyle = '#0d2236'; x.fillRect(0, 0, w, h); x.fillStyle = '#2d7fb8'; x.fillRect(6, 6, w - 12, 12); x.fillStyle = '#9fc9e6'; for (let i = 0; i < 5; i++) x.fillRect(10, 26 + i * 10, 40 + Math.random() * 60, 4); });
  const std = (o) => new THREE.MeshStandardMaterial(o);
  M = {
    floor: std({ map: floor, roughness: 0.12, metalness: 0.05 }),
    border: std({ color: 0x18221e, roughness: 0.12 }),
    ashlar: std({ map: ashlar, roughness: 0.75, emissive: 0x15110a }),
    panel: std({ map: panel, roughness: 0.45 }),
    walnut: std({ color: 0x4a2c18, roughness: 0.42 }),
    brass: std({ color: 0xc9a14a, metalness: 0.9, roughness: 0.28 }),
    gold: std({ color: 0xe0b84a, metalness: 0.95, roughness: 0.22, emissive: 0x3a2a05 }),
    marble: std({ color: 0xf0e8d8, roughness: 0.18 }),
    green: std({ color: 0x1d2b26, roughness: 0.12, metalness: 0.05 }),
    stone: std({ color: 0xe9dfc8, roughness: 0.6, emissive: 0x16120a }),
    coffer: std({ map: coffer, roughness: 0.6, emissive: 0x231c10 }),
    iron: std({ color: 0x222426, roughness: 0.45, metalness: 0.7 }),
    glass: std({ color: 0xbfd9e0, transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    sky: new THREE.MeshBasicMaterial({ map: sky }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffeec8 }),
    shade: std({ color: 0x1f6a3a, roughness: 0.35, emissive: 0x0c2a16 }),
    velvet: std({ color: 0x8a1a1a, roughness: 0.85 }),
    leaf: std({ color: 0x2e6b33, roughness: 0.8, flatShading: true, side: THREE.DoubleSide }),
    pot: std({ color: 0x2a2724, roughness: 0.35 }),
    mural: std({ map: mural, roughness: 0.8, emissive: 0x2a2418, emissiveMap: mural }),
    clock: new THREE.MeshBasicMaterial({ map: clock }),
    words: new THREE.MeshBasicMaterial({ map: words, transparent: true, alphaTest: 0.2 }),
    seal: std({ map: seal, metalness: 0.6, roughness: 0.35, emissive: 0x3a2a08, emissiveMap: seal }),
    nums: new THREE.MeshBasicMaterial({ map: nums }),
    runner: std({ map: runner, roughness: 0.95 }),
    wait: new THREE.MeshBasicMaterial({ map: wait }),
    shaft: new THREE.MeshBasicMaterial({ map: shaft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.5 }),
    screen: new THREE.MeshBasicMaterial({ map: screen }),
    leather: std({ color: 0x5a1f16, roughness: 0.55 }),
  };
  return M;
}

// ---------- a little kit: geometry gathered per material, merged into one mesh each ----------
// (stone, wood and metal go into the hall's Fit as the shared surfaces, one draw for all of them: SURF says which)
const SURF = { border: ['marbleDark', null], walnut: ['wood', 0x4a2c18], brass: ['steel', 0xcfa24a], gold: ['steel', 0xe8bc4c], marble: ['marble', 0xf4ecdc], green: ['marbleDark', 0x8fa89c], stone: ['marble', 0xe9dfc8], iron: ['powder', 0x2a2d30], velvet: ['fabric', 0x8a1a1a], leather: ['leather', 0x6a2418], pot: ['powder', 0x2a2724], shade: ['powder', 0x1f6a3a] };
function kit(fit, m) {
  const surf = new Map(Object.entries(SURF).map(([k, v]) => [m[k], v]));
  const parts = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const put = (m, g, x, y, z, ry = 0, rx = 0, rz = 0) => {
    e.set(rx, ry, rz, 'YXZ'); q.setFromEuler(e); m4.compose(v.set(x, y, z), q, one); g.applyMatrix4(m4); const sf = fit && surf.get(m); if (sf) { fit.geo(g, 0, 0, 0, sf[0], sf[1]); return; }
    if (!parts.has(m)) parts.set(m, []); parts.get(m).push(g);
  };
  const uv = (g, su, sv) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; };
  return {
    put, uv,
    box(m, sx, sy, sz, x, y, z, ry = 0) { put(m, new THREE.BoxGeometry(sx, sy, sz), x, y + sy / 2, z, ry); }, // y: its bottom
    cyl(m, r0, r1, h, x, y, z, seg = 16) { put(m, new THREE.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z); }, // r0 bottom, r1 top
    ball(m, r, x, y, z, seg = 10) { put(m, new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)), x, y, z); },
    ring(m, r, tube, x, y, z, rx = Math.PI / 2, seg = 32) { put(m, new THREE.TorusGeometry(r, tube, 6, seg), x, y, z, 0, rx); },
    // a plane facing the way ry turns +z to (0: facing +z), su / sv: texture repeats across / up
    plane(m, w, h, x, y, z, ry = 0, rx = 0, su = 1, sv = 1) { put(m, uv(new THREE.PlaneGeometry(w, h), su, sv), x, y, z, ry, rx); },
    build(group) {
      for (const [m, arr] of parts) {
        const g = mergeGeometries(arr, false); for (const a of arr) a.dispose();
        const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); group.add(mesh);
      }
      parts.clear();
    },
  };
}

// ---------- the floor height: just over the highest ground in the hall ----------
export function floorY() {
  let top = -Infinity;
  for (let i = 0; i <= 9; i++) for (let j = 0; j <= 9; j++) top = Math.max(top, W.groundHeight(X0 + 0.2 + (i / 9) * (X1 - X0 - 0.4), Z0 + 0.2 + (j / 9) * (Z1 - Z0 - 0.4)));
  return Math.round((top + 0.06) * 100) / 100;
}
const tileIn = () => W.tiles.has(`${Math.floor(CX / 200)}_${Math.floor(CZ / 200)}`);

// ---------- build ----------
let HB = null;
export const built = () => HB;
export function build(scene) {
  if (HB) return HB;
  if (!tileIn()) return null; // (the ground has to be in to know where the floor goes)
  const F = floorY(), m = mats(), A = new Fit(), K = kit(A, m), g = new THREE.Group(), boxes = [];
  g.name = 'bank-hall'; scene.add(g);
  const solid = (x, z, sx, sz, h, y0 = F) => boxes.push(makeBox(x, z, 1, 0, sx / 2, sz / 2, y0 - 0.5, h + 0.5));
  const W_ = X1 - X0, D_ = Z1 - Z0;

  // the slab over the ground, the marble, its border, the seal by the door, a runner from the doors
  K.box(m.border, W_ + 0.4, 1.2, D_ + 0.4, CX, F - 1.2, CZ);
  A.room = { W: W_ / 2, D: D_ / 2, h: HH, y: F, cx: CX, cz: CZ };
  fh.floor(A, X0, Z0, X1, Z1, 'marbleDark', 0x8fa89c, F + 0.001, 0.8); fh.floor(A, X0 + 0.75, Z0 + 0.75, X1 - 0.75, Z1 - 0.75, 'marble', 0xf2eadb, F + 0.006, 0.6);
  { const n = 34, c = 1.0607, hx = W_ / 2 - 0.82, hz = D_ / 2 - 0.82; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { if (i & 1 || j & 1) continue; const x = i * c, z = j * c, r = c * 0.985; if (Math.abs(x) + r > hx + 0.3 || Math.abs(z) + r > hz + 0.3) continue; A.at(CX + x, CZ + z, Math.PI / 4, () => A.sheet([-0.74, F + 0.0105, 0.74], [1.48, 0, 0], [0, 0, -1.48], 'marbleDark', 0x8fa89c, 0.74)); } } // (big dark diamonds in the pale marble)
  for (const s of [-1, 1]) { K.box(m.brass, W_ - 1.4, 0.012, 0.08, CX, F, CZ + s * (D_ / 2 - 0.75)); K.box(m.brass, 0.08, 0.011, D_ - 1.4, CX + s * (W_ / 2 - 0.75), F, CZ); }
  K.plane(m.runner, 2.2, 3.6, CX, F + 0.012, Z0 + 1.8, 0, -Math.PI / 2, 1, 3.6 / 2.2);
  K.put(m.seal, new THREE.CircleGeometry(1.35, 48), CX, F + 0.016, Z0 + 5.1, 0, -Math.PI / 2);
  A.cyl(CX, F + 0.006, Z0 + 5.1, 1.75, 0.011, 'marbleDark', 0x8fa89c, { seg: 56 }).cyl(CX, F + 0.007, Z0 + 5.1, 1.45, 0.014, 'steel', 0xcfa24a, { seg: 56 });

  // the walls: inward faces, ashlar above walnut wainscot; the doorway and the staff door left open
  const ASH = ['marble', 0xe4d8be], LOW = { low: [1.45, 'wood', 0x4a2c18, 0xcfa24a, 'steel', 0x5a3822], base: 0x14100c, step: 0.8, course: 0.78 };
  const wall = (x0, x1, axis, at, face) => A.at(0, 0, 0, () => (axis === 'x' ? (face > 0 ? fh.run(A, x0, at, x1, at, HH, ASH, LOW) : fh.run(A, x1, at, x0, at, HH, ASH, LOW)) : face > 0 ? fh.run(A, at, x1, at, x0, HH, ASH, LOW) : fh.run(A, at, x0, at, x1, HH, ASH, LOW)), F);
  // north wall (doorway x 139-143, up to 4 m), with the strip over the doorway
  wall(X0, DOOR[0], 'x', Z0, 1); wall(DOOR[1], X1, 'x', Z0, 1);
  A.at(0, 0, 0, () => fh.run(A, DOOR[0], Z0, DOOR[1], Z0, HH, ASH, { y0: DOOR[2], step: 0.8, course: 0.78 }), F);
  // south wall (the staff door's opening at its east end)
  wall(X0, STAFF[0], 'x', Z1, -1); wall(STAFF[1], X1, 'x', Z1, -1);
  A.at(0, 0, 0, () => fh.run(A, STAFF[1], Z1, STAFF[0], Z1, HH, ASH, { y0: STAFF[2], step: 0.8, course: 0.78 }), F);
  wall(Z0, Z1, 'z', X0, 1); wall(Z0, Z1, 'z', X1, -1);
  // behind the walls a dark backing, so nothing shows through a seam
  K.box(m.iron, W_ + 0.6, HH, 0.1, CX, F, Z1 + 0.1); K.box(m.iron, 0.1, HH, D_ + 0.6, X0 - 0.1, F, CZ); K.box(m.iron, 0.1, HH, D_ + 0.6, X1 + 0.1, F, CZ);
  K.box(m.iron, DOOR[0] - X0, HH, 0.1, (X0 + DOOR[0]) / 2, F, Z0 - 0.1); K.box(m.iron, X1 - DOOR[1], HH, 0.1, (DOOR[1] + X1) / 2, F, Z0 - 0.1);
  K.box(m.iron, DOOR[1] - DOOR[0], HH - DOOR[2] - 0.2, 0.1, CX, F + DOOR[2] + 0.2, Z0 - 0.1);

  // pilasters on the long walls, the cornice all round, a frieze band
  for (const z of PIL) for (const [x, s] of [[X0, 1], [X1, -1]]) {
    if (x === X0 && z > 145) continue; // (behind the tellers the west wall is panelled instead)
    K.box(m.green, 0.36, 0.5, 0.9, x + s * 0.18, F, z);
    K.box(m.stone, 0.24, 8.4, 0.7, x + s * 0.12, F + 0.5, z);
    for (const d of [-0.2, 0, 0.2]) K.box(m.stone, 0.03, 7.6, 0.06, x + s * 0.253, F + 0.9, z + d);
    K.box(m.gold, 0.34, 0.35, 0.86, x + s * 0.17, F + 8.9, z); K.box(m.stone, 0.4, 0.2, 0.96, x + s * 0.2, F + 9.25, z);
  }
  const corn = (y, h, d, mat) => {
    K.box(mat, W_, h, d, CX, y, Z0 + d / 2); K.box(mat, W_, h, d, CX, y, Z1 - d / 2);
    K.box(mat, d, h, D_, X0 + d / 2, y, CZ); K.box(mat, d, h, D_, X1 - d / 2, y, CZ);
  };
  corn(F + 9.45, 0.35, 0.5, m.stone); corn(F + 9.8, 0.08, 0.6, m.gold); corn(F + 9.88, 0.3, 0.72, m.stone);
  corn(F + HH - 0.5, 0.5, 0.35, m.stone);

  // the coffered ceiling: the coffers, the gilded beams between them
  K.plane(m.coffer, W_, D_, CX, F + HH, CZ, 0, Math.PI / 2, W_ / 3, D_ / (26 / 9));
  for (let i = 1; i < 9; i++) K.box(m.stone, 0.3, 0.42, D_, X0 + i * 3, F + HH - 0.42, CZ);
  for (let j = 1; j < 9; j++) K.box(m.stone, W_, 0.42, 0.3, CX, F + HH - 0.42, Z0 + j * (26 / 9));
  for (let i = 1; i < 9; i++) K.box(m.gold, 0.08, 0.05, D_, X0 + i * 3, F + HH - 0.46, CZ);
  for (let j = 1; j < 9; j++) K.box(m.gold, W_, 0.05, 0.08, CX, F + HH - 0.46, Z0 + j * (26 / 9));

  // the columns: green marble plinth, cream shaft, a brass band, gilded capital up into the beams
  for (const [x, z] of COLS) {
    K.box(m.green, 1.4, 0.55, 1.4, x, F, z); K.box(m.brass, 1.46, 0.05, 1.46, x, F + 0.55, z);
    K.cyl(m.marble, 0.62, 0.6, 0.25, x, F + 0.6, z, 24); K.ring(m.marble, 0.6, 0.08, x, F + 0.88, z, Math.PI / 2, 24);
    K.cyl(m.marble, 0.55, 0.48, 7.6, x, F + 0.85, z, 24);
    K.ring(m.brass, 0.56, 0.04, x, F + 2.2, z, Math.PI / 2, 24);
    K.cyl(m.gold, 0.5, 0.72, 0.6, x, F + 8.45, z, 24); K.box(m.gold, 1.5, 0.18, 1.5, x, F + 9.05, z);
    K.cyl(m.stone, 0.48, 0.48, HH - 9.23 - 0.42, x, F + 9.23, z, 16);
    solid(x, z, 1.4, 1.4, HH);
  }

  // the Main St windows: deep reveals, arched heads, light falling in; benches under two of them
  for (const z of WINS) {
    const wx = X1 - 0.05, wb = F + 2.4, wh = 6.2, ww = 2.6;
    K.plane(m.sky, ww, wh, wx, wb + wh / 2, z, -Math.PI / 2);
    K.put(m.sky, new THREE.CircleGeometry(ww / 2, 24, 0, Math.PI), wx, wb + wh, z, -Math.PI / 2);
    for (const s of [-1, 1]) K.box(m.stone, 0.5, wh, 0.18, X1 - 0.25, wb, z + s * (ww / 2 + 0.09));
    K.box(m.stone, 0.55, 0.16, ww + 0.5, X1 - 0.27, wb - 0.16, z); K.box(m.gold, 0.06, 0.06, ww + 0.4, X1 - 0.55, wb - 0.12, z);
    K.put(m.stone, new THREE.TorusGeometry(ww / 2 + 0.09, 0.1, 6, 24, Math.PI), X1 - 0.12, wb + wh, z, Math.PI / 2);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(ww, 9.5), m.shaft); // a shaft of light down to the floor
    sh.position.set(X1 - 3.4, F + 4.2, z - 0.6); sh.rotation.set(0, -Math.PI / 2, -0.62); sh.renderOrder = 2; sh.userData.look = 'ok'; g.add(sh);
  }
  for (const z of [153.5, 165.5]) { // benches
    K.box(m.walnut, 0.55, 0.42, 2.2, X1 - 0.7, F, z); K.box(m.leather, 0.5, 0.1, 2.1, X1 - 0.7, F + 0.42, z); K.box(m.walnut, 0.1, 0.55, 2.2, X1 - 0.42, F + 0.5, z);
    for (const s of [-1, 1]) K.box(m.brass, 0.5, 0.06, 0.06, X1 - 0.7, F + 0.62, z + s * 1.05);
    solid(X1 - 0.65, z, 0.65, 2.2, 0.6);
  }

  // over the doors: the clock and the motto; behind the tellers: the seal; on the south wall: the mural
  K.box(m.gold, 1.9, 1.9, 0.1, CX, F + 5.05, Z0 + 0.05); K.put(m.clock, new THREE.CircleGeometry(0.82, 40), CX, F + 6.0, Z0 + 0.12);
  K.ring(m.gold, 0.86, 0.06, CX, F + 6.0, Z0 + 0.13, 0, 40);
  K.plane(m.words, 9.5, 0.9, CX, F + 8.2, Z0 + 0.022);
  K.box(m.panel, 0.05, 3.3, 16.6, X0 + 0.05, F + 0.15, 158.5); K.box(m.brass, 0.08, 0.06, 16.6, X0 + 0.08, F + 3.45, 158.5); // tall walnut panelling behind the tellers
  K.put(m.seal, new THREE.CircleGeometry(1.6, 48), X0 + 0.075, F + 6.0, CZ, Math.PI / 2);
  K.put(m.brass, new THREE.TorusGeometry(1.66, 0.07, 6, 48), X0 + 0.07, F + 6.0, CZ, Math.PI / 2);
  K.box(m.gold, 12.6, 5.6, 0.1, 140, F + 2.9, Z1 - 0.05); K.box(m.walnut, 12.2, 5.2, 0.12, 140, F + 3.1, Z1 - 0.07);
  K.plane(m.mural, 11.8, 4.8, 140, F + 3.3 + 2.4, Z1 - 0.14, Math.PI);
  for (const s of [-1, 1]) { K.box(m.brass, 0.08, 0.5, 0.25, 140 + s * 5, F + 8.45, Z1 - 0.2); K.ball(m.glow, 0.12, 140 + s * 5, F + 8.4, Z1 - 0.42); }

  // three brass chandeliers on chains over the middle
  for (const z of [150, 157, 164]) {
    const x = 142.5, cy = F + 7.3;
    for (let k = 0; k < 7; k++) K.ring(m.brass, 0.07, 0.018, x, F + HH - 0.55 - k * 0.11, z, k % 2 ? 0 : Math.PI / 2, 8);
    K.cyl(m.brass, 0.02, 0.02, HH - 0.6 - (cy + 1.6) + F, x, cy + 1.6, z, 6);
    K.cyl(m.brass, 0.1, 0.2, 0.09, x, F + HH - 0.54, z, 20); K.cyl(m.brass, 0.06, 0.12, 1.6, x, cy, z, 12); K.ball(m.gold, 0.16, x, cy - 0.05, z, 12);
    K.ring(m.brass, 0.95, 0.035, x, cy + 0.35, z, Math.PI / 2, 32); K.ring(m.brass, 0.55, 0.03, x, cy + 1.0, z, Math.PI / 2, 24);
    for (const [r, y, n] of [[0.95, cy + 0.35, 10], [0.55, cy + 1.0, 6]]) for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      K.cyl(m.brass, 0.04, 0.03, 0.12, px, y, pz, 8); K.ball(m.glow, 0.09, px, y + 0.2, pz, 10);
    }
  }

  // the teller line: walnut counter, black marble top, brass and glass screens, six windows
  const cz0 = 150, cz1 = 167, cl = cz1 - cz0, cfx = 131.5; // its front face (east) and length
  K.box(m.walnut, 1.0, 1.0, cl, 131, F, (cz0 + cz1) / 2);
  K.box(m.green, 1.14, 0.07, cl + 0.12, 131.02, F + 1.0, (cz0 + cz1) / 2);
  K.box(m.green, 0.05, 0.14, cl, cfx + 0.02, F, (cz0 + cz1) / 2);
  const nW = 6, sw = cl / nW;
  for (let i = 0; i < nW; i++) {
    const z0 = cz0 + i * sw, zm = z0 + sw / 2;
    K.plane(m.panel, sw - 0.3, 0.7, cfx + 0.011, F + 0.55, zm, Math.PI / 2, 0, 1, 0.7);
    K.box(m.brass, 0.08, 1.5, 0.08, 131.3, F + 1.07, z0); // posts
    K.plane(m.glass, sw - 0.1, 1.15, 131.3, F + 1.07 + 0.32 + 0.575, zm, Math.PI / 2);
    K.box(m.brass, 0.06, 0.05, sw - 0.1, 131.3, F + 1.38, zm); // the slot's top
    K.put(m.brass, new THREE.TorusGeometry(0.45, 0.025, 6, 20, Math.PI), 131.32, F + 1.95, zm, Math.PI / 2); // the arch over each window
    const np = new THREE.PlaneGeometry(0.42, 0.3), a = np.attributes.uv; for (let k = 0; k < a.count; k++) a.setX(k, (i + a.getX(k)) / 6);
    K.put(m.nums, np, 131.34, F + 2.3, zm, Math.PI / 2);
    // the teller's side: a ledge, a screen, a lamp
    K.box(m.walnut, 0.5, 0.78, sw - 0.4, 130.2, F, zm); K.box(m.iron, 0.05, 0.32, 0.5, 130.15, F + 0.8, zm); K.plane(m.screen, 0.46, 0.28, 130.12, F + 0.96, zm, -Math.PI / 2);
    K.cyl(m.brass, 0.06, 0.02, 0.335, 130.6, F + 1.07, zm + 0.6, 8); K.box(m.shade, 0.16, 0.08, 0.36, 130.6, F + 1.4, zm + 0.6);
  }
  K.box(m.brass, 0.08, 1.5, 0.08, 131.3, F + 1.07, cz1);
  K.box(m.brass, 0.1, 0.08, cl + 0.1, 131.3, F + 2.55, (cz0 + cz1) / 2);
  K.box(m.walnut, 0.16, 0.36, cl + 0.2, 131.3, F + 2.6, (cz0 + cz1) / 2); // a walnut fascia along the top
  solid(131, (cz0 + cz1) / 2, 1.04, cl, 2.7);
  // offices behind: filing cabinets and a desk at the south end
  for (let k = 0; k < 5; k++) { K.box(m.iron, 0.6, 1.35, 0.5, X0 + 0.35, F, 150.8 + k * 0.55); for (let d = 0; d < 3; d++) K.box(m.brass, 0.02, 0.03, 0.14, X0 + 0.66, F + 0.32 + d * 0.42, 150.8 + k * 0.55); }
  K.box(m.walnut, 1.6, 0.76, 0.8, 128.6, F, 168.6); K.box(m.green, 1.66, 0.04, 0.86, 128.6, F + 0.76, 168.6); solid(128.6, 168.6, 1.6, 0.8, 0.8);

  // the writing desks: walnut pedestals, marble tops, a brass rail, two banker's lamps each
  for (const [x, z] of [[140.5, 152], [140.6, 157], [140.7, 162]]) {
    K.box(m.walnut, 2.7, 0.95, 0.75, x, F, z); K.box(m.marble, 3.04, 0.06, 1.04, x, F + 0.95, z); K.box(m.brass, 3.06, 0.03, 1.06, x, F + 0.94, z);
    K.box(m.walnut, 2.9, 0.3, 0.06, x, F + 1.01, z); // the divider
    for (const s of [-1, 1]) {
      K.cyl(m.brass, 0.09, 0.09, 0.03, x + s * 0.95, F + 1.01, z, 12); K.cyl(m.brass, 0.015, 0.015, 0.36, x + s * 0.95, F + 1.03, z, 6);
      K.box(m.shade, 0.34, 0.08, 0.15, x + s * 0.95, F + 1.36, z);
      K.box(m.glow, 0.22, 0.02, 0.06, x + s * 0.95, F + 1.32, z);
      K.box(m.marble, 0.4, 0.004, 0.28, x + s * 0.4, F + 1.012, z + s * 0.3); // deposit slips
    }
    K.ball(m.brass, 0.05, x, F + 1.38, z, 8);
    solid(x, z, 3.04, 1.04, 1.1);
  }

  // the security podium by the doors, the queue rope, palms in the corners
  K.box(m.walnut, 1.3, 1.05, 0.7, 145.6, F, 146.4); K.box(m.green, 1.36, 0.05, 0.76, 145.6, F + 1.05, 146.4);
  K.box(m.iron, 0.4, 0.28, 0.05, 145.6, F + 1.1, 146.62); K.plane(m.screen, 0.36, 0.22, 145.6, F + 1.25, 146.59, Math.PI);
  K.box(m.gold, 0.6, 0.12, 0.01, 145.6, F + 0.7, 146.04);
  solid(145.6, 146.4, 1.3, 0.7, 1.1);
  const posts = [[132.4, 148.8], [133.7, 148.8], [135.0, 148.8]];
  for (const [x, z] of posts) { K.cyl(m.brass, 0.17, 0.17, 0.04, x, F, z, 16); K.cyl(m.brass, 0.025, 0.025, 0.92, x, F + 0.04, z, 8); K.ball(m.brass, 0.05, x, F + 0.98, z, 8); }
  for (let i = 0; i < posts.length - 1; i++) {
    const [ax, az] = posts[i], [bx2] = posts[i + 1], L = bx2 - ax;
    K.put(m.velvet, new THREE.TorusGeometry(L / 2, 0.025, 6, 16, Math.PI), ax + L / 2, F + 0.92, az, 0, Math.PI, 0);
  }
  K.box(m.brass, 0.03, 1.3, 0.03, 135.6, F, 148.8); K.plane(m.wait, 0.62, 0.24, 135.6, F + 1.35, 148.78, Math.PI);
  K.cyl(m.brass, 0.16, 0.16, 0.04, 135.6, F, 148.8, 12);
  const palm = (x, z, s = 1) => {
    A.at(x, z, x + z, () => plant(A, 0, 0, 2.5 * s, { pot: 0x2a2724, potR: 0.36 * s }), F); K.ring(m.brass, 0.36 * s, 0.025, x, F + 0.5 * s, z, Math.PI / 2, 24);
    solid(x, z, 0.8 * s, 0.8 * s, 1.2);
  };
  palm(153.6, 145.3); palm(153.6, 159.5, 0.9); palm(137.7, 145.0, 0.85); palm(144.3, 145.0, 0.85); palm(128.4, 145.3, 0.9);

  // (the light worked into it: the chandeliers, the windows, the lamps over the tellers)
  for (const z of [150, 157, 164]) A.lamp(142.5, F + 7.4, z, 0xffe6bc, 1.5, 6); for (const z of WINS) A.lamp(X1 - 1.6, F + 5.2, z, 0xfff2d6, 1, 3.4); for (let z = 151.5; z < 167; z += 3) A.lamp(131, F + 3.4, z, 0xffdca0, 0.5, 2.4);
  K.build(g); A.done(g, { amb: 0.52 });
  // the staff door, shut (heistbank.js hangs its own, working one while a job or the scout needs it)
  const staff = new THREE.Group(); g.add(staff);
  const sk = kit(null, m), smid = (STAFF[0] + STAFF[1]) / 2;
  sk.box(m.iron, 0.12, STAFF[2], 0.2, STAFF[0] + 0.06, F, Z1 - 0.06); sk.box(m.iron, 0.12, STAFF[2], 0.2, STAFF[1] - 0.06, F, Z1 - 0.06); sk.box(m.iron, STAFF[1] - STAFF[0], 0.12, 0.2, smid, F + STAFF[2] - 0.12, Z1 - 0.06);
  sk.box(m.walnut, STAFF[1] - STAFF[0] - 0.24, STAFF[2] - 0.12, 0.06, smid, F, Z1 - 0.04); sk.box(m.brass, 0.04, 0.04, 0.2, smid - 0.5, F + 1.0, Z1 - 0.12);
  sk.build(staff);
  boxes.push(makeBox(smid, Z1 - 0.05, 1, 0, (STAFF[1] - STAFF[0]) / 2, 0.08, F - 0.5, STAFF[2] + 0.5));
  addBoxes('bank-hall', boxes);
  const R = addHall({ name: NAME, kind: 'hall', x: CX, z: CZ, w: X1 - X0, d: Z1 - Z0, rot: 0, y: F, ly: 9.2, light: [0xffeed2, 34] });
  // its shadow-map share (VSM draws receivers too) goes in the cached static map, not every frame's pass
  g.traverse((o) => { if (o.isMesh && (o.castShadow || o.receiveShadow)) o.layers.set(STATIC_LAYER); });
  g.updateMatrixWorld(true);
  HB = { g, R, F, staff, box: new THREE.Box3().setFromObject(g) };
  HB.g.visible = false; view(camAt.x, camAt.y, camAt.z, true);
  return HB;
}
// The hall is only drawn while the camera could see into it: inside (or just round it), or out front, where the
// front doorway (the only opening: the Main St windows are painted sky inside a solid landmark wall) looks in.
// From anywhere else the landmark's outer walls hide all of it, but it used to be drawn and shadow-cast all the same.
const camAt = { x: 0, y: 0, z: 0 };
export function view(x, y, z, force = false) {
  camAt.x = x; camAt.y = y; camAt.z = z;
  if (!HB) return;
  const inside = x > X0 - 3 && x < X1 + 3 && z > Z0 - 3 && z < Z1 + 3 && y < HB.F + HH + 3 && y > HB.F - 30;
  const front = z < Z0 + 0.5 && Math.hypot(x - CX, z - Z0) < 70;
  const on = inside || front;
  if (on !== HB.g.visible || force) { HB.g.visible = on; staticChangedIn(HB.box); }
}
// heistbank.js: hide the shut staff door while its own working one hangs there
export function staffDoor(on) { if (HB) HB.staff.visible = on; }
export function drop() {
  if (!HB) return;
  removeBoxes('bank-hall'); removeHall(HB.R); if (HB.g.visible) staticChangedIn(HB.box);
  HB.g.parent?.remove(HB.g); HB.g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
  HB = null;
}
