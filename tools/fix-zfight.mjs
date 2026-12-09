// Z-fighting fix for the GLB models: finds faces that lie in the same plane as another face of the same model (within
// a few millimetres, facing the same way, overlapping) and look different there (another material, or another vertex
// colour), which flicker as the camera moves: windows drawn flat on a wall, bands and trim on a facade, a lamp lens on
// its housing. The overlay (the face the other one covers more of: the detail sat on the surface) is lifted off the
// surface along its normal by LIFT, which is under what anyone can see and over the depth buffer's step at the
// distances the model is drawn at (near plane 0.3 m: about 2 mm at 100 m, 8 mm at 200 m). Nothing else changes: same
// nodes, attributes, colours and triangle order; only overlay vertices move, and only outwards.
// Pairs are only compared within one drawn copy: the same top-level object (a car, a hair style, a rig part) and the
// same level of detail (_hi / _lo / _lod0 / _lod1). Packed files (EXT_meshopt_compression) are unpacked, fixed and
// packed again with pack-glb.mjs.
//   node fix-zfight.mjs [--dry] [--lift m] file.glb ...      (default lift: 8 mm for buildings, 2 mm for the rest)
// Packed positions keep 1 mm precision however far out (pack-glb.mjs posBits), so the lifts survive packing.
// Run it again after re-exporting a model from Blender (assets/src/*.py), before pack-glb.mjs for the packed ones.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readGlb, writeGlb, readAcc, local, mul, I4, NCOMP } from './glb-lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DRY = process.argv.includes('--dry');
const files = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && l[i - 1] !== '--lift');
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

function fix(file) {
  const { json, bin, packed } = readGlb(readFileSync(file)); // (a packed file comes back decoded)
  const LIFT = +arg('--lift') || (/landmarks|regions/.test(file) ? 0.008 : 0.002);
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
    const g = it.chain[0] + (it.chain[0] === 'rig' ? '/' + it.chain[1] : '') + '#' + (it.chain.map((c) => (c.match(/_(hi|lo|lod\d)$/) || [])[1]).find(Boolean) || '');
    json.meshes[it.mesh].primitives.forEach((p, pi) => {
      if ((p.mode !== undefined && p.mode !== 4) || p.attributes.POSITION === undefined) return;
      const pa = json.accessors[p.attributes.POSITION];
      if (pa.componentType !== 5126 || pa.sparse) return;
      const P = readAcc(json, bin, p.attributes.POSITION), n = pa.count;
      const ca = p.attributes.COLOR_0 ?? p.attributes.COLOR_1, C = ca !== undefined ? readAcc(json, bin, ca) : null, cn = ca !== undefined ? NCOMP[json.accessors[ca].type] : 0;
      const I = p.indices !== undefined ? readAcc(json, bin, p.indices) : Float32Array.from({ length: n }, (_, i) => i);
      const W = it.W, WP = new Float64Array(n * 3);
      for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; WP[k * 3] = W[0] * x + W[4] * y + W[8] * z + W[12]; WP[k * 3 + 1] = W[1] * x + W[5] * y + W[9] * z + W[13]; WP[k * 3 + 2] = W[2] * x + W[6] * y + W[10] * z + W[14]; }
      const mat = mats[p.material] || {}, pr = { acc: p.attributes.POSITION, W, inv: inv3(W), g, ds: !!mat.doubleSided, mi: p.material ?? -1 };
      prims.push(pr);
      for (let t = 0; t + 2 < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2];
        const ax = WP[a * 3], ay = WP[a * 3 + 1], az = WP[a * 3 + 2];
        const e1x = WP[b * 3] - ax, e1y = WP[b * 3 + 1] - ay, e1z = WP[b * 3 + 2] - az, e2x = WP[c * 3] - ax, e2y = WP[c * 3 + 1] - ay, e2z = WP[c * 3 + 2] - az;
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const L = Math.hypot(nx, ny, nz);
        if (L < 1e-7) continue;
        nx /= L; ny /= L; nz /= L;
        const col = C ? [0, 1, 2].map((k) => (C[a * cn + k] + C[b * cn + k] + C[c * cn + k]) / 3) : null;
        T.push({ pr, v: [a, b, c], WP, n: [nx, ny, nz], d: nx * ax + ny * ay + nz * az, area: L / 2, col });
      }
    });
  }
  // same plane: normals in one 1/40 cell, offsets in 1 cm slabs (each pair looked at from the lower slab)
  const buckets = new Map();
  for (const t of T) {
    let [nx, ny, nz] = t.n, d = t.d, f = 1;
    if (nx < -1e-6 || (Math.abs(nx) <= 1e-6 && (ny < -1e-6 || (Math.abs(ny) <= 1e-6 && nz < 0)))) { nx = -nx; ny = -ny; nz = -nz; d = -d; f = -1; }
    t.cn = [nx, ny, nz]; t.cd = d; t.f = f;
    const k = Math.round(nx * 40) + ',' + Math.round(ny * 40) + ',' + Math.round(nz * 40) + ',' + Math.floor(d / 0.01);
    let a = buckets.get(k); if (!a) buckets.set(k, (a = [])); a.push(t);
  }
  const pairs = [];
  for (const [k, arr] of buckets) {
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

// a lifted overlay can land on a third layer (a sign on a band on a wall): go again, up to three times
for (const f of files) for (let pass = 0; pass < 3; pass++) if (!fix(f.startsWith('/') ? f : process.cwd() + '/' + f).pairs || DRY) break;
