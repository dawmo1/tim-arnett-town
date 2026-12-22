// What a building's walls are made of and how they're divided up (tile.js draws the rest: roofs, doors, porches, signs).
// Everything here ends up as a few quads whose vertices tell the facade shader (surfaces.js) the surface, the window
// style and the grid of bays and storeys, fitted to each wall so no window is ever cut by a corner. A block-long downtown
// outline is split into the separate shop fronts it's really made of, each with its own brick, windows and cornice.
import { obox, lin, hash, PLAIN, pick } from './geom.js';
import { at, ST, TRIMS } from './surfaces.js';

const BRICKS = { old: ['brickOld', 'brickOld', 'brick', 'brickOrange', 'brickDark'], mid: ['brick', 'brickDark', 'brickOrange', 'brickTan', 'brick'], late: ['brickTan', 'brickOrange', 'brickDark', 'brickTan'] };
const WASH = [0xffffff, 0xf2e6de, 0xe9dcd2, 0xfff0e2, 0xdccfc8];
const PAINTED = [0xe9e4d8, 0xc7cfc4, 0x9fb0b8, 0xd9b98a, 0x8f4a3a, 0x5d6b62, 0xefe9dc, 0x46525c];
const STONES = [0xffffff, 0xeee8da, 0xdcd6c8];
const TL = TRIMS.map(lin);
const trimCol = (i) => TL[i];

// d: { cell, seed, year, area, style, fp, hgt, sloped, house, store, tint (own colour for siding, stucco...) }
export function look(d, s = d.seed) {
  const { cell } = d, h = (k) => hash(s + k), old = d.year < 1900 ? 'old' : d.year < 1950 ? 'mid' : 'late', brick = cell.startsWith('brick');
  let surf = 'stucco', tint = d.tint, win = 'sash', pitch = 2.7, storey = 3.6, trim = Math.floor(h(141) * 3), cap = 0.9;
  if (brick) {
    surf = pick(BRICKS[old], s + 142); tint = d.own ? d.tint : lin(pick(WASH, s + 143));
    if (d.own) surf = 'block';
    else if (d.area === 'core' && d.fp < 600 && d.hgt < 14 && h(144) < 0.16) { surf = 'block'; tint = lin(pick(PAINTED, s + 145)); }
    if (d.kind === 'loft' || d.fp > 900 && h(146) < 0.5 && old !== 'late') { win = 'loft'; pitch = 4.3; storey = 4; } else if (old === 'late') { win = h(146) < 0.5 ? 'slider' : 'punched'; pitch = win === 'slider' ? 3.7 : 3.1; storey = 3.1; } else { win = h(146) < (old === 'old' ? 0.65 : 0.35) ? 'arch' : 'sash'; pitch = 2.35 + h(147) * 0.6; }
  } else if (cell === 'stone') { surf = d.year < 1890 && h(142) < 0.35 ? 'rubble' : 'stone'; tint = lin(pick(STONES, s + 143)); win = h(146) < 0.4 ? 'arch' : 'sash'; pitch = 2.8; trim = 11; }
  else if (cell === 'siding' || cell === 'garage') { surf = 'siding'; win = 'house'; pitch = 2.7; storey = 2.8; trim = 0; }
  else if (cell === 'glass') { surf = 'concrete'; tint = lin(0x59646c); win = 'curtain'; pitch = 3; storey = 3.7; trim = pick([10, 5, 6, 7, 4], s + 141); cap = 0.4; }
  else if (cell === 'office') { surf = h(142) < 0.5 ? 'concrete' : 'stone'; tint = lin(pick([0xb9b4aa, 0xa7a29a, 0xc8c2b4], s + 143)); win = h(146) < 0.6 ? 'ribbon' : 'punched'; pitch = 3; storey = 3.6; }
  else if (cell === 'metal') { surf = 'metal'; tint = d.own || d.tint[0] < 0.99 ? d.tint : lin(pick([0xd9dad6, 0xbfc5c8, 0xd4c9b2, 0x8fa0ab, 0xc7c9c4], s + 143)); win = 'high'; pitch = 6; storey = 5; }
  else if (cell === 'church') { surf = h(142) < 0.45 ? 'stone' : pick(BRICKS.old, s + 142); tint = lin(0xffffff); win = 'church'; pitch = 4.2; storey = 99; trim = 1; }
  else if (cell === 'ramp') { surf = 'concrete'; tint = lin(0xb5b0a6); win = 'ramp'; pitch = 6; storey = 3.1; cap = 0.2; }
  else if (cell === 'plain') { surf = null; win = 'none'; }
  else { surf = d.area === 'strip' && h(142) < 0.35 ? 'block' : 'stucco'; win = h(146) < 0.5 ? 'slider' : 'punched'; pitch = 3.8; storey = 3.1; }
  if (d.house) { win = d.style === 'victorian' ? 'victorian' : d.style === 'modern2' || d.style === 'cottage' ? (h(148) < 0.6 ? 'shutter' : 'house') : 'house'; pitch = d.style === 'ranch' ? 3.2 : 2.6; storey = 2.8; trim = d.tint[0] > 0.75 && h(149) < 0.3 ? 5 : 0; if (surf !== 'siding') trim = h(149) < 0.7 ? 0 : 13; }
  else if (d.sloped && win !== 'church') { win = d.shed ? 'none' : win === 'high' ? 'none' : 'back'; pitch = 3.4; storey = 3; }
  return { surf, tint, win, pitch, storey, trim, cap, seed: h(150), old };
}

// a stretch s0..s1 of wall W from y0 to y1; A's grid starts at s0 and vy
export function strip(B, W, s0, s1, y0, y1, tint, A, vy) {
  if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
  const w = A[1] > 0, u0 = w ? 0 : s0, u1 = w ? (s1 - s0) / A[4] : s1, v0 = (y0 - vy) / (w ? A[5] : 1), v1 = (y1 - vy) / (w ? A[5] : 1);
  const xa = W.x0 + W.ux * s0, za = W.z0 + W.uz * s0, xb = W.x0 + W.ux * s1, zb = W.z0 + W.uz * s1, { ox, oz } = W, [r, g, b] = tint;
  const i0 = B.v(xa, y0, za, ox, 0, oz, r, g, b, u0, v0, A), i1 = B.v(xb, y0, zb, ox, 0, oz, r, g, b, u1, v0, A), i2 = B.v(xb, y1, zb, ox, 0, oz, r, g, b, u1, v1, A), i3 = B.v(xa, y1, za, ox, 0, oz, r, g, b, u0, v1, A);
  if ((xb - xa) * oz - (zb - za) * ox > 0) B.quad(i0, i1, i2, i3); else B.quad(i1, i0, i3, i2);
}
// a door leaf or other single panel drawn by the shader, o metres off the wall
export function leaf(B, W, s, w, y0, y1, o, tint, style, seed = 0, trim = 0) {
  strip(B, { ...W, x0: W.x0 + W.ox * o, z0: W.z0 + W.oz * o }, s - w / 2, s + w / 2, y0, y1, tint, at(null, ST[style], seed, trim, w, y1 - y0, 1, 1), y0);
}
const grid = (L, pitch) => Math.max(1, Math.round(L / pitch), Math.ceil(L / 10));
// a box with windows on its sides (crowns, dormers, bays): the grid is fitted to each face
export function winBox(B, x, z, ax, az, ha, hp, y0, y1, k, floors = 1, blank = false) {
  const px = -az, pz = ax;
  for (const [L, sx, sz, ux, uz, ox, oz] of [[2 * ha, x - ax * ha + px * hp, z - az * ha + pz * hp, ax, az, px, pz], [2 * ha, x - ax * ha - px * hp, z - az * ha - pz * hp, ax, az, -px, -pz], [2 * hp, x + ax * ha - px * hp, z + az * ha - pz * hp, px, pz, ax, az], [2 * hp, x - ax * ha - px * hp, z - az * ha - pz * hp, px, pz, -ax, -az]]) {
    const nb = grid(L, k.pitch); strip(B, { x0: sx, z0: sz, ux, uz, ox, oz }, 0, L, y0, y1, k.tint, at(k.surf, blank ? 0 : ST[k.win], k.seed, k.trim, blank ? 1 : L / nb, blank ? 1 : (y1 - y0) / floors, floors, nb), y0);
  }
}
// an old shop block's cornice: a frieze, brackets and a deep crown (raise: how far the parapet stands over the roof)
function cornice(B, W, s0, s1, y, raise, k, s, fancy) {
  const mid = (s0 + s1) / 2, x = W.x0 + W.ux * mid, z = W.z0 + W.uz * mid, h = (s1 - s0) / 2, T = TL[k.trim], A = at('concrete', 0, 0, 0), t = T.map((c) => c * 0.96);
  const bar = (o0, o1, ya, yb, col = t, e = 0) => obox(B, x + W.ox * (o0 + o1) / 2, z + W.oz * (o0 + o1) / 2, W.ux, W.uz, h + e, (o1 - o0) / 2, ya, yb, col, A, 1, true);
  if (raise > 0.05) obox(B, x - W.ox * 0.16, z - W.oz * 0.16, W.ux, W.uz, h - 0.01, 0.17, y - 0.1, y + raise, k.tint, at(k.surf, 0, k.seed, 0));
  const top = y + raise;
  if (!fancy) { bar(-0.38, 0.07, top, top + 0.14); return; }
  bar(-0.05, 0.12, top - 0.78, top - 0.66); bar(-0.05, 0.2, top - 0.2, top - 0.04); bar(-0.4, 0.5, top - 0.04, top + 0.2, t, 0.06);
  const n = Math.min(14, Math.max(2, Math.round((s1 - s0) / (1.1 + hash(s + 160) * 0.7))));
  for (let i = 0; i <= n; i++) { const q = s0 + 0.2 + (s1 - s0 - 0.4) * i / n; obox(B, W.x0 + W.ux * q + W.ox * 0.2, W.z0 + W.uz * q + W.oz * 0.2, W.ux, W.uz, 0.09, 0.2, top - 0.6, top - 0.04, t, PLAIN); }
}
// Every wall of one building. w: [{ x0, z0, ux, uz, ox, oz, L, street, party }] ; hf: a house's front ({ i, dS, gS, gw })
// Returns the shop bays of the street walls ([{ wall, s0, bay }]) so doors, awnings and signs line up with them.
export function drawWalls(B, d, k, w, baseY, top, hf, lite) {
  const yb = baseY - (lite ? 1 : 2.5), H = top - baseY, bays = [], blank = (q) => at(q.surf, 0, q.seed, 0, 1, 1, 255, 255);
  const rows = (W, s0, s1, y0, H0, q, fl = 0, ylo = y0) => { // full rows of windows from y0 up
    const L = s1 - s0, nF = Math.max(1, Math.min(60, Math.round((H0 - q.cap * (d.house ? 0 : 1)) / q.storey))), sh = Math.min(6.3, (H0 - (d.house ? 0 : Math.min(q.cap, H0 * 0.2))) / nF), nb = grid(L, q.pitch);
    const none = q.win === 'none' || L < 1.5 || sh < 2.1; strip(B, W, s0, s1, ylo, y0 + H0, q.tint, none ? at(q.surf, 0, q.seed, fl, 1, 1) : at(q.surf, ST[q.win], q.seed, q.trim + fl, L / nb, sh, nF, nb), y0);
  };
  // rows of windows along a wall with doors planned in it (tile.js ownDoors): full rows between them, plain wall round
  // each door, and the windows carry on over it from the next storey up
  const cutRows = (W, L, q) => {
    const nF = Math.max(1, Math.min(60, Math.round((H - q.cap * (d.house ? 0 : 1)) / q.storey))), sh = Math.min(6.3, (H - (d.house ? 0 : Math.min(q.cap, H * 0.2))) / nF); let s = 0;
    for (const c of [...W.cuts].sort((a, b) => a.a - b.a)) {
      const a = Math.max(s, c.a), b = Math.min(L, c.b), up = Math.min(nF, Math.ceil((c.h - 0.4) / sh)); if (a - s > 0.02) rows(W, s, a, baseY, H, q, 0, yb);
      if (q.win === 'none' || q.win === 'high' || q.win === 'church' || up >= nF) strip(B, W, a, b, yb, top, q.tint, blank(q), baseY);
      else { strip(B, W, a, b, yb, baseY + up * sh, q.tint, blank(q), baseY); const l = b - a, nb = grid(l, q.pitch); strip(B, W, a, b, baseY + up * sh, top, q.tint, at(q.surf, ST[q.win], q.seed, q.trim, l / nb, sh, nF - up, nb), baseY + up * sh); }
      s = Math.max(s, b);
    }
    if (L - s > 0.02) rows(W, s, L, baseY, H, q, 0, yb);
  };
  w.forEach((W, i) => {
    const L = W.L; if (!L) return;
    if (d.house) {
      const base = Math.min(0.5, H * 0.12), y0 = baseY + base, q = { ...k, pitch: hf && i === hf.i ? k.pitch : k.pitch * 1.35 }, side = k.surf === 'siding';
      strip(B, W, 0, L, yb, y0, side ? [0.42, 0.4, 0.37] : k.tint, side ? at('concrete', 0, 0, 0) : blank(k), baseY);
      const HH = top - y0, nF = Math.max(1, Math.min(3, Math.round(HH / 2.9))), sh = HH / nF, cl = side ? 32 : 0, cr = side ? 64 : 0;
      const row = (s0, s1, f0, f1, win, fl) => { const l = s1 - s0, nb = grid(l, q.pitch); if (l < 0.05) return; strip(B, W, s0, s1, y0 + f0 * sh, y0 + f1 * sh, k.tint, l < 1.45 || !win ? at(k.surf, 0, k.seed, k.trim + fl + (f1 === nF ? 128 : 0), 1, 1) : at(k.surf, ST[win], k.seed, k.trim + fl + (f1 === nF ? 128 : 0), l / nb, sh, f1 - f0, nb), y0 + f0 * sh); };
      if (hf && i === hf.i) { // the street front: windows either side of the door and the garage, a full row upstairs
        const cuts = [[hf.dS - 0.85, hf.dS + 0.85]]; if (hf.gS >= 0) cuts.push([hf.gS - hf.gw / 2 - 0.25, hf.gS + hf.gw / 2 + 0.25]); cuts.sort((a, b) => a[0] - b[0]);
        let s = 0; for (const [a, b] of cuts) { const e = Math.max(s, a), c = Math.min(L, b); row(s, e, 0, 1, d.style === 'ranch' && e - s > 3.2 && e - s < 9.9 ? 'picture' : q.win, s === 0 ? cl : 0); row(e, c, 0, 1, null, e === 0 ? cl : 0); s = Math.max(s, c); }
        row(s, L, 0, 1, q.win, cr); if (nF > 1) row(0, L, 1, nF, q.win, cl + cr);
      } else if (W.cuts) { let s = 0; for (const c of [...W.cuts].sort((a, b) => a.a - b.a)) { row(s, c.a, 0, 1, q.win, s === 0 ? cl : 0); row(c.a, c.b, 0, 1, null, 0); s = c.b; } row(s, L, 0, 1, q.win, cr); if (nF > 1) row(0, L, 1, nF, q.win, cl + cr); }
      else row(0, L, 0, nF, W.party ? null : q.win, cl + cr);
      return;
    }
    if (d.store && W.street && L > 3) {
      const n = Math.max(1, Math.round(L / 6)), bay = L / n, over = H - 4.2; let a = 0;
      while (a < n) {
        if ((W.cuts || []).some((c) => (a + 0.5) * bay > c.a && (a + 0.5) * bay < c.b)) { // (a bay with a home's street door or a garage door in it: plain wall below, its windows above)
          const s0 = a * bay, s1 = s0 + bay; strip(B, W, s0, s1, yb, baseY + 4.2, k.tint, blank(k), baseY); if (over > 0.05) { if (over < 2.4) strip(B, W, s0, s1, baseY + 4.2, top, k.tint, blank(k), baseY); else rows(W, s0, s1, baseY + 4.2, over, k); }
          if (!lite) cornice(B, W, s0, s1, top, d.whole ? 0.55 : 0.5, k, d.seed + i * 37 + a * 11, d.old && k.old !== 'late'); a++; continue;
        }
        const stop = (W.cuts || []).map((c) => Math.floor((c.a + c.b) / 2 / bay)).filter((c) => c > a).sort((p, q) => p - q)[0] ?? n;
        const m = d.whole ? stop - a : Math.min(stop - a, 1 + Math.floor(hash(d.seed + i * 17 + a * 5 + 171) * 2.4)), s0 = a * bay, s1 = (a + m) * bay, first = a === 0 || a + m >= n, q = first || d.whole ? k : look(d, d.seed + i * 37 + a * 11 + 200), sd = d.seed + i * 37 + a * 11;
        const shop = at(q.surf, ST.shop, hash(sd + 172), q.trim, bay, 4.2, 1, m); strip(B, W, s0, s1, yb, baseY + 4.2, q.tint, shop, baseY);
        if (over > 0.05) { if (over < 2.4) strip(B, W, s0, s1, baseY + 4.2, top, q.tint, blank(q), baseY); else rows(W, s0, s1, baseY + 4.2, over, q); }
        for (let j = 0; j < m; j++) bays.push({ wall: i, s0: s0 + j * bay, bay });
        if (!lite) {
          const mid = (s0 + s1) / 2; obox(B, W.x0 + W.ux * mid + W.ox * 0.08, W.z0 + W.uz * mid + W.oz * 0.08, W.ux, W.uz, (s1 - s0) / 2 - (first ? 0 : 0.02), 0.14, baseY + 4.0, baseY + 4.24, TL[q.trim].map((c) => c * 0.9), at('concrete', 0, 0, 0), 1, true);
          cornice(B, W, s0, s1, top, d.whole ? 0.55 : 0.35 + hash(sd + 173) * 0.8, q, sd, d.old && q.old !== 'late');
        }
        a += m;
      }
      return;
    }
    if (W.party) { strip(B, W, 0, L, yb, top, k.tint, blank(k), baseY); return; }
    const q = d.store || (d.old && !W.street && k.win !== 'loft' && k.win !== 'ramp') ? { ...k, win: d.old ? 'back' : 'none', pitch: 3.9, storey: 3.6 } : k;
    if (W.cuts && q.win !== 'high') { cutRows(W, L, q.win === 'church' ? { ...q, win: 'none', storey: 4 } : q); return; }
    if (q.win === 'high') { // sheds and plants: a strip of windows up under the eaves
      if (H < 4) strip(B, W, 0, L, yb, top, q.tint, blank(q), baseY); else { const nb = grid(L, 6), sh = Math.min(6.3, H); strip(B, W, 0, L, top - sh, top, q.tint, at(q.surf, hash(q.seed * 99 + i) < 0.6 ? ST.high : 0, q.seed, q.trim, L / nb, sh, 1, nb), top - sh); strip(B, W, 0, L, yb, top - sh, q.tint, blank(q), top - sh); }
      return;
    }
    if (q.win === 'church') { const sh = Math.min(6.3, H - 0.4), nb = grid(L, q.pitch); strip(B, W, 0, L, yb, top, q.tint, L < 3 ? blank(q) : at(q.surf, ST.church, q.seed, q.trim, L / nb, sh, 1, nb), baseY); return; }
    rows(W, 0, L, baseY, H, q, 0, yb);
  });
  return bays;
}
