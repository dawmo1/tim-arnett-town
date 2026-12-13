// Story mode set dressing built for a mission and taken away after it (run.props).
import * as THREE from 'three';
import * as W from '../world.js';

const mats = new Map();
const mat = (k, f) => mats.get(k) || mats.set(k, f()).get(k);
const std = (c, r = 0.6, m = 0, e = 0) => mat(`s${c}${r}${m}${e}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e }));
function signTex(text, w, h, bg, fg, font) {
  return mat(`t${text}${bg}${fg}`, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = fg; g.shadowBlur = 10; g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 4, w - 20);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}
const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; g.add(o); return o; };

// Eau Bro's front on SouthPark Mall's wall: a black and gold shopfront, glass doors, lit windows of bottles, the sign.
// (x, z) the doorway on the wall, h the way it faces out.
export function eauBroFront(scene, x, z, h) {
  const g = new THREE.Group(); g.position.set(x, W.groundHeight(x, z), z); g.rotation.y = h;
  const black = std(0x111015, 0.4, 0.3), gold = std(0xc9a227, 0.3, 0.8, 0x2a1d00), glass = mat('glass', () => new THREE.MeshStandardMaterial({ color: 0x8fb8c9, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.5, depthWrite: false }));
  const lit = mat('lit', () => new THREE.MeshBasicMaterial({ color: 0xfff1d0 }));
  box(g, 9, 4.2, 0.2, black, 0, 2.1, 0.0); // the shopfront panel on the wall
  box(g, 9.2, 0.12, 0.3, gold, 0, 4.25, 0.1); box(g, 9.2, 0.12, 0.3, gold, 0, 0.06, 0.1);
  for (const s of [-1, 1]) { // glass doors and the windows either side, a lit display of bottles behind each window
    box(g, 1.0, 2.5, 0.05, glass, s * 0.52, 1.25, 0.13); box(g, 0.06, 2.6, 0.12, gold, s * 1.05, 1.3, 0.14);
    box(g, 2.6, 2.3, 0.04, lit, s * 2.85, 1.45, 0.11); box(g, 2.8, 2.5, 0.05, glass, s * 2.85, 1.45, 0.15);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const b = box(g, 0.14, 0.3, 0.1, std([0xd4a017, 0x1565c0, 0x2e7d32, 0xb71c1c, 0x6a1b9a, 0x111111, 0xff8f00][(i + k * 3) % 7], 0.2, 0.3), s * 2.85 - 1.05 + i * 0.35, 0.75 + k * 0.85, 0.13); b.castShadow = false; }
  }
  box(g, 2.2, 0.08, 0.14, gold, 0, 2.62, 0.14); // over the doors
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.0), new THREE.MeshBasicMaterial({ map: signTex('EAU BRO', 1024, 196, '#111015', '#e8c35a', '700 150px Georgia, "Times New Roman", serif') }));
  sign.position.set(0, 3.45, 0.12); g.add(sign);
  box(g, 0.9, 0.04, 0.6, std(0x3a3a3a, 1), 0, 0.02, 0.6); // door mat
  scene.add(g);
  return g;
}
