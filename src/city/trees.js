// Trees, shrubs and hedges (Phase 11.g): real branches grown inside each species' crown shape, with cards of scanned
// leaves (assets/textures/leaves.webp, tools/tree-atlas.py) on the twigs. Three detail levels, cross-faded by a
// dither: the full tree close up, a lighter one down the street, and past that a picture of the tree (baked here once
// at start from the full one) on a single quad that turns to face you. One material and one texture for the lot.
// The season (season.js) decides the colour of every crown and whether it has leaves at all: the same twig cards show
// bare twigs in winter. stream.js owns the instancing (what's near, what's behind you, the shadow pass).
import * as THREE from 'three';
import { rng } from '../util.js';
import { WX } from './mats.js';
import { crownTint } from '../season.js';

export const EYE = { value: new THREE.Vector3() }; // where the player looks from (the shadow pass has its own camera)
export const WIND = { value: 0 }, GUST = { value: 1 };
const CELL = { oak: [0, 0], maple: [1, 0], oval: [2, 0], locust: [3, 0], heart: [0, 1], spruce: [1, 1], pine: [2, 1], box: [3, 1], bareA: [0, 2], bareB: [1, 2], bark: [2, 2], grass: [3, 2] };
// H height, th clear trunk, R crown radius, r0 trunk radius, prof(t) crown radius along its height (0 bottom, 1 top),
// lead how far up the main stem goes, up the main limbs' climb, n limbs, near / mid cards, cs card size (m)
const egg = (lo, p = 0.5) => (t) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, lo + t * (1 - lo)))), p);
export const SPECIES = {
  oak: { cell: 'oak', bare: 'bareA', bark: 0, H: 9.2, th: 2.1, R: 4.3, r0: 0.3, prof: egg(0.2, 0.42), lead: 0.72, up: 0.42, n: 13, cards: 250, mid: 74, cs: 1.75, keep: 0.45 },
  maple: { cell: 'maple', bare: 'bareB', bark: 1, H: 9.6, th: 2.0, R: 3.5, r0: 0.24, prof: egg(0.24, 0.55), lead: 0.62, up: 0.85, n: 12, cards: 230, mid: 70, cs: 1.65 },
  locust: { cell: 'locust', bare: 'bareB', bark: 1, H: 9.4, th: 2.6, R: 4.1, r0: 0.2, prof: egg(0.3, 0.5), lead: 0.5, up: 0.75, n: 9, cards: 150, mid: 52, cs: 1.8, airy: 1 },
  elm: { cell: 'oval', bare: 'bareB', bark: 0, H: 10.6, th: 2.8, R: 4.2, r0: 0.27, prof: (t) => 0.35 + 0.65 * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) * (t > 0.86 ? 1 - (t - 0.86) * 4 : 1), lead: 0.4, up: 1.05, n: 10, cards: 230, mid: 70, cs: 1.7, droop: 0.25 },
  linden: { cell: 'heart', bare: 'bareA', bark: 1, H: 9.0, th: 1.7, R: 2.9, r0: 0.21, prof: (t) => Math.pow(1 - t, 0.62) * Math.min(1, 0.45 + t * 3.4), lead: 0.95, up: 0.5, n: 16, cards: 230, mid: 66, cs: 1.45 },
  cotton: { cell: 'heart', bare: 'bareA', bark: 0, H: 13.5, th: 3.4, R: 4.6, r0: 0.42, prof: egg(0.2, 0.5), lead: 0.7, up: 0.8, n: 13, cards: 260, mid: 74, cs: 2.1 },
  pear: { cell: 'oval', bare: 'bareB', bark: 2, H: 5.6, th: 1.5, R: 1.75, r0: 0.1, prof: egg(0.24, 0.5), lead: 0.8, up: 1.0, n: 11, cards: 120, mid: 44, cs: 1.0, flower: [1, 1, 1] },
  crab: { cell: 'oval', bare: 'bareA', bark: 2, H: 4.2, th: 1.2, R: 2.0, r0: 0.09, prof: egg(0.3, 0.45), lead: 0.45, up: 0.6, n: 9, cards: 120, mid: 44, cs: 1.0, flower: [1, 0.55, 0.7] },
  spruce: { cell: 'spruce', cone: 1, ever: 1, bark: 3, H: 10.5, th: 0.45, R: 2.6, r0: 0.2, prof: (t) => Math.pow(1 - t, 0.8), whorls: 21, cs: 1 },
  pine: { cell: 'pine', cone: 2, ever: 1, bark: 3, H: 10.8, th: 2.1, R: 2.9, r0: 0.22, prof: (t) => Math.pow(1 - t, 0.6) * (0.75 + 0.25 * Math.sin(t * 19)), whorls: 11, cs: 1 },
};
export const NAMES = Object.keys(SPECIES);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------- growing one ----------
class Leaves { // vertex lists: position, normal, uv, colour (baked shade), tk = kind (0 wood, 1 leaf, 2 leaf that isn't there in winter), sway, step to the bare cell
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.k = []; this.i = []; }
  tube(pts, r0, r1, sides, bark, sh = 1) { // a bending, tapering limb; the bark strip runs up it, turning back at the strip's ends
    let a = this.p.length / 3, prevN = null, v = 0.01, dv = 1; const bu = CELL.bark[0] / 4 + bark / 16;
    pts.forEach((q, j) => {
      const t = pts[Math.min(j + 1, pts.length - 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize();
      const nx = (prevN || (Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0))).clone(); nx.addScaledVector(t, -nx.dot(t)).normalize(); prevN = nx; const nz = t.clone().cross(nx);
      const f = j / (pts.length - 1), r = r0 + (r1 - r0) * f;
      if (j) { const st = Math.min(0.29, (q.distanceTo(pts[j - 1]) / (TAU * Math.max(r, 0.04) * 4)) * 0.33); if (v + st * dv > 0.32 || v + st * dv < 0.01) dv = -dv; v = Math.min(0.32, Math.max(0.01, v + st * dv)); } // (the bark keeps its proportions)
      for (let s = 0; s <= sides; s++) {
        const an = (s / sides) * TAU, d = nx.clone().multiplyScalar(Math.cos(an)).addScaledVector(nz, Math.sin(an));
        this.p.push(q.x + d.x * r, q.y + d.y * r, q.z + d.z * r); this.n.push(d.x, d.y, d.z);
        this.u.push(bu + 0.003 + (s / sides) * 0.0565, v); const g = sh * (0.75 + 0.25 * d.y); this.c.push(g, g, g); this.k.push(0, 0, 0, 0);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let s = 0; s < sides; s++) { const q = a + j * (sides + 1) + s, w = q + sides + 1; this.i.push(q, q + 1, w, w, q + 1, w + 1); }
  }
  // a card of leaves: base point, along (unit), across (unit), size; nrm(p) the crown's normal there, sh the shade
  card(base, along, across, L, W, cell, bare, nrm, sh, bend = 0, kind = 1) {
    const a = this.p.length / 3, [cx, cy] = CELL[cell], u0 = cx / 4 + 0.004, v0 = 1 - (cy + 1) / 3 + 0.004, us = 0.242, vs = 0.325;
    const du = bare ? (CELL[bare][0] - cx) / 4 : 0, dv = bare ? -(CELL[bare][1] - cy) / 3 : 0, up = across.clone().cross(along), rows = bend ? 2 : 1;
    for (let r = 0; r <= rows; r++) for (let s = 0; s < 2; s++) {
      const v = r / rows, q = base.clone().addScaledVector(along, L * v).addScaledVector(across, (s - 0.5) * W).addScaledVector(up, -bend * L * v * v), n = nrm(q), k = sh(q);
      this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push(u0 + s * us, v0 + v * vs); this.c.push(k, k, k); this.k.push(kind, 0.35 + v * 0.65, du, dv);
    }
    for (let r = 0; r < rows; r++) { const q = a + r * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); A('tk', this.k, 4); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const curve = (r, a, d, L, n, wob, trop) => { const pts = [a.clone()], q = a.clone(), dir = d.clone(); for (let i = 0; i < n; i++) { q.addScaledVector(dir, L / n); pts.push(q.clone()); dir.x += (r() - 0.5) * wob; dir.y += (r() - 0.5) * wob * 0.6 + trop; dir.z += (r() - 0.5) * wob; dir.normalize(); } return pts; };
export function growTree(name, lod, seed = 1) {
  const S = SPECIES[name], r = rng(seed * 977 + name.length * 131 + 7), B = new Leaves(), near = lod === 0, hc = S.H - S.th, mid = V(0, S.th + hc * 0.45, 0);
  const env = (y) => S.R * Math.max(0, S.prof(Math.min(1, Math.max(0, (y - S.th * 0.8) / (S.H - S.th * 0.8)))));
  const depth = (q) => Math.min(1.1, Math.hypot(q.x, q.z) / Math.max(0.6, env(q.y)));
  const nrm = (q) => { const n = V(q.x / S.R, ((q.y - mid.y) / hc) * 1.5 + 0.28, q.z / S.R); return n.lengthSq() < 0.01 ? V(0, 1, 0) : n.normalize(); };
  const sh = (q) => { const t = Math.min(1, Math.max(0, (q.y - S.th) / hc)); return S.cone ? (0.6 + 0.4 * Math.min(1, depth(q))) * (0.85 + 0.15 * t) : (0.48 + 0.52 * Math.min(1, Math.pow(Math.max(depth(q), t * t), 1.5))) * (0.8 + 0.2 * t); };
  const rootY = -0.35, side = near ? 8 : 5;
  if (S.cone) {
    // conifers: a straight stem and whorls of boughs, each a drooping card (and a thinner one stood on edge)
    B.tube([V(0, rootY, 0), V(0, 0.25, 0), V(0.03, S.H * 0.4, 0.02), V(0, S.H * 0.96, 0)], S.r0 * 1.25, 0.02, side, S.bark, 0.7);
    const W = near ? S.whorls : Math.round(S.whorls * 0.55);
    for (let w = 0; w < W; w++) {
      const t = w / (W - 0.4), y = S.th + (S.H - S.th) * Math.pow(t, 0.92), R0 = Math.max(0.55, S.R * S.prof(t)), m = near ? (S.cone === 2 ? 6 : 8) : 5, off = r() * TAU;
      for (let k = 0; k < m; k++) {
        const a = off + ((k + r() * 0.5) / m) * TAU, el = S.cone === 2 ? 0.28 + t * 0.7 : -0.12 + t * 0.85, L = R0 * (0.86 + r() * 0.28), d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), ac = V(-Math.sin(a), 0, Math.cos(a)), b = V(0, y + (r() - 0.5) * 0.3, 0);
        const wd = L * (S.cone === 2 ? 1.0 : 0.95) * (near ? 1 : 1.35); B.card(b, d, ac, L * 1.08, wd, S.cell, null, nrm, sh, S.cone === 2 ? 0.08 : 0.2);
        const ac2 = ac.clone().cross(d).normalize(); if (near || k % 2) B.card(b, d, ac2, L * 1.05, wd * 0.6, S.cell, null, nrm, sh, 0);
        if (near && S.cone === 2) B.tube([b, b.clone().addScaledVector(d, L * 0.6)], 0.04, 0.015, 3, S.bark, 0.6);
      }
    }
    for (const a of [0, Math.PI / 2]) B.card(V(0, S.H - 1.15, 0), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 1.5, 1.0, S.cell, null, nrm, sh);
    return B.geometry();
  }
  const top = S.th + (S.H - S.th) * S.lead, bendX = (r() - 0.5) * 0.5, bendZ = (r() - 0.5) * 0.5;
  const stem = [V(0, rootY, 0), V(0, 0.18, 0), V(bendX * 0.2, S.th * 0.6, bendZ * 0.2), V(bendX * 0.5, S.th, bendZ * 0.5), V(bendX, (S.th + top) / 2, bendZ), V(bendX * 0.6, top, bendZ * 0.6)];
  B.tube(stem, S.r0 * 1.12, S.r0 * 0.28, side, S.bark, 0.85);
  { const p = stem[1]; if (near) for (let k = 0; k < 4; k++) { const a = r() * TAU; B.tube([V(p.x + Math.cos(a) * S.r0 * 0.62, 0.62, p.z + Math.sin(a) * S.r0 * 0.62), V(Math.cos(a) * S.r0 * 0.95, 0.2, Math.sin(a) * S.r0 * 0.95), V(Math.cos(a) * S.r0 * 1.9, -0.16, Math.sin(a) * S.r0 * 1.9)], S.r0 * 0.3, S.r0 * 0.34, 5, S.bark, 0.75); } } // (the root flare)
  const at = (y) => { const f = Math.min(1, Math.max(0, (y - S.th) / Math.max(0.1, top - S.th))); return V(bendX * (0.5 + 0.1 * f + 0.8 * f * (1 - f)), y, bendZ * (0.5 + 0.1 * f + 0.8 * f * (1 - f))); };
  const reach = (a, d) => { let L = 0.4; for (; L < 12; L += 0.25) { const q = a.clone().addScaledVector(d, L); if (q.y > S.H || (Math.hypot(q.x, q.z) > env(q.y) * 0.94 && L > 0.6)) break; } return L; };
  const tips = [];
  for (let i = 0; i < S.n; i++) {
    const f = i / (S.n - 1), y = S.th * 0.92 + (top - S.th * 0.92) * Math.pow(f, 0.85), a0 = i * 2.39996 + (r() - 0.5) * 0.7, el = S.up * (0.55 + 0.45 * f) + f * f * 0.65 + (r() - 0.5) * 0.25, A = at(y);
    const d = V(Math.cos(a0) * Math.cos(el), Math.sin(el), Math.sin(a0) * Math.cos(el)), L = Math.max(0.8, reach(A, d) * (0.82 + r() * 0.2)), P = curve(r, A, d, L, near ? 5 : 3, 0.22, S.droop ? -0.05 : 0.045), rr = S.r0 * (0.44 - 0.24 * f);
    B.tube(P, rr, rr * 0.22, near ? 5 : 3, S.bark, 0.72);
    tips.push([P[P.length - 1], d, 1]); if (near) tips.push([P[P.length - 2], d, 0.7]);
    const subs = 3 + Math.floor(L * 0.9);
    for (let k = 0; k < subs; k++) {
      const t = 0.32 + 0.62 * ((k + r() * 0.6) / subs), j = Math.min(P.length - 2, Math.floor(t * (P.length - 1))), q = P[j].clone().lerp(P[j + 1], t * (P.length - 1) - j), sd = (k % 2 ? 1 : -1) * (0.55 + r() * 0.6);
      const d2 = d.clone().applyAxisAngle(V(0, 1, 0), sd); d2.y += (r() - 0.32) * 0.8; d2.normalize(); const L2 = Math.min(L * 0.62, reach(q, d2)) * (0.75 + r() * 0.3), P2 = curve(r, q, d2, L2, near ? 3 : 1, 0.35, S.droop ? -0.09 : 0.05);
      if (near) B.tube(P2, rr * 0.4 * (1 - t * 0.4), 0.012, 3, S.bark, 0.68);
      for (let m = 1; m < P2.length; m++) tips.push([P2[m], d2, m === P2.length - 1 ? 1 : 0.8]);
      if (near) for (let m = 0; m < 2; m++) { const d3 = d2.clone().applyAxisAngle(V(0, 1, 0), (m ? 1 : -1) * (0.6 + r() * 0.5)); d3.y += (r() - 0.4) * 0.9; d3.normalize(); const b = P2[1 + m] || P2[1]; const e = b.clone().addScaledVector(d3, Math.min(reach(b, d3), L2 * 0.55)); B.tube([b, e], rr * 0.16, 0.01, 3, S.bark, 0.66); tips.push([e, d3, 1]); }
    }
  }
  for (let i = tips.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [tips[i], tips[j]] = [tips[j], tips[i]]; }
  const want = near ? S.cards : S.mid, size = S.cs * (near ? 1 : S.airy ? 1.5 : 1.62);
  for (let i = 0; i < want; i++) {
    const [q, d, w] = tips[i % tips.length], n = nrm(q), al = d.clone().multiplyScalar(0.8).addScaledVector(n, 0.7); al.x += (r() - 0.5) * 0.9; al.y += (r() - 0.5) * 0.7 - (S.droop ? 0.35 : 0); al.z += (r() - 0.5) * 0.9; al.normalize();
    const ac = al.clone().cross(V(r() - 0.5, r() - 0.5, r() - 0.5)).normalize(), L = size * (0.8 + r() * 0.4) * w, b = q.clone().addScaledVector(al, -L * 0.42); if (i >= tips.length) b.addScaledVector(V(r() - 0.5, r() - 0.5, r() - 0.5), 0.9);
    const kd = i % 5 < 2 ? 1 : 2; B.card(b, al, ac, L, L * 1.05, S.cell, S.bare, nrm, sh, 0, kd); if (near ? i % 2 : 1) B.card(b, al, al.clone().cross(ac).normalize(), L, L, S.cell, S.bare, nrm, sh, 0, 2);
  }
  return B.geometry();
}
// a clipped foundation shrub (a ball of boxwood), and a hedge section 2 m long, 1.1 m high (as the old hedge prop)
export function growShrub(hedge = false, lod = 0) {
  const r = rng(hedge ? 91 : 45), B = new Leaves(), n = (hedge ? 56 : 34) * (lod ? 0.4 : 1), sx = hedge ? 1.0 : 0.5, sy = hedge ? 0.5 : 0.42, sz = hedge ? 0.3 : 0.5, c = V(0, hedge ? 0.55 : 0.46, 0), k = lod ? 1.5 : 1;
  for (let i = 0; i < n; i++) {
    let d = V(r() * 2 - 1, r() * 1.7 - 0.7, r() * 2 - 1); if (hedge) { const m = Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)); d.divideScalar(m); } else d.normalize();
    const q = V(c.x + d.x * sx * 0.72, Math.max(0.06, c.y + d.y * sy * 0.8), c.z + d.z * sz * 0.72), nn = d.clone().normalize(), al = nn.clone().add(V((r() - 0.5) * 0.7, 0.35, (r() - 0.5) * 0.7)).normalize(), ac = al.clone().cross(V(r() - 0.5, r() - 0.5, r() - 0.5)).normalize(), L = (hedge ? 0.52 : 0.46) * k;
    const sh = (p) => 0.42 + 0.58 * Math.min(1, Math.max(0, p.y / (hedge ? 1 : 0.85))); B.card(q.addScaledVector(al, -L * 0.4), al, ac, L, L, 'box', null, () => nn, sh);
  }
  return B.geometry();
}
// a tuft of grass: three crossed cards of one of the four grass pictures (0 lawn, 1 tall prairie grass, 2 daisies, 3 cattails)
export function growTuft(kind, w, h, n = 3) {
  const B = new Leaves(), cx = 0.75 + (kind % 2) / 8, cy = 1 / 3 - (kind >> 1) / 6 - 1 / 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI + 0.3, x = Math.cos(a) * w / 2, z = Math.sin(a) * w / 2, b = B.p.length / 3;
    for (const [s, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { B.p.push(x * s, v * h - 0.02, z * s); B.n.push(0, 1, 0); B.u.push(cx + 0.002 + (s + 1) / 2 * 0.121, cy + 0.003 + v * 0.16); const g = v ? 1.1 : 0.42; B.c.push(g, g, g); B.k.push(1, v * 1.6, 0, 0); }
    B.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  return B.geometry();
}

// ---------- the material ----------
// instance colour: r, g, b = the crown's tint; + 8 on g = bare (twigs show instead of leaves); r carries the billboard's
// cell as + 4 x cell. range = [fade in from, to, fade out from, to] metres from EYE.
let tex = null;
const HEAD = `attribute vec4 tk; uniform float uWind, uGust; uniform vec3 uEye; uniform vec4 uRange; varying float vFade; varying float vLeaf; varying float vBareF;`;
const DECODE = `vec3 icol = vec3(1.0); float bare = 0.0;
  #ifdef USE_INSTANCING_COLOR
    icol = instanceColor; bare = step(6.0, icol.g); icol.g -= 8.0 * bare;
  #endif`;
const FADE = `{ float dE = distance(instanceMatrix[3].xz, uEye.xz); vFade = smoothstep(uRange.x, uRange.y, dE) * 2.0 - 1.0; float fo = smoothstep(uRange.z, uRange.w, dE); if (fo > 0.0) vFade = 2.0 + fo; if (vFade <= -1.0 || vFade >= 3.0) transformed = vec3(0.0); }`;
const DITHER = `{ float ig = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (vFade >= 2.0 ? ig < vFade - 2.0 : ig > vFade * 0.5 + 0.5) discard; }`;
const SWAY = (h) => `{ vec3 ip = instanceMatrix[3].xyz; float ph = ip.x * 0.13 + ip.z * 0.11, h = ${h};
  float sw = (sin(uWind * 1.1 + ph) * 0.6 + sin(uWind * 2.3 + ph * 1.7) * 0.3) * uGust;
  transformed.x += sw * 0.0011 * h * h; transformed.z += cos(uWind * 0.9 + ph) * 0.0008 * h * h * uGust;
  if (tk.x > 0.5) { float q = dot(position, vec3(3.1, 2.3, 2.7)); transformed += vec3(sin(uWind * 2.7 + q), sin(uWind * 3.4 + q * 1.3) * 0.6, cos(uWind * 2.9 + q * 0.8)) * 0.035 * tk.y * uGust; } }`;
const ALPHA = `diffuseColor.a = clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0);`;
// (mips thin the leaves out: give alpha back with distance, so a far crown stays as full as a near one)
const MIP = `{ vec2 td = vMapUv * vec2(2048.0, 1536.0); float ml = max(0.0, 0.5 * log2(max(dot(dFdx(td), dFdx(td)), dot(dFdy(td), dFdy(td))))); diffuseColor.a *= 1.0 + min(ml, 5.0) * mix(0.28, 0.12, vBareF); }`;
function patch(m, range, depth = false, sway = 'max(0.0, position.y - 1.0)') {
  const uR = m.userData.range = { value: range };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWind: WIND, uGust: GUST, uEye: EYE, uRange: uR, wxSnow: WX.snow,  });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${DECODE}\nvMapUv += tk.zw * bare; vLeaf = min(tk.x, 1.0) * (1.0 - bare); vBareF = bare * min(tk.x, 1.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nif (bare > 0.5 && tk.x > 1.5) transformed = vec3(0.0); else ${SWAY(sway)}\n${FADE}`);
    if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = color; if (tk.x > 0.5 && bare > 0.5) vColor *= 0.42; if (tk.x > 0.5 && bare < 0.5) { vColor *= icol; vColor *= 0.88 + 0.24 * fract(sin(dot(floor(position * 1.3), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; varying float vLeaf; varying float vBareF; uniform float wxSnow;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${DITHER}\n${MIP}`);
    if (!depth) sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // (a crown's normals: a card's back is lit like its front)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{ float up = (vec4(normalize(vNormal), 0.0) * viewMatrix).y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.54, 0.61), wxSnow * smoothstep(-0.1, 0.6, up) * (0.45 + 0.4 * vLeaf)); }')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.0, 0.6) * directionalLights[0].color * vLeaf * 0.1 * (0.35 + max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction)) * 1.6); // (light through the leaves)
        #endif`);
  };
  m.customProgramCacheKey = () => (depth ? 'tree-d' : 'tree') + sway; return m;
}
export function leafMaterial(range, sway) {
  const m = patch(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 }), range, false, sway);
  m.userData.depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide }), range, true, sway); m.userData.depth.userData.range = m.userData.range;
  m.userData.depth.onBeforeCompile = ((f) => (sh) => { f(sh); sh.uniforms.uRange = m.userData.range; })(m.userData.depth.onBeforeCompile);
  return m;
}

// ---------- the far trees: a picture on a quad ----------
const BC = 8, BR = 4; let bakeRT = null, farMat = null;
export const FAR_CELL = {}; // name -> { cell, bare, w, h }
function bake(renderer) {
  bakeRT = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, anisotropy: 4 });
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: tex }, bare: { value: 0 } },
    vertexShader: 'attribute vec4 tk; attribute vec3 color; uniform float bare; varying vec2 vU; varying float vS; void main() { vU = uv + tk.zw * bare; vS = color.r * (tk.x > 0.5 ? mix(1.0, 0.42, bare) : 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(bare * tk.x > 1.5 ? vec3(0.0) : position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vS; void main() { vec4 t = texture2D(map, vU); if (t.a * 1.5 < 0.5) discard; gl_FragColor = vec4(sqrt(t.rgb * vS), 1.0); }' });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -40, 40), mesh = new THREE.Mesh(undefined, mat); scene.add(mesh); mesh.frustumCulled = false;
  const was = renderer.getRenderTarget(), auto = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate; let at = 0;
  renderer.setRenderTarget(bakeRT); renderer.setClearColor(0x2a2f22, 0); renderer.clear(); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; bakeRT.scissorTest = true;
  for (const n of NAMES) {
    const g = growTree(n, 0, 1), b = g.boundingBox, w = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.02, h = b.max.y; mesh.geometry = g; FAR_CELL[n] = { cell: at, w: w * 2, h, th: SPECIES[n].th / h };
    for (const st of SPECIES[n].ever ? [0] : [0, 1]) {
      if (st) FAR_CELL[n].bare = at; mat.uniforms.bare.value = st; cam.left = -w; cam.right = w; cam.top = h; cam.bottom = 0; cam.updateProjectionMatrix();
      const cw = 2048 / BC, ch = 2048 / BR, x = (at % BC) * cw, y = Math.floor(at / BC) * ch; bakeRT.viewport.set(x + 2, y + 1, cw - 4, ch - 2); bakeRT.scissor.set(x + 2, y + 1, cw - 4, ch - 2); renderer.setRenderTarget(bakeRT); renderer.render(scene, cam); at++;
    }
    g.dispose();
  }
  bakeRT.scissorTest = false; renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh; mat.dispose();
}
const farGeo = new THREE.BufferGeometry(); farGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); farGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); farGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); farGeo.setIndex([0, 1, 2, 2, 1, 3]);
export function farMaterial() {
  if (farMat) return farMat;
  const m = farMat = new THREE.MeshStandardMaterial({ map: bakeRT.texture, alphaTest: 0.45, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 }); m.userData.range = { value: new THREE.Vector4(130, 150, 1e6, 2e6) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uEye: EYE, uRange: m.userData.range, wxSnow: WX.snow });
    // the quad turns about its own stem to face the viewer; the matrix carries only place and size (x width, y height, z clear stem)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEye; uniform vec4 uRange; varying float vFade; varying vec2 vQ; varying vec3 vTint; varying float vBare; varying float vTh; varying vec3 vSide; varying vec3 vToE;')
      .replace('#include <uv_vertex>', `${DECODE}\nfloat cell = floor(icol.r / 4.0); icol.r -= cell * 4.0; vTint = icol; vBare = bare; vQ = uv; vTh = length(instanceMatrix[2].xyz);
        vMapUv = (vec2(mod(cell, ${BC}.0), floor(cell / ${BC}.0)) + vec2(0.008) + uv * 0.984) / vec2(${BC}.0, ${BR}.0);
        vec3 toE = normalize(vec3(uEye.x - instanceMatrix[3].x, 0.0, uEye.z - instanceMatrix[3].z) + vec3(0.0001, 0.0, 0.0)); vec3 sideE = vec3(toE.z, 0.0, -toE.x); vSide = sideE; vToE = toE;`)
      .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor = vec3(1.0);\n#endif').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; ${FADE.replace(/instanceMatrix\[3\]/g, 'instanceMatrix[3]')}`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = vec4(instanceMatrix[3].xyz + sideE * transformed.x * length(instanceMatrix[0].xyz) + vec3(0.0, transformed.y * length(instanceMatrix[1].xyz), 0.0), 1.0); vec3 wpF = mvPosition.xyz; mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * vec4(wpF, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; varying vec2 vQ; varying vec3 vTint; varying float vBare; varying float vTh; varying vec3 vSide; varying vec3 vToE; uniform float wxSnow;')
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); ${DITHER} diffuseColor = vec4(tx.rgb * tx.rgb, tx.a * 1.35);
        diffuseColor.rgb *= mix(vTint, vec3(1.0), max(vBare, 1.0 - smoothstep(vTh * 0.8, vTh * 1.05, vQ.y))); vec2 fq = vec2(vQ.x * 2.0 - 1.0, (vQ.y - vTh) / (1.0 - vTh) * 2.0 - 1.0);`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; vec3 fnW = normalize(vSide * fq.x * 0.95 + vec3(0.0, fq.y * 0.8 + 0.3, 0.0) + vToE * sqrt(max(0.08, 1.0 - dot(fq, fq) * 0.6))); vec3 normal = normalize((viewMatrix * vec4(fnW, 0.0)).xyz); vec3 nonPerturbedNormal = normal; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.54, 0.61), wxSnow * smoothstep(-0.1, 0.6, fnW.y) * (0.85 - 0.4 * vBare));`);
  };
  m.customProgramCacheKey = () => 'tree-far'; return m;
}

// ---------- the set ----------
let state = 0; const looks = new Map(), waiting = [];
export const treesReady = () => state === 2;
export function initTrees(renderer, onReady) {
  if (state) return; state = 1;
  new THREE.TextureLoader().load(new URL('../../assets/textures/leaves.webp', import.meta.url).href, (t) => {
    tex = t; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; bake(renderer); state = 2;
    const near = leafMaterial(new THREE.Vector4(-2, -1, 50, 60)), mid = leafMaterial(new THREE.Vector4(50, 60, 130, 150));
    for (const n of NAMES) { looks.set('t0_' + n, { geo: growTree(n, 0, 1), mat: near }); looks.set('t1_' + n, { geo: growTree(n, 1, 1), mat: mid }); }
    looks.set('t2_far', { geo: farGeo, mat: farMaterial() });
    const bush = leafMaterial(new THREE.Vector4(-2, -1, 150, 170), 'position.y * 2.0'); looks.set('g_shrub', { geo: growShrub(), mat: bush }); looks.set('g_hedge', { geo: growShrub(true), mat: bush });
    onReady?.(); for (const f of waiting) f();
  }, undefined, (e) => console.warn('leaf atlas', e));
}
export const treeLook = (name) => looks.get(name) || null;
// where the levels change (m), by quality: full trees to d0, light ones to d1, pictures past that
export const LOD = { d0: 50, d1: 130 };
export function setTreeRange(d0, d1) {
  LOD.d0 = d0; LOD.d1 = d1; const a = looks.get('t0_oak'), b = looks.get('t1_oak'); if (!a) return;
  a.mat.userData.range.value.set(-2, -1, d0, d0 + 10); b.mat.userData.range.value.set(d0, d0 + 10, d1, d1 + 20); farMat.userData.range.value.set(d1, d1 + 20, 1e6, 2e6);
}
// which species a map tree is: street trees are the Quad Cities' usual mix, cottonwoods by the water, small ornamentals
// downtown (kind 2), spruce and white pine (kind 1). The seed is the spot's own, so everyone sees the same tree.
export function speciesOf(t) {
  if (t.sp) return t.sp; const s = t.seed, u = (s * 7.31) % 1;
  if (t.kind === 1) return (t.sp = s < 0.62 ? 'spruce' : 'pine');
  if (t.kind === 2) return (t.sp = s < 0.4 ? 'pear' : s < 0.7 ? 'crab' : 'linden');
  if (t.y < 2.6 && u < 0.55) return (t.sp = 'cotton');
  return (t.sp = s < 0.24 ? 'maple' : s < 0.46 ? 'oak' : s < 0.66 ? 'locust' : s < 0.84 ? 'elm' : s < 0.96 ? 'linden' : 'cotton');
}
const o = new THREE.Object3D(), c = new THREE.Color();
const scaleOf = (t) => { const sp = t.sp; return t.s * (sp === 'cotton' ? 0.95 : t.kind === 2 && sp === 'linden' ? 0.62 : 1); };
export function fillTrees(T, at, { ensure, nearFirst, sectorize }) {
  if (state !== 2) return;
  const G = {}, far = [], n2 = (LOD.d0 + 55) ** 2, m0 = Math.max(0, LOD.d0 - 45) ** 2, m2 = (LOD.d1 + 65) ** 2, f0 = Math.max(0, LOD.d1 - 45) ** 2;
  for (const n of NAMES) { G['t0_' + n] = []; G['t1_' + n] = []; }
  for (const t of T) { const n = speciesOf(t), d = (t.x - at.x) ** 2 + (t.z - at.z) ** 2; if (d < n2) G['t0_' + n].push(t); if (d > m0 && d < m2) G['t1_' + n].push(t); if (d > f0) far.push(t); }
  const put = (m, i, t, n) => { m.setMatrixAt(i, o.matrix); crownTint(c, n, SPECIES[n], t); };
  for (const key in G) {
    const L = G[key], n = key.slice(3), m = ensure(key, L.length); if (!m) continue; nearFirst(m, L);
    L.forEach((t, i) => { const s = scaleOf(t); o.rotation.set(0, t.seed * 6.28, 0); o.position.set(t.x, t.y - 0.02, t.z); o.scale.set(s, s * (0.92 + ((t.seed * 13.7) % 1) * 0.2), s); o.updateMatrix(); put(m, i, t, n); m.setColorAt(i, c); });
    m.count = L.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; sectorize(m, L);
  }
  const m = ensure('t2_far', far.length); if (!m) return; nearFirst(m, far); m.castShadow = false;
  far.forEach((t, i) => {
    const n = t.sp, F = FAR_CELL[n], s = scaleOf(t); o.rotation.set(0, 0, 0); o.position.set(t.x, t.y - 0.05, t.z); o.scale.set(F.w * s, F.h * s * (0.92 + ((t.seed * 13.7) % 1) * 0.2), F.th); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    crownTint(c, n, SPECIES[n], t); c.r += 4 * (c.g > 6 && F.bare !== undefined ? F.bare : F.cell); m.setColorAt(i, c);
  });
  m.count = far.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; sectorize(m, far);
}
// for the shader warm-up (hub/graphics.js): one small copy of each kind, with a colour per copy and its shadow material
export function treeWarm() {
  if (state !== 2) return []; const seen = new Set(), out = [];
  for (const { geo, mat } of looks.values()) { if (seen.has(mat)) continue; seen.add(mat); const m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); m.setColorAt(0, c.setRGB(1, 1, 1)); m.receiveShadow = true; if (mat.userData.depth) { m.castShadow = true; m.customDepthMaterial = mat.userData.depth; } m.frustumCulled = false; out.push(m); }
  return out;
}
