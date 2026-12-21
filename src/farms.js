// Farm machines parked in farmyards (Phase 10, ACT-26): a tractor, a combine or a semi with its trailer standing by
// the barns, round Geneseo, Colona and the country. Everything comes from the map tile alone (its OSM farmyard cells
// and a hash of the tile), so every player has the same machine in the same yard with the same id, like the kerb cars.
// main.js manageParked builds them within 400 m; a machine taken off its yard keeps its id (vehById), so the yard stays
// empty while it's out.
import * as W from './world.js';
import { C } from './city/data.js';
import { V, parkedColor } from './vehicles.js';

const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const cache = new WeakMap(); // tile -> its spots (worked out once per loaded tile)
const OPEN = new Set([C.farmyard, C.farm, C.meadow, C.lawn]);
const KINDS = [[V.TRACTOR, 5], [V.COMBINE, 2.5], [V.SEMI, 2.5]];

function cls(t, i, j) { return i < 0 || j < 0 || i > 49 || j > 49 ? -1 : t.c[j * 50 + i]; }
// open ground (no building, water or road) along a box len x wid round (x, z) heading h
function openBox(x, z, h, len, wid) {
  const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  for (let a = -len / 2; a <= len / 2 + 0.01; a += 2) for (let b = -wid / 2; b <= wid / 2 + 0.01; b += wid / 2) {
    const px = x + fx * a + rx * b, pz = z + fz * a + rz * b;
    if (!OPEN.has(W.classAt(px, pz)) || W.noGo(px, pz) || !W.isLand(px, pz)) return false;
  }
  return true;
}
function spotsOf(t) {
  let out = cache.get(t);
  if (out) return out;
  out = [];
  cache.set(t, out);
  if (!t.c) return out;
  // a farmyard: at least 40 of the tile's 4 m cells (640 m²), and only in the country (no yard in town counts)
  let n = 0;
  for (let k = 0; k < 2500; k++) if (t.c[k] === C.farmyard) n++;
  if (n < 40 || hash(t.tx, t.tz) > 0.7) return out; // (not every farm has its machines out)
  // the yard cell with the lowest hash among those with yard all round (away from the barns' walls)
  let best = null, bh = 2;
  for (let j = 2; j < 48; j++) for (let i = 2; i < 48; i++) {
    if (t.c[j * 50 + i] !== C.farmyard) continue;
    let ok = true;
    for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2; di++) if (cls(t, i + di, j + dj) !== C.farmyard) { ok = false; break; }
    if (!ok) continue;
    const h = hash(t.tx * 50 + i, t.tz * 50 + j);
    if (h < bh) { bh = h; best = { x: t.ox + i * 4 + 2, z: t.oz + j * 4 + 2 }; }
  }
  if (!best) return out;
  const u = hash(t.tz + 0.5, t.tx - 0.5);
  let tot = 0; for (const [, w] of KINDS) tot += w;
  let r = u * tot, ti = KINDS[0][0];
  for (const [k, w] of KINDS) { r -= w; if (r <= 0) { ti = k; break; } }
  // a heading that fits: try eight round from a hashed start
  const h0 = hash(t.tx - 3, t.tz + 7) * Math.PI * 2, len = ti === V.SEMI ? 7.5 : ti === V.COMBINE ? 8.5 : 5;
  for (let k = 0; k < 8; k++) {
    const h = h0 + k * Math.PI / 4;
    if (!openBox(best.x, best.z, h, len, 3.6)) continue;
    const s = { id: 'fm' + t.key, ti, x: best.x, z: best.z, h, color: parkedColor(ti, hash(t.tx + 9, t.tz - 9)) };
    // a semi: its trailer stands beside it, dropped, ready to back under (trailer.js park)
    if (ti === V.SEMI) {
      const rx = Math.cos(h), rz = -Math.sin(h);
      for (const side of [1, -1]) {
        const tx = best.x + rx * side * 4.2, tz = best.z + rz * side * 4.2;
        if (openBox(tx, tz, h, 12.2, 2.6)) { s.tr = { id: 'ft' + t.key, x: tx, z: tz, h }; break; }
      }
    }
    out.push(s);
    break;
  }
  return out;
}
// the farm machines within r of (px, pz) whose tile is loaded
export function farmSpots(px, pz, r = 400) {
  const out = [];
  for (const t of W.tiles.values()) {
    if (Math.abs(t.ox + 100 - px) > r + 100 || Math.abs(t.oz + 100 - pz) > r + 100) continue;
    for (const s of spotsOf(t)) if (Math.hypot(s.x - px, s.z - pz) < r) out.push(s);
  }
  return out;
}
