// The raygun (Uncle Dale's easter egg, src/daleegg.js): its glowing bolt and its zap (the gun itself is in weapons.glb:
// assets/src/weapons/thrown.py).
// Bolts and impact glows are additive meshes (never lights: a new light recompiles every material). tickRay(dt) moves
// them; daleegg.js calls it every frame.
import * as THREE from 'three';
import { audio, listenerPos } from './sound.js';

let scene = null;
export function setRayScene(s) { scene = s; }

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
