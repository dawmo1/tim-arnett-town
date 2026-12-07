// Detailed procedural houses (basic, real-looking): the towns listed in HOUSE_REGIONS get their houses drawn by
// tile.js with clapboard walls on a concrete foundation, real 3D windows (frame, glass, sill) placed per wall and per
// storey by style, the front door and porch / stoop and garage doors as before, no painted-on windows. Per-house data
// (data/houses/<id>.json, tools/house-data.mjs) gives each house its real roof colour from the aerial imagery.
// Other towns keep the standard house look. To add a town: an entry here (and run tools/house-data.mjs <id>).
export const HOUSE_REGIONS = [
  { id: 'geneseo', bounds: [33350, 4650, 37750, 10850], data: 'geneseo' },
];
export const houseRegion = (x, z) => HOUSE_REGIONS.find((r) => x >= r.bounds[0] && x < r.bounds[2] && z >= r.bounds[1] && z < r.bounds[3]) || null;

// ---------- per-house data (roof colour), keyed by the footprint's vertex centroid on a 2 m grid ----------
const grids = new Map(); // region id -> Map(cellKey -> [[x, z, rec]])
const loading = new Map();
const ck = (i, j) => i * 100003 + j;
// The aerial picture's roof colour -> the roof's paint: NAIP is bright and hazy from 7 km up, so darken it (a power curve
// that keeps white metal roofs light) and give back a little of the saturation the haze takes
export function roofTone(hex) {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), m = (c[0] + c[1] + c[2]) / 3;
  const o = c.map((v) => Math.max(0, Math.min(1, m + (v - m) * 1.1)) ** 1.5);
  return '#' + o.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
function loadData(R) {
  if (!loading.has(R.id)) {
    loading.set(R.id, fetch(new URL(`../../data/houses/${R.data}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const g = new Map();
      for (const [x10, z10, rc] of j?.h || []) { const x = x10 / 10, z = z10 / 10, k = ck(Math.floor(x / 2), Math.floor(z / 2)); let a = g.get(k); if (!a) g.set(k, (a = [])); a.push([x, z, { rc: roofTone(rc) }]); }
      grids.set(R.id, g);
    }, (e) => { console.warn('house data', R.id, e?.message); grids.set(R.id, new Map()); }));
  }
  return loading.get(R.id);
}
// before a tile near a house region is built (data.js fetchTile waits for this)
export function houseDataNear(x, z, pad = 300) {
  const out = [];
  for (const R of HOUSE_REGIONS) if (R.data && x + pad > R.bounds[0] && x - pad < R.bounds[2] && z + pad > R.bounds[1] && z - pad < R.bounds[3]) out.push(loadData(R));
  return Promise.all(out);
}
// the data for the footprint whose vertex centroid is (x, z), or null
export function houseAt(x, z) {
  const R = houseRegion(x, z), g = R && grids.get(R.id); if (!g) return null;
  let best = null, bd = 0.6;
  for (let j = Math.floor(z / 2) - 1; j <= Math.floor(z / 2) + 1; j++) for (let i = Math.floor(x / 2) - 1; i <= Math.floor(x / 2) + 1; i++) for (const [hx, hz, d] of g.get(ck(i, j)) || []) { const e = Math.hypot(hx - x, hz - z); if (e < bd) { bd = e; best = d; } }
  return best;
}

// ---------- windows by style: width, height, sill height, spacing along the street front and the other walls,
// storey height (upper floors), and the front picture window (ranches) ----------
export const WIN = {
  victorian: { w: 0.85, h: 1.75, sill: 0.8, step: 2.6, side: 3.8, storey: 3.3 },
  farmhouse: { w: 0.9, h: 1.6, sill: 0.8, step: 2.8, side: 4.0, storey: 3.1 },
  foursquare: { w: 0.95, h: 1.55, sill: 0.8, step: 2.7, side: 3.8, storey: 3.1 },
  bungalow: { w: 1.0, h: 1.35, sill: 0.85, step: 2.6, side: 3.8, storey: 3.0 },
  cottage: { w: 0.9, h: 1.35, sill: 0.85, step: 2.8, side: 4.0, storey: 2.9 },
  ranch: { w: 1.2, h: 1.15, sill: 1.0, step: 3.4, side: 4.6, storey: 3.0, picture: 2.4 },
  modern2: { w: 1.0, h: 1.4, sill: 0.85, step: 3.0, side: 4.4, storey: 3.0 },
};
// glass tints: dark with a little sky in it
export const GLASS = [0x3c4c5a, 0x44556a, 0x384652, 0x4a5966];
