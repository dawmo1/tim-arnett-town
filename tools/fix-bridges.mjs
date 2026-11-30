// Re-solves every bridge deck's height profile (bridge-profile.mjs, the same call a fresh build-map makes) over a
// built data/ folder. Without --write it prints the per-bridge result; with --write it stores the profiles in the road
// chunks (edge field 16) and the new heights of the nodes inside each bridge.
//   node --max-old-space-size=1024 fix-bridges.mjs [--write] [--report out.json]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { solveBridges, applyLifts, solveRail, govUpper } from './bridge-profile.mjs';
import { tileGround, loadRoads } from './data-read.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const DATA = process.env.MAP_OUT || here('../data/');
const WRITE = process.argv.includes('--write');
const repAt = process.argv.indexOf('--report'), REP = repAt > 0 ? process.argv[repAt + 1] : null;
const ground = tileGround(DATA);
const { nodes, edges } = loadRoads(DATA);
const rail = JSON.parse(fs.readFileSync(DATA + 'rail.json'));
const t0 = Date.now();
// solve; with --write, raise the approach embankments it asks for and solve again on the new ground (the lifted ground
// is an 8 m grid, so the second pass matches the decks to what the game will really draw)
let res = solveBridges({ nodes, edges, ground, rails: rail.tracks }), lifted = 0;
for (let pass = 0; WRITE && pass < 3 && res.lifts.length; pass++) {
  const n = applyLifts(res.lifts, ground.node, ground.raise); lifted += n;
  console.log(`pass ${pass + 1}: ${res.lifts.length} embankment samples, ${n} ground nodes raised`);
  if (!n) break;
  res = solveBridges({ nodes, edges, ground, rails: rail.tracks });
}
// the last pass keeps every bridge end on the ground as it now is, so the decks meet their roads exactly
if (WRITE) res = solveBridges({ nodes, edges, ground, rails: rail.tracks, liftEnds: false });
const { prof, nodeY, report } = res;
console.log(`bridges ${report.length}, edges with a profile ${prof.size}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
report.sort((a, b) => b.len - a.len);
for (const r of report.slice(0, 40)) console.log('  ', JSON.stringify(r));
// railway bridges (the tracks have no bridge tags): over the water, and on top of the Government Bridge's truss
const spans = solveRail({ tracks: rail.tracks, ground, upper: govUpper(edges, prof, ground) });
console.log(`rail bridges ${spans.length}: ${spans.map((b) => `${Math.round(b.pts[0])},${Math.round(b.pts[1])} ${Math.round(Math.max(...b.prof))} m`).join('; ')}`);
const short = report.filter((r) => r.short > 0.3);
console.log(`clearance not reached on ${short.length}:`); for (const r of short) console.log('  ', JSON.stringify(r));
if (REP) fs.writeFileSync(REP, JSON.stringify(report));
if (WRITE) {
  let files = 0;
  for (const f of fs.readdirSync(DATA + 'roads')) {
    const r = JSON.parse(fs.readFileSync(DATA + 'roads/' + f)); let ch = false;
    for (let i = 0; i < r.n.length; i += 6) if (nodeY.has(r.n[i]) && r.n[i + 3] !== nodeY.get(r.n[i])) { r.n[i + 3] = nodeY.get(r.n[i]); ch = true; }
    for (const e of r.e) if (prof.has(e[0])) {
      while (e.length < 16) e.push([0, '', 0, '', 0][e.length - 11]); // flags, ref, layer, turn, rise defaults
      e[15] = 0; e[16] = prof.get(e[0]); ch = true;
    }
    if (ch) { fs.writeFileSync(DATA + 'roads/' + f, JSON.stringify(r)); files++; }
  }
  rail.bridges = spans; fs.writeFileSync(DATA + 'rail.json', JSON.stringify(rail));
  console.log(`wrote ${files} road chunks, ${ground.save()} tiles (${lifted} ground nodes raised), rail.json`);
}
