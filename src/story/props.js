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

// ---------- Tim's bricks (Dain, 2026-12-14 evening: "make the bricks look way better") ----------
// A kilo the way they look in every crime film: pressed powder, a few layers of cling film (glossy, a little cloudy),
// tan packing tape round it both ways, and Tim's stamp pressed in the top: a cowboy hat over CC (the Cocaine Cowboy).
// About 30 x 20 x 9 cm. Built once and shared; brickMesh() hands out a clone.
let brickProto = null;
function stampTex() {
  return mat('brickStamp', () => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(150,20,20,.85)'; g.fillStyle = 'rgba(150,20,20,.85)'; g.lineWidth = 9;
    g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 90, 0, Math.PI * 2); g.stroke();
    // the hat: brim and crown with the dent
    g.beginPath(); g.ellipse(128, 112, 70, 13, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(88, 108); g.bezierCurveTo(88, 60, 112, 52, 128, 70); g.bezierCurveTo(144, 52, 168, 60, 168, 108); g.closePath(); g.fill();
    g.font = '900 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CC', 128, 170);
    // worn: a few gaps in the ink
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 0, 6.3); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}
function wrapTex() { // the cling film: soft streaks and crinkles over the white
  return mat('brickWrap', () => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#f3f0e8'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '190,185,175'},${0.25 + Math.random() * 0.35})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * 128; g.moveTo(0, y); g.bezierCurveTo(40, y + (Math.random() - 0.5) * 30, 90, y + (Math.random() - 0.5) * 30, 128, y + (Math.random() - 0.5) * 10); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  });
}
export function brickMesh() {
  if (!brickProto) {
    const g = new THREE.Group();
    const L = 0.3, H = 0.09, D = 0.2;
    const powder = mat('brickPowder', () => new THREE.MeshStandardMaterial({ color: 0xffffff, map: wrapTex(), roughness: 0.55 }));
    const film = mat('brickFilm', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false }));
    const tape = mat('brickTape', () => new THREE.MeshStandardMaterial({ color: 0xb8894a, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.92 }));
    // the pressed block with soft edges: a core plus three slightly smaller slabs, so the corners read rounded
    const core = new THREE.Mesh(new THREE.BoxGeometry(L - 0.02, H, D - 0.02), powder); core.position.y = H / 2; g.add(core);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(L, H - 0.02, D - 0.02), powder); s1.position.y = H / 2; g.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(L - 0.02, H - 0.02, D), powder); s2.position.y = H / 2; g.add(s2);
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(L + 0.006, H + 0.006, D + 0.006), film); wrap.position.y = H / 2; wrap.renderOrder = 2; g.add(wrap);
    // tape: two bands round the length, one round the width, a strip along the top
    for (const x of [-0.085, 0.085]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.048, H + 0.012, D + 0.012), tape); b.position.set(x, H / 2, 0); g.add(b); }
    const w = new THREE.Mesh(new THREE.BoxGeometry(L + 0.012, H + 0.012, 0.045), tape); w.position.set(0, H / 2, 0); g.add(w);
    // the stamp, on top between the bands
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), mat('brickStampM', () => new THREE.MeshBasicMaterial({ map: stampTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
    st.rotation.x = -Math.PI / 2; st.position.set(0, H + 0.0075, 0.05); g.add(st);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    brickProto = g;
  }
  const b = brickProto.clone(); b.userData.brick = true; return b;
}
// A cardboard box marked XMAS LIGHTS with n bricks in it (lid flaps open): where Tim hides them, "behind the Christmas stuff"
export function brickBox(n = 6) {
  const g = new THREE.Group();
  const card = std(0xa87b4f, 0.9), dark = std(0x7e5a36, 0.95);
  const W_ = 0.68, D_ = 0.46, H_ = 0.3, t = 0.012;
  box(g, W_, t, D_, dark, 0, t / 2, 0);
  box(g, W_, H_, t, card, 0, H_ / 2, D_ / 2); box(g, W_, H_, t, card, 0, H_ / 2, -D_ / 2);
  box(g, t, H_, D_, card, W_ / 2, H_ / 2, 0); box(g, t, H_, D_, card, -W_ / 2, H_ / 2, 0);
  for (const s of [-1, 1]) { const f = box(g, W_, t, D_ / 2, card, 0, H_, s * (D_ / 2 + D_ / 4 - 0.02)); f.rotation.x = s * 0.35; f.position.y = H_ + 0.04; } // (open flaps)
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), new THREE.MeshBasicMaterial({ map: signTex('XMAS LIGHTS', 512, 120, '#a87b4f', '#222', '700 64px "Permanent Marker", "Comic Sans MS", sans-serif'), transparent: false }));
  lab.position.set(0, H_ * 0.6, D_ / 2 + 0.008); g.add(lab);
  for (let i = 0; i < n; i++) { const b = brickMesh(); b.position.set(-0.16 + (i % 2) * 0.32, 0.015 + Math.floor(i / 2) * 0.092, (i % 3 === 2 ? 0.01 : 0)); b.rotation.y = (Math.random() - 0.5) * 0.06; g.add(b); }
  return g;
}
