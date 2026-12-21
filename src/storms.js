// Severe weather (Phase 10, ACT-27): tornadoes and river floods. Snow days are daynight.js (snow is seasonal now).
// - Tornado: the outdoor warning sirens wail over the whole map, then a funnel touches down and tracks southwest to
//   northeast at about 25 mph for three minutes, throwing loose props, townspeople, parked cars and you about, with
//   debris round its foot. Rare naturally (a storm period in April-August, 6%), or an admin's `tornado`.
// - Flood: the Mississippi rises up to 12.5 ft over the low riverfront (parks, riverside roads, underpasses) for a
//   while: one water plane over the whole map at the flood level, so only ground lower than it is under water. Cars
//   stall in water over 2 ft deep; on foot you wade. Naturally on a few spring days, or an admin's `flood`.
// Both are shared through rooms/WORLD/world (fields tn / fl, admins write: admin.js) or worked out from the real clock
// (the same on every game), so everyone sees the same storm at the same place.
import * as THREE from 'three';
import * as W from './world.js';
import { WATER_Y } from './city/data.js';
import { M as CM } from './city/mats.js';
import { sky } from './daynight.js';
import { audio } from './sound.js';
import { clamp } from './util.js';

const hash = (n) => { const s = Math.sin(n * 91.345 + 47.123) * 43758.5453; return s - Math.floor(s); };
const PERIOD = 360000; // daynight.js weatherAt: a weather period is 6 real minutes
const CT = 6 * 3600000; // Central (standard) time, for the month and the day
export const T_LEAD = 25, T_LIFE = 180, T_SPEED = 11; // s of sirens before touchdown, s on the ground, m/s
export const FLOOD_LVL = 3.8, FLOOD_RAMP = 240; // m over the river at its height (12.5 ft: LeClaire Park and the riverside roads go under, downtown stays dry); s to rise / fall
let scene = null, ctx = null;
export const storm = { tn: null, fl: null, natTn: null, natFl: null, sirens: 0 }; // tn: { t, x, z, h } (server ms), fl: { t, e }
export function initStorms(s, c) { scene = s; ctx = c; }
// from rooms/WORLD/world (admin.js applyWorld)
export function setShared(tn, fl) {
  storm.tn = tn && Number.isFinite(tn.t) && Number.isFinite(tn.x) && Number.isFinite(tn.z) ? { t: tn.t, x: tn.x, z: tn.z, h: Number.isFinite(tn.h) ? tn.h : 0.8 } : null;
  storm.fl = fl && Number.isFinite(fl.t) && Number.isFinite(fl.e) && fl.e > fl.t ? { t: fl.t, e: fl.e } : null;
}

// ---------- natural ones, from the clock ----------
const monthAt = (ms) => new Date(ms - CT).getUTCMonth(); // 0 = January
// a tornado in this weather period? Only out of a storm (daynight's forecast), April to August, 6% of those
function naturalTornado(now, weatherAt) {
  const p = Math.floor(now / PERIOD), m = monthAt(now);
  if (m < 3 || m > 7 || weatherAt(p * PERIOD + 1000) !== 'storm' || hash(p * 7.13) > 0.06) return null;
  const towns = (W.places?.towns || []).slice().sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!towns.length) return null;
  const tw = towns[Math.floor(hash(p * 3.7) * towns.length)], h = 0.6 + hash(p * 1.9) * 0.5; // heading roughly north-east
  const back = T_SPEED * T_LIFE * 0.45;
  return { t: p * PERIOD + 60000, x: tw.x - Math.sin(h) * back + (hash(p) - 0.5) * 600, z: tw.z - Math.cos(h) * back + (hash(p * 2) - 0.5) * 600, h, nat: true };
}
// a flood today? On about one spring day in fourteen (mid-March to June), from 7 am to 9 pm Central
function naturalFlood(now) {
  const day = Math.floor((now - CT) / 86400000), m = monthAt(now), d = new Date(now - CT).getUTCDate();
  if (!(m === 3 || m === 4 || m === 5 || (m === 2 && d >= 15)) || hash(day * 5.31) > 0.07) return null;
  const t = day * 86400000 + CT + 7 * 3600000;
  return { t, e: t + 14 * 3600000, nat: true };
}
export function activeTornado(now) {
  const a = storm.tn && now < storm.tn.t + (T_LEAD + T_LIFE + 30) * 1000 ? storm.tn : storm.natTn;
  return a && now >= a.t && now < a.t + (T_LEAD + T_LIFE + 30) * 1000 ? a : null;
}
export function tornadoAt(tn, now) {
  const s = (now - tn.t) / 1000 - T_LEAD; // seconds on the ground (minus: still coming)
  const d = Math.max(0, s) * T_SPEED, wob = Math.sin(s * 0.11) * 40 + Math.sin(s * 0.37) * 9;
  const fx = Math.sin(tn.h), fz = Math.cos(tn.h);
  return { x: tn.x + fx * d + fz * wob, z: tn.z + fz * d - fx * wob, s, down: s >= 0 && s < T_LIFE, k: s < 0 ? 0 : s < 8 ? s / 8 : s > T_LIFE - 10 ? Math.max(0, (T_LIFE - s) / 10) : 1 };
}
export function floodLevel(now) {
  const f = storm.fl || storm.natFl;
  if (!f || now < f.t || now > f.e) return 0;
  const a = (now - f.t) / 1000, b = (f.e - now) / 1000, k = Math.min(1, a / FLOOD_RAMP, b / FLOOD_RAMP);
  return FLOOD_LVL * k * k * (3 - 2 * k);
}
let floodY = WATER_Y; // the water line now (main.js asks floodDepth)
export const floodDepth = (x, z, y) => (floodY <= WATER_Y + 0.02 ? 0 : Math.max(0, floodY - (y ?? W.groundHeight(x, z))));
export const floodTop = () => floodY;
// on foot in flood water: wading (half speed at waist deep)
export const wadeMul = (x, z, y) => { const d = floodDepth(x, z, y); return d < 0.25 ? 1 : Math.max(0.45, 1 - d * 0.5); };

// ---------- the funnel ----------
let funnel = null, fMat = null, dMat = null, debris = null, dPos = null, floodMesh = null;
const DN = 420;
export function warmMats() {
  if (!fMat) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(70,72,76,0.95)'); gr.addColorStop(0.6, 'rgba(92,90,86,0.75)'); gr.addColorStop(1, 'rgba(120,108,92,0.55)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${40 + Math.random() * 60},${40 + Math.random() * 55},${40 + Math.random() * 50},${0.15 + Math.random() * 0.25})`; g.fillRect(Math.random() * 64, Math.random() * 128, 2 + Math.random() * 10, 1 + Math.random() * 3); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
    fMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
    dMat = new THREE.PointsMaterial({ color: 0x4a4036, size: 0.9, transparent: true, opacity: 0.85, depthWrite: false });
  }
  return [fMat, dMat];
}
function buildFunnel() {
  warmMats();
  funnel = new THREE.Group(); funnel.name = 'tornado';
  // stacked open cones, narrow at the ground and opening into the wall cloud; each layer turns at its own rate
  const H = [[0, 4, 9, 30], [28, 9, 16, 50], [76, 16, 30, 70], [144, 30, 70, 90], [232, 70, 170, 60]];
  for (const [y, r0, r1, h] of H) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 28, 4, true), fMat);
    m.position.y = y + h / 2; m.frustumCulled = false; m.renderOrder = 2;
    funnel.add(m);
  }
  dPos = new Float32Array(DN * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  debris = new THREE.Points(g, dMat); debris.frustumCulled = false;
  debris.userData.seed = Array.from({ length: DN }, () => [Math.random() * Math.PI * 2, 6 + Math.random() * 40, Math.random() * 45, 0.6 + Math.random() * 1.6]);
  funnel.add(debris);
  scene.add(funnel);
}
function dropFunnel() { if (!funnel) return; scene.remove(funnel); funnel.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); funnel = null; }

// ---------- the sirens: a slow wail (rising and falling over ~10 s), from everywhere at once ----------
let siren = null;
function sirenOn(level) {
  const A = audio(); if (!A.ac || !A.out) return;
  const ac = A.ac;
  if (!siren) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o1.type = 'sawtooth'; o2.type = 'sine'; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(A.out);
    o1.start(); o2.start();
    siren = { o1, o2, f, g, t: 0 };
  }
  siren.t += 1 / 60;
  const ph = (ac.currentTime % 10) / 10, wail = ph < 0.45 ? ph / 0.45 : ph < 0.6 ? 1 : 1 - (ph - 0.6) / 0.4; // up, hold, down
  const fq = 330 + 430 * wail;
  siren.o1.frequency.setTargetAtTime(fq, ac.currentTime, 0.05); siren.o2.frequency.setTargetAtTime(fq * 2, ac.currentTime, 0.05);
  siren.g.gain.setTargetAtTime(level * (0.25 + 0.75 * wail) * 0.05, ac.currentTime, 0.2);
}
function sirenOff() {
  if (!siren) return;
  const A = audio(), s = siren; siren = null;
  s.g.gain.setTargetAtTime(0, A.ac.currentTime, 0.4);
  setTimeout(() => { try { s.o1.stop(); s.o2.stop(); s.g.disconnect(); } catch (e) { /* gone */ } }, 2500);
}

// ---------- each frame ----------
// c: { now(), weatherAt, me: { x, y, z, veh }, vehicles, walkers, knockWalker(w, vel), knockMe(vel), hurtMe(n), blast(x, y, z, r), indoors }
let blastT = 0, hurtT = 0;
export function updateStorms(dt, c) {
  const now = c.now();
  storm.natTn = naturalTornado(now, c.weatherAt);
  storm.natFl = naturalFlood(now);
  // ----- the flood -----
  const lvl = floodLevel(now);
  floodY = WATER_Y + lvl;
  if (lvl > 0.02) {
    if (!floodMesh) {
      floodMesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), CM.water);
      floodMesh.receiveShadow = true; floodMesh.frustumCulled = false; floodMesh.name = 'flood';
      scene.add(floodMesh);
    }
    const p = c.me; floodMesh.position.set(Math.round(p.x / 50) * 50, floodY - 0.05, Math.round(p.z / 50) * 50);
    floodMesh.visible = !sky.indoors;
  } else if (floodMesh) { scene.remove(floodMesh); floodMesh.geometry.dispose(); floodMesh = null; }
  // a car in water over 2 ft deep stalls: it drags to a stop and won't pull (boats, aircraft and the tank don't mind)
  const v = c.me.veh;
  if (v && !v.T.boat && !v.T.plane && !v.T.heli && !v.T.tank && !(v.air > 0)) {
    const d = floodDepth(v.x, v.z, v.y);
    if (d > 0.6) { const k = Math.exp(-2.2 * dt); v.vx *= k; v.vz *= k; v.speed *= k; if (!v.drowned) { v.drowned = true; c.note?.('Engine flooded'); } }
    else if (d < 0.3) v.drowned = false;
  }
  // ----- the tornado -----
  const tn = activeTornado(now);
  sky.tornado = tn ? 1 : 0;
  if (!tn) { dropFunnel(); if (siren) sirenOff(); storm.sirens = 0; return; }
  const P = tornadoAt(tn, now), me = c.me, dMe = Math.hypot(P.x - me.x, P.z - me.z);
  storm.sirens = P.s < T_LIFE + 20 ? 1 : 0;
  if (storm.sirens) sirenOn(sky.indoors ? 0.25 : 1); else sirenOff();
  if (!P.down || P.k <= 0) { dropFunnel(); return; }
  if (!funnel) buildFunnel();
  const gy = W.groundHeight(P.x, P.z);
  funnel.position.set(P.x, gy - 2, P.z);
  funnel.scale.set(0.5 + 0.5 * P.k, P.k, 0.5 + 0.5 * P.k);
  const t = now / 1000;
  funnel.children.forEach((m, i) => { if (m.isMesh) { m.rotation.y = t * (1.6 - i * 0.22); m.position.x = Math.sin(t * 0.7 + i) * i * 2.5; m.position.z = Math.cos(t * 0.5 + i) * i * 2.5; } });
  // debris round its foot, spiralling up
  const sd = debris.userData.seed;
  for (let i = 0; i < DN; i++) {
    const q = sd[i], a = q[0] + t * q[3] * 2, r = q[1] * (0.6 + 0.4 * Math.sin(t * 0.3 + i)), y = (q[2] + t * 6 * q[3]) % 45;
    dPos[i * 3] = Math.cos(a) * r; dPos[i * 3 + 1] = y; dPos[i * 3 + 2] = Math.sin(a) * r;
  }
  debris.geometry.attributes.position.needsUpdate = true;
  // ----- what it does: within 70 m things get thrown round and up -----
  const R = 70 * P.k;
  const pull = (x, z, k) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1, f = clamp(1 - d / R, 0, 1) * k; return { x: (-dz / d * 1.0 - dx / d * 0.45) * f, z: (dx / d * 1.0 - dz / d * 0.45) * f, f }; };
  // loose props (benches, bins, signs, hydrants...) in its path
  if ((blastT -= dt) <= 0) { blastT = 0.35; c.blast(P.x, gy + 1, P.z, 16 * P.k); }
  // townspeople
  for (const w of c.walkers) {
    if (w.dead || w.ch?.rag || w.mode === 'net' || Math.abs(w.x - P.x) > R || Math.abs(w.z - P.z) > R) continue;
    const q = pull(w.x, w.z, 1); if (q.f > 0.35 && Math.random() < dt * 3) c.knockWalker(w, { x: q.x * 14, y: 4 + q.f * 9, z: q.z * 14 });
  }
  // cars: parked ones shoved along and turned (no physics for them), driven ones pushed sideways and spun
  for (const v of c.vehicles) {
    if (v.exploded || v.T.plane || v.T.heli || v.T.boat || v.T.tank || Math.abs(v.x - P.x) > R || Math.abs(v.z - P.z) > R) continue;
    const q = pull(v.x, v.z, (3.2 / Math.max(1, v.T.mass || 1.5)));
    if (q.f <= 0.05) continue;
    if (v.mode === 'parked' || (!v.driver && !v.localSim)) { v.x += q.x * dt * 6; v.z += q.z * dt * 6; v.h += q.f * dt * 1.5; v.y = W.groundHeight(v.x, v.z); }
    else if (v === me.veh) { v.vx += q.x * dt * 20; v.vz += q.z * dt * 20; if (q.f > 0.5 && !(v.spinT > 0)) { v.spinT = 0.8; v.w = (v.w || 0) + 1.5 * Math.sign(Math.random() - 0.5); } }
  }
  // you, on foot: picked up and thrown, and hurt by the debris
  if (!me.veh && !sky.indoors && dMe < R) {
    const q = pull(me.x, me.z, 1);
    if (q.f > 0.3 && Math.random() < dt * 2) c.knockMe({ x: q.x * 16, y: 5 + q.f * 10, z: q.z * 16 });
    if ((hurtT -= dt) <= 0 && q.f > 0.2) { hurtT = 0.8; c.hurtMe(4 + q.f * 10); }
  }
}
export const tornadoNow = () => { const now = ctx?.now?.() ?? Date.now(), tn = activeTornado(now); return tn ? { ...tornadoAt(tn, now), nat: !!tn.nat } : null; };
