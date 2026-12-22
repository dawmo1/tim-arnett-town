// Bits the short cut-scenes share (the drive-in mod shops, modshop.js; your house and garage doors, propcut.js): the
// letterbox bars (the HUD hides behind them), a roll-up garage door to put on a building face, and a smooth path.
import * as THREE from 'three';
import * as ui from './ui.js';

// ---------- the letterbox ----------
let bars = null;
export function letterbox(on) {
  if (!bars) {
    bars = document.createElement('div');
    bars.innerHTML = '<i></i><i></i>';
    Object.assign(bars.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '40' });
    for (const [k, b] of [...bars.children].entries()) Object.assign(b.style, { position: 'absolute', left: '0', right: '0', height: '11vh', background: '#000', transition: 'transform .45s', transform: `translateY(${k ? 100 : -100}%)`, [k ? 'bottom' : 'top']: '0' });
    document.body.append(bars);
  }
  for (const b of bars.children) b.style.transform = on ? 'translateY(0)' : `translateY(${b === bars.children[0] ? -100 : 100}%)`;
  ui.el.hud.style.visibility = on ? 'hidden' : ''; // (a cut-scene: no HUD)
}

// ---------- shared looks ----------
const M = new Map();
const mk = (key, f) => { let o = M.get(key); if (!o) { o = f(); M.set(key, o); } return o; };
export function tex(key, w, h, draw, rep) {
  return mk('t' + key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
}
export const std = (c, r = 0.7, m = 0) => mk(`s${c}_${r}_${m}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
// corrugated roll-up door slats (one slat per 0.25 m; the door's own repeat keeps them the right size as it rolls up)
export const slatTex = () => tex('slat', 64, 64, (g, w, h) => {
  g.fillStyle = '#c4c9ce'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) { g.fillStyle = '#8d949b'; g.fillRect(0, y + 13, w, 2); g.fillStyle = '#e4e7ea'; g.fillRect(0, y + 15, w, 1); g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y + 6, w, 4); }
}, true);
// ---------- a roll-up door ----------
// The steel frame of a roll-up door on a building face: (add(geo, mat, x, y, z) puts parts on it; local +z out of the wall)
export function rollFrame(add, dw, dh) {
  const frame = std(0x2c3036, 0.5, 0.5);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.3, dh + 0.6, 0.26), frame, sx * (dw / 2 + 0.15), (dh + 0.6) / 2, 0.13);
    add(new THREE.BoxGeometry(0.32, 0.9, 0.28), std(0xe0b416, 0.6), sx * (dw / 2 + 0.15), 0.45, 0.13); // safety yellow at bumper height
  }
  add(new THREE.BoxGeometry(dw + 0.6, 0.6, 0.26), frame, 0, dh + 0.3, 0.13);
}
export const ease = (k) => k * k * (3 - 2 * k);
