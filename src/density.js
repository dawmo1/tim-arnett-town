// How busy a place is (Dain, 2026-12-09: "there shouldnt be the same amount of people out on a country road than in
// davenport"). His ranked map: every town 1-5, the countryside 1. density(x, z) is a multiplier for walkers, traffic
// and parked cars there, blended smoothly over about 600 m so nothing pops at a town line. Pure: every client gets the
// same number for the same spot (parked cars come from the spot alone, so they must agree).
import { D, townAt } from './city/data.js';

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
