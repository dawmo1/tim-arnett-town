// Semi trailers (Phase 10, ACT-26, 2026-12-21): a 40 ft box trailer that follows the Semi truck's fifth wheel. The
// trailer isn't a vehicle of its own (no record, no seats): hooked, it's part of the truck (vehicle record lamp bit
// 1 << 28, free on everything but bikes, whose wheelie uses 28-30), and every game swings it after the cab with the
// same simple kinematics (the axle point is dragged towards the kingpin, a jackknife stops at ~77°). Dropped, it
// stands where it was let go on every screen that saw it (a game that joins later doesn't: dropped trailers are
// local, and go once nobody's within 300 m), plus deterministic ones parked at farmyards (farms.js).
// G at the wheel of a Semi drops it (stopped), or hooks a trailer whose kingpin is within 2.5 m of the fifth wheel.
import * as THREE from 'three';
import * as W from './world.js';
import { angDiff, clamp } from './util.js';

export const LEN = 12.2, WID = 2.55, HGT = 4.0;
const KING = LEN / 2 - 1.1; // the kingpin, ahead of the trailer's middle
const AXLE = -(LEN / 2 - 1.6); // the tandem's middle, behind it
const L = KING - AXLE; // kingpin to axle (the trailer's wheelbase)
const JACK = 1.35; // the most the trailer swings off the cab's line (rad)
export const HITCH_Z = -2.25, HITCH_Y = 1.22; // the Semi's fifth wheel, in the cab's own frame (assets/src/cars2.py semi_body)
const isSemi = (v) => v && v.T && v.T.name === 'Semi truck';
export const HOOK_BIT = 1 << 28;

let scene = null, M = null;
const dropped = []; // { id, x, z, h, mesh, keep }
export function initTrailers(s) { scene = s; }
function mats() {
  if (M) return M;
  const side = document.createElement('canvas'); side.width = 512; side.height = 128;
  const g = side.getContext('2d');
  g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 16) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(x, 0, 2, 128); } // panel seams
  for (let x = 0; x < 512; x += 24) { g.fillStyle = (x / 24) % 2 ? '#c81e1e' : '#f5f5f5'; g.fillRect(x, 120, 24, 8); } // reflective tape
  g.fillStyle = '#3d5a80'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.fillText('MISSISSIPPI FREIGHT', 256, 70);
  g.fillStyle = '#6b7a8a'; g.font = '18px Arial'; g.fillText('QUAD CITIES · DAVENPORT, IA', 256, 98);
  const st = new THREE.CanvasTexture(side); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 4;
  const back = document.createElement('canvas'); back.width = 128; back.height = 128;
  const b = back.getContext('2d');
  b.fillStyle = '#e9e9e6'; b.fillRect(0, 0, 128, 128);
  b.fillStyle = '#8a8f94'; b.fillRect(63, 0, 2, 128); for (const x of [20, 44, 84, 108]) b.fillRect(x, 4, 3, 120); // door seam, lock bars
  for (let x = 0; x < 128; x += 16) { b.fillStyle = (x / 16) % 2 ? '#c81e1e' : '#f5f5f5'; b.fillRect(x, 118, 16, 6); }
  const bt = new THREE.CanvasTexture(back); bt.colorSpace = THREE.SRGBColorSpace;
  M = {
    side: new THREE.MeshStandardMaterial({ map: st, roughness: 0.55, metalness: 0.15 }),
    back: new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6, metalness: 0.15 }),
    box: new THREE.MeshStandardMaterial({ color: 0xeeeeec, roughness: 0.6, metalness: 0.15 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.8, metalness: 0.4 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.35, metalness: 0.8 }),
    tail: new THREE.MeshBasicMaterial({ color: 0xc4161c }),
    amber: new THREE.MeshBasicMaterial({ color: 0xff9a1f }),
  };
  return M;
}
export function warmMats() { return Object.values(mats()); }
const BOX = new THREE.BoxGeometry(1, 1, 1);
let wheelGeo = null;
function part(g, m, sx, sy, sz, x, y, z) { const o = new THREE.Mesh(BOX, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; }
// The trailer's mesh, its middle at the origin on the ground, nose to +z. userData: wheels (spun by the distance
// rolled), legs (the landing gear, cranked down when it stands on its own)
export function trailerMesh() {
  const m = mats();
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const deck = 1.3, top = HGT;
  // the box: sides carry the livery, front and roof plain, the rear doors their own picture
  const sideL = part(body, m.side, 0.04, top - deck, LEN, WID / 2, (top + deck) / 2, 0); sideL.rotation.y = 0;
  const sideR = part(body, m.side, 0.04, top - deck, LEN, -WID / 2, (top + deck) / 2, 0); sideR.scale.x = -0.04; // (mirrored so the lettering reads on both sides)
  sideR.material = m.side;
  part(body, m.box, WID, 0.06, LEN, 0, top, 0); // roof
  part(body, m.box, WID, top - deck, 0.06, 0, (top + deck) / 2, LEN / 2); // nose wall
  const doors = part(body, m.back, WID, top - deck, 0.05, 0, (top + deck) / 2, -LEN / 2); doors.rotation.y = Math.PI;
  part(body, m.frame, WID, 0.18, LEN, 0, deck - 0.09, 0); // floor rail
  part(body, m.frame, 0.25, 0.4, LEN - 1, 0.45, deck - 0.35, -0.3); part(body, m.frame, 0.25, 0.4, LEN - 1, -0.45, deck - 0.35, -0.3); // main beams
  part(body, m.frame, 1.3, 0.08, 1.4, 0, 1.18, KING); // the upper coupler plate over the kingpin
  part(body, m.frame, WID - 0.1, 0.12, 0.15, 0, 0.62, -LEN / 2 + 0.05); // rear bumper (the ICC bar)
  for (const x of [WID / 2 - 0.08, -WID / 2 + 0.08]) {
    part(body, m.tail, 0.18, 0.12, 0.03, x * 0.8, deck + 0.2, -LEN / 2 - 0.03); // tail lights
    for (let k = 0; k < 4; k++) part(body, m.amber, 0.02, 0.06, 0.1, x + Math.sign(x) * 0.07, deck + 0.05, LEN / 2 - 1 - k * 3.2); // side markers
    part(body, m.frame, 0.02, 0.6, 0.7, x, 0.72, AXLE - 1.35); // mud flaps
  }
  // tandem axles, dual wheels each side
  wheelGeo = wheelGeo || new THREE.CylinderGeometry(0.52, 0.52, 0.3, 16).rotateZ(Math.PI / 2);
  const wheels = [];
  for (const z of [AXLE + 0.65, AXLE - 0.65]) {
    part(body, m.frame, WID - 0.4, 0.14, 0.14, 0, 0.52, z);
    for (const x of [WID / 2 - 0.2, WID / 2 - 0.52, -WID / 2 + 0.2, -WID / 2 + 0.52]) {
      const w = new THREE.Group(); w.position.set(x, 0.52, z); body.add(w);
      const t = new THREE.Mesh(wheelGeo, m.tyre); t.castShadow = true; w.add(t);
      if (Math.abs(x) > WID / 2 - 0.3) { const r = new THREE.Mesh(wheelGeo, m.rim); r.scale.set(0.1, 0.62, 0.62); r.position.x = Math.sign(x) * 0.15; w.add(r); }
      wheels.push(w);
    }
  }
  // landing gear: two legs a little behind the kingpin; down (to the ground) on its own, up when it's hooked
  const legs = new THREE.Group(); legs.position.set(0, 0, KING - 2.2); body.add(legs);
  for (const x of [0.85, -0.85]) { part(legs, m.frame, 0.14, 1.15, 0.14, x, 0.68, 0); part(legs, m.frame, 0.3, 0.06, 0.3, x, 0.08, 0); }
  part(legs, m.frame, 1.7, 0.08, 0.08, 0, 0.9, 0);
  g.userData = { body, wheels, legs, roll: 0 };
  return g;
}

// ---------- a hooked trailer: kinematics, drawn after its cab ----------
// v.trailer = { h, ax, az, mesh, roll } (h: the trailer's heading; ax/az: its axle point)
function hitchOf(v) { return { x: v.x + Math.sin(v.h) * HITCH_Z, z: v.z + Math.cos(v.h) * HITCH_Z }; }
function attach(v, h) {
  const H = hitchOf(v); h = Number.isFinite(h) ? h : v.h;
  const mesh = trailerMesh(); scene.add(mesh);
  v.trailer = { h, ax: H.x - Math.sin(h) * L, az: H.z - Math.cos(h) * L, mesh, roll: 0 };
  mesh.userData.legs.position.y = 0.7; // cranked up
  place(v);
}
function detach(v) {
  const t = v.trailer; if (!t) return null;
  scene.remove(t.mesh); disposeMesh(t.mesh);
  v.trailer = null;
  return t;
}
function disposeMesh() { /* geometry and materials are shared */ }
// the trailer at its middle: from the kingpin back along its heading; tilted to the ground under the axles and the hitch
function place(v, dt = 0) {
  const t = v.trailer, H = hitchOf(v);
  const dx = H.x - t.ax, dz = H.z - t.az, d = Math.hypot(dx, dz);
  if (d > 1e-3) {
    let h = Math.atan2(dx, dz);
    const rel = angDiff(v.h, h); // (cab heading minus trailer heading, wrapped)
    if (Math.abs(rel) > JACK) h = v.h - Math.sign(rel) * JACK; // jackknifed: the trailer comes no further round
    t.h = h; t.ax = H.x - Math.sin(h) * L; t.az = H.z - Math.cos(h) * L;
  }
  const cx = H.x - Math.sin(t.h) * KING, cz = H.z - Math.cos(t.h) * KING;
  const hy = (v.y || 0) + HITCH_Y, ay = W.groundHeight(t.ax, t.az, (v.y || 0) + 3);
  const pitch = Math.atan2(hy - 1.22 - ay, L);
  t.mesh.position.set(cx, ay + (KING * Math.sin(pitch)) * (-AXLE / L) + Math.tan(pitch) * 0, cz);
  t.mesh.position.y = ay + (hy - 1.22 - ay) * (-AXLE) / L; // (straight line from the axle up to the hitch, at the middle)
  t.mesh.rotation.set(0, 0, 0); t.mesh.rotation.order = 'YXZ'; t.mesh.rotation.y = t.h; t.mesh.rotation.x = -pitch;
  if (dt) { t.roll += (Math.hypot(v.vx || 0, v.vz || 0) * Math.sign(v.speed || 1) * dt) / 0.52; for (const w of t.mesh.userData.wheels) w.rotation.x = t.roll; }
}
// Each frame, for every Semi (yours: driven here; others': from their lamp bit). own: you drive it.
export function tick(vehicles, dt) {
  for (const m of hooked) if (!vehicles.includes(m)) { if (m.trailer) detach(m); hooked.delete(m); } // a rig that went away
  for (const v of vehicles) if (isSemi(v)) sync(v, dt);
}
function sync(v, dt) {
  const want = v.hooked ?? !!v.trailer;
  if (want && !v.trailer) { const d = takeDropped(v); attach(v, d ? d.h : undefined); }
  else if (!want && v.trailer) { const t = detach(v); if (t) addDropped(t, v); }
  if (v.trailer) { if (v.exploded) { detach(v); v.hooked = false; hooked.delete(v); return; } place(v, dt); hooked.add(v); } else hooked.delete(v);
}
// a hooked trailer's world points, for the collision with you on foot and with cars (main.js): 4 circles along it
export function circlesOf(v) {
  const t = v.trailer; if (!t) return null;
  const H = hitchOf(v), out = [];
  for (let k = 0; k < 5; k++) { const s = KING - 0.6 - k * (LEN - 1.2) / 4; out.push({ x: H.x - Math.sin(t.h) * (KING - s), z: H.z - Math.cos(t.h) * (KING - s), r: WID / 2 }); }
  return out;
}

// ---------- dropped trailers ----------
let dropN = 0;
function addDropped(t, v) {
  const H = hitchOf(v), mesh = trailerMesh();
  const cx = H.x - Math.sin(t.h) * KING, cz = H.z - Math.cos(t.h) * KING;
  const d = { id: 'tr' + dropN++, x: cx, z: cz, h: t.h, mesh, keep: false };
  standMesh(d); scene.add(mesh); dropped.push(d);
  return d;
}
function standMesh(d) {
  const y = W.groundHeight(d.x, d.z, 50), kx = d.x + Math.sin(d.h) * KING, kz = d.z + Math.cos(d.h) * KING;
  const ky = W.groundHeight(kx, kz, 50), pitch = Math.atan2(ky - y, KING);
  d.mesh.position.set(d.x, y, d.z); d.mesh.rotation.order = 'YXZ'; d.mesh.rotation.set(-pitch, d.h, 0);
  d.mesh.userData.legs.position.y = 0;
}
// a parked trailer at a fixed spot (farms.js): the same id on every game, so it's the same trailer everywhere
export function park(id, x, z, h) {
  if (dropped.some((d) => d.id === id) || taken.has(id)) return;
  const d = { id, x, z, h, mesh: trailerMesh(), keep: true };
  standMesh(d); scene.add(d.mesh); dropped.push(d);
}
const taken = new Set(); // parked spots whose trailer went off with a truck (stay empty this session)
function kingOf(d) { return { x: d.x + Math.sin(d.h) * KING, z: d.z + Math.cos(d.h) * KING }; }
// the dropped trailer a Semi just hooked (its kingpin by the fifth wheel)
function takeDropped(v, reach = 6) {
  const H = hitchOf(v); let bi = -1, bd = reach;
  dropped.forEach((d, i) => { const k = kingOf(d), dd = Math.hypot(k.x - H.x, k.z - H.z); if (dd < bd) { bd = dd; bi = i; } });
  if (bi < 0) return null;
  const d = dropped.splice(bi, 1)[0];
  scene.remove(d.mesh); if (d.keep) taken.add(d.id);
  return d;
}
// G at the wheel of a Semi: drop the trailer (stopped), or hook the one by the fifth wheel. Returns a short note.
export function useKey(v) {
  if (!isSemi(v)) return null;
  if (Math.abs(v.speed || 0) > 1.5) return 'Stop first';
  if (v.trailer) { v.hooked = false; sync(v, 0); return 'Trailer dropped'; }
  const H = hitchOf(v);
  const near = dropped.find((d) => { const k = kingOf(d); return Math.hypot(k.x - H.x, k.z - H.z) < 2.5 && Math.abs(angDiff(d.h, v.h)) < 0.9; });
  if (!near) return dropped.some((d) => { const k = kingOf(d); return Math.hypot(k.x - H.x, k.z - H.z) < 12; }) ? 'Back the fifth wheel under the trailer' : null;
  v.hooked = true; sync(v, 0);
  return 'Trailer hooked';
}
// a trailer standing near (x, z): solid for cars and people (main.js asks)
export function droppedNear(x, z, r) { return dropped.filter((d) => Math.abs(d.x - x) < r + LEN && Math.abs(d.z - z) < r + LEN); }
export function droppedCircles(d) {
  const out = [];
  for (let k = 0; k < 5; k++) { const s = KING - 0.6 - k * (LEN - 1.2) / 4; out.push({ x: d.x + Math.sin(d.h) * s, z: d.z + Math.cos(d.h) * s, r: WID / 2 }); }
  return out;
}
// dropped ones go once nobody's near (parked ones come back from their spot when you return)
export function sweep(px, pz) {
  for (let i = dropped.length - 1; i >= 0; i--) {
    const d = dropped[i];
    if (Math.hypot(d.x - px, d.z - pz) > (d.keep ? 360 : 300)) { scene.remove(d.mesh); dropped.splice(i, 1); }
  }
}
// the record's lamp bits: hooked or not (read back by applyBits on others' screens)
export const bits = (v) => (isSemi(v) && v.trailer ? HOOK_BIT : 0);
export function applyBits(v, l) { if (isSemi(v)) v.hooked = !!(l & HOOK_BIT); }
export const hasTrailer = (v) => !!(v && v.trailer);
export const count = () => dropped.length;
// Solid trailers near (px, pz), shaped like vehicles for collideVehicles / pushCharOut (main.js trainAndBargeHits):
// dropped ones and other Semis' hooked ones (your own rig's trailer isn't solid to you). y is the ground under it.
const SOLID_T = { len: LEN, wid: WID, hgt: HGT, mass: 14 };
export function solids(px, pz, mine, r = 30) {
  const out = [];
  const add = (x, z, h) => { if (Math.abs(x - px) < r && Math.abs(z - pz) < r) out.push({ x, z, h, T: SOLID_T, vx: 0, vz: 0, w: 0, y: W.groundHeight(x, z, 50) }); };
  for (const d of dropped) add(d.x, d.z, d.h);
  for (const m of hooked) if (m !== mine && m.trailer) { const t = m.trailer; add(t.mesh.position.x, t.mesh.position.z, t.h); }
  return out;
}
const hooked = new Set();
