// Per-house data for a town's procedural houses (src/city/houses.js): each house-sized footprint's real roof colour,
// sampled from USDA NAIP aerial imagery (public domain, served by the USGS National Map:
// imagery.nationalmap.gov USGSNAIPImagery ImageServer). Writes data/houses/<region>.json.
//   node house-data.mjs geneseo            fetch (cached in tools/cache/naip/) and write
//   node house-data.mjs geneseo --dry      print the stats only
// The imagery is fetched in 1 km squares (about 40 requests for Geneseo, one a second) and kept in the cache, so a re-run
// doesn't touch the server. Henry County's assessor data (year built, storeys, siding) isn't published as open data
// (the DevNetWedge tax site disallows crawling its parcel pages), so storeys and style stay the archetype's guess.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { unproject } from './map-config.mjs';
const realFetch = globalThis.fetch; // (headless.mjs swaps fetch for one that serves the repo's files)
const { ROOT } = await import('./headless.mjs');
const { loadData, D, fetchTile, tiles } = await import(ROOT + 'src/city/data.js');
const { HOUSE_REGIONS } = await import(ROOT + 'src/city/houses.js');

const id = process.argv[2] || 'geneseo', dry = process.argv.includes('--dry');
const R = HOUSE_REGIONS.find((r) => r.id === id); if (!R) throw new Error('no house region ' + id);
const [X0, Z0, X1, Z1] = R.bounds, SQ = 1000, PX = 0.6; // 1 km squares at 0.6 m a pixel
const cache = ROOT + 'tools/cache/naip/'; fs.mkdirSync(cache, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function square(i, j) {
  const f = `${cache}${id}_${i}_${j}.png`, x0 = X0 + i * SQ, z0 = Z0 + j * SQ, x1 = x0 + SQ, z1 = z0 + SQ;
  const [latN, lonW] = unproject(x0, z0), [latS, lonE] = unproject(x1, z1), W = Math.round(SQ / PX);
  if (!fs.existsSync(f)) {
    const url = `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=${lonW},${latS},${lonE},${latN}&bboxSR=4326&imageSR=4326&size=${W},${W}&format=png&bandIds=0,1,2&f=image`;
    for (let k = 0; ; k++) {
      const r = await realFetch(url, { headers: { 'User-Agent': 'map-builder' } });
      if (r.ok) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); break; }
      if (k > 2) throw new Error(`NAIP ${r.status}`);
      await sleep(5000);
    }
    await sleep(1000);
  }
  const png = PNG.sync.read(fs.readFileSync(f));
  // game metres -> pixel (the image is a lat/lon box, and lat/lon are linear in game metres)
  return { png, x0, z0, at: (x, z) => [Math.floor(((x - x0) / SQ) * png.width), Math.floor(((z - z0) / SQ) * png.height)] };
}

await loadData();
const out = [];
let n = 0, ok = 0, trees = 0;
const keys = [];
for (let tz = Math.floor(Z0 / 200); tz <= Math.floor((Z1 - 1) / 200); tz++) for (let tx = Math.floor(X0 / 200); tx <= Math.floor((X1 - 1) / 200); tx++) if (D.tileSet.has(`${tx}_${tz}`)) keys.push([tx, tz]);
const sq = new Map();
const getSq = async (i, j) => { const k = i + '_' + j; if (!sq.has(k)) sq.set(k, await square(i, j)); return sq.get(k); };
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
// distance from (x, z) to the outline (to keep 0.7 m in from the eaves: gutters, shadows, the lawn next door)
const edgeD = (x, z, p) => { let d = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ax = p[j], az = p[j + 1], bx = p[i], bz = p[i + 1], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
for (const [tx, tz] of keys) {
  const t = await fetchTile(tx, tz);
  for (const rec of t.b) {
    const rel = rec[0], m = rel.length / 2; if (m < 3) continue;
    let cx = 0, cz = 0, a = 0; for (let i = 0; i < m; i++) { cx += rel[i * 2]; cz += rel[i * 2 + 1]; const j = (i + 1) % m; a += rel[i * 2] * rel[j * 2 + 1] - rel[j * 2] * rel[i * 2 + 1]; }
    cx = cx / m + t.ox; cz = cz / m + t.oz; a = Math.abs(a) / 2;
    if (a < 12 || a > 600 || rec[6] === 5 || rec[6] === 4 || rec[6] === 2 || rec[6] === 3) continue; // house, garage and shed sized only
    if (cx < X0 || cx >= X1 || cz < Z0 || cz >= Z1) continue;
    n++;
    const p = new Float32Array(rel.length); for (let i = 0; i < rel.length; i += 2) { p[i] = rel[i] + t.ox; p[i + 1] = rel[i + 1] + t.oz; }
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity; for (let i = 0; i < p.length; i += 2) { bx0 = Math.min(bx0, p[i]); bx1 = Math.max(bx1, p[i]); bz0 = Math.min(bz0, p[i + 1]); bz1 = Math.max(bz1, p[i + 1]); }
    const px = [];
    for (let z = bz0 + 0.3; z < bz1; z += PX) for (let x = bx0 + 0.3; x < bx1; x += PX) {
      if (!pip(x, z, p) || edgeD(x, z, p) < 0.7) continue;
      const S = await getSq(Math.floor((x - X0) / SQ), Math.floor((z - Z0) / SQ)), [u, v] = S.at(x, z);
      if (u < 0 || v < 0 || u >= S.png.width || v >= S.png.height) continue;
      const o = (v * S.png.width + u) * 4; px.push([S.png.data[o], S.png.data[o + 1], S.png.data[o + 2]]);
    }
    if (px.length < 6) continue;
    // tree canopy over the roof (green and darker than any roof) doesn't count; a roof mostly under trees is skipped
    const roof = px.filter(([r, g, b]) => !(g > r * 1.08 && g > b * 1.1));
    if (roof.length < px.length * 0.45 || roof.length < 5) { trees++; continue; }
    const med = (k) => { const s = roof.map((q) => q[k]).sort((x, y) => x - y); return s[s.length >> 1]; };
    const rgb = [med(0), med(1), med(2)];
    ok++;
    out.push([Math.round(cx * 10), Math.round(cz * 10), rgb.map((c) => c.toString(16).padStart(2, '0')).join('')]);
  }
}
console.log(`${id}: ${n} house / garage / shed footprints, roof colour for ${ok} (${(ok / n * 100).toFixed(0)}%), ${trees} under trees`);
if (!dry) {
  fs.mkdirSync(ROOT + 'data/houses', { recursive: true });
  const json = { src: 'USDA NAIP aerial imagery (public domain) via USGS The National Map, sampled ' + new Date().toISOString().slice(0, 10), fields: ['x*10', 'z*10', 'roof rgb'], h: out };
  fs.writeFileSync(ROOT + `data/houses/${id}.json`, JSON.stringify(json).replace(/\],\[/g, '],\n['));
  console.log('wrote data/houses/' + id + '.json', out.length);
}
