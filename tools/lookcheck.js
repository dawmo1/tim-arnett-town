// The clean-model checks themselves (tools/look-check.cjs runs them in the game's page). check(group, { solids, room: false for a model that isn't a room })
// takes a built room (or any model) apart in its own coordinates and returns what's wrong with it:
//   flicker  two surfaces in the same plane, facing the same way, that look different, where you can see them
//   double   the same piece in the same place twice
//   floating a piece (or a few touching ones) that touches nothing
//   outside  a piece that goes on through the room's walls, floor or ceiling
//   inside   two solid things (collision boxes) standing in each other
// A piece = triangles that share corners. Something that's meant to be that way: mesh.userData.look = 'ok' (or the group's).
import * as THREE from 'three';
const v = new THREE.Vector3(), r3 = (x) => Math.round(x * 100) / 100, m4 = new THREE.Matrix4(), i4 = new THREE.Matrix4();

export function triangles(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), out = [];
  const walk = (o, hidden) => {
    if (hidden || !o.visible || o.userData.look === 'ok') return;
    const M = o.material;
    if (o.isMesh && !o.isSkinnedMesh && !o.isSprite && o.geometry?.attributes.position && M) {
      const g = o.geometry, P = g.attributes.position, C = g.attributes.color, L = g.attributes.sl, I = g.index, U = g.attributes.uv, n = I ? I.count : P.count, copies = o.isInstancedMesh ? Math.min(o.count, 400) : 1;
      for (let k = 0; k < copies; k++) {
        m4.multiplyMatrices(inv, o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, i4); m4.multiply(i4); }
        const W = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(m4).toArray(W, i * 3);
        const gs = Array.isArray(M) && g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
        for (const gr of gs) {
          const mt = Array.isArray(M) ? M[gr.materialIndex] : M; if (!mt || mt.visible === false || mt.opacity < 0.05) continue;
          for (let i = Math.max(gr.start, g.drawRange.start); i < Math.min(gr.start + gr.count, n, g.drawRange.start + g.drawRange.count); i += 3) {
            const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2, p = [a, b, c].map((q) => [W[q * 3], W[q * 3 + 1], W[q * 3 + 2]]);
            const e = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], f = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
            const N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...N); if (l < 1e-9) continue;
            const s = (mt.side === THREE.BackSide ? -1 : 1) * (m4.determinant() < 0 ? -1 : 1) / l, col = C ? [C.getX(a), C.getY(a), C.getZ(a)].map((x) => x.toFixed(2)).join() + (L ? '/' + L.getX(a) : '') : '';
            out.push({ p, n: N.map((x) => x * s), area: l / 2, look: mt.uuid + col + (o.isInstancedMesh && o.instanceColor ? k : ''), two: mt.side === THREE.DoubleSide, over: mt.polygonOffset || !mt.depthTest || (mt.transparent && mt.opacity < 0.35), name: `${o.name || o.parent?.name || o.type}·${mt.name || mt.color?.getHexString() || mt.type}`,
              lo: [0, 1, 2].map((q) => Math.min(p[0][q], p[1][q], p[2][q])), hi: [0, 1, 2].map((q) => Math.max(p[0][q], p[1][q], p[2][q])), mesh: o.id * 1000 + k });
          }
        }
      }
    }
    for (const c of o.children) walk(c, false);
  };
  walk(group, false); return out;
}
const clip = (S, C) => { // polygon S cut to the triangle C (2D)
  let o = S; const ar = (C[1][0] - C[0][0]) * (C[2][1] - C[0][1]) - (C[1][1] - C[0][1]) * (C[2][0] - C[0][0]), sg = ar < 0 ? -1 : 1;
  for (let i = 0; i < 3 && o.length; i++) {
    const A = C[i], B = C[(i + 1) % 3], q = o; o = []; const f = (p) => sg * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]));
    for (let j = 0; j < q.length; j++) { const P = q[j], Q = q[(j + 1) % q.length], a = f(P), b = f(Q); if (a >= 0) o.push(P); if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); o.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); } }
  }
  return o;
};
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(s / 2); };
function ray(T, o, d, far) { // the first hit within far, either side
  let best = Infinity, back = false; const lo = [0, 1, 2].map((i) => Math.min(o[i], o[i] + d[i] * far) - 1e-4), hi = [0, 1, 2].map((i) => Math.max(o[i], o[i] + d[i] * far) + 1e-4);
  for (const t of T) {
    if (t.lo[0] > hi[0] || t.hi[0] < lo[0] || t.lo[1] > hi[1] || t.hi[1] < lo[1] || t.lo[2] > hi[2] || t.hi[2] < lo[2]) continue;
    const k = t.n[0] * d[0] + t.n[1] * d[1] + t.n[2] * d[2]; if (Math.abs(k) < 1e-6) continue;
    const s = (t.n[0] * (t.p[0][0] - o[0]) + t.n[1] * (t.p[0][1] - o[1]) + t.n[2] * (t.p[0][2] - o[2])) / k; if (s <= 0 || s >= best || s > far) continue;
    const h = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]; let ok = 0;
    for (let i = 0; i < 3; i++) { const a = t.p[i], b = t.p[(i + 1) % 3], c = [(b[1] - a[1]) * (h[2] - a[2]) - (b[2] - a[2]) * (h[1] - a[1]), (b[2] - a[2]) * (h[0] - a[0]) - (b[0] - a[0]) * (h[2] - a[2]), (b[0] - a[0]) * (h[1] - a[1]) - (b[1] - a[1]) * (h[0] - a[0])]; const q = c[0] * t.n[0] + c[1] * t.n[1] + c[2] * t.n[2]; ok += q >= -1e-9 ? 1 : q <= 1e-9 ? -1 : 0; }
    if (Math.abs(ok) === 3) { best = s; back = k > 0 && !t.two; }
  }
  return back ? 0 : best; // (0: it came out through a solid's own back: the point is inside something)
}

export function check(group, o = {}) {
  const T = o.tris || triangles(group), out = [], put = (kind, at, what, big) => out.push({ kind, at: at.map(r3), what, big: r3(big) });
  // the room's own size: how far its floor reaches (big upward faces near the lowest one)
  const F = o.room === false ? null : { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y: 0 };
  if (F) {
    const fl = T.filter((t) => t.n[1] > 0.99 && t.area > 0.04); // (a floor may be cut into small tiles)
    F.y = Math.min(...fl.map((t) => t.p[0][1]));
    for (const t of fl) if (t.p[0][1] < F.y + 0.3) { F.x0 = Math.min(F.x0, t.lo[0]); F.x1 = Math.max(F.x1, t.hi[0]); F.z0 = Math.min(F.z0, t.lo[2]); F.z1 = Math.max(F.z1, t.hi[2]); }
  }
  // ---- flicker
  const EPS = o.eps || 0.0009, B = new Map(), seen = new Map();
  const add = (t, s) => { const n = t.n.map((x) => x * s), d = n[0] * t.p[0][0] + n[1] * t.p[0][1] + n[2] * t.p[0][2], k = n.map((x) => Math.round(x * 24)).join() + ':'; const e = { t, n, d }; for (const q of [Math.floor(d / 0.004)]) { const kk = k + q; let a = B.get(kk); if (!a) B.set(kk, (a = [])); a.push(e); } };
  for (const t of T) if (!t.over) { add(t, 1); if (t.two) add(t, -1); }
  for (const [k, a0] of B) {
    const i = k.lastIndexOf(':') + 1, nx = B.get(k.slice(0, i) + (+k.slice(i) + 1)), a = nx ? a0.concat(nx) : a0, own = a0.length;
    const ax = Math.abs(a[0].n[0]) > 0.7 ? 0 : Math.abs(a[0].n[1]) > 0.7 ? 1 : 2, u = ax === 0 ? 2 : 0, w = ax === 1 ? 2 : 1;
    const idx = a.map((_, q) => q).sort((p, q) => a[p].t.lo[u] - a[q].t.lo[u]);
    for (let x = 0; x < idx.length; x++) {
      const p = a[idx[x]];
      for (let y = x + 1; y < idx.length; y++) {
        const q = a[idx[y]]; if (q.t.lo[u] > p.t.hi[u] - 0.002) break;
        if (p.t.look === q.t.look || (idx[x] >= own && idx[y] >= own) || q.t.lo[w] > p.t.hi[w] - 0.002 || q.t.hi[w] < p.t.lo[w] + 0.002 || Math.abs(p.d - q.d) > EPS || p.n[0] * q.n[0] + p.n[1] * q.n[1] + p.n[2] * q.n[2] < 0.9995) continue;
        const poly = clip(p.t.p.map((c) => [c[u], c[w]]), q.t.p.map((c) => [c[u], c[w]])), A = poly.length > 2 ? area(poly) / Math.abs(p.n[ax]) : 0; if (A < 2e-5) continue;
        { let cu = 0, cw = 0; for (const c of poly) { cu += c[0] / poly.length; cw += c[1] / poly.length; } const at = (e) => (e.d - e.n[u] * cu - e.n[w] * cw) / e.n[ax]; if (Math.abs(at(p) - at(q)) > EPS) continue; } // (two planes a degree apart: only where they really meet)
        const id = [p.t.name, q.t.name].sort().join(' / ') + '|' + p.d.toFixed(2) + p.n.map((c) => c.toFixed(1)); let s = seen.get(id); if (!s) seen.set(id, (s = { A: 0, at: null, best: 0, n: p.n, d: p.d, ax, u, w, what: [p.t.name, q.t.name].join(' on ') }));
        s.A += A; if (A > s.best) { s.best = A; let cu = 0, cw = 0; for (const c of poly) { cu += c[0] / poly.length; cw += c[1] / poly.length; } const at = [0, 0, 0]; at[u] = cu; at[w] = cw; at[ax] = (p.d - p.n[u] * cu - p.n[w] * cw) / p.n[ax]; s.at = at; }
      }
    }
  }
  for (const s of seen.values()) {
    if (s.A < 0.0004 || (F && (s.at[0] < F.x0 + 0.005 || s.at[0] > F.x1 - 0.005 || s.at[2] < F.z0 + 0.005 || s.at[2] > F.z1 - 0.005))) continue; // (specks; inside a wall)
    const from = s.at.map((c, i) => c + s.n[i] * 0.004), hit = ray(T, from, s.n, 60);
    if (hit < 0.04 || (F && hit === Infinity)) continue; // (against or inside something, or outside the room: nobody sees it)
    put('flicker', s.at, s.what, s.A);
  }
  // ---- pieces
  const par = T.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, at = new Map();
  T.forEach((t, i) => { for (const p of t.p) { const k = t.mesh + ':' + p.map((c) => Math.round(c * 2000)).join(), j = at.get(k); if (j === undefined) at.set(k, i); else par[find(i)] = find(j); } });
  const pc = new Map(); T.forEach((t, i) => { const r = find(i); let c = pc.get(r); if (!c) pc.set(r, (c = { lo: [...t.lo], hi: [...t.hi], n: 0, t: [], name: t.name })); c.n++; c.t.push(t); for (let q = 0; q < 3; q++) { c.lo[q] = Math.min(c.lo[q], t.lo[q]); c.hi[q] = Math.max(c.hi[q], t.hi[q]); } });
  const C = [...pc.values()].sort((a, b) => a.lo[0] - b.lo[0]), size = (c) => Math.max(c.hi[0] - c.lo[0], c.hi[1] - c.lo[1], c.hi[2] - c.lo[2]), mid = (c) => c.lo.map((x, q) => (x + c.hi[q]) / 2);
  const dup = new Map(); for (const c of C) { const k = c.n + ':' + [...c.lo, ...c.hi].map((x) => Math.round(x * 500)).join(); if (dup.has(k)) { if (size(c) > 0.03 && c.n > 2) put('double', mid(c), c.name, size(c)); } else dup.set(k, c); }
  // touching: boxes within 3 cm (a gap nobody sees); a long or hollow piece (a wall, a rail, the shell) by its own triangles
  const G = 0.03, meet = (a, b) => a.lo[0] <= b.hi[0] + G && a.hi[0] >= b.lo[0] - G && a.lo[1] <= b.hi[1] + G && a.hi[1] >= b.lo[1] - G && a.lo[2] <= b.hi[2] + G && a.hi[2] >= b.lo[2] - G;
  const cp = C.map((_, i) => i), cf = (i) => { while (cp[i] !== i) i = cp[i] = cp[cp[i]]; return i; };
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    if (C[j].lo[0] > C[i].hi[0] + G) break; if (cf(i) === cf(j) || !meet(C[i], C[j])) continue;
    const [a, b] = size(C[i]) > size(C[j]) ? [C[i], C[j]] : [C[j], C[i]]; if (size(a) > 1 && a.t.length > 12 && !a.t.some((t) => meet(t, b))) continue;
    cp[cf(i)] = cf(j);
  }
  if (C.length) {
    const main = cf(C.reduce((m, c, i) => (size(c) > size(C[m]) ? i : m), 0)), cl = new Map();
    C.forEach((c, i) => { const r = cf(i); if (r === main) return; const e = cl.get(r); if (!e) cl.set(r, { lo: [...c.lo], hi: [...c.hi], name: c.name }); else for (let q = 0; q < 3; q++) { e.lo[q] = Math.min(e.lo[q], c.lo[q]); e.hi[q] = Math.max(e.hi[q], c.hi[q]); } });
    for (const c of cl.values()) if (size(c) > 0.03 && !(F && size(c) > Math.max(F.x1 - F.x0, F.z1 - F.z0) * 0.9)) put('floating', mid(c), c.name, size(c));
  }
  if (F) for (const c of C) {
    const over = Math.max(F.x0 - 0.65 - c.lo[0], c.hi[0] - F.x1 - 0.65, F.z0 - 0.65 - c.lo[2], c.hi[2] - F.z1 - 0.65, F.y - 0.65 - c.lo[1]);
    if (over > 0 && size(c) < Math.max(F.x1 - F.x0, F.z1 - F.z0) * 0.95) put('outside', mid(c), c.name, over);
  }
  const S = o.solids || []; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const a = S[i], b = S[j], x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), z = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), y = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
    if (x > 0.06 && z > 0.06 && y > 0.1) put('inside', [(Math.max(a[0], b[0]) + Math.min(a[2], b[2])) / 2, Math.max(a[4], b[4]), (Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2], 'two solid things in each other', Math.min(x, z));
  }
  return { tris: T.length, room: F, found: out.sort((a, b) => b.big - a.big) };
}
