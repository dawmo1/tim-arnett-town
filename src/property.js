// Property you can buy, GTA V style: apartments, lofts, houses, high-end homes and garages in real buildings round the
// Quad Cities (the listings live in the region modules' `props`, regions/index.js allProps). Bought on the Dynasty Ate
// website (web/sites/dynasty.js) or at a For Sale sign. Yours: a house blip on the map, a spawn choice on the Play map,
// and E at the door takes you into an instanced room built here in code, only yours, out of sight under the street like
// the casino (interiors.js `under`): a bed (sleep: health back, saved), a wardrobe (free outfit changes), a TV. A place
// with car slots also has a garage: its own room (built in the same spot, one room at a time), reached from a small menu
// at the door ("Enter apartment" / "Enter garage", main.js) or from the other room's exit. Pull up at the garage spot in
// any street car (not police, military or emergency) and E stores it there: it's yours now (garage.js keeps it with its
// mods, `where` = this place). Walk up to a stored car and E drives it out onto the street. Selling pays back half.
// Saved in the profile as `prop`.
import * as THREE from 'three';
import * as W from './world.js';
import { allProps } from './regions/index.js';
import * as interior from './interiors.js';
import * as garage from './garage.js';
import { makeBox, addBoxes } from './city/collide.js';
import { mat } from './character.js';
import { makeVehicle, TYPES } from './vehicles.js';
import { applyMods } from './carmods.js';
import { freeCarMesh } from './carmodel.js';

export const TIERS = {
  cheap: { label: 'Apartment', blurb: 'A small apartment with a bed and a TV.' },
  mid: { label: 'Condo / loft', blurb: 'A condo or loft with big windows and a kitchen.' },
  house: { label: 'House', blurb: 'A house with a yard and a garage.' },
  high: { label: 'High-end', blurb: 'A high-end home with river or city views.' },
  garage: { label: 'Garage', blurb: 'A garage for storing vehicles.' },
  hangar: { label: 'Hangar', blurb: 'An airport hangar for planes, helicopters and military hardware.' },
};
export const SELL_SHARE = 0.5; // selling back pays half, like GTA
const DEPTH = 400; // the rooms are built this far under the door, out of sight (the casino's trick)
const MAX_SLOTS = 28; // extra garage slots from property, at most (garage.js keeps 40 cars in all: 12 + 28)

// ctx (main.js): { saved(), feed(t), announce(t, sub), sound(k), night(), waypoint(x, z) }
let scene = null, ctx = null;
export function initProperty(s, c) {
  scene = s; ctx = c;
  // the car websites name the place a stored car is kept ('' until the listings load: they say "your garage")
  garage.setPlaceNamer((id) => { const p = byId.get(id); const n = p ? fullName(p) : ''; return p && !n.includes(p.town) ? `${n}, ${p.town}` : n; });
  garage.setHangars((id) => { const p = byId.get(id); return isHangar(p) && own.has(id) ? apron(p) : null; }); // (aircraft kept there roll out onto its apron)
}

// ---------- the catalogue and what you own ----------
export const list = []; // every listing, by town then price
export const byId = new Map();
let readyP = null;
export function ready() {
  return (readyP ||= allProps().then((ps) => {
    for (const p of ps) { if (!p || !p.id || byId.has(p.id) || !TIERS[p.tier] || !isFinite(p.x) || !isFinite(p.z) || !(p.price > 0)) continue; byId.set(p.id, p); list.push(p); }
    list.sort((a, b) => a.town.localeCompare(b.town) || a.price - b.price);
    slots();
    return list;
  }));
}
export const title = (p) => p.name || p.addr; // "Mississippi Lofts", or a house's street address
export const fullName = (p) => (p.name ? `${p.name}${p.unit ? ', ' + p.unit : ''}` : p.addr);
const own = new Set();
// places whose garage has the mod shop upgrade (saved as prop.m)
const shopIn = new Set();
export const MODSHOP_PRICE = 25000;
export const hasModShop = (p) => !!p && shopIn.has(p.id) && own.has(p.id);
export function buyModShop(p, pay) {
  if (!p || !own.has(p.id) || shopIn.has(p.id) || !hasGarage(p) || isHangar(p)) return false;
  if (!pay(MODSHOP_PRICE)) return false;
  shopIn.add(p.id); ctx?.announce('MOD SHOP INSTALLED', fullName(p)); ctx?.sound('goal'); ctx?.saved();
  return true;
}
let lastIn = ''; // the place you were in when the game last saved: Last location wakes you up in there
export const isOwned = (id) => own.has(id);
export const owned = () => [...own].map((id) => byId.get(id)).filter(Boolean);
export const sellPrice = (p) => Math.round((p.price * SELL_SHARE) / 50) * 50;
// the profile's `prop`: { o: [ids you own], l: the place you were in }
export function data(inside) {
  const d = { o: [...own].slice(0, 40) }, m = [...shopIn].filter((id) => own.has(id)).slice(0, 40);
  if (inside && own.has(inside)) d.l = inside;
  if (m.length) d.m = m;
  return d;
}
export function setData(d) {
  own.clear();
  if (d && Array.isArray(d.o)) for (const id of d.o.slice(0, 40)) if (typeof id === 'string') own.add(id);
  lastIn = d && typeof d.l === 'string' && own.has(d.l) ? d.l : '';
  shopIn.clear(); if (d && Array.isArray(d.m)) for (const id of d.m.slice(0, 40)) if (typeof id === 'string' && own.has(id)) shopIn.add(id);
  slots();
}
export const lastInside = () => (lastIn ? byId.get(lastIn) || null : null);
// owned places' car slots raise how many cars you can own
function slots() { let n = 0; for (const id of own) n += byId.get(id)?.slots || 0; garage.setExtraSlots(Math.min(MAX_SLOTS, n)); }
// buy with pay(n) (the site's api.spend: bank, then cash; a For Sale sign: cash) -> true when it's yours
export function buy(p, pay) {
  if (!p || own.has(p.id)) return false;
  if (!pay(p.price)) return false;
  own.add(p.id); slots(); markers.forEach((m, id) => { if (id === p.id) dropMarker(id); });
  ctx?.announce('PROPERTY PURCHASED', fullName(p)); ctx?.sound('goal'); ctx?.saved();
  return true;
}
export function sell(p, addCash) {
  if (!p || !own.has(p.id)) return false;
  if (interior.room?.prop === p) return false; // (not while you're standing in it)
  own.delete(p.id); shopIn.delete(p.id); if (lastIn === p.id) lastIn = '';
  const moved = garage.evict(p.id); slots(); dropMarker(p.id);
  addCash(sellPrice(p), `sold ${title(p)}`);
  if (moved) ctx?.feed(isHangar(p) ? `${moved} aircraft moved to Quad City International` : `${moved} car${moved > 1 ? 's' : ''} moved to the Arnett Auto lot`);
  ctx?.saved();
  return true;
}
// GPS to a listing's door (the site's "Set GPS waypoint", the property manager on the phone)
export function gps(p) { ctx?.waypoint?.(p.x, p.z); }
// map blips: your places (house / garage icon)
export function blips() { return owned().map((p) => ({ x: p.x, z: p.z, type: p.tier === 'garage' ? 'propgarage' : p.tier === 'hangar' ? 'prophangar' : 'safehouse', name: fullName(p) })); }
// the Play map's choices: your homes (garages aren't somewhere to wake up), and every garage and hangar you own
export const homes = () => owned().filter((p) => hasHome(p));
export const garages = () => owned().filter((p) => hasGarage(p));
// what a place has: a home to walk into (not a garage-only place or a hangar), a garage (car slots) or a hangar (aircraft)
export const isHangar = (p) => !!p && p.tier === 'hangar';
export const hasHome = (p) => !!p && p.tier !== 'garage' && p.tier !== 'hangar';
export const hasGarage = (p) => !!p && (p.slots > 0 || p.tier === 'garage' || p.tier === 'hangar');
// a hangar's apron spot (the pad in front of its doors): where you land / taxi up to store, and where aircraft roll out
export const apron = (p) => ({ x: p.car[0], z: p.car[1], h: p.car[2] });
// the hangars you own with a free slot (the military dealer delivers the jet to one)
export const hangarsFree = () => owned().filter((p) => isHangar(p) && garage.cars().filter((c) => c.where === p.id && !c.dead).length < p.slots);
export const homeWord = (p) => (p.tier === 'house' || (p.tier === 'high' && !p.name) ? 'house' : 'apartment'); // the menus' "Enter apartment" / "Go to house" (a high-end place with just an address is a house)
// where you come out: on the street side of the door, facing away from it, clear of the building
export function doorOut(p) {
  const h = p.h + Math.PI, fx = Math.sin(h), fz = Math.cos(h);
  for (const d of [1.3, 1.8, 2.4, 3.2, 0.8, 4.5]) {
    const x = p.x + fx * d, z = p.z + fz * d;
    if (W.buildingKindAt(x, z) >= 0 || !W.isLand(x, z) || W.offMap(x, z)) continue;
    const q = W.pushOutCircle(x, z, 0.4);
    if (W.buildingKindAt(q.x, q.z) >= 0) continue;
    return { x: q.x, z: q.z, y: W.groundHeight(q.x, q.z), h };
  }
  return { x: p.x + fx * 1.3, z: p.z + fz * 1.3, y: W.groundHeight(p.x, p.z), h };
}

// ---------- in the world: For Sale signs at unowned doors, a marker at yours, the garage spot ----------
const NEAR = 140, FAR = 180;
const markers = new Map(); // id -> group
let S = null;
function shared() {
  if (S) return S;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#1d6b4a'; g.fillRect(0, 0, 256, 62);
  g.fillStyle = '#fff'; g.font = '900 44px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOR SALE', 128, 33);
  g.fillStyle = '#1d6b4a'; g.font = '900 30px "Arial Black", Impact, sans-serif'; g.fillText('DYNASTY ATE', 128, 96);
  g.fillStyle = '#333'; g.font = '700 20px Arial, sans-serif'; g.fillText('Real Estate', 128, 126); g.fillText('dynastyate.com', 128, 160);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  const ring = (col, op) => { const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }); return m; };
  S = {
    board: new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), post: mat(0xf2f2f2),
    boardG: new THREE.BoxGeometry(0.9, 0.68, 0.04), postG: new THREE.BoxGeometry(0.08, 1.7, 0.08), armG: new THREE.BoxGeometry(1.1, 0.07, 0.07),
    doorG: new THREE.CylinderGeometry(0.55, 0.55, 1.1, 20, 1, true), doorM: ring(0x8fd16a, 0.28),
    padG: new THREE.RingGeometry(1.6, 2.1, 32), padM: ring(0x3f8fe0, 0.55),
  };
  for (const k of Object.keys(S)) if (S[k].userData) S[k].userData.keep = true;
  return S;
}
// a spot beside the door that's off the road and out of the building (for the sign)
function signSpot(p) {
  const fx = Math.sin(p.h), fz = Math.cos(p.h), rx = fz, rz = -fx;
  for (const [a, b] of [[1.6, -0.3], [-1.6, -0.3], [2.4, -0.8], [-2.4, -0.8], [0, -1.2]]) {
    const x = p.x + rx * a + fx * b, z = p.z + rz * a + fz * b;
    if (W.buildingKindAt(x, z) < 0 && W.classAt(x, z) !== W.C.road) return { x, z };
  }
  return null;
}
function makeMarker(p) {
  const M = shared(), g = new THREE.Group(), y = W.groundHeight(p.x, p.z);
  if (own.has(p.id)) {
    const d = new THREE.Mesh(M.doorG, M.doorM); d.position.set(p.x, y + 0.55, p.z); g.add(d); // the door: a soft green column (GTA's marker)
    if (p.car && p.slots) { const r = new THREE.Mesh(M.padG, M.padM); r.rotation.x = -Math.PI / 2; r.position.set(p.car[0], W.groundHeight(p.car[0], p.car[1]) + 0.06, p.car[1]); if (isHangar(p)) r.scale.setScalar(PAD_AIR); g.add(r); g.userData.pad = r; }
  } else {
    const s = signSpot(p); if (!s) return null;
    const sy = W.groundHeight(s.x, s.z), o = new THREE.Group(); o.position.set(s.x, sy, s.z); o.rotation.y = p.h + Math.PI; // facing the street
    const post = new THREE.Mesh(M.postG, M.post); post.position.set(-0.5, 0.85, 0); o.add(post);
    const arm = new THREE.Mesh(M.armG, M.post); arm.position.set(0, 1.62, 0); o.add(arm);
    const b = new THREE.Mesh(M.boardG, M.board); b.position.set(0.05, 1.2, 0); o.add(b);
    g.add(o);
  }
  for (const m of g.children) m.traverse?.((o) => { o.castShadow = false; });
  scene.add(g);
  return g;
}
function dropMarker(id) { const g = markers.get(id); if (g) { scene.remove(g); markers.delete(id); } }
let scanT = 0, pulse = 0;
// per frame (cheap: the catalogue is scanned twice a second)
export function update(dt, px, pz, inCar) {
  if (!scene || !list.length) return;
  pulse += dt;
  if ((scanT -= dt) <= 0) {
    scanT = 0.5;
    for (const p of list) {
      const d = Math.hypot(p.x - px, p.z - pz), have = markers.has(p.id);
      if (!have && d < NEAR && W.tiles.has(`${Math.floor(p.x / 200)}_${Math.floor(p.z / 200)}`)) { const g = makeMarker(p); markers.set(p.id, g); if (!g) markers.delete(p.id); }
      else if (have && d > FAR) dropMarker(p.id);
    }
  }
  const op = 0.22 + 0.1 * Math.sin(pulse * 3);
  if (S) { S.doorM.opacity = op; S.padM.opacity = inCar ? 0.6 : 0.25; }
}
// the door you're standing at (yours or for sale), on foot
export function doorNear(x, z, r = 2.2) {
  let best = null, bd = r;
  for (const p of list) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
  return best;
}
// your garage spot under a car (a hangar's apron spot is bigger: PAD_AIR times)
const PAD_AIR = 4;
export function padNear(x, z, r = 4.5) {
  for (const id of own) { const p = byId.get(id); if (p?.car && p.slots && Math.hypot(p.car[0] - x, p.car[1] - z) < r * (isHangar(p) ? PAD_AIR * 0.75 : 1)) return p; }
  return null;
}
// what a hangar takes: planes, helicopters, the jet and the tank (not police or emergency ones, and military hardware
// only when it's yours: a jet or tank taken off the Arsenal has to go back the hard way)
export function airStorable(v) {
  const T = v.T;
  if (!(T.plane || T.heli || T.mil) || T.police || T.siren || v.exploded || v.patrol) return false;
  return !T.mil || v.personal !== undefined;
}
// may v go into place p (a hangar: aircraft; any other garage: cars)
export const storableAt = (p, v) => (isHangar(p) ? airStorable(v) : storable(v));
// a car that may go in a garage (GTA: no cop cars, no emergency vehicles, nothing that flies or floats, nothing huge)
export function storable(v) {
  const T = v.T;
  if (T.police || T.siren || T.mil || T.plane || T.heli || T.boat || T.ebike || T.bus || T.cabbed || T.len > 8.2) return false;
  return !v.exploded && !v.patrol;
}
// the street spot a car drives out to: on the kerb lane by the garage spot, heading with the traffic
export function outSpot(p) {
  if (isHangar(p)) return apron(p); // (aircraft: out on the apron, facing out)
  const [x, z, h0] = p.car, q = W.nearestEdge(x, z, 14);
  if (!q || Math.hypot(q.x - x, q.z - z) > 10) return { x, z, h: h0 };
  let h = q.h; const bx = x - q.x, bz = z - q.z;
  if (-Math.cos(h) * bx + Math.sin(h) * bz < 0) h += Math.PI; // the kerb on your right
  return { x, z, h };
}

// ---------- inside ----------
const M = new Map(); // shared interior materials by key
function m(key, make) { let x = M.get(key); if (!x) { x = make(); M.set(key, x); } return x; }
const std = (c, r = 0.8, mt = 0, extra = {}) => m(`s${c}_${r}_${mt}_${extra.emissive || 0}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt, ...extra }));
const glow = (c) => m(`g${c}`, () => new THREE.MeshBasicMaterial({ color: c }));
function canvasTex(key, w, h, draw) {
  return m(`t${key}`, () => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; return t; });
}
const texMat = (key, w, h, draw, basic) => m(`tm${key}`, () => { const t = canvasTex(key, w, h, draw); return basic ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); });
// seeded random per place (the same place always looks the same)
function rng(id) { let s = 0; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// the view out of the windows: a painted backdrop (river and bluffs, downtown, or a leafy street), day or night
function viewMat(kind, night) {
  return texMat(`view_${kind}_${night ? 1 : 0}`, 512, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
    if (night) { sky.addColorStop(0, '#0a1024'); sky.addColorStop(1, '#2a2f55'); } else { sky.addColorStop(0, '#5f9fd8'); sky.addColorStop(1, '#cfe3f2'); }
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const R = rng(kind);
    if (kind === 'river') {
      g.fillStyle = night ? '#1b2a22' : '#5d7c4e'; g.beginPath(); g.moveTo(0, h * 0.5); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (0.46 + 0.05 * Math.sin(x / 70))); g.lineTo(w, h); g.lineTo(0, h); g.fill(); // the far bluffs
      g.fillStyle = night ? '#16233d' : '#6b8fa8'; g.fillRect(0, h * 0.6, w, h * 0.4); // the Mississippi
      g.fillStyle = night ? 'rgba(255,220,140,.5)' : 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) g.fillRect(R() * w, h * (0.62 + R() * 0.35), 10 + R() * 30, 2);
      g.strokeStyle = night ? '#d8c27a' : '#8a8f96'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h * 0.55); g.quadraticCurveTo(w * 0.5, h * 0.38, w, h * 0.55); g.stroke(); // a bridge
    } else if (kind === 'city') {
      for (let i = 0; i < 26; i++) {
        const bw = 20 + R() * 40, bh = 40 + R() * 140, x = R() * w;
        g.fillStyle = night ? '#141a2a' : ['#8c8f96', '#a49a8a', '#7f8a94', '#b0a698'][i % 4]; g.fillRect(x, h - bh, bw, bh);
        g.fillStyle = night ? '#ffd98a' : 'rgba(40,60,80,.55)';
        for (let yy = h - bh + 6; yy < h - 6; yy += 10) for (let xx = x + 4; xx < x + bw - 4; xx += 8) if (!night || R() < 0.45) g.fillRect(xx, yy, 4, 5);
      }
    } else {
      g.fillStyle = night ? '#0f1a12' : '#4f7a3e'; g.fillRect(0, h * 0.62, w, h * 0.38);
      for (let i = 0; i < 18; i++) { g.fillStyle = night ? '#0b140d' : ['#3d6b33', '#4d7f3c', '#2f5a2a'][i % 3]; const x = R() * w, r = 20 + R() * 30; g.beginPath(); g.arc(x, h * 0.6 - r * 0.4, r, 0, 7); g.fill(); }
      for (let i = 0; i < 5; i++) { const x = R() * w; g.fillStyle = night ? '#1d1a18' : '#d8d0c4'; g.fillRect(x, h * 0.48, 50, 40); g.fillStyle = night ? '#2a2422' : '#7a3b2e'; g.beginPath(); g.moveTo(x - 6, h * 0.48); g.lineTo(x + 25, h * 0.38); g.lineTo(x + 56, h * 0.48); g.fill(); if (night) { g.fillStyle = '#ffcf7a'; g.fillRect(x + 8, h * 0.52, 8, 8); } }
    }
  }, true);
}
// look per tier: floor, walls, trim, ceiling light colour
const LOOK = {
  cheap: { floor: 0x8c7f6a, wall: 0xd9d0bd, trim: 0x6b5a45, ceil: 0xe8e3d8, light: [0xfff0d0, 9], view: 'city', w: 9, d: 8 },
  mid: { floor: 0x7a5236, wall: 0x9a4b34, trim: 0x2b2622, ceil: 0x3a3634, light: [0xffe2b8, 12], view: 'river', w: 14, d: 11 },
  house: { floor: 0x9b6b42, wall: 0xe6dccb, trim: 0xf4f1ea, ceil: 0xf0ece4, light: [0xfff0d8, 12], view: 'street', w: 13, d: 12 },
  high: { floor: 0xd9d6cf, wall: 0xf2f0ec, trim: 0x2a2a2a, ceil: 0xffffff, light: [0xffffff, 18], view: 'river', w: 20, d: 15 },
  garage: { floor: 0x8a8a86, wall: 0xb8b6ae, trim: 0xf2c21b, ceil: 0x9a9a96, light: [0xf2f6ff, 16], view: null },
  hangar: { floor: 0x9a9c9e, wall: 0xc9ccce, trim: 0xf2c21b, ceil: 0x7e8388, light: [0xf2f6ff, 70], view: null },
};
// Build one of the place's rooms at (x, y, z): part 'home' (door on its -z wall) or 'garage' (door on its -x wall).
// Every wall is closed: the door you came in by is a door on the wall, not a hole (walking through it used to take you out
// into the dark under the street). Returns the interiors.js room.
function build(p, x, y, z, part) {
  const L = LOOK[p.tier], g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const boxes = [], owner = `prop_${p.id}`, spots = [], cars = [];
  const R = rng(p.id), night = !!ctx?.night?.();
  const add = (geo, mt, lx, ly, lz, parent = g) => { const o = new THREE.Mesh(geo, mt); o.position.set(lx, ly, lz); o.castShadow = false; o.receiveShadow = true; parent.add(o); return o; };
  const bx = (sx, sy, sz, lx, ly, lz, mt, parent) => add(new THREE.BoxGeometry(sx, sy, sz), mt, lx, ly, lz, parent);
  const solid = (lx, lz, hx, hz, h = 3) => boxes.push(makeBox(x + lx, z + lz, 1, 0, hx, hz, y - 1, h + 1)); // axis-aligned, in room coords
  // a room's shell: floor, ceiling, walls with gaps ([from, to] along the wall) for doors and windows
  function shell(cx, cz, w, d, H, look, gaps = {}) {
    bx(w, 0.2, d, cx, -0.1, cz, std(look.floor, 0.55)); bx(w, 0.2, d, cx, H + 0.1, cz, std(look.ceil, 0.9));
    const side = (key, ax, len, at) => { // ax 'x': a wall along x at z = at; 'z': along z at x = at
      const gs = (gaps[key] || []).slice().sort((a, b) => a[0] - b[0]), segs = []; let s = -len / 2;
      for (const [a, b] of gs) { if (a > s) segs.push([s, a]); s = Math.max(s, b); }
      if (s < len / 2) segs.push([s, len / 2]);
      for (const [a, b] of segs) {
        const c = (a + b) / 2, l = b - a;
        if (ax === 'x') { bx(l, H, 0.25, cx + c, H / 2, at, std(look.wall, 0.9)); solid(cx + c, at, l / 2, 0.3, 6); }
        else { bx(0.25, H, l, at, H / 2, cz + c, std(look.wall, 0.9)); solid(at, cz + c, 0.3, l / 2, 6); }
      }
      for (const [a, b] of gs) { const c = (a + b) / 2, l = b - a; // a lintel over each gap
        if (ax === 'x') bx(l, 0.6, 0.25, cx + c, H - 0.3, at, std(look.wall, 0.9)); else bx(0.25, 0.6, l, at, H - 0.3, cz + c, std(look.wall, 0.9)); }
    };
    side('n', 'x', w, cz - d / 2); side('s', 'x', w, cz + d / 2); side('w', 'z', d, cx - w / 2); side('e', 'z', d, cx + w / 2);
    bx(w, 0.12, 0.05, cx, 0.06, cz + d / 2 - 0.14, std(look.trim, 0.6)); bx(w, 0.12, 0.05, cx, 0.06, cz - d / 2 + 0.14, std(look.trim, 0.6)); // skirting
  }
  // the front door you came in by (on the -z wall at lx), with an EXIT plaque
  function frontDoor(lx, lz, rot = 0) {
    const d = new THREE.Group(); d.position.set(lx, 0, lz); d.rotation.y = rot; g.add(d);
    bx(1.1, 2.2, 0.08, 0, 1.1, 0.02, std(p.tier === 'garage' ? 0x5a6670 : 0x5b3a26, 0.6), d);
    bx(0.08, 0.08, 0.12, 0.4, 1.05, 0.1, std(0xd4af37, 0.3, 0.8), d);
    const sg = add(new THREE.PlaneGeometry(0.5, 0.16), texMat('exit', 128, 40, (c, w, h) => { c.fillStyle = '#2e7d32'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 28px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', w / 2, h / 2 + 1); }, true), 0, 2.45, 0.06, d);
    sg.rotation.y = 0;
  }
  // a window onto the view (backdrop plane behind the opening): on the +z wall (z = at) from a to b along x
  function windowS(at, a, b, y0, y1, kind) {
    const w = b - a, c = (a + b) / 2;
    const v = add(new THREE.PlaneGeometry(w + 6, (y1 - y0) + 3), viewMat(kind, night), c, (y0 + y1) / 2, at + 2.5); v.rotation.y = Math.PI;
    bx(w, 0.08, 0.3, c, y0, at, std(LOOK[p.tier].trim, 0.5)); bx(w, 0.08, 0.3, c, y1, at, std(LOOK[p.tier].trim, 0.5));
    for (let k = 0; k <= Math.max(1, Math.round(w / 1.6)); k++) bx(0.07, y1 - y0, 0.12, a + (w * k) / Math.max(1, Math.round(w / 1.6)), (y0 + y1) / 2, at, std(LOOK[p.tier].trim, 0.5));
  }
  // furniture (axis-aligned; r = 0 / 1 / 2 / 3 quarter turns)
  const rotG = (lx, lz, r) => { const o = new THREE.Group(); o.position.set(lx, 0, lz); o.rotation.y = (r * Math.PI) / 2; g.add(o); return o; };
  const ext = (r, a, b) => (r % 2 ? [b, a] : [a, b]);
  function bed(lx, lz, r, wide, col) {
    const o = rotG(lx, lz, r), w = wide ? 1.9 : 1.4, l = 2.1;
    bx(w + 0.1, 0.35, l, 0, 0.2, 0, std(0x3b2a1e, 0.6), o); bx(w, 0.22, l - 0.1, 0, 0.48, 0.02, std(0xf4f1ea, 0.95), o);
    bx(w + 0.02, 0.06, l * 0.62, 0, 0.6, 0.3, std(col, 0.95), o); bx(w + 0.1, 1.0, 0.1, 0, 0.6, -l / 2, std(0x3b2a1e, 0.6), o);
    for (const sx of wide ? [-0.45, 0.45] : [0]) bx(0.55, 0.14, 0.32, sx, 0.66, -l / 2 + 0.3, std(0xffffff, 0.95), o);
    const [hx, hz] = ext(r, w / 2 + 0.1, l / 2); solid(lx, lz, hx, hz, 0.7);
    spots.push({ kind: 'bed', x: x + lx, z: z + lz, r: Math.max(hx, hz) + 1.1 });
  }
  function couch(lx, lz, r, len, col) {
    const o = rotG(lx, lz, r);
    bx(len, 0.42, 0.9, 0, 0.21, 0, std(col, 0.95), o); bx(len, 0.5, 0.22, 0, 0.62, -0.36, std(col, 0.95), o);
    for (const s of [-1, 1]) bx(0.2, 0.6, 0.9, s * (len / 2 - 0.1), 0.3, 0, std(col, 0.95), o);
    for (let k = 0; k < Math.floor(len / 0.8); k++) bx(0.7, 0.1, 0.6, -len / 2 + 0.55 + k * 0.78, 0.47, 0.08, std(col, 1), o);
    const [hx, hz] = ext(r, len / 2, 0.45); solid(lx, lz, hx, hz, 0.8);
  }
  function tv(lx, lz, r, size) {
    const o = rotG(lx, lz, r);
    bx(size * 0.9, 0.5, 0.45, 0, 0.25, 0, std(0x1e1b18, 0.5), o);
    bx(size, size * 0.58, 0.06, 0, 0.55 + size * 0.32, 0, std(0x0b0b0c, 0.3, 0.2), o);
    const scr = add(new THREE.PlaneGeometry(size * 0.94, size * 0.52), glow(0x0a0a0c), 0, 0.55 + size * 0.32, 0.035, o);
    const [hx, hz] = ext(r, size * 0.45, 0.25); solid(lx, lz, hx, hz, 0.6);
    spots.push({ kind: 'tv', x: x + lx, z: z + lz, r: 2.4, screen: scr });
  }
  function wardrobe(lx, lz, r, w = 1.6) {
    const o = rotG(lx, lz, r);
    bx(w, 2.2, 0.6, 0, 1.1, 0, std(p.tier === 'high' ? 0x2b2b2b : 0x6b4a32, 0.5), o);
    bx(0.02, 2.0, 0.02, 0, 1.1, 0.31, std(0x111111, 0.5), o);
    for (const s of [-0.12, 0.12]) bx(0.04, 0.3, 0.04, s, 1.1, 0.33, std(0xd4af37, 0.3, 0.8), o);
    const [hx, hz] = ext(r, w / 2, 0.3); solid(lx, lz, hx, hz, 2.2);
    spots.push({ kind: 'wardrobe', x: x + lx, z: z + lz, r: 1.6 });
  }
  function counter(lx, lz, len, r, top = 0x2c2c2c, body = 0xf4f1ea, fridge = true) {
    const o = rotG(lx, lz, r);
    bx(len, 0.9, 0.62, 0, 0.45, 0, std(body, 0.7), o); bx(len + 0.04, 0.05, 0.66, 0, 0.92, 0, std(top, 0.3, 0.1), o);
    bx(len, 0.7, 0.36, 0, 1.85, -0.13, std(body, 0.7), o); // wall cupboards
    bx(0.5, 0.02, 0.4, -len / 4, 0.95, 0, std(0xbfc4c8, 0.2, 0.9), o); // sink
    if (fridge) bx(0.8, 1.9, 0.66, len / 2 + 0.42, 0.95, 0, std(0xdfe3e6, 0.3, 0.6), o);
    const [hx, hz] = ext(r, len / 2 + (fridge ? 0.85 : 0), 0.33); solid(lx + (fridge && r % 2 === 0 ? 0.42 : 0), lz, hx, hz, 1);
  }
  function island(lx, lz, len, top) { bx(len, 0.92, 0.9, lx, 0.46, lz, std(0x2b2b2b, 0.5)); bx(len + 0.1, 0.05, 1.0, lx, 0.94, lz, std(top, 0.25, 0.1)); solid(lx, lz, len / 2, 0.45, 1); for (let k = -1; k <= 1; k++) { bx(0.36, 0.06, 0.36, lx + k * len / 3, 0.72, lz + 0.8, std(0x1a1a1a, 0.4)); bx(0.05, 0.7, 0.05, lx + k * len / 3, 0.36, lz + 0.8, std(0x9a9a9a, 0.3, 0.8)); } }
  const rug = (lx, lz, w, d, c) => { const o = add(new THREE.PlaneGeometry(w, d), std(c, 1), lx, 0.012, lz); o.rotation.x = -Math.PI / 2; };
  const table = (lx, lz, w, d, h, c) => { bx(w, 0.06, d, lx, h, lz, std(c, 0.4)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.06, h, 0.06, lx + sx * (w / 2 - 0.08), h / 2, lz + sz * (d / 2 - 0.08), std(c, 0.4)); solid(lx, lz, w / 2, d / 2, h); };
  const lamp = (lx, lz) => { bx(0.06, 1.5, 0.06, lx, 0.75, lz, std(0x222222, 0.4, 0.6)); add(new THREE.CylinderGeometry(0.2, 0.28, 0.32, 12, 1, true), glow(0xfff1d0), lx, 1.6, lz); };
  const plant = (lx, lz) => { add(new THREE.CylinderGeometry(0.22, 0.17, 0.45, 10), std(0x6d4c41, 0.8), lx, 0.22, lz); add(new THREE.IcosahedronGeometry(0.42, 0), std(0x3e7b36, 0.9), lx, 0.8, lz); };
  const art = (lx, ly, lz, w, h, rotY) => { const cols = ['#c0392b', '#2c3e50', '#f39c12', '#16a085', '#8e44ad', '#d35400']; const k = Math.floor(R() * 6); const o = add(new THREE.PlaneGeometry(w, h), texMat(`art${k}`, 64, 48, (c, W2, H2) => { c.fillStyle = '#f2efe6'; c.fillRect(0, 0, W2, H2); c.fillStyle = cols[k]; c.fillRect(6, 6, W2 * 0.55, H2 - 12); c.fillStyle = cols[(k + 2) % 6]; c.beginPath(); c.arc(W2 * 0.7, H2 * 0.45, 12, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 4; c.strokeRect(0, 0, W2, H2); }), lx, ly, lz); o.rotation.y = rotY; };
  // the garage (cars parked nose-out in bays along its back wall, a second row on the front wall when it's big)
  const garSize = (n) => { const per = n > 4 ? Math.ceil(n / 2) : n; return { per, w: Math.max(8, per * 3.8 + 2.4), d: n > 4 ? 18 : 11 }; };
  // the workbench by the garage door (on the -x wall at x = wx, 2 m to the side of the door). With the mod shop upgrade
  // (Dain 2026-12-09) it's a full set: a red tool chest, a pegboard of tools, a tyre stack, a lit MOD SHOP sign and
  // a tyre changer; E at a car then offers Customize. Without it, a bare bench (E there offers the upgrade).
  function workshop(wx, full) {
    const bz = -2.0, red = std(0xb3261e, 0.35, 0.4);
    bx(0.62, 0.9, 1.8, wx + 0.45, 0.45, bz, full ? red : std(0x6d6a64, 0.7, 0.2)); bx(0.7, 0.06, 1.9, wx + 0.47, 0.93, bz, std(0x6b4a2f, 0.7));
    solid(wx + 0.45, bz, 0.35, 0.95, 1);
    if (full) {
      for (let k = 0; k < 5; k++) bx(0.02, 0.1, 1.6, wx + 0.77, 0.15 + k * 0.17, bz, std(0x7d1913, 0.5, 0.3)); // drawer fronts
      add(new THREE.PlaneGeometry(1.8, 1.0).rotateY(Math.PI / 2), texMat('pegtools', 128, 72, (c, W2, H2) => {
        c.fillStyle = '#c8b48c'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#5a4c34'; for (let i = 4; i < W2; i += 7) for (let j = 4; j < H2; j += 7) c.fillRect(i, j, 1.5, 1.5);
        const tools = ['#9aa0a6', '#c62828', '#1f5fa8', '#e0b416', '#9aa0a6', '#2e7d32'];
        tools.forEach((col, i) => { c.fillStyle = col; c.fillRect(10 + i * 19, 14, 5, 30 + (i % 3) * 8); c.fillRect(6 + i * 19, 12, 13, 6); });
      }), wx + 0.16, 1.75, bz);
      add(new THREE.PlaneGeometry(2.0, 0.5).rotateY(Math.PI / 2), texMat('modsign', 256, 64, (c, W2, H2) => {
        c.fillStyle = '#111'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#ff3b3b'; c.lineWidth = 4; c.strokeRect(4, 4, W2 - 8, H2 - 8);
        c.fillStyle = '#ff5a5a'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MOD SHOP', W2 / 2, H2 / 2 + 1);
      }, true), wx + 0.16, 2.75, bz);
      const tyre = new THREE.TorusGeometry(0.31, 0.12, 8, 16).rotateX(Math.PI / 2);
      for (let k = 0; k < 4; k++) add(tyre, std(0x161616, 0.9), wx + 0.6, 0.12 + k * 0.24, bz - 1.6);
      bx(0.8, 0.9, 0.8, wx + 0.6, 0.45, bz + 1.5, std(0x37474f, 0.5, 0.4)); add(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 20), std(0x9e9e9e, 0.4, 0.6), wx + 0.6, 0.94, bz + 1.5); // tyre changer
      solid(wx + 0.6, bz - 1.6, 0.45, 0.45, 1); solid(wx + 0.6, bz + 1.5, 0.4, 0.4, 1);
    }
    spots.push({ kind: 'modbench', x: x + wx + 0.9, z: z + bz, r: 1.3 });
  }
  function garageRoom(cx, cz, n) { // (the door: on its -x wall, at its middle)
    const { per, w, d } = garSize(n), H = 3.6, Lg = LOOK.garage;
    shell(cx, cz, w, d, H, Lg);
    for (let k = 0; k < per; k++) for (const row of n > 4 ? [1, -1] : [1]) {
      const i = row === 1 ? k : per + k; if (i >= n) continue;
      const bxc = cx - w / 2 + 2.3 + k * 3.8, bz = cz + row * (d / 2 - 3.2);
      for (const s of [-1.8, 1.8]) bx(0.1, 0.01, 5.2, bxc + s, 0.012, bz, std(Lg.trim, 0.7)); // the bay lines
      const num = add(new THREE.PlaneGeometry(0.7, 0.35), texMat(`bay${i + 1}`, 96, 48, (c, W2, H2) => { c.fillStyle = '#f2c21b'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#111'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), W2 / 2, H2 / 2 + 2); }, true), bxc, 2.6, bz + row * 2.95);
      num.rotation.y = row === 1 ? Math.PI : 0;
      cars.push({ x: x + bxc, z: z + bz, h: row === 1 ? Math.PI : 0 });
    }
    for (let k = 1; k <= per; k++) bx(0.4, H, 0.4, cx - w / 2 + 0.4 + k * 3.8, H / 2, cz, std(0x9a9890, 0.9)); // columns down the middle (none in front of the door)
    for (let k = 1; k <= per; k++) solid(cx - w / 2 + 0.4 + k * 3.8, cz, 0.2, 0.2, H);
    for (let k = 0; k < per; k++) add(new THREE.BoxGeometry(1.6, 0.06, 0.2), glow(0xe9f1ff), cx - w / 2 + 2.3 + k * 3.8, H - 0.05, cz); // strip lights
    return { w, d };
  }
  // a hangar: a row of aircraft bays nose-on to the big doors on the +z wall, a walkway along the back, the door you
  // came in by on the -x wall at the back (sized for the jet: about 10 m across the wings and 15 m long)
  const HB = 22, HD = 34, HH = 10;
  function hangarRoom(n) {
    const w = n * HB + 6, Lh = LOOK.hangar;
    shell(0, 0, w, HD, HH, Lh);
    const doorM = std(0xaab0b6, 0.5, 0.4), ribM = std(0x8c939a, 0.5, 0.4);
    bx(w - 3, HH - 1.4, 0.2, 0, (HH - 1.4) / 2, HD / 2 - 0.2, doorM); // the big sliding doors (shut)
    for (let k = 0; k <= Math.round((w - 3) / 1.2); k++) bx(0.12, HH - 1.4, 0.12, -(w - 3) / 2 + k * 1.2, (HH - 1.4) / 2, HD / 2 - 0.34, ribM);
    for (let k = 1; k < Math.max(2, n * 2); k++) bx(0.08, HH - 1.4, 0.3, -(w - 3) / 2 + (k * (w - 3)) / Math.max(2, n * 2), (HH - 1.4) / 2, HD / 2 - 0.4, std(0x2b2f33, 0.6)); // panel joints
    bx(w - 3, 0.3, 0.4, 0, HH - 1.25, HD / 2 - 0.4, std(0x3a3f44, 0.5, 0.5)); // the door track
    for (let k = 0; k < n; k++) {
      const bxc = -w / 2 + 3 + HB / 2 + k * HB, bz = 3;
      for (const s of [-HB / 2 + 0.6, HB / 2 - 0.6]) bx(0.18, 0.01, 24, bxc + s, 0.012, bz, std(Lh.trim, 0.7)); // the bay lines
      bx(0.18, 0.01, 6, bxc, 0.012, bz + 9, std(0xf4f4f4, 0.7)); // the lead-in line to the doors
      const num = add(new THREE.PlaneGeometry(1.6, 0.8), texMat(`hbay${k + 1}`, 96, 48, (c, W2, H2) => { c.fillStyle = '#f2c21b'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#111'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(k + 1), W2 / 2, H2 / 2 + 2); }, true), bxc, 4.5, -HD / 2 + 0.14);
      num.rotation.y = 0;
      cars.push({ x: x + bxc, z: z + bz, h: 0 });
      // a tool chest and a fuel drum against the back wall of each bay, strip lights over it
      bx(1.6, 1.0, 0.6, bxc - 5, 0.5, -HD / 2 + 0.6, std(0xb3261e, 0.45, 0.3)); solid(bxc - 5, -HD / 2 + 0.6, 0.8, 0.3, 1);
      add(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), std(0x1f5fa8, 0.5, 0.3), bxc + 5, 0.45, -HD / 2 + 0.7);
      for (const lz of [-8, 3, 12]) add(new THREE.BoxGeometry(3.2, 0.08, 0.35), glow(0xe9f1ff), bxc, HH - 0.06, lz);
    }
    for (let k = 1; k < n; k++) { const cx2 = -w / 2 + 3 + k * HB; bx(0.5, HH, 0.5, cx2, HH / 2, -HD / 2 + 0.4, std(0x6b7076, 0.7, 0.3)); } // wall columns between the bays
    for (let k = 0; k <= n; k++) bx(0.3, 0.6, HD, -w / 2 + 3 + k * HB, HH - 0.5, 0, std(0x5d6268, 0.7, 0.4)); // roof trusses
    return { w };
  }
  let entry, exit, lit, ly = 3.6, ceil = 3.4, half;
  if (part === 'garage' && isHangar(p)) {
    const n = Math.max(1, Math.min(4, p.slots)), { w } = hangarRoom(n), dz = -HD / 2 + 3.5;
    frontDoor(-w / 2 + 0.15, dz, Math.PI / 2);
    entry = { x: x - w / 2 + 2.4, z: z + dz, h: Math.PI / 2 }; exit = { x: x - w / 2 + 0.7, z: z + dz };
    lit = { x, z }; ly = HH - 1; ceil = HH - 0.4; half = [w / 2, HD / 2];
  } else if (part === 'garage') {
    const n = Math.max(2, p.slots), G2 = garageRoom(0, 0, n);
    frontDoor(-G2.w / 2 + 0.15, 0, Math.PI / 2);
    entry = { x: x - G2.w / 2 + 2.4, z, h: Math.PI / 2 }; exit = { x: x - G2.w / 2 + 0.7, z };
    lit = { x, z }; ly = 3.3; half = [G2.w / 2, G2.d / 2];
    workshop(-G2.w / 2, hasModShop(p)); // the workbench beside the door: E buys the mod shop upgrade, or (with it) the tools are in
  } else {
    const Wd = L.w, Dp = L.d, H = p.tier === 'high' ? 3.6 : p.tier === 'mid' ? 3.8 : 2.9, dx = -Wd / 2 + 1.6;
    ceil = H - 0.25; half = [Wd / 2, Dp / 2];
    const view = p.tier === 'high' ? (p.floors > 3 || /river|quarry|valley|high point/i.test(p.addr + (p.name || '')) ? 'river' : 'street') : p.tier === 'house' ? 'street' : p.floors >= 5 ? 'river' : 'city';
    shell(0, 0, Wd, Dp, H, L, { s: [[-Wd / 2 + 1, Wd / 2 - 1]] });
    frontDoor(dx, -Dp / 2 + 0.15);
    // the window wall (high-end: floor to ceiling glass)
    if (p.tier === 'high') windowS(Dp / 2, -Wd / 2 + 1, Wd / 2 - 1, 0.05, H - 0.1, view);
    else windowS(Dp / 2, -Wd / 2 + 1, Wd / 2 - 1, 0.9, H - 0.5, view);
    // a sill wall under the window, over it nothing (the lintel from the gap)
    if (p.tier !== 'high') { bx(Wd - 2, 0.9, 0.25, 0, 0.45, Dp / 2, std(L.wall, 0.9)); bx(Wd - 2, 0.5, 0.25, 0, H - 0.25, Dp / 2, std(L.wall, 0.9)); }
    solid(0, Dp / 2, Wd / 2 - 1, 0.3, 6);
    const blanket = [0x2f4f7f, 0x7a2e2e, 0x3d6b4f, 0x5a4a7a][Math.floor(R() * 4)], sofa = [0x55606e, 0x7d5a44, 0x3b4a3a, 0xb7a88f][Math.floor(R() * 4)];
    if (p.tier === 'cheap') {
      bed(Wd / 2 - 1.0, Dp / 2 - 1.9, 2, false, blanket); // (headboard to the window)
      couch(-Wd / 2 + 2.6, 0.9, 0, 2.0, sofa); tv(-Wd / 2 + 2.6, 3.2, 2, 1.0); rug(-Wd / 2 + 2.6, 2.0, 2.2, 1.6, 0x7a6a55);
      counter(Wd / 2 - 1.6, -Dp / 2 + 0.45, 1.8, 0, 0x4a4a4a, 0xe6e0d2, true); wardrobe(Wd / 2 - 0.4, 0.2, 3, 1.2);
      table(0.6, -0.8, 0.8, 0.8, 0.74, 0x7a5a3a); lamp(-Wd / 2 + 0.5, -Dp / 2 + 1.4); art(-Wd / 2 + 0.14, 1.7, -0.6, 0.9, 0.6, Math.PI / 2);
      // a bathroom in the corner: two thin walls and a door gap
      bx(0.12, H, 2.2, 1.2, H / 2, -Dp / 2 + 1.1, std(0xcfd8dc, 0.9)); solid(1.2, -Dp / 2 + 1.1, 0.1, 1.1, 3);
      lit = { x, z };
    } else if (p.tier === 'mid') {
      bx(Wd, 0.25, 0.3, 0, H - 0.2, -1, std(0x2b2622, 0.7)); bx(Wd, 0.25, 0.3, 0, H - 0.2, 2.2, std(0x2b2622, 0.7)); // exposed beams
      bed(Wd / 2 - 1.6, Dp / 2 - 2.0, 2, true, blanket); wardrobe(Wd / 2 - 0.4, -0.6, 3, 1.8); plant(Wd / 2 - 0.6, Dp / 2 - 0.6);
      bx(0.12, 2.3, 3.2, Wd / 2 - 3.4, 1.15, Dp / 2 - 2.2, std(0x2b2622, 0.6)); solid(Wd / 2 - 3.4, Dp / 2 - 2.2, 0.1, 1.6, 2.3); // a screen round the bed
      couch(-1.6, 1.4, 0, 2.8, sofa); couch(-3.6, 2.6, 1, 1.8, sofa); tv(-1.6, 4.2, 2, 1.5); rug(-2.2, 2.6, 3.6, 2.6, 0x9a8a74); table(-1.6, 2.6, 1.2, 0.6, 0.42, 0x2b2622);
      counter(-Wd / 2 + 2.6, -Dp / 2 + 0.45, 3.2, 0, 0x1e1e1e, 0x2f3a40, true); island(-Wd / 2 + 2.8, -Dp / 2 + 2.6, 2.4, 0xe8e4dc);
      lamp(-Wd / 2 + 0.6, 3.6); plant(-Wd / 2 + 0.6, Dp / 2 - 0.6); art(Wd / 2 - 0.14, 1.8, 2.2, 1.2, 0.8, -Math.PI / 2);
      lit = { x, z };
    } else if (p.tier === 'house') {
      // a wall between the living room and the bedroom (with a doorway)
      bx(0.15, H, Dp - 3.4, 1.6, H / 2, 1.7, std(L.wall, 0.9)); solid(1.6, 1.7, 0.1, (Dp - 3.4) / 2, 3);
      bed(Wd / 2 - 1.8, Dp / 2 - 1.9, 2, true, blanket); wardrobe(Wd / 2 - 0.4, 0.4, 3, 1.6); lamp(Wd / 2 - 0.5, Dp / 2 - 0.5);
      couch(-2.4, 0.6, 0, 2.4, sofa); tv(-2.4, 3.6, 2, 1.3); rug(-2.4, 2.0, 3.0, 2.2, 0x8a3a2e); table(-2.4, 2.0, 1.0, 0.5, 0.42, 0x5b3a26);
      bx(1.6, 1.2, 0.5, -Wd / 2 + 0.4, 0.6, 2.4, std(0x8a7a6a, 0.9)); bx(0.9, 0.6, 0.3, -Wd / 2 + 0.55, 0.45, 2.4, glow(night ? 0xff7a2a : 0x2a1a12)); solid(-Wd / 2 + 0.4, 2.4, 0.3, 0.8, 1.2); // fireplace
      counter(-Wd / 2 + 2.2, -Dp / 2 + 0.45, 2.6, 0, 0x5a5048, 0xf4f1ea, true); table(-1.0, -2.2, 1.4, 0.9, 0.76, 0x7a5a3a);
      plant(-Wd / 2 + 0.5, -0.8); art(-Wd / 2 + 0.14, 1.7, 0.6, 1.0, 0.7, Math.PI / 2); art(1.52, 1.7, 3.6, 0.8, 0.6, -Math.PI / 2);
      lit = { x: x - 1.5, z };
    } else { // high-end: open plan, glass wall, bed on a platform, island kitchen, a bar
      rug(-3, 2.2, 5, 3.4, 0x3a3a3a);
      couch(-3, 1.0, 0, 3.6, 0xf2efe8); couch(-5.6, 2.6, 1, 2.4, 0xf2efe8); tv(-3, 5.4, 2, 2.0); table(-3, 2.6, 1.6, 0.8, 0.38, 0x111111);
      bx(5.4, 0.3, 4.6, Wd / 2 - 3.2, 0.15, Dp / 2 - 2.8, std(0x2a2a2a, 0.5)); solid(Wd / 2 - 3.2, Dp / 2 - 2.8, 2.7, 2.3, 0.3); // the platform
      bed(Wd / 2 - 3.2, Dp / 2 - 2.8, 2, true, 0x1c1c1c); g.children[g.children.length - 1].position.y = 0.3; // (the bed sits up on it)
      wardrobe(Wd / 2 - 0.4, -1.2, 3, 2.4);
      counter(-Wd / 2 + 3.4, -Dp / 2 + 0.45, 4.4, 0, 0xf2f2f2, 0x1d1d1d, true); island(-Wd / 2 + 3.6, -Dp / 2 + 3.0, 3.4, 0xf4f4f4);
      bx(1.8, 1.05, 0.55, 2.4, 0.52, -Dp / 2 + 0.6, std(0x3b2418, 0.4)); for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 8), std([0x2e7d32, 0x8d6e63, 0xc62828][k % 3], 0.2), 1.8 + k * 0.24, 1.2, -Dp / 2 + 0.6); // the bar
      lamp(-Wd / 2 + 0.6, 4.6); lamp(Wd / 2 - 0.6, -Dp / 2 + 0.6); plant(-Wd / 2 + 0.6, Dp / 2 - 0.7); plant(0.6, Dp / 2 - 0.7); art(-Wd / 2 + 0.14, 1.9, 0, 1.6, 1.0, Math.PI / 2); art(Wd / 2 - 0.14, 1.9, 3.2, 1.6, 1.0, -Math.PI / 2);
      lit = { x, z }; ly = 3.3;
    }
    entry = { x: x + dx, z: z - Dp / 2 + 2.4, h: 0 }; exit = { x: x + dx, z: z - Dp / 2 + 0.6 };
  }
  // the cars kept here, parked in the bays (just their looks: walk up and E drives one out)
  const parked = [];
  const mine = part === 'garage' ? garage.carsAt(p.id) : [];
  mine.slice(0, cars.length).forEach((c, k) => {
    if (!TYPES[c.ti]) return;
    const b = cars[k], v = makeVehicle(`show_${p.id}_${k}`, c.ti, c.color, { x: b.x, z: b.z, h: b.h });
    v.mods = c.mods; applyMods(v); v.show = true; v.y = y;
    v.mesh.position.set(b.x, y, b.z); v.mesh.rotation.y = b.h; v.mesh.traverse((o) => { o.castShadow = false; });
    scene.add(v.mesh); parked.push({ v, slot: c.i, x: b.x, z: b.z, r: Math.max(3, Math.max(v.T.len, v.T.wid) / 2 + 1.2) });
    boxes.push(makeBox(b.x, b.z, 1, 0, v.T.wid / 2, v.T.len / 2, y - 1, 2));
  });
  addBoxes(owner, boxes);
  const R2 = {
    kind: 'home', own: true, prop: p, part, under: true, store: { name: fullName(p), alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x, y, z, w: 60, d: 60, cs: 1, sn: 0, exit, entry, spots, parked, bays: cars, ceil, half,
    lx: lit.x, lz: lit.z, ly, light: L.light,
    onLeave() { for (const c of parked) { scene.remove(c.v.mesh); freeCarMesh(c.v.mesh); } parked.length = 0; },
  };
  return R2;
}
// Go in: build the room (part 'home' or 'garage') under the door and stand at its entry (or, having just parked, by your
// car in the garage). Returns where to stand.
// guest: let in by the owner at their doorbell (main.js): their home, never the garage (that's the guest's own cars)
export function enter(p, part = hasHome(p) ? 'home' : 'garage', atCar = -1, guest = false) {
  interior.leave();
  if (guest) part = 'home';
  if (part === 'garage' && !hasGarage(p)) part = 'home';
  if (part === 'home' && !hasHome(p)) part = 'garage';
  const gy = W.groundHeight(p.x, p.z), R = build(p, p.x, gy - DEPTH, p.z, part);
  if (guest) R.guest = true;
  interior.enterOwn(R);
  const c = atCar >= 0 && R.parked.find((q) => q.slot === atCar);
  if (c) return isHangar(p) ? { x: c.x + Math.max(2.2, c.v.T.wid / 2 + 1.5), y: R.y, z: c.z - c.v.T.len / 2 + 1.5, h: -Math.PI / 2 } : { x: c.x + 2.2, y: R.y, z: c.z, h: Math.PI / 2 };
  return { x: R.entry.x, y: R.y, z: R.entry.z, h: R.entry.h };
}
// what's within reach inside: 'exit', a bed, the wardrobe, the TV, or a parked car ({ kind: 'car', slot })
export function insideNear(x, z) {
  const R = interior.room; if (!R?.own) return null;
  if (R.half && (Math.abs(x - R.x) > R.half[0] + 0.5 || Math.abs(z - R.z) > R.half[1] + 0.5)) return { kind: 'lost' }; // (outside the walls somehow)
  if (Math.hypot(R.exit.x - x, R.exit.z - z) < 1.6) return { kind: 'exit' };
  for (const c of R.parked) if (Math.hypot(c.x - x, c.z - z) < c.r) return { kind: 'car', slot: c.slot, c };
  if (R.guest) return null; // (a visitor: the way out only)
  let best = null, bd = Infinity;
  for (const s of R.spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < s.r && d < bd) { bd = d; best = s; } }
  return best;
}
export function toggleTv(s) { const on = s.screen.material.color.getHex() !== 0x0a0a0c; s.screen.material = on ? glow(0x0a0a0c) : texMat('tvon', 128, 72, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a6fd6'); gr.addColorStop(1, '#d63a8a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 16px Arial'; c.textAlign = 'center'; c.fillText('QC NEWS', w / 2, h / 2 + 5); }, true); return !on; }
