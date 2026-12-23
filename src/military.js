// Rock Island Arsenal hardware: a fighter jet and a main battle tank (original designs, assets/models/military.glb,
// built by assets/src/military.py). This module has their models, where they're parked on Arsenal Island, the
// jet's gear / afterburner / weapons and lock-on, and the tank's turret and cannon. main.js feeds it through ctx
// (initMilitary) and calls in from driving, shooting, the projectile loop and the network.
//   Jet: the prop-plane controls (planes.js stepPlane flies it, with T.jet's numbers): W / S throttle (hold W at full
//        throttle for the afterburner), A / D bank, Space pull up, Shift nose down; G gear; left mouse the nose cannon,
//        N or right mouse a missile (homes on whatever the lock box has gone red on: helicopters, planes, cars).
//   Tank: W / S drive, A / D turn on the spot; the turret follows the camera; left mouse fires the main gun (reloads).
// Network: the turret rides in the vehicle record's p / r (main.js), gear / afterburner / missiles left in the l bits
// (bits), shells and missiles go out as 'nade' events (k 'shell' / 'missile') and the cannon as 'mg' on / off.
import * as THREE from 'three';
import * as W from './world.js';
import { gltf } from './assets.js';
import * as fx from './fx.js';
import { angDiff, clamp } from './util.js';

let ctx = null;
export function initMilitary(c) { ctx = c; }

// ---------- models ----------
const BOX = new THREE.BoxGeometry(1, 1, 1);
const fallbackMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.5, metalness: 0.3 });
const tankFallMat = new THREE.MeshStandardMaterial({ color: 0x4f5634, roughness: 0.8 });
function rootOf(name) {
  const g = gltf('military'); if (!g) return null;
  let r = null; g.scene.traverse((o) => { if (!r && o.name === name) r = o; });
  return r;
}
const find = (root, name) => { let r = null; root.traverse((o) => { if (!r && o.name === name) r = o; }); return r; };
// hi / lo meshes of a model, shown by camera distance (THREE.LOD; the renderer picks the level while drawing)
function lod(hi, lo, far) {
  const L = new THREE.LOD();
  if (hi) { hi.position.set(0, 0, 0); L.addLevel(hi, 0); }
  if (lo) { lo.position.set(0, 0, 0); L.addLevel(lo, far); }
  return L;
}
function shadows(o) { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } }); }

export function jetMesh() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  // the pilot's seat under the canopy (Dain, 2026-12-14 evening: sitting in the jet was "super funky": with no seat in
  // the model, main.js seatPos guessed one like a car's, low and out by the wing root, so the pilot sat under the
  // fuselage with his legs hanging out). Canopy centre in the model: (0, JZ + 0.62, 4.1), JZ = 2.05; seatPos takes 0.5
  // off y for the hips.
  const parts = { wheels: [], segL: 1, glassMat: null, seats: { D: new THREE.Vector3(0, 2.48, 3.85), P: new THREE.Vector3(0, 2.54, 2.95) } }; // (P: the back seat, right behind the pilot under the rear of the canopy)
  const src = rootOf('mil_jet');
  const U = { gear: [], flame: null, msl: [], gearT: 1, muzzle: new THREE.Vector3(0.62, 2.3, 4.2) };
  if (src) {
    const r = src.clone(true); r.position.set(0, 0, 0); r.rotation.set(0, 0, 0);
    const hi = find(r, 'jet_hi'), lo = find(r, 'jet_lo');
    if (hi) r.remove(hi); if (lo) r.remove(lo);
    r.add(lod(hi, lo, 110));
    for (const n of ['jet_gearN', 'jet_gearL', 'jet_gearR']) { const o = find(r, n); if (o) U.gear.push(o); }
    U.flame = find(r, 'jet_flame');
    if (U.flame) { U.flame.visible = false; U.flame.traverse((m) => { if (m.isMesh) { m.material = flameMat; m.castShadow = false; } }); }
    for (let i = 1; i <= 4; i++) { const o = find(r, 'jet_msl_' + i); if (o) U.msl.push(o); }
    shadows(r);
    body.add(r);
  } else { // (the model didn't load) a plain dart
    const bx = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(BOX, fallbackMat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; body.add(m); };
    bx(1.8, 1.4, 15, 0, 2.05, 0); bx(10, 0.15, 4, 0, 1.95, -1.5); bx(4.5, 0.12, 2, 0, 1.9, -6); bx(0.12, 2.6, 2.2, 0, 3.3, -5.6);
  }
  const head = new THREE.Object3D(); head.visible = false; body.add(head);
  g.userData = { body, parts, driverHead: head, jet: U, lamps: JET_LAMPS };
  return g;
}

// Lamps for carlights.js (lampsOf): drawn while someone's aboard, on every screen (it only needs v.driver, nothing
// extra is sent). Jet: a landing light under the nose (on with the same dark / rain / fog rule as car headlights, and
// it gets one of the real spot lights), nav lights (red left wingtip, green right, white on the tails, lit whenever it's
// crewed) and anti-collision strobes (a red beacon on the spine and belly, white double flashes at the wingtips).
// Model space: +z forward, +x the left side.
const JET_LAMPS = {
  head: [[0, 1.42, 5.1]], tail: [], bar: null, size: 0.7,
  nav: [[5.12, 1.84, -2.7, 1, 0.06, 0.04], [-5.12, 1.84, -2.7, 0.08, 1, 0.2], [1.42, 4.98, -6.95, 0.9, 0.9, 0.85], [-1.42, 4.98, -6.95, 0.9, 0.9, 0.85]],
  beacon: [[0, 2.74, -1.2], [0, 1.28, 0.4]],
  strobe: [[5.12, 1.84, -3.5], [-5.12, 1.84, -3.5]],
};
// the tank's two headlamps on the glacis and the one tail lamp (assets/src/military.py)
const TANK_LAMPS = { head: [[1.0, 1.42, 3.8], [-1.0, 1.42, 3.8]], tail: [[1.0, 1.75, -3.92]], bar: null, size: 1.1 };

// the tread: dark plates with lighter grousers, scrolled along each belt as it turns
let treadTex = null;
function treadTexture() {
  if (treadTex) return treadTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#26251f'; x.fillRect(0, 0, 64, 32);
  x.fillStyle = '#4a4840'; x.fillRect(0, 0, 14, 32);
  x.fillStyle = '#3a3832'; x.fillRect(14, 4, 50, 6); x.fillRect(14, 22, 50, 6);
  x.fillStyle = '#121210'; x.fillRect(60, 0, 4, 32);
  treadTex = new THREE.CanvasTexture(c); treadTex.colorSpace = THREE.SRGBColorSpace;
  treadTex.wrapS = treadTex.wrapT = THREE.RepeatWrapping;
  return treadTex;
}
const TREAD = 0.19; // metres per track link
export function tankMesh() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const parts = { wheels: [], segL: 1, glassMat: null };
  const U = { turret: null, gun: null, muzzle: null, tracks: [], recoil: 0 };
  const src = rootOf('mil_tank');
  if (src) {
    const r = src.clone(true); r.position.set(0, 0, 0); r.rotation.set(0, 0, 0);
    const hi = find(r, 'tank_hi'), lo = find(r, 'tank_lo');
    if (hi) r.remove(hi); if (lo) r.remove(lo);
    r.add(lod(hi, lo, 90));
    U.turret = find(r, 'tank_turret'); U.gun = find(r, 'tank_gun'); U.muzzle = find(r, 'tank_muzzle');
    for (const n of ['tank_trackL', 'tank_trackR']) {
      const o = find(r, n); if (!o) continue;
      const t = treadTexture().clone(); t.repeat.set(1 / TREAD, 1); t.needsUpdate = true;
      o.material = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.5 });
      U.tracks.push(o);
    }
    shadows(r);
    body.add(r);
  } else {
    const bx = (p, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(BOX, tankFallMat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
    bx(body, 3.6, 1.5, 7.6, 0, 1.1, 0);
    U.turret = new THREE.Group(); U.turret.position.set(0, 1.86, -0.2); body.add(U.turret);
    bx(U.turret, 3.2, 0.85, 4.4, 0, 0.43, 0.2);
    U.gun = new THREE.Group(); U.gun.position.set(0, 0.45, 2.15); U.turret.add(U.gun);
    bx(U.gun, 0.26, 0.26, 5.2, 0, 0, 2.6);
    U.muzzle = new THREE.Object3D(); U.muzzle.position.set(0, 0, 5.3); U.gun.add(U.muzzle);
  }
  roofGun(body, U, parts);
  const head = new THREE.Object3D(); head.visible = false; body.add(head);
  g.userData = { body, parts, driverHead: head, tank: U, lamps: TANK_LAMPS };
  return g;
}
// The tank's crew seats (Dain, 2026-12-18: "multiple people can get in a tank ... passengers in tanks can control
// different weapons like a mini turret"): seat 1 is the commander's hatch on the turret roof with a heavy machine gun
// on a ring mount (it swings on its own, wherever that player's camera looks: tankMG), seat 2 rides on the back deck
// (and can shoot their own gun from there like any passenger). The mount stands on the
// model's own cupola and turns with the turret (2026-12-23: it was bolted to the hull half off the hatch, so it hung in
// the air); the gun runs round the ring on its own, and the gunner's seat goes with the turret.
const mgMat = new THREE.MeshStandardMaterial({ color: 0x23251f, roughness: 0.55, metalness: 0.6 });
function roofGun(body, U, parts) {
  body.updateMatrixWorld(true);
  const bx = U.turret ? new THREE.Box3().setFromObject(U.turret) : new THREE.Box3(new THREE.Vector3(-1.6, 1.86, -2), new THREE.Vector3(1.6, 2.7, 2.4));
  if (!Number.isFinite(bx.max.y) || bx.max.y < 1) bx.set(new THREE.Vector3(-1.6, 1.86, -2), new THREE.Vector3(1.6, 2.7, 2.4));
  const hx = Math.min(0.75, bx.max.x - 0.5), hz = -0.55; // (the cupola's middle: military.py turret())
  // the roof's real height at the hatch (the turret's box also holds the gun and any aerials): a ray down onto its own
  // meshes, not the gun's
  let top = Math.min(bx.max.y, 3.2);
  if (U.turret) {
    const meshes = []; U.turret.traverse((o) => { if (o.isMesh) { let p = o, gun = false; while (p && p !== U.turret) { if (p === U.gun) gun = true; p = p.parent; } if (!gun) meshes.push(o); } });
    const rc = new THREE.Raycaster(new THREE.Vector3(hx, 12, hz), new THREE.Vector3(0, -1, 0), 0, 20);
    const h = rc.intersectObjects(meshes, false)[0];
    if (h && h.point.y > 1) top = h.point.y;
  }
  parts.seats = { P: new THREE.Vector3(hx, top + 0.1, hz), RL: new THREE.Vector3(-0.85, bx.min.y + 0.55, Math.max(-3.4, bx.min.z - 0.7)) };
  // the mount: a ring on the roof, a post, and the gun on a pivot (yaw on the pivot, pitch on the cradle)
  const add = (p, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(BOX, mgMat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 8, 28), mgMat); ring.rotation.x = Math.PI / 2; ring.position.set(hx, top - 0.02, hz); body.add(ring);
  const pivot = new THREE.Group(); pivot.position.set(hx, top, hz); body.add(pivot);
  add(pivot, 0.2, 0.06, 0.14, 0, 0.0, 0.38); add(pivot, 0.08, 0.36, 0.08, 0, 0.18, 0.38); // (its foot clamps the ring's front)
  const cradle = new THREE.Group(); cradle.position.set(0, 0.42, 0.38); pivot.add(cradle);
  add(cradle, 0.16, 0.18, 0.62, 0, 0, 0.02); // receiver
  add(cradle, 0.06, 0.06, 0.95, 0, 0.02, 0.78); // barrel
  add(cradle, 0.1, 0.1, 0.2, 0, 0.02, 1.2); // flash hider
  add(cradle, 0.14, 0.16, 0.2, 0.15, -0.04, -0.02); // ammo can
  add(cradle, 0.5, 0.34, 0.03, 0, 0.12, 0.3); // gun shield
  add(cradle, 0.04, 0.1, 0.2, 0, -0.03, -0.38); // spade grips
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, 1.32); cradle.add(muzzle);
  U.mg = { pivot, cradle, muzzle };
  if (U.turret) { body.updateMatrixWorld(true); U.turret.attach(ring); U.turret.attach(pivot); const t = body.worldToLocal(U.turret.getWorldPosition(new THREE.Vector3())); U.mg.seat = { p: parts.seats.P, x: hx - t.x, z: hz - t.z, tx: t.x, tz: t.z }; }
}
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, depthWrite: false });

// ---------- where they're parked: Rock Island Arsenal ----------
// The Rock Island Arsenal Museum (Building 60, Gillespie Ave and Rodman Ave; OSM puts it and the M65 Atomic Cannon
// display at about (3100, 640)) has its outdoor row of tanks and guns along Rodman Avenue. The jets stand on the
// open ground across Rodman Ave from it and take off east down the long straight of Rodman Avenue (about 820 m from
// the museum to the bend at Walker Drive; there's no runway on the island).
export const ARSENAL = { x: 3100, z: 640, r: 1500 };
const RODMAN_H = Math.atan2(3857 - 3034, 599 - 622); // heading east down Rodman Ave
const SPOTS = [
  { id: 'mil_tank_0', kind: 'tank', x: 3072, z: 652, h: RODMAN_H + Math.PI / 2 },
  { id: 'mil_tank_1', kind: 'tank', x: 3132, z: 650, h: RODMAN_H + Math.PI / 2 },
  { id: 'mil_jet_0', kind: 'jet', x: 3180, z: 590, h: RODMAN_H - 0.4 },
  { id: 'mil_jet_1', kind: 'jet', x: 3215, z: 588, h: RODMAN_H - 0.4 },
  // the motor pool and flight line round them (arsenal.js builds the base): humvees, trucks, helicopters
  { id: 'mil_hmv_0', kind: 'humvee', x: 3092, z: 709, h: Math.PI },
  { id: 'mil_hmv_1', kind: 'humvee', x: 3100, z: 709, h: Math.PI },
  { id: 'mil_hmv_2', kind: 'humvee', x: 3108, z: 709, h: Math.PI },
  { id: 'mil_hmv_3', kind: 'humvee', x: 3178, z: 704, h: Math.PI },
  { id: 'mil_trk_0', kind: 'truck', x: 3128, z: 708, h: Math.PI },
  { id: 'mil_trk_1', kind: 'truck', x: 3138, z: 708, h: Math.PI },
  { id: 'mil_trk_2', kind: 'truck', x: 3188, z: 704, h: Math.PI },
  { id: 'mil_heli_0', kind: 'heli', x: 3140, z: 572, h: RODMAN_H },
  { id: 'mil_heli_1', kind: 'heli', x: 3250, z: 575, h: RODMAN_H },
];
// map blips: where the tanks and the jets stand (so people can find them on the island)
export const blips = () => [{ x: 3102, z: 651, type: 'military', name: 'Tanks (Rock Island Arsenal)' }, { x: 3197, z: 589, type: 'militaryjet', name: 'Fighter jets (Rock Island Arsenal)' }];
// the parked jets and tanks within reach whose ground is loaded (main.js spawns the ones it doesn't have yet)
export function militarySpots(px, pz) {
  if (!W.D.index || Math.abs(px - ARSENAL.x) > ARSENAL.r || Math.abs(pz - ARSENAL.z) > ARSENAL.r) return [];
  return SPOTS.filter((s) => Math.hypot(s.x - px, s.z - pz) < 700 && W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`) && W.isLand(s.x, s.z));
}

// ---------- network bits (l, from 1 << 18 up; carjack.js uses 256 .. 1 << 17) ----------
export const bits = (v) => (!v.T.jet ? 0 : (v.gear === 0 ? 1 << 18 : 0) | (v.ab ? 1 << 19 : 0) | ((v.msl ?? 4) & 7) << 20);
export function applyBits(v, l) {
  if (!v.T.jet) return;
  v.gear = l & (1 << 18) ? 0 : 1; v.ab = l & (1 << 19) ? 1 : 0; v.msl = (l >> 20) & 7;
}

// ---------- visuals, every frame for drawn ones ----------
export function milVisual(v, body, dt) {
  const U = v.mesh.userData;
  if (v.T.jet) {
    body.rotation.set(-(v.pitch || 0), 0, v.roll || 0);
    const J = U.jet, want = v.gear === 0 ? 0 : 1;
    J.gearT += clamp(want - J.gearT, -dt * 0.6, dt * 0.6); // about 2 s to go up or down
    for (let i = 0; i < J.gear.length; i++) {
      const o = J.gear[i]; o.visible = J.gearT > 0.04 && !v.exploded;
      o.rotation.x = (1 - J.gearT) * (i === 0 ? -1.5 : 1.5); // nose leg folds forward, the mains back
    }
    if (J.flame) {
      const on = !v.exploded && v.hp > 0 && (v.ab || (v.driver && v.thr > 0.6));
      J.flame.visible = !!on;
      if (on) { const s = (v.ab ? 1 : 0.35) * (0.9 + Math.random() * 0.2); J.flame.scale.set(v.ab ? 1 : 0.7, v.ab ? 1 : 0.7, s); }
    }
    const left = v.msl ?? 4;
    for (let i = 0; i < J.msl.length; i++) J.msl[i].visible = i < left && !v.exploded;
    if (v.mgOn && v !== ctx.myVeh() && !v.exploded) remoteCannon(v, dt);
    return;
  }
  if (v.T.tank) {
    const T = U.tank;
    if (T.turret) T.turret.rotation.y = v.tY || 0;
    if (T.mg) { T.mg.pivot.rotation.y = (v.mgY || 0) - (T.mg.seat ? v.tY || 0 : 0); if (T.mg.seat) { const q = T.mg.seat, c = Math.cos(v.tY || 0), n = Math.sin(v.tY || 0); q.p.x = q.tx + q.x * c + q.z * n; q.p.z = q.tz - q.x * n + q.z * c; } T.mg.cradle.rotation.x = -(v.mgP || 0); if (v.mgFire > 0) { v.mgFire -= dt; if (v !== ctx.myVeh() || ctx.mySeat() !== 1) remoteMG(v, dt); } }
    T.recoil = Math.max(0, T.recoil - dt * 2.2);
    if (T.gun) { T.gun.rotation.x = -(v.tP || 0); T.gun.position.z = (T.gun.userData.z0 ?? (T.gun.userData.z0 = T.gun.position.z)) - T.recoil * 0.45; }
    // the belts move with the ground under them (a pivot turn runs them opposite ways)
    if (!v.exploded) for (let i = 0; i < T.tracks.length; i++) {
      const sp = (v.speed || 0) + (v.w || 0) * 1.5 * (i === 0 ? -1 : 1);
      const t = T.tracks[i].material.map; if (t) t.offset.x -= (sp * dt) / TREAD;
    }
  }
}

// ---------- the tank ----------
// turret: aim where the camera looks (camYaw, camPitch from main.js), slewing at a real turret's pace
export function aimTurret(v, camYaw, camPitch, dt) {
  const want = angDiff(v.h, camYaw);
  v.tY = v.tY || 0; v.tP = v.tP || 0;
  v.tY += clamp(angDiff(v.tY, want), -0.75 * dt, 0.75 * dt);
  v.tY = ((v.tY + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  v.tP += clamp(clamp(-camPitch + 0.22, -0.12, 0.34) - v.tP, -0.4 * dt, 0.4 * dt);
}
// where the main gun's muzzle is, and which way it points (world)
const _m = new THREE.Vector3(), _d = new THREE.Vector3(), _md = { p: _m, d: _d };
function muzzle(v) {
  const T = v.mesh.userData.tank;
  if (T.muzzle) { v.mesh.updateMatrixWorld(true); T.muzzle.getWorldPosition(_m); }
  else _m.set(v.x, v.y + 2.3, v.z);
  const yaw = v.h + (v.tY || 0), p = v.tP || 0;
  _d.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p));
  return _md;
}
const RELOAD = 3.5, SHELL_V = 170;
// fire the main gun if it's loaded. Returns true when it went off.
export function tankFire(v) {
  if ((v.reload || 0) > 0 || v.hp <= 0) return false;
  v.reload = RELOAD;
  const { p, d } = muzzle(v);
  const g = { x: p.x, y: p.y, z: p.z, vx: d.x * SHELL_V, vy: d.y * SHELL_V, vz: d.z * SHELL_V, t: 5, mine: true, kind: 'shell', from: v };
  ctx.spawnNade(g);
  ctx.sendEvent('nade', { x: r1(g.x), y: r1(g.y), z: r1(g.z), vx: r1(g.vx), vy: r1(g.vy), vz: r1(g.vz), k: 'shell', id: v.id });
  gunFx(v, p, d, true);
  ctx.report('gunfire', v.x, v.z);
  return true;
}
// the bang, flash and smoke of the main gun (here and on other screens, from the 'nade' event)
function gunFx(v, p, d, mine) {
  fx.muzzleFlash(p, d, 9);
  for (let i = 0; i < 6; i++) fx.smokePuff(p.x + d.x * i * 0.8, p.y + d.y * i * 0.8, p.z + d.z * i * 0.8, true, 1.2 + i * 0.2);
  const dist = ctx.distCam(p.x, p.z);
  fx.soundShot('sniper', 0, p.x, p.z); fx.soundBoom(dist + 40, p.x, p.z);
  if (v && v.mesh.userData.tank) v.mesh.userData.tank.recoil = 1;
  if (mine) ctx.shake(0.45); else ctx.shake(Math.max(0, 0.6 * (1 - dist / 80)));
  ctx.panic(p.x, p.z);
}
// the roof machine gun (seat 1): aimed where that player's camera looks, 11 rounds a second, no ammo to run out of
const MG = { name: 'Roof MG', dmg: 15, spread: 0, snd: 'rifle', range: 700 };
const _g = new THREE.Vector3();
function mgMuzzle(v) {
  const M = v.mesh.userData.tank?.mg;
  if (!M) { _g.set(v.x, v.y + 3.2, v.z); return _g; }
  v.mesh.updateMatrixWorld(true); return M.muzzle.getWorldPosition(_g);
}
// point the gun (hull-relative yaw, pitch up +) at a world target point, a little at a time
export function aimMG(v, tx, ty, tz, dt) {
  const M = v.mesh.userData.tank?.mg; if (!M) return;
  const p = M.pivot.getWorldPosition(_g), dx = tx - p.x, dy = ty - p.y - 0.42, dz = tz - p.z;
  const yaw = angDiff(v.h, Math.atan2(dx, dz)), pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.35, 0.9);
  // (Dain 2026-12-19: "make aim for passengers in tanks better": it swung at 4 rad/s and lagged well behind the
  // crosshair, and the rounds went down the barrel, not at the crosshair) a quick, eased swing, and the aim point kept
  // for the rounds
  const ky = 1 - Math.exp(-16 * dt), ry = angDiff(v.mgY || 0, yaw);
  v.mgY = (v.mgY || 0) + clamp(ry * ky, -9 * dt, 9 * dt);
  v.mgP = (v.mgP || 0) + clamp((pitch - (v.mgP || 0)) * ky, -7 * dt, 7 * dt);
  (v.mgTgt ||= { x: 0, y: 0, z: 0 }); v.mgTgt.x = tx; v.mgTgt.y = ty; v.mgTgt.z = tz; v.mgOn = Math.abs(angDiff(v.mgY, yaw)) < 0.2 && Math.abs(pitch - v.mgP) < 0.2;
}
// the direction a round leaves in: straight at the crosshair's point once the gun is on it, else down the barrel
const _fd = { x: 0, y: 0, z: 1 };
function fireDir(v, o) {
  const T = v.mgTgt;
  if (T && v.mgOn) { const dx = T.x - o.x, dy = T.y - o.y, dz = T.z - o.z, L = Math.hypot(dx, dy, dz); if (L > 1) { _fd.x = dx / L; _fd.y = dy / L; _fd.z = dz / L; return _fd; } }
  return mgDir(v);
}
const _gd = { x: 0, y: 0, z: 1 };
function mgDir(v) { const yaw = v.h + (v.mgY || 0), p = v.mgP || 0; _gd.x = Math.sin(yaw) * Math.cos(p); _gd.y = Math.sin(p); _gd.z = Math.cos(yaw) * Math.cos(p); return _gd; }
// held trigger, every frame. Returns the last round's end point (for the shot others see) or null.
export function tankMG(v, dt) {
  v.mgT = (v.mgT || 0) - dt;
  if (v.hp <= 0 || v.exploded) return null;
  let last = null;
  while (v.mgT <= 0) {
    v.mgT += 0.09;
    const o = mgMuzzle(v), oo = { x: o.x, y: o.y, z: o.z }, d = fireDir(v, oo);
    const dd = { x: d.x + (Math.random() - 0.5) * 0.009, y: d.y + (Math.random() - 0.5) * 0.009, z: d.z + (Math.random() - 0.5) * 0.009 };
    const hit = ctx.raycast(oo, dd, MG.range, v);
    ctx.applyHit(hit, MG, dd); ctx.bulletMarks(hit, dd);
    v.rounds = (v.rounds || 0) + 1;
    if (v.rounds % 2 === 0) fx.tracer(oo, hit.p);
    fx.soundShot('rifle', 0, oo.x, oo.z);
    if (hit.kind === 'ground' || hit.kind === 'wall') fx.smokePuff(hit.p.x, hit.p.y, hit.p.z, true, 0.4);
    last = hit.p;
  }
  fx.muzzleFlash(mgMuzzle(v), mgDir(v), 0.9);
  v.mgFire = 0.25; ctx.shake?.(0.06);
  if (performance.now() - (v.repAt || 0) > 1000) { v.repAt = performance.now(); ctx.report('gunfire', v.x, v.z); }
  return last;
}
// someone else on the roof gun: tracers and the sound along where it points (their screen deals the damage)
function remoteMG(v, dt) {
  v.mgT = (v.mgT || 0) - dt;
  if (v.mgT > 0) return;
  v.mgT = 0.09;
  const o = mgMuzzle(v), d = mgDir(v), oo = { x: o.x, y: o.y, z: o.z };
  v.rounds = (v.rounds || 0) + 1;
  if (v.rounds % 2 === 0) {
    const t = Math.min(W.rayBuildings(oo.x, oo.y, oo.z, d.x, d.y, d.z, 600), 600);
    fx.tracer(oo, { x: oo.x + d.x * t, y: oo.y + d.y * t, z: oo.z + d.z * t });
  }
  fx.muzzleFlash(oo, d, 0.9); fx.soundShot('rifle', 0, oo.x, oo.z);
}
// another player's gunner fired (their shot counter moved): keep the gun going a moment
export function mgHeard(v) { v.mgFire = 0.3; }
export function tankTick(v, dt) { if (v.reload > 0) v.reload = Math.max(0, v.reload - dt); }
export const reloadFrac = (v) => 1 - (v.reload || 0) / RELOAD;

// ---------- the jet ----------
const CANNON = { name: 'Cannon', dmg: 24, spread: 0, snd: 'rifle', range: 1400 };
// the nose cannon: called every frame the trigger's held (25 rounds a second). Limited (Dain, 2026-12-17): GUN_MAX
// rounds, 20 s of trigger; it reloads on the ground, stopped (or nearly), in about REARM seconds.
export const GUN_MAX = 500;
const REARM = 12;
export const gunLeft = (v) => Math.floor(v.gun ?? GUN_MAX);
export function jetCannon(v, dt, lockRef) {
  v.gunT = (v.gunT || 0) - dt;
  if (v.hp <= 0) return;
  if (v.gun === undefined) v.gun = GUN_MAX;
  if (v.gun < 1) { v.gunT = 0; jetCannonStop(v); if (performance.now() - (v.dryAt || 0) > 600) { v.dryAt = performance.now(); fx.soundDryFire?.(); } return; }
  if (!v.mgOn) { v.mgOn = true; ctx.sendEvent('mg', { id: v.id, on: 1 }); }
  v.mgAt = performance.now();
  while (v.gunT <= 0) {
    if (v.gun < 1) { v.gunT = 0; break; }
    v.gunT += 0.04; v.gun--;
    const o = nosePoint(v), d = noseDir(v);
    // boresight help: rounds bend onto a target close to the nose line
    if (lockRef) {
      const tp = targetPos(lockRef);
      if (tp) {
        const dx = tp.x - o.x, dy = tp.y - o.y, dz = tp.z - o.z, l = Math.hypot(dx, dy, dz) || 1;
        if ((dx * d.x + dy * d.y + dz * d.z) / l > 0.985) { d.x = dx / l; d.y = dy / l; d.z = dz / l; }
      }
    }
    d.x += (Math.random() - 0.5) * 0.01; d.y += (Math.random() - 0.5) * 0.01; d.z += (Math.random() - 0.5) * 0.01;
    const hit = ctx.raycast(o, d, CANNON.range);
    ctx.applyHit(hit, CANNON, d);
    ctx.bulletMarks(hit, d);
    v.rounds = (v.rounds || 0) + 1;
    if (v.rounds % 3 === 0) fx.tracer(o, hit.p);
    if (v.rounds % 2 === 0) fx.soundShot('rifle', 0, o.x, o.z);
    if (hit.kind === 'ground' || hit.kind === 'wall') fx.smokePuff(hit.p.x, hit.p.y, hit.p.z, true, 0.5);
  }
  fx.muzzleFlash(nosePoint(v), noseDir(v), 1.6);
  if (performance.now() - (v.repAt || 0) > 1000) { v.repAt = performance.now(); ctx.report('gunfire', v.x, v.z); }
}
export function jetCannonStop(v) { if (v.mgOn) { v.mgOn = false; ctx.sendEvent('mg', { id: v.id, on: 0 }); } }
// another player's jet firing: tracers along its nose (their screen deals the damage)
function remoteCannon(v, dt) {
  if (performance.now() - (v.mgAt || 0) > 3000) { v.mgOn = false; return; } // (missed the 'off')
  v.gunT = (v.gunT || 0) - dt;
  if (v.gunT > 0) return;
  v.gunT = 0.12;
  const o = nosePoint(v), d = noseDir(v);
  const t = W.rayBuildings(o.x, o.y, o.z, d.x, d.y, d.z, 900);
  fx.tracer(o, { x: o.x + d.x * Math.min(t, 900), y: o.y + d.y * Math.min(t, 900), z: o.z + d.z * Math.min(t, 900) });
  fx.muzzleFlash(o, d, 1.6); fx.soundShot('rifle', 0, o.x, o.z);
}
export function setRemoteMg(v, on) { if (!v || !v.T.jet) return; v.mgOn = !!on; v.mgAt = performance.now(); }
// the jet's nose and the way it points (shared objects, refilled by each call)
const _o = { x: 0, y: 0, z: 0 }, _nd = { x: 0, y: 0, z: 1 };
function noseDir(v) {
  const p = v.pitch || 0;
  _nd.x = Math.sin(v.h) * Math.cos(p); _nd.y = Math.sin(p); _nd.z = Math.cos(v.h) * Math.cos(p);
  return _nd;
}
function nosePoint(v) {
  const p = v.pitch || 0, f = 8.6;
  _o.x = v.x + Math.sin(v.h) * Math.cos(p) * f; _o.y = v.y + 2.05 + Math.sin(p) * f; _o.z = v.z + Math.cos(v.h) * Math.cos(p) * f;
  return _o;
}

// lock-on: whatever sits in a cone ahead of the nose for a second. ref: { kind: 'veh' | 'cop', ref, id }
export const lock = { cand: null, t: 0, locked: false, beepT: 0 };
const LOCK_T = 1.0, LOCK_CONE = 0.97, LOCK_R = 1600;
let lkRef = null, lkKind = '', lkId = '', lkScore = 0;
function lkConsider(o, d, x, y, z, ref, kind, id) {
  const dx = x - o.x, dy = y - o.y, dz = z - o.z, l = Math.hypot(dx, dy, dz);
  if (l > LOCK_R || l < 20) return;
  const c = (dx * d.x + dy * d.y + dz * d.z) / l;
  if (c > lkScore && W.lineOfSight(o.x, o.y, o.z, x, y, z)) { lkScore = c; lkRef = ref; lkKind = kind; lkId = id; }
}
export function updateLock(v, dt) {
  const o = nosePoint(v), d = noseDir(v);
  lkScore = LOCK_CONE; lkRef = null;
  for (const u of ctx.vehicles()) if (u !== v && !u.exploded && u.hp > 0 && (u.T.heli || u.T.plane || u.T.tank || u.driver || u.mode === 'traffic')) lkConsider(o, d, u.x, u.y + 1.4, u.z, u, 'veh', u.id);
  for (const u of ctx.cops()) if (u.kind === 3 && !u.dead && !u.exploded) lkConsider(o, d, u.x, u.y, u.z, u, 'cop', 'cop:' + u.id);
  if (!lkRef || !lock.cand || lkRef !== lock.cand.ref) { lock.cand = lkRef ? { kind: lkKind, ref: lkRef, id: lkId } : null; lock.t = 0; lock.locked = false; }
  else lock.t += dt;
  const was = lock.locked;
  lock.locked = !!lock.cand && lock.t >= LOCK_T;
  // tone: a slow growl while it's acquiring, a solid tone once it's locked
  lock.beepT -= dt;
  if (lock.cand && lock.beepT <= 0) { fx.soundLock(lock.locked); lock.beepT = lock.locked ? 0.12 : 0.35; }
  if (lock.locked && !was) fx.soundLock(true);
  return lock.cand;
}
export function clearLock() { lock.cand = null; lock.t = 0; lock.locked = false; hideBox(); }
const _tp = { x: 0, y: 0, z: 0 };
// where a lock target is now (a shared object: read it before the next call), or null once it's gone
export function targetPos(t) {
  if (!t) return null;
  const r = t.ref;
  if (t.kind === 'cop') { if (r.dead || r.exploded) return null; _tp.x = r.x; _tp.y = r.y; _tp.z = r.z; return _tp; }
  if (r.exploded || !ctx.hasVeh(r.id)) return null;
  _tp.x = r.x; _tp.y = r.y + 1.4; _tp.z = r.z; return _tp;
}
// a missile (right mouse): homes on the locked target, flies straight without one. 4 on the rails, one more every 15 s.
export function jetMissile(v) {
  if ((v.msl ?? 4) <= 0 || v.hp <= 0) return false;
  v.msl = (v.msl ?? 4) - 1; v.mslT = 15;
  const side = v.msl % 2 ? 1 : -1, o = nosePoint(v), d = noseDir(v);
  const rx = Math.cos(v.h) * side * 3, rz = -Math.sin(v.h) * side * 3;
  const sp = Math.max(60, (v.speed || 0) + 40);
  const tg = lock.locked && lock.cand ? lock.cand : null;
  const g = { x: o.x - d.x * 7 + rx, y: o.y - 0.6, z: o.z - d.z * 7 + rz, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, t: 9, mine: true, kind: 'missile', tgt: tg, from: v };
  ctx.spawnNade(g);
  ctx.sendEvent('nade', { x: r1(g.x), y: r1(g.y), z: r1(g.z), vx: r1(g.vx), vy: r1(g.vy), vz: r1(g.vz), k: 'missile', id: v.id, tg: tg ? tg.id : '' });
  fx.soundNitro(); fx.smokePuff(g.x, g.y, g.z, true, 1);
  ctx.writeVeh(v);
  return true;
}
export function jetTick(v, dt) {
  if ((v.gun ?? GUN_MAX) < GUN_MAX && !(v.air > 0) && Math.abs(v.speed || 0) < 3) v.gun = Math.min(GUN_MAX, v.gun + GUN_MAX / REARM * dt); // (rearming on the ground)
  if ((v.msl ?? 4) < 4 && (v.mslT = (v.mslT || 0) - dt) <= 0) { v.msl = (v.msl ?? 4) + 1; v.mslT = 15; }
  if (v.mgOn && performance.now() - (v.mgAt || 0) > 150) jetCannonStop(v);
}
// a 'nade' event from another player: their shell or missile, drawn here (their screen does the damage)
export function remoteShot(e) {
  const v = ctx.vehById(String(e.id || ''));
  const g = { x: +e.x, y: +e.y, z: +e.z, vx: +e.vx, vy: +e.vy, vz: +e.vz, t: e.k === 'shell' ? 5 : 9, mine: false, kind: e.k, from: v };
  if (e.k === 'missile' && e.tg) {
    const id = String(e.tg);
    if (id.startsWith('cop:')) { const u = ctx.copById(id.slice(4)); if (u) g.tgt = { kind: 'cop', ref: u, id }; }
    else { const u = ctx.vehById(id); if (u) g.tgt = { kind: 'veh', ref: u, id }; }
  }
  ctx.spawnNade(g);
  if (e.k === 'shell') { _d.set(g.vx, g.vy, g.vz).normalize(); gunFx(v, { x: g.x, y: g.y, z: g.z }, { x: _d.x, y: _d.y, z: _d.z }, false); }
  else fx.smokePuff(g.x, g.y, g.z, true, 1);
}

// ---------- shells and missiles in flight ----------
// Called by main.js's grenade loop for g.kind 'shell' / 'missile'. Returns true when it's done (main removes the mesh).
export function stepShot(g, dt) {
  g.t -= dt;
  if (g.kind === 'shell') g.vy -= 3.5 * dt; // a long flat arc
  else {
    // the motor: up to 280 m/s, turning toward the target at up to ~2.4 rad/s (lead it a little)
    const sp = Math.min(280, Math.hypot(g.vx, g.vy, g.vz) + 120 * dt);
    let dx = g.vx, dy = g.vy, dz = g.vz;
    const tp = g.tgt && targetPos(g.tgt);
    if (tp && g.t < 8.8) {
      const r = g.tgt.ref, lead = Math.hypot(tp.x - g.x, tp.y - g.y, tp.z - g.z) / sp;
      const tx = tp.x + (r.vx || 0) * lead - g.x, ty = tp.y + (r.vy || 0) * lead - g.y, tz = tp.z + (r.vz || 0) * lead - g.z, tl = Math.hypot(tx, ty, tz) || 1;
      const cl = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, 2.4 * dt * 1.4);
      dx = dx / cl + (tx / tl - dx / cl) * k; dy = dy / cl + (ty / tl - dy / cl) * k; dz = dz / cl + (tz / tl - dz / cl) * k;
      if (tl < 7) { finish(g, g.x, g.y, g.z, null); return true; } // proximity fuse
    }
    const l = Math.hypot(dx, dy, dz) || 1;
    g.vx = (dx / l) * sp; g.vy = (dy / l) * sp; g.vz = (dz / l) * sp;
    if (Math.random() < 0.5) fx.smokePuff(g.x, g.y, g.z, true, 0.4); // (a thin trail)
  }
  const sp = Math.hypot(g.vx, g.vy, g.vz), dx = g.vx / sp, dy = g.vy / sp, dz = g.vz / sp, step = sp * dt;
  const hit = ctx.raycast({ x: g.x, y: g.y, z: g.z }, { x: dx, y: dy, z: dz }, step, g.from);
  if (hit.t < step || g.t <= 0) { finish(g, hit.p.x, hit.p.y, hit.p.z, hit.t < step ? hit : null); return true; }
  g.x += dx * step; g.y += dy * step; g.z += dz * step;
  g.m.position.set(g.x, g.y, g.z); g.m.lookAt(g.x + dx, g.y + dy, g.z + dz);
  if (g.kind === 'shell' && Math.random() < 0.5) fx.smokePuff(g.x, g.y, g.z, true, 0.3);
  return false;
}
function finish(g, x, y, z, hit) {
  if (!g.mine) return; // (their boom event brings the blast, its damage and its sound)
  // a direct hit: the shell or warhead goes into whatever it struck before the blast
  if (hit && (hit.kind === 'veh' || hit.kind === 'cop')) ctx.directHit(hit, g.kind === 'shell' ? 420 : 380);
  else if (g.kind === 'missile' && g.tgt && g.tgt.kind === 'veh') { const tp = targetPos(g.tgt); if (tp && Math.hypot(tp.x - x, tp.y - y, tp.z - z) < 9) ctx.directHit({ kind: 'veh', ref: g.tgt.ref }, 380); }
  ctx.boom(x, y, z);
}
// meshes for shells and missiles
const shellGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateX(Math.PI / 2);
const mslGeo = new THREE.CylinderGeometry(0.09, 0.09, 2.9, 8).rotateX(Math.PI / 2);
const shellMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), mslMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5 });
export function shotMesh(kind) { return new THREE.Mesh(kind === 'shell' ? shellGeo : mslGeo, kind === 'shell' ? shellMat : mslMat); }

// ---------- HUD: the lock box (jet), the gun sight (tank) and the cannon pipper (jet) ----------
// Both are drawn in #hud (so the pause menu and map hide them with the rest of the HUD); main.js passes null while
// the phone, a shop or a minigame is up.
let box = null, sight = null;
function hudEl(id) {
  const e = document.createElement('div');
  e.id = id; e.hidden = true;
  if (id === 'milSight') e.innerHTML = '<i></i><i></i><i></i><i></i><b></b><em></em>';
  (document.getElementById('hud') || document.body).appendChild(e);
  return e;
}
const boxEl = () => box || (box = hudEl('milBox'));
const sightEl = () => sight || (sight = hudEl('milSight'));
function hideBox() { if (box && !box.hidden) box.hidden = true; }
function hideSight() { if (sight && !sight.hidden) sight.hidden = true; }
const _p = new THREE.Vector3();
// put el on the screen over world point (x, y, z); false (and hidden) when it's behind the camera or off screen
function place(el, camera, x, y, z, cls) {
  _p.set(x, y, z).project(camera);
  if (_p.z > 1 || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1) { el.hidden = true; return false; }
  el.hidden = false;
  if (el.className !== cls) el.className = cls;
  el.style.transform = `translate(${((_p.x + 1) / 2) * innerWidth}px, ${((1 - _p.y) / 2) * innerHeight}px)`;
  return true;
}
// where a shell fired now would land: the same flight as stepShot (gravity, 5 s fuse), raycast leg by leg
const _a = { x: 0, y: 0, z: 0 }, _ad = { x: 0, y: 0, z: 0 }, _hit = { x: 0, y: 0, z: 0 };
function shellImpact(v) {
  const { p, d } = muzzle(v);
  let x = p.x, y = p.y, z = p.z, vx = d.x * SHELL_V, vy = d.y * SHELL_V, vz = d.z * SHELL_V;
  const dt = 0.08;
  for (let t = 0; t < 5; t += dt) {
    vy -= 3.5 * dt;
    const sp = Math.hypot(vx, vy, vz), step = sp * dt;
    _a.x = x; _a.y = y; _a.z = z; _ad.x = vx / sp; _ad.y = vy / sp; _ad.z = vz / sp;
    const h = ctx.raycast(_a, _ad, step, v);
    if (h.t < step) { _hit.x = h.p.x; _hit.y = h.p.y; _hit.z = h.p.z; return _hit; }
    x += _ad.x * step; y += _ad.y * step; z += _ad.z * step;
  }
  _hit.x = x; _hit.y = y; _hit.z = z; return _hit;
}
// every frame: what to show for the vehicle you're driving (null = nothing)
export function updateHud(v, camera) {
  if (!v || v.exploded || v.hp <= 0 || !(v.T.jet || v.T.tank)) { hideBox(); hideSight(); return; }
  if (v.T.jet) {
    const tp = targetPos(lock.cand);
    if (!tp) hideBox(); else place(boxEl(), camera, tp.x, tp.y, tp.z, lock.locked ? 'lock on' : 'lock');
    // the cannon's pipper: down the nose line to whatever it would hit (or 600 m out)
    const o = nosePoint(v), d = noseDir(v);
    const t = Math.min(600, W.rayBuildings(o.x, o.y, o.z, d.x, d.y, d.z, 600), W.rayGround(o.x, o.y, o.z, d.x, d.y, d.z, 600));
    const n = gunLeft(v), el = sightEl();
    place(el, camera, o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, (t < 600 ? 'gun near' : 'gun') + (n < 1 ? ' dry' : n < GUN_MAX * 0.2 ? ' low' : ''));
    // rounds left and missiles on the rails, beside the pipper (REARMING while it fills on the ground)
    const txt = (n < GUN_MAX && !(v.air > 0) && Math.abs(v.speed || 0) < 3 ? 'REARMING ' : 'GUN ') + n + ' \u00b7 MSL ' + (v.msl ?? 4);
    const em = el.lastChild; if (em.textContent !== txt) em.textContent = txt;
    return;
  }
  hideBox();
  const h = shellImpact(v), el = sightEl(), f = reloadFrac(v);
  if (place(el, camera, h.x, h.y, h.z, f >= 1 ? 'tank' : 'tank wait')) el.style.setProperty('--r', (f * 360).toFixed(0) + 'deg');
}

const r1 = (n) => Math.round(n * 10) / 10;
// a tank that blew up: the turret's lifted off its ring and left askew on the burning hull
export function blowTurret(v) {
  const T = v.mesh.userData.tank; if (!T || !T.turret || T.blown) return;
  T.blown = true; T.turret.position.y += 0.35; T.turret.rotation.z = 0.22; T.turret.rotation.y += 0.6;
  if (T.gun) T.gun.rotation.x = 0.12;
}
