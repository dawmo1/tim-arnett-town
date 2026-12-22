// Z-fighting fix for the GLB models: finds faces that lie in the same plane as another face of the same model (within
// a few millimetres, facing the same way, overlapping) and look different there (another material, or another vertex
// colour), which flicker as the camera moves: windows drawn flat on a wall, bands and trim on a facade, a lamp lens on
// its housing. The overlay (the face the other one covers more of: the detail sat on the surface) is lifted off the
// surface along its normal by LIFT, which is under what anyone can see and over the depth buffer's step at the
// distances the model is drawn at (near plane 0.3 m: about 2 mm at 100 m, 8 mm at 200 m). Nothing else changes: same
// nodes, attributes, colours and triangle order; only overlay vertices move, and only outwards.
// Pairs are only compared within one drawn copy: the same top-level object (a car, a hair style, a rig part) and the
// same level of detail (_hi / _lo / _lod0 / _lod1; _hm / _lm are the mirrored halves of _hi / _lo). Packed files (EXT_meshopt_compression) are unpacked, fixed and
// packed again with pack-glb.mjs.
//   node fix-zfight.mjs [--dry] [--lift m] file.glb ...      (default lift: 8 mm for buildings, 2 mm for the rest)
// Packed positions keep 1 mm precision however far out (pack-glb.mjs posBits), so the lifts survive packing.
// Vehicles (cars*, military, ebike, planes: the files the game looks at from a metre off) get a wider search: faces
// whose normals sit either side of a bucket edge or lean up to 6 degrees apart (a handle cap on a curved door, a lens on
// a rounded wing) are compared by how far apart they really are where they overlap, not by their plane offsets. Their
// low detail models (_lo, drawn 30-150 m off where the depth buffer's step is 1-5 mm) are lifted 6 mm instead of 2.
// Run it again after re-exporting a model from Blender (assets/src/*.py), before pack-glb.mjs for the packed ones.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readGlb, writeGlb, readAcc, local, mul, I4, NCOMP } from './glb-lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DRY = process.argv.includes('--dry');
const files = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && l[i - 1] !== '--lift');
const VEHICLES = /(^|\/)(cars\w*|cars\/\w+|military|ebike|planes)\.glb$/;
const MIN_AREA = 2e-5; // m^2 of overlap that counts (a few pixels up close)
const BEHIND = 0.002; // an overlay this far behind its surface or more is hidden there on purpose: left alone

const inv3 = (m) => { // inverse of a column-major 4x4's linear part, as a 3x3 (row-major rows)
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
};
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; };
function clip(subj, cp) {
  let out = subj;
  for (let i = 0; i < cp.length && out.length; i++) {
    const A = cp[i], B = cp[(i + 1) % cp.length], inp = out; out = [];
    const side = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]);
    for (let j = 0; j < inp.length; j++) {
      const P = inp[j], Q = inp[(j + 1) % inp.length], s1 = side(P), s2 = side(Q);
      if (s1 >= 0) out.push(P);
      if ((s1 >= 0) !== (s2 >= 0)) { const t = s1 / (s1 - s2); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    }
  }
  return out;
}

// The vehicles' search: every pair of faces in one copy whose boxes meet (a 10 cm grid), facing the same way within
// 6 degrees, that look different; their overlap (in the first one's plane) and, at each corner of it, how far the
// other face is along that normal. A pair within the lift (plus BEHIND) everywhere it overlaps is lifted apart.
function widePairs(T, liftOf) {
  const out = [], C = 0.1, cos4 = Math.cos((6 * Math.PI) / 180), byG = new Map();
  for (const t of T) { let a = byG.get(t.pr.g); if (!a) byG.set(t.pr.g, (a = [])); a.push(t); }
  const P = (t, k) => [t.WP[t.v[k] * 3], t.WP[t.v[k] * 3 + 1], t.WP[t.v[k] * 3 + 2]];
  for (const [g, list] of byG) {
    const LIFT = liftOf(g), grid = new Map();
    list.forEach((t, i) => {
      const p = [0, 1, 2].map((k) => P(t, k)); t.P3 = p;
      const lo = [0, 1, 2].map((c) => Math.floor(Math.min(p[0][c], p[1][c], p[2][c]) / C)), hi = [0, 1, 2].map((c) => Math.floor(Math.max(p[0][c], p[1][c], p[2][c]) / C));
      t.cells = [];
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x + ',' + y + ',' + z; t.cells.push(k); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(i); }
    });
    const seen = new Set();
    list.forEach((A, i) => {
      for (const k of A.cells) for (const j of grid.get(k)) {
        if (j <= i) continue;
        const B = list[j];
        if (A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2] < cos4) continue; // (first: it turns most of them away)
        const key = i * 1e7 + j; if (seen.has(key)) continue; seen.add(key);
        const differ = A.pr.mi !== B.pr.mi || (A.col && B.col && Math.abs(A.col[0] - B.col[0]) + Math.abs(A.col[1] - B.col[1]) + Math.abs(A.col[2] - B.col[2]) > 0.02);
        if (!differ) continue;
        // quick reject: B's corners all well off A's plane on one side
        const dB = B.P3.map((q) => A.n[0] * q[0] + A.n[1] * q[1] + A.n[2] * q[2] - A.d);
        if (Math.min(...dB) > LIFT + BEHIND + 0.02 || Math.max(...dB) < -(LIFT + BEHIND + 0.02)) continue;
        const [nx, ny, nz] = A.n; let u = Math.abs(nx) < 0.9 ? [0, nz, -ny] : [-nz, 0, nx]; const ul = Math.hypot(...u); u = u.map((x) => x / ul);
        const w = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
        const pp = (t) => { const r = t.P3.map((q) => [q[0] * u[0] + q[1] * u[1] + q[2] * u[2], q[0] * w[0] + q[1] * w[1] + q[2] * w[2]]); if (area2(r) < 0) r.reverse(); return r; };
        const ov = clip(pp(A), pp(B)); if (ov.length < 3) continue;
        const ar = Math.abs(area2(ov)); if (ar < MIN_AREA) continue;
        // at each overlap corner (on A's plane), B's height over A along A's normal
        const nb = B.n[0] * nx + B.n[1] * ny + B.n[2] * nz;
        const hs = ov.map(([a, b]) => { const X = [a * u[0] + b * w[0] + nx * A.d, a * u[1] + b * w[1] + ny * A.d, a * u[2] + b * w[2] + nz * A.d]; return -(B.n[0] * X[0] + B.n[1] * X[1] + B.n[2] * X[2] - B.d) / nb; });
        if (Math.max(...hs.map(Math.abs)) > LIFT + BEHIND) continue;
        const ca = ar / A.area, cb = ar / B.area;
        const top = Math.abs(ca - cb) > 0.05 ? (ca > cb ? A : B) : (A.area <= B.area ? A : B), base = top === A ? B : A;
        const s = top === B ? Math.min(...hs) : Math.min(...hs.map((h) => -h)); // the overlay's least height over its surface
        if (s < -BEHIND || s >= LIFT * 0.75) continue;
        out.push({ top, base, lift: LIFT - s, ar });
      }
    });
  }
  return out;
}

function fix(file, drop = false) {
  const { json, bin, packed } = readGlb(readFileSync(file)); // (a packed file comes back decoded)
  const LIFT = +arg('--lift') || (/landmarks|regions/.test(file) ? 0.008 : 0.002);
  const WIDE = VEHICLES.test(file), LIFT_LO = WIDE ? Math.max(LIFT, 0.006) : LIFT;
  const liftOf = (g) => (/#lo/.test(g) ? LIFT_LO : LIFT);
  // every drawn primitive with its world matrix and its copy (top-level object + level of detail)
  const inst = [];
  const walk = (ni, M, chain) => {
    const n = json.nodes[ni], W = mul(M, local(n)), ch = [...chain, n.name || ''];
    if (n.mesh !== undefined) inst.push({ mesh: n.mesh, W, chain: ch });
    for (const c of n.children || []) walk(c, W, ch);
  };
  for (const ni of json.scenes[json.scene || 0].nodes) walk(ni, I4, []);
  const mats = json.materials || [];
  const T = []; // triangles
  const prims = [];
  for (const it of inst) {
    const g = it.chain[0] + (it.chain[0] === 'rig' ? '/' + it.chain[1] : '') + '#' + (it.chain.map((c) => (c.match(/_(hi|lo|hm|lm|lod\d)$/) || [])[1]).find(Boolean) || '').replace('hm', 'hi').replace('lm', 'lo');
    json.meshes[it.mesh].primitives.forEach((p, pi) => {
      if ((p.mode !== undefined && p.mode !== 4) || p.attributes.POSITION === undefined) return;
      const pa = json.accessors[p.attributes.POSITION];
      if (pa.componentType !== 5126 || pa.sparse) return;
      const P = readAcc(json, bin, p.attributes.POSITION), n = pa.count;
      const ca = p.attributes.COLOR_0 ?? p.attributes.COLOR_1, C = ca !== undefined ? readAcc(json, bin, ca) : null, cn = ca !== undefined ? NCOMP[json.accessors[ca].type] : 0;
      const I = p.indices !== undefined ? readAcc(json, bin, p.indices) : Float32Array.from({ length: n }, (_, i) => i);
      const W = it.W, WP = new Float64Array(n * 3);
      for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; WP[k * 3] = W[0] * x + W[4] * y + W[8] * z + W[12]; WP[k * 3 + 1] = W[1] * x + W[5] * y + W[9] * z + W[13]; WP[k * 3 + 2] = W[2] * x + W[6] * y + W[10] * z + W[14]; }
      const mat = mats[p.material] || {}, pr = { acc: p.attributes.POSITION, W, inv: inv3(W), g, ds: !!mat.doubleSided, mi: p.material ?? -1, ix: p.indices };
      prims.push(pr);
      for (let t = 0; t + 2 < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2];
        const ax = WP[a * 3], ay = WP[a * 3 + 1], az = WP[a * 3 + 2];
        const e1x = WP[b * 3] - ax, e1y = WP[b * 3 + 1] - ay, e1z = WP[b * 3 + 2] - az, e2x = WP[c * 3] - ax, e2y = WP[c * 3 + 1] - ay, e2z = WP[c * 3 + 2] - az;
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const L = Math.hypot(nx, ny, nz);
        if (L < 1e-7) continue;
        nx /= L; ny /= L; nz /= L;
        const col = C ? [0, 1, 2].map((k) => (C[a * cn + k] + C[b * cn + k] + C[c * cn + k]) / 3) : null;
        T.push({ pr, t, v: [a, b, c], WP, n: [nx, ny, nz], d: nx * ax + ny * ay + nz * az, area: L / 2, col });
      }
    });
  }
  const pairs = WIDE ? widePairs(T, liftOf) : [];
  // same plane: normals in one 1/40 cell, offsets in 1 cm slabs (each pair looked at from the lower slab)
  const buckets = new Map();
  for (const t of T) {
    let [nx, ny, nz] = t.n, d = t.d, f = 1;
    if (nx < -1e-6 || (Math.abs(nx) <= 1e-6 && (ny < -1e-6 || (Math.abs(ny) <= 1e-6 && nz < 0)))) { nx = -nx; ny = -ny; nz = -nz; d = -d; f = -1; }
    t.cn = [nx, ny, nz]; t.cd = d; t.f = f;
    const k = Math.round(nx * 40) + ',' + Math.round(ny * 40) + ',' + Math.round(nz * 40) + ',' + Math.floor(d / 0.01);
    let a = buckets.get(k); if (!a) buckets.set(k, (a = [])); a.push(t);
  }
  if (!WIDE) for (const [k, arr] of buckets) {
    const ps = k.split(','), all = arr.concat(buckets.get(ps.slice(0, 3).join(',') + ',' + (+ps[3] + 1)) || []);
    if (all.length < 2) continue;
    const [nx, ny, nz] = arr[0].cn; let u = Math.abs(nx) < 0.9 ? [0, nz, -ny] : [-nz, 0, nx]; const ul = Math.hypot(...u); u = u.map((x) => x / ul);
    const w = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
    for (const t of all) {
      t.pp = t.v.map((vi) => { const x = t.WP[vi * 3], y = t.WP[vi * 3 + 1], z = t.WP[vi * 3 + 2]; return [x * u[0] + y * u[1] + z * u[2], x * w[0] + y * w[1] + z * w[2]]; });
      if (area2(t.pp) < 0) t.pp.reverse();
      t.lo = Math.min(t.pp[0][0], t.pp[1][0], t.pp[2][0]); t.hi = Math.max(t.pp[0][0], t.pp[1][0], t.pp[2][0]);
      t.lo2 = Math.min(t.pp[0][1], t.pp[1][1], t.pp[2][1]); t.hi2 = Math.max(t.pp[0][1], t.pp[1][1], t.pp[2][1]);
    }
    all.sort((a, b) => a.lo - b.lo); const own = new Set(arr);
    for (let i = 0; i < all.length; i++) {
      const A = all[i];
      for (let j = i + 1; j < all.length && all[j].lo < A.hi; j++) {
        const B = all[j];
        if (!own.has(A) && !own.has(B)) continue;
        if (A.pr.g !== B.pr.g || A.f !== B.f || Math.abs(A.cd - B.cd) > LIFT + BEHIND) continue;
        if (B.lo2 >= A.hi2 || A.lo2 >= B.hi2) continue;
        const differ = A.pr.mi !== B.pr.mi || (A.col && B.col && Math.abs(A.col[0] - B.col[0]) + Math.abs(A.col[1] - B.col[1]) + Math.abs(A.col[2] - B.col[2]) > 0.02);
        if (!differ) continue;
        const ov = clip(A.pp, B.pp); if (ov.length < 3) continue;
        const ar = Math.abs(area2(ov)); if (ar < MIN_AREA) continue;
        // the overlay: the one the other covers more of (then the smaller)
        const ca = ar / A.area, cb = ar / B.area;
        const top = Math.abs(ca - cb) > 0.05 ? (ca > cb ? A : B) : (A.area <= B.area ? A : B), base = top === A ? B : A;
        const s = (top.d - base.d); // how far the overlay is in front of the surface along its own normal (same facing)
        if (s < -BEHIND || s >= LIFT * 0.75) continue; // (already lifted: float rounding)
        pairs.push({ top, base, lift: LIFT - s, ar });
      }
    }
  }
  // vehicles, last pass: slivers whose corners the surface itself uses can't be lifted. One that lies behind its surface,
  // or is only a few square centimetres and mostly covered by it, is left out of the drawing altogether
  if (drop) {
    let n = 0; const cov = new Map();
    for (const p of pairs) { const c = cov.get(p.top) || { ar: 0, s: 1 }; c.ar += p.ar; c.s = Math.min(c.s, liftOf(p.top.pr.g) - p.lift); cov.set(p.top, c); }
    for (const [t, c] of cov) {
      if (t.pr.ix === undefined || !(c.ar > t.area * 0.5 && c.s < -0.0004 || c.ar > t.area * 0.5 && t.area < 4e-4 || t.area < 6e-5)) continue;
      const a = json.accessors[t.pr.ix], v = json.bufferViews[a.bufferView], sz = a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1, o = (v.byteOffset || 0) + (a.byteOffset || 0);
      const set = (k, x) => (sz === 4 ? bin.writeUInt32LE(x, o + k * 4) : sz === 2 ? bin.writeUInt16LE(x, o + k * 2) : bin.writeUInt8(x, o + k));
      set(t.t + 1, t.v[0]); set(t.t + 2, t.v[0]); n++;
    }
    if (!n) return { pairs: pairs.length };
    console.log(`${file.replace(root, '')}: ${n} hidden slivers left out`);
    writeFileSync(file, writeGlb(json, bin));
    if (packed) execFileSync(process.execPath, [root + 'tools/pack-glb.mjs', file], { stdio: 'inherit' });
    return { pairs: pairs.length };
  }
  // lift each overlay's corners (a corner the surface under it also uses stays put); per vertex the most each way
  const pinned = new Set(), key = (t, vi) => t.pr.acc + ':' + vi;
  for (const p of pairs) for (const vi of p.base.v) pinned.add(key(p.base, vi));
  const lifts = new Map(); let held = 0;
  for (const p of pairs) for (const vi of p.top.v) {
    const k = key(p.top, vi); if (pinned.has(k)) { held++; continue; }
    // world lift -> the primitive's own axes
    const [nx, ny, nz] = p.top.n, L = p.lift, M = p.top.pr.inv;
    const lv = [0, 1, 2].map((r) => (M[r][0] * nx + M[r][1] * ny + M[r][2] * nz) * L);
    const nk = p.top.cn.map((x) => Math.round(x * 40)).join(',') + p.top.f;
    let e = lifts.get(k); if (!e) lifts.set(k, (e = { acc: p.top.pr.acc, vi, dirs: new Map() }));
    const o = e.dirs.get(nk); if (!o || Math.hypot(...lv) > Math.hypot(...o)) e.dirs.set(nk, lv);
  }
  const area = pairs.reduce((s, p) => s + p.ar, 0);
  const rel = file.replace(root, '');
  if (!pairs.length) { console.log(`${rel}: clean`); return { pairs: 0 }; }
  console.log(`${rel}: ${pairs.length} overlapping face pairs (${area.toFixed(2)} m2), ${lifts.size} vertices lifted ${(LIFT * 1000).toFixed(0)} mm off the surface${held ? `, ${held} corners shared with the surface left` : ''}`);
  if (DRY) return { pairs: pairs.length };
  const touched = new Set();
  for (const e of lifts.values()) {
    const a = json.accessors[e.acc], v = json.bufferViews[a.bufferView], stride = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0) + e.vi * stride;
    let dx = 0, dy = 0, dz = 0; for (const lv of e.dirs.values()) { dx += lv[0]; dy += lv[1]; dz += lv[2]; }
    bin.writeFloatLE(bin.readFloatLE(o) + dx, o); bin.writeFloatLE(bin.readFloatLE(o + 4) + dy, o + 4); bin.writeFloatLE(bin.readFloatLE(o + 8) + dz, o + 8);
    touched.add(e.acc);
  }
  for (const ai of touched) { // keep the accessor bounds exact (three.js sizes the bounding box from them)
    const a = json.accessors[ai], P = readAcc(json, bin, ai), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) { const x = Math.fround(P[k * 3 + c]); if (x < mn[c]) mn[c] = x; if (x > mx[c]) mx[c] = x; }
    a.min = mn; a.max = mx;
  }
  writeFileSync(file, writeGlb(json, bin));
  if (packed) execFileSync(process.execPath, [root + 'tools/pack-glb.mjs', file], { stdio: 'inherit' });
  return { pairs: pairs.length };
}

// a lifted overlay can land on a third layer (a sign on a band on a wall): go again, up to six times
for (const f0 of files) {
  const f = f0.startsWith('/') ? f0 : process.cwd() + '/' + f0; let left = 0;
  for (let pass = 0; pass < 6; pass++) { left = fix(f).pairs; if (!left || DRY) break; }
  if (left && !DRY && VEHICLES.test(f)) for (let pass = 0; pass < 3 && fix(f, true).pairs; pass++);
}
