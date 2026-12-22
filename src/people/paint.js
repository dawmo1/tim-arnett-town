// What's still painted while the game runs: the held props' small texture, and the tattoo designs' names. (Everyone's skin,
// faces, hair and clothes are painted ahead of time by assets/src/people/: see folk.js.)
import * as THREE from 'three';

// the tattoo designs by L[17] (the shop's names; 0 = none)
export const TATTOOS = ['None', 'Arm sleeves', 'Anchors', 'Chest eagle', 'Roses', 'Tribal bands', 'QC across the back', 'Swallows', 'Corn vine', 'Skulls'];
const S = 256;
let g, ox = 0;
const rnd = mulberry(1234);
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const PAD = 0.06; // each half keeps a border so mipmaps don't bleed into the other
const X = (u) => ox + (PAD + u * (1 - 2 * PAD)) * S, Y = (v) => (PAD + (1 - v) * (1 - 2 * PAD)) * S;
const rect = (col, u0, v0, u1, v1) => { g.fillStyle = typeof col === 'number' ? `rgb(${col},${col},${col})` : col; const x0 = Math.round(X(u0)), y0 = Math.round(Y(v1)); g.fillRect(x0, y0, Math.round(X(u1)) - x0, Math.round(Y(v0)) - y0); };
function shade(fn, alpha = 1, op = 'source-over') { g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = op; fn(g); g.restore(); }
function radial(u, v, r, col, a = 1) { shade((c) => { const gr = c.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), r * S); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(ox, oy, S, S); }, a); }
let noiseCanvas;
function noise(a = 0.12, scale = 1) {
  shade((c) => { c.drawImage(noiseCanvas, 0, 0, 256 / scale, 256 / scale, ox, 0, S, S); }, a, 'overlay');
}
function makeNoise() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = 90 + rnd() * 76; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}
const stitch = (pts) => shade((c) => { c.setLineDash([3, 3]); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.2; c.beginPath(); pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.stroke(); });
function paintCloth() { // the dyed half: plain cloth with stitching and a small patch
  rect(225, 0, 0, 1, 1); noise(0.12);
  for (let k = 1; k < 6; k++) stitch([[k / 6, 1], [k / 6, 0.3]]);
  g.fillStyle = 'rgb(215,215,215)'; g.beginPath(); g.ellipse(X(0.5), Y(0.6), 0.035 * S, 0.03 * S, 0, 0, 7); g.fill();
  rect(205, 0, 0.0, 1, 0.12);
}
function paintFixed() {
  rect('#1b1c1f', 0, 0.5, 0.5, 1); radial(0.18, 0.85, 0.12, 'rgba(255,255,255,0.25)'); // black plastic / dark lenses
  rect('#7c838a', 0.5, 0.5, 1, 1); // metal
  rect('#a9bccb', 0, 0, 0.5, 0.5); // clear lens / phone glass
  rect('#7a4f2c', 0.5, 0, 1, 0.5); noise(0.15); // wood / cardboard
}
// the dyed cloth (tinted per vertex, rig.js propMesh) on the left, the fixed plastics, metals and woods on the right
export function propTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  g = cv.getContext('2d'); noiseCanvas ||= makeNoise(); g.fillStyle = '#ccc'; g.fillRect(0, 0, 512, 256);
  ox = 0; paintCloth(); ox = S; paintFixed(); ox = 0;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
