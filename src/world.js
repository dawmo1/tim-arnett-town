// The world: the Quad Cities (Davenport, Bettendorf, Rock Island, Moline and the towns round them), streamed in 200 m tiles (see src/city/). This file keeps the small API
// the rest of the game uses: ground height, land/water, walls, line of sight, places and area names.
import { D, G, tiles, loadData, roofAt, surfaceHeight, buildingKindAt, walledAt, groundHeight, terrainHeight, isLand, offMap, WATER_Y, hoodAt, nearestEdge, edgesNear, sidewalkSpot, nearestHospital, route, district, classAt, C, ensureRoads, roadsReady, townAt, noGo, setNoGo } from './city/data.js';
import { pushOutCircle, rayBuildings, rayGround, lineOfSight, boxesNear, wallNormal, solidTopAt } from './city/collide.js';
import { initStream, updateStream, preload, prefetch, setDetailRadius, setPropQuality, footprintsNear, doorNear, propsAt, builtTiles, streamStats, setStreamMotion, streamRadius, drawRiverMirror, on as onStream } from './city/stream.js';
import { M } from './city/mats.js';

export { noGo, setNoGo, sidewalkSpot, edgesNear, tiles, roofAt, surfaceHeight, buildingKindAt, walledAt, ensureRoads, roadsReady, townAt };
export { solidTopAt, wallNormal, D, G, groundHeight, terrainHeight, isLand, offMap, WATER_Y, pushOutCircle, rayBuildings, rayGround, lineOfSight, boxesNear, nearestEdge, route, district, classAt, C, preload, prefetch, footprintsNear, doorNear, propsAt, builtTiles, streamStats, setStreamMotion, streamRadius, drawRiverMirror, onStream, setDetailRadius, setPropQuality };
export const SWIM_Y = WATER_Y - 0.8; // where a swimmer's feet are
// Materials the day/night + weather system tweaks at runtime.
export const env = { glowSpots: [] };
export const places = {};

export async function initWorld(scene, quality, renderer) {
  await loadData();
  initStream(scene, quality, renderer);
  env.buildings = M.building; env.signs = M.signs; env.ground = M.terrain; env.roads = M.road; env.water = M.water; env.lampMat = M.lamp; env.poolMat = M.lpool; env.farBox = M.farBox;
  places.hospitals = D.index.hospitals; places.police = D.index.police; places.fire = D.index.fire;
  places.menu = { x: -40, z: 120 }; // looking over the riverfront downtown
  places.towns = D.index.towns;
  await ensureRoads(-1000, -900, 1000, 900); // downtown Davenport's streets: the menu view and the first stores
}
// keep the road chunks round you loaded (and the nearest hospital's, so a respawn there has its streets)
let roadT = 0;
export function updateWorld(px, pz, dt) {
  updateStream(px, pz, dt);
  if ((roadT -= dt) <= 0) {
    roadT = 2;
    ensureRoads(px - 1200, pz - 1200, px + 1200, pz + 1200);
    const h = nearestHospital(px, pz); if (h) ensureRoads(h.x - 300, h.z - 300, h.x + 300, h.z + 300);
  }
}

// The towns you can start in (main menu "Start in"), biggest first.
export const START_TOWNS = ['Davenport', 'Bettendorf', 'Rock Island', 'Moline', 'East Moline', 'Le Claire', 'Port Byron', 'Milan', 'Silvis', 'Colona', 'Coal Valley', 'Geneseo'];
export const startTowns = () => START_TOWNS.filter((n) => D.index.towns.some((t) => t.name === n));
// A sidewalk spot near the middle of a town ('Random' = any of them); loads that town's streets first.
export async function spawnIn(name = 'Random') {
  const list = startTowns(), pickName = name === 'Random' || !list.includes(name) ? list[Math.floor(Math.random() * list.length)] : name;
  const t = D.index.towns.find((tw) => tw.name === pickName);
  if (!t) return sidewalkSpot();
  // the busy middle: near the town's place node, a bit further out in the big cities
  const r = t.name === 'Davenport' ? 1500 : Math.min(500, Math.max(200, t.r * 0.35));
  await ensureRoads(t.x - r - 500, t.z - r - 500, t.x + r + 500, t.z + r + 500);
  let sp = null;
  for (let i = 0; i < 12 && (!sp || townAt(sp.x, sp.z) !== t); i++) sp = t.name === 'Davenport' ? sidewalkSpot() : sidewalkSpot({ x: t.x, z: t.z, r }); // inside the town limits
  return { ...sp, town: t.name };
}
// Where you left off (saved profile): that exact spot on foot, else (car, water, a shop inside) the nearest sidewalk.
export async function spawnNear(x, z, h = 0, exact = true) {
  await ensureRoads(x - 500, z - 500, x + 500, z + 500);
  if (exact && isLand(x, z) && !offMap(x, z)) return { x, z, h };
  return sidewalkSpot({ x, z, r: 60 });
}
// A random sidewalk spot somewhere in the loaded streets (downtown Davenport at start).
// Outside the hospital nearest to (x, z).
export function hospitalSpawn(x, z) {
  const h = nearestHospital(x, z) || { x: 0, z: -150 };
  const s = sidewalkSpot({ x: h.x, z: h.z, r: 70 });
  return { ...s, name: h.name };
}

// Respawning after another player killed you (Phase 4, review CMB-09): not at a hospital the killer (kx, kz) is within
// away m of. Of the four hospitals nearest the death, the nearest that's clear of them; if none is, the one furthest
// from them, and if even that is within reach, a sidewalk 250-400 m from it on the far side from the killer. Async: the
// streets there may not be loaded yet (their road chunks come first, at most 4 s).
export async function hospitalAway(x, z, kx, kz, away = 350) {
  const hs = (D.index.hospitals || []).map((h) => [Math.hypot(h.x - x, h.z - z), h]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((e) => e[1]);
  if (!hs.length) return hospitalSpawn(x, z);
  const far = (h) => Math.hypot(h.x - kx, h.z - kz);
  let h = hs.find((q) => far(q) > away);
  if (!h) h = hs.reduce((a, b) => (far(b) > far(a) ? b : a));
  let t = { x: h.x, z: h.z, r: 70, name: h.name };
  if (far(h) <= away) {
    const d = far(h) || 1, ux = (h.x - kx) / d, uz = (h.z - kz) / d, r = 250 + Math.random() * 150;
    for (const a of [0, 0.5, -0.5, 1, -1]) { // (round the far side: a spot on land in the map)
      const c = Math.cos(a), sn = Math.sin(a), tx = h.x + (ux * c - uz * sn) * r, tz = h.z + (uz * c + ux * sn) * r;
      if (isLand(tx, tz) && !offMap(tx, tz) && !noGo(tx, tz)) { t = { x: tx, z: tz, r: 90, name: `near ${h.name}` }; break; }
    }
  }
  await Promise.race([ensureRoads(t.x - 400, t.z - 400, t.x + 400, t.z + 400), new Promise((ok) => setTimeout(ok, 4000))]);
  return { ...sidewalkSpot({ x: t.x, z: t.z, r: t.r }), name: t.name };
}

// Can someone on foot stand at (x, z) (feet at y; none = the ground there)? On land in the map, clear of every wall box
// and not shut in a building's walls (W.walledAt: the footprint of a building with collision walls, below its roof).
export function canStand(x, z, y, r = 0.4) {
  if (!isLand(x, z) || offMap(x, z)) return false;
  const gy = y ?? groundHeight(x, z);
  return !(walledAt(x, z) > gy + 1) && !pushOutCircle(x, z, r, y ?? -Infinity).hit;
}
// Somewhere to put someone on foot at or near (x, z): the spot pushed out of the walls when that's clear, else the first
// clear one of `alt` (other spots to try, e.g. the car's other door), else the nearest clear one round it (out to 60 m).
// Getting out of a car parked flush to a wall, a sidewalk spot inside an OSM building: never inside a building's walls.
export function standSpot(x, z, alt = [], y, ok = null) { // ok(x, z): an extra test (e.g. reachable from the car)
  const good = (sx, sz) => canStand(sx, sz, y) && (!ok || ok(sx, sz));
  const p = pushOutCircle(x, z, 0.4, y ?? -Infinity);
  if (good(p.x, p.z)) return { x: p.x, z: p.z };
  for (const [ax, az] of alt) { const q = pushOutCircle(ax, az, 0.4, y ?? -Infinity); if (good(q.x, q.z)) return { x: q.x, z: q.z }; }
  for (let d = 0.75; d <= 60; d += d < 6 ? 0.75 : d < 20 ? 1.5 : 3) {
    for (let k = 0, n = Math.max(8, Math.round(d * 3)); k < n; k++) {
      const a = (k / n) * Math.PI * 2, sx = x + Math.sin(a) * d, sz = z + Math.cos(a) * d;
      if (good(sx, sz)) return { x: sx, z: sz };
    }
  }
  return ok ? standSpot(x, z, alt, y) : { x: p.x, z: p.z };
}
// [area, street] for the HUD.
export function areaAt(x, z) {
  if (!isLand(x, z)) { let best = null; for (const w of D.index.waters || []) if (x > w.box[0] && x < w.box[2] && z > w.box[1] && z < w.box[3] && (!best || w.a < best.a)) best = w; return [best ? best.name : 'Mississippi River', '']; }
  const e = nearestEdge(x, z, 16);
  return [hoodAt(x, z), e && e.e.name ? e.e.name : ''];
}

// A spot in the right-hand lane of a road minD..maxD from (x, z), facing toward it.
export function roadSpot(x, z, minD, maxD) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD);
    const q = nearestEdge(x + Math.cos(a) * d, z + Math.sin(a) * d, 50, (e) => e.cls !== 'service' && !e.bridge && e.cls !== 'motor');
    if (!q) continue;
    const dd = Math.hypot(q.x - x, q.z - z); if (dd < minD * 0.7 || dd > maxD * 1.3) continue;
    return laneFacing(q, x, z);
  }
  return null;
}
// The road next to a building (a station, a hospital), in the lane heading toward (tx, tz).
export function roadNear(px, pz, tx, tz) {
  const q = nearestEdge(px, pz, 120, (e) => e.cls !== 'motor' && !e.bridge);
  return q ? laneFacing(q, tx, tz) : null;
}
function laneFacing(q, tx, tz) {
  let h = q.h; if (Math.sin(h) * (tx - q.x) + Math.cos(h) * (tz - q.z) < 0) h += Math.PI;
  const lane = q.e.width / 4;
  return { x: q.x - Math.cos(h) * lane, z: q.z + Math.sin(h) * lane, h };
}

