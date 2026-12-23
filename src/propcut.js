// Going in and out of your own place, with a short cut-scene like the mod shops' (Dain, 2026-12-08: "I want there to be
// animations when entering / exiting houses and garages just like there is for the mod shop"). Letterbox bars, the
// camera out on the street looking at the door:
//  - on foot in: you walk up to your front door, it swings open, you step in, fade, the room (property.enter);
//  - on foot out: fade in outside with the door open, you step out onto the sidewalk, the door shuts behind you;
//  - by car in: the garage door goes up while the car turns onto its line (drivepath.js: a real turning circle, backing up
//    first if it has to), it rolls into the garage you can see behind it (doorway.js), fade, your garage;
//  - by car out: the door goes up on the car standing in there, it drives out onto the street spot and it's yours again;
//  - hangars the same: the big door folds up, planes taxi in and out, a helicopter rides on a tow dolly.
// E, Space or Esc skips. Every key and click is held while it plays. The door that opens is
// the building's own (city/doors.js doorsDrawn: the very door the tile builder drew there, which used to stay shut behind
// a second one: Dain, 2026-12-22); a building without one gets a front door by the listing's door spot and a roll-up door
// on the nearest wall facing the garage spot (or a small shed beside it when there's no wall there). Others online just see you walk and drive as usual.
import * as THREE from 'three';
import * as W from './world.js';
import * as property from './property.js';
import * as interior from './interiors.js';
import { makeBox, addBoxes, removeBoxes } from './city/collide.js';
import { letterbox, rollFrame, std, tex } from './cutscene.js';
import { opening, through } from './doorway.js';
import { planIn, planOut, driver, setOn } from './drivepath.js';
import { doorsDrawn, doorsBuilt } from './city/doors.js';

// main.js fills this: { lock(): drop held keys and the mouse, fade(on), pose(x, y, z, h, speed, dt): the player on foot,
// seat(v, dt): the driver at the wheel, place(x, y, z, h), done(h): the camera back behind you facing h, myCar(),
// dead(), inside(p, part): into the room (no fade), parked(v, p, part): the car into the garage and you into the room
// (false: it couldn't) }
let scene = null, ctx = null;
export function initPropcut(s, c) { scene = s; ctx = c; }

const GW = 3.4, GH = 2.8; // the garage door opening, on a building that has none of its own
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
  if (property.isHangar(p)) { const m = property.hangarDoor(p)?.man; return m ? { ...m, h: Math.atan2(m.nx, m.nz), own: { w: 1.0, h: 2.1, col: [0.055, 0.13, 0.24], dep: 0.1 } } : null; } // (the steel door in its wall, beside the big ones)
  const [px, pz] = fwd(p.h), own = doorsDrawn('front', p.x, p.z, 11).find((d) => d.nx * px + d.nz * pz < -0.4); // (p.h faces in)
  if (own) return { ...own, h: Math.atan2(own.nx, own.nz), gy: own.y, own };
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
  const [cx, cz] = p.car, hits = [], front = frontSpot(p)?.own;
  const own = doorsDrawn('gar', cx, cz, 22).find((d) => (front && d.b === front.b) || (d.det && Math.hypot(d.x - p.x, d.z - p.z) < 22) || (!front && Math.hypot(d.x - p.x, d.z - p.z) < 14));
  if (own) return { ...own, h: Math.atan2(own.nx, own.nz), gy: own.y, own, shed: false };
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
  const free = (x, z) => { const c = W.classAt(x, z); return !solid(x, z) && W.isLand(x, z) && c !== W.C.road && c !== W.C.walk && c !== W.C.water; };
  for (const off of [5, 7, 9.5, 12, 15]) for (const a of dirs) {
    const dx = Math.sin(a), dz = Math.cos(a), ux = dz, uz = -dx, x = cx + dx * off, z = cz + dz * off;
    let ok = true, lo = 1e9, hi = -1e9;
    for (const d of [-1.5, 0.3, 3.5, 6.8, 8]) for (const s of [-3, 0, 3]) { const X = x + dx * d + ux * s, Z = z + dz * d + uz * s; if (d > 0 && !free(X, Z)) ok = false; const y = W.groundHeight(X, Z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (ok && hi - lo < 1.1) return { x, z, nx: -dx, nz: -dz, h: Math.atan2(-dx, -dz), gy: W.groundHeight(x - dx, z - dz) + 0.02, shed: true };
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
function garCam(p, d, T, S) {
  const L = T.len / 2, big = property.isHangar(p), lat = (p.car[0] - d.x) * d.nz - (p.car[1] - d.z) * d.nx, w = (T.span || T.wid) / 2;
  let best = null;
  // (a few places to stand; the one the way in or out stays furthest from, within reason, and that looks into the door)
  for (const [out, la, up] of big ? [[15 + L * 1.5, 11, 3.4], [21 + L * 1.6, 9, 4.2], [13 + L, 16, 3.4]] : [[6.5 + L * 0.8, 4.8, 2.0], [8.5 + L, 3.6, 2.2], [5.5 + L * 0.6, 6.4, 2.0], [11 + L, 5.5, 2.5]]) for (const k of [1, -1]) {
    const x = d.x + d.nx * out + d.nz * k * la, z = d.z + d.nz * out - d.nx * k * la, y = Math.max(d.gy, W.groundHeight(x, z)) + up;
    if (solid(x, z) || !W.lineOfSight(x, y, z, d.x + d.nx * 0.8, d.gy + 1.2, d.z + d.nz * 0.8)) continue;
    let m = 99; for (let i = 0; i < S.length; i += 5) m = Math.min(m, Math.hypot(S[i].x - x, S[i].z - z) - w - L * 0.5);
    const score = Math.min(m, 2.2) * 3 - out * 0.12 + (k * lat < 0 ? 0.5 : 0); if (!best || score > best.score) best = { x, y, z, score };
  }
  return best || camSide(d, big ? 24 : 6.5 + L * 0.8, big ? 11 : 4.8, big ? 4 : 2.1, lat > 0.5 ? -1 : 1);
}

// ---------- the doors ----------
const DOOR_COL = [0x5b3a26, 0x7a1f1f, 0x1f3a5a, 0x2d4a2d, 0x3a3a3a, 0xe8e4da];
function buildFront(p, d) {
  const own = d.own, w = own ? own.w : 1.0, dh = own ? own.h : 2.2, col = own?.col ? new THREE.Color(...own.col).getHex() : DOOR_COL[[...p.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 3) % DOOR_COL.length];
  // (own: shut, it's the building's own door that shows; open, that one is behind the pane)
  const o = opening(scene, { x: d.x, gy: d.gy, z: d.z, h: d.h, w, dh, kind: 'leaf', side: d.cam.side, col, glass: own?.shop, always: !own, proud: own ? 0.12 : 0.04 });
  if (!own) {
    const trim = std(0xf2efe8, 0.6); for (const s of [-1, 1]) o.add(new THREE.BoxGeometry(0.12, dh + 0.12, 0.16), trim, s * (w / 2 + 0.06), (dh + 0.12) / 2, 0.08);
    o.add(new THREE.BoxGeometry(w + 0.24, 0.14, 0.18), trim, 0, dh + 0.12, 0.09); o.add(new THREE.BoxGeometry(w + 0.5, 0.06, 0.5), std(0x9a9a94, 0.9), 0, 0.03, 0.29); // the step
  }
  return o;
}
// (T: the vehicle about to go through: a van or a pickup taller than the door gets it built that much taller)
// a stand-alone garage's lap siding and shingles (2 m of each)
const lapTex = () => rep(tex('shedlap', 64, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { const y = (i * h) / 12, q = g.createLinearGradient(0, y, 0, y + h / 12); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(0.14, 'rgba(0,0,0,.05)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, y, w, h / 12); } }));
const shingleTex = () => rep(tex('shedshingle', 256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let r = 0; r < 12; r++) for (let i = -1; i < 8; i++) { const y = (r * h) / 12, x = i * 32 + (r % 3) * 11, k = Math.abs(Math.sin(i * 12.9 + r * 78.2) * 43758.5) % 1; g.fillStyle = `rgba(0,0,0,${0.05 + k * 0.22})`; g.fillRect(x, y, 31, h / 12); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 32, 2); g.fillRect(x + 31, y, 1.5, h / 12); } }));
const rep = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function buildGarage(p, d, T) {
  if (property.isHangar(p)) {
    const o = opening(scene, { ...d, kind: null, room: 'hangar', depth: Math.max(22, (T?.len || 0) + 7), proud: 0.05 }), set = o.set;
    return { ...o, set(k) { set(k); d.set(k * k * (3 - 2 * k)); }, dispose() { d.set(0); o.dispose(); } };
  }
  // (a house, or anything with a low roof, gets a house's garage door in white trim, kept under the eaves; a big building a steel roll-up)
  const own = d.own, top = d.shed ? 9 : W.roofAt(d.x - d.nx * 0.6, d.z - d.nz * 0.6) - d.gy, low = !own && Number.isFinite(top) && top < 5.2;
  const w = Math.max(own ? own.w : GW, T ? T.wid + 0.5 : 0), dh = Math.max(own ? own.h : low ? Math.max(2.1, Math.min(2.4, top - 0.45)) : GH, T ? T.hgt + 0.25 : 0);
  const o = opening(scene, { x: d.x, gy: d.gy, z: d.z, h: d.h, w, dh, kind: own?.big ? 'roll' : own || low || d.shed ? 'section' : 'roll', room: 'garage', always: !own, proud: own ? 0.12 : 0.04, depth: Math.max(7.4, (T?.len || 0) + 2.6) });
  if (low || d.shed) { const trim = std(0xf2efe8, 0.6); for (const s of [-1, 1]) o.add(new THREE.BoxGeometry(0.14, dh + 0.14, 0.09), trim, s * (w / 2 + 0.07), (dh + 0.14) / 2, 0.045); o.add(new THREE.BoxGeometry(w, 0.14, 0.09), trim, 0, dh + 0.07, 0.045); }
  else if (!own) rollFrame(o.add, w, dh);
  let owner = null;
  if (d.shed) { // a shed round the door (walls and a roof), solid
    const half = (w + 1.7) / 2, wall = dh + 0.42, D = 7.6, rise = half * 0.5, side = new THREE.MeshStandardMaterial({ map: lapTex(), color: 0xe6e1d4, roughness: 0.85 }), roof = new THREE.MeshStandardMaterial({ map: shingleTex(), color: 0x6b625c, roughness: 0.95 }), trim = std(0xf2efe8, 0.6);
    const body = new THREE.ExtrudeGeometry(new THREE.Shape([[-half, -0.8], [half, -0.8], [half, wall], [0, wall + rise], [-half, wall]].map((q) => new THREE.Vector2(...q))), { depth: D, bevelEnabled: false }), bp = body.attributes.position; for (let i = 0; i < bp.count; i++) body.attributes.uv.setXY(i, bp.getX(i) + bp.getZ(i), bp.getY(i) * 0.7); o.add(body, side, 0, 0, -D - 0.02);
    const sl = Math.hypot(half, rise) + 0.42, tilt = Math.atan2(rise, half), sheet = new THREE.BoxGeometry(sl, 0.1, D + 0.7), uv = sheet.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * (D / 2), uv.getX(i) * (sl / 2));
    for (const e of [-1, 1]) { const r = o.add(sheet, roof, e * (sl / 2) * Math.cos(tilt), wall + rise - (sl / 2) * Math.sin(tilt) + 0.06, -D / 2); r.rotation.z = -e * tilt; const f = o.add(new THREE.BoxGeometry(sl, 0.17, 0.05), trim, e * (sl / 2) * Math.cos(tilt), wall + rise - (sl / 2) * Math.sin(tilt) + 0.02, 0.345); f.rotation.z = -e * tilt; o.add(new THREE.BoxGeometry(0.1, wall, 0.06), trim, e * (half - 0.05), wall / 2, 0.02); }
    o.add(new THREE.BoxGeometry(w + 0.7, 0.5, 2.4), std(0xb9b6ae, 0.95), 0, -0.235, 1.15); // the apron
    owner = `propshed_${p.id}`; const c = Math.cos(d.h), n = Math.sin(d.h);
    addBoxes(owner, [makeBox(d.x - d.nx * 3.5, d.z - d.nz * 3.5, c, -n, (w + 1.7) / 2, 3.7, d.gy - 1, dh + 2)]);
  }
  return { ...o, dispose() { o.dispose(); if (owner) removeBoxes(owner); } };
}
// the garage door made ready for this vehicle (rebuilt only if it doesn't fit the one that's there)
function readyFor(f, T) {
  const e = f.gar, m = e.mesh, big = property.isHangar(f.p); if (e.T === T || (!big && e.T === undefined && T.wid + 0.45 < m.w && T.hgt + 0.2 < m.dh && T.len + 2.6 < 7.4)) return;
  m.dispose(); e.T = T; e.mesh = buildGarage(f.p, e.spot, T); e.shown = -1; door(e);
}
// per owned place near you: { front: { spot, mesh, open, want }, gar: { ... } }
const fix = new Map();
function door(e) { if (e && e.mesh && e.open !== e.shown) { e.mesh.set(e.open); e.shown = e.open; } }
function fixtures(p) {
  let f = fix.get(p.id);
  if (f) return f;
  const near = [[p.x, p.z], ...(p.car ? [p.car] : [])].flatMap(([x, z]) => [[x - 14, z - 14], [x + 14, z - 14], [x - 14, z + 14], [x + 14, z + 14]]);
  if (near.some(([x, z]) => W.tiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`) !== doorsBuilt(x, z) || !W.tiles.has(`${Math.floor(p.x / 200)}_${Math.floor(p.z / 200)}`))) return null; // (its buildings aren't built in full yet: which door is the real one isn't known)
  f = { p, front: null, gar: null };
  const fs = frontSpot(p);
  if (fs) { const deep = (fs.own?.dep || 0) > 1.5; fs.cam = deep ? camSide(fs, 6.4, 1.1, 2.1) : camSide(fs, 4.4, 2.6, 1.7); /* (a porch: from out in front, between its posts) */ f.front = { spot: fs, mesh: buildFront(p, fs), open: 0, want: 0, shown: -1 }; door(f.front); }
  if (property.isHangar(p)) {
    const hd = property.hangarDoor(p); if (!hd) return null; // (its building isn't in yet)
    f.gar = { spot: hd, mesh: buildGarage(p, hd), open: 0, want: 0, shown: -1 }; door(f.gar);
  } else if (property.hasGarage(p) && p.car && W.tiles.has(`${Math.floor(p.car[0] / 200)}_${Math.floor(p.car[1] / 200)}`)) {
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

// the tow dolly a helicopter rides through the hangar door on, with its little tug
let dolly = null;
function dollyFor(v) {
  const g = new THREE.Group(), L = v.T.len, y = std(0xd9a520, 0.55, 0.2), k = std(0x26282b, 0.8), add = (geo, m, x, yy, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.castShadow = o.receiveShadow = true; g.add(o); };
  const w = Math.min(2.6, v.T.wid + 0.3), l = Math.min(4.4, L * 0.42);
  add(new THREE.BoxGeometry(w, 0.1, l), y, 0, 0.2, 0.2); for (const s of [-1, 1]) for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14).rotateZ(Math.PI / 2), k, s * (w / 2 - 0.1), 0.13, 0.2 + e * (l / 2 - 0.3));
  const tz = -0.2 - l / 2 - 1.4; add(new THREE.BoxGeometry(0.07, 0.07, 1.3), k, 0, 0.2, tz + 0.9); // (the tug behind it, under the tail boom)
  add(new THREE.BoxGeometry(0.95, 0.32, 1.1), y, 0, 0.36, tz); add(new THREE.BoxGeometry(0.6, 0.12, 0.35), k, 0, 0.58, tz - 0.2); for (const s of [-1, 1]) for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 14).rotateZ(Math.PI / 2), k, s * 0.48, 0.17, tz + e * 0.34);
  scene.add(g); return g;
}
const LIFT = 0.24;
function carry(c) { // each frame: the vehicle and whoever's in it go through the opening
  const v = c.v; if (v) { through(v.mesh, true); if (v.T.heli) { dolly ||= dollyFor(v); dolly.position.set(v.x, v.y - LIFT + 0.0, v.z); dolly.rotation.y = v.h; through(dolly, true); } }
  through(ctx.body(), true);
}
function release(c) {
  if (c?.v) through(c.v.mesh, false); through(ctx.body(), false);
  if (dolly) { through(dolly, false); scene.remove(dolly); dolly.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); dolly = null; }
}
const lift = (v) => (v.T.heli ? LIFT : 0.02);
function start(c) { C = { t: 0, ...c }; ctx.lock(); letterbox(true); }
function end(h) {
  const c = C; C = null; letterbox(false); release(c);
  if (h !== undefined) ctx.done(h);
  if (c?.f?.front) c.f.front.want = 0;
  if (c?.f?.gar && c.kind !== 'driveOut') c.f.gar.want = 0;
}
// something went wrong (you died, lost the car): out of the cut-scene, nothing stuck
function abort() {
  if (!C) return;
  const c = C; C = null; clearTimeout(c.timer); clearTimeout(c.cut); letterbox(false); ctx.fade(false); release(c);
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
        C = null; letterbox(false); release(c); ctx.done(d.h); ctx.fade(false); if (c.f?.gar) c.f.gar.want = 0;
        return;
      }
    } else ctx.inside(c.p, c.part, c.guest);
    if (c.f?.front) { c.f.front.want = 0; c.f.front.open = 0; }
    if (c.f?.gar) { c.f.gar.want = 0; c.f.gar.open = 0; }
    C = null; letterbox(false); release(c);
    setTimeout(() => ctx.fade(false), 120);
  }, 380);
}
function skip() {
  const c = C; if (!c) return;
  if (c.kind === 'walkIn' || c.kind === 'driveIn') { goIn(); return; }
  if (c.phase === 'wait') return; // (still black)
  if (c.kind === 'walkOut') { ctx.place(c.to.x, c.to.y, c.to.z, c.to.h); if (c.f?.front) c.f.front.open = c.f.front.want = 0; end(c.to.h); return; }
  if (c.kind === 'driveOut') {
    const v = c.v; setOn(v, c.J.finish(), c.d, W.groundHeight); v.speed = 0;
    ctx.seat(v, 0);
    if (c.f?.gar) c.f.gar.open = c.f.gar.want = 0;
    end(v.h);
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
const deepOf = (T) => T.len / 2 + (T.plane || T.heli ? 2.6 : 1.3); // (how far in its middle comes to rest)
export function driveIn(p, part, v) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.gar?.spot;
  if (!d) return false;
  readyFor(f, v.T); const m = f.gar.mesh, D = { ...d, w: m.w };
  const way = planIn(v, D, deepOf(v.T), solid), v0 = way.cut ? 0 : Math.max(0, v.speed || 0), cam = garCam(p, d, v.T, way.S);
  start({ kind: 'driveIn', p, part, v, f, d: D, phase: way.cut ? 'cut' : 'drive', cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 1.5, lz: d.z + d.nz * 1.5 },
    J: driver(way.S, v.T, D, () => f.gar.open, { into: true, stop: true, v0, slow: v.T.heli ? 2.2 : 0 }) });
  if (way.cut) { const c = C; ctx.fade(true); c.cut = setTimeout(() => { if (C !== c) return; c.phase = 'drive'; f.gar.want = 1; ctx.fade(false); }, 360); } // (no room to turn round: straight to it lined up)
  else f.gar.want = 1;
  v.vx = v.vz = 0;
  ctx.clear?.(d.x + d.nx * (v.T.len / 2 + 3), d.z + d.nz * (v.T.len / 2 + 3), d.h, { len: v.T.len + 6, wid: v.T.wid + 0.6 }, v);
  return true;
}
// Just out of the garage (it's black, you're at the wheel of the car, wherever it was put): it stands in there behind the
// door, the door goes up, it drives out onto the street spot.
export function driveOut(p, v) {
  if (C || !scene) return false;
  const f = fixtures(p), d = f?.gar?.spot;
  if (!d) return false;
  readyFor(f, v.T); const m = f.gar.mesh, D = { ...d, w: m.w }, S = planOut(v.T, D, deepOf(v.T) - 0.3, property.outSpot(p), (x, z) => solid(x, z) || !W.isLand(x, z)), cam = garCam(p, d, v.T, S);
  f.gar.open = 0; f.gar.want = 0;
  start({ kind: 'driveOut', p, v, f, d: D, phase: 'wait', J: driver(S, v.T, D, () => f.gar.open, { slow: v.T.heli ? 2.2 : 0 }), cam: { x: cam.x, y: cam.y, z: cam.z, lx: d.x + d.nx * 2, lz: d.z + d.nz * 2 } });
  setOn(v, C.J.step(0), D, W.groundHeight, lift(v)); v.speed = 0;
  ctx.seat(v, 0); ctx.clear?.(d.x + d.nx * (v.T.len / 2 + 3), d.z + d.nz * (v.T.len / 2 + 3), d.h, { len: v.T.len + 6, wid: v.T.wid + 0.6 }, v);
  C.timer = setTimeout(() => { if (C?.kind === 'driveOut') { C.phase = 'drive'; C.t = 0; C.f.gar.want = 1; ctx.fade(false); } }, 80);
  return true;
}

// main.js calls these instead of the walking / driving code while a cut-scene has you: true = handled
// (up the step onto the porch of a house's own door)
function floorAt(c, x, z) {
  const g = W.groundHeight(x, z), d = c.d; if (!d) return g;
  const out = (x - d.x) * d.nx + (z - d.z) * d.nz, dep = d.own?.dep || 0.1, run = Math.max(0.45, d.own?.run || 0), k = Math.max(0, Math.min(1, (dep + run - out) / run)); return g + (Math.max(g, d.gy) - g) * k;
}
const WALK = 2.0;
export function walk(dt) {
  const c = C; if (!c || (c.kind !== 'walkIn' && c.kind !== 'walkOut')) return false;
  c.t += dt;
  through(ctx.body(), true);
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
  ctx.pose(x, floorAt(c, x, z), z, h, sp, dt);
  return true;
}
export function drive(v, dt) {
  const c = C; if (!c || c.v !== v) return false;
  c.t += dt;
  const J = c.J; if (c.phase === 'drive') J.step(dt); else J.step(0);
  if (c.phase !== 'cut') setOn(v, J, c.d, W.groundHeight, lift(v)); else v.speed = 0;
  ctx.seat(v, dt); carry(c);
  if (c.phase === 'drive') {
    const back = J.out < -v.T.len / 2 - 0.35; // (all of it in: the door comes down behind)
    if (c.kind === 'driveIn') { if (back) c.f.gar.want = 0; if (J.done || c.t > 24) { c.rest = (c.rest || 0) + dt; if (c.rest > 0.35) goIn(); } }
    else { if (J.out > v.T.len / 2 + 0.8) c.f.gar.want = 0; if (J.done) { const [fx, fz] = fwd(v.h), s = v.T.plane || v.T.heli ? 0 : Math.max(2, J.v); v.speed = s; v.vx = fx * s; v.vz = fz * s; v.y = W.groundHeight(v.x, v.z) + 0.02; end(v.h); } }
  }
  return true;
}
// the cut-scene camera: fixed out on the street, following you a little
export function cam(camera) {
  const c = C; if (!c || !c.cam) return false;
  const q = c.cam, tx = c.v ? c.v.x : (c.px ?? c.from.x), tz = c.v ? c.v.z : (c.pz ?? c.from.z), ty = (c.gy ?? c.d?.gy ?? 0) + (c.v ? 1.0 : 1.2);
  camera.position.set(q.x, q.y, q.z);
  const far = Math.hypot(tx - q.lx, tz - q.lz), k = c.v ? 0.5 : 0.35 * Math.min(1, 4 / (far || 1)); camera.lookAt(q.lx + (tx - q.lx) * k, ty, q.lz + (tz - q.lz) * k);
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
    if (!e) continue;
    if (e.open === e.want) { door(e); continue; } // (set straight to shut under a fade or a skip: it still has to be drawn shut; it stayed hanging open, 2026-12-23)
    const rate = e === f.front ? 1 / 0.6 : property.isHangar(f.p) ? 1 / 3.4 : 1 / 1.7;
    e.open = e.want > e.open ? Math.min(1, e.open + dt * rate) : Math.max(0, e.open - dt * rate * 0.8);
    door(e);
  }
  if (C && (me.dead || ((C.kind === 'driveIn' || C.kind === 'driveOut') && C.phase !== 'fade' && ctx.myCar() !== C.v))) abort();
  if (C && C.kind === 'walkIn' && C.phase !== 'fade' && (me.veh || interior.room)) abort();
}
// (debug / tests) where a place's doors are
export const spots = (p) => { const f = fixtures(p); return f && { front: f.front?.spot || null, gar: f.gar?.spot || null }; };
export function show(p, k) { const f = fixtures(p); if (!f) return null; for (const e of [f.front, f.gar]) if (e) { e.open = e.want = k; door(e); } const g = f.gar && garCam(p, f.gar.spot, { len: 4.6, wid: 1.8 }, []); return { front: f.front && { ...f.front.spot.cam, tx: f.front.spot.x, tz: f.front.spot.z, gy: f.front.spot.gy }, gar: g && { ...g, tx: f.gar.spot.x, tz: f.gar.spot.z, gy: f.gar.spot.gy } }; }
