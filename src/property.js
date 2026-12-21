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
import { STORY } from './story/mode.js';
import * as W from './world.js';
import { allProps } from './regions/index.js';
import * as interior from './interiors.js';
import * as garage from './garage.js';
import { makeBox, addBoxes } from './city/collide.js';
import { mat } from './character.js';
import { makeVehicle, TYPES } from './vehicles.js';
import { applyMods } from './carmods.js';
import { freeCarMesh } from './carmodel.js';
import * as D from './decor.js';
import { textTexture } from './util.js';
import * as F from './furniture.js';
const G = D.G;

export const TIERS = {
  cheap: { label: 'Apartment', blurb: 'A small apartment with a bed and a TV.' },
  mid: { label: 'Condo / loft', blurb: 'A condo or loft with big windows and a kitchen.' },
  house: { label: 'House', blurb: 'A house with a yard and a garage.' },
  high: { label: 'High-end', blurb: 'A high-end home with river or city views.' },
  pent: { label: 'Penthouse', blurb: 'The top floor of one of the tallest buildings in the Quad Cities: the biggest, most luxurious home there is, with a private garage.' },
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
// listings taken out of the game: whoever owned one gets its price back into the bank and its cars go to the lot
// (Dain 2026-12-19: Loft 5A in the Wells Fargo Building was the heist bank's own building)
const RETIRED = { 'dav-wells': { price: 24000, name: 'Wells Fargo Building, Loft 5A' } };
const refunded = new Set(); // (this session: the profile can be applied more than once before it's saved again)
// a listing taken off the market (nosale) is shown only to whoever already owns it
export const listed = (p) => !!p && (!p.nosale || own.has(p.id));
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
export function setData(d, apply = true) { // apply: the profile is going live (refunds for retired listings)
  own.clear();
  const gone = [];
  if (d && Array.isArray(d.o)) for (const id of d.o.slice(0, 40)) if (typeof id === 'string') { if (RETIRED[id]) gone.push(id); else own.add(id); }
  for (const id of gone) {
    if (!apply || refunded.has(id)) continue; refunded.add(id);
    const r = RETIRED[id], moved = garage.evict(id); F.forget(id);
    ctx?.refund?.(r.price, `${r.name} bought back`);
    ctx?.announce('PROPERTY BOUGHT BACK', `${r.name} is no longer for sale: $${r.price.toLocaleString()} back to your bank`);
    if (moved) ctx?.feed(`${moved} car${moved > 1 ? 's' : ''} moved to the Arnett Auto lot`);
    ctx?.saved();
  }
  lastIn = d && typeof d.l === 'string' && own.has(d.l) ? d.l : '';
  shopIn.clear(); if (d && Array.isArray(d.m)) for (const id of d.m.slice(0, 40)) if (typeof id === 'string' && own.has(id)) shopIn.add(id);
  slots();
}
export const lastInside = () => (lastIn ? byId.get(lastIn) || null : null);
// owned places' car slots raise how many cars you can own
function slots() { let n = 0; for (const id of own) n += byId.get(id)?.slots || 0; garage.setExtraSlots(Math.min(MAX_SLOTS, n)); }
// buy with pay(n) (the site's api.spend: bank, then cash; a For Sale sign: cash) -> true when it's yours
export function buy(p, pay) {
  if (!p || own.has(p.id) || STORY || p.nosale) return false; // (story mode: Flynn is 17)
  if (!pay(p.price)) return false;
  own.add(p.id); slots(); markers.forEach((m, id) => { if (id === p.id) dropMarker(id); });
  ctx?.announce('PROPERTY PURCHASED', fullName(p)); ctx?.sound('goal'); ctx?.saved();
  return true;
}
export function sell(p, addCash) {
  if (!p || !own.has(p.id)) return false;
  if (interior.room?.prop === p) return false; // (not while you're standing in it)
  own.delete(p.id); shopIn.delete(p.id); F.forget(p.id); if (lastIn === p.id) lastIn = '';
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
// ---- hangar fronts: the buildings are plain map footprints, so each hangar property gets real hangar doors on the
// wall nearest its door spot (sliding panels, a walk-in door where the marker is, a sign, floodlights, an apron line)
const fronts = new Map(); // id -> THREE.Group, or false while its building isn't streamed in yet
let HM = null;
function hangarMats() {
  if (HM) return HM;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d'); x.fillStyle = '#c9ccce'; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 8; i++) { x.fillStyle = '#a9adb0'; x.fillRect(i * 8, 0, 2, 64); x.fillStyle = '#e2e4e5'; x.fillRect(i * 8 + 4, 0, 1, 64); } // corrugation
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  HM = {
    corr: t,
    frame: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.6, metalness: 0.4 }),
    band: new THREE.MeshStandardMaterial({ color: 0x1f4f8f, roughness: 0.5 }),
    win: new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.15, metalness: 0.6, emissive: 0x2a3a4a, emissiveIntensity: 0.25 }),
    door: new THREE.MeshStandardMaterial({ color: 0x2d5b8a, roughness: 0.5, metalness: 0.3 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xfff1c8, emissiveIntensity: 1.6 }),
    line: new THREE.MeshBasicMaterial({ color: 0xf2c12e, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  for (const m of Object.values(HM)) if (m.userData) m.userData.keep = true;
  return HM;
}
// the footprint wall closest to the door spot: { ax, az, ux, uz, L, nx, nz, t (door along it), top }
function hangarWall(p) {
  let best = null;
  for (const f of W.footprintsNear(p.x, p.z, 30)) {
    const n = f.length / 2; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += f[i * 2]; cz += f[i * 2 + 1]; } cx /= n; cz /= n;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = f[i * 2], az = f[i * 2 + 1], bx = f[j * 2], bz = f[j * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 8) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, t = Math.max(0, Math.min(L, (p.x - ax) * ux + (p.z - az) * uz));
      const d = Math.hypot(ax + ux * t - p.x, az + uz * t - p.z);
      if (d > 7 || (best && d >= best.d)) continue;
      let nx = uz, nz = -ux; if ((ax - cx) * nx + (az - cz) * nz < 0) { nx = -nx; nz = -nz; } // pointing out of the building
      best = { d, ax, az, ux, uz, L, nx, nz, t };
    }
  }
  if (best) best.top = W.roofAt(best.ax + best.ux * best.t - best.nx * 2, best.az + best.uz * best.t - best.nz * 2);
  return best;
}
function makeFront(p) {
  const w = hangarWall(p); if (!w) return false;
  const M = hangarMats(), g = new THREE.Group(), gy = W.groundHeight(p.x, p.z);
  const wallH = Number.isFinite(w.top) && w.top > gy + 4 ? w.top - gy : 8;
  const DW = Math.min(w.L - 3, p.slots >= 4 ? 34 : p.slots >= 2 ? 26 : 20), DH = Math.max(4.2, Math.min(wallH - 1.2, DW * 0.42, 11));
  // the doors' middle: on the door spot, kept inside the wall
  const mid = Math.max(DW / 2 + 1.2, Math.min(w.L - DW / 2 - 1.2, w.t));
  const at = (s, y, o) => new THREE.Vector3(w.ax + w.ux * s + w.nx * o, gy + y, w.az + w.uz * s + w.nz * o);
  const yaw = Math.atan2(w.nx, w.nz);
  const box = (sw, sh, sd, mat, s, y, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), mat); m.position.copy(at(s, y, o)); m.rotation.y = yaw; g.add(m); return m; };
  // sliding panels (alternate ones a little proud, like stacked leaves), corrugated
  const nP = Math.max(3, Math.round(DW / 5)), pw = DW / nP;
  for (let i = 0; i < nP; i++) {
    const mat = new THREE.MeshStandardMaterial({ map: M.corr.clone(), roughness: 0.55, metalness: 0.35 });
    mat.map.repeat.set(pw / 1.2, DH / 4); mat.map.needsUpdate = true;
    box(pw - 0.04, DH, 0.12, mat, mid - DW / 2 + pw * (i + 0.5), DH / 2, 0.08 + (i % 2) * 0.1);
  }
  box(DW, 0.5, 0.06, M.band, mid, DH * 0.62, 0.3); // a painted band with a row of windows
  for (let i = 0; i < nP; i++) box(pw * 0.55, 0.55, 0.06, M.win, mid - DW / 2 + pw * (i + 0.5), DH * 0.78, 0.26);
  // the frame: two posts, a header beam, a track
  box(0.5, DH + 0.6, 0.45, M.frame, mid - DW / 2 - 0.25, (DH + 0.6) / 2, 0.22);
  box(0.5, DH + 0.6, 0.45, M.frame, mid + DW / 2 + 0.25, (DH + 0.6) / 2, 0.22);
  box(DW + 1, 0.6, 0.5, M.frame, mid, DH + 0.3, 0.25);
  box(DW + 1, 0.12, 0.3, M.frame, mid, 0.06, 0.3);
  // the walk-in door where the marker is: in a door panel if it falls on the doors, else in the wall
  const ws = Math.max(0.8, Math.min(w.L - 0.8, w.t)), onDoors = Math.abs(ws - mid) < DW / 2 - 0.7, wo = onDoors ? 0.32 : 0.06;
  box(1.25, 2.35, 0.08, M.frame, ws, 1.17, wo);
  box(1.0, 2.15, 0.1, M.door, ws, 1.08, wo + 0.02);
  box(0.45, 0.4, 0.04, M.win, ws, 1.65, wo + 0.08);
  box(0.06, 0.06, 0.18, M.frame, ws + 0.35, 1.05, wo + 0.12); // handle
  box(0.4, 0.14, 0.3, M.lamp, ws, 2.55, wo + 0.12);
  // floodlights on the header
  for (const s of [mid - DW / 2 + 1.5, mid + DW / 2 - 1.5]) { box(0.7, 0.3, 0.6, M.frame, s, DH + 0.75, 0.6); box(0.6, 0.06, 0.5, M.lamp, s, DH + 0.58, 0.62); }
  // the sign on the header (or on the wall above it if there's room)
  const short = (p.sign || p.name.replace(/^Davenport Municipal /, '').replace(/^West Ramp /, '').replace(/^East Ramp /, '')).toUpperCase();
  const field = p.field || (p.town === 'Davenport' ? 'DAVENPORT MUNICIPAL AIRPORT' : 'QUAD CITY INTERNATIONAL'); // (a hangar off the airports names its own field)
  const tex = textTexture([short, field], { w: 768, h: 160, bg: '#f2c12e', fg: '#16181b', size: 78 });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(DW * 0.55, 10), Math.min(DW * 0.55, 10) * 160 / 768), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  const sy = wallH - DH > 2.4 ? DH + 1.4 + sm.geometry.parameters.height / 2 : DH + 0.3;
  sm.position.copy(at(mid, sy, wallH - DH > 2.4 ? 0.08 : 0.52)); sm.rotation.y = yaw; g.add(sm);
  // the apron: a yellow lead-in line from the doors' middle out to the parking pad
  const run = p.car ? Math.max(8, Math.min(40, (p.car[0] - (w.ax + w.ux * mid)) * w.nx + (p.car[1] - (w.az + w.uz * mid)) * w.nz)) : 20;
  const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.3, run), M.line); ln.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); // flat, running out from the doors
  const lc = at(mid, 0, run / 2 + 0.5); lc.y = W.groundHeight(lc.x, lc.z) + 0.04; ln.position.copy(lc); g.add(ln);
  g.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
  scene.add(g);
  return g;
}
function dropFront(id) {
  const g = fronts.get(id); fronts.delete(id); if (!g) return;
  scene.remove(g);
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) { o.material.map.dispose(); o.material.dispose(); } } });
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
      if (!have && d < NEAR && listed(p) && W.tiles.has(`${Math.floor(p.x / 200)}_${Math.floor(p.z / 200)}`)) { const g = makeMarker(p); markers.set(p.id, g); if (!g) markers.delete(p.id); }
      else if (have && d > FAR) dropMarker(p.id);
      if (isHangar(p)) { const f = fronts.get(p.id); if (!f && d < NEAR) fronts.set(p.id, makeFront(p)); else if (f !== undefined && d > FAR) dropFront(p.id); }
    }
  }
  const op = 0.22 + 0.1 * Math.sin(pulse * 3);
  if (S) { S.doorM.opacity = op; S.padM.opacity = inCar ? 0.6 : 0.25; }
}
// the door you're standing at (yours or for sale), on foot
// a street parking spot on top of a garage spot or in front of a door stays empty (the same for every player: static data)
export function blocksSpot(x, z) {
  for (const p of list) {
    if (Math.abs(p.x - x) > 40 || Math.abs(p.z - z) > 40) continue;
    if (Math.hypot(p.x - x, p.z - z) < 4) return true;
    if (p.car && Math.hypot(p.car[0] - x, p.car[1] - z) < 6) return true;
  }
  return false;
}
export function doorNear(x, z, r = 2.2) {
  let best = null, bd = r;
  for (const p of list) { if (!listed(p)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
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
const std = D.std, glow = (c) => D.basic(c); // (decor.js: shared, cached)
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
// look per tier: floor [texture, tint, metres a repeat, roughness], walls [tint, texture, metres a repeat], trim, ceiling
// (unlit: decor.js), the room light (colour, intensity), the view out and the size. (2026-12-09: textured, dressed rooms)
const LOOK = {
  cheap: { floor: ['greywood', 0xe8e2d8, 2.4, 0.6], wall: [0xe6dfd0, 'plaster', 2], trim: 0xf4f1ea, ceil: 0xcfc9bd, light: [0xfff0d0, 9], view: 'city', w: 9, d: 8 },
  mid: { floor: ['concrete', 0xc9c2b8, 4, 0.45], wall: [0xffffff, 'brick', 1.2], trim: 0x1f1d1b, ceil: 0x55504a, light: [0xffe2b8, 12], view: 'river', w: 14, d: 11 },
  house: { floor: ['oak', 0xffffff, 2.4, 0.5], wall: [0xece2cf, 'plaster', 2], trim: 0xf7f4ee, ceil: 0xd2ccc2, light: [0xfff0d8, 12], view: 'street', w: 13, d: 12, crown: true },
  high: { floor: ['marble', 0xf4f2ee, 1.6, 0.34], wall: [0xf4f2ee, 'plaster', 2], trim: 0x1b1b1b, ceil: 0xd8d6d2, light: [0xffffff, 18], view: 'river', w: 20, d: 15 },
  // the penthouses (Phase 5, 2026-12-20: $2-5M homes): twice the floor of the high-end place, a 4.4 m ceiling, brass trim
  pent: { floor: ['marble', 0xe9e4da, 2.2, 0.28], wall: [0xf2ede4, 'plaster', 2.4], trim: 0xb08d57, ceil: 0xdedad2, light: [0xfff4e4, 24], view: 'river', w: 28, d: 20 },
  garage: { floor: ['epoxy', 0xd2d6da, 2.5, 0.45], wall: [0xd4d6d8, 'plaster', 2], trim: 0xf2c21b, ceil: 0x7c8086, ceilTex: 'concrete', ceilTile: 4, light: [0xf2f6ff, 16], view: null },
  hangar: { floor: ['epoxy', 0xb9bec2, 4, 0.4], wall: [0xc9ccce, 'ribs', 1.6], trim: 0xf2c21b, ceil: 0x6f747a, ceilTex: 'concrete', ceilTile: 6, light: [0xf2f6ff, 70], view: null },
};
// where the furniture-store extras stand in each home tier (room coords: [x, z, quarter turns to face into the room];
// neon: [x, y, z, facing]; plants: extra pots in order). Planned round the furniture every place of that tier has.
const DECOR_SPOTS = {
  cheap: { aquarium: [-4.1, 1.7, 1], barcart: [-0.6, -3.55, 0], gaming: [0.7, 3.45, 2], arcade: [-4.05, 0.45, 1], neon: [-0.6, 2.05, -3.86, 0],
    plants: [[-4.05, 3.55], [-3.3, 3.6], [1.6, -1.4]] },
  mid: { pool: [2.2, -0.4, 1], aquarium: [-6.6, -0.9, 1], barcart: [-1.0, -5.15, 0], gaming: [4.4, -5.0, 0], bookcase: [3.16, 3.3, 3], jukebox: [-6.55, 1.9, 1],
    arcade: [6.5, 1.0, 3], neon: [4.4, 2.5, -5.36, 0], plants: [[3.0, 5.0], [0.3, 4.9], [-6.4, -2.1], [-0.2, -5.05], [6.4, -2.0], [5.0, -2.0]] },
  house: { pool: [3.9, -4.3, 1], aquarium: [-6.1, -2.6, 1], barcart: [-1.2, -5.6, 0], gaming: [5.95, 2.4, 3], bookcase: [6.2, -3.2, 3], jukebox: [6.05, -1.6, 3],
    arcade: [0.6, -5.5, 0], neon: [3.9, 1.95, -5.86, 0], plants: [[-6.0, 5.6], [0.9, 5.6], [1.1, -3.0], [-6.0, -4.3], [2.2, 5.6], [-0.4, -0.3]] },
  high: { pool: [2.2, 0.6, 1], aquarium: [-9.6, -2.4, 1], barcart: [5.0, -7.0, 0], gaming: [9.45, 1.2, 3], bookcase: [-9.6, -5.6, 1], jukebox: [-0.6, -7.0, 0],
    arcade: [-1.8, -7.0, 0], neon: [-1.2, 2.6, -7.36, 0], plants: [[-9.4, -1.0], [3.4, 6.9], [-5.0, 6.9], [9.4, -3.1], [-9.4, 3.2], [5.6, -5.5]] },
  pent: { pool: [4.0, -1.6, 1], aquarium: [-13.55, -3.6, 1], barcart: [1.6, -9.5, 0], gaming: [9.6, -9.3, 0], bookcase: [13.75, -6.2, 3], jukebox: [-3.4, -9.55, 0],
    arcade: [-1.0, -9.5, 0], neon: [9.6, 2.9, -9.86, 0], plants: [[-13.4, -9.4], [6.6, 9.3], [-4.6, 9.3], [13.4, -9.4], [-13.4, 9.3], [0.6, 1.6]] },
};
// Build one of the place's rooms at (x, y, z): part 'home' (door on its -z wall) or 'garage' (door on its -x wall).
// Every wall is closed: the door you came in by is a door on the wall, not a hole (walking through it used to take you out
// into the dark under the street). Returns the interiors.js room.
// photo: { ci, oi } builds it for a shop picture instead (furnthumbs.js): that option in, not in the scene, no collision,
// no parked cars; focus says where each piece stands, for the camera
function build(p, x, y, z, part, guest = false, photo = null) {
  const FX = F.pick(p, part, guest, photo); // the furniture and decor bought for this place (furniture.js; {} = as it came)
  // the biggest vehicle kept in this garage sets its bays (garSize); a guest gets the owner's from the doorbell answer
  const B = part === 'garage' && !isHangar(p) && !photo ? (guest ? guestBig : bigOf(garage.carsAt(p.id).slice(0, Math.max(2, p.slots)))) : null;
  const hi = p.tier === 'high' || p.tier === 'pent'; // (the penthouse dresses like the high-end place, and more)
  const L = LOOK[p.tier], g = new THREE.Group(); g.position.set(x, y, z); if (!photo) scene.add(g);
  const boxes = [], owner = `prop_${p.id}`, spots = [], cars = [];
  const focus = {}, mark = (k, lx, ly, lz) => { if (!focus[k]) focus[k] = [x + lx, y + ly, z + lz]; };
  const R = rng(p.id), night = !!ctx?.night?.();
  const K = D.kit(g);
  const add = (geo, mt, lx, ly, lz, parent = g) => K.add(geo, mt, lx, ly, lz, parent);
  const bx = (sx, sy, sz, lx, ly, lz, mt, parent) => K.box(sx, sy, sz, lx, ly, lz, mt, parent);
  const solid = (lx, lz, hx, hz, h = 3) => boxes.push(makeBox(x + lx, z + lz, 1, 0, hx, hz, y - 1, h + 1)); // axis-aligned, in room coords
  let H = 3; // the room's height (set below; the lights hang from it)
  // a room's shell: floor, ceiling, walls with gaps ([from, to] along the wall) for doors and windows
  function shell(cx, cz, w, d, Hs, look, gaps = {}) {
    const [fk, fc, ft, fr] = look.floor, [wc, wk, wt] = look.wall, wm = std(wc, 0.92, 0, wk), trim = std(look.trim, 0.45);
    K.tbox(w, 0.2, d, cx, -0.1, cz, std(fc, fr, 0, fk), ft);
    K.tbox(w, 0.2, d, cx, Hs + 0.1, cz, D.basic(look.ceil, look.ceilTex || 'ceil'), look.ceilTile || 2);
    const side = (key, ax, len, at) => { // ax 'x': a wall along x at z = at; 'z': along z at x = at
      const gs = (gaps[key] || []).slice().sort((a, b) => a[0] - b[0]), segs = []; let s = -len / 2;
      for (const [a, b] of gs) { if (a > s) segs.push([s, a]); s = Math.max(s, b); }
      if (s < len / 2) segs.push([s, len / 2]);
      for (const [a, b] of segs) {
        const c = (a + b) / 2, l = b - a;
        if (ax === 'x') { K.tbox(l, Hs, 0.25, cx + c, Hs / 2, at, wm, wt); solid(cx + c, at, l / 2, 0.3, 6); }
        else { K.tbox(0.25, Hs, l, at, Hs / 2, cz + c, wm, wt); solid(at, cz + c, 0.3, l / 2, 6); }
      }
      for (const [a, b] of gs) { const c = (a + b) / 2, l = b - a; // a lintel over each gap
        if (ax === 'x') K.tbox(l, 0.6, 0.25, cx + c, Hs - 0.3, at, wm, wt); else K.tbox(0.25, 0.6, l, at, Hs - 0.3, cz + c, wm, wt); }
    };
    side('n', 'x', w, cz - d / 2); side('s', 'x', w, cz + d / 2); side('w', 'z', d, cx - w / 2); side('e', 'z', d, cx + w / 2);
    // skirting all round (and a crown moulding where the look has one)
    const sk = (h, yy, t) => { bx(w - 0.25, h, t, cx, yy, cz + d / 2 - 0.125 - t / 2, trim); bx(w - 0.25, h, t, cx, yy, cz - d / 2 + 0.125 + t / 2, trim); bx(t, h, d - 0.25, cx + w / 2 - 0.125 - t / 2, yy, cz, trim); bx(t, h, d - 0.25, cx - w / 2 + 0.125 + t / 2, yy, cz, trim); };
    sk(0.12, 0.06, 0.03);
    if (look.crown) sk(0.1, Hs - 0.05, 0.05);
  }
  // the front door you came in by (on the -z wall at lx), with an EXIT plaque
  function frontDoor(lx, lz, rot = 0) {
    const d = new THREE.Group(); d.position.set(lx, 0, lz); d.rotation.y = rot; g.add(d);
    const gar = p.tier === 'garage' || part === 'garage', casing = std(gar ? 0x3a3f44 : L.trim, 0.45);
    K.tbox(1.0, 2.15, 0.06, 0, 1.075, 0.03, D.cabMat(gar ? 0x6a7680 : hi ? 0x2a2a2a : p.tier === 'mid' ? 0x3a2c22 : 0x6b4630), 1.0, d); // (one big panel door)
    for (const s of [-1, 1]) bx(0.08, 2.25, 0.1, s * 0.54, 1.12, 0.05, casing, d); bx(1.16, 0.08, 0.1, 0, 2.2, 0.05, casing, d);
    bx(0.04, 0.04, 0.16, 0.38, 1.05, 0.1, std(0xc8a24a, 0.25, 0.9), d); bx(0.14, 0.025, 0.025, 0.33, 1.05, 0.17, std(0xc8a24a, 0.25, 0.9), d); // the handle
    add(new THREE.PlaneGeometry(0.5, 0.16), texMat('exit', 128, 40, (c, w, h) => { c.fillStyle = '#2e7d32'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 28px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', w / 2, h / 2 + 1); }, true), 0, 2.45, 0.06, d);
    if (!gar) { const mt = add(G.plane, std(0x3b352e, 1, 0, 'carpet'), 0, 0.008, 0.6, d); mt.scale.set(1.1, 0.7, 1); mt.rotation.x = -Math.PI / 2; } // the doormat
  }
  // a window onto the view (backdrop plane behind the opening): on the +z wall (z = at) from a to b along x;
  // style: 'blinds' (half down), 'loft' (black steel grid), 'curtains', 'glass' (thin black frames, floor to ceiling)
  function windowS(at, a, b, y0, y1, kind, style) {
    const w = b - a, c = (a + b) / 2, tm = std(L.trim, 0.45, style === 'loft' || style === 'glass' ? 0.5 : 0);
    const v = add(new THREE.PlaneGeometry(w + 6, (y1 - y0) + 3), viewMat(kind, night), c, (y0 + y1) / 2, at + 2.5); v.rotation.y = Math.PI;
    const glass = add(G.plane, m('glass', () => new THREE.MeshStandardMaterial({ color: 0xbfd8e6, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false })), c, (y0 + y1) / 2, at + 0.02); glass.scale.set(w, y1 - y0, 1); glass.rotation.y = Math.PI;
    bx(w, 0.08, 0.3, c, y0, at, tm); bx(w, 0.08, 0.3, c, y1, at, tm);
    const n = Math.max(1, Math.round(w / (style === 'loft' ? 1.1 : 1.6)));
    for (let k = 0; k <= n; k++) bx(style === 'glass' ? 0.05 : 0.07, y1 - y0, 0.12, a + (w * k) / n, (y0 + y1) / 2, at, tm);
    if (style === 'loft') for (let yy = y0 + 0.7; yy < y1 - 0.2; yy += 0.7) bx(w, 0.05, 0.1, c, yy, at, tm); // the steel grid
    if (style !== 'glass') bx(w + 0.2, 0.05, 0.28, c, y0 + 0.03, at - 0.12, std(L.trim, 0.45)); // the sill
    if (style === 'blinds') { const bl = K.tbox(w, (y1 - y0) * 0.42, 0.03, c, y1 - (y1 - y0) * 0.21 - 0.04, at - 0.09, std(0xf2f0ea, 0.7, 0, 'blind'), 0.6); bx(w + 0.1, 0.08, 0.1, c, y1 - 0.02, at - 0.09, std(0xe8e6e0, 0.5)); void bl; }
    if (style === 'curtains') {
      const cm = std(p.tier === 'house' ? 0x8a3a2e : 0x6e7f8a, 0.95, 0, 'curtain'), top = Math.min(H - 0.12, y1 + 0.35);
      for (const s of [-1, 1]) K.tbox(0.9, top - 0.05, 0.08, c + s * (w / 2 + 0.05), top / 2, at - 0.2, cm, 0.5);
      K.cyl(0.02, w + 2, c, top, at - 0.2, std(0x2a2a2a, 0.4, 0.6)).rotation.z = Math.PI / 2;
    }
    // the daylight through it, a soft patch on the floor
    if (!night) { const sp = add(G.plane, D.glowMat(0xfff1d8, 0.09), c, 0.015, at - 1.6); sp.scale.set(w * 1.05, 3.4, 1); sp.rotation.x = -Math.PI / 2; sp.renderOrder = 2; }
  }
  // furniture (axis-aligned; r = 0 / 1 / 2 / 3 quarter turns)
  const rotG = (lx, lz, r, ly = 0) => { const o = new THREE.Group(); o.position.set(lx, ly, lz); o.rotation.y = (r * Math.PI) / 2; g.add(o); return o; };
  const ext = (r, a, b) => (r % 2 ? [b, a] : [a, b]);
  // where a local (u, v) offset of a turned piece lands in the room
  const at2 = (lx, lz, r, u, v) => { const a = (r * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); return [lx + u * c + v * s, lz - u * s + v * c]; };
  const wood = (c) => std(c, 0.55, 0, 'wood');
  function lampOn(o, lx, ly, lz) { K.cyl(0.07, 0.02, lx, ly, lz, std(0x2a2a2a, 0.4, 0.5), o); K.cyl(0.015, 0.3, lx, ly + 0.15, lz, std(0xb08d57, 0.3, 0.8), o); const sh = add(D.G.cone, D.basic(0xffe6bf), lx, ly + 0.38, lz, o); sh.scale.set(0.34, 0.24, 0.34); K.pool(0.55, lx, ly + 0.55, lz, 0xffd9a0, 0.16, 'down', o); }
  function nightstand(o, u, v, col) { bx(0.48, 0.55, 0.42, u, 0.275, v, wood(col), o); bx(0.4, 0.02, 0.01, u, 0.38, v + 0.215, std(0x1a1a1a, 0.5), o); lampOn(o, u, 0.56, v); }
  function bed(lx, lz, r, wide, col, opt = {}) {
    if (FX.bed) { col = FX.bed.lin; opt = { ...opt, frame: FX.bed.frame, soft: !!FX.bed.soft }; } // (the bed bought for the place)
    mark('bed', lx, 0.5 + (opt.y || 0), lz);
    const ly = opt.y || 0, o = rotG(lx, lz, r, ly), w = wide ? 1.9 : 1.4, l = 2.1, frame = opt.frame ?? 0x3b2a1e;
    const fm = opt.soft ? std(frame, 0.95, 0, 'fabric') : wood(frame);
    bx(w + 0.1, 0.3, l, 0, 0.2, 0, fm, o); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.07, 0.06, 0.07, sx * (w / 2), 0.03, sz * (l / 2 - 0.05), std(0x1a1a1a, 0.5), o);
    bx(w, 0.22, l - 0.1, 0, 0.46, 0.02, std(0xf4f1ea, 0.95, 0, 'fabric'), o);
    bx(w + 0.06, 0.07, l * 0.66, 0, 0.6, 0.32, std(col, 0.95, 0, 'fabric'), o); // the duvet
    bx(w + 0.08, 0.075, 0.12, 0, 0.6, 0.32 - l * 0.33 + 0.06, std(0xf4f1ea, 0.95, 0, 'fabric'), o); // its turned-down top
    bx(w + 0.1, 0.03, 0.5, 0, 0.645, l / 2 - 0.35, std(D.shadeHex(col, 0.6), 0.95, 0, 'fabric'), o); // a throw over the foot
    K.tbox(w + 0.14, opt.soft ? 1.25 : 1.0, 0.1, 0, opt.soft ? 0.72 : 0.6, -l / 2, fm, 0.8, o); // the headboard
    for (const sx of wide ? [-0.46, 0.46] : [0]) { const pw = add(D.G.blob, std(0xffffff, 0.95, 0, 'fabric'), sx, 0.68, -l / 2 + 0.3, o); pw.scale.set(0.62, 0.16, 0.34); }
    if (wide) { const cu = add(D.G.blob, std(D.shadeHex(col, 1.3), 0.95, 0, 'fabric'), 0, 0.72, -l / 2 + 0.48, o); cu.scale.set(0.4, 0.26, 0.14); }
    for (const s of opt.stands || []) { nightstand(o, s * (w / 2 + 0.36), -l / 2 + 0.28, frame); const [sx2, sz2] = at2(lx, lz, r, s * (w / 2 + 0.36), -l / 2 + 0.28); const [hx2, hz2] = ext(r, 0.24, 0.21); solid(sx2, sz2, hx2, hz2, 0.6); }
    const [hx, hz] = ext(r, w / 2 + 0.1, l / 2); solid(lx, lz, hx, hz, 0.7 + ly);
    spots.push({ kind: 'bed', x: x + lx, z: z + lz, r: Math.max(hx, hz) + 1.1 });
  }
  function couch(lx, lz, r, len, col) {
    const so = FX.sofa; if (so) col = so.col; // (a sofa bought for the place: its colour, leather or fabric)
    mark('sofa', lx, 0.5, lz);
    const sm = (c) => (so?.leather ? std(c, 0.42, 0.05) : std(c, 0.95, 0, 'fabric'));
    const o = rotG(lx, lz, r), fab = sm(col), dk = sm(D.shadeHex(col, 0.82));
    bx(len, 0.3, 0.9, 0, 0.21, 0, dk, o); bx(len - 0.36, 0.5, 0.2, 0, 0.62, -0.35, fab, o);
    for (const s of [-1, 1]) { bx(0.2, 0.58, 0.9, s * (len / 2 - 0.1), 0.35, 0, dk, o); bx(0.06, 0.06, 0.06, s * (len / 2 - 0.12), 0.03, 0.36, std(0x1a1a1a, 0.5), o); bx(0.06, 0.06, 0.06, s * (len / 2 - 0.12), 0.03, -0.36, std(0x1a1a1a, 0.5), o); }
    const n = Math.max(1, Math.round((len - 0.4) / 0.78)), cw = (len - 0.4) / n;
    for (let k = 0; k < n; k++) { const cx2 = -len / 2 + 0.2 + cw * (k + 0.5); bx(cw - 0.03, 0.14, 0.66, cx2, 0.43, 0.08, fab, o); const bk = add(D.G.blob, fab, cx2, 0.72, -0.2, o); bk.scale.set(cw - 0.06, 0.42, 0.18); }
    const pc = [0xe9dfc8, 0xc0392b, 0x2c3e50, 0xd4a017][Math.floor(R() * 4)];
    for (const s of [-1, 1]) { const pl = add(D.G.blob, std(pc, 0.95, 0, 'fabric'), s * (len / 2 - 0.38), 0.66, -0.12, o); pl.scale.set(0.38, 0.34, 0.13); pl.rotation.z = s * 0.25; }
    const [hx, hz] = ext(r, len / 2, 0.45); solid(lx, lz, hx, hz, 0.8);
  }
  function tv(lx, lz, r, size) {
    const o = rotG(lx, lz, r), w = size * 0.9;
    bx(w, 0.45, 0.42, 0, 0.27, 0, D.cabMat(hi ? 0x232323 : 0x5a3f2c), o); bx(w + 0.02, 0.03, 0.44, 0, 0.51, 0, wood(0x4a3424), o); // the media console
    for (const sx of [-1, 1]) bx(0.05, 0.05, 0.4, sx * (w / 2 - 0.06), 0.025, 0, std(0x1a1a1a, 0.4, 0.6), o);
    bx(0.04, 0.3, 0.04, 0, 0.66, -0.05, std(0x1a1a1a, 0.4, 0.6), o); bx(0.3, 0.02, 0.2, 0, 0.53, -0.05, std(0x1a1a1a, 0.4, 0.6), o); // the stand
    bx(size, size * 0.58, 0.05, 0, 0.55 + size * 0.32, -0.05, std(0x0b0b0c, 0.25, 0.3), o);
    const scr = add(new THREE.PlaneGeometry(size * 0.95, size * 0.535), glow(0x0a0a0c), 0, 0.55 + size * 0.32, -0.02, o); scr.userData.live = true;
    bx(size * 0.55, 0.06, 0.08, 0, 0.56, 0.1, std(0x161616, 0.5), o); // a soundbar
    bx(0.16, 0.2, 0.1, -w / 2 + 0.14, 0.62, 0.05, std(0x2a2a2a, 0.5), o); K.plant(w / 2 - 0.16, 0.02, 0.45, o); // a game console, a little plant
    K.pool(size * 0.9, 0, 0.55 + size * 0.32, -0.12, 0x9fb4ff, 0.06, Math.PI, o); // the glow on the wall behind
    const [hx, hz] = ext(r, size * 0.45, 0.25); solid(lx, lz, hx, hz, 0.6);
    spots.push({ kind: 'tv', x: x + lx, z: z + lz, r: 2.4, screen: scr });
  }
  function wardrobe(lx, lz, r, w = 1.6) {
    const o = rotG(lx, lz, r), col = hi ? 0x2b2b2b : p.tier === 'mid' ? 0x3a2c22 : p.tier === 'house' ? 0xeae5da : 0x8a6a4a;
    K.tbox(w, 2.2, 0.6, 0, 1.1, 0, D.cabMat(col), 0.55, o); bx(w + 0.06, 0.06, 0.64, 0, 2.23, 0, std(col, 0.5), o); bx(w, 0.08, 0.58, 0, 0.04, 0, std(D.shadeHex(col, 0.6), 0.6), o);
    const [hx, hz] = ext(r, w / 2, 0.3); solid(lx, lz, hx, hz, 2.2);
    spots.push({ kind: 'wardrobe', x: x + lx, z: z + lz, r: 1.6 });
  }
  function counter(lx, lz, len, r, top = 0x2c2c2c, body = 0xf4f1ea, fridge = true) {
    const kf = FX.kitchen; if (kf) { top = kf.top; body = kf.body; } // (a kitchen bought for the place)
    mark('kitchen', lx, 1.0, lz);
    const o = rotG(lx, lz, r), cab = D.cabMat(body), tp = std(top, 0.25, 0.05, (kf ? kf.marble : top > 0xb00000) ? 'marble' : '');
    K.tbox(len, 0.84, 0.6, 0, 0.47, 0.01, cab, 0.6, o); bx(len, 0.08, 0.56, 0, 0.04, 0.02, std(0x1a1a1a, 0.6), o); // base cabinets, the kick
    K.tbox(len + 0.04, 0.05, 0.66, 0, 0.915, 0, tp, 0.6, o);
    K.tbox(len, 0.6, 0.02, 0, 1.24, -0.31, std(0xffffff, 0.3, 0, 'subway'), 0.6, o); // the backsplash
    K.tbox(len, 0.72, 0.34, 0, 1.92, -0.14, cab, 0.6, o); // wall cupboards
    for (let k = 0; k < Math.floor(len / 0.6); k++) K.pool(0.32, -len / 2 + 0.3 + k * 0.6, 1.0, -0.29, 0xfff1d6, 0.18, 0, o); // under-cupboard lights
    bx(0.5, 0.02, 0.38, -len / 4, 0.945, 0.02, std(0xbfc4c8, 0.2, 0.9), o); bx(0.44, 0.04, 0.32, -len / 4, 0.93, 0.02, std(0x6f767c, 0.3, 0.8), o); // the sink
    bx(0.03, 0.3, 0.03, -len / 4, 1.09, -0.2, std(0xd0d4d8, 0.15, 1), o); bx(0.03, 0.03, 0.18, -len / 4, 1.24, -0.12, std(0xd0d4d8, 0.15, 1), o); // the tap
    if (len >= 1.8) { // the hob, an oven door under it and a hood over it
      const hx2 = len / 4; add(G.plane, D.pic('hob', 64, 64, (c, w, h) => { c.fillStyle = '#111214'; c.fillRect(0, 0, w, h); c.strokeStyle = '#555a60'; c.lineWidth = 2; for (const [a, b, r2] of [[18, 18, 11], [46, 18, 9], [18, 46, 9], [46, 46, 11]]) { c.beginPath(); c.arc(a, b, r2, 0, 7); c.stroke(); } }, true, 0.15), hx2, 0.943, 0.02, o).rotation.x = -Math.PI / 2;
      o.children[o.children.length - 1].scale.set(0.58, 0.5, 1);
      bx(0.58, 0.5, 0.02, hx2, 0.55, 0.315, std(0x1a1a1a, 0.2, 0.4), o); bx(0.5, 0.025, 0.03, hx2, 0.82, 0.335, std(0xc0c4c8, 0.2, 0.9), o);
      if (len >= 2.6) { bx(0.7, 0.36, 0.48, hx2, 1.7, -0.07, std(0xb8bcc0, 0.25, 0.9, 'metal'), o); }
    }
    for (let k = 0; k < Math.floor(len / 0.6); k++) bx(0.12, 0.012, 0.012, -len / 2 + 0.3 + k * 0.6, 0.8, 0.32, std(0x9aa0a6, 0.3, 0.8), o); // drawer pulls
    // a kettle and a fruit bowl
    K.cyl(0.08, 0.2, len / 2 - 0.25, 1.04, -0.12, std(0xb71c1c, 0.3, 0.3), o); K.cyl(0.13, 0.06, -len / 2 + 0.3, 0.97, 0.05, std(0xe8e2d6, 0.4), o); for (let k = 0; k < 3; k++) K.ball(0.045, -len / 2 + 0.26 + k * 0.04, 1.03, 0.04 + (k % 2) * 0.04, std([0xe53935, 0xfdd835, 0x7cb342][k], 0.5), o);
    if (fridge) { K.tbox(0.8, 1.95, 0.68, len / 2 + 0.42, 0.975, 0, std(0xc9cdd1, 0.3, 0.75, 'metal'), 1, o); bx(0.02, 1.9, 0.01, len / 2 + 0.42, 0.975, 0.345, std(0x55595e, 0.4, 0.6), o); for (const s of [-1, 1]) bx(0.03, 0.6, 0.04, len / 2 + 0.42 + s * 0.06, 1.2, 0.37, std(0xdcdfe2, 0.2, 0.9), o); }
    const [hx, hz] = ext(r, len / 2 + (fridge ? 0.85 : 0), 0.33); solid(lx + (fridge && r % 2 === 0 ? 0.42 : 0), lz, hx, hz, 1);
  }
  function stool(o, sx, sz) { K.cyl(0.19, 0.06, sx, 0.74, sz, std(0x1d1d1d, 0.5), o); K.cyl(0.025, 0.72, sx, 0.37, sz, std(0xb0b4b8, 0.25, 0.9), o); K.cyl(0.17, 0.02, sx, 0.01, sz, std(0xb0b4b8, 0.25, 0.9), o); K.cyl(0.14, 0.015, sx, 0.3, sz, std(0xb0b4b8, 0.25, 0.9), o); }
  function island(lx, lz, len, top) {
    const kf = FX.kitchen; if (kf) top = kf.top;
    K.tbox(len, 0.88, 0.9, lx, 0.44, lz, D.cabMat(kf ? kf.body : hi ? 0x1e1e1e : 0x34404a), 0.6); K.tbox(len + 0.1, 0.05, 1.0, lx, 0.925, lz, std(top, 0.2, 0.05, kf && !kf.marble ? '' : 'marble'), 0.8); solid(lx, lz, len / 2, 0.45, 1);
    for (let k = -1; k <= 1; k++) stool(g, lx + (k * len) / 3, lz + 0.8);
    for (let k = -1; k <= 1; k += 2) K.pendant(lx + k * len * 0.28, H, lz, Math.max(0.6, H - 2.1), hi ? 0xd4af37 : 0x1b1b1b);
    K.add(D.G.sphere, std(0xf2efe8, 0.4), lx, 1.0, lz - 0.1).scale.set(0.3, 0.12, 0.3); // a bowl
  }
  const rug = (lx, lz, w, d, c, k = Math.floor(R() * 4)) => { mark('rug', lx, 0, lz); if (FX.rug?.none) return; if (FX.rug) [k, c] = FX.rug.rug; const o = add(G.plane, D.rugMat(k, c), lx, 0.012, lz); o.scale.set(w, d, 1); o.rotation.x = -Math.PI / 2; };
  function chair(lx, lz, face, c = 0x5b3a26) { const o = rotG(lx, lz, face); bx(0.44, 0.05, 0.44, 0, 0.46, 0, wood(c), o); bx(0.44, 0.5, 0.05, 0, 0.73, -0.2, wood(c), o); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.04, 0.46, 0.04, sx * 0.19, 0.23, sz * 0.19, wood(c), o); solid(lx, lz, 0.22, 0.22, 0.9); }
  const table = (lx, lz, w, d, h, c, seats = 0, chairCol = c, topM = null) => {
    K.tbox(w, 0.05, d, lx, h, lz, topM || (h > 0.6 ? wood(c) : std(c, 0.25, 0.1)), 0.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.06, h, 0.06, lx + sx * (w / 2 - 0.08), h / 2, lz + sz * (d / 2 - 0.08), h > 0.6 ? wood(c) : std(0x1a1a1a, 0.4, 0.6));
    solid(lx, lz, w / 2, d / 2, h);
    if (h < 0.6) { K.add(D.G.sphere, std(0xf2efe8, 0.4), lx + w * 0.2, h + 0.06, lz).scale.set(0.22, 0.1, 0.22); bx(0.3, 0.04, 0.22, lx - w * 0.2, h + 0.045, lz, std(0x7a1f1f, 0.6)); } // a bowl and books on a coffee table
    if (seats >= 2) for (const s of [-1, 1]) for (const ox of seats >= 4 && w >= 1.2 ? [-w / 4, w / 4] : [0]) chair(lx + ox, lz + s * (d / 2 + 0.25), s > 0 ? 2 : 0, chairCol);
    if (seats >= 6) for (const s of [-1, 1]) chair(lx + s * (w / 2 + 0.25), lz, s > 0 ? 3 : 1, chairCol);
    if (h > 0.6) { K.cyl(0.07, 0.22, lx, h + 0.13, lz, std(0xe8e2d6, 0.3), g); for (let k = 0; k < 3; k++) K.ball(0.05, lx + (k - 1) * 0.06, h + 0.3, lz, std([0xe57373, 0xfff176, 0xf8bbd0][k], 0.8)); } // flowers
  };
  const lamp = (lx, lz) => { K.cyl(0.16, 0.03, lx, 0.015, lz, std(0x222222, 0.4, 0.6)); K.cyl(0.015, 1.5, lx, 0.75, lz, std(0x222222, 0.4, 0.6)); const sh = add(D.G.cone, D.basic(0xfff1d0), lx, 1.6, lz); sh.scale.set(0.5, 0.34, 0.5); K.pool(0.9, lx, Math.min(H - 0.03, 2.4), lz, 0xffe0b0, 0.14, 'down'); solid(lx, lz, 0.16, 0.16, 1.7); };
  const plant = (lx, lz) => { if (FX.plants?.none) return; K.plant(lx, lz, 1.2); solid(lx, lz, 0.22, 0.22, 1); };
  const tallPlant = (lx, lz) => { if (FX.plants?.none) return; K.tallPlant(lx, lz); solid(lx, lz, 0.22, 0.22, 1); };
  const art = (lx, ly, lz, w, h, rotY) => { mark('art', lx, ly, lz); const k = Math.floor(R() * 6); if (FX.art?.none) return null; return D.framed(K, w, h, lx, ly, lz, rotY, FX.art ? FX.art.art : k, p.tier === 'house' ? 0x6b4a2f : 0x1b1b1b); };
  // a bookcase against a wall (facing r)
  function bookcase(lx, lz, r, w = 1.6, h = 2.0, col) {
    const o = rotG(lx, lz, r), c = col ?? (hi ? 0x1e1e1e : p.tier === 'mid' ? 0x2b2622 : 0x6b4a2f);
    bx(w, h, 0.04, 0, h / 2, -0.16, wood(c), o); for (const s of [-1, 1]) bx(0.04, h, 0.34, s * (w / 2 - 0.02), h / 2, 0, wood(c), o);
    const n = Math.max(3, Math.round(h / 0.4));
    for (let k = 0; k <= n; k++) { const yy = 0.03 + (k * (h - 0.06)) / n; bx(w - 0.04, 0.03, 0.32, 0, yy, 0, wood(c), o); if (k < n) { const bk = add(G.plane, D.booksMat(), 0, yy + 0.15, 0.02, o); bk.scale.set(w - 0.1, 0.28, 1); } }
    const [hx, hz] = ext(r, w / 2, 0.18); solid(lx, lz, hx, hz, h);
  }
  // ceiling lights: downlights in a grid over the given box (or flush domes)
  function downlights(x0, x1, z0, z1, nx, nz, c = 0xfff2dc) { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) K.downlight(x0 + ((i + 0.5) * (x1 - x0)) / nx, H, z0 + ((j + 0.5) * (z1 - z0)) / nz, c); }
  function dome(lx, lz) { const o = add(D.G.sphere, D.basic(0xfff4e2), lx, H - 0.02, lz); o.scale.set(0.42, 0.14, 0.42); K.pool(1.3, lx, H - 0.035, lz, 0xfff0d8, 0.2); }
  // ---- the extras bought at a furniture store (furniture.js), each built facing local +z (its back to a wall) at a
  // spot planned per tier (DECOR_SPOTS) so it never lands on the furniture every place has ----
  function aquarium(lx, lz, r, kind, w = 1.4) {
    const o = rotG(lx, lz, r), reef = kind !== 'koi';
    K.tbox(w, 0.78, 0.5, 0, 0.39, 0, D.cabMat(0x26282b), 0.6, o); bx(w + 0.04, 0.04, 0.54, 0, 0.8, 0, std(0x111111, 0.4, 0.3), o);
    bx(w, 0.62, 0.46, 0, 1.13, 0, D.basic(reef ? 0x1d6f9e : 0x2f6a6a), o); // the water (glowing, unlit)
    const fr = D.pic(`tank_${reef ? 'reef' : 'koi'}`, 256, 112, (c, W2, H2, Rr) => {
      const gr = c.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, reef ? '#56c2e8' : '#5fa49a'); gr.addColorStop(1, reef ? '#0d4a78' : '#1d4a40'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      c.fillStyle = reef ? '#e8d6a8' : '#7a6a52'; c.beginPath(); c.moveTo(0, H2); for (let x = 0; x <= W2; x += 16) c.lineTo(x, H2 - 10 - 6 * Math.sin(x / 19)); c.lineTo(W2, H2); c.fill(); // sand / gravel
      if (reef) for (let i = 0; i < 7; i++) { c.fillStyle = ['#ff6f61', '#ffb347', '#c86dd7', '#ff8fb1'][i % 4]; const x = 14 + i * 36; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + (k - 2) * 4, H2 - 16 - k * 7, 5 - k * 0.6, 0, 7); c.fill(); } }
      else for (let i = 0; i < 6; i++) { c.strokeStyle = '#3f7a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(20 + i * 44, H2); c.quadraticCurveTo(10 + i * 44 + Rr() * 20, H2 * 0.5, 24 + i * 44, 10); c.stroke(); }
      for (let i = 0; i < 9; i++) { const x = 20 + Rr() * (W2 - 40), y = 14 + Rr() * (H2 - 40), s2 = reef ? 6 : 10, col = reef ? ['#ffd23f', '#3fc8ff', '#ff7a2a', '#ffffff'][i % 4] : ['#ff7a2a', '#ffffff', '#f2c21b'][i % 3]; c.fillStyle = col; c.beginPath(); c.ellipse(x, y, s2, s2 * 0.5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - s2, y); c.lineTo(x - s2 * 1.7, y - s2 * 0.6); c.lineTo(x - s2 * 1.7, y + s2 * 0.6); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(W2 * 0.8 + Rr() * 10, 10 + Rr() * (H2 - 30), 1.5 + Rr() * 2, 0, 7); c.fill(); } // bubbles
    });
    add(G.plane, fr, 0, 1.13, 0.232, o).scale.set(w - 0.02, 0.6, 1);
    bx(w + 0.04, 0.05, 0.5, 0, 1.465, 0, std(0x111111, 0.4, 0.3), o); // the hood
    K.pool(w * 0.7, 0, 1.13, 0.5, reef ? 0x5ac8ff : 0x7fd8c8, 0.12, 0, o); K.pool(w * 0.6, 0, 0.02, 0.6, reef ? 0x5ac8ff : 0x7fd8c8, 0.08, 'up', o);
    const [hx, hz] = ext(r, w / 2, 0.25); solid(lx, lz, hx, hz, 1.5);
  }
  function barCart(lx, lz, r) {
    const o = rotG(lx, lz, r), brass = std(0xc8a24a, 0.3, 0.85), glassM = std(0xdfe8ea, 0.1, 0.3);
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.2, 0.2]) bx(0.03, 0.86, 0.03, sx, 0.47, sz, brass, o);
    for (const y of [0.3, 0.82]) { bx(0.86, 0.02, 0.42, 0, y, 0, glassM, o); bx(0.88, 0.03, 0.03, 0, y + 0.03, 0.21, brass, o); bx(0.88, 0.03, 0.03, 0, y + 0.03, -0.21, brass, o); }
    K.cyl(0.015, 0.5, 0.45, 0.95, 0, brass, o).rotation.x = Math.PI / 2; // the handle
    for (const sx of [-0.4, 0.4]) { const wh = add(G.tyre, std(0x1a1a1a, 0.6), sx, 0.07, 0.2, o); wh.scale.set(0.22, 0.22, 0.22); wh.rotation.z = Math.PI / 2; }
    const cols = [0x2e7d32, 0x8d6e63, 0xc62828, 0xd7ccc8, 0x1565c0, 0xffb300];
    for (let k = 0; k < 5; k++) K.cyl(0.035, 0.26, -0.3 + k * 0.15, 0.97, -0.05 + (k % 2) * 0.08, std(cols[k], 0.15, 0.1), o);
    for (let k = 0; k < 3; k++) K.cyl(0.04, 0.09, -0.2 + k * 0.16, 0.365, 0.05, glassM, o); // tumblers
    K.cyl(0.07, 0.12, 0.25, 0.37, -0.05, std(0xd8dadc, 0.2, 0.9), o); // an ice bucket
    const [hx, hz] = ext(r, 0.45, 0.22); solid(lx, lz, hx, hz, 1);
  }
  function gamingRig(lx, lz, r) {
    const o = rotG(lx, lz, r), blk = std(0x151517, 0.4, 0.2), rgb = 0xff2bd6;
    bx(1.6, 0.04, 0.75, 0, 0.74, 0, blk, o); for (const sx of [-0.75, 0.75]) bx(0.05, 0.72, 0.6, sx, 0.36, 0, blk, o);
    bx(1.55, 0.02, 0.02, 0, 0.7, 0.37, D.basic(rgb), o); K.pool(1.1, 0, 1.1, -0.36, rgb, 0.22, 0, o); K.pool(0.9, 0, 0.02, 0.1, 0x5a4dff, 0.12, 'up', o); // RGB under the desk, a glow on the wall
    const scr = ['game', 'code', 'chart'];
    for (let k = -1; k <= 1; k++) { const m = new THREE.Group(); m.position.set(k * 0.56, 1.08, -0.18 + Math.abs(k) * 0.06); m.rotation.y = -k * 0.35; o.add(m); bx(0.54, 0.32, 0.03, 0, 0, 0, std(0x0b0b0c, 0.3, 0.3), m); add(G.plane, D.screenMat(scr[k + 1]), 0, 0, 0.016, m).scale.set(0.5, 0.28, 1); }
    bx(0.05, 0.3, 0.05, 0, 0.9, -0.24, blk, o);
    bx(0.22, 0.48, 0.46, 0.62, 0.99, -0.08, blk, o); // the PC tower (a glass side lit up)
    { const side = add(G.plane, D.screenMat('eq'), 0.509, 0.99, -0.08, o); side.rotation.y = -Math.PI / 2; side.scale.set(0.4, 0.4, 1); }
    bx(0.45, 0.02, 0.15, 0, 0.765, 0.14, std(0x222222, 0.5), o); bx(0.08, 0.02, 0.1, 0.38, 0.765, 0.16, std(0x222222, 0.5), o); // keyboard, mouse
    // the gaming chair: a bucket seat, a tall back with red panels, a five-star base
    const cz = 0.75, red = std(0xb3261e, 0.6), cb = std(0x1a1a1a, 0.7);
    bx(0.56, 0.12, 0.52, 0, 0.5, cz, cb, o); bx(0.58, 0.9, 0.1, 0, 0.98, cz + 0.27, cb, o); bx(0.2, 0.86, 0.11, 0, 0.98, cz + 0.27, red, o);
    for (const sx of [-0.3, 0.3]) bx(0.06, 0.04, 0.38, sx, 0.72, cz, cb, o);
    K.cyl(0.03, 0.36, 0, 0.27, cz, std(0x666a6e, 0.3, 0.8), o); for (let k = 0; k < 5; k++) { const a = (k * Math.PI * 2) / 5, leg = K.box(0.32, 0.04, 0.05, Math.cos(a) * 0.16, 0.06, cz + Math.sin(a) * 0.16, cb, o); leg.rotation.y = -a; }
    const [hx, hz] = ext(r, 0.8, 0.4); solid(lx, lz, hx, hz, 1); const [qx, qz] = at2(lx, lz, r, 0, cz); solid(qx, qz, 0.28, 0.28, 1.4);
  }
  // a pool table (its long side along local z) under a billiard lamp
  function poolTable(lx, lz, r, felt) {
    const o = rotG(lx, lz, r), wd = std(0x4a2a1a, 0.5), fm = std(felt, 1);
    bx(1.45, 0.16, 2.6, 0, 0.76, 0, wd, o); bx(1.24, 0.04, 2.36, 0, 0.85, 0, fm, o);
    for (const sx of [-1, 1]) { bx(0.1, 0.06, 2.4, sx * 0.67, 0.88, 0, fm, o); } for (const sz of [-1, 1]) bx(1.3, 0.06, 0.1, 0, 0.88, sz * 1.23, fm, o); // cushions
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) K.cyl(0.05, 0.02, sx * 0.62, 0.871, sz * 1.15, std(0x050505, 1), o); // pockets
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.14, 0.68, 0.14, sx * 0.6, 0.34, sz * 1.15, wd, o);
    const bc = [0xffffff, 0xffd600, 0x1565c0, 0xc62828, 0x6a1b9a, 0xff6d00, 0x2e7d32, 0x111111, 0x8b1a1a, 0xf9a825];
    bc.forEach((c, i) => K.ball(0.028, i ? -0.12 + ((i - 1) % 4) * 0.06 + (Math.floor((i - 1) / 4) % 2) * 0.03 : 0, 0.9, i ? 0.55 + Math.floor((i - 1) / 4) * 0.055 : -0.6, std(c, 0.2), o));
    K.cyl(0.012, 1.4, 0.3, 0.9, -0.1, std(0xc8a070, 0.5), o).rotation.x = Math.PI / 2 - 0.02; // a cue on the felt
    const lh = Math.min(H - 0.95, 2.2);
    bx(0.36, 0.16, 1.2, 0, lh, 0, std(0x2e5d32, 0.4, 0.2), o); bx(0.3, 0.02, 1.1, 0, lh - 0.085, 0, D.basic(0xffe3b0), o); K.pool(1.3, 0, 0.9, 0, 0xffe3b0, 0.12, 'up', o);
    for (const sz of [-0.5, 0.5]) K.cyl(0.006, H - lh, 0, (H + lh) / 2, sz, std(0x111111, 0.4), o);
    const [hx, hz] = ext(r, 0.73, 1.3); solid(lx, lz, hx, hz, 1);
  }
  function jukebox(lx, lz, r) {
    const o = rotG(lx, lz, r);
    bx(0.9, 1.25, 0.6, 0, 0.625, 0, std(0x5d2f1a, 0.45, 0.1, 'wood'), o);
    const top = K.cyl(0.45, 0.6, 0, 1.25, 0, std(0x5d2f1a, 0.45, 0.1, 'wood'), o); top.rotation.x = Math.PI / 2; top.scale.set(0.9, 0.6, 0.9);
    bx(0.62, 0.5, 0.02, 0, 0.95, 0.305, D.basic(0xff8a2a), o); bx(0.5, 0.06, 0.03, 0, 1.28, 0.31, D.basic(0x40c4ff), o); for (const sx of [-0.36, 0.36]) bx(0.05, 1.05, 0.03, sx, 0.8, 0.31, D.basic(0xff3b6b), o);
    bx(0.6, 0.25, 0.02, 0, 0.35, 0.305, std(0xc8a24a, 0.3, 0.8), o); // the grille
    K.pool(1.1, 0, 0.9, 0.36, 0xff8a2a, 0.16, 0, o); K.pool(0.8, 0, 0.02, 0.5, 0xff8a2a, 0.1, 'up', o);
    const [hx, hz] = ext(r, 0.45, 0.3); solid(lx, lz, hx, hz, 1.6);
  }
  function arcade(lx, lz, r) {
    const o = rotG(lx, lz, r), body = std(0x1b1b3a, 0.5, 0.2), side = std(0x2a2a6a, 0.6, 0, 'wood');
    for (const sx of [-0.35, 0.35]) bx(0.04, 1.8, 0.8, sx, 0.9, 0, side, o);
    bx(0.66, 0.9, 0.6, 0, 0.45, -0.08, body, o); bx(0.66, 0.08, 0.36, 0, 0.95, 0.18, body, o); // the cabinet, the control deck
    const scr = add(G.plane, D.screenMat('game'), 0, 1.28, 0.05, o); scr.scale.set(0.56, 0.42, 1); scr.rotation.x = -0.2;
    bx(0.66, 0.6, 0.5, 0, 1.3, -0.18, body, o);
    add(G.plane, D.signMat('barge', ['BARGE BLASTER'], '#14082e', '#ffcf3f', 256, 64, true, '900 30px Impact, Arial'), 0, 1.68, 0.1, o).scale.set(0.62, 0.17, 1);
    bx(0.66, 0.2, 0.32, 0, 1.68, -0.05, body, o);
    for (const [bxp, c] of [[-0.18, 0xff2a2a], [0.05, 0x2a8aff], [0.14, 0xffd23f], [0.23, 0x2aff7a]]) K.cyl(0.022, 0.02, bxp, 1.0, 0.24, D.basic(c), o);
    K.cyl(0.012, 0.1, -0.18, 1.04, 0.24, std(0x111111, 0.4), o);
    K.pool(0.8, 0, 1.3, 0.3, 0x7a6aff, 0.14, 0, o);
    const [hx, hz] = ext(r, 0.37, 0.4); solid(lx, lz, hx, hz, 1.8);
  }
  // a neon word on a wall (facing ry), with its glow
  function neonSign(lx, ly, lz, ry, text, col, w = 1.6) {
    const n = add(G.plane, D.neonMat(text, col), lx + Math.sin(ry) * 0.03, ly, lz + Math.cos(ry) * 0.03); n.scale.set(w, w / 4, 1); n.rotation.y = ry; n.renderOrder = 3;
    K.pool(w * 0.6, lx + Math.sin(ry) * 0.02, ly, lz + Math.cos(ry) * 0.02, new THREE.Color(col).getHex(), 0.2, ry);
  }
  // lighting mood: a cove glow round the ceiling, LED strips along the skirting (two colours, alternate walls)
  function mood(Wd, Dp, mo) {
    if (!mo) return;
    if (mo.cove && !hi) { // (the high-end place has its own cove: it takes the colour)
      for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(mo.cove, 0.18), 0, H - 0.15, s * (Dp / 2 - 0.14)); cv.scale.set(Wd - 0.4, 0.5, 1); cv.rotation.y = s > 0 ? Math.PI : 0; cv.renderOrder = 2; }
      for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(mo.cove, 0.18), s * (Wd / 2 - 0.14), H - 0.15, 0); cv.scale.set(Dp - 0.4, 0.5, 1); cv.rotation.y = -s * Math.PI / 2; cv.renderOrder = 2; }
    }
    if (mo.led) {
      const [a, b] = mo.led;
      for (const s of [-1, 1]) { bx(Wd - 0.4, 0.025, 0.02, 0, 0.15, s * (Dp / 2 - 0.15), D.basic(s < 0 ? a : b)); const gl = add(G.plane, D.glowMat(s < 0 ? a : b, 0.22), 0, 0.03, s * (Dp / 2 - 0.5)); gl.scale.set(Wd - 0.5, 0.8, 1); gl.rotation.x = -Math.PI / 2; gl.renderOrder = 2; }
      for (const s of [-1, 1]) { bx(0.02, 0.025, Dp - 0.4, s * (Wd / 2 - 0.15), 0.15, 0, D.basic(s < 0 ? b : a)); const gl = add(G.plane, D.glowMat(s < 0 ? b : a, 0.22), s * (Wd / 2 - 0.5), 0.03, 0); gl.scale.set(0.8, Dp - 0.5, 1); gl.rotation.x = -Math.PI / 2; gl.renderOrder = 2; }
    }
  }
  // ---- the penthouse (Phase 5, 2026-12-20): 28 x 20 m under a 4.4 m ceiling, floor-to-ceiling glass on the river side.
  // Kitchen and island by the door, a long bar and the dining table under a crystal chandelier along the north wall, a
  // sunken-feel lounge with an L sectional round the TV on the west wall, a grand piano and a marble plunge pool by the
  // glass, the bedroom suite behind a walnut slat screen in the east. Original designs, built from the same kit.
  function grandPiano(lx, lz, r) {
    const o = rotG(lx, lz, r), blk = std(0x0b0b0c, 0.12, 0.2), sh = new THREE.Shape();
    sh.moveTo(-0.75, 0); sh.lineTo(0.75, 0); sh.lineTo(0.75, 0.9); sh.bezierCurveTo(0.75, 1.5, 0.2, 1.4, 0.05, 1.85); sh.bezierCurveTo(-0.1, 2.15, -0.75, 2.2, -0.75, 1.7); sh.lineTo(-0.75, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false, curveSegments: 12 }); geo.rotateX(Math.PI / 2);
    add(geo, blk, 0, 1.0, -0.05, o); // the case (its top at 1.0, running back from the keys along +z)
    const lid = add(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false, curveSegments: 12 }).rotateX(Math.PI / 2), blk, 0, 1.0, -0.05, o); lid.rotation.z = -0.55; lid.position.x = 0.75; // propped open on the right
    bx(0.02, 0.62, 0.02, 0.2, 1.3, 0.9, std(0x0b0b0c, 0.3), o); // the lid prop
    bx(1.5, 0.12, 0.34, 0, 0.74, -0.2, blk, o); // the key bed
    add(G.plane, D.pic('keys', 256, 32, (c, w, h) => { c.fillStyle = '#f6f3ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; for (let k = 0; k < 52; k++) c.fillRect(k * (w / 52), 0, 1, h); for (let k = 0; k < 52; k++) if ([1, 2, 4, 5, 6].includes(k % 7)) c.fillRect(k * (w / 52) - 1.6, 0, 3.2, h * 0.6); }, true), 0, 0.805, -0.24, o).rotation.x = -Math.PI / 2;
    o.children[o.children.length - 1].scale.set(1.4, 0.16, 1);
    bx(0.6, 0.3, 0.02, 0, 0.98, -0.04, blk, o); // the music desk
    for (const [lx2, lz2] of [[-0.62, 0.05], [0.62, 0.05], [-0.3, 1.75]]) K.cyl(0.05, 0.6, lx2, 0.3, lz2, blk, o);
    for (const sx of [-0.62, 0.62]) K.ball(0.04, sx, 0.02, 0.05, std(0xc8a24a, 0.25, 0.9), o);
    bx(0.8, 0.08, 0.36, 0, 0.5, -0.75, std(0x0b0b0c, 0.5, 0, 'fabric'), o); for (const sx of [-0.34, 0.34]) for (const sz of [-0.13, 0.13]) bx(0.04, 0.46, 0.04, sx, 0.23, -0.75 + sz, blk, o); // the bench
    const [hx, hz] = ext(r, 0.8, 1.1); const [cx2, cz2] = at2(lx, lz, r, 0, 0.95); solid(cx2, cz2, hx, hz, 1.1);
  }
  function plungePool(lx, lz, w, d) {
    const mm = std(0xf0eee8, 0.22, 0.05, 'marble');
    K.tbox(w + 0.5, 0.6, d + 0.5, lx, 0.3, lz, mm, 1.2); // the marble surround
    const wt = add(G.plane, D.basic(0x2fb1d6), lx, 0.56, lz); wt.scale.set(w, d, 1); wt.rotation.x = -Math.PI / 2; // the water (lit from under)
    K.pool(Math.max(w, d) * 0.8, lx, 0.62, lz, 0x6fe0ff, 0.16, 'up'); K.pool(Math.max(w, d), lx, 0.02, lz, 0x6fe0ff, 0.08, 'up');
    for (let k = 0; k < 9; k++) K.ball(0.025 + (k % 3) * 0.01, lx - w / 2 + 0.3 + ((k * 0.73) % (w - 0.6)), 0.575, lz - d / 2 + 0.3 + ((k * 0.41) % (d - 0.6)), D.basic(0xdaf6ff));
    bx(w + 0.5, 0.2, 0.5, lx, 0.1, lz - d / 2 - 0.5, mm); // a step
    for (const s of [-1, 1]) { bx(0.5, 0.08, 0.32, lx + s * (w / 2 - 0.2), 0.64, lz - d / 2 - 0.1, std(0xf4f1ea, 0.95, 0, 'fabric')); } // rolled towels
    K.cyl(0.11, 0.3, lx + w / 2 + 0.05, 0.75, lz + d / 2 - 0.05, std(0xd8dadc, 0.2, 0.9)); for (let k = 0; k < 2; k++) K.cyl(0.04, 0.3, lx + w / 2 + 0.05 + (k - 0.5) * 0.08, 0.92, lz + d / 2 - 0.05, std(0x1b5e20, 0.15)); // champagne on ice
    solid(lx, lz, (w + 0.5) / 2, (d + 0.5) / 2, 0.6);
  }
  function chandelier(lx, lz, rad, drop) {
    const gold = std(0xd4af37, 0.25, 0.95), cr = D.basic(0xfff6e2), y0 = H - drop;
    K.cyl(0.012, drop - 0.3, lx, H - (drop - 0.3) / 2, lz, std(0x111111, 0.4));
    for (let ring = 0; ring < 3; ring++) {
      const r2 = rad * (1 - ring * 0.3), yy = y0 + ring * 0.28, n = 10 + (2 - ring) * 6;
      const t = add(new THREE.TorusGeometry(r2, 0.025, 6, 32), gold, lx, yy, lz); t.rotation.x = Math.PI / 2;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; K.ball(0.045, lx + Math.cos(a) * r2, yy - 0.09, lz + Math.sin(a) * r2, cr); K.ball(0.025, lx + Math.cos(a) * r2, yy - 0.2, lz + Math.sin(a) * r2, cr); }
    }
    K.ball(0.12, lx, y0 - 0.25, lz, cr); K.pool(rad * 2.4, lx, y0 - 0.1, lz, 0xffe2b0, 0.2, 'down');
  }
  function statue(lx, lz) {
    const gold = std(0xd4af37, 0.22, 1);
    K.tbox(0.7, 1.0, 0.7, lx, 0.5, lz, std(0x161616, 0.25, 0.1, 'marble'), 0.8);
    const t1 = add(new THREE.TorusGeometry(0.28, 0.07, 10, 28), gold, lx, 1.42, lz); t1.rotation.y = 0.6;
    const t2 = add(new THREE.TorusGeometry(0.2, 0.06, 10, 24), gold, lx, 1.42, lz); t2.rotation.set(Math.PI / 2, 0, 0.3);
    K.ball(0.1, lx, 1.42, lz, gold); K.cyl(0.03, 0.2, lx, 1.08, lz, gold);
    K.pool(0.8, lx, 2.2, lz, 0xfff0d0, 0.18, 'down'); solid(lx, lz, 0.36, 0.36, 1.8);
  }
  function penthouse(Wd, Dp) {
    const walnut = std(0x3b2418, 0.4, 0, 'walnut'), brass = std(0xc8a24a, 0.28, 0.9);
    // kitchen: a long run on the north wall by the door, a waterfall island with stools
    counter(-7.6, -Dp / 2 + 0.45, 4.4, 0, 0xf2f2f2, 0x1d1d1d, true); island(-7.6, -6.4, 3.6, 0xf4f4f4);
    // the bar: walnut front with a brass rail, lit bottle shelves and a mirror behind
    K.tbox(3.2, 1.08, 0.6, 4.5, 0.54, -Dp / 2 + 0.7, walnut, 1.2); solid(4.5, -Dp / 2 + 0.7, 1.6, 0.3, 1.1);
    bx(3.2, 0.04, 0.04, 4.5, 0.25, -Dp / 2 + 1.02, brass); bx(3.3, 0.05, 0.7, 4.5, 1.1, -Dp / 2 + 0.7, std(0x161616, 0.2, 0.1, 'marble'));
    add(G.plane, std(0xcfd8dc, 0.05, 1), 4.5, 1.9, -Dp / 2 + 0.14).scale.set(3.0, 1.2, 1);
    for (const sy of [1.45, 1.9, 2.35]) { bx(3.0, 0.03, 0.22, 4.5, sy, -Dp / 2 + 0.24, std(0xd8d4cc, 0.2, 0.2)); K.pool(1.2, 4.5, sy + 0.12, -Dp / 2 + 0.14, 0xffc98a, 0.18, 0); for (let k = 0; k < 10; k++) K.cyl(0.04, 0.28, 3.2 + k * 0.29, sy + 0.155, -Dp / 2 + 0.24, std([0x2e7d32, 0x8d6e63, 0xc62828, 0xd7ccc8, 0x1565c0, 0xffb300][k % 6], 0.2)); }
    for (let k = 0; k < 4; k++) stool(g, 3.3 + k * 0.8, -Dp / 2 + 1.5);
    // dining: a long stone table, eight chairs, a crystal chandelier over it
    table(-1.5, -6.4, 3.2, 1.1, 0.76, 0x1a1a1a, 6, 0x2a2a2a, std(0xf0eee8, 0.25, 0.05, 'marble'));
    for (const s of [-1, 1]) chair(-1.5, -6.4 + s * 0.8, s > 0 ? 2 : 0, 0x2a2a2a); // (the middle pair: eight in all)
    chandelier(-1.5, -6.4, 0.75, 1.5);
    // the lounge: an L sectional facing the TV on the west wall, a big rug, a low table
    rug(-11, 4.4, 5.4, 4.6, 0x3a3a3a, 2);
    couch(-8.4, 4.4, 3, 4.4, 0xf2efe8); couch(-11.2, 1.3, 0, 3.0, 0xf2efe8);
    tv(-13.35, 4.4, 1, 2.4); table(-11, 4.4, 1.6, 0.9, 0.36, 0x111111);
    chandelier(-11, 4.4, 0.6, 1.4);
    statue(-9.6, -2.8);
    // the grand piano and the plunge pool by the glass
    grandPiano(-3.2, 6.4, 2);
    plungePool(3.4, 6.6, 3.4, 2.2);
    // the bedroom suite behind a walnut slat screen (a way round it by the glass and by the north wall)
    for (let k = 0; k < 30; k++) bx(0.06, H - 0.2, 0.12, 7.0, (H - 0.2) / 2, -3.0 + k * 0.27, walnut);
    bx(0.16, 0.12, 8.1, 7.0, H - 0.16, 1.0, walnut); solid(7.0, 1.0, 0.1, 4.05, H);
    K.tbox(5.6, 0.3, 4.6, 10.8, 0.15, Dp / 2 - 2.9, walnut, 2.4); solid(10.8, Dp / 2 - 2.9, 2.8, 2.3, 0.3);
    K.pool(2.8, 10.8, 0.02, Dp / 2 - 5.24, 0xffe6c0, 0.12, 'up');
    bed(10.8, Dp / 2 - 2.9, 2, true, 0x1c1c1c, { y: 0.3, stands: [-1, 1], frame: 0x2a2a2a, soft: true });
    wardrobe(Wd / 2 - 0.4, -0.6, 3, 2.8);
    lamp(Wd / 2 - 0.6, 4.2); art(Wd / 2 - 0.15, 2.2, 2.0, 1.6, 1.1, -Math.PI / 2);
    // art, plants, lamps round the main room
    art(-Wd / 2 + 0.15, 2.3, -4.6, 2.0, 1.3, Math.PI / 2); art(-Wd / 2 + 0.15, 2.6, 4.4, 2.4, 0.9, Math.PI / 2); art(-4.6, 2.4, -Dp / 2 + 0.15, 1.6, 1.1, 0);
    tallPlant(-Wd / 2 + 0.7, Dp / 2 - 0.7); tallPlant(6.4, Dp / 2 - 0.7); tallPlant(-5.6, Dp / 2 - 0.7); lamp(-6.6, 1.4);
    // lights: downlights, a cove all round, brass pendants over the bar
    downlights(-Wd / 2 + 1, Wd / 2 - 1, -Dp / 2 + 1, Dp / 2 - 1.5, 8, 5);
    for (let k = -1; k <= 1; k++) K.pendant(4.5 + k * 1.1, H, -Dp / 2 + 1.0, 1.6, 0xd4af37);
    const coveC = FX.light?.cove ?? 0xffe8c8;
    for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(coveC, 0.16), 0, H - 0.15, s * (Dp / 2 - 0.14)); cv.scale.set(Wd - 0.4, 0.5, 1); cv.rotation.y = s > 0 ? Math.PI : 0; cv.renderOrder = 2; }
    for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(coveC, 0.16), s * (Wd / 2 - 0.14), H - 0.15, 0); cv.scale.set(Dp - 0.4, 0.5, 1); cv.rotation.y = -s * Math.PI / 2; cv.renderOrder = 2; }
  }
  // the home extras at this tier's spots
  function homeExtras(Wd, Dp) {
    const S = DECOR_SPOTS[p.tier]; if (!S) return;
    for (const k of ['aquarium', 'barcart', 'gaming', 'bookcase', 'pool', 'jukebox', 'arcade']) if (S[k]) mark(k, S[k][0], k === 'pool' ? 0.8 : 1.0, S[k][1]);
    if (S.neon) mark('neon', S.neon[0], S.neon[1] - 0.4, S.neon[2]);
    if (S.plants?.[0]) mark('plants', S.plants[0][0], 0.6, S.plants[0][1]);
    mood(Wd, Dp, FX.light);
    if (FX.aquarium) aquarium(...S.aquarium, FX.aquarium.fish, hi ? 2.0 : 1.4);
    if (FX.barcart) barCart(...S.barcart);
    if (FX.gaming) gamingRig(...S.gaming);
    if (FX.bookcase && S.bookcase) bookcase(...S.bookcase, 1.6, Math.min(2.2, H - 0.4), FX.bookcase.col);
    if (FX.pool && S.pool) poolTable(...S.pool, FX.pool.felt);
    if (FX.jukebox && S.jukebox) jukebox(...S.jukebox);
    if (FX.arcade) arcade(...S.arcade);
    if (FX.neon) { const [nx, ny, nz, ry] = S.neon; neonSign(nx, Math.min(ny, H - 0.5), nz, ry, FX.neon.text, FX.neon.col); }
    if (FX.plants?.extra) S.plants.slice(0, FX.plants.extra).forEach(([qx, qz], i) => { if (i % 2) { K.tallPlant(qx, qz); solid(qx, qz, 0.22, 0.22, 1); } else { K.plant(qx, qz, 1.1); solid(qx, qz, 0.22, 0.22, 1); } });
  }
  // the garage (cars parked nose-out in bays along its back wall, a second row on the front wall when it's big)
  // Bays fit the biggest vehicle kept here (Dain, 2026-12-17: "semis flicker through garage walls ... they need to fit
  // better but without shrinking the semi"): B = { len, wid, hgt } of it (bigOf; a guest is told the owner's by the
  // doorbell answer, so both see the same room). Stock: 5.2 m bays 3.8 m apart under a 3.6 m ceiling. A longer one
  // makes every bay longer (hb: half a bay) and the room deeper; a single row grows away from the door (zc: the room's
  // centre, the door stays at z = 0 in front of the bays); a taller one raises the ceiling (hg), a wider one spreads
  // the bays (pitch).
  const garSize = (n, B) => {
    const per = n > 4 ? Math.ceil(n / 2) : n, pitch = Math.max(3.8, (B?.wid || 0) + 1.3), hb = Math.max(2.6, (B?.len || 0) / 2 + 0.35);
    const d = n > 4 ? 2 * (0.6 + 2 * hb) + 6.4 : 2 * hb + 5.8, zc = n > 4 ? 0 : hb - 2.6;
    return { per, pitch, hb, zc, w: Math.max(8, per * pitch + 2.4), d, hg: Math.max(3.6, Math.ceil(((B?.hgt || 0) + 0.8) * 10) / 10) };
  };
  // the workbench by the garage door (on the -x wall at x = wx, 2 m to the side of the door). With the mod shop upgrade
  // (Dain 2026-12-09) it's a full set: a red tool chest, a pegboard of tools, a tyre stack, a lit MOD SHOP sign and
  // a tyre changer; E at a car then offers Customize. Without it, a bare bench (E there offers the upgrade).
  // the workbench colour bought for the garage (furniture.js 'bench'), else the given one
  const benchM = (c, r = 0.5, mt = 0.4) => (FX.bench ? (FX.bench.wood ? std(FX.bench.body, 0.6, 0, 'wood') : std(FX.bench.body, 0.35, 0.4)) : std(c, r, mt));
  const LOUNGE = 5; // a lounge corner's extra length
  // a tyre rack high on the back wall over bay centre bx: two rails, five tyres standing in it
  function tyreRack(bxc, wz) {
    const rail = std(0x3a3f44, 0.5, 0.6);
    for (const yy of [2.62, 3.5]) bx(2.8, 0.05, 0.06, bxc, yy, wz - 0.05, rail); bx(2.8, 0.04, 0.4, bxc, 2.6, wz - 0.22, rail);
    for (const sx of [-1.35, 1.35]) bx(0.05, 0.95, 0.42, bxc + sx, 3.08, wz - 0.22, rail);
    for (let k = 0; k < 8; k++) { const t = add(G.tyre, std(0x161616, 0.9), bxc - 1.12 + k * 0.32, 3.06, wz - 0.24); t.rotation.z = Math.PI / 2; } // (standing on edge, side by side)
  }
  // a tool wall: a pegboard of tools over a bay (under the cabinets)
  function toolWall(bxc, wz) {
    const pg = add(G.plane, texMat('pegtools', 128, 72, (c, W2, H2) => {
      c.fillStyle = '#c8b48c'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#5a4c34'; for (let i = 4; i < W2; i += 7) for (let j = 4; j < H2; j += 7) c.fillRect(i, j, 1.5, 1.5);
      const tools = ['#9aa0a6', '#c62828', '#1f5fa8', '#e0b416', '#9aa0a6', '#2e7d32'];
      tools.forEach((col, i) => { c.fillStyle = col; c.fillRect(10 + i * 19, 14, 5, 30 + (i % 3) * 8); c.fillRect(6 + i * 19, 12, 13, 6); });
    }), bxc, 2.05, wz - 0.02); pg.scale.set(2.4, 1.15, 1); pg.rotation.y = Math.PI;
    bx(2.5, 0.05, 0.05, bxc, 1.45, wz - 0.04, std(0x3a3f44, 0.5, 0.6)); bx(2.5, 0.05, 0.05, bxc, 2.65, wz - 0.04, std(0x3a3f44, 0.5, 0.6));
  }
  // a two-post car lift at the bay centred (bxc, bz): posts either side, arms on the floor, a beam over the top
  function carLift(bxc, bz, lh = 3.2, px = 1.62) { // (lh: the posts' height, px: how far out they stand: a tall or wide vehicle in the bay fits under and between)
    const post = std(0xb3261e, 0.4, 0.4), steel = std(0x5d6268, 0.5, 0.6);
    for (const s of [-1, 1]) {
      bx(0.32, lh, 0.32, bxc + s * px, lh / 2, bz, post); bx(0.6, 0.04, 0.6, bxc + s * px, 0.02, bz, steel); solid(bxc + s * px, bz, 0.18, 0.18, lh + 0.1);
      for (const a of [-1, 1]) { const dx = -s * (px - 0.7), dz = a * 1.0, arm = K.box(Math.hypot(dx, dz), 0.06, 0.12, bxc + s * px + dx / 2, 0.12, bz + dz / 2, steel); arm.rotation.y = Math.atan2(-dz, dx); } // (the arms swing in under the car)
      bx(0.06, lh - 1.0, 0.06, bxc + s * (px - 0.17), 1.4 + (lh - 3.2) / 2, bz + 0.16, std(0x9aa0a6, 0.3, 0.8)); // the cable
    }
    bx(2 * px + 0.36, 0.22, 0.26, bxc, lh + 0.12, bz, post); add(G.plane, D.signMat('liftcap', ['4,000 KG'], '#f2c21b', '#111111', 128, 32, false, '900 22px Arial'), bxc, lh + 0.12, bz - 0.135).scale.set(0.6, 0.16, 1);
    g.children[g.children.length - 1].rotation.y = Math.PI;
  }
  // the lounge corner in the extra length at the +x end, x0..x1, z0..z1: a sofa facing a TV on the end wall, a rug and
  // a coffee table, a plant and a lamp; or a bar: a counter with stools, lit shelves of bottles and a neon BAR sign
  function garageLounge(x0, x1, z0, z1, kind) {
    const zc = (z0 + z1) / 2;
    bx(0.12, 0.012, z1 - z0 - 0.3, x0 + 0.1, 0.012, zc, std(0xf2c21b, 0.7)); // a painted line where the bays end
    if (kind === 'bar') {
      const bxc = (x0 + x1) / 2 + 0.3, bz = z1 - 1.2;
      K.tbox(3.0, 1.05, 0.55, bxc, 0.52, bz, std(0x3b2418, 0.4, 0, 'walnut'), 1.2); bx(3.1, 0.05, 0.65, bxc, 1.07, bz, std(0x1a1a1a, 0.3, 0.2)); solid(bxc, bz, 1.5, 0.3, 1.1);
      for (const sy of [1.5, 1.95]) { bx(2.6, 0.03, 0.24, bxc, sy, z1 - 0.3, std(0xd8d4cc, 0.2, 0.2)); K.pool(0.9, bxc, sy + 0.12, z1 - 0.2, 0xffc98a, 0.2, Math.PI); for (let k = 0; k < 8; k++) K.cyl(0.04, 0.28, bxc - 1.1 + k * 0.31, sy + 0.155, z1 - 0.3, std([0x2e7d32, 0x8d6e63, 0xc62828, 0xd7ccc8, 0x1565c0, 0xffb300][(k + (sy > 1.7 ? 3 : 0)) % 6], 0.15, 0.1)); }
      for (let k = -1; k <= 1; k++) stool(g, bxc + k * 0.9, bz - 0.7);
      neonSign(bxc, 2.65, z1 - 0.17, Math.PI, 'Bar', '#ff3b6b', 1.4);
      K.plant(x1 - 0.5, z0 + 0.5, 1.1); solid(x1 - 0.5, z0 + 0.5, 0.25, 0.25, 1);
    } else {
      const rx = (x0 + x1) / 2 - 0.2;
      const rg = add(G.plane, D.rugMat(2, 0x5a3a2a), rx, 0.012, zc); rg.scale.set(3.2, Math.min(3.4, z1 - z0 - 0.6), 1); rg.rotation.x = -Math.PI / 2;
      couch(x0 + 1.0, zc, 1, 2.4, 0x2f2f33); tv(x1 - 0.45, zc, 3, 1.3);
      bx(0.6, 0.4, 1.0, rx + 0.2, 0.2, zc, std(0x2a2a2a, 0.5, 0.2)); solid(rx + 0.2, zc, 0.3, 0.5, 0.5); K.cyl(0.05, 0.1, rx + 0.2, 0.45, zc - 0.2, std(0xf4f4f4, 0.4));
      K.plant(x1 - 0.5, z1 - 0.5, 1.2); solid(x1 - 0.5, z1 - 0.5, 0.25, 0.25, 1); lamp(x0 + 0.5, z1 - 0.5);
    }
  }
  function workshop(wx, full) {
    const bz = -2.0, red = benchM(0xb3261e, 0.35, 0.4);
    mark('bench', wx + 0.45, 0.9, bz);
    bx(0.62, 0.9, 1.8, wx + 0.45, 0.45, bz, full ? red : benchM(0x6d6a64, 0.7, 0.2)); K.tbox(0.7, 0.06, 1.9, wx + 0.47, 0.93, bz, wood(0x8a6440), 0.8);
    solid(wx + 0.45, bz, 0.35, 0.95, 1);
    if (full) {
      for (let k = 0; k < 5; k++) bx(0.02, 0.1, 1.6, wx + 0.77, 0.15 + k * 0.17, bz, FX.bench ? std(D.shadeHex(FX.bench.body, 0.7), 0.5, 0.3) : std(0x7d1913, 0.5, 0.3)); // drawer fronts
      for (let k = 0; k < 5; k++) bx(0.02, 0.02, 0.5, wx + 0.785, 0.2 + k * 0.17, bz, std(0xd8dadc, 0.25, 0.9)); // their handles
      add(new THREE.PlaneGeometry(1.8, 1.0).rotateY(Math.PI / 2), texMat('pegtools', 128, 72, (c, W2, H2) => {
        c.fillStyle = '#c8b48c'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#5a4c34'; for (let i = 4; i < W2; i += 7) for (let j = 4; j < H2; j += 7) c.fillRect(i, j, 1.5, 1.5);
        const tools = ['#9aa0a6', '#c62828', '#1f5fa8', '#e0b416', '#9aa0a6', '#2e7d32'];
        tools.forEach((col, i) => { c.fillStyle = col; c.fillRect(10 + i * 19, 14, 5, 30 + (i % 3) * 8); c.fillRect(6 + i * 19, 12, 13, 6); });
      }), wx + 0.16, 1.75, bz);
      add(new THREE.PlaneGeometry(2.0, 0.5).rotateY(Math.PI / 2), texMat('modsign', 256, 64, (c, W2, H2) => {
        c.fillStyle = '#111'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#ff3b3b'; c.lineWidth = 4; c.strokeRect(4, 4, W2 - 8, H2 - 8);
        c.fillStyle = '#ff5a5a'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MOD SHOP', W2 / 2, H2 / 2 + 1);
      }, true), wx + 0.16, 2.75, bz);
      K.pool(1.3, wx + 0.2, 2.75, bz, 0xff4040, 0.16, Math.PI / 2); // the sign's red glow on the wall
      K.tyres(wx + 0.6, bz - 1.6, 4);
      bx(0.8, 0.9, 0.8, wx + 0.6, 0.45, bz + 1.5, std(0x37474f, 0.5, 0.4)); K.cyl(0.4, 0.08, wx + 0.6, 0.94, bz + 1.5, std(0x9e9e9e, 0.4, 0.6)); // tyre changer
      solid(wx + 0.6, bz - 1.6, 0.45, 0.45, 1); solid(wx + 0.6, bz + 1.5, 0.4, 0.4, 1);
      K.strip(1.6, wx + 0.9, 3.6, bz, true, 0xf4f8ff); // a work light over the bench
    } else {
      // an empty pegboard: the upgrade puts the tools on it
      add(new THREE.PlaneGeometry(1.8, 1.0).rotateY(Math.PI / 2), texMat('pegempty', 128, 72, (c, W2, H2) => { c.fillStyle = '#c8b48c'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#5a4c34'; for (let i = 4; i < W2; i += 7) for (let j = 4; j < H2; j += 7) c.fillRect(i, j, 1.5, 1.5); }), wx + 0.16, 1.75, bz);
      K.carton(wx + 0.4, 0.96, bz + 0.5, 0.4, 0.3, 0.4);
    }
    spots.push({ kind: 'modbench', x: x + wx + 0.9, z: z + bz, r: 1.3 });
  }
  // the gunsmith bench (Phase 10, GUN-01): a gun rack, a cleaning mat and a GUNSMITH sign over a bench; E there opens
  // the gun mod menu with the gun turning on the mat (src/gunbench.js). gunDressing dresses a bench that's already
  // there (bx, bz: its middle, rot 0 = against a -z wall facing +z, 1 = against a -x wall facing +x; len: its length)
  function gunDressing(bxc, bz, rot, len) {
    const fx = rot ? 1 : 0, fz = rot ? 0 : 1; // (which way the room is)
    const along = (a, b, w, h, d, yy) => (rot ? bx(d, h, w, bxc + b, yy, bz + a, std(0x23262a, 0.45, 0.6)) : bx(w, h, d, bxc + a, yy, bz + b, std(0x23262a, 0.45, 0.6)));
    along(0, -0.42, Math.min(1.5, len - 0.2), 0.7, 0.03, 1.55); // the rack's backboard
    for (let k = 0; k < 4; k++) along(-0.5 + k * 0.33, -0.38, 0.05, 0.05, 0.08, 1.3); // its pegs
    for (let k = 0; k < 3; k++) along(-0.33 + k * 0.33, -0.37, 0.06, 0.55, 0.04, 1.6); // long guns standing in it (dark shapes)
    const sg = add(new THREE.PlaneGeometry(1.4, 0.36), texMat('gunsmith', 256, 64, (c, W2, H2) => {
      c.fillStyle = '#121416'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#e0b416'; c.lineWidth = 4; c.strokeRect(4, 4, W2 - 8, H2 - 8);
      c.fillStyle = '#f2c21b'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GUNSMITH', W2 / 2, H2 / 2 + 1);
    }, true), rot ? bxc - 0.43 : bxc, 2.25, rot ? bz : bz - 0.43);
    if (rot) sg.rotation.y = Math.PI / 2;
    spots.push({ kind: 'gunbench', x: x + bxc + fx * 0.95, z: z + bz + fz * 0.95, r: 1.2, gx: x + bxc + fx * 0.02, gz: z + bz + fz * 0.02, gy: 0.95, fx, fz });
  }
  function gunBench(wx, bz) { // on the -x wall at x = wx, centred at z = bz, facing +x
    const bxc = wx + 0.45;
    bx(0.62, 0.88, 1.5, bxc, 0.44, bz, benchM(0x4a5058)); K.tbox(0.7, 0.05, 1.6, bxc + 0.02, 0.905, bz, wood(0x8a6440), 0.8);
    solid(bxc, bz, 0.35, 0.8, 1);
    gunDressing(bxc, bz, 1, 1.5);
  }
  function garageRoom(cx, cz0, n, B) { // (the door: on its -x wall, at z = cz0)
    // (furniture.js: a lounge corner makes the room LOUNGE m longer at its +x end, beyond the last bay)
    const gs = garSize(n, B), per = gs.per, d = gs.d, w = gs.w + (FX.lounge ? LOUNGE : 0), Hg = gs.hg, W2 = w / 2, D2 = d / 2, P = gs.pitch, hb = gs.hb, cz = cz0 + gs.zc;
    const bayX = (k) => cx - W2 + 0.4 + P * (k + 0.5); // (bay k's middle; 3.8 m bays: the old 2.3 + k x 3.8)
    const mz = n > 4 ? cz : cz0; // the columns' line: between the two rows, or along the front of the one row (by the door)
    const Lg = { ...LOOK.garage, floor: FX.gfloor?.floor || LOOK.garage.floor, wall: FX.gwall?.wall || LOOK.garage.wall }, stripC = FX.glight?.strip ?? 0xeef4ff;
    shell(cx, cz, w, d, Hg, Lg);
    // the walls: grey slatwall up to 1.2 m, a red stripe over it (round the door on the -x wall)
    const slat = std(FX.gwall?.slat ?? 0xffffff, 0.6, 0.1, 'slat'), stripe = std(FX.gwall?.stripe ?? 0xb3261e, 0.5);
    for (const sz of [-1, 1]) { K.tbox(w - 0.3, 1.2, 0.03, cx, 0.6, cz + sz * (D2 - 0.16), slat, 1.2); bx(w - 0.3, 0.12, 0.03, cx, 1.28, cz + sz * (D2 - 0.16), stripe); }
    K.tbox(0.03, 1.2, d - 0.3, cx + W2 - 0.16, 0.6, cz, slat, 1.2); bx(0.03, 0.12, d - 0.3, cx + W2 - 0.16, 1.28, cz, stripe);
    for (const s of [-1, 1]) { const l = D2 + s * gs.zc - 0.85; K.tbox(0.03, 1.2, l, cx - W2 + 0.16, 0.6, cz0 + s * (0.7 + l / 2), slat, 1.2); bx(0.03, 0.12, l, cx - W2 + 0.16, 1.28, cz0 + s * (0.7 + l / 2), stripe); } // (either side of the door)
    for (let k = 0; k < per; k++) for (const row of n > 4 ? [1, -1] : [1]) {
      const i = row === 1 ? k : per + k; if (i >= n) continue;
      const bxc = bayX(k), bz = cz + row * (D2 - 0.6 - hb);
      for (const s of [-1, 1]) bx(0.1, 0.01, 2 * hb, bxc + s * (P / 2 - 0.1), 0.012, bz, std(Lg.trim, 0.7)); // the bay lines
      const num = add(new THREE.PlaneGeometry(0.7, 0.35), texMat(`bay${i + 1}`, 96, 48, (c, W3, H3) => { c.fillStyle = '#f2c21b'; c.fillRect(0, 0, W3, H3); c.fillStyle = '#111'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), W3 / 2, H3 / 2 + 2); }, true), bxc, 2.6, cz + row * (D2 - 0.25));
      num.rotation.y = row === 1 ? Math.PI : 0;
      const fn = add(G.plane, texMat(`fbay${i + 1}`, 64, 64, (c, W3, H3) => { c.clearRect(0, 0, W3, H3); c.fillStyle = '#f2c21b'; c.font = '900 52px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), W3 / 2, H3 / 2 + 3); }, true), bxc, 0.014, bz - row * (hb + 0.3)); // its number painted on the floor
      fn.material.transparent = true; fn.scale.set(0.8, 0.8, 1); fn.rotation.x = -Math.PI / 2; fn.rotation.z = row === 1 ? 0 : Math.PI;
      K.strip(3.6, bxc, Hg, bz, true, stripC); // a strip light over each bay
      if (FX.glight?.glow) { const gc = FX.glight.glow[i % 2]; K.pool(2.4, bxc, 0.03, bz, gc, 0.22, 'up'); const ug = add(G.plane, D.glowMat(gc, 0.18), bxc, 0.025, bz); ug.scale.set(P - 1.2, 2 * hb - 0.2, 1); ug.rotation.x = -Math.PI / 2; ug.renderOrder = 2; } // underglow under each bay
      cars.push({ x: x + bxc, z: z + bz, h: row === 1 ? Math.PI : 0 });
    }
    const haz = std(0xffffff, 0.6, 0, 'hazard');
    for (let k = 1; k <= per; k++) { const ccx = cx - W2 + 0.4 + k * P; K.tbox(0.4, Hg, 0.4, ccx, Hg / 2, mz, std(0xb4b6b8, 0.85, 0, 'concrete'), 2); K.tbox(0.42, 0.9, 0.42, ccx, 0.45, mz, haz, 0.5); } // columns down the middle (none in front of the door)
    for (let k = 1; k <= per; k++) solid(cx - W2 + 0.4 + k * P, mz, 0.2, 0.2, Hg);
    for (let k = 0; k < per; k++) K.strip(1.6, bayX(k), Hg, mz, false, stripC); // strip lights down the aisle
    for (let k = 0; k < per; k += 2) { const dr = add(G.plane, std(0x2a2c2e, 0.5, 0.6, 'diamond'), bayX(k), 0.013, mz + 1.2); dr.scale.set(0.5, 0.5, 1); dr.rotation.x = -Math.PI / 2; } // floor drains
    // the +x wall (beside the last bay): tall cabinets, a roll cabinet, a tyre rack, a fire extinguisher
    const ex = cx + W2 - 0.45, cabM = D.cabMat(0x2f3a45), rz0 = cz + (n > 4 ? -2.6 : -D2 + 1.2);
    K.tbox(0.6, 2.0, 1.2, ex, 1.0, rz0, cabM, 0.6); solid(ex, rz0, 0.3, 0.6, 2);
    bx(0.6, 1.0, 1.0, ex, 0.5, rz0 + 1.3, std(0x1f5fa8, 0.35, 0.4)); for (let k = 0; k < 5; k++) bx(0.02, 0.012, 0.8, ex - 0.31, 0.2 + k * 0.17, rz0 + 1.3, std(0xd8dadc, 0.25, 0.9)); bx(0.62, 0.04, 1.02, ex, 1.02, rz0 + 1.3, std(0x1a1a1a, 0.6)); solid(ex, rz0 + 1.3, 0.3, 0.5, 1);
    if (n <= 4) { K.tyres(ex - 0.05, rz0 + 2.6, 3); K.tyres(ex - 0.05, rz0 + 3.4, 2); solid(ex - 0.05, rz0 + 3.0, 0.45, 0.85, 1); }
    K.cyl(0.08, 0.5, ex + 0.2, 0.95, rz0 - 0.85, std(0xc62828, 0.35, 0.3)); bx(0.02, 0.3, 0.22, cx + W2 - 0.16, 1.6, rz0 - 0.85, D.signMat('fire', ['FIRE'], '#c62828', '#ffffff', 96, 128, false));
    // signs: a parody oil brand and a speed shop banner high on the walls
    if (!FX.gsign) {
      add(G.plane, D.signMat('glug', ['GLUG', 'MOTOR OIL · SINCE 1961'], '#1b3a6b', '#ffd23f', 256, 96, false, '900 44px Arial'), cx + W2 - 0.16, 2.6, cz + (n > 4 ? 2.6 : 0)).scale.set(1.8, 0.68, 1);
      g.children[g.children.length - 1].rotation.y = -Math.PI / 2;
      const qs = add(G.plane, D.signMat('qcspeed', ['QC SPEED', 'PARTS · TUNING · TIRES'], '#111111', '#ff3b3b', 256, 96, false, 'italic 900 46px Arial'), n <= 4 ? cx + 0.4 : cx - W2 + 0.18, 2.6, n <= 4 ? cz - D2 + 0.16 : cz + 2.4);
      qs.scale.set(2.2, 0.82, 1); qs.rotation.y = n <= 4 ? 0 : Math.PI / 2;
    } else if (FX.gsign.text) mark('gsign', W2 - 0.16 + cx, 2.2, cz + (FX.lounge ? (n > 4 ? 3.2 : 2.9) : n > 4 ? 2.6 : 0));
    if (FX.gsign?.text) neonSign(cx + W2 - 0.16, 2.55, cz + (FX.lounge ? (n > 4 ? 3.2 : 2.9) : n > 4 ? 2.6 : 0), -Math.PI / 2, FX.gsign.text, FX.gsign.col, 3.2); // a neon word on the end wall
    // the front wall (a small garage: free floor there): a workbench run and shelves of boxes; a big one: shelves up high
    if (n <= 4) {
      const fz = cz - D2 + 0.45, x0 = cx - W2 + 1.7, x1 = cx + W2 - 1.4, len = x1 - x0;
      K.shelving(Math.min(2.4, len * 0.45), 0.5, 2.0, x0 + Math.min(2.4, len * 0.45) / 2, fz - 0.05, 0, [0.15, 0.85, 1.55], (o, yy, l) => { for (let k = 0; k < Math.floor(l / 0.55); k++) K.carton(-l / 2 + 0.3 + k * 0.55, yy, (k % 2) * 0.04, 0.45, 0.3 + (k % 3) * 0.06, 0.38, o); });
      solid(x0 + Math.min(2.4, len * 0.45) / 2, fz - 0.05, Math.min(2.4, len * 0.45) / 2, 0.25, 2);
      const bl = Math.min(2.2, len * 0.45), bxc2 = x1 - bl / 2;
      bx(bl, 0.88, 0.6, bxc2, 0.44, fz, benchM(0x4a5058)); K.tbox(bl + 0.04, 0.05, 0.64, bxc2, 0.905, fz, wood(0x8a6440), 0.8); solid(bxc2, fz, bl / 2, 0.3, 1);
      bx(0.12, 0.14, 0.2, bxc2 - bl / 2 + 0.25, 1.0, fz, std(0x1f5fa8, 0.4, 0.5)); // a vice
      K.drum(bxc2 + bl / 2 + 0.05, fz + 0.9, 0x1f5fa8); solid(bxc2 + bl / 2 + 0.05, fz + 0.9, 0.3, 0.3, 1);
      gunDressing(bxc2 + 0.15, fz, 0, bl); // (this bench doubles as the gunsmith bench: Phase 10)
    } else {
      for (let k = 0; k < per; k++) bx(2.6, 0.6, 0.36, bayX(k), 3.15, cz - D2 + 0.3, cabM);
    }
    for (let k = 0; k < per; k++) { // cabinets high over the back row (or a tyre rack), a tool wall under them
      const bxc = bayX(k), wz = cz + D2 - 0.16, tw = FX.tools;
      mark('tools', bxc, 1.4, wz);
      if (tw?.tyres && (!tw.tools || k % 2 === 0)) tyreRack(bxc, wz); else bx(2.6, 0.6, 0.36, bxc, 3.15, cz + D2 - 0.3, cabM);
      if (tw?.tools && (!tw.tyres || k % 2 === 1 || per === 1)) toolWall(bxc, wz);
    }
    mark('lift', bayX(0), 1.0, cz + D2 - 0.6 - hb);
    if (FX.lift) carLift(bayX(0), cz + D2 - 0.6 - hb, Math.max(3.2, Hg - 0.45), Math.max(1.62, P / 2 - 0.28));
    mark('lounge', cx + W2 - LOUNGE / 2, 0.6, cz + D2 / 2);
    if (FX.lounge) garageLounge(cx + W2 - LOUNGE, cx + W2, cz + (n > 4 ? 0.8 : 0.4), cz + D2, FX.lounge.kind);
    return { w, d, zc: gs.zc, hg: Hg };
  }
  // a hangar: a row of aircraft bays nose-on to the big doors on the +z wall, a walkway along the back, the door you
  // came in by on the -x wall at the back (sized for the jet: about 10 m across the wings and 15 m long).
  // 2026-12-10: ribbed steel cladding, steel trusses and purlins, skylights, high-bay lamps, a work area per bay along the
  // back wall, and a mezzanine office over a pilots' lounge in the back right corner. Everything stays behind z = -7 (the
  // aircraft sit from about -5 to 15 and roll out through the doors) or on the 3 m margins at the sides.
  const HB = 22, HD = 34, HH = 10;
  function hangarRoom(n) {
    const w = n * HB + 6, Lh = { ...LOOK.hangar, floor: FX.gfloor?.floor || LOOK.hangar.floor }, BZ = -HD / 2, lampC = FX.glight?.strip ?? 0xf6f9ff;
    shell(0, 0, w, HD, HH, Lh);
    const steel = std(0x5d6268, 0.6, 0.5), dark = std(0x2b2f33, 0.6, 0.4), yel = std(0xf2c21b, 0.6), red = std(0xb3261e, 0.45, 0.3), white = std(0xf1f1ee, 0.7);
    // a darker painted kick wall round the bottom of the cladding
    const kick = std(0x50565c, 0.8, 0.2, 'metal');
    K.tbox(w - 0.3, 1.2, 0.06, 0, 0.6, BZ + 0.16, kick, 2); K.tbox(0.06, 1.2, HD - 0.3, -w / 2 + 0.16, 0.6, 0, kick, 2); K.tbox(0.06, 1.2, HD - 0.3, w / 2 - 0.16, 0.6, 0, kick, 2);
    bx(w - 0.3, 0.08, 0.1, 0, 1.22, BZ + 0.2, yel); bx(0.1, 0.08, HD - 0.3, -w / 2 + 0.2, 1.22, 0, yel); bx(0.1, 0.08, HD - 0.3, w / 2 - 0.2, 1.22, 0, yel);
    // the big sliding doors (shut): panels with ribs, joints, a track over them and windows along the top
    const doorM = std(0xaab0b6, 0.5, 0.4, 'ribs'), dh = HH - 1.4, dw = w - 3, np = Math.max(2, n * 2);
    K.tbox(dw, dh, 0.2, 0, dh / 2, HD / 2 - 0.2, doorM, 1.6);
    for (let k = 1; k < np; k++) bx(0.1, dh, 0.3, -dw / 2 + (k * dw) / np, dh / 2, HD / 2 - 0.4, dark);
    for (let k = 0; k < np; k++) { const cxp = -dw / 2 + ((k + 0.5) * dw) / np, pw = dw / np;
      bx(pw - 0.6, 0.9, 0.05, cxp, dh - 1.0, HD / 2 - 0.33, std(0x9fc4dc, 0.1, 0.3)); // a strip of windows
      bx(pw - 0.4, 0.2, 0.08, cxp, 1.1, HD / 2 - 0.34, dark); // a kick rail
      bx(0.08, 1.2, 0.12, cxp + (k % 2 ? -1 : 1) * (pw / 2 - 0.4), 1.4, HD / 2 - 0.38, std(0x1b1b1b, 0.5, 0.6)); } // pull handles
    const sky = add(G.plane, D.glowMat(0xdfeeff, 0.18), 0, dh - 1.0, HD / 2 - 0.5); sky.scale.set(dw, 0.9, 1); sky.rotation.y = Math.PI; sky.renderOrder = 2;
    bx(dw + 1, 0.4, 0.5, 0, HH - 1.2, HD / 2 - 0.4, std(0x3a3f44, 0.5, 0.5)); // the door track
    // hazard stripes along the inside of the doors
    const haz = texMat('hazard', 128, 32, (c, W2, H2) => { c.fillStyle = '#f2c21b'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#151515'; for (let i = -2; i < 10; i++) { c.beginPath(); c.moveTo(i * 16, H2); c.lineTo(i * 16 + 8, H2); c.lineTo(i * 16 + 24, 0); c.lineTo(i * 16 + 16, 0); c.fill(); } });
    for (let k = 0, nh = Math.round(dw / 2.4); k < nh; k++) { const h2 = add(G.plane, haz, -dw / 2 + (k + 0.5) * (dw / nh), 0.013, HD / 2 - 0.9); h2.rotation.x = -Math.PI / 2; h2.scale.set(dw / nh, 0.6, 1); }
    // the back walkway: a painted strip from the door you came in by along the back, with stripes on both sides
    bx(w - 6, 0.006, 2.4, 0, 0.008, -12.2, std(0x7a8086, 0.8));
    for (const lz of [-13.4, -11.0]) bx(w - 6, 0.006, 0.12, 0, 0.011, lz, yel);
    // the roof: steel trusses across the hangar (along z) at every bay line, purlins along x, skylight strips, roof cladding
    const chord = std(0x6b7076, 0.6, 0.5);
    for (let k = 0; k <= n; k++) {
      const tx = -w / 2 + 3 + k * HB;
      bx(0.3, 0.3, HD, tx, HH - 0.2, 0, chord); bx(0.25, 0.25, HD, tx, HH - 2.0, 0, chord); // top and bottom chords
      for (let j = 0; j < 12; j++) { const z0 = -HD / 2 + (j * HD) / 12, dzz = HD / 12, d2 = K.box(0.12, Math.hypot(dzz, 1.8), 0.12, tx, HH - 1.1, z0 + dzz / 2, chord); d2.rotation.x = (j % 2 ? 1 : -1) * Math.atan2(dzz, 1.8); }
      for (let j = 0; j <= 12; j++) bx(0.12, 1.8, 0.12, tx, HH - 1.1, -HD / 2 + (j * HD) / 12, chord); // verticals
      if (k > 0 && k < n) { bx(0.6, HH, 0.6, tx, HH / 2, BZ + 0.45, steel); bx(0.9, 0.3, 0.9, tx, 0.15, BZ + 0.45, dark); } // the columns under them at the back
    }
    for (let j = 0; j < 7; j++) bx(w - 0.4, 0.2, 0.14, 0, HH - 0.42, -HD / 2 + 2.4 + j * ((HD - 4.8) / 6), steel); // purlins
    for (const lz of [-9, 0, 9]) { bx(w - 6, 0.04, 1.6, 0, HH - 0.02, lz, D.basic(0xe8f2ff)); K.pool(2.2, 0, HH - 0.06, lz, 0xe8f2ff, 0.1); } // skylights
    // high-bay lamps: round reflectors on drop rods, a pool of light on the floor under each
    for (let k = 0; k < n; k++) { const bxc = -w / 2 + 3 + HB / 2 + k * HB;
      for (const lx of [-5.5, 5.5]) for (const lz of [-10, 1, 11]) {
        const X = bxc + lx; K.cyl(0.02, 1.2, X, HH - 0.6, lz, dark);
        const r = add(G.cone, std(0x9aa0a6, 0.35, 0.8), X, HH - 1.35, lz); r.scale.set(0.95, 0.45, 0.95);
        K.cyl(0.32, 0.04, X, HH - 1.6, lz, D.basic(lampC)); K.pool(2.6, X, 0.02, lz, lampC, 0.07, 'up');
      } }
    // the bays: lines, a number on the floor and on the wall, chocks and the tow-in line
    for (let k = 0; k < n; k++) {
      const bxc = -w / 2 + 3 + HB / 2 + k * HB, bz = 3, last = k === n - 1;
      for (const s of [-HB / 2 + 0.6, HB / 2 - 0.6]) bx(0.18, 0.01, 24, bxc + s, 0.012, bz, std(Lh.trim, 0.7)); // the bay lines
      bx(0.18, 0.01, 6, bxc, 0.012, bz + 9, std(0xf4f4f4, 0.7)); // the lead-in line to the doors
      bx(4, 0.01, 0.18, bxc, 0.012, bz - 8, white); // the stop bar
      const numM = texMat(`hbay${k + 1}`, 96, 48, (c, W2, H2) => { c.fillStyle = '#f2c21b'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#111'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(k + 1), W2 / 2, H2 / 2 + 2); }, true);
      add(new THREE.PlaneGeometry(2.4, 1.2), numM, bxc, 5.2, BZ + 0.2);
      const fl = add(new THREE.PlaneGeometry(2.4, 1.2), numM, bxc, 0.014, bz + 12); fl.rotation.x = -Math.PI / 2;
      for (const s of [-1, 1]) { bx(0.3, 0.18, 0.22, bxc + s * 2.2, 0.09, bz + 1.2, yel); } // wheel chocks out by the main gear
      // oil stains and a floor drain
      for (let i = 0; i < 3; i++) { const st = add(G.plane, std(0x2a2724, 1), bxc + (R() - 0.5) * 6, 0.009, bz + (R() - 0.5) * 8); st.rotation.x = -Math.PI / 2; st.scale.set(0.6 + R() * 1.2, 0.5 + R(), 1); st.material = m('stain', () => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })); st.renderOrder = 1; }
      bx(0.35, 0.01, 3.5, bxc, 0.01, bz - 2, std(0x3a3d40, 0.5, 0.7, 'metal')); // a floor drain
      cars.push({ x: x + bxc, z: z + bz, h: 0 });
      // the work area against the back wall (left half of the bay; the right half too unless the office is there)
      const wb = bxc - 6.5; // a workbench under a pegboard of tools
      bx(2.8, 0.06, 0.8, wb, 0.92, BZ + 0.75, std(0x8a6a44, 0.7, 0, 'wood')); bx(2.7, 0.8, 0.7, wb, 0.45, BZ + 0.75, std(0x3c4a5a, 0.5, 0.4));
      for (let d = 0; d < 3; d++) bx(0.8, 0.22, 0.02, wb - 0.9 + d * 0.9, 0.62, BZ + 1.11, std(0x2e3a48, 0.5, 0.4));
      K.tbox(2.8, 1.3, 0.04, wb, 1.75, BZ + 0.2, std(0xffffff, 0.9, 0, 'pegboard'), 2.8);
      bx(0.12, 0.14, 0.2, wb + 1.1, 1.02, BZ + 0.75, std(0x1f5fa8, 0.4, 0.5)); // a vice
      K.strip(2.6, wb, 2.6, BZ + 0.6); solid(wb, BZ + 0.75, 1.4, 0.4, 1);
      bx(1.0, 1.1, 0.6, wb + 2.3, 0.6, BZ + 0.6, red); for (let d = 0; d < 5; d++) bx(0.9, 0.02, 0.02, wb + 2.3, 0.25 + d * 0.2, BZ + 0.91, std(0xd0d4d8, 0.3, 0.9)); // a rolling tool chest
      for (const s of [-0.4, 0.4]) K.cyl(0.05, 0.08, wb + 2.3 + s, 0.04, BZ + 0.6, dark); solid(wb + 2.3, BZ + 0.6, 0.5, 0.3, 1.1);
      K.drum(wb - 2.2, BZ + 0.7, 0x1f5fa8); K.drum(wb - 2.85, BZ + 0.7, 0xb3261e); solid(wb - 2.5, BZ + 0.7, 0.65, 0.3, 1);
      // a fire extinguisher on a red board and yellow bollards in front of the bench
      bx(0.5, 1.0, 0.03, bxc - 2.2, 1.3, BZ + 0.2, red); K.cyl(0.09, 0.55, bxc - 2.2, 0.95, BZ + 0.32, red); K.cyl(0.03, 0.1, bxc - 2.2, 1.27, BZ + 0.32, dark);
      for (const bxp of [wb - 1.6, wb + 1.6]) { K.cyl(0.1, 1.0, bxp, 0.5, BZ + 2.0, yel); bx(0.2, 0.08, 0.2, bxp, 0.75, BZ + 2.0, dark); solid(bxp, BZ + 2.0, 0.12, 0.12, 1); }
      // a rolling maintenance stand (a set of wheeled steps with a platform) and an aircraft tug
      const ms = bxc + 1.5;
      for (let st = 0; st < 5; st++) bx(1.0, 0.05, 0.3, ms, 0.3 + st * 0.3, BZ + 1.0 + st * 0.28, std(0x9aa0a6, 0.5, 0.7, 'metal'));
      bx(1.0, 0.05, 1.0, ms, 1.8, BZ + 2.7, std(0x9aa0a6, 0.5, 0.7, 'metal'));
      for (const s of [-0.5, 0.5]) { const rl = K.box(0.05, 0.05, 2.8, ms + s, 1.3, BZ + 1.8, yel); rl.rotation.x = -0.6; bx(0.05, 1.0, 0.05, ms + s, 2.3, BZ + 3.15, yel); bx(0.05, 1.8, 0.05, ms + s, 0.9, BZ + 3.15, yel); }
      solid(ms, BZ + 2.0, 0.55, 1.3, 2.3);
      if (!last) { // the tug sits on the right where the office isn't
        const tx2 = bxc + 6.5, tz2 = BZ + 2.2;
        bx(2.4, 0.6, 1.4, tx2, 0.55, tz2, yel); bx(0.9, 0.5, 1.3, tx2 - 0.6, 1.05, tz2, std(0x2a2a2a, 0.6)); bx(0.6, 0.3, 1.2, tx2 + 1.25, 0.4, tz2, dark);
        for (const sx of [-0.8, 0.8]) for (const sz of [-0.72, 0.72]) { const t = add(G.tyre, std(0x161616, 0.9), tx2 + sx, 0.25, tz2 + sz); t.rotation.z = Math.PI / 2; t.scale.set(1.6, 1.6, 1.6); }
        solid(tx2, tz2, 1.4, 0.8, 1.3);
        K.tyres(tx2 + 3.5, BZ + 0.6, 4); solid(tx2 + 3.5, BZ + 0.6, 0.4, 0.4, 1);
      }
    }
    // the mezzanine office in the back right corner: a room up on steel posts with windows looking over the floor,
    // a railing, stairs down the side, and a pilots' lounge under it
    const ox0 = w / 2 - 9.5, ox1 = w / 2 - 0.15, oz0 = BZ + 0.15, oz1 = BZ + 6.5, oy = 3.2, ow = ox1 - ox0, od = oz1 - oz0, ocx = (ox0 + ox1) / 2, ocz = (oz0 + oz1) / 2;
    bx(ow, 0.3, od, ocx, oy, ocz, steel); // the floor slab
    for (const px of [ox0 + 0.2, ox0 + ow / 2]) { bx(0.3, oy, 0.3, px, oy / 2, oz1 - 0.2, steel); solid(px, oz1 - 0.2, 0.18, 0.18, 4); }
    bx(0.3, oy, 0.3, ox0 + 0.2, oy / 2, ocz, steel); solid(ox0 + 0.2, ocz, 0.18, 0.18, 4);
    const offW = std(0xe9e6df, 0.9, 0, 'plaster'), oh = 2.6;
    bx(ow - 2.2, 1.0, 0.12, ocx + 1.1, oy + 0.65, oz1 - 1.4, offW); bx(ow - 2.2, 0.35, 0.12, ocx + 1.1, oy + oh - 0.02, oz1 - 1.4, offW); // the front: a sill, a header
    bx(ow - 2.2, oh - 1.4, 0.04, ocx + 1.1, oy + 1.15 + (oh - 1.4) / 2, oz1 - 1.4, std(0x7fa7c2, 0.05, 0.4)); // the glass
    for (let k = 0; k <= 4; k++) bx(0.08, oh, 0.14, ox0 + 2.2 + (k * (ow - 2.2)) / 4, oy + 0.15 + oh / 2, oz1 - 1.4, dark);
    bx(0.12, oh, od - 1.4, ox0 + 2.2, oy + 0.15 + oh / 2, oz0 + (od - 1.4) / 2, offW); // the side wall, with a door
    bx(0.14, 2.1, 0.9, ox0 + 2.2, oy + 1.2, oz0 + 2.2, D.cabMat(0x6a7680));
    bx(ow - 2.2, 0.12, od - 1.4, ocx + 1.1, oy + 0.15 + oh + 0.06, oz0 + (od - 1.4) / 2, std(0xd8d6d2, 0.8)); // its roof
    const glowO = add(G.plane, D.glowMat(0xfff1d8, 0.25), ocx + 1.1, oy + 1.7, oz1 - 1.46); glowO.scale.set(ow - 2.4, 1.1, 1); glowO.renderOrder = 2;
    bx(1.4, 0.75, 0.7, ocx + 2.5, oy + 0.55, oz0 + 2, std(0x5a3f2c, 0.6, 0, 'wood')); bx(0.6, 0.4, 0.05, ocx + 2.5, oy + 1.15, oz0 + 1.8, std(0x111111, 0.3)); // a desk with a screen behind the glass
    // the walkway in front of the office and its railing
    for (const [a, b, zz] of [[ox0, ox1, oz1 - 0.05]]) { const L2 = b - a, c2 = (a + b) / 2; bx(L2, 0.05, 0.05, c2, oy + 1.1, zz, yel); bx(L2, 0.05, 0.05, c2, oy + 0.6, zz, yel); for (let k = 0; k <= Math.round(L2 / 1.5); k++) bx(0.05, 1.0, 0.05, a + (k * L2) / Math.round(L2 / 1.5), oy + 0.65, zz, yel); }
    bx(0.05, 0.05, od, ox0 + 0.05, oy + 1.1, ocz, yel); bx(0.05, 0.05, od, ox0 + 0.05, oy + 0.6, ocz, yel);
    // stairs down the left side of it, from the walkway to the floor (heading -z)
    { const sx = ox0 - 0.7, nSt = 14;
      for (let st = 0; st < nSt; st++) bx(1.1, 0.05, 0.3, sx, oy - (st + 1) * (oy / nSt), oz1 - 0.6 - (st + 1) * 0.28, std(0x9aa0a6, 0.5, 0.7, 'metal'));
      for (const s of [-0.55, 0.55]) { const rl = K.box(0.05, 0.05, Math.hypot(nSt * 0.28, oy), sx + s, oy / 2 + 0.9, oz1 - 0.6 - nSt * 0.14, yel); rl.rotation.x = Math.atan2(oy, nSt * 0.28); const st2 = K.box(0.06, 0.25, Math.hypot(nSt * 0.28, oy), sx + s, oy / 2 - 0.05, oz1 - 0.6 - nSt * 0.14, steel); st2.rotation.x = Math.atan2(oy, nSt * 0.28); }
      bx(1.2, 0.3, 0.9, sx, oy, oz1 - 0.4, steel); // the landing
      solid(sx, oz1 - 0.6 - nSt * 0.14, 0.6, nSt * 0.14 + 0.1, 3.5); }
    // the pilots' lounge under it: a couch, a TV on the back wall, a fridge, a vending machine, a coffee table, a rug, lights
    if (!FX.rug?.none) { const rug = add(G.plane, FX.rug ? D.rugMat(...FX.rug.rug) : std(0x3b4a5a, 1, 0, 'carpet'), ocx + 0.8, 0.012, ocz - 0.2); rug.rotation.x = -Math.PI / 2; rug.scale.set(4.2, 3.0, 1); } // (a rug bought for the place, furniture.js)
    couch(ocx + 0.8, ocz + 0.9, 2, 2.6, 0x6b4b34);
    bx(1.2, 0.4, 0.6, ocx + 0.8, 0.2, ocz - 0.3, std(0x2a2a2a, 0.5, 0.2)); solid(ocx + 0.8, ocz - 0.3, 0.6, 0.3, 0.5); K.cyl(0.05, 0.1, ocx + 0.6, 0.45, ocz - 0.3, std(0xf4f4f4, 0.4)); // a coffee table, a mug
    tv(ocx + 0.8, oz0 + 0.45, 0, 1.4);
    { const vx = ox1 - 0.55, vz = ocz - 0.4; bx(0.9, 1.9, 0.85, vx, 0.95, vz, red); const vm = add(new THREE.PlaneGeometry(0.6, 1.2), texMat('vend', 64, 128, (c, W2, H2) => { c.fillStyle = '#101418'; c.fillRect(0, 0, W2, H2); const cols = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#fb8c00']; for (let r = 0; r < 6; r++) for (let q = 0; q < 4; q++) { c.fillStyle = cols[(r + q) % 5]; c.fillRect(6 + q * 14, 8 + r * 19, 10, 12); } }, true), vx - 0.455, 1.2, vz); vm.rotation.y = -Math.PI / 2; K.pool(0.8, vx - 0.47, 1.2, vz, 0xcfe3ff, 0.12, -Math.PI / 2); solid(vx, vz, 0.45, 0.45, 2); }
    { const fx2 = ox1 - 0.5, fz2 = ocz + 1.0; K.tbox(0.75, 1.8, 0.7, fx2, 0.9, fz2, std(0xc9cdd1, 0.3, 0.75, 'metal'), 1); bx(0.03, 0.5, 0.04, fx2 - 0.39, 1.2, fz2 - 0.2, std(0xdcdfe2, 0.2, 0.9)); solid(fx2, fz2, 0.38, 0.35, 2); }
    for (const lx of [ocx - 1.5, ocx + 2]) K.downlight(lx, oy - 0.15, ocz, 0xfff0d8, 0.12);
    K.plant(ox0 + 0.9, oz0 + 0.6, 1.2); solid(ox0 + 0.9, oz0 + 0.6, 0.25, 0.25, 1);
    // signs: the place's name painted up on the back wall, NO SMOKING by the door, an exit sign, a fire point
    const title = fullName(p).toUpperCase().slice(0, 26);
    const sg = add(new THREE.PlaneGeometry(Math.min(w - 10, 18), Math.min(w - 10, 18) / 8), texMat(`hgname_${p.id}`, 512, 64, (c, W2, H2) => { c.fillStyle = '#1d2a3a'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#f2c21b'; c.fillRect(0, H2 - 6, W2, 6); c.fillStyle = '#fff'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, W2 / 2, H2 / 2 - 2); }, true), n > 1 ? -w / 2 + 3 + HB : -1, 7.7, BZ + 0.2);
    void sg;
    add(new THREE.PlaneGeometry(0.9, 0.6), texMat('nosmoke', 96, 64, (c, W2, H2) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#c62828'; c.lineWidth = 6; c.beginPath(); c.arc(W2 / 2, 26, 18, 0, 7); c.stroke(); c.beginPath(); c.moveTo(W2 / 2 - 13, 13); c.lineTo(W2 / 2 + 13, 39); c.stroke(); c.fillStyle = '#111'; c.fillRect(W2 / 2 - 12, 24, 22, 5); c.font = '900 11px Arial'; c.textAlign = 'center'; c.fillText('NO SMOKING', W2 / 2, 58); }, true), -w / 2 + 0.16, 2.0, BZ + 6).rotation.y = Math.PI / 2;
    return { w };
  }
  let entry, exit, lit, ly = 3.6, ceil = 3.4, half, zc = 0; // (zc: a garage room's middle is this far from its door: it grew back for a long vehicle)
  if (part === 'garage' && isHangar(p)) {
    H = HH;
    const n = Math.max(1, Math.min(4, p.slots)), { w } = hangarRoom(n), dz = -HD / 2 + 3.5;
    frontDoor(-w / 2 + 0.15, dz, Math.PI / 2);
    entry = { x: x - w / 2 + 2.4, z: z + dz, h: Math.PI / 2 }; exit = { x: x - w / 2 + 0.7, z: z + dz };
    lit = { x, z }; ly = HH - 1; ceil = HH - 0.4; half = [w / 2, HD / 2];
  } else if (part === 'garage') {
    const n = Math.max(2, p.slots), G2 = garageRoom(0, 0, n, B);
    H = G2.hg; zc = G2.zc; ceil = G2.hg - 0.2;
    frontDoor(-G2.w / 2 + 0.15, 0, Math.PI / 2);
    entry = { x: x - G2.w / 2 + 2.4, z, h: Math.PI / 2 }; exit = { x: x - G2.w / 2 + 0.7, z };
    lit = { x, z: z + zc }; ly = G2.hg - 0.3; half = [G2.w / 2, G2.d / 2];
    workshop(-G2.w / 2, hasModShop(p)); // the workbench beside the door: E buys the mod shop upgrade, or (with it) the tools are in
    if (n > 4) gunBench(-G2.w / 2, 1.85); // the gunsmith bench (Phase 10, GUN-01): a small garage has it on the front-wall workbench
  } else {
    const Wd = L.w, Dp = L.d, dx = -Wd / 2 + 1.6;
    H = p.tier === 'pent' ? 4.4 : hi ? 3.6 : p.tier === 'mid' ? 3.8 : 2.9;
    ceil = H - 0.25; half = [Wd / 2, Dp / 2];
    const view = hi ? (p.floors > 3 || /river|quarry|valley|high point/i.test(p.addr + (p.name || '')) ? 'river' : 'street') : p.tier === 'house' ? 'street' : p.floors >= 5 ? 'river' : 'city';
    const Lh = { ...L, wall: FX.wall?.wall || L.wall, floor: FX.floor?.floor || L.floor }; // (walls and floor bought for the place)
    shell(0, 0, Wd, Dp, H, Lh, { s: [[-Wd / 2 + 1, Wd / 2 - 1]] });
    frontDoor(dx, -Dp / 2 + 0.15);
    // the window wall (high-end: floor to ceiling glass)
    if (hi) windowS(Dp / 2, -Wd / 2 + 1, Wd / 2 - 1, 0.05, H - 0.1, view, 'glass');
    else windowS(Dp / 2, -Wd / 2 + 1, Wd / 2 - 1, 0.9, H - 0.5, view, p.tier === 'cheap' ? 'blinds' : p.tier === 'mid' ? 'loft' : 'curtains');
    // a sill wall under the window, over it nothing (the lintel from the gap)
    if (!hi) { const wm = std(Lh.wall[0], 0.92, 0, Lh.wall[1]); K.tbox(Wd - 2, 0.9, 0.25, 0, 0.45, Dp / 2, wm, Lh.wall[2]); K.tbox(Wd - 2, 0.5, 0.25, 0, H - 0.25, Dp / 2, wm, Lh.wall[2]); }
    solid(0, Dp / 2, Wd / 2 - 1, 0.3, 6);
    const blanket = [0x2f4f7f, 0x7a2e2e, 0x3d6b4f, 0x5a4a7a][Math.floor(R() * 4)], sofa = [0x55606e, 0x7d5a44, 0x3b4a3a, 0xb7a88f][Math.floor(R() * 4)];
    const rugC = [0x7a2e2e, 0x2f4f7f, 0x8a6a3a, 0x4a5a4a][Math.floor(R() * 4)];
    if (p.tier === 'cheap') {
      bed(Wd / 2 - 1.0, Dp / 2 - 1.9, 2, false, blanket, { stands: [1], frame: 0x8a6a4a }); // (headboard to the window)
      couch(-Wd / 2 + 2.6, 0.9, 0, 2.0, sofa); tv(-Wd / 2 + 2.6, 3.2, 2, 1.0); rug(-Wd / 2 + 2.6, 2.0, 2.2, 1.6, rugC, 1);
      counter(Wd / 2 - 1.6, -Dp / 2 + 0.45, 1.8, 0, 0x4a4a4a, 0xe6e0d2, true); wardrobe(Wd / 2 - 0.4, 0.2, 3, 1.2);
      table(0.6, -0.8, 0.8, 0.8, 0.74, 0x7a5a3a, 2); lamp(-Wd / 2 + 0.5, -Dp / 2 + 1.4); art(-Wd / 2 + 0.15, 1.7, -0.6, 0.9, 0.6, Math.PI / 2);
      // a bathroom in the corner: two thin walls and a door gap
      K.tbox(0.12, H, 2.2, 1.2, H / 2, -Dp / 2 + 1.1, std(0xffffff, 0.6, 0, 'subway'), 0.6); solid(1.2, -Dp / 2 + 1.1, 0.1, 1.1, 3);
      // a little desk by the window (the gaming setup goes there instead), a laundry basket, a shoe rack by the door
      if (!FX.gaming) {
        bx(1.1, 0.04, 0.5, 0.7, 0.74, Dp / 2 - 0.55, wood(0x8a6a4a)); for (const s of [-1, 1]) bx(0.04, 0.72, 0.46, 0.7 + s * 0.52, 0.36, Dp / 2 - 0.55, wood(0x8a6a4a)); solid(0.7, Dp / 2 - 0.55, 0.55, 0.25, 0.8);
        bx(0.42, 0.26, 0.02, 0.7, 1.0, Dp / 2 - 0.68, std(0x111111, 0.3)); add(G.plane, D.screenMat('code'), 0.7, 1.0, Dp / 2 - 0.69).scale.set(0.38, 0.22, 1); g.children[g.children.length - 1].rotation.y = Math.PI;
      }
      K.cyl(0.2, 0.4, Wd / 2 - 0.5, 0.2, -0.9, std(0xd8cfb8, 0.9, 0, 'fabric'), g, D.G.cyl6);
      bx(0.8, 0.3, 0.3, dx + 1.0, 0.15, -Dp / 2 + 0.35, wood(0x6b4a2f));
      dome(-1.5, 1.0); dome(2.6, 1.5);
      lit = { x, z };
    } else if (p.tier === 'mid') {
      for (const bz2 of [-2.6, -1, 0.6, 2.2, 3.8]) K.tbox(Wd, 0.25, 0.3, 0, H - 0.2, bz2, wood(0x2b2622), 1.5); // exposed beams
      for (const s of [-1, 1]) bx(0.12, 0.12, Dp, s * 4.2, H - 0.36, 0, std(0x1a1a1a, 0.5, 0.6)); // a black duct and a conduit run
      K.cyl(0.18, Wd - 1, 0, H - 0.55, -3.6, std(0x8f959b, 0.4, 0.7, 'metal')).rotation.z = Math.PI / 2;
      bed(Wd / 2 - 1.6, Dp / 2 - 2.0, 2, true, blanket, { stands: [1], frame: 0x2b2622 }); wardrobe(Wd / 2 - 0.4, -0.6, 3, 1.8); plant(Wd / 2 - 0.6, Dp / 2 - 0.6);
      K.tbox(0.12, 2.3, 3.2, Wd / 2 - 3.4, 1.15, Dp / 2 - 2.2, wood(0x2b2622), 1); solid(Wd / 2 - 3.4, Dp / 2 - 2.2, 0.1, 1.6, 2.3); // a screen round the bed
      couch(-1.6, 1.4, 0, 2.8, sofa); couch(-3.6, 2.6, 1, 1.8, sofa); tv(-1.6, 4.2, 2, 1.5); rug(-2.2, 2.6, 3.6, 2.6, rugC, 0); table(-1.6, 2.6, 1.2, 0.6, 0.42, 0x2b2622);
      counter(-Wd / 2 + 2.6, -Dp / 2 + 0.45, 3.2, 0, 0x1e1e1e, 0x2f3a40, true); island(-Wd / 2 + 2.8, -Dp / 2 + 2.6, 2.4, 0xe8e4dc);
      table(1.4, -3.2, 1.8, 0.9, 0.76, 0x6b4a2f, 4, 0x1b1b1b); K.pendant(1.4, H, -3.2, 1.6, 0x1b1b1b);
      bookcase(Wd / 2 - 0.25, -3.6, 3, 2.2, 2.4);
      lamp(-Wd / 2 + 0.6, 3.6); plant(-Wd / 2 + 0.6, Dp / 2 - 0.6); art(Wd / 2 - 0.15, 1.8, 2.2, 1.2, 0.8, -Math.PI / 2); art(-Wd / 2 + 0.15, 2.0, 0.6, 1.4, 1.0, Math.PI / 2);
      for (const [px, pz] of [[-2.2, 2.4], [-0.6, 2.4], [4.6, 3.3]]) K.pendant(px, H, pz, 1.4, 0x1b1b1b); // Edison bulbs on long cords
      lit = { x, z };
    } else if (p.tier === 'house') {
      // a wall between the living room and the bedroom (with a doorway)
      const wm = std(Lh.wall[0], 0.92, 0, Lh.wall[1]);
      K.tbox(0.15, H, Dp - 3.4, 1.6, H / 2, 1.7, wm, 2); solid(1.6, 1.7, 0.1, (Dp - 3.4) / 2, 3);
      bx(0.05, 0.12, Dp - 3.4, 1.68, 0.06, 1.7, std(L.trim, 0.45)); bx(0.05, 0.12, Dp - 3.4, 1.52, 0.06, 1.7, std(L.trim, 0.45));
      const cp = add(G.plane, std(0xb8ab98, 1, 0, 'carpet'), (1.68 + Wd / 2) / 2, 0.006, 1.7); cp.scale.set(Wd / 2 - 1.68 - 0.13, Dp - 3.4, 1); cp.rotation.x = -Math.PI / 2; // the bedroom carpet
      bed(Wd / 2 - 1.8, Dp / 2 - 1.9, 2, true, blanket, { stands: [-1, 1], frame: 0x6b4a2f, soft: false }); wardrobe(Wd / 2 - 0.4, 0.4, 3, 1.6); lamp(Wd / 2 - 0.5, Dp / 2 - 0.5);
      couch(-2.4, 0.6, 0, 2.4, sofa); tv(-2.4, 3.6, 2, 1.3); rug(-2.4, 2.0, 3.0, 2.2, rugC, 0); table(-2.4, 2.0, 1.0, 0.5, 0.42, 0x5b3a26);
      // the fireplace: a stone surround, a mantel, the fire (glowing at night) and a picture over it
      K.tbox(1.7, H, 0.5, -Wd / 2 + 0.38, H / 2, 2.4, std(0xffffff, 0.9, 0, 'stone'), 1.2).rotation.y = Math.PI / 2; bx(0.3, 0.08, 1.9, -Wd / 2 + 0.68, 1.2, 2.4, wood(0x4a3020));
      bx(0.06, 0.6, 0.8, -Wd / 2 + 0.64, 0.5, 2.4, glow(night ? 0xff7a2a : 0x2a1a12)); if (night) K.pool(1.1, -Wd / 2 + 0.7, 0.5, 2.4, 0xff8a3a, 0.3, Math.PI / 2);
      for (let k = 0; k < 3; k++) K.cyl(0.04, 0.5, -Wd / 2 + 0.75, 0.3 + k * 0.06, 2.4 - 0.15 + k * 0.12, wood(0x3b2418)).rotation.x = Math.PI / 2; // logs
      solid(-Wd / 2 + 0.4, 2.4, 0.3, 0.85, 1.2);
      art(-Wd / 2 + 0.64, 1.85, 2.4, 1.0, 0.7, Math.PI / 2);
      counter(-Wd / 2 + 2.2, -Dp / 2 + 0.45, 2.6, 0, 0xe9e6e0, 0xf4f1ea, true); table(-1.0, -2.2, 1.4, 0.9, 0.76, 0x7a5a3a, 4);
      K.pendant(-1.0, H, -2.2, 0.9, 0x2b4a3a);
      plant(-Wd / 2 + 0.5, -0.8); art(1.5, 1.7, 3.6, 0.8, 0.6, -Math.PI / 2); bookcase(1.32, 0.1, 3, 1.4, 2.0);
      dome(-2.4, 1.4); dome(4.0, 1.6); dome(-3.6, -3.8);
      lit = { x: x - 1.5, z };
    } else if (p.tier === 'pent') {
      penthouse(Wd, Dp);
      lit = { x, z }; ly = 4.0;
    } else { // high-end: open plan, glass wall, bed on a platform, island kitchen, a bar
      rug(-3, 2.2, 5, 3.4, 0x3a3a3a, 2);
      couch(-3, 1.0, 0, 3.6, 0xf2efe8); couch(-5.6, 2.6, 1, 2.4, 0xf2efe8); tv(-3, 5.4, 2, 2.0); table(-3, 2.6, 1.6, 0.8, 0.38, 0x111111);
      K.tbox(5.4, 0.3, 4.6, Wd / 2 - 3.2, 0.15, Dp / 2 - 2.8, std(0x2a2522, 0.5, 0, 'walnut'), 2.4); solid(Wd / 2 - 3.2, Dp / 2 - 2.8, 2.7, 2.3, 0.3); // the platform
      K.pool(2.8, Wd / 2 - 3.2, 0.02, Dp / 2 - 5.12, 0xffe6c0, 0.12, 'up'); // its step light
      bed(Wd / 2 - 3.2, Dp / 2 - 2.8, 2, true, 0x1c1c1c, { y: 0.3, stands: [-1, 1], frame: 0x2a2a2a, soft: true });
      wardrobe(Wd / 2 - 0.4, -1.2, 3, 2.4);
      counter(-Wd / 2 + 3.4, -Dp / 2 + 0.45, 4.4, 0, 0xf2f2f2, 0x1d1d1d, true); island(-Wd / 2 + 3.6, -Dp / 2 + 3.0, 3.4, 0xf4f4f4);
      // the bar: a walnut counter, lit shelves of bottles behind it, a mirror
      K.tbox(1.8, 1.05, 0.55, 2.4, 0.52, -Dp / 2 + 0.6, std(0x3b2418, 0.4, 0, 'walnut'), 1.2);
      for (const sy of [1.45, 1.85]) { bx(1.6, 0.03, 0.22, 2.4, sy, -Dp / 2 + 0.24, std(0xd8d4cc, 0.2, 0.2)); K.pool(0.7, 2.4, sy + 0.12, -Dp / 2 + 0.14, 0xffc98a, 0.18, 0); for (let k = 0; k < 6; k++) K.cyl(0.04, 0.28, 1.8 + k * 0.24, sy + 0.155, -Dp / 2 + 0.24, std([0x2e7d32, 0x8d6e63, 0xc62828, 0xd7ccc8, 0x1565c0, 0xffb300][(k + (sy > 1.6 ? 3 : 0)) % 6], 0.15, 0.1)); }
      for (let k = 0; k < 6; k++) K.cyl(0.04, 0.3, 1.8 + k * 0.24, 1.2, -Dp / 2 + 0.6, std([0x2e7d32, 0x8d6e63, 0xc62828][k % 3], 0.2));
      // the dining table (white stone, six chairs) and its chandelier
      table(2.5, -3.0, 2.4, 1.0, 0.76, 0x1a1a1a, 6, 0x2a2a2a, std(0xf0eee8, 0.25, 0.05, 'marble'));
      for (let k = -2; k <= 2; k++) K.ball(0.07, 2.5 + k * 0.32, H - 0.9 - Math.abs(k) * 0.05, -3.0, D.basic(0xfff1d6)); bx(1.8, 0.02, 0.06, 2.5, H - 0.75, -3.0, std(0xd4af37, 0.3, 0.9)); for (const s of [-1, 1]) K.cyl(0.006, 0.75, 2.5 + s * 0.85, H - 0.375, -3.0, std(0x111111, 0.4)); K.pool(1.4, 2.5, H - 1.0, -3.0, 0xffe0b0, 0.16);
      bookcase(Wd / 2 - 0.25, -5.0, 3, 2.4, 2.6);
      lamp(-Wd / 2 + 0.6, 4.6); lamp(Wd / 2 - 0.6, -Dp / 2 + 0.6); tallPlant(-Wd / 2 + 0.6, Dp / 2 - 0.7); tallPlant(0.6, Dp / 2 - 0.7);
      art(-Wd / 2 + 0.15, 1.9, 0, 1.6, 1.0, Math.PI / 2); art(Wd / 2 - 0.15, 1.9, 3.2, 1.6, 1.0, -Math.PI / 2);
      // recessed downlights and a cove of light round the ceiling
      downlights(-Wd / 2 + 1, Wd / 2 - 1, -Dp / 2 + 1, Dp / 2 - 1.5, 6, 4);
      const coveC = FX.light?.cove ?? 0xffe8c8;
      for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(coveC, 0.16), 0, H - 0.15, s * (Dp / 2 - 0.14)); cv.scale.set(Wd - 0.4, 0.5, 1); cv.rotation.y = s > 0 ? Math.PI : 0; cv.renderOrder = 2; }
      for (const s of [-1, 1]) { const cv = add(G.plane, D.glowMat(coveC, 0.16), s * (Wd / 2 - 0.14), H - 0.15, 0); cv.scale.set(Dp - 0.4, 0.5, 1); cv.rotation.y = -s * Math.PI / 2; cv.renderOrder = 2; }
      lit = { x, z }; ly = 3.3;
    }
    homeExtras(Wd, Dp); // (the extras and the lighting mood bought for the place: furniture.js)
    entry = { x: x + dx, z: z - Dp / 2 + 2.4, h: 0 }; exit = { x: x + dx, z: z - Dp / 2 + 0.6 };
  }
  const mo = part === 'garage' ? FX.glight : FX.light, moodLight = mo ? [mo.light[0], L.light[1] * mo.light[1]] : L.light; // (a lighting mood bought for the place)
  D.bake(g); // one mesh per material (the TV screen stays its own: it switches)
  // the cars kept here, parked in the bays (just their looks: walk up and E drives one out)
  const parked = [];
  const mine = part === 'garage' && !photo && !guest ? garage.carsAt(p.id) : []; // (a guest's copy: their own garage list isn't the owner's, so the bays stay empty)
  mine.slice(0, cars.length).forEach((c, k) => {
    if (!TYPES[c.ti]) return;
    const b = cars[k], v = makeVehicle(`show_${p.id}_${k}`, c.ti, c.color, { x: b.x, z: b.z, h: b.h });
    v.mods = c.mods; applyMods(v); v.show = true; v.y = y;
    v.mesh.position.set(b.x, y, b.z); v.mesh.rotation.y = b.h; v.mesh.traverse((o) => { o.castShadow = false; });
    scene.add(v.mesh); parked.push({ v, slot: c.i, x: b.x, z: b.z, r: Math.max(3, Math.max(v.T.len, v.T.wid) / 2 + 1.2) });
    boxes.push(makeBox(b.x, b.z, 1, 0, v.T.wid / 2, v.T.len / 2, y - 1, 2));
  });
  if (!photo) addBoxes(owner, boxes);
  const R2 = {
    kind: 'home', own: true, prop: p, part, under: true, store: { name: fullName(p), alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x, y, z: z + zc, w: 60, d: 60, cs: 1, sn: 0, exit, entry, spots, parked, bays: cars, ceil, half, focus, // (z: the room's middle)
    big: B ? [B.len, B.wid, B.hgt].join(',') : '', // (sent to a guest let in at the door: main.js answerRing)
    lx: lit.x, lz: lit.z, ly, light: moodLight,
    onLeave() { for (const c of parked) { scene.remove(c.v.mesh); freeCarMesh(c.v.mesh); } parked.length = 0; },
  };
  return R2;
}
// the biggest of some garage records' vehicles, { len, wid, hgt } (each the largest of any of them), or null
function bigOf(list) {
  let B = null;
  for (const c of list) { const T = TYPES[c.ti]; if (!T) continue; B = B || { len: 0, wid: 0, hgt: 0 }; B.len = Math.max(B.len, T.len); B.wid = Math.max(B.wid, T.wid); B.hgt = Math.max(B.hgt, T.hgt); }
  return B;
}
// a guest's garage (main.js ringAnswered, before going in): the owner's room's big ('len,wid,hgt' or '')
let guestBig = null;
export function setGuestBig(str) {
  const a = String(str || '').split(',').map(Number);
  guestBig = a.length === 3 && a.every((n) => Number.isFinite(n) && n >= 0 && n < 20) ? { len: a[0], wid: a[1], hgt: a[2] } : null;
}
// a shop picture of place p's room with option oi of category ci in it (furnthumbs.js): the room, built at the origin out
// of the scene (nothing to collide with); free it with freePhoto(R)
export const photoRoom = (p, part, ci, oi) => build(p, 0, 0, 0, part, false, { ci, oi });
export function freePhoto(R) {
  R.group.traverse((m) => { if (m.isSprite) m.material.dispose(); else if (m.geometry) { if (m.isInstancedMesh) m.dispose(); if (!m.geometry.userData.keep) m.geometry.dispose(); if (m.material?.map && !m.material.map.userData.keep) { m.material.map.dispose(); m.material.dispose(); } } });
}
// Go in: build the room (part 'home' or 'garage') under the door and stand at its entry (or, having just parked, by your
// car in the garage). Returns where to stand.
// guest: let in by the owner at their doorbell (main.js): the room the owner is in (home or garage; a guest's garage
// has empty bays, since only the owner's game knows their cars)
export function enter(p, part = hasHome(p) ? 'home' : 'garage', atCar = -1, guest = false) {
  interior.leave();
  if (guest && part !== 'garage') part = 'home';
  if (part === 'garage' && !hasGarage(p)) part = 'home';
  if (part === 'home' && !hasHome(p)) part = 'garage';
  const gy = W.groundHeight(p.x, p.z), R = build(p, p.x, gy - DEPTH, p.z, part, guest);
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
export function toggleTv(s) { const on = s.screen.material.color.getHex() !== 0x0a0a0c; s.screen.material = on ? glow(0x0a0a0c) : D.screenMat('news'); return !on; }
// Build the room you're standing in again (Customize's preview, furniture.js): the same place and part, you stay put
export function rebuild() {
  const R = interior.room;
  if (!R?.own || R.guest || !R.prop) return false;
  enter(R.prop, R.part);
  return true;
}
