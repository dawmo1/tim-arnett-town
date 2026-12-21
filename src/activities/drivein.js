// The drive-in. The Quad Cities have no drive-in left (the old ones closed decades ago), so this one, the Starlite
// Drive-In, stands on open ground off Veterans Memorial Parkway on Davenport's north edge, east of Eastern Ave: a gravel
// lot of speaker posts facing a big screen, a concession stand / projection booth in the middle. The screen plays an
// original looping "movie" drawn on a canvas (a title card, a comet over a cornfield, a tractor's night ride, the
// intermission card): nothing from a real film. Parked facing the screen, E tunes the radio to the movie's sound
// (radio.js setDriveIn: a synth score); leaving the lot gives the stations back.
import * as THREE from 'three';
import * as W from '../world.js';
import { setDriveIn } from '../radio.js';
import { zone, box, cyl, sign, groundPatch, ring, solid, canvasTex, mat } from './kit.js';

export const LOT = { x: 2455, z: -7495, hw: 52, hd: 62, n: 'Starlite Drive-In' }; // the lot's middle, half sizes (x, z)
const SCREEN = { x: 2455, z: -7568, w: 30, h: 13, base: 6 }; // the screen at the lot's north end, facing south
let C = null, tex = null, cv = null, g2 = null, screenMesh = null, tuned = false, drawT = 0, film = 0;
export function init(ctx) {
  C = ctx;
  zone({ id: 'drivein', x: LOT.x, z: LOT.z, build, keep: () => [screenMesh] });
}
const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const warmMats = () => [screenMat];

function build(g) {
  const boxes = [], y = W.groundHeight(LOT.x, LOT.z);
  groundPatch(g, [[LOT.x - LOT.hw, LOT.z - LOT.hd + 12], [LOT.x + LOT.hw, LOT.z - LOT.hd + 12], [LOT.x + LOT.hw, LOT.z + LOT.hd], [LOT.x - LOT.hw, LOT.z + LOT.hd]], 0x8a8579, 0.05, 4); // gravel
  groundPatch(g, [[LOT.x - 4, LOT.z + LOT.hd], [LOT.x + 4, LOT.z + LOT.hd], [LOT.x + 4, LOT.z + LOT.hd + 66], [LOT.x - 4, LOT.z + LOT.hd + 66]], 0x8a8579, 0.05, 3); // the drive in from the parkway
  // the screen: a white face on a steel frame
  const sy = W.groundHeight(SCREEN.x, SCREEN.z);
  cv = document.createElement('canvas'); cv.width = 512; cv.height = 224; g2 = cv.getContext('2d');
  tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  screenMat.map = tex; screenMat.needsUpdate = true;
  screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), screenMat);
  screenMesh.position.set(SCREEN.x, sy + SCREEN.base + SCREEN.h / 2, SCREEN.z + 0.3); g.add(screenMesh);
  box(g, SCREEN.w + 1.2, SCREEN.h + 1.2, 0.5, SCREEN.x, sy + SCREEN.base - 0.6, SCREEN.z, 0x2b2b2b);
  for (let i = -3; i <= 3; i++) box(g, 0.5, SCREEN.base + SCREEN.h, 0.5, SCREEN.x + i * 5, sy - 0.5, SCREEN.z - 1.4, 0x5a5f66);
  boxes.push(solid(SCREEN.x, SCREEN.z - 0.7, SCREEN.w / 2 + 0.6, 1.2, sy - 1, SCREEN.base + SCREEN.h + 2));
  sign(g, ['STARLITE', 'DRIVE-IN · NIGHTLY'], 9, 3, SCREEN.x, sy + SCREEN.base - 2.4, SCREEN.z + 0.31, 0, { bg: '#0d1b3d', fg: '#ffd23f', sub: '#ff6fb5' });
  // rows of speaker posts (cars park between them, facing the screen)
  for (let r = 0; r < 5; r++) {
    const z = LOT.z - LOT.hd + 32 + r * 18;
    for (let x = LOT.x - LOT.hw + 6; x <= LOT.x + LOT.hw - 6; x += 7) {
      const gy = W.groundHeight(x, z); cyl(g, 0.06, 1.1, x, gy, z, 0x5a5f66, 6); box(g, 0.25, 0.3, 0.12, x, gy + 1.05, z, 0x9e9e98);
    }
  }
  // the concession stand / projection booth
  const bz = LOT.z + 22, by = W.groundHeight(LOT.x, bz);
  box(g, 12, 3.4, 7, LOT.x, by - 0.4, bz, 0xf2e6c8); box(g, 12.6, 0.4, 7.6, LOT.x, by + 3, bz, 0xc62828);
  box(g, 1.2, 0.8, 0.2, LOT.x, by + 2.2, bz - 3.55, 0x101010);
  sign(g, ['SNACKS'], 4, 1, LOT.x, by + 4.0, bz - 3.85, Math.PI, { bg: '#c62828', fg: '#ffffff' });
  boxes.push(solid(LOT.x, bz, 6, 3.5, by - 1, 4.5));
  // the marquee by the parkway
  const mx = LOT.x + 9, mz = LOT.z + LOT.hd + 56, my = W.groundHeight(mx, mz);
  cyl(g, 0.25, 6, mx, my, mz, 0x2b2b2b, 8);
  sign(g, ['STARLITE DRIVE-IN', 'NOW SHOWING: THE CORNFIELD COMET'], 7, 2.2, mx, my + 6.6, mz, Math.PI, { bg: '#0d1b3d', fg: '#ffd23f', sub: '#ffffff' });
  sign(g, ['STARLITE DRIVE-IN', 'NOW SHOWING: THE CORNFIELD COMET'], 7, 2.2, mx, my + 6.6, mz + 0.02, 0, { bg: '#0d1b3d', fg: '#ffd23f', sub: '#ffffff' });
  ring(g, LOT.x, LOT.z + LOT.hd - 4, 0x6fb5ff, 1.6);
  void y;
  return boxes;
}

// ---------- the movie: an original loop drawn on the canvas (about 60 s) ----------
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 97) % 512, (i * 53) % 120, 0.4 + ((i * 31) % 10) / 14]);
function drawFilm(t) {
  const c = g2, w = 512, h = 224, T = t % 60;
  c.save();
  if (T < 6) { // the title card
    c.fillStyle = '#05060c'; c.fillRect(0, 0, w, h);
    c.fillStyle = `rgba(255, 210, 63, ${Math.min(1, T / 1.5) * Math.min(1, (6 - T) / 1)})`; c.textAlign = 'center';
    c.font = '900 46px "Barlow Condensed", Impact, sans-serif'; c.fillText('THE CORNFIELD COMET', w / 2, 100);
    c.font = '600 18px "Barlow Condensed", sans-serif'; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText('A STARLITE PICTURE · IN GLORIOUS RIVERCOLOR', w / 2, 140);
  } else if (T < 52) {
    const k = T - 6;
    const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#060a24'); sky.addColorStop(1, k < 24 ? '#2a1e4a' : '#3a1630'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (const [x, y, s] of STARS) { c.fillStyle = `rgba(255,255,255,${s * (0.6 + 0.4 * Math.sin(t * 3 + x))})`; c.fillRect(x, y, 1.5, 1.5); }
    c.fillStyle = '#f4f0d8'; c.beginPath(); c.arc(420, 40, 14, 0, 6.3); c.fill(); // the moon
    // the comet: a streak with a tail, across the sky and down behind the barn
    const cx = -60 + k * 14, cy = 30 + k * 2.6;
    if (cx < w + 80) { const tail = c.createLinearGradient(cx - 90, cy - 18, cx, cy); tail.addColorStop(0, 'rgba(120,220,255,0)'); tail.addColorStop(1, 'rgba(200,250,255,0.95)'); c.strokeStyle = tail; c.lineWidth = 5; c.beginPath(); c.moveTo(cx - 90, cy - 18); c.lineTo(cx, cy); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 4, 0, 6.3); c.fill(); }
    // the cornfield: rows of stalks swaying
    c.fillStyle = '#0c1a0c'; c.fillRect(0, 160, w, 64);
    for (let i = 0; i < 64; i++) { const x = i * 8 + 4, sw = Math.sin(t * 1.6 + i * 0.7) * 3; c.strokeStyle = '#1d3b17'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 224); c.quadraticCurveTo(x + sw * 0.5, 190, x + sw, 150 + (i % 3) * 6); c.stroke(); }
    // the barn and the farmhouse window
    c.fillStyle = '#150b0b'; c.beginPath(); c.moveTo(330, 160); c.lineTo(330, 118); c.lineTo(362, 96); c.lineTo(394, 118); c.lineTo(394, 160); c.fill();
    c.fillStyle = '#100808'; c.fillRect(80, 128, 56, 34); c.beginPath(); c.moveTo(74, 130); c.lineTo(108, 106); c.lineTo(142, 130); c.fill();
    c.fillStyle = '#ffcf6b'; c.fillRect(98, 138, 10, 9);
    // the tractor's night ride along the field road, headlights on
    const tx = ((k * 18) % (w + 160)) - 80;
    c.fillStyle = 'rgba(255, 240, 180, 0.18)'; c.beginPath(); c.moveTo(tx + 34, 176); c.lineTo(tx + 140, 160); c.lineTo(tx + 140, 196); c.fill();
    c.fillStyle = '#1a1a1a'; c.fillRect(tx, 168, 34, 12); c.fillRect(tx + 6, 156, 14, 14);
    c.beginPath(); c.arc(tx + 8, 184, 8, 0, 6.3); c.arc(tx + 28, 186, 5, 0, 6.3); c.fill();
    c.fillStyle = '#ffe9a8'; c.fillRect(tx + 33, 170, 3, 3);
    if (k > 30 && k < 40) { c.fillStyle = `rgba(255,255,255,${Math.min(1, (k - 30) / 2) * Math.min(1, (40 - k) / 2)})`; c.textAlign = 'center'; c.font = 'italic 600 16px "Barlow Condensed", sans-serif'; c.fillText('"Some nights the sky comes down to see the corn."', w / 2, 212); }
  } else { // intermission
    c.fillStyle = '#2b0d3d'; c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.fillStyle = '#ffd23f'; c.font = '900 40px "Barlow Condensed", Impact, sans-serif'; c.fillText('INTERMISSION', w / 2, 70);
    const b = Math.sin(t * 6) * 6; // a dancing popcorn box
    c.fillStyle = '#c62828'; c.fillRect(w / 2 - 22, 100 + b, 44, 60); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) c.fillRect(w / 2 - 20 + i * 11, 100 + b, 5, 60);
    c.fillStyle = '#fff6d6'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w / 2 - 18 + (i % 5) * 9, 96 + b - Math.floor(i / 5) * 8, 6, 0, 6.3); c.fill(); }
    c.fillStyle = '#ffffff'; c.font = '600 18px "Barlow Condensed", sans-serif'; c.fillText('VISIT THE SNACK BAR · THE FEATURE RESUMES SHORTLY', w / 2, 198);
  }
  // film grain and a flicker, it's an old projector
  c.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.03})`; c.fillRect(0, 0, w, h);
  c.restore();
}

// ---------- each frame ----------
const inLot = (x, z) => Math.abs(x - LOT.x) < LOT.hw && z > LOT.z - LOT.hd && z < LOT.z + LOT.hd;
function facing(v) { const want = Math.atan2(SCREEN.x - v.x, SCREEN.z - v.z); let d = Math.abs(((v.h - want + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI); return d < 0.6; }
export function tick(dt, me) {
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z, d = Math.hypot(px - SCREEN.x, pz - SCREEN.z);
  if (screenMesh && screenMesh.parent && d < 420) {
    film += dt;
    if ((drawT -= dt) <= 0) { drawT = 1 / 12; drawFilm(film); tex.needsUpdate = true; }
  }
  if (tuned && (!me.veh || !inLot(me.veh.x, me.veh.z) || me.dead)) { tuned = false; setDriveIn(false); }
}
export function near(me) {
  const v = me.veh;
  if (!v || tuned || !inLot(v.x, v.z) || !facing(v)) return null;
  return { kind: 'drivein', hint: 'Press <kbd>E</kbd> to tune in to the movie', use: () => { tuned = true; setDriveIn(true); C.flash('📻 Drive-in 88.7 · The Cornfield Comet'); } };
}
export function blips() { return [{ x: LOT.x, z: LOT.z, type: 'drivein', name: LOT.n }]; }
