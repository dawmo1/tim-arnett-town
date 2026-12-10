// Car model QA scan: flicker (z-fighting) and parts passing through each other in every vehicle model.
//   node scan-cars.mjs [--json out.json] [--only key,key] [file.glb ...]   (default: cars, cars2, military, ebike)
// Per vehicle (high detail parts in the model's own space, the wheels built the way carmodel.js makeWheel builds them):
//  zf    faces of a different material (or colour) lying on one another: within 1 mm and 6 degrees of each other on
//        the high detail model, within 4 mm on the low one (drawn 30-150 m off, where the depth buffer steps are
//        a few mm). fix-zfight.mjs lifts the ones it finds; this looks wider (neighbouring normal buckets, near-parallel).
//  wheel body, bumpers, arches, mudflaps... inside a tyre: at rest, steered to full lock (0.5 rad, the front ones)
//        and pushed up to the bump stop (carmodel.js animateWheels: the arch room, 3 cm at most). Only the tread part
//        (over half the radius out): axles, forks and swing arms meet the hub on purpose.
//  door  the driver's door (the only one that opens: main.js, 1.15 rad round its pivot) through the rest of the car,
//        as length of crossing edges more than with the door shut (the seams where it meets the body are in both).
//  poke  interior (seats, dash, wheel) passing out through the shell: a ray from the nearest seat (chest height) to
//        each interior vertex that leaves through an outer face (body, cabin, doors, hood, boot, glass).
// The numbers are what the tool counts; the worst ones are worth a look in the game (tools/serve.py + c3.cjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGlb, readAcc, local, mul, I4, NCOMP } from './glb-lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only') ? new Set(arg('--only').split(',')) : null;
const files = process.argv.slice(2).filter((a, i, l) => a.endsWith('.glb') && l[i - 1] !== '--json');
if (!files.length) files.push(...['cars', 'cars2', 'cars3', 'cars4', 'military', 'ebike'].map((f) => root + 'assets/models/' + f + '.glb'));

// ---- the carmodel.js rules the scan has to copy ----
const WHEEL_R = 0.33;
const BIKE = new Set(['bike', 'scooter', 'dirtbike', 'cruiser', 'sportbike', 'ebike']);
const KART = new Set(['gokart']);
// as carmodel.js has them: the monster truck's wheels (x spread, tyre width scale) and visual steering caps
const MON_X = +(process.env.MON_X || 1.5), MON_W = +(process.env.MON_W || 2), STEER_MAX = JSON.parse(process.env.STEER_MAX || '{"bus":0.2,"monster":0.2}');
const BIG = new Set(['truck', 'bus', 'garbage', 'tow', 'ambulance', 'fire', 'schoolbus', 'stepvan', 'icecream', 'rv', 'semi',
  'stake', 'dump', 'mixer', 'bucket', 'rollback', 'shuttle', 'partybus']);
const FARM = new Set(['tractor', 'combine']);
const STOCK_TUCK = { sports: 0.08, supercar: 0.13 };
const SHELL = /^(body|cabin|door[LR]2?|hood|trunk|bumpF|bumpR|roof|bed|box|cargo|tank|hull|deck)$/;

// ---- reading ----
function loadFile(file) {
  const { json, bin } = readGlb(readFileSync(file));
  const mats = (json.materials || []).map((m) => m.name || '');
  const W = new Map(); // node -> world matrix
  const walk = (ni, M) => { const n = json.nodes[ni], X = mul(M, local(n)); W.set(ni, X); for (const c of n.children || []) walk(c, X); };
  for (const ni of json.scenes[json.scene || 0].nodes) walk(ni, I4);
  const inv = (m) => { // full 4x4 inverse (rigid + scale is all these files hold)
    const a = m, r = new Array(16), b = [
      a[5] * a[10] * a[15] - a[5] * a[11] * a[14] - a[9] * a[6] * a[15] + a[9] * a[7] * a[14] + a[13] * a[6] * a[11] - a[13] * a[7] * a[10],
      -a[1] * a[10] * a[15] + a[1] * a[11] * a[14] + a[9] * a[2] * a[15] - a[9] * a[3] * a[14] - a[13] * a[2] * a[11] + a[13] * a[3] * a[10],
      a[1] * a[6] * a[15] - a[1] * a[7] * a[14] - a[5] * a[2] * a[15] + a[5] * a[3] * a[14] + a[13] * a[2] * a[7] - a[13] * a[3] * a[6],
      -a[1] * a[6] * a[11] + a[1] * a[7] * a[10] + a[5] * a[2] * a[11] - a[5] * a[3] * a[10] - a[9] * a[2] * a[7] + a[9] * a[3] * a[6],
      -a[4] * a[10] * a[15] + a[4] * a[11] * a[14] + a[8] * a[6] * a[15] - a[8] * a[7] * a[14] - a[12] * a[6] * a[11] + a[12] * a[7] * a[10],
      a[0] * a[10] * a[15] - a[0] * a[11] * a[14] - a[8] * a[2] * a[15] + a[8] * a[3] * a[14] + a[12] * a[2] * a[11] - a[12] * a[3] * a[10],
      -a[0] * a[6] * a[15] + a[0] * a[7] * a[14] + a[4] * a[2] * a[15] - a[4] * a[3] * a[14] - a[12] * a[2] * a[7] + a[12] * a[3] * a[6],
      a[0] * a[6] * a[11] - a[0] * a[7] * a[10] - a[4] * a[2] * a[11] + a[4] * a[3] * a[10] + a[8] * a[2] * a[7] - a[8] * a[3] * a[6],
      a[4] * a[9] * a[15] - a[4] * a[11] * a[13] - a[8] * a[5] * a[15] + a[8] * a[7] * a[13] + a[12] * a[5] * a[11] - a[12] * a[7] * a[9],
      -a[0] * a[9] * a[15] + a[0] * a[11] * a[13] + a[8] * a[1] * a[15] - a[8] * a[3] * a[13] - a[12] * a[1] * a[11] + a[12] * a[3] * a[9],
      a[0] * a[5] * a[15] - a[0] * a[7] * a[13] - a[4] * a[1] * a[15] + a[4] * a[3] * a[13] + a[12] * a[1] * a[7] - a[12] * a[3] * a[5],
      -a[0] * a[5] * a[11] + a[0] * a[7] * a[9] + a[4] * a[1] * a[11] - a[4] * a[3] * a[9] - a[8] * a[1] * a[7] + a[8] * a[3] * a[5],
      -a[4] * a[9] * a[14] + a[4] * a[10] * a[13] + a[8] * a[5] * a[14] - a[8] * a[6] * a[13] - a[12] * a[5] * a[10] + a[12] * a[6] * a[9],
      a[0] * a[9] * a[14] - a[0] * a[10] * a[13] - a[8] * a[1] * a[14] + a[8] * a[2] * a[13] + a[12] * a[1] * a[10] - a[12] * a[2] * a[9],
      -a[0] * a[5] * a[14] + a[0] * a[6] * a[13] + a[4] * a[1] * a[14] - a[4] * a[2] * a[13] - a[12] * a[1] * a[6] + a[12] * a[2] * a[5],
      a[0] * a[5] * a[10] - a[0] * a[6] * a[9] - a[4] * a[1] * a[10] + a[4] * a[2] * a[9] + a[8] * a[1] * a[6] - a[8] * a[2] * a[5]];
    const det = a[0] * b[0] + a[1] * b[4] + a[2] * b[8] + a[3] * b[12];
    for (let i = 0; i < 16; i++) r[i] = b[i] / det; return r;
  };
  // triangles of every mesh under node ni (lod: 'hi' | 'lo'), in the space of node rel
  const tris = (ni, rel, lod) => {
    const R = inv(W.get(rel)), out = [], mt = [], col = [];
    const go = (k, skip) => {
      const n = json.nodes[k], nm = n.name || '';
      if (/_lo(_\d+)?$/.test(nm)) skip = lod === 'hi'; else if (/_hi(_\d+)?$/.test(nm)) skip = lod === 'lo';
      if (n.mesh !== undefined && !skip) {
        const M = mul(R, W.get(k));
        for (const p of json.meshes[n.mesh].primitives) {
          if ((p.mode ?? 4) !== 4) continue;
          const P = readAcc(json, bin, p.attributes.POSITION), I = p.indices !== undefined ? readAcc(json, bin, p.indices) : null;
          const ca = p.attributes.COLOR_0 ?? p.attributes.COLOR_1, C = ca !== undefined ? readAcc(json, bin, ca) : null, cn = ca !== undefined ? NCOMP[json.accessors[ca].type] : 0;
          const cnt = I ? I.length : P.length / 3, v = (i) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
          for (let t = 0; t + 2 < cnt; t += 3) {
            const ids = [0, 1, 2].map((k2) => (I ? I[t + k2] : t + k2));
            out.push(...ids.map(v)); mt.push(mats[p.material] ?? '');
            col.push(C ? [0, 1, 2].map((c) => (C[ids[0] * cn + c] + C[ids[1] * cn + c] + C[ids[2] * cn + c]) / 3) : null);
          }
        }
      }
      for (const c of n.children || []) go(c, skip);
    };
    go(ni, false);
    return { v: out, m: mt, c: col }; // v: 3 points a triangle
  };
  return { json, W, tris };
}

// ---- small vector bits ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const rotY = (p, piv, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - piv[0], z = p[2] - piv[2]; return [piv[0] + x * c + z * s, p[1], piv[2] - x * s + z * c]; }; // three.js rotation.y
function triList(T, part) { // [{a,b,c,n,d,area,mat,col,part}]
  const L = [];
  for (let i = 0; i < T.m.length; i++) {
    const a = T.v[i * 3], b = T.v[i * 3 + 1], c = T.v[i * 3 + 2], n = cross(sub(b, a), sub(c, a)), l = len(n);
    if (l < 1e-9) continue;
    const nn = [n[0] / l, n[1] / l, n[2] / l];
    L.push({ a, b, c, n: nn, d: dot(nn, a), area: l / 2, mat: T.m[i], col: T.c[i], part });
  }
  return L;
}
const box = (t) => [Math.min(t.a[0], t.b[0], t.c[0]), Math.min(t.a[1], t.b[1], t.c[1]), Math.min(t.a[2], t.b[2], t.c[2]), Math.max(t.a[0], t.b[0], t.c[0]), Math.max(t.a[1], t.b[1], t.c[1]), Math.max(t.a[2], t.b[2], t.c[2])];
class Grid {
  constructor(list, cell = 0.1) { this.c = cell; this.m = new Map(); this.list = list; list.forEach((t, i) => { const B = (t.bx = box(t)); this.each(B, (k) => { let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(i); }); }); }
  each(B, f) { const c = this.c; for (let x = Math.floor(B[0] / c); x <= Math.floor(B[3] / c); x++) for (let y = Math.floor(B[1] / c); y <= Math.floor(B[4] / c); y++) for (let z = Math.floor(B[2] / c); z <= Math.floor(B[5] / c); z++) f(((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512)); }
  query(B) { const s = new Set(); this.each(B, (k) => { const a = this.m.get(k); if (a) for (const i of a) s.add(i); }); return s; }
}
// runtime materials: these names end up as the same look in the game
const LOOK = { plate: 'decal' };
const look = (m) => LOOK[m] || m;

// ---- zf: near-coplanar faces of another look ----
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
function zfight(list, tol) {
  const G = new Grid(list, 0.08), seen = new Set(), hits = [], cosT = Math.cos((6 * Math.PI) / 180);
  for (let i = 0; i < list.length; i++) {
    const A = list[i];
    for (const j of G.query(A.bx)) {
      if (j <= i) continue;
      const B = list[j];
      const nd = dot(A.n, B.n); if (nd < cosT) continue; // same facing only (single-sided faces back to back never show together)
      const differ = look(A.mat) !== look(B.mat) || (A.col && B.col && Math.abs(A.col[0] - B.col[0]) + Math.abs(A.col[1] - B.col[1]) + Math.abs(A.col[2] - B.col[2]) > 0.02);
      if (!differ) continue;
      // B's corners against A's plane and A's against B's: all within tol
      const dB = [B.a, B.b, B.c].map((p) => dot(A.n, p) - A.d), dA = [A.a, A.b, A.c].map((p) => dot(B.n, p) - B.d);
      if (Math.max(...dB.map(Math.abs)) > tol && Math.max(...dA.map(Math.abs)) > tol) continue;
      if (Math.min(...dB) > tol || Math.max(...dB) < -tol) continue;
      const n = A.n; let u = Math.abs(n[0]) < 0.9 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]]; const ul = len(u); u = u.map((x) => x / ul); const w = cross(n, u);
      const pr = (t) => { const p = [t.a, t.b, t.c].map((q) => [dot(q, u), dot(q, w)]); if (area2(p) < 0) p.reverse(); return p; };
      const ov = clip(pr(A), pr(B)); if (ov.length < 3) continue;
      const ar = Math.abs(area2(ov)); if (ar < 2e-5) continue;
      const key = [A.part + ':' + A.mat, B.part + ':' + B.mat].sort().join(' / ');
      hits.push({ key, ar, gap: Math.abs(dB[0] + dB[1] + dB[2]) / 3, at: A.a.map((x) => +x.toFixed(2)), dbg: [A.mat, A.n.map((x) => x.toFixed(3)), [A.a, A.b, A.c].map((q) => q.map((x) => x.toFixed(4)).join(" ")).join(" / "), B.mat, B.n.map((x) => x.toFixed(3)), [B.a, B.b, B.c].map((q) => q.map((x) => x.toFixed(4)).join(" ")).join(" / ")] });
      seen.add(i);
    }
  }
  return hits;
}

// ---- edges of one set crossing triangles of another (length of the crossing lines) ----
function segTri(p, q, t) { // point where segment pq crosses triangle t, or null
  const e1 = sub(t.b, t.a), e2 = sub(t.c, t.a), dir = sub(q, p), h = cross(dir, e2), a = dot(e1, h);
  if (Math.abs(a) < 1e-12) return null;
  const f = 1 / a, s = sub(p, t.a), u = f * dot(s, h); if (u < 0 || u > 1) return null;
  const qq = cross(s, e1), v = f * dot(dir, qq); if (v < 0 || u + v > 1) return null;
  const tt = f * dot(e2, qq); if (tt <= 1e-6 || tt >= 1 - 1e-6) return null;
  return [p[0] + dir[0] * tt, p[1] + dir[1] * tt, p[2] + dir[2] * tt];
}
function crossLen(A, B, GB) { // total length of the lines where triangles of A pass through triangles of B
  let L = 0; const where = new Map();
  for (const t of A) {
    const cand = GB.query(box(t)); if (!cand.size) continue;
    for (const j of cand) {
      const s = GB.list[j], pts = [];
      for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { const x = segTri(p, q, s); if (x) pts.push(x); }
      for (const [p, q] of [[s.a, s.b], [s.b, s.c], [s.c, s.a]]) { const x = segTri(p, q, t); if (x) pts.push(x); }
      if (pts.length < 2) continue;
      let m = 0; for (let i = 0; i < pts.length; i++) for (let k = i + 1; k < pts.length; k++) m = Math.max(m, len(sub(pts[i], pts[k])));
      L += m; where.set(s.part + ':' + s.mat, (where.get(s.part + ':' + s.mat) || 0) + m);
    }
  }
  return { L, where };
}

// ---- points spread over triangles (about one per `step` metres) ----
function samples(t, step) {
  const n = Math.max(1, Math.ceil(Math.max(len(sub(t.b, t.a)), len(sub(t.c, t.a)), len(sub(t.c, t.b))) / step)), out = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; out.push([t.a[0] * w + t.b[0] * u + t.c[0] * v, t.a[1] * w + t.b[1] * u + t.c[1] * v, t.a[2] * w + t.b[2] * u + t.c[2] * v]); }
  return out;
}

// ---- one vehicle ----
function scanCar(F, ni, key, wheelT) {
  const n = F.json.nodes[ni], parts = {}, empties = {}, pivots = {};
  for (const c of n.children || []) {
    const cn = F.json.nodes[c], part = (cn.name || '').split('__')[1] || cn.name;
    const hasMesh = cn.mesh !== undefined || (cn.children || []).length;
    if (!hasMesh) { const M = F.W.get(c), R0 = F.W.get(ni); empties[part] = [M[12] - R0[12], M[13] - R0[13], M[14] - R0[14]]; continue; }
    parts[part] = { hi: triList(F.tris(c, ni, 'hi'), part), lo: triList(F.tris(c, ni, 'lo'), part) };
    const M = F.W.get(c), R0 = F.W.get(ni); pivots[part] = [M[12] - R0[12], M[13] - R0[13], M[14] - R0[14]];
  }
  if (key === 'monster') for (const p of Object.values(parts)) for (const L of [p.hi, p.lo]) for (const t of L) { for (const q of [t.a, t.b, t.c]) q[1] += 0.95; t.d = dot(t.n, t.a); }
  const hi = Object.values(parts).flatMap((p) => p.hi), lo = Object.values(parts).flatMap((p) => p.lo);
  const out = { key, tris: hi.length };
  // zf
  const zh = zfight(hi, 0.001), zl = zfight(lo, 0.004);
  const sum = (h) => { const by = new Map(); for (const x of h) by.set(x.key, (by.get(x.key) || 0) + x.ar); return [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, a]) => `${k} ${(a * 1e4).toFixed(0)}cm2`); };
  out.zfHi = { n: zh.length, cm2: Math.round(zh.reduce((s, x) => s + x.ar, 0) * 1e4), top: sum(zh) };
  if (process.argv.includes('--detail')) { for (const x of zh) console.log('   hi', x.key, (x.ar * 1e4).toFixed(1) + 'cm2', 'gap', (x.gap * 1000).toFixed(2) + 'mm', 'at', x.at.join(','), JSON.stringify(x.dbg)); for (const x of zl) console.log('   lo', x.key, (x.ar * 1e4).toFixed(1) + 'cm2', 'gap', (x.gap * 1000).toFixed(2) + 'mm', 'at', x.at.join(','), JSON.stringify(x.dbg)); }
  out.zfLo = { n: zl.length, cm2: Math.round(zl.reduce((s, x) => s + x.ar, 0) * 1e4), top: sum(zl) };
  // wheels
  if (wheelT) {
    const G = new Grid(hi, 0.1), wheels = [];
    for (const [nm, p] of Object.entries(empties)) {
      if (!nm.startsWith('w_')) continue;
      let r = Math.max(KART.has(key) ? 0.1 : 0.2, p[1]), c = p.slice();
      let sx = r / WHEEL_R, sw = BIKE.has(key) ? 0.4 : KART.has(key) ? sx * 2.2 : BIG.has(key) ? sx * 0.95 : FARM.has(key) ? sx * (p[1] > 0.7 ? 0.85 : 0.8) : sx;
      let R = wheelT.R * sx, hw = wheelT.hw * sw;
      if (key === 'monster') { sx *= 2.3; sw *= MON_W; R = wheelT.R * sx; hw = wheelT.hw * sw; c = [p[0] * MON_X, 0.95, p[2]]; r = R; }
      const tk = STOCK_TUCK[key]; if (tk) { R -= tk / 2; c[1] -= tk / 2; }
      wheels.push({ nm, c, R, hw, front: nm.includes('F') });
    }
    // the bump stop as animateWheels has it: min(3 cm, the arch room), the room as carmodel.js underside() works it out
    let room = Infinity;
    if (key === 'monster') room = Infinity; else {
      const top = (x, z, above) => { let best = Infinity; for (const t of hi) { if (t.mat === 'glass') continue; const B = t.bx || box(t); if (x < B[0] || x > B[3] || z < B[2] || z > B[5]) continue; const a = t.a, b = t.b, cc = t.c, d = (b[2] - cc[2]) * (a[0] - cc[0]) + (cc[0] - b[0]) * (a[2] - cc[2]); if (Math.abs(d) < 1e-9) continue; const u = ((b[2] - cc[2]) * (x - cc[0]) + (cc[0] - b[0]) * (z - cc[2])) / d, w = ((cc[2] - a[2]) * (x - cc[0]) + (a[0] - cc[0]) * (z - cc[2])) / d, k = 1 - u - w; if (u < -1e-6 || w < -1e-6 || k < -1e-6) continue; const hy = u * a[1] + w * b[1] + k * cc[1]; if (hy > above) best = Math.min(best, hy); } return best; };
      for (const w of wheels) { const rr = Math.max(0.2, w.c[1]), hwm = w.hw; for (const fx of [-0.6, -0.3, 0, 0.3, 0.6]) for (const fz of [-0.6, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6]) { const x = w.c[0] + fx * hwm, dz = fz * rr, tp = w.c[1] + Math.sqrt(rr * rr - dz * dz), h = top(x, w.c[2] + dz, w.c[1] + rr * 0.3); if (h < Infinity) room = Math.min(room, h - tp); } }
      room = Math.max(0, Math.min(0.05, room - 0.015));
    }
    const bump = Math.min(0.03, room);
    out.room = room === Infinity ? null : +room.toFixed(3);
    const res = []; let worst = 0;
    for (const w of wheels) {
      const sm = STEER_MAX[key] ?? 0.5, steers = w.front && !BIKE.has(key) ? [0, sm / 2, sm, -sm / 2, -sm] : [0]; // (bikes: carmodel.js keeps the front wheel straight, its fork is part of the frame)
      const ext = w.R + w.hw + 0.05, cand = G.query([w.c[0] - ext, w.c[1] - ext - 0.05, w.c[2] - ext, w.c[0] + ext, w.c[1] + ext + 0.05, w.c[2] + ext]);
      const by = new Map();
      for (const i of cand) {
        const t = hi[i];
        for (const s of samples(t, 0.012)) for (const st of steers) for (const dy of [0, bump]) {
          // into the wheel's frame: undo the steer about its pivot (the wheel centre), axle along x
          const q = rotY(s, w.c, -st), ax = q[0] - w.c[0], ry = q[1] - (w.c[1] + dy), rz = q[2] - w.c[2], rho = Math.hypot(ry, rz);
          if (rho >= w.R - 0.004 || Math.abs(ax) >= w.hw - 0.004) continue;
          if (rho < w.R * 0.5) continue; // the hub: axles, forks and swing arms meet it on purpose
          const pen = Math.min(w.R - rho, w.hw - Math.abs(ax)), k = t.part + ':' + t.mat + (st ? ' steer' : '') + (dy ? ' bump' : '');
          const o = by.get(k) || { pen: 0, n: 0 }; if (pen > o.pen) { o.pen = pen; o.at = s.map((x) => +x.toFixed(3)); o.loc = [+ax.toFixed(3), +ry.toFixed(3), +rz.toFixed(3)]; o.tri = [t.a, t.b, t.c].map((q) => q.map((x) => x.toFixed(3)).join(',')).join(' / '); } o.n++; by.set(k, o);
          worst = Math.max(worst, pen);
        }
      }
      for (const [k, o] of by) { res.push(`${w.nm} ${k} ${(o.pen * 100).toFixed(1)}cm x${o.n}`); if (process.argv.includes('--wdetail')) console.log('   W', w.nm, k, (o.pen * 100).toFixed(1), 'at', o.at.join(','), 'wheel-local', o.loc.join(','), 'R', w.R.toFixed(3), 'hw', w.hw.toFixed(3), 'c', w.c.map((x) => x.toFixed(2)).join(','), 'tri', o.tri); }
    }
    out.wheel = { worstCm: +(worst * 100).toFixed(1), hits: res.sort((a, b) => parseFloat(b.split(' ').at(-2)) - parseFloat(a.split(' ').at(-2))).slice(0, 8) };
  }
  // driver's door swing
  if (parts.doorL && parts.doorL.hi.length) {
    const rest = Object.entries(parts).filter(([k]) => k !== 'doorL').flatMap(([, p]) => p.hi), GR = new Grid(rest, 0.1), piv = pivots.doorL;
    const at = (a) => parts.doorL.hi.map((t) => { const r = { ...t, a: rotY(t.a, piv, a), b: rotY(t.b, piv, a), c: rotY(t.c, piv, a) }; return r; });
    const base = crossLen(at(0), rest, GR);
    let worst = { L: 0 }, wa = 0;
    for (const a of [-0.4, -0.8, -1.15]) { const c = crossLen(at(a), rest, GR); if (c.L > worst.L) { worst = c; wa = a; } }
    const extra = Math.max(0, worst.L - base.L);
    out.door = { extraM: +extra.toFixed(2), at: wa, top: [...worst.where].map(([k, l]) => [k, l - (base.where.get(k) || 0)]).filter((x) => x[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, l]) => `${k} ${(l * 100).toFixed(0)}cm`) };
  }
  // interior poking out of the shell
  const seats = Object.entries(empties).filter(([k]) => k.startsWith('seat_')).map(([, p]) => [p[0], p[1] + (key === 'monster' ? 0.95 : 0) + 0.3, p[2]]);
  const shell = Object.entries(parts).filter(([k]) => SHELL.test(k)).flatMap(([, p]) => p.hi);
  const inner = Object.entries(parts).filter(([k]) => /interior|seat|dash/.test(k)).flatMap(([, p]) => p.hi);
  if (seats.length && inner.length && shell.length) {
    const GS = new Grid(shell, 0.15), by = new Map(); let nOut = 0, nAll = 0;
    const verts = new Map(); for (const t of inner) for (const p of [t.a, t.b, t.c]) verts.set(p.map((x) => x.toFixed(3)).join(','), [p, t]);
    for (const [, [p, t]] of verts) {
      nAll++;
      let s0 = seats[0], dm = Infinity; for (const s of seats) { const d = len(sub(s, p)); if (d < dm) { dm = d; s0 = s; } }
      const B = [Math.min(s0[0], p[0]), Math.min(s0[1], p[1]), Math.min(s0[2], p[2]), Math.max(s0[0], p[0]), Math.max(s0[1], p[1]), Math.max(s0[2], p[2])];
      const dir = sub(p, s0), hits = [];
      for (const j of GS.query(B)) { const s = shell[j], x = segTri(s0, p, s); if (x) hits.push({ d: len(sub(x, s0)), out: dot(s.n, dir) > 0 || s.mat === 'glass', s }); }
      if (!hits.length) continue;
      hits.sort((a, b) => a.d - b.d);
      const last = hits[hits.length - 1];
      if (!last.out || len(dir) - last.d < 0.006) continue; // ends inside a wall (hidden) or just touching it
      nOut++; const k = t.mat + ' through ' + last.s.part + ':' + last.s.mat, o = by.get(k) || { n: 0, d: 0 }; o.n++; o.d = Math.max(o.d, len(dir) - last.d); by.set(k, o);
    }
    out.poke = { n: nOut, of: nAll, top: [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 4).map(([k, o]) => `${k} x${o.n} ${(o.d * 100).toFixed(1)}cm`) };
  }
  // parts through each other while shut (not counted with the door: a list for looking at)
  return out;
}

const report = [];
let wheelT = null;
for (const f0 of files) {
  const file = f0.startsWith('/') ? f0 : process.cwd() + '/' + f0;
  let F; try { F = loadFile(file); } catch (e) { console.log(`${f0}: ${e.code === 'ENOENT' ? 'not there' : e.message}`); continue; }
  for (const ni of F.json.scenes[F.json.scene || 0].nodes) {
    const nm = F.json.nodes[ni].name || '';
    if (nm === 'wheel') { // the shared wheel: the tyre's outer radius and half width in its own units
      const T = triList(F.tris(ni, ni, 'hi'), 'wheel').filter((t) => t.mat === 'tire');
      let R = 0, hw = 0; for (const t of T) for (const p of [t.a, t.b, t.c]) { R = Math.max(R, Math.hypot(p[1], p[2])); hw = Math.max(hw, Math.abs(p[0])); }
      wheelT = { R, hw };
    }
  }
  for (const ni of F.json.scenes[F.json.scene || 0].nodes) {
    const nm = F.json.nodes[ni].name || '', key = nm.replace(/^(car|mil)_/, '');
    if (!/^(car|mil)_/.test(nm) || (ONLY && !ONLY.has(key))) continue;
    const t0 = Date.now(), r = scanCar(F, ni, key, nm.startsWith('car_') ? wheelT : null);
    r.file = file.split('/').pop(); r.ms = Date.now() - t0; report.push(r);
    console.log(`${key.padEnd(12)} zfHi ${String(r.zfHi.n).padStart(4)} (${r.zfHi.cm2}cm2)  zfLo ${String(r.zfLo.n).padStart(4)} (${r.zfLo.cm2}cm2)  wheel ${r.wheel ? String(r.wheel.worstCm).padStart(4) + 'cm' : '   -  '}  door ${r.door ? r.door.extraM + 'm' : '-'}  poke ${r.poke ? r.poke.n + '/' + r.poke.of : '-'}`);
    for (const [k, v] of [['zfHi', r.zfHi.top], ['zfLo', r.zfLo.top], ['wheel', r.wheel?.hits], ['door', r.door?.top], ['poke', r.poke?.top]]) if (v && v.length) console.log(`    ${k}: ${v.join(' | ')}`);
  }
}
const tot = (f) => report.reduce((s, r) => s + (f(r) || 0), 0);
console.log(`\nTOTAL ${report.length} vehicles: zfHi ${tot((r) => r.zfHi.n)} pairs ${tot((r) => r.zfHi.cm2)} cm2 | zfLo ${tot((r) => r.zfLo.n)} pairs ${tot((r) => r.zfLo.cm2)} cm2 | wheels over 0.5 cm: ${report.filter((r) => r.wheel && r.wheel.worstCm > 0.5).length} | door extra ${tot((r) => r.door?.extraM).toFixed(2)} m | poke ${tot((r) => r.poke?.n)} verts`);
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(report, null, 1));
