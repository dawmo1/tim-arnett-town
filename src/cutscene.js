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
// the dark inside seen through an open door: a lit strip on the ceiling, a floor fading into the dark
export const holeMat = () => mk('hole', () => new THREE.MeshBasicMaterial({ map: tex('hole', 128, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#101317'); gr.addColorStop(0.6, '#07080a'); gr.addColorStop(1, '#2a2e33'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#dfe9f5'; g.fillRect(w * 0.2, 8, w * 0.6, 3); g.fillStyle = 'rgba(223,233,245,.15)'; g.fillRect(w * 0.1, 11, w * 0.8, 14);
  g.fillStyle = '#c9a417'; g.fillRect(w * 0.47, h * 0.8, w * 0.06, h * 0.2);
}) }));

// ---------- a roll-up door ----------
// A roll-up door on a building face: (x, gy, z) the bottom middle of the opening, h its outward heading, dw x dh the
// opening. The frame (yellow at bumper height), the dark inside, the slatted curtain and the drum. Returns { g, add,
// set(open 0..1), dispose() }; add(geo, mat, x, y, z) puts more parts on it (local +z: out of the wall).
export function rollDoor(scene, x, gy, z, h, dw, dh) {
  const g = new THREE.Group();
  g.position.set(x, gy, z); g.rotation.y = h;
  const add = (geo, m, lx, ly, lz) => { const o = new THREE.Mesh(geo, m); o.position.set(lx, ly, lz); o.castShadow = false; o.receiveShadow = true; g.add(o); return o; };
  const frame = std(0x2c3036, 0.5, 0.5);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.3, dh + 0.6, 0.26), frame, sx * (dw / 2 + 0.15), (dh + 0.6) / 2, 0.13);
    add(new THREE.BoxGeometry(0.32, 0.9, 0.28), std(0xe0b416, 0.6), sx * (dw / 2 + 0.15), 0.45, 0.13); // safety yellow at bumper height
  }
  add(new THREE.BoxGeometry(dw + 0.6, 0.6, 0.26), frame, 0, dh + 0.3, 0.13);
  add(new THREE.PlaneGeometry(dw, dh), holeMat(), 0, dh / 2, 0.03);
  // the curtain: hangs from the drum, its bottom edge rises as it opens (its slats move with it)
  const map = slatTex().clone(); map.needsUpdate = true; map.userData.keep = false;
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh).translate(0, -dh / 2, 0), new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.35 }));
  curtain.position.set(0, dh, 0.08); g.add(curtain);
  add(new THREE.CylinderGeometry(0.24, 0.24, dw + 0.1, 16).rotateZ(Math.PI / 2), std(0x9aa1a8, 0.4, 0.6), 0, dh - 0.1, 0.36);
  scene.add(g);
  return {
    g, add, curtain, map, gy,
    set(open) {
      const k = Math.max(0.001, 1 - open);
      curtain.scale.y = k; map.repeat.set(dw / 2, (dh * k) / 0.25 / 4); // (4 slats per texture)
      curtain.visible = open < 0.995;
    },
    dispose() {
      scene.remove(g);
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      curtain.material.dispose(); map.dispose();
    },
  };
}

// ---------- paths ----------
// a Hermite curve from p0 (heading out along t0) to p1 (arriving along t1), at k in 0..1: { x, z, h, d (speed / unit k) }
export function hermite(p0, t0, p1, t1, k) {
  const k2 = k * k, k3 = k2 * k, a = 2 * k3 - 3 * k2 + 1, b = k3 - 2 * k2 + k, c = -2 * k3 + 3 * k2, d = k3 - k2;
  const da = 6 * k2 - 6 * k, db = 3 * k2 - 4 * k + 1, dc = -6 * k2 + 6 * k, dd = 3 * k2 - 2 * k;
  const x = a * p0.x + b * t0[0] + c * p1.x + d * t1[0], z = a * p0.z + b * t0[1] + c * p1.z + d * t1[1];
  const tx = da * p0.x + db * t0[0] + dc * p1.x + dd * t1[0], tz = da * p0.z + db * t0[1] + dc * p1.z + dd * t1[1];
  return { x, z, h: Math.atan2(tx, tz), d: Math.hypot(tx, tz) };
}
export const ease = (k) => k * k * (3 - 2 * k);
