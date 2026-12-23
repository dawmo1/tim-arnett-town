// Quad Cities map data: the index, the road graph (in 2 km chunks loaded on demand), ground heights and ground types.
// Everything is in local metres: x = east, z = south, origin at 3rd & Main downtown.
// Map data © OpenStreetMap contributors (ODbL). Elevation: AWS Terrain Tiles.
export const TILE = 200;
export const WATER_Y = -0.15; // river surface
export const GROUND_LIFT = 0.08; // feet stand this far above the raw terrain (roads/sidewalks sit just under)
// ground classes (tools/build-map.mjs writes them; see the tile format note there). 13 = outside the map.
export const C = { lawn: 0, water: 1, park: 2, wood: 3, parking: 4, paved: 5, industrial: 6, cemetery: 7, sand: 8, road: 9, walk: 10, building: 11, pitch: 12, offmap: 13,
  farm: 14, meadow: 15, orchard: 16, golf: 17, rail: 18, wetland: 19, creek: 20, pond: 21, residential: 22, scrub: 23, farmyard: 24, quarry: 25 };

import { houseDataNear } from './houses.js';
import { lawns } from '../regions/balmys-plants.js';
import { loadRegionsNear, onRegion, nameFor, loaded as regionsLoaded } from '../regions/index.js';
import { repaint } from './repaint.js';
import { STORY } from '../story/mode.js';
export const D = { index: null, roads: null, overview: null, coarse: null };
const base = new URL('../../data/', import.meta.url);
const getJSON = async (p) => { const r = await fetch(new URL(p, base)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
function b64(s, Type) {
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return Type === Uint8Array ? u8 : new Type(u8.buffer);
}

// ---------- startup ----------
// Loads the index, the overview and the rail lines. Road chunks and tiles come later, as they're needed.
export async function loadData() {
  const [index, overview, rail] = await Promise.all([getJSON('index.json'), getJSON('overview.json'), getJSON('rail.json')]);
  D.index = index; D.overview = overview; D.rail = rail;
  clearStrips(index.runways);
  const c = overview.coarse;
  D.coarse = { ...c, heights: c.heights ? b64(c.heights, Int16Array) : unDelta(b64(c.heightsD, Uint8Array), c.w * c.h), kind: c.kind ? b64(c.kind, Uint8Array) : unRle(b64(c.kindRle, Uint8Array), c.w * c.h) };
  // the tiles with land: listed, or (region map) everything in range but the open-water ones
  if (index.tiles) D.tileSet = new Set(index.tiles);
  else { const water = new Set(index.waterTiles); D.tileSet = new Set(); for (let tz = index.tz0; tz <= index.tz1; tz++) for (let tx = index.tx0; tx <= index.tx1; tx++) { const k = `${tx}_${tz}`; if (!water.has(k)) D.tileSet.add(k); } }
  initGraph(index.roads);
  for (const t of index.towns) t.rings = t.rings.map((r) => Float32Array.from(r));
  for (const c2 of index.counties || []) c2.rings = c2.rings.map((r) => Float32Array.from(r));
  lots.list = [...lots.extra];
}
// ---------- tile data (fetched on demand, kept in a small cache) ----------
export const tiles = new Map(); // key -> {key, tx, tz, ox, oz, h:Int16Array, c:Uint8Array, b, t, k, e}
const pending = new Map();
const early = new Map(); // key -> tile JSON promise fetched by the lot planning, handed over on the first fetchTile
export const tileKey = (tx, tz) => `${tx}_${tz}`;
export const inRange = (tx, tz) => D.index && tx >= D.index.tx0 && tx <= D.index.tx1 && tz >= D.index.tz0 && tz <= D.index.tz1;
const rawTile = (key) => { const j = early.get(key); if (j) { early.delete(key); return j; } return getJSON(`tiles/${key}.json`); };
// Landmark halls whose floor sits below the real ground: the ground under each is cut down to just under the floor (or it
// comes up through it): [x0, z0, x1, z1, floor]. The Figge, the RiverCenter (two halls), Ambrose Hall (three), the TBK's fieldhouse and front hall
const DUG = [[70, 322, 148, 358, 3.4], [401, 142.5, 430, 168, 5.1], [430, 145, 500, 199, 5.1], [-300.3, -1711.3, -278.5, -1688, 45.7], [-328.6, -1688, -266.5, -1683.5, 45.7], [9369, -7749, 9544, -7630.6, 51.75], [9388, -7630.6, 9455, -7580.8, 51.75]];
export const inDug = (x, z) => DUG.some(([x0, z0, x1, z1]) => x > x0 - 0.5 && x < x1 + 0.5 && z > z0 - 0.5 && z < z1 + 0.5); // (no grass in there)
function dig(h, ox, oz) {
  for (const [x0, z0, x1, z1, y] of DUG) { if (x1 + 8 < ox || x0 - 8 > ox + TILE || z1 + 8 < oz || z0 - 8 > oz + TILE) continue; const top = Math.round((y - 0.1) * 100);
    for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) { const x = ox + i * 8, z = oz + j * 8; if (x > x0 - 8 && x < x1 + 8 && z > z0 - 8 && z < z1 + 8 && h[j * 26 + i] > top) h[j * 26 + i] = top; } }
  return h;
}
function decodeHeights(j) {
  if (typeof j.h === 'number') return new Int16Array(676).fill(j.h);
  if (!j.hd) return b64(j.h, Int16Array);
  const u = b64(j.hd, Uint8Array), out = new Int16Array(676), i16 = (p) => ((u[p] | (u[p + 1] << 8)) << 16) >> 16;
  let q = i16(0), p = 2; out[0] = q * 2;
  for (let k = 1; k < 676; k++) { const d = u[p++]; if (d === 128) { q = i16(p); p += 2; } else q += (d << 24) >> 24; out[k] = q * 2; }
  return out;
}
// coarse heights: int8 deltas in 0.5 m (-128 = int16 follows) -> decimetres
function unDelta(u, n) { const out = new Int16Array(n); let q = 0; for (let p = 0, k = 0; k < n; k++) { const d = u[p++]; if (d === 128) { q = ((u[p] | (u[p + 1] << 8)) << 16) >> 16; p += 2; } else q += (d << 24) >> 24; out[k] = q * 5; } return out; }
function unRle(u, n) { const out = new Uint8Array(n); for (let p = 0, k = 0; p < u.length; p += 2) { out.fill(u[p], k, k + u[p + 1]); k += u[p + 1]; } return out; }
const decodeClasses = (j) => (j.cr ? unRle(b64(j.cr, Uint8Array), 2500) : b64(j.c, Uint8Array));
// A tile needs its road chunk (it lists edge ids) and the walk-in store lots near it planned (they knock OSM buildings out).
export function fetchTile(tx, tz) {
  const key = tileKey(tx, tz);
  if (tiles.has(key)) return Promise.resolve(tiles.get(key));
  if (pending.has(key)) return pending.get(key);
  const ox = tx * TILE, oz = tz * TILE;
  const p = Promise.all([rawTile(key), lotsReady(ox + TILE / 2, oz + TILE / 2), loadRegionsNear(ox + TILE / 2, oz + TILE / 2), houseDataNear(ox + TILE / 2, oz + TILE / 2)]).then(([j]) => {
    const t = { key, tx, tz, ox, oz, h: dig(decodeHeights(j), ox, oz), c: lawns(decodeClasses(j), ox, oz), b: regionNames(clearLots(j.b, ox, oz), ox, oz), t: clearTrees(j.t, ox, oz), k: j.k, e: j.e.filter((id) => G.edges[id]), p: j.p || {}, l: j.l || {}, a: j.a || {}, used: performance.now() };
    if (regionsLoaded.length) repaint(t, TILE, (x, z) => { const q = nearestEdge(x, z, 14, (e) => !(e.flags & 1)); return q ? q.d - (q.e.width || 6) / 2 : 99; });
    tiles.set(key, t); pending.delete(key);
    return t;
  }).catch((e) => { pending.delete(key); throw e; });
  pending.set(key, p);
  return p;
}
export const isFetching = (key) => pending.has(key);
// Lots kept clear for the walk-in stores: economy.js sets `plan`. Planning is lazy, one road chunk at a time:
// plan(tileB, area) (tileB(tx, tz) -> that tile's raw building records, area = {x0, z0, x1, z1} of the chunk) returns
// [{x, z, fx, fz, hw, hd}] rectangles (centre, unit vector into the lot, half width, half depth) for the stores it places there.
// Every chunk within reach of a tile is planned before that tile is built (fetchTile -> lotsReady).
// A building touching a lot (lotHits) is dropped from its tile's data, so its mesh, walls, roof and footprint all go.
// landmarks.js pushes the Blender landmarks' footprints into `extra` (same shape) at import time.
export const lots = { plan: null, list: null, extra: [] };
const planned = new Map(); // road chunk key -> promise
const tileB = (tx, tz) => { const k = tileKey(tx, tz); if (!D.tileSet.has(k)) return Promise.resolve([]); if (!early.has(k) && !tiles.has(k)) early.set(k, getJSON(`tiles/${k}.json`)); return tiles.has(k) ? Promise.resolve(tiles.get(k).b) : early.get(k).then((j) => j.b, () => []); };
function planChunk(cx, cz) {
  const key = cx + '_' + cz;
  if (!planned.has(key)) {
    const S = G.chunk, area = { x0: cx * S, z0: cz * S, x1: (cx + 1) * S, z1: (cz + 1) * S };
    planned.set(key, ensureRoads(area.x0 - 300, area.z0 - 300, area.x1 + 300, area.z1 + 300)
      .then(() => (lots.plan ? lots.plan(tileB, area) : []))
      .then((list) => { lots.list.push(...list); }, (e) => console.warn('store plan', key, e)));
  }
  return planned.get(key);
}
// stores sit up to ~200 m from the point they were planned from
function lotsReady(x, z) {
  const S = G.chunk, out = [ensureRoads(x - 150, z - 150, x + 150, z + 150)];
  for (let cx = Math.floor((x - 330) / S); cx <= Math.floor((x + 330) / S); cx++) for (let cz = Math.floor((z - 330) / S); cz <= Math.floor((z + 330) / S); cz++) out.push(planChunk(cx, cz));
  return Promise.all(out);
}
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
// shortcut: tests corners + edge midpoints of the building and corners + centre of the lot, so a thin wall crossing a lot without touching any of them survives
export function lotHits(L, rel, ox, oz) {
  const inL = (x, z) => { const dx = x - L.x, dz = z - L.z; return Math.abs(dx * L.fz - dz * L.fx) < L.hw && Math.abs(dx * L.fx + dz * L.fz) < L.hd; };
  for (let i = 0; i < rel.length; i += 2) { const j = (i + 2) % rel.length; if (inL(rel[i] + ox, rel[i + 1] + oz) || inL((rel[i] + rel[j]) / 2 + ox, (rel[i + 1] + rel[j + 1]) / 2 + oz)) return true; }
  return [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, f]) => inPoly(L.x + L.fz * a * L.hw + L.fx * f * L.hd - ox, L.z - L.fx * a * L.hw + L.fz * f * L.hd - oz, rel));
}
// the tiles clearLots checks a lot against (their centre within TILE / 2 + 30 m of the lot's centre)
export const lotNear = (L, ox, oz) => Math.abs(L.x - ox - TILE / 2) < TILE / 2 + 30 && Math.abs(L.z - oz - TILE / 2) < TILE / 2 + 30;
// src/regions name overrides: by OSM id (extra.id) or position; the new name shows on the shop / pylon / big-box signs
// Buildings the height data puts inside a hill (their lowest corner is over a drop): id -> [floor height, how far down the walls go]
const RAISE = { 861090427: [16.8, 17.5] }; // the Quarry House, Le Claire
// ... and ones cut back where they run across a landmark's way in: id -> its new outline
const TRIM = { 553140634: [103.9, 72.4, 122.7, 72.5, 122.6, 118.4, 103.8, 118.4],
  341891936: [85.2, 47.2, 93.1, 47.4, 92.9, 54.3, 118.5, 54.8, 118.1, 78.4, 98.1, 78, 98.3, 65.7, 84.9, 65.5] }; // LeClaire Hall (it stood right against Ambrose Hall's tower door); the Mississippi Lofts' front wing (the Adler Theatre's doors were behind it)
function regionNames(b, ox, oz) {
  for (const rec of b) { const r = TRIM[rec[7]?.id]; if (r) rec[0] = r; }
  for (const rec of b) { const r = RAISE[rec[7]?.id]; if (r) { rec[1] = r[0]; rec[7] = { ...rec[7], deep: r[1] }; } }
  if (!regionsLoaded.length) return b;
  for (const rec of b) {
    const r = rec[0]; let cx = 0, cz = 0; for (let i = 0; i < r.length; i += 2) { cx += r[i]; cz += r[i + 1]; }
    const n = nameFor(rec[7]?.id, cx / (r.length / 2) + ox, cz / (r.length / 2) + oz); if (n) rec[5] = n;
  }
  return b;
}
// a region model's `clear` boxes knock the OSM buildings under it out of the tiles, like the landmarks' (lots.extra)
onRegion((r) => { for (const L of r.models) for (const [x, z, hw, hd] of L.clear) { const lot = { x, z, fx: 0, fz: 1, hw, hd }; lots.extra.push(lot); if (lots.list) lots.list.push(lot); } });
// Runways are kept clear, ends included: the building outlines (read off aerial photos) had bright concrete down as sheds,
// up to 11 m tall across Davenport's 3/21 and on both farm strips, and trees stood in the approaches
const GHOSTS = [[-1200, -10200, 95, 110], [-1014, -9984, 18, 18], [-584, -9270, 24, 48], [-681, -10192, 34, 44]]; // Davenport's taxiways: [cx, cz, half x, half z]
const OWN = [[-555, -9915, 24, 16], [-512, -9908, 20, 12], ...[-505, -385, -255].flatMap((x) => [-10092, -10057, -10024, -9990].map((z) => [x, z, 52, 9]))]; // (the freight hangar and the rows of T-hangars there: src/airport/dvn.js builds its own, online)
function clearStrips(runways) {
  let strips = 0; const add = (L) => { strips++; lots.extra.push(L); if (lots.list) lots.list.push(L); };
  for (const r of runways || []) {
    const L = Math.hypot(r.x2 - r.x1, r.z2 - r.z1), fx = (r.x2 - r.x1) / L, fz = (r.z2 - r.z1) / L, soft = /turf|grass|dirt/i.test(r.surface || ''), over = soft ? 160 : 90, n = Math.ceil((L + over * 2) / 100), st = (L + over * 2) / n;
    for (let i = 0; i < n; i++) { const s = -over + st * (i + 0.5); add({ x: r.x1 + fx * s, z: r.z1 + fz * s, fx, fz, hw: r.width / 2 + (soft ? 13 : 8), hd: st / 2 + 0.1 }); }
  }
  for (const [x, z, hw, hd] of GHOSTS) add({ x, z, fx: 0, fz: 1, hw, hd });
  { const b = D.overview.b, out = [], L = lots.extra.slice(-strips); for (let i = 0; i < b.length; i += 6) if (!L.some((q) => { const dx = b[i] - q.x, dz = b[i + 1] - q.z; return Math.abs(dx * q.fz - dz * q.fx) < q.hw + 12 && Math.abs(dx * q.fx + dz * q.fz) < q.hd + 12; })) for (let k = 0; k < 6; k++) out.push(b[i + k]); D.overview.b = out; } // (and their boxes in the far city)
  if (!STORY) for (const [x, z, hw, hd] of OWN) add({ x, z, fx: 0, fz: 1, hw, hd });
}
// a region model that carries a bridge's girders and its real piers (src/regions/colona.js) lists `nopiers` boxes
// ([cx, cz, half x, half z]): tile.js bridgeSlab leaves its standard piers out there (regions load before their tiles)
const NOPIERS = [];
onRegion((r) => { for (const L of r.models) for (const b of L.nopiers || []) NOPIERS.push(b); });
export const noPierAt = (x, z) => NOPIERS.some(([cx, cz, hx, hz]) => Math.abs(x - cx) < hx && Math.abs(z - cz) < hz);
// and the trees standing where a landmark or region model clears the ground (they'd grow through its rooms)
function clearTrees(tr, ox, oz) {
  if (!tr || !tr.length) return tr || [];
  const near = lots.extra.filter((L) => lotNear(L, ox, oz));
  if (!near.length) return tr;
  const out = [];
  for (let i = 0; i < tr.length; i += 4) {
    const x = tr[i] + ox, z = tr[i + 1] + oz;
    if (!near.some((L) => Math.abs((x - L.x) * L.fz - (z - L.z) * L.fx) < L.hw && Math.abs((x - L.x) * L.fx + (z - L.z) * L.fz) < L.hd)) out.push(tr[i], tr[i + 1], tr[i + 2], tr[i + 3]);
  }
  return out;
}
function clearLots(b, ox, oz) {
  const near = (lots.list || lots.extra).filter((L) => lotNear(L, ox, oz));
  if (!near.length) return b;
  return b.filter((rec) => !near.some((L) => lotHits(L, rec[0], ox, oz)));
}

// ---------- heights ----------
function coarseHeight(x, z) {
  const c = D.coarse;
  const fx = (x - c.x0) / c.step, fz = (z - c.z0) / c.step;
  const i = Math.max(0, Math.min(c.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(c.h - 2, Math.floor(fz)));
  const ax = Math.max(0, Math.min(1, fx - i)), az = Math.max(0, Math.min(1, fz - j));
  const H = c.heights, w = c.w;
  return ((H[j * w + i] * (1 - ax) + H[j * w + i + 1] * ax) * (1 - az) + (H[(j + 1) * w + i] * (1 - ax) + H[(j + 1) * w + i + 1] * ax) * az) / 10;
}
// Raw terrain height (no bridges). Uses the detailed 8 m grid when that tile's data is here.
export function terrainHeight(x, z) {
  const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
  const t = tiles.get(tileKey(tx, tz));
  if (!t) return D.coarse ? coarseHeight(x, z) : 0;
  const fx = (x - t.ox) / 8, fz = (z - t.oz) / 8;
  const i = Math.min(24, Math.floor(fx)), j = Math.min(24, Math.floor(fz)), ax = fx - i, az = fz - j, H = t.h;
  return ((H[j * 26 + i] * (1 - ax) + H[j * 26 + i + 1] * ax) * (1 - az) + (H[j * 26 + 26 + i] * (1 - ax) + H[j * 26 + 27 + i] * ax) * az) / 100;
}
export function classAt(x, z) {
  const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
  const t = tiles.get(tileKey(tx, tz));
  if (t) return t.c[Math.min(49, Math.floor((z - t.oz) / 4)) * 50 + Math.min(49, Math.floor((x - t.ox) / 4))];
  const c = D.coarse; if (!c) return C.lawn;
  const i = Math.round((x - c.x0) / c.step), j = Math.round((z - c.z0) / c.step);
  if (i < 0 || j < 0 || i >= c.w || j >= c.h) return C.water;
  const k = c.kind[j * c.w + i];
  return k === 1 ? C.water : k === 2 ? C.offmap : C.lawn;
}
// Bridge deck under (x, z), or null: the nearest one there, or with y (the height of your feet, a car's floor) the
// nearest one you're on or above. A deck whose slab (DECK_T deep, as tile.js draws it) clears you by HEADROOM is a roof:
// you're on the road or the water under it. One lower than that is a wall (the slab's edge, an abutment).
const DECK_T = { motor: 1.8, trunk: 1.6, primary: 1.3, secondary: 1.1 }, HEADROOM = 2.2;
// (groundHeight asks this for every person and car each frame: the bridges come from a 128 m grid and the nearest point
// is worked out in plain numbers, with no objects made; it was the biggest source of garbage near the river)
const BCELL = 128, bgrid = new Map();
const bkey = (i, j) => (i + 32768) * 65536 + (j + 32768);
function gridBridge(e) {
  for (let j = Math.floor(e.minz / BCELL); j <= Math.floor(e.maxz / BCELL); j++) for (let i = Math.floor(e.minx / BCELL); i <= Math.floor(e.maxx / BCELL); i++) {
    const k = bkey(i, j), a = bgrid.get(k); if (a) a.push(e); else bgrid.set(k, [e]);
  }
}
// Walkways placed by landmarks.js (the Arnett Belle's gangway): a straight ramp from A (ax, az, ay) to B (bx, bz, by),
// hw wide each side of its line, that counts as a bridge deck: land, and the ground you stand on.
const walkways = new Map();
export function setWalkway(id, w) { if (w) walkways.set(id, { ...w, len2: (w.bx - w.ax) ** 2 + (w.bz - w.az) ** 2 || 1 }); else walkways.delete(id); }
function walkwayAt(x, z, y) {
  let best = null;
  for (const w of walkways.values()) {
    const dx = w.bx - w.ax, dz = w.bz - w.az, t = ((x - w.ax) * dx + (z - w.az) * dz) / w.len2;
    if (t < 0 || t > 1) continue;
    const qx = x - w.ax - dx * t, qz = z - w.az - dz * t;
    if (qx * qx + qz * qz > w.hw * w.hw) continue;
    const qy = w.ay + (w.by - w.ay) * t;
    if (qy <= y + 0.4 + HEADROOM && (best === null || qy > best)) best = qy; // (a swimmer well under it isn't on it)
  }
  return best;
}
export function bridgeDeck(x, z, y = Infinity) {
  const ww = walkways.size ? walkwayAt(x, z, y) : null;
  const list = bgrid.get(bkey(Math.floor(x / BCELL), Math.floor(z / BCELL)));
  if (!list) return ww;
  let best = ww, bd = Infinity;
  for (let k = 0; k < list.length; k++) {
    const e = list[k];
    if (x < e.minx || x > e.maxx || z < e.minz || z > e.maxz) continue;
    // nearest point on the deck's centre line (as closestOnEdge)
    const pts = e.pts, cum = e.cum, n = cum.length;
    let d = Infinity, bi = -1, bt = 0;
    for (let i = 1; i < n; i++) {
      const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], dx = pts[i * 2] - ax, dz = pts[i * 2 + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), qx = x - ax - dx * t, qz = z - az - dz * t, dd = Math.sqrt(qx * qx + qz * qz);
      if (dd < d) { d = dd; bi = i; bt = t; }
    }
    if (bi < 0 || !(d < bd)) continue;
    const ax = pts[bi * 2 - 2], az = pts[bi * 2 - 1], s = cum[bi - 1] + bt * (cum[bi] - cum[bi - 1]);
    // how far out the deck goes on this side: to the back of the sidewalk once tile.js has drawn it (e.deckL / deckR)
    let lim = e.width / 2 + 0.6;
    if (e.deckR !== undefined) { const sdx = pts[bi * 2] - ax, sdz = pts[bi * 2 + 1] - az; lim = (x - ax - sdx * bt) * -sdz + (z - az - sdz * bt) * sdx >= 0 ? e.deckR : e.deckL; }
    if (!(d < lim)) continue;
    const qy = edgeY(e, s, ax + (pts[bi * 2] - ax) * bt, az + (pts[bi * 2 + 1] - az) * bt);
    if (!(qy <= y + (DECK_T[e.cls] || 0.9) + HEADROOM)) continue;
    if (pastDeckEnd(e, s, x, z)) continue;
    bd = d; best = qy;
  }
  return best;
}
// Past the end of a deck where it meets a normal road (the nearest point is the end node, and you're beyond it along the
// road): that's the road on its ground, as tile.js draws it. Counting the deck there made a flat lip at the end
// node's height over the approach, an invisible step that launched fast cars (I-80 onto the Colona rail bridge).
// Where another deck carries on from the end node it's kept, so a bend between two bridge edges has no gap.
function pastDeckEnd(e, s, x, z) {
  const atA = s < 0.01, atB = s > e.len - 0.01; if (!atA && !atB) return false;
  const { pts } = e, i = atA ? 0 : pts.length / 2 - 2, ax = pts[i * 2], az = pts[i * 2 + 1], dx = pts[i * 2 + 2] - ax, dz = pts[i * 2 + 3] - az, l = Math.hypot(dx, dz) || 1;
  const along = atA ? -((x - ax) * dx + (z - az) * dz) / l : ((x - ax - dx) * dx + (z - az - dz) * dz) / l; // metres beyond the end
  if (along < 0.3) return false;
  for (const id of G.adj[atA ? e.a : e.b] || []) { const o = G.edges[id]; if (o && o !== e && o.bridge && !(o.flags & 1)) return false; }
  return true;
}
// Height of a railway track at (x, z): on a rail bridge or its raised approach (rail.json bridges, from
// tools/bridge-profile.mjs solveRail: [{pts, prof}]) within 2.5 m of its line, else the ground.
export function railY(x, z) {
  for (const b of D.rail?.bridges || []) {
    if (!b.box) { let a = Infinity, c = -Infinity, d = Infinity, f = -Infinity; for (let i = 0; i < b.pts.length; i += 2) { a = Math.min(a, b.pts[i]); c = Math.max(c, b.pts[i]); d = Math.min(d, b.pts[i + 1]); f = Math.max(f, b.pts[i + 1]); } b.box = [a - 3, c + 3, d - 3, f + 3]; }
    if (x < b.box[0] || x > b.box[1] || z < b.box[2] || z > b.box[3]) continue;
    const P = b.pts;
    for (let i = 2; i < P.length; i += 2) {
      const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(ax + dx * u - x, az + dz * u - z) < 2.5) return Math.max(terrainHeight(x, z), b.prof[i / 2 - 1] + (b.prof[i / 2] - b.prof[i / 2 - 1]) * u);
    }
  }
  return terrainHeight(x, z);
}
// Where you stand: terrain or a bridge deck, a little above the raw ground. y: see bridgeDeck (none = the top deck).
export function groundHeight(x, z, y = Infinity) {
  const t = terrainHeight(x, z), b = bridgeDeck(x, z, y);
  return (b !== null && b > t ? b : t) + GROUND_LIFT;
}
// Footprints by tile (bb: bounds, rel, roof top, kind, walled), and each tile's outer bounds (ext): a building stored in
// one tile can reach over its edge into the next (the bake files it by where it starts), so a point is tested against
// its own tile and any neighbour whose buildings reach it.
function footprints(t) {
  if (!t.bb) {
    t.bb = t.b.map((rec) => {
      const [rel, y, h, , , , kind] = rec; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, edge = 0;
      for (let i = 0; i < rel.length; i += 2) {
        a = Math.min(a, rel[i]); b = Math.max(b, rel[i]); c = Math.min(c, rel[i + 1]); d = Math.max(d, rel[i + 1]);
        const j = (i + 2) % rel.length; edge = Math.max(edge, Math.hypot(rel[j] - rel[i], rel[j + 1] - rel[i + 1]));
      }
      return [a + t.ox, b + t.ox, c + t.oz, d + t.oz, rel, y + h, kind || 0, !(kind === 1 || rec.arch?.canopy) && edge >= 0.5]; // (walled: stream.js tileBoxes)
    });
    t.ext = t.bb.reduce((e, f) => [Math.min(e[0], f[0]), Math.max(e[1], f[1]), Math.min(e[2], f[2]), Math.max(e[3], f[3])], [Infinity, -Infinity, Infinity, -Infinity]);
  }
  return t.bb;
}
// the footprints containing (x, z): fn(record) for each; fn returning true stops
const NB = [0, -1, 1];
function eachFootAt(x, z, fn) {
  const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
  for (let k = 0; k < 9; k++) {
    const t = tiles.get(tileKey(tx + NB[k % 3], tz + NB[(k / 3) | 0])); // (its own tile first)
    if (!t) continue;
    footprints(t);
    if (k && (x < t.ext[0] || x > t.ext[1] || z < t.ext[2] || z > t.ext[3])) continue;
    for (const f of t.bb) {
      if (x < f[0] || x > f[1] || z < f[2] || z > f[3]) continue;
      const rel = f[4], lx = x - t.ox, lz = z - t.oz; let inside = false;
      for (let i = 0, j = rel.length - 2; i < rel.length; j = i, i += 2) if ((rel[i + 1] > lz) !== (rel[j + 1] > lz) && lx < ((rel[j] - rel[i]) * (lz - rel[i + 1])) / (rel[j + 1] - rel[i + 1]) + rel[i]) inside = !inside;
      if (inside && fn(f)) return;
    }
  }
}
// Top of the building roof at (x, z), or -Infinity (for standing on roofs and landing helicopters).
export function roofAt(x, z) {
  let top = -Infinity;
  eachFootAt(x, z, (f) => { if (f[5] > top) top = f[5]; });
  return top;
}
// The kind of building (see the bake: 1 = parking ramp) whose footprint contains (x, z), or -1 (the tallest's).
export function buildingKindAt(x, z) {
  let top = -Infinity, kind = -1;
  eachFootAt(x, z, (f) => { if (f[5] > top) { top = f[5]; kind = f[6]; } });
  return kind;
}
// The roof top of a walled building (one stream.js gives collision walls: not a parking ramp or an open canopy) whose
// footprint contains (x, z), or -Infinity. Standing in there below the roof is inside its walls: shut in (unstick.js).
export function walledAt(x, z) {
  let top = -Infinity;
  eachFootAt(x, z, (f) => { if (f[7] && f[5] > top) top = f[5]; });
  return top;
}
// What's under your feet when you're at height y: a roof you're standing on, else the ground.
export function surfaceHeight(x, z, y) {
  const g = groundHeight(x, z, y), r = roofAt(x, z);
  return r > g && r <= y + 0.7 && buildingKindAt(x, z) !== 1 ? r + 0.05 : g;
}
// y (optional): a boat or swimmer down on the water passes under a bridge deck instead of running into it
export function isLand(x, z, y = Infinity) {
  if (terrainHeight(x, z) > WATER_Y + 0.05) return true;
  return bridgeDeck(x, z, y) !== null;
}
// Land you can't go on (across the river, Arsenal Island): treated as a cliff.
export const offMap = (x, z) => classAt(x, z) === C.offmap || !D.index || x < D.index.tx0 * TILE + 20 || x > (D.index.tx1 + 1) * TILE - 20 || z < D.index.tz0 * TILE + 20 || z > (D.index.tz1 + 1) * TILE - 20;

// ---------- districts + neighbourhoods ----------
const inRings = (x, z, rings) => { let c = false; for (const p of rings) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const townCache = new Map();
// The town whose limits contain (x, z) (index.towns, biggest first), or null out in the country. Cached per 100 m.
export function townAt(x, z) {
  if (!D.index) return null;
  const k = Math.floor(x / 100) * 100000 + Math.floor(z / 100);
  let t = townCache.get(k);
  if (t === undefined) {
    const cx = Math.floor(x / 100) * 100 + 50, cz = Math.floor(z / 100) * 100 + 50;
    t = D.index.towns.find((tw) => (tw.rings.length ? inRings(cx, cz, tw.rings) : Math.hypot(tw.x - cx, tw.z - cz) < tw.r)) || null;
    townCache.set(k, t);
  }
  return t;
}
// Davenport keeps its hand-drawn districts; other towns are 'town', the countryside 'rural' (same as tools/build-map.mjs).
export function district(x, z) {
  const t = townAt(x, z);
  if (t && t.name === 'Davenport') {
    if (x > 1500 && x < 3000 && z > -1000 && z < 300) return 'village';
    if (x > -1200 && x < 900 && z > -520 && z < 300) return 'downtown';
    if (z > -150 && Math.abs(x) < 4000) return 'riverfront';
    if (z < -3200) return 'north';
    if (x < -1200) return 'west';
    return 'hilltop';
  }
  return t ? 'town' : 'rural';
}
const M_LAT = 110574, M_LON = 111320 * Math.cos((41.5236 * Math.PI) / 180);
const ll = (lat, lon) => [(lon + 90.5776) * M_LON, -(lat - 41.5236) * M_LAT];
const HOODS = [
  ['Downtown', 41.5225, -90.5755, 700], ['Riverfront', 41.5185, -90.5745, 500], ['East Village', 41.5315, -90.5461, 700],
  ['Eagle Point', 41.5212, -90.5538, 500], ['East Circle', 41.5191, -90.5406, 400], ['Hilltop', 41.5305, -90.5760, 650],
  ['Vander Veer', 41.5395, -90.5715, 600], ['Central Davenport', 41.5470, -90.5720, 800], ['Gold Coast', 41.5275, -90.5880, 550],
  ['West End', 41.5195, -90.6060, 900], ['Black Hawk', 41.5209, -90.6376, 700], ['Fejervary', 41.5160, -90.6150, 600],
  ['Northwest Davenport', 41.5520, -90.6120, 1100], ['NorthPark', 41.5635, -90.5741, 700], ['Kimberly Road', 41.5585, -90.5870, 800],
  ['Prospect Park', 41.5420, -90.5520, 700], ['Hamburg', 41.5265, -90.5930, 450], ['Lincoln Park', 41.5370, -90.6000, 700],
  ['Garfield Park', 41.5420, -90.5950, 600], ['Hillcrest', 41.5490, -90.6300, 900], ['Oakdale', 41.5340, -90.5850, 500],
].map(([name, lat, lon, r]) => { const [x, z] = ll(lat, lon); return { name, x, z, r }; });
// Area name for the HUD: a neighbourhood (Davenport's list, then OSM's), else the town, else the county.
export function hoodAt(x, z) {
  const t = townAt(x, z);
  let best = null, bd = Infinity;
  if (!t || t.name === 'Davenport') for (const h of HOODS) { const d = Math.hypot(h.x - x, h.z - z) / h.r; if (d < bd) { bd = d; best = h; } }
  if (best && bd < 2.2) return best.name;
  best = null; bd = Infinity;
  for (const h of D.index?.hoods || []) { const d = Math.hypot(h.x - x, h.z - z) / h.r; if (d < bd) { bd = d; best = h; } }
  if (best && bd < 1) return best.name;
  if (t) return t.name;
  const c = (D.index?.counties || []).find((co) => inRings(x, z, co.rings));
  return c ? (/County/.test(c.name) ? c.name : c.name + ' County') : 'Quad Cities';
}

// ---------- road graph ----------
// Nodes and edges have global ids (tiles list edge ids), but only the chunks near you are loaded:
// G.edges[id] is undefined until its chunk is in, G.adj[k] lists only loaded edges, G.list = the loaded edges.
export const G = { nodes: null, edges: [], adj: [], list: [], classes: [], bridges: [], grid: new Map(), chunk: 2000, chunkSet: new Set(), loadedChunks: new Map() };
const GCELL = 50;
const gkey = (i, j) => (i + 4096) * 8192 + (j + 4096);
const NO_EDGES = Object.freeze([]);
function initGraph(r) {
  G.classes = r.classes; G.chunk = r.chunk; G.chunkSet = new Set(r.chunks);
  const n = r.n;
  G.nodes = { n, x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), ctrl: new Uint8Array(n), closed: new Uint8Array(n) };
  G.adj = new Array(n).fill(NO_EDGES);
  G.edges = new Array(r.m);
}
function addChunk(r) {
  const N = G.nodes;
  for (let i = 0; i < r.n.length; i += 6) { const k = r.n[i]; if (G.adj[k] === NO_EDGES) { N.x[k] = r.n[i + 1]; N.z[k] = r.n[i + 2]; N.y[k] = r.n[i + 3]; N.ctrl[k] = r.n[i + 4]; N.closed[k] = r.n[i + 5]; G.adj[k] = []; } }
  for (const [id, a, b, cls, lf, lb, speed, name, bridge, width, flat, flags = 0, ref = '', layer = 0, turn = '', rise = 0, prof = null] of r.e) {
    if (G.edges[id]) continue;
    const pts = Float32Array.from(flat), np = pts.length / 2, cum = new Float32Array(np);
    for (let i = 1; i < np; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (let i = 0; i < np; i++) { minx = Math.min(minx, pts[i * 2]); maxx = Math.max(maxx, pts[i * 2]); minz = Math.min(minz, pts[i * 2 + 1]); maxz = Math.max(maxz, pts[i * 2 + 1]); }
    // flags: 1 tunnel, 2 brick/paving, 4 gravel/unpaved, 8 sidewalks both sides, 16 left only, 32 right only, 64 lit, 128 turn lanes,
    // 256 roundabout, 512 movable (swing) span, 1024 bike lane, 2048 kerb parking, 4096 median, 8192 toll. ref: "I 74", layer: OSM layer, turn: turn:lanes,
    // rise: metres a river span arches up at mid-span (edgeY, old data); prof: a bridge deck's heights at even spacing from a to b
    // (tools/bridge-profile.mjs: one smooth line per bridge with its clearances over water, roads and railways)
    const e = { id, a, b, cls: G.classes[cls], ci: cls, lf, lb, speed, name: name || '', bridge: !!bridge, width, pts, cum, len: cum[np - 1], minx: minx - width, maxx: maxx + width, minz: minz - width, maxz: maxz + width, flags, ref, layer, turn, rise, prof: prof && prof.length > 1 ? Float32Array.from(prof) : null };
    G.edges[id] = e; G.list.push(e);
    G.adj[a].push(id); G.adj[b].push(id);
    if (e.bridge) { G.bridges.push(e); gridBridge(e); }
    for (let i = 1; i < np; i++) {
      const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (GCELL / 2));
      const seen = new Set();
      for (let s = 0; s <= steps; s++) {
        const k = gkey(Math.floor((ax + ((bx - ax) * s) / steps) / GCELL), Math.floor((az + ((bz - az) * s) / steps) / GCELL));
        if (seen.has(k)) continue; seen.add(k);
        let arr = G.grid.get(k); if (!arr) G.grid.set(k, (arr = []));
        arr.push(id * 4096 + (i - 1));
      }
    }
  }
}
function loadChunk(key) {
  let p = G.loadedChunks.get(key);
  if (!p) {
    p = G.chunkSet.has(key) ? getJSON(`roads/${key}.json`).then(addChunk) : Promise.resolve();
    p.catch((e) => { console.warn('roads', key, e.message); G.loadedChunks.delete(key); });
    G.loadedChunks.set(key, p);
  }
  return p;
}
// Load every road chunk overlapping the box; resolves when they're all in.
export function ensureRoads(x0, z0, x1, z1) {
  const S = G.chunk, out = [];
  for (let cx = Math.floor(Math.min(x0, x1) / S); cx <= Math.floor(Math.max(x0, x1) / S); cx++) for (let cz = Math.floor(Math.min(z0, z1) / S); cz <= Math.floor(Math.max(z0, z1) / S); cz++) out.push(loadChunk(cx + '_' + cz));
  return Promise.all(out);
}
// Whether the road chunks round (x, z) are loaded.
export function roadsReady(x, z, r = 0) {
  const S = G.chunk;
  for (let cx = Math.floor((x - r) / S); cx <= Math.floor((x + r) / S); cx++) for (let cz = Math.floor((z - r) / S); cz <= Math.floor((z + r) / S); cz++) { const k = cx + '_' + cz; if (G.chunkSet.has(k) && !G.loadedChunks.has(k)) return false; }
  return true;
}
// Height of an edge at distance s along it (bridges ramp between their end heights).
function edgeY(e, s, x, z) {
  if (!e.bridge) return terrainHeight(x, z);
  const k = e.len ? Math.max(0, Math.min(1, s / e.len)) : 0;
  if (e.prof) { const P = e.prof, f = k * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)); return P[i] + (P[i + 1] - P[i]) * (f - i); }
  const ya = G.nodes.y[e.a], yb = G.nodes.y[e.b];
  // gentle S-curve so decks don't kink at the ends; river spans arch up by e.rise at mid-span
  return ya + (yb - ya) * (k * k * (3 - 2 * k)) + (e.rise ? e.rise * 4 * k * (1 - k) : 0);
}
export function pointOnEdge(e, s) {
  s = Math.max(0, Math.min(e.len, s));
  const { pts, cum } = e;
  let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const seg = cum[i] - cum[i - 1] || 1, k = (s - cum[i - 1]) / seg;
  const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1];
  const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
  return { x, z, y: edgeY(e, s, x, z), h: Math.atan2(bx - ax, bz - az) };
}
// Kerb parking (Dain, 2026-12-22: no parallel parked cars on narrow roads): 0 = none, 2 = both sides, 1 = one side only
// (e.pkS: +1 / -1 = which, along the a->b right-hand normal (-cos h, sin h), the same compass side all the way down a
// straight street). A parked car takes PARK_W off the road; what's left has to fit the driving lanes. traffic.js keeps
// its lanes clear of the same side, detail.js drops the parked-car spots where there's no parking.
export const PARK_W = 2.25, PARK_GAP = 0.25; // a car + its gap to the kerb; daylight between it and the lane
const PARK_CLS = new Set(['residential', 'tertiary', 'minor', 'secondary']);
export function kerbParking(e) {
  if (e.pk !== undefined) return e.pk;
  const n = Math.max(1, e.lf + e.lb), left = e.width - PARK_W - PARK_GAP;
  let k = 0;
  if (PARK_CLS.has(e.cls) && !e.bridge) {
    if (left - PARK_W - PARK_GAP >= n * 2.95) k = 2;
    else if (left - 0.2 >= n * 2.9 && !(e.lf > 0 && e.lb > 0 && e.cls !== 'residential')) k = 1; // (not where a painted centre line says which half is whose)
  }
  const P = e.pts, m = P.length; let dx = P[m - 2] - P[0], dz = P[m - 1] - P[1]; if (Math.abs(dx) + Math.abs(dz) < 1) { dx = P[2] - P[0]; dz = P[3] - P[1]; }
  e.pkS = -dz * 0.6 + dx >= 0 ? 1 : -1;
  return (e.pk = k);
}
// may a car stand at the kerb at (x, z)?
export function mayPark(x, z) {
  let b = null, bd = Infinity;
  for (const id of edgesNear(x, z, 20)) {
    const e = G.edges[id]; if (!e || (e.flags & 1)) continue;
    const q = closestOnEdge(e, x, z), d = Math.abs(q.d - e.width / 2); if (d < bd) { bd = d; b = e; b.q = q; }
  }
  if (!b) return true;
  const q = b.q, k = kerbParking(b); b.q = undefined;
  return k === 2 || (k === 1 && ((x - q.x) * -Math.cos(q.h) + (z - q.z) * Math.sin(q.h)) * b.pkS > 0);
}
export function closestOnEdge(e, x, z, segOnly = -1) {
  const { pts, cum } = e;
  const n = cum.length;
  // (the nearest segment is found with plain numbers and the result object made once: groundHeight runs this for
  // every person and car near a bridge each frame, and an object per closer segment was ~200 KB of garbage a frame)
  let bd = Infinity, bi = -1, bt = 0;
  for (let i = segOnly >= 0 ? segOnly + 1 : 1; i < (segOnly >= 0 ? segOnly + 2 : n); i++) {
    const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const qx = x - ax - dx * t, qz = z - az - dz * t, d = Math.sqrt(qx * qx + qz * qz);
    if (d < bd) { bd = d; bi = i; bt = t; }
  }
  let best = { d: Infinity };
  if (bi >= 0) {
    const i = bi, t = bt, ax = pts[i * 2 - 2], az = pts[i * 2 - 1], dx = pts[i * 2] - ax, dz = pts[i * 2 + 1] - az;
    best = { d: bd, x: ax + dx * t, z: az + dz * t, s: cum[i - 1] + t * (cum[i] - cum[i - 1]), seg: i - 1, h: Math.atan2(dx, dz), side: Math.sign(dx * (z - az) - dz * (x - ax)) };
  }
  best.y = edgeY(e, best.s, best.x, best.z);
  best.e = e;
  return best;
}
// Nearest road to a point (within maxD metres). filter(e) can skip edges.
export function nearestEdge(x, z, maxD = 60, filter = null) {
  const r = Math.ceil(maxD / GCELL), ci = Math.floor(x / GCELL), cj = Math.floor(z / GCELL);
  let best = null;
  const seen = new Set();
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const arr = G.grid.get(gkey(ci + di, cj + dj)); if (!arr) continue;
    for (const code of arr) {
      if (seen.has(code)) continue; seen.add(code);
      const e = G.edges[Math.floor(code / 4096)];
      if (filter && !filter(e)) continue;
      const q = closestOnEdge(e, x, z, code % 4096);
      if (q.d <= maxD && (!best || q.d < best.d)) best = q;
    }
  }
  return best;
}
// Edges with a segment in the square around (x, z).
export function edgesNear(x, z, rad) {
  const r = Math.ceil(rad / GCELL), ci = Math.floor(x / GCELL), cj = Math.floor(z / GCELL), out = new Set();
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const arr = G.grid.get(gkey(ci + di, cj + dj)); if (arr) for (const code of arr) out.add(Math.floor(code / 4096));
  }
  return out;
}
export const canGo = (e, fromNode) => (fromNode === e.a ? e.lf > 0 : e.lb > 0);

// ---------- GPS: A* over the road graph, obeying one-way streets ----------
// opts.any: ignore one-way streets (emergency vehicles). opts.heading: prefer starting the way you face.
// Routes over the loaded road chunks; any chunks missing along the way start loading (callers re-route every few seconds,
// so a long trip across the region sorts itself out once they're in).
export function route(fx, fz, tx, tz, opts = {}) {
  const pad = Math.min(6000, 2500 + Math.hypot(tx - fx, tz - fz) * 0.3); // room for the detour to a bridge
  ensureRoads(Math.min(fx, tx) - pad, Math.min(fz, tz) - pad, Math.max(fx, tx) + pad, Math.max(fz, tz) + pad);
  const drivable = (e) => (e.cls !== 'service' && e.cls !== 'track') || e.len > 30;
  const A = nearestEdge(fx, fz, 120, drivable), B = nearestEdge(tx, tz, 300, drivable);
  if (!A || !B) return null;
  const N = G.nodes;
  // sparse A* state: only the nodes it touches
  const G0 = new Map(), CAME = new Map(), CE = new Map(), CLOSED = new Set();
  const g = { get: (k) => G0.get(k) ?? Infinity }, came = CAME, cameEdge = CE;
  const heap = [];
  const push = (node, f) => { heap.push([f, node]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const hx = (k) => Math.hypot(N.x[k] - B.x, N.z[k] - B.z);
  // opts.avoid(x, z): ground to keep out of (the GPS and Arsenal Island): a road with any point on it costs 40x, so a
  // route only goes through when there's no other way (worked out once per edge: e._av)
  const av = opts.avoid, inAv = (e) => { if (e._avF !== av) { let hit = false; const P = e.pts; for (let i = 0; i < P.length && !hit; i += 2) hit = av(P[i], P[i + 1]); e._avF = av; e._av = hit; } return e._av; };
  const cost = (e) => e.len / Math.max(5, e.speed) * (e.cls === 'service' ? 3 : 1) * (av && inAv(e) ? 40 : 1); // seconds, roughly
  const start = (node, c) => { if (c < g.get(node)) { G0.set(node, c); push(node, c + hx(node) / 15); } };
  const ea = A.e, none = !(ea.lf > 0) && !(ea.lb > 0) || opts.any;
  // turning around costs time: penalise the end of the road behind you
  let penA = 0, penB = 0;
  if (opts.heading !== undefined) { const dot = Math.sin(opts.heading) * Math.sin(A.h) + Math.cos(opts.heading) * Math.cos(A.h); if (dot > 0) penA = 12; else penB = 12; }
  if (ea.lf > 0 || none) start(ea.b, (ea.len - A.s) / Math.max(5, ea.speed) + penB);
  if (ea.lb > 0 || none) start(ea.a, A.s / Math.max(5, ea.speed) + penA);
  const goal = new Set([B.e.a, B.e.b]);
  let reached = -1;
  while (heap.length) {
    const [, k] = pop();
    if (CLOSED.has(k)) continue; CLOSED.add(k);
    if (CLOSED.size > 200000) break;
    if (goal.has(k)) { reached = k; break; }
    for (const id of G.adj[k]) {
      const e = G.edges[id]; if (!opts.any && !canGo(e, k)) continue;
      const o = e.a === k ? e.b : e.a; if (CLOSED.has(o) || N.closed[o]) continue;
      const c = g.get(k) + cost(e);
      if (c < g.get(o)) { G0.set(o, c); came.set(o, k); cameEdge.set(o, id); push(o, c + hx(o) / 15); }
    }
  }
  if (reached < 0) return null;
  const chain = []; for (let k = reached; k !== undefined && k >= 0; k = came.get(k)) chain.push(k);
  chain.reverse();
  const out = [[fx, fz], [A.x, A.z]];
  const addEdge = (e, fromNode, s0 = null, s1 = null) => {
    const fwd = fromNode === e.a, P = e.pts, np = e.cum.length;
    const lo = s0 ?? 0, hi = s1 ?? e.len;
    const idx = []; for (let i = 0; i < np; i++) if (e.cum[i] > lo && e.cum[i] < hi) idx.push(i);
    if (!fwd) idx.reverse();
    for (const i of idx) out.push([P[i * 2], P[i * 2 + 1]]);
  };
  // first partial edge: from the snap point to the first node
  const n0 = chain[0];
  if (n0 === ea.b) addEdge(ea, ea.a, A.s, null); else addEdge(ea, ea.b, null, A.s);
  out.push([N.x[n0], N.z[n0]]);
  for (let i = 1; i < chain.length; i++) { const e = G.edges[cameEdge.get(chain[i])]; addEdge(e, chain[i - 1]); out.push([N.x[chain[i]], N.z[chain[i]]]); }
  const eb = B.e;
  if (reached === eb.a) addEdge(eb, eb.a, null, B.s); else addEdge(eb, eb.b, B.s, null);
  out.push([B.x, B.z]);
  return out;
}

// ---------- spawning ----------
const PLAY = { x0: -3300, x1: 2600, z0: -4300, z1: 250 }; // where random spawns land (the busy part of town)
export function inPlay(x, z) { return x > PLAY.x0 && x < PLAY.x1 && z > PLAY.z0 && z < PLAY.z1; }
// A sidewalk spot beside a road. near: optional {x, z, r} to search around.
// ground nothing should be sent to (Rock Island Arsenal: main.js sets it from arsenal.js): no drop-off, buyer, mission
// spot or spawn on it (Dain 2026-12-18)
let noGoFn = null;
export function setNoGo(fn) { noGoFn = fn; }
export const noGo = (x, z) => !!noGoFn && noGoFn(x, z);
export function sidewalkSpot(near = null, rnd = Math.random) {
  const ok = (e) => !e.bridge && ['residential', 'tertiary', 'secondary', 'primary', 'minor'].includes(e.cls) && e.len > 25;
  for (let tries = 0; tries < 400; tries++) {
    let e, s;
    // widen the search around `near` if nothing suitable is close
    if (near) { const r = near.r * (1 + Math.floor(tries / 60)); const q = nearestEdge(near.x + (rnd() - 0.5) * r * 2, near.z + (rnd() - 0.5) * r * 2, r, ok); if (!q) continue; e = q.e; s = Math.max(6, Math.min(e.len - 6, q.s)); }
    else e = G.list[Math.floor(rnd() * G.list.length)];
    if (!ok(e)) continue;
    const p = pointOnEdge(e, s ?? 6 + rnd() * (e.len - 12));
    if (!near && tries < 300 && !inPlay(p.x, p.z)) continue;
    const side = rnd() < 0.5 ? 1 : -1, off = e.width / 2 + 1.4;
    const x = p.x + Math.cos(p.h) * off * side, z = p.z - Math.sin(p.h) * off * side;
    if (!isLand(x, z) || offMap(x, z) || (tries < 390 && noGo(x, z))) continue;
    return { x, z, h: p.h + (rnd() < 0.5 ? 0 : Math.PI) };
  }
  return { x: 0, z: -150, h: 0 };
}
export function nearestHospital(x, z) {
  let best = null, bd = Infinity;
  for (const h of D.index.hospitals) { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } }
  return best;
}
