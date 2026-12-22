// Pieces of a small-town main street (used by state-street.mjs): windows with sashes, sills and hoods, cornices, shop fronts
// with display windows and recessed doors, awnings, bay windows, lamp posts, benches. Everything takes a Kit K and a wall
// frame F; K.far = the far level, where each piece draws a plain stand-in or nothing.
import { bayF, frame, lin, mul, rnd, tri } from './kit.mjs';
const C = (c) => (typeof c === 'string' ? lin(c) : c);
export const WHITE = '#e9e4d8', STONE = '#cbbfa4', IRON = '#1d211f', GREEN = '#1f4a38';

// ---------- windows ----------
const top = (kind, w) => (kind === 'round' ? w / 2 : kind === 'seg' ? w * 0.17 : 0);
function outline(u, h, w, ht, kind, n = 8) { // counter-clockwise from the bottom left; ht = to the crown
  const x0 = u - w / 2, x1 = u + w / 2, r = top(kind, w), O = [[x0, h], [x1, h]]; if (!r) return [...O, [x1, h + ht], [x0, h + ht]];
  const R = (w * w / 4 + r * r) / (2 * r), cy = h + ht - R, a0 = Math.asin(w / 2 / R); for (let i = 0; i <= n; i++) { const a = a0 - (2 * a0 * i) / n; O.push([u + Math.sin(a) * R, cy + Math.cos(a) * R]); } return O;
}
const grow = (O, u, h, k) => O.map(([a, b]) => { const dx = a - u, dy = b - h, l = Math.hypot(dx, dy) || 1; return [a + dx / l * k, b + dy / l * k]; });
// o: { u, h sill height, w, ht, top: flat|seg|round, rec, frame, sash: panes across / up per sash, sill, head, trim, blank (a shutter), v floor of its room }
export function win(K, F, holes, o) {
  const { u, h, w, ht, rec = 0.16, frame: fc = WHITE, trim = STONE, sill = 'stone', head = 'lintel', wall = '#7a3f30', surf = 'brick' } = o, kind = o.top || 'flat', s = o.s ?? Math.abs(Math.sin(u * 12.9 + h * 7.7 + F.A?.[1] * 3.1)) % 1, R = { s, w: 3.6, kind: 0, top: h + ht, u: u - 1.8, v: o.v ?? h - 0.85 };
  const x0 = u - w / 2, x1 = u + w / 2, r = top(kind, w);
  if (K.far) { if (o.blank) K.q(F, x0, x1, h, h + ht - r * 0.4, 0.05, o.blank); else K.pane(F, [[x0, h], [x1, h], [x1, h + ht - r * 0.4], [x0, h + ht - r * 0.4]], 0.05, R); if (head !== 'none' && head !== 'brick') K.q(F, x0 - 0.1, x1 + 0.1, h + ht - r * 0.4, h + ht + 0.2, 0.06, trim); return; }
  const O = outline(u, h, w, ht, kind); holes.push([...O].reverse());
  for (let i = 0; i < O.length; i++) { const a = O[i], b = O[(i + 1) % O.length]; K.face([F(a[0], a[1], 0), F(b[0], b[1], 0), F(b[0], b[1], -rec), F(a[0], a[1], -rec)], mul(C(wall), i === 0 ? 0.9 : a[1] > h + ht * 0.6 && b[1] > h + ht * 0.6 ? 0.45 : 0.68), surf); }
  const f = 0.055, D = -rec, d = D + 0.05, c = C(fc);
  if (o.blank) { K.pane(F, O, D, R); const n = 14; K.wall(F, O, [], d, o.blank); for (let i = 0; i < n; i++) { const y = h + 0.12 + (ht - r - 0.2) * i / n; for (const [a, b] of [[x0 + 0.06, u - 0.04], [u + 0.04, x1 - 0.06]]) K.face([F(a, y, d + 0.012), F(b, y, d + 0.012), F(b, y + (ht - r) / n * 0.8, d + 0.004), F(a, y + (ht - r) / n * 0.8, d + 0.004)], mul(C(o.blank), i % 2 ? 0.86 : 0.8)); } }
  else {
    K.pane(F, O, D, R); const hy = h + ht - r, B = (a, b, p, q, k = d) => K.box(F, a, b, p, q, D, k, c, 'paint', 'flrtb');
    B(x0, x0 + f, h, hy); B(x1 - f, x1, h, hy); B(x0 + f, x1 - f, h, h + f * 1.4); if (!r) B(x0 + f, x1 - f, hy - f, hy);
    else { const I = grow(O.slice(2), u, h + ht * 0.4, -f * 1.2); for (let i = 0; i + 1 < I.length; i++) K.face([F(...I[i], d), F(...O[i + 2], d), F(...O[i + 3], d), F(...I[i + 1], d)], c); }
    const my = h + (ht - r) * (r > 0.3 ? 0.55 : 0.5); if (!o.fixed) B(x0 + f, x1 - f, my - 0.03, my + 0.03, d - 0.01);
    const [nx, ny] = o.panes || [1, 1]; for (let i = 1; i < nx; i++) B(x0 + w * i / nx - 0.016, x0 + w * i / nx + 0.016, o.low ? h + f : my, h + ht - f - (r ? r * 0.25 : 0), D + 0.03); if (ny > 1) for (let i = 1; i < ny; i++) B(x0 + f, x1 - f, my + (hy - my) * i / ny - 0.014, my + (hy - my) * i / ny + 0.014, D + 0.028);
  }
  const t = C(trim);
  if (sill !== 'none') K.box(F, x0 - 0.1, x1 + 0.1, h - 0.13, h, -0.02, 0.09, t, sill === 'stone' ? 'concrete' : 'paint');
  if (head === 'lintel') K.box(F, x0 - 0.14, x1 + 0.14, h + ht, h + ht + 0.26, -0.02, 0.045, t, 'concrete');
  if (head === 'cap') { K.box(F, x0 - 0.06, x1 + 0.06, h + ht, h + ht + 0.24, -0.02, 0.06, t); K.box(F, x0 - 0.14, x1 + 0.14, h + ht + 0.24, h + ht + 0.34, -0.02, 0.15, t); }
  if (head === 'metal') { // a pressed-metal hood on brackets
    K.box(F, x0 - 0.05, x1 + 0.05, h + ht, h + ht + 0.3, -0.02, 0.07, t); K.box(F, x0 - 0.17, x1 + 0.17, h + ht + 0.3, h + ht + 0.41, -0.02, 0.24, t); K.box(F, x0 - 0.11, x1 + 0.11, h + ht + 0.41, h + ht + 0.47, -0.02, 0.17, t);
    for (const a of [x0 - 0.09, x1 - 0.05]) { K.box(F, a, a + 0.14, h + ht - 0.24, h + ht + 0.3, -0.02, 0.13, t); K.box(F, a + 0.02, a + 0.12, h + ht - 0.36, h + ht - 0.24, -0.02, 0.08, t); } }
  if (head === 'hood' || head === 'brick') { // an arched hood (stone or metal), or a course of brick on end
    const wd = head === 'hood' ? 0.17 : 0.24, pr = head === 'hood' ? 0.1 : 0.04, A = (r ? O.slice(2) : [[x1, h + ht], [x0, h + ht]]), Q = r ? grow(A, u, h + ht - (r > 0.3 ? r : ht), wd) : [[x1 + 0.1, h + ht + wd], [x0 - 0.1, h + ht + wd]];
    for (let i = 0; i + 1 < A.length; i++) { const a = A[i], b = A[i + 1], p = Q[i], q = Q[i + 1]; K.face([F(...a, pr), F(...p, pr), F(...q, pr), F(...b, pr)], head === 'brick' ? mul(t, i % 2 ? 0.92 : 1.05) : t, head === 'brick' ? 'brickDark' : 'concrete'); K.face([F(...p, 0), F(...q, 0), F(...q, pr), F(...p, pr)], mul(t, 1), 'paint'); K.face([F(...a, pr), F(...b, pr), F(...b, 0), F(...a, 0)], mul(t, 0.55)); }
    if (head === 'hood') { for (const a of [x0 - 0.17, x1]) K.box(F, a, a + 0.17, h + ht - r - 0.3, h + ht - r, -0.02, 0.13, t, 'concrete'); K.box(F, u - 0.1, u + 0.1, h + ht - 0.02, h + ht + 0.27, -0.02, 0.16, t, 'concrete'); } }
  if (o.awn) awning(K, F, x0 - 0.05, x1 + 0.05, h + ht + 0.05, h + ht * 0.45, 0.75, { cols: o.awn, stripe: 0.19, valance: 0.14 });
}
// n windows spread over u0..u1
export const spread = (u0, u1, n) => Array.from({ length: n }, (_, i) => u0 + (u1 - u0) * (i + 0.5) / n);

// ---------- tops of walls ----------
// a wall's top line from left to right; kinds: flat, step, gable, swirl (n rounded gables), shield
export function profile(kind, L, H, o = {}) {
  if (kind === 'step') { const a = L * 0.27, b = L * 0.38; return [[0, H], [a, H], [a, H + 0.4], [b, H + 0.4], [b, H + 0.85], [L - b, H + 0.85], [L - b, H + 0.4], [L - a, H + 0.4], [L - a, H], [L, H]]; }
  if (kind === 'gable') return [[0, H], [L * 0.02, H], [L * 0.42, H + (o.rise || 1.5)], [L * 0.58, H + (o.rise || 1.5)], [L * 0.98, H], [L, H]];
  if (kind === 'peak') return [[0, H], [L / 2, H + (o.rise || 2)], [L, H]];
  if (kind === 'swirl') { const n = o.n || 3, w = L / n, P = [[0, H]]; for (let i = 0; i < n; i++) { const c = w * (i + 0.5); P.push([c - w * 0.4, H]); for (let k = 0; k <= 10; k++) { const t = k / 10 * 2 - 1; P.push([c + t * w * 0.34, H + 0.12 + (o.rise || 0.75) * Math.cos(t * Math.PI / 2) ** 0.8]); } P.push([c + w * 0.4, H]); } P.push([L, H]); return P; }
  if (kind === 'shield') { const m = L / 2; return [[0, H + 0.5], [0.7, H + 0.5], [0.7, H], [m - 1.9, H], [m - 1.6, H + 0.45], [m - 0.9, H + 0.8], [m - 0.5, H + 0.95], [m - 0.42, H + 1.7], [m, H + 2], [m + 0.42, H + 1.7], [m + 0.5, H + 0.95], [m + 0.9, H + 0.8], [m + 1.6, H + 0.45], [m + 1.9, H], [L - 0.7, H], [L - 0.7, H + 0.5], [L, H + 0.5]]; }
  return [[0, H], [L, H]];
}
export function coping(K, F, T, col, th = 0.12, d0 = -0.32, d1 = 0.07, surf = 'concrete') { if (K.far) return; const c = C(col);
  for (let i = 0; i + 1 < T.length; i++) { const [a, h] = T[i], [b, k] = T[i + 1]; if (Math.hypot(b - a, k - h) < 0.01) continue; if (Math.abs(b - a) < 0.02) { K.q(F, Math.min(a, b) - 0.05, Math.max(a, b) + 0.05, Math.min(h, k), Math.max(h, k) + th * 0.5, d1, c, surf); K.face(k > h ? [F(a - 0.05, h, d0), F(a - 0.05, h, d1), F(a - 0.05, k, d1), F(a - 0.05, k, d0)] : [F(a + 0.05, k, d1), F(a + 0.05, k, d0), F(a + 0.05, h, d0), F(a + 0.05, h, d1)], c, surf); continue; }
    K.face([F(a, h - th * 0.4, d1), F(b, k - th * 0.4, d1), F(b, k + th * 0.6, d1), F(a, h + th * 0.6, d1)], c, surf); K.face([F(a, h + th * 0.6, d1), F(b, k + th * 0.6, d1), F(b, k + th * 0.6, d0), F(a, h + th * 0.6, d0)], c, surf); K.face([F(a, h - th * 0.4, 0), F(b, k - th * 0.4, 0), F(b, k - th * 0.4, d1), F(a, h - th * 0.4, d1)], mul(c, 0.55), surf); K.face([F(b, k - th * 0.4, d0), F(a, h - th * 0.4, d0), F(a, h + th * 0.6, d0), F(b, k + th * 0.6, d0)], c, surf); } }
// a cornice across the top of a wall (its top edge at H): kinds bracket (pressed metal), corbel (brick), dentil (stone or wood)
export function cornice(K, F, u0, u1, H, kind, col, o = {}) { const c = C(col), acc = o.accent ? C(o.accent) : c;
  if (kind === 'none') return;
  if (K.far) { const p = kind === 'bracket' ? 0.6 : 0.2; K.box(F, u0, u1, H - 0.35, H + 0.05, 0, p, c, 'paint', 'flrtb'); K.q(F, u0, u1, H - 0.95, H - 0.35, 0.05, mul(c, 0.8)); return; }
  if (kind === 'bracket') { const n = Math.max(2, Math.round((u1 - u0) / 1.05));
    K.box(F, u0, u1, H - 1.05, H - 0.4, -0.05, 0.08, mul(c, 0.92)); K.box(F, u0, u1, H - 1.13, H - 1.05, -0.05, 0.14, c); K.box(F, u0, u1, H - 0.4, H - 0.3, -0.05, 0.3, c); K.box(F, u0 - 0.02, u1 + 0.02, H - 0.3, H - 0.14, -0.05, 0.56, c); K.box(F, u0 - 0.04, u1 + 0.04, H - 0.14, H + 0.03, -0.3, 0.66, c); K.box(F, u0 - 0.04, u1 + 0.04, H + 0.03, H + 0.09, -0.3, 0.6, mul(c, 1.1));
    for (let i = 0; i <= n; i++) { const u = u0 + 0.12 + (u1 - u0 - 0.24) * i / n; K.box(F, u - 0.08, u + 0.08, H - 0.62, H - 0.3, 0.06, 0.48, c); K.box(F, u - 0.08, u + 0.08, H - 0.9, H - 0.62, 0.06, 0.27, c); K.box(F, u - 0.06, u + 0.06, H - 1.02, H - 0.9, 0.06, 0.17, c); if (i < n) { const a = u + 0.2, b = u + (u1 - u0 - 0.24) / n - 0.2, m = (a + b) / 2; K.face([F(m, H - 0.98, 0.095), F(b, H - 0.73, 0.095), F(m, H - 0.48, 0.095), F(a, H - 0.73, 0.095)], o.accent ? acc : mul(c, 1.35)); } }
    for (const a of o.ends === false ? [] : [u0 + 0.12, u1 - 0.12]) { K.box(F, a - 0.13, a + 0.13, H - 1.2, H + 0.22, 0.02, 0.72, c); K.box(F, a - 0.1, a + 0.1, H + 0.22, H + 0.42, 0.1, 0.5, acc); } return; }
  if (kind === 'corbel') { const sf = o.surf || 'brick', n = Math.round((u1 - u0) / 0.42); // brick stepped out course by course over a row of dentils
    K.box(F, u0, u1, H - 1.02, H - 0.88, -0.02, 0.06, c, sf); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * (i + 0.22) / n; K.box(F, a, a + (u1 - u0) / n * 0.52, H - 0.86, H - 0.52, -0.02, 0.09, c, sf, 'flrb'); } K.box(F, u0, u1, H - 0.52, H - 0.36, -0.02, 0.12, c, sf); K.box(F, u0, u1, H - 0.36, H - 0.2, -0.02, 0.17, c, sf); K.box(F, u0, u1, H - 0.2, H - 0.04, -0.02, 0.22, c, sf); return; }
  const n = Math.round((u1 - u0) / 0.34); K.box(F, u0, u1, H - 0.95, H - 0.5, -0.02, 0.05, c); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * (i + 0.25) / n; K.box(F, a, a + 0.16, H - 0.5, H - 0.32, 0.03, 0.18, c, 'paint', 'flrb'); } K.box(F, u0, u1, H - 0.34, H - 0.2, -0.02, 0.27, c); K.box(F, u0, u1, H - 0.2, H - 0.05, -0.02, 0.36, c);
}

// ---------- awnings and canopies ----------
// from h1 at the wall down to h0 at d; cols one or two colours in stripes; barrel = a round one
export function awning(K, F, u0, u1, h1, h0, d, { cols, stripe = 0.32, valance = 0.24, barrel = false, text, textCol = '#e9e4d8', font = 'sans', size = 0.2, on = 'valance', d0 = 0.03 } = {}) {
  const c = cols.map(C), n = c.length > 1 && !K.far ? Math.max(2, Math.round((u1 - u0) / stripe)) : 1, S = barrel && !K.far ? 6 : 1, P = (k) => { if (!barrel) return [h1 + (h0 - h1) * k / S, d0 + (d - d0) * k / S]; const a = k / S * Math.PI / 2; return [h0 + (h1 - h0) * Math.cos(a), d0 + (d - d0) * Math.sin(a)]; }, avg = c.length > 1 ? c[0].map((v, i) => (v + c[1][i]) / 2) : c[0];
  for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, cc = K.far ? avg : c[i % c.length];
    for (let k = 0; k < S; k++) { const [p, q] = P(k), [r, s] = P(k + 1); K.face([F(a, r, s), F(b, r, s), F(b, p, q), F(a, p, q)], cc); K.face([F(b, r - 0.01, s - 0.012), F(a, r - 0.01, s - 0.012), F(a, p - 0.01, q - 0.012), F(b, p - 0.01, q - 0.012)], mul(cc, 0.42)); }
    if (K.far) { K.q(F, a, b, h0 - valance, h0, d, cc); continue; }
    if (c.length > 1) { const m = (a + b) / 2; K.face([F(a, h0, d), F(a, h0 - valance * 0.7, d), F(m, h0 - valance, d), F(b, h0 - valance * 0.7, d), F(b, h0, d)], cc); K.face([F(b, h0, d - 0.012), F(b, h0 - valance * 0.7, d - 0.012), F(m, h0 - valance, d - 0.012), F(a, h0 - valance * 0.7, d - 0.012), F(a, h0, d - 0.012)], mul(cc, 0.42)); }
    else { K.q(F, a, b, h0 - valance, h0, d, mul(cc, 0.94)); K.face([F(b, h0 - valance, d - 0.012), F(a, h0 - valance, d - 0.012), F(a, h0, d - 0.012), F(b, h0, d - 0.012)], mul(cc, 0.42)); } }
  for (const [u, s] of [[u0, 1], [u1, -1]]) { const E = []; for (let k = 0; k <= S; k++) { const [p, q] = P(k); E.push(F(u, p, q)); } E.push(F(u, h0, d0)); const G = s > 0 ? E : [...E].reverse(); K.face(G.reverse(), mul(c[0], 0.8)); K.face([...G].reverse().map((q) => q), mul(c[0], 0.45)); }
  if (text && !K.far) { const L = u1 - u0; if (on === 'valance') K.text(F, text, (u0 + u1) / 2, h0 - valance * 0.78, d + 0.01, Math.min(size, valance * 0.62), textCol, { font, width: L * 0.9 });
    else if (h1 - h0 > 0.5) { const m = (h0 + h1) / 2 - size * 0.5, k = (d - d0) / (h1 - h0); K.text(F, text, (u0 + u1) / 2, m, 0, size, textCol, { font, width: L * 0.86, slope: (u, h) => F(u, h + 0.012, d0 + (h1 - h) * k + 0.014) }); } }
}
export function canopy(K, F, u0, u1, h, d, th, col, { rods = true, under = '#cfc6b0', lamps = true, trim } = {}) { K.box(F, u0, u1, h, h + th, 0, d, col, 'paint', 'flrt'); K.face([F(u0, h, 0), F(u1, h, 0), F(u1, h, d), F(u0, h, d)], mul(C(under), 0.6)); if (K.far) return;
  if (trim) { K.box(F, u0 - 0.03, u1 + 0.03, h + th - 0.07, h + th, 0, d + 0.04, trim); K.box(F, u0 - 0.03, u1 + 0.03, h, h + 0.06, d - 0.02, d + 0.04, trim); }
  if (rods) for (let u = u0 + 0.5; u < u1; u += Math.max(2.4, (u1 - u0 - 1) / Math.max(1, Math.round((u1 - u0 - 1) / 3.2)))) rod(K, F(u, h + th, d - 0.25), F(u, h + th + d * 0.75, 0.02), 0.022, IRON);
  if (lamps) for (let u = u0 + 1.1; u < u1 - 0.4; u += 2.2) K.neon([F(u - 0.13, h - 0.012, d * 0.5 - 0.13), F(u + 0.13, h - 0.012, d * 0.5 - 0.13), F(u + 0.13, h - 0.012, d * 0.5 + 0.13), F(u - 0.13, h - 0.012, d * 0.5 + 0.13)], '#ffe3b0'); }
export function rod(K, a, b, r, col, n = 4) { const v = b.map((q, i) => q - a[i]), l = Math.hypot(...v), w = v.map((q) => q / l), t = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]], xl = Math.hypot(...x), X = x.map((q) => q / xl), Y = [w[1] * X[2] - w[2] * X[1], w[2] * X[0] - w[0] * X[2], w[0] * X[1] - w[1] * X[0]], P = (c, k) => { const A = k / n * 2 * Math.PI; return c.map((q, i) => q + r * (X[i] * Math.cos(A) + Y[i] * Math.sin(A))); };
  for (let k = 0; k < n; k++) K.face([P(a, k), P(a, k + 1), P(b, k + 1), P(b, k)], col); }

// ---------- shop fronts ----------
// between u0 and u1, floor at h0, up to h1 (the top of its cornice). doors: [{ at: 0-1, w, rec }]; hole: { a, b, top } a walk-in's
// own door goes there (flat glass exactly that wide: landmarks.js cuts it out); sign { text, font, size, col, board, glow }; lamps
export function shopfront(K, F, u0, u1, h0, h1, o) {
  const { paint = '#2c3a33', pier = '#7a3f30', pierSurf = 'brick', base = '#2b2f2d', bulk, sign, kind = 0, rnd: seed = 0.3, doors = [{ at: 0.5 }], hole, pw = 0.32, lamps = 0, frame: fr } = o;
  const p = C(paint), fc = C(fr || paint), trT = h1 - 0.95, trB = trT - 0.55, s = ((Math.floor(seed * 5.99) * 6 + kind + 0.5) / 41), R = { s, w: Math.min(24, u1 - u0), kind: 1, top: 9, u: u0, v: h0 }, a0 = u0 + pw, a1 = u1 - pw;
  if (K.far) { K.pane(F, [[a0, h0 + 0.5], [a1, h0 + 0.5], [a1, trT], [a0, trT]], 0.05, R); K.q(F, u0, u1, trT, h1, 0.06, sign?.board || paint); K.q(F, a0, a1, h0 - 0.2, h0 + 0.5, 0.05, bulk || base); for (const [a, b] of [[u0, a0], [a1, u1]]) K.q(F, a, b, h0 - 0.2, trT, 0.04, pier, pierSurf); return; }
  for (const [a, b] of [[u0, a0], [a1, u1]]) { K.box(F, a, b, h0 - 3, trT, -0.16, 0.05, pier, pierSurf, 'flr'); K.box(F, a - 0.0, b + 0.0, h0 - 0.3, h0 + 0.3, 0, 0.085, STONE, 'concrete', 'flrt'); K.box(F, a, b, trT - 0.16, trT, 0, 0.1, p); }
  // the sign board with its own little cornice
  K.box(F, u0, u1, trT, h1 - 0.14, -0.16, 0.08, sign?.board || paint); K.box(F, u0 - 0.02, u1 + 0.02, h1 - 0.14, h1, -0.16, 0.2, p); K.box(F, u0 - 0.02, u1 + 0.02, h1 - 0.2, h1 - 0.14, 0, 0.14, mul(p, 0.85)); K.box(F, u0, u1, trT - 0.05, trT + 0.03, -0.1, 0.12, p);
  const G = -0.1, B = (a, b, c, d, k = G + 0.045, col = fc) => K.box(F, a, b, c, d, G, k, col, 'paint'), P = (a, b, c, d) => K.pane(F, [[a, c], [b, c], [b, d], [a, d]], G, R);
  // the transom: a row of small lights over everything
  K.box(F, a0, a1, trB - 0.09, trB, G - 0.02, 0.02, fc); P(a0, a1, trB, trT - 0.05); { const n = Math.max(2, Math.round((a1 - a0) / 0.62)); for (let i = 1; i < n; i++) B(a0 + (a1 - a0) * i / n - 0.018, a0 + (a1 - a0) * i / n + 0.018, trB, trT - 0.05, G + 0.03); }
  const H = trB - 0.09, cuts = []; // the gaps in the display windows: recessed doorways, and the walk-in's own door
  if (hole) cuts.push({ a: hole.a, b: hole.b, hole: true });
  else for (const D of doors) { const w = D.w || 1.02, rec = D.rec ?? 0.95, sp = rec > 0.4 ? D.splay ?? 0.42 : 0.06, m = a0 + (a1 - a0) * D.at; let a = m - w / 2 - sp, b = m + w / 2 + sp; if (a < a0 + 0.05) { b += a0 + 0.05 - a; a = a0 + 0.05; } if (b > a1 - 0.05) { a -= b - a1 + 0.05; b = a1 - 0.05; } cuts.push({ a, b, sp, w, rec }); }
  cuts.sort((x, y) => x.a - y.a); let x = a0; const bk = C(bulk || base);
  const display = (a, b) => { if (b - a < 0.12) { if (b > a) B(a, b, h0 - 0.4, H); return; } const hb = h0 + 0.52; K.box(F, a, b, h0 - 3, hb, G - 0.02, 0.0, bk, 'paint', 'flr'); K.box(F, a, b, hb, hb + 0.07, G - 0.02, 0.05, mul(fc, 1.05)); const np = Math.max(1, Math.round((b - a) / 0.95)); for (let i = 0; i < np; i++) { const c = a + (b - a) * i / np + 0.08, d = a + (b - a) * (i + 1) / np - 0.08; K.box(F, c, d, h0 + 0.1, hb - 0.09, 0, 0.022, mul(bk, 1.25)); }
    P(a, b, hb + 0.07, H); const n = Math.max(1, Math.round((b - a) / 1.75)); B(a, a + 0.055, hb + 0.07, H); B(b - 0.055, b, hb + 0.07, H); for (let i = 1; i < n; i++) B(a + (b - a) * i / n - 0.024, a + (b - a) * i / n + 0.024, hb + 0.07, H); };
  for (const c of cuts) { display(x, c.a); x = c.b;
    if (c.hole) { K.q(F, c.a, c.b, h0 - 3, h0 - 0.16, 0, base); K.pane(F, [[c.a, h0 - 0.14], [c.b, h0 - 0.14], [c.b, h0 + hole.top], [c.a, h0 + hole.top]], G, R); if (h0 + hole.top < H - 0.02) K.pane(F, [[c.a, h0 + hole.top], [c.b, h0 + hole.top], [c.b, H], [c.a, H]], G, R); continue; }
    const da = c.a + c.sp, db = c.b - c.sp, z = G - c.rec;
    if (c.rec > 0.4) { K.face([F(c.a, h0 + 0.015, 0.02), F(c.b, h0 + 0.015, 0.02), F(db, h0 + 0.015, z), F(da, h0 + 0.015, z)], '#8d8a80', 'concrete'); K.q(F, c.a, c.b, h0 - 3, h0 + 0.015, 0.02, '#8d8a80', 'concrete'); K.face([F(da, H, z), F(db, H, z), F(c.b, H, G), F(c.a, H, G)], '#6b665a');
      K.neon([F((da + db) / 2 - 0.12, H - 0.012, z / 2 - 0.12), F((da + db) / 2 + 0.12, H - 0.012, z / 2 - 0.12), F((da + db) / 2 + 0.12, H - 0.012, z / 2 + 0.1), F((da + db) / 2 - 0.12, H - 0.012, z / 2 + 0.1)], '#ffe3b0');
      for (const [S, Q] of [[bayF(F, c.a, G, da, z), 1], [bayF(F, db, z, c.b, G), 0]]) { const L = S.L; K.q(S, 0, L, h0 - 0.1, h0 + 0.59, 0, bk); K.pane(S, [[0, h0 + 0.59], [L, h0 + 0.59], [L, H], [0, H]], 0, { ...R, u: Q ? u0 - c.a : u0 - db }); K.box(S, 0, 0.05, h0, H, 0, 0.03, fc); K.box(S, L - 0.05, L, h0, H, 0, 0.03, fc); K.box(S, 0, L, h0 + 0.55, h0 + 0.62, 0, 0.04, fc); } }
    const DH = Math.min(H - 0.32, h0 + 2.2), dc = C(o.door || paint), Z = (a, b, p2, q2, k, col) => K.box(F, a, b, p2, q2, z, z + k, col, 'paint'); K.pane(F, [[da, h0], [db, h0], [db, H], [da, H]], z, R); if (c.rec <= 0.4) K.q(F, c.a, c.b, h0 - 3, h0, 0, '#8d8a80', 'concrete');
    Z(da, da + 0.07, h0, H, 0.07, fc); Z(db - 0.07, db, h0, H, 0.07, fc); Z(da, db, DH, DH + 0.09, 0.07, fc); Z(da, db, H - 0.07, H, 0.07, fc);
    const nd = c.w > 1.5 ? 2 : 1; for (let i = 0; i < nd; i++) { const a = da + 0.07 + (db - da - 0.14) * i / nd, b = da + 0.07 + (db - da - 0.14) * (i + 1) / nd; Z(a, a + 0.11, h0 + 0.02, DH, 0.05, dc); Z(b - 0.11, b, h0 + 0.02, DH, 0.05, dc); Z(a, b, h0 + 0.02, h0 + 0.36, 0.05, dc); Z(a, b, DH - 0.13, DH, 0.05, dc); Z(a, b, h0 + 0.98, h0 + 1.08, 0.045, dc); const hx = i || nd === 1 ? a + 0.055 : b - 0.055; K.box(F, hx - 0.018, hx + 0.018, h0 + 0.95, h0 + 1.25, z + 0.05, z + 0.11, '#c9a24a'); }
  }
  display(x, a1);
  if (sign) { const u = (u0 + u1) / 2, m = (trT + h1 - 0.14) / 2, sz = sign.size || 0.42; if (sign.text) K.text(F, sign.text, u + (sign.dx || 0), m - sz * 0.5, 0.095, sz, sign.col || '#e9dcb8', { font: sign.font || 'serif', glow: sign.glow, width: (u1 - u0) * 0.86 }); }
  for (let i = 0; i < lamps; i++) { const u = u0 + (u1 - u0) * (i + 0.5) / lamps; gooseneck(K, F, u, h1 + 0.12); }
}
export function gooseneck(K, F, u, h) { rod(K, F(u, h, 0.02), F(u, h + 0.22, 0.32), 0.016, IRON); rod(K, F(u, h + 0.22, 0.32), F(u, h + 0.1, 0.5), 0.016, IRON); cyl(K, F(u, 0, 0.52)[0], F(u, h - 0.06, 0)[1], F(u, 0, 0.52)[2], 0.13, 0.04, 0.17, 8, '#20352b'); const c = F(u, h - 0.05, 0.52); K.neon(Array.from({ length: 8 }, (_, k) => [c[0] + 0.11 * Math.cos(k * Math.PI / 4), c[1], c[2] + 0.11 * Math.sin(k * Math.PI / 4)]), '#ffdf9e'); }
export function cyl(K, x, y, z, r0, r1, h, n, col, surf, cap = true) { const P = (r, k, yy) => [x + r * Math.cos(k / n * 2 * Math.PI), yy, z + r * Math.sin(k / n * 2 * Math.PI)]; for (let k = 0; k < n; k++) K.face([P(r0, k + 1, y), P(r0, k, y), P(r1, k, y + h), P(r1, k + 1, y + h)], col, surf); if (cap && r1 > 0.01) K.face(Array.from({ length: n }, (_, k) => P(r1, n - k, y + h)), col, surf); }
export function hangSign(K, F, u, h, text, { col = '#2a1d14', ink = '#ecd9a5', w = 1.3, ht = 0.6, d = 0.35, font = 'script', glow = false, lamp = true } = {}) { if (K.far) return; const n = F.n, G = (s) => { const f = (a, b, c) => { const q = F(u + s * (c + 0.045), h + b, s > 0 ? d + w - a : d + a); return q; }; return f; }; // (a board standing out from the wall, letters on both sides)
  K.box(F, u - 0.045, u + 0.045, h, h + ht, d, d + w, col, 'paint', 'flrtbk'); rod(K, F(u, h + ht + 0.12, 0), F(u, h + ht + 0.12, d + w + 0.08), 0.022, IRON); rod(K, F(u, h + ht + 0.6, 0.02), F(u, h + ht + 0.12, d + w * 0.8), 0.014, IRON); for (const k of [0.15, 0.85]) rod(K, F(u, h + ht, d + w * k), F(u, h + ht + 0.12, d + w * k), 0.01, IRON);
  for (const s of [1, -1]) K.text(G(s), text, w / 2, ht * 0.32, 0.008, ht * 0.42, ink, { font, width: w * 0.84, glow }); }

// ---------- a bay window hung on the upper floor ----------
export function oriel(K, F, u, h0, h1, { w = 3.1, d = 1.05, col = '#50565c', gold = '#c9a043', roof = '#3d4247', cone = 1.9 } = {}) {
  const c = C(col), g = C(gold), a = u - w / 2, b = u + w / 2, k = w * 0.27, faces = [bayF(F, a, 0, a + k, d), bayF(F, a + k, d, b - k, d), bayF(F, b - k, d, b, 0)], base = [[a, 0], [a + k, d], [b - k, d], [b, 0]], ring = (e, h) => [[a - e, 0], [a + k - e * 0.45, d + e], [b - k + e * 0.45, d + e], [b + e, 0]].map(([x, y]) => F(x, h, y));
  const band = (h, t, e, cc) => { const P = ring(e, h), Q = ring(e, h + t); for (let i = 0; i < 3; i++) K.face([P[i], P[i + 1], Q[i + 1], Q[i]], cc); K.face(Q, cc); K.face([...P].reverse(), mul(cc, 0.55)); };
  { const P = ring(-0.25, h0 - 0.9).map((q, i) => (i === 0 || i === 3 ? q : q)), Q = ring(0, h0); const low = [[a + 0.7, 0], [a + k + 0.2, 0.3], [b - k - 0.2, 0.3], [b - 0.7, 0]].map(([x, y]) => F(x, h0 - 0.75, y)); for (let i = 0; i < 3; i++) K.face([low[i], low[i + 1], Q[i + 1], Q[i]], mul(c, 0.8)); }
  for (const G of faces) { const L = G.L, wd = Math.min(1.35, L - 0.62), y0 = h0 + 0.55, y1 = h1 - 1.45, m = L / 2; if (K.far) { K.q(G, 0, L, h0, h1, 0, c); K.pane(G, [[m - wd / 2, y0], [m + wd / 2, y0], [m + wd / 2, y1], [m - wd / 2, y1]], 0.04, { s: 0.31, w: 3.6, kind: 0, top: y1, u: 0, v: h0 }); continue; }
    const holes = []; win(K, G, holes, { u: m, h: y0, w: wd, ht: y1 - y0, rec: 0.08, frame: '#23272b', trim: gold, head: 'none', sill: 'none', wall: col, surf: 'paint', fixed: true, v: h0, s: 0.12 + (L * 7.7) % 0.6 }); K.wall(G, [[0, h0], [L, h0], [L, h1], [0, h1]], holes, 0, c);
    for (const x of [m - wd / 2 - 0.16, m + wd / 2 + 0.16]) { K.box(G, x - 0.07, x + 0.07, y0, y1, 0, 0.05, mul(c, 1.15)); for (let i = 0; i < 6; i++) { const y = y0 + 0.2 + (y1 - y0 - 0.4) * i / 5; K.face([G(x, y - 0.12, 0.058), G(x + 0.05, y, 0.058), G(x, y + 0.12, 0.058), G(x - 0.05, y, 0.058)], g); } }
    K.box(G, 0.1, L - 0.1, y1 + 0.08, y1 + 0.2, 0, 0.07, g); K.face([G(m, h0 + 0.12, 0.02), G(m + 0.2, h0 + 0.28, 0.02), G(m, h0 + 0.44, 0.02), G(m - 0.2, h0 + 0.28, 0.02)], g); const n = Math.max(2, Math.round(L / 0.42)); for (let i = 0; i < n; i++) { const x = L * (i + 0.5) / n; K.wall(G, [[x - 0.13, y1 + 0.42], [x + 0.13, y1 + 0.42], [x + 0.13, y1 + 0.72], [x + 0.07, y1 + 0.84], [x, y1 + 0.87], [x - 0.07, y1 + 0.84], [x - 0.13, y1 + 0.72]], [], 0.02, g); } for (let i = 0; i < n * 2; i++) { const x = L * (i + 0.5) / (n * 2); K.box(G, x - 0.05, x + 0.05, h1 - 0.42, h1 - 0.26, 0, 0.12, g); } }
  if (!K.far) band(h0 - 0.02, 0.14, 0.09, mul(c, 1.15)); band(h1 - 0.26, 0.14, 0.16, c); band(h1 - 0.12, 0.16, 0.26, mul(c, 0.9));
  const E = ring(0.26, h1 + 0.04), tip = F(u, h1 + cone, 0.05); for (let i = 0; i < 3; i++) K.face([E[i], E[i + 1], tip], roof, 'shingle'); if (!K.far) rod(K, tip, [tip[0], tip[1] + 0.55, tip[2]], 0.03, gold);
}

// ---------- street furniture (x, z = game metres from the anchor, y = the ground) ----------
const free = (x, z, y, a = 0) => { const c = Math.cos(a), s = Math.sin(a), F = (u, h, d) => [x + u * c + d * s, y + h, z - u * s + d * c]; return F; };
export function flowers(K, x, y, z, r, sd, green = 0.35) { // a leafy ball with blooms standing off it
  const q = rnd(sd), n = K.far ? 5 : 9, m = K.far ? 2 : 5, cols = ['#d9468f', '#e76bb0', '#c22f7d', '#f3b3d2', '#b03fae'].map(lin), g = lin('#2f5a2a'), J = []; for (let i = 0; i <= m; i++) { const a = i / m * Math.PI; J.push(Array.from({ length: n }, (_, k) => { const b = (k + (i % 2) * 0.5) / n * 2 * Math.PI, e = r * (0.74 + 0.3 * q()); return [x + e * Math.sin(a) * Math.cos(b), y + e * 0.85 * Math.cos(a), z + e * Math.sin(a) * Math.sin(b)]; })); }
  for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const A = J[i][k], B = J[i][(k + 1) % n], D = J[i + 1][k], E = J[i + 1][(k + 1) % n], cc = () => (K.far && q() > green ? mul(cols[Math.floor(q() * 5)], 0.75) : mul(g, 0.6 + q() * 0.9)); K.face([A, B, E], cc()); K.face([A, E, D], cc()); }
  if (K.far) return; const N = Math.round(64 * (1 - green) * r / 0.33);
  for (let i = 0; i < N; i++) { const t = (i + 0.5) / N, a = Math.acos(1 - 1.75 * t), b = i * 2.39996, c = mul(cols[Math.floor(q() * 5)], 0.8 + q() * 0.35), D = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], e = r * (0.94 + 0.16 * q()), s = 0.05 + 0.035 * q(), o = [x + D[0] * e, y + D[1] * e * 0.88, z + D[2] * e], U = [-Math.sin(b), 0, Math.cos(b)], V = [Math.cos(a) * Math.cos(b), -Math.sin(a), Math.cos(a) * Math.sin(b)], R = (k) => { const w = k / 5 * 6.283 + i; return o.map((v, j) => v + s * (U[j] * Math.cos(w) + V[j] * Math.sin(w)) - D[j] * 0.012); }, P = [4, 3, 2, 1, 0].map(R); K.face(P, c); K.face([...P].reverse().map((v) => v), mul(c, 0.7)); } }
export function lampPost(K, x, y, z, a, sd) { // the town's black posts: a globe on top, two flower baskets, a green banner
  if (K.far) { cyl(K, x, y - 0.3, z, 0.07, 0.05, 4.7, 4, IRON); const F = free(x, z, y, a); for (const s of [-1, 1]) flowers(K, ...F(s * 0.55, 3.0, 0), 0.34, sd + s); globe(K, x, y + 4.75, z, 6, 3); return; }
  cyl(K, x, y - 0.4, z, 0.23, 0.2, 0.62, 10, IRON); cyl(K, x, y + 0.22, z, 0.17, 0.13, 0.4, 10, IRON); cyl(K, x, y + 0.62, z, 0.085, 0.06, 3.5, 10, IRON, 'paint', false); for (const h of [0.75, 2.3, 3.95]) cyl(K, x, y + h, z, 0.11, 0.11, 0.07, 10, IRON); cyl(K, x, y + 4.1, z, 0.06, 0.16, 0.22, 10, IRON); globe(K, x, y + 4.62, z, 10, 6); cyl(K, x, y + 4.93, z, 0.12, 0.02, 0.18, 8, IRON);
  const F = free(x, z, y, a); rod(K, F(-0.62, 3.62, 0), F(0.62, 3.62, 0), 0.02, IRON); for (const s of [-1, 1]) { rod(K, F(s * 0.05, 3.2, 0), F(s * 0.4, 3.62, 0), 0.014, IRON); rod(K, F(s * 0.55, 3.62, 0), F(s * 0.55, 3.2, 0), 0.008, IRON); flowers(K, ...F(s * 0.55, 3.0, 0), 0.33, sd + s * 3); }
  // the green pennant with a white edge
  const B = (u, h, d) => F(d, h, 0.1 + u); rod(K, F(0, 2.72, 0.06), F(0, 2.72, 0.72), 0.014, IRON); for (const s of [1, -1]) { const D = s * 0.008, Q = [[0.03, 1.7], [0.42, 1.92], [0.6, 2.7], [0.03, 2.7]], W = [[0.03, 1.66], [0.45, 1.89], [0.64, 2.71], [0.03, 2.71]], w = (r) => (s > 0 ? r : [...r].reverse()); K.face(w(W.map(([u, h]) => B(u, h, D))).reverse(), '#e9e4d8'); K.face(w(Q.map(([u, h]) => B(u, h, D * 1.8))).reverse(), GREEN); }
}
function globe(K, x, y, z, n, m) { const r = 0.26, P = (i, k) => { const a = i / m * Math.PI, b = k / n * 2 * Math.PI; return [x + r * Math.sin(a) * Math.cos(b), y + r * 1.15 * Math.cos(a), z + r * Math.sin(a) * Math.sin(b)]; }; for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) K.neon(i === 0 ? [P(0, 0), P(1, k + 1), P(1, k)] : i === m - 1 ? [P(i, k), P(i, k + 1), P(m, 0)] : [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)], '#fff0cf'); }
export function bench(K, x, y, z, a) { if (K.far) return; const F = free(x, z, y, a), wood = '#6f4a2b'; for (const u of [-0.7, 0.7]) { K.box(F, u - 0.03, u + 0.03, -0.2, 0.42, 0.14, 0.2, IRON, 'paint', 'flrtbk'); K.box(F, u - 0.03, u + 0.03, -0.2, 0.86, -0.24, -0.18, IRON, 'paint', 'flrtbk'); K.box(F, u - 0.03, u + 0.03, 0.36, 0.42, -0.22, 0.24, IRON, 'paint', 'flrtbk'); K.box(F, u - 0.035, u + 0.035, 0.6, 0.65, -0.2, 0.22, IRON, 'paint', 'flrtbk'); }
  for (let i = 0; i < 5; i++) K.box(F, -0.78, 0.78, 0.42, 0.455, -0.17 + i * 0.085, -0.1 + i * 0.085, mul(lin(wood), 0.85 + (i % 3) * 0.12), 'paint', 'flrtbk'); for (let i = 0; i < 4; i++) K.box(F, -0.78, 0.78, 0.5 + i * 0.095, 0.575 + i * 0.095, -0.185, -0.155, mul(lin(wood), 0.85 + (i % 2) * 0.16), 'paint', 'flrtbk'); }
export function planter(K, x, y, z, sd) { cyl(K, x, y - 0.25, z, 0.27, 0.36, 0.72, K.far ? 5 : 12, '#a39a88', 'concrete'); if (!K.far) cyl(K, x, y + 0.45, z, 0.4, 0.4, 0.07, 12, '#b3aa97', 'concrete'); flowers(K, x, y + 0.66, z, 0.4, sd, 0.5); }
export function bin(K, x, y, z) { if (K.far) return; cyl(K, x, y - 0.2, z, 0.24, 0.24, 1.02, 14, '#151917'); for (let k = 0; k < 18; k++) { const a = k / 18 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); rod(K, [x + 0.255 * c, y + 0.08, z + 0.255 * s], [x + 0.275 * c, y + 0.86, z + 0.275 * s], 0.016, IRON, 3); } cyl(K, x, y + 0.84, z, 0.3, 0.3, 0.05, 14, IRON); cyl(K, x, y + 0.89, z, 0.3, 0.13, 0.14, 14, IRON); }
export function hydrant(K, x, y, z) { if (K.far) return; const r = '#a8261f'; cyl(K, x, y - 0.2, z, 0.15, 0.15, 0.26, 10, r); cyl(K, x, y + 0.06, z, 0.11, 0.11, 0.5, 10, r); cyl(K, x, y + 0.5, z, 0.145, 0.145, 0.05, 10, r); cyl(K, x, y + 0.55, z, 0.12, 0.05, 0.13, 10, r); cyl(K, x, y + 0.68, z, 0.03, 0.03, 0.05, 6, r); for (const [a, b] of [[0.2, 0], [-0.2, 0], [0, 0.2]]) rod(K, [x, y + 0.4, z], [x + a, y + 0.4, z + b], 0.055, r, 8); }
export { frame };
