// The "Welcome to ___" boards (index.json `signs`, and the region modules' WELCOME TO signs): where each really goes
// (src/city/roadside.js) must be clear of every road, junction, driveway lane and building. This test measures the roads
// itself. Fails (exit 1) on any board standing in one.   node --max-old-space-size=2500 tools/check-signs.mjs [--old]
import { ROOT } from './headless.mjs';
const { loadData, D, G, fetchTile, tiles, edgesNear, closestOnEdge, terrainHeight } = await import(ROOT + 'src/city/data.js');
const { signSpot, signFits } = await import(ROOT + 'src/city/roadside.js'), { regionsIn } = await import(ROOT + 'src/regions/index.js'), { placeOff } = await import(ROOT + 'src/city/detail.js');
await loadData(); const OLD = process.argv.includes('--old');
const load = async (x, z) => { const L = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const tx = Math.floor(x / 200) + a, tz = Math.floor(z / 200) + b; if (D.tileSet.has(`${tx}_${tz}`)) L.push(fetchTile(tx, tz)); } await Promise.all(L); };
const drop = () => { if (tiles.size > 150) tiles.clear(); };
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
function inWay(x, z, h, w) {
  for (let k = -4; k <= 4; k++) { const px = x + Math.cos(h) * w * k / 8, pz = z - Math.sin(h) * w * k / 8;
    for (const id of edgesNear(px, pz, 25)) { const e = G.edges[id]; if (!e || (e.flags & 1)) continue; const q = closestOnEdge(e, px, pz); if (q.d < e.width / 2 + 0.3 && !(e.bridge && q.y - terrainHeight(px, pz) > 3)) return 'road ' + (e.name || e.cls);
      for (const n of [e.a, e.b]) if (G.adj[n].length > 2) { let hw = 0; for (const a of G.adj[n]) if (G.edges[a]) hw = Math.max(hw, G.edges[a].width / 2); if (Math.hypot(G.nodes.x[n] - px, G.nodes.z[n] - pz) < hw + 1) return 'junction'; } }
    const t = tiles.get(`${Math.floor(px / 200)}_${Math.floor(pz / 200)}`); if (t) for (const r of t.b) if (!r.arch?.canopy && pip(px - t.ox, pz - t.oz, r[0])) return 'building'; }
  return '';
}
let n = 0, bad = 0, gone = 0, far = 0; const regs = new Set();
const test = (name, s, w) => { n++; if (!s) { gone++; console.log('no room, left out:', name); return; } if (s.d > 60) far++; const r = inWay(s.x, s.z, s.h, w); if (r) { bad++; console.log(name, 'stands in', r, '@', Math.round(s.x), Math.round(s.z)); } };
for (const [x, z, h, ti, big] of D.index.signs) { drop(); await load(x, z); const w = (big ? 7 : 4.2) + 0.2, name = `${D.index.towns[ti]?.name} ${x},${z}`; test(name, OLD ? { x, z, h, d: 0 } : signSpot(x, z, h, w + 0.2), w); for (const r of regionsIn(x - 1, z - 1, x + 1, z + 1)) regs.add(r); }
for (const r of regs) for (const p of r.places || []) if (p.kind === 'sign' && /^WELCOME TO/.test(p.text || '')) { drop(); await load(p.x, p.z); const h = p.h ?? 0, w = p.w || 2.4, q = placeOff(p.x, p.z, 0.2); const s = OLD || (q && p.h != null && signFits(q.x, q.z, h, w)) ? { ...(q || p), h, d: 0 } : signSpot(p.x, p.z, h + Math.PI, w); test(`${r.id}: ${p.text}`, s, w); }
console.log(`welcome signs ${n}: in a road, junction or building ${bad}, left out ${gone}, moved over 60 m ${far}`);
process.exit(bad ? 1 : 0);
