// A builder for the airport's buildings: walls, roofs and steelwork go into one Batch (matlib surfaces), and every sign,
// window and lamp lens into one mesh with a picture sheet of its own (day colours, and what glows at night). So a
// building is two draws, near or far. Signs are drawn into the sheet the first time they're asked for.
import * as THREE from 'three';
import { ShapeUtils } from 'three';
import { Batch } from '../matlib.js';
import { makeBox } from '../city/collide.js';

const N = 2048; let day = null, glow = null, mat = null, dg = null, gg = null, cy = 0; const shelves = [], cells = new Map();
let low = false; export const setSiteQuality = (q) => { low = q === 'low'; };
export function siteMat() {
  if (mat) return mat; const k = low ? 0.5 : 1, mk = (c) => { const e = document.createElement('canvas'); e.width = e.height = N * k; const g = e.getContext('2d'); g.scale(k, k); g.fillStyle = c; g.fillRect(0, 0, N, N); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [t, g]; };
  [day, dg] = mk('#888'); [glow, gg] = mk('#000'); mat = new THREE.MeshStandardMaterial({ map: day, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.3, metalness: 0.1 }); mat.name = 'airport-signs'; mat.userData.shared = true; mat.userData.keep = true; return mat;
}
export const siteNight = (n) => { siteMat().emissiveIntensity = 0.1 + 1.05 * n; };
// a picture on the sheet: w x h pixels, draw(g, w, h, glowing)
export function cell(key, w, h, draw) {
  if (cells.has(key)) return cells.get(key); siteMat(); w = Math.min(w, N - 8); h = Math.ceil(h); let S = null; for (const q of shelves) if (q.x + w <= N && q.h >= h && q.h <= h * 1.5 + 6 && (!S || q.h < S.h)) S = q; // (kept in rows by height)
  if (!S && cy + h > N) for (const q of shelves) if (q.x + w <= N && q.h >= h && (!S || q.h < S.h)) S = q; if (!S) { if (cy + h > N) { console.warn('airport sign sheet full', key); return [0, 0, 0.001, 0.001]; } shelves.push(S = { x: 0, y: cy, h }); cy += h + 4; } const cx = S.x, cy0 = S.y; S.x += w + 4;
  for (const [g, lit] of [[dg, false], [gg, true]]) { g.save(); g.translate(cx, cy0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h, lit); g.restore(); }
  const u = [(cx + 1) / N, 1 - (cy0 + h - 1) / N, (cx + w - 1) / N, 1 - (cy0 + 1) / N]; day.needsUpdate = glow.needsUpdate = true; cells.set(key, u); return u;
}
const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
// a line of text: { bg, fg, h: pixel height, pad, lit: glows at night (letters, or 'all'), font weight }
export function text(t, o = {}) {
  const { bg = '#12325f', fg = '#fff', h = 64, lit = 'all', weight = 700, w = null, align = 'center', sub = null } = o; const key = 't' + t + JSON.stringify(o); if (cells.has(key)) return cells.get(key); siteMat();
  dg.font = `${weight} ${h * 0.7}px ${FONT}`; const W = w || Math.ceil(dg.measureText(t).width + h * 0.7);
  const u = cell(key, W, h, (g, a, b, gl) => { g.fillStyle = gl ? (lit === 'all' ? bg : '#000') : bg; g.fillRect(0, 0, a, b); if (gl && !lit) return; g.fillStyle = fg; g.font = `${weight} ${b * (sub ? 0.5 : 0.7)}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; const x = align === 'left' ? b * 0.3 : a / 2; g.fillText(t, x, b * (sub ? 0.34 : 0.54), a - b * 0.3); if (sub) { g.font = `500 ${b * 0.28}px ${FONT}`; g.fillText(sub, x, b * 0.76, a - b * 0.3); } });
  u.r = W / h; return u;
}
export const flat = (col, lit = null) => cell('c' + col + lit, 8, 8, (g, w, h, gl) => { g.fillStyle = gl ? lit || '#000' : col; g.fillRect(0, 0, w, h); });
// glass: one bay of curtain wall (v: a different look inside at night)
export const glass = (v = 0, tall = false) => cell('glass' + v + tall, 96, tall ? 192 : 96, (g, w, h, gl) => {
  if (!gl) { const q = g.createLinearGradient(0, 0, w * 0.6, h); q.addColorStop(0, '#6f8799'); q.addColorStop(0.45, '#2e3d49'); q.addColorStop(1, '#1b262e'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  else { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffe2ad'); q.addColorStop(0.5, '#c79a5e'); q.addColorStop(1, '#5e4526'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(20,14,8,0.55)'; for (let i = 0; i < 3; i++) g.fillRect((i * 37 + v * 23) % w, h * (0.62 + ((i * 7 + v) % 3) * 0.06), 9, h); }
  g.fillStyle = gl ? '#000' : '#b9c0c5'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); if (tall) g.fillRect(0, h * 0.62, w, 3);
});

export class Site {
  // (everything is in map metres; the meshes sit at the anchor)
  constructor(ax, az) { this.ax = ax; this.az = az; this.b = new Batch(); this.P = []; this.U = []; this.N = []; this.I = []; this.boxes = []; }
  box(x, y, z, w, h, d, s, c = null, o = {}) { this.b.box(x - this.ax, y, z - this.az, w, h, d, s, c, o); return this; }
  cyl(x, y, z, r, h, s, c = null, o = {}) { this.b.cyl(x - this.ax, y, z - this.az, r, h, s, c, o); return this; }
  ball(x, y, z, r, s, c = null, o = {}) { this.b.ball(x - this.ax, y, z - this.az, r, s, c, o); return this; }
  add(g, x, y, z, s, c = null, o = {}) { this.b.add(g, x - this.ax, y, z - this.az, s, c, o); return this; }
  rod(a, b, r, s, c = null, seg = 6) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); return this.add(g, m.x, m.y, m.z, s, c); }
  solid(x, z, hu, hv, y0, h, ry = 0, high = false) { const b = makeBox(x, z, Math.cos(ry), -Math.sin(ry), hu, hv, y0, h); if (high) b.high = true; this.boxes.push(b); return b; }
  // a picture facing the way ry points ((sin ry, cos ry) is its outward side), centred at x, y, z
  quad(x, y, z, w, h, ry, u) { const c = Math.cos(ry), s = Math.sin(ry), k = this.P.length / 3; for (const [a, b, uu, vv] of [[-1, -1, u[0], u[1]], [1, -1, u[2], u[1]], [1, 1, u[2], u[3]], [-1, 1, u[0], u[3]]]) { this.P.push(x - this.ax + a * w / 2 * c, y + b * h / 2, z - this.az - a * w / 2 * s); this.N.push(s, 0, c); this.U.push(uu, vv); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  // painted on the ground, read by someone heading ry
  floor(x, y, z, w, h, ry, u) { const c = Math.cos(ry), s = Math.sin(ry), k = this.P.length / 3; for (const [a, b, uu, vv] of [[-1, -1, u[0], u[1]], [1, -1, u[2], u[1]], [1, 1, u[2], u[3]], [-1, 1, u[0], u[3]]]) { const X = x - a * w / 2 * c + b * h / 2 * s, Z = z + a * w / 2 * s + b * h / 2 * c; this.P.push(X - this.ax, typeof y === 'function' ? y(X, Z) : y, Z - this.az); this.N.push(0, 1, 0); this.U.push(uu, vv); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  // a lamp's glass facing down
  under(x, y, z, w, d, ry, u) { const c = Math.cos(ry), s = Math.sin(ry), k = this.P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.P.push(x - this.ax + (a * w * c + b * d * s) / 2, y, z - this.az + (-a * w * s + b * d * c) / 2); this.N.push(0, -1, 0); this.U.push((u[0] + u[2]) / 2, (u[1] + u[3]) / 2); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  sign(x, y, z, h, ry, t, o) { const u = text(t, o), w = h * u.r; this.quad(x, y, z, w, h, ry, u); return w; }
  // a board on two legs with a sign on both sides
  board(x, gy, z, h, ry, t, o, lift = 2) { const u = text(t, o), w = h * u.r, s = Math.sin(ry), c = Math.cos(ry); this.box(x, gy + lift + h / 2, z, w + 0.12, h + 0.12, 0.12, 'powder', 0x2a2d31, { ry }); for (const d of [1, -1]) { this.quad(x + s * 0.075 * d, gy + lift + h / 2, z + c * 0.075 * d, w, h, ry + (d < 0 ? Math.PI : 0), u); this.box(x + c * d * w * 0.4, gy + lift / 2 - 0.3, z - s * d * w * 0.4, 0.12, lift + 0.6, 0.12, 'steel', 0x70767b, { ry }); } return this; }
  // a flat roof (or any level polygon) from outline points [[x, z]...], top at y; both ways up if two
  deck(pts, y, s, c = null, thick = 0.4) { const f = pts.map(([x, z]) => new THREE.Vector2(x, z)), tri = ShapeUtils.triangulateShape(f, []), P = [], I = []; for (const [x, z] of pts) P.push(x - this.ax, y, z - this.az); for (const t of tri) I.push(t[0], t[2], t[1]); const n = pts.length; for (const [x, z] of pts) P.push(x - this.ax, y - thick, z - this.az); for (const t of tri) I.push(n + t[0], n + t[1], n + t[2]); const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.setIndex(I); let g = g0.toNonIndexed(); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const q = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = q; } g.computeVertexNormals(); } this.b.add(g, 0, 0, 0, s, c); return this; }
  mesh(cast = true) {
    const g = new THREE.Group(); g.position.set(this.ax, 0, this.az); if (this.b.parts.length) { const m = this.b.mesh({ cast }); g.add(m); } let sg = null;
    if (this.I.length) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); q.setIndex(this.I); q.computeBoundingSphere(); sg = new THREE.Mesh(q, siteMat()); sg.receiveShadow = true; g.add(sg); }
    g.traverse((o) => { o.matrixAutoUpdate = true; }); return g;
  }
}
