// How busy a place is (Dain, 2026-12-09: "there shouldnt be the same amount of people out on a country road than in
// davenport"). His ranked map: every town 1-5, the countryside 1. density(x, z) is a multiplier for walkers, traffic
// and parked cars there, blended smoothly over about 600 m so nothing pops at a town line. Pure: every client gets the
// same number for the same spot (parked cars come from the spot alone, so they must agree).
import { D, townAt, district } from './city/data.js';

// Dain's ranks; towns not on his map get a rank by size (villages 2, hamlets 1.5)
const RANK = {
  Davenport: 5, Bettendorf: 5, Moline: 5, 'Rock Island': 4, 'East Moline': 4, Riverdale: 4, 'Panorama Park': 3,
  Silvis: 3, Milan: 3, 'Le Claire': 3, 'Port Byron': 3, Geneseo: 3, 'Carbon Cliff': 2.5,
  Colona: 2, 'Coal Valley': 2, Hampton: 2, 'Rapids City': 2, Buffalo: 2, 'Pleasant Valley': 2, 'Oak Grove': 2,
};
// rank -> share of today's crowd: 5 = 100%, 4 = 70%, 3 = 45%, 2 = 25%, 1 = 8%
const MULT = [0.08, 0.25, 0.45, 0.7, 1];
function rankAt(x, z) {
  const t = townAt(x, z);
  // (East Moline's limits take in miles of farmland to the east: only the built-up part, round the middle, counts)
  if (!t || Math.hypot(x - t.x, z - t.z) > Math.max(1500, t.r * 1.1)) return 1;
  let r = RANK[t.name] ?? (t.r > 600 ? 2 : 1.5);
  if (t.name === 'Moline') { const k = Math.min(1, Math.max(0, (x - 6200) / 1800)); r -= k * k * (3 - 2 * k); } // its south-east (by the airport) a 4
  return r;
}
// the blend: the rank here averaged with rings 300 m and 600 m out, never below the rank here (cached per 100 m)
const RING = [];
for (const [d, n] of [[300, 8], [600, 12]]) for (let i = 0; i < n; i++) RING.push([Math.cos((i / n) * Math.PI * 2) * d, Math.sin((i / n) * Math.PI * 2) * d]);
const cache = new Map();
export function rank(x, z) {
  const k = Math.floor(x / 100) * 100000 + Math.floor(z / 100);
  let r = cache.get(k);
  if (r === undefined) {
    if (!D.index) return 5; // (map not loaded yet: nothing to go on)
    const cx = Math.floor(x / 100) * 100 + 50, cz = Math.floor(z / 100) * 100 + 50;
    let s = rankAt(cx, cz) * 4, w = 4;
    for (const [dx, dz] of RING) { s += rankAt(cx + dx, cz + dz); w++; }
    r = Math.max(rankAt(cx, cz), s / w); // (in town: its full rank; the fade is on the country side, and the river doesn't thin a town)
    if (cache.size > 50000) cache.clear();
    cache.set(k, r);
  }
  return r;
}
export function density(x, z) {
  const r = Math.min(5, Math.max(1, rank(x, z))), i = Math.min(3, Math.floor(r - 1)), f = r - 1 - i;
  return MULT[i] + (MULT[i + 1] - MULT[i]) * f;
}

// ---------- what kind of street it is (Phase 11.g: "every town feels the same") ----------
// The hand-drawn middles of the other towns (Davenport has its own districts), then anywhere the map has a cluster of
// shops; the rest of a town is a quiet suburb. busy() goes on top of density(): people and moving cars only, not the
// parked ones (every client has to agree on those).
const MIDDLES = [
  [4650, 1450, 5550, 2250, 'downtown'], // Moline: 5th Avenue and John Deere Commons
  [-150, 1300, 750, 1950, 'downtown'], // Rock Island: the District
  [4700, -150, 6900, 330, 'strip'], // Bettendorf: State Street
  [11000, 450, 11800, 1150, 'strip'], // East Moline: 15th Avenue
  [19150, -8650, 19850, -7850, 'river'], // Le Claire: Cody Road and the levee
  [34800, 7450, 35400, 8200, 'strip'], // Geneseo: State Street and the park
  [2050, 1950, 2650, 2550, 'campus'], // Rock Island: Augustana
];
const BUSY = { downtown: 1, village: 0.8, riverfront: 0.7, river: 0.75, strip: 0.8, campus: 0.8, shops: 0.7, north: 0.7, west: 0.5, hilltop: 0.5, suburb: 0.42, rural: 1 };
const kinds = new Map();
export function streetKind(x, z) {
  const k = Math.floor(x / 100) * 100000 + Math.floor(z / 100); let s = kinds.get(k); if (s) return s; if (!D.index) return 'suburb';
  const cx = Math.floor(x / 100) * 100 + 50, cz = Math.floor(z / 100) * 100 + 50, m = MIDDLES.find((b) => cx > b[0] && cz > b[1] && cx < b[2] && cz < b[3]), d = district(cx, cz);
  if (m) s = m[4]; else if (d === 'rural') s = 'rural';
  else { s = d === 'town' ? 'suburb' : d; if (s === 'suburb' || s === 'west' || s === 'hilltop') { let n = 0; for (const p of D.index.poi) if (Math.abs(p.x - cx) < 170 && Math.abs(p.z - cz) < 170 && ++n > 5) break; if (n > 5) s = 'shops'; } }
  if (kinds.size > 20000) kinds.clear(); kinds.set(k, s); return s;
}
// the share of the town's crowd here, blended over the streets round about so it doesn't jump at a corner
export function busy(x, z) { let s = BUSY[streetKind(x, z)] * 2; for (const [a, b] of [[200, 0], [-200, 0], [0, 200], [0, -200]]) s += BUSY[streetKind(x + a, z + b)]; return s / 6; }
// the day's rhythm: [hour, cars, people]. Rush hour, lunch, a quiet small-hours city; bars keep the evening going
const HOURLY = [[0, 0.42, 0.34], [2, 0.24, 0.14], [4.5, 0.2, 0.1], [6, 0.65, 0.4], [7.5, 1.25, 0.85], [9.5, 0.9, 0.85], [11.5, 1, 1.15], [13.5, 0.95, 1], [15.5, 1.05, 0.95], [16.5, 1.3, 1.05], [18, 1.15, 1], [20, 0.8, 0.8], [22, 0.6, 0.55], [24, 0.42, 0.34]];
export function hourly(hour, who = 'people') {
  const c = who === 'cars' ? 1 : 2, h = ((hour % 24) + 24) % 24; let i = 0; while (i < HOURLY.length - 2 && HOURLY[i + 1][0] <= h) i++;
  const a = HOURLY[i], b = HOURLY[i + 1], k = (h - a[0]) / (b[0] - a[0]); return a[c] + (b[c] - a[c]) * k;
}
