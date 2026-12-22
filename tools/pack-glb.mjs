// Meshopt-compresses a GLB's vertex and index data in place (EXT_meshopt_compression), keeping everything else exactly
// as Blender wrote it: the same nodes, names, transforms, materials and attributes (COLOR_0 / COLOR_1 included), the
// same float attribute types (positions to a 0.5 mm step: BITS and posBits below). Vertices are renumbered in the
// order the triangles use them and a triangle may start at another corner (same winding, same triangle order).
// three.js decodes it at load (assets.js sets the MeshoptDecoder, vendored at
// vendor/addons/libs/meshopt_decoder.module.js by tools/build-vendor.mjs).
//   cd tools && npm run pack                 packs every model under assets/models (skips files already packed)
//   node pack-glb.mjs path/to/file.glb ...   packs those files
// Run it after re-exporting a model from Blender (assets/src/*.py writes the plain, unpacked GLB), then fix-zfight.mjs.
// Every model is packed (2026-12-09: 34.7 MB of models down to 28.5 MB, 19.1 MB to 17.1 MB gzipped).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';

const root = fileURLToPath(new URL('../', import.meta.url));
const DEFAULT = readdirSync(root + 'assets/models', { recursive: true }).filter((f) => f.endsWith('.glb')).map((f) => 'assets/models/' + f);
const EXT = 'EXT_meshopt_compression';

function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let o = 12, json = null, bin = null;
  while (o < buf.length) {
    const len = buf.readUInt32LE(o), type = buf.readUInt32LE(o + 4), data = buf.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8')); else if (type === 0x004e4942) bin = data;
    o += 8 + len;
  }
  return { json, bin };
}
function writeGlb(json, bin) {
  const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
  const J = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20), B = pad(bin, 0);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + J.length + 8 + B.length, 8);
  jh.writeUInt32LE(J.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(B.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, J, bh, B]);
}
// mantissa bits kept per float attribute (the exponent is shared by a vertex's components): positions at least 14 (posBits),
// normals within 0.06 degrees, texture coordinates within 1/4096
const BITS = { POSITION: 14, NORMAL: 10, TEXCOORD: 12, COLOR: 12, TANGENT: 10 };
// Positions far from the model's origin get more bits, so a vertex keeps to a 0.5 mm step: 14 bits is a 1 mm step on a car and
// 6 cm 300 m out (a region district), which snaps faces together and undoes fix-zfight.mjs's few-mm lifts
const posBits = (data, count, size) => {
  const f = new Float32Array(Uint8Array.from(data).buffer, 0, (count * size) / 4); let m = 0;
  for (let i = 0; i < f.length; i++) { const a = Math.abs(f[i]); if (a > m) m = a; }
  return Math.min(24, Math.max(BITS.POSITION, Math.ceil(Math.log2(Math.max(m, 1e-3) / 0.0005)) + 1));
};
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

// Number each primitive's vertices in the order its triangles first use them (the triangles themselves keep their
// order, so see-through glass draws the same): the encoder's deltas get much smaller. Only for a primitive whose
// index and attribute data is its own and whose every vertex is used.
function reorderVertices(json, bin, use) {
  const refs = new Map(); const ref = (i) => refs.set(i, (refs.get(i) || 0) + 1);
  for (const m of json.meshes) for (const p of m.primitives) { for (const k in p.attributes) ref(p.attributes[k]); if (p.indices !== undefined) ref(p.indices); for (const t of p.targets || []) for (const k in t) ref(t[k]); }
  let n = 0;
  for (const m of json.meshes) for (const p of m.primitives) {
    if (p.indices === undefined || (p.mode !== undefined && p.mode !== 4) || p.targets) continue;
    const ia = json.accessors[p.indices], attrs = Object.values(p.attributes).map((i) => json.accessors[i]);
    if (refs.get(p.indices) !== 1 || Object.values(p.attributes).some((i) => refs.get(i) !== 1)) continue;
    if (![ia, ...attrs].every((a) => use.get(a.bufferView) && !use.get(a.bufferView).bad)) continue;
    const vc = attrs[0].count; if (attrs.some((a) => a.count !== vc)) continue;
    const iv = json.bufferViews[ia.bufferView], i16 = ia.componentType === 5123, off = iv.byteOffset || 0;
    const idx = new Uint32Array(ia.count);
    for (let i = 0; i < ia.count; i++) idx[i] = i16 ? bin.readUInt16LE(off + i * 2) : bin.readUInt32LE(off + i * 4);
    const [remap, unique] = MeshoptEncoder.reorderMesh(idx, false, false);
    if (unique !== vc) continue; // (an unused vertex would be dropped: leave this one alone)
    for (let i = 0; i < ia.count; i++) { if (i16) bin.writeUInt16LE(idx[i], off + i * 2); else bin.writeUInt32LE(idx[i], off + i * 4); }
    for (const a of attrs) {
      const v = json.bufferViews[a.bufferView], el = use.get(a.bufferView).size, o = v.byteOffset || 0, old = Buffer.from(bin.subarray(o, o + vc * el));
      for (let i = 0; i < vc; i++) old.copy(bin, o + remap[i] * el, i * el, i * el + el);
    }
    n++;
  }
  return n;
}

// The vehicle models are the biggest downloads before play, so they go on one even grid instead: 0.5 mm steps for
// positions (0.25 mm off at most) and 1/256 for normals (0.11 degrees). The same decoder filter with one exponent for the
// whole view, which compresses about 16% smaller than an exponent for each vertex.
const VEHICLES = /(cars\d*|cars\/\w+|military|planes|ebike)\.glb$/, FIXED = { POSITION: -11, NORMAL: -8 };
function fixedStep(data, e) {
  const f = new Float32Array(data.buffer, 0, data.length / 4), u = new Uint32Array(f.length), k = 2 ** -e;
  for (let i = 0; i < f.length; i++) u[i] = (((e & 255) << 24) | (Math.round(f[i] * k) & 0xffffff)) >>> 0;
  return new Uint8Array(u.buffer);
}

async function pack(file) {
  const src = readFileSync(file), { json, bin } = readGlb(src);
  if ((json.extensionsUsed || []).includes(EXT)) { console.log(`${file}: already packed, skipped`); return; }
  if (json.buffers.length !== 1 || json.buffers[0].uri !== undefined) throw new Error('expects one embedded buffer');
  // what each bufferView holds: vertex attributes (ATTRIBUTES) or triangle indices (TRIANGLES); a view used by more
  // than one accessor, at an offset, interleaved or used any other way is copied as it is
  const use = new Map(), count = new Map();
  for (const a of json.accessors) if (a.bufferView !== undefined) count.set(a.bufferView, (count.get(a.bufferView) || 0) + 1);
  const mark = (ai, mode, sem = '') => {
    const a = json.accessors[ai]; if (!a || a.bufferView === undefined || a.sparse || (a.byteOffset || 0) !== 0 || count.get(a.bufferView) !== 1) return;
    const v = json.bufferViews[a.bufferView], own = SIZE[a.type] * BYTES[a.componentType], stride = v.byteStride || own, el = stride;
    if (stride !== own + ((4 - (own % 4)) % 4) && stride !== own || v.byteLength !== a.count * el) return;
    if (mode === 'ATTRIBUTES' && (el % 4 || el > 256)) return;
    if (mode === 'TRIANGLES' && (el !== 2 && el !== 4 || a.count % 3)) return;
    const prev = use.get(a.bufferView); if (prev && prev.mode !== mode) { use.set(a.bufferView, { bad: true }); return; }
    use.set(a.bufferView, { mode, count: a.count, size: el, float: a.componentType === 5126, sem });
  };
  for (const m of json.meshes) for (const p of m.primitives) {
    for (const k in p.attributes) mark(p.attributes[k], 'ATTRIBUTES', k);
    if (p.indices !== undefined && (p.mode === undefined || p.mode === 4)) mark(p.indices, 'TRIANGLES');
    for (const t of p.targets || []) for (const k in t) mark(t[k], 'ATTRIBUTES');
  }
  await MeshoptEncoder.ready;
  const reordered = reorderVertices(json, bin, use);
  // buffer 0 holds the packed data (and any view left as it was); buffer 1 is the fallback the spec asks for: no data
  const parts = []; let off = 0, packed = 0, raw = 0;
  const put = (b) => { const at = off; parts.push(b); off += b.length; const p = (4 - (off % 4)) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } return at; };
  let fallback = 0;
  json.bufferViews.forEach((v, i) => {
    const data = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), u = use.get(i);
    if (!u || u.bad) { v.byteOffset = put(data); v.buffer = 0; return; }
    // float attributes go through the exponential filter: still 32-bit floats when decoded (so dents and crumples can
    // keep writing into them), with the low mantissa bits dropped (BITS), which is what lets them compress
    const bits = u.float && u.mode === 'ATTRIBUTES' ? (u.sem === 'POSITION' ? posBits(data, u.count, u.size) : BITS[u.sem.replace(/_\d+$/, '')]) : 0;
    let input = new Uint8Array(data);
    const step = bits && VEHICLES.test(file) ? FIXED[u.sem] : 0;
    if (step) input = fixedStep(input, step); else if (bits) input = MeshoptEncoder.encodeFilterExp(input, u.count, u.size, bits);
    const enc = Buffer.from(MeshoptEncoder.encodeGltfBuffer(input, u.count, u.size, u.mode));
    const at = put(enc);
    packed++; raw += data.length;
    v.extensions = { ...(v.extensions || {}), [EXT]: { buffer: 0, byteOffset: at, byteLength: enc.length, byteStride: u.size, count: u.count, mode: u.mode, ...(bits ? { filter: 'EXPONENTIAL' } : {}) } };
    if (u.mode === 'ATTRIBUTES') v.byteStride = u.size; // (the decoded view keeps its layout)
    else delete v.byteStride;
    v.buffer = 1; v.byteOffset = fallback; fallback += v.byteLength; fallback += (4 - (fallback % 4)) % 4;
  });
  const out = Buffer.concat(parts);
  json.buffers = [{ byteLength: out.length }, { byteLength: fallback, extensions: { [EXT]: { fallback: true } } }];
  json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), EXT])];
  json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), EXT])];
  const glb = writeGlb(json, out);
  writeFileSync(file, glb);
  console.log(`${file}: ${(src.length / 1048576).toFixed(2)} MB -> ${(glb.length / 1048576).toFixed(2)} MB (${packed} of ${json.bufferViews.length} views packed, ${(raw / 1048576).toFixed(2)} MB of vertex and index data; ${reordered} primitives renumbered)`);
}

const files = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT.map((f) => root + f);
for (const f of files) await pack(f);
