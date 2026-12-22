// The airport's aircraft, built in code: a narrow-body airliner, a T-tailed regional jet, a high-winged turboprop freighter
// and a business jet, each lofted (round fuselages, wings with real sections), painted from a canvas (a livery an airline:
// titles, doors, windows, cockpit glass) and lit from inside at night. Three detail levels a type; one body draw each, the
// flaps, gear, fans and doors their own so they can move. All original shapes and made-up airlines.
// The frame: +z is forward, +x the left side, y = 0 the ground, the origin on the ground between the main wheels.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- the types ----------
// nose / tail: z of the tips; R fuselage radius, cy its height; door: z of the front left door, sill its height
export const SPEC = {
  n: { nose: 17.8, tail: -19.8, R: 2.0, cy: 3.55, nl: 5.4, tl: 13.5, door: 12.6, sill: 2.95, wb: 12.8, win: [-13.2, 11.2], fan: 1.02 },
  r: { nose: 14.8, tail: -17.2, R: 1.38, cy: 2.35, nl: 4.6, tl: 10.5, door: 10.9, sill: 1.75, wb: 11.4, win: [-9.6, 9.7], fan: 0.62 },
  c: { nose: 13.2, tail: -13.8, R: 1.42, cy: 2.1, nl: 3.9, tl: 10, door: 9.4, sill: 1.35, wb: 10.2, win: [0, 0], fan: 1.95 },
  b: { nose: 8.6, tail: -7.4, R: 1.0, cy: 1.72, nl: 3.6, tl: 7, door: 5.2, sill: 1.05, wb: 6.9, win: [-0.6, 3.9], fan: 0.42 },
};
export const LIVERY = {
  QJ: { name: 'QuadJet', body: '#f5f6f8', belly: '#12325f', tail: '#12325f', a: '#f0b429', eng: '#12325f' },
  CB: { name: 'Corn Belt', body: '#f7f3e6', belly: '#e9e2c9', tail: '#23623a', a: '#f2c230', eng: '#f7f3e6' },
  AG: { name: 'ALLEGEDLY', body: '#f7f7f5', belly: '#f7f7f5', tail: '#e8691e', a: '#17807e', eng: '#17807e' },
  PP: { name: 'PARCEL PILOT', body: '#eef0ee', belly: '#23314d', tail: '#23314d', a: '#8fc641', eng: '#23314d' },
  GR: { name: 'Gravy Boat Freight', body: '#d9d4cb', belly: '#6b4326', tail: '#6b4326', a: '#e9dcc0', eng: '#d9d4cb' },
  W1: { name: '', body: '#f6f6f4', belly: '#dfe2e6', tail: '#f6f6f4', a: '#9a7b3c', eng: '#e9eaec' },
  W2: { name: '', body: '#24272c', belly: '#1b1d21', tail: '#24272c', a: '#c9a24a', eng: '#1b1d21' },
  W3: { name: '', body: '#f6f6f4', belly: '#12325f', tail: '#12325f', a: '#d9b45a', eng: '#12325f' },
  W4: { name: '', body: '#f4f1ea', belly: '#7a1f24', tail: '#7a1f24', a: '#b9a27a', eng: '#f4f1ea' },
};
export const LIST = Object.keys(LIVERY);

// ---------- paint: 1024 x 512. rows 0-191 the left side (nose to the right), 192-383 the right side, below: swatches and the fin
const TW = 1024, TH = 512, BAND = 192;
const SW = { wing: 0, dark: 1, metal: 2, tyre: 3, eng: 4, body: 5, belly: 6, glass: 7, accent: 8, tail: 9 };
const swUV = (n) => [(16 + SW[n] * 32) / TW, 1 - (384 + 16) / TH];
const WINGP = [780, 388, 236, 118]; // the wing's skin: root to tip along, leading edge to trailing edge down
const FIN = [512, 384, 256, 128]; // the fin's picture: x, y, w, h
let low = false; export const setPlaneQuality = (q) => { low = q === 'low'; };
const paints = new Map(), glows = new Map();
function logo(g, al, x, y, s, L) { // the tail badge, in a square s across
  g.save(); g.translate(x, y); g.fillStyle = L.a; g.strokeStyle = L.a; g.lineWidth = s * 0.09; g.lineJoin = 'round';
  if (al === 'QJ') for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-s * 0.42 + i * s * 0.2, s * 0.32); g.lineTo(-s * 0.18 + i * s * 0.2, -s * 0.34); g.lineTo(-s * 0.06 + i * s * 0.2, -s * 0.34); g.lineTo(-s * 0.3 + i * s * 0.2, s * 0.32); g.fill(); }
  else if (al === 'CB') { g.beginPath(); g.ellipse(0, -s * 0.05, s * 0.17, s * 0.4, 0, 0, 7); g.fill(); g.strokeStyle = '#c99a1e'; g.lineWidth = s * 0.02; for (let i = -6; i < 6; i++) { g.beginPath(); g.moveTo(-s * 0.17, i * s * 0.07); g.lineTo(s * 0.17, i * s * 0.07); g.stroke(); } g.fillStyle = '#8fd06a'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, s * 0.45); g.quadraticCurveTo(d * s * 0.4, s * 0.25, d * s * 0.26, -s * 0.18); g.quadraticCurveTo(d * s * 0.1, s * 0.15, 0, s * 0.45); g.fill(); } }
  else if (al === 'AG') { g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, -s * 0.12, s * 0.2, Math.PI, 2.3 * Math.PI); g.lineTo(0, s * 0.16); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, s * 0.32, s * 0.06, 0, 7); g.fill(); }
  else if (al === 'PP') { g.strokeRect(-s * 0.24, -s * 0.12, s * 0.48, s * 0.36); g.beginPath(); g.moveTo(-s * 0.46, -s * 0.1); g.lineTo(0, -s * 0.36); g.lineTo(s * 0.46, -s * 0.1); g.stroke(); }
  else if (al === 'GR') { g.beginPath(); g.ellipse(0, s * 0.05, s * 0.34, s * 0.2, 0, 0, Math.PI); g.lineTo(-s * 0.46, -s * 0.05); g.lineTo(s * 0.34, s * 0.05); g.fill(); g.lineWidth = s * 0.05; g.beginPath(); g.arc(s * 0.36, s * 0.08, s * 0.1, -1.6, 1.8); g.stroke(); }
  else { g.fillRect(-s * 0.3, -s * 0.02, s * 0.6, s * 0.05); g.fillRect(-s * 0.2, s * 0.08, s * 0.5, s * 0.03); }
  g.restore();
}
function paint(k, al) {
  const key = k + al; if (paints.has(key)) return paints.get(key);
  const S = SPEC[k], L = LIVERY[al], sc = low ? 0.5 : 1.5, mk = () => { const c = document.createElement('canvas'); c.width = TW * sc; c.height = TH * sc; const g = c.getContext('2d'); g.scale(sc, sc); return [c, g]; };
  const [c, g] = mk(), [c2, e] = glows.has(k) ? [null, null] : mk(), len = S.nose - S.tail, X = (z) => ((z - S.tail) / len) * TW, W1 = TW / len; // (px a metre along)
  const VM = BAND / (Math.PI * S.R); // px a metre round
  if (e) { e.fillStyle = '#000'; e.fillRect(0, 0, TW, TH); }
  for (const side of [0, 1]) {
    const y0 = side * BAND, xx = (z) => (side ? TW - X(z) : X(z)), Y = (a) => y0 + a / 180 * BAND; // a: degrees from the top
    g.save(); g.beginPath(); g.rect(0, y0, TW, BAND); g.clip();
    g.fillStyle = L.body; g.fillRect(0, y0, TW, BAND); g.fillStyle = L.belly; const bl = k === 'c' ? 118 : 122;
    g.beginPath(); g.moveTo(xx(S.tail), Y(40)); g.quadraticCurveTo(xx(S.tail + len * 0.2), Y(bl + 6), xx(S.tail + len * 0.36), Y(bl)); g.lineTo(xx(S.nose - 2.5), Y(bl)); g.quadraticCurveTo(xx(S.nose - 0.8), Y(bl), xx(S.nose), Y(bl + 22)); g.lineTo(xx(S.nose), Y(180)); g.lineTo(xx(S.tail), Y(180)); g.fill();
    g.strokeStyle = L.a; g.lineWidth = Math.max(2, 0.16 * VM); g.beginPath(); g.moveTo(xx(S.tail), Y(36)); g.quadraticCurveTo(xx(S.tail + len * 0.2), Y(bl + 2), xx(S.tail + len * 0.36), Y(bl - 3)); g.lineTo(xx(S.nose - 2.5), Y(bl - 3)); g.quadraticCurveTo(xx(S.nose - 0.8), Y(bl - 3), xx(S.nose), Y(bl + 17)); g.stroke();
    if (al === 'QJ' || al === 'PP') { g.fillStyle = L.tail; g.beginPath(); g.moveTo(xx(S.tail), Y(0)); g.lineTo(xx(S.tail + len * 0.24), Y(0)); g.quadraticCurveTo(xx(S.tail + len * 0.13), Y(60), xx(S.tail + len * 0.16), Y(bl)); g.lineTo(xx(S.tail), Y(bl)); g.fill(); }
    // panel seams, dirt along the belly
    g.strokeStyle = 'rgba(40,48,60,0.16)'; g.lineWidth = 1; for (let z = S.tail + 2; z < S.nose - 1; z += len / 13) { g.beginPath(); g.moveTo(xx(z), y0); g.lineTo(xx(z), y0 + BAND); g.stroke(); } for (const a of [22, 100, 142]) { g.beginPath(); g.moveTo(0, Y(a)); g.lineTo(TW, Y(a)); g.stroke(); }
    const dg = g.createLinearGradient(0, Y(130), 0, Y(180)); dg.addColorStop(0, 'rgba(50,42,32,0)'); dg.addColorStop(1, 'rgba(50,42,32,0.32)'); g.fillStyle = dg; g.fillRect(0, Y(130), TW, BAND);
    // windows and doors
    const wy = 76, ww = 0.24 * W1, wh = 0.36 * VM, step = k === 'b' ? 0.95 : 0.53;
    if (S.win[1]) for (let z = S.win[0]; z <= S.win[1]; z += step) { if (k === 'n' && Math.abs(z - 1.4) < 0.4) continue; const w = k === 'b' ? 0.42 * W1 : ww, h = k === 'b' ? 0.38 * VM : wh, px = xx(z) - w / 2, py = Y(wy) - h / 2; g.fillStyle = '#c9ced4'; g.beginPath(); g.roundRect(px - 1.2, py - 1.4, w + 2.4, h + 2.8, 3); g.fill(); g.fillStyle = '#20262e'; g.beginPath(); g.roundRect(px, py, w, h, 2.4); g.fill(); if (e && Math.abs(Math.sin(z * 91.7 + side * 3)) > 0.22) { e.fillStyle = '#ffdf9e'; e.fillRect(px, py, w, h); } }
    const door = (z, w, h, a = 72) => { g.strokeStyle = 'rgba(30,36,46,0.75)'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(xx(z) - w * W1 / 2, Y(a) - h * VM * 0.42, w * W1, h * VM, 4); g.stroke(); g.fillStyle = '#20262e'; if (k !== 'c') g.fillRect(xx(z) - 1.6, Y(a) - h * VM * 0.2, 3.2, 5); };
    if (k === 'n') { door(S.door, 0.85, 1.85); door(-14.6, 0.8, 1.8); door(1.4, 0.55, 1.0, 74); if (side) { door(6.6, 1.8, 1.25, 122); door(-8.6, 1.8, 1.2, 122); } } else if (k === 'r') { door(S.door, 0.85, 1.8); if (side) door(-10.5, 1.2, 1.1, 88); } else if (k === 'c') { door(S.door, 0.8, 1.7, 78); if (!side) door(5.6, 2.6, 1.95, 78); door(-9.4, 0.7, 1.4, 78); } else door(S.door, 0.75, 1.6, 78);
    // the cockpit glass
    { // (a band whose edges run level along the nose, wrapping over the top where the nose dips under them: a windscreen)
      const f0 = (f) => [S.nose - S.nl * f, S.R * Math.pow(Math.max(1e-4, 1 - (1 - f) ** 2.1), k === 'c' ? 0.5 : 0.56), S.cy - S.R * (k === 'b' ? 0.34 : 0.3) * (1 - f) ** 1.6], yb = S.cy + S.R * (k === 'b' ? 0.2 : 0.26), yt = S.cy + S.R * (k === 'b' ? 0.66 : 0.68), an = (y, r, c) => Math.acos(Math.max(-1, Math.min(1, (y - c) / r))) * 180 / Math.PI;
      let a0 = 0; while (a0 < 1 && f0(a0)[2] + f0(a0)[1] < yb + 0.07 * S.R) a0 += 0.004; const back = k === 'n' ? 2.35 : k === 'r' ? 1.9 : k === 'c' ? 1.9 : 1.7, a1 = a0 + back / S.nl, up = [], dn = [];
      for (let i = 0; i <= 16; i++) { const q = i / 16, [z, r, c] = f0(a0 + (a1 - a0) * q), e = Math.max(0, (q - 0.8) / 0.2); up.push([xx(z), Y(Math.max(2, an(yt - e * e * 0.1 * S.R, r, c)))]); dn.push([xx(z), Y(an(yb + e * e * 0.2 * S.R, r, c))]); }
      for (const [gg, col] of [[g, '#10151b'], [e, '#5a4522']]) if (gg) { gg.fillStyle = col; gg.beginPath(); [...up, ...dn.reverse()].forEach(([x, y], i) => (i ? gg.lineTo(x, y) : gg.moveTo(x, y))); gg.closePath(); gg.fill(); dn.reverse(); }
      g.strokeStyle = L.body; g.lineWidth = 0.075 * W1; for (const i of k === 'b' ? [8] : [6, 11]) { g.beginPath(); g.moveTo(up[i][0], up[i][1] - 1); g.lineTo(dn[i][0], dn[i][1] + 1); g.stroke(); }
    }
    // titles and the registration
    if (L.name) { const big = k === 'c' ? 1.05 : 0.95, fs = big * VM; g.fillStyle = al === 'AG' ? L.tail : al === 'GR' ? L.tail : al === 'CB' ? L.tail : '#12325f'; if (al === 'PP') g.fillStyle = L.tail; g.save(); g.translate(xx(k === 'c' ? -2.6 : S.door - 1.4), Y(k === 'c' ? 74 : 44)); g.textAlign = k === 'c' ? 'center' : side ? 'left' : 'right'; g.textBaseline = 'middle'; g.scale(W1 / VM, 1); g.font = `${al === 'AG' ? '900 italic' : al === 'CB' || al === 'GR' ? 'italic 700' : '800'} ${fs}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.fillText(L.name, 0, 0); g.restore(); }
    g.save(); g.fillStyle = al === 'W2' ? '#c9a24a' : al === 'QJ' || al === 'PP' ? '#ffffff' : '#333'; g.translate(xx(S.tail + len * 0.2), Y(k === 'c' || k === 'b' ? 70 : 60)); g.scale(W1 / VM, 1); g.textAlign = 'center'; g.font = `600 ${0.42 * VM}px Arial`; g.fillText('N' + (100 + (LIST.indexOf(al) * 137 + k.charCodeAt(0) * 7) % 880) + al, 0, 0); g.restore();
    g.restore();
  }
  // swatches and the fin
  const sw = { wing: k === 'b' && al === 'W2' ? '#33373d' : '#c3c8cd', dark: '#15171a', metal: '#a9afb6', tyre: '#1c1c1e', eng: L.eng, body: L.body, belly: L.belly, glass: '#10151b', accent: L.a, tail: L.tail };
  for (const n in SW) { g.fillStyle = sw[n]; g.fillRect(SW[n] * 32, 384, 32, 32); }
  const [fx, fy, fw, fh] = FIN; g.fillStyle = L.tail; g.fillRect(fx - 4, fy, fw + 8, fh); logo(g, al, fx + fw * (k === 'c' || k === 'r' ? 0.5 : 0.44), fy + fh * 0.44, fh * 0.72, L); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(fx + fw * 0.2, fy + fh); g.lineTo(fx + fw * 0.2, fy); g.stroke();
  { const [x, y, w, h] = WINGP; g.fillStyle = sw.wing; g.fillRect(x - 6, y - 4, w + 12, h + 8); g.fillStyle = '#dfe3e6'; g.fillRect(x - 6, y - 4, w + 12, 10); const dg = g.createLinearGradient(0, y, 0, y + h); dg.addColorStop(0.3, 'rgba(40,44,50,0)'); dg.addColorStop(1, 'rgba(40,44,50,0.22)'); g.fillStyle = dg; g.fillRect(x - 6, y, w + 12, h + 4);
    g.strokeStyle = 'rgba(30,36,44,0.5)'; g.lineWidth = 0.9; const ln = (a, b, c, d) => { g.beginPath(); g.moveTo(x + a * w, y + b * h); g.lineTo(x + c * w, y + d * h); g.stroke(); }; ln(0, 0.14, 1, 0.14); ln(0, 0.6, 0.7, 0.6); ln(0, 0.74, 1, 0.74); for (let i = 1; i < 12; i++) { g.globalAlpha = 0.5; ln(i / 12, 0.14, i / 12, 0.6); } g.globalAlpha = 1; for (const i of [0.12, 0.24, 0.36, 0.48, 0.6, 0.7]) ln(i, 0.6, i, 0.74); for (const i of [0.36, 0.7, 0.95]) ln(i, 0.74, i, 1);
    g.fillStyle = 'rgba(120,30,24,0.75)'; g.fillRect(x, y + h * 0.17, w * 0.5, 1.1); g.fillStyle = 'rgba(30,34,40,0.35)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + (0.1 + i * 0.14) * w, y + 0.38 * h, 3.4, 2, 0, 0, 7); g.fill(); } } // (leading edge, panels, spoilers, flaps, ailerons, tank covers, the no-step line)
  const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.keep = true; return t; };
  if (c2) glows.set(k, tex(c2));
  const m = new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: glows.get(k), emissive: 0xffffff, emissiveIntensity: 0, roughness: al === 'W2' ? 0.22 : 0.38, metalness: 0.15 }); m.userData.keep = m.userData.shared = true; m.name = 'plane-' + key;
  paints.set(key, m); return m;
}
export const planeMat = paint;
let night = 0; export function planeNight(n) { if (Math.abs(n - night) < 0.02) return; night = n; for (const m of paints.values()) m.emissiveIntensity = n * 1.3; }
// (one of each is enough for the warm-up: every livery is the same program)
let warmM = null; export const warmPlaneMats = () => { if (!warmM) { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; warmM = [new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4, metalness: 0.15 }), propDisc()]; } return warmM; };
let discM = null; function propDisc() { return (discM ||= new THREE.MeshBasicMaterial({ color: 0x1a1c1f, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); }

// ---------- shapes ----------
const V = (x, y, z) => [x, y, z];
// rings of points joined up; uv either a swatch name or a function (ring, k, point); smooth all round
function loft(rings, uv, { flip = false, caps = false } = {}) {
  flip = !flip; const n = rings[0].length, P = [], U = [], I = [], sw = typeof uv === 'string' ? swUV(uv) : null;
  rings.forEach((r, j) => r.forEach((p, i) => { P.push(...p); U.push(...(sw || uv(j, i, p))); }));
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
  if (caps) for (const j of [0, rings.length - 1]) { const k = P.length / 3, r = rings[j]; let x = 0, y = 0, z = 0; for (const p of r) { x += p[0] / n; y += p[1] / n; z += p[2] / n; } r.forEach((p) => { P.push(...p); U.push(...(sw || uv(j, 0, p))); }); P.push(x, y, z); U.push(...(sw || uv(j, 0, r[0]))); for (let i = 0; i + 1 < n; i++) if ((j === 0) !== flip) I.push(k + n, k + i, k + i + 1); else I.push(k + n, k + i + 1, k + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < rings.length; j++) { const a = j * n, b = a + n - 1; if (Math.hypot(rings[j][0][0] - rings[j][n - 1][0], rings[j][0][1] - rings[j][n - 1][1], rings[j][0][2] - rings[j][n - 1][2]) < 1e-4) { const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } } // (no seam)
  return g;
}
const prim = (g, sw) => { const u = swUV(sw), a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u[0], u[1]); return g; };
const cyl = (r0, r1, h, seg, sw) => prim(new THREE.CylinderGeometry(r0, r1, h, seg), sw);
const box = (w, h, d, sw) => prim(new THREE.BoxGeometry(w, h, d), sw);
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
// a wing section: chord c with its leading edge at (x, y, z), t thick, the points round it (closed). up: the way "up" goes (fins stand sideways)
const FOIL = [[1, 0], [0.72, 0.42], [0.42, 0.56], [0.18, 0.5], [0.05, 0.3], [0, 0], [0.05, -0.22], [0.18, -0.34], [0.42, -0.36], [0.72, -0.2], [1, 0]];
const FOIL2 = [[1, 0], [0.45, 0.5], [0.1, 0.36], [0, 0], [0.1, -0.28], [0.45, -0.36], [1, 0]];
const foil = (F, x, y, z, c, t, side = false) => F.map(([a, b]) => (side ? V(x + b * t, y, z - a * c) : V(x, y + b * t, z - a * c)));
// both wings from sections given for the left one: [x, y, z of the leading edge, chord, thickness]
function pair(F, secs, sw) { const o = [], X0 = secs[0][0], X1 = secs[secs.length - 1][0]; if (sw === 'wing') sw = (_, i, p) => [(WINGP[0] + (Math.abs(p[0]) - X0) / (X1 - X0) * WINGP[2]) / TW, 1 - (WINGP[1] + F[i][0] * WINGP[3]) / TH]; // (span along, chord down)
  for (const s of [1, -1]) o.push(loft(secs.map(([x, y, z, c, t]) => foil(F, x * s, y, z, c, t)), sw, { flip: s < 0, caps: true })); return o; }

const cache = new Map();
// { body, gear, nose, flapL, flapR, fans: [[x, y, z]...], fan } geometries for a type at a detail level (0 near, 1 middle, 2 far)
export function planeGeo(k, lod) {
  const key = k + lod; if (cache.has(key)) return cache.get(key);
  const S = SPEC[k], seg = [14, 8, 5][lod], F = lod ? FOIL2 : FOIL, B = [], G = [], N = [], es = [24, 14, 8][lod], len = S.nose - S.tail;
  // --- the fuselage, two halves (each side has its own strip of paint)
  const st = []; const nn = [13, 7, 4][lod], nt = [12, 6, 4][lod], nm = [6, 3, 1][lod];
  for (let i = 0; i <= nn; i++) { const q = i / nn, f = q * q; st.push([S.nose - S.nl * f, S.R * Math.pow(Math.max(0, 1 - (1 - f) ** 2.1), k === 'c' ? 0.5 : 0.56), S.cy - S.R * (k === 'b' ? 0.34 : 0.3) * (1 - f) ** 1.6]); }
  for (let i = 1; i <= nm; i++) st.push([S.nose - S.nl - ((len - S.nl - S.tl) * i) / nm, S.R, S.cy]);
  for (let i = 1; i <= nt; i++) { const f = i / nt; st.push([S.tail + S.tl * (1 - f), S.R * (1 - (k === 'c' ? 0.86 : 0.88) * f ** 1.55), S.cy + S.R * (k === 'c' ? 0.95 : 0.66) * f ** 1.5]); }
  for (const s of [1, -1]) {
    const P = [], U = [], NN = [], I = [], n = seg + 1;
    st.forEach(([z, r, y], j) => { const a = st[Math.max(0, j - 1)], b = st[Math.min(st.length - 1, j + 1)], dz = b[0] - a[0] || -1e-3, dr = (b[1] - a[1]) / dz, dy = (b[2] - a[2]) / dz; for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI, sn = Math.sin(t), cs = Math.cos(t); P.push(s * sn * r, y + cs * r, z); const nz = -(dr + dy * cs), l = Math.hypot(1, nz); NN.push(s * sn / l, cs / l, nz / l); const u = (z - S.tail) / len; U.push(s > 0 ? u : 1 - u, 1 - ((s > 0 ? 0 : BAND) + 1 + (i / seg) * (BAND - 2)) / TH); } });
    for (let j = 0; j + 1 < st.length; j++) for (let i = 0; i < seg; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (s < 0) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); B.push(g);
  }
  const finUV = (z0, z1, y0, y1) => (_, __, p) => [(FIN[0] + ((z1 - p[2]) / (z1 - z0)) * FIN[2]) / TW, 1 - (FIN[1] + FIN[3] - ((p[1] - y0) / (y1 - y0)) * FIN[3]) / TH];
  const fin = (secs) => { const zs = secs.flatMap((s) => [s[1], s[1] - s[2]]), ys = secs.map((s) => s[0]); B.push(loft(secs.map(([y, z, c, t]) => foil(F, 0, y, z, c, t, true)), finUV(Math.min(...zs), Math.max(...zs), Math.min(...ys), Math.max(...ys)), { flip: true, caps: true })); };
  let fans = [], flaps = [];
  // an engine pod: the lip, the cowl, the dark mouth, the hot end (R at the mouth, L long, its front at z)
  const pod = (x, y, z, R, L, sw = 'eng') => {
    const prof = [[0.86, 0.12], [0.9, -0.03], [1, 0], [1.1, -0.35], [1.12, -L * 0.45], [0.98, -L * 0.8], [0.84, -L]], ring = (f, dz, o = 1) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2 * o; return V(x + Math.sin(a) * R * f, y + Math.cos(a) * R * f, z + dz); });
    B.push(loft(prof.slice(1, 4).map(([f, d]) => ring(f, d)), 'metal')); B.push(loft(prof.slice(3).map(([f, d]) => ring(f, d)), sw)); B.push(loft([ring(0.9, -0.03), ring(0.88, -0.9 * R)], 'dark', { flip: true }));
    B.push(loft([ring(0.84, -L), ring(0.8, -L + 0.4), ring(0.02, -L + 0.4)], 'dark', { flip: true })); B.push(loft([ring(0.6, -L + 0.3), ring(0.5, -L * 1.14), ring(0.3, -L * 1.16)], 'metal', { caps: true })); B.push(loft([ring(0.28, -L), ring(0.03, -L * 1.3)], 'metal'));
    fans.push([x, y, z - 0.75 * R]);
  };
  const wheel = (g, x, y, z, r, w) => { g.push(at(cyl(r, r, w, lod ? 12 : 20, 'tyre'), x, y, z, 0, 0, Math.PI / 2)); if (!lod) g.push(at(cyl(r * 0.52, r * 0.52, w + 0.03, 12, 'metal'), x, y, z, 0, 0, Math.PI / 2)); };
  if (k === 'n') {
    B.push(...pair(F, [[0.9, 2.35, 6.9, 7.9, 0.95], [2.6, 2.5, 5.7, 6.6, 0.8], [6.4, 2.95, 3.4, 4.1, 0.5], [16.4, 3.95, -2.1, 1.7, 0.2], [17.0, 4.35, -2.7, 1.45, 0.14], [17.5, 5.9, -4.0, 0.7, 0.08]], 'wing'));
    B.push(loft([[7.4, 0.25], [6.4, 0.95], [3, 1.15], [-2.4, 1.15], [-4.6, 0.7], [-5.8, 0.1]].map(([z, r]) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(Math.sin(a) * (r * 1.75), 2.12 + Math.cos(a) * r * 0.72, z); })), 'belly'));
    B.push(...pair(F, [[0.5, 4.75, -14.6, 3.6, 0.4], [6.2, 5.3, -17.6, 1.6, 0.16]], 'wing')); fin([[4.9, -10.6, 7.6, 0.5], [5.7, -12.4, 5.9, 0.45], [11.4, -17.2, 2.3, 0.18]]);
    for (const s of [1, -1]) { pod(s * 5.7, 1.62, 8.2, 1.08, 4.3); if (lod === 2) B.push(at(box(0.28, 0.9, 3.4, 'wing'), s * 5.7, 2.72, 5.0, 0.12)); }
    for (const s of [1, -1]) flaps.push([s, [[2.3, 2.42, -0.55, 1.55, 0.2], [6.4, 2.86, -0.35, 1.15, 0.16], [12.2, 3.45, -1.55, 0.85, 0.12]]]);
    for (const s of [1, -1]) { G.push(at(cyl(0.13, 0.15, 1.9, 8, 'metal'), s * 3.6, 1.5, 0, 0, 0, s * 0.06), at(box(0.08, 1.3, 1.1, 'belly'), s * 3.95, 1.7, 0)); for (const d of [-0.42, 0.42]) wheel(G, s * 3.6 + d, 0.56, 0, 0.56, 0.38); }
    N.push(at(cyl(0.08, 0.1, 1.6, 8, 'metal'), 0, 1.1, 0)); for (const d of [-0.2, 0.2]) wheel(N, d, 0.38, 0, 0.38, 0.22);
  } else if (k === 'r') {
    B.push(...pair(F, [[0.6, 1.45, 4.6, 5.4, 0.62], [3.6, 1.62, 2.0, 3.0, 0.36], [11.4, 2.1, -2.2, 1.25, 0.14], [11.9, 2.4, -2.6, 1.05, 0.1], [12.3, 3.5, -3.5, 0.55, 0.06]], 'wing'));
    B.push(loft([[4.8, 0.2], [3.8, 0.7], [0, 0.8], [-1.6, 0.6], [-2.8, 0.1]].map(([z, r]) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(Math.sin(a) * r * 1.6, 1.45 + Math.cos(a) * r * 0.7, z); })), 'belly'));
    fin([[3.2, -9.6, 6.2, 0.42], [4.0, -11.2, 4.6, 0.36], [7.4, -14.1, 2.9, 0.26]]); B.push(...pair(F, [[0.05, 7.42, -13.7, 2.9, 0.26], [4.3, 7.3, -15.7, 1.35, 0.12]], 'wing'));
    for (const s of [1, -1]) { pod(s * 2.35, 3.0, -7.2, 0.72, 3.4); B.push(at(box(1.0, 0.2, 2.0, 'body'), s * 1.45, 2.95, -9.0)); }
    for (const s of [1, -1]) flaps.push([s, [[1.4, 1.5, -0.7, 1.05, 0.14], [3.6, 1.6, -0.85, 0.85, 0.12], [8.2, 1.88, -2.0, 0.6, 0.09]]]);
    for (const s of [1, -1]) { G.push(at(cyl(0.09, 0.1, 1.2, 8, 'metal'), s * 2.1, 0.95, 0)); for (const d of [-0.24, 0.24]) wheel(G, s * 2.1 + d, 0.4, 0, 0.4, 0.24); }
    N.push(at(cyl(0.06, 0.07, 1.0, 8, 'metal'), 0, 0.8, 0)); for (const d of [-0.13, 0.13]) wheel(N, d, 0.25, 0, 0.25, 0.14);
  } else if (k === 'c') {
    B.push(...pair(F, [[0.0, 3.75, 2.4, 2.7, 0.5], [5.0, 3.78, 2.4, 2.6, 0.46], [13.3, 4.0, 1.5, 1.4, 0.2], [13.7, 4.02, 1.2, 0.9, 0.08]], 'wing'));
    B.push(loft([[3.4, 0.1], [2.6, 0.55], [0, 0.62], [-1.6, 0.35], [-2.6, 0.05]].map(([z, r]) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(Math.sin(a) * r * 1.8, 3.42 + Math.cos(a) * r, z); })), 'body'));
    fin([[3.2, -7.6, 5.4, 0.44], [4.4, -9.4, 3.7, 0.36], [7.5, -11.0, 2.3, 0.26]]); B.push(...pair(F, [[0.05, 7.5, -10.8, 2.1, 0.24], [3.7, 7.5, -11.6, 1.2, 0.12]], 'wing'));
    for (const s of [1, -1]) {
      const x = s * 4.1, ring = (r, y, z) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(x + Math.sin(a) * r * 0.85, y + Math.cos(a) * r, z); });
      B.push(loft([ring(0.3, 3.35, 4.7), ring(0.5, 3.3, 4.4), ring(0.62, 3.25, 3.2), ring(0.6, 3.35, 0.4), ring(0.34, 3.5, -1.6), ring(0.05, 3.6, -2.3)], 'eng', { caps: true })); B.push(at(box(0.5, 0.22, 0.12, 'dark'), x, 2.95, 4.42)); fans.push([x, 3.35, 4.95]);
      B.push(loft([[2.2, 0.1], [1.4, 0.5], [-1.2, 0.5], [-2.4, 0.08]].map(([z, r]) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(s * 1.5 + Math.sin(a) * r * 1.1, 1.25 + Math.cos(a) * r, z); })), 'belly'));
      flaps.push([s, [[1.5, 3.72, -0.15, 0.75, 0.14], [5.0, 3.74, -0.15, 0.72, 0.13], [9.2, 3.86, -0.02, 0.55, 0.1]]]);
      G.push(at(cyl(0.08, 0.1, 0.9, 8, 'metal'), s * 1.75, 0.75, 0)); for (const d of [-0.2, 0.22]) wheel(G, s * 1.85 + d, 0.42, 0, 0.42, 0.24);
    }
    N.push(at(cyl(0.06, 0.07, 0.9, 8, 'metal'), 0, 0.7, 0)); for (const d of [-0.14, 0.14]) wheel(N, d, 0.27, 0, 0.27, 0.15);
  } else {
    B.push(...pair(F, [[0.4, 1.0, 3.0, 3.6, 0.42], [2.2, 1.08, 1.4, 2.3, 0.26], [7.0, 1.42, -1.2, 0.95, 0.1], [7.4, 1.65, -1.45, 0.8, 0.07], [7.75, 2.5, -2.1, 0.4, 0.05]], 'wing'));
    B.push(loft([[3.2, 0.1], [2.5, 0.42], [0, 0.5], [-1.2, 0.35], [-2.2, 0.05]].map(([z, r]) => Array.from({ length: es + 1 }, (_, i) => { const a = (i / es) * Math.PI * 2; return V(Math.sin(a) * r * 1.7, 0.98 + Math.cos(a) * r * 0.7, z); })), 'belly'));
    fin([[2.4, -3.2, 3.9, 0.3], [2.9, -4.2, 2.9, 0.26], [5.0, -5.9, 1.9, 0.18]]); B.push(...pair(F, [[0.04, 5.02, -5.7, 1.9, 0.18], [2.8, 4.95, -6.9, 0.85, 0.08]], 'wing'));
    for (const s of [1, -1]) { pod(s * 1.62, 2.2, -2.2, 0.48, 2.3); B.push(at(box(0.7, 0.14, 1.4, 'body'), s * 1.05, 2.15, -3.4)); flaps.push([s, [[1.0, 0.98, -0.5, 0.65, 0.09], [2.2, 1.04, -0.55, 0.55, 0.08], [5.0, 1.24, -1.15, 0.4, 0.06]]]); G.push(at(cyl(0.05, 0.06, 0.8, 8, 'metal'), s * 1.5, 0.6, 0)); wheel(G, s * 1.5, 0.27, 0, 0.27, 0.18); }
    N.push(at(cyl(0.045, 0.05, 0.9, 8, 'metal'), 0, 0.65, 0)); for (const d of [-0.09, 0.09]) wheel(N, d, 0.2, 0, 0.2, 0.1);
  }
  if (lod < 2) { // flap track fairings under the wings, gear doors, the pylons' fillets
    const egg = (x, y, z, rx, ry, rz, sw, tilt = 0) => B.push(at(prim(new THREE.SphereGeometry(1, lod ? 6 : 10, lod ? 5 : 8), sw).scale(rx, ry, rz), x, y, z, tilt)); const FT = { n: [[4.3, 2.35, -0.75, 1.9], [7.6, 2.72, -1.0, 1.7], [10.6, 3.05, -1.75, 1.45]], r: [[2.9, 1.3, -1.0, 1.2], [5.6, 1.5, -1.45, 1.0]], c: [[2.6, 3.42, -0.5, 0.9], [7.0, 3.6, -0.35, 0.8]], b: [[2.6, 0.92, -0.75, 0.7]] }[k];
    for (const s of [1, -1]) { for (const [x, y, z, l] of FT) egg(s * x, y, z, 0.11 * S.R + 0.04, 0.13 * S.R + 0.04, l, 'wing', 0.06);
      if (k === 'n') { B.push(loft([[8.4, 0.02, 2.72], [7.2, 0.17, 2.86], [4.6, 0.2, 2.92], [2.2, 0.03, 2.6]].map(([z, w, y]) => [[-w, 1.9], [-w, y], [w, y], [w, 1.9], [-w, 1.9]].map(([a, b]) => V(s * 5.7 + a, b, z))), 'wing', { caps: true })); if (!lod) { B.push(at(box(0.04, 0.34, 0.9, 'eng'), s * 4.72, 2.28, 6.6, 0, 0, s * 0.9)); G.push(at(box(0.05, 0.8, 1.5, 'belly'), s * 1.1, 1.35, 0.1, 0, 0, s * 0.12)); } } }
    egg(0, S.cy - S.R * 0.98, S.nose - S.nl - 1.0, 0.05, 0.12, 0.2, 'accent'); egg(0, S.cy + S.R * 1.0, 1.4, 0.05, 0.12, 0.2, 'accent'); if (k === 'n') egg(0, S.cy + S.R + 0.04, -4.6, 0.42, 0.2, 1.5, 'body'); if (k === 'n' || k === 'r') B.push(at(cyl(0.16, 0.24, 0.3, lod ? 8 : 14, 'dark'), 0, S.cy + S.R * 0.66, S.tail - 0.02, Math.PI / 2));
    const nh = S.wb; for (const s of [1, -1]) N.push(at(box(0.03, 0.42 * S.R * 0.5 + 0.16, k === 'n' ? 1.5 : 0.9, 'belly'), s * 0.2 * S.R, S.cy - S.R - 0.05, k === 'n' ? 0.7 : 0.4, 0, 0, s * 0.1)); void nh;
  }
  if (!lod) { // aerials, the tail light's cone, drain masts, pitot tubes
    const t = S.cy + S.R; for (const z of [S.nose - S.nl - 2, 0.5]) B.push(at(box(0.05, 0.34, 0.36, 'body'), 0, t + 0.12, z, -0.35)); B.push(at(box(0.05, 0.3, 0.3, 'body'), 0, S.cy - S.R - 0.1, 2.6, 0.3)); for (const s of [1, -1]) B.push(at(box(0.16, 0.03, 0.26, 'metal'), s * S.R * 0.86, S.cy - 0.3, S.nose - S.nl * 0.6));
  }
  const merge = (a) => { const l = a.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); return q; }), m = mergeGeometries(l); m.userData.keep = true; m.computeBoundingSphere(); return m; };
  const nz = S.wb, R = { fans, noseZ: nz };
  if (lod === 2) { for (const [s, sec] of flaps) B.push(loft(sec.map(([x, y, z, c, t]) => foil(F, x * s, y, z, c, t)), 'wing', { flip: s < 0 })); }
  R.body = merge(B); R.gear = merge([...G, ...(lod === 2 ? N.map((g) => at(g, 0, 0, nz)) : [])]);
  if (lod < 2) {
    R.nose = merge(N);
    R.flaps = flaps.map(([s, sec]) => { const g = loft(sec.map(([x, y, z, c, t]) => foil(F, x * s, y, z + 0.02, c, t)), 'wing', { flip: s < 0, caps: true }); const [x, y, z] = [sec[0][0] * s, sec[0][1], sec[0][2]]; g.translate(0, -y, -z); return { g: merge([g]), y, z, s, x }; });
  }
  cache.set(key, R); return R;
}
// a fan's blades (jets) or a six-bladed propeller
const fanG = new Map();
export function fanGeo(k) {
  if (fanG.has(k)) return fanG.get(k); const r = SPEC[k].fan, L = [], prop = k === 'c', n = prop ? 6 : 14;
  for (let i = 0; i < n; i++) L.push(at(box(prop ? 0.26 : r * 0.2, r * 0.92, prop ? 0.05 : 0.02, prop ? 'dark' : 'metal').applyMatrix4(new THREE.Matrix4().makeRotationY(0.6)).translate(0, r * 0.5, 0), 0, 0, 0, 0, 0, (i / n) * Math.PI * 2));
  L.push(at(prim(new THREE.ConeGeometry(prop ? 0.3 : r * 0.28, prop ? 0.7 : r * 0.5, 14), prop ? 'body' : 'metal'), 0, 0, prop ? 0.2 : r * 0.16, Math.PI / 2)); if (!prop) L.push(at(cyl(r * 0.99, r * 0.99, 0.02, 20, 'dark'), 0, 0, -0.06, Math.PI / 2));
  const g = mergeGeometries(L.map((q) => { const o = q.toNonIndexed(); return o; })); g.userData.keep = true; fanG.set(k, g); return g;
}

// A whole aircraft: a group with .set(state) (flights.js `where`, or the flight model's own numbers) and three levels
export class Liner {
  constructor(k, al) {
    this.k = k; this.al = al; const m = (this.mat = paint(k, al)), S = SPEC[k]; this.g = new THREE.Group(); this.g.name = 'liner'; this.tilt = new THREE.Group(); this.g.add(this.tilt); this.L = []; this.lod = -1;
    const mk = (geo, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; return o; };
    for (let l = 0; l < 3; l++) {
      const G = planeGeo(k, l), g = new THREE.Group(), q = { g, gear: mk(G.gear) }; g.add(mk(G.body), q.gear);
      if (l < 2) { q.nose = mk(G.nose); q.nose.position.z = G.noseZ; g.add(q.nose); q.flaps = G.flaps.map((f) => { const o = mk(f.g, false); o.position.set(0, f.y, f.z); o.userData.f = f; g.add(o); return o; }); q.fans = G.fans.map(([x, y, z]) => { const o = mk(fanGeo(k), false); o.position.set(x, y, z); g.add(o); if (k === 'c') { const d = new THREE.Mesh(new THREE.CircleGeometry(S.fan, 28), propDisc()); d.position.set(x, y, z + 0.06); d.renderOrder = 3; g.add(d); q.discs = (q.discs || []).concat(d); } return o; }); }
      g.visible = false; this.tilt.add(g); this.L.push(q);
    }
    this.a = 0;
  }
  // dist: from the camera; f: the height of the ground here is the caller's business (g.position)
  set(o, dist, dt) {
    const near = low ? 60 : 130, mid = low ? 220 : 420, h = this.lod < 0 ? 1 : 1.08, l = dist < near * (this.lod === 0 ? h : 1) ? 0 : dist < mid * (this.lod <= 1 ? h : 1) ? 1 : 2;
    if (l !== this.lod) { this.L.forEach((q, i) => { q.g.visible = i === l; }); this.lod = l; }
    this.tilt.rotation.set(-(o.pitch || 0), 0, -(o.roll || 0), 'YXZ'); const q = this.L[l], gear = o.gear ?? 1; q.gear.visible = gear > 0.02; q.gear.scale.y = Math.max(0.05, gear); q.gear.position.y = (1 - gear) * SPEC[this.k].cy * 0.55;
    if (q.nose) { q.nose.visible = gear > 0.02; q.nose.scale.y = Math.max(0.05, gear); q.nose.position.y = (1 - gear) * SPEC[this.k].cy * 0.6; q.nose.rotation.y = Math.max(-1.1, Math.min(1.1, o.steer || 0)); }
    if (q.flaps) for (const f of q.flaps) { const d = f.userData.f, a = o.flap || 0; f.rotation.x = -a * 0.55; f.position.set(0, d.y - a * 0.12, d.z - a * 0.3); }
    if (q.fans) { this.a += dt * (2 + (o.eng || 0) * 34) * ((o.eng || 0) > 0.01 ? 1 : 0); q.fans.forEach((f, i) => { f.rotation.z = this.a * (i ? -1 : 1); }); if (q.discs) { const sp = (o.eng || 0) > 0.1; for (const d of q.discs) d.visible = sp; } }
  }
  dispose() { this.g.parent?.remove(this.g); this.g.traverse((o) => { if (o.isMesh && !o.geometry.userData.keep) o.geometry.dispose(); }); }
}
