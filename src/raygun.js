// The raygun (Uncle Dale's easter egg, src/daleegg.js): its model, its glowing bolt and its zap. Built here in three.js
// (no GLB): character.js weaponModel('raygun') asks raygunModel() for the source it clones. Original design: a stubby
// brass-and-teal pistol with a ribbed glass coil, three cooling fins and a flared emitter dish.
// Bolts and impact glows are additive meshes (never lights: a new light recompiles every material). tickRay(dt) moves
// them; daleegg.js calls it every frame.
import * as THREE from 'three';
import { audio, listenerPos } from './sound.js';

let scene = null;
export function setRayScene(s) { scene = s; }

let src = null;
// grip at the origin, barrel along +Z (the same frame as the GLB weapons: weaponModel's caller turns it into the hand)
export function raygunModel() {
  if (src) return src;
  const g = new THREE.Group(); g.name = 'w_raygun';
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a043, metalness: 0.85, roughness: 0.32 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x1d6f74, metalness: 0.5, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.3, roughness: 0.7 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x9dff6a, emissive: 0x6cff3a, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.85 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const Z = Math.PI / 2;
  add(new THREE.BoxGeometry(0.032, 0.095, 0.045), dark, 0, -0.035, -0.01, -0.25); // grip
  add(new THREE.TorusGeometry(0.022, 0.005, 6, 12, Math.PI), dark, 0, -0.005, 0.035, 0, Z, Math.PI); // trigger guard
  add(new THREE.CylinderGeometry(0.03, 0.034, 0.09, 12), teal, 0, 0.03, 0.03, Z); // body
  add(new THREE.SphereGeometry(0.034, 12, 8), brass, 0, 0.03, -0.02); // round back end
  const coil = add(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 10), glow, 0, 0.03, 0.1, Z); coil.name = 'coil'; // glass coil chamber
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.022, 0.004, 5, 12), brass, 0, 0.03, 0.072 + i * 0.019); // ribs round it
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Z; add(new THREE.BoxGeometry(0.004, 0.03, 0.05), brass, Math.cos(a) * 0.036, 0.03 + Math.sin(a) * 0.036, 0.02, 0, 0, a); } // fins
  add(new THREE.CylinderGeometry(0.012, 0.016, 0.03, 10), brass, 0, 0.03, 0.15, Z); // neck
  add(new THREE.ConeGeometry(0.03, 0.03, 14, 1, true), brass, 0, 0.03, 0.172, -Z); // flared dish
  add(new THREE.SphereGeometry(0.009, 8, 6), glow, 0, 0.03, 0.17); // emitter bead
  const mz = new THREE.Object3D(); mz.name = 'muzzle'; mz.position.set(0, 0.03, 0.19); g.add(mz);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.25); // (a touch bigger than a pistol: it should read in the hand)
  src = g;
  return src;
}

// ---------- the bolt ----------
const bolts = [];
let boltGeo = null, coreMat = null, haloMat = null, glowGeo = null, trailGeo = null, trailMat = null;
function mats() {
  if (boltGeo) return;
  boltGeo = new THREE.CapsuleGeometry(0.05, 0.9, 3, 8).rotateX(Math.PI / 2);
  glowGeo = new THREE.SphereGeometry(1, 12, 8);
  trailGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  trailMat = new THREE.MeshBasicMaterial({ color: 0x5cff2a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  coreMat = new THREE.MeshBasicMaterial({ color: 0xeaffd8, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
  haloMat = new THREE.MeshBasicMaterial({ color: 0x5cff2a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
}
// a bolt from a to b (both {x, y, z}); color: the halo (the raygun's green, or an alien's violet plasma)
export function bolt(a, b, color = 0x5cff2a, speed = 190) {
  if (!scene) return;
  mats();
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 0.01;
  const g = new THREE.Group();
  const core = new THREE.Mesh(boltGeo, coreMat), halo = new THREE.Mesh(boltGeo, color === 0x5cff2a ? haloMat : haloMat.clone());
  if (halo.material !== haloMat) halo.material.color.setHex(color);
  halo.scale.set(3.2, 3.2, 1.25);
  g.add(core, halo); g.position.set(a.x, a.y, a.z); g.lookAt(b.x, b.y, b.z);
  g.frustumCulled = false; core.frustumCulled = halo.frustumCulled = false;
  scene.add(g);
  // a fading streak behind it, from the muzzle to wherever the bolt has got to
  const trail = new THREE.Mesh(trailGeo, trailMat.clone()); trail.material.color.setHex(color); trail.frustumCulled = false;
  trail.position.set(a.x, a.y, a.z); trail.lookAt(b.x, b.y, b.z); trail.scale.set(1, 1, 0.001); scene.add(trail);
  bolts.push({ g, a, d: { x: dx / len, y: dy / len, z: dz / len }, len, t: 0, speed, color, halo, trail });
  flash(a, color, 0.18, 0.08);
}
// an impact / muzzle glow: an additive sphere that swells and fades
const glows = [];
export function flash(p, color = 0x5cff2a, size = 0.5, life = 0.25) {
  if (!scene) return;
  mats();
  const m = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(p.x, p.y, p.z); m.scale.setScalar(size * 0.4); m.frustumCulled = false;
  scene.add(m); glows.push({ m, t: 0, life, size });
}
export function tickRay(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.t += dt;
    const s = Math.min(b.len, b.t * b.speed);
    b.g.position.set(b.a.x + b.d.x * s, b.a.y + b.d.y * s, b.a.z + b.d.z * s);
    b.trail.scale.set(1, 1, Math.max(0.001, s)); b.trail.material.opacity = 0.5 * Math.max(0, 1 - b.t / (b.len / b.speed + 0.25));
    if (s >= b.len) { b.g.visible = false; b.hitAt ??= (flash(b.g.position, b.color, 0.7, 0.3), b.t); }
    if (b.hitAt !== undefined && b.t - b.hitAt > 0.25) { scene?.remove(b.g); scene?.remove(b.trail); b.trail.material.dispose(); if (b.halo.material !== haloMat) b.halo.material.dispose(); bolts.splice(i, 1); }
  }
  for (let i = glows.length - 1; i >= 0; i--) {
    const q = glows[i]; q.t += dt;
    const k = q.t / q.life;
    if (k >= 1) { scene?.remove(q.m); q.m.material.dispose(); glows.splice(i, 1); continue; }
    q.m.scale.setScalar(q.size * (0.4 + k * 0.9)); q.m.material.opacity = 0.6 * (1 - k);
  }
}
export const rayCount = () => bolts.length + glows.length; // (checks)

// ---------- the zap (synthesised: a falling sawtooth sweep over a hum, a hiss of noise) ----------
export function zap(x, z, alien = false) {
  const A = audio(); if (!A.ac || !A.out) return;
  const ac = A.ac, t = ac.currentTime;
  let vol = alien ? 0.22 : 0.3;
  if (x !== undefined) { const L = listenerPos(), d = Math.hypot(x - L.x, z - L.z); vol *= Math.max(0, 1 - d / 160) ** 1.6; if (vol < 0.004) return; }
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  g.connect(A.out);
  const o1 = ac.createOscillator(); o1.type = 'sawtooth';
  const f0 = alien ? 700 : 2200, f1 = alien ? 120 : 260;
  o1.frequency.setValueAtTime(f0, t); o1.frequency.exponentialRampToValueAtTime(f1, t + 0.26);
  const o2 = ac.createOscillator(); o2.type = 'square'; o2.frequency.setValueAtTime(f0 * 0.5, t); o2.frequency.exponentialRampToValueAtTime(f1 * 0.5, t + 0.26);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = alien ? 1800 : 4200;
  const g2 = ac.createGain(); g2.gain.value = 0.35;
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g);
  // wobble: a quick vibrato makes it sing
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = alien ? 18 : 34; lg.gain.value = alien ? 60 : 140; lfo.connect(lg); lg.connect(o1.frequency);
  if (A.noise) { const n = ac.createBufferSource(); n.buffer = A.noise; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = alien ? 900 : 3000; bp.Q.value = 1.2; const ng = ac.createGain(); ng.gain.setValueAtTime(0.4, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12); n.connect(bp); bp.connect(ng); ng.connect(g); n.start(t, Math.random() * 1); n.stop(t + 0.14); }
  for (const o of [o1, o2, lfo]) { o.start(t); o.stop(t + 0.34); }
}
