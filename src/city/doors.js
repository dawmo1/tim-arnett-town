// Doorways that street props keep clear of (Dain, 2026-12-15: "make sure stuff like benches arent infront of doors").
// One list of keep-clear circles { x, z, r, car } that the tile builder's last pass (detail.js validatePlacements)
// checks every bench, bin, newspaper box, hydrant, planter, street light and parked car against. car: the circle is a
// drive-in path (a mod shop's roll-up door, a garage spot, a hangar apron): parked cars stay out of it too.
// Where they come from:
// - the tile's own buildings: house front doors, garage doors, the painted doors of storefronts, truck docks (tile.js)
// - the region modules: property doors and garage spots (`props`), businesses (`biz`), the 1:1 towns' real shops (`stores`),
//   the spot in front of each ATM (`atms`)
// - the mod shops' roll-up doors (shopdoors.js), the airport hangars (hangars.js) and the crew businesses (crewspots.js)
// - anything registered at run time with addDoor (economy.js: the walk-in stores it plans before the tiles round them build)
import { HANGAR_DOORS } from './hangars.js';
import { MODSHOP_DOORS } from './shopdoors.js';
import { SPOTS as CREW_BIZ } from './crewspots.js';
import { regionsIn } from '../regions/index.js';

// The doors the tile builder really draws near a property (house front doors, garage doors, painted shop doors), so
// propcut.js can open that very door: { kind: 'front' | 'gar', x, z (on the wall), nx, nz, y, w, h, col, shop, dep (a
// porch's depth), b (which building), det (a garage standing by itself) }
const drawn = new Map();
export function noteDoor(d) { drawn.set(`${d.kind}${d.x.toFixed(1)}_${d.z.toFixed(1)}`, d); }
// has the tile there been built in full (its doors known)?
const built = new Set(), key = (x, z) => `${Math.floor(x / 200)}_${Math.floor(z / 200)}`;
export const doorsBuilt = (x, z) => built.has(key(x, z));
export const markBuilt = (x, z) => built.add(key(x, z));
export function doorsDrawn(kind, x, z, r) { const L = []; for (const d of drawn.values()) if (d.kind === kind && Math.hypot(d.x - x, d.z - z) < r) L.push(d); return L.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); }
// the properties whose doors could be on a building in this box
export function propsNear(x0, z0, x1, z1, m = 45) { const L = []; for (const r of regionsIn(x0 - m, z0 - m, x1 + m, z1 + m)) for (const p of r.props || []) if (p.tier !== 'hangar' && p.x > x0 - m && p.x < x1 + m && p.z > z0 - m && p.z < z1 + m) L.push(p); return L; }

const extra = [];
export function addDoor(x, z, r = 1.5, car = false) { if (isFinite(x) && isFinite(z)) extra.push({ x, z, r, car }); }

// a door at (x, z) facing out along heading h (atan2 of the outward normal): a circle just outside it
const out = (L, x, z, h, d, r, car = false) => L.push({ x: x + Math.sin(h) * d, z: z + Math.cos(h) * d, r, car });

let statics = null;
function fixed() {
  if (statics) return statics;
  statics = [];
  // mod shops: the door is 4.2 m wide and cars drive straight in, so the lot in front of it stays clear for 8 m
  for (const [, x, z, h] of MODSHOP_DOORS) for (const d of [1.2, 3.8, 6.4]) out(statics, x, z, h, d, 2.8, true);
  for (const [x, z] of HANGAR_DOORS) statics.push({ x, z, r: 6, car: true });
  // crew businesses (crewspots.js): the door and the yard in front of it, where the jobs' vans pull up
  for (const s of CREW_BIZ) { statics.push({ x: s.x, z: s.z, r: 1.6 }); for (const d of [3, 7]) out(statics, s.x, s.z, s.h + Math.PI, d, 3, true); }
  // the Davenport Bank's front door on 3rd St (a landmark model: no tile door of its own; heistbank.js builds the entrance)
  statics.push({ x: 141, z: 140.4, r: 2.8 });
  return statics;
}

// every keep-clear circle touching the box (x0, z0)-(x1, z1)
export function doorsIn(x0, z0, x1, z1) {
  const L = [];
  for (const c of fixed()) L.push(c);
  for (const c of extra) L.push(c);
  for (const r of regionsIn(x0, z0, x1, z1)) {
    // property: the door (h faces into the building) and the garage spot in front of it
    for (const p of r.props || []) {
      if (!isFinite(p.x) || !isFinite(p.z)) continue;
      L.push({ x: p.x, z: p.z, r: 1.4 });
      if (isFinite(p.h)) out(L, p.x, p.z, p.h + Math.PI, 1.0, 1.3);
      if (Array.isArray(p.car) && isFinite(p.car[0])) L.push({ x: p.car[0], z: p.car[1], r: p.tier === 'hangar' ? 8 : 3, car: true });
    }
    // businesses for sale: x, z is the sidewalk at the door
    for (const b of r.biz || []) L.push({ x: b.x, z: b.z, r: 1.6 });
    // ATMs: where you stand to use one
    for (const [x, z, h = 0] of r.atms || []) L.push({ x: x + Math.sin(h) * 0.85, z: z + Math.cos(h) * 0.85, r: 0.8 });
    // the 1:1 towns' real shops: the front door (or the counter ring's exact spot)
    for (const s of r.stores || []) {
      L.push({ x: s.x, z: s.z, r: 1.4 });
      if (Array.isArray(s.door)) L.push({ x: s.door[0], z: s.door[1], r: 1.4 });
    }
  }
  return L.filter((c) => c.x + c.r > x0 && c.x - c.r < x1 && c.z + c.r > z0 && c.z - c.r < z1);
}
// the first circle (x, z) with radius rad falls in, or null. mode 'car': only the drive-in paths (a car at the kerb);
// 'lot': every circle but a house's own garage door (nocar: a car on the driveway in front of it is where it belongs)
export function doorHit(L, x, z, rad = 0, mode = '') {
  for (const c of L) {
    if ((mode === 'car' && !c.car) || (mode === 'lot' && c.nocar)) continue;
    const r = c.r + rad; if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) return c;
  }
  return null;
}
