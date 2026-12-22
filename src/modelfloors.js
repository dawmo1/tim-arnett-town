// Floors, stairs, porches, decks and ceilings of placed models (landmarks.js runs this next to modelcollide.js when a
// walk-in or region model streams in). The near-level triangles (floors, stair treads, porch decks, flat and gently
// pitched roofs, ceilings) are dropped into a fine grid (0.25 m for a house), each cell keeping the heights of the
// surfaces over it. Then:
//   floorAt(x, z, y)  the highest surface at most a stair's rise over y: what someone standing at y stands on (main.js
//                     takes it over the map's ground and a hall's flat floor, so every storey, the stairs and a porch
//                     hold you where they're drawn, not only where a hall's rectangle says)
//   ceilAt(x, z, y)   the lowest surface over y: the camera stays under the ceiling of the room you're in
// Both look at a few loaded models only (a bounding box test each), so they're cheap enough to run every frame.
import { deckAt } from './city/collide.js';
const sets = new Map(); // owner -> { x0, z0, x1, z1, c, nx, nz, start: Uint32Array, h: Float32Array }
const list = [];
export function addFloors(owner, F) { removeFloors(owner); if (!F) return; F.owner = owner; sets.set(owner, F); list.push(F); }
export function removeFloors(owner) { const F = sets.get(owner); if (!F) return; sets.delete(owner); list.splice(list.indexOf(F), 1); }

export const STEP = 0.45; // the tallest stair or kerb you walk up without a jump (a sofa seat isn't one)
// the highest surface at (x, z) no more than `step` over y, or -Infinity
export const floorAt = (x, z, y, step = STEP) => Math.max(gridAt(x, z, y, step), deckAt(x, z, y, step)); // (a model's floors, or a generated house's porch)
function gridAt(x, z, y, step) {
  let best = -Infinity;
  for (let s = 0; s < list.length; s++) {
    const F = list[s];
    if (x < F.x0 || x >= F.x1 || z < F.z0 || z >= F.z1) continue;
    const c = Math.floor((z - F.z0) / F.c) * F.nx + Math.floor((x - F.x0) / F.c), a = F.start[c], b = F.start[c + 1], lim = y + step;
    for (let k = b - 1; k >= a; k--) { const h = F.h[k]; if (h <= lim) { if (h > best) best = h; break; } } // (sorted low to high)
  }
  return best;
}
// the lowest surface at (x, z) over y (and at least `gap` over it), or Infinity
export function ceilAt(x, z, y, gap = 0) {
  let best = Infinity;
  for (let s = 0; s < list.length; s++) {
    const F = list[s];
    if (x < F.x0 || x >= F.x1 || z < F.z0 || z >= F.z1) continue;
    const c = Math.floor((z - F.z0) / F.c) * F.nx + Math.floor((x - F.x0) / F.c), a = F.start[c], b = F.start[c + 1], lim = y + gap;
    for (let k = a; k < b; k++) { const h = F.h[k]; if (h > lim) { if (h < best) best = h; break; } }
  }
  return best;
}
// What someone at (x, y, z) stands on: base (the map's ground or roof, or the flat floor of the hall they're in), or a
// model's floor, stair or deck there when that's higher. st (optional, kept per walker: { k }) is how far they may still
// step up: it fills as they walk (0.8 m up per metre along, steeper than any stairs) and stepping up spends it, so a
// chair seat then a table drawn next to it, or furniture drawn as stacked surfaces, can't lift them up a step a frame.
export function standHeight(x, z, y, base, st = null, moved = 0) {
  let step = STEP;
  if (st) { st.k = Math.min(STEP, (st.k ?? STEP) + moved * 0.8); step = Math.max(0.06, st.k); }
  const f = floorAt(x, z, y, step);
  if (st && f > y + 0.02) st.k = Math.max(0, st.k - (f - y));
  return f > base ? f : base;
}

// The camera: how far it can go back from the anchor (ax, ay, az) along (dx, dy, dz) (unit, away from the player)
// before it would pass through a ceiling, a floor or a roof of a model (walls are collide.js boxes, rayBuildings).
// Marches the line in 0.4 m steps: a level surface between the anchor's height and the line's there is one it crossed.
// Indoors (a ceiling over the player) the camera isn't pulled in by the ceiling: camCap keeps it under it instead.
export function camReach(ax, ay, az, dx, dy, dz, max) {
  if (!list.length || Math.abs(dy) < 0.03 || (dy > 0 && ceilAt(ax, az, ay, 0.02) < Infinity)) return max;
  const n = Math.min(48, Math.ceil(max / 0.4));
  for (let s = 1; s <= n; s++) {
    const t = (max * s) / n, px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
    if (dy > 0) { const c = ceilAt(px, pz, ay, 0.02); if (c < py + 0.25) return Math.max(0, Math.min(t, (c - 0.25 - ay) / dy)); }
    else { const f = gridAt(px, pz, ay, -0.02); if (f > py - 0.25) return Math.max(0, Math.min(t, (ay - f - 0.25) / -dy)); }
  }
  return max;
}

// Build the grid from a model's meshes (their matrixWorld placed). A generator that yields now and then (landmarks.js
// spreads the work over frames, like modelcollide.js); returns the floor set, or null when there's nothing level.
export function* floorsJob(meshes) {
  const T = []; // level triangles, world: x, y, z x 3
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, idx = g.index, e = m.matrixWorld.elements, n = idx ? idx.count : pos.count;
    const W = new Float64Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    for (let t = 0; t < n; t += 3) {
      const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, c = (idx ? idx.getX(t + 2) : t + 2) * 3;
      const ax = W[b] - W[a], ay = W[b + 1] - W[a + 1], az = W[b + 2] - W[a + 2], bx = W[c] - W[a], by = W[c + 1] - W[a + 1], bz = W[c + 2] - W[a + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9 || Math.abs(ny) / nl < 0.72) continue; // walls (and roofs steeper than ~44 degrees)
      T.push(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2]);
      x0 = Math.min(x0, W[a], W[b], W[c]); x1 = Math.max(x1, W[a], W[b], W[c]); z0 = Math.min(z0, W[a + 2], W[b + 2], W[c + 2]); z1 = Math.max(z1, W[a + 2], W[b + 2], W[c + 2]);
    }
    yield;
  }
  if (!T.length) return null;
  // a house at 0.25 m (a stair tread is ~0.27 m deep), a big hall or a whole block coarser
  const area = (x1 - x0) * (z1 - z0), C = area < 6000 ? 0.25 : area < 40000 ? 0.5 : 1;
  x0 = Math.floor(x0 / C) * C - C; z0 = Math.floor(z0 / C) * C - C;
  const nx = Math.ceil((x1 - x0) / C) + 2, nz = Math.ceil((z1 - z0) / C) + 2;
  const cells = new Map();
  const E = C * 0.45; // a cell counts when its centre is within this of the triangle (thin treads and slab edges)
  let work = 0;
  for (let o = 0; o < T.length; o += 9) {
    const Ax = T[o], Ay = T[o + 1], Az = T[o + 2], Bx = T[o + 3], By = T[o + 4], Bz = T[o + 5], Cx = T[o + 6], Cy = T[o + 7], Cz = T[o + 8];
    const ux = Bx - Ax, uy = By - Ay, uz = Bz - Az, vx = Cx - Ax, vy = Cy - Ay, vz = Cz - Az;
    const pnx = uy * vz - uz * vy, pny = uz * vx - ux * vz, pnz = ux * vy - uy * vx; // plane normal (pny != 0: level enough)
    const area2 = ux * vz - uz * vx; if (Math.abs(area2) < 1e-10) continue;
    const ylo = Math.min(Ay, By, Cy), yhi = Math.max(Ay, By, Cy);
    // the triangle's edges in xz, as lines (signed distance from each, inside >= -E)
    const ed = [[Ax, Az, Bx, Bz], [Bx, Bz, Cx, Cz], [Cx, Cz, Ax, Az]].map(([px, pz, qx, qz]) => { const ex = qx - px, ez = qz - pz, l = Math.hypot(ex, ez) || 1, s = Math.sign(area2); return [px, pz, (-ez / l) * s, (ex / l) * s]; });
    const i0 = Math.max(0, Math.floor((Math.min(Ax, Bx, Cx) - E - x0) / C)), i1 = Math.min(nx - 1, Math.floor((Math.max(Ax, Bx, Cx) + E - x0) / C));
    const j0 = Math.max(0, Math.floor((Math.min(Az, Bz, Cz) - E - z0) / C)), j1 = Math.min(nz - 1, Math.floor((Math.max(Az, Bz, Cz) + E - z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * C, pz = z0 + (j + 0.5) * C;
      let inside = true;
      for (const [qx, qz, mx, mz] of ed) if ((px - qx) * mx + (pz - qz) * mz < -E) { inside = false; break; }
      if (!inside) continue;
      let y = Ay - (pnx * (px - Ax) + pnz * (pz - Az)) / pny;
      y = y < ylo ? ylo : y > yhi ? yhi : y;
      const k = j * nx + i; let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(y);
    }
    if (++work > 3000) { work = 0; yield; }
  }
  // flatten: per cell, heights low to high, ones within 6 cm of each other merged (the top one kept)
  const start = new Uint32Array(nx * nz + 1), out = [];
  for (let k = 0; k < nx * nz; k++) {
    start[k] = out.length;
    const a = cells.get(k); if (!a) continue;
    a.sort((p, q) => p - q);
    for (let q = 0; q < a.length; q++) { if (q + 1 < a.length && a[q + 1] - a[q] < 0.06) continue; out.push(a[q]); }
  }
  start[nx * nz] = out.length;
  return { x0, z0, x1: x0 + nx * C, z1: z0 + nz * C, c: C, nx, nz, start, h: Float32Array.from(out) };
}
export const floorsOf = (meshes) => { const it = floorsJob(meshes); for (;;) { const r = it.next(); if (r.done) return r.value; } };
// The highest the camera at (cx, cz) may be when the player's head is at (ax, ay, az): under the ceiling over the player
// and over the camera (a room, a porch roof), or Infinity out in the open.
export function camCap(ax, ay, az, cx, cz) {
  if (!list.length) return Infinity;
  const a = ceilAt(ax, az, ay, 0.02); if (a === Infinity) return Infinity;
  return Math.max(ay, Math.min(a, ceilAt(cx, cz, ay, 0.02), ceilAt((ax + cx) / 2, (az + cz) / 2, ay, 0.02)) - 0.22);
}
