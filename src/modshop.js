// Drive-in mod shops, Los Santos Customs style (Dain, 2026-12-08: "make all mechanic shops work and have it when you
// pull up with your car the garage opens up and you drive in"). Every real car repair / tyre shop on the map (OSM, with
// parody names for the national chains) plus Arnett Auto has a roll-up door on its building, on the face that looks
// onto its lot / street (tools/plan-modshops.mjs picks it). Pull up to the door, facing it: the door rolls up, the car
// rolls in on its own (camera outside), fade, and you're in a workshop built in code out of sight under the street (the
// property rooms' trick, through interiors.enterOwn) with the car on a turntable and the mod menu (garage.js) open.
// Leaving the menu: fade, the door rolls up and the car drives out onto the lot facing away from the building.
// Wanted: the door stays shut while the cops can see you; go in once they've lost sight of you and a respray
// (any paint) clears the stars, like GTA. Police and emergency vehicles, aircraft and boats aren't serviced; your own
// tank and a semi are (Dain, 2026-12-17), through a door built taller where the building is tall enough (doorSize).
// A jet gets its mods in your hangar (property.js, Customize at the jet).
import * as THREE from 'three';
import * as W from './world.js';
import * as ui from './ui.js';
import * as interior from './interiors.js';
import { makeVehicle, V } from './vehicles.js';
import { freeCarMesh } from './carmodel.js';
import { makeBox, addBoxes, removeBoxes } from './city/collide.js';
import { wanted, resetWanted, copSees } from './wanted.js';
import { letterbox, rollDoor, slatTex } from './cutscene.js';
import { MODSHOP_DOORS } from './city/shopdoors.js';

// the doors: city/shopdoors.js (plain data, also read by the tile builder to keep the lot in front clear)
const SHOPS = MODSHOP_DOORS;
// the door opening (a bus, a garbage truck or a tank fits; a combine doesn't). A semi needs more height: where the
// building's roof allows it (all but a few, measured 2026-12-17) the door is built up to TALL_H high (s.dh).
const DW = 4.2, DH = 3.7, TALL_H = 4.4;
export const shops = SHOPS.map(([name, x, z, h, model], i) => ({ i, name, x, z, h, nx: Math.sin(h), nz: Math.cos(h), model: !!model, door: null, open: 0, want: 0, dw: DW, dh: DH }));
const DEPTH = 420; // the workshop is built this far under the door (property rooms: 400)
// each player's workshop sits on its own level (10 m apart, from their id), so two players in the same shop don't
// share one turntable: the other car is a floor or two away, out of sight and out of reach (Dain 2026-12-10)
const LEVELS = 24, LEVEL_H = 10;
const level = () => { const id = String(ctx?.uid?.() || ''); let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h >>> 0) % LEVELS; };
const NEAR = 220, FAR = 280; // doors are built within NEAR m and dropped past FAR

// main.js fills this: { open(v, o): the mod menu (garage.openModShop with the game paused), lock(): drop held keys and
// the mouse, fade(on), seat(v, dt): sit the driver in the car, camYaw(h), outside(o | null): where a save puts you while
// you're in, place(x, y, z, h): on foot there (the car was sold) }
let scene = null, ctx = null;
export function initModshop(s, c) { scene = s; ctx = c; }

// ---------- what may go in ----------
function refuse(v, s) {
  const T = v.T;
  if (T.police || T.siren) return "Emergency vehicles can't be modded";
  if (T.plane || T.heli || T.boat) return T.jet ? 'Jets get their mods in your hangar' : null; // (no door for those at all)
  if (T.mil && v.personal === undefined) return "This shop won't touch stolen military hardware";
  // (the drive in is scripted square through the middle of the door, so a few cm a side is room enough; the roller
  // drum hangs 0.34 m into the top of the opening)
  if (T.hgt > s.dh - 0.3 || T.wid > s.dw - 0.4) return T.hgt > DH - 0.3 ? "That's too tall for this shop's door: try another shop" : "That won't fit through the door";
  if (v.exploded) return null;
  return '';
}
const fwd = (h) => [Math.sin(h), Math.cos(h)];

// ---------- shared looks ----------
const M = new Map();
const mk = (key, f) => { let o = M.get(key); if (!o) { o = f(); M.set(key, o); } return o; };
function tex(key, w, h, draw, rep) {
  return mk('t' + key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
}
const std = (c, r = 0.7, m = 0) => mk(`s${c}_${r}_${m}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
const basic = (c) => mk(`b${c}`, () => new THREE.MeshBasicMaterial({ color: c }));
const ACCENT = [0x1f6fd1, 0xd23a2a, 0x1f9d55, 0xe0a21b, 0x7b3fc4, 0x1aa0a8];
const accentOf = (s) => (s.name === 'Arnett Auto' ? 0x1f6fd1 : ACCENT[[...s.name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % ACCENT.length]);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
function signTex(s, big) {
  const a = accentOf(s);
  return tex(`sign_${s.name}_${big ? 1 : 0}`, big ? 1024 : 512, big ? 256 : 64, (g, w, h) => {
    g.fillStyle = hex(a); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h * 0.82, w, h * 0.18);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = big ? 110 : 40; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
    while (g.measureText(s.name.toUpperCase()).width > w * 0.92 && fs > 10) { fs -= 2; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; }
    g.fillText(s.name.toUpperCase(), w / 2, big ? h * 0.4 : h * 0.44);
    if (big) { g.font = '700 38px Arial, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText('CUSTOMS  ·  REPAIR  ·  PAINT  ·  TIRES', w / 2, h * 0.76); }
  });
}
// where to stop: a soft blue box with chevrons on the lot in front of the door
const padMat = () => mk('pad', () => new THREE.MeshBasicMaterial({ map: tex('pad', 128, 192, (g, w, h) => {
  g.strokeStyle = 'rgba(90,170,255,.9)'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = 'rgba(90,170,255,.55)'; for (let k = 0; k < 3; k++) { const y = 30 + k * 40; g.beginPath(); g.moveTo(w * 0.25, y + 26); g.lineTo(w * 0.5, y); g.lineTo(w * 0.75, y + 26); g.lineTo(w * 0.75, y + 38); g.lineTo(w * 0.5, y + 12); g.lineTo(w * 0.25, y + 38); g.fill(); }
}), transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));

// ---------- the door on the building ----------
// how far the door spot is in front of (+) or behind (-) its footprint wall (`off`): plan-modshops.mjs puts it on the wall to
// within about 6 cm, and a door a few cm behind it sank its dark opening into the wall (the curtain flickered on it);
// `l` / `r`: how far that wall runs on each side of the door
function wallOffset(s) {
  if (s.model) return { off: 0, l: Infinity, r: Infinity }; // (a region model: the spot was placed on the model's own facade)
  let best = null;
  for (const f of W.footprintsNear(s.x, s.z, 12)) {
    const n = f.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = f[i * 2], az = f[i * 2 + 1], L = Math.hypot(f[j * 2] - ax, f[j * 2 + 1] - az); if (L < 2) continue;
      const ux = (f[j * 2] - ax) / L, uz = (f[j * 2 + 1] - az) / L;
      if (Math.abs(ux * s.nx + uz * s.nz) > 0.1) continue; // (a wall the door faces out of runs across its heading)
      const t = (s.x - ax) * ux + (s.z - az) * uz; if (t < -0.5 || t > L + 0.5) continue;
      // square to the wall itself, out the side the door faces (measured along the door's heading from the wall's corner,
      // a long wall a fraction of a degree off picked up t x sin(angle): 8 cm at Lindquist Ford, the door behind the wall)
      const wn = uz * s.nx - ux * s.nz > 0 ? 1 : -1, off = ((s.x - ax) * uz - (s.z - az) * ux) * wn;
      // how much of this wall runs on each side of the door, along the door's own left-right (+x: (nz, -nx))
      const along = ux * s.nz - uz * s.nx > 0;
      if (Math.abs(off) < 0.5 && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, r: along ? L - t : t, l: along ? t : L - t };
    }
  }
  return best ?? { off: 0, l: Infinity, r: Infinity };
}
// how tall the door is built: a tall one (for a semi) where the building behind it is tall enough for the frame, the
// steel panel and the sign over it (their top is 0.6 m over the opening) to stay 0.4 m under its roof
function doorSize(s, gy, shed) {
  if (shed) return [DW, TALL_H]; // (our own little shed: built round whatever door it has)
  if (s.model) return [DW, DH]; // (a region model's facade: its windows and signs are drawn round the usual door)
  const roof = W.roofAt(s.x - s.nx * 1.2, s.z - s.nz * 1.2) - gy;
  return [DW, Number.isFinite(roof) ? Math.max(DH, Math.min(TALL_H, Math.floor((roof - 1.0) * 10) / 10)) : DH];
}
function buildDoor(s) {
  const wo = wallOffset(s), k = 0.02 - wo.off, x = s.x + s.nx * k, z = s.z + s.nz * k; // the door's back 2 cm proud of the wall
  const gy = W.groundHeight(s.x + s.nx * 1.5, s.z + s.nz * 1.5), shed = !s.model && W.buildingKindAt(s.x - s.nx * 1.2, s.z - s.nz * 1.2) < 0;
  const [DW, DH] = doorSize(s, gy, shed); s.dw = DW; s.dh = DH; // (this door's own opening: the names shadow the defaults below)
  const d = rollDoor(scene, x, gy, z, s.h, DW, DH), add = d.add;
  // a plain steel panel on the wall round the opening, up to the top of the frame: the building's own wall has painted
  // windows and storefronts, and they showed round the frame and through the gaps beside the curtain (kept within
  // the wall's ends, so it never hangs past a corner)
  const side = DW / 2 + 0.3 + 0.8, pl = Math.max(DW / 2 + 0.3, Math.min(side, wo.l - 0.05)), pr = Math.max(DW / 2 + 0.3, Math.min(side, wo.r - 0.05));
  add(new THREE.BoxGeometry(pl + pr, DH + 0.85, 0.06), std(0x5b6168, 0.75, 0.25), (pr - pl) / 2, (DH + 0.85) / 2 - 0.3, -0.015); // (its top 5 cm under the header's)
  const sign = add(new THREE.PlaneGeometry(DW + 0.4, 0.5), new THREE.MeshBasicMaterial({ map: signTex(s, false) }), 0, DH + 0.3, 0.265); sign.castShadow = false;
  const pad = add(new THREE.PlaneGeometry(3.4, 5.2).rotateX(-Math.PI / 2), padMat(), 0, 0.06, 3.4); pad.receiveShadow = false;
  // no building there in the end (a walk-in store's lot took it): a small garage shed round the door, with walls
  let owner = null;
  if (shed) {
    add(new THREE.BoxGeometry(DW + 2.4, DH + 1.2, 7), std(0x8e959b, 0.85), 0, (DH + 1.2) / 2, -3.52);
    owner = `modshop_${s.i}`; const c = Math.cos(s.h), n = Math.sin(s.h);
    addBoxes(owner, [makeBox(s.x - s.nx * 3.5, s.z - s.nz * 3.5, c, -n, (DW + 2.4) / 2, 3.5, gy - 1, DH + 2.2)]);
  }
  return { ...d, owner };
}
function dropDoor(s) {
  const d = s.door; if (!d) return;
  d.dispose(); if (d.owner) removeBoxes(d.owner);
  s.door = null;
}
function setOpen(s) { s.door?.set(s.open); }

// ---------- the workshop ----------
const RW = 22, RD = 20, RH = 6;
function buildShop(s, v) {
  const gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z), y = gy - DEPTH - level() * LEVEL_H, a = accentOf(s);
  const g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = s.h + Math.PI; // local +z: the way the car faces, the door behind it
  const add = (geo, m, x, yy, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.castShadow = false; o.receiveShadow = true; p.add(o); return o; };
  const box = (sx, sy, sz, x, yy, z, m, p) => add(new THREE.BoxGeometry(sx, sy, sz), m, x, yy, z, p);
  // shell: a dark speckled epoxy floor, panelled walls with a shop-colour band and LED strips, a dark ceiling with
  // roof trusses and light panels (no extra lamps: a new light would recompile every material, so the glow is drawn)
  const floor = mk('floor2', () => { const t = tex('floor2', 512, 512, (c, w, h) => {
    c.fillStyle = '#3a3f46'; c.fillRect(0, 0, w, h);
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 2600; k++) { const v = rnd(); c.fillStyle = v < 0.45 ? 'rgba(20,22,26,.55)' : v < 0.85 ? 'rgba(120,128,138,.45)' : 'rgba(200,205,212,.5)'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h); // saw cuts every 4 m
  }, true); t.repeat.set(RW / 4, RD / 4); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.25 }); });
  box(RW, 0.2, RD, 0, -0.1, 0, floor);
  const wallM = mk(`wall2${a}`, () => { const t = tex(`wall2${a}`, 256, 256, (c, w, h) => {
    c.fillStyle = '#4a5058'; c.fillRect(0, 0, w, h * 0.6); // upper: dark steel panels
    for (let x = 0; x < w; x += 64) { c.fillStyle = '#3c4148'; c.fillRect(x, 0, 2, h * 0.6); c.fillStyle = '#596069'; c.fillRect(x + 2, 0, 1, h * 0.6); }
    for (let y = 0; y < h * 0.6; y += 52) { c.fillStyle = '#3c4148'; c.fillRect(0, y, w, 2); }
    c.fillStyle = hex(a); c.fillRect(0, h * 0.6, w, h * 0.12); // the shop's colour
    c.fillStyle = 'rgba(255,255,255,.18)'; for (let x = -h; x < w; x += 28) { c.beginPath(); c.moveTo(x, h * 0.72); c.lineTo(x + 14, h * 0.72); c.lineTo(x + 14 + h * 0.12, h * 0.6); c.lineTo(x + h * 0.12, h * 0.6); c.fill(); }
    c.fillStyle = '#23262b'; c.fillRect(0, h * 0.72, w, h * 0.28); // lower: diamond plate
    c.fillStyle = 'rgba(160,168,178,.35)'; for (let y = h * 0.72 + 4; y < h; y += 8) for (let x = (y / 8 % 2) * 6; x < w; x += 12) c.fillRect(x, y, 5, 2);
    c.fillStyle = '#8a9099'; c.fillRect(0, h * 0.72, w, 2);
  }, true); t.repeat.set(5, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3 }); });
  for (const [sx, sz, x, z] of [[RW, 0.3, 0, -RD / 2], [RW, 0.3, 0, RD / 2], [0.3, RD, -RW / 2, 0], [0.3, RD, RW / 2, 0]]) box(sx, RH, sz, x, RH / 2, z, wallM);
  box(RW, 0.2, RD, 0, RH + 0.1, 0, std(0x1c1e22, 0.9));
  const glowA = basic(a), white = basic(0xf4f8ff);
  // LED strips along the top of the walls and at the foot of them, in the shop colour
  for (const [sx, sz, x, z] of [[RW - 0.4, 0.04, 0, -RD / 2 + 0.17], [RW - 0.4, 0.04, 0, RD / 2 - 0.17], [0.04, RD - 0.4, -RW / 2 + 0.17, 0], [0.04, RD - 0.4, RW / 2 - 0.17, 0]]) {
    box(sx, 0.06, sz, x, RH - 0.35, z, glowA); box(sx, 0.04, sz, x, 0.05, z, glowA);
  }
  // roof trusses and light panels
  const steel = std(0x2b2f35, 0.5, 0.6);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) { box(0.18, 0.5, RD - 0.4, x, RH - 0.3, 0, steel); box(0.1, 0.1, RD - 0.4, x, RH - 0.58, 0, steel); }
  for (const x of [-5, 0, 5]) for (const z of [-6, -1, 4]) { box(2.8, 0.06, 0.55, x, RH - 0.12, z, steel); box(2.6, 0.04, 0.4, x, RH - 0.16, z, white); }
  // bay lines and the turntable's hazard ring
  const line = std(0xe0b416, 0.6);
  for (const x of [-4.2, 4.2]) box(0.12, 0.01, RD - 2, x, 0.006, 0, line);
  box(8.4, 0.01, 0.12, 0, 0.006, RD / 2 - 1, line);
  // the turntable the car stands on: a dark plate with tread rings, a glowing shop-colour rim and a halo on the floor,
  // a pool of light round it and a lighting rig over it
  const r = Math.max(3, v.T.len * 0.58);
  const plate = mk('plate', () => new THREE.MeshStandardMaterial({ map: tex('plate', 256, 256, (c, w, h) => {
    c.fillStyle = '#2b2f35'; c.fillRect(0, 0, w, h);
    for (let k = 1; k < 9; k++) { c.strokeStyle = k % 2 ? 'rgba(0,0,0,.45)' : 'rgba(150,158,168,.25)'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, k * 14, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = '#9aa1aa'; c.beginPath(); c.arc(w / 2, h / 2, 10, 0, Math.PI * 2); c.fill();
  }), roughness: 0.3, metalness: 0.65 }));
  add(new THREE.CylinderGeometry(r, r, 0.1, 64, 1, true), std(0x22252a, 0.4, 0.6), 0, 0.05, 0);
  add(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), plate, 0, 0.1, 0);
  add(new THREE.TorusGeometry(r, 0.06, 8, 96).rotateX(Math.PI / 2), glowA, 0, 0.1, 0);
  const halo = mk(`halo${a}`, () => new THREE.MeshBasicMaterial({ map: tex('halo', 128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.15, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), color: a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  add(new THREE.PlaneGeometry(r * 2.9, r * 2.9).rotateX(-Math.PI / 2), halo, 0, 0.012, 0);
  const pool = mk('pool', () => new THREE.MeshBasicMaterial({ map: tex('pool', 128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  add(new THREE.PlaneGeometry(r * 2.2, r * 2.2).rotateX(-Math.PI / 2), pool, 0, 0.11, 0);
  g.updateMatrixWorld(true);
  // lighting rig: a square truss over the turntable with spots aimed in
  const rig = r + 0.6, truss = std(0x8e959e, 0.35, 0.8);
  for (const k of [-1, 1]) { box(rig * 2, 0.16, 0.16, 0, RH - 1.1, k * rig, truss); box(0.16, 0.16, rig * 2, k * rig, RH - 1.1, 0, truss); }
  for (const [x, z] of [[-rig, -rig], [rig, -rig], [-rig, rig], [rig, rig]]) box(0.05, 0.9, 0.05, x, RH - 0.6, z, truss);
  const can = std(0x15171a, 0.5, 0.5), lens = basic(0xfff3d6);
  for (const [x, z] of [[-rig, 0], [rig, 0], [0, -rig], [0, rig], [-rig, -rig], [rig, rig], [-rig, rig], [rig, -rig]]) {
    const o = new THREE.Group(); o.position.set(x, RH - 1.35, z); g.add(o); o.updateMatrixWorld(true); o.lookAt(g.localToWorld(new THREE.Vector3(0, 0.8, 0)));
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 12).rotateX(Math.PI / 2), can, 0, 0, 0, o); add(new THREE.CircleGeometry(0.15, 12), lens, 0, 0, 0.215, o);
  }
  // the door you came in by (inside face) and the big sign on the wall the car looks at
  const dw = s.dw || DW, dh = s.dh || DH; // (this shop's own door)
  const slat = mk(`slatM${dh}`, () => { const t = slatTex().clone(); t.needsUpdate = true; t.userData.keep = true; t.repeat.set(dw / 2, dh / 0.25 / 4); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.35 }); });
  add(new THREE.PlaneGeometry(dw, dh), slat, 0, dh / 2, -RD / 2 + 0.16);
  for (const sx of [-1, 1]) box(0.3, dh + 0.3, 0.2, sx * (dw / 2 + 0.15), (dh + 0.3) / 2, -RD / 2 + 0.2, std(0xe0b416, 0.6));
  add(new THREE.PlaneGeometry(9, 2.25).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: signTex(s, true) }), 0, 4.1, RD / 2 - 0.16);
  // left: a two-post lift with a car up on it
  const post = std(0xc62828, 0.5, 0.3);
  const LX = -7.9; // (its middle: far enough out that the camera circling a semi or a tank on the turntable passes inside its posts)
  for (const pz of [-1, 1]) { box(0.38, 4.4, 0.38, LX + pz * 1.75, 2.2, -1, post); box(0.12, 0.08, 1.8, LX + pz * 1.15, 1.62, -1, std(0x333333, 0.5, 0.5)); }
  box(3.9, 0.2, 0.3, LX, 4.35, -1, post);
  const showTi = [V.MUSCLE, V.SPORTS, V.SUV, V.HATCH, V.PICKUP][s.i % 5], show = makeVehicle(`modshow_${s.i}`, showTi, [0x2d2d2d, 0xe8e8e8, 0x9a1c1c, 0x1c3f9a][s.i % 4], { x: 0, z: 0, h: 0 });
  g.updateMatrixWorld(true); show.mesh.position.copy(g.localToWorld(new THREE.Vector3(LX, 1.68, -1))); show.mesh.rotation.y = g.rotation.y;
  show.mesh.traverse((o) => { o.castShadow = false; }); scene.add(show.mesh);
  // right wall: tool chests, a bench, the tyre rack; oil drums and a compressor in the corners
  const red = std(0xb3261e, 0.35, 0.4), drawers = mk('drawers', () => new THREE.MeshStandardMaterial({ map: tex('drawers', 64, 64, (c, w, h) => { c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { c.fillStyle = '#7d1913'; c.fillRect(0, k * 11 + 9, w, 2); c.fillStyle = '#d9d9d9'; c.fillRect(w * 0.3, k * 11 + 4, w * 0.4, 2); } }), roughness: 0.35, metalness: 0.4 }));
  for (let k = 0; k < 3; k++) { const z = -7 + k * 1.9; const o = box(0.65, 1.05, 1.7, RW / 2 - 0.6, 0.53, z, drawers); o.rotation.y = 0; box(0.55, 0.45, 1.6, RW / 2 - 0.6, 1.3, z, red); }
  box(0.9, 0.08, 3.2, RW / 2 - 0.65, 0.95, 0.6, std(0x6b4a2f, 0.7)); for (const z of [-0.8, 2]) box(0.08, 0.92, 0.08, RW / 2 - 0.65, 0.46, z, std(0x444444, 0.5, 0.5));
  box(0.25, 0.25, 0.4, RW / 2 - 0.65, 1.12, 1.4, std(0x3a5f8a, 0.4, 0.5)); // a vise
  box(0.05, 1.4, 3.2, RW / 2 - 0.2, 1.9, 0.6, mk('peg', () => new THREE.MeshStandardMaterial({ map: tex('peg', 64, 32, (c, w, h) => { c.fillStyle = '#c8b48c'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a3a3a'; for (let k = 0; k < 9; k++) c.fillRect(4 + k * 6.5, 6 + (k % 3) * 7, 2, 10); }), roughness: 0.9 })));
  const rack = std(0x2f4f7f, 0.6, 0.4), rz = 5.4;
  for (const z of [rz - 1.6, rz + 1.6]) for (const yy of [1.1, 2.3]) box(0.7, 0.06, 0.06, RW / 2 - 0.55, yy, z, rack);
  for (const z of [rz - 1.6, rz + 1.6]) for (const xo of [-0.3, 0.3]) box(0.06, 2.8, 0.06, RW / 2 - 0.55 + xo, 1.4, z, rack);
  for (const yy of [1.1, 2.3]) for (const xo of [-0.3, 0.3]) box(0.05, 0.05, 3.3, RW / 2 - 0.55 + xo, yy, rz, rack);
  const tyreG = new THREE.TorusGeometry(0.31, 0.12, 8, 18), tyres = new THREE.InstancedMesh(tyreG, std(0x161616, 0.9), 20), q = new THREE.Object3D();
  let n = 0; for (const yy of [1.48, 2.68]) for (let k = 0; k < 8; k++) { q.position.set(RW / 2 - 0.55, yy, rz - 1.4 + k * 0.4); q.rotation.set(0, Math.PI / 2, 0); q.updateMatrix(); tyres.setMatrixAt(n++, q.matrix); }
  for (let k = 0; k < 4; k++) { q.position.set(-RW / 2 + 1.2, 0.12 + k * 0.24, RD / 2 - 1.4); q.rotation.set(Math.PI / 2, 0, 0); q.updateMatrix(); tyres.setMatrixAt(n++, q.matrix); }
  tyres.count = n; tyres.position.set(0, 0, 0); g.add(tyres);
  // the back wall either side of the sign: wheel display boards (two draw calls for all of them)
  const board = std(0x16181c, 0.6, 0.3), wheels = [];
  for (const sx of [-1, 1]) {
    box(4.6, 2.6, 0.08, sx * 7.4, 2.1, RD / 2 - 0.2, board); box(4.6, 0.06, 0.1, sx * 7.4, 3.43, RD / 2 - 0.22, glowA);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) wheels.push([sx * 7.4 + (i - 1) * 1.45, 1.45 + j * 1.3]);
  }
  const wheelT = new THREE.CylinderGeometry(0.5, 0.5, 0.26, 24).rotateX(Math.PI / 2), wheelF = new THREE.CircleGeometry(0.37, 24);
  const rimM = mk('rimFace', () => new THREE.MeshStandardMaterial({ map: tex('rimFace', 128, 128, (c, w, h) => {
    c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2);
    const gr = c.createRadialGradient(0, 0, 4, 0, 0, 64); gr.addColorStop(0, '#f2f4f7'); gr.addColorStop(0.8, '#9aa2ad'); gr.addColorStop(1, '#dfe3e8');
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1e2126'; for (let k = 0; k < 5; k++) { c.rotate(Math.PI * 2 / 5); c.beginPath(); c.moveTo(-9, 18); c.lineTo(9, 18); c.lineTo(17, 52); c.lineTo(-17, 52); c.fill(); }
    c.fillStyle = '#c8ced6'; c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
  }), roughness: 0.2, metalness: 0.85 }));
  const wt = new THREE.InstancedMesh(wheelT, std(0x141414, 0.85), wheels.length), wf = new THREE.InstancedMesh(wheelF, rimM, wheels.length);
  wheels.forEach(([x, yy], k) => { q.position.set(x, yy, RD / 2 - 0.4); q.rotation.set(0, Math.PI, 0); q.updateMatrix(); wt.setMatrixAt(k, q.matrix); q.position.z = RD / 2 - 0.54; q.updateMatrix(); wf.setMatrixAt(k, q.matrix); });
  g.add(wt, wf);
  // left wall, behind the lift: a paint swatch board in the shop's palette of colours
  add(new THREE.PlaneGeometry(4.2, 2.4).rotateY(Math.PI / 2), mk('swatch', () => new THREE.MeshStandardMaterial({ map: tex('swatch', 256, 160, (c, w, h) => {
    c.fillStyle = '#e9ecef'; c.fillRect(0, 0, w, h); c.fillStyle = '#20242a'; c.fillRect(0, 0, w, 26);
    c.fillStyle = '#fff'; c.font = '900 18px "Arial Black", Impact, sans-serif'; c.textAlign = 'center'; c.fillText('CUSTOM PAINT', w / 2, 20);
    const cols = ['#111', '#f2f2f2', '#9a1c1c', '#d23a2a', '#e86a17', '#e0b416', '#2e7d32', '#1aa0a8', '#1f6fd1', '#1c3f9a', '#7b3fc4', '#d14fa0', '#6b4a2f', '#8e959e', '#c0c6cc', '#3a5f3a', '#ffd36b', '#00c2ff', '#ff4f8b', '#5a2a82', '#b87333'];
    cols.forEach((col, k) => { const x = 12 + (k % 7) * 34, y = 36 + Math.floor(k / 7) * 40; c.fillStyle = col; c.fillRect(x, y, 28, 32); c.strokeStyle = 'rgba(0,0,0,.3)'; c.strokeRect(x, y, 28, 32); });
  }), roughness: 0.5 })), -RW / 2 + 0.17, 2.6, 5);
  // the door wall: two hanging banners either side of the door
  const ban = (k) => mk(`ban${k}${a}`, () => new THREE.MeshBasicMaterial({ map: tex(`ban${k}${a}`, 128, 320, (c, w, h) => {
    c.fillStyle = '#121418'; c.fillRect(0, 0, w, h); c.fillStyle = hex(a); c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 30px "Arial Black", Impact, sans-serif';
    (k ? ['PAINT', '·', 'WRAP', '·', 'TINT'] : ['TUNE', '·', 'TURBO', '·', 'NOS']).forEach((s2, i) => c.fillText(s2, w / 2, 70 + i * 50));
    c.font = '700 14px Arial, sans-serif'; c.fillStyle = 'rgba(255,255,255,.7)'; c.fillText('SINCE 1998', w / 2, h - 26);
  }) }));
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(1.5, 3.7), ban(sx > 0 ? 1 : 0), sx * 6, 3.4, -RD / 2 + 0.17);
  const drum = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16);
  for (const [x, z, c] of [[-RW / 2 + 0.6, -RD / 2 + 0.7, 0x1f5fa8], [-RW / 2 + 1.3, -RD / 2 + 0.7, 0x2e7d32], [-RW / 2 + 0.6, -RD / 2 + 1.4, 0x1f5fa8]]) add(drum, std(c, 0.5, 0.3), x, 0.45, z);
  add(new THREE.CylinderGeometry(0.35, 0.35, 1.3, 16).rotateZ(Math.PI / 2), std(0xd84315, 0.4, 0.4), RW / 2 - 1.2, 0.55, RD / 2 - 1.2); // compressor tank
  box(0.9, 1.0, 0.9, RW / 2 - 1.2, 0.5, -RD / 2 + 1.4, std(0x37474f, 0.5, 0.4)); add(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 20), std(0x9e9e9e, 0.4, 0.6), RW / 2 - 1.2, 1.05, -RD / 2 + 1.4); // tyre changer
  box(0.7, 0.18, 1.4, -3, 0.09, 6.5, std(0xc62828, 0.5, 0.3)); box(0.12, 0.8, 0.12, -3, 0.5, 7.15, std(0x333333, 0.5, 0.5)); // a trolley jack
  scene.add(g);
  const R = {
    kind: 'modshop', under: true, group: g, owner: `modshop_room`, people: [], store: { name: s.name, alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    x: s.x, y, z: s.z, w: 60, d: 60, cs: 1, sn: 0, exit: null, light: [0xf2f6ff, 34], lx: s.x, ly: RH - 0.6, lz: s.z, ceil: RH - 0.3,
    onLeave() { scene.remove(show.mesh); freeCarMesh(show.mesh); tyreG.dispose(); drum.dispose(); wheelT.dispose(); wheelF.dispose(); },
  };
  return R;
}

// ---------- the drive in / out ----------
// A = { s, v, phase: 'in' | 'shop' | 'out' | 'sold', t, ... }
let A = null, skip = null, warnT = 0;
export const active = () => !!A;
// every key and click goes nowhere while the car drives itself
function swallow(e) { if (!A || A.phase === 'shop') return; e.stopImmediatePropagation(); e.preventDefault(); }
for (const t of ['keydown', 'keyup', 'mousedown', 'pointerdown', 'wheel']) addEventListener(t, swallow, { capture: true, passive: false });

function begin(s, v) {
  const [fx, fz] = fwd(v.h);
  A = { s, v, phase: 'in', t: 0, p0: { x: v.x, z: v.z, h: v.h }, sp: Math.max(1.5, Math.abs(v.speed || 0)), f0: [fx, fz], hot: wanted.stars > 0 };
  const L = v.T.len / 2, ax = s.x + s.nx * (L + 1.2), az = s.z + s.nz * (L + 1.2);
  A.a = { x: ax, z: az }; A.d1 = Math.hypot(ax - v.x, az - v.z); A.T1 = Math.min(1.8, Math.max(0.5, A.d1 / 3));
  A.b = { x: s.x - s.nx * (L + 1.5), z: s.z - s.nz * (L + 1.5) };
  A.cam = camSpot(s, v);
  s.want = 1; ctx.lock(); letterbox(true);
  v.vx = v.vz = 0;
}
// the cut-scene camera: out on the lot, off to one side, looking at the door
function camSpot(s, v) {
  const ux = s.nz, uz = -s.nx, side = (s.i % 2 ? 1 : -1), d = 8 + v.T.len * 0.6, gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
  for (const k of [side, -side]) {
    const x = s.x + s.nx * d + ux * k * 4.5, z = s.z + s.nz * d + uz * k * 4.5;
    if (W.buildingKindAt(x, z) < 0) return { x, y: gy + 2.1, z, lx: s.x + s.nx * 1.5, ly: gy + 1.3, lz: s.z + s.nz * 1.5 };
  }
  return { x: s.x + s.nx * d, y: gy + 2.4, z: s.z + s.nz * d, lx: s.x, ly: gy + 1.3, lz: s.z };
}
const ease = (k) => k * k * (3 - 2 * k);
// main.js calls this instead of the driving code while a shop has the car: true = handled
export function drive(v, dt) {
  if (!A || A.v !== v) return false;
  A.lastDrive = performance.now();
  const s = A.s, gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
  A.t += dt;
  if (A.phase === 'in') {
    let x, z, h, sp;
    if (A.t < A.T1) { // round onto the door's line (a Hermite curve from where you were, nose to the door)
      const k = A.t / A.T1, k2 = k * k, k3 = k2 * k, m = A.d1 * 1.1, h1 = 2 * k3 - 3 * k2 + 1, h2 = k3 - 2 * k2 + k, h3 = -2 * k3 + 3 * k2, h4 = k3 - k2;
      x = h1 * A.p0.x + h2 * A.f0[0] * m + h3 * A.a.x + h4 * -s.nx * m;
      z = h1 * A.p0.z + h2 * A.f0[1] * m + h3 * A.a.z + h4 * -s.nz * m;
      const dx = 6 * k2 - 6 * k, ex = 3 * k2 - 4 * k + 1, fx_ = -6 * k2 + 6 * k, gx = 3 * k2 - 2 * k;
      const tx = dx * A.p0.x + ex * A.f0[0] * m + fx_ * A.a.x + gx * -s.nx * m, tz = dx * A.p0.z + ex * A.f0[1] * m + fx_ * A.a.z + gx * -s.nz * m;
      h = Math.atan2(tx, tz); sp = Math.hypot(tx, tz) / A.T1;
    } else { // through the door once it's most of the way up, slowing as it goes in
      const t2 = A.t - A.T1, wait = Math.max(0, 1.1 - A.T1), k = Math.max(0, Math.min(1, (t2 - wait) / 2.4)), e = k * (2 - k) * 0.5 + ease(k) * 0.5;
      x = A.a.x + (A.b.x - A.a.x) * e; z = A.a.z + (A.b.z - A.a.z) * e; h = s.h + Math.PI; sp = k < 1 ? 2.5 : 0;
      if (k > 0.62 && !A.faded) { A.faded = true; ctx.fade(true); }
      if (k >= 1 && A.t > A.T1 + 0.4 && !A.inside) { A.inside = true; setTimeout(() => enterShop(), 380); }
    }
    v.x = x; v.z = z; v.h = h; v.y = Math.max(gy, W.groundHeight(x, z)) + 0.02; v.speed = sp || 0; // (a lot that rises from the door: on it, not sunk into it)
  } else if (A.phase === 'shop') {
    v.x = A.R.x; v.z = A.R.z; v.y = A.R.y + 0.08; v.h = s.h + Math.PI; v.speed = 0;
  } else if (A.phase === 'out') {
    const L = v.T.len / 2, k = Math.max(0, Math.min(1, (A.t - 0.5) / 2.3)), e = 0.3 * k * k + 0.7 * k; // rolling out, still moving at the end
    const from = -(L + 1.2), to = L + 3.2, d = from + (to - from) * e;
    v.x = s.x + s.nx * d; v.z = s.z + s.nz * d; v.y = Math.max(gy, W.groundHeight(v.x, v.z)) + 0.02; v.h = s.h; v.speed = A.t > 0.5 ? ((0.6 * k + 0.7) * (to - from)) / 2.3 : 0;
    if (d > L + 0.5) s.want = 0;
    if (k >= 1) { finishOut(); }
  }
  v.vx = v.vz = 0;
  if (v.T.tank) { const k = Math.min(1, dt * 3); v.tY = (v.tY || 0) * (1 - k); v.tP = (v.tP || 0) * (1 - k); } // (a tank's gun swung round dead ahead: through the door, onto the turntable)
  ctx.seat(v, dt);
  return true;
}
function enterShop() {
  if (!A) return;
  const s = A.s, v = A.v;
  if (ctx.myCar() !== v) { abort(); return; }
  A.R = buildShop(s, v);
  interior.enterOwn(A.R);
  ctx.outside({ x: s.x + s.nx * 3, z: s.z + s.nz * 3, y: A.s.door ? A.s.door.gy : W.groundHeight(s.x, s.z), h: s.h, exact: true });
  A.phase = 'shop'; A.t = 0; A.wall = 0;
  v.x = A.R.x; v.z = A.R.z; v.y = A.R.y + 0.08; v.h = s.h + Math.PI; v.vx = v.vz = v.speed = 0;
  letterbox(false);
  ctx.open(v, { name: s.name, bought, closed });
  setTimeout(() => ctx.fade(false), 120);
}
// a paint job while the cops are looking for you (they lost sight of you before you went in): they lose you
function bought(it) {
  if (!A || !A.hot || !wanted.stars || !String(it.path || '').startsWith('paint.')) return;
  resetWanted(); A.hot = false;
  ui.announce('WANTED LEVEL CLEARED', 'Respray cleared your stars', '#7cf29a');
}
function closed() {
  if (!A) return;
  A.phase = 'leaving'; ctx.lock(); ctx.fade(true);
  setTimeout(() => {
    if (!A) return;
    const s = A.s, v = A.v;
    interior.leave(); ctx.outside(null);
    s.open = 1; s.want = 1; setOpen(s);
    if (ctx.myCar() !== v || v.exploded) { // sold, or wrecked: you walk out of the door
      const gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
      ctx.place(s.x + s.nx * 2.5, gy, s.z + s.nz * 2.5, s.h);
      A = null; s.want = 0; skip = s; ctx.fade(false);
      return;
    }
    // the drive-out lane (inside the door to a few metres past the apron) is cleared of parked / passing townspeople's cars
    { const L = v.T.len / 2, mid = (L + 3.2 - (L + 1.2)) / 2 + 1; ctx.clear?.(s.x + s.nx * mid, s.z + s.nz * mid, s.h, { len: 2 * L + 6.5, wid: v.T.wid + 0.6 }, v); }
    A.phase = 'out'; A.t = 0; A.wall = 0; A.cam = camSpot(s, v); letterbox(true);
    drive(v, 0);
    setTimeout(() => ctx.fade(false), 80);
  }, 400);
}
function finishOut() {
  const s = A.s, v = A.v;
  const [fx, fz] = fwd(s.h);
  v.speed = 4; v.vx = fx * 4; v.vz = fz * 4;
  ctx.camYaw(s.h); letterbox(false);
  A = null; skip = s;
}
function abort() { if (A) { A.s.want = 0; if (A.R) { interior.leave(); ctx.outside(null); } } A = null; letterbox(false); ctx.fade(false); }

// ---------- per frame ----------
let scanT = 0;
export function update(dt, me) {
  if (!scene) return;
  const v = me.veh && !me.seat ? me.veh : null, px = v ? v.x : me.x, pz = v ? v.z : me.z;
  if ((scanT -= dt) <= 0) {
    scanT = 0.5;
    for (const s of shops) {
      const d = Math.hypot(s.x - px, s.z - pz);
      if (!s.door && d < NEAR && !interior.room && W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`)) { s.door = buildDoor(s); setOpen(s); }
      else if (s.door && d > FAR && A?.s !== s) dropDoor(s);
    }
  }
  for (const s of shops) if (s.door && s.open !== s.want) { s.open = s.want > s.open ? Math.min(1, s.open + dt / 1.3) : Math.max(0, s.open - dt / 1.6); setOpen(s); }
  if (A) {
    if (A.phase !== 'shop' && A.phase !== 'leaving' && (me.dead || me.veh !== A.v)) { abort(); return; }
    // never stuck in a drive in / out (Dain, 2026-12-15: frozen at the door in story mode): if the driving code stopped
    // calling drive() it's driven from here, and a drive that runs long (real time) is finished outright
    if (A.phase === 'in' || A.phase === 'out') {
      const now = performance.now(); A.wall = A.wall || now;
      if (now - (A.lastDrive || A.wall) > 400) drive(A.v, Math.min(0.05, dt || 0.016));
      if (A && now - A.wall > (A.phase === 'in' ? 14000 : 10000)) {
        if (A.phase === 'in') { if (!A.inside) { A.inside = true; ctx.fade(true); setTimeout(() => enterShop(), 200); } }
        else finishOut();
      }
    }
    return;
  }
  if (skip && Math.hypot(skip.x - px, skip.z - pz) > 14) skip = null;
  if (!v || me.dead || interior.room) return;
  // pulled up at a door, facing it, slowly: in you go
  for (const s of shops) {
    if (s === skip || !s.door) continue;
    const dx = v.x - s.x, dz = v.z - s.z, out = dx * s.nx + dz * s.nz, lat = dx * s.nz - dz * s.nx, L = v.T.len / 2;
    if (out < L - 0.5 || out > L + 7 || Math.abs(lat) > 2.4) continue;
    const [fx, fz] = fwd(v.h);
    if (-(fx * s.nx + fz * s.nz) < 0.55 || Math.abs(v.speed || 0) > 9 || (v.speed || 0) < -1) continue;
    const why = refuse(v, s);
    if (why === null) continue;
    if (why || (wanted.stars > 0 && (!wanted.search || copSees(v.x, v.y + 1, v.z)))) {
      if (performance.now() > warnT) { warnT = performance.now() + 4000; ui.flashPrompt(why || 'Lose the cops first'); }
      continue;
    }
    begin(s, v);
    return;
  }
}
// the camera during the drive in / out (the workshop orbit is garage.shopCam's): true = handled
export function cam(camera) {
  if (!A || !A.cam || A.phase === 'shop') return false;
  const c = A.cam, v = A.v;
  camera.position.set(c.x, c.y, c.z);
  camera.lookAt(c.lx + (v.x - c.lx) * 0.35, c.ly, c.lz + (v.z - c.lz) * 0.35);
  return true;
}
// map: every shop, at all ranges
export function blips() { return shops.map((s) => ({ x: s.x + s.nx * 2, z: s.z + s.nz * 2, type: 'garage', name: s.name })); }
// (debug / tests) the shop nearest a point
export const nearest = (x, z) => shops.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
