// The airport's security: the perimeter fence (bounds.js), and what happens to whoever is inside it without business
// there. A warning first, then a star, two on a runway, and the airport police, who are already inside (police.js
// `posts`). Let through: tenants (a hangar or an aircraft waiting there, the crew's cargo hangar), anyone in or just out
// of an aircraft, ticket holders and people on an airport job. Past the checkpoint in the terminal a gun in your hand
// sets the alarm off.
import * as THREE from 'three';
import * as W from '../world.js';
import { STATIC_LAYER, staticChangedIn } from '../shadowcache.js';
import { addBoxes, removeBoxes } from '../city/collide.js';
import { Site } from './site.js';
import { RING, airside, runway } from './bounds.js';
import { allowed } from './ground.js';
import { inside as inTerminal, toT, FLOOR } from './terminal.js';
import { posts } from '../police.js';

const H = 2.5, STEP = 3, CELL = 240, NEAR = 340;
let C = null, wire = null; export const initSecurity = (ctx) => { C = ctx; };
export const pass = { until: 0, job: false }; // a ticket, a job: may be on the field till then (net clock, ms)
export function wireMat() {
  if (wire) return wire;
  const c = document.createElement('canvas'); c.width = 256; c.height = 640; const g = c.getContext('2d'); g.clearRect(0, 0, 256, 640); // (a metre of fence, the top two feet barbed wire)
  g.strokeStyle = 'rgba(176,184,188,0.95)'; g.lineWidth = 2.2; const s = 25.6; g.beginPath(); for (let i = -26; i < 12; i++) { g.moveTo(i * s, 100); g.lineTo(i * s + 540, 640); g.moveTo((i + 26) * s, 100); g.lineTo((i + 26) * s - 540, 640); } g.stroke();
  g.lineWidth = 5; for (const y of [102, 636]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.lineWidth = 2.4; for (const y of [12, 40, 68]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); for (let x = 32; x < 256; x += 64) { g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  wire = new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.5, metalness: 0.4 }); wire.userData.keep = wire.userData.shared = true; wire.name = 'airport-wire'; return wire;
}

// ---------- the fence, in stretches: [x0, z0, x1, z1] of about 24 m, grouped by map square ----------
let cells = null;
function plan() {
  cells = new Map();
  for (let i = 0; i < RING.length; i++) {
    const [x0, z0, k] = RING[i], [x1, z1] = RING[(i + 1) % RING.length]; if (k) continue;
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 24));
    for (let j = 0; j < n; j++) { const a = j / n, b = (j + 1) / n, q = [x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b], mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2, key = Math.floor(mx / CELL) + '_' + Math.floor(mz / CELL); if (!cells.has(key)) cells.set(key, { key, x: (Math.floor(mx / CELL) + 0.5) * CELL, z: (Math.floor(mz / CELL) + 0.5) * CELL, L: [], S: [], g: null }); cells.get(key).L.push(q); }
  }
  // boards by each open taxiway and here and there along the wire
  RING.forEach(([x, z, k], i) => { if (k !== 2) return; const [e, f] = RING[(i + 1) % RING.length], c = cells.get(Math.floor(x / CELL) + '_' + Math.floor(z / CELL)); if (c) for (const [a, b] of [[x, z], [e, f]]) c.S.push([a, b]); });
}
const ready = (c) => { for (const [x, z, a, b] of c.L) if (!W.tiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`) || !W.tiles.has(`${Math.floor(a / 200)}_${Math.floor(b / 200)}`)) return false; return true; };
function build(c) {
  const s = new Site(c.x, c.z), P = [], N = [], U = [], I = [], G = W.groundHeight; let n = 0;
  c.L.forEach(([x0, z0, x1, z1], li) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, k = Math.max(1, Math.round(L / STEP)), ry = Math.atan2(-uz, ux); let top = -1e9, low = 1e9, wet = false;
    for (let i = 0; i <= k; i++) {
      const x = x0 + (x1 - x0) * i / k, z = z0 + (z1 - z0) * i / k, y = G(x, z), t = P.length / 3; if (!W.isLand(x, z)) wet = true; top = Math.max(top, y); low = Math.min(low, y);
      P.push(x - c.x, y - 0.02, z - c.z, x - c.x, y + H, z - c.z); N.push(-uz, 0, ux, -uz, 0, ux); U.push(L * i / k, 0, L * i / k, 1); if (i) I.push(t - 2, t, t + 1, t - 2, t + 1, t - 1);
      if (i < k) s.cyl(x, y + H * 0.42, z, 0.035, H * 0.84 + 0.4, 'steel', 0x9aa3a8, { seg: 5 });
    }
    s.solid((x0 + x1) / 2, (z0 + z1) / 2, L / 2, 0.12, low - 0.5, top - low + H + 0.4, ry);
    if (li % 5 === 2) for (const d of [0, Math.PI]) s.sign((x0 + x1) / 2 + Math.sin(ry + d) * 0.05, G((x0 + x1) / 2, (z0 + z1) / 2) + 1.45, (z0 + z1) / 2 + Math.cos(ry + d) * 0.05, 0.62, ry + d, 'RESTRICTED AREA', { bg: '#f4f1e8', fg: '#b3121a', h: 96, w: 260, sub: 'NO TRESPASSING · AIRFIELD', lit: null });
  });
  for (const [x, z] of c.S) s.board(x, G(x, z), z, 0.9, 0, 'AIRCRAFT MOVEMENT AREA', { bg: '#b3121a', fg: '#fff', h: 110, w: 420, sub: 'AUTHORIZED VEHICLES ONLY' }, 0.7);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, wireMat()); m.position.set(c.x, 0, c.z); m.renderOrder = 2; m.name = 'airport-wire'; c.g = new THREE.Group(); c.g.name = 'airport-fence'; const posts_ = s.mesh(false); posts_.traverse((o) => { if (o.isMesh) o.layers.set(STATIC_LAYER); }); c.g.add(m, posts_); C.scene.add(c.g); addBoxes('ap-fence-' + c.key, s.boxes);
}
function drop(c) { C.scene.remove(c.g); c.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); removeBoxes('ap-fence-' + c.key); c.g = null; }

// ---------- who may be here ----------
let airAt = -1e9, tenant = false, tenT = 0;
const now = () => performance.now();
export function mayPass() {
  const me = C.me(); if (me.veh?.T.plane || me.veh?.T.heli || me.copDuty || pass.job || C.now() < pass.until || now() - airAt < 90000) return true;
  if (now() > tenT) { tenT = now() + 3000; tenant = !!C.tenant(); } return tenant;
}
export const granted = () => mayPass();

// ---------- the police inside the fence ----------
const POSTS = [[6690, 8040], [6480, 8012], [6120, 7985], [5785, 7625], [5560, 7690], [5300, 7440], [5060, 8060], [4560, 8160], [4300, 8420], [5665, 8895], [6130, 8890], [6420, 8560], [7180, 8090], [6800, 8620], [5400, 8800]];

// ---------- every frame ----------
let where = null, inT = 0, outT = 0, step = 0, lastR = -1e9, gunT = 0, turn = 0, keys = null;
const reset = () => { where = null; inT = step = 0; };
export function updateSecurity(dt, cam) {
  if (!cells) { plan(); keys = [...cells.values()]; posts.fn = (x, z) => (airside(x, z) ? POSTS : null); allowed.fn = mayPass; }
  const p = cam.position, c = keys[(turn = (turn + 1) % keys.length)], d = Math.hypot(c.x - p.x, c.z - p.z) - CELL * 0.6;
  if (!c.g && d < NEAR && p.y < 260 && ready(c)) build(c); else if (c.g && d > NEAR + 90) drop(c);
  const me = C.me(), v = me.veh; if (v?.T.plane || v?.T.heli) airAt = now();
  if (me.dead || me.busted || C.room()?.under || C.busyScene?.()) { reset(); return; }
  const at = inTerminal();
  if (at) { // the terminal: open to everyone; past the checkpoint no guns
    const [, b] = toT(me.x, me.z), secure = b > 40; reset();
    if (secure && C.armed()) { gunT += dt; if (gunT > 0.6 && C.stars() < 2 && now() - lastR > 8000) { lastR = now(); C.announce('SECURITY BREACH', 'Weapon past the checkpoint · Airport police are on their way', '#ff5e5b'); C.alarm(me.x, me.z); C.report('airgun'); } } else gunT = 0;
    return;
  }
  gunT = 0; const x = v ? v.x : me.x, z = v ? v.z : me.z, here = airside(x, z) && me.y < 60 && me.y > -20;
  if (!here) { if (where) { outT += dt; if (outT > 12) reset(); } return; }
  outT = 0; if (mayPass()) { reset(); return; }
  const rw = runway(x, z); inT += dt;
  if (!where) { where = 'in'; inT = 0; if (!C.stars()) { C.announce('RESTRICTED AREA', 'Airfield · Turn back now or airport police will be called', '#ffb02e'); C.chime(); } }
  const lvl = rw && inT > 4 ? 2 : inT > 12 ? 1 : 0;
  if (lvl > step || (lvl && C.stars() < lvl && now() - lastR > 15000)) { step = Math.max(step, lvl); lastR = now(); if (C.stars() < lvl) { C.feed(lvl > 1 ? 'Tower: vehicle or person on the runway, police responding' : 'Airport police have been called'); C.report(lvl > 1 ? 'runway' : 'airside'); } }
}
export const warmMats = () => [wireMat()];
export { airside };
