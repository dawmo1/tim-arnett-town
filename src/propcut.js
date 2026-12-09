// Going in and out of your own place, with a short cut-scene like the mod shops' (Dain, 2026-12-08: "I want there to be
// animations when entering / exiting houses and garages just like there is for the mod shop"). Letterbox bars, the
// camera out on the street looking at the door:
//  - on foot in: you walk up to your front door, it swings open, you step in, fade, the room (property.enter);
//  - on foot out: fade in outside with the door open, you step out onto the sidewalk, the door shuts behind you;
//  - by car in: the roll-up door at your garage spot goes up, the car drives in on its own, fade, the garage;
//  - by car out: the door goes up, the car drives out onto the street spot (property.outSpot) and it's yours again.
// E, Space or Esc skips. Every key and click is held while it plays. Your places get their doors here: the front door on
// the building face by the listing's door spot, the roll-up door on the nearest wall facing the garage spot (or a small
// shed beside it when there's no wall there). Others online just see you walk and drive as usual.
import * as THREE from 'three';
import * as W from './world.js';
import * as property from './property.js';
import * as interior from './interiors.js';
import { makeBox, addBoxes, removeBoxes } from './city/collide.js';
import { letterbox, rollDoor, std, holeMat, hermite, ease } from './cutscene.js';

// main.js fills this: { lock(): drop held keys and the mouse, fade(on), pose(x, y, z, h, speed, dt): the player on foot,
// seat(v, dt): the driver at the wheel, place(x, y, z, h), done(h): the camera back behind you facing h, myCar(),
// dead(), inside(p, part): into the room (no fade), parked(v, p, part): the car into the garage and you into the room
// (false: it couldn't) }
let scene = null, ctx = null;
export function initPropcut(s, c) { scene = s; ctx = c; }

const GW = 3.4, GH = 2.8; // the garage door opening
const fwd = (h) => [Math.sin(h), Math.cos(h)];
// a building there: its footprint, or a collision box at head height (the region models have no footprint)
const near = [];
function solid(x, z) {
  if (W.buildingKindAt(x, z) >= 0) return true;
  const y = W.groundHeight(x, z) + 1.2;
  for (const b of W.boxesNear(x, z, 0.05, near)) {
    if (b.h < 2.2 || y < b.y0 || y > b.y0 + b.h) continue; // (a low wall, a bench: not a building)
    const dx = x - b.cx, dz = z - b.cz;
    if (Math.abs(dx * b.ux + dz * b.uz) <= b.hu && Math.abs(dx * b.vx + dz * b.vz) <= b.hv) return true;
  }
  return false;
}

// ---------- where the doors go ----------
// how far along (dx, dz) from (x, z) the first wall is (up to max m), or Infinity
function march(x, z, dx, dz, max, step = 0.1) {
  if (solid(x, z)) return 0;
  for (let t = step; t <= max; t += step) if (solid(x + dx * t, z + dz * t)) return t;
  return Infinity;
}
// the face of the wall a ray from (x, z) along (dx, dz) meets: { x, z, nx, nz } (n out of the wall), or null
function face(x, z, dx, dz, max) {
  const t0 = march(x, z, dx, dz, max);
  if (!isFinite(t0) || t0 === 0) return null;
  const ux = dz, uz = -dx, s = 0.7, t1 = march(x + ux * s, z + uz * s, dx, dz, max + 2), t2 = march(x - ux * s, z - uz * s, dx, dz, max + 2);
  let nx = -dx, nz = -dz;
  if (isFinite(t1) && isFinite(t2) && Math.abs(t1 - t2) < 1.2) {
    const ax = x + ux * s + dx * t1, az = z + uz * s + dz * t1, bx = x - ux * s + dx * t2, bz = z - uz * s + dz * t2;
    let tx = ax - bx, tz = az - bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    nx = -tz; nz = tx; if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
  }
  return { x: x + dx * t0, z: z + dz * t0, nx, nz };
}
// the front door: on the wall straight ahead of the listing's door spot (p.h faces into the building)
function frontSpot(p) {
  let f = null;
  for (const da of [0, 0.35, -0.35, 0.7, -0.7]) {
    const [fx, fz] = fwd(p.h + da);
    let b = 0.6; while (b < 8 && solid(p.x - fx * b, p.z - fz * b)) b += 0.1; // (the door spot can sit just inside the footprint)
    f = face(p.x - fx * b, p.z - fz * b, fx, fz, b + 5);
    if (f && Math.hypot(f.x - p.x, f.z - p.z) < 6) break;
    f = null;
  }
  if (!f) return null;
  return { ...f, h: Math.atan2(f.nx, f.nz), gy: W.groundHeight(f.x + f.nx * 0.8, f.z + f.nz * 0.8) };
}
// is the wall flat and solid across a door this wide at (x, z), facing n, with room in front of it?
function fits(x, z, nx, nz, half) {
  const ux = nz, uz = -nx;
  for (const s of [-half, 0, half]) {
    const px = x + ux * s, pz = z + uz * s;
    if (!solid(px - nx * 0.35, pz - nz * 0.35) || solid(px + nx * 0.4, pz + nz * 0.4)) return false;
  }
  for (const d of [2, 4, 6]) if (solid(x + nx * d, z + nz * d)) return false;
  return true;
}
// the garage door: the nearest wall facing the garage spot that a door fits on (not on top of the front door), or a
// shed beside the spot
function garageSpot(p) {
  const [cx, cz] = p.car, hits = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), t = march(cx, cz, dx, dz, 14, 0.25);
    if (isFinite(t) && t > 0) hits.push({ t, dx, dz });
  }
  hits.sort((a, b) => a.t - b.t);
  const fd = frontSpot(p);
  for (const hit of hits.slice(0, 16)) {
    const f = face(cx, cz, hit.dx, hit.dz, 14);
    if (!f || f.nx * hit.dx + f.nz * hit.dz > -0.5) continue; // (a wall seen side-on)
    const ux = f.nz, uz = -f.nx;
    for (const shift of [0, 1.5, -1.5, 3, -3]) {
      let x = f.x + ux * shift, z = f.z + uz * shift;
      const back = march(x + f.nx * 1.5, z + f.nz * 1.5, -f.nx, -f.nz, 3.5, 0.05); // (back onto the wall there)
      if (!isFinite(back)) continue;
      x += f.nx * (1.5 - back); z += f.nz * (1.5 - back);
      if (fd && Math.hypot(fd.x - x, fd.z - z) < GW / 2 + 1.4) continue;
      if (!fits(x, z, f.nx, f.nz, GW / 2 + 0.2)) continue;
      return { x, z, nx: f.nx, nz: f.nz, h: Math.atan2(f.nx, f.nz), gy: W.groundHeight(x + f.nx * 1.5, z + f.nz * 1.5), shed: false };
    }
  }
  // no wall for it: a shed beside the spot, on open land off the road (towards the house first)
  const toDoor = Math.atan2(p.x - cx, p.z - cz), dirs = [toDoor, toDoor + Math.PI / 2, toDoor - Math.PI / 2, p.car[2], p.car[2] + Math.PI / 2, p.car[2] - Math.PI / 2, toDoor + Math.PI];
  const free = (x, z) => !solid(x, z) && W.isLand(x, z) && W.classAt(x, z) !== W.C.road;
  for (const a of dirs) {
    const dx = Math.sin(a), dz = Math.cos(a), ux = dz, uz = -dx, x = cx + dx * 5, z = cz + dz * 5;
    let ok = true;
    for (const d of [0.3, 3.5, 6.8]) for (const s of [-2.6, 0, 2.6]) if (!free(x + dx * d + ux * s, z + dz * d + uz * s)) ok = false;
    if (ok) return { x, z, nx: -dx, nz: -dz, h: Math.atan2(-dx, -dz), gy: W.groundHeight(cx, cz), shed: true };
  }
  const dx = Math.sin(toDoor), dz = Math.cos(toDoor);
  return { x: cx + dx * 5, z: cz + dz * 5, nx: -dx, nz: -dz, h: toDoor + Math.PI, gy: W.groundHeight(cx, cz), shed: true };
}
// which side of a door the camera stands (open ground, and it can see the door): { side, x, y, z }
function camSide(d, out, lat, up, prefer = 1) {
  const ux = d.nz, uz = -d.nx, tx = d.x + d.nx * 0.6, tz = d.z + d.nz * 0.6;
  for (const k of [prefer, -prefer]) {
    const x = d.x + d.nx * out + ux * k * lat, z = d.z + d.nz * out + uz * k * lat, y = Math.max(d.gy, W.groundHeight(x, z)) + up;
    if (!solid(x, z) && W.lineOfSight(x, y, z, tx, d.gy + 1.2, tz)) return { side: k, x, y, z };
  }
  return { side: 1, x: d.x + d.nx * (out + lat * 0.5), y: d.gy + up + 0.4, z: d.z + d.nz * (out + lat * 0.5) };
}

// the garage shots' camera: out in front, on the other side from the garage spot (the car comes from / goes there, and
// would drive right past the lens)
function garCam(p, d, L) {
  const lat = (p.car[0] - d.x) * d.nz - (p.car[1] - d.z) * d.nx;
  return camSide(d, 6.5 + L * 0.8, 4.8, 2.1, lat > 0.5 ? -1 : 1);
}

// ---------- the doors ----------
const DOOR_COL = [0x5b3a26, 0x7a1f1f, 0x1f3a5a, 0x2d4a2d, 0x3a3a3a, 0xe8e4da];
function buildFront(p, d) {
  const g = new THREE.Group(); g.position.set(d.x, d.gy, d.z); g.rotation.y = d.h; scene.add(g);
  const add = (geo, m, x, y, z, par = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = false; o.receiveShadow = true; par.add(o); return o; };
  const W2 = 1.0, H2 = 2.2, trim = std(0xf2efe8, 0.6);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, H2 + 0.12, 0.16), trim, s * (W2 / 2 + 0.06), (H2 + 0.12) / 2, 0.08);
  add(new THREE.BoxGeometry(W2 + 0.24, 0.14, 0.18), trim, 0, H2 + 0.12, 0.09);
  add(new THREE.BoxGeometry(W2 + 0.5, 0.12, 0.5), std(0x9a9a94, 0.9), 0, 0.06, 0.25); // the step
  add(new THREE.PlaneGeometry(W2, H2), holeMat(), 0, H2 / 2, 0.03);
  const k = d.cam.side, hinge = new THREE.Group(); hinge.position.set(-k * W2 / 2, 0, 0.07); g.add(hinge); // (hinged on the far side from the camera: it opens out of its view)
  const col = DOOR_COL[[...p.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 3) % DOOR_COL.length];
  add(new THREE.BoxGeometry(W2 - 0.02, H2 - 0.02, 0.05), std(col, 0.55), k * W2 / 2, H2 / 2, 0, hinge);
  for (const y of [0.55, 1.5]) add(new THREE.BoxGeometry(W2 - 0.3, 0.6, 0.02), std(col, 0.45), k * W2 / 2, y, 0.03, hinge); // panels
  add(new THREE.SphereGeometry(0.04, 8, 6), std(0xd4af37, 0.3, 0.8), k * (W2 - 0.12), 1.0, 0.06, hinge);
  return {
    g, hinge,
    set(o) { hinge.rotation.y = -k * ease(o) * 1.8; },
    dispose() { scene.remove(g); g.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); },
  };
}
function buildGarage(p, d) {
  const r = rollDoor(scene, d.x, d.gy, d.z, d.h, GW, GH);
  let owner = null;
  if (d.shed) { // a shed round the door (walls and a roof), solid
    r.add(new THREE.BoxGeometry(GW + 1.6, GH + 1.0, 7), std(0xb8b2a6, 0.85), 0, (GH + 1.0) / 2, -3.52);
    r.add(new THREE.BoxGeometry(GW + 2.0, 0.2, 7.6), std(0x5a4a42, 0.8), 0, GH + 1.1, -3.5);
    owner = `propshed_${p.id}`; const c = Math.cos(d.h), n = Math.sin(d.h);
    addBoxes(owner, [makeBox(d.x - d.nx * 3.5, d.z - d.nz * 3.5, c, -n, (GW + 1.6) / 2, 3.5, d.gy - 1, GH + 2)]);
  }
  return { ...r, dispose() { r.dispose(); if (owner) removeBoxes(owner); } };
}
// per owned place near you: { front: { spot, mesh, open, want }, gar: { ... } }
const fix = new Map();
function door(e) { if (e && e.mesh && e.open !== e.shown) { e.mesh.set(e.open); e.shown = e.open; } }
function fixtures(p) {
  let f = fix.get(p.id);
  if (f) return f;
  if (!W.tiles.has(`${Math.floor(p.x / 200)}_${Math.floor(p.z / 200)}`)) return null;
  f = { p, front: null, gar: null };
  const fs = frontSpot(p);
  if (fs) { fs.cam = camSide(fs, 4.4, 2.6, 1.7); f.front = { spot: fs, mesh: buildFront(p, fs), open: 0, want: 0, shown: -1 }; door(f.front); }
  if (property.hasGarage(p) && !property.isHangar(p) && p.car && W.tiles.has(`${Math.floor(p.car[0] / 200)}_${Math.floor(p.car[1] / 200)}`)) {
    const gs = garageSpot(p);
    f.gar = { spot: gs, mesh: buildGarage(p, gs), open: 0, want: 0, shown: -1 }; door(f.gar);
  }
  fix.set(p.id, f);
  return f;
}
function dropFixtures(id) {
  const f = fix.get(id); if (!f) return;
  f.front?.mesh.dispose(); f.gar?.mesh.dispose();
  fix.delete(id);
}

// ---------- the cut-scenes ----------
// C = { kind: 'walkIn' | 'walkOut' | 'driveIn' | 'driveOut', p, part, t, phase, ... }
let C = null;
export const active = () => !!C;
// held input; E / Space / Esc skips
function swallow(e) {
  if (!C) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.type === 'keydown' && !e.repeat && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Escape')) skip();
}
for (const t of ['keydown', 'keyup', 'mousedown', 'pointerdown', 'wheel']) addEventListener(t, swallow, { capture: true, passive: false });

function start(c) { C = { t: 0, ...c }; ctx.lock(); letterbox(true); }
function end(h) {
  const c = C; C = null; letterbox(false);
  if (h !== undefined) ctx.done(h);
  if (c?.f?.front) c.f.front.want = 0;
  if (c?.f?.gar && c.kind !== 'driveOut') c.f.gar.want = 0;
}
// something went wrong (you died, lost the car): out of the cut-scene, nothing stuck
function abort() {
  if (!C) return;
  const c = C; C = null; clearTimeout(c.timer); letterbox(false); ctx.fade(false);
  if (c.f?.front) c.f.front.want = 0;
  if (c.f?.gar) c.f.gar.want = 0;
}
// fade to black, then into the room (or the garage with the car)
function goIn() {
  const c = C; if (!c || c.phase === 'fade') return;
  c.phase = 'fade'; ctx.fade(true);
  c.timer = setTimeout(() => {
    if (C !== c) return;
    if (c.kind === 'driveIn') {
      if (!ctx.parked(c.v, c.p, c.part)) { // (it couldn't go in after all: back out in front of the door)
        const d = c.d, L = c.v.T.len / 2; c.v.x = d.x + d.nx * (L + 1.5); c.v.z = d.z + d.nz * (L + 1.5); c.v.h = d.h; c.v.speed = 0;
        C = null; letterbox(false); ctx.done(d.h); ctx.fade(false); if (c.f?.gar) c.f.gar.want = 0;
        return;
      }
    } else ctx.inside(c.p, c.part, c.guest);
    if (c.f?.front) { c.f.front.want = 0; c.f.front.open = 0; }
    if (c.f?.gar) { c.f.gar.want = 0; c.f.gar.open = 0; }
    C = null; letterbox(false);
    setTimeout(() => ctx.fade(false), 120);
  }, 380);
}
function skip() {
  const c = C; if (!c) return;
  if (c.kind === 'walkIn' || c.kind === 'driveIn') { goIn(); return; }
  if (c.phase === 'wait') return; // (still black)
  if (c.kind === 'walkOut') { ctx.place(c.to.x, c.to.y, c.to.z, c.to.h); if (c.f?.front) c.f.front.open = c.f.front.want = 0; end(c.to.h); return; }
  if (c.kind === 'driveOut') {
    const v = c.v, e = c.to; v.x = e.x; v.z = e.z; v.y = W.groundHeight(e.x, e.z) + 0.02; v.h = e.h; v.speed = 0; v.vx = v.vz = 0;
    ctx.seat(v, 0);
    if (c.f?.gar) c.f.gar.open = c.f.gar.want = 0;
    end(e.h);
  }
}

// On foot at your door (the door menu's "Enter apartment" / "Enter garage"): walk in. false = not now (the caller fades).
export function walkIn(p, part, me, guest = false) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.front?.spot;
  if (!d) { // no wall found for a door: just the walk and the fade
    const [fx, fz] = fwd(p.h);
    start({ kind: 'walkIn', p, part, guest, f, phase: 'walk', from: { x: me.x, z: me.z, h: me.h }, a: { x: p.x, z: p.z }, b: { x: p.x + fx * 1.4, z: p.z + fz * 1.4 }, h: p.h, gy: W.groundHeight(p.x, p.z), cam: { x: p.x - fx * 5 + fz * 2, y: W.groundHeight(p.x, p.z) + 1.7, z: p.z - fz * 5 - fx * 2, lx: p.x, lz: p.z } });
    return true;
  }
  const cam = d.cam;
  start({ kind: 'walkIn', p, part, guest, f, d, phase: 'walk', from: { x: me.x, z: me.z, h: me.h }, a: { x: d.x + d.nx * 0.75, z: d.z + d.nz * 0.75 }, b: { x: d.x - d.nx * 0.9, z: d.z - d.nz * 0.9 }, h: d.h + Math.PI, gy: d.gy,
    cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 0.6, lz: d.z + d.nz * 0.6 } });
  return true;
}
// Just out of the room (it's black): fade in outside the open front door and step out onto the sidewalk.
export function walkOut(p) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.front?.spot, to = property.doorOut(p);
  if (!d) return false;
  f.front.open = f.front.want = 1;
  const from = { x: d.x - d.nx * 0.5, z: d.z - d.nz * 0.5, h: d.h }, cam = d.cam;
  ctx.place(from.x, d.gy, from.z, d.h);
  start({ kind: 'walkOut', p, f, d, phase: 'wait', from, to, gy: d.gy, cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 0.8, lz: d.z + d.nz * 0.8 } });
  C.timer = setTimeout(() => { if (C?.kind === 'walkOut') { C.phase = 'walk'; C.t = 0; ctx.fade(false); } }, 80);
  return true;
}
// At the wheel on your garage spot (the menu's "Enter garage" / "Enter apartment"): the door goes up and in it goes.
export function driveIn(p, part, v) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.gar?.spot;
  if (!d) return false;
  const L = v.T.len / 2, a = { x: d.x + d.nx * (L + 1.2), z: d.z + d.nz * (L + 1.2) }, d1 = Math.hypot(a.x - v.x, a.z - v.z);
  const [fx, fz] = fwd(v.h), rev = -(fx * d.nx + fz * d.nz) < -0.3; // (pointing away from the door: it backs in)
  const m0 = d1 * (rev ? -1.1 : 1.1), m1 = d1 * 1.1;
  const cam = garCam(p, d, L);
  f.gar.want = 1;
  start({ kind: 'driveIn', p, part, v, f, d, rev, phase: 'drive', p0: { x: v.x, z: v.z }, t0: [fx * m0, fz * m0], a, t1: [-d.nx * m1, -d.nz * m1], T1: Math.min(2.4, Math.max(0.6, d1 / 4)),
    b: { x: d.x - d.nx * (L + 1.5), z: d.z - d.nz * (L + 1.5) }, cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 1.5, lz: d.z + d.nz * 1.5 } });
  v.vx = v.vz = 0;
  return true;
}
// Just out of the garage (it's black, you're at the wheel of the car, wherever it was put): it waits behind the door,
// the door goes up, it drives out onto the street spot.
export function driveOut(p, v) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.gar?.spot;
  if (!d) return false;
  const L = v.T.len / 2, to = property.outSpot(p), s0 = { x: d.x - d.nx * (L + 0.6), z: d.z - d.nz * (L + 0.6) }, dist = Math.hypot(to.x - s0.x, to.z - s0.z), m = Math.max(4, dist * 1.1);
  const cam = garCam(p, d, L);
  f.gar.open = 0; f.gar.want = 0;
  v.x = s0.x; v.z = s0.z; v.h = d.h; v.y = d.gy + 0.02; v.speed = 0; v.vx = v.vz = 0;
  start({ kind: 'driveOut', p, v, f, d, phase: 'wait', s0, t0: [d.nx * m, d.nz * m], to, t1: [Math.sin(to.h) * m, Math.cos(to.h) * m], T: Math.min(3.2, Math.max(1.8, dist / 3.5)),
    cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 2, lz: d.z + d.nz * 2 } });
  ctx.seat(v, 0);
  C.timer = setTimeout(() => { if (C?.kind === 'driveOut') { C.phase = 'door'; C.t = 0; C.f.gar.want = 1; ctx.fade(false); } }, 80);
  return true;
}

// main.js calls these instead of the walking / driving code while a cut-scene has you: true = handled
const WALK = 2.0;
export function walk(dt) {
  const c = C; if (!c || (c.kind !== 'walkIn' && c.kind !== 'walkOut')) return false;
  c.t += dt;
  let x = c.px ?? c.from.x, z = c.pz ?? c.from.z, h = c.ph ?? c.from.h ?? 0, sp = 0;
  const toward = (tx, tz, speed) => { const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz); if (l < 1e-3) return 0; const st = Math.min(l, speed * dt); x += (dx / l) * st; z += (dz / l) * st; const want = Math.atan2(dx, dz); let dh = want - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); h += dh * Math.min(1, dt * 10); sp = speed; return l - st; };
  if (c.kind === 'walkIn') {
    if (c.phase === 'walk') {
      const left = toward(c.a.x, c.a.z, WALK);
      if (c.f?.front && (left < 1.4 || c.t > 0.4)) c.f.front.want = 1;
      if (left < 0.05 || c.t > 4) { c.phase = 'turn'; c.t = 0; }
    } else if (c.phase === 'turn') { // face the door while it finishes opening
      let dh = c.h - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); h += dh * Math.min(1, dt * 9);
      if ((!c.f?.front || c.f.front.open > 0.75) && Math.abs(dh) < 0.3) { c.phase = 'in'; c.t = 0; }
      if (c.t > 1.5) { c.phase = 'in'; c.t = 0; }
    } else if (c.phase === 'in') {
      const left = toward(c.b.x, c.b.z, WALK * 0.9);
      if (c.t > 0.45 || left < 0.2) goIn();
    } else sp = 0; // fade: stand there
  } else {
    if (c.phase === 'walk') {
      const left = toward(c.to.x, c.to.z, WALK);
      if (c.f?.front && Math.hypot(x - c.d.x, z - c.d.z) > 1.1) c.f.front.want = 0;
      if (left < 0.05 || c.t > 4) {
        c.phase = 'turn'; c.t = 0;
      }
    } else if (c.phase === 'turn') { // (let the door shut, turning to the street)
      let dh = c.to.h - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); h += dh * Math.min(1, dt * 8);
      if (c.t > 0.5 && (!c.f?.front || c.f.front.open < 0.05)) { ctx.place(x, W.groundHeight(x, z), z, c.to.h); end(c.to.h); return true; }
    }
  }
  c.px = x; c.pz = z; c.ph = h;
  ctx.pose(x, W.groundHeight(x, z), z, h, sp, dt);
  return true;
}
export function drive(v, dt) {
  const c = C; if (!c || c.v !== v) return false;
  c.t += dt;
  let x = v.x, z = v.z, h = v.h, sp = 0;
  if (c.kind === 'driveIn') {
    if (c.phase === 'drive' && c.t < c.T1) {
      const q = hermite(c.p0, c.t0, c.a, c.t1, c.t / c.T1); x = q.x; z = q.z; h = c.rev ? q.h + Math.PI : q.h; sp = (c.rev ? -q.d : q.d) / c.T1;
    } else if (c.phase === 'drive') { // through the door once it's most of the way up, slowing as it goes in
      const t2 = c.t - c.T1, wait = Math.max(0, 1.1 - c.T1), k = Math.max(0, Math.min(1, (t2 - wait) / 2.2)), e = k * (2 - k) * 0.5 + ease(k) * 0.5;
      x = c.a.x + (c.b.x - c.a.x) * e; z = c.a.z + (c.b.z - c.a.z) * e; h = c.rev ? c.d.h : c.d.h + Math.PI; sp = k < 1 ? (c.rev ? -2.5 : 2.5) : 0;
      if (k > 0.6) goIn();
    }
  } else if (c.kind === 'driveOut') {
    if (c.phase === 'door' && c.t > 0.9) { c.phase = 'drive'; c.t = 0; }
    if (c.phase === 'drive') {
      const k = Math.min(1, c.t / c.T), e = 0.3 * k * k + 0.7 * k, q = hermite(c.s0, c.t0, c.to, c.t1, e);
      x = q.x; z = q.z; h = q.h; sp = (q.d * (0.6 * k + 0.7)) / c.T;
      if (c.f?.gar && Math.hypot(x - c.d.x, z - c.d.z) > v.T.len / 2 + 1.5) c.f.gar.want = 0;
      if (k >= 1) {
        v.x = x; v.z = z; v.h = h; v.speed = 4; const [fx, fz] = fwd(h); v.vx = fx * 4; v.vz = fz * 4;
        ctx.seat(v, dt); end(h); return true;
      }
    }
  }
  v.x = x; v.z = z; v.h = h; v.y = W.groundHeight(x, z) + 0.02; v.speed = sp; v.vx = v.vz = 0;
  ctx.seat(v, dt);
  return true;
}
// the cut-scene camera: fixed out on the street, following you a little
export function cam(camera) {
  const c = C; if (!c || !c.cam) return false;
  const q = c.cam, tx = c.v ? c.v.x : (c.px ?? c.from.x), tz = c.v ? c.v.z : (c.pz ?? c.from.z), ty = (c.gy ?? c.d?.gy ?? 0) + (c.v ? 1.0 : 1.2);
  camera.position.set(q.x, q.y, q.z);
  const k = c.v ? 0.5 : 0.35; camera.lookAt(q.lx + (tx - q.lx) * k, ty, q.lz + (tz - q.lz) * k);
  return true;
}

// ---------- per frame ----------
let scanT = 0;
export function update(dt, me) {
  if (!scene) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  if ((scanT -= dt) <= 0) {
    scanT = 0.5;
    const mine = new Set();
    for (const p of property.owned()) {
      mine.add(p.id);
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < 120 && !fix.has(p.id)) fixtures(p);
      else if (d > 170 && fix.has(p.id) && C?.p !== p) dropFixtures(p.id);
    }
    for (const id of [...fix.keys()]) if (!mine.has(id) && C?.p?.id !== id) dropFixtures(id); // (sold)
  }
  for (const f of fix.values()) for (const e of [f.front, f.gar]) {
    if (!e || e.open === e.want) continue;
    const rate = e === f.front ? 1 / 0.6 : 1 / 1.2;
    e.open = e.want > e.open ? Math.min(1, e.open + dt * rate) : Math.max(0, e.open - dt * rate * 0.8);
    door(e);
  }
  if (C && (me.dead || ((C.kind === 'driveIn' || C.kind === 'driveOut') && C.phase !== 'fade' && ctx.myCar() !== C.v))) abort();
  if (C && C.kind === 'walkIn' && C.phase !== 'fade' && (me.veh || interior.room)) abort();
}
// (debug / tests) where a place's doors are
export const spots = (p) => { const f = fixtures(p); return f && { front: f.front?.spot || null, gar: f.gar?.spot || null }; };
