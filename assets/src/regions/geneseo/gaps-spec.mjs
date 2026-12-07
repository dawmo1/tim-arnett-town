// Geneseo "Gaps": the notable non-house buildings that fell between the district models (docs/geneseo-gaps.md): the north
// water tower, the old Rock Island depot, park shelters, gazebos, the cabins, steel and commercial buildings. Same pipeline
// as downtown-spec.mjs (this file is a copy with its own list): picks each real footprint out of data/tiles and writes
// gaps.json for gaps.py (Blender: downtown.py's styles plus a few of its own). `--entries` prints the region entries.
//   node assets/src/regions/geneseo/gaps-spec.mjs            (writes gaps.json)
//   node assets/src/regions/geneseo/gaps-spec.mjs --entries  (prints the region entries)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRoads, tileGround } from '../../../../tools/data-read.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const DATA = ROOT + 'data/';
const X0 = 33350, X1 = 37750, Z0 = 4650, Z1 = 10850;

// ---- the buildings. Same fields as downtown-spec.mjs, plus:
//  pitch: ridge height over the eave for gable / hip roofs (steel buildings: low), oparts: [[4 game corners], eave, ridge,
//  kind] pitched volumes on rotated rectangles, also: [[x, z, half]] more map footprints this model replaces (clear boxes),
//  styles from gaps.py: watertower, gazebo, cabin (log walls), dugout
const STEEL = '#e4e4df', STEEL2 = '#c9ccce', BRICK = '#8a4a36';
const SPECS = [
  // ---- N College Ave by North Cemetery: the north water tower and the plant beside it, the commercial building on the corner
  { c: 'gap-n-college', sel: 'wt', poly: [[34817.6, 6869.9], [34820.4, 6869.9], [34820.4, 6872.6], [34817.6, 6872.6]], style: 'watertower', H: 36,
    wall: '#eef1f2', trim: '#c9d0d4', signs: [['GENESEO', 0, 2.2]], also: [[34819, 6871.2, 3]], name: 'North water tower (white steel, 36 m; OSM node 13943702383)' },
  { c: 'gap-n-college', sel: [34870, 6880], style: 'industrial', H: 8, wall: '#e2e1dc', trim: '#8f8d88', front: 'E', doors: 2, name: 'Utility plant beside the north water tower (round settling beds behind; use not confirmed)' },
  { c: 'gap-n-college', sel: [34974.3, 6779.8], style: 'office', fl: 1, H: 4.6, wall: '#b7a487', trim: '#ece6d8', front: 'W', name: 'Commercial building, N College Ave (south of North Cemetery)' },
  { c: 'gap-n-college', sel: 1579507726, style: 'shelter', H: 5.2, wall: '#e9e9e6', trim: '#e9e9e6', roof: 'hip', roofc: '#9cc3dc', name: 'Hammond-Henry Hospital entrance canopy (light blue metal hip roof)' },
  { c: 'gap-n-college', sel: 1527422767, style: 'shelter', H: 5, wall: '#e9e9e6', trim: '#e9e9e6', roof: 'shell', roofc: '#d9d9d6', name: 'Hammond-Henry Hospital drive-up canopy' },
  { c: 'gap-n-college', sel: 1502536138, style: 'gazebo', H: 2.8, wall: '#f2f0ea', trim: '#f2f0ea', roofc: '#4a4c50', name: 'Hammond-Henry Hospital garden gazebo' },
  // ---- along the railroad east of downtown: the old Rock Island depot, the red-roofed yard building, the white building by the tracks
  { c: 'gap-e-tracks', sel: [35350.4, 7774.5], style: 'house', fl: 1, H: 4.4, wall: '#d8c7a3', trim: '#6b4a32', roof: 'hip', roofc: '#5d6064', front: 'N',
    signs: [['SELLMAN COX AGENCY', 0.5, 0.34]], name: 'Old Rock Island Lines depot, now the Sellman Cox Agency (insurance)' },
  { c: 'gap-e-tracks', sel: 'red', poly: [[35708, 7784.3], [35731.5, 7784.3], [35731.5, 7824.2], [35708, 7824.2]], style: 'industrial', H: 6, wall: '#d9d4c8', trim: '#7a2a22',
    roof: 'gable', roofc: '#7b2f25', pitch: 2.6, front: 'E', doors: 2, also: [[35715.3, 7799.1, 0.5], [35732.9, 7804.7, 0.5]], name: 'Red-roofed steel building and yard, E Exchange St (use not found; no sign)' },
  { c: 'gap-e-tracks', sel: [35665.5, 7833.3], style: 'industrial', H: 6, wall: '#e3e1da', trim: '#8f8d88', front: 'N', doors: 2, name: 'White-roofed building by the tracks, E Exchange St' },
  { c: 'gap-e-tracks', sel: 1549792482, style: 'apartments', fl: 2, wall: '#c9bfa9', trim: '#f2eee4', roof: 'flat', name: 'Fourplex, E Park St' },
  // ---- N Center St at W Exchange St: the L-shaped building (two hip roofs)
  { c: 'gap-n-center', sel: [35023.9, 7595.4], style: 'office', fl: 2, H: 6.8, wall: '#b9aa93', trim: '#efe9dc', roofc: '#4b4d50', front: 'E',
    oparts: [[[[35017, 7575.5], [35043.1, 7580.6], [35039.5, 7599.3], [35013.4, 7594.2]], 6.8, 9.6, 'hip'], [[[35006.6, 7591.1], [35036.2, 7596.9], [35032.7, 7615.9], [35002.9, 7610]], 6.8, 9.6, 'hip']],
    name: 'L-shaped building, N Center St at W Exchange St (use not found; no sign)' },
  // ---- City Park: the gazebo by Main St
  { c: 'gap-city-park', sel: 706132435, style: 'gazebo', H: 3.0, wall: '#f4f2ec', trim: '#f4f2ec', roofc: '#6d6f72', name: 'City Park gazebo (white octagon)' },
  // ---- E North St: the pavilion and the gazebo by the community centre
  { c: 'gap-north-st', sel: 707068600, style: 'shelter', H: 3.4, wall: '#7a5638', trim: '#efe8da', roof: 'gable', roofc: '#3f5446', name: 'Picnic pavilion, E North St' },
  { c: 'gap-north-st', sel: 1503502753, style: 'gazebo', H: 2.8, wall: '#f2f0ea', trim: '#f2f0ea', roofc: '#3f5446', name: 'Gazebo, E North St' },
  // ---- industry east of Chicago St: Pinks' Bus garages, the steel buildings
  { c: 'gap-east-ind', sel: 707189438, style: 'industrial', H: 5, wall: '#e6e6e1', trim: '#8f8d88', roofc: '#d6d6d2', front: 'W', doors: 3, signs: [["PINKS' BUS", 0.5, 0.8]],
    parts: [[36176, 8191.9, 36236.2, 8211.9, 5, 6.6, 'x'], [36189, 8211.9, 36236, 8229.5, 5, 6.4, 'x'], [36188.8, 8229.4, 36252, 8244.2, 5, 6.4, 'x']], name: "Pinks' Bus Service garages (school buses)" },
  { c: 'gap-east-ind', sel: 707189440, style: 'industrial', H: 6, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#e8e8e4', pitch: 1.2, front: 'W', doors: 2, name: 'Steel building behind the bus garages' },
  { c: 'gap-east-ind', sel: 707481747, style: 'industrial', H: 6.4, wall: '#b8b5ad', trim: '#6f6d68', roofc: '#3d3e40', front: 'E', doors: 2, name: 'Industrial building, S Chicago St by the railroad' },
  { c: 'gap-east-ind', sel: 1547581093, style: 'industrial', H: 6, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, front: 'S', doors: 2, name: 'Steel building, N Chicago St east side' },
  { c: 'gap-se-steel', sel: 458558739, style: 'industrial', H: 6, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#ececec', pitch: 1.4, front: 'E', doors: 2, name: 'Steel building off US 6 east (industrial)' },
  // ---- S Oakwood / S State south of Main: the deli building, Ed Morse Ford, the canopy by the school
  { c: 'gap-s-oakwood', sel: 1500958043, poly: [[35319.6, 8811.2], [35368.9, 8811.2], [35368.4, 8832.9], [35319.5, 8832.8]], also: [[35344.1, 8821.2, 0.5]], style: 'shop', fl: 1, H: 4.8, wall: '#9c7b5e', trim: '#efe8da', front: 'W', signs: [["GARY'S HOMETOWN DELI", 0.3, 0.42], ['NOSH GOOD MOOD FOOD', 0.75, 0.42]], name: "Gary's Hometown Deli and NOSH Good Mood Food" },
  { c: 'gap-ed-morse', sel: 706918123, style: 'civic', fl: 1, H: 5.6, wall: '#e8e8e6', trim: '#1c3f8f', front: 'N', signs: [['ED MORSE FORD', 0.5, 0.8]], name: 'Ed Morse Ford (dealership showroom and service)', addr: '1041 S State St' },
  { c: 'gap-millikin', sel: 1555349562, style: 'shelter', H: 3.2, wall: '#e9e9e6', trim: '#e9e9e6', roof: 'shell', roofc: '#d9d9d6', name: 'Canopy by Millikin Elementary' },
  // ---- Richmond Hill Park (H K Robinson Dr): shelters, restrooms, the outdoor stage, dugouts at Stone Field, the stand
  { c: 'gap-richmond', sel: 342875339, style: 'shelter', H: 3.4, wall: '#7a5638', trim: '#efe8da', roof: 'gable', roofc: '#5a3a2c', walls: false, name: 'Richmond Hill Park: big picnic shelter (lit)' },
  { c: 'gap-richmond', sel: 342875343, style: 'shelter', H: 3.0, wall: '#7a5638', trim: '#efe8da', roof: 'gable', roofc: '#5a3a2c', name: 'Richmond Hill Park: picnic shelter' },
  { c: 'gap-richmond', sel: 707235973, style: 'shelter', H: 3.0, wall: '#7a5638', trim: '#efe8da', roof: 'gable', roofc: '#5a3a2c', name: 'Richmond Hill Park: picnic shelter (roof)' },
  { c: 'gap-richmond', sel: 1498617437, style: 'gazebo', H: 2.8, wall: '#efe8da', trim: '#efe8da', roofc: '#5a3a2c', name: 'Richmond Hill Park: round shelter' },
  { c: 'gap-richmond', sel: 1498617438, style: 'shelter', H: 4.2, wall: '#6b4a32', trim: '#efe8da', roof: 'gable', roofc: '#4d3a2c', name: 'Richmond Hill Park: outdoor stage pavilion' },
  { c: 'gap-richmond', sel: 707235975, style: 'shelter', H: 2.8, wall: '#8b5a3c', trim: '#efe8da', roof: 'hip', roofc: '#4d3a2c', walls: true, name: 'Richmond Hill Park: restrooms' },
  { c: 'gap-richmond', sel: 707235981, style: 'shelter', H: 3.0, wall: '#7a5638', trim: '#efe8da', roof: 'hip', roofc: '#5a3a2c', name: 'Richmond Hill Park: pavilion (east)' },
  { c: 'gap-richmond-ball', sel: 342875346, style: 'shelter', H: 2.8, wall: '#8b5a3c', trim: '#efe8da', roof: 'hip', roofc: '#4d3a2c', walls: true, name: 'Richmond Hill Park ball fields: restrooms' },
  { c: 'gap-richmond-ball', sel: 342875342, style: 'shelter', H: 2.9, wall: '#8b5a3c', trim: '#efe8da', roof: 'gable', roofc: '#4d3a2c', walls: true, name: 'Richmond Hill Park ball fields: concession stand' },
  { c: 'gap-richmond-ball', sel: 1551640273, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Ball field dugout' },
  { c: 'gap-richmond-ball', sel: 1551640274, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Ball field dugout' },
  { c: 'gap-richmond-ball', sel: 1551640275, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Ball field dugout' },
  { c: 'gap-richmond-ball', sel: 1551640276, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Ball field dugout' },
  { c: 'gap-stone-field', sel: 1521088749, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Stone Field dugout' },
  { c: 'gap-stone-field', sel: 1521088750, style: 'dugout', H: 2.3, wall: '#9a958a', trim: '#9a958a', roofc: '#5d6064', name: 'Stone Field dugout' },
  { c: 'gap-stone-field', sel: 1521088753, style: 'shelter', H: 3.0, wall: '#7a5638', trim: '#efe8da', roof: 'hip', roofc: '#5a3a2c', name: 'Stone Field pavilion' },
  { c: 'gap-west-shelter', sel: 707235979, style: 'shelter', H: 3.0, wall: '#7a5638', trim: '#efe8da', roof: 'hip', roofc: '#5a3a2c', name: 'Picnic shelter, west end of Richmond Hill Park' },
  // ---- the cabins on the north edge: Ikes Park lodge on the Hennepin Canal, Cole Cabin on Roos Hill Rd
  { c: 'gap-ikes', sel: 1548228345, style: 'cabin', fl: 1, H: 3.2, wall: '#6e4a2e', trim: '#d9cdb5', roof: 'gable', roofc: '#3e4a3f', front: 'N', signs: [['IZAAK WALTON LEAGUE', 0.5, 0.3]], name: 'Ikes Park lodge (Izaak Walton League, Geneseo chapter)', addr: '22870 IL 82' },
  { c: 'gap-cole', sel: 1525013825, style: 'cabin', fl: 1, H: 3.0, wall: '#7a5434', trim: '#d9cdb5', roof: 'gable', roofc: '#4a4440', name: 'Cole Cabin (log cabin)', addr: '14798 Roos Hill Rd' },
  // ---- steel farm and shop buildings round the edges (white / grey ribbed metal, low gables)
  { c: 'gap-w-steel', sel: [33488.8, 6950.8], style: 'industrial', H: 5.5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.6, doors: 2, name: 'Steel shop building (skylights), west edge' },
  { c: 'gap-w-steel', sel: [33957.3, 7030.4], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, doors: 1, name: 'Steel building, W Elk St area' },
  { c: 'gap-w-steel2', sel: [33773.3, 7716.7], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, doors: 2, name: 'Steel building, west edge by the fields' },
  { c: 'gap-w-steel3', sel: [33553.6, 8464.1], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, doors: 1, name: 'Steel farm building, west edge' },
  { c: 'gap-w-main-yard', sel: [34583.1, 8320.8], style: 'industrial', H: 6, wall: '#dcdcd6', trim: '#8f8d88', front: 'S', doors: 2, name: 'White-roofed shop and yard, W Main St area (no sign)' },
  { c: 'gap-w-exchange', sel: [34567.4, 7560.9], style: 'industrial', H: 5.5, wall: STEEL2, trim: '#6f6d68', roof: 'gable', roofc: '#a9adb0', pitch: 1.4, front: 'S', doors: 2, name: 'Grey steel building by the railroad, west side' },
  { c: 'gap-ne-steel', sel: [36365.7, 5684.5], style: 'industrial', H: 5.5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.6, doors: 2, name: 'Steel building, north-east edge' },
  { c: 'gap-ne-steel', sel: [36225.1, 5704.4], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, doors: 2, name: 'Steel building, north-east edge' },
  { c: 'gap-ne-steel', sel: [36204.1, 5600.3], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#dcdedf', pitch: 1.4, doors: 2, name: 'Steel farm building, north-east edge' },
  { c: 'gap-n-steel', sel: [35041.4, 5738.4], style: 'industrial', H: 5.5, wall: '#b9c3c8', trim: '#6f6d68', roof: 'gable', roofc: '#9fb0ba', pitch: 1.4, doors: 2, name: 'Steel farm building by the grain bins, north edge' },
  { c: 'gap-far-ne', sel: [36478.2, 4842.1], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#eeeeea', pitch: 1.4, doors: 1, name: 'Steel farm building, far north-east' },
  { c: 'gap-far-se', sel: [37363.9, 9894.4], style: 'industrial', H: 5, wall: STEEL, trim: '#8f8d88', roof: 'gable', roofc: '#e4e8ea', pitch: 1.4, doors: 2, name: 'Steel farm building, south-east edge' },
];
// map footprints of buildings that are gone (empty lots / grass / parking in both the Esri and NAIP aerials): cleared with
// the model entry of that cluster
const GHOSTS = {
  'gap-e-tracks': [[35344.4, 7732.5], [35420.8, 7755.9], [35458.8, 7768.4]], // the grain elevator site north of the depot (now an empty gravel lot)
  'gap-city-park': [[35012.7, 8039.6]], // W North St at Center St: grass
  'gap-n-college': [[35132.3, 6646.4]], // in the high school's parking lot
  'gap-se-steel': [[36419.1, 8373.8]], // graded dirt
};

// ---- data
const tiles = new Map();
const tileB = (tx, tz) => {
  const k = `${tx}_${tz}`; if (tiles.has(k)) return tiles.get(k);
  const f = DATA + `tiles/${k}.json`; let b = [];
  if (fs.existsSync(f)) b = JSON.parse(fs.readFileSync(f)).b.map(([rel, y, h, p, st, name, kind, x]) => {
    const pts = []; for (let i = 0; i < rel.length; i += 2) pts.push([rel[i] + tx * 200, rel[i + 1] + tz * 200]);
    return { pts, y, h, name, x: x || {}, tile: k };
  });
  tiles.set(k, b); return b;
};
const all = [];
for (let tx = Math.floor(X0 / 200); tx <= Math.floor(X1 / 200); tx++) for (let tz = Math.floor(Z0 / 200); tz <= Math.floor(Z1 / 200); tz++) all.push(...tileB(tx, tz));
const ctr = (P) => { let a = 0, x = 0, z = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c; } return [x / (3 * a), z / (3 * a)]; };
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
for (const b of all) b.c = ctr(b.pts);

const { edges } = loadRoads(DATA);
const roads = edges.filter((e) => e.name && e.pts.some((v, i) => i % 2 === 0 && v > X0 - 100 && v < X1 + 100 && e.pts[i + 1] > Z0 - 100 && e.pts[i + 1] < Z1 + 100));
const segDist = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, L = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / L)); return Math.hypot(x - a - t * dx, z - b - t * dz); };
const onRoad = (x, z) => { for (const e of roads) { const w = (e.width || 7) / 2 + 0.5; for (let i = 2; i < e.pts.length; i += 2) if (segDist(x, z, e.pts[i - 2], e.pts[i - 1], e.pts[i], e.pts[i + 1]) < w) return e.name; } return null; };

const ground = tileGround(DATA);
function pick(s) {
  if (s.poly) { const pts = s.poly; return { pts, y: Math.min(...pts.map(([x, z]) => ground(x, z))), h: s.H, name: s.name, x: { id: s.sel }, virtual: true, c: ctr(pts) }; } // a hand outline: not a map building, or a map footprint trimmed back off a street (the map one is cleared by `also`)
  if (typeof s.sel === 'number') return all.find((b) => b.x.id === s.sel);
  let best = null, bd = 1e9; for (const b of all) { const d = Math.hypot(b.c[0] - s.sel[0], b.c[1] - s.sel[1]); if (d < bd) { bd = d; best = b; } }
  if (bd < 8) return best;
  return all.find((b) => inPoly(s.sel[0], s.sel[1], b.pts)) || null; // an odd shape whose centroid is far off: the footprint holding the point
}

const out = {}, used = new Set();
for (const s of SPECS) {
  const b = pick(s);
  if (!b) { console.error('not found', s.sel, s.name); continue; }
  if (used.has(b)) { console.error('twice', s.sel); continue; }
  used.add(b);
  (out[s.c] ||= []).push({ s, b });
}

const clusters = [];
for (const [name, list] of Object.entries(out)) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ymin = 1e9;
  for (const { b } of list) { for (const [x, z] of b.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } ymin = Math.min(ymin, b.y); }
  const ax = Math.round((x0 + x1) / 2 * 10) / 10, az = Math.round((z0 + z1) / 2 * 10) / 10, ay = Math.round(ymin * 100) / 100;
  const blds = list.map(({ s, b }) => {
    // local Blender coords (x, -z), CCW
    let P = b.pts.map(([x, z]) => [+(x - ax).toFixed(2), +(-(z - az)).toFixed(2)]);
    let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A < 0) P = P.reverse();
    // drop near-duplicate points
    P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3; });
    const E = P.map((p, i) => {
      const q = P[(i + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      const nx = dy / L, ny = -dx / L; // outward (Blender)
      const mx = (p[0] + q[0]) / 2 + ax, mz = -((p[1] + q[1]) / 2) + az, gnx = nx, gnz = -ny; // game
      let party = false, st = 0, road = null;
      for (const o of all) { if (o === b) continue; if (Math.abs(o.c[0] - mx) > 80 || Math.abs(o.c[1] - mz) > 80) continue; if (inPoly(mx + gnx * 0.9, mz + gnz * 0.9, o.pts)) { party = true; break; } }
      if (!party) for (let t = 1.5; t <= 32; t += 1.5) { const r = onRoad(mx + gnx * t, mz + gnz * t); if (r) { st = t; road = r; break; } }
      const dir = Math.abs(gnx) > Math.abs(gnz) ? (gnx > 0 ? 'E' : 'W') : (gnz > 0 ? 'S' : 'N');
      return { L: +L.toFixed(2), party, st, road, dir };
    });
    // front edges: the edges facing the given side (or the nearest street), long enough
    let fdir = s.front;
    if (!fdir) { let best = null; E.forEach((e) => { if (e.st && e.L > 3 && (!best || e.st < best.st)) best = e; }); fdir = best ? best.dir : E.reduce((a, e) => (e.L > a.L ? e : a), E[0]).dir; }
    const front = E.map((e) => e.dir === fdir && !e.party && e.L > 2);
    if (!front.some(Boolean)) { let k = -1, bl = 0; E.forEach((e, i) => { if (e.dir === fdir && e.L > bl) { bl = e.L; k = i; } }); if (k >= 0) front[k] = true; }
    const main = front.reduce((k, f, i) => (f && (k < 0 || E[i].L > E[k].L) ? i : k), -1);
    const loc = (x, z) => [+(x - ax).toFixed(2), +(-(z - az)).toFixed(2)];
    return {
      id: b.x.id || null, name: s.name, addr: s.addr || null, style: s.style, base: +(b.y - ay).toFixed(2), osmH: b.h, P, E, front, main,
      fl: s.fl || 0, H: s.H || 0, wall: s.wall, trim: s.trim, roofc: s.roofc || null, roof: s.roof || 'flat', signs: s.signs || [], doors: s.doors || 0,
      porch: !!s.porch, pitch: s.pitch || 0, oparts: (s.oparts || []).map(([pts, eave, ridge, kind]) => [pts.map(([x, z]) => loc(x, z)), eave, ridge, kind || 'hip']), arched: !!s.arched, flag: !!s.flag, walls: !!s.walls, flat: s.flat || null,
      parts: (s.parts || []).map(([a, b2, c, d, eave, ridge, axis, kind]) => { const p0 = loc(a, d), p1 = loc(c, b2); return [p0[0], p0[1], p1[0], p1[1], eave, ridge, axis, kind || 'gable']; }),
      tower: s.tower ? [...loc(s.tower[0], s.tower[1]), s.tower[2], s.tower[3], s.tower[4]] : null,
      virtual: !!b.virtual, also: s.also || null, c: [+b.c[0].toFixed(1), +b.c[1].toFixed(1)], gp: b.pts.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]),
    };
  });
  clusters.push({ name, anchor: [ax, az], y: ay, ext: [x1 - x0, z1 - z0], blds });
}

if (process.argv.includes('--entries')) {
  // a 1 m clear box at a point inside each footprint: lotHits drops exactly the building it lands in
  const interior = (P) => { const [cx, cz] = ctr(P); if (inPoly(cx, cz, P)) return [cx, cz]; for (let r = 0.5; r < 20; r += 0.5) for (let a = 0; a < 6.28; a += 0.4) { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (inPoly(x, z, P) && inPoly(x + 0.6, z + 0.6, P) && inPoly(x - 0.6, z - 0.6, P) && inPoly(x + 0.6, z - 0.6, P) && inPoly(x - 0.6, z + 0.6, P)) return [x, z]; } return [cx, cz]; };
  const lines = ['    // --- district: Gaps ---', '    // Buildings between the districts (docs/geneseo-gaps.md); built by assets/src/regions/geneseo/gaps.py from gaps-spec.mjs',
    '    // (real OSM / Microsoft footprints). Exterior shells; collision is generated from the models. Extra clear boxes: the',
    '    // footprints of demolished buildings (empty lots in the aerials) and the water tower point the model replaces.'];
  for (const c of clusters) {
    const clear = c.blds.filter((b) => !b.virtual).map((b) => { const [x, z] = interior(b.gp); return `[${x.toFixed(1)}, ${z.toFixed(1)}, 0.5, 0.5]`; });
    for (const b of c.blds) for (const [x, z, r] of b.also || []) clear.push(`[${x}, ${z}, ${r || 0.5}, ${r || 0.5}]`);
    for (const [x, z] of GHOSTS[c.name] || []) clear.push(`[${x}, ${z}, 0.5, 0.5]`);
    const R = Math.round(Math.max(c.ext[0], c.ext[1]) / 2);
    lines.push(`    // ${c.blds.map((b) => b.name.replace(/ \(.*$/, '')).join('; ')}`);
    lines.push(`    { file: '${c.name}', x: ${c.anchor[0]}, z: ${c.anchor[1]}, y: ${c.y}, load: ${700 + R}, clear: [${clear.join(', ')}] },`);
  }
  lines.push('    // --- end district ---');
  console.log(lines.join('\n'));
} else {
  fs.writeFileSync(ROOT + 'assets/src/regions/geneseo/gaps.json', JSON.stringify(clusters));
  for (const c of clusters) console.log(c.name, c.anchor, c.y, c.blds.length, c.blds.map((b) => `${b.name.slice(0, 22)}:${b.E.map((e, i) => (b.front[i] ? 'F' : e.party ? 'p' : e.st ? 's' : '.')).join('')}`).join(' | '));
}
