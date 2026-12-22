// The light copy of a GLB of hard-surface models: weapons.glb -> weapons_lo.glb, every mesh cut to about a tenth (same
// nodes, names and mount points), for guns on shop walls, in other people's hands past a few metres, and until the full
// file has loaded. Small loose bits go, the rest is simplified with its corners welded by place; each new corner takes
// the look (colour, material, normal) of the old corner there that faces the same way, so edges stay crisp.
//   node tools/lod-glb.mjs <in.glb> <out.glb> [share kept 0.12] [fewest triangles 220]     then fix-zfight.mjs --lift 0.0006 and pack-glb.mjs on it
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from './node_modules/meshoptimizer/index.module.js';
import { readGlb, writeGlb, readAcc } from './glb-lib.mjs';
await S.ready;
// With --far the full models stay and every one of 500 triangles or more without a <name>_far gets one (street.glb).
const FAR = process.argv.includes('--far'), [, , IN, OUT, SHARE = FAR ? 0.09 : 0.12, LEAST = FAR ? 110 : 220] = process.argv.filter((a) => a !== '--far'), { json, bin } = readGlb(readFileSync(IN));
const parts = [], views = [], acc = []; let off = 0, was = 0, now = 0;
const add = (buf, target, stride) => { const v = { buffer: 0, byteOffset: off, byteLength: buf.length, target }; if (stride) v.byteStride = stride; views.push(v); parts.push(buf); off += buf.length; const p = (4 - off % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } return views.length - 1; };
const sub = (P, a, b) => [P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]];
function weld(P, cell) { const m = new Map(), id = new Uint32Array(P.length / 3); for (let i = 0; i < id.length; i++) { const k = `${Math.round(P[i * 3] / cell)},${Math.round(P[i * 3 + 1] / cell)},${Math.round(P[i * 3 + 2] / cell)}`; let v = m.get(k); if (v === undefined) m.set(k, v = i); id[i] = v; } return id; }
const clean = (I) => { const o = [], seen = new Set(); for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); o.push(a, b, c); } return o; };
// loose pieces no bigger than `min` across go
function dropSmall(I, P, min) {
  const up = new Map(), find = (x) => { while (up.get(x) !== undefined && up.get(x) !== x) x = up.get(x); return x; };
  for (let i = 0; i < I.length; i += 3) { const a = find(I[i]); for (const q of [I[i + 1], I[i + 2]]) { const b = find(q); if (a !== b) up.set(b, a); } }
  const box = new Map(); for (const v of I) { const r = find(v); let b = box.get(r); if (!b) box.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[v * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[v * 3 + k]); } }
  const o = []; for (let i = 0; i < I.length; i += 3) { const b = box.get(find(I[i])); if (Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > min) o.push(I[i], I[i + 1], I[i + 2]); } return o;
}
// cutting folds some faces flat onto their neighbours: of two in one plane that overlap, the smaller goes
function unfold(I, P) {
  const T = []; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]], u = sub(P, t[1], t[0]), v = sub(P, t[2], t[0]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-9) continue; const q = t.map((k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]); T.push({ t, q, n: n.map((x) => x / l), a: l }); }
  T.sort((a, b) => b.a - a.a); const keep = [];
  const inside = (B, p) => { let s = 0; for (let k = 0; k < 3; k++) { const a = B.q[k], b = B.q[(k + 1) % 3], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], c = (e[1] * w[2] - e[2] * w[1]) * B.n[0] + (e[2] * w[0] - e[0] * w[2]) * B.n[1] + (e[0] * w[1] - e[1] * w[0]) * B.n[2]; if (c <= 1e-9) return false; s++; } return s === 3; };
  const W = [[1, 1, 1], [8, 1, 1], [1, 8, 1], [1, 1, 8], [5, 5, 1], [1, 5, 5], [5, 1, 5]].map((w) => w.map((x) => x / (w[0] + w[1] + w[2])));
  for (const A of T) {
    const flat = (B) => Math.abs(A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2]) > 0.99 && A.q.every((p) => Math.abs((p[0] - B.q[0][0]) * B.n[0] + (p[1] - B.q[0][1]) * B.n[1] + (p[2] - B.q[0][2]) * B.n[2]) < 1.3e-3);
    const over = (X, Y) => W.some((w) => inside(Y, [0, 1, 2].map((k) => X.q[0][k] * w[0] + X.q[1][k] * w[1] + X.q[2][k] * w[2])));
    if (!keep.some((B) => flat(B) && (over(A, B) || over(B, A)))) keep.push(A);
  }
  return keep.flatMap((A) => A.t);
}
const jobs = json.meshes.flatMap((m) => m.primitives.map((p) => [m, p, !FAR]));
if (FAR) for (const nd of [...json.nodes]) if (nd.mesh !== undefined && !/_far$|banner/.test(nd.name) && !json.nodes.some((x) => x.name === nd.name + '_far')) {
  const m = json.meshes[nd.mesh]; if (m.primitives.reduce((t, p) => t + json.accessors[p.indices].count / 3, 0) < 500) continue;
  const w = { name: nd.name + '_far', primitives: m.primitives.map((p) => ({ ...p, attributes: { ...p.attributes } })) }; json.meshes.push(w); const c = { ...nd, name: nd.name + '_far', mesh: json.meshes.length - 1 }; delete c.children; json.nodes.push(c);
  for (const S of json.scenes) if (S.nodes.includes(json.nodes.indexOf(nd))) S.nodes.push(json.nodes.length - 1); for (const p of w.primitives) jobs.push([w, p, true]);
}
for (const [m, p, cut] of jobs) {
  const names = Object.keys(p.attributes), A = Object.fromEntries(names.map((n) => [n, readAcc(json, bin, p.attributes[n])])), T = Object.fromEntries(names.map((n) => [n, json.accessors[p.attributes[n]].type]));
  const P = A.POSITION, N = A.NORMAL, idx = readAcc(json, bin, p.indices), n0 = idx.length / 3, want = Math.max(+LEAST, Math.round(n0 * SHARE), FAR ? 0 : Math.min(850, Math.round(n0 * 0.22))); // (a small gun keeps more: it lies in a glass case under your nose)
  was += n0;
  const id = weld(P, 1e-4); let I = clean([...idx].map((i) => id[i]));
  if (cut && I.length / 3 > want) for (const step of [0.004, 0.007, 0.011, 0.016]) { // (first the bits nobody sees from a few metres, then the simplifier, then a coarser weld until it fits)
    I = dropSmall(I, P, step * 2); if (I.length / 3 <= want * 1.1) break;
    I = clean([...S.simplify(Uint32Array.from(I), P, 3, want * 3, 0.03)[0]]); if (I.length / 3 <= want * 1.25) break;
    const w = weld(P, step), use = new Set(I), rep = new Map(); for (const v of use) if (!rep.has(w[v])) rep.set(w[v], v); I = clean(I.map((v) => rep.get(w[v])));
  }
  if (cut && I.length / 3 < n0 * 0.9) I = unfold(I, P);
  if (!cut) I = []; // (kept whole: written out below as it was)
  // corners at each kept place, to dress the new triangles from
  const at = new Map(); for (const i of new Set(idx)) { const k = id[i]; if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
  const U1 = A.TEXCOORD_1, look = (i) => (U1 ? U1[i * 2] * 16 + U1[i * 2 + 1] : 0);
  const map = new Map(), used = [], tri = [];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]], u = sub(P, b, a), v = sub(P, c, a), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...f); if (l < 1e-12) continue;
    // (one material a face: what the corners that face this way are mostly made of)
    const pick = (q, same) => { let best = -1, bd = -9; for (const i of at.get(q)) { if (same !== undefined && look(i) !== same) continue; const d = (N[i * 3] * f[0] + N[i * 3 + 1] * f[1] + N[i * 3 + 2] * f[2]) / l; if (d > bd) { bd = d; best = i; } } return [best, bd]; };
    const c3 = [a, b, c].map((q) => pick(q)[0]), L3 = c3.map(look), most = L3[1] === L3[2] ? 1 : 0;
    [a, b, c].forEach((q, n) => { let [i, bd] = pick(q, L3[most]), from = null; if (i < 0) { [i, bd] = pick(q); from = c3[most]; } // (nothing of it at that corner: its look comes from the face's own)
      const flat = bd < 0.5, key = i + ':' + (flat ? f.map((x) => Math.round(x / l * 8)).join() : '') + ':' + (from ?? ''); let j = map.get(key); if (j === undefined) { map.set(key, j = used.length); used.push([i, flat ? f.map((x) => x / l) : null, from]); } tri.push(j); });
  }
  if (!cut) { for (let i = 0; i < P.length / 3; i++) used.push([i, null, null]); for (const i of idx) tri.push(i); }
  now += tri.length / 3; if (cut) console.log(`${m.name}: ${n0} -> ${tri.length / 3}`);
  for (const n of names) {
    const C = { VEC2: 2, VEC3: 3, VEC4: 4 }[T[n]], fl = n === 'POSITION' || n === 'TEXCOORD_1', st = fl ? C * 4 : 4, b = Buffer.alloc(used.length * st), lo = Array(C).fill(1e9), hi = Array(C).fill(-1e9);
    used.forEach(([i0, f, from], j) => { const i = from !== null && n !== 'POSITION' && n !== 'NORMAL' ? from : i0; for (let q = 0; q < C; q++) { const v = n === 'NORMAL' && f ? f[q] : A[n][i * C + q]; if (fl) b.writeFloatLE(v, j * st + q * 4); else if (n === 'NORMAL') b.writeInt8(Math.round(Math.max(-1, Math.min(1, v)) * 127), j * st + q); else b.writeUInt8(Math.round(Math.min(1, Math.max(0, v)) * 255), j * st + q); lo[q] = Math.min(lo[q], Math.fround(v)); hi[q] = Math.max(hi[q], Math.fround(v)); } });
    const a = { bufferView: add(b, 34962, st), componentType: fl ? 5126 : n === 'NORMAL' ? 5120 : 5121, count: used.length, type: T[n] }; if (!fl) a.normalized = true; if (n === 'POSITION') { a.min = lo; a.max = hi; } acc.push(a); p.attributes[n] = acc.length - 1;
  }
  const b = Buffer.alloc(tri.length * 2); tri.forEach((v, i) => b.writeUInt16LE(v, i * 2)); acc.push({ bufferView: add(b, 34963), componentType: 5123, count: tri.length, type: 'SCALAR' }); p.indices = acc.length - 1;
}
json.accessors = acc; json.bufferViews = views; json.buffers = [{ byteLength: off }];
for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = [...new Set([...(json[k] || []), 'KHR_mesh_quantization'])];
const out = writeGlb(json, Buffer.concat(parts)); writeFileSync(OUT, out); console.log(`${OUT}: ${was} -> ${now} triangles, ${(out.length / 1e3).toFixed(0)} KB`);
