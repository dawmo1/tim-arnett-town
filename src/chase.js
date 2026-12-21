// Police chase extras that every game works out for itself (Phase 10, ACT-25, 2026-12-21). The host runs the units
// (police.js); this is the part seen from the suspect's own seat and screen:
// - pitCheck: a cruiser sitting alongside your rear quarter spins your car out (COPS.pit, the chance per contact).
//   It runs on the suspect's game against the cop snapshot, so a remote suspect is PIT'd just the same, with no
//   new network message (the cruiser's line-up is the host's, police.js).
// - searchArea: the circle the searching units are combing (COPS.sweep, growing as the search runs on), drawn on the
//   minimap and the pause map like GTA's flashing circle (ui.setSearchArea).
// - the police helicopter's searchlight at night (COPS.spot): a see-through cone and a lit circle on the ground. A
//   fake light (additive meshes, like the gun flashlight), never a real one: a new light recompiles every lit shader.
import * as THREE from 'three';
import * as W from './world.js';
import { cops, COPS, isDown } from './police.js';
import { sky } from './daynight.js';
import { angDiff, clamp } from './util.js';

let scene = null;
export function initChase(s) { scene = s; }

// ---------- PIT ----------
const pit = { t: 0, cd: 0, last: 0 };
// v: the car you drive, stars: your wanted level, uid: you. Returns true on the frame it spins you out.
export function pitCheck(v, dt, stars, uid) {
  pit.cd -= dt;
  const T = v && v.T;
  if (!v || stars <= 0 || !(COPS.pit[stars] > 0) || T.bike || T.boat || T.heli || T.plane || T.tank || v.air > 0 || pit.cd > 0) { pit.t = 0; return false; }
  const sp = Math.hypot(v.vx || 0, v.vz || 0);
  if (sp < 9) { pit.t = 0; return false; }
  const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = -Math.cos(v.h), rz = Math.sin(v.h);
  let hit = null;
  for (const u of cops.values()) {
    if (u.kind !== 0 || isDown(u) || u.parked || u.target !== uid) continue;
    const c = u.v, dx = c.x - v.x, dz = c.z - v.z;
    if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
    const al = dx * fx + dz * fz, ac = dx * rx + dz * rz, L = T.len, Wd = T.wid;
    // its nose up by our back wheels, beside us (not behind, not level with our doors), going our way
    if (al > -L * 0.15 || al < -(L * 0.5 + c.T.len * 0.6)) continue;
    if (Math.abs(ac) < Wd * 0.4 || Math.abs(ac) > Wd * 0.5 + c.T.wid * 0.5 + 0.8) continue;
    if (Math.abs(angDiff(c.h, v.h)) > 0.65) continue;
    hit = ac; break;
  }
  if (hit === null) { pit.t = Math.max(0, pit.t - dt * 2); return false; }
  pit.t += dt;
  if (pit.t < 0.3) return false; // (held there a moment: a brush past isn't a PIT)
  pit.t = 0;
  if (Math.random() > COPS.pit[stars]) { pit.cd = 2.5; return false; } // (shrugged it off: they line up again)
  const side = Math.sign(hit); // + = the cruiser is on our right: the tail goes left, the nose swings right
  v.spinT = 1.1 + Math.random() * 0.4;
  v.w = (v.w || 0) - side * clamp(2 + sp * 0.06, 2, 3.6);
  v.vx -= rx * side * 1.6; v.vz -= rz * side * 1.6;
  pit.cd = 8; pit.last = performance.now();
  return true;
}

// ---------- the search area ----------
const SA = { key: '', dx: 0, dz: 0, sp: 0, t0: 0 };
// w: wanted.js's state, me: { vx, vz } (which way you were going when they lost you: the circle drifts that way, as
// the host's units do, police.js lostAt). Returns { x, z, r, k } (k: how far the search has run, 0-1) or null.
export function searchArea(w, me) {
  if (!w || !(w.stars > 0) || !w.search || w.hold) { SA.key = ''; return null; }
  const key = Math.round(w.lk.x) + ',' + Math.round(w.lk.z);
  if (key !== SA.key) {
    SA.key = key; SA.t0 = performance.now();
    const sp = Math.hypot(me.vx || 0, me.vz || 0);
    SA.dx = sp > 2 ? me.vx / sp : 0; SA.dz = sp > 2 ? me.vz / sp : 0; SA.sp = Math.min(sp, 30);
  }
  const lose = COPS.lose[w.stars] || 10, k = clamp((w.searchT || 0) / lose, 0, 1);
  const R = 10 + (COPS.sweep[w.stars] || 40) * (0.25 + 0.75 * k), el = (performance.now() - SA.t0) / 1000, drift = Math.min(R * 0.6, SA.sp * el * 0.35);
  return { x: w.lk.x + SA.dx * drift, z: w.lk.z + SA.dz * drift, r: R * 1.15, k };
}

// ---------- the helicopter's searchlight ----------
let coneMat = null, discMat = null, coneGeo = null, discGeo = null;
function mats() {
  if (coneMat) return;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#8a8a8a'); gr.addColorStop(1, '#2a2a2a');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace;
  coneMat = new THREE.MeshBasicMaterial({ map: ct, color: 0xf2f5ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const d = document.createElement('canvas'); d.width = d.height = 64;
  const h = d.getContext('2d'), rg = h.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, '#fff'); rg.addColorStop(0.55, '#cfcfcf'); rg.addColorStop(0.85, '#3a3a3a'); rg.addColorStop(1, '#000');
  h.fillStyle = rg; h.fillRect(0, 0, 64, 64);
  const dt = new THREE.CanvasTexture(d); dt.colorSpace = THREE.SRGBColorSpace;
  discMat = new THREE.MeshBasicMaterial({ map: dt, color: 0xeef3ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  // the cone: narrow at the helicopter (z 0), 1 m radius at the far end (z 1); scaled to the beam each frame
  coneGeo = new THREE.CylinderGeometry(0.07, 1, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  discGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
}
export function warmMats() { mats(); return [coneMat, discMat]; }
const beams = new Map(); // helicopter id -> { cone, disc, x, z, on }
function beamFor(id) {
  let b = beams.get(id);
  if (b) return b;
  mats();
  const cone = new THREE.Mesh(coneGeo, coneMat), disc = new THREE.Mesh(discGeo, discMat);
  cone.frustumCulled = disc.frustumCulled = false; cone.renderOrder = disc.renderOrder = 3;
  cone.visible = disc.visible = false;
  scene.add(cone, disc);
  b = { cone, disc, x: NaN, z: NaN };
  beams.set(id, b);
  return b;
}
// suspects: police.js's player list ({ uid, x, y, z, stars, search, lkx, lkz }); t: seconds
export function updateSpotlights(dt, t, suspects) {
  if (!scene) return;
  const dark = sky.night > 0.35 && !sky.indoors;
  for (const [id, b] of beams) if (!cops.has(id)) { scene.remove(b.cone, b.disc); beams.delete(id); }
  for (const u of cops.values()) {
    if (u.kind !== 3) continue;
    const s = dark && !u.dead && u.target && suspects.find((q) => q.uid === u.target);
    const b = (s || beams.has(u.id)) ? beamFor(u.id) : null;
    if (!b) continue;
    if (!s || !COPS.spot[s.stars] || !Number.isFinite(u.y)) { b.cone.visible = b.disc.visible = false; b.x = NaN; continue; }
    // on the suspect (a little lag and wobble), or combing the search area round where they were last seen
    let tx, tz;
    const ph = (parseInt(String(u.id).replace(/\D/g, ''), 10) || 0) % 100;
    if (s.search) { const R = 25 + (COPS.sweep[s.stars] || 80) * 0.5; tx = s.lkx + Math.cos(t * 0.45 + ph) * R * Math.sin(t * 0.21 + ph); tz = s.lkz + Math.sin(t * 0.38 + ph) * R * Math.cos(t * 0.17); }
    else { tx = s.x + Math.sin(t * 1.3 + ph) * 1.5; tz = s.z + Math.cos(t * 1.1 + ph) * 1.5; }
    if (!Number.isFinite(b.x)) { b.x = tx; b.z = tz; }
    const k = Math.min(1, dt * (s.search ? 1.2 : 3));
    b.x += (tx - b.x) * k; b.z += (tz - b.z) * k;
    const gy = W.groundHeight(b.x, b.z, (s.y || 0) + 2), hx = u.x, hy = u.y - 1.3, hz = u.z;
    const len = Math.hypot(b.x - hx, gy - hy, b.z - hz);
    if (len < 4 || len > 260) { b.cone.visible = b.disc.visible = false; continue; }
    const R = clamp(len * 0.09, 3.5, 9);
    b.cone.position.set(hx, hy, hz); b.cone.lookAt(b.x, gy, b.z); b.cone.scale.set(R, R, len);
    b.disc.position.set(b.x, gy + 0.3, b.z); b.disc.scale.setScalar(R * 1.15);
    b.cone.visible = b.disc.visible = true;
  }
}
export function clearChase() { for (const b of beams.values()) scene?.remove(b.cone, b.disc); beams.clear(); }
