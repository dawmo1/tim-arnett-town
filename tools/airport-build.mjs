// Bakes the two airfields (Quad Cities International and Davenport Municipal) into data/airport.bin.gz: the concrete, the
// paint, every light and the signs, laid on the map's own terrain so it can be drawn from far off, before the map tiles
// under it are in. Layout from OpenStreetMap (tools/airport-osm.json, metres in the game's own coordinates).
//   node tools/airport-build.mjs          writes data/airport.bin.gz and marks the tiles' ground classes under the pavement
// Run it again after `npm run map` (which rewrites the tiles).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import earcut from './node_modules/earcut/src/earcut.js';
const cut0 = earcut.default || earcut;
const R = join(dirname(fileURLToPath(import.meta.url)), '..'), OSM = JSON.parse(readFileSync(join(R, 'tools/airport-osm.json')));
const TILE = 200;

// ---------- the map's ground ----------
const tiles = new Map();
const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
function heights(j) {
  if (typeof j.h === 'number') return new Int16Array(676).fill(j.h);
  if (!j.hd) { const u = b64(j.h); return new Int16Array(u.buffer, u.byteOffset, 676); }
  const u = b64(j.hd), out = new Int16Array(676), i16 = (p) => ((u[p] | (u[p + 1] << 8)) << 16) >> 16; let q = i16(0), p = 2; out[0] = q * 2;
  for (let k = 1; k < 676; k++) { const d = u[p++]; if (d === 128) { q = i16(p); p += 2; } else q += (d << 24) >> 24; out[k] = q * 2; }
  return out;
}
function classes(j) { if (!j.cr) return b64(j.c); const u = b64(j.cr), out = new Uint8Array(2500); for (let p = 0, k = 0; p < u.length; p += 2) { out.fill(u[p], k, k + u[p + 1]); k += u[p + 1]; } return out; }
const rle = (c) => { const o = []; for (let i = 0; i < c.length;) { let n = 1; while (i + n < c.length && c[i + n] === c[i] && n < 255) n++; o.push(c[i], n); i += n; } return Buffer.from(o).toString('base64'); };
const file = (tx, tz) => join(R, `data/tiles/${tx}_${tz}.json`);
function tile(tx, tz) {
  const k = tx + '_' + tz; if (tiles.has(k)) return tiles.get(k);
  let t = null; if (existsSync(file(tx, tz))) { const raw = readFileSync(file(tx, tz), 'utf8'), j = JSON.parse(raw); t = { j, h: heights(j), c: classes(j), tx, tz }; }
  tiles.set(k, t); return t;
}
const node = (i, j) => { const tx = Math.floor(i / 25), tz = Math.floor(j / 25), t = tile(tx, tz); return t ? t.h[(j - tz * 25) * 26 + i - tx * 25] / 100 : 0; }; // (i, j: 8 m grid)
function groundY(x, z) { // two flat triangles a cell, the same split as the pavement
  const i = Math.floor(x / 8), j = Math.floor(z / 8), ax = x / 8 - i, az = z / 8 - j, a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1);
  return ax + az <= 1 ? a + (b - a) * ax + (c - a) * az : d + (c - d) * (1 - ax) + (b - d) * (1 - az);
}

// ---------- convex pieces ----------
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const ccw = (p) => (area(p) < 0 ? p.slice().reverse() : p);
const bbox = (p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
// the part of p on the inner (left) side of the line a -> b, or the outer one
function half(p, a, b, inner) {
  const out = [], s = inner ? 1 : -1, f = (q) => s * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], fq = f(q), fr = f(r); if (fq >= 0) out.push(q); if ((fq > 0 && fr < 0) || (fq < 0 && fr > 0)) { const k = fq / (fq - fr); out.push([q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k]); } }
  return out;
}
const clip = (p, c) => { for (let i = 0; i < c.length && p.length > 2; i++) p = half(p, c[i], c[(i + 1) % c.length], true); return p; };
function minus(p, c) { const out = []; for (let i = 0; i < c.length && p.length > 2; i++) { const o = half(p, c[i], c[(i + 1) % c.length], false); if (o.length > 2 && Math.abs(area(o)) > 0.003) out.push(o); p = half(p, c[i], c[(i + 1) % c.length], true); } return out; }
class Index { // shapes by 64 m square
  constructor() { this.m = new Map(); }
  add(s) { const b = s.b = bbox(s.p); for (let i = Math.floor(b[0] / 64); i <= Math.floor(b[2] / 64); i++) for (let j = Math.floor(b[1] / 64); j <= Math.floor(b[3] / 64); j++) { const k = i + '_' + j; (this.m.get(k) || this.m.set(k, []).get(k)).push(s); } }
  at(x, z) { return this.m.get(Math.floor(x / 64) + '_' + Math.floor(z / 64)) || []; }
  hit(x, z, f = null) { return this.at(x, z).find((s) => (!f || f(s)) && inside(s.p, x, z)); }
}
const inside = (p, x, z) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; };

// a quad along a -> b, from l0 to l1 along and w0 to w1 across (right of the way is +), in the frame (o, u): u the heading
const quad = (o, u, l0, l1, w0, w1) => ccw([[l0, w0], [l1, w0], [l1, w1], [l0, w1]].map(([l, w]) => [o[0] + u[0] * l - u[1] * w, o[1] + u[1] * l + u[0] * w]));

// a strip along a polyline, joined on the mitre: strip(i, w0, w1) = the quad of its i-th leg from w0 to w1 across
const thin = (p, e = 0.35) => { if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; let k = -1, m = e; for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / L; if (d > m) { m = d; k = i; } } return k < 0 ? [a, b] : [...thin(p.slice(0, k + 1), e), ...thin(p.slice(k), e).slice(1)]; };
function legs(p) {
  const u = []; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); u.push([(p[i][0] - p[i - 1][0]) / l, (p[i][1] - p[i - 1][1]) / l, l]); }
  const mit = p.map((_, i) => { const a = u[Math.max(0, i - 1)], b = u[Math.min(u.length - 1, i)], x = -(a[1] + b[1]), z = a[0] + b[0], l = Math.hypot(x, z) || 1, c = Math.max(0.6, (x * -a[1] + z * a[0]) / l); return [x / l / c, z / l / c]; });
  return { u, strip: (i, w0, w1) => ccw([[i, w0], [i + 1, w0], [i + 1, w1], [i, w1]].map(([k, w]) => [p[k][0] + mit[k][0] * w, p[k][1] + mit[k][1] * w])) };
}
const GK = { asphalt: 0, concrete: 1 };
function build(name) {
  const F = OSM[name], big = name === 'mli', RW = big ? 46 : 30, TW = big ? 23 : 15;
  const pave = [], marks = [], lights = [], signs = [], holds = [];
  const P = new Index(); // the pavement, highest first
  const put = (p, o) => { const s = { p: ccw(p), ...o }; pave.push(s); P.add(s); return s; };
  // --- runways: joined up in order
  const runs = {}; for (const e of F) if (e.k === 'runway') (runs[e.r] ||= []).push(e.p);
  const line = (segs) => { let L = segs.shift().slice(); const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); while (segs.length) { let hit = false; for (let i = 0; i < segs.length; i++) { const s = segs[i], e = L[L.length - 1]; if (d(s[0], e) < 2) { L.push(...s.slice(1)); } else if (d(s[s.length - 1], e) < 2) L.push(...s.slice(0, -1).reverse()); else if (d(s[s.length - 1], L[0]) < 2) L = [...s.slice(0, -1), ...L]; else if (d(s[0], L[0]) < 2) L = [...s.slice(1).reverse(), ...L]; else continue; segs.splice(i, 1); hit = true; break; } if (!hit) break; } return L; };
  const RUN = Object.entries(runs).map(([ref, segs]) => { let L = line(segs); const [a] = ref.split('/').map(Number), h = Math.atan2(L[L.length - 1][0] - L[0][0], -(L[L.length - 1][1] - L[0][1])) * 180 / Math.PI, hd = (h + 360) % 360; if (Math.abs(((hd - a * 10 + 540) % 360) - 180) > 90) L = L.reverse(); const A = L[0], B = L[L.length - 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]); return { ref, A, B, len, u: [(B[0] - A[0]) / len, (B[1] - A[1]) / len] }; }).sort((a, b) => b.len - a.len);
  for (const r of RUN) put(quad(r.A, r.u, 0, r.len, -RW / 2, RW / 2), { kd: GK.concrete, run: r, hw: 23, ln: 6, c: 0.5, o: r.A, u: r.u });
  // --- taxiways
  const taxi = F.filter((e) => e.k === 'taxiway' || e.k === 'taxilane').map((e) => { const p = thin(e.p); return { ...e, p, g: legs(p) }; });
  const outl = [];
  if (big) { for (let tx = 20; tx <= 37; tx++) for (let tz = 37; tz <= 46; tz++) { const t = tile(tx, tz); for (const q of t?.j.a?.aa || []) { const f = Array.isArray(q[0]) ? q : [q]; const p = []; for (let i = 0; i < f[0].length; i += 2) p.push([f[0][i] + tx * TILE, f[0][i + 1] + tz * TILE]); outl.push(p); } } } else for (const e of F) if (e.k === 'apron') outl.push(e.p.slice(0, -1));
  const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }, onApron = (x, z) => outl.some((p) => inPoly(p, x, z));
  let sd = 0;
  for (const e of taxi) { sd++; let s = 0; for (let i = 1; i < e.p.length; i++) { const [ux, uz, l] = e.g.u[i - 1], q = e.g.strip(i - 1, -TW / 2, TW / 2); if (![...q, e.p[i], e.p[i - 1]].every(([x, z]) => onApron(x, z))) put(q, { kd: GK.concrete, taxi: e.r || 'x', hw: TW / 2, ln: 3, c: 0.62, o: e.p[i - 1], u: [ux, uz], s0: s, sd: (sd * 0.37) % 1, leg: [e.g, i - 1] }); s += l; } }
  // --- aprons: the tiles' own outlines at Moline (the main one is a relation), the ways at Davenport
  for (const p of outl) { const idx = cut0(p.flat()); for (let i = 0; i < idx.length; i += 3) put([p[idx[i]], p[idx[i + 1]], p[idx[i + 2]]], { kd: GK.concrete, apron: 1, hw: 30, ln: 8, c: 0.7, o: [0, 0], u: big ? [0.8, 0.6] : [1, 0], sd: 0.3 }); }
  // --- paved shoulders and the blast pads past the runway ends
  for (const r of RUN) { put(quad(r.A, r.u, -60, r.len + 60, -RW / 2, RW / 2), { kd: GK.asphalt, pad: 1, hw: 0, ln: 1, c: 0.36, sd: 0.8 }); put(quad(r.A, r.u, 0, r.len, -RW / 2 - 6, RW / 2 + 6), { kd: GK.asphalt, sh: 1, hw: 0, ln: 1, c: 0.4, sd: 0.8 }); }
  for (const s of pave.slice()) if (s.taxi) for (const [w0, w1] of [[-TW / 2 - 4, -TW / 2], [TW / 2, TW / 2 + 4]]) put(s.leg[0].strip(s.leg[1], w0, w1), { kd: GK.asphalt, sh: 1, hw: 0, ln: 1, c: 0.4, sd: 0.8 });

  // --- paint. marks are laid highest first; none lie over another
  const WHITE = [0.86, 0.86, 0.84], YEL = [0.8, 0.52, 0.04], BLK = [0.02, 0.02, 0.022], RED = [0.55, 0.04, 0.03];
  const m = (p, c, o = {}) => marks.push({ p: ccw(p), c, ...o });
  const DIG = { 0: [[0, 0, 1, 9], [5, 0, 6, 9], [1, 0, 5, 1], [1, 8, 5, 9]], 1: [[2.6, 0, 3.6, 9]], 2: [[0, 0, 6, 1], [0, 1, 1, 4.6], [1, 4, 6, 5], [5, 5, 6, 9], [0, 8, 5, 9]], 3: [[0, 0, 5, 1], [5, 0, 6, 9], [1.5, 4, 5, 5], [0, 8, 5, 9]], 5: [[0, 0, 5, 1], [5, 0, 6, 5], [0, 4, 5, 5], [0, 5, 1, 9], [1, 8, 6, 9]], 7: [[4.4, 0, 5.4, 8], [0, 8, 5.4, 9]], 9: [[5, 0, 6, 9], [0, 4, 5, 5], [0, 5, 1, 8], [0, 8, 5, 9]] };
  RUN.forEach((r, ri) => {
    const over = pave.filter((s) => s.run && RUN.indexOf(s.run) < ri), O = { not: over }, k = RW / 46;
    const [n0, n1] = r.ref.split('/');
    for (const [o, u, nm] of [[r.A, r.u, n0], [r.B, [-r.u[0], -r.u[1]], n1]]) {
      const Q = (l0, l1, w0, w1, c = WHITE) => m(quad(o, u, l0, l1, w0, w1), c, O);
      const nb = big ? 6 : 4; for (let i = 0; i < nb; i++) for (const s of [-1, 1]) { const w = (1.6 + i * 3.5) * s; Q(6, 51, Math.min(w, w + 1.75 * s), Math.max(w, w + 1.75 * s)); }
      const ds = String(+nm), gw = 1.05, W0 = ds.length === 1 ? 6 * gw : 14 * gw; [...ds].forEach((ch, i) => { for (const [x0, y0, x1, y1] of DIG[ch]) { const X = (x) => -W0 / 2 + i * 8 * gw + x * gw; Q(63 + y0 * 2, 63 + y1 * 2, X(x0), X(x1)); } });
      if (r.len > 1200) { // aiming point and touchdown zone bars every 150 m
        for (const s of [-1, 1]) { const b = (l, w, wd, ln) => Q(l, l + ln, Math.min(s * w, s * (w + wd)), Math.max(s * w, s * (w + wd))); b(310, 7 * k + 1, 7 * k, 45); for (const [l, n] of big ? [[158, 3], [460, 2], [610, 2], [760, 1], [910, 1]] : [[158, 3], [460, 2], [610, 1]]) for (let i = 0; i < n; i++) b(l, 8.5 * k + i * 3, 1.8, 22.5); }
      }
      // yellow chevrons on the blast pad
      for (let l = -10; l > -58; l -= 15) for (const s of [-1, 1]) { const w = RW / 2 - 2, pt = [[l, 0], [l - 1.6, 0], [l - 1.6 - w * 0.8, w * s], [l - w * 0.8, w * s]].map(([a, b]) => [o[0] + u[0] * a - u[1] * b, o[1] + u[1] * a + u[0] * b]); m(pt, YEL, { on: 'pad' }); }
    }
    const hb = 63 + 18 + 12; for (let l = hb; l < r.len - hb - 36; l += 61) m(quad(r.A, r.u, l, l + 36.6, -0.45, 0.45), WHITE, O);
    for (const s of [-1, 1]) m(quad(r.A, r.u, 0, r.len, s * (RW / 2 - 0.9) - 0.45, s * (RW / 2 - 0.9) + 0.45), WHITE, O);
  });
  // the taxiways' centre lines (none across a runway), and the hold-short bars
  const runQ = pave.filter((s) => s.run), nearRun = (x, z) => { let b = null, bd = 1e9; for (const r of RUN) { const l = Math.max(0, Math.min(r.len, (x - r.A[0]) * r.u[0] + (z - r.A[1]) * r.u[1])), px = r.A[0] + r.u[0] * l, pz = r.A[1] + r.u[1] * l, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; b = { r, x: px, z: pz, d }; } } return b; };
  const segs = []; for (const e of taxi) for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.3) segs.push({ a, b, l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], r: e.r, g: e.g, i: i - 1 }); }
  for (const h of F) if (h.k === 'holding_position') {
    const [x, z] = h.p[0]; let b = null, bd = 12; for (const s of segs) { const l = Math.max(0, Math.min(s.l, (x - s.a[0]) * s.u[0] + (z - s.a[1]) * s.u[1])), d = Math.hypot(s.a[0] + s.u[0] * l - x, s.a[1] + s.u[1] * l - z); if (d < bd) { bd = d; b = s; } }
    const nr = nearRun(x, z); if (!b || nr.d > 130 || nr.d < RW / 2 + 8) continue;
    let u = b.u; if ((nr.x - x) * u[0] + (nr.z - z) * u[1] < 0) u = [-u[0], -u[1]]; // (u points at the runway)
    const w = TW / 2 - 0.6; for (const [l, dash] of [[-1.6, 0], [-1.0, 0], [-0.4, 1], [0.2, 1]]) { if (!dash) m(quad([x, z], u, l, l + 0.32, -w, w), YEL, { cl: 1 }); else for (let q = -w; q < w; q += 1.8) m(quad([x, z], u, l, l + 0.32, q, Math.min(w, q + 0.95)), YEL, { cl: 1 }); }
    m(quad([x, z], u, -2.0, 0.9, -w - 0.1, w + 0.1), BLK, { cl: 1, last: 1 });
    holds.push({ x, z, u, run: nr.r.ref, taxi: b.r });
    const nm = nr.r.ref.split('/').map(Number).join('-'); for (const s of [-1, 1]) signs.push({ x: x - u[1] * (TW / 2 + 7) * s, z: z + u[0] * (TW / 2 + 7) * s, h: Math.atan2(-u[0], -u[1]), t: (b.r ? b.r + '|' : '') + nm });
    for (const s of [-1, 1]) for (const e of [-0.7, 0.7]) lights.push([x - u[1] * (TW / 2 + 1.5 + e) * s, z + u[0] * (TW / 2 + 1.5 + e) * s, 'guard', e > 0 ? 1 : 0]);
  }
  for (const s of segs) { m(s.g.strip(s.i, -0.22, 0.22), YEL, { not: runQ }); }
  // taxiway edge lines where the edge is an edge (dashes of a double yellow line beside open ground)
  const paved = (x, z, not) => P.at(x, z).some((s) => s !== not && !s.sh && !s.pad && inside(s.p, x, z));
  for (const s of segs) for (const d of [-1, 1]) { const n = Math.max(1, Math.round(s.l / 8)), open = (i) => { const l = (s.l * (i + 0.5)) / n, w = TW / 2 + 1.2; return i < n && !paved(s.a[0] + s.u[0] * l - s.u[1] * w * d, s.a[1] + s.u[1] * l + s.u[0] * w * d); }; for (let i = 0; i < n; i++) { if (!open(i)) continue; const i0 = i; while (open(i + 1)) i++; const l0 = (s.l * i0) / n, l1 = (s.l * (i + 1)) / n, f = (l, w) => [s.a[0] + s.u[0] * l - s.u[1] * w * d, s.a[1] + s.u[1] * l + s.u[0] * w * d]; void f; for (const w of [TW / 2 - 0.9]) m(quad(s.a, s.u, l0, l1, Math.min(w * d, (w + 0.4) * d), Math.max(w * d, (w + 0.4) * d)), YEL, { not: runQ }); } }

  // --- the stands: a yellow lead-in line, the stop bar, a red box round the wings' reach, the number
  const STANDS = big ? STAND : [];
  for (const s of STANDS) {
    const u = s.u = [Math.sin(s.h), Math.cos(s.h)], o = [s.x, s.z], r = s.r || 15;
    for (const [l0, l1, w0, w1] of [[-46, 0, -0.18, 0.18], [-0.4, 0, -2.4, 2.4], [-s.nw - 0.2, -s.nw + 0.2, -1.4, 1.4]]) m(quad(o, u, l0, l1, w0, w1), YEL, { not: runQ });
    for (const w of [-r, r]) m(quad(o, u, -s.len - 2, 1, w - 0.12, w + 0.12), RED); m(quad(o, u, 2.5, 2.8, -r, r), RED);
  }
  // --- lights: [x, z, kind, phase]
  const L = (x, z, k, a = 0) => lights.push([x, z, k, a]);
  RUN.forEach((r, ri) => {
    const at = (l, w) => [r.A[0] + r.u[0] * l - r.u[1] * w, r.A[1] + r.u[1] * l + r.u[0] * w], clear = (x, z) => !pave.some((s) => s.run && s.run !== r && inside(s.p, x, z));
    const n = Math.round(r.len / 60); for (let i = 1; i < n; i++) for (const s of [-1, 1]) { const l = (r.len * i) / n, [x, z] = at(l, s * (RW / 2 + 2)); if (clear(x, z)) L(x, z, Math.min(l, r.len - l) < 600 && r.len > 1500 ? 'caution' : 'edge', 0); }
    if (big && ri === 0) for (let l = 30; l < r.len; l += 30) { const [x, z] = at(l, 0.8); L(x, z, 'centre'); }
    for (const [e, d] of [[0, -1], [r.len, 1]]) for (let w = -RW / 2 + 2; w <= RW / 2 - 1.9; w += (RW - 4) / 9) { const [x, z] = at(e + d * 2.5, w); L(x, z, 'end', Math.atan2(r.u[0] * d, r.u[1] * d)); }
    // PAPI, left of each approach, 300 m in
    for (const [l, d] of [[300, 1], [r.len - 300, -1]]) if (r.len > 1200) for (let i = 0; i < 4; i++) { const [x, z] = at(l, -d * (RW / 2 + 13 + i * 8)); L(x, z, 'papi' + i, Math.atan2(-r.u[0] * d, -r.u[1] * d)); }
    // approach lights off both ends of the main runway: bars, a crossbar, the running flash
    if (ri === 0) for (const [e, d] of [[0, -1], [r.len, 1]]) for (let q = 1; q <= (big ? 13 : 7); q++) { const l = e + d * (q * 30 + 4); for (let w = -2; w <= 2; w++) { const [x, z] = at(l, w * 1.4); L(x, z, 'als'); } if (q === (big ? 10 : 5)) for (let w = 5; w <= 15; w += 2.5) for (const s of [-1, 1]) { const [x, z] = at(l, w * s); L(x, z, 'als'); } if (q > (big ? 6 : 3)) { const [x, z] = at(l, 0); L(x, z, 'rabbit', q); } }
  });
  for (const s of segs) for (const d of [-1, 1]) { const n = Math.max(1, Math.round(s.l / 45)); for (let i = 0; i < n; i++) { const l = (s.l * (i + 0.5)) / n, x = s.a[0] + s.u[0] * l - s.u[1] * (TW / 2 + 1.6) * d, z = s.a[1] + s.u[1] * l + s.u[0] * (TW / 2 + 1.6) * d; if (paved(x, z) || lights.some((q) => q[2] === 'taxi' && Math.hypot(q[0] - x, q[1] - z) < 14)) continue; L(x, z, 'taxi'); } }
  // location signs at the junctions of named taxiways
  for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (!s.r || s.l < 70) continue; const x = s.a[0] + s.u[0] * s.l / 2 - s.u[1] * (TW / 2 + 7), z = s.a[1] + s.u[1] * s.l / 2 + s.u[0] * (TW / 2 + 7); if (paved(x, z) || signs.some((q) => Math.hypot(q.x - x, q.z - z) < 60)) continue; signs.push({ x, z, h: Math.atan2(-s.u[0], -s.u[1]), t: '*' + s.r }); }

  // ---------- cut on the ground's 8 m triangles ----------
  const chunks = new Map(), CH = 800;
  const chunk = (x, z) => { const i = Math.floor(x / CH), j = Math.floor(z / CH), k = i + '_' + j; if (!chunks.has(k)) chunks.set(k, { ox: (i + 0.5) * CH, oz: (j + 0.5) * CH, pv: [], pi: [], pk: new Map(), mv: [], mi: [], mk: new Map() }); return chunks.get(k); };
  // (flat ground takes bigger triangles: up to 64 m where they stay within 5 cm of the map's)
  const flat = new Map(), isFlat = (i, j, n) => { const k = i + '_' + j + '_' + n; if (flat.has(k)) return flat.get(k); const a = node(i, j), b = node(i + n, j), c = node(i, j + n), d = node(i + n, j + n); let ok = true; for (let y = 0; y <= n && ok; y++) for (let x = 0; x <= n; x++) { const ax = x / n, az = y / n, h = ax + az <= 1 ? a + (b - a) * ax + (c - a) * az : d + (c - d) * (1 - ax) + (b - d) * (1 - az); if (Math.abs(h - node(i + x, j + y)) > 0.055) { ok = false; break; } } flat.set(k, ok); return ok; };
  const cells = (s, fn) => { const b = s.b || bbox(s.p), P0 = ccw(s.p); const go = (i, j, n) => { const x = i * 8, z = j * 8, S = n * 8; if (x > b[2] || z > b[3] || x + S < b[0] || z + S < b[1]) return; if (n > 1 && !isFlat(i, j, n)) { const h = n / 2; go(i, j, h); go(i + h, j, h); go(i, j + h, h); go(i + h, j + h, h); return; } for (const T of [[[x, z], [x + S, z], [x, z + S]], [[x + S, z], [x + S, z + S], [x, z + S]]]) { const q = clip(P0, ccw(T)); if (q.length > 2 && Math.abs(area(q)) > 0.0008) fn(q, x + S / 2, z + S / 2, (px, pz) => { const ax = (px - x) / S, az = (pz - z) / S, a = node(i, j), bb = node(i + n, j), c = node(i, j + n), d = node(i + n, j + n); return ax + az <= 1 ? a + (bb - a) * ax + (c - a) * az : d + (c - d) * (1 - ax) + (bb - d) * (1 - az); }); } }; for (let i = Math.floor(b[0] / 64); i <= Math.floor(b[2] / 64); i++) for (let j = Math.floor(b[1] / 64); j <= Math.floor(b[3] / 64); j++) go(i * 8, j * 8, 8); };
  let npt = 0, nmt = 0; const paveCells = new Set();
  pave.forEach((s, si) => { s.i = si; });
  for (const s of pave) cells(s, (q, cx, cz, gy) => {
    let ps = [q]; for (const o of P.at(cx, cz)) { if (o.i >= s.i) continue; const nx = []; for (const p of ps) { const b = bbox(p); if (b[0] >= o.b[2] || b[2] <= o.b[0] || b[1] >= o.b[3] || b[3] <= o.b[1]) nx.push(p); else nx.push(...minus(p, o.p)); } ps = nx; if (!ps.length) return; }
    const C = chunk(cx, cz);
    for (const p of ps) {
      if (Math.abs(area(p)) < 0.02) continue;
      const id = p.map(([x, z]) => {
        let u = 0, v = 0, c = s.c; if (s.hw) { const dx = x - s.o[0], dz = z - s.o[1]; v = dx * s.u[0] + dz * s.u[1] + (s.s0 || 0); u = -dx * s.u[1] + dz * s.u[0]; if (s.apron) { v = ((v % 2760) + 2760) % 2760; } }
        if (s.run) { const e = Math.min(v, s.run.len - v), a = Math.exp(-(((e - 420) / 230) ** 2)) * Math.exp(-((u / 7) ** 2)); c *= 1 - 0.42 * a - 0.12 * Math.exp(-((u / 9) ** 2)); }
        const X = Math.round((x - C.ox) * 80), Z = Math.round((z - C.oz) * 80), k = `${X},${Z},${s.kd},${s.hw},${s.sd || 0},${Math.round(u * 10)},${Math.round(v * 10)}`;
        if (!C.pk.has(k)) { C.pk.set(k, C.pv.length); C.pv.push([X, Math.round(gy(x, z) * 100), Z, Math.round(u * 10), Math.round((v - 1400) * 10), s.kd, Math.round(s.hw * 8), s.ln, Math.round((s.sd || 0.1) * 255), Math.round(c * 255)]); }
        return C.pk.get(k);
      });
      for (let i = 2; i < id.length; i++) if (id[0] !== id[i - 1] && id[i - 1] !== id[i] && id[0] !== id[i]) { C.pi.push(id[0], id[i], id[i - 1]); npt++; }
    }
  });
  marks.sort((a, b) => (a.last || 0) - (b.last || 0)); const MI = new Index(); marks.forEach((s, i) => { s.i = i; MI.add(s); });
  for (const s of marks) cells(s, (q, cx, cz, gy) => {
    let ps = [q]; const rm = [...(s.not || [])]; for (const o of MI.at(cx, cz)) if (o.i < s.i) rm.push(o);
    for (const o of rm) { const nx = []; for (const p of ps) { const b = bbox(p); if (b[0] >= o.b[2] || b[2] <= o.b[0] || b[1] >= o.b[3] || b[3] <= o.b[1]) nx.push(p); else nx.push(...minus(p, o.p)); } ps = nx; if (!ps.length) return; }
    const C = chunk(cx, cz);
    for (const p of ps) { const id = p.map(([x, z]) => { const X = Math.round((x - C.ox) * 80), Z = Math.round((z - C.oz) * 80), k = `${X},${Z},${s.c}`; if (!C.mk.has(k)) { C.mk.set(k, C.mv.length); C.mv.push([X, Math.round(gy(x, z) * 100), Z, ...s.c.map((v) => Math.round(Math.sqrt(v) * 255))]); } return C.mk.get(k); }); for (let i = 2; i < id.length; i++) if (id[0] !== id[i - 1] && id[i - 1] !== id[i] && id[0] !== id[i]) { C.mi.push(id[0], id[i], id[i - 1]); nmt++; } }
  });
  // the tiles' ground under it is road (no grass, no wild flowers)
  const touched = new Map();
  for (const s of pave) { const b = s.b; for (let i = Math.floor(b[0] / 4); i <= Math.floor(b[2] / 4); i++) for (let j = Math.floor(b[1] / 4); j <= Math.floor(b[3] / 4); j++) { if (!inside(s.p, i * 4 + 2, j * 4 + 2)) continue; const t = tile(Math.floor(i / 50), Math.floor(j / 50)); if (!t) continue; const k = (j - t.tz * 50) * 50 + i - t.tx * 50, c = t.c[k]; if (c === 11 || c === 10 || c === 9 || c === 1 || c === 5) continue; t.c[k] = 9; touched.set(t, 1); } }
  for (const t of touched.keys()) { delete t.j.c; t.j.cr = rle(t.c); writeFileSync(file(t.tx, t.tz), JSON.stringify(t.j)); }
  // a coarse ground grid of the field (16 m), for the aircraft while the map's own tiles aren't in
  const B = big ? [4000, 7360, 7520, 9440] : [-1760, -10560, 0, -8240], gw = (B[2] - B[0]) / 16 + 1, gh = (B[3] - B[1]) / 16 + 1, grid = new Int16Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) grid[j * gw + i] = Math.round(groundY(B[0] + i * 16, B[1] + j * 16) * 100);
  const KIND = ['edge', 'caution', 'centre', 'end', 'papi0', 'papi1', 'papi2', 'papi3', 'als', 'rabbit', 'taxi', 'guard'];
  console.log(name, 'pave tris', npt, 'mark tris', nmt, 'lights', lights.length, 'signs', signs.length, 'chunks', chunks.size, 'tiles touched', touched.size);
  return { name, chunks: [...chunks.values()], grid: { x: B[0], z: B[1], w: gw, h: gh, d: grid }, runs: RUN.map((r) => ({ ref: r.ref, a: r.A, b: r.B })), signs: signs.map((s) => ({ x: +s.x.toFixed(1), z: +s.z.toFixed(1), y: +groundY(s.x, s.z).toFixed(2), h: +s.h.toFixed(3), t: s.t })), lights: lights.map((l) => [+l[0].toFixed(1), +groundY(l[0], l[1]).toFixed(2), +l[1].toFixed(1), KIND.indexOf(l[2]), +(l[3] || 0).toFixed(2)]) };
}
import { STANDS as STAND } from '../src/airport/layout.js';

// ---------- write ----------
const bufs = []; let off = 0; const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), pad = (4 - (b.length % 4)) % 4, o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return [o, ta.length]; };
const out = ['mli', 'dvn'].map(build).map((f) => ({ ...f, grid: { ...f.grid, d: push(f.grid.d) }, chunks: f.chunks.map((c) => {
  const pp = new Int16Array(c.pv.length * 5), pg = new Uint8Array(c.pv.length * 5), mp = new Int16Array(c.mv.length * 3), mc = new Uint8Array(c.mv.length * 3);
  c.pv.forEach((v, i) => { pp.set(v.slice(0, 5), i * 5); pg.set(v.slice(5), i * 5); }); c.mv.forEach((v, i) => { mp.set(v.slice(0, 3), i * 3); mc.set(v.slice(3), i * 3); });
  return { x: c.ox, z: c.oz, pp: push(pp), pg: push(pg), pi: push(c.pv.length > 65535 ? new Uint32Array(c.pi) : new Uint16Array(c.pi)), mp: push(mp), mc: push(mc), mi: push(c.mv.length > 65535 ? new Uint32Array(c.mi) : new Uint16Array(c.mi)) };
}) }));
let js = Buffer.from(JSON.stringify(out)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
const head = Buffer.alloc(4); head.writeUInt32LE(js.length); const all = Buffer.concat([head, js, ...bufs]); writeFileSync(join(R, 'data/airport.bin.gz'), gzipSync(all, { level: 9 }));
console.log('data/airport.bin.gz, unpacked', (all.length / 1024).toFixed(0), 'KB');
