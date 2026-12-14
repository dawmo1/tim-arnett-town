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
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, 'rgba(13,71,161,0)'); gr.addColorStop(0.25, 'rgba(13,71,161,0.95)'); gr.addColorStop(1, 'rgba(30,136,229,0.95)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 190); g.bezierCurveTo(300, 120, 600, 250, 1024, 150); g.lineTo(1024, 256); g.lineTo(0, 256); g.fill(); // (the wave along the bottom)
    g.fillStyle = 'rgba(100,181,246,0.9)'; g.beginPath(); g.moveTo(0, 215); g.bezierCurveTo(320, 160, 640, 255, 1024, 185); g.lineTo(1024, 200); g.bezierCurveTo(640, 268, 320, 178, 0, 228); g.fill();
    wtLogo(g, 150, 80, 1.55, true);
    g.font = 'italic 700 34px Arial, sans-serif'; g.fillStyle = '#0d2a4a'; g.textAlign = 'left'; g.fillText('Wash · Wax · Twerk', 250, 150);
    g.font = '700 30px Arial, sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'right'; g.fillText('563-TWERKS', 990, 226);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}
// the decals on both sides of a WaterTwerks van: found by casting at the body from outside, so they sit on the panels
export function wtLivery(v) {
  if (v.mesh.userData.wt) return;
  const root = v.mesh, keep = { p: root.position.clone(), r: root.rotation.clone() };
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), H = box.max.y - box.min.y, L = box.max.z - box.min.z, y = box.min.y + H * 0.56;
  const rc = new THREE.Raycaster(), meshes = []; root.traverse((o) => { if (o.isMesh && !(o.material?.transparent && o.material.opacity < 0.6)) meshes.push(o); });
  const side = (s) => { let best = null; for (const z of [-0.2, 0, 0.2].map((f) => box.min.z + L * (0.5 + f))) { rc.set(new THREE.Vector3(s * 5, y, z), new THREE.Vector3(-s, 0, 0)); const h = rc.intersectObjects(meshes, false)[0]; if (h) best = best == null ? h.point.x : s > 0 ? Math.max(best, h.point.x) : Math.min(best, h.point.x); } return best ?? s * (box.max.x - 0.05); };
  const m = new THREE.MeshStandardMaterial({ map: liveryTex(), transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
  const g = new THREE.Group(); g.userData.noPaint = true;
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.72, L * 0.72 / 4), m);
    p.position.set(side(s) + s * 0.012, y, (box.min.z + box.max.z) / 2 - L * 0.04); p.rotation.y = s * Math.PI / 2;
    g.add(p);
  }
  const body = root.userData.body || root; body.updateMatrixWorld(true); g.applyMatrix4(body.matrixWorld.clone().invert()); // (on the body, so it rolls with it)
  body.add(g); root.userData.wt = g;
  root.position.copy(keep.p); root.rotation.copy(keep.r); root.updateMatrixWorld(true);
}

// ---------- Tim's planning board (Mission 4): 313 E Pearl St, under three posters in the garage ----------
function boardTex() {
  return mat('planBoard', () => {
    const W2 = 1400, H2 = 760, c = document.createElement('canvas'); c.width = W2; c.height = H2; const g = c.getContext('2d');
    // cork
    g.fillStyle = '#b8895a'; g.fillRect(0, 0, W2, H2);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,55,25' : '230,200,150'},${0.08 + Math.random() * 0.15})`; g.fillRect(Math.random() * W2, Math.random() * H2, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    g.strokeStyle = '#6d4a2a'; g.lineWidth = 22; g.strokeRect(11, 11, W2 - 22, H2 - 22);
    const paper = (x, y, w, h, rot, col = '#f6f3ea') => { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); };
    const pin = (x, y, col = '#d32f2f') => { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x + 2, y + 3, 9, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - 3, y - 3, 3, 0, 7); g.fill(); };
    const hand = (t, x, y, size = 30, col = '#1a1a1a', rot = 0, align = 'left') => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `700 ${size}px "Comic Sans MS", "Segoe Print", cursive`; g.fillStyle = col; g.textAlign = align; g.fillText(t, 0, 0); g.restore(); };
    // the title strip
    paper(420, 34, 560, 92, -0.01, '#fffbe6'); hand('313 E. PEARL ST', 700, 102, 64, '#b71c1c', -0.01, 'center'); pin(440, 52); pin(962, 50);
    // the map: Geneseo's grid round Pearl St, the house circled
    paper(40, 60, 380, 330, 0.02, '#eef2e6');
    g.save(); g.translate(230, 225); g.rotate(0.02); g.strokeStyle = '#c7c9bd'; g.lineWidth = 10;
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 52, -150); g.lineTo(i * 52, 150); g.stroke(); g.beginPath(); g.moveTo(-180, i * 44); g.lineTo(180, i * 44); g.stroke(); }
    g.strokeStyle = '#e0b84a'; g.lineWidth = 16; g.beginPath(); g.moveTo(-180, 0); g.lineTo(180, 0); g.stroke();
    g.font = '700 18px Arial'; g.fillStyle = '#5b5b4f'; g.fillText('E PEARL ST', 60, -8); g.fillText('N STATE ST', -150, -100);
    g.strokeStyle = '#d32f2f'; g.lineWidth = 6; g.beginPath(); g.arc(26, 22, 26, 0, 7); g.stroke(); hand('X', 14, 34, 34, '#d32f2f');
    g.restore(); pin(230, 74, '#1565c0');
    // the house, a long lens shot
    paper(470, 160, 250, 210, -0.05); g.save(); g.translate(595, 255); g.rotate(-0.05);
    g.fillStyle = '#9fb7c9'; g.fillRect(-110, -85, 220, 150); g.fillStyle = '#7d8f6b'; g.fillRect(-110, 25, 220, 40);
    g.fillStyle = '#e8e2d4'; g.fillRect(-70, -30, 140, 60); g.fillStyle = '#5d4037'; g.beginPath(); g.moveTo(-85, -30); g.lineTo(0, -75); g.lineTo(85, -30); g.fill();
    g.fillStyle = '#37474f'; g.fillRect(-50, -12, 26, 22); g.fillRect(24, -12, 26, 22); g.fillStyle = '#4e342e'; g.fillRect(-10, 0, 20, 30);
    g.restore(); hand('SAFEHOUSE', 520, 395, 30, '#1a1a1a', -0.05); pin(595, 168);
    // a WaterTwerks van, the logo crossed out
    paper(760, 160, 270, 190, 0.04); g.save(); g.translate(895, 250); g.rotate(0.04); g.fillStyle = '#f2f2f0'; g.fillRect(-115, -70, 230, 140);
    wtLogo(g, -82, -10, 0.62, true); g.strokeStyle = '#d32f2f'; g.lineWidth = 9; g.beginPath(); g.moveTo(-110, -62); g.lineTo(110, 62); g.moveTo(110, -62); g.lineTo(-110, 62); g.stroke(); g.restore();
    hand('FRONT', 800, 372, 30, '#1a1a1a', 0.04); pin(895, 166);
    // The Mormon: a blurry silhouette and a question mark
    paper(1080, 70, 270, 300, 0.03); g.save(); g.translate(1215, 200); g.rotate(0.03); g.fillStyle = '#3e4a52'; g.fillRect(-115, -110, 230, 200);
    g.fillStyle = '#1b1f22'; g.beginPath(); g.arc(0, -35, 44, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 70, 85, 60, 0, Math.PI, 0); g.fill();
    hand('?', 0, -10, 90, '#ffeb3b', 0, 'center'); g.restore();
    hand('"THE MORMON"', 1100, 350, 30, '#b71c1c', 0.03); pin(1215, 78);
    paper(1110, 400, 230, 70, -0.04, '#fff59d'); hand('ADAM SNOODER', 1125, 448, 28, '#1a1a1a', -0.04); pin(1225, 404, '#2e7d32');
    // index cards
    const card = (x, y, rot, lines, pc) => { paper(x, y, 250, 120, rot, '#ffffff'); g.strokeStyle = 'rgba(100,150,220,0.5)'; g.lineWidth = 2; for (let i = 1; i < 4; i++) { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(8, 18 + i * 25); g.lineTo(242, 18 + i * 25); g.stroke(); g.restore(); } lines.forEach((t, i) => hand(t, x + 16, y + 40 + i * 30, 24, '#1a1a1a', rot)); pin(x + 125, y + 10, pc); };
    card(60, 430, -0.03, ['GUARD OUT FRONT', '24/7. GO ROUND BACK'], '#f9a825');
    card(330, 450, 0.04, ['BACK WINDOW OPEN', 'MOST NIGHTS?'], '#f9a825');
    card(600, 440, -0.02, ['WATER HEATER', 'BY THE GARAGE = BOOM'], '#d32f2f');
    card(860, 470, 0.03, ['60 SEC. THEN OUT.', 'I PICK YOU UP'], '#1565c0');
    // the red string between them
    g.strokeStyle = '#c62828'; g.lineWidth = 4; g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 3;
    for (const [a, b] of [[[230, 74], [595, 168]], [[595, 168], [895, 166]], [[895, 166], [1215, 78]], [[1215, 78], [1225, 404]], [[595, 168], [725, 450]], [[185, 440], [230, 74]], [[455, 460], [595, 168]], [[985, 480], [895, 166]]]) { g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 30, b[0], b[1]); g.stroke(); }
    g.shadowBlur = 0;
    hand('MMC', 1180, 560, 64, '#b71c1c', -0.08); hand('Utah + Texas', 1150, 610, 30, '#1a1a1a', -0.08);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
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
