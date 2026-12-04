// Bridge audit over the built map (../data): checks every bridge deck the way you'd drive it, using the heights the
// game uses (src/city/data.js edgeY with the edge profiles, the tile ground under the approach roads):
//   - profile: every bridge edge has one (fix-bridges.mjs / build-map.mjs write them), and it starts and ends at its
//     nodes' heights, so edges meet without a step (also at junctions on a deck)
//   - ends: where a normal road joins, the deck is on the ground the road is drawn on (a step over 0.15 m fails)
//   - grade: no stretch steeper than 12.5% (8 m apart), no kink sharper than 18% between neighbouring 8 m pieces
//     (8-18% is listed as tight: a crest where a short overpass had to climb fast)
//   - water: a deck over the water leaves a boat or swimmer room under its slab (src/city/data.js HEADROOM; less and the
//     deck is a wall across the water)
//   - clearance: a road or track that passes under a deck (crossing it, not touching it) has 3.5 m under the slab
//     (4.2 m listed as tight); less is a road you'd drive into, unless the two are level (at-grade where OSM overlaps
//     them at an abutment)
//   - buried: the road or track under a deck isn't humped up at the crossing (an approach embankment's ground lift that
//     reached it: a train or car below would climb over a mound under the bridge). Over 4 m fails; 1.5-4 m is listed
//     (the elevation data itself has a few small mounds where the overpass was in the survey)
//   - rail bridges (rail.json bridges): start and end on the ground, at most 4% grade
//   - region models that carry a bridge (src/regions/*.js models with `nopiers`): their collision boxes stay under the
//     slab (a pier taller than the deck is an invisible wall across the lanes), and the GLB's geometry over the deck
//     stays near the road surface (a model built for older deck heights floats over the road or sinks through it)
// Prints the failures by kind and exits 1 if there are any.  node --max-old-space-size=1024 scan-bridges.mjs [--list out.json]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tileGround, loadRoads } from './data-read.mjs';
import { profY, deckT, WATER_Y } from './bridge-profile.mjs';
import { readGlb, readAcc, local, mul, I4 } from './glb-lib.mjs';
const HEADROOM = 2.2; // src/city/data.js: a deck whose slab clears you by this much is a roof

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const DATA = process.env.MAP_OUT || here('../data/');
const listAt = process.argv.indexOf('--list'), LIST = listAt > 0 ? process.argv[listAt + 1] : null;
const ground = tileGround(DATA), gnd = (x, z) => ground(x, z) ?? 0;
const { nodes, edges } = loadRoads(DATA);
const rail = JSON.parse(fs.readFileSync(DATA + 'rail.json'));
const adj = new Map(); for (const e of edges) for (const k of [e.a, e.b]) { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(e); }
const fails = [], warn = [];
const fail = (kind, e, x, z, msg) => fails.push({ kind, id: e?.id, name: e ? e.name || e.ref || e.cls : '', at: [Math.round(x), Math.round(z)], msg });
const note = (kind, e, x, z, msg) => warn.push({ kind, id: e?.id, name: e ? e.name || e.ref || e.cls : '', at: [Math.round(x), Math.round(z)], msg }); // worth a look, not a failure
const yOf = (e, k) => (e.bridge ? (e.prof ? profY(e.prof, k) : null) : null);
// points along an edge every step m: [x, z, k]
const walk = (e, step) => { const out = []; let acc = 0; const P = e.pts; for (let i = 2; i < P.length; i += 2) { const ax = P[i - 2], az = P[i - 1], bx = P[i], bz = P[i + 1], L = Math.hypot(bx - ax, bz - az); for (let s = 0; s < L; s += step) out.push([ax + (bx - ax) * s / L, az + (bz - az) * s / L, (acc + s) / (e.len || 1)]); acc += L; } out.push([P[P.length - 2], P[P.length - 1], 1]); return out; };
const bridges = edges.filter((e) => e.bridge && !(e.flags & 1));
let checked = 0;
for (const e of bridges) {
  checked++;
  if (!e.prof) { fail('no-profile', e, e.pts[0], e.pts[1], 'bridge edge without a height profile (run fix-bridges.mjs --write)'); continue; }
  const A = nodes.get(e.a), B = nodes.get(e.b);
  for (const [n, y, k] of [[A, e.prof[0], e.a], [B, e.prof[e.prof.length - 1], e.b]]) {
    if (Math.abs(n.y - y) > 0.03) fail('node-step', e, n.x, n.z, `deck ${y.toFixed(2)} vs node ${n.y.toFixed(2)}`);
    if ((adj.get(k) || []).some((o) => !o.bridge && !(o.flags & 1))) { const g = gnd(n.x, n.z); if (Math.abs(y - g) > 0.15) fail('end-step', e, n.x, n.z, `deck ${y.toFixed(2)}, road ground ${g.toFixed(2)}`); }
  }
  // grade and kinks every 8 m
  const W = walk(e, 8), Y = W.map(([x, z, k]) => Math.max(profY(e.prof, k), gnd(x, z)));
  for (let i = 1; i < W.length; i++) {
    const d = Math.hypot(W[i][0] - W[i - 1][0], W[i][1] - W[i - 1][1]); if (d < 2) continue;
    const gr = (Y[i] - Y[i - 1]) / d;
    if (Math.abs(gr) > 0.125) fail('grade', e, W[i][0], W[i][1], `${(gr * 100).toFixed(1)}%`);
    if (i > 1) { const d0 = Math.hypot(W[i - 1][0] - W[i - 2][0], W[i - 1][1] - W[i - 2][1]); if (d0 >= 2) { const g0 = (Y[i - 1] - Y[i - 2]) / d0; if (Math.abs(gr - g0) > 0.08) (Math.abs(gr - g0) > 0.18 ? fail : note)('kink', e, W[i - 1][0], W[i - 1][1], `grade ${(g0 * 100).toFixed(1)}% then ${(gr * 100).toFixed(1)}%`); } }
  }
  // over the water
  for (const [x, z, k] of walk(e, 6)) if (gnd(x, z) < -0.6 && profY(e.prof, k) < WATER_Y + deckT(e.cls) + HEADROOM + 0.1) { fail('water', e, x, z, `deck ${profY(e.prof, k).toFixed(2)} over the water: a boat can't pass under the slab`); break; }
}
// clearance: segments of other roads and tracks crossing under each deck
const SG = 50, grid = new Map(), segs = [];
const addSeg = (o) => { const i = segs.length; segs.push(o); for (let gx = Math.floor(Math.min(o.ax, o.bx) / SG); gx <= Math.floor(Math.max(o.ax, o.bx) / SG); gx++) for (let gz = Math.floor(Math.min(o.az, o.bz) / SG); gz <= Math.floor(Math.max(o.az, o.bz) / SG); gz++) { const k = gx * 100000 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } };
for (const e of edges) { if (e.flags & 1) continue; let acc = 0; const P = e.pts; for (let i = 2; i < P.length; i += 2) { const L = Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); addSeg({ e, ax: P[i - 2], az: P[i - 1], bx: P[i], bz: P[i + 1], k0: acc / (e.len || 1), k1: (acc + L) / (e.len || 1) }); acc += L; } }
const railAt = (x, z) => { for (const b of rail.bridges || []) { const P = b.pts; for (let i = 2; i < P.length; i += 2) { const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(ax + dx * u - x, az + dz * u - z) < 2.5) return Math.max(gnd(x, z), b.prof[i / 2 - 1] + (b.prof[i / 2] - b.prof[i / 2 - 1]) * u); } } return gnd(x, z); };
for (const t of rail.tracks) for (let i = 2; i < t.length; i += 2) addSeg({ rail: true, ax: t[i - 2], az: t[i - 1], bx: t[i], bz: t[i + 1] });
let crossings = 0, atGrade = 0;
const buriedSeen = new Set();
for (const e of bridges) {
  if (!e.prof) continue;
  const touch = new Set([...(adj.get(e.a) || []), ...(adj.get(e.b) || [])].map((o) => o.id));
  let acc = 0; const P = e.pts, seen = new Set();
  for (let i = 2; i < P.length; i += 2) {
    const ax = P[i - 2], az = P[i - 1], bx = P[i], bz = P[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let gx = Math.floor(Math.min(ax, bx) / SG); gx <= Math.floor(Math.max(ax, bx) / SG); gx++) for (let gz = Math.floor(Math.min(az, bz) / SG); gz <= Math.floor(Math.max(az, bz) / SG); gz++) for (const si of grid.get(gx * 100000 + gz) || []) {
      if (seen.has(si)) continue; seen.add(si);
      const o = segs[si]; if (o.e && (o.e === e || touch.has(o.e.id))) continue;
      const den = (bx - ax) * (o.bz - o.az) - (bz - az) * (o.bx - o.ax); if (Math.abs(den) < 1e-9) continue;
      const u = ((o.ax - ax) * (o.bz - o.az) - (o.az - az) * (o.bx - o.ax)) / den, v = ((o.ax - ax) * (bz - az) - (o.az - az) * (bx - ax)) / den;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const sin = Math.abs(den) / ((L || 1) * (Math.hypot(o.bx - o.ax, o.bz - o.az) || 1)); if (sin < 0.25) continue;
      const x = ax + (bx - ax) * u, z = az + (bz - az) * u, top = profY(e.prof, (acc + u * L) / (e.len || 1));
      let below;
      if (o.rail) below = railAt(x, z);
      else if (o.e.bridge) { if (!o.e.prof) continue; below = profY(o.e.prof, o.k0 + (o.k1 - o.k0) * v); if (below > top) continue; } // the other deck is the upper one
      else below = gnd(x, z);
      crossings++;
      if (!o.e?.bridge) { // the road or track below: no mound under the deck
        const dl = Math.hypot(o.bx - o.ax, o.bz - o.az) || 1, ux = (o.bx - o.ax) / dl, uz = (o.bz - o.az) / dl, g0 = gnd(x, z);
        const side = Math.max(gnd(x - ux * 24, z - uz * 24), gnd(x + ux * 24, z + uz * 24));
        if (g0 - side > 1.5 && !buriedSeen.has(si)) { buriedSeen.add(si); (g0 - side > 4 ? fail : note)('buried', e, x, z, `the ${o.rail ? 'railway' : o.e.name || o.e.cls} under it is humped ${(g0 - side).toFixed(1)} m at the crossing`); }
      }
      const clear = top - deckT(e.cls) - below;
      if (top - below < 1.2) { atGrade++; continue; } // level with it (an abutment overlapping a street in OSM)
      if (clear < 4.2) (clear < 3.5 ? fail : note)('clearance', e, x, z, `${clear.toFixed(1)} m under the slab to ${o.rail ? 'a railway' : (o.e.name || o.e.cls)}`);
    }
    acc += L;
  }
}
// rail bridges
for (const b of rail.bridges || []) {
  const P = b.pts, n = P.length / 2;
  const joined = (i) => (rail.bridges || []).some((o) => o !== b && [0, o.pts.length / 2 - 1].some((j) => Math.hypot(o.pts[j * 2] - P[i * 2], o.pts[j * 2 + 1] - P[i * 2 + 1]) < 4 && Math.abs(o.prof[j] - b.prof[i]) < 0.3)); // another raised track carries on from it
  const deadEnd = (i) => !rail.tracks.some((t) => { for (let k = 0; k < t.length; k += 2) if (Math.hypot(t[k] - P[i * 2], t[k + 1] - P[i * 2 + 1]) < 4 && !(k === 0 || k === t.length - 2)) return true; return false; }) && rail.tracks.filter((t) => [0, t.length - 2].some((k) => Math.hypot(t[k] - P[i * 2], t[k + 1] - P[i * 2 + 1]) < 4)).length < 2;
  for (const i of [0, n - 1]) if (gnd(P[i * 2], P[i * 2 + 1]) > WATER_Y && Math.abs(b.prof[i] - gnd(P[i * 2], P[i * 2 + 1])) > 0.3 && !joined(i)) (deadEnd(i) && Math.abs(b.prof[i] - gnd(P[i * 2], P[i * 2 + 1])) < 1 ? note : fail)('rail-end', null, P[i * 2], P[i * 2 + 1], `track ${b.prof[i].toFixed(2)}, ground ${gnd(P[i * 2], P[i * 2 + 1]).toFixed(2)}`);
  for (let i = 1; i < n; i++) { const d = Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]); if (d > 1 && Math.abs(b.prof[i] - b.prof[i - 1]) / d > 0.04) { fail('rail-grade', null, P[i * 2], P[i * 2 + 1], `${((b.prof[i] - b.prof[i - 1]) / d * 100).toFixed(1)}%`); break; } }
}
// region models that carry a bridge
const REG = here('../src/regions/'), deckAt = (x, z) => { // the deck at (x, z): [height, slab depth] of the nearest bridge edge over it, or null
  let best = null, bd = Infinity;
  for (const e of bridges) {
    if (!e.prof) continue; const P = e.pts; let acc = 0;
    for (let i = 2; i < P.length; i += 2) {
      const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, l2 = dx * dx + dz * dz || 1, L = Math.sqrt(l2), u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(ax + dx * u - x, az + dz * u - z);
      if (d < e.width / 2 && d < bd) { bd = d; best = [profY(e.prof, (acc + u * L) / (e.len || 1)), deckT(e.cls)]; }
      acc += L;
    }
  }
  return best;
};
let models = 0;
for (const f of fs.readdirSync(REG).filter((n) => /^[a-z].*\.js$/.test(n) && n !== 'index.js')) {
  const R = (await import(REG + f)).default || {};
  for (const L of R.models || []) {
    if (!L.nopiers) continue; models++;
    const id = `${f.slice(0, -3)}/${L.file}`, Ly = L.y || 0;
    for (const [x, z, hx, hz, h, up = 0, a = L.h || 0] of L.solid || []) { // (src/landmarks.js solidify)
      const top = up ? Ly + up + h : h, ux = Math.cos(a), uz = -Math.sin(a);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const px = x + ux * hx * i - uz * hz * j, pz = z + uz * hx * i + ux * hz * j, d = deckAt(px, pz);
        if (d && top > d[0] - d[1] + 0.05) { fail('model-solid', null, px, pz, `${id}: a collision box ${top.toFixed(1)} m tall reaches the deck at ${d[0].toFixed(1)} (slab from ${(d[0] - d[1]).toFixed(1)})`); i = j = 2; }
      }
    }
    const path = here(`../assets/models/regions/${f.slice(0, -3)}/${L.file}.glb`); if (!fs.existsSync(path)) { fail('model-glb', null, L.x, L.z, `${id}: no GLB`); continue; }
    const { json, bin } = readGlb(fs.readFileSync(path));
    let over = 0, worst = 0, at = null, near = 0, on = 0;
    const visit = (ni, M) => {
      const n = json.nodes[ni], W = mul(M, local(n));
      if (n.mesh !== undefined && /_lod0/.test(n.name || '')) for (const pr of json.meshes[n.mesh].primitives) {
        const pos = readAcc(json, bin, pr.attributes.POSITION);
        for (let k = 0; k < pos.length; k += 3) {
          const vx = pos[k], vy = pos[k + 1], vz = pos[k + 2], gx = W[0] * vx + W[4] * vy + W[8] * vz + W[12], gy = W[1] * vx + W[5] * vy + W[9] * vz + W[13], gz = W[2] * vx + W[6] * vy + W[10] * vz + W[14];
          const wx = L.x + gx, wy = Ly + gy, wz = L.z + gz, d = deckAt(wx, wz); if (!d) continue;
          on++; if (wy > d[0] + 1.2) { over++; if (wy - d[0] > worst) { worst = wy - d[0]; at = [wx, wz]; } }
          if (wy > d[0] - d[1] - 2.5 && wy < d[0] + 1.2) near++;
        }
      }
      for (const c of n.children || []) visit(c, W);
    };
    for (const r of json.scenes[json.scene || 0].nodes) visit(r, I4);
    if (over) fail('model-glb', null, at[0], at[1], `${id}: ${over} of ${on} points over the deck stand up to ${worst.toFixed(1)} m above the road (built for other deck heights? re-run its Blender script)`);
    else if (on && near < on * 0.3) fail('model-glb', null, L.x, L.z, `${id}: only ${near} of ${on} points over the deck reach up to its slab (it hangs under the road: built for other deck heights?)`);
  }
}
console.log(`region bridge models ${models}`);
const by = {}; for (const f of fails) by[f.kind] = (by[f.kind] || 0) + 1;
console.log(`bridge edges ${checked}, crossings under decks ${crossings} (${atGrade} level at an abutment), rail bridges ${(rail.bridges || []).length}`);
console.log(fails.length ? `FAIL ${fails.length}: ${JSON.stringify(by)}` : 'all bridges pass');
for (const f of fails.slice(0, 40)) console.log('  ', JSON.stringify(f));
if (warn.length) { console.log(`tight (worth a look, not failures): ${warn.length}`); for (const f of warn.slice(0, 40)) console.log('  ', JSON.stringify(f)); }
if (LIST) fs.writeFileSync(LIST, JSON.stringify(fails));
process.exitCode = fails.length ? 1 : 0;
