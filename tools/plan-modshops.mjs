// Plans the drive-in mod shops (src/city/shopdoors.js MODSHOP_DOORS): every OSM car repair / tyre shop that's a real garage in a
// commercial building, plus Arnett Auto. For each: the building it's in (or right next to), and the roll-up door on the
// footprint face that looks onto the street (the face whose front is clear of buildings for a car's length and nearest a
// road, a face long enough for a 3.6 m door). Shops with no building close by, a house, or no clear face are left out.
//   node tools/plan-modshops.mjs            prints the table to paste into src/city/shopdoors.js
import { ROOT } from './headless.mjs';
const { loadData, D, G, fetchTile, tiles, edgesNear, closestOnEdge } = await import(ROOT + 'src/city/data.js');
await loadData();

// national chains get a parody name (the project's rule); local shops keep their real names
const PARODY = {
  'Jiffy Lube': 'Jiffy Tube', 'Walmart Auto Care Center': 'Wally World Auto Care', 'Goodyear Auto Service': 'Goodnear Auto Service',
  Midas: 'Mydas', Firestone: 'Tirestone', 'Caliber Collision': 'Calibur Collision', 'Discount Tire': 'Discount Tim Tire', Mieneke: 'Meanike',
  Valvoline: 'Valvo-Lean', 'Car-X': 'Car-Why', 'Tires Plus': 'Tires Minus', 'Take 5 Oil Change': 'Take 6 Oil Change', 'Safelite AutoGlass': 'Safebite AutoGlass',
};
const KEEP_KIND = new Set([0, 4, 5]); // other, warehouse / industrial, shop / commercial (not churches, schools, ramps, farm sheds)
// a pitched roof with no building type comes out as kind 6 (house): a quick-lube shed is one; a real house never is
const HOMES = new Set(['house', 'detached', 'residential', 'apartments', 'semidetached_house', 'terrace', 'bungalow', 'garage', 'garages', 'shed', 'cabin']);
const garageLike = (b) => KEEP_KIND.has(b.kind) || (b.kind === 6 && !HOMES.has(b.x.t) && area(b.pts) >= 120);
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2; };
function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0; return Math.hypot(ax + dx * t - px, az + dz * t - pz); }
function polyDist(x, z, p) { if (pip(x, z, p)) return 0; let d = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) d = Math.min(d, segDist(x, z, p[j], p[j + 1], p[i], p[i + 1])); return d; }

// raw: the tile files as built, before a region's own models clear their buildings (Geneseo's main street is models)
async function buildingsNear(x, z, raw = false, R = 1) {
  const tx = Math.floor(x / 200), tz = Math.floor(z / 200), out = [];
  if (raw) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${tx + dx}_${tz + dz}`; if (!D.tileSet.has(k)) continue;
      const j = await (await fetch(new URL(`data/tiles/${k}.json`, 'file://' + ROOT))).json();
      for (const r of j?.b || []) out.push({ pts: r[0].map((v, i) => v + (i % 2 ? (tz + dz) * 200 : (tx + dx) * 200)), y: r[1], h: r[2], kind: r[6], x: r[7] || {}, raw: true });
    }
    return out;
  }
  const ks = []; for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) ks.push([dx, dz]);
  await Promise.all(ks.map(([dx, dz]) => (D.tileSet.has(`${tx + dx}_${tz + dz}`) ? fetchTile(tx + dx, tz + dz).catch(() => null) : null)));
  for (const [dx, dz] of ks) {
    const t = tiles.get(`${tx + dx}_${tz + dz}`); if (!t) continue;
    for (const r of t.b) out.push({ pts: r[0].map((v, i) => v + (i % 2 ? t.oz : t.ox)), y: r[1], h: r[2], pitched: !!r[3], kind: r[6], x: r[7] || {} });
  }
  return out;
}
// the nearest drivable road (not a motorway, not a bridge deck) to a point: { d, x, z, e }
function road(x, z) {
  let best = null;
  for (const id of edgesNear(x, z, 60)) {
    const e = G.edges[id]; if (!e || e.bridge || e.cls === 'motor' || e.cls === 'track' || (e.flags & 1)) continue;
    const q = closestOnEdge(e, x, z), d = q.d - e.width / 2;
    if (!best || d < best.d) best = { d, x: q.x, z: q.z, e };
  }
  return best;
}
function onAnyRoad(x, z) { for (const id of edgesNear(x, z, 20)) { const e = G.edges[id]; if (e && !e.bridge && closestOnEdge(e, x, z).d < e.width / 2 + 0.3) return true; } return false; }

// the door: the face of building B whose front is clear for a car and looks onto a road nearby
function faceOf(B, bs) {
  const P = B.pts;
  let best = null;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ax = P[j], az = P[j + 1], bx = P[i], bz = P[i + 1], len = Math.hypot(bx - ax, bz - az);
    if (len < 4.6) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    let nx = uz, nz = -ux; if (pip(mx + nx * 0.4, mz + nz * 0.4, P)) { nx = -nx; nz = -nz; } // outward
    // the door's spot along the face: its middle, or slid toward whichever end is nearer the road
    for (const s of [0, -0.25, 0.25]) {
      const off = s * Math.max(0, len - 4.6), dx = mx + ux * off, dz = mz + uz * off;
      // a car's length out in front of the door (3.6 m wide) must be clear of every building and not a road itself for the first 2 m
      let clear = true;
      for (let d = 0.6; d <= 9 && clear; d += 0.8) for (const w of [-1.8, 0, 1.8]) { const qx = dx + nx * d + ux * w, qz = dz + nz * d + uz * w; if (bs.some((o) => pip(qx, qz, o.pts))) { clear = false; break; } }
      if (!clear) continue;
      const r = road(dx + nx * 4, dz + nz * 4); if (!r || r.d > 70) continue;
      const tox = r.x - dx, toz = r.z - dz, tl = Math.hypot(tox, toz) || 1, face = (tox * nx + toz * nz) / tl;
      if (face < 0.25) continue; // the road has to be out in front of it
      const apron = Math.hypot(tox, toz) - r.e.width / 2;
      if (apron < 4.5 || onAnyRoad(dx + nx * 2, dz + nz * 2)) continue; // no room to pull up off the carriageway
      const score = apron - face * 12 + Math.abs(s) * 3;
      if (!best || score < best.score) best = { score, x: dx, z: dz, h: Math.atan2(nx, nz), apron, road: r.e.name };
    }
  }
  return best;
}

const pois = D.index.poi.filter((p) => p.kind === 'car_repair' || p.kind === 'tyres');
pois.unshift({ kind: 'arnett', name: 'Arnett Auto', x: -30, z: -1450 });
const shops = [], skipped = [];
for (const p of pois) {
  await import(ROOT + 'src/city/data.js').then((m) => m.ensureRoads(p.x - 900, p.z - 900, p.x + 900, p.z + 900));
  let bs = await buildingsNear(p.x, p.z, false, p.kind === 'arnett' ? 3 : 1);
  if (!bs.some((b) => polyDist(p.x, p.z, b.pts) < 25)) bs = await buildingsNear(p.x, p.z, true); // (its building is a region model now)
  // the building the shop is in, else the nearest one within 25 m (Arnett Auto: 40 m, it's a made-up shop by the street)
  // (Arnett Auto is made up: the nearest flat-roofed commercial-sized building round its old spot on the map)
  const arn = p.kind === 'arnett', ok = (b) => (arn ? (b.kind === 4 || b.kind === 5 || (b.kind === 0 && !b.x.t)) && !b.pitched && area(b.pts) >= 300 && area(b.pts) < 3000 : garageLike(b));
  const cand = bs.map((b) => ({ b, d: polyDist(p.x, p.z, b.pts) })).filter((c) => c.d < (arn ? 600 : 25)).sort((a, c) => a.d - c.d);
  const pick = cand.find((c) => ok(c.b) && faceOf(c.b, bs) && area(c.b.pts) >= 70 && area(c.b.pts) < 25000);
  if (!pick) { skipped.push(`${p.name}: ${cand.length ? 'not a garage building (kind ' + cand[0].b.kind + ', ' + Math.round(area(cand[0].b.pts)) + ' m2)' : 'no building'}`); continue; }
  const B = pick.b, best = faceOf(B, bs);
  if (!best) { skipped.push(`${p.name}: no face onto a road`); continue; }
  const name = PARODY[p.name] || (p.name === "Wes's Auto abody" ? "Wes's Auto Body" : p.name); // (a typo in OSM)
  if (shops.some((s) => Math.hypot(s.x - best.x, s.z - best.z) < 30 && (s.name === name || s.b === B))) { skipped.push(`${p.name}: duplicate`); continue; }
  shops.push({ name, x: best.x, z: best.z, h: best.h, b: B, model: !!B.raw, road: best.road, apron: best.apron, top: B.y + B.h });
}
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
console.log(`// ${shops.length} shops (${skipped.length} left out)`);
for (const s of shops) console.log(`  [${JSON.stringify(s.name)}, ${r1(s.x)}, ${r1(s.z)}, ${r2(s.h)}${s.model ? ', 1' : ''}], // ${s.road || 'unnamed road'}, ${r1(s.apron)} m apron, building ${r1(s.b.h)} m tall`);
for (const s of skipped) console.log('// skipped', s);
