// The porch or front stoop of a generated house (tile.js, 2026-12-22): a deck standing on the ground all round, steps down
// from it however the yard falls, posts, and railings with balusters that stand on the deck. All of it is solid (tile.js
// `solid`): `deck` boxes are ones you stand on (modelfloors.js floorAt), the rails and posts are ones you don't get through.
import { terrainHeight } from './data.js';
import { obox } from './geom.js';
import { makeBox } from './collide.js';

export const RISE = 0.18, TREAD = 0.3;
const RAIL = 0.9; // the top rail's height over the deck
// o: { B (building buffer), pl (plain cell), solid, W: { x0, z0, ux, uz, ox, oz, L }, dS (door along the wall), Y (the deck's
// top = the door's sill), pc, hw, dep (the deck: its middle along the wall, half its width, how far it stands out), post,
// roof (the roof's height, 0 = a bare stoop), wood, trim, conc, stone }. Returns how far the steps run out past the deck.
export function porch(o) {
  const { B, pl, solid, W, dS, Y, pc, hw, dep, post, roof } = o, { ux, uz, ox, oz } = W;
  const X = (s, d) => W.x0 + ux * s + ox * d, Z = (s, d) => W.z0 + uz * s + oz * d, T = (s, d) => terrainHeight(X(s, d), Z(s, d));
  const box = (s, d, hs, hd, y0, y1, c) => obox(B, X(s, d), Z(s, d), ux, uz, hs, hd, y0, y1, c, pl);
  const deck = (s, d, hs, hd, y0, y1) => { const b = makeBox(X(s, d), Z(s, d), ux, uz, hs, hd, y0, y1 - y0); b.deck = true; solid.push(b); };
  const wall = (s, d, hs, hd, h) => { const b = makeBox(X(s, d), Z(s, d), ux, uz, hs, hd, Y - 0.1, h + 0.1); b.rail = true; solid.push(b); };
  let lo = Y - 0.3; for (const s of [pc - hw, pc, pc + hw]) for (const d of [0, dep]) lo = Math.min(lo, T(s, d));
  box(pc, dep / 2, hw, dep / 2, lo - 0.25, Y, roof ? o.wood : o.conc); deck(pc, dep / 2, hw, dep / 2, lo - 0.6, Y);
  // steps in front of the door, down to where the yard meets them
  const sw = roof ? 0.72 : Math.min(hw, 0.75); let run = 0;
  for (let k = 1; k <= 14; k++) {
    const y = Y - RISE * k, d = dep + TREAD * (k - 0.5), g = Math.min(T(dS - sw, d), T(dS + sw, d), T(dS, d)); if (y < T(dS, d) + 0.04) break;
    box(dS, d, sw, TREAD / 2, g - 0.25, y, o.conc); deck(dS, d, sw, TREAD / 2, g - 0.5, y); run = TREAD * k;
  }
  const high = run > TREAD * 2.5; // (three steps or more: a handrail down each side)
  if (high) for (const e of [-1, 1]) {
    const s = dS + e * (sw - 0.05), d1 = dep + run - TREAD / 2, y1 = Y - RISE * (run / TREAD), n = Math.max(1, Math.round(run / 0.6));
    for (let k = 0; k <= n; k++) { const f = k / n, d = dep + 0.05 + (d1 - dep - 0.05) * f, i = Math.max(0, Math.ceil((d - dep) / TREAD - 1e-6)), y = Y - RISE * i; box(s, d, 0.03, 0.03, y, Y + RAIL - 0.02 - (Y - y1) * f, o.trim); }
    // the sloping rail, in short level pieces that overlap
    const m = Math.max(2, Math.ceil(run / 0.15)); for (let k = 0; k < m; k++) { const f = (k + 0.5) / m, d = dep + 0.05 + (d1 - dep - 0.05) * f, y = Y + RAIL - (Y - y1) * f; box(s, d, 0.035, (d1 - dep) / m / 2 + 0.01, y - 0.07, y + 0.01, o.trim); }
    const b = makeBox(X(s, dep + run / 2), Z(s, dep + run / 2), ux, uz, 0.05, run / 2, y1 - 0.1, Y - y1 + RAIL + 0.1); b.rail = true; solid.push(b);
  }
  if (!roof) return run;
  // posts to the roof: the corners, and one each side of the steps on a wide porch
  const df = dep - 0.14, ends = [pc - hw + 0.12, pc + hw - 0.12], P = [...ends];
  for (const e of [-1, 1]) { const s = dS + e * (sw + post + 0.04); if (hw > 2.4 && s > ends[0] + 0.9 && s < ends[1] - 0.9) P.push(s); }
  for (const s of P) {
    box(s, df, post, post, Y, roof, o.trim); if (post > 0.1) box(s, df, post + 0.07, post + 0.07, Y, Y + 0.9, o.stone);
    wall(s, df, post + 0.03, post + 0.03, roof - Y);
  }
  // railings: along the front either side of the steps, and down both sides back to the house
  const rail = (s0, d0, s1, d1) => {
    const len = Math.hypot(s1 - s0, d1 - d0); if (len < 0.3) return; const along = Math.abs(s1 - s0) > Math.abs(d1 - d0), s = (s0 + s1) / 2, d = (d0 + d1) / 2, hs = along ? len / 2 : 0.035, hd = along ? 0.035 : len / 2;
    box(s, d, hs, hd, Y + RAIL - 0.08, Y + RAIL, o.trim); box(s, d, along ? hs : 0.022, along ? 0.022 : hd, Y + 0.09, Y + 0.14, o.trim);
    const n = Math.max(1, Math.round(len / 0.3)); for (let k = 0; k <= n; k++) { const f = k / n, e = k === 0 || k === n ? 0.035 : 0.018, i = e / len, g = Math.max(i, Math.min(1 - i, f)); box(s0 + (s1 - s0) * g, d0 + (d1 - d0) * g, e, e, Y, Y + RAIL - 0.08, o.trim); }
    wall(s, d, along ? len / 2 : 0.05, along ? 0.05 : len / 2, RAIL);
  };
  rail(ends[0], df, dS - sw - 0.02, df); rail(dS + sw + 0.02, df, ends[1], df);
  for (const s of ends) rail(s, 0.04, s, df - post);
  return run;
}
