// Collision boxes made from a placed model's own triangles (src/landmarks.js runs this when a model streams in), so
// every drawn wall, pillar, fence, arch rib or sign stops people, cars, helicopters and bullets, whatever boxes were
// written by hand. The near-vertical triangles are cut into 0.5 m columns, each column keeps the heights its triangles
// cover, and runs of columns with the same heights merge into one oriented box (a straight wall is one box). The columns
// are laid out square to the model's main wall directions (found from the triangles; up to four), so walls at an angle
// to the model's heading merge as well as square ones. Doorways stay open because nothing is drawn in them; a lintel
// over a door becomes a box that starts above head height. Floors and flat roofs make no boxes (you walk on the map's
// ground). Walk-in rooms (halls, house storeys) keep their hand-made walls with their doors: inside a hall's outline
// (and 1 m round it) nothing is generated from its floor to head height, except, in a house with its door leaves known
// (landmarks.js openDoors), the drawn walls that stand from its floor to over your head. Bridges (opt.from) get no boxes from just under
// the deck to that height over it, so the traffic lanes are never walled off.
import { makeBox } from './city/collide.js';

const COL = 0.5; // column size (opt.col: finer for a house whose drawn walls are solid in its rooms, so doorways keep their width)
const A = new Float64Array(30), B = new Float64Array(30);
// keep the part of polygon src (n points of u, v, y) on one side of axis k = lim (dir 1: >=, -1: <=), into dst; returns its size
function clip(src, n, dst, k, lim, dir) {
  let m = 0;
  for (let q = 0; q < n; q++) {
    const a = q * 3, b = ((q + 1) % n) * 3, da = (src[a + k] - lim) * dir, db = (src[b + k] - lim) * dir;
    if (da >= 0) { dst[m * 3] = src[a]; dst[m * 3 + 1] = src[a + 1]; dst[m * 3 + 2] = src[a + 2]; m++; }
    if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); for (let c = 0; c < 3; c++) dst[m * 3 + c] = src[a + c] + (src[b + c] - src[a + c]) * f; m++; }
  }
  return m;
}
const deg90 = (rad) => ((((rad * 180) / Math.PI) % 90) + 90) % 90; // (fractional degrees)
const gap = (p, q) => { const d = Math.abs(p - q) % 90; return Math.min(d, 90 - d); };
// The same as a generator that yields now and then (landmarks.js spreads the work over frames); returns the boxes.
// opt: { x, z, h, y (anchor, heading, base height), halls: [{x, z, w, d, rot, y, y1?}], roads: [[x0, z0, y0, x1, z1, y1, half width]],
//   from (drive-through height), pitch, doors (door leaves left out: [cx, cz, half x, half z, height, base] in the model's
//   axes, cleared to head height), col (column size) }
export function* meshBoxesJob(meshes, opt) {
  // 1. the near-vertical triangles in world offsets from the anchor (x, y, z), and how much wall faces which way
  const tri = [], hist = new Float64Array(90);
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, idx = g.index, e = m.matrixWorld.elements, n = idx ? idx.count : pos.count;
    const W = new Float64Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12] - opt.x; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] - opt.z;
    }
    for (let t = 0; t < n; t += 3) {
      const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, c = (idx ? idx.getX(t + 2) : t + 2) * 3;
      const ax = W[b] - W[a], ay = W[b + 1] - W[a + 1], az = W[b + 2] - W[a + 2], bx = W[c] - W[a], by = W[c + 1] - W[a + 1], bz = W[c + 2] - W[a + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9 || Math.abs(ny) / nl > 0.75) continue; // floors, flat and gently pitched roofs
      const d = deg90(Math.atan2(nz, nx));
      tri.push(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2], d);
      hist[Math.round(d) % 90] += Math.hypot(nx, nz) / 2;
      if (t % 30000 === 29997) yield; // (a big mesh: a breather now and then)
    }
    yield;
  }
  // 2. the main wall directions (mod 90 degrees): the model's heading, plus peaks holding 12 % of the wall area or more
  const tot = hist.reduce((s, v) => s + v, 0) || 1, sm = (k) => { k = Math.round(k) % 90; return hist[(k + 89) % 90] + hist[k] + hist[(k + 1) % 90]; };
  const frames = [deg90(-(opt.h || 0))];
  const peaks = [...Array(90).keys()].filter((k) => sm(k) >= sm((k + 1) % 90) && sm(k) > sm((k + 89) % 90) && sm(k) > 0.12 * tot).sort((p, q) => sm(q) - sm(p));
  for (const k of peaks) {
    if (frames.length >= 4 || !frames.every((f) => gap(f, k) > 6)) continue;
    let sw = 0, sd = 0; // the walls' own angle round the peak (a whole degree off is 0.7 m over a 40 m wall)
    for (let t = 9; t < tri.length; t += 10) { if (gap(tri[t], k) > 1.6) continue; let d = tri[t] - k; if (d > 45) d -= 90; if (d < -45) d += 90; sw += 1; sd += d; }
    frames.push(k + (sw ? sd / sw : 0));
  }
  if (frames.length > 1 && sm(frames[0]) < 0.05 * tot) frames.shift(); // the heading isn't a wall direction of this model
  const own = new Uint8Array(tri.length / 10); // each triangle goes to the frame nearest its own direction
  for (let t = 0; t < own.length; t++) { let b = 0; for (let f = 1; f < frames.length; f++) if (gap(frames[f], tri[t * 10 + 9]) < gap(frames[b], tri[t * 10 + 9])) b = f; own[t] = b; }
  // (opt.col: a second, finer pass for the drawn walls in the rooms of a house with its door leaves known; only the
  // triangles round those rooms)
  const wh = (opt.halls || []).filter((H) => H.walls && !H.ramp), R = wh.reduce((m, H) => Math.max(m, Math.hypot(H.w, H.d) / 2 + 1.5), 0);
  const nearRooms = (o) => wh.some((H) => { const cx = (tri[o] + tri[o + 3] + tri[o + 6]) / 3 + opt.x - H.x, cz = (tri[o + 2] + tri[o + 5] + tri[o + 8]) / 3 + opt.z - H.z; return cx * cx + cz * cz < R * R && Math.max(tri[o + 1], tri[o + 4], tri[o + 7]) > H.y - 0.3 && Math.min(tri[o + 1], tri[o + 4], tri[o + 7]) < H.y + 2.7; });
  const out = [];
  for (let f = 0; f < frames.length; f++) {
    // 3. this frame's triangles cut into columns (u, v in the frame: a wall facing angle phi lines up with heading -phi)
    const h = (-frames[f] * Math.PI) / 180, cols = new Map();
    yield* columnsOf(tri, own, f, h, COL, cols, null);
    out.push(...(yield* columnsToBoxes(cols, h, opt, COL, false)));
    yield;
    if (!opt.col || !wh.length) continue;
    const fine = new Map();
    yield* columnsOf(tri, own, f, h, opt.col, fine, nearRooms);
    out.push(...(yield* columnsToBoxes(fine, h, opt, opt.col, true)));
    yield;
  }
  return out;
}
function* columnsOf(tri, own, f, h, C, cols, keep) {
  const ca = Math.cos(h), sa = Math.sin(h);
  let work = 0;
  for (let t = 0; t < own.length; t++) {
    if (own[t] !== f || (keep && !keep(t * 10))) continue;
    const o = t * 10;
    for (let q = 0; q < 3; q++) { const x = tri[o + q * 3], z = tri[o + q * 3 + 2]; A[q * 3] = x * ca - z * sa; A[q * 3 + 1] = x * sa + z * ca; A[q * 3 + 2] = tri[o + q * 3 + 1]; }
    const P0u = A[0], P0v = A[1], P0y = A[2], P1u = A[3], P1v = A[4], P1y = A[5], P2u = A[6], P2v = A[7], P2y = A[8];
    const i0 = Math.floor(Math.min(P0u, P1u, P2u) / C), i1 = Math.floor(Math.max(P0u, P1u, P2u) / C), j0 = Math.floor(Math.min(P0v, P1v, P2v) / C), j1 = Math.floor(Math.max(P0v, P1v, P2v) / C);
    // the triangle's plane in uv (skip the columns of a long diagonal's bounding box that it doesn't touch)
    const eu = P1u - P0u, ey = P1y - P0y, ev = P1v - P0v, fu = P2u - P0u, fy = P2y - P0y, fv = P2v - P0v;
    const pu = ey * fv - ev * fy, pv = eu * fy - ey * fu, pl = Math.hypot(pu, pv), pd = pu * P0u + pv * P0v, slack = C * 0.5 * (Math.abs(pu) + Math.abs(pv)) + 1e-6 * pl;
    const big = i1 > i0 + 1 || j1 > j0 + 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (big && pl > 1e-9 && Math.abs(pu * (i + 0.5) * C + pv * (j + 0.5) * C - pd) > slack) continue;
      A[0] = P0u; A[1] = P0v; A[2] = P0y; A[3] = P1u; A[4] = P1v; A[5] = P1y; A[6] = P2u; A[7] = P2v; A[8] = P2y;
      let k3 = clip(A, 3, B, 0, i * C, 1); k3 = k3 && clip(B, k3, A, 0, (i + 1) * C, -1); k3 = k3 && clip(A, k3, B, 1, j * C, 1); k3 = k3 && clip(B, k3, A, 1, (j + 1) * C, -1);
      work++;
      if (!k3) continue;
      let y0 = Infinity, y1 = -Infinity; for (let q = 0; q < k3; q++) { const y = A[q * 3 + 2]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const key = (i + 32768) * 65536 + j + 32768; let c = cols.get(key); if (!c) cols.set(key, (c = []));
      c.push(y0, y1);
    }
    if (work > 4000) { work = 0; yield; }
  }
}
// 4. per column: merge the height ranges, cut out the bridge deck band and the walk-in rooms' doorway level, keep the ones
// that matter; then merge columns into boxes (strips along u with the same heights, then strips of the same span along v)
function* columnsToBoxes(cols, h, opt, C, fine) { // (a generator too: a big model has tens of thousands of columns)
  const ca = Math.cos(h), sa = Math.sin(h), base = opt.y, mh = opt.h || 0;
  const halls = (opt.halls || []).map((H) => {
    const dx = H.x - opt.x, dz = H.z - opt.z, r = (H.rot || 0) - h;
    return { u: dx * ca - dz * sa, v: dx * sa + dz * ca, c: Math.cos(r), s: Math.sin(r), hw: H.w / 2 + (H.ramp ? 0.2 : 1), hd: H.d / 2 + (H.ramp ? 0.2 : 1), y0: H.y - 0.3, y1: (H.y1 ?? H.y) + 2.7, fy: H.y, walls: H.walls && !H.ramp, pad: !H.ramp };
  });
  // road pieces by 8 m square (world offsets from the anchor), for the carriageway test below
  const RB = new Map();
  for (const r of opt.roads || []) {
    const a0 = Math.floor((Math.min(r[0], r[3]) - opt.x - r[6]) / 8), a1 = Math.floor((Math.max(r[0], r[3]) - opt.x + r[6]) / 8), b0 = Math.floor((Math.min(r[1], r[4]) - opt.z - r[6]) / 8), b1 = Math.floor((Math.max(r[1], r[4]) - opt.z + r[6]) / 8);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const k = a * 100000 + b; if (!RB.has(k)) RB.set(k, []); RB.get(k).push(r); }
  }
  const cut = (runs, lo, hi) => { const o = []; for (const [a, b] of runs) { if (b <= lo || a >= hi) o.push([a, b]); else { if (a < lo) o.push([a, lo]); if (b > hi) o.push([hi, b]); } } return o; };
  const runsOf = new Map();
  let work = 0;
  for (const [key, c] of cols) {
    if (++work > 1500) { work = 0; yield; }
    const i = Math.floor(key / 65536) - 32768, j = (key % 65536) - 32768, cu = (i + 0.5) * C, cv = (j + 0.5) * C;
    const iv = []; for (let k = 0; k < c.length; k += 2) iv.push([c[k], c[k + 1]]);
    iv.sort((a, b) => a[0] - b[0]);
    let runs = [];
    for (const r of iv) { const L = runs[runs.length - 1]; if (L && r[0] <= L[1] + 0.8) L[1] = Math.max(L[1], r[1]); else runs.push([r[0], r[1]]); }
    // kerbs, slab edges and trim go; the rest is rounded so more neighbouring columns match and merge (half metres low
    // down, 2 m high up where only helicopters, planes and bullets meet it): the bottom up near head height (a lintel stays
    // over your head) and down higher up (an awning, a roof edge),
    // or down past the ground when it's near the base (slopes); the top up. The cuts below come after, so they're exact.
    // (overhead, an awning or a roof's edge counts however thin: nobody walks there and nothing gets stuck on it)
    // (and anything that ends under 0.25 m over the base: a slab's skirt below the ground, like a driveway's, whose top
    // rounded up to the next metre walled the slab in; Dain 2026-12-14, "it won't let you walk on the driveway")
    runs = runs.filter(([a, b]) => b - a >= (a > base + 2.2 ? 0.02 : 0.4) && b > base + 0.25).map(([a, b]) => {
      const q = a > base + 10 ? 2 : 0.5;
      return [a < base + 0.6 && !opt.from ? Math.min(a, base - 3) : a > base + 2.7 ? Math.max(base + 2.5, Math.floor(a / q) * q) : Math.min(Math.ceil(a / q) * q, Math.floor(b / q) * q), b > base + 10 ? Math.ceil(b / 2) * 2 : Math.ceil(b)];
    }).filter(([a, b]) => b > a);
    if (opt.from) { // a bridge: its deck is at base, pitched along the model's forward axis (from under its slab up)
      const wx = cu * ca + cv * sa, wz = -cu * sa + cv * ca, deck = base + (wx * Math.sin(mh) + wz * Math.cos(mh)) * Math.tan(opt.pitch || 0);
      runs = cut(runs, deck - 2, deck + opt.from);
    }
    if (RB.size) { // on a street: clear from under the road to 4.6 m over it (a lorry), the model's bridge deck or not
      const wx = cu * ca + cv * sa, wz = -cu * sa + cv * ca;
      for (const r of RB.get(Math.floor(wx / 8) * 100000 + Math.floor(wz / 8)) || []) {
        const px = r[3] - r[0], pz = r[4] - r[1], l2 = px * px + pz * pz || 1, t = Math.max(0, Math.min(1, ((wx + opt.x - r[0]) * px + (wz + opt.z - r[1]) * pz) / l2));
        if (Math.hypot(r[0] + px * t - wx - opt.x, r[1] + pz * t - wz - opt.z) > r[6]) continue;
        const y = r[2] + (r[5] - r[2]) * t; runs = cut(runs, y - 0.3, y + 4.6);
      }
    }
    const inH = halls.filter((H) => { const du = cu - H.u, dv = cv - H.v, lu = du * H.c - dv * H.s, lv = du * H.s + dv * H.c; return Math.abs(lu) <= H.hw && Math.abs(lv) <= H.hd; });
    // the fine pass (a house whose door leaves are left out of the model) puts back, in its rooms' band, the drawn walls
    // that stand from the floor to over your head; furniture, railings, sills and the like still go, stairs always clear
    if (fine) { const all = runs; runs = []; for (const H of inH) if (H.walls) for (const r of all) if (r[0] <= H.fy + 0.35 && r[1] >= H.fy + 1.9) runs.push([Math.max(r[0], H.y0), Math.min(r[1], H.y1)]); runs = runs.sort((p, q) => p[0] - q[0]).reduce((m, r) => { const L = m[m.length - 1]; if (L && r[0] <= L[1]) L[1] = Math.max(L[1], r[1]); else m.push(r); return m; }, []); }
    // (round a hall, not in it: a porch railing or low wall right by the house, standing from the floor to waist height, stays; the
    // metre next to the wall used to be open, a way through between the railing and the house)
    const low = fine || !inH.length || opt.from ? [] : runs.filter(([a, b]) => inH.every((H) => !H.pad || (a <= H.fy + 0.35 && b >= H.fy + 0.6 && b <= H.fy + 1.95 && (Math.abs((cu - H.u) * H.c - (cv - H.v) * H.s) > H.hw - 0.6 || Math.abs((cu - H.u) * H.s + (cv - H.v) * H.c) > H.hd - 0.6))) && inH.some((H) => H.pad));
    for (const H of inH) if (!fine || !H.walls) runs = cut(runs, H.y0, H.y1);
    if (low.length) runs = runs.concat(low).sort((p, q) => p[0] - q[0]).reduce((m, r) => { const L = m[m.length - 1]; if (L && r[0] <= L[1]) L[1] = Math.max(L[1], r[1]); else m.push([...r]); return m; }, []);
    if (opt.doors) { // a doorway whose leaf is left out of the model (landmarks.js openDoors): clear to head height, frame and all
      const wx = cu * ca + cv * sa + opt.x, wz = -cu * sa + cv * ca + opt.z;
      for (const [dx0, dz0, hx, hz, dh, up, t = 0] of opt.doors) {
        const c2 = Math.cos(mh + t), s2 = Math.sin(mh + t), dx = wx - dx0, dz = wz - dz0, lu = dx * c2 - dz * s2, lv = dx * s2 + dz * c2, pad = C / 2 + 0.3;
        if (Math.abs(lu) <= hx + pad && Math.abs(lv) <= hz + pad) runs = cut(runs, base + up - 0.3, base + up + Math.min(dh, 2.2));
      }
    }
    const keep = [];
    for (const [a, b] of runs) if (b - a >= 0.1) keep.push(a, b);
    if (keep.length) runsOf.set(key, keep.join(','));
  }
  const byRow = new Map();
  for (const [key, r] of runsOf) { const i = Math.floor(key / 65536) - 32768, j = (key % 65536) - 32768; if (!byRow.has(j)) byRow.set(j, []); byRow.get(j).push([i, r]); }
  let open = new Map(); const rects = [];
  for (const j of [...byRow.keys()].sort((a, b) => a - b)) {
    const row = byRow.get(j).sort((a, b) => a[0] - b[0]), strips = [];
    for (const [i, r] of row) { const s = strips[strips.length - 1]; if (s && s.i1 === i - 1 && s.r === r) s.i1 = i; else strips.push({ i0: i, i1: i, r }); }
    const next = new Map();
    for (const s of strips) {
      const k = `${s.i0}|${s.i1}|${s.r}`, o = open.get(k);
      if (o && o.j1 === j - 1) { o.j1 = j; next.set(k, o); open.delete(k); } else next.set(k, { ...s, j0: j, j1: j });
    }
    for (const o of open.values()) rects.push(o);
    open = next;
  }
  for (const o of open.values()) rects.push(o);
  const out = [], ux = ca, uz = -sa;
  for (const o of rects) {
    const u = ((o.i0 + o.i1 + 1) / 2) * C, v = ((o.j0 + o.j1 + 1) / 2) * C;
    let hu = ((o.i1 - o.i0 + 1) / 2) * C, hv = ((o.j1 - o.j0 + 1) / 2) * C;
    // (fine columns: a thin wall piece 0.15 m shorter at both ends, as the hand-made ones, so a drawn doorway is a little
    // wider than drawn for the 0.4 m body; the gaps this leaves at corners and between pieces are far too small to pass)
    if (fine && Math.min(hu, hv) <= 0.2) { if (hu > hv && hu > 0.3) hu -= 0.15; else if (hv > hu && hv > 0.3) hv -= 0.15; }
    const x = opt.x + u * ca + v * sa, z = opt.z - u * sa + v * ca, r = o.r.split(',').map(Number);
    for (let k = 0; k < r.length; k += 2) { const b = makeBox(x, z, ux, uz, hu, hv, r[k], r[k + 1] - r[k]); b.gen = true; if (r[k] > opt.y + 2) b.high = true; out.push(b); }
  }
  return out;
}
