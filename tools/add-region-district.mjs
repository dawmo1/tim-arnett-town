// Places a whole street / district model Dain sends (a row of storefronts with its street furniture) into a town
// region, in one go. The house tool (add-region-model.mjs) is for one building on one lot; this one is for a block
// or more. See docs/geneseo-models.md (State Street).
//   cd tools
//   node add-region-district.mjs <model.glb> --name geneseo-state-st --at 35155,7860.18 --scale 0.955,1.1327 \
//     --units State_St_West_Row,State_St_East_Row --props Street_Props --skip Traffic_Signal [--sat dir] [--write]
// It:
//   1. keeps the buildings (each child of a --units group is one building) and the street furniture (each child of the
//      --props group is one piece; --skip drops pieces by name). Everything else (the model's own ground, roads,
//      sidewalks, parking lots, trees and placeholder blocks) is left out: the map has its own, at their real places
//   2. places it: the model's origin on --at (game metres), turned by --h degrees, buildings stretched by --scale
//      (across, along the model's x and z) so they line up with the real footprints; the furniture is moved with the
//      stretch but keeps its own size. Every building and piece sits on the terrain where it stands (the map's ground
//      slopes; the model is flat): its street side on the ground, its walls carried on down below the ground behind
//   3. makes it cheap to draw: the facade pictures (the clamped textures) go into a few 1024 px atlases, the plain
//      colours become vertex colours (one material), repeating textures stay as they are (one draw each), all merged
//      per material. <name>_lod0 is the full model; <name>_lod1 (shown from --lod metres, default 160) is the
//      buildings only, with the repeating textures as their average colour
//   4. collision: one box per building (from its foot up to its roof) and per piece of furniture (lamp posts as posts)
//   5. clear boxes over each row (from the kerb side, --clear-to metres from the model's street centre line, to the
//      back of the buildings): the map's buildings and trees under them go
//   6. prints the region entry, and with --write puts it in src/regions/<region>.js (replacing an older one)
// Options: --region geneseo  --pages 4 (most atlas pages)  --tex 1024  --sat <dir> (satellite check picture)  --write
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';
import { ROOT } from './headless.mjs';
import { unproject } from './map-config.mjs';
import { readGlb, writeGlb, NCOMP, readAcc, mul, local, I4, det3 } from './glb-lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const flag = (k) => args.includes('--' + k);
const input = args.find((a) => /\.glb$/i.test(a));
if (!input) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(1); }
const NAME = opt('name', 'district'), REGION = opt('region', 'geneseo'), TEX = +opt('tex', 1024), PAGES = +opt('pages', 4), LOD = +opt('lod', 160);
const [AX, AZ] = opt('at').split(',').map(Number), H = (+opt('h', 0) * Math.PI) / 180, [SX, SZ] = (opt('scale') || '1,1').split(',').map(Number);
const UNITS = (opt('units') || '').split(',').filter(Boolean), PROPS = opt('props'), SKIP = new RegExp(`^(${(opt('skip') || '$^').split(',').join('|')})$`, 'i');
const CLEAR_TO = +opt('clear-to', 5.8);
// --depth k1,k2 (one per --units row) and --facade f: a row's buildings stretched back from its facade line (the model's
// x = +-f) by k, for rows the model drew shallower than the real lots
const DEPTH = (opt('depth') || '').split(',').filter(Boolean).map(Number), FACADE = +opt('facade', 0);
const depthOf = (row) => DEPTH[UNITS.indexOf(row)] || 1;
const bx = (row, x) => { const k = depthOf(row), a = Math.abs(x); return Math.sign(x) * SX * (a > FACADE ? FACADE + (a - FACADE) * k : a); }; // a building's x in the output
const r2 = (v) => Math.round(v * 100) / 100, MB = (b) => (b / 1048576).toFixed(2) + ' MB';

// ---------------------------------------------------------------- 1. read: every primitive, by building / piece
const src = readFileSync(input), { json, bin } = readGlb(src);
console.log(`== ${input} (${MB(src.length)}): ${json.nodes.length} nodes, ${json.materials?.length || 0} materials, ${json.images?.length || 0} textures`);
const units = [], prims = [];
function walk(i, P, unit, row) {
  const n = json.nodes[i], W = mul(P, local(n));
  if (n.mesh !== undefined && unit) for (const p of json.meshes[n.mesh].primitives) if (p.mode === undefined || p.mode === 4) prims.push({ p, W, unit });
  for (const c of n.children || []) {
    const cn = json.nodes[c].name || '';
    if (!unit && UNITS.includes(n.name)) { const u = { name: cn, kind: 'bldg', row: n.name, prims: [] }; units.push(u); walk(c, W, u, n.name); }
    else if (!unit && n.name === PROPS) { if (SKIP.test(cn)) continue; const u = { name: cn, kind: 'prop', prims: [] }; units.push(u); walk(c, W, u); }
    else walk(c, W, unit, row);
  }
}
for (const r of json.scenes[json.scene || 0].nodes) walk(r, I4, null);
for (const q of prims) {
  const P = readAcc(json, bin, q.p.attributes.POSITION), W = q.W, pos = new Float32Array(P.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let k = 0; k < P.length; k += 3) {
    const x = P[k], y = P[k + 1], z = P[k + 2];
    pos[k] = W[0] * x + W[4] * y + W[8] * z + W[12]; pos[k + 1] = W[1] * x + W[5] * y + W[9] * z + W[13]; pos[k + 2] = W[2] * x + W[6] * y + W[10] * z + W[14];
    for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], pos[k + c]); b[c + 3] = Math.max(b[c + 3], pos[k + c]); }
  }
  q.pos = pos; q.b = b; q.n = P.length / 3; q.unit.prims.push(q);
}
const bb = (list) => list.reduce((b, q) => [Math.min(b[0], q.b[0]), Math.min(b[1], q.b[1]), Math.min(b[2], q.b[2]), Math.max(b[3], q.b[3]), Math.max(b[4], q.b[4]), Math.max(b[5], q.b[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
for (const u of units) { u.b = bb(u.prims); u.foot = bb(u.prims.filter((q) => q.b[1] < 0.3)); }
const bl = units.filter((u) => u.kind === 'bldg'), pl = units.filter((u) => u.kind === 'prop');
const tris = prims.reduce((s, q) => s + (q.p.indices !== undefined ? json.accessors[q.p.indices].count : q.n) / 3, 0);
console.log(`kept ${bl.length} buildings and ${pl.length} pieces of furniture: ${prims.length} mesh parts, ${tris} triangles`);
for (const r of UNITS) { const b = bb(bl.filter((u) => u.row === r).flatMap((u) => u.prims)); console.log(`  ${r}: x ${r2(b[0])}..${r2(b[3])} z ${r2(b[2])}..${r2(b[5])}, up to ${r2(b[4])} m`); }

// ---------------------------------------------------------------- 2. place: stretch, turn, terrain
const cosH = Math.cos(H), sinH = Math.sin(H);
const rot = (x, z) => [x * cosH + z * sinH, -x * sinH + z * cosH]; // (three.js rotation.y = H)
const toWorld = (x, z, row) => { const [a, b] = rot(row ? bx(row, x) : x * SX, z * SZ); return [AX + a, AZ + b]; };
const { loadData, D, fetchTile, terrainHeight, ensureRoads, edgesNear, closestOnEdge, G } = await import(ROOT + 'src/city/data.js');
await loadData();
{ const xs = [], zs = []; for (const u of units) for (const [x, z] of [[u.b[0], u.b[2]], [u.b[3], u.b[5]], [u.b[0], u.b[5]], [u.b[3], u.b[2]]]) { const [wx, wz] = toWorld(x, z); xs.push(wx); zs.push(wz); }
  const want = []; for (let tx = Math.floor((Math.min(...xs) - 20) / 200); tx <= Math.floor((Math.max(...xs) + 20) / 200); tx++) for (let tz = Math.floor((Math.min(...zs) - 20) / 200); tz <= Math.floor((Math.max(...zs) + 20) / 200); tz++) if (D.tileSet.has(`${tx}_${tz}`)) want.push(fetchTile(tx, tz));
  await Promise.all(want); }
const T0 = terrainHeight(AX, AZ);
// paving (--street "State Street" --paving <source material>): the map draws its sidewalk 2.8 m wide from the kerb, the
// real storefronts stand further back; this fills the strip between the two along each row with the model's own
// sidewalk colour, following the ground, tucked 0.4 m under the edge of the map's (1.5 cm lower). The model's own
// sidewalk is left out: it would fight the map's
const STREET = opt('street') ? new RegExp(opt('street'), 'i') : null, PAVE_M = opt('paving') !== undefined ? +opt('paving') : null;
const strips = [];
if (STREET && PAVE_M !== null) {
  await ensureRoads(AX - 300, AZ - 300, AX + 300, AZ + 300);
  for (const r of UNITS) {
    const list = units.filter((u) => u.row === r); if (!list.length) continue;
    const b = bb(list.flatMap((u) => u.prims)), side = (b[0] + b[3]) / 2 < 0 ? -1 : 1, rows = [];
    for (let z = b[2]; z <= b[5] + 0.01; z += Math.min(2, (b[5] - b[2]) / Math.ceil((b[5] - b[2]) / 2))) {
      const [fx, fz] = toWorld(side * FACADE, z, r); let best = null;
      for (const id of edgesNear(fx, fz, 40)) { const e = G.edges[id]; if (!e || !STREET.test(e.name)) continue; const q = closestOnEdge(e, fx, fz); if (!best || q.d < best.q.d) best = { q, e }; }
      if (!best) continue;
      const inner = best.e.width / 2 + 2.8 - 0.4, [cx, cz] = [best.q.x, best.q.z], ux = (fx - cx) / (best.q.d || 1), uz = (fz - cz) / (best.q.d || 1);
      const a = [cx + ux * inner, cz + uz * inner], o = [fx + ux * 0.3, fz + uz * 0.3]; // (to just under the facade)
      if (Math.hypot(o[0] - cx, o[1] - cz) > inner + 0.1) rows.push([a, o].map(([x, zz]) => [x, terrainHeight(x, zz) - T0 + 0.02, zz]));
    }
    strips.push(rows);
  }
  console.log(`paving: ${strips.map((s2) => s2.length).join(' + ')} cross sections along ${opt('street')}`);
}
const T = (x, z, row) => terrainHeight(...toWorld(x, z, row)) - T0; // terrain over the model's point, relative to the anchor's
for (const u of units) {
  const f = u.foot[0] < 1e8 ? u.foot : u.b;
  if (u.kind === 'bldg') {
    // the street side (nearest the model's centre line, x = 0) stands on the ground; the walls reach down to the lowest
    // ground under the building (and a bit more)
    const fx = Math.abs(f[0]) < Math.abs(f[3]) ? f[0] : f[3];
    u.dy = T(fx, (f[2] + f[5]) / 2, u.row);
    let lo = Infinity; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) lo = Math.min(lo, T(f[0] + ((f[3] - f[0]) * i) / 4, f[2] + ((f[5] - f[2]) * j) / 4, u.row));
    u.skirt = u.dy - lo + 0.4;
  } else { u.dy = T((f[0] + f[3]) / 2, (f[2] + f[5]) / 2) + 0.03; u.skirt = 0; u.cx = (u.b[0] + u.b[3]) / 2; u.cz = (u.b[2] + u.b[5]) / 2; }
}
const dys = bl.map((u) => u.dy);
console.log(`anchor ${AX}, ${AZ} (ground ${r2(T0)} m), heading ${r2((H * 180) / Math.PI)} deg, stretch ${SX} x ${SZ}; the buildings' feet run ${r2(Math.min(...dys))}..${r2(Math.max(...dys))} m from the anchor's`);
// a vertex in the output (model frame of the entry: x/z turned with the heading by the game, so not turned here)
function place(u, x, y, z) {
  let X, Z;
  if (u.kind === 'bldg') { X = bx(u.row, x); Z = z * SZ; if (y < 0.05) y -= u.skirt; }
  else { X = u.cx * SX + (x - u.cx); Z = u.cz * SZ + (z - u.cz); }
  return [X, y + u.dy, Z];
}

// ---------------------------------------------------------------- 3. materials: atlas / plain / own
const sampler = (m) => { const t = m.pbrMetallicRoughness?.baseColorTexture; return t ? json.samplers?.[json.textures[t.index].sampler] || {} : null; };
const imgOf = (m) => json.textures[m.pbrMetallicRoughness.baseColorTexture.index].source;
const decoded = new Map();
function png(i) {
  if (decoded.has(i)) return decoded.get(i);
  const im = json.images[i], v = json.bufferViews[im.bufferView]; let d = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), p;
  try { p = PNG.sync.read(Buffer.from(d)); } catch (e) { p = PNG.sync.read(Buffer.from(d.subarray(0, d.indexOf('IEND') + 8))); }
  decoded.set(i, p); return p;
}
const avg = (p) => { const s = [0, 0, 0]; for (let k = 0; k < p.data.length; k += 4) for (let c = 0; c < 3; c++) s[c] += p.data[k + c]; return s.map((v) => ((v / (p.data.length / 4) / 255) ** 2.2)); }; // (sRGB picture -> linear colour)
const usedM = new Set(prims.map((q) => q.p.material));
const kindOf = new Map(); // material -> 'atlas' | 'plain' | 'own'
for (const m of usedM) {
  const M = json.materials[m] || {}, s = sampler(M), blend = M.alphaMode && M.alphaMode !== 'OPAQUE', em = M.emissiveFactor && M.emissiveFactor.some((v) => v > 0);
  kindOf.set(m, blend || em ? 'own' : s ? (s.wrapS === 33071 && s.wrapT === 33071 ? 'atlas' : 'own') : 'plain');
}
// atlas: the clamped pictures, shelf-packed into pages of TEX px, all shrunk by one factor so they fit in PAGES pages
const atlasImgs = [...new Set([...usedM].filter((m) => kindOf.get(m) === 'atlas').map((m) => imgOf(json.materials[m])))];
const PADA = 4;
function pack(f) {
  const items = atlasImgs.map((i) => ({ i, w: Math.max(1, Math.round(png(i).width * f)), h: Math.max(1, Math.round(png(i).height * f)) })).sort((a, b) => b.h - a.h);
  const pages = []; let pg = null, x = 0, y = 0, rowH = 0;
  for (const it of items) {
    const w = it.w + 2 * PADA, h = it.h + 2 * PADA;
    if (w > TEX || h > TEX) return null;
    if (!pg || x + w > TEX) { x = 0; y += rowH; rowH = 0; }
    if (!pg || y + h > TEX) { pg = { items: [] }; pages.push(pg); x = 0; y = 0; rowH = 0; }
    it.page = pages.length - 1; it.x = x + PADA; it.y = y + PADA; pg.items.push(it); x += w; rowH = Math.max(rowH, h);
  }
  return pages;
}
let scaleA = 1, pages = pack(1);
while (atlasImgs.length && (!pages || pages.length > PAGES)) { scaleA -= 0.02; pages = pack(scaleA); }
const where = new Map(); for (const [k, pg] of (pages || []).entries()) for (const it of pg.items) where.set(it.i, it);
function pagePng(pg) {
  // the page height: up to the lowest picture, rounded up to a power of two
  let hMax = 0; for (const it of pg.items) hMax = Math.max(hMax, it.y + it.h + PADA);
  const Hh = 2 ** Math.ceil(Math.log2(hMax)), out = new PNG({ width: TEX, height: Hh }); pg.H = Hh;
  for (const it of pg.items) {
    const s = png(it.i);
    for (let y = -PADA; y < it.h + PADA; y++) for (let x = -PADA; x < it.w + PADA; x++) { // (bilinear, the padding repeats the edge)
      const fx = Math.min(s.width - 1, Math.max(0, ((Math.min(it.w - 1, Math.max(0, x)) + 0.5) / it.w) * s.width - 0.5)), fy = Math.min(s.height - 1, Math.max(0, ((Math.min(it.h - 1, Math.max(0, y)) + 0.5) / it.h) * s.height - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(s.width - 1, x0 + 1), y1 = Math.min(s.height - 1, y0 + 1), ax = fx - x0, ay = fy - y0, o = ((it.y + y) * TEX + it.x + x) * 4;
      for (let c = 0; c < 4; c++) { const g = (xx, yy) => s.data[(yy * s.width + xx) * 4 + c]; out.data[o + c] = (g(x0, y0) * (1 - ax) + g(x1, y0) * ax) * (1 - ay) + (g(x0, y1) * (1 - ax) + g(x1, y1) * ax) * ay; }
    }
  }
  return PNG.sync.write(out, { colorType: 2 });
}

// ---------------------------------------------------------------- build the GLB
function build() {
  const chunks = [], views = [], accs = []; let off = 0;
  const addView = (buf, target) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf); off += buf.length; return views.length - 1; };
  const addAcc = (arr, type, ct, target, mm) => { const v = addView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target); accs.push({ bufferView: v, componentType: ct, count: arr.length / NCOMP[type], type, ...(mm || {}) }); return accs.length - 1; };
  const mats = [], textures = [], images = [], samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }, { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  // atlas pages
  const pageMat = (pages || []).map((pg) => { images.push({ bufferView: addView(pagePng(pg)), mimeType: 'image/png' }); textures.push({ source: images.length - 1, sampler: 0 }); mats.push({ name: `${NAME}_atlas${mats.length}`, pbrMetallicRoughness: { baseColorTexture: { index: textures.length - 1 }, metallicFactor: 0, roughnessFactor: 0.75 } }); return mats.length - 1; });
  // plain colours: one vertex-coloured material per (roughness, metalness) pair
  const plainKey = (M) => { const p = M.pbrMetallicRoughness || {}; return `${Math.round((p.roughnessFactor ?? 1) * 4) / 4}|${Math.round((p.metallicFactor ?? 1) * 2) / 2}`; };
  const plainMat = new Map();
  const getPlain = (M) => { const k = plainKey(M); if (!plainMat.has(k)) { const [r, m] = k.split('|').map(Number); mats.push({ name: `${NAME}_paint${plainMat.size}`, pbrMetallicRoughness: { metallicFactor: m, roughnessFactor: r } }); plainMat.set(k, mats.length - 1); } return plainMat.get(k); };
  // own: copied (identical ones shared), with their textures
  const ownMat = new Map(), texMap = new Map();
  const getOwn = (m) => {
    const c = JSON.parse(JSON.stringify(json.materials[m])); delete c.name;
    const fixT = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (/Texture$/.test(k) && v && v.index !== undefined) { const t = json.textures[v.index]; if (!texMap.has(v.index)) { const im = json.images[t.source], bv = json.bufferViews[im.bufferView]; images.push({ bufferView: addView(Buffer.from(bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength))), mimeType: im.mimeType }); const s = json.samplers?.[t.sampler] || {}; textures.push({ source: images.length - 1, sampler: s.wrapS === 33071 ? 0 : 1 }); texMap.set(v.index, textures.length - 1); } v.index = texMap.get(v.index); } else fixT(v); } };
    fixT(c); const k = JSON.stringify(c); if (!ownMat.has(k)) { mats.push({ name: `${NAME}_m${mats.length}`, ...c }); ownMat.set(k, mats.length - 1); } return ownMat.get(k);
  };
  const avgCache = new Map(), avgOf = (m) => { if (!avgCache.has(m)) { const M = json.materials[m], f = M.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1], a = M.pbrMetallicRoughness?.baseColorTexture ? avg(png(imgOf(M))) : [1, 1, 1]; avgCache.set(m, [a[0] * f[0], a[1] * f[1], a[2] * f[2]]); } return avgCache.get(m); };
  // sort the parts into draws: [lod][material] -> {parts, uv, colour}
  const draws = { lod0: new Map(), lod1: new Map() };
  for (const q of prims) {
    const m = q.p.material, M = json.materials[m] || {}, kind = kindOf.get(m);
    for (const lod of ['lod0', 'lod1']) {
      if (lod === 'lod1' && q.unit.kind !== 'bldg') continue;
      let mi, mode;
      if (kind === 'atlas') { mi = pageMat[where.get(imgOf(M)).page]; mode = 'atlas'; }
      else if (kind === 'plain' || (lod === 'lod1' && kind === 'own' && !(M.emissiveFactor || []).some((v) => v > 0))) { mi = getPlain(M); mode = 'plain'; }
      else { mi = getOwn(m); mode = q.p.attributes.TEXCOORD_0 !== undefined ? 'own' : 'ownnouv'; }
      const k = `${mi}|${mode}`; (draws[lod].get(k) || draws[lod].set(k, []).get(k)).push(q);
    }
  }
  const meshes = {};
  for (const lod of ['lod0', 'lod1']) {
    meshes[lod] = [];
    for (const [k, list] of draws[lod]) {
      const [mi, mode] = k.split('|'), uv = mode === 'atlas' || mode === 'own', col = mode === 'plain';
      const nv = list.reduce((s, q) => s + q.n, 0), ni = list.reduce((s, q) => s + (q.p.indices !== undefined ? json.accessors[q.p.indices].count : q.n), 0);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = uv ? new Float32Array(nv * 2) : null, C = col ? new Float32Array(nv * 3) : null, IDX = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let v0 = 0, i0 = 0;
      for (const q of list) {
        const W = q.W, d = det3(W), a = [W[0], W[1], W[2], W[4], W[5], W[6], W[8], W[9], W[10]];
        const inv = [(a[4] * a[8] - a[5] * a[7]) / d, (a[2] * a[7] - a[1] * a[8]) / d, (a[1] * a[5] - a[2] * a[4]) / d, (a[5] * a[6] - a[3] * a[8]) / d, (a[0] * a[8] - a[2] * a[6]) / d, (a[2] * a[3] - a[0] * a[5]) / d, (a[3] * a[7] - a[4] * a[6]) / d, (a[1] * a[6] - a[0] * a[7]) / d, (a[0] * a[4] - a[1] * a[3]) / d];
        const nrm = q.p.attributes.NORMAL !== undefined ? readAcc(json, bin, q.p.attributes.NORMAL) : null, st = q.unit.kind === 'bldg' ? [SX, SZ] : [1, 1];
        for (let k2 = 0; k2 < q.n; k2++) {
          const o = (v0 + k2) * 3, p = place(q.unit, q.pos[k2 * 3], q.pos[k2 * 3 + 1], q.pos[k2 * 3 + 2]); P[o] = p[0]; P[o + 1] = p[1]; P[o + 2] = p[2];
          const x = nrm ? nrm[k2 * 3] : 0, y = nrm ? nrm[k2 * 3 + 1] : 1, z = nrm ? nrm[k2 * 3 + 2] : 0;
          let nx = (inv[0] * x + inv[1] * y + inv[2] * z) / st[0], ny = inv[3] * x + inv[4] * y + inv[5] * z, nz = (inv[6] * x + inv[7] * y + inv[8] * z) / st[1]; const l = Math.hypot(nx, ny, nz) || 1;
          N[o] = nx / l; N[o + 1] = ny / l; N[o + 2] = nz / l;
        }
        if (uv) {
          const T2 = readAcc(json, bin, q.p.attributes.TEXCOORD_0);
          if (mode === 'atlas') { const it = where.get(imgOf(json.materials[q.p.material])), pg = pages[it.page]; for (let k2 = 0; k2 < q.n; k2++) { UV[(v0 + k2) * 2] = (it.x + Math.min(1, Math.max(0, T2[k2 * 2])) * it.w) / TEX; UV[(v0 + k2) * 2 + 1] = (it.y + Math.min(1, Math.max(0, T2[k2 * 2 + 1])) * it.h) / pg.H; } }
          else UV.set(T2, v0 * 2);
        }
        if (col) { const c = avgOf(q.p.material); for (let k2 = 0; k2 < q.n; k2++) C.set(c, (v0 + k2) * 3); }
        const ind = q.p.indices !== undefined ? readAcc(json, bin, q.p.indices) : Float32Array.from({ length: q.n }, (_, k2) => k2), flip = d < 0;
        for (let t = 0; t < ind.length; t += 3) { IDX[i0 + t] = ind[t] + v0; IDX[i0 + t + 1] = ind[flip ? t + 2 : t + 1] + v0; IDX[i0 + t + 2] = ind[flip ? t + 1 : t + 2] + v0; }
        v0 += q.n; i0 += ind.length;
      }
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let k2 = 0; k2 < P.length; k2++) { mn[k2 % 3] = Math.min(mn[k2 % 3], P[k2]); mx[k2 % 3] = Math.max(mx[k2 % 3], P[k2]); }
      const attributes = { POSITION: addAcc(P, 'VEC3', 5126, 34962, { min: mn, max: mx }), NORMAL: addAcc(N, 'VEC3', 5126, 34962) };
      if (uv) attributes.TEXCOORD_0 = addAcc(UV, 'VEC2', 5126, 34962);
      if (col) attributes.COLOR_0 = addAcc(C, 'VEC3', 5126, 34962);
      meshes[lod].push({ attributes, indices: addAcc(IDX, 'SCALAR', IDX instanceof Uint32Array ? 5125 : 5123, 34963), material: +mi });
    }
  }
  // the paving strips, in the average colour of the model's sidewalk (its speckled texture stood out next to the map's
  // plain sidewalk)
  if (strips.length) for (const lod of ['lod0', 'lod1']) {
    const P = [], C = [], I = [], c = avgOf(PAVE_M);
    for (const rows of strips) for (let i = 0; i < rows.length; i++) {
      for (const [x, y, z] of rows[i]) { P.push((x - AX) * cosH - (z - AZ) * sinH, y, (x - AX) * sinH + (z - AZ) * cosH); C.push(...c); }
      if (i) { // (two triangles from the last cross section to this one, facing up)
        const v = P.length / 3 - 4, at = (k) => [P[(v + k) * 3], P[(v + k) * 3 + 2]], [a, b2, c2] = [at(0), at(1), at(2)];
        const up = (b2[1] - a[1]) * (c2[0] - a[0]) - (b2[0] - a[0]) * (c2[1] - a[1]) > 0;
        I.push(...(up ? [v, v + 1, v + 2, v + 1, v + 3, v + 2] : [v, v + 2, v + 1, v + 1, v + 2, v + 3]));
      }
    }
    const Pf = Float32Array.from(P), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let k = 0; k < Pf.length; k++) { mn[k % 3] = Math.min(mn[k % 3], Pf[k]); mx[k % 3] = Math.max(mx[k % 3], Pf[k]); }
    const attributes = { POSITION: addAcc(Pf, 'VEC3', 5126, 34962, { min: mn, max: mx }), NORMAL: addAcc(Float32Array.from({ length: P.length }, (_, k) => (k % 3 === 1 ? 1 : 0)), 'VEC3', 5126, 34962) };
    attributes.COLOR_0 = addAcc(Float32Array.from(C), 'VEC3', 5126, 34962);
    meshes[lod].push({ attributes, indices: addAcc(Uint16Array.from(I), 'SCALAR', 5123, 34963), material: getPlain(json.materials[PAVE_M]) });
  }
  const nodes = [], outMeshes = [];
  for (const lod of ['lod0', 'lod1']) { outMeshes.push({ name: `${NAME}_${lod}`, primitives: meshes[lod] }); nodes.push({ name: `${NAME}_${lod}`, mesh: outMeshes.length - 1 }); }
  const used = (json.extensionsUsed || []).filter((e) => JSON.stringify(mats).includes(e));
  const out = { asset: { version: '2.0', generator: 'tools/add-region-district.mjs' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes: outMeshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }], textures, images, samplers, ...(used.length ? { extensionsUsed: used } : {}) };
  return { glb: writeGlb(out, Buffer.concat(chunks)), draws: { lod0: meshes.lod0.length, lod1: meshes.lod1.length }, mats: mats.length, images: images.length };
}

// ---------------------------------------------------------------- 4-5. collision and clear boxes, the entry
const solids = [];
const box = (cx, cz, hx, hz, h, up) => { const [wx, wz] = rot(cx, cz); solids.push([r2(wx + 0), r2(wz + 0), r2(hx), r2(hz), r2(h), r2(up), ...(H ? [r2(H)] : [])]); };
for (const u of bl) { const f = u.foot, x0 = bx(u.row, f[0]), x1 = bx(u.row, f[3]); box((x0 + x1) / 2, ((f[2] + f[5]) / 2) * SZ, (x1 - x0) / 2, ((f[5] - f[2]) / 2) * SZ, f[4] + u.skirt, u.dy - u.skirt || -0.01); }
for (const u of pl) {
  const f = u.foot[0] < 1e8 ? u.foot : u.b, cx = u.cx * SX + ((f[0] + f[3]) / 2 - u.cx), cz = u.cz * SZ + ((f[2] + f[5]) / 2 - u.cz);
  const post = /lamp|light|pole|sign/i.test(u.name), hx = post ? 0.15 : (f[3] - f[0]) / 2, hz = post ? 0.15 : (f[5] - f[2]) / 2;
  box(post ? u.cx * SX : cx, post ? u.cz * SZ : cz, hx, hz, (post ? u.b[4] : f[4]) + 0.3, u.dy - 0.3 || -0.01);
}
const clears = [];
for (const r of UNITS) {
  const list = bl.filter((u) => u.row === r); if (!list.length) continue;
  const b = bb(list.flatMap((u) => u.prims)), side = (b[0] + b[3]) / 2 < 0 ? -1 : 1;
  let x0 = bx(r, b[0]), x1 = bx(r, b[3]); if (side < 0) x1 = -CLEAR_TO; else x0 = CLEAR_TO; // (the sidewalk in front too: its trees)
  const cs = [[x0, b[2] * SZ], [x1, b[2] * SZ], [x0, b[5] * SZ], [x1, b[5] * SZ]].map(([x, z]) => rot(x, z));
  const X0 = Math.min(...cs.map((c) => c[0])), X1 = Math.max(...cs.map((c) => c[0])), Z0 = Math.min(...cs.map((c) => c[1])), Z1 = Math.max(...cs.map((c) => c[1]));
  clears.push([r2(AX + (X0 + X1) / 2), r2(AZ + (Z0 + Z1) / 2), r2((X1 - X0) / 2), r2((Z1 - Z0) / 2)]);
}
const entry = { file: NAME, id: NAME, x: AX, z: AZ, h: r2(H), ground: true, load: 700, own: true, lod: LOD, clear: clears, solid: solids.map((s) => [r2(s[0] + AX), r2(s[1] + AZ), ...s.slice(2)]) };
console.log(`${bl.length + pl.length} collision boxes; clear boxes ${JSON.stringify(clears)}`);
// which of the map's buildings the clear boxes take out (data/tiles)
{
  const inBox = (x, z, L) => Math.abs(x - L[0]) < L[2] && Math.abs(z - L[1]) < L[3];
  const gone = [], seen = new Set();
  for (const L of clears) for (let tx = Math.floor((L[0] - L[2]) / 200); tx <= Math.floor((L[0] + L[2]) / 200); tx++) for (let tz = Math.floor((L[1] - L[3]) / 200); tz <= Math.floor((L[1] + L[3]) / 200); tz++) {
    let t; try { t = JSON.parse(readFileSync(`${ROOT}data/tiles/${tx}_${tz}.json`)); } catch { continue; }
    for (const b of t.b) { const pts = []; for (let i = 0; i < b[0].length; i += 2) pts.push([b[0][i] + tx * 200, b[0][i + 1] + tz * 200]); const k = JSON.stringify(pts[0]); if (seen.has(k)) continue; if (pts.some(([x, z]) => inBox(x, z, L))) { seen.add(k); gone.push(`${b[5] || b[7]?.a || (b[7]?.ms ? 'Microsoft outline' : 'OSM ' + b[7]?.id)} @ ${Math.round(pts[0][0])},${Math.round(pts[0][1])}`); } }
  }
  console.log(`  the map's buildings cleared (${gone.length}): ${gone.join('; ')}`);
}

// ---------------------------------------------------------------- satellite check picture
if (opt('sat')) {
  const curl = (url) => execFileSync('curl', ['-s', '-m', '40', '-A', 'tat-map-tool/1.0', url], { maxBuffer: 1 << 26 });
  const [lat, lon] = unproject(AX, AZ), Zm = 19, n = 2 ** Zm, R = 4;
  const tx = ((lon + 180) / 360) * n, ty = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const x0 = Math.floor(tx) - R, y0 = Math.floor(ty) - R, S = 256 * (2 * R + 1);
  const pix = (x, z) => { const [la, lo] = unproject(x, z); return `${((((lo + 180) / 360) * n - x0) * 256).toFixed(1)},${((((1 - Math.log(Math.tan((la * Math.PI) / 180) + 1 / Math.cos((la * Math.PI) / 180)) / Math.PI) / 2) * n - y0) * 256).toFixed(1)}`; };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}">`;
  for (let j = 0; j <= 2 * R; j++) for (let i = 0; i <= 2 * R; i++) svg += `<image x="${i * 256}" y="${j * 256}" width="256" height="256" xlink:href="data:image/jpeg;base64,${curl(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Zm}/${y0 + j}/${x0 + i}`).toString('base64')}"/>`;
  for (let tx2 = Math.floor((AX - 300) / 200); tx2 <= Math.floor((AX + 300) / 200); tx2++) for (let tz2 = Math.floor((AZ - 300) / 200); tz2 <= Math.floor((AZ + 300) / 200); tz2++) {
    let t; try { t = JSON.parse(readFileSync(`${ROOT}data/tiles/${tx2}_${tz2}.json`)); } catch { continue; }
    for (const b of t.b) { let d = ''; for (let i = 0; i < b[0].length; i += 2) d += pix(b[0][i] + tx2 * 200, b[0][i + 1] + tz2 * 200) + ' '; svg += `<polygon points="${d}" fill="none" stroke="#0ff" stroke-width="2"/>`; }
  }
  for (const s of entry.solid) { const [x, z, hx, hz] = s; svg += `<polygon points="${[[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => { const [p, q] = rot(a, b); return pix(x + p, z + q); }).join(' ')}" fill="#f00" fill-opacity="0.35" stroke="#f00" stroke-width="1.5"/>`; }
  for (const [x, z, hx, hz] of clears) svg += `<rect x="0" y="0" width="0" height="0"/><polygon points="${[[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => pix(x + a, z + b)).join(' ')}" fill="none" stroke="#ff0" stroke-width="2" stroke-dasharray="8,4"/>`;
  svg += `<text x="10" y="30" font-size="24" fill="#fff" stroke="#000">${NAME}: red = buildings and furniture (collision), yellow = clear boxes, cyan = map footprints</text></svg>`;
  mkdirSync(opt('sat'), { recursive: true }); writeFileSync(`${opt('sat')}/sat-${NAME}.svg`, svg); console.log(`satellite check: ${opt('sat')}/sat-${NAME}.svg`);
}

// ---------------------------------------------------------------- write
const res = build();
const f = flag('write') ? `${ROOT}assets/models/regions/${REGION}/${NAME}.glb` : `/tmp/${NAME}.glb`;
mkdirSync(f.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(f, res.glb);
execFileSync(process.execPath, [`${ROOT}tools/pack-glb.mjs`, f], { stdio: 'ignore' });
console.log(`${f}: ${MB(res.glb.length)} merged, ${MB(readFileSync(f).length)} packed (was ${MB(src.length)}); draws: ${res.draws.lod0} near, ${res.draws.lod1} far (from ${LOD} m); ${res.mats} materials, ${res.images} textures (${(pages || []).length} atlas pages at ${Math.round(scaleA * 100)}%)`);
const js = '    ' + JSON.stringify(entry).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=\S)/g, ', ') + ` // ${NAME} (tools/add-region-district.mjs)`;
if (flag('write')) {
  const rf = `${ROOT}src/regions/${REGION}.js`, lines = readFileSync(rf, 'utf8').split('\n'), at = lines.findIndex((l) => l.includes(`file: '${NAME}'`));
  const line = js.replace(/ \/\/ /, ', // ');
  if (at >= 0) lines[at] = line; else { const mk = lines.findIndex((l) => l.includes('add-region-model: new entries go above')); if (mk < 0) throw new Error('no "add-region-model: new entries go above" line in ' + rf); lines.splice(mk, 0, line); }
  writeFileSync(rf, lines.join('\n')); console.log(`written to ${rf}`);
} else console.log(js.slice(0, 400) + ' ...');
