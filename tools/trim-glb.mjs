// Makes a GLB of hard-surface models (assets/src/hard.py: weapons.glb, street.glb) smaller without a visible change: normals
// as bytes, colours and the roughness / metalness pair as bytes, positions rounded to 1/32 mm, identical corners welded.
// Run between fix-zfight and pack-glb: node tools/trim-glb.mjs <file.glb>...
import { readFileSync, writeFileSync } from 'node:fs';
import { readGlb, writeGlb, readAcc } from './glb-lib.mjs';

const KEEP = { POSITION: 'f', NORMAL: 'b', COLOR_0: 'c', COLOR_1: 'c', TEXCOORD_0: 'c', TEXCOORD_1: 'f' };
for (const file of process.argv.slice(2)) {
  const src = readFileSync(file), { json, bin } = readGlb(src);
  const parts = [], views = [], acc = []; let off = 0, was = 0, now = 0;
  const add = (buf, target, stride) => { const v = { buffer: 0, byteOffset: off, byteLength: buf.length, target }; if (stride) v.byteStride = stride; views.push(v); parts.push(buf); off += buf.length; const p = (4 - (off % 4)) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } return views.length - 1; };
  for (const m of json.meshes) for (const p of m.primitives) {
    const names = Object.keys(p.attributes); for (const n of names) if (!KEEP[n]) throw new Error(`${file}: ${m.name} has ${n}`);
    const cols = names.map((n) => {
      const A = json.accessors[p.attributes[n]], N = { VEC2: 2, VEC3: 3, VEC4: 4 }[A.type], d = readAcc(json, bin, p.attributes[n]), k = KEEP[n];
      if (n === 'NORMAL') for (let i = 0; i < d.length; i += 3) { const l = Math.hypot(d[i], d[i + 1], d[i + 2]) || 1; for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] / l) * 127); }
      else for (let i = 0; i < d.length; i++) d[i] = k === 'c' ? Math.round(Math.min(1, Math.max(0, d[i])) * 255) : n === 'POSITION' ? Math.round(d[i] * 32768) / 32768 : Math.round(d[i] * 256) / 256;
      return { n, N, d, k, type: A.type };
    });
    const count = json.accessors[p.attributes.POSITION].count, idx = readAcc(json, bin, p.indices), seen = new Map(), map = new Uint32Array(count), used = []; was += count;
    for (const i of idx) { if (map[i]) continue; let key = ''; for (const c of cols) for (let q = 0; q < c.N; q++) key += c.d[i * c.N + q] + ','; let j = seen.get(key); if (j === undefined) { j = used.length; used.push(i); seen.set(key, j); } map[i] = j + 1; }
    now += used.length;
    for (const c of cols) {
      const f = c.k === 'f', stride = f ? c.N * 4 : 4, b = Buffer.alloc(used.length * stride), lo = Array(c.N).fill(1e9), hi = Array(c.N).fill(-1e9);
      used.forEach((i, j) => { for (let q = 0; q < c.N; q++) { const v = c.d[i * c.N + q]; if (f) b.writeFloatLE(v, j * stride + q * 4); else if (c.k === 'b') b.writeInt8(v, j * stride + q); else b.writeUInt8(v, j * stride + q); lo[q] = Math.min(lo[q], v); hi[q] = Math.max(hi[q], v); } });
      const a = { bufferView: add(b, 34962, stride), componentType: f ? 5126 : c.k === 'b' ? 5120 : 5121, count: used.length, type: c.type };
      if (!f) a.normalized = true; if (c.n === 'POSITION') { a.min = lo; a.max = hi; }
      acc.push(a); p.attributes[c.n] = acc.length - 1;
    }
    const tri = []; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [map[idx[i]] - 1, map[idx[i + 1]] - 1, map[idx[i + 2]] - 1]; if (a !== b && b !== c && a !== c) tri.push(a, b, c); }
    const b = Buffer.alloc(tri.length * 2); if (used.length > 65535) throw new Error('too many corners'); tri.forEach((v, i) => b.writeUInt16LE(v, i * 2));
    acc.push({ bufferView: add(b, 34963), componentType: 5123, count: tri.length, type: 'SCALAR' }); p.indices = acc.length - 1;
  }
  json.accessors = acc; json.bufferViews = views; json.buffers = [{ byteLength: off }];
  json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'KHR_mesh_quantization'])]; json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'KHR_mesh_quantization'])];
  const out = writeGlb(json, Buffer.concat(parts)); writeFileSync(file, out);
  console.log(`${file}: ${(src.length / 1e6).toFixed(2)} MB -> ${(out.length / 1e6).toFixed(2)} MB, ${was} -> ${now} corners`);
}
