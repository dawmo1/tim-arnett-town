// Builds the meshes and collision walls for one 200 m tile of the Quad Cities.
// Every building and street is first classed by src/city/areas.js (town core, old neighbourhood, newer suburb,
// commercial strip, industrial, farmland) from real data, and drawn with that archetype's look the same way everywhere.
import { porch as buildPorch } from './porch.js';
import * as THREE from 'three';
import { TILE, C, G, D, tiles, tileKey, terrainHeight, railY, district, pointOnEdge, nearestEdge, closestOnEdge, noPierAt } from './data.js';
import { makeBox } from './collide.js';
import { M, STYLE_CELL, SIGN_NAMES } from './mats.js';
import { Buf, face, tri, obox, panel, lin, hash, pick, PLAIN } from './geom.js';
import { at, ST } from './surfaces.js';
import { TERR, GK, strip } from './ground.js';
import { look, drawWalls, winBox, leaf } from './facade.js';
import { houseRegion } from './houses.js';
import { applyArchetypes, edgeArea, coreAt, HOUSE, pointsOf, isFarmClass } from './areas.js';
import { nameUV, displayName, STRIP_FOOD, GHOST } from './names.js';
import { realOnly, regionsIn } from '../regions/index.js';
import { hangarIn } from './hangars.js';
import { MODSHOP_DOORS } from './shopdoors.js';
import { doorsIn, doorHit, noteDoor, markBuilt, propsNear } from './doors.js';
import { streetSigns, powerLines, parkingDetail, crops, dataPoints, dataLines, placeOff, validatePlacements, regionPlaces, roadHit } from './detail.js';

// ---------- ground: what each map class is made of (ground.js TERR weights) and its tint ----------
const TI = Object.fromEntries(TERR.map((k, i) => [k, i]));
const mix8 = (o) => { const w = new Float32Array(11); for (const k in o) if (k !== 'c') w[TI[k]] = o[k]; const c = o.c || [1, 1, 1]; w.set(c, 8); return w; };
const LAWN = mix8({ grass: 1 }); export const GROUND = []; // (tools/far-ground.mjs bakes the far ground from these too)
const MADE = { lawn: { grass: 1 }, water: { rock: 0.55, dirt: 0.45 }, park: { grass: 1, c: [0.94, 1.04, 0.92] }, wood: { leaves: 0.62, grass: 0.38, c: [0.86, 0.92, 0.84] }, parking: { asphaltOld: 1 }, paved: { walk: 1 }, industrial: { gravel: 0.72, asphaltOld: 0.28 }, cemetery: { grass: 1, c: [0.97, 1, 0.92] },
  sand: { gravel: 0.3, dirt: 0.7, c: [1.7, 1.75, 1.6] }, road: { asphaltOld: 1 }, walk: { walk: 1 }, building: { gravel: 0.6, walk: 0.4 }, pitch: { grass: 1, c: [0.88, 1.08, 0.86] }, offmap: { grass: 0.6, meadow: 0.4 },
  farm: { meadow: 0.55, dirt: 0.45 }, meadow: { meadow: 0.75, grass: 0.25 }, orchard: { grass: 1, c: [0.9, 0.98, 0.85] }, golf: { grass: 1, c: [0.86, 1.13, 0.84] }, rail: { gravel: 1, c: [0.82, 0.8, 0.78] }, wetland: { meadow: 0.6, dirt: 0.4, c: [0.75, 0.85, 0.7] }, creek: { dirt: 0.5, rock: 0.5 }, pond: { dirt: 0.8, rock: 0.2 },
  residential: { grass: 1 }, scrub: { meadow: 0.6, leaves: 0.4, c: [0.85, 0.95, 0.8] }, farmyard: { gravel: 0.6, dirt: 0.4 }, quarry: { rock: 0.6, gravel: 0.4, c: [1.3, 1.25, 1.15] } };
for (const k in MADE) if (C[k] != null) GROUND[C[k]] = mix8(MADE[k]);
// unmapped ground in a town core is back lots and plazas, not lawn: gravel, old asphalt or concrete, block by block
const URBAN = [{ asphaltOld: 0.9, gravel: 0.1 }, { walk: 1 }, { gravel: 0.6, asphaltOld: 0.4 }, { asphaltOld: 0.6, walk: 0.4 }].map(mix8);

const RING = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [0, -2], [2, 0], [-2, 0], [2, 1], [-2, -1], [1, 2], [-1, -2], [2, -1], [-2, 1], [-1, 2], [1, -2], [0, 3], [0, -3], [3, 0], [-3, 0]]; // the cells round one, nearest first
function* buildTerrain(t, B, step = 4) { // step 8 for the far LOD (same heights on the tile edges, so no cracks)
  const S = TILE / step + 1, cs = step / 4;
  const hgt = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) hgt[j * S + i] = terrainHeight(t.ox + i * step, t.oz + j * step);
  // (past the edge: the tile next door, if it's in)
  const TX = Math.round(t.ox / TILE), TZ = Math.round(t.oz / TILE), side = [-1, 0, 1].map((b) => [-1, 0, 1].map((a) => (a || b ? tiles.get(tileKey(TX + a, TZ + b))?.c : t.c)));
  const cls = (i, j) => {
    const a = i < 0 ? 0 : i > 49 ? 2 : 1, b = j < 0 ? 0 : j > 49 ? 2 : 1, c = side[b][a];
    return c ? c[(j - (b - 1) * 50) * 50 + i - (a - 1) * 50] : t.c[Math.max(0, Math.min(49, j)) * 50 + Math.max(0, Math.min(49, i))];
  };
  const urban = coreAt(t.ox + 100, t.oz + 100), WC = C.water;
  // streets and sidewalks have strips of their own on top: under them the ground is whatever lies beside them, so the
  // lawn runs clean up to the walk's edge instead of fading out in a smear of asphalt and concrete
  const hard = (k) => k === C.road || k === C.walk, made = new Array(52 * 52); // (each map cell's surface, worked out once)
  const cellAt = (i, j) => {
    const id = (j + 1) * 52 + i + 1; let G0 = made[id]; if (G0) return G0;
    let k = cls(i, j), ci = i, cj = j;
    if (hard(k)) for (let n = 0; n < RING.length; n++) { const q = cls(i + RING[n][0], j + RING[n][1]); if (!hard(q) && q !== C.building && q !== WC) { k = q; ci = i + RING[n][0]; cj = j + RING[n][1]; break; } }
    if (hard(k) && !urban) k = C.lawn; // (nothing but street for 12 m: what shows at its edge is grass)
    if (urban && (k === C.lawn || isFarmClass(k))) { // downtown it's paved up to the shop fronts; further back, lots and yards
      let by = false; for (let n = 0; n < 20 && !by; n++) by = hard(cls(ci + RING[n][0], cj + RING[n][1]));
      G0 = by ? GROUND[C.walk] : URBAN[Math.floor(hash(Math.floor((t.ox + ci * 4) / 36) * 7.3 + Math.floor((t.oz + cj * 4) / 28) * 3.1) * 4)];
    } else G0 = GROUND[k] || LAWN;
    return (made[id] = G0);
  };
  const rim = [[], [], [], []]; // (its four edges, for the skirt)
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    if (i === 0 && j % 12 === 11) yield;
    const x = t.ox + i * step, z = t.oz + j * step, y = hgt[j * S + i];
    const hx = terrainHeight(x + 2, z) - terrainHeight(x - 2, z), hz = terrainHeight(x, z + 2) - terrainHeight(x, z - 2);
    const nl = Math.hypot(hx, 4, hz);
    const w = new Float32Array(8); let r = 0, g = 0, b = 0;
    for (let q = 0; q < 4; q++) {
      const G0 = cellAt(i * cs - (q & 1), j * cs - (q >> 1));
      for (let l = 0; l < 8; l++) w[l] += G0[l] / 4; r += G0[8]; g += G0[9]; b += G0[10];
    }
    if (y < 1.7) { // riverbanks: broken rock and mud down to the water
      let near = 0; for (const [di, dj] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (cls(i * cs + di, j * cs + dj) === WC) near = 1;
      if (near) { const f = Math.min(1, Math.max(0, (1.7 - y) / 0.9)); for (let l = 0; l < 8; l++) w[l] *= 1 - f; w[5] += f * 0.7; w[3] += f * 0.3; }
    }
    if (nl > 4.6) { const f = Math.min(0.8, (nl - 4.6) * 0.7) * (w[0] + w[1]); w[0] *= 1 - f; w[1] *= 1 - f; w[2] += f * 0.5; w[3] += f * 0.5; } // steep: bare earth and leaves
    const k = (0.95 + hash(x * 0.37 + z * 1.13) * 0.1) / 4;
    const top = B.v(x, y, z, -hx / nl, 4 / nl, -hz / nl, r * k, g * k, b * k, 0, 0, w);
    if (i === 0 || j === 0 || i === S - 1 || j === S - 1) { const low = [top, x, y - 9, z, -hx / nl, 4 / nl, -hz / nl, r * k, g * k, b * k, w]; if (j === 0) rim[0].unshift(low); if (i === 0) rim[1].push(low); if (j === S - 1) rim[2].push(low); if (i === S - 1) rim[3].unshift(low); }
  }
  for (let j = 0; j < S - 1; j++) for (let i = 0; i < S - 1; i++) { const a = j * S + i; B.quad(a, a + S, a + S + 1, a + 1); }
  // a skirt of earth hangs down round the tile: next to ground that isn't built yet (farground.js) a step shows earth, not a slit
  for (const e of rim) { let was = -1; e.forEach(([top, x, y, z, nx, ny, nz, r, g, b, w], n) => { const v = B.v(x, y, z, nx, ny, nz, r, g, b, 0, 0, w); if (n) B.quad(e[n - 1][0], was, v, top); was = v; }); }
}

// ---------- roads ----------
// Ground layers never overlap at the same depth (that's what flickered): each edge's strip stops where its junction
// starts, a junction is one convex polygon over the ends of its legs, two edges meeting end to end share a mitred joint,
// and the layers that do overlap (sidewalk < lot / driveway < minor road < major road < paint) are a depth-offset step
// apart (mats.js). Tunnels aren't drawn.
const legs = (k) => G.adj[k].map((id) => G.edges[id]).filter(Boolean);
// unit direction leaving node k along e (its first / last segment)
function legDir(e, k) {
  const P = e.pts, n = P.length / 2, atA = k === e.a;
  const ax = atA ? P[0] : P[n * 2 - 2], az = atA ? P[1] : P[n * 2 - 1], bx = atA ? P[2] : P[n * 2 - 4], bz = atA ? P[3] : P[n * 2 - 3], l = Math.hypot(bx - ax, bz - az) || 1;
  return [(bx - ax) / l, (bz - az) / l];
}
// where two edges meet end to end (a way split): the shared joint's tangent, so both strips end on the same mitre line
function joint(e, k, own) {
  const L = legs(k); if (L.length !== 2 || L[0] === L[1]) return null;
  const od = legDir(L[0] === e ? L[1] : L[0], k), atA = k === e.a;
  const tx = atA ? own[0] - od[0] : own[0] + od[0], tz = atA ? own[1] - od[1] : own[1] + od[1], l = Math.hypot(tx, tz);
  return l < 0.35 ? null : [tx / l, tz / l]; // (a hairpin: leave it square)
}
const dense = new Map(); // edge id -> {x, z, s, nx, nz, sc, m} (points every <= 5 m, mitred normals)
function denseOf(e) {
  let d = dense.get(e.id); if (d) return d;
  const P = e.pts, np = e.cum.length, xs = [], zs = [], ss = [];
  for (let i = 1; i < np; i++) {
    const ax = P[i * 2 - 2], az = P[i * 2 - 1], bx = P[i * 2], bz = P[i * 2 + 1], L = e.cum[i] - e.cum[i - 1], n = Math.max(1, Math.ceil(L / 5));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { xs.push(ax + ((bx - ax) * k) / n); zs.push(az + ((bz - az) * k) / n); ss.push(e.cum[i - 1] + (L * k) / n); }
  }
  const m = xs.length, nx = new Float32Array(m), nz = new Float32Array(m), sc = new Float32Array(m);
  for (let k = 0; k < m; k++) {
    const k0 = Math.max(0, k - 1), k1 = Math.min(m - 1, k + 1);
    let dx = xs[k1] - xs[k0], dz = zs[k1] - zs[k0]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // (-dz, dx) is the right-hand side of travel a->b (x east, z south); both sides are built symmetrically
    nx[k] = -dz; nz[k] = dx; sc[k] = 1;
    if (k > 0 && k < m - 1) {
      const ux = xs[k] - xs[k - 1], uz = zs[k] - zs[k - 1], vx = xs[k + 1] - xs[k], vz = zs[k + 1] - zs[k];
      const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
      sc[k] = Math.min(2, 1 / Math.max(0.5, Math.sqrt((1 + (ux * vx + uz * vz) / (lu * lv)) / 2)));
    } else {
      const T = joint(e, k === 0 ? e.a : e.b, [dx, dz]);
      if (T) { nx[k] = -T[1]; nz[k] = T[0]; sc[k] = Math.min(2, 1 / Math.max(0.5, T[0] * dx + T[1] * dz)); }
    }
  }
  d = { x: xs, z: zs, s: ss, nx, nz, sc, m };
  dense.set(e.id, d);
  return d;
}
// the strip's point at distance s along e, o metres to the side (exactly what the strip quads interpolate)
function stripAt(e, s, o) {
  const d = denseOf(e); let k = 0; while (k < d.m - 2 && d.s[k + 1] < s) k++;
  const f = Math.max(0, Math.min(1, (s - d.s[k]) / ((d.s[k + 1] - d.s[k]) || 1)));
  const xa = d.x[k] + d.nx[k] * o * d.sc[k], za = d.z[k] + d.nz[k] * o * d.sc[k], xb = d.x[k + 1] + d.nx[k + 1] * o * d.sc[k + 1], zb = d.z[k + 1] + d.nz[k + 1] * o * d.sc[k + 1];
  return [xa + (xb - xa) * f, za + (zb - za) * f];
}
function hull(P) { // convex hull (monotone chain), counter-clockwise in x/z
  P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// A junction (3+ legs): how far each leg's strip is cut back (far enough that neighbouring legs no longer overlap, even
// at sharp angles) and the paved polygon over the middle. Cached; recomputed if more legs load.
const JN = new Map();
export function junction(k) {
  const L = legs(k); if (L.length < 3) return null;
  let J = JN.get(k); if (J && J.n === L.length) return J;
  const lg = L.map((e) => { const d = legDir(e, k); return { e, hw: e.width / 2, a: Math.atan2(d[1], d[0]) }; }).sort((p, q) => p.a - q.a);
  let hwMax = 0; for (const g of lg) hwMax = Math.max(hwMax, g.hw);
  let r = hwMax + 0.8;
  for (let i = 0; i < lg.length; i++) {
    const p = lg[i], q = lg[(i + 1) % lg.length]; let th = q.a - p.a; if (th <= 0) th += Math.PI * 2;
    if (th > Math.PI - 0.05) continue;
    const sn = Math.max(0.2, Math.sin(th)), cs = Math.cos(th);
    r = Math.max(r, (q.hw + p.hw * cs) / sn + 0.3, (p.hw + q.hw * cs) / sn + 0.3); // where the two legs' facing kerbs cross
  }
  r = Math.min(r, hwMax * 3 + 2);
  const trim = new Map(), ring = [[G.nodes.x[k], G.nodes.z[k]]];
  for (const g of lg) { const s = Math.min(r, g.e.len * 0.45), at = g.e.a === k ? s : g.e.len - s; trim.set(g.e.id, s); ring.push(stripAt(g.e, at, g.hw), stripAt(g.e, at, -g.hw)); }
  J = { n: L.length, r, trim, poly: hull(ring) };
  JN.set(k, J);
  return J;
}
// radius of the paved junction at a node (stop lines, crosswalks and signs sit just outside it)
export function nodeRadius(k) {
  const J = junction(k); if (J) return J.r;
  let r = 0; for (const e of legs(k)) r = Math.max(r, e.width / 2);
  return r;
}
const trimAt = (e, k) => { const J = junction(k); return J ? J.trim.get(e.id) ?? J.r : 0; };
const ROAD_COL = { motor: 0x9a958a, trunk: 0x4d4c4a, primary: 0x504f4d, secondary: 0x555350, tertiary: 0x5a5855, minor: 0x605e5a, residential: 0x64615d, service: 0x6b6864, track: 0x7d6a50 };
const SIDEWALK = (e) => e.cls !== 'service' && e.cls !== 'motor' && e.cls !== 'trunk' && e.cls !== 'track';
const WALK_W = 2.2;
const inTile = (t, x, z) => x >= t.ox && x < t.ox + TILE && z >= t.oz && z < t.oz + TILE;
// How a street looks, from its tags (edge flags) and its surroundings. Rural roads with no surface tag: Scott County's
// county roads are ~58% gravel (docs/references.md), so local roads out there are gravel unless tagged paved.
function roadLook(e, t) {
  if (e.look) return e.look;
  const a = edgeArea(e, t), f = e.flags | 0;
  const gravel = !!(f & 4) || (e.cls === 'track' && !(f & 2)) || (!(f & 6) && a === 'rural' && (e.cls === 'residential' || e.cls === 'minor' || e.cls === 'service') && hash(e.id * 0.7) < 0.58);
  const sw = f & 8 ? [1, -1] : f & 16 ? [-1] : f & 32 ? [1] : SIDEWALK(e) && a !== 'rural' && !gravel ? [1, -1] : [];
  return (e.look = { a, gravel, brick: !!(f & 2), sw, lit: !!(f & 64), median: !!(f & 4096) });
}
const BIG = new Set(['primary', 'secondary', 'tertiary', 'trunk', 'motor']);
const RANKC = { motor: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, minor: 2, residential: 1, service: 0, track: 0 };
const surfCol = (e, L) => (L.gravel ? (e.cls === 'track' ? 0x8f8572 : 0xa39b8a) : L.brick ? 0x7c5447 : ROAD_COL[e.cls] || 0x5a5855);
// how a road is drawn (ground.js): what it's paved with, its lanes, and gutters where it has a kerb
const roadKind = (e, L) => (L.gravel ? (e.cls === 'track' ? GK.dirt : GK.gravel) : L.brick ? GK.brick : e.cls === 'motor' ? GK.concrete : GK.asphalt);
const roadStrip = (e, L) => strip(roadKind(e, L), e.width / 2, Math.max(1, e.lf + e.lb || 1), hash(e.id * 1.7), (L.sw.includes(-1) ? 1 : 0) + (L.sw.includes(1) ? 2 : 0));
// sidewalk layers by area: kerb, then a brick strip downtown or a grass parkway in the neighbourhoods, then the walk
function walkLayers(L, big, C3) {
  const [CURB, WALKC, BRICKW, GRASS, walkB, groundB] = C3;
  // [from, to (metres out from the road's edge), colour, buffer, kind]
  return L.a === 'core' ? [[-0.04, 0.16, CURB, walkB, GK.kerb], [0.16, 1.3, big ? BRICKW : WALKC, walkB, big ? GK.pavers : GK.walk], [1.3, WALK_W + 0.6, WALKC, walkB, GK.walk]]
    : (L.a === 'res' || L.a === 'suburb') && !big ? [[-0.04, 0.16, CURB, walkB, GK.kerb], [0.16, 0.95, GRASS, groundB, 0], [0.95, WALK_W + 0.3, WALKC, walkB, GK.walk]]
      : [[-0.04, 0.16, CURB, walkB, GK.kerb], [0.16, WALK_W, WALKC, walkB, GK.walk]];
}

// Bridge decks are solid slabs, not just a top surface: seen from the water or a road below, every raised deck has an
// underside, a fascia down each side with a concrete parapet on top (0.9 m, like the barriers on the real decks; cars
// and people hit it: collision boxes along each side, merged into runs of up to 20 m), and concrete piers (a cap beam on
// one or two columns) every 40 m where it stands more than 5 m up. All in one plain vertex-coloured buffer (deckB, M.lod):
// about 6 quads per 5 m of deck and 14 per pier.
const DECK_T = { motor: 1.8, trunk: 1.6, primary: 1.3, secondary: 1.1 }; // slab + girder depth under the road surface
// (the underside colour is a little pink: the sky light from below is green-tinted, main.js hemi, so it reads as grey concrete)
const DECK_UNDER = lin(0x8f7a86), DECK_SIDE = lin(0xb1ada4), DECK_LIP = lin(0xc4c0b7), PIER = lin(0x9e9a92);
const PIER_STEP = 40;
// one 5 m piece of a bridge's slab (dense segment k of e, fractions fa..fb), from offset oL to oR across the road
const PARA_H = 0.9, PARA_W = 0.35;
// parapet collision: consecutive pieces along one side of a deck join into one box while they run straight
function parapetRun(runs, solid, key, a, b) {
  let r = runs.get(key);
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); if (l < 0.05) return;
  if (r && Math.hypot(r.bx - a[0], r.bz - a[2]) < 0.3 && r.len + l < 20 && Math.abs(dx / l * r.uz - dz / l * r.ux) < 0.05) { r.bx = b[0]; r.bz = b[2]; r.len += l; r.lo = Math.min(r.lo, b[1]); r.hi = Math.max(r.hi, b[1]); return; }
  if (r) flushRun(r, solid);
  runs.set(key, { ax: a[0], az: a[2], bx: b[0], bz: b[2], ux: dx / l, uz: dz / l, len: l, lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]) });
}
function flushRun(r, solid) {
  const bx = makeBox((r.ax + r.bx) / 2, (r.az + r.bz) / 2, -r.uz, r.ux, PARA_W / 2 + 0.05, r.len / 2, r.lo - 1.2, r.hi + PARA_H - (r.lo - 1.2)); // (the run follows the parapet's middle)
  bx.pier = true; // (like a pier: only checked when the caller says how high it is, so the street under the deck isn't walled off)
  solid.push(bx);
}
// whether (x, z) at deck height y is on another bridge's carriageway (where a ramp leaves the main deck, the two overlap)
function onOtherDeck(e, x, z, y) {
  for (const o of G.bridges) {
    if (o === e || x < o.minx || x > o.maxx || z < o.minz || z > o.maxz) continue;
    const q = closestOnEdge(o, x, z);
    if (q.d < o.width / 2 + 0.2 && Math.abs(q.y - y) < 1.6) return true;
  }
  return false;
}
function bridgeSlab(B, e, d, k, fa, fb, span, oL, oR, t, solid, runs) {
  const T = DECK_T[e.cls] || 0.9, LIP = PARA_H;
  const at = (f, o) => { // [x, top y, z, bottom y, ground]
    const s = d.s[k] + span * f, xa = d.x[k] + d.nx[k] * o * d.sc[k], za = d.z[k] + d.nz[k] * o * d.sc[k], xb = d.x[k + 1] + d.nx[k + 1] * o * d.sc[k + 1], zb = d.z[k + 1] + d.nz[k + 1] * o * d.sc[k + 1];
    const x = xa + (xb - xa) * f, z = za + (zb - za) * f, y = pointOnEdge(e, s).y, g = terrainHeight(x, z);
    return [x, Math.max(y, g) + 0.06, z, y - T, g];
  };
  const aL = at(fa, oL), aR = at(fa, oR), bL = at(fb, oL), bR = at(fb, oR);
  if (Math.max(aL[1] - aL[4], aR[1] - aR[4], bL[1] - bL[4], bR[1] - bR[4]) < 0.5) return; // sitting on the ground: nothing shows
  const uv = [[0, 0], [1, 0], [1, 1], [0, 1]], P = (q, y) => [q[0], y, q[2]];
  face(B, [P(aL, aL[3]), P(aR, aR[3]), P(bR, bR[3]), P(bL, bL[3])], [0, -1, 0], DECK_UNDER, PLAIN, uv);
  for (const [a, b, sg] of [[aL, bL, -1], [aR, bR, 1]]) {
    const nx = d.nx[k] * sg, nz = d.nz[k] * sg, ix = -nx * PARA_W, iz = -nz * PARA_W;
    if (onOtherDeck(e, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, (a[1] + b[1]) / 2)) { face(B, [P(a, a[3]), P(b, b[3]), P(b, b[1]), P(a, a[1])], [nx, 0, nz], DECK_SIDE, PLAIN, uv); continue; } // a ramp splitting off: no parapet across its lanes
    if (solid && runs) parapetRun(runs, solid, e.id * 2 + (sg > 0 ? 1 : 0), [a[0] + ix / 2, a[1], a[2] + iz / 2], [b[0] + ix / 2, b[1], b[2] + iz / 2]);
    face(B, [P(a, a[3]), P(b, b[3]), P(b, b[1] + LIP), P(a, a[1] + LIP)], [nx, 0, nz], DECK_SIDE, PLAIN, uv); // fascia
    face(B, [P(a, a[1] + LIP), P(b, b[1] + LIP), [b[0] + ix, b[1] + LIP, b[2] + iz], [a[0] + ix, a[1] + LIP, a[2] + iz]], [0, 1, 0], DECK_LIP, PLAIN, uv); // lip top
    face(B, [[a[0] + ix, a[1], a[2] + iz], [b[0] + ix, b[1], b[2] + iz], [b[0] + ix, b[1] + LIP, b[2] + iz], [a[0] + ix, a[1] + LIP, a[2] + iz]], [-nx, 0, -nz], DECK_LIP, PLAIN, uv); // lip, road side
  }
  // piers at every 40 m mark along the edge that falls in this piece (and this tile), where the deck stands high enough
  const s0 = d.s[k] + span * fa, s1 = d.s[k] + span * fb;
  for (let sp = Math.ceil(s0 / PIER_STEP) * PIER_STEP; sp < s1; sp += PIER_STEP) {
    if (sp < 12 || sp > e.len - 12) continue; // the abutments carry the ends
    const f = (sp - d.s[k]) / span, c = at(f, (oL + oR) / 2);
    if (!inTile(t, c[0], c[2]) || c[3] - c[4] < 5 || noPierAt(c[0], c[2])) continue; // (a region model's own piers there)
    const ux = d.x[k + 1] - d.x[k], uz = d.z[k + 1] - d.z[k], ul = Math.hypot(ux, uz) || 1, hx = ux / ul, hz = uz / ul, w = oR - oL;
    const cols = w > 13 ? [oL + 2.6, oR - 2.6] : [(oL + oR) / 2];
    const spots = cols.map((o) => at(f, o));
    if (spots.some((q) => roadHit(q[0], q[2], 1.2))) continue; // never a column in a road underneath
    for (const q of spots) {
      const hp = w > 13 ? 0.9 : Math.min(2.2, w * 0.18);
      obox(B, q[0], q[2], hx, hz, 0.9, hp, q[4] - 1.5, c[3] - 1.1, PIER, PLAIN);
      if (solid) { const bx = makeBox(q[0], q[2], hx, hz, 0.9, hp, q[4] - 1.5, c[3] - 1.1 - (q[4] - 1.5)); bx.pier = true; solid.push(bx); } // boats, swimmers and cars below hit the column
    }
    obox(B, c[0], c[2], -hz, hx, w / 2 - 0.6, 0.95, c[3] - 1.2, c[3], PIER, PLAIN, 4, true); // cap beam under the slab
  }
}
const PAD = lin(0xa8523c), UP = 0.065; // how far a kerb stands up (feet and wheels ride 0.08 over the ground: data.js GROUND_LIFT)
// how many pieces a stretch of street is cut into, lengthwise and across, so it lies on the ground: one flat quad 10 m wide
// let a hillside come up through it
function bends(e, d, k, fa, fb, hw) {
  if (e.bridge) return FLAT1;
  const y = (f, o) => { const xa = d.x[k] + d.nx[k] * o * d.sc[k], za = d.z[k] + d.nz[k] * o * d.sc[k], xb = d.x[k + 1] + d.nx[k + 1] * o * d.sc[k + 1], zb = d.z[k + 1] + d.nz[k + 1] * o * d.sc[k + 1]; return terrainHeight(xa + (xb - xa) * f, za + (zb - za) * f); };
  const fm = (fa + fb) / 2; let along = 0, across = 0; // (across: the same all along the street, so no seams open between its pieces)
  const g = [fa, fm, fb].map((f) => [-hw, -hw / 2, 0, hw / 2, hw].map((o) => y(f, o)));
  for (let i = 0; i < 5; i++) along = Math.max(along, Math.abs(g[1][i] - (g[0][i] + g[2][i]) / 2));
  for (const r of g) across = Math.max(across, Math.abs(r[2] - (r[0] + r[4]) / 2), Math.abs(r[1] - (r[0] + r[2]) / 2), Math.abs(r[3] - (r[2] + r[4]) / 2), Math.abs(r[1] - (r[0] * 3 + r[4]) / 4), Math.abs(r[3] - (r[0] + r[4] * 3) / 4));
  return { nl: along > 0.12 ? 4 : along > 0.05 ? 3 : along > 0.015 ? 2 : 1, nw: across > 0.015 ? Math.max(2, Math.ceil((hw * 2) / (across > 0.08 ? 1.6 : 2.6))) : 1 };
}
const FLAT1 = { nl: 1, nw: 1 };
// does another road's surface run over this road's sidewalk here (dual carriageways, sharp merges)?
// (0 = no, 1 = close by or partly, 2 = the whole walk lies under it: not drawn at all)
function crossed(e, side, x, z, nx, nz, hw) {
  const q = nearestEdge(x + nx * (hw + 1.3), z + nz * (hw + 1.3), 16, (o) => o !== e && !(o.flags & 1)); if (!q) return 0;
  const w = (q.e.width || 7) / 2; return q.d < w - 1.6 && !q.e.bridge && RANKC[q.e.cls] >= 0 ? 2 : q.d < w + 1.5 ? 1 : 0;
}
function* buildRoads(t, roadB, roadLoB, walkB, markB, groundB, lite = false, deckB = null, pierSolid = null, lotB = null) { // lite: no paint (far LOD)
  const WHITE = lin(0xeeeeea), YELLOW = lin(0xe8b923), CURB = lin(0xaaa598), WALKC = lin(0xb3ada1), BRICKW = lin(0x94604e), GRASS = [0.98, 0.98, 0.95];
  const C3 = [CURB, WALKC, BRICKW, GRASS, walkB, groundB];
  const deckY = (e, s, x, z) => (e.bridge ? pointOnEdge(e, s).y : terrainHeight(x, z));
  const flat = (B, ax, az, bx, bz, w, y0, y1, c) => { // a flat strip (markings) from a to b, w wide
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, px = (-dz / l) * w / 2, pz = (dx / l) * w / 2;
    if (typeof y0 === 'function') { // on the ground: every corner at the height it's over (paint at the crown's height stood up out of a street that slopes sideways), cut in two where the ground bends under it
      if (l > 1.6) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (Math.abs(y0(mx, mz) - (y0(ax, az) + y0(bx, bz)) / 2) > 0.012) { flat(B, ax, az, mx, mz, w, y0, y0, c); flat(B, mx, mz, bx, bz, w, y0, y0, c); return; } }
      const v = (x, z) => B.v(x, y0(x, z), z, 0, 1, 0, ...c, 0, 0), i0 = v(ax + px, az + pz), i1 = v(ax - px, az - pz), i2 = v(bx - px, bz - pz), i3 = v(bx + px, bz + pz);
      B.quad(i0, i3, i2, i1); return;
    }
    const i0 = B.v(ax + px, y0, az + pz, 0, 1, 0, ...c, 0, 0), i1 = B.v(ax - px, y0, az - pz, 0, 1, 0, ...c, 0, 0);
    const i2 = B.v(bx - px, y1, bz - pz, 0, 1, 0, ...c, 0, 0), i3 = B.v(bx + px, y1, bz + pz, 0, 1, 0, ...c, 0, 0);
    B.quad(i0, i3, i2, i1);
  };
  const triFlat = (B, a, b, c, y, col) => { const v = (p) => B.v(p[0], typeof y === 'function' ? y(p[0], p[1]) : y, p[1], 0, 1, 0, ...col, 0, 0), i0 = v(a), i1 = v(b), i2 = v(c); const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (cr < 0) B.i.push(i0, i1, i2); else B.i.push(i0, i2, i1); };
  const onRoad = (x, z) => terrainHeight(x, z) + 0.085; // paint on a street that isn't a bridge
  // a painted lane arrow at (x, z) pointing along (dx, dz): 'left' / 'right' bend, else straight
  const arrow = (x, z, dx, dz, kind, y) => {
    const rx = -dz, rz = dx; // right of travel
    flat(markB, x - dx * 2.2, z - dz * 2.2, x + dx * 0.4, z + dz * 0.4, 0.2, y, y, WHITE);
    let bx = x + dx * 0.4, bz = z + dz * 0.4, hx = dx, hz = dz;
    if (kind === 'left' || kind === 'right') { const s = kind === 'left' ? -1 : 1; flat(markB, bx, bz, bx + rx * s * 0.9, bz + rz * s * 0.9, 0.2, y, y, WHITE); bx += rx * s * 0.9; bz += rz * s * 0.9; hx = rx * s; hz = rz * s; }
    triFlat(markB, [bx - hz * 0.45, bz + hx * 0.45], [bx + hz * 0.45, bz - hx * 0.45], [bx + hx * 1.1, bz + hz * 1.1], y, WHITE);
  };
  const runs = new Map(); // parapet collision runs (bridgeSlab)
  let nY = 0;
  for (const id of t.e) {
    if ((++nY & 3) === 0) yield;
    const e = G.edges[id]; if (!e || (e.flags & 1)) continue;
    const d = denseOf(e), hw = e.width / 2, L = roadLook(e, t), RB = BIG.has(e.cls) ? roadB : roadLoB;
    const rc = lin(surfCol(e, L)), v = 0.94 + hash(id) * 0.1, rcol = [rc[0] * v, rc[1] * v, rc[2] * v];
    const cutA = trimAt(e, e.a), cutB = trimAt(e, e.b), lo = cutA, hi = e.len - cutB;
    const trimA = cutA ? cutA + 0.5 : 0, trimB = cutB ? cutB + 0.5 : 0;
    const big = BIG.has(e.cls), rural = L.a === 'rural';
    const lay = walkLayers(L, big, C3);
    // a bridge's deck is drawn out to the back of its sidewalks: data.js bridgeDeck counts it as ground that far too
    // (each side, + = the right of a->b; never less than the old width / 2 + 0.6)
    if (e.bridge && e.deckR === undefined) { e.deckL = Math.max(hw + 0.6, hw + (L.sw.includes(-1) ? lay.at(-1)[1] : 0) + 0.25); e.deckR = Math.max(hw + 0.6, hw + (L.sw.includes(1) ? lay.at(-1)[1] : 0) + 0.25); }
    for (let k = 0; k < d.m - 1; k++) {
      const SA = Math.max(lo, d.s[k]), SB = Math.min(hi, d.s[k + 1]); if (SB - SA < 0.01) continue;
      const span = d.s[k + 1] - d.s[k] || 1, FA = (SA - d.s[k]) / span, FB = (SB - d.s[k]) / span;
      const mx = d.x[k] + (d.x[k + 1] - d.x[k]) * (FA + FB) / 2, mz = d.z[k] + (d.z[k + 1] - d.z[k]) * (FA + FB) / 2;
      if (!inTile(t, mx, mz)) continue;
      // one end of a quad: offsets o0, o1 across the road at fraction f of dense segment k, lifted l0, l1 over the ground
      const row = (B, f, o0, o1, l0, l1, c, at, nn = null) => {
        const s = d.s[k] + span * f, put = (o, lift) => {
          const xa = d.x[k] + d.nx[k] * o * d.sc[k], za = d.z[k] + d.nz[k] * o * d.sc[k], xb = d.x[k + 1] + d.nx[k + 1] * o * d.sc[k + 1], zb = d.z[k + 1] + d.nz[k + 1] * o * d.sc[k + 1];
          const x = xa + (xb - xa) * f, z = za + (zb - za) * f, y = (e.bridge ? Math.max(deckY(e, s), terrainHeight(x, z)) : terrainHeight(x, z)) + lift; // a deck never dips under the ground (where you'd stand: data.js groundHeight)
          return B.v(x, y, z, nn ? d.nx[k] * nn : 0, nn ? 0.35 : 1, nn ? d.nz[k] * nn : 0, ...c, at && at[4] != null ? (o - at[4]) * at[5] : o, s, at);
        };
        return [put(o0, l0), put(o1, l1)];
      };
      const RS = (e.rs ||= roadStrip(e, L)), nl = lite ? 1 : bends(e, d, k, FA, FB, hw).nl, nw = lite ? 1 : (e.nw ||= Array.from({ length: d.m - 1 }, (_, i) => bends(e, d, i, 0, 1, hw).nw).reduce((a, b) => Math.max(a, b), 1)), DF = (FB - FA) / nl;
      for (let u = 0; u < nl; u++) {
      const fa = FA + DF * u, fb = u === nl - 1 ? FB : fa + DF, sa = d.s[k] + span * fa, sb = d.s[k] + span * fb, WS = (hw * 2) / nw;
      for (let c = 0; c < nw; c++) { const o0 = -hw + WS * c, [a0, a1] = row(RB, fa, o0, o0 + WS, 0.06, 0.06, rcol, RS), [b0, b1] = row(RB, fb, o0, o0 + WS, 0.06, 0.06, rcol, RS); RB.quad(a0, a1, b1, b0); }
      // its end runs on a little way under the junction: the two only met edge to edge, and the pale walk below blinked through the seam as a broken white line
      for (const [end, f, g] of [[u === 0 && cutA && SA === lo, fa, -0.6], [u === nl - 1 && cutB && SB === hi, fb, 0.6]]) if (end) for (let c = 0; c < nw; c++) {
        const o0 = -hw + WS * c, p = row(RB, f, o0, o0 + WS, 0.06, 0.06, rcol, RS), q = row(RB, f + g / span, o0, o0 + WS, 0.045, 0.045, rcol, RS); if (g < 0) RB.quad(q[0], q[1], p[1], p[0]); else RB.quad(p[0], p[1], q[1], q[0]);
      }
      for (const side of L.sw) {
        // the kerb stone stands up out of the gutter and the walk behind it is level with its top; both come down to the
        // road at a corner, and stay flat where another road's surface runs over them
        const free = (f) => { const i = f < 0.5 ? k : k + 1; const X = e.bridge ? 0 : crossed(e, side, d.x[k] + (d.x[k + 1] - d.x[k]) * f, d.z[k] + (d.z[k + 1] - d.z[k]) * f, d.nx[i] * side, d.nz[i] * side, hw); if (X < 2) over = 0; return X ? 0 : UP; };
        let over = 1; const xa = free(fa), xb = free(fb); if (over) continue;
        const ua = lite ? 0 : xa * Math.min(1, (sa - lo) / 1.4), ub = lite ? 0 : xb * Math.min(1, (hi - sb) / 1.4), up = ua > 0 || ub > 0; // (each end by itself, so it slopes down to nothing instead of stopping in a step)
        for (const [lo2, hi2, c, B, kd] of lay) {
          const o0 = side > 0 ? hw + lo2 : -hw - hi2, o1 = side > 0 ? hw + hi2 : -hw - lo2, lift = B === groundB ? 0.04 : kd === GK.kerb ? 0.045 : 0.035;
          const at = B === groundB ? null : [...strip(kd, hi2 - lo2, 1, hash(id * 1.3 + side)), side > 0 ? o0 : o1, side];
          const q = (i0, i1, l0, l1, nn) => { const [c0, c1] = row(B, fa, i0, i1, lift + l0 * ua, lift + l1 * ua, c, at, nn), [d0, d1] = row(B, fb, i0, i1, lift + l0 * ub, lift + l1 * ub, c, at, nn); B.quad(c0, c1, d1, d0); };
          if (kd === GK.kerb && up) { // face, rounded nose, top
            const f0 = side * (hw + lo2), f1 = side * (hw + lo2 + 0.025); side > 0 ? q(f0, f1, 0, 0.94, -1) : q(f1, f0, 0.94, 0, 1);
            side > 0 ? q(f1, o1, 0.94, 1, 0) : q(o0, f1, 1, 0.94, 0);
          } else q(o0, o1, 1, 1, 0);
        }
        if (up) { const at = strip(GK.walk, 2.2, 1, 0), bk = lay.at(-1)[1], g0 = side * (hw + bk), g1 = side * (hw + bk + 0.3), B = walkB, c = CURB; // the walk's back edge down into the lawn
          const [i0, i1, l0, l1] = side > 0 ? [g0, g1, 1, 0] : [g1, g0, 0, 1], [c0, c1] = row(B, fa, i0, i1, -0.02 + l0 * (ua + 0.055), -0.02 + l1 * (ua + 0.055), c, at), [d0, d1] = row(B, fb, i0, i1, -0.02 + l0 * (ub + 0.055), -0.02 + l1 * (ub + 0.055), c, at); B.quad(c0, c1, d1, d0); }
      }
      }
      if (deckB && e.bridge) bridgeSlab(deckB, e, d, k, FA, FB, span, -hw - (L.sw.includes(-1) ? lay.at(-1)[1] : 0) - 0.25, hw + (L.sw.includes(1) ? lay.at(-1)[1] : 0) + 0.25, t, pierSolid, runs);
      // markings (skipped inside junctions and on gravel and brick)
      if (lite || L.gravel || L.brick || e.cls === 'track') continue;
      const s0 = d.s[k], s1 = d.s[k + 1];
      if (s0 < trimA + 1 || s1 > e.len - trimB - 1) continue;
      const y0 = e.bridge ? Math.max(deckY(e, s0), terrainHeight(d.x[k], d.z[k])) + 0.085 : 0, y1 = e.bridge ? Math.max(deckY(e, s1), terrainHeight(d.x[k + 1], d.z[k + 1])) + 0.085 : 0;
      const at = (kk, o) => [d.x[kk] + d.nx[kk] * o, d.z[kk] + d.nz[kk] * o];
      const lanes = e.lf + e.lb, lw = e.width / Math.max(1, lanes), twoWay = e.lf > 0 && e.lb > 0;
      const c0 = (e.lb - e.lf) * lw / 2; // centre between the backward lanes (-o side) and the forward lanes
      const dash = (o, col, w = 0.12, len = 3, gap = 9) => {
        const Ls = s1 - s0 || 1;
        for (let a = Math.floor(s0 / gap) * gap; a < s1; a += gap) {
          const lo3 = Math.max(s0, a), hi3 = Math.min(s1, a + len); if (hi3 <= lo3) continue;
          const f0 = (lo3 - s0) / Ls, f1 = (hi3 - s0) / Ls, [ax, az] = at(k, o), [bx, bz] = at(k + 1, o);
          flat(markB, ax + (bx - ax) * f0, az + (bz - az) * f0, ax + (bx - ax) * f1, az + (bz - az) * f1, w, e.bridge ? y0 + (y1 - y0) * f0 : onRoad, y0 + (y1 - y0) * f1, col);
        }
      };
      const solid = (o, col, w = 0.11) => { const [ax, az] = at(k, o), [bx, bz] = at(k + 1, o); flat(markB, ax, az, bx, bz, w, e.bridge ? y0 : onRoad, y1, col); };
      if (twoWay && big && L.median) {
        // a raised concrete median down the middle (OSM median tag)
        const [p0, p1] = row(walkB, 0, c0 - 0.7, c0 + 0.7, 0.12, 0.12, CURB, strip(GK.kerb, 1.4)), [q0, q1] = row(walkB, 1, c0 - 0.7, c0 + 0.7, 0.12, 0.12, CURB, strip(GK.kerb, 1.4)); walkB.quad(p0, p1, q1, q0);
      } else if (twoWay && big) for (const o of [c0 - 0.13, c0 + 0.13]) solid(o, YELLOW);
      else if (twoWay && rural && e.cls !== 'service') dash(c0, YELLOW, 0.11, 3, 12); // county roads: a broken yellow centre line
      if ((big || lanes >= 3) && lanes >= 2) for (let li = 1; li < lanes; li++) { if (twoWay && li === e.lb) continue; dash(-e.width / 2 + li * lw, WHITE); }
      if (big || (rural && e.cls !== 'service')) for (const o of [hw - 0.35, -hw + 0.35]) solid(o, WHITE, 0.12);
    }
    // turn arrows from turn:lanes on the forward lanes, a little before the far junction
    if (!lite && e.turn && e.lf > 0 && !L.gravel && G.adj[e.b].length >= 3 && e.len > trimB + 30) {
      const ent = String(e.turn).split('|'), lanes = e.lf + e.lb, lw = e.width / Math.max(1, lanes);
      if (ent.length === e.lf) {
        const s = e.len - trimB - 12, p = pointOnEdge(e, s), q = pointOnEdge(e, s + 1), dx = q.x - p.x, dz = q.z - p.z, dl = Math.hypot(dx, dz) || 1;
        ent.forEach((v2, i) => {
          const kind = /left/.test(v2) ? 'left' : /right/.test(v2) ? 'right' : /through/.test(v2) ? 'through' : null; if (!kind) return;
          const o = -e.width / 2 + (e.lb + i + 0.5) * lw, x = p.x + (-dz / dl) * o, z = p.z + (dx / dl) * o;
          if (inTile(t, x, z)) arrow(x, z, dx / dl, dz / dl, kind, e.bridge ? p.y + 0.09 : onRoad);
        });
      }
    }
  }
  if (pierSolid) for (const r of runs.values()) flushRun(r, pierSolid);
  // junction polygons, crosswalks and stop lines at nodes in this tile
  const N = G.nodes;
  const zebra = (e, sA, sB, yy) => {
    const p0 = pointOnEdge(e, sA), p1 = pointOnEdge(e, sB), ux = p1.x - p0.x, uz = p1.z - p0.z, ul = Math.hypot(ux, uz) || 1, nx = -uz / ul, nz = ux / ul;
    for (let o = -e.width / 2 + 0.5; o <= e.width / 2 - 0.4; o += 1.1) flat(markB, p0.x + nx * o, p0.z + nz * o, p1.x + nx * o, p1.z + nz * o, 0.55, e.bridge ? yy(p0) : onRoad, yy(p1), WHITE);
  };
  // a convex polygon fanned from the node through a half-way ring, so it follows the ground on a slope
  const fan = (B, poly, x, z, yAt, lift, c, at) => {
    let dev = 0; const yc = yAt(x, z);
    for (let i = 0; i < poly.length; i++) { const [px, pz] = poly[i], [qx, qz] = poly[(i + 1) % poly.length], yp = yAt(px, pz); dev = Math.max(dev, Math.abs(yAt((x + px) / 2, (z + pz) / 2) - (yc + yp) / 2), Math.abs(yAt((px + qx) / 2, (pz + qz) / 2) - (yp + yAt(qx, qz)) / 2)); }
    if (dev > 0.03 && !lite) { // bumpy ground: more rings, and the long sides cut up
      const P = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5)); for (let u = 0; u < n; u++) P.push([p[0] + ((q[0] - p[0]) * u) / n, p[1] + ((q[1] - p[1]) * u) / n]); }
      let R = 0; for (const p of P) R = Math.max(R, Math.hypot(p[0] - x, p[1] - z)); const nr = Math.max(2, Math.ceil(R / 2.5)), c0 = B.v(x, yc + lift, z, 0, 1, 0, ...c, x, z, at); let prev = null;
      for (let u = 1; u <= nr; u++) {
        const f = u / nr, ring = P.map(([px, pz]) => { const hx = x + (px - x) * f, hz = z + (pz - z) * f; return B.v(hx, yAt(hx, hz) + lift, hz, 0, 1, 0, ...c, hx, hz, at); });
        for (let i = 0, n = ring.length; i < n; i++) { const j = (i + 1) % n; if (prev) B.quad(prev[i], prev[j], ring[j], ring[i]); else B.i.push(c0, ring[j], ring[i]); }
        prev = ring;
      }
      return;
    }
    const ctr = B.v(x, yc + lift, z, 0, 1, 0, ...c, x, z, at), mid = [], out = [];
    for (const [px, pz] of poly) {
      const hx = (x + px) / 2, hz = (z + pz) / 2;
      mid.push(B.v(hx, yAt(hx, hz) + lift, hz, 0, 1, 0, ...c, hx, hz, at)); out.push(B.v(px, yAt(px, pz) + lift, pz, 0, 1, 0, ...c, px, pz, at));
    }
    for (let s = 0, n = poly.length; s < n; s++) { const s1 = (s + 1) % n; B.i.push(ctr, mid[s1], mid[s]); B.quad(mid[s], mid[s1], out[s1], out[s]); }
  };
  const nodes = new Set(); for (const id of t.e) { const e = G.edges[id]; if (e) { nodes.add(e.a); nodes.add(e.b); } }
  for (const k of nodes) {
    if ((++nY & 7) === 0) yield;
    const x = N.x[k], z = N.z[k];
    if (!inTile(t, x, z)) continue;
    const J = junction(k); if (!J) continue;
    const adj = legs(k).filter((e) => !(e.flags & 1)); if (adj.length < 3) continue;
    const r = J.r, onBridge = adj.some((e) => e.bridge), yAt = onBridge ? () => N.y[k] : terrainHeight;
    let top = adj[0]; for (const e of adj) if (RANKC[e.cls] > RANKC[top.cls]) top = e;
    fan(roadB, J.poly, x, z, yAt, 0.07, lin(surfCol(top, roadLook(top, t))), strip(roadKind(top, roadLook(top, t)), 0, 1, hash(top.id * 1.7))); // a hair over the legs where a short leg's end falls inside the polygon
    if (deckB && onBridge && N.y[k] - terrainHeight(x, z) > 0.6) { // the slab's underside under a junction on a deck
      const yb = N.y[k] - (DECK_T[top.cls] || 0.9), P = J.poly, c = deckB.v(x, yb, z, 0, -1, 0, ...DECK_UNDER, 0, 0), ids = P.map(([px, pz]) => deckB.v(px, yb, pz, 0, -1, 0, ...DECK_UNDER, 0, 0));
      for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, cr = (P[i][0] - x) * (P[j][1] - z) - (P[i][1] - z) * (P[j][0] - x); if (cr > 0) deckB.i.push(c, ids[i], ids[j]); else deckB.i.push(c, ids[j], ids[i]); }
    }
    // sidewalk corners: the same polygon out to the back of each leg's sidewalk, under the road
    if (adj.some((e) => roadLook(e, t).sw.length)) {
      const ring = [[x, z]];
      for (const e of adj) { const s = J.trim.get(e.id) ?? r, at = e.a === k ? s : e.len - s, L = roadLook(e, t), o = e.width / 2 + (L.sw.length ? walkLayers(L, BIG.has(e.cls), C3).at(-1)[1] : 0); ring.push(stripAt(e, at, o), stripAt(e, at, -o)); }
      fan(walkB, hull(ring), x, z, yAt, 0.03, WALKC, strip(GK.corner));
    }
    // kerb stones round the corners, between one leg's sidewalk and the next one's
    if (!lite && !onBridge && adj.some((e) => roadLook(e, t).sw.length)) {
      const mouths = adj.map((e) => { const s = J.trim.get(e.id) ?? r, at = e.a === k ? s : e.len - s; return [stripAt(e, at, e.width / 2), stripAt(e, at, -e.width / 2), roadLook(e, t).sw.length]; }), hit = (p, m) => { const dx = m[1][0] - m[0][0], dz = m[1][1] - m[0][1], l = Math.hypot(dx, dz) || 1; return Math.abs((p[0] - m[0][0]) * dz - (p[1] - m[0][1]) * dx) / l < 0.35 && ((p[0] - m[0][0]) * dx + (p[1] - m[0][1]) * dz) / l > -0.4 && ((p[0] - m[0][0]) * dx + (p[1] - m[0][1]) * dz) / l < l + 0.4; };
      for (let i = 0; i < J.poly.length; i++) {
        const p = J.poly[i], q = J.poly[(i + 1) % J.poly.length], L2 = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L2 < 0.6 || mouths.some((m) => hit(p, m) && hit(q, m))) continue;
        if (!mouths.some((m) => m[2] && (hit(p, m) || hit(q, m)))) continue;
        let nx = (q[1] - p[1]) / L2, nz = -(q[0] - p[0]) / L2; if ((p[0] - x) * nx + (p[1] - z) * nz < 0) { nx = -nx; nz = -nz; }
        const at = strip(GK.kerb, 0.2, 1, hash(k + i)), P = [[p, 0], [q, 0], [q, 0.2], [p, 0.2]].map(([v, o]) => { const X2 = v[0] + nx * o, Z2 = v[1] + nz * o; return [X2, terrainHeight(X2, Z2) + (o ? 0.05 : 0.078), Z2]; });
        face(walkB, P, [0, 1, 0], CURB, at, [[0, 0], [0, L2], [0.2, L2], [0.2, 0]]);
      }
    }
    const ctrl = N.ctrl[k], core = coreAt(x, z);
    // painted crosswalks at signals, and on every leg in a town core
    if (lite || (!ctrl && !core)) continue;
    for (const e of adj) {
      const rr = J.trim.get(e.id) ?? r; if (e.len < rr + 8) continue;
      const fromA = e.a === k, dirIn = fromA ? e.lb > 0 : e.lf > 0; // traffic arrives at this node along e
      const yy = (p) => (e.bridge ? p.y : terrainHeight(p.x, p.z)) + 0.09;
      if ((ctrl === 1 || core) && roadLook(e, t).sw.length && !roadLook(e, t).brick) zebra(e, fromA ? rr + 0.6 : e.len - rr - 0.6, fromA ? rr + 3.6 : e.len - rr - 3.6, yy);
      if (lotB && !e.bridge && !roadLook(e, t).brick) for (const sd of roadLook(e, t).sw) { // the ribbed pads where a crosswalk meets the walk
        const P = [[0.24, 1.2], [0.24, 2.9], [0.86, 2.9], [0.86, 1.2]].map(([o, q]) => { const [px, pz] = stripAt(e, fromA ? rr + q : e.len - rr - q, sd * (e.width / 2 + o)); return [px, terrainHeight(px, pz) + 0.075, pz]; });
        face(lotB, P, [0, 1, 0], PAD, strip(GK.tactile), [[0, 0], [0, 1.7], [0.62, 1.7], [0.62, 0]]);
      }
      if (dirIn && ctrl) { // stop line across the lanes coming in
        const lanes = e.lf + e.lb, lw = e.width / Math.max(1, lanes), nIn = fromA ? e.lb : e.lf;
        const q = pointOnEdge(e, fromA ? rr + 4.2 : e.len - rr - 4.2), q2 = pointOnEdge(e, fromA ? rr + 4.7 : e.len - rr - 4.7);
        const tx = q.x - q2.x, tz = q.z - q2.z, tl = Math.hypot(tx, tz) || 1; // incoming travel direction
        const rx = -tz / tl, rz = tx / tl; // its right-hand side
        const oFar = e.lf > 0 && e.lb > 0 ? nIn * lw : e.width / 2, oNear = e.lf > 0 && e.lb > 0 ? 0.1 : -e.width / 2;
        flat(markB, q.x + rx * oNear, q.z + rz * oNear, q.x + rx * oFar, q.z + rz * oFar, 0.5, e.bridge ? yy(q) : onRoad, yy(q), WHITE);
      }
    }
  }
  // mapped mid-block / uncontrolled crossings (highway=crossing)
  if (!lite) for (const p of pointsOf(t, 'cw')) {
    const q = nearestEdge(p.x, p.z, 10); if (!q || q.e.cls === 'motor' || q.e.cls === 'trunk' || (q.e.flags & 1) || roadLook(q.e, t).gravel) continue;
    const e = q.e, ra = trimAt(e, e.a), rb = trimAt(e, e.b);
    if (q.s < ra + 0.5 || q.s > e.len - rb - 0.5) continue; // inside the junction polygon
    if ((q.s < ra + 5 && (G.nodes.ctrl[e.a] === 1 || coreAt(p.x, p.z))) || (q.s > e.len - rb - 5 && (G.nodes.ctrl[e.b] === 1 || coreAt(p.x, p.z)))) continue; // already painted at the junction
    zebra(e, Math.max(0, q.s - 1.5), Math.min(e.len, q.s + 1.5), (pp) => (e.bridge ? pp.y : terrainHeight(pp.x, pp.z)) + 0.09);
  }
}

// ---------- buildings ----------
const SIDING_TINTS = [0xf4f1e8, 0xe9e2cf, 0xc9d6df, 0xd6dccb, 0xb9c4ca, 0xe8d9b0, 0xd9c6b6, 0xa9b8a5, 0xf2efe6, 0xcfc3a7, 0x9fb0bf, 0xe6e6e6];
const ROOF_TINTS = [0x55504b, 0x3f3c3a, 0x6b4a3c, 0x4a4f55, 0x5d5a52, 0x6e6259, 0x3b4a44];
const BRICK_TINTS = [0xffffff, 0xf0e2da, 0xffe9d6, 0xe6d4cc, 0xd9cbc3];
// house colours by era (docs/references.md): painted Victorians, earthy Craftsman, pastel and brick-veneer ranches,
// greige-to-charcoal vinyl on newer two-storeys, white farmhouses
const STYLE_LOOK = {
  victorian: [[0x3e5c4a, 0x6b2f2f, 0xc9a24a, 0x4f6d8c, 0xe9dfc4, 0x7a5c8a, 0x8a9a6b, 0xb5523b, 0xd8cfa8, 0x2f4f5f], 0.2, [0x3f3c3a, 0x4a4f55, 0x5d3a33, 0x3b4a44]],
  cottage: [[0xf4f1e8, 0xe6e6e6, 0xf1e6b8, 0xc9d6df, 0xd6dccb, 0xe9e2cf], 0.05, ROOF_TINTS],
  foursquare: [[0xa9b08f, 0xc8b48a, 0x8c7a5b, 0xefe8d8, 0x9aa38a, 0xd6c3a0, 0x7d8b74, 0xb9a88a], 0.35, ROOF_TINTS],
  bungalow: [[0xa9b08f, 0xc8b48a, 0x8c7a5b, 0xefe8d8, 0x9aa38a, 0xd6c3a0, 0x7d8b74, 0xb9a88a], 0.2, ROOF_TINTS],
  ranch: [[0xd9e7d6, 0xcfe0ea, 0xf1e6b8, 0xf4f1e8, 0xe8d6cf, 0xc9d6df, 0xe2e2d6], 0.45, [0x55504b, 0x3f3c3a, 0x6b4a3c, 0x5d5a52]],
  modern2: [[0xcfc6b4, 0xb9b3a6, 0xd8d2c4, 0x9aa0a3, 0xf2efe6, 0x5c636a, 0x3f4a5a, 0xc4b59a], 0, [0x5a4e44, 0x4a4a4a, 0x6b5f52]],
  farmhouse: [[0xf4f4f0, 0xf4f4f0, 0xf4f4f0, 0xefe9d9, 0xdfe6e8], 0, [0x4a4f55, 0x3f3c3a, 0x6e6259]],
};
const NAMED_COL = { white: 0xf2f2ee, red: 0x9b3a2e, brown: 0x7a5236, grey: 0x9a9a96, gray: 0x9a9a96, beige: 0xd8cbaa, yellow: 0xe6d28a, blue: 0x6f8fb0, green: 0x6f8f62, black: 0x2b2b2b, tan: 0xc8b48a, cream: 0xefe6cc, maroon: 0x6b2f2f };
const tagCol = (v) => { if (!v) return null; const s = String(v).toLowerCase(); if (/^#[0-9a-f]{6}$/.test(s)) return parseInt(s.slice(1), 16); return NAMED_COL[s] ?? null; };
const BIGBOX = ['ValuMart', 'Bullseye', 'Hi-Vue', "Menardo's", 'Hobby Hut', "Cole's", 'Fairaway', 'Best Bye', 'Home Deport', 'Dollar Generic', 'Alde', 'Lowe-Down'];
function pointInPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], zi = pts[i + 1], xj = pts[j], zj = pts[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// outward normals per edge and the polygon pushed out by o (mitred corners)
function outline(pts) {
  const n = pts.length / 2; let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; }
  const N = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = pts[j * 2] - pts[i * 2], dz = pts[j * 2 + 1] - pts[i * 2 + 1], L = Math.hypot(dx, dz) || 1;
    N.push(area > 0 ? [dz / L, -dx / L] : [-dz / L, dx / L]);
  }
  const off = (o) => { const Q = []; for (let i = 0; i < n; i++) { const a = N[(i + n - 1) % n], b = N[i]; let mx = a[0] + b[0], mz = a[1] + b[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml; const k = o / Math.max(0.35, mx * b[0] + mz * b[1]); Q.push([pts[i * 2] + mx * k, pts[i * 2 + 1] + mz * k]); } return Q; };
  return { N, off };
}
// ---------- pitched roofs (houses, garages, sheds, barns, churches: the detailed tile and the far LOD share these) ----------
// The roof form: the OSM roof:shape when tagged, else the archetype's ('flat' = no pitched roof).
function roofForm(a, pitched, fp) {
  const RF = a.roofTag || '', HS = HOUSE[a.style];
  const form = /flat/.test(RF) ? 'flat' : /hip|pyram/.test(RF) ? 'hip' : /gambrel|mansard/.test(RF) ? 'gambrel' : /gable|saltbox|skillion/.test(RF) ? 'gable' : /dome|round|onion|cone/.test(RF) ? 'cone' : null;
  if (form) return form;
  return a.round && fp < 1500 && (a.area === 'rural' || a.area === 'industrial' || a.style === 'silo' || a.style === 'bin') ? 'cone' : !pitched && a.style !== 'barn' && a.style !== 'shed_big' ? 'flat' : a.style === 'barn' ? 'gambrel' : HS ? (a.style === 'ranch' && fp > 140 ? 'hip' : HS.roof) : 'gable';
}
// ridge height above the eaves for a roof `span` wide (wall to wall)
function roofRise(a, span) {
  const HS = HOUSE[a.style], pitch = HS ? HS.pitch : a.style === 'barn' ? 0.95 : a.style === 'shed_big' ? 0.22 : a.style === 'garage' ? 0.38 : a.style === 'shed' ? 0.45 : null;
  return pitch != null ? Math.max(0.6, Math.min(6.5, (span / 2) * pitch)) : Math.max(1.3, Math.min(3.6, span * 0.36));
}
const roofEave = (a) => (a.style === 'shed' || a.style === 'garage' ? 0.3 : 0.4); // how far the eaves reach past the walls
// The footprint cut into the rectangles its roofs sit on. House outlines are nearly all square-cornered (L, T, U, jogs) in
// the frame of their smallest bounding box: the outline's corners make a grid, and the biggest rectangles of inside cells
// (allowed to overlap, so an L gets two crossing gables) cover it. Returns [{ x, z, ax, az, hl, hw }] (centre, ridge
// direction, half length along the ridge and half width across it, at the walls), largest first, plus `rest`: the
// footprint area no roof covers (it gets a flat deck). null = no pitched roof fits (odd angled outlines): flat.
function roofParts(pts, cx, cz) {
  const n = pts.length / 2;
  let best = Infinity, ux = 1, uz = 0, fp = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; fp += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; }
  fp = Math.abs(fp) / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = pts[j * 2] - pts[i * 2], dz = pts[j * 2 + 1] - pts[i * 2 + 1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const ex = dx / L, ez = dz / L; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < n; k++) { const px = pts[k * 2] - cx, pz = pts[k * 2 + 1] - cz, u = px * ex + pz * ez, v = pz * ex - px * ez; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    const ar = (a1 - a0) * (b1 - b0); if (ar < best - 0.01) { best = ar; ux = ex; uz = ez; }
  }
  const vx = -uz, vz = ux, P = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) { const px = pts[k * 2] - cx, pz = pts[k * 2 + 1] - cz; P[k * 2] = px * ux + pz * uz; P[k * 2 + 1] = px * vx + pz * vz; }
  const part = (u0, u1, v0, v1) => { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, x = cx + ux * cu + vx * cv, z = cz + uz * cu + vz * cv, lu = (u1 - u0) / 2, lv = (v1 - v0) / 2; return lu >= lv ? { x, z, ax: ux, az: uz, hl: lu, hw: lv } : { x, z, ax: vx, az: vz, hl: lv, hw: lu }; };
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let k = 0; k < n; k++) { a0 = Math.min(a0, P[k * 2]); a1 = Math.max(a1, P[k * 2]); b0 = Math.min(b0, P[k * 2 + 1]); b1 = Math.max(b1, P[k * 2 + 1]); }
  const fill = fp / Math.max(1e-6, (a1 - a0) * (b1 - b0));
  const whole = () => { const r = [part(a0, a1, b0, b1)]; r.rest = 0; return r; };
  let square = true;
  for (let i = 0; i < n && square; i++) { const j = (i + 1) % n, du = P[j * 2] - P[i * 2], dv = P[j * 2 + 1] - P[i * 2 + 1], L = Math.hypot(du, dv); if (L > 0.8 && Math.min(Math.abs(du), Math.abs(dv)) / L > 0.17) square = false; }
  if (!square) return fill > 0.9 ? whole() : null; // a nearly-full box with a clipped corner still takes one roof
  const grid = (k0) => { const s = []; for (let k = 0; k < n; k++) s.push(P[k * 2 + k0]); s.sort((p, q) => p - q); const g = [[s[0]]]; for (let k = 1; k < s.length; k++) { if (s[k] - g[g.length - 1][g[g.length - 1].length - 1] < 0.6) g[g.length - 1].push(s[k]); else g.push([s[k]]); } return g.map((c) => c.reduce((p, q) => p + q, 0) / c.length); };
  const GU = grid(0), GV = grid(1), nu = GU.length - 1, nv = GV.length - 1;
  if (nu < 1 || nv < 1) return null;
  if (nu === 1 && nv === 1) return whole();
  if (nu > 10 || nv > 10) return fill > 0.9 ? whole() : null;
  const inC = [], cov = new Uint8Array(nu * nv), S = new Float32Array((nu + 1) * (nv + 1)), cellA = (i, j) => (GU[i + 1] - GU[i]) * (GV[j + 1] - GV[j]);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) inC[j * nu + i] = pointInPoly((GU[i] + GU[i + 1]) / 2, (GV[j] + GV[j + 1]) / 2, P) ? 1 : 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) S[(j + 1) * (nu + 1) + i + 1] = inC[j * nu + i] + S[j * (nu + 1) + i + 1] + S[(j + 1) * (nu + 1) + i] - S[j * (nu + 1) + i];
  const full = (i0, i1, j0, j1) => S[(j1 + 1) * (nu + 1) + i1 + 1] - S[j0 * (nu + 1) + i1 + 1] - S[(j1 + 1) * (nu + 1) + i0] + S[j0 * (nu + 1) + i0] === (i1 - i0 + 1) * (j1 - j0 + 1);
  const out = [];
  while (out.length < 4) {
    let bA = 0, bR = null;
    for (let i0 = 0; i0 < nu; i0++) for (let i1 = i0; i1 < nu; i1++) for (let j0 = 0; j0 < nv; j0++) for (let j1 = j0; j1 < nv; j1++) {
      const w = GU[i1 + 1] - GU[i0], d = GV[j1 + 1] - GV[j0], A = w * d;
      if (A <= bA || Math.min(w, d) < 2.2 || !full(i0, i1, j0, j1)) continue;
      let fresh = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!cov[j * nu + i]) fresh += cellA(i, j);
      if (fresh < 3) continue;
      bA = A; bR = [i0, i1, j0, j1];
    }
    if (!bR) break;
    const [i0, i1, j0, j1] = bR; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cov[j * nu + i] = 1;
    out.push(part(GU[i0], GU[i1 + 1], GV[j0], GV[j1 + 1]));
  }
  if (!out.length) return null;
  let rest = 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (inC[j * nu + i] && !cov[j * nu + i]) rest += cellA(i, j);
  out.rest = rest;
  return out;
}
// a flat convex polygon, its normal worked out and turned towards `hint`
function poly(B, P, hint, tint, at, uv) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return;
  nx /= l; ny /= l; nz /= l;
  const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const id = P.map((p, k) => B.v(p[0], p[1], p[2], nx, ny, nz, tint[0], tint[1], tint[2], uv[k][0], uv[k][1], B.f ? at : at[0], at[1]));
  for (let k = 1; k + 1 < id.length; k++) { if (flip) B.i.push(id[0], id[k + 1], id[k]); else B.i.push(id[0], id[k], id[k + 1]); }
}
const ROOF_T = 0.16; // roof slab thickness
// One pitched roof over a rectangle part (roofParts): eaves `oh` past the walls all round, as a closed slab (shingled top,
// soffit underneath, fascia boards round the edge) so it reads solid from below, and gable ends in the wall texture.
// lite (far LOD): the same shape, top and gable ends only. Returns the eave height.
function roofSlab(B, p, form, top, rise, oh, L) {
  const { ax, az, hl, hw } = p, bx = -az, bz = ax, s = rise / hw;
  const W = (pu, pv, y) => [p.x + ax * pu + bx * pv, y, p.z + az * pu + bz * pv];
  const sl = Math.sqrt(1 + s * s), ue = hl + oh, ve = hw + oh, ye = top - s * oh;
  const tops = [], ends = [];
  if (form === 'hip') {
    const rh = Math.max(0, hl - hw), yr = top + rise;
    for (const sg of [-1, 1]) {
      tops.push({ P: [[-ue, sg * ve, ye], [ue, sg * ve, ye], [rh, 0, yr], [-rh, 0, yr]], uv: (q) => [q[0], (ve - Math.abs(q[1])) * sl] });
      tops.push({ P: [[sg * ue, -ve, ye], [sg * ue, ve, ye], [sg * rh, 0, yr]], uv: (q) => [q[1], (ue - Math.abs(q[0])) * sl] });
    }
  } else {
    const prof = form === 'gambrel' ? [[0.18, 0.62], [0.5, 1], [0.82, 0.62]] : [[0.5, 1]];
    const s0 = (prof[0][1] * rise) / (prof[0][0] * 2 * hw), y0 = top - s0 * oh;
    const PV = [[-ve, y0], ...prof.map(([f, r]) => [-hw + f * 2 * hw, top + r * rise]), [ve, y0]];
    let acc = 0;
    for (let i = 0; i + 1 < PV.length; i++) {
      const [va, ya] = PV[i], [vb, yb] = PV[i + 1], a0 = acc; acc += Math.hypot(vb - va, yb - ya);
      tops.push({ P: [[-ue, va, ya], [ue, va, ya], [ue, vb, yb], [-ue, vb, yb]], uv: (q) => [q[0], q[1] === va ? a0 : acc], eave: i === 0 ? -1 : i + 2 === PV.length ? 1 : 0 });
    }
    ends.push(PV);
  }
  const at3 = (q, dy = 0) => W(q[0], q[1], q[2] + dy);
  for (const f of tops) poly(B, f.P.map((q) => at3(q)), [0, 1, 0], L.rt, L.SH, f.P.map(f.uv));
  if (!L.lite) {
    for (const f of tops) poly(B, f.P.map((q) => at3(q, -ROOF_T)), [0, -1, 0], L.soffit, L.pl, f.P.map((q) => [q[0] / 4, q[1] / 4]));
    // fascia: the eave edges (and the rakes of a gable)
    const fas = (q0, q1, hint) => poly(B, [at3(q0, -ROOF_T), at3(q1, -ROOF_T), at3(q1), at3(q0)], hint, L.fascia, L.pl, [[0, 0], [1, 0], [1, 0.05], [0, 0.05]]);
    if (form === 'hip') {
      for (const sg of [-1, 1]) { fas([-ue, sg * ve, ye], [ue, sg * ve, ye], [bx * sg, 0, bz * sg]); fas([sg * ue, -ve, ye], [sg * ue, ve, ye], [ax * sg, 0, az * sg]); }
    } else {
      const PV = ends[0];
      for (const sg of [-1, 1]) {
        const e = sg < 0 ? PV[0] : PV[PV.length - 1]; fas([-ue, e[0], e[1]], [ue, e[0], e[1]], [bx * sg, 0, bz * sg]);
        for (let i = 0; i + 1 < PV.length; i++) fas([sg * ue, PV[i][0], PV[i][1]], [sg * ue, PV[i + 1][0], PV[i + 1][1]], [ax * sg, 0, az * sg]);
      }
    }
  }
  // gable ends: the wall carried up under the roof (from the wall top to the roof's underside)
  if (ends.length) {
    const PV = ends[0], G = [[-hw, top], ...PV.slice(1, -1).map(([v, y]) => [v, y - ROOF_T]), [hw, top]];
    // (an attic window under the ridge when there's room; two on a wide gable)
    const attic = L.attic && rise > 2.1 && form !== 'hip', nb = Math.ceil(2 * hw / 9.9), bw = 2 * hw / nb, sh = Math.min(6.3, rise), A = attic ? at(L.surf, ST.attic, L.seed, L.trim, bw, sh, 1, nb) : at(L.surf, 0, L.seed, 0);
    for (const sg of [-1, 1]) poly(B, G.map(([v, y]) => W(sg * hl, v, y)), [ax * sg, 0, az * sg], L.wall, A, G.map(([v, y]) => (attic ? [(v + hw) / bw, (y - top) / sh] : [v + hw, y - L.baseY])));
  }
  return form === 'hip' ? ye : top - ((form === 'gambrel' ? 0.62 / 0.36 : 1) * rise / hw) * oh;
}
// a projecting band round the building (ledge or cornice); with a parapet it also caps the roof edge
function band(B, pts, ol, y0, y1, o, tint, at, parapet = 0) {
  const S = B.f ? 1 : 4, n = pts.length / 2, Q = ol.off(o), P = parapet ? ol.off(-parapet) : null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, nn = ol.N[i];
    const w0 = [pts[i * 2], pts[i * 2 + 1]], w1 = [pts[j * 2], pts[j * 2 + 1]], q0 = Q[i], q1 = Q[j], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
    if (L < 0.05) continue;
    face(B, [[q0[0], y0, q0[1]], [q1[0], y0, q1[1]], [q1[0], y1, q1[1]], [q0[0], y1, q0[1]]], [nn[0], 0, nn[1]], tint, at, [[0, 0], [L / S, 0], [L / S, (y1 - y0) / S], [0, (y1 - y0) / S]]);
    face(B, [[w0[0], y0, w0[1]], [w1[0], y0, w1[1]], [q1[0], y0, q1[1]], [q0[0], y0, q0[1]]], [0, -1, 0], tint.map((c) => c * 0.7), at, [[0, 0], [L / S, 0], [L / S, 0.1], [0, 0.1]]);
    const i0 = P ? P[i] : w0, i1 = P ? P[j] : w1;
    face(B, [[i0[0], y1, i0[1]], [i1[0], y1, i1[1]], [q1[0], y1, q1[1]], [q0[0], y1, q0[1]]], [0, 1, 0], tint, at, [[0, 0], [L / S, 0], [L / S, 0.1], [0, 0.1]]);
    if (P) face(B, [[i0[0], y0, i0[1]], [i1[0], y0, i1[1]], [i1[0], y1, i1[1]], [i0[0], y1, i0[1]]], [-nn[0], 0, -nn[1]], tint.map((c) => c * 0.85), at, [[0, 0], [L / S, 0], [L / S, (y1 - y0) / S], [0, (y1 - y0) / S]]);
  }
}
// a glowing strip or quad for the night-life material: kind 0 porch lamp, 1 window, 2 Christmas bulbs, 3 neon
function glowQuad(B, P, n, col, kind, ph, uLen = 1) {
  const U = [[0, 0], [uLen, 0], [uLen, 1], [0, 1]];
  const id = P.map((p, k) => B.v(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], U[k][0], U[k][1], kind, ph));
  B.quad(id[0], id[1], id[2], id[3]);
}
const AWNING = [0x9e2a2b, 0x2f5d3a, 0x1f3a5f, 0x5c1f2e, 0xc9a66b, 0x222222, 0x8a5a2b, 0x2a6f75].map(lin);
const DOORS = [0x7a1f1f, 0x1f3550, 0x2b4a2e, 0x3b2a1f, 0xe9e4d8, 0x111111, 0x6b5a2a].map(lin);
const TRIM = lin(0xf2efe8), CONCRETE = lin(0x9d9a93), WOOD = lin(0x8a7560), GDOOR = lin(0xe9e6de), FIXTURE = lin(0xe8e2d0);
const LANDMARK = /Figge|Conservatory|River Center|Union Station|Freight House|Adler|Blackhawk|Kahl|Putnam/;
const PADROAD = new Set(['primary', 'secondary', 'tertiary', 'trunk']);

const UV4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
// What kind of building a footprint is and what it's clad in: the detailed tile and the far one share this, so a house
// keeps its colour and windows when the detail comes in. rec: the tile's building record, a: its archetype (areas.js).
function wallSpec(rec, a, seed, fp, cx, cz, sloped) {
  const [, , hgt, pitched, style, name, kind = 0] = rec, dist = district(cx, cz), HS = HOUSE[a.style];
  // facade
  let cell = STYLE_CELL[style] || 'plain';
  if (cell === 'brick') cell = dist === 'village' ? 'brick2' : hash(seed) < 0.3 ? 'brick3' : 'brick';
  if (cell === 'glass' && hash(seed + 1) < 0.45) cell = 'office';
  if (a.area === 'core' && !sloped && kind !== 1 && kind !== 2 && cell !== 'glass' && cell !== 'office') { const r = hash(seed + 12); cell = dist === 'village' ? 'brick2' : r < 0.45 ? 'brick' : r < 0.68 ? 'brick2' : r < 0.88 ? 'brick3' : 'stone'; }
  if (a.area === 'strip' && !sloped && cell === 'brick') cell = hash(seed + 12) < 0.5 ? 'stucco' : 'brick3';
  if (/church|cathedral|chapel|temple/i.test(name) || kind === 2) cell = 'church';
  if (kind === 1) cell = 'ramp';
  else if (kind === 3) cell = 'brick3';
  else if (kind === 4) cell = 'metal';
  if (/Figge|Conservatory/.test(name)) cell = 'glass';
  else if (/River Center/.test(name)) cell = 'office';
  else if (/Union Station|Freight House|Adler|Blackhawk|Kahl|Putnam/.test(name)) cell = 'brick2';
  const SL = STYLE_LOOK[a.style];
  // towns with the detailed houses (houses.js): mostly siding (the Quad Cities' small towns are frame houses), 3D windows
  const HR = HS && fp < 420 ? houseRegion(cx, cz) : null;
  if (SL) cell = hash(seed + 13) < (HR ? Math.min(SL[1], 0.2) : SL[1]) ? (a.style === 'ranch' && hash(seed + 14) < 0.5 ? 'brick3' : 'brick') : 'siding';
  if (a.style === 'barn' || a.style === 'silo') cell = 'plain';
  else if (a.style === 'shed_big' || a.style === 'bin') cell = 'metal';
  else if (a.style === 'shed') cell = 'siding';
  else if (a.style === 'garage' || (!a.style && pitched && hgt < 4.2)) cell = 'garage';
  // OSM wall material wins
  const mt = String(a.mat || '').toLowerCase();
  if (mt && kind !== 1 && !LANDMARK.test(name)) cell = /brick/.test(mt) ? (cell.startsWith('brick') ? cell : 'brick') : /stone|lime|sand/.test(mt) ? 'stone' : /glass/.test(mt) ? 'glass' : /metal|steel|alum/.test(mt) ? 'metal' : /plaster|stucco/.test(mt) ? 'stucco' : /wood|vinyl|timber|siding/.test(mt) ? 'siding' : cell;
  const house = HS ? fp < 420 : pitched && hgt >= 4.2 && hgt < 12 && fp < 320 && (cell === 'siding' || cell.startsWith('brick'));
  const bigBox = a.area === 'strip' && !sloped && fp > 2500 && kind !== 1;
  const store = !sloped && !bigBox && kind !== 1 && kind !== 2 && kind !== 3 && !LANDMARK.test(name) && hgt >= 4 && hgt < 32 && (!name || kind === 5 || a.shop)
    && ((a.area === 'core' && (style === 0 || style === 1 || cell.startsWith('brick') || cell === 'stone') && hash(seed + 2) < 0.75) || style === 4 || kind === 5 || (a.area === 'strip' && !!a.shop));
  let tint = [1, 1, 1];
  if (SL && cell === 'siding') tint = lin(pick(SL[0], seed + 3));
  else if (cell === 'siding' || cell === 'garage') tint = lin(SIDING_TINTS[Math.floor(hash(seed + 3) * SIDING_TINTS.length)]);
  else if (cell.startsWith('brick')) tint = lin(BRICK_TINTS[Math.floor(hash(seed + 4) * BRICK_TINTS.length)]);
  else if (cell === 'stucco') tint = lin([0xffffff, 0xf3e9d8, 0xe9e4da, 0xf5efe1][Math.floor(hash(seed + 5) * 4)]);
  if (a.style === 'barn') tint = lin(hash(seed + 3) < 0.85 ? 0x9b2d20 : 0xe8e4da);
  else if (a.style === 'shed_big') tint = lin(pick([0xd8d8d4, 0xb8bcbf, 0x9b2d20, 0xd9cfb6, 0xe8e8e2], seed + 3));
  else if (a.style === 'silo') tint = lin(hash(seed + 3) < 0.3 ? 0x2a4a7e : 0xcfcabd); // blue glass-lined Harvestore or concrete stave
  const tc = tagCol(a.col); if (tc != null && cell !== 'glass' && cell !== 'ramp') tint = lin(tc);
  const D2 = { cell, bigBox, SL, seed, year: a.year || (a.area === 'core' ? 1905 : a.area === 'strip' ? 1978 : 1955), area: a.area, style: a.style, fp, hgt, sloped, house, store, tint, own: tc != null, shed: a.style === 'garage' || a.style === 'shed' || a.style === 'shed_big' || a.style === 'barn', kind: a.area === 'industrial' && cell.startsWith('brick') ? 'loft' : '' };
  D2.old = D2.year < 1950 && !sloped; D2.whole = hgt > 15 || hash(seed + 151) < 0.3 || !D2.old;
  const m = Math.max(...tint); if (m > 0.62) D2.tint = tint.map((c) => c * 0.62 / m + c * 0.0); // (a sunlit white wall still shows its boards and joints)
  return D2;
}
// where a house's front door and garage doors go on its street wall
function houseFront(HS, best, seed, own) { // (own: a house you can buy comes with a garage, so it gets one built on wherever it fits)
  const gar = ((HS && HS.garage) || own) && best.L > 7.5 ? (HS?.garage === 2 || best.L > 12 ? 2 : 1) : 0, gw = gar === 2 ? 4.9 : 2.6, gEnd = hash(seed + 34) < 0.5 ? 0 : 1; // garage at the start or the end of the front wall
  const df = gar ? (gEnd ? 0.25 : 0.75) : 0.3 + hash(seed + 32) * 0.4, dS = best.L * df;
  return { i: best.i, gar, gw, gEnd, df, dS, gS: gar ? (gEnd ? best.L - 0.6 - gw / 2 : 0.6 + gw / 2) : -1 };
}
// how far (x, z) is from an outline
function nearPoly(x, z, p) {
  let b = 1e9; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l)); b = Math.min(b, Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z)); }
  return b;
}
// Where a building with homes or garages to buy in it gets their doors, if it hasn't its own there: [{ kind, W, s, w }],
// and W.cuts = the stretches of wall kept free of windows for them (facade.js). shop: the wall that's all shop front.
function ownDoors(props, walls, HF, shop, has, touching) { // (has: a garage building, with its own big door already)
  const out = [], hit = (W, a, b) => (W.cuts || []).some((c) => a < c.b && b > c.a) || (HF && HF.i === W.i && a < HF.dS + 5 && b > HF.dS - 5) || (HF?.gar && HF.i === W.i && a < HF.gS + HF.gw / 2 + 0.6 && b > HF.gS - HF.gw / 2 - 0.6), take = (W, s, half, h) => (W.cuts ||= []).push({ a: s - half, b: s + half, h });
  for (const p of props) {
    const fx = -Math.sin(p.h), fz = -Math.cos(p.h); let F = null;
    // (a shop front has a door in every bay; a flat's own street door or a garage takes over a whole bay of it)
    const shopW = (W) => (W === shop || W.street) && W.L > 3, bay = (W) => W.L / Math.max(1, Math.round(W.L / 6)), snap = (W, s) => { const b = bay(W), i = Math.max(0, Math.min(Math.round(W.L / b) - 1, Math.floor(s / b))); return (i + 0.5) * b; };
    const hw = HF && walls[HF.i], ok = hw && hw.ox * fx + hw.oz * fz > 0.4 && Math.hypot(hw.x0 + hw.ux * HF.dS - p.x, hw.z0 + hw.uz * HF.dS - p.z) < 10.5; // (the house's front door is by the listing's spot)
    if (!ok) {
      for (const W of walls) { if (!W.L || W.L < 1.8 || W.party) continue; let t = Math.max(0.95, Math.min(W.L - 0.95, (p.x - W.x0) * W.ux + (p.z - W.z0) * W.uz)); if (shopW(W)) t = snap(W, t); const d = Math.hypot(W.x0 + W.ux * t - p.x, W.z0 + W.uz * t - p.z); if (W.ox * fx + W.oz * fz > 0.5 && d < (shopW(W) ? 7 : 5) && (!F || d < F.d)) F = { W, s: t, d }; }
      if (F && !hit(F.W, F.s - 0.9, F.s + 0.9)) { take(F.W, F.s, shopW(F.W) ? bay(F.W) / 2 - 0.05 : 0.95, 2.9); out.push({ kind: 'front', W: F.W, s: F.s, w: 0.96 }); }
    }
    const hm = has && [(has.x0 + has.x1) / 2, (has.z0 + has.z1) / 2]; if (!p.car || HF?.gar || (hm && [p.car, [p.x, p.z]].every((q) => Math.hypot(hm[0] - q[0], hm[1] - q[1]) < 21))) continue;
    let G = null; const [cx, cz] = p.car;
    for (const W of walls) {
      if (!W.L || W.L < 3.3 || W.party) continue;
      const sw = shopW(W), w = Math.min(3.3, (sw ? bay(W) : W.L) - 0.7), e = w / 2 + 0.35, t0 = (cx - W.x0) * W.ux + (cz - W.z0) * W.uz;
      for (const o of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6]) {
        let s = Math.max(e, Math.min(W.L - e, t0 + (sw ? o * 4 : o))); if (sw) s = snap(W, s); const x = W.x0 + W.ux * s, z = W.z0 + W.uz * s, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz), q = (dx * W.ox + dz * W.oz) / (d || 1);
        if (d > 24 || q < 0.35 || hit(W, s - w / 2 - 0.35, s + w / 2 + 0.35)) continue;
        if ([2, 4.5, 7].some((k) => [-1.2, 1.2].some((l) => touching(x + W.ox * k + W.ux * l, z + W.oz * k + W.uz * l, -1)))) continue;
        const sc = d + (1 - q) * 6 + (sw ? 4 : 0); if (!G || sc < G.sc) G = { W, s, w, sc };
      }
    }
    if (G) { take(G.W, G.s, shopW(G.W) ? bay(G.W) / 2 - 0.05 : G.w / 2 + 0.35, 3.4); out.push({ kind: 'gar', W: G.W, s: G.s, w: G.w }); }
  }
  return out;
}
function* buildBuildings(t, B, boxes, foot, SB, GB, junk, X) { // a generator: yields every few buildings (stream.js spreads a tile over frames)
  const { glowB, litB, namesB, newK, bigBoxes, yards, dealers, has } = X, doors = X.doors || [];
  const PR = X.doors ? propsNear(t.ox, t.oz, t.ox + TILE, t.oz + TILE) : [], note = (d) => { if (PR.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < 45)) noteDoor(d); }; // (a property's own door is the one that opens: propcut.js)
  // every footprint up front (yard props must not land inside a neighbour's house)
  const fps = t.b.map((rec) => { const rel = rec[0], p = new Float32Array(rel.length); let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < rel.length; i += 2) { p[i] = rel[i] + t.ox; p[i + 1] = rel[i + 1] + t.oz; a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]); } return { p, a, b, c, d }; });
  const touching = (x, z, me) => { for (let k = 0; k < fps.length; k++) { const f = fps[k]; if (k !== me && x > f.a && x < f.b && z > f.c && z < f.d && pointInPoly(x, z, f.p)) return true; } return false; };
  const occupied = (x, z, r) => fps.some((f) => x > f.a - r && x < f.b + r && z > f.c - r && z < f.d + r && (pointInPoly(x, z, f.p) || pointInPoly(x + r, z, f.p) || pointInPoly(x - r, z, f.p) || pointInPoly(x, z + r, f.p) || pointInPoly(x, z - r, f.p)));
  const one = (rec, bi) => {
    const [, baseY, hgt, pitched, style, name, kind = 0] = rec;
    const pts = fps[bi].p, n = pts.length / 2; if (n < 3) return;
    let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += pts[i * 2]; cz += pts[i * 2 + 1]; } cx /= n; cz /= n;
    const seed = t.tx * 7919 + t.tz * 104729 + bi * 31;
    if (rec.arch?.canopy) { canopy(B, glowB, pts, cx, cz, baseY, baseY + hgt, seed, junk, X); return; } // no footprint: you can stand under it
    foot.push(pts);
    let a = rec.arch || { area: 'res' };
    if (hangarIn(pts, pointInPoly)) a = { ...a, style: 'shed_big', area: 'industrial', shop: null }; // an airport hangar you can own
    const dist = district(cx, cz), HS = HOUSE[a.style];
    let area2 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area2 += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; }
    const fp = Math.abs(area2) / 2;
    // roof form (the OSM roof:shape when tagged, else the archetype's) and the rectangles a pitched roof sits on
    let form = roofForm(a, pitched, fp);
    const sloped = form !== 'flat'; // what kind of building it is (shops, cornices, ...): a pitched one even if its roof falls back to flat
    const parts = sloped && form !== 'cone' ? roofParts(pts, cx, cz) : null;
    if (!parts && form !== 'cone') form = 'flat';
    const D2 = wallSpec(rec, a, seed, fp, cx, cz, sloped), { cell, house, bigBox, store, tint, SL } = D2;
    const pl = PLAIN, yb = baseY - (rec[7]?.deep || 2.5), top = baseY + hgt, garage = a.style === 'garage', farm = a.area === 'rural', ind = a.area === 'industrial' && !sloped && fp > 400;
    const K = look(D2), R = at('membrane', 0, 0, 0), SH = at('shingle', 0, 0, 0);
    if (a.style === 'barn') { K.surf = 'siding'; K.tint = tint; }
    // walls: which way each faces, whether it's against a neighbour (no windows there) or on a street (shop fronts)
    const walls = [];
    for (let i = 0; i < n; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[((i + 1) % n) * 2], z1 = pts[((i + 1) % n) * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) { walls.push({ L: 0 }); continue; }
      let ox = (z1 - z0) / L, oz = -(x1 - x0) / L; // one of the two normals; flip so it points out
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (pointInPoly(mx + ox * 0.3, mz + oz * 0.3, pts)) { ox = -ox; oz = -oz; }
      const W = { x0, z0, x1, z1, L, ux: (x1 - x0) / L, uz: (z1 - z0) / L, ox, oz, i, street: false, party: false };
      if (L > 2 && !X.lite) { W.party = touching(mx + ox * 0.9, mz + oz * 0.9, bi); if (!W.party && D2.old | store && L > 4) { const e = nearestEdge(mx + ox * 7, mz + oz * 7, 17, (e) => e.cls !== 'service' && e.cls !== 'track' && e.cls !== 'motor'); W.street = !!e && (e.x - mx) * ox + (e.z - mz) * oz > 2; } }
      walls.push(W);
      if (L > 0.5) { const bx = makeBox(mx - ox * 0.6, mz - oz * 0.6, ox, oz, 0.6, L / 2 + 0.05, yb, top - yb + (sloped ? 1.5 : 0)); if (sloped) bx.walk = top; boxes.push(bx); } // (walk: you can step off the eaves)
    }
    // the wall that faces the street (shop signs, awnings, front doors, porches, garage doors, barn doors)
    let best = null, road = null;
    if (store || house || garage || bigBox || farm || ind || a.area === 'strip') {
      road = nearestEdge(cx, cz, garage || ind ? 60 : 80, garage || ind ? null : (e) => e.cls !== 'service' && e.cls !== 'track');
      if (road) {
        let bd = 0.3;
        for (const W of walls) {
          if (W.L < (house ? 4 : garage ? 2.5 : 5)) continue;
          const tx = road.x - (W.x0 + W.x1) / 2, tz = road.z - (W.z0 + W.z1) / 2, tl = Math.hypot(tx, tz) || 1, d = (W.ox * tx + W.oz * tz) / tl;
          if (d > bd) { bd = d; best = W; }
        }
      }
    }
    if (store && best) { best.street = true; best.party = false; }
    const mine = PR.length ? PR.filter((p) => nearPoly(p.x, p.z, pts) < 5) : [];
    const HF = house && best ? houseFront(HS, best, seed, mine.some((p) => p.car)) : null; // where its door and garage doors go (no windows there)
    const made = mine.length ? ownDoors(mine, walls, HF, store && best, garage && road ? best : null, touching) : null; // (a property's front door and garage door, on walls that have none: planned here, so no window is cut by them)
    const bays = drawWalls(B, D2, K, walls, baseY, top, HF, false);
    for (const d of made || []) {
      const W = d.W, x = W.x0 + W.ux * d.s, z = W.z0 + W.uz * d.s, y = Math.max(baseY, terrainHeight(x + W.ox * 1.5, z + W.oz * 1.5)), big = !house && top - y > 4.6;
      const bx = (o, half, dep, y0, y1, c, s0 = 0) => obox(B, x + W.ux * s0 + W.ox * o, z + W.uz * s0 + W.oz * o, W.ux, W.uz, half, dep, y0, y1, c, pl);
      if (d.kind === 'gar') {
        const h = big ? 2.9 : Math.min(2.35, top - y - 0.4), c = big ? lin(0x7c858c) : GDOOR, tr = big ? lin(0x4a4f55) : TRIM; if (h < 1.9) continue;
        bx(0.04, d.w / 2, 0.04, y, y + h, c); leaf(B, W, d.s, d.w - 0.06, y, y + h - 0.03, 0.085, c, big ? 'dock' : 'garage', K.seed);
        for (const k of [-1, 1]) bx(0.055, 0.08, 0.055, y, y + h, tr, k * (d.w / 2 + 0.08)); bx(0.055, d.w / 2 + 0.16, 0.055, y + h, y + h + 0.18, tr);
        if (big) for (const k of [-1, 1]) bx(0.32, 0.09, 0.09, y - 0.3, y + 0.95, lin(0xe0b416), k * (d.w / 2 + 0.3)); // (bollards at the corners)
        bx(1.1, d.w / 2 + 0.25, 1.1, y - 1, y + 0.012, CONCRETE); // the apron
        doors.push({ x: x + W.ox * 1.6, z: z + W.oz * 1.6, r: d.w / 2 + 0.2, car: true }); note({ kind: 'gar', big, x, z, nx: W.ox, nz: W.oz, y, w: d.w, h, b: seed });
      } else {
        const c = DOORS[Math.floor(hash(seed + 33 + d.s) * DOORS.length)], h = 2.15, f = 0.06;
        bx(0.03, 0.64, 0.03, y + f, y + f + h + 0.16, TRIM); bx(0.06, 0.48, 0.03, y + f, y + f + h, c); leaf(B, W, d.s, 0.96, y + f, y + f + h, 0.095, c, 'door', K.seed);
        bx(0.45, 0.8, 0.45, y - 0.5, y + f, CONCRETE); if (big) { bx(0.5, 0.95, 0.5, y + 2.72, y + 2.84, lin(0x3b4046)); bx(0.52, 0.93, 0.5, y + 2.84, y + 2.88, TRIM); } // the step; a flat canopy
        doors.push({ x: x + W.ox * 1.1, z: z + W.oz * 1.1, r: 1.2 }); note({ kind: 'front', x, z, nx: W.ox, nz: W.oz, y: y + f, w: 0.96, h, col: c, dep: 0.9, b: seed });
      }
    }
    // each shop front's door (0.715 along its bay, surfaces.js): kept clear of props
    for (const b of bays) { const W = walls[b.wall], q = b.s0 + b.bay * 0.715; doors.push({ x: W.x0 + W.ux * q + W.ox * 1.1, z: W.z0 + W.uz * q + W.oz * 1.1, r: 1.2 }); note({ kind: 'front', shop: 1, x: W.x0 + W.ux * q, z: W.z0 + W.uz * q, nx: W.ox, nz: W.oz, y: baseY, w: 1.5, h: 2.62, b: seed }); }
    const ol = outline(pts);
    const label = name ? displayName(name) : '';
    const real = realOnly(cx, cz); // a 1:1 town (Geneseo): real names only, no made-up signs or ads
    // a mod shop's roll-up door on this wall (modshop.js puts it there): the stretch of wall it takes, door and frame plus
    // a little (awnings, the shop's name board and a blade sign used to hang across the opening)
    const shopSpans = [];
    if (store && best) {
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L;
      for (const [, x, z] of MODSHOP_DOORS) {
        const dx = x - best.x0, dz = z - best.z0, s = dx * ux + dz * uz;
        if (Math.abs(dx * best.ox + dz * best.oz) < 1 && s > -3 && s < best.L + 3) shopSpans.push([s - 2.7, s + 2.7]);
      }
    }
    const clearOfShop = (a, b) => !shopSpans.some(([p, q]) => a < q && b > p);
    // canvas awnings over each shop front (the store texture repeats three 6 m shops)
    if (store && best) {
      const ux = best.ux, uz = best.uz;
      for (const b of bays) {
        if (b.wall !== best.i) continue; const k = Math.round(b.s0), s0 = b.s0 + 0.3, s1 = b.s0 + b.bay - 0.3;
        if (s1 - s0 < 2 || hash(seed + k * 13) > 0.55 || !clearOfShop(s0, s1)) continue;
        const tn = AWNING[Math.floor(hash(seed + k * 17) * AWNING.length)], dk = tn.map((c) => c * 0.55);
        const P = (sa, out, y) => [best.x0 + ux * sa + best.ox * out, baseY + y, best.z0 + uz * sa + best.oz * out];
        const d = 1.35, nt = [best.ox * 0.35, 0.94, best.oz * 0.35];
        face(B, [P(s0, 0.02, 3.2), P(s1, 0.02, 3.2), P(s1, d, 2.7), P(s0, d, 2.7)], nt, tn, pl, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        face(B, [P(s0, 0.02, 3.19), P(s1, 0.02, 3.19), P(s1, d, 2.69), P(s0, d, 2.69)], [-nt[0], -nt[1], -nt[2]], dk, pl, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        face(B, [P(s0, d, 2.38), P(s1, d, 2.38), P(s1, d, 2.7), P(s0, d, 2.7)], [best.ox, 0, best.oz], tn, pl, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        for (const [sx, sgn] of [[s0, -1], [s1, 1]]) face(B, [P(sx, 0.02, 3.2), P(sx, d, 2.7), P(sx, d, 2.38), P(sx, 0.02, 2.38 + 0.5)], [ux * sgn, 0, uz * sgn], dk, pl, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      // a neon blade sign hung off the front of a downtown shop
      if (a.area === 'core' && hash(seed + 81) < 0.5 && best.L > 5 && (label || !real) && clearOfShop(best.L * (0.2 + hash(seed + 82) * 0.6) - 0.3, best.L * (0.2 + hash(seed + 82) * 0.6) + 0.3)) {
        const s = best.L * (0.2 + hash(seed + 82) * 0.6), bx = best.x0 + ux * s + best.ox * 0.62, bz = best.z0 + uz * s + best.oz * 0.62;
        obox(B, best.x0 + ux * s + best.ox * 0.35, best.z0 + uz * s + best.oz * 0.35, best.ox, best.oz, 0.35, 0.03, baseY + 6.05, baseY + 6.12, lin(0x222222), pl);
        panel(litB, bx, baseY + 4.95, bz, ux, uz, 0.45, 2.1, nameUV('blade', label || SIGN_NAMES[Math.floor(hash(seed + 83) * SIGN_NAMES.length)], t.key), undefined, true, 1);
      }
    }
    // houses: front door, a porch by style, garage doors, gutters, a chimney, a driveway, yard life and night life
    const baseYb = baseY;
    let streetSide = 0; // which roof side (+v / -v) faces the street, set by the roof code
    if (house && best) {
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L, ox = best.ox, oz = best.oz;
      const pk = HS ? HS.porch : best.L > 6 && hash(seed + 31) < 0.75 ? 'full' : 'stoop';
      const porch = pk !== 'stoop' && best.L > 5;
      const { gar, gw, gEnd, df, dS } = HF, dx = best.x0 + ux * dS, dz = best.z0 + uz * dS;
      const door = DOORS[Math.floor(hash(seed + 33) * DOORS.length)];
      let pc = dS, hwP = 0, dep = 2.2;
      if (porch) {
        hwP = pk === 'small' ? 1.5 : Math.min(best.L * 0.48, pk === 'wrap' ? 6.5 : 4.6);
        pc = Math.max(hwP + 0.3, Math.min(best.L - hwP - 0.3, dS));
        if (gar) { const g0 = gEnd ? best.L - 0.6 - gw : 0.6, g1 = g0 + gw; if (pc + hwP > g0 - 0.3 && pc - hwP < g1 + 0.3) { hwP = Math.min(hwP, 1.5); pc = gEnd ? Math.min(pc, g0 - hwP - 0.4) : Math.max(pc, g1 + hwP + 0.4); } }
        dep = pk === 'small' ? 1.6 : pk === 'wrap' ? 2.6 : 2.3;
      } else { hwP = 0.75; dep = 0.85; }
      // the porch sits on the ground in front, not the lowest corner, and over the highest ground under it (up to 0.6 m more: a yard that falls sideways)
      const g15 = Math.max(baseYb, terrainHeight(dx + ox * 1.5, dz + oz * 1.5)); let gTop = g15;
      for (const s of [pc - hwP, pc + hwP]) for (const o of [0.3, dep]) gTop = Math.max(gTop, terrainHeight(best.x0 + ux * s + ox * o, best.z0 + uz * s + oz * o));
      const by = Math.min(g15 + 0.6, Math.max(g15, gTop - (porch ? 0.2 : 0.05))); // the porch sits on the ground in front, not the lowest corner
      const ph = porch ? 0.35 : 0.15;
      const run = buildPorch({ B, pl, solid: X.solid, W: { x0: best.x0, z0: best.z0, ux, uz, ox, oz, L: best.L }, dS, Y: by + ph, pc, hw: hwP, dep, post: a.style === 'bungalow' ? 0.15 : 0.08, roof: porch ? by + 2.85 : 0, wood: WOOD, trim: TRIM, conc: CONCRETE, stone: lin(0x8c8278) });
      obox(B, dx + ox * 0.03, dz + oz * 0.03, ux, uz, 0.62, 0.03, by + ph, by + ph + 2.3, TRIM, pl);
      obox(B, dx + ox * 0.06, dz + oz * 0.06, ux, uz, 0.48, 0.03, by + ph, by + ph + 2.12, door, pl); leaf(B, best, dS, 0.96, by + ph, by + ph + 2.12, 0.095, door, 'door', K.seed);
      doors.push({ x: dx + ox * (dep + run + 0.6), z: dz + oz * (dep + run + 0.6), r: 1.0, house: { porch, x: dx + ox * (porch ? 1.2 : 0.5), z: dz + oz * (porch ? 1.2 : 0.5), y: by + ph, ox, oz, ux, uz } }); // the step in front of the door (city/doors.js; house: the porch, for holidays.js)
      note({ kind: 'front', x: dx, z: dz, nx: ox, nz: oz, y: by + ph, w: 0.96, h: 2.12, col: door, dep, run, b: seed });
      // porch lamp beside the door
      { const lx = dx + ux * 0.85 + ox * 0.09, lz = dz + uz * 0.85 + oz * 0.09, ly = by + ph + 1.95; glowQuad(glowB, [[lx - ux * 0.09, ly, lz - uz * 0.09], [lx + ux * 0.09, ly, lz + uz * 0.09], [lx + ux * 0.09, ly + 0.26, lz + uz * 0.09], [lx - ux * 0.09, ly + 0.26, lz - uz * 0.09]], [ox, 0, oz], FIXTURE, 0, hash(seed + 91)); }
      if (porch) { const px = best.x0 + ux * pc, pz = best.z0 + uz * pc; obox(B, px + ox * (dep + 0.1) / 2, pz + oz * (dep + 0.1) / 2, ux, uz, hwP + 0.15, (dep + 0.1) / 2, by + 2.85, by + 3.0, TRIM, pl, 4, true); }
      // garage doors on ranches and newer two-storeys (OSM traces the garage as part of the house)
      let gS = -1;
      if (gar) {
        gS = gEnd ? best.L - 0.6 - gw / 2 : 0.6 + gw / 2;
        const gx = best.x0 + ux * gS, gz = best.z0 + uz * gS, gy = Math.max(baseYb, terrainHeight(gx + ox * 1.5, gz + oz * 1.5));
        obox(B, gx + ox * 0.04, gz + oz * 0.04, ux, uz, gw / 2, 0.04, gy, gy + 2.2, GDOOR, pl); leaf(B, best, gS, gw - 0.1, gy, gy + 2.16, 0.085, GDOOR, 'garage', K.seed);
        doors.push({ x: gx + ox * 1.6, z: gz + oz * 1.6, r: gw / 2 + 0.2, nocar: true });
        note({ kind: 'gar', x: gx, z: gz, nx: ox, nz: oz, y: gy, w: gw, h: 2.2, b: seed });
        obox(B, gx + ox * 0.05, gz + oz * 0.05, ux, uz, gw / 2 + 0.12, 0.04, gy + 2.2, gy + 2.35, TRIM, pl);
      }
      // stone wainscot across the front of newer houses
      if (a.style === 'modern2') obox(B, (best.x0 + best.x1) / 2 + ox * 0.05, (best.z0 + best.z1) / 2 + oz * 0.05, ux, uz, best.L / 2, 0.05, baseYb - 0.4, baseYb + 1.0, lin(0xe0d6c4), at('rubble'));
      const fenceLine = road ? (road.x - dx) * ox + (road.z - dz) * oz - (road.e.width || 7) / 2 - WALK_W - 0.6 : 0;
      // a flower bed under the front windows, a fence or hedge along the front of the yard
      const bedS = df < 0.5 ? Math.min(best.L - 1.2, dS + 2.2) : Math.max(1.2, dS - 2.2);
      if (hash(seed + 35) < 0.55 && !gar) { const fx = best.x0 + ux * bedS + ox * (porch ? dep + 0.5 : 0.6), fz = best.z0 + uz * bedS + oz * (porch ? dep + 0.5 : 0.6); junk.push({ kind: hash(seed + 36) < 0.6 ? 'flowers' : 'hedge', x: fx, z: fz, y: terrainHeight(fx, fz), h: Math.atan2(ox, oz) }); }
      if (hash(seed + 66) < 0.06) { const gx = best.x0 + ux * bedS + ox * (porch ? dep + 1.1 : 1.3), gz = best.z0 + uz * bedS + oz * (porch ? dep + 1.1 : 1.3); junk.push({ kind: 'gnome', x: gx, z: gz, y: terrainHeight(gx, gz), h: Math.atan2(ox, oz) }); }
      const hasDrive = !has.drive && (gar || hash(seed + 34.5) < 0.6), driveS = gar ? gS : df < 0.5 ? best.L * 0.85 : best.L * 0.15;
      // front-yard fences belong to the pre-war blocks (picket, hedge, chain-link in the working-class West End)
      if (road && !has.fence && (a.year < 1946 || (a.year < 1975 && hash(seed + 38) < 0.12))) {
        const r = hash(seed + 37), kindF = dist === 'west' && r < 0.5 ? 'chainlink' : r < 0.45 ? 'picket' : r < 0.65 ? 'hedge' : null;
        if (kindF && fenceLine > 3.5 && fenceLine < 14) {
          const seg = kindF === 'chainlink' ? 3 : kindF === 'hedge' ? 2 : 2.4;
          for (let s = -3; s + seg <= best.L + 3.01; s += seg) {
            const mid = s + seg / 2;
            if (Math.abs(mid - dS) < seg * 0.5 || (hasDrive && Math.abs(mid - driveS) < seg * 0.5 + 1.4)) continue;
            const fx = best.x0 + ux * mid + ox * fenceLine, fz = best.z0 + uz * mid + oz * fenceLine;
            junk.push({ kind: kindF, x: fx, z: fz, y: terrainHeight(fx, fz), h: Math.atan2(ox, oz) });
          }
        }
      }
      // a flag on a pole out front (more common on newer lots)
      if (hash(seed + 67) < (a.year >= 1975 ? 0.07 : 0.03) && fenceLine > 5) { const fx = dx + ox * Math.min(5, fenceLine - 1) + ux * 2.5, fz = dz + oz * Math.min(5, fenceLine - 1) + uz * 2.5; junk.push({ kind: 'flagpole', x: fx, z: fz, y: terrainHeight(fx, fz), h: Math.atan2(ux, uz) }); }
      // driveway out to the kerb (in front of the garage doors when there are any), sometimes a pickup or car on it
      if (road && hasDrive) {
        const sx = best.x0 + ux * driveS + ox * 0.1, sz = best.z0 + uz * driveS + oz * 0.1, half = gar ? gw / 2 + 0.3 : 1.4;
        const len = (road.x - sx) * ox + (road.z - sz) * oz - (road.e.width || 7) / 2;
        if (len > 2 && len < 24) {
          const segs = Math.ceil(len / 4);
          // up over the kerb and the walk (they stand UP over the ground) and a short ramp down into the gutter
          const st = [0]; for (let k = 1; k < segs; k++) if ((k / segs) * len < len - 3.6) st.push((k / segs) * len); st.push(len - 3.4, len - 0.05, len + 0.5);
          const hi = [...st.map((o) => (o > len ? 0.062 : o > len - 3.5 ? 0.05 + UP + 0.012 : 0.05))], DS = strip(GK.drive, 0, 1, hash(seed + 65)), kc = hash(seed + 66) < 0.72 ? CONCRETE : lin(0x5c5a57), dk = hash(seed + 66) < 0.72 ? DS : strip(GK.lot, 0, 1, 0.2);
          for (let k = 0; k + 1 < st.length; k++) {
            const a0 = st[k], b0 = st[k + 1], w1 = b0 > len ? half + 0.5 : half, Pd = (o, w, l) => { const x = sx + ox * o + ux * w, z = sz + oz * o + uz * w; return [x, terrainHeight(x, z) + l, z]; };
            const P = [Pd(a0, -half, hi[k]), Pd(a0, half, hi[k]), Pd(b0, w1, hi[k + 1]), Pd(b0, -w1, hi[k + 1])]; face(X.lotB, P, [0, 1, 0], b0 > len - 3.4 + 0.1 ? CONCRETE : kc, b0 > len - 3.4 + 0.1 ? DS : dk, P.map((p) => [p[0], p[2]]));
          }
          if (len > 6.5 && hash(seed + 64) < 0.5) newK.push(sx + ox * Math.min(len - 3, 3.6) - t.ox, sz + oz * Math.min(len - 3, 3.6) - t.oz, Math.atan2(ox, oz), 1);
        }
      }
      // the back yard: sheds, swing sets, trampolines (more of them on newer, bigger lots)
      let depth = 0; for (let i = 0; i < n; i++) depth = Math.max(depth, -((pts[i * 2] - cx) * ox + (pts[i * 2 + 1] - cz) * oz));
      const newer = a.year >= 1975, items = [];
      if (hash(seed + 60) < (newer ? 0.28 : 0.12)) items.push('swing');
      if (hash(seed + 61) < (newer ? 0.22 : 0.08)) items.push('tramp');
      if (hash(seed + 62) < (a.style === 'farmhouse' ? 0.15 : newer ? 0.25 : 0.3)) items.push('shed');
      items.forEach((kd, k) => {
        const back = depth + 4 + hash(seed + 63 + k) * 4, lat = (k - (items.length - 1) / 2) * 4.5, x = cx - ox * back + ux * lat, z = cz - oz * back + uz * lat;
        if (occupied(x, z, kd === 'tramp' ? 2.2 : 1.8) || nearestEdge(x, z, 6) || !placeOff(x, z, 2.2, { drop: true })) return;
        junk.push({ kind: kd, placed: true, x, z, y: terrainHeight(x, z), h: Math.atan2(ox, oz) + (kd === 'shed' ? Math.PI : 0) });
        if (kd === 'shed') X.solid.push(makeBox(x, z, ox, oz, 1.6, 1.3, terrainHeight(x, z) - 0.3, 3));
      });
      // farmhouses: a mailbox on a post at the road
      if (a.style === 'farmhouse' && road) { const l = Math.hypot(cx - road.x, cz - road.z) || 1, o = road.e.width / 2 + 1.6, mx = road.x + (cx - road.x) / l * o, mz = road.z + (cz - road.z) / l * o; junk.push({ kind: 'ruralbox', x: mx, z: mz, y: terrainHeight(mx, mz), h: Math.atan2(road.x - mx, road.z - mz) }); }
      // Christmas lights along the porch roof (and the eaves, below) when it snows; 55% of houses put them up
      if (porch && hash(seed + 90) < 0.55) {
        const px = best.x0 + ux * pc + ox * (dep + 0.08), pz = best.z0 + uz * pc + oz * (dep + 0.08), y = by + 2.86;
        glowQuad(glowB, [[px - ux * hwP, y, pz - uz * hwP], [px + ux * hwP, y, pz + uz * hwP], [px + ux * hwP, y + 0.08, pz + uz * hwP], [px - ux * hwP, y + 0.08, pz - uz * hwP]], [ox, 0, oz], [1, 1, 1], 2, 0, hwP * 2 / 0.33);
      }
    }
    // detached garages (OSM traces them): a door on the side facing the alley or street
    if (garage && best && road) {
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L, w = Math.min(best.L - 0.6, best.L >= 6.2 ? 4.9 : 2.6);
      if (w > 1.8) { const gx = (best.x0 + best.x1) / 2, gz = (best.z0 + best.z1) / 2, gy = Math.max(baseY, terrainHeight(gx + best.ox, gz + best.oz)); obox(B, gx + best.ox * 0.04, gz + best.oz * 0.04, ux, uz, w / 2, 0.04, gy, Math.min(top - 0.1, gy + 2.15), GDOOR, pl); leaf(B, best, best.L / 2, w - 0.1, gy, Math.min(top - 0.14, gy + 2.11), 0.085, GDOOR, 'garage', K.seed); doors.push({ x: gx + best.ox * 1.6, z: gz + best.oz * 1.6, r: w / 2 + 0.2, nocar: true }); note({ kind: 'gar', det: 1, x: gx, z: gz, nx: best.ox, nz: best.oz, y: gy, w, h: Math.min(top - 0.1 - gy, 2.15), b: seed }); }
    }
    // industrial: a row of truck-dock doors (raised to trailer height, with bumpers) on the side facing the drive
    if (ind && best && best.L > 9) {
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L, nD = Math.min(8, Math.floor((best.L - 3) / 4.6));
      for (let k = 0; k < nD; k++) {
        const s = (best.L - (nD - 1) * 4.6) / 2 + k * 4.6, x = best.x0 + ux * s + best.ox * 0.05, z = best.z0 + uz * s + best.oz * 0.05;
        obox(B, x, z, ux, uz, 1.5, 0.05, baseY + 1.1, Math.min(top - 0.3, baseY + 4.1), lin(0x55595d), pl); leaf(B, best, s, 2.9, baseY + 1.1, Math.min(top - 0.35, baseY + 4.05), 0.105, lin(hash(seed + 152) < 0.5 ? 0xb9bcbd : 0x6b7276), 'dock', K.seed);
        doors.push({ x: x + best.ox * 2.5, z: z + best.oz * 2.5, r: 2 });
        for (const sx of [-1.75, 1.75]) obox(B, x + ux * sx + best.ox * 0.12, z + uz * sx + best.oz * 0.12, ux, uz, 0.12, 0.12, baseY + 0.9, baseY + 1.4, lin(0x1c1c1c), pl);
      }
    }
    // farmsteads keep a grass yard (no crop rows) and get hay bales by the barn
    if (farm) yards.push({ x: cx, z: cz, r: Math.sqrt(fp) * 0.7 + 14 });
    if (a.style === 'barn' && hash(seed + 71) < 0.55) for (let k = 0; k < 3; k++) { const hx = cx + (hash(seed + 72 + k) - 0.5) * 6 + Math.sqrt(fp) * 0.7 + 2, hz = cz + (hash(seed + 75 + k) - 0.5) * 6; if (!occupied(hx, hz, 1) && placeOff(hx, hz, 0.8, { drop: true })) { junk.push({ kind: 'haybale', placed: true, x: hx, z: hz, y: terrainHeight(hx, hz), h: hash(seed + k) * 3 }); X.solid.push(makeBox(hx, hz, 1, 0, 0.75, 0.75, terrainHeight(hx, hz) - 0.2, 1.5)); } }
    // car dealerships: shop=car on the building (rows of cars and flags in its lot, see detail.js)
    if (a.shop === 'car' || /\b(Motors|Auto Sales|Chevrolet|Ford|Toyota|Honda|Nissan|Hyundai|Kia|Subaru|Dodge|Jeep|Buick|GMC|Cadillac|Lexus|Mazda|Volkswagen)\b/.test(name)) dealers.push({ x: cx, z: cz });
    // a lit sign over the shop fronts on the wall facing the street: the real name when the map has one
    if (store && best && hash(seed + 9) < 0.85 && clearOfShop(best.L / 2 - Math.min(best.L * 0.3, 4.5), best.L / 2 + Math.min(best.L * 0.3, 4.5))) {
      const w = Math.min(best.L * 0.6, 9), mx = (best.x0 + best.x1) / 2 + best.ox * 0.1, mz = (best.z0 + best.z1) / 2 + best.oz * 0.1;
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L, y0 = baseY + 3.08, y1 = baseY + 3.98;
      const shopName = label || (!real && a.area === 'strip' && fp < 650 && road && PADROAD.has(road.e.cls) ? pick(STRIP_FOOD, seed + 85) : '');
      if (shopName) panel(litB, mx, (y0 + y1) / 2, mz, best.ox, best.oz, Math.min(w, 4.2), Math.min(w, 4.2) / 4.67, nameUV('shop', shopName, t.key), null, false, 1);
      else if (SB && !real) {
        const flip = ux * best.oz - uz * best.ox > 0;
        const si = Math.floor(hash(seed + 11) * 128), su = (si % 8) / 8, sv = 1 - (Math.floor(si / 8) + 1) / 16;
        const ax = mx - ux * w / 2, az = mz - uz * w / 2, bx = mx + ux * w / 2, bz = mz + uz * w / 2;
        const i0 = SB.v(ax, y0, az, best.ox, 0, best.oz, 1, 1, 1, flip ? su : su + 1 / 8, sv), i1 = SB.v(bx, y0, bz, best.ox, 0, best.oz, 1, 1, 1, flip ? su + 1 / 8 : su, sv);
        const i2 = SB.v(bx, y1, bz, best.ox, 0, best.oz, 1, 1, 1, flip ? su + 1 / 8 : su, sv + 1 / 16), i3 = SB.v(ax, y1, az, best.ox, 0, best.oz, 1, 1, 1, flip ? su : su + 1 / 8, sv + 1 / 16);
        if (flip) SB.quad(i0, i1, i2, i3); else SB.quad(i1, i0, i3, i2);
      }
    }
    // strip pads (fast food, gas, banks along the arterials): a tall pylon sign at the road
    if (a.area === 'strip' && !sloped && fp > 110 && fp < 650 && road && PADROAD.has(road.e.cls) && road.d < 60 && hash(seed + 86) < 0.8) {
      const l = Math.hypot(cx - road.x, cz - road.z) || 1, o = road.e.width / 2 + 3.2, pp = placeOff(road.x + (cx - road.x) / l * o, road.z + (cz - road.z) / l * o, 0.5) || { x: NaN };
      const px = pp.x, pz = pp.z, py = terrainHeight(px, pz);
      if (isFinite(px)) {
      X.posts?.push({ kind: 'pylon', x: px, z: pz });
      const nx = Math.sin(road.h), nz = Math.cos(road.h), ux = nz, uz = -nx, txt = label || pick(STRIP_FOOD, seed + 85);
      for (const s of [-1.1, 1.1]) obox(B, px + ux * s, pz + uz * s, 1, 0, 0.16, 0.16, py - 0.3, py + 7.4, lin(0x6d7175), pl);
      obox(B, px, pz, ux, uz, 1.95, 0.25, py + 7.4, py + 8.4, lin(0x2a2c2e), pl);
      { const uv = nameUV('pole', txt, t.key); // one face on each side of the cabinet, not buried in its middle
        panel(litB, px + nx * 0.26, py + 7.9, pz + nz * 0.26, nx, nz, 3.7, 0.79, uv, null, false, 1);
        panel(litB, px - nx * 0.26, py + 7.9, pz - nz * 0.26, -nx, -nz, 3.7, 0.79, uv, null, false, 1); }
      X.solid.push(makeBox(px, pz, nx, nz, 0.25, 1.3, py - 0.5, 7.5));
      // drive-through menu board along the side
      const mx = cx + ux * (Math.sqrt(fp) / 2 + 2.2), mz = cz + uz * (Math.sqrt(fp) / 2 + 2.2);
      if (!occupied(mx, mz, 0.8) && !nearestEdge(mx, mz, 4, (e) => e.cls !== 'service')) junk.push({ kind: 'menuboard', x: mx, z: mz, y: terrainHeight(mx, mz), h: Math.atan2(-ux, -uz) });
      }
    }
    // big boxes: the store's name in big letters over the entrance and a glass vestibule; cart corrals go in its lot
    if (bigBox && best) {
      const ux = (best.x1 - best.x0) / best.L, uz = (best.z1 - best.z0) / best.L, mx = (best.x0 + best.x1) / 2, mz = (best.z0 + best.z1) / 2;
      const w = Math.min(best.L * 0.42, 20), txt = label || pick(BIGBOX, seed + 87);
      if (label || !real) panel(litB, mx + best.ox * 0.1, Math.max(baseY + 4.6, top - 0.6 - w / 9.3), mz + best.oz * 0.1, best.ox, best.oz, w, w / 4.67, nameUV('bigbox', txt, t.key), null, false, 1);
      { const hw = Math.min(5, best.L * 0.15); winBox(B, mx + best.ox * 2.2, mz + best.oz * 2.2, ux, uz, hw, 2.2, baseY - 0.3, baseY + 4.2, { surf: 'stucco', win: 'glassbox', tint: K.tint, seed: K.seed, trim: 4, pitch: 5 }); obox(B, mx + best.ox * 2.2, mz + best.oz * 2.2, ux, uz, hw + 0.3, 2.5, baseY + 4.0, baseY + 4.4, TRIM, pl, 4, true); }
      bigBoxes.push({ x: mx + best.ox * 30, z: mz + best.oz * 30 });
    }
    // downtown: a faded painted ad high on an exposed side wall of an old brick block
    if (a.area === 'core' && !real && cell.startsWith('brick') && hgt > 8 && !sloped && hash(seed + 80) < 0.3) {
      let side = -1, sl = 6;
      for (let i = 0; i < n; i++) { if (best && i === best.i) continue; const L = Math.hypot(pts[((i + 1) % n) * 2] - pts[i * 2], pts[((i + 1) % n) * 2 + 1] - pts[i * 2 + 1]); if (L > sl) { sl = L; side = i; } }
      if (side >= 0) {
        const x0 = pts[side * 2], z0 = pts[side * 2 + 1], x1 = pts[((side + 1) % n) * 2], z1 = pts[((side + 1) % n) * 2 + 1], nn = ol.N[side];
        const w = Math.min(sl * 0.7, 9), h = w / 4.67, mx = (x0 + x1) / 2 + nn[0] * 0.04, mz = (z0 + z1) / 2 + nn[1] * 0.04;
        if (!occupied(mx + nn[0] * 1.5, mz + nn[1] * 1.5, 0.5)) panel(namesB, mx, top - 1.3 - h / 2, mz, nn[0], nn[1], w, h, nameUV('ghost', pick(GHOST, seed + 84), t.key), null);
      }
    }
    // a little grit in the older and rougher parts of town: tags on walls, bags and a dumpster out back
    const gritty = dist === 'west' || dist === 'riverfront' || kind === 4 || a.area === 'industrial' || (dist === 'hilltop' && !sloped);
    if (GB && gritty && !sloped && hash(seed + 21) < 0.35) {
      for (let i = 0; i < n; i++) {
        const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[((i + 1) % n) * 2], z1 = pts[((i + 1) % n) * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 6 || hash(seed + i * 3) > 0.4) continue;
        let ox = (z1 - z0) / L, oz = -(x1 - x0) / L;
        if (pointInPoly((x0 + x1) / 2 + ox * 0.3, (z0 + z1) / 2 + oz * 0.3, pts)) { ox = -ox; oz = -oz; }
        const ux = (x1 - x0) / L, uz = (z1 - z0) / L, w = 3.4, f = 0.2 + hash(seed + i) * 0.6, mx = x0 + ux * L * f + ox * 0.08, mz = z0 + uz * L * f + oz * 0.08;
        const ti = Math.floor(hash(seed + i * 7) * 8), su = (ti % 4) / 4, sv = 1 - (Math.floor(ti / 4) + 1) / 2, flip = ux * oz - uz * ox > 0;
        const y0 = baseY + 0.3, y1 = baseY + 2.1, ax = mx - ux * w / 2, az = mz - uz * w / 2, bx = mx + ux * w / 2, bz = mz + uz * w / 2;
        const i0 = GB.v(ax, y0, az, ox, 0, oz, 1, 1, 1, flip ? su : su + 0.25, sv), i1 = GB.v(bx, y0, bz, ox, 0, oz, 1, 1, 1, flip ? su + 0.25 : su, sv);
        const i2 = GB.v(bx, y1, bz, ox, 0, oz, 1, 1, 1, flip ? su + 0.25 : su, sv + 0.5), i3 = GB.v(ax, y1, az, ox, 0, oz, 1, 1, 1, flip ? su : su + 0.25, sv + 0.5);
        if (flip) GB.quad(i0, i1, i2, i3); else GB.quad(i1, i0, i3, i2);
        if (junk && hash(seed + i * 11) < 0.5) {
          const jx = x0 + ux * L * (1 - f) + ox * 1.1, jz = z0 + uz * L * (1 - f) + oz * 1.1;
          junk.push({ kind: 'dumpster', x: jx, z: jz, y: terrainHeight(jx, jz), h: Math.atan2(ux, uz) });
          for (let k = 0; k < 3; k++) junk.push({ kind: 'bag', x: jx + ux * (1.6 + k * 0.5), z: jz + uz * (1.6 + k * 0.5), y: terrainHeight(jx, jz), h: k });
        }
        break;
      }
    }
    // roof
    const flatRoof = (y, at, tintR) => {
      const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const idx = contour.map((p) => B.v(p.x, y, p.y, 0, 1, 0, ...tintR, p.x - t.ox, p.y - t.oz, at));
      for (const [ia, ib, ic] of tris) {
        const pa = contour[ia], pb = contour[ib], pc = contour[ic];
        const cr = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x);
        if (cr < 0) B.i.push(idx[ia], idx[ib], idx[ic]); else B.i.push(idx[ia], idx[ic], idx[ib]);
      }
    };
    if (form === 'flat') {
      const g = [0.36, 0.2, 0.09, 0.5][Math.floor(hash(seed + 7) * 4)]; // gravel, old tar, black rubber, a white membrane
      flatRoof(top, R, [g, g * 0.98, g * 0.94]);
      if (sloped) { band(B, pts, ol, top - 0.25, top + 0.3, 0.08, TRIM.map((c) => c * 0.85), pl, 0.15); return; } // an odd-angled house outline no pitched roof fits: a flat roof with a trim cap
      if (kind === 1 || hgt < 4) return;
      // cornice and parapet: heavy stone ones on old brick and stone blocks, a thin metal cap on glass
      const old = cell.startsWith('brick') || cell === 'stone' || cell === 'church';
      const trim = cell === 'stone' ? lin(0xd8ccb0) : old ? lin([0xe8dcc0, 0xd9cdb5, 0xbfb3a0, 0x8f4a3a][Math.floor(hash(seed + 41) * 4)]) : cell === 'glass' || cell === 'office' ? lin(0x8c949a) : lin(0xd5d0c6);
      const capA = at('concrete', 0, 0, 0);
      if (old) {
        const big = hgt > 14, raised = store;
        band(B, pts, ol, top - (big ? 0.75 : 0.35), top + (big ? 0.7 : 0.3), raised ? 0.05 : big ? 0.42 : 0.2, trim, capA, 0.25);
        if (!store && hgt > 8) band(B, pts, ol, baseY + 3.25, baseY + 3.45, 0.1, trim, capA);
        if (big && !raised) { band(B, pts, ol, top - 0.95, top - 0.75, 0.2, trim, capA); band(B, pts, ol, top - 1.5, top - 1.38, 0.08, trim, capA); }
      } else band(B, pts, ol, top - 0.25, top + (cell === 'metal' ? 0.15 : 0.55), cell === 'metal' ? 0.05 : 0.08, cell === 'stucco' || cell === 'siding' ? K.tint : trim, capA, 0.18);
      // the roof: a mechanical penthouse on towers, AC units, water tanks on old blocks
      const inside = (x, z, r) => pointInPoly(x, z, pts) && pointInPoly(x + r, z + r, pts) && pointInPoly(x - r, z - r, pts) && pointInPoly(x + r, z - r, pts) && pointInPoly(x - r, z + r, pts);
      let lx = 1, lz = 0, lb = 0;
      for (let i = 0; i < n; i++) { const ddx = pts[((i + 1) % n) * 2] - pts[i * 2], ddz = pts[((i + 1) % n) * 2 + 1] - pts[i * 2 + 1], l = Math.hypot(ddx, ddz); if (l > lb) { lb = l; lx = ddx / l; lz = ddz / l; } }
      const rh = Math.atan2(lx, lz);
      if (hgt > 45 && inside(cx, cz, 7)) {
        // a stepped crown on the tall towers, with a mast on the very top
        const w0 = Math.min(9, lb * 0.32), crown = [cx - lx * w0 + lz * w0 * 0.75, cz - lz * w0 - lx * w0 * 0.75, cx + lx * w0 + lz * w0 * 0.75, cz + lz * w0 - lx * w0 * 0.75, cx + lx * w0 - lz * w0 * 0.75, cz + lz * w0 + lx * w0 * 0.75, cx - lx * w0 - lz * w0 * 0.75, cz - lz * w0 + lx * w0 * 0.75];
        winBox(B, cx, cz, lx, lz, w0, w0 * 0.75, top, top + 6.6, K, 2);
        band(B, crown, outline(crown), top + 6.4, top + 7.0, 0.2, trim, pl, 0.15);
        obox(B, cx, cz, lx, lz, w0 * 0.55, w0 * 0.4, top + 6.6, top + 10.5, lin(0xb9bcbe), at('metal'));
        obox(B, cx, cz, lx, lz, 0.15, 0.15, top + 10.5, top + 18 + hash(seed + 60) * 10, lin(0x9a9c9e), pl);
      } else if (hgt > 16 && inside(cx, cz, 4)) obox(B, cx, cz, lx, lz, Math.min(4, lb * 0.16), 2.6, top, top + 3.2, lin(0xb9bcbe), at('metal'));
      const nAc = Math.floor(hash(seed + 42) * (hgt > 16 || bigBox ? 5 : 3));
      for (let k = 0; k < nAc; k++) {
        const ax = cx + (hash(seed + k * 5 + 43) - 0.5) * lb * 0.6, az = cz + (hash(seed + k * 5 + 44) - 0.5) * lb * 0.6;
        if (inside(ax, az, 1.3) && Math.hypot(ax - cx, az - cz) > 4.5) junk.push({ kind: 'ac', x: ax, z: az, y: top, h: rh + (k % 2) * Math.PI / 2 });
      }
      if (old && hgt > 9 && (a.area === 'core' || dist === 'west') && hash(seed + 45) < 0.35) {
        const tx = cx + (hash(seed + 46) - 0.5) * lb * 0.4, tz = cz + (hash(seed + 47) - 0.5) * lb * 0.4;
        if (inside(tx, tz, 2.2)) junk.push({ kind: 'tank', x: tx, z: tz, y: top, h: hash(seed + 48) * 6 });
      }
      // fire escape down a side wall of old walk-ups
      if (old && !store && hgt > 9 && hgt < 40 && hash(seed + 49) < 0.55) {
        for (let i = 0; i < n; i++) {
          if (best && i === best.i) continue;
          const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[((i + 1) % n) * 2], z1 = pts[((i + 1) % n) * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0);
          if (L < 8) continue;
          const nn = ol.N[i], f = 0.3 + hash(seed + 50) * 0.4, fx = x0 + (x1 - x0) * f + nn[0] * 0.05, fz = z0 + (z1 - z0) * f + nn[1] * 0.05, fh = Math.atan2(nn[0], nn[1]);
          for (let y = baseY + 3.3; y < top - 2.5; y += 3.3) junk.push({ kind: 'fesc', x: fx, z: fz, y, h: fh });
          break;
        }
      }
      return;
    }
    const rt = lin(tagCol(a.roofCol) ?? (SL ? pick(SL[2], seed + 8) : a.style === 'silo' || a.style === 'bin' ? (a.style === 'silo' && tint[2] > tint[0] ? 0x1d3558 : 0x9aa0a6) : a.style === 'shed_big' ? 0x8f9396 : ROOF_TINTS[Math.floor(hash(seed + 8) * ROOF_TINTS.length)]));
    // round silos and grain bins: a cone or dome over the footprint
    if (form === 'cone') {
      const r = Math.sqrt(fp / Math.PI), apex = [cx, top + r * (a.style === 'silo' ? 0.6 : 0.42), cz], inner = [cx, top - 1, cz];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(B, [pts[i * 2], top, pts[i * 2 + 1]], [pts[j * 2], top, pts[j * 2 + 1]], apex, rt, at('seam', 0, 0, 0), [[0, 0], [2, 0], [1, r]], inner); }
      return;
    }
    // pitched roofs, one per rectangle of the footprint (roofParts): gable, gambrel (barns) or hip (foursquares, bigger ranches)
    const oh = roofEave(a), metalRoof = a.style === 'barn' || a.style === 'shed_big' || a.style === 'bin' || a.style === 'silo', RL = { rt, SH: metalRoof ? at('seam', 0, 0, 0) : SH, soffit: TRIM.map((c) => c * 0.92), fascia: TRIM, pl, wall: K.tint, surf: K.surf, seed: K.seed, trim: K.trim, attic: house, baseY, lite: false };
    let ey = top, rise = 0;
    for (let k = 0; k < parts.length; k++) { const r = roofRise(a, parts[k].hw * 2), e = roofSlab(B, parts[k], form, top, r, oh, RL); if (!k) { ey = e; rise = r; } }
    if (parts.rest > 0.5) flatRoof(top - 0.05, R, [0.3, 0.3, 0.29]); // corners of the outline no roof covers: a flat deck
    // the main (largest) part's frame, for the dormer, lights, gutters and chimney
    const mp = parts[0], ux = mp.ax, uz = mp.az, vx = -uz, vz = ux, span = mp.hw * 2, vm = 0, u0 = -mp.hl - oh, u1 = mp.hl + oh, v0 = -mp.hw - oh, v1 = mp.hw + oh;
    const W = (pu, pv) => [mp.x + ux * pu + vx * pv, mp.z + uz * pu + vz * pv];
    const ry = top + rise;
    if (road) streetSide = (road.x - mp.x) * vx + (road.z - mp.z) * vz > 0 ? 1 : -1;
    // barns: big doors and a hayloft door on the gable end that faces the road
    if (a.style === 'barn' && road && form !== 'hip') {
      const ue = (road.x - mp.x) * ux + (road.z - mp.z) * uz > 0 ? u1 - oh + 0.06 : u0 + oh - 0.06, [bx, bz] = W(ue, vm), dW = span * 0.2;
      obox(B, bx, bz, vx, vz, dW + 0.18, 0.05, baseY - 0.2, baseY + 3.75, lin(0xf0ece4), pl);
      obox(B, bx + ux * Math.sign(ue) * 0.03, bz + uz * Math.sign(ue) * 0.03, vx, vz, dW, 0.05, baseY - 0.2, baseY + 3.55, lin(0x5e1d16), pl);
      obox(B, bx, bz, vx, vz, 0.75, 0.05, top + 0.4, top + 1.8, lin(0xf0ece4), pl);
    }
    if (house) {
      // dormer on the street side of foursquares and bungalows
      if (HS && HS.dormer && streetSide && span > 6 && u1 - u0 > 6.5) {
        const dv = vm + streetSide * span * 0.2, yAt = top + rise * (1 - Math.abs(dv - vm) / mp.hw), [dx2, dz2] = W((u0 + u1) / 2, dv);
        winBox(B, dx2, dz2, ux, uz, 1.15, 0.95, yAt - 0.5, yAt + 1.25, { ...K, win: 'attic', pitch: 2.4 });
        obox(B, dx2, dz2, ux, uz, 1.35, 1.15, yAt + 1.25, yAt + 1.4, rt, SH);
      }
      // Queen Anne turret on the street corner of the bigger / more complex Victorians
      if (a.style === 'victorian' && best && (a.nv >= 8 || hash(seed + 70) < 0.3)) {
        const end = hash(seed + 69) < 0.5, tx = (end ? best.x1 : best.x0) + best.ox * 0.4, tz = (end ? best.z1 : best.z0) + best.oz * 0.4, Rt = 1.7, y0 = baseY - 0.5, y1 = top + 1.0, yA = y1 + 3.8;
        const tf = Math.max(1, Math.round((top - baseY) / 3.1)), tsh = (top - baseY) / tf, tA = at(K.surf, ST.victorian, K.seed, K.trim, Rt * 0.765, tsh, tf, 1);
        for (let k = 0; k < 8; k++) {
          const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2, am = (a0 + a1) / 2;
          const p0 = [tx + Math.cos(a0) * Rt, tz + Math.sin(a0) * Rt], p1 = [tx + Math.cos(a1) * Rt, tz + Math.sin(a1) * Rt], w = Rt * 0.765;
          face(B, [[p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]]], [Math.cos(am), 0, Math.sin(am)], K.tint, tA, [[0, -0.5 / tsh], [1, -0.5 / tsh], [1, tf + 1 / tsh], [0, tf + 1 / tsh]]);
          tri(B, [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [tx, yA, tz], rt, SH, [[0, 0], [1.3, 0], [0.65, 4.1]], [tx, y1 - 1, tz]);
        }
      }
      // Christmas lights along the street-side eave
      if (streetSide && hash(seed + 90) < 0.55 && form !== 'hip') {
        const ve = streetSide > 0 ? v1 + 0.03 : v0 - 0.03, [ax, az] = W(u0, ve), [bx, bz] = W(u1, ve), L = u1 - u0, y = ey - 0.06;
        glowQuad(glowB, [[ax, y, az], [bx, y, bz], [bx, y + 0.08, bz], [ax, y + 0.08, az]], [vx * streetSide, 0, vz * streetSide], [1, 1, 1], 2, 0, L / 0.33);
      }
    }
    if (hgt >= 3 && (house || a.style === 'farmhouse' || a.style === 'garage')) {
      const gut = hash(seed + 51) < 0.5 ? TRIM : lin(0x6e6a64);
      if (form !== 'hip') for (const va of [v0, v1]) { const [gx, gz] = W((u0 + u1) / 2, va); obox(B, gx, gz, ux, uz, (u1 - u0) / 2, 0.07, ey - 0.16, ey - 0.02, gut, pl, 4, true); }
      { const [dx0, dz0] = W(-mp.hl + 0.15, -mp.hw - 0.08); obox(B, dx0, dz0, ux, uz, 0.05, 0.05, baseY, ey - 0.1, gut, pl); } // downpipes down two corners
      { const [dx1, dz1] = W(mp.hl - 0.15, mp.hw + 0.08); obox(B, dx1, dz1, ux, uz, 0.05, 0.05, baseY, ey - 0.1, gut, pl); }
      if (house && hash(seed + 52) < (a.year && a.year < 1950 ? 0.7 : 0.35) && u1 - u0 > 5) {
        const cu = hash(seed + 53) < 0.5 ? u0 + 1.2 : u1 - 1.2, [chx, chz] = W(cu, vm + 0.5);
        obox(B, chx, chz, ux, uz, 0.42, 0.32, top, ry + 0.9, [1, 1, 1], at(pick(['brick', 'brickOld', 'brickDark', 'brickTan'], seed + 54)));
        obox(B, chx, chz, ux, uz, 0.5, 0.4, ry + 0.9, ry + 1.05, lin(0x8c8a86), pl);
      }
    }
  };
  for (let bi = 0; bi < t.b.length; bi++) { one(t.b[bi], bi); if ((bi & 3) === 3) yield; }
}

// A gas-station / drive-thru canopy: a slab with a coloured fascia on a row of columns, lit underneath at night.
let fuelPts = null;
const fuelNear = (x, z, r) => { if (!fuelPts && D.index?.poi) fuelPts = D.index.poi.filter((p) => p.kind === 'fuel'); return !!fuelPts?.some((p) => Math.hypot(p.x - x, p.z - z) < r); };
function canopy(B, glowB, pts, cx, cz, baseY, top, seed, junk, X) {
  const n = pts.length / 2, pl = PLAIN, R = at('membrane', 0, 0, 0);
  const fascia = lin(pick([0xd62828, 0x1f6fd1, 0x2a9d3a, 0xf2f2f2, 0xf2b705, 0x111111], seed + 1)), WHITE = lin(0xf4f4f4);
  band(B, pts, outline(pts), top - 0.9, top, 0.02, fascia, pl);
  const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const [y, up] of [[top, true], [top - 0.9, false]]) {
    const idx = contour.map((p) => B.v(p.x, y, p.y, 0, up ? 1 : -1, 0, ...(up ? [0.4, 0.4, 0.4] : WHITE), p.x - cx, p.y - cz, up ? R : pl));
    for (const [a, b, c] of tris) { const pa = contour[a], pb = contour[b], pc = contour[c], cr = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x); if ((cr < 0) === up) B.i.push(idx[a], idx[b], idx[c]); else B.i.push(idx[a], idx[c], idx[b]); }
  }
  // columns down the middle along the long side; a lit panel under the slab
  let L = 0, ux = 1, uz = 0; for (let i = 0; i < n; i++) { const dx = pts[((i + 1) % n) * 2] - pts[i * 2], dz = pts[((i + 1) % n) * 2 + 1] - pts[i * 2 + 1], l = Math.hypot(dx, dz); if (l > L) { L = l; ux = dx / l; uz = dz / l; } }
  let u0 = Infinity, u1 = -Infinity; for (let i = 0; i < n; i++) { const u = (pts[i * 2] - cx) * ux + (pts[i * 2 + 1] - cz) * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
  const nc = Math.max(2, Math.round((u1 - u0) / 8));
  const fuel = junk && fuelNear(cx, cz, 60); // a gas station (an OSM fuel point close by): a pump island at every column
  for (let k = 0; k < nc; k++) {
    const u = u0 + 2 + ((u1 - u0 - 4) * k) / (nc - 1), x = cx + ux * u, z = cz + uz * u; obox(B, x, z, ux, uz, 0.3, 0.3, Math.min(baseY, terrainHeight(x, z)) - 0.3, top - 0.9, WHITE, pl);
    if (fuel) { const px = x + ux, pz = z + uz, py = terrainHeight(px, pz); const box = makeBox(px, pz, ux, uz, 0.42, 0.3, py - 0.3, 2.6); junk.push({ kind: 'pump', placed: true, x: px, z: pz, y: py, h: Math.atan2(-uz, ux), box }); X.solid?.push(box); } // (box: off while it's blown up)
  }
  const y = top - 0.92, w = (u1 - u0) / 2 - 1, vx = -uz * 2, vz = ux * 2;
  glowQuad(glowB, [[cx - ux * w - vx, y, cz - uz * w - vz], [cx + ux * w - vx, y, cz + uz * w - vz], [cx + ux * w + vx, y, cz + uz * w + vz], [cx - ux * w + vx, y, cz - uz * w + vz]], [0, -1, 0], [0.9, 0.9, 0.85], 3, 0);
}

// ---------- street lights (placed along roads, deterministic; mapped lamps replace them nearby) ----------
function streetLights(t, junk, mapped) {
  const out = [];
  // a region model's `nolamp` circles ([x, z, r]) keep generated lights out (the one in front of 931 Robin Ct's driveway)
  const nolamp = [];
  for (const r of regionsIn(t.ox, t.oz, t.ox + TILE, t.oz + TILE)) for (const m of r.models) for (const c of m.nolamp || []) nolamp.push(c);
  for (const id of t.e) {
    const e = G.edges[id]; if (!e) continue;
    const L = roadLook(e, t);
    if (e.len < 20 || e.cls === 'service' || e.cls === 'track' || e.cls === 'motor') continue;
    if (L.a === 'rural' && !L.lit) continue; // no streetlights out in the country
    if (!L.sw.length && L.a !== 'strip' && !L.lit) continue;
    const core = L.a === 'core', gap = core ? 22 : L.a === 'strip' ? 38 : L.a === 'suburb' ? 55 : 44;
    const s0 = 8 + hash(id) * gap;
    for (let s = s0, k = 0; s < e.len - 8; s += gap, k++) {
      const p = pointOnEdge(e, s);
      const side = (k + id) % 2 ? 1 : -1, off = e.width / 2 + 0.6;
      const q = placeOff(p.x + Math.cos(p.h) * off * side, p.z - Math.sin(p.h) * off * side, 0.2, { side }); if (!q) continue;
      const x = q.x, z = q.z;
      if (!inTile(t, x, z) || mapped.some((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < 500) || nolamp.some(([cx, cz, r]) => (cx - x) ** 2 + (cz - z) ** 2 < r * r)) continue;
      const l = { x, z, y: terrainHeight(x, z), h: p.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2), placed: true };
      out.push(l);
      if (core && k % 2 === 0) junk.push({ kind: 'banner', x, z, y: l.y, h: l.h }); // seasonal banners downtown
    }
  }
  return out;
}

// ---------- street furniture along the sidewalks (deterministic per edge; kinds the map has are skipped) ----------
function* streetProps(t, junk, boxes, has) {
  let nY = 0;
  for (const id of t.e) {
    if ((++nY & 3) === 0) yield;
    const e = G.edges[id]; if (!e) continue;
    const L = roadLook(e, t);
    if (!L.sw.length || e.len < 30) continue;
    const busy = L.a === 'core', big = e.cls === 'primary' || e.cls === 'secondary';
    const put = (kind, s, side, off, extra = {}) => {
      if (has.has(kind)) return null;
      const p = pointOnEdge(e, s), q = placeOff(p.x + Math.cos(p.h) * off * side, p.z - Math.sin(p.h) * off * side, kind === 'busstop' ? 1.4 : 0.4, { side });
      if (!q || !inTile(t, q.x, q.z)) return null;
      const x = q.x, z = q.z, j = { kind, x, z, y: terrainHeight(x, z), h: p.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2), placed: true, ...extra };
      junk.push(j); return j;
    };
    const kerb = e.width / 2 + 0.55, back = e.width / 2 + WALK_W - 0.35;
    if (hash(id * 3.7) < 0.8) put('hydrant', 9 + hash(id) * 6, hash(id * 1.3) < 0.5 ? 1 : -1, kerb);
    if (big && e.len > 60 && hash(id * 5.1) < (busy ? 0.35 : 0.25)) {
      const side = hash(id * 2.9) < 0.5 ? 1 : -1, s = e.len * (0.35 + hash(id * 7.7) * 0.3);
      const j = put('busstop', s, side, e.width / 2 + 1.25);
      if (j) { j.busStop = true; boxes.push(makeBox(j.x - Math.sin(j.h) * 0.6, j.z - Math.cos(j.h) * 0.6, Math.cos(j.h), -Math.sin(j.h), 1.6, 0.1, j.y, 2.5)); }
    }
    if (busy || district(e.pts[0], e.pts[1]) === 'riverfront') {
      for (let s = 16 + hash(id * 9.1) * 20, k = 0; s < e.len - 14; s += 34 + hash(id + k) * 30, k++) {
        const side = (k + id) % 2 ? 1 : -1, r = hash(id * 13 + k);
        if (r < 0.3) put('bench', s, side, back);
        else if (r < 0.55) put('bin', s, side, kerb + 0.1);
        else if (r < 0.7 && busy) { put('newsbox', s, side, back + 0.05); put('newsbox', s + 0.6, side, back + 0.05); }
        else if (r < 0.78) put('mailbox', s, side, kerb + 0.2);
      }
      // planters along downtown kerbs, staggered across the street
      if (busy) for (let s = 12 + hash(id * 2.3) * 10, k = 0; s < e.len - 10; s += 24, k++) put('planter', s, k % 2 ? 1 : -1, kerb + 0.35);
      // parking meters: downtown Davenport still has them
      if (busy && e.cls !== 'primary' && district(e.pts[0], e.pts[1]) === 'downtown') for (let s = 14, k = 0; s < e.len - 14; s += 7.5, k++) if (hash(id * 17 + k) < 0.8) { put('meter', s, 1, kerb - 0.15); put('meter', s + 3, -1, kerb - 0.15); }
    } else if (hash(id * 11.3) < 0.25) put(hash(id * 4.1) < 0.6 ? 'bin' : 'bench', e.len * 0.5, (id % 2) ? 1 : -1, hash(id) < 0.5 ? kerb + 0.1 : back);
  }
}

// ---------- railway track (ballast + two rails), cut into tiles like the roads ----------
function buildRail(t, B) {
  if (!D.rail) return;
  const BAL = lin(0x6b665e), RAIL = lin(0x8a8f96), TIE = lin(0x4e3b2c);
  for (const l of D.rail.tracks) {
    if (!l.bbox) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < l.length; i += 2) { a = Math.min(a, l[i]); b = Math.max(b, l[i]); c = Math.min(c, l[i + 1]); d = Math.max(d, l[i + 1]); } l.bbox = [a, b, c, d]; }
    if (l.bbox[1] < t.ox - 5 || l.bbox[0] > t.ox + TILE + 5 || l.bbox[3] < t.oz - 5 || l.bbox[2] > t.oz + TILE + 5) continue;
    for (let i = 2; i < l.length; i += 2) {
      const ax = l[i - 2], az = l[i - 1], bx = l[i], bz = l[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 4));
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
      for (let k = 0; k < n; k++) {
        const x0 = ax + (bx - ax) * (k / n), z0 = az + (bz - az) * (k / n), x1 = ax + (bx - ax) * ((k + 1) / n), z1 = az + (bz - az) * ((k + 1) / n);
        if (!inTile(t, (x0 + x1) / 2, (z0 + z1) / 2)) continue;
        const y0 = railY(x0, z0) + 0.1, y1 = railY(x1, z1) + 0.1, up = (y0 + y1) / 2 - terrainHeight((x0 + x1) / 2, (z0 + z1) / 2) > 0.6; // up on a rail bridge
        if (Math.abs(y1 - y0) > 1.5 + L / n * 0.3) continue; // (a siding that meets a bridge's line up in the air: no wall of track down to the ground)
        const onRoad = !up && t.c[Math.min(49, Math.floor(((z0 + z1) / 2 - t.oz) / 4)) * 50 + Math.min(49, Math.floor(((x0 + x1) / 2 - t.ox) / 4))] === C.road; // level crossing: rails only
        const strip = (o0, o1, lift, c) => { const p = [[x0 + nx * o0, z0 + nz * o0, y0], [x0 + nx * o1, z0 + nz * o1, y0], [x1 + nx * o1, z1 + nz * o1, y1], [x1 + nx * o0, z1 + nz * o0, y1]].map(([x, z, y]) => B.v(x, y + lift, z, 0, 1, 0, ...c, 0, 0)); B.quad(p[1], p[0], p[3], p[2]); };
        if (!onRoad) strip(-1.6, 1.6, 0, BAL);
        if (!onRoad) for (let tt = 0; tt < 4; tt += 0.8) { const f = tt / 4; const px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; const y = y0 + (y1 - y0) * f + 0.03; const q = [[px + nx * -1.25, pz + nz * -1.25], [px + nx * 1.25, pz + nz * 1.25], [px + nx * 1.25 + ux * 0.25, pz + nz * 1.25 + uz * 0.25], [px + nx * -1.25 + ux * 0.25, pz + nz * -1.25 + uz * 0.25]].map(([x, z]) => B.v(x, y, z, 0, 1, 0, ...TIE, 0, 0)); B.quad(q[1], q[0], q[3], q[2]); }
        strip(-0.8, -0.68, 0.14, RAIL); strip(0.68, 0.8, 0.14, RAIL);
      }
    }
  }
}

// ---------- railway bridges: the raised stretches of track (D.rail.bridges, data.js railY) on a deck like the road
// bridges': slab, fascias, piers every 30 m where it's 4 m+ up (never in a road below), in the tile's deck buffer ----------
const RAIL_HW = 2.4;
function railDecks(t, B, solid) {
  for (const b of D.rail?.bridges || []) {
    const P = b.pts;
    for (let i = 2; i < P.length; i += 2) {
      const ax = P[i - 2], az = P[i - 1], bx = P[i], bz = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, n = Math.max(1, Math.ceil(L / 5));
      for (let k = 0; k < n; k++) {
        const f0 = k / n, f1 = (k + 1) / n, x0 = ax + (bx - ax) * f0, z0 = az + (bz - az) * f0, x1 = ax + (bx - ax) * f1, z1 = az + (bz - az) * f1;
        if (!inTile(t, (x0 + x1) / 2, (z0 + z1) / 2)) continue;
        const ya = b.prof[i / 2 - 1], yb = b.prof[i / 2], y0 = ya + (yb - ya) * f0, y1 = ya + (yb - ya) * f1, g0 = terrainHeight(x0, z0), g1 = terrainHeight(x1, z1);
        if (Math.max(y0 - g0, y1 - g1) < 0.6) continue;
        const T = 1.3, c = (x, z, o, y) => [x + nx * o, y, z + nz * o], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        face(B, [c(x0, z0, -RAIL_HW, y0 - T), c(x0, z0, RAIL_HW, y0 - T), c(x1, z1, RAIL_HW, y1 - T), c(x1, z1, -RAIL_HW, y1 - T)], [0, -1, 0], DECK_UNDER, PLAIN, uv);
        for (const sg of [-1, 1]) face(B, [c(x0, z0, RAIL_HW * sg, y0 - T), c(x1, z1, RAIL_HW * sg, y1 - T), c(x1, z1, RAIL_HW * sg, y1 + 0.5), c(x0, z0, RAIL_HW * sg, y0 + 0.5)], [nx * sg, 0, nz * sg], DECK_SIDE, PLAIN, uv);
        // piers at the 30 m marks along this span
        const s0 = (b.cum ||= (() => { const cm = [0]; for (let j = 2; j < P.length; j += 2) cm.push(cm[cm.length - 1] + Math.hypot(P[j] - P[j - 2], P[j + 1] - P[j - 1])); return cm; })())[i / 2 - 1] + L * f0, s1 = s0 + L / n;
        for (let sp = Math.ceil(s0 / 30) * 30; sp < s1; sp += 30) {
          const f = (sp - s0) / (s1 - s0), px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f, py = y0 + (y1 - y0) * f, pg = terrainHeight(px, pz);
          if (py - pg < 4) continue;
          const rq = nearestEdge(px, pz, 25); if (rq && rq.d < rq.e.width / 2 + 2.5) continue; // never in a road (or through a road bridge's deck: the Government Bridge carries the track on top)
          obox(B, px, pz, ux, uz, 1.0, 1.6, pg - 1.5, py - T, PIER, PLAIN);
          if (solid) { const bx2 = makeBox(px, pz, ux, uz, 1.0, 1.6, pg - 1.5, py - T - (pg - 1.5)); bx2.pier = true; solid.push(bx2); }
        }
      }
    }
  }
}

// Run a tile build to the end in one go (preload, or anything that needs the tile right now).
export function runSteps(gen) { let r; do r = gen.next(); while (!r.done); return r.value; }
export const buildTile = (t) => runSteps(buildTileSteps(t));
export const buildTileLite = (t) => runSteps(buildTileLiteSteps(t));
// Build everything for a tile. Returns {group, boxes, trees, lights, foot, junk}.
// A generator: it yields between steps of about a millisecond or two, so stream.js can spread one tile over several
// frames (a whole tile is 10-25 ms). Nothing it touches is shown or registered until it returns.
export function* buildTileSteps(t) {
  applyArchetypes(t); // normally done when the data arrived (stream.js onData); this is the safety net
  const group = new THREE.Group();
  const add = (geo, mat, shadow, recv = true) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = recv; m.matrixAutoUpdate = false; if (mat?.userData.last) m.renderOrder = mat.userData.last; group.add(m); };
  // one buffer per material: grass parkways join the terrain, poles / posts / pylons / silos join the buildings
  // (plain atlas cell), and every text panel shares one material (lit ones flagged per vertex)
  const groundB = new Buf('terrain'); yield* buildTerrain(t, groundB);
  yield;
  const roadB = new Buf('street'), roadLoB = new Buf('street'), lotB = new Buf('street'), walkB = new Buf('street'), markB = new Buf();
  const bB = new Buf('facade'), sB = new Buf(), gB = new Buf(), glowB = new Buf(true), namesB = new Buf(true), cropB = new Buf('street');
  const litB = namesB, solidB = bB;
  // boxes: the old per-prop boxes (not registered; stream.js makes walls from the data). solid: new things that block
  // (utility poles, walls, billboards, silos, towers, sheds, pylons), registered by stream.js with the tile
  const boxes = [], solid = [], foot = [], junk = [], trees = [], wires = [], newK = [], bigBoxes = [], yards = [], dealers = [], posts = [], doors = [];
  const deckB = new Buf(); yield* buildRoads(t, roadB, roadLoB, walkB, markB, groundB, false, deckB, solid, lotB);
  yield;
  const lightsMapped = [];
  const has = dataPoints(t, junk, lightsMapped, solid, solidB, namesB, trees, posts);
  Object.assign(has, dataLines(t, junk, solid, solidB, lotB));
  yield;
  yield* buildBuildings(t, bB, boxes, foot, sB, gB, junk, { glowB, litB, namesB, solidB, lotB, newK, bigBoxes, yards, dealers, has, solid, posts, doors });
  if (doors) markBuilt(t.ox + 1, t.oz + 1);
  const lights = [...lightsMapped, ...streetLights(t, junk, lightsMapped)];
  parkingDetail(t, markB, lights, junk, bigBoxes, dealers, solidB);
  yield;
  streetSigns(t, namesB, solidB, boxes, posts);
  regionPlaces(t, { junk, lights, trees, posts, solid, SB: solidB, NB: namesB, walkB, groundB, lotB, markB });
  yield;
  powerLines(t, junk, wires, solid);
  crops(t, cropB, yards);
  yield;
  if (!t.kAdded) { for (const v of newK) t.k.push(v); t.kAdded = true; } // driveway cars join the parked-car spots (once)
  add(cropB.geometry(), M.crop, false);
  add(groundB.geometry(), M.terrain, false);
  add(walkB.geometry(), M.walk, false);
  add(lotB.geometry(), M.lot || M.road, false);
  add(roadLoB.geometry(), M.roadLo || M.road, false);
  add(roadB.geometry(), M.road, false);
  add(markB.geometry(), M.mark, false);
  yield;
  railDecks(t, deckB, solid);
  add(deckB.geometry(), M.lod, true);
  add(bB.geometry(), M.building, true);
  yield;
  add(sB.geometry(), M.signs, false);
  add(gB.geometry(), M.graffiti, false);
  add(glowB.geometry(), M.glow, false, false);
  add(namesB.geometry(), M.names, false);
  if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); g.computeBoundingSphere(); const w = new THREE.LineSegments(g, M.wire); w.matrixAutoUpdate = false; group.add(w); }
  const rB = new Buf(); buildRail(t, rB); add(rB.geometry(), M.rail, false);
  yield;
  const DLt = doorsIn(t.ox - 10, t.oz - 10, t.ox + TILE + 10, t.oz + TILE + 10).concat(doors); // (a street tree isn't planted in front of a door either: the Davenport Bank had one in its doorway)
  for (let i = 0; i < t.t.length; i += 4) {
    const x = t.t[i] + t.ox, z = t.t[i + 1] + t.oz;
    if (doorHit(DLt, x, z, 0.6)) continue;
    trees.push({ x, z, y: terrainHeight(x, z), kind: t.t[i + 2], s: t.t[i + 3] / 10, seed: hash(x * 3.1 + z) });
    boxes.push(makeBox(x, z, 1, 0, 0.22 * t.t[i + 3] / 10, 0.22 * t.t[i + 3] / 10, terrainHeight(x, z) - 1, 6));
  }
  yield* streetProps(t, junk, boxes, has);
  yield;
  validatePlacements(t, junk, lights, doors); // the last word: nothing on a carriageway, in a junction, inside a building or in front of a door
  for (const l of lights) boxes.push(makeBox(l.x, l.z, 1, 0, 0.12, 0.12, l.y - 0.5, 8));
  return { group, boxes, solid, trees, lights, foot, junk, posts, doors };
}

// ---------- far LOD: what a tile looks like past the full-detail radius (stream.js swaps it for buildTile up close) ----------
// Coarser ground, the road surfaces and sidewalks (no paint), and every building as one plain extruded shell (gabled when
// its archetype has a pitched roof) in one vertex-coloured mesh: about five draw calls a tile. No props, signs or lights.
export function* buildTileLiteSteps(t) {
  applyArchetypes(t);
  const group = new THREE.Group();
  const add = (geo, mat, shadow) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; if (mat?.userData.last) m.renderOrder = mat.userData.last; group.add(m); };
  const groundB = new Buf('terrain'), roadB = new Buf('street'), roadLoB = new Buf('street'), walkB = new Buf('street'), bB = new Buf('facade');
  yield* buildTerrain(t, groundB, 8);
  yield;
  const deckB = new Buf(); yield* buildRoads(t, roadB, roadLoB, walkB, null, groundB, true, deckB);
  yield;
  const foot = [], trees = [], FLAT = lin(0x8a8883), RM = at('membrane', 0, 0, 0);
  const one = (rec, bi) => {
    const [rel, baseY, hgt, pitched, style] = rec, a = rec.arch || {}, n = rel.length / 2; if (n < 3 || a.canopy) return;
    const pts = new Float32Array(rel.length); for (let i = 0; i < rel.length; i++) pts[i] = rel[i] + (i % 2 ? t.oz : t.ox);
    foot.push(pts);
    const seed = t.tx * 7919 + t.tz * 104729 + bi * 31, HS = HOUSE[a.style];
    let fp = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; fp += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; }
    fp = Math.abs(fp) / 2;
    let form = roofForm(a, pitched, fp);
    const top = baseY + hgt, sloped = form !== 'flat';
    let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += pts[i * 2]; cz += pts[i * 2 + 1]; } cx /= n; cz /= n;
    const D2 = wallSpec(rec, a, seed, fp, cx, cz, sloped), K = look(D2), walls = []; if (a.style === 'barn') { K.surf = 'siding'; K.tint = D2.tint; }
    for (let i = 0; i < n; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[((i + 1) % n) * 2], z1 = pts[((i + 1) % n) * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) { walls.push({ L: 0 }); continue; }
      let ox = (z1 - z0) / L, oz = -(x1 - x0) / L; if (pointInPoly((x0 + x1) / 2 + ox * 0.3, (z0 + z1) / 2 + oz * 0.3, pts)) { ox = -ox; oz = -oz; }
      walls.push({ x0, z0, L, ux: (x1 - x0) / L, uz: (z1 - z0) / L, ox, oz, street: L > 8, party: false });
    }
    drawWalls(bB, D2, K, walls, baseY, top, null, true);
    const rc = () => lin(tagCol(a.roofCol) ?? (STYLE_LOOK[a.style] ? pick(STYLE_LOOK[a.style][2], seed + 8) : a.style === 'silo' || a.style === 'bin' ? 0x9aa0a6 : a.style === 'shed_big' ? 0x8f9396 : ROOF_TINTS[Math.floor(hash(seed + 8) * ROOF_TINTS.length)])); // as the detailed roof
    const parts = form !== 'flat' && form !== 'cone' ? roofParts(pts, cx, cz) : null;
    if (form === 'cone') { // silos and bins
      const r = Math.sqrt(fp / Math.PI), apex = [cx, top + r * (a.style === 'silo' ? 0.6 : 0.42), cz], c = rc(), SM = at('seam', 0, 0, 0);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(bB, [pts[i * 2], top, pts[i * 2 + 1]], [pts[j * 2], top, pts[j * 2 + 1]], apex, c, SM, [[0, 0], [2, 0], [1, r]], [cx, top - 1, cz]); }
    } else if (parts) { // the same roofs as the detailed tile (roofParts / roofSlab), top and gable ends only
      const L = { rt: rc(), SH: at(a.style === 'barn' || a.style === 'shed_big' ? 'seam' : 'shingle', 0, 0, 0), pl: PLAIN, wall: K.tint, surf: K.surf, seed: K.seed, trim: K.trim, attic: D2.house, baseY, lite: true };
      for (const p of parts) roofSlab(bB, p, form, top, roofRise(a, p.hw * 2), roofEave(a), L);
    }
    if (form !== 'cone' && (!parts || parts.rest > 0.5)) { // flat roofs (and the bits of an outline no pitched roof covers)
      const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
      const idx = contour.map((p) => bB.v(p.x, parts ? top - 0.05 : top, p.y, 0, 1, 0, ...FLAT, p.x - t.ox, p.y - t.oz, RM));
      for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(contour, [])) { const pa = contour[ia], pb = contour[ib], pc = contour[ic], cr = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x); if (cr < 0) bB.i.push(idx[ia], idx[ib], idx[ic]); else bB.i.push(idx[ia], idx[ic], idx[ib]); }
    }
  };
  for (let bi = 0; bi < t.b.length; bi++) { one(t.b[bi], bi); if ((bi & 15) === 15) yield; }
  yield;
  for (let i = 0; i < t.t.length; i += 4) { const x = t.t[i] + t.ox, z = t.t[i + 1] + t.oz; trees.push({ x, z, y: terrainHeight(x, z), kind: t.t[i + 2], s: t.t[i + 3] / 10, seed: hash(x * 3.1 + z) }); }
  add(groundB.geometry(), M.terrain, false);
  add(walkB.geometry(), M.walk, false);
  add(roadLoB.geometry(), M.roadLo || M.road, false);
  add(roadB.geometry(), M.road, false);
  add(bB.geometry(), M.building, true);
  railDecks(t, deckB, null);
  add(deckB.geometry(), M.lod, true);
  return { group, boxes: [], solid: [], trees, lights: [], foot, junk: [], posts: [], lite: true };
}
