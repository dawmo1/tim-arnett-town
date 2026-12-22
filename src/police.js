// Police. The host's computer runs every unit and shares them 5x a second; everyone else draws them.
// Unit kinds: 0 patrol car, 1 roadblock car, 2 officer on foot, 3 helicopter, 4 spike strip.
// Ids starting with 's' (SWAT van) or 'w' (SWAT officer) are the heavy squad at 4+ stars.
// Every unit rolls out of a station (stations()); parked cruisers (u.parked, no target) wait outside them.
import * as THREE from 'three';
import * as W from './world.js';
import { follow } from './jack.js';
import { makeVehicle, stepVehicle, collideVehicles, circles, charVehicle, POLICE, V, farCarAdd } from './vehicles.js';
import { animateWheels, freeCarMesh } from './carmodel.js';
import { makeCharacter, animateCharacter, placeCharacter, mat, disposeCharacter } from './character.js';
import { ragdoll, ragPos, release } from './ragdoll.js';
import * as fx from './fx.js';
import { clamp, angDiff } from './util.js';
import { hitByCar } from './breakables.js';
import { moveInfo, MOVE_NAMES } from './combat.js';
import { cornerSpeed } from './handling.js';

export const cops = new Map();
// ---------- tuning: everything about how hard the police are, by wanted level (index = stars, 0-5) ----------
// 2026-12-04 evening: toughened a notch after the big nerf (Dain: nobody died standing in the open at 2-3 stars)
// 2026-12-07 (Dain: "insanely weak even at 5 stars"): measured standing still in the open, 5 stars did 0.6 HP/s and
// never killed (the player took 0.45 of every hit then, 0.38 since 2026-12-11 (main.js damageMe), and with a hit only every few seconds health regen undid it).
// Now, counted from their first shot, standing in the open: 2 stars hurts (a minute or two), 3 kills in ~25 s, 4 in
// ~12 s, 5 in ~6 s. Moving (moveMul), being in a car and distance cut it a lot; cover stops a shot outright (main.js).
// (2026-12-07 before: shooters 1-4, aim 2.2-1.4 s, cdMul 1.45-1.08, acc 0.08-0.125, carAcc 0.05-0.1, heliAcc 0.06-0.07,
// dmg 5-7)
// 2026-12-14 evening (Dain: "tone down police slightly"): a touch slower to arrive and aim, ~8-10% less accurate,
// give up a second or two sooner (before: delay 10000-2600, aim 1.8-0.75, acc 0.3-0.55, carAcc 0.16-0.36, lose 9-23)
export const COPS = {
  cars: [0, 1, 2, 3, 3, 5], // patrol cars on the call (before 2026-12-04: 2, 2, 3, 4, 6)
  delay: [0, 11000, 8500, 6200, 4500, 3000], // ms from the report until the first unit rolls (was 6000 ... 1500)
  gap: [0, 12, 9.5, 7, 4.5, 3], // s between further units (was 10, 7, 4, 2.5, 1.5)
  officers: [0, 2, 2, 4, 6, 8], // most officers on foot at once, per suspect
  shooters: [0, 0, 2, 3, 4, 5], // most units firing at one suspect at once (the rest hold fire)
  aim: [0, 99, 2.0, 1.45, 1.1, 0.85], // s lined up on you before the first shot
  cdMul: [1, 1, 0.85, 0.55, 0.45, 0.4], // × the time between shots (an officer: 1.5-2.5 s × this)
  acc: [0, 0, 0.27, 0.36, 0.44, 0.5], // an officer's hit chance up close at a suspect standing still (SWAT +0.06)
  carAcc: [0, 0, 0.14, 0.21, 0.27, 0.33], // from a car
  heliAcc: [0, 0, 0, 0, 0.3, 0.4], // from the helicopter
  dmg: [0, 0, 10, 12, 15, 18], // per hit, + up to 2 (the player takes 0.38 of it, main.js damageMe; armor soaks most of that)
  carFire: [false, false, false, true, true, true], // fire from a moving car (1-2 stars: only once stopped)
  roadblock: [0, 0, 0, 0, 40, 28], // s between roadblocks (0 = none; was every 25 s from 3 stars, 15 at 5)
  swat: [0, 0, 0, 0, 1, 2], // SWAT vans
  heli: [false, false, false, false, true, true],
  // Phase 4 (review CMB-10 / CMB-IDEA-4, 2026-12-20): 5 stars went in 21 s out of sight, so the search grows with the
  // stars like GTA's: 1 star ~12 s, 5 stars 80 s (was 8, 11, 14, 17, 21). The clock only runs once you're clear of the
  // last known spot (wanted.js SEARCH_R; a third as fast inside it), any sighting starts it over, and at 1 star it waits
  // for a unit to be on the case (Phase 3).
  lose: [0, 12, 25, 40, 60, 80], // s out of sight (away from the last known spot) until they give up
  // how far the searching units spread round the last known spot (m), reached as the search runs on; each unit takes
  // its own slice of the circle, and the middle drifts the way you were heading when they lost you
  sweep: [0, 45, 80, 120, 170, 230],
  // Phase 10 chases (ACT-25, 2026-12-21). pit: the chance a cruiser alongside your rear quarter spins you out (the
  // check runs on the suspect's own game, chase.js, so a remote suspect gets it too); spikes: s between spike strips
  // laid across the road ahead of a fleeing car (0 = none; one at a time per suspect, besides a roadblock's own);
  // box: how many cruisers close round a car that's slowed right down (front, back, sides; 0 = none); spot: the
  // helicopter's searchlight at night (drawn by everyone, chase.js)
  pit: [0, 0, 0, 0.55, 0.8, 0.95],
  spikes: [0, 0, 0, 38, 26, 18],
  box: [0, 0, 0, 3, 4, 4],
  spot: [false, false, false, true, true, true],
};
// Where a new unit may come into the world: no player within NEAR m, and every player either SPAWN_FAR m off or with
// a building / hill in the way from beyond SPAWN_MIN m. A unit that's done (chase over, roadblock or wreck timed out)
// goes once every player is GONE_FAR m off or can't see it.
const SPAWN_MIN = 250, SPAWN_FAR = 400, GONE_FAR = 350;
// Safety nets (the host's whole roster; the area is around each wanted player): new units wait while these are full,
// and anything over HARD_CAP is cleared out, least important first, seen or not.
export const MAX_UNITS = 36, AREA_CAP = 16, AREA_R = 250, HARD_CAP = 48;
// ids start at a random offset: several group hosts run cops at once and hit/bump events name units by id
let scene, ctx, nextId = Math.floor(Math.random() * 1e6), spawnT = 0, syncT = 0;
const rbTimer = {}, since = {}, spikeT = {};
// when each wanted player's helicopter went down: the next one only lifts off HELI_GAP ms later
const heliDown = {}, HELI_GAP = 35000; // (was 50 s: Phase 4)
// each wanted player's search: when the police lost sight (host time) and which way they were going then
const lostAt = {};
export const HELI_HP = 300;
const OFFICER_LOOKS = [[0xe0ac69, 0x1f3a93, 0x111111, 0x111111], [0x8d5524, 0x1f3a93, 0x111111, 0x111111], [0xffdbac, 0x1f3a93, 0x111111, 0x3b2314], [0xc68642, 0x1f3a93, 0x111111, 0x111111]];

export function initPolice(s, c) { scene = s; ctx = c; }
export const posOf = (u) => (u.kind < 2 ? u.v : u);
export const isDown = (u) => (u.kind === 4 ? true : u.kind < 2 ? u.v.exploded || u.v.hp <= 0 : u.dead);

// ---------- creation ----------
// A unit's car type rides in its id ('c123' city cruiser, 'c123u' police SUV, 'c123i' interceptor, 'c123k' county
// sheriff), so every player builds the same car for it: the sheriff out in the country, a mix in town.
const COP_TYPES = { u: V.POLICE_SUV, i: V.INTERCEPTOR, k: V.SHERIFF };
function copId(pre, x, z) {
  if (pre === 's') return pre + nextId++;
  const r = Math.random(), tag = W.district(x, z) === 'rural' ? (r < 0.75 ? 'k' : 'u') : r < 0.5 ? '' : r < 0.85 ? 'u' : 'i';
  return pre + nextId++ + tag;
}
function spawnCar(id, x, z, h, kind, target, existing = null) {
  if (cops.has(id)) remove(id);
  const swat = id[0] === 's';
  const v = existing || makeVehicle(id, swat ? V.VAN : COP_TYPES[id[id.length - 1]] ?? POLICE, swat ? 0x15171b : 0xffffff, { x, z, h });
  if (swat) { v.T = { ...v.T, siren: true, hp: 320 }; v.hp = 320; v.sirenOn = true; }
  v.mode = 'cop'; v.ag = null;
  v.mesh.userData.driverHead.visible = true;
  if (!existing) scene.add(v.mesh);
  const u = { id, kind, v, target, life: kind ? 40 : 1e9, cd: 1 + Math.random(), stuckT: 0, revT: 0, seq: 0, shot: [0, 0, 0], noTarget: 0, ramCd: 0, fire: null, deployed: [], recall: false, waitT: 0, deployCd: 0 };
  cops.set(id, u);
  return u;
}
let flankN = 0;
function spawnOfficer(id, x, z, h, target, car) {
  if (cops.has(id)) remove(id);
  const swat = id[0] === 'w';
  const ch = makeCharacter(null, { role: swat ? 'swat' : 'police' });
  scene.add(ch.g);
  const u = { id, kind: 2, ch, x, z, y: W.groundHeight(x, z), h, hp: swat ? 120 : 60, target, car, cd: 0.8 + Math.random(), seq: 0, shot: [0, 0, 0], dead: false, deadAt: 0, spd: 0, idle: 0, swat, flank: [0, 1, -1][flankN++ % 3] };
  cops.set(id, u);
  return u;
}
// a spike strip laid across the road ahead of a roadblock
let spikeMat = null;
export const spikeMaterial = () => (spikeMat = spikeMat || new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.7 }));
function spawnSpike(id, x, z, h, target, w = 7) {
  if (cops.has(id)) remove(id);
  spikeMaterial();
  w = clamp(w || 7, 4, 14);
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.35), spikeMat); bar.position.y = 0.03; g.add(bar);
  const n = Math.round(w * 2.6); // (a spike every ~40 cm, two staggered rows)
  for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), spikeMat); s.position.set(-w / 2 + (i + 0.5) * (w / n), 0.1, (i % 2 - 0.5) * 0.18); g.add(s); }
  g.position.set(x, W.groundHeight(x, z) + 0.02, z); g.rotation.y = h; scene.add(g);
  // (hp carries the strip's width in the snapshot: a[3] is a plain number every unit sends, so old games just ignore it)
  const u = { id, kind: 4, mesh: g, x, z, h, w, hp: w, target, life: 45, seq: 0, shot: [0, 0, 0] };
  cops.set(id, u);
  return u;
}
// cars crossing a strip burst their tyres (returns true once per strip per car)
export function spikesHit(v) {
  for (const u of cops.values()) {
    if (u.kind !== 4) continue;
    const dx = v.x - u.x, dz = v.z - u.z;
    const along = dx * Math.cos(u.h) - dz * Math.sin(u.h), across = dx * Math.sin(u.h) + dz * Math.cos(u.h);
    if (Math.abs(along) < u.w / 2 + 0.5 && Math.abs(across) < 0.6) return true;
  }
  return false;
}
function heliMesh() {
  const g = new THREE.Group();
  const add = (c, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(0x1f3a93, 2.4, 1.9, 4.6, 0, 0, 0.3);
  add(0xffffff, 2.42, 0.5, 4.62, 0, -0.4, 0.3);
  add(0x26323f, 2.0, 1.0, 1.2, 0, 0.2, 2.4);
  add(0x1f3a93, 0.5, 0.5, 4.5, 0, 0.3, -3.8);
  add(0x1f3a93, 0.1, 1.4, 0.8, 0, 0.9, -5.9);
  add(0x333333, 0.12, 0.12, 3.6, 0.9, -1.3, 0.3); add(0x333333, 0.12, 0.12, 3.6, -0.9, -1.3, 0.3);
  add(0x333333, 0.12, 0.5, 0.12, 0.9, -1.05, 1.2); add(0x333333, 0.12, 0.5, 0.12, -0.9, -1.05, 1.2);
  const rotor = new THREE.Group(); rotor.position.set(0, 1.2, 0.3); g.add(rotor);
  for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 10), mat(0x222222)); b.rotation.y = r; rotor.add(b); }
  const lightR = new THREE.MeshBasicMaterial({ color: 0xff1744 }), lightB = new THREE.MeshBasicMaterial({ color: 0x2979ff });
  const lr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), lightR); lr.position.set(0.6, 1, 1.5); g.add(lr);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), lightB); lb.position.set(-0.6, 1, 1.5); g.add(lb);
  g.userData = { rotor, lights: [lightR, lightB] };
  return g;
}
function spawnHeli(id, x, y, z, target) {
  if (cops.has(id)) remove(id);
  const mesh = heliMesh();
  scene.add(mesh);
  const u = { id, kind: 3, mesh, x, y, z, h: 0, vy: 0, vx: 0, vz: 0, w: 0, hp: HELI_HP, target, cd: 2, seq: 0, shot: [0, 0, 0], dead: false, deadAt: 0, life: 25, exploded: false, noTarget: 0 };
  cops.set(id, u);
  return u;
}
function remove(id) {
  const u = cops.get(id);
  if (!u) return;
  if (u.kind < 2) { fx.stopFire(u.fire); scene.remove(u.v.mesh); freeCarMesh(u.v.mesh); }
  else if (u.kind === 2) { scene.remove(u.ch.g); release(u.ch); disposeCharacter(u.ch); } // (a dead officer's ragdoll and skeleton go too)
  else { // a helicopter or a spike strip: its pieces are its own (materials from mat() and the spike material are shared)
    if (u.fire) fx.stopFire(u.fire); scene.remove(u.mesh);
    u.mesh.traverse((o) => o.geometry?.dispose()); for (const m of u.mesh.userData.lights || []) m.dispose();
  }
  cops.delete(id);
}
// A patrol car that saw the crime joins the chase.
export function adoptCar(v, target) { const u = spawnCar('c' + nextId++, v.x, v.z, v.h, 0, target, v); u.aimT = 0; return u; }
// Attacked at (x, z) by player uid (rammed, shot at): parked cruisers, idle officers and cars heading home nearby
// take the call, and the radio skips the usual wait so backup rolls out of the station right away. Host only.
export function alert(x, z, uid) {
  since[uid] = ctx.now() - 10000; nextAt[uid] = 0;
  for (const u of cops.values()) {
    if (isDown(u) || u.kind > 2) continue;
    const P = posOf(u);
    if (Math.hypot(P.x - x, P.z - z) > 90) continue;
    if (u.parked) u.parked = null;
    if (!u.target) { u.target = uid; u.aimT = 0; u.idle = 0; }
  }
}
// ---------- stations & dispatch ----------
// The OSM police stations. Units roll out from them and drive the streets to the suspect.
const NAMES = { 'Davenport Police Department': 'Davenport Police HQ', 'Scott County Sheriffs Office': 'Scott County Sheriff' };
// Real stations the OSM index misses (they're tagged on buildings, not as police points), at those buildings' centres:
// East Moline PD is in City Hall (915 16th Ave), Milan PD in the Municipal Building (405 1st St E), Coal Valley's in
// the village hall, and the Rock Island County Sheriff at the county jail (1317 3rd Ave).
const EXTRA = [
  { name: 'East Moline Police Department', x: 11440, z: 887, town: 'East Moline' },
  { name: 'Rock Island County Sheriff', x: -275, z: 1601, town: 'Rock Island' },
  { name: 'Milan Police Department', x: 962, z: 8189, town: 'Milan' },
  { name: 'Coal Valley Police Department', x: 9665, z: 8884, town: 'Coal Valley' },
];
let ST = null, P = [];
export function stations() {
  if (!ST && W.places.police) {
    // added to the shared list too, so the map blips and the street-event cops (emergency.js, events/kit.js) agree
    for (const e of EXTRA) if (!W.places.police.some((p) => p.name === e.name)) W.places.police.push({ kind: 'police', ...e });
    ST = W.places.police.map((p) => { p.name = NAMES[p.name] || p.name; return { name: p.name, x: p.x, z: p.z, lot: null }; });
  }
  return ST || [];
}
// Response by stars: COPS.cars units on the call, the radio delay (COPS.delay) before the first one rolls, then
// COPS.gap seconds between units.
const nextAt = {}, adoptAt = {}, bustCd = {};
// Is suspect uid's response short of units right now? A patrol car already out on the streets nearby can take the
// call (main.js adopts it), sooner than a station could, but only one every few seconds. Host only.
export function wantsUnit(uid) {
  const p = P.find((q) => q.uid === uid), now = ctx.now();
  if (!p || !p.alive || p.stars <= 0 || since[uid] === undefined) return false;
  if (now - since[uid] < COPS.delay[p.stars] * 0.6 || now < (adoptAt[uid] || 0) || !room(p.x, p.z)) return false;
  let have = 0; for (const u of cops.values()) if (u.target === uid && u.kind === 0 && !isDown(u)) have++;
  if (have >= COPS.cars[p.stars]) return false;
  adoptAt[uid] = now + 3000;
  return true;
}
const byDist = (x, z) => stations().map((s) => [Math.hypot(s.x - x, s.z - z), s]).sort((a, b) => a[0] - b[0]);
// nobody can see (x, z): every player is over GONE_FAR m off, or over r m off with a building or hill in the way.
// (Without the far limit, open ground, the river and unloaded streets counted as "in sight" at any distance, so
// roadblocks, wrecks and cars heading home were never cleared and piled up through a long chase.)
const unseen = (x, z, r) => P.every((o) => { const d = Math.hypot(o.x - x, o.z - z); return d > Math.max(r, GONE_FAR) || (d > r && !W.lineOfSight(o.x, (o.y || 0) + 1.6, o.z, x, W.groundHeight(x, z) + 1.2, z)); });
// a spot a new unit may appear on: nobody near, and out of everyone's sight (or a speck in the distance)
const hiddenSpawn = (x, z) => P.every((o) => { const d = Math.hypot(o.x - x, o.z - z); return d > SPAWN_FAR || (d > SPAWN_MIN && !W.lineOfSight(o.x, (o.y || 0) + 1.6, o.z, x, W.groundHeight(x, z) + 1.2, z)); });
const active = (u) => u.kind !== 4 && !u.parked && !isDown(u);
// room for one more unit on the call near (x, z)?
function room(x, z) {
  let all = 0, near = 0;
  for (const u of cops.values()) { if (!active(u)) continue; all++; const q = posOf(u); if (Math.hypot(q.x - x, q.z - z) < AREA_R) near++; }
  return all < MAX_UNITS && near < AREA_CAP;
}
// three spots on the curb in front of the station, nose to tail
function lotOf(s) {
  if (s.lot) return s.lot;
  const q = W.nearestEdge(s.x, s.z, 120, (e) => e.cls !== 'motor' && !e.bridge);
  if (!q) return (s.lot = []);
  const nx = Math.cos(q.h), nz = -Math.sin(q.h), side = (s.x - q.x) * nx + (s.z - q.z) * nz > 0 ? 1 : -1, off = q.e.width / 2 + 1.4;
  return (s.lot = [-6.5, 0, 6.5].map((k) => { const c = W.pushOutCircle(q.x + nx * side * off + Math.sin(q.h) * k, q.z + nz * side * off + Math.cos(q.h) * k, 1.4); return { x: c.x, z: c.z, h: q.h }; }));
}
// the station lot spot at (x, z), if there is one
function parkedSpot(x, z) {
  for (const s of stations()) {
    if (Math.abs(s.x - x) > 200 || Math.abs(s.z - z) > 200) continue;
    const k = lotOf(s).findIndex((q) => Math.hypot(q.x - x, q.z - z) < 4);
    if (k >= 0) return { s, k };
  }
  return null;
}
// Parked cruisers appear while no player can see the lot and go away once everyone is far.
// A spot stays empty while any car stands on it: a cruiser a player took and left there (kept now that shared cars
// stay in the world) got a fresh cruiser spawned right on top of it, two of the same car in one place.
const carOnSpot = (q) => ctx.vehicles().some((v) => !v.exploded && Math.abs(v.x - q.x) < 5 && Math.abs(v.z - q.z) < 5 && Math.hypot(v.x - q.x, v.z - q.z) < 4.5);
function stockStations() {
  for (const s of stations()) {
    const near = Math.min(...P.map((o) => Math.hypot(o.x - s.x, o.z - s.z)));
    if (near > 650) { for (const u of [...cops.values()]) if (u.parked === s || (u.parked === true && Math.hypot(u.v.x - s.x, u.v.z - s.z) < 200)) remove(u.id); s.gone = null; continue; }
    if (near > 450) continue;
    lotOf(s).forEach((q, k) => {
      // (a cruiser that just took the call may still be pulling out of this spot)
      // (a cruiser a player broke into leaves its spot empty until everyone has left the area: s.gone)
      if (s.gone?.has(k) || cops.size >= MAX_UNITS || [...cops.values()].some((u) => (u.parked === s && u.slot === k) || (u.kind < 2 && Math.hypot(u.v.x - q.x, u.v.z - q.z) < 6)) || carOnSpot(q) || !unseen(q.x, q.z, 150)) return;
      const u = spawnCar(copId('c', s.x, s.z), q.x, q.z, q.h, 0, null); u.parked = s; u.slot = k;
    });
  }
}
// The next unit for suspect p (pre 'c' cruiser, 's' SWAT van): a parked cruiser at the nearest station,
// else a fresh car pulling out of that station. Response time is the drive over.
export const posts = { fn: null }; // the airport's own cars (airport/security.js): [[x, z]...] inside its fence for a call out there
const FAR_STATION = 900; // beyond this the unit is already on its way when it comes into the world (see below)
function dispatch(pre, p, cx, cz) {
  if (!room(cx, cz)) return null;
  const all = byDist(cx, cz), near = all.filter(([d]) => d < FAR_STATION);
  const laneFree = (q) => ![...cops.values()].some((o) => o.kind < 2 && Math.hypot(o.v.x - q.x, o.v.z - q.z) < 8);
  let busy = false;
  if (pre === 'c') { // (inside the airport's fence: its police are in there already, streets or no streets)
    const L = (posts.fn?.(cx, cz) || []).map(([x, z]) => [Math.hypot(x - cx, z - cz), x, z]).sort((a, b) => a[0] - b[0]).find(([, x, z]) => hiddenSpawn(x, z) && laneFree({ x, z }));
    if (L) { const c = spawnCar(pre + nextId++ + 'u', L[1], L[2], Math.atan2(cx - L[1], cz - L[2]), 0, p.uid); c.aimT = 0; return c; }
  }
  for (const [, s] of near) {
    // a parked cruiser takes the call, but only the one at the front of the line (nobody parked just ahead of it):
    // the others are boxed in nose to tail and would only shunt back and forth at the curb
    const lot = [...cops.values()].filter((o) => o.parked === s && !isDown(o));
    const u = pre === 'c' && lot.find((o) => !lot.some((b) => { if (b === o) return false; const dx = b.v.x - o.v.x, dz = b.v.z - o.v.z, al = dx * Math.sin(o.v.h) + dz * Math.cos(o.v.h); return al > 0 && al < 10 && Math.abs(dx * Math.cos(o.v.h) - dz * Math.sin(o.v.h)) < 3; }));
    if (u) { u.parked = null; u.target = p.uid; u.aimT = 0; return u; }
    const q = W.roadNear(s.x, s.z, cx, cz), hid = q && hiddenSpawn(q.x, q.z);
    busy ||= !!hid; // (a station in sight of a player sends nobody out of its door: the unit comes from further off)
    if (hid && laneFree(q)) { const c = spawnCar(copId(pre, q.x, q.z), q.x, q.z, q.h, 0, p.uid); c.aimT = 0; c.from = s.name; return c; }
  }
  if (busy) return null; // the station's driveway is busy (or you're stood in it): try again in a second
  // The nearest station is far off (or its street isn't loaded): the unit set off from there a while ago and is
  // part-way along the drive. It appears on that route 420-700 m short of the call, where no player can see it
  // (never pops in on screen or next to you), then drives the rest.
  const st = all[0] && all[0][1];
  if (st) {
    const d = all[0][0], k = Math.min(1, 1600 / Math.max(1, d)); // route from at most 1.6 km out, along the line to the station
    const path = W.route(cx + (st.x - cx) * k, cz + (st.z - cz) * k, cx, cz, { any: true });
    if (path && path.length > 1) {
      let run = 0;
      for (let i = path.length - 1; i > 0; i--) {
        const [x1, z1] = path[i], [x0, z0] = path[i - 1];
        run += Math.hypot(x1 - x0, z1 - z0);
        if (run < 420) continue;
        if (run > 900) break;
        if (Math.hypot(x0 - cx, z0 - cz) < 300 || !hiddenSpawn(x0, z0)) continue;
        const q = { x: x0, z: z0, h: Math.atan2(x1 - x0, z1 - z0) };
        if (!laneFree(q)) continue;
        const c = spawnCar(copId(pre, q.x, q.z), q.x, q.z, q.h, 0, p.uid); c.aimT = 0; c.from = st.name; return c;
      }
    }
  }
  // no route yet (roads still loading): a road 380-480 m off that nobody can see
  const q = W.roadSpot(cx, cz, 380, 480);
  if (!q || !hiddenSpawn(q.x, q.z) || !laneFree(q)) return null;
  const c = spawnCar(copId(pre, q.x, q.z), q.x, q.z, q.h, 0, p.uid); c.aimT = 0; return c;
}
// A moving suspect is harder to hit: walking about spoils their aim, a sprint more, a car at speed more again
function moveMul(p) {
  const s = p.speed || 0;
  if (p.inVeh) return 0.6 * (s > 18 ? 0.4 : s > 10 ? 0.55 : s > 3 ? 0.8 : 1);
  return s > 5 ? 0.45 : s > 1.5 ? 0.7 : 1;
}
function shoot(u, from, p, acc, dmg) {
  const hit = Math.random() < acc;
  u.seq++;
  u.shot = [p.x + (hit ? 0 : (Math.random() - 0.5) * 5), (p.y || 0) + (p.inVeh ? 1 : 1.2), p.z + (hit ? 0 : (Math.random() - 0.5) * 5)];
  ctx.copShot(from, u.shot);
  if (hit) ctx.damagePlayer(p.uid, dmg, 'the police', from); // (from: cover between you and them can stop it)
}

// officers on foot (alive) after suspect uid
const officersOn = (uid) => { let n = 0; for (const u of cops.values()) if (u.kind === 2 && !u.dead && u.target === uid) n++; return n; };
// At most COPS.shooters units fire at one suspect at a time: whoever fired in the last 4 s keeps their turn.
const shotBy = {};
function mayShoot(u, p, now) {
  const m = (shotBy[p.uid] ||= new Map());
  for (const [id, t] of m) if (now - t > 4000 || !cops.has(id)) m.delete(id);
  if (!m.has(u.id) && m.size >= COPS.shooters[p.stars]) { u.cd = 0.5; return false; }
  m.set(u.id, now);
  return true;
}
// Safety net: over HARD_CAP units (or AREA_CAP + 8 round one suspect), the least needed go first (spikes, wrecks and
// the dead, units with no suspect, roadblocks, then whoever is furthest from everyone), out of sight or not.
function trim(players) {
  const score = (u) => {
    const q = posOf(u), d = players.length ? Math.min(...players.map((o) => Math.hypot(o.x - q.x, o.z - q.z))) : 1e4;
    return (u.kind === 4 ? 4e6 : 0) + (isDown(u) ? 3e6 : 0) + (u.parked ? 2.5e6 : 0) + (!u.target ? 2e6 : 0) + (u.kind === 1 || u.stray ? 1e6 : 0) + d;
  };
  if (cops.size > HARD_CAP) {
    const list = [...cops.values()].sort((a, b) => score(b) - score(a));
    for (const u of list.slice(0, cops.size - HARD_CAP)) remove(u.id);
  }
  for (const p of players) {
    if (p.stars <= 0) continue;
    const near = [...cops.values()].filter((u) => u.kind !== 4 && Math.hypot(posOf(u).x - p.x, posOf(u).z - p.z) < AREA_R);
    if (near.length <= AREA_CAP + 8) continue;
    near.sort((a, b) => score(b) - score(a));
    for (const u of near.slice(0, near.length - AREA_CAP - 8)) remove(u.id);
  }
}

// Where to throw a spike strip for suspect p: across the road they're driving down, 140-230 m on, on a road that
// runs their way (not a cross street), off the Arsenal and off bridges. Out of their sight if it can be, else at
// least 180 m off (a speck, and the officer who threw it is long gone).
function spikeSpot(p) {
  const sp = Math.hypot(p.vx || 0, p.vz || 0) || 1, fx_ = (p.vx || 0) / sp, fz_ = (p.vz || 0) / sp, ph = Math.atan2(fx_, fz_);
  for (const ahead of [Math.min(230, 120 + sp * 4), 180, 140]) {
    const q = W.nearestEdge(p.x + fx_ * ahead, p.z + fz_ * ahead, 25, (e) => e.cls !== 'service' && e.cls !== 'track' && !e.bridge);
    if (!q || W.noGo(q.x, q.z) || Math.abs(Math.sin(angDiff(q.h, ph))) > 0.4) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 130 || ((q.x - p.x) * fx_ + (q.z - p.z) * fz_) < d * 0.85) continue; // (really ahead, not off to one side)
    if (d < 180 && !hiddenSpawn(q.x, q.z)) continue;
    return q;
  }
  return null;
}
// Boxing in (COPS.box): a suspect's car that's slowed right down gets the nearest cruisers on the call sent to the
// spots round it (in front, alongside, behind), where they stop dead. They only get out once they're in place, so
// the box holds; a car that gets going again (over 5 m/s) is let go and the chase carries on. Host, once a second.
function assignBoxes(players, now) {
  for (const p of players) {
    const n = COPS.box[p.stars] || 0;
    if (!n || !p.alive || !p.inVeh || p.search || (p.speed || 0) > 5) continue;
    const cars = [...cops.values()].filter((u) => u.kind === 0 && u.target === p.uid && !isDown(u) && !u.parked && !u.deployed.length && Math.hypot(u.v.x - p.x, u.v.z - p.z) < 90)
      .sort((a, b) => Math.hypot(a.v.x - p.x, a.v.z - p.z) - Math.hypot(b.v.x - p.x, b.v.z - p.z)).slice(0, n);
    if (cars.length < 2) continue;
    const h = Number.isFinite(p.h) ? p.h : Math.atan2(p.vx || 0, p.vz || 1), fx_ = Math.sin(h), fz_ = Math.cos(h), sx = Math.cos(h), sz = -Math.sin(h);
    const L = (p.len || 4.8) / 2 + 3.4, S = (p.wid || 1.9) / 2 + 2.1;
    // only spots a car can sit in: open ground the suspect's car can see (no wall, tree or house in between)
    const y0 = (p.y || W.groundHeight(p.x, p.z)) + 0.9;
    const slots = [[fx_ * L, fz_ * L], [sx * S, sz * S], [-sx * S, -sz * S], [-fx_ * L, -fz_ * L]].map(([dx, dz]) => ({ x: p.x + dx, z: p.z + dz, h }))
      .filter((q) => !W.noGo(q.x, q.z) && W.lineOfSight(p.x, y0, p.z, q.x, W.groundHeight(q.x, q.z, y0) + 0.9, q.z)).slice(0, Math.max(n, cars.length));
    if (slots.length < 2) continue;
    const free = cars.slice();
    for (const q of slots) {
      if (!free.length) break;
      let bi = 0, bd = Infinity;
      free.forEach((u, i) => { const d = Math.hypot(u.v.x - q.x, u.v.z - q.z); if (d < bd) { bd = d; bi = i; } });
      const u = free.splice(bi, 1)[0];
      if (!u.box || Math.hypot(u.box.x - q.x, u.box.z - q.z) > 1.5) u.boxed = 0;
      u.box = { x: q.x, z: q.z, h: q.h, until: now + 2600 };
    }
  }
}
// ---------- host simulation ----------
// players: [{uid, x, z, vx, vz, speed, stars, alive, inVeh}]
export function hostUpdate(dt, players) {
  const now = ctx.now();
  P = players;
  spawnT -= dt;
  const tick = spawnT <= 0; // once a second: the line-of-sight checks
  if (tick) {
    spawnT = 1;
    stockStations();
    for (const p of players) {
      if (!p.alive || p.stars <= 0) { delete since[p.uid]; delete nextAt[p.uid]; delete lostAt[p.uid]; continue; }
      if (!p.search) delete lostAt[p.uid];
      else if (!lostAt[p.uid] || Math.hypot(lostAt[p.uid].x - p.lkx, lostAt[p.uid].z - p.lkz) > 1) { // (a new last known spot: a new search)
        const sp = Math.hypot(p.vx || 0, p.vz || 0);
        lostAt[p.uid] = { t: now, x: p.lkx, z: p.lkz, dx: sp > 2 ? p.vx / sp : 0, dz: sp > 2 ? p.vz / sp : 0, sp: Math.min(sp, 30) };
      }
      since[p.uid] ??= now;
      // 1-3 stars: a few cruisers; 4: + roadblocks, a SWAT van and the helicopter; 5: everything, more of it (COPS)
      const want = COPS.cars[p.stars];
      let have = 0, heli = false, swat = 0;
      for (const u of cops.values()) {
        if (u.target !== p.uid) continue;
        if (u.kind === 0 && !isDown(u)) { have++; if (u.id[0] === 's') swat++; }
        if (u.kind === 3 && !u.dead) heli = true;
      }
      const cx = p.search ? p.lkx : p.x, cz = p.search ? p.lkz : p.z;
      // the radio takes a moment, then units roll out of the station one after another (more, faster, at more stars);
      // patrol cars already on the streets nearby take the call first (wantsUnit, main.js)
      const since_ = now - since[p.uid];
      if (have < want && since_ > COPS.delay[p.stars] && now >= (nextAt[p.uid] || 0) && dispatch('c', p, cx, cz)) nextAt[p.uid] = now + COPS.gap[p.stars] * 1000;
      if (COPS.heli[p.stars] && !heli && since_ > COPS.delay[p.stars] && now - (heliDown[p.uid] ?? -1e9) > HELI_GAP && room(cx, cz)) {
        // lifts off the nearest station's roof and flies over (speed-capped in heliStep), or comes in high from out of
        // sight; never from a roof in view of a player
        const st = byDist(cx, cz)[0], a = Math.random() * Math.PI * 2, home = st && st[0] < 3000 && st[0] > SPAWN_MIN && hiddenSpawn(st[1].x, st[1].z);
        const hx = home ? st[1].x : cx + Math.cos(a) * 700, hz = home ? st[1].z : cz + Math.sin(a) * 700;
        spawnHeli('h' + nextId++, hx, W.groundHeight(hx, hz) + (home ? 25 : 80), hz, p.uid);
        ctx.announce?.(p.uid, 'POLICE HELICOPTER INBOUND');
      }
      if (swat < COPS.swat[p.stars] && since_ > COPS.delay[p.stars] && dispatch('s', p, cx, cz)) ctx.announce?.(p.uid, 'SWAT INBOUND');
      if (COPS.roadblock[p.stars]) {
        rbTimer[p.uid] = (rbTimer[p.uid] ?? 8) - 1;
        // one roadblock at a time per suspect
        if (rbTimer[p.uid] <= 0 && ![...cops.values()].some((u) => u.kind === 1 && u.target === p.uid && !isDown(u)) && room(p.x, p.z)) {
          rbTimer[p.uid] = COPS.roadblock[p.stars];
          // set up out of the suspect's sight (behind buildings, round a bend), or far enough off to be a speck
          const sp = Math.hypot(p.vx, p.vz) || 1;
          let q = null;
          for (const ahead of [260, 330, 420]) {
            q = W.nearestEdge(p.x + (p.vx / sp) * ahead, p.z + (p.vz / sp) * ahead, 60, (e) => e.cls !== 'service' && !e.bridge);
            if (q && hiddenSpawn(q.x, q.z)) break;
            q = null;
          }
          if (q) {
            for (const dd of [-1, 1]) { const o = dd * q.e.width / 4; spawnCar(copId('r', q.x, q.z), q.x - Math.cos(q.h) * o, q.z + Math.sin(q.h) * o, q.h + Math.PI / 2, 1, p.uid); }
            // spikes 12 m before the block, on the side the suspect is coming from
            const tx = Math.sin(q.h), tz = Math.cos(q.h), toward = ((p.x - q.x) * tx + (p.z - q.z) * tz) > 0 ? 1 : -1;
            spawnSpike('k' + nextId++, q.x + tx * 12 * toward, q.z + tz * 12 * toward, q.h, p.uid, Math.min(12, q.e.width + 1)).rb = true;
          }
        }
      }
      // a spike strip thrown across the road ahead of a fleeing car (COPS.spikes): one at a time per suspect (a
      // roadblock's own strip doesn't count), 140-230 m ahead on a road going their way. A strip is no unit in the
      // caps (kind 4 isn't active) and goes after 45 s, so a long chase never piles them up.
      if (COPS.spikes[p.stars] && p.inVeh && !p.search && (p.speed || 0) > 12) {
        spikeT[p.uid] = (spikeT[p.uid] ?? 12) - 1;
        if (spikeT[p.uid] <= 0 && ![...cops.values()].some((u) => u.kind === 4 && u.target === p.uid && !u.rb)) {
          const q = spikeSpot(p);
          if (q) { spikeT[p.uid] = COPS.spikes[p.stars]; spawnSpike('k' + nextId++, q.x, q.z, q.h, p.uid, Math.min(12, q.e.width + 1)); }
          else spikeT[p.uid] = 3; // (no straight road ahead right now: look again in a few seconds)
        }
      } else if (spikeT[p.uid] !== undefined && spikeT[p.uid] < 6) spikeT[p.uid] = 6;
    }
  }

  const vehicles = ctx.vehicles();
  const findTarget = (u) => {
    let p = players.find((q) => q.uid === u.target && q.alive && q.stars > 0);
    if (!p) { p = players.find((q) => q.alive && q.stars > 0); if (p) u.target = p.uid; }
    if (!p || !p.search) return p;
    // suspect is hiding: sweep around the last known spot instead of homing in on them. The circle grows as the search
    // runs on (COPS.sweep at the end of it), each unit keeps to its own slice of it (so they spread out instead of
    // bunching on one corner), and the middle drifts the way the suspect was heading when they lost sight (a guess,
    // never where they really are). Cars look for a street there.
    if (!u.sweep || now > u.sweep.until || Math.hypot(u.sweep.cx - p.lkx, u.sweep.cz - p.lkz) > 1) {
      const L = lostAt[p.uid], lose = COPS.lose[p.stars] || 10, run = L ? Math.min(1, (now - L.t) / 1000 / lose) : 0;
      const R = 10 + (COPS.sweep[p.stars] || 40) * (0.25 + 0.75 * run), drift = L ? Math.min(R * 0.6, L.sp * (now - L.t) / 1000 * 0.35) : 0;
      const cx = p.lkx + (L ? L.dx * drift : 0), cz = p.lkz + (L ? L.dz * drift : 0);
      u.sec ??= (parseInt(String(u.id).replace(/\D/g, ''), 10) || 0) * 2.39996; // (golden angle: neighbours' slices sit apart)
      const a = u.sec + (Math.random() - 0.5) * 1.6, r = R * (0.35 + 0.65 * Math.random());
      let x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (u.kind < 2) { const q = W.nearestEdge(x, z, 60, (e) => e.cls !== 'service'); if (q) { x = q.x; z = q.z; } }
      u.sweep = { cx: p.lkx, cz: p.lkz, x, z, until: now + (u.kind < 2 ? 9000 : 7000) };
    }
    return { ...p, x: u.sweep.x, z: u.sweep.z, sweeping: true };
  };
  if (tick) { trim(players); assignBoxes(players, now); }
  for (const u of [...cops.values()]) {
    if (u.kind === 4) { u.life -= dt; if (u.life <= 0) remove(u.id); continue; }
    if (u.kind === 2) { officerStep(u, dt, now, findTarget(u)); continue; }
    if (u.kind === 3) { heliStep(u, dt, now, findTarget(u)); continue; }
    const v = u.v;
    if (v.exploded) { u.life = Math.min(u.life, 6) - dt; if (u.life <= 0) remove(u.id); continue; }
    if (v.hp <= 0) {
      // wrecked: engine dead. Only catches fire if you keep wrecking it. Towed away once nobody's looking.
      if (!v.burnAt && v.hp <= -v.T.hp * 0.4) v.burnAt = now;
      stepVehicle(v, { handbrake: true }, dt);
      u.wreckT = (u.wreckT || 0) + dt;
      if (!v.burnAt && tick && u.wreckT > 45 && unseen(v.x, v.z, 80)) { remove(u.id); continue; }
      if (v.burnAt && now - v.burnAt > 12000) { v.exploded = true; ctx.explode(v.x, v.y, v.z, 'a police car'); }
      continue;
    }
    if (u.kind === 1) { u.life -= dt; if (u.life <= 0 && tick && unseen(v.x, v.z, 120)) remove(u.id); continue; } // (unseen: see above)
    if (u.parked) { stepVehicle(v, { handbrake: true }, dt); continue; } // empty, waiting at the station
    let p = findTarget(u);
    u.deployCd -= dt;
    // officers are out: wait parked, call them back when the suspect drives off
    if (u.deployed.length) {
      stepVehicle(v, { handbrake: true }, dt);
      if (!p || (p.inVeh && p.speed > 4) || Math.hypot(p.x - v.x, p.z - v.z) > 70) u.recall = true;
      if (u.recall) {
        u.waitT += dt;
        u.deployed = u.deployed.filter((id) => cops.has(id) && !cops.get(id).dead);
        if (!u.deployed.length || u.waitT > 8) {
          // anyone who didn't make it back in time is left on foot (a stray): they go once nobody can see them
          for (const id of u.deployed) { const o = cops.get(id); if (o) { o.car = ''; o.stray = true; } }
          u.deployed = []; u.recall = false; u.waitT = 0; u.deployCd = 5;
          // nobody made it back (all down, or left behind): the car stands there empty, it doesn't drive itself
          if (!u.back) { u.kind = 1; u.life = 40; u.target = null; u.empty = true; }
          u.back = 0; u.startT = 1.6 + Math.random() * 1.2; u.crank = 1; // belts on, engine started: like anyone, they don't shoot off the moment they sit down
        }
      }
      continue;
    }
    if (u.startT > 0) {
      u.startT -= dt; stepVehicle(v, { handbrake: true }, dt);
      if (u.crank && u.startT < 0.9) { u.crank = 0; fx.soundCrank(ctx.dist(v.x, v.z), 0.5); }
      continue;
    }
    if (!p) {
      // chase over: lights off, drive back to the station, and only vanish once nobody can see the car
      u.target = null; u.noTarget += dt;
      if (tick && unseen(v.x, v.z, 120)) { remove(u.id); continue; }
      const st = byDist(v.x, v.z)[0];
      if (!st) { stepVehicle(v, { handbrake: true }, dt); continue; }
      p = { x: st[1].x, z: st[1].z, home: true, inVeh: true, speed: 0 };
    } else u.noTarget = 0;
    const bx = u.box && now < u.box.until && !p.home && p.inVeh ? u.box : null;
    if (!bx) u.boxed = 0;
    const dx = p.x - v.x, dz = p.z - v.z, dist = Math.hypot(dx, dz);
    // suspect on foot (or sitting in a stopped car at 2+ stars) and we're close: stop, get out, take cover, return fire
    if ((!p.inVeh || (p.stars >= 2 && (p.speed || 0) < 3 && !p.home)) && dist < 18 && Math.abs(v.speed) < 3 && u.deployCd <= 0 && (!p.sweeping || dist < 12) && officersOn(p.uid) < COPS.officers[p.stars] && (!bx || u.boxed > 1)) {
      const lx = Math.cos(v.h), lz = -Math.sin(v.h);
      const swat = u.id[0] === 's';
      for (const side of swat ? [1, -1, 1, -1] : [1, -1]) {
        if (officersOn(p.uid) >= COPS.officers[p.stars]) break;
        const back = u.deployed.length >= 2 ? -2.2 : 0;
        const o = spawnOfficer((swat ? 'w' : 'o') + nextId++, v.x + lx * side * 1.8 - Math.sin(v.h) * back, v.z + lz * side * 1.8 - Math.cos(v.h) * back, v.h, p.uid, u.id);
        u.deployed.push(o.id);
      }
      u.recall = false; u.waitT = 0; u.back = 0;
      continue;
    }
    // far away: follow the streets (GPS route); close and in sight: drive straight at them
    let gx = p.x, gz = p.z;
    u.pathT = (u.pathT || 0) - dt;
    if (u.pathT <= 0) { u.pathT = 2.5; u.path = dist > 45 ? W.route(v.x, v.z, p.x, p.z, { any: true, heading: v.h }) : null; u.pi = 0; }
    if (u.path && dist > 30) {
      while (u.pi < u.path.length - 1 && Math.hypot(u.path[u.pi][0] - v.x, u.path[u.pi][1] - v.z) < 11) u.pi++;
      gx = u.path[u.pi][0]; gz = u.path[u.pi][1];
      // the route ends at the road nearest a suspect who's off it: from there, straight at them
      if (u.pi >= u.path.length - 1 && Math.hypot(gx - v.x, gz - v.z) < 14) { gx = p.x; gz = p.z; }
    }
    // chasing a car up close: line up alongside its rear quarter, then turn in to it (PIT: the spin itself is worked
    // out on the suspect's game, chase.js, from a cruiser sitting there; at 2 stars they only tail it)
    if (p.inVeh && p.stars >= 2 && dist < 18 && p.speed > 6) {
      const sp = p.speed || 1, fx_ = (p.vx || 0) / sp, fz_ = (p.vz || 0) / sp, side = ((v.x - p.x) * fz_ - (v.z - p.z) * fx_) > 0 ? 1 : -1;
      const off = (p.wid || 1.9) / 2 + 1.1, qx = p.x - fx_ * 1.6 + fz_ * side * off, qz = p.z - fz_ * 1.6 - fx_ * side * off;
      if (COPS.pit[p.stars] > 0 && Math.hypot(v.x - qx, v.z - qz) < 2.6) { gx = p.x - fx_ * 1.9 + fz_ * side * 0.4; gz = p.z - fz_ * 1.9 - fx_ * side * 0.4; u.pitT = (u.pitT || 0) + dt; }
      else { gx = qx + fx_ * 1.5; gz = qz + fz_ * 1.5; u.pitT = 0; }
    }
    if (bx) { gx = bx.x; gz = bx.z; }
    const ad = angDiff(v.h, Math.atan2(gx - v.x, gz - v.z));
    let inp = { throttle: Math.abs(ad) > 0.7 && v.speed > 13 ? 0 : 1, brake: Math.abs(ad) > 0.9 && v.speed > 15 ? 0.6 : 0, steer: clamp(ad * 2, -1, 1), handbrake: Math.abs(ad) > 1.3 && v.speed > 12 };
    if (dist < (p.sweeping ? 6 : 10 + Math.abs(v.speed) * 0.9) && (!p.inVeh || (p.stars >= 2 && (p.speed || 0) < 3 && !p.home))) inp = { throttle: 0, brake: v.speed > 0.5 ? 1 : 0, steer: inp.steer };
    if (p.home && (v.speed > 12 || dist < 15)) inp = { throttle: 0, brake: dist < 15 ? 1 : 0.3, steer: inp.steer }; // no hurry heading home
    // brake for the turns ahead on the route: the tyres won't carry a junction turn at full speed (handling.js)
    if (u.path && dist > 30) { const want = cornerSpeed(v, u.path, u.pi); if (v.speed > want + 0.5) { inp.throttle = 0; inp.brake = Math.max(inp.brake, clamp((v.speed - want) / 4, 0.3, 1)); } }
    // a touch slower than the car allows (Dain, 2026-12-14: "they just magnet to people's cars"): 88% of the pedal, top
    // speed held to 90%, and right behind a suspect's car no more than 3 m/s quicker than it, so they close in, not glue on
    if (inp.throttle > 0) {
      const cap = Math.min(v.T.max * 0.9, p.inVeh && dist < 25 && !p.home ? (p.speed || 0) + 3 : Infinity);
      inp.throttle = Math.abs(v.speed) > cap ? 0 : inp.throttle * 0.88;
    }
    if (bx) { // boxing in: drive to the spot, slowing as it comes, and stop dead there
      const ds = Math.hypot(bx.x - v.x, bx.z - v.z);
      if (ds < 1.8) { inp = { throttle: 0, brake: 1, steer: 0, handbrake: true }; if (Math.abs(v.speed) < 1) u.boxed += dt; }
      else { const want = Math.min(14, 1.5 + ds * 0.9); inp.throttle = Math.abs(v.speed) < want ? 0.8 : 0; inp.brake = Math.abs(v.speed) > want + 1.5 ? 0.8 : 0; inp.handbrake = false; }
    }
    if (u.revT > 0) { u.revT -= dt; inp = { throttle: 0, brake: 1, steer: -inp.steer }; }
    else if (inp.throttle > 0 && Math.abs(v.speed) < 1.5) {
      u.stuckT += dt;
      if (u.stuckT > 1.5) { u.revT = 1.3; u.stuckT = 0; u.unstick = (u.unstick || 0) + 1; }
      // wedged for good and nobody's watching: send a fresh unit instead
      if (u.unstick > 4 && dist > 70) { remove(u.id); continue; }
    }
    else if (Math.abs(v.speed) > 6) u.unstick = 0;
    else u.stuckT = 0;
    const imp = stepVehicle(v, inp, dt);
    hitByCar(v); // cruisers in a chase knock over street props too
    if (imp > 10) v.hp -= (imp - 10) * 2;
    for (const o of vehicles) if (Math.abs(o.x - v.x) < 8 && Math.abs(o.z - v.z) < 8 && !o.exploded) collideVehicles(v, o, false);
    for (const o of cops.values()) if (o.kind < 2 && o.v !== v && Math.abs(o.v.x - v.x) < 8 && Math.abs(o.v.z - v.z) < 8) collideVehicles(v, o.v, false);
    u.ramCd -= dt;
    if (u.ramCd <= 0 && Math.abs(v.speed) > 6) {
      for (const q of players) {
        if (!q.alive || q.inVeh) continue;
        if (circles(v).some((c) => Math.hypot(c.x - q.x, c.z - q.z) < c.r + 0.5)) { ctx.damagePlayer(q.uid, Math.min(400, v.speed * v.speed * 0.55), 'the police'); u.ramCd = 1; }
      }
    }
    // shoot from the side window only (no shooting through the windshield)
    u.cd -= dt;
    const side = Math.abs(angDiff(v.h, Math.atan2(dx, dz)));
    // at 1 star they want you in cuffs, not dead: nobody fires
    // (1-2 stars: only from a stopped car)
    const canShoot = p.stars >= 2 && !p.sweeping && !p.home && dist < 30 && (COPS.carFire[p.stars] ? side > 0.9 || Math.abs(v.speed) < 3 : Math.abs(v.speed) < 1) && W.lineOfSight(v.x, v.y + 1.4, v.z, p.x, (p.y || 0) + 1.2, p.z);
    u.aimT = canShoot ? (u.aimT || 0) + dt : 0; // they need a moment to line up a shot
    if (u.cd <= 0 && canShoot && u.aimT > COPS.aim[p.stars] + 0.3 && mayShoot(u, p, now)) {
      u.cd = (2.1 - p.stars * 0.12) * COPS.cdMul[p.stars];
      let acc = COPS.carAcc[p.stars] * clamp(1.3 - dist / 30, 0.5, 1) * moveMul(p);
      if (Math.abs(v.speed) > 5) acc *= 0.6;
      shoot(u, { x: v.x, y: v.y + 1.5, z: v.z }, p, acc, COPS.dmg[p.stars] + Math.random() * 2);
    }
  }

  syncT -= dt;
  if (syncT <= 0) {
    const tick = 0.33 - syncT;
    syncT = 0.33; // (bandwidth, 2026-12-18: was 0.2)
    const obj = {}, nowS = performance.now() / 1000, watch = players.slice(1).filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z));
    for (const u of cops.values()) {
      const P = posOf(u), y = u.kind < 2 ? u.v.y : u.y;
      // how loose the guess may be (review NET-06): 1 within 70 m of a group player watching (not us: the host doesn't
      // download its own snapshot), up to 4 from 320 m (a metre or two there is a pixel on their screen); 1 with nobody
      let fk = 1;
      if (watch.length) { let d = Infinity; for (const q of watch) d = Math.min(d, Math.hypot(q.x - P.x, q.z - P.z)); fk = d < 70 ? 1 : d > 320 ? 4 : 1 + (d - 70) * 3 / 250; }
      const dead = u.kind < 2 ? (u.v.exploded ? 1 : 0) : u.exploded ? 2 : u.dead ? 1 : 0; // (a helicopter: 1 going down, 2 blown up)
      // Dead reckoning (bandwidth, 2026-12-19): a unit's pose goes with its velocity (a[18], a[19]) and is only sent
      // again when the others' guess (pose + velocity x age, capped at CLEAD) is off, so a cruiser on a straight road
      // or an officer jogging after you sends every second or so instead of three times a second. S: as last sent.
      const S = u.ns || (u.ns = { px: P.x, pz: P.z });
      // (velocity from the last two looks, smoothed: a car nudging about at a roadblock gave a new one every look)
      let vx = (P.x - S.px) / tick, vz = (P.z - S.pz) / tick; S.px = P.x; S.pz = P.z;
      if (!(Math.hypot(vx, vz) < 90)) vx = vz = 0;
      vx = S.ex = S.ex === undefined ? vx : S.ex * 0.4 + vx * 0.6; vz = S.ez = S.ez === undefined ? vz : S.ez * 0.4 + vz * 0.6;
      if (Math.hypot(vx, vz) < 0.6) vx = vz = 0;
      const age = Math.min(CLEAD, nowS - (S.at || 0)), moving = vx || vz;
      // each part only when it's off: the position (with its velocity) when the guess drifts 0.6 m, the speed changes
      // by 2.5 m/s, it stops or starts, or the guess is about to run out; the heading and the height on their own
      if (S.x === undefined || Math.hypot(P.x - (S.x + S.vx * age), P.z - (S.z + S.vz * age)) > 0.6 * fk || Math.abs(Math.hypot(vx, vz) - Math.hypot(S.vx, S.vz)) > 2.5 * fk ||
        !moving !== !(S.vx || S.vz) || (moving && nowS - S.at > CLEAD * 0.9)) Object.assign(S, { x: r1(P.x), z: r1(P.z), vx: r1(vx), vz: r1(vz), at: nowS });
      const h = r2(Math.atan2(Math.sin(P.h), Math.cos(P.h)));
      if (S.h === undefined || Math.abs(angDiff(S.h, h)) > Math.min(0.4, 0.12 * fk)) S.h = h;
      // The height: a helicopter's when it changes; a car's or an officer's only when its height over the ground does
      // (bandwidth, 2026-12-19: a cruiser on a hill sent a new height every snapshot, a fifth of what the police sent).
      // The others put it on their own ground plus that offset (yo in setTgt), so it goes with the position it was
      // measured at.
      if (u.kind === 3 || u.kind === 4) { if (S.y === undefined || Math.abs((y || 0) - S.y) > 0.4) S.y = r1(y || 0); }
      else {
        const yo = (y || 0) - W.groundHeight(P.x, P.z, (y || 0) + 2);
        if (S.y === undefined || !(Math.abs(yo - S.yo) <= 0.4)) { S.y = r1(y || 0); S.yo = yo; Object.assign(S, { x: r1(P.x), z: r1(P.z), vx: r1(vx), vz: r1(vz), at: nowS }); }
      }
      // (every field a plain number or string: a spike strip has no health, and its NaN once made the database
      // refuse the whole snapshot, so nobody but the host saw any police while a roadblock was out)
      obj[u.id] = [S.x, S.z, S.h, Math.round((u.kind < 2 ? u.v.hp : u.hp) || 0), u.seq || 0, r1(u.shot[0]), r1(u.shot[1]), r1(u.shot[2]), u.kind, dead, u.target || '', (u.kind < 2 ? u.v.burnAt : 0) || 0, S.y, Math.round((u.spd || 0) * 2) / 2, u.parked ? 1 : 0, u.mv ? MOVE_NAMES.indexOf(u.mv.n) + 1 : 0, u.mvSeq || 0, u.kind === 2 ? u.car || '' : 0, S.vx, S.vz];
    }
    ctx.sync(obj);
  }
}
// how long the others carry a unit on at its last velocity (s); the host's resend check assumes the same
const CLEAD = 1.6;
// the pose to steer a mirrored unit to: the last one sent, carried on at its velocity (an older host sends none)
const tgtG = { x: 0, z: 0 };
const tgtNow = (T) => { const a = Math.min(CLEAD, (performance.now() - T.at) / 1000); tgtG.x = T.x + T.vx * a; tgtG.z = T.z + T.vz * a; return tgtG; };
function setTgt(o, a) {
  const T = o.tgt, vx = +a[18] || 0, vz = +a[19] || 0;
  // (the snapshot comes again whenever anything in it changed: a position that didn't change keeps its age, since
  // the heading and height are sent on their own)
  // yo: a car's or an officer's height over the ground where the host measured it (the host only sends a new height
  // when that changes; a helicopter's is used as it is)
  const kind = a[8], yo = kind === 3 || kind === 4 ? undefined : T && T.y === a[12] ? T.yo : (+a[12] || 0) - W.groundHeight(a[0], a[1], (+a[12] || 0) + 2);
  if (T && T.x === a[0] && T.z === a[1] && T.vx === vx && T.vz === vz) { T.h = a[2]; T.y = a[12]; T.yo = yo; return; }
  o.tgt = { x: a[0], z: a[1], h: a[2], y: a[12], yo, vx, vz, at: performance.now() };
}
// where a mirrored car or officer stands: its own ground here plus its offset (or the height as sent)
const tgtY = (T, x, z, y) => (T.yo === undefined || !Number.isFinite(T.yo) ? T.y || 0 : W.groundHeight(x, z, (y || 0) + 2) + T.yo);
const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;

function officerStep(u, dt, now, p) {
  if (u.dead) { if (now - u.deadAt > 15000) remove(u.id); return; }
  if (u.stray && (u.strayT = (u.strayT || 0) + dt) > 1) { u.strayT = 0; if (!p || Math.hypot(p.x - u.x, p.z - u.z) > 25) { if (unseen(u.x, u.z, 40)) { remove(u.id); return; } } }
  const car = cops.get(u.car);
  const goCar = car && car.kind === 0 && car.recall && !isDown(car);
  let tx, tz;
  if (goCar) { tx = car.v.x; tz = car.v.z; }
  else if (p) { tx = p.x; tz = p.z; u.idle = 0; }
  else { u.idle += dt; u.spd = 0; if (u.idle > 15 && Math.random() < dt && unseen(u.x, u.z, 60)) remove(u.id); return; } // ~1 LOS check a second
  let dx = tx - u.x, dz = tz - u.z, dist = Math.hypot(dx, dz);
  const tdist = dist, tdx = dx, tdz = dz;
  if (goCar && dist < 2.4) { car.back = (car.back || 0) + 1; fx.soundDoor(false, car.v.x, car.v.z); remove(u.id); return; } // got back in
  // 1 star, suspect on foot: no shooting, walk up and cuff them. Stand still (or dawdle) next to an officer for a
  // couple of seconds and you're BUSTED; keep moving and they keep following.
  const arrest = !goCar && p && p.stars === 1 && !p.inVeh && !p.sweeping;
  if (arrest) {
    const close = p.down ? tdist < 3 : tdist < 2.2 && (p.speed || 0) < 2.5; // (knocked flat: cuffed where you lie, quicker)
    u.arrestT = close ? (u.arrestT || 0) + dt * (p.down ? 1.6 : 1) : Math.max(0, (u.arrestT || 0) - dt * 2);
    if (u.arrestT > 2 && now > (bustCd[p.uid] || 0)) { bustCd[p.uid] = now + 10000; u.arrestT = 0; ctx.arrest?.(p.uid); }
  } else u.arrestT = 0;
  // close quarters: within arm's reach an officer swings instead of shooting. At 1 star, a suspect who won't stand
  // still gets a shove to the ground (then the cuffs); from 2 stars up it's a pistol-whip
  u.mcd = (u.mcd || 0) - dt;
  if (u.mv) {
    const info = moveInfo(u.mv.n), dur = info.dur * 1.35;
    u.mv.t += dt;
    u.h += angDiff(u.h, Math.atan2(tdx, tdz)) * Math.min(1, dt * (u.mv.t < dur * info.hit * 0.6 ? 10 : 1.5));
    if (!u.mv.done && u.mv.t >= dur * info.hit) {
      u.mv.done = true;
      const fx_ = Math.sin(u.h), fz_ = Math.cos(u.h);
      if (p && !p.inVeh && tdist < info.range + 0.25 && (tdx * fx_ + tdz * fz_) / (tdist || 1) > 0.5) {
        const down = u.mv.down, k = down ? 7 : 2.5;
        ctx.copMelee?.(p.uid, down ? 5 : 9 + Math.random() * 4, fx_ * k, fz_ * k);
      }
    }
    if (u.mv.t >= dur) u.mv = null;
    u.spd = 0; u.aimT = 0;
    u.y = W.groundHeight(u.x, u.z);
    return;
  }
  if (!goCar && p && !p.inVeh && !p.down && !p.sweeping && tdist < 1.45 && u.mcd <= 0 && (!arrest || (p.speed || 0) >= 2.5)) {
    u.mcd = 1.6 + Math.random() * 1.2;
    u.mv = arrest ? { n: 'cross', t: 0, down: true } : { n: Math.random() < 0.5 ? 'cross' : 'hook', t: 0 };
    u.mvSeq = (u.mvSeq || 0) + 1;
  }
  // in a gunfight: get to cover (a car between you and the suspect) or work round their flank
  u.coverT = (u.coverT || 0) - dt;
  if (!goCar && p && !arrest && !p.sweeping && dist < 34) {
    if (u.coverT <= 0) {
      u.coverT = 3 + Math.random() * 2; u.coverAt = null;
      let best = 15;
      for (const o of [...ctx.vehicles(), ...[...cops.values()].filter((c) => c.kind < 2).map((c) => c.v)]) {
        const d = Math.hypot(o.x - u.x, o.z - u.z); if (d > best) continue;
        const ox = o.x - p.x, oz = o.z - p.z, ol = Math.hypot(ox, oz) || 1;
        if (ol < 6) continue;
        best = d; u.coverAt = { x: o.x + (ox / ol) * (o.T.wid / 2 + 0.9), z: o.z + (oz / ol) * (o.T.wid / 2 + 0.9) };
      }
      if (!u.coverAt && u.flank) { const a = Math.atan2(u.x - p.x, u.z - p.z) + u.flank * 0.9; u.coverAt = { x: p.x + Math.sin(a) * 14, z: p.z + Math.cos(a) * 14, flank: true }; }
    }
    if (u.coverAt) { tx = u.coverAt.x; tz = u.coverAt.z; }
  } else u.coverAt = null;
  const cdx = tx - u.x, cdz = tz - u.z, cdist = Math.hypot(cdx, cdz);
  let move = 0;
  if (goCar) move = 5.5;
  else if (u.coverAt) move = cdist > 0.8 ? 5.5 : 0;
  else if (arrest) move = dist > 1.2 ? (dist > 6 || (p.speed || 0) > 2.5 ? 5.8 : 2.4) : 0; // (a suspect walking off gets run down; a sprint gets away)
  else if (dist > (p.sweeping ? 3 : 11)) move = p.sweeping ? 3.5 : 5.2;
  else if (dist < 5) move = -2;
  u.inCover = !!(u.coverAt && !u.coverAt.flank && cdist < 1.2);
  if (u.coverAt) { dx = cdx; dz = cdz; dist = cdist; }
  u.h += angDiff(u.h, move > 0 && !u.inCover ? Math.atan2(dx, dz) : Math.atan2(tdx, tdz)) * Math.min(1, dt * 8);
  // (straight at the target with wall push-out: there's no navmesh for the city)
  if (goCar) { follow(u, car.v, u.id.charCodeAt(u.id.length - 1) & 1, 5.5, dt, ctx.vehicles()); u.spd = 5.5; u.y = W.groundHeight(u.x, u.z); return; } // (round the car to a door)
  if (move) {
    const nx = u.x + (dx / (dist || 1)) * move * dt, nz = u.z + (dz / (dist || 1)) * move * dt;
    const q = W.pushOutCircle(nx, nz, 0.4);
    if (W.isLand(q.x, q.z)) { u.x = q.x; u.z = q.z; }
  }
  u.spd = Math.abs(move);
  u.y = W.groundHeight(u.x, u.z);
  u.cd -= dt;
  const canShoot = !goCar && p && !arrest && !p.sweeping && tdist < 32 && W.lineOfSight(u.x, u.y + 1.4, u.z, p.x, (p.y || 0) + 1.2, p.z);
  u.aimT = canShoot ? (u.aimT || 0) + dt : 0;
  if (canShoot && u.cd <= 0 && u.aimT > COPS.aim[p.stars] && mayShoot(u, p, now)) {
    u.cd = (1.5 + Math.random() * 1) * COPS.cdMul[p.stars];
    let acc = (COPS.acc[p.stars] + (u.swat ? 0.06 : 0)) * clamp(1.25 - tdist / 36, 0.45, 1) * moveMul(p); // worse the further off
    if (u.inCover) acc *= 0.85;
    shoot(u, { x: u.x, y: u.y + 1.4, z: u.z }, p, acc, COPS.dmg[p.stars] + Math.random() * 2);
  }
}

function heliStep(u, dt, now, p) {
  if (u.dead) { heliFall(u, dt); return; }
  if (!p || p.stars < 4) {
    u.noTarget += dt; u.y += dt * 8;
    if (u.noTarget > 6) remove(u.id);
    return;
  }
  u.noTarget = 0;
  const t = now / 1000;
  const gx = p.x + Math.cos(t * 0.35) * 24, gz = p.z + Math.sin(t * 0.35) * 24, gy = Math.max(W.groundHeight(gx, gz), p.y || 0) + 28;
  const k = Math.min(1, dt * 0.8), mx = (gx - u.x) * k, mz = (gz - u.z) * k, cap = Math.min(1, (45 * dt) / (Math.hypot(mx, mz) || 1));
  u.x += mx * cap; u.z += mz * cap; u.y += (gy - u.y) * k; // 45 m/s top speed, so the flight from the station takes time
  u.vx = (mx * cap) / dt; u.vz = (mz * cap) / dt; // (carried on when it goes down)
  if (u.hp < HELI_HP * 0.4) u.h += Math.sin(now / 260) * 0.6 * dt; // smoking and fighting the controls
  u.h += angDiff(u.h, Math.atan2(p.x - u.x, p.z - u.z)) * Math.min(1, dt * 2);
  u.cd -= dt;
  const canShoot = !p.sweeping && W.lineOfSight(u.x, u.y - 1.5, u.z, p.x, (p.y || 0) + 1.2, p.z);
  u.aimT = canShoot ? (u.aimT || 0) + dt : 0;
  if (u.cd <= 0 && canShoot && u.aimT > COPS.aim[p.stars] && mayShoot(u, p, now)) {
    u.cd = 1.4 * COPS.cdMul[p.stars];
    shoot(u, { x: u.x, y: u.y - 1.2, z: u.z }, p, COPS.heliAcc[p.stars] * moveMul(p), COPS.dmg[p.stars] + Math.random() * 2);
  }
}

// ---------- everyone else: mirror the host ----------
// (if this client becomes the host later, it carries on with these units as they are: the officers' cars come along
// in a[17], so a car whose officers are out doesn't send out a second pair, and nobody is created next to anyone)
export function applyRemote(obj) {
  if (!obj || typeof obj !== 'object') obj = {};
  for (const id of [...cops.keys()]) if (!obj[id]) remove(id);
  let made = 0;
  for (const [id, a] of Object.entries(obj)) {
    if (!Array.isArray(a)) continue;
    const kind = a[8];
    let u = cops.get(id);
    if (!u) {
      if (cops.size >= HARD_CAP + 12 || made++ > 60) continue; // a runaway host (an old version): don't build hundreds
      // (a patrol car out of the host's shared traffic that just took the call: our mirror of it becomes the unit,
      // instead of a second cruiser on the same spot while the mirror drives on for a moment)
      if (kind < 2) u = spawnCar(id, a[0], a[1], a[2], kind, a[10], kind === 0 && id[0] === 'c' && !a[14] ? ctx.claimPatrol?.(a[0], a[1]) || null : null);
      else if (kind === 2) u = spawnOfficer(id, a[0], a[1], a[2], a[10], '');
      else if (kind === 4) u = spawnSpike(id, a[0], a[1], a[2], a[10], a[3] || 7);
      else u = spawnHeli(id, a[0], a[12], a[1], a[10]);
      u.seq = a[4];
    }
    u.target = a[10];
    // parked at a station: which one and which spot, so that if we take over hosting these are the station's own
    // cruisers (cleared when everyone leaves, sent out on a call, broken into); a plain true never matched a station
    if (!a[14]) u.parked = null;
    else if (!u.parked || u.parked === true) { const q = parkedSpot(a[0], a[1]); u.parked = q ? q.s : true; if (q) u.slot = q.k; }
    if (kind < 2) {
      const v = u.v;
      setTgt(v, a);
      v.hp = a[3]; v.burnAt = a[11];
      if (a[9] && !v.exploded) v.exploded = true;
    } else {
      setTgt(u, a);
      u.hp = a[3]; u.spd = a[13];
      if (kind === 2) u.car = typeof a[17] === 'string' ? a[17] : '';
      if (a[15] && a[16] !== u.mvSeq) { u.mvSeq = a[16]; u.mv = { n: MOVE_NAMES[a[15] - 1], t: 0, done: true }; } // (swings: host side; this just shows it)
      if (a[9] && !u.dead) { u.dead = true; u.deadAt = ctx.now(); if (kind === 2) fx.bloodPool(a[0], a[1], 1.4); }
      if (kind === 3 && a[9] === 2 && !u.exploded) { u.exploded = true; wreckHeli(u); }
    }
    if (a[4] !== u.seq) {
      u.seq = a[4]; u.shot = [a[5], a[6], a[7]];
      const P = kind < 2 ? u.v : u;
      ctx.copShot({ x: P.x, y: kind === 3 ? (u.y || 20) - 1.2 : (P.y || 0) + 1.45, z: P.z }, u.shot);
    }
  }
  for (const u of cops.values()) if (u.kind === 0) u.deployed = [];
  for (const u of cops.values()) if (u.kind === 2 && !u.dead && u.car) { const c = cops.get(u.car); if (c && c.kind === 0) c.deployed.push(u.id); }
}

// Returns true if this hit killed the unit. pilot: a helicopter's pilot was shot (it goes down whatever its health).
export function damageCop(id, dmg, pilot = false) {
  const u = cops.get(id);
  if (!u) return false;
  if (u.kind < 2) { const was = u.v.hp; u.v.hp = Math.max(-u.v.T.hp, u.v.hp - dmg); return was > 0 && u.v.hp <= 0; }
  if (u.kind === 3 && u.dead) { u.hp -= dmg; if (u.hp <= -HELI_HP * 0.5) u.blowUp = true; return false; } // shot up on the way down / a rocket: blows up in the air
  if (u.dead) return false;
  u.hp -= dmg;
  if (u.hp <= 0 || (u.kind === 3 && pilot)) {
    u.dead = true; u.deadAt = ctx.now();
    if (u.kind === 2) fx.bloodPool(u.x, u.z, 1.4);
    if (u.kind === 3) { u.vy = Math.min(u.vy || 0, 0); u.pilot = pilot; if (u.target) heliDown[u.target] = ctx.now(); if (u.hp <= -HELI_HP * 0.5) u.blowUp = true; }
    return true;
  }
  return false;
}
// A helicopter going down (host): the tail rotor's gone, so it spins up, drops and drifts on, and blows up where it
// lands (or in the air, when it was shot to pieces). The wreck then drops, burns on the ground and goes after a while.
function heliFall(u, dt) {
  const land = W.isLand(u.x, u.z);
  const gy = (land ? Math.max(W.groundHeight(u.x, u.z), W.roofAt(u.x, u.z)) : W.WATER_Y) + 1.35; // (cabin middle over the skids)
  if (!u.exploded) {
    u.w = Math.min(u.pilot ? 3 : 5.5, u.w + dt * (u.pilot ? 1.2 : 2.4));
    u.h += u.w * dt;
    u.vy = Math.max(-22, u.vy - (u.pilot ? 7 : 9) * dt);
    const drag = Math.exp(-0.35 * dt); u.vx *= drag; u.vz *= drag;
    u.x += u.vx * dt; u.z += u.vz * dt; u.y += u.vy * dt;
    if (u.y <= gy || u.blowUp) { u.y = Math.max(u.y, gy); u.exploded = true; ctx.explode(u.x, u.y - 1, u.z, 'a police helicopter'); wreckHeli(u); }
    return;
  }
  if (u.y > gy) { u.vy -= 20 * dt; u.y = Math.max(gy - 0.4, u.y + u.vy * dt); u.x += u.vx * dt * 0.5; u.z += u.vz * dt * 0.5; }
  u.life -= dt; if (u.life <= 0) remove(u.id);
}
// blown up (everyone runs this once): a charred shell on fire, the blades and panels thrown about
let burnt = null;
function wreckHeli(u) {
  burnt = burnt || new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 1 });
  const R = u.mesh.userData.rotor;
  u.mesh.traverse((m) => { if (m.isMesh) m.material = burnt; });
  if (R) R.visible = false;
  u.fire = fx.startFire(u.mesh);
  fx.wreckDebris(u.x, u.y, u.z, u.vx || 0, u.vz || 0);
}

export function render(dt, isHost, t, cam = null, farDist = 1e9) {
  const flash = Math.floor(t * 6) % 2;
  for (const u of cops.values()) {
    if (u.kind === 4) continue;
    if (u.kind < 2) {
      const v = u.v;
      if (!isHost && v.tgt) {
        const k = Math.min(1, dt * 8), G = v.tgt.at ? tgtNow(v.tgt) : v.tgt;
        v.x += (G.x - v.x) * k; v.z += (G.z - v.z) * k; v.h += angDiff(v.h, v.tgt.h) * k; v.y = tgtY(v.tgt, v.x, v.z, v.y);
      }
      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.y = v.h;
      v.mesh.userData.body.rotation.set(v.gp || 0, 0, v.gr || 0);
      animateWheels(v, dt);
      const isFar = cam && !u.fire && Math.hypot(v.x - cam.x, v.z - cam.z) > farDist && farCarAdd(v);
      v.mesh.visible = !isFar;
      const L = v.mesh.userData.lights;
      const on = flash && u.target; // light bar only while on a call
      if (L && !v.exploded) { L[0].color.setHex(on ? 0xff1744 : 0x550000); L[1].color.setHex(u.target && !flash ? 0x2979ff : 0x0d1b55); }
      v.mesh.userData.driverHead.visible = !v.exploded && !u.deployed?.length && !u.parked && !u.empty;
      if (v.burnAt && !v.exploded && !u.fire) u.fire = fx.startFire(v.mesh);
      if (v.hp <= 0 && !v.exploded && Math.random() < 0.3) fx.smokePuff(v.x, v.y + 1.2, v.z);
      if (v.exploded && !v.charred) { v.charred = true; fx.stopFire(u.fire); u.fire = null; charVehicle(v); v.mesh.userData.driverHead.visible = false; }
      if (v.hp > 0 && v.hp < 50) fx.damageSmoke(v);
      continue;
    }
    if (!isHost && u.tgt) {
      const k = Math.min(1, dt * 8), G = u.tgt.at ? tgtNow(u.tgt) : u.tgt;
      u.x += (G.x - u.x) * k; u.z += (G.z - u.z) * k; u.h += angDiff(u.h, u.tgt.h) * k; u.y += (tgtY(u.tgt, u.x, u.z, u.y) - u.y) * k;
    }
    if (u.kind === 2) {
      if (u.dead && !u.ragged) { u.ragged = true; const k = u.hitDir || { x: 0, z: 0 }; ragdoll(u.ch, { x: k.x * 4, y: 2, z: k.z * 4 }, { dead: true }); }
      if (u.ch.rag) { const rp = ragPos(u.ch); if (!isHost) { u.x = rp.x; u.z = rp.z; } continue; }
      placeCharacter(u.ch, u.x, u.y ?? W.groundHeight(u.x, u.z), u.z, u.h);
      if (u.mv && !isHost) { u.mv.t += dt; if (u.mv.t >= moveInfo(u.mv.n).dur * 1.35) u.mv = null; }
      if (u.mv && !u.dead) animateCharacter(u.ch, dt, { speed: 0, melee: { n: u.mv.n, k: Math.min(1, u.mv.t / (moveInfo(u.mv.n).dur * 1.35)) }, weapon: 'none' });
      else animateCharacter(u.ch, dt, { speed: u.spd || 0, aim: !u.dead && !(u.inCover && (u.aimT || 0) < 0.5), dead: u.dead, weapon: 'gun', wmodel: u.swat ? 'rifle' : 'pistol', rifle: u.swat, cover: u.inCover && (u.aimT || 0) < 0.5 });
    } else {
      if (!isHost && u.dead && !u.exploded) { u.w = Math.min(5, (u.w || 0) + dt * 2.4); u.h = (u.spinH ?? u.h) + u.w * dt; u.spinH = u.h; } // spin here, not in 5 Hz steps
      u.mesh.position.set(u.x, u.y, u.z);
      u.mesh.rotation.y = u.h;
      u.mesh.rotation.x = u.dead && !u.exploded ? 0.22 : 0;
      u.mesh.rotation.z = u.exploded ? 0.5 : u.dead ? 0.3 + Math.sin(t * 9) * 0.15 : u.hp < HELI_HP * 0.4 ? Math.sin(t * 3.7) * 0.08 : 0;
      if (!u.exploded) u.mesh.userData.rotor.rotation.y += dt * (u.dead ? 18 : 30);
      const L = u.mesh.userData.lights;
      if (!u.exploded) { L[0].color.setHex(flash ? 0xff1744 : 0x550000); L[1].color.setHex(flash ? 0x0d1b55 : 0x2979ff); }
      if (u.dead && !u.exploded && Math.random() < 0.7) fx.smokePuff(u.x - Math.sin(u.h) * 2, u.y + 0.6, u.z - Math.cos(u.h) * 2, false, 0.9); // a trail of black smoke
      else if (u.exploded ? Math.random() < 0.25 : u.hp < HELI_HP * 0.4 && Math.random() < 0.3) fx.smokePuff(u.x, u.y + 0.9, u.z, false, 0.6);
    }
  }
}

// Is anyone on the case? 2 = a unit within r of (x, z), 1 = a unit out after uid, 0 = none yet (wanted.js: the
// search clock waits for them, so low stars don't run out before a car has even turned up)
export function onCase(uid, x, z, r = 400) {
  let k = 0;
  for (const u of cops.values()) {
    if (isDown(u) || u.parked) continue;
    if (u.target === uid) k = 1;
    const P = posOf(u); if ((u.target === uid || !u.target) && Math.hypot(P.x - x, P.z - z) < r) return 2;
  }
  return k;
}
// Police eyes: cars and officers see in a cone, the helicopter sees all around.
export function viewers() {
  const out = ctx.extraViewers ? ctx.extraViewers() : [];
  for (const u of cops.values()) {
    if (isDown(u) || u.parked || u.empty) continue; // nobody in a parked car
    const P = posOf(u);
    if (u.kind === 3) out.push({ x: P.x, y: u.y - 1.5, z: P.z, h: u.h, heli: true, range: 60, fov: Math.PI * 2 });
    else out.push({ x: P.x, y: (P.y || 0) + 1.5, z: P.z, h: P.h, heli: false, range: u.kind === 2 ? 50 : 65, fov: 2.0 });
  }
  return out;
}
// A parked cruiser outside a station within r of (x, z) leaves the roster and is handed back as a plain car (a
// player is breaking into it: carjack.js). Host only: the host's roster is the one everybody sees.
export function takeParked(x, z, r) {
  for (const u of cops.values()) {
    if (!u.parked || u.kind !== 0 || isDown(u) || u.id[0] === 's' || Math.hypot(u.v.x - x, u.v.z - z) > r) continue;
    cops.delete(u.id); fx.stopFire(u.fire);
    if (u.parked !== true) (u.parked.gone ||= new Set()).add(u.slot); // no fresh cruiser on its spot while players are about
    return u.v;
  }
  return null;
}
// A squad car that pulled up (a chasing unit, kind 0 / 1, stopped) within reach of (x, z): it leaves the roster and is
// handed back as a plain car (Dain 2026-12-10: you couldn't get in the cop cars that come for you). Its officers out
// on foot stay and keep fighting, on foot. Returns { v, crewed } (crewed: someone's still at the wheel, to be dragged
// out) or null. Host only, like takeParked.
export function takeUnitCar(x, z, reach) {
  for (const u of cops.values()) {
    if (u.kind > 1 || u.parked || isDown(u)) continue;
    const v = u.v; if (Math.hypot(v.vx || 0, v.vz || 0) > 3.5) continue;
    const dx = x - v.x, dz = z - v.z, lf = dx * Math.sin(v.h) + dz * Math.cos(v.h), lr = dx * Math.cos(v.h) - dz * Math.sin(v.h);
    if (Math.hypot(Math.max(0, Math.abs(lr) - v.T.wid / 2), Math.max(0, Math.abs(lf) - v.T.len / 2)) > reach) continue;
    const crewed = !u.deployed.length && !u.empty;
    for (const id of u.deployed) { const o = cops.get(id); if (o) { o.car = ''; o.stray = true; } }
    cops.delete(u.id); fx.stopFire(u.fire);
    return { v, crewed };
  }
  return null;
}
export function clearAll() { for (const id of [...cops.keys()]) remove(id); }
