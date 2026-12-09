// GLB helpers shared by the tools that read and write models (add-region-model / -district, scan-bridges, fix-zfight):
// read / write a binary glTF, read an accessor as floats, node matrices (column-major 4x4).
// readGlb hands back plain data even for a meshopt-packed file (pack-glb.mjs): its buffer views are decoded into one
// plain buffer (packed: true says it was packed), so readAcc and the node walks work the same on either.
const { MeshoptDecoder } = await import(new URL('../vendor/addons/libs/meshopt_decoder.module.js', import.meta.url).href);
await MeshoptDecoder.ready;
const EXT = 'EXT_meshopt_compression';
export function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let o = 12, json = null, bin = null;
  while (o < buf.length) {
    const len = buf.readUInt32LE(o), type = buf.readUInt32LE(o + 4), data = buf.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8')); else if (type === 0x004e4942) bin = data;
    o += 8 + len;
  }
  const packed = (json.extensionsUsed || []).includes(EXT);
  if (packed) bin = unpack(json, bin);
  return { json, bin, packed };
}
// a packed GLB's buffer views decoded back into one plain buffer (json is changed to match)
function unpack(json, bin) {
  const parts = []; let off = 0;
  for (const v of json.bufferViews) {
    const e = v.extensions && v.extensions[EXT];
    let data;
    if (e) {
      const out = new Uint8Array(e.count * e.byteStride);
      MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
      delete v.extensions[EXT]; if (!Object.keys(v.extensions).length) delete v.extensions;
      if (e.mode !== 'ATTRIBUTES') delete v.byteStride;
      data = Buffer.from(out.buffer, out.byteOffset, out.byteLength);
    } else data = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    v.buffer = 0; v.byteOffset = off; v.byteLength = data.length; parts.push(data); off += data.length;
    const p = (4 - (off % 4)) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; }
  }
  const out = Buffer.concat(parts);
  json.buffers = [{ byteLength: out.length }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) { if (json[k]) json[k] = json[k].filter((x) => x !== EXT); if (json[k] && !json[k].length) delete json[k]; }
  return out;
}
export function writeGlb(json, bin) {
  const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
  const J = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20), B = pad(bin, 0);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + J.length + 8 + B.length, 8);
  jh.writeUInt32LE(J.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(B.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, J, bh, B]);
}
export const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export function readAcc(json, bin, i) {
  const a = json.accessors[i], n = NCOMP[a.type], v = json.bufferViews[a.bufferView];
  const out = new Float32Array(a.count * n); if (a.bufferView === undefined) return out;
  const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], stride = v.byteStride || size * n, base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const rd = { 5126: (o) => bin.readFloatLE(o), 5125: (o) => bin.readUInt32LE(o), 5123: (o) => bin.readUInt16LE(o), 5121: (o) => bin.readUInt8(o), 5122: (o) => bin.readInt16LE(o), 5120: (o) => bin.readInt8(o) }[a.componentType];
  const norm = a.normalized ? { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType] : 1;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = rd(base + k * stride + c * size) / norm;
  return out;
}
// node matrices (column-major 4x4)
export const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
export function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
export const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const det3 = (m) => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
