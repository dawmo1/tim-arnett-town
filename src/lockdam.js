// Lock and Dam 15 (Phase 10, ACT-26): the main lock chamber works. Stop a boat in the chamber for a couple of seconds
// and the lock cycles: the horn, both mitre gates swing shut, the chamber fills (4.9 m, the lift at Lock 15) and the
// boat rides up with it, the gate it's facing swings open, and the chamber levels back down with the river as it
// leaves (the game's river is one flat level, so the upper pool can't be higher than the lower one: the drop-back is
// the stand-in). Each game runs its own lock for its own boat (nothing is sent).
// The chamber is the landmark lock15 (landmarks.js, assets/src/landmarks.py lock15()): 183 x 33.6 m, its axis from
// p0 (1060.1, 655.4) to p1 (1206.8, 511.7). The GLB's own gates are static, so hideGates() collapses their triangles
// (the gate colour) when the model loads and the gates here are drawn instead.
import * as THREE from 'three';
import { WATER_Y } from './city/data.js';
import { M as CM } from './city/mats.js';

const AX = 1133.45, AZ = 583.55; // the chamber's middle (the model's anchor)
const UX = 0.714, UZ = -0.700; // along the chamber (s), towards p1, upstream
const NX = -0.700, NZ = -0.714; // across it (t), towards the middle wall
const HL = 91.5, HW = 16.8, LIFT = 4.9; // half length, half width, the lift
const toST = (x, z) => { const dx = x - AX, dz = z - AZ; return { s: dx * UX + dz * UZ, t: dx * NX + dz * NZ }; };
const fromST = (s, t) => ({ x: AX + UX * s + NX * t, z: AZ + UZ * s + NZ * t });
const HEAD = Math.atan2(UX, UZ); // a heading (sin, cos) along +s

// the gate colour in the GLB (lin('#4a5a64')), linear
const GC = [0.0685, 0.1022, 0.1274];
export function hideGates(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, c = g.getAttribute('color') || g.getAttribute('color_1') || g.getAttribute('_color_1'), p = g.getAttribute('position');
    if (!c || !p) return;
    const near = (i) => Math.abs(c.getX(i) - GC[0]) < 0.012 && Math.abs(c.getY(i) - GC[1]) < 0.012 && Math.abs(c.getZ(i) - GC[2]) < 0.012;
    const idx = g.index;
    let n = 0;
    if (idx) {
      const a = idx.array;
      for (let k = 0; k < a.length; k += 3) if (near(a[k]) && near(a[k + 1]) && near(a[k + 2])) { a[k + 1] = a[k]; a[k + 2] = a[k]; n++; }
      if (n) idx.needsUpdate = true;
    } else {
      for (let k = 0; k < p.count; k += 3) if (near(k) && near(k + 1) && near(k + 2)) { for (const j of [k + 1, k + 2]) p.setXYZ(j, p.getX(k), p.getY(k), p.getZ(k)); n++; }
      if (n) p.needsUpdate = true;
    }
  });
}

let scene = null, group = null, gateMat = null, waterMesh = null;
const leaves = []; // { pivot, end (-1 | 1), side (-1 | 1) }
export const lock = { st: 'idle', t: 0, lvl: 0, open: [1, 1], exit: 1, sit: 0, cool: 0 }; // open: each end's gates 0 shut .. 1 open (end -1, end +1)
export function initLock(s) { scene = s; }
export function warmMats() { if (!gateMat) gateMat = new THREE.MeshStandardMaterial({ color: 0x4a5a64, roughness: 0.7, metalness: 0.4 }); return [gateMat]; }
const BOX = new THREE.BoxGeometry(1, 1, 1);
function build() {
  warmMats();
  group = new THREE.Group(); group.name = 'lock15-gates';
  const box = (parent, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(BOX, gateMat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  // main chamber: two leaves at each end, hinged at the walls; shut they meet in the middle (a slight mitre)
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const hinge = fromST(end * HL, side * HW), pivot = new THREE.Group();
    pivot.position.set(hinge.x, WATER_Y, hinge.z);
    group.add(pivot);
    // the leaf runs along the pivot's local +x (pointed across the chamber when shut)
    const L = HW + 0.4;
    box(pivot, L, 8.6, 1.2, L / 2, 0.3, 0); // -4 .. 4.6 round the water line
    box(pivot, L, 0.6, 1.6, L / 2, 4.9, 0); // the walkway on top
    for (let k = 1; k < 4; k++) box(pivot, 0.15, 1.0, 0.15, L * k / 4, 5.7, 0.7); // handrail posts
    box(pivot, L, 0.08, 0.08, L / 2, 6.2, 0.7);
    leaves.push({ pivot, end, side });
  }
  // the auxiliary lock's gates stay shut (drawn here as the GLB's are collapsed)
  for (const s of [-10, HL]) {
    const a = fromST(s, 23.5), b = fromST(s, 57), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const m = box(group, 33.5, 8.6, 1.2, mx, WATER_Y + 0.3, mz); m.rotation.y = Math.atan2(NX, NZ) - Math.PI / 2;
  }
  // the chamber's own water, over the river's while it's filled
  const geo = new THREE.PlaneGeometry(HL * 2 - 1.5, HW * 2 - 0.3).rotateX(-Math.PI / 2);
  waterMesh = new THREE.Mesh(geo, CM.water || gateMat);
  waterMesh.position.set(AX, WATER_Y, AZ); waterMesh.rotation.y = HEAD - Math.PI / 2; waterMesh.visible = false; waterMesh.receiveShadow = true;
  group.add(waterMesh);
  scene.add(group);
}
const yaw = (dx, dz) => Math.atan2(-dz, dx); // the pivot's rotation.y that points its local +x along (dx, dz)
function pose() {
  for (const L of leaves) {
    const o = lock.open[L.end < 0 ? 0 : 1];
    // shut: across the chamber, mitred a little upstream; open: folded back along the wall into its recess
    const shut = yaw(-NX * L.side + UX * 0.17, -NZ * L.side + UZ * 0.17), opened = yaw(-UX * L.end, -UZ * L.end);
    let d = opened - shut; d = Math.atan2(Math.sin(d), Math.cos(d));
    L.pivot.rotation.y = shut + d * o;
  }
  waterMesh.visible = lock.lvl > 0.05;
  waterMesh.position.y = WATER_Y + lock.lvl;
}
const ease = (k) => k * k * (3 - 2 * k);
// each frame: px, pz the player (or their boat); boat = the boat you drive, or null; vehicles = every vehicle (boats in
// the chamber ride the level: v.lockDy, which vehicles.js stepBoat adds to the water line); fx = { horn(x, z) }
export function updateLock(dt, px, pz, boat, vehicles, fx) {
  const far = Math.hypot(px - AX, pz - AZ) > 600;
  if (far) { if (group) { scene.remove(group); group = null; leaves.length = 0; } lock.st = 'idle'; lock.lvl = 0; lock.open = [1, 1]; return; }
  if (!group) build();
  const inCh = (v) => { const q = toST(v.x, v.z); return Math.abs(q.s) < HL - 3 && Math.abs(q.t) < HW - 1; };
  lock.t += dt;
  if (lock.st === 'idle') {
    lock.cool -= dt;
    if (boat && inCh(boat) && Math.abs(boat.speed || 0) < 1.5 && lock.cool <= 0) lock.sit += dt; else lock.sit = 0;
    if (lock.sit > 2.5) {
      lock.st = 'closing'; lock.t = 0; lock.sit = 0;
      // the exit: the end the boat's bow points at
      lock.exit = Math.sin(boat.h) * UX + Math.cos(boat.h) * UZ >= 0 ? 1 : -1;
      fx?.horn?.(AX, AZ);
    }
  } else if (lock.st === 'closing') {
    const k = Math.min(1, lock.t / 7); lock.open = [1 - ease(k), 1 - ease(k)];
    if (k >= 1) { lock.st = 'filling'; lock.t = 0; }
  } else if (lock.st === 'filling') {
    const k = Math.min(1, lock.t / 24); lock.lvl = LIFT * ease(k);
    if (k >= 1) { lock.st = 'opening'; lock.t = 0; fx?.horn?.(AX, AZ); }
  } else if (lock.st === 'opening') {
    const k = Math.min(1, lock.t / 7), i = lock.exit < 0 ? 0 : 1; lock.open[i] = ease(k);
    if (k >= 1) { lock.st = 'leveling'; lock.t = 0; }
  } else if (lock.st === 'leveling') {
    const k = Math.min(1, lock.t / 18); lock.lvl = LIFT * (1 - ease(k));
    const i = lock.exit < 0 ? 1 : 0; lock.open[i] = ease(Math.max(0, (lock.t - 12) / 6));
    if (lock.t >= 18) { lock.st = 'idle'; lock.lvl = 0; lock.open = [1, 1]; lock.t = 0; lock.cool = 30; } // (time to sail out before it'll go again)
  }
  pose();
  // boats: ride the chamber's level, and the shut gates are walls
  for (const v of vehicles) {
    if (!v.T.boat) { continue; }
    const q = toST(v.x, v.z), inside = Math.abs(q.t) < HW && Math.abs(q.s) < HL + 6;
    v.lockDy = inside && Math.abs(q.s) < HL ? lock.lvl : 0;
    if (!inside) continue;
    const half = (v.T.len || 6) / 2;
    for (const [i, end] of [[0, -1], [1, 1]]) {
      if (lock.open[i] > 0.85) continue;
      const g = end * HL, was = v.lockSide?.[i] || Math.sign(q.s - g) || -1, lim = g + was * (half + 1.2);
      if ((was < 0 && q.s > lim) || (was > 0 && q.s < lim)) {
        const p = fromST(lim, q.t); v.x = p.x; v.z = p.z;
        const vs = v.vx * UX + v.vz * UZ; if (vs * was < 0) { v.vx -= UX * vs * 1.2; v.vz -= UZ * vs * 1.2; v.speed *= 0.3; }
      }
      (v.lockSide || (v.lockSide = [0, 0]))[i] = was;
    }
    if (lock.open[0] > 0.85 && lock.open[1] > 0.85) v.lockSide = null;
  }
}
// for the admin / tests: where to put a boat in the chamber, facing upstream
export const chamberSpot = () => ({ ...fromST(-40, 0), h: HEAD });
export const lockState = () => ({ st: lock.st, lvl: +lock.lvl.toFixed(2), open: lock.open.map((o) => +o.toFixed(2)) });
