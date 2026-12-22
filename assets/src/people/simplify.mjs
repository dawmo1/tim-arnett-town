// Fewer triangles over the same vertices (meshoptimizer): stdin = JSON jobs, one line each { n, pos, attr, k, w, idx, targets }
// as file names of raw float32 / uint32 arrays; writes <idx>.0, .1, ... for each target count. Used by build.py.
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(process.env.MESHOPT || createRequire(import.meta.url).resolve('meshoptimizer'));
await S.ready; await E.ready; S.useExperimentalFeatures = true;
const f32 = (f) => new Float32Array(new Uint8Array(readFileSync(f)).buffer), u32 = (f) => new Uint32Array(new Uint8Array(readFileSync(f)).buffer);
// loose cards and little pieces (hair) don't collapse edge by edge: corners close together, with close places on the picture, become one
function cluster(I, P, A, k, t) {
  let lo = 0.002, hi = 0.08, best = I;
  for (let q = 0; q < 14; q++) {
    const c = (lo + hi) / 2, m = new Map(), to = (v) => { const key = [0, 1, 2].map((a) => Math.round(P[v * 3 + a] / c)).join() + ',' + Math.round(A[v * k + k - 2] / 0.12) + ',' + Math.round(A[v * k + k - 1] / 0.12); if (!m.has(key)) m.set(key, v); return m.get(key); };
    const O = [], seen = new Set(); for (let i = 0; i < I.length; i += 3) { const a = to(I[i]), b = to(I[i + 1]), d = to(I[i + 2]); if (a === b || b === d || a === d) continue; const s = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(s)) continue; seen.add(s); O.push(a, b, d); }
    if (O.length / 3 > t) lo = c; else { hi = c; best = new Uint32Array(O); }
  }
  return best;
}
for (const j of JSON.parse(readFileSync(0, 'utf8'))) {
  const P = f32(j.pos), A = f32(j.attr); let I = u32(j.idx);
  j.targets.forEach((t, k) => {
    if (I.length / 3 > t) I = S.simplifyWithAttributes(I, P, 3, A, j.k, j.w, null, t * 3, 1, j.flags || [])[0];
    if (j.sloppy && k && I.length / 3 > t * 1.5) I = cluster(I, P, A, j.k, t);
    // the same triangles in an order the graphics chip's vertex cache likes (shared corners aren't worked out again)
    const O = new Uint32Array(I), [remap] = E.reorderMesh(O, true, false), back = new Uint32Array(remap.length); remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); for (let i = 0; i < O.length; i++) O[i] = back[O[i]];
    writeFileSync(`${j.idx}.${k}`, new Uint8Array(O.buffer, O.byteOffset, O.byteLength));
  });
}
