// Takes the blocky trees and bushes out of the Geneseo house models and hands their spots to the game's own plants:
// writes src/regions/geneseo-plants.js (places of kind 'tree' / 'shrub', world coordinates). A tree here is a cluster of
// plain-coloured green (or dark red) blobs with a brown trunk under it. Run it after re-exporting one of these models, then
// fix-zfight, pack-glb and gz-glb. A model that has none left keeps the spots already in the file.
//   node tools/strip-trees.mjs
import fs from 'node:fs';
import { readGlb, writeGlb, readAcc, I4, mul, local } from './glb-lib.mjs';
import { HOUSE_PLANTS } from '../src/regions/geneseo-plants.js';
const ROOT = new URL('../', import.meta.url).pathname, DIR = ROOT + 'assets/models/regions/geneseo/';
const FILES = ['121-s-vail-st', '313-e-pearl-st', '313-e-pearl-st-ruin', '525-hk-robinson-dr', '828-darnall-dr', '931-robin-ct'];
const src = fs.readFileSync(ROOT + 'src/regions/geneseo.js', 'utf8'), out = { ...HOUSE_PLANTS }, r1 = (v) => Math.round(v * 10) / 10;
for (const f of FILES) {
  const { json: j, bin } = await readGlb(fs.readFileSync(DIR + f + '.glb')), g = [];
  const go = (ni, M) => {
    const n = j.nodes[ni], W = mul(M, local(n));
    if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const c = p.attributes.COLOR_0 ?? p.attributes.COLOR_1, P0 = readAcc(j, bin, p.attributes.POSITION), N = P0.length / 3, I = readAcc(j, bin, p.indices), C = c != null ? readAcc(j, bin, c) : null, k = C ? C.length / N : 0;
      const mx = C && C.some((v) => v > 1) ? (j.accessors[c].componentType === 5121 ? 255 : 65535) : 1, pb = j.materials[p.material]?.pbrMetallicRoughness || {}, bf = pb.baseColorFactor || [1, 1, 1];
      const P = new Float64Array(N * 3); for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) P[i * 3 + a] = W[a] * P0[i * 3] + W[4 + a] * P0[i * 3 + 1] + W[8 + a] * P0[i * 3 + 2] + W[12 + a];
      const par = Int32Array.from({ length: N }, (_, i) => i), fd = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, at = new Map();
      for (let i = 0; i < N; i++) { const q = [0, 1, 2].map((a) => Math.round(P[i * 3 + a] * 200)).join(); if (at.has(q)) par[fd(i)] = fd(at.get(q)); else at.set(q, i); }
      for (let t = 0; t < I.length; t += 3) { par[fd(I[t + 1])] = fd(I[t]); par[fd(I[t + 2])] = fd(I[t]); }
      const G = new Map();
      for (let t = 0; t < I.length; t += 3) {
        const r = fd(I[t]); let q = G.get(r); if (!q) G.set(r, (q = { node: n.name, p, I, tris: [], b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c: [0, 0, 0], tex: !!pb.baseColorTexture }));
        q.tris.push(t); for (let s = 0; s < 3; s++) { const i = I[t + s]; for (let a = 0; a < 3; a++) { q.b[a] = Math.min(q.b[a], P[i * 3 + a]); q.b[a + 3] = Math.max(q.b[a + 3], P[i * 3 + a]); q.c[a] += ((C ? C[i * k + a] / mx : 1) * bf[a]); } }
      }
      for (const q of G.values()) { q.c = q.c.map((v) => v / q.tris.length / 3); g.push(q); }
    }
    for (const c of n.children || []) go(c, W);
  };
  for (const r of j.scenes[0].nodes) go(r, I4);
  const dim = (q) => [q.b[3] - q.b[0], q.b[4] - q.b[1], q.b[5] - q.b[2]], mid = (b, a) => (b[a] + b[a + 3]) / 2;
  const leaf = g.filter((q) => { const [w, h, d] = dim(q), [r, G2, b] = q.c; return !/_int/.test(q.node) && !q.tex && q.tris.length >= 10 && q.tris.length <= 330 && w > 0.5 && d > 0.5 && h > 0.35 && w < 11 && d < 11 && w / d < 1.8 && d / w < 1.8 && ((G2 > r * 1.35 && G2 > b * 1.5) || (r > G2 * 2.2 && r > b * 1.3 && q.tris.length === 20)); });
  const used = new Set(), cl = [];
  for (const q of leaf) {
    if (used.has(q)) continue; const c = [q]; used.add(q);
    for (let i = 0; i < c.length; i++) for (const o of leaf) if (!used.has(o) && o.node === q.node && [0, 1, 2].every((a) => c[i].b[a] < o.b[a + 3] + (a === 1 ? 0.4 : 0) && c[i].b[a + 3] > o.b[a] - (a === 1 ? 0.4 : 0))) { used.add(o); c.push(o); }
    cl.push({ c, b: [0, 1, 2].map((a) => Math.min(...c.map((o) => o.b[a]))).concat([3, 4, 5].map((a) => Math.max(...c.map((o) => o.b[a])))) });
  }
  const L = src.match(new RegExp(`file: '${f.replace('-ruin', '')}'[^\\n]*?x: ([\\d.-]+), z: ([\\d.-]+), h: ([\\d.-]+)`)), [X, Z, H] = L.slice(1).map(Number), cs = Math.cos(H), sn = Math.sin(H);
  const world = (x, z) => ({ x: r1(X + x * cs + z * sn), z: r1(Z - x * sn + z * cs) }), places = [], drop = [];
  for (const t of cl) {
    const w = Math.max(t.b[3] - t.b[0], t.b[5] - t.b[2]), h = t.b[4];
    if (h > 2.6) {
      const tr = g.filter((q) => { const [a, b, d] = dim(q); return !q.tex && a < 1.4 && d < 1.4 && b > 0.5 && q.tris.length < 140 && q.b[1] < t.b[1] + 1 && q.b[4] < t.b[4] && q.b[4] > t.b[1] - 0.6 && mid(q.b, 0) > t.b[0] && mid(q.b, 0) < t.b[3] && mid(q.b, 2) > t.b[2] && mid(q.b, 2) < t.b[5] && q.c[0] > q.c[2] * 1.15 && q.c[0] < 0.4; });
      if (!tr.length) continue; // (an awning, a sign)
      const cone = w / h < 0.42, small = h < 6.2; places.push({ kind: 'tree', exact: 1, ...world(mid(tr[0].b, 0), mid(tr[0].b, 2)), tree: cone ? 1 : small ? 2 : 0, scale: r1(h / (cone ? 10.6 : small ? 5.2 : 9.6)) || 0.5 }); drop.push(...t.c, ...tr);
    } else for (const q of t.c) { if (q.b[1] > 0.8 || Math.max(...dim(q)) > 2.6) continue; places.push({ kind: 'shrub', ...world(mid(q.b, 0), mid(q.b, 2)), scale: Math.min(1.3, Math.max(0.6, r1(Math.max(q.b[3] - q.b[0], q.b[5] - q.b[2]) / 1.05))) }); drop.push(q); }
  }
  if (!drop.length) { console.log(f, 'nothing to take out'); continue; }
  const gone = new Map(); for (const q of drop) { if (!gone.has(q.p)) gone.set(q.p, { I: q.I, s: new Set() }); for (const t of q.tris) gone.get(q.p).s.add(t); }
  for (const [p, { I, s }] of gone) {
    const A = j.accessors[p.indices], V = j.bufferViews[A.bufferView], o0 = (V.byteOffset || 0) + (A.byteOffset || 0), keep = []; for (let t = 0; t < I.length; t += 3) if (!s.has(t)) keep.push(I[t], I[t + 1], I[t + 2]);
    if (!keep.length) { p.dead = 1; continue; }
    const sz = A.componentType === 5125 ? 4 : 2; keep.forEach((v, i) => (sz === 4 ? bin.writeUInt32LE(v, o0 + i * 4) : bin.writeUInt16LE(v, o0 + i * 2))); A.count = keep.length; delete A.min; delete A.max;
  }
  for (const m of j.meshes) m.primitives = m.primitives.filter((p) => !p.dead);
  fs.writeFileSync(DIR + f + '.glb', writeGlb(j, bin));
  if (!f.endsWith('-ruin')) out[f] = places;
  console.log(f, 'trees', places.filter((p) => p.kind === 'tree').length, 'shrubs', places.filter((p) => p.kind === 'shrub').length, 'pieces', drop.length, JSON.stringify(places.slice(0, 3)));
}
fs.writeFileSync(ROOT + 'src/regions/geneseo-plants.js', '// Written by tools/strip-trees.mjs: the yard trees and bushes of the Geneseo house models, planted by the game (detail.js regionPlaces)\nexport const HOUSE_PLANTS = {\n' + Object.entries(out).map(([k, v]) => `  '${k}': [\n${v.map((p) => '    ' + JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,/g, ', ') + ',').join('\n')}\n  ],`).join('\n') + '\n};\n');
