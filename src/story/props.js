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

// ---------- WaterTwerks (the car wash that's a front for the Mormon Mexican Cartel) ----------
// The logo: a blue drop with a swoosh and the name. Drawn on any 2D canvas (the vans' sides, Tim's planning board).
export function wtLogo(g, x, y, s = 1, dark = false) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#1e88e5'; g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(26, -10, 30, 8, 30, 18); g.arc(0, 18, 30, 0, Math.PI); g.bezierCurveTo(-30, 8, -26, -10, 0, -42); g.fill();
  g.fillStyle = '#bfe3ff'; g.beginPath(); g.ellipse(-10, 10, 6, 12, -0.4, 0, Math.PI * 2); g.fill();
  g.font = 'italic 900 46px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = dark ? '#0d2a4a' : '#ffffff'; g.lineWidth = 6; g.strokeStyle = '#0d47a1'; g.strokeText('WaterTwerks', 44, 4); g.fillText('WaterTwerks', 44, 4);
  g.restore();
}
function liveryTex() {
  return mat('wtLivery', () => {
    // 1024 x 384 (the panel's shape): the drop and the wordmark in the middle, the tagline under it, a blue wave along
    // the bottom edge and the number in it; the rest is see-through (the van's own white)
    const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#0d47a1'); gr.addColorStop(1, '#1e88e5');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 300); g.bezierCurveTo(300, 250, 620, 345, 1024, 270); g.lineTo(1024, 384); g.lineTo(0, 384); g.fill();
    g.fillStyle = '#64b5f6'; g.beginPath(); g.moveTo(0, 318); g.bezierCurveTo(300, 268, 620, 362, 1024, 288); g.lineTo(1024, 300); g.bezierCurveTo(620, 375, 300, 282, 0, 330); g.fill();
    // the drop
    g.save(); g.translate(150, 150); g.scale(2.1, 2.1);
    g.fillStyle = '#1e88e5'; g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(26, -10, 30, 8, 30, 18); g.arc(0, 18, 30, 0, Math.PI); g.bezierCurveTo(-30, 8, -26, -10, 0, -42); g.fill();
    g.fillStyle = '#bfe3ff'; g.beginPath(); g.ellipse(-10, 10, 6, 12, -0.4, 0, Math.PI * 2); g.fill();
    g.restore();
    // the wordmark, fitted between the drop and the right edge
    const x0 = 250, maxW = 1024 - x0 - 40;
    let s = 120; g.font = `italic 900 ${s}px "Arial Black", Arial, sans-serif`; while (g.measureText('WaterTwerks').width > maxW) { s -= 2; g.font = `italic 900 ${s}px "Arial Black", Arial, sans-serif`; }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round';
    g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.strokeText('WaterTwerks', x0, 175);
    g.fillStyle = '#0d47a1'; g.fillText('WaterTwerks', x0, 175);
    g.font = 'italic 700 40px Arial, sans-serif'; g.fillStyle = '#0d2a4a'; g.fillText('Wash \u00b7 Wax \u00b7 Twerk', x0 + 8, 232);
    g.font = '700 38px Arial, sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'right'; g.fillText('563-TWERKS', 990, 362);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  });
}
// the decals on both sides of a WaterTwerks van: found by casting at the body from outside, so they sit on the panels
export function wtLivery(v) {
  if (v.mesh.userData.wt) return;
  const root = v.mesh, keep = { p: root.position.clone(), r: root.rotation.clone() };
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), H = box.max.y - box.min.y, L = box.max.z - box.min.z, y = box.min.y + H * 0.55;
  const rc = new THREE.Raycaster(), meshes = []; root.traverse((o) => { if (o.isMesh && !(o.material?.transparent && o.material.opacity < 0.6)) meshes.push(o); });
  const side = (s) => { let best = null; for (const z of [-0.2, 0, 0.2].map((f) => box.min.z + L * (0.5 + f))) { rc.set(new THREE.Vector3(s * 5, y, z), new THREE.Vector3(-s, 0, 0)); const h = rc.intersectObjects(meshes, false)[0]; if (h) best = best == null ? h.point.x : s > 0 ? Math.max(best, h.point.x) : Math.min(best, h.point.x); } return best ?? s * (box.max.x - 0.05); };
  const m = new THREE.MeshStandardMaterial({ map: liveryTex(), transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
  const g = new THREE.Group(); g.userData.noPaint = true;
  for (const s of [1, -1]) {
    // on the cargo box only (the back of the van, clear of the cab), reading left to right from either side
    const w = L * 0.56, p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 384 / 1024), m);
    p.position.set(side(s) + s * 0.015, y, (box.min.z + box.max.z) / 2 - L * 0.13); p.rotation.y = s * Math.PI / 2;
    g.add(p);
  }
  const body = root.userData.body || root; body.updateMatrixWorld(true); g.applyMatrix4(body.matrixWorld.clone().invert()); // (on the body, so it rolls with it)
  body.add(g); root.userData.wt = g;
  root.position.copy(keep.p); root.rotation.copy(keep.r); root.updateMatrixWorld(true);
}

// ---------- Tim's planning board (Mission 4): 313 E Pearl St, under three posters in the garage ----------
// Every piece on the board is drawn in its own frame (centred, turned a touch) and every line of writing is fitted to the
// paper it's on, in a marker hand (Permanent Marker, Google Fonts; Arial until it's loaded, then the board redraws)
const MARKER = '"Permanent Marker", "Comic Sans MS", Arial, sans-serif';
function drawBoard(c) {
  const W2 = c.width, H2 = c.height, g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.shadowBlur = 0;
  // cork, the frame
  g.fillStyle = '#b8895a'; g.fillRect(0, 0, W2, H2);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,55,25' : '230,200,150'},${0.08 + rnd() * 0.15})`; g.fillRect(rnd() * W2, rnd() * H2, 2 + rnd() * 3, 2 + rnd() * 3); }
  g.strokeStyle = '#6d4a2a'; g.lineWidth = 22; g.strokeRect(11, 11, W2 - 22, H2 - 22);
  // a piece of paper centred on (cx, cy), turned by rot; draw(g) works in its frame (origin = the paper's middle)
  const item = (cx, cy, w, h, rot, col, draw) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h);
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    draw?.(w, h); g.restore();
  };
  // writing that fits: centred on (x, y) in the current frame, shrunk until it's no wider than maxW
  const write = (t, x, y, size, maxW, col = '#1a1a1a', font = MARKER, align = 'center') => {
    const wt = font === MARKER ? '' : 'bold '; let s = size; g.font = `${wt}${s}px ${font}`; while (s > 10 && g.measureText(t).width > maxW) { s -= 1; g.font = `${wt}${s}px ${font}`; }
    g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y);
  };
  const pins = [];
  const pin = (x, y, col = '#d32f2f') => pins.push([x, y, col]);
  // the title strip
  item(700, 80, 600, 96, -0.01, '#fffbe6', (w, h) => write('313 E. PEARL ST', 0, 4, 62, w - 60, '#b71c1c')); pin(430, 46); pin(968, 42);
  // the map: Geneseo's grid round Pearl St, the house circled
  item(225, 270, 360, 320, 0.02, '#eef2e6', (w, h) => {
    g.save(); g.beginPath(); g.rect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20); g.clip();
    g.strokeStyle = '#c7c9bd'; g.lineWidth = 10;
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 52, -h / 2); g.lineTo(i * 52, h / 2); g.stroke(); g.beginPath(); g.moveTo(-w / 2, i * 44); g.lineTo(w / 2, i * 44); g.stroke(); }
    g.strokeStyle = '#e0b84a'; g.lineWidth = 16; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.stroke(); // Pearl St
    g.strokeStyle = '#e0b84a'; g.beginPath(); g.moveTo(-104, -h / 2); g.lineTo(-104, h / 2); g.stroke(); // State St
    g.fillStyle = 'rgba(238,242,230,0.85)'; g.fillRect(52, -26, 116, 20); g.fillRect(-150, -130, 40, 120);
    write('E PEARL ST', 110, -16, 18, 110, '#5b5b4f', 'Arial, sans-serif');
    g.save(); g.translate(-130, -70); g.rotate(-Math.PI / 2); write('N STATE ST', 0, 0, 18, 110, '#5b5b4f', 'Arial, sans-serif'); g.restore();
    g.strokeStyle = '#d32f2f'; g.lineWidth = 6; g.beginPath(); g.arc(26, 22, 24, 0, 7); g.stroke(); write('X', 26, 24, 30, 40, '#d32f2f');
    g.restore();
  });
  pin(225, 118, '#1565c0');
  // a polaroid: photo on top, its caption written in the white strip underneath
  const polaroid = (cx, cy, rot, caption, photo, capCol = '#1a1a1a') => item(cx, cy, 250, 240, rot, '#f6f3ea', (w, h) => {
    g.save(); g.beginPath(); g.rect(-w / 2 + 14, -h / 2 + 14, w - 28, 160); g.clip(); g.translate(0, -h / 2 + 94); photo(); g.restore();
    write(caption, 0, h / 2 - 32, 32, w - 30, capCol);
  });
  // the house, a long lens shot
  polaroid(595, 285, -0.05, 'SAFEHOUSE', () => {
    g.fillStyle = '#9fb7c9'; g.fillRect(-120, -90, 240, 180); g.fillStyle = '#7d8f6b'; g.fillRect(-120, 30, 240, 60);
    g.fillStyle = '#e8e2d4'; g.fillRect(-70, -25, 140, 60); g.fillStyle = '#5d4037'; g.beginPath(); g.moveTo(-85, -25); g.lineTo(0, -70); g.lineTo(85, -25); g.fill();
    g.fillStyle = '#37474f'; g.fillRect(-50, -8, 26, 22); g.fillRect(24, -8, 26, 22); g.fillStyle = '#4e342e'; g.fillRect(-10, 5, 20, 30);
  });
  pin(595, 172);
  // a WaterTwerks van, crossed out
  polaroid(880, 280, 0.04, 'THEIR VANS', () => {
    g.fillStyle = '#cfd8dc'; g.fillRect(-120, -90, 240, 180);
    g.fillStyle = '#f2f2f0'; g.fillRect(-95, -40, 190, 70); g.fillStyle = '#1565c0'; g.fillRect(-95, 18, 190, 12);
    wtLogo(g, -68, -8, 0.5, true);
    g.fillStyle = '#222'; g.beginPath(); g.arc(-55, 34, 14, 0, 7); g.arc(55, 34, 14, 0, 7); g.fill();
    g.strokeStyle = '#d32f2f'; g.lineWidth = 8; g.beginPath(); g.moveTo(-100, -70); g.lineTo(100, 60); g.moveTo(100, -70); g.lineTo(-100, 60); g.stroke();
  });
  pin(880, 168);
  // The Morman: a blurry silhouette and a question mark
  item(1210, 250, 260, 300, 0.03, '#f6f3ea', (w, h) => {
    g.fillStyle = '#3e4a52'; g.fillRect(-w / 2 + 14, -h / 2 + 14, w - 28, 200);
    g.fillStyle = '#1b1f22'; g.beginPath(); g.arc(0, -80, 44, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 30, 85, 55, 0, Math.PI, 0); g.fill();
    write('?', 0, -78, 90, 80, '#ffeb3b');
    write('"THE MORMAN"', 0, h / 2 - 36, 32, w - 30, '#b71c1c');
  });
  pin(1210, 112);
  item(1215, 440, 240, 64, -0.04, '#fff59d', (w) => write('ADAM SNOODER', 0, 2, 30, w - 24)); pin(1215, 414, '#2e7d32');
  // index cards: two lines each, fitted
  const card = (cx, cy, rot, lines, pc) => {
    item(cx, cy, 270, 124, rot, '#ffffff', (w, h) => {
      g.strokeStyle = '#e57373'; g.lineWidth = 2; g.beginPath(); g.moveTo(-w / 2 + 8, -h / 2 + 26); g.lineTo(w / 2 - 8, -h / 2 + 26); g.stroke();
      g.strokeStyle = 'rgba(100,150,220,0.5)'; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-w / 2 + 8, -h / 2 + 26 + i * 26); g.lineTo(w / 2 - 8, -h / 2 + 26 + i * 26); g.stroke(); }
      lines.forEach((t, i) => write(t, 0, -h / 2 + 42 + i * 30, 25, w - 26));
    });
    pin(cx, cy - 52, pc);
  };
  card(175, 560, -0.03, ['GUARD OUT FRONT 24/7', 'GO ROUND BACK'], '#f9a825');
  card(460, 580, 0.04, ['BACK WINDOW OPEN', 'MOST NIGHTS?'], '#f9a825');
  card(745, 570, -0.02, ['WATER HEATER BY', 'THE GARAGE = BOOM'], '#d32f2f');
  card(1020, 600, 0.03, ['60 SEC. THEN OUT.', 'I PICK YOU UP'], '#1565c0');
  // the red string between the pins (under the pin heads)
  const P = (i) => pins[i];
  g.strokeStyle = '#c62828'; g.lineWidth = 4; g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 3;
  const links = [[2, 3], [3, 4], [4, 5], [5, 6], [3, 9], [7, 2], [8, 3], [10, 4]];
  for (const [a, b] of links) { const A = P(a), B = P(b); if (!A || !B) continue; g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 30, B[0], B[1]); g.stroke(); }
  g.shadowBlur = 0;
  for (const [x, y, col] of pins) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x + 2, y + 3, 9, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - 3, y - 3, 3, 0, 7); g.fill(); }
  // the cartel, written straight on the cork
  g.save(); g.translate(1230, 600); g.rotate(-0.06); write('MMC', 0, 0, 70, 220, '#b71c1c'); write('Utah + Texas', 0, 52, 30, 230); g.restore();
}
function boardTex() {
  return mat('planBoard', () => {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 760;
    drawBoard(c);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    document.fonts?.load(`40px ${MARKER}`).then(() => { drawBoard(c); t.needsUpdate = true; }).catch(() => {});
    return t;
  });
}
function posterTex(kind) {
  return mat(`poster${kind}`, () => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 512; const g = c.getContext('2d');
    if (kind === 0) { // the old Hawkeyes-style football poster (black and gold, no team marks)
      g.fillStyle = '#111'; g.fillRect(0, 0, 384, 512); g.fillStyle = '#f2c230'; g.font = '900 64px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('GAME', 192, 110); g.fillText('DAY', 192, 180);
      g.beginPath(); g.ellipse(192, 320, 120, 72, -0.4, 0, 7); g.fillStyle = '#7b4a24'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(130, 350); g.lineTo(254, 290); g.stroke();
      g.fillStyle = '#f2c230'; g.font = '700 30px Arial'; g.fillText('IOWA CITY · SATURDAYS', 192, 470);
    } else if (kind === 1) { // a red tractor calendar
      g.fillStyle = '#f4efe3'; g.fillRect(0, 0, 384, 512); g.fillStyle = '#2e7d32'; g.fillRect(0, 0, 384, 70); g.fillStyle = '#ffeb3b'; g.font = '900 40px Arial'; g.textAlign = 'center'; g.fillText('DOE TRACTORS', 192, 50);
      g.fillStyle = '#c62828'; g.fillRect(90, 170, 170, 90); g.fillRect(200, 120, 70, 60); g.fillStyle = '#222'; g.beginPath(); g.arc(120, 275, 48, 0, 7); g.fill(); g.beginPath(); g.arc(255, 285, 34, 0, 7); g.fill();
      g.fillStyle = '#555'; g.font = '700 26px Arial'; g.fillText('DECEMBER', 192, 370); g.strokeStyle = '#bbb'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(30, 390 + i * 20); g.lineTo(354, 390 + i * 20); g.stroke(); }
    } else { // a muscle car poster
      const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#ff7043'); gr.addColorStop(1, '#4a148c'); g.fillStyle = gr; g.fillRect(0, 0, 384, 512);
      g.fillStyle = '#111'; g.fillRect(40, 300, 304, 60); g.beginPath(); g.moveTo(90, 300); g.lineTo(140, 250); g.lineTo(260, 250); g.lineTo(300, 300); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(100, 365, 30, 0, 7); g.arc(290, 365, 30, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = 'italic 900 56px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('BORN TO', 192, 110); g.fillText('CRUISE', 192, 175);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
// the board (2.6 x 1.4 m) facing +z of its group, and three posters taped over it (group.userData.posters)
export function planBoard() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.03), [std(0x6d4a2a), std(0x6d4a2a), std(0x6d4a2a), std(0x6d4a2a), new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.9 }), std(0x6d4a2a)]);
  b.position.z = 0.015; g.add(b);
  g.userData.posters = [[-0.78, 0.02, 0.06], [0.05, -0.03, -0.04], [0.85, 0.04, 0.05]].map(([x, y, r], i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.24), new THREE.MeshStandardMaterial({ map: posterTex(i), roughness: 0.7, side: THREE.DoubleSide }));
    p.position.set(x, y, 0.035 + i * 0.004); p.rotation.z = r; g.add(p); return p;
  });
  return g;
}
