// Bridge deck profiles: the height of every bridge deck along its length, worked out per bridge (a connected set of
// OSM bridge=yes edges, so a viaduct split into many ways, or an interchange's ramps, are solved together).
// Shared by build-map.mjs (a fresh build) and fix-bridges.mjs (which post-processes an existing data/ folder).
//
// The old per-edge rule (each edge an S-curve between its end heights plus a parabolic hump) made decks wave up and
// down at every OSM node, spike over short pieces and climb 30-70% grades onto overpasses. Here a bridge is one
// smooth line instead:
//   - its ends (nodes shared with a normal road) stay on the ground the road arrives on, so nothing steps;
//   - it stays at least CLEAR metres over the water (by the width of the water crossed: navigation spans over the
//     Mississippi, the Rock River and the sloughs, a creek), 5 m + the slab over a road it crosses and 7 m + the slab
//     over a railway (and over the deck of a lower bridge, by OSM layer);
//   - between those it climbs no steeper than the class's design grade (4.5% interstates ... 8% side streets), more
//     only where the ends are too close to make the clearance otherwise;
//   - over plain ground it spans straight between its ends (never dipping into a valley), then the whole line is
//     smoothed into vertical curves.
// The result is a list of heights per edge at even spacing (edge.prof, read by src/city/data.js edgeY), and the
// heights of the nodes inside a bridge.

export const WATER_Y = -0.15; // src/city/data.js
export const DECK_T = { motor: 1.8, trunk: 1.6, primary: 1.3, secondary: 1.1 }; // slab depth under the road (src/city/tile.js)
export const deckT = (cls) => DECK_T[cls] || 0.9;
export const GRADE = { motor: 0.045, trunk: 0.05, primary: 0.05, secondary: 0.06, tertiary: 0.06 }; // else 0.08
export const ROAD_CLEAR = 5.0, RAIL_CLEAR = 7.0; // to the underside of the slab
const STEP = 4; // sample spacing (m)
export const PROF_STEP = 8; // output spacing (m)

// Clearance over water (deck top over the water plane), by how far the water runs on either side of the deepest point
// (half its width along the bridge). Over a wide river the clearance builds up from each shore (from (shore) m at the
// water's edge, (per) m more per metre out), so the deck rises in a long arch instead of standing at full height from
// the bank. Never less than the slab plus BOAT_ROOM: a boat or a swimmer passes under every deck over water (the game
// takes a deck whose slab clears you by 2.2 m as a roof, src/city/data.js HEADROOM; less is a wall across the water).
// Before, a creek got 3 m to the deck top, which left I-80's slab 1.05 m over the Hennepin Canal at Colona.
export const BOAT_ROOM = 2.8;
export function waterClear(cls, name, half, out = Infinity) {
  const big = cls === 'motor' || cls === 'trunk' || cls === 'primary', floor = deckT(cls) + BOAT_ROOM;
  if (half >= 150) return Math.max(floor, Math.min(/Government/i.test(name) ? 8 : big ? 18 : 12, 6 + 0.06 * out)); // the Mississippi's navigation channel
  if (half >= 30) return Math.max(floor, Math.min(big ? 9 : 6.5, 3 + 0.08 * out)); // the Rock River, the sloughs, wide creeks
  return Math.max(floor, 3); // a creek
}
// Fixed deck heights where a landmark model sits on the deck: the I-74 twin arches' main span (src/landmarks.js
// initModels: centre x 5501, z 455, 242 m between the springings, piers 17.5 m under the deck reach the water).
export const KNOWN = [{ name: 'I-74 main span', x: 5501, z: 455, r: 140, y: WATER_Y + 18 }];

// nodes: Map id -> {x, z, y}; edges: [{id, a, b, cls, width, pts: [x, z, ...], bridge, layer, name, flags}]
// ground(x, z) -> metres or null; rails: [[x, z, ...], ...] (tracks at ground height)
// Returns {prof: Map(edge id -> [y, ...] at even spacing from a to b), nodeY: Map(node id -> y), report: [...]}
export function solveBridges({ nodes, edges, ground, rails = [], debug = null, liftEnds = true }) { // lift false: the ends stay on the ground as it is (the last pass, once the embankments are in)
  const gnd = (x, z) => ground(x, z) ?? 0;
  const byId = new Map(edges.map((e) => [e.id, e]));
  for (const e of edges) if (e.len === undefined) { let l = 0; for (let i = 2; i < e.pts.length; i += 2) l += Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1]); e.len = l; }
  const adj = new Map(); for (const e of edges) for (const k of [e.a, e.b]) { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(e); }
  // old heights (to tell which of two equal-layer bridges is on top)
  const oldY = (e, k) => { const ya = nodes.get(e.a).y, yb = nodes.get(e.b).y; return ya + (yb - ya) * k * k * (3 - 2 * k) + (e.rise || 0) * 4 * k * (1 - k); };
  // ---- segment grid of every road and track (for what passes under a bridge) ----
  const SG = 50, grid = new Map(), segs = [];
  const addSeg = (kind, ref, ax, az, bx, bz, w) => {
    const si = segs.length; segs.push({ kind, ref, ax, az, bx, bz, w });
    for (let gx = Math.floor(Math.min(ax, bx) / SG); gx <= Math.floor(Math.max(ax, bx) / SG); gx++) for (let gz = Math.floor(Math.min(az, bz) / SG); gz <= Math.floor(Math.max(az, bz) / SG); gz++) { const k = gx * 100000 + gz; let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(si); }
  };
  for (const e of edges) { if (e.flags & 1) continue; for (let i = 2; i < e.pts.length; i += 2) addSeg('road', e, e.pts[i - 2], e.pts[i - 1], e.pts[i], e.pts[i + 1], e.width); }
  for (const t of rails) for (let i = 2; i < t.length; i += 2) addSeg('rail', null, t[i - 2], t[i - 1], t[i], t[i + 1], 4);
  // ---- components ----
  const comps = [], compOf = new Map();
  for (const e of edges) {
    if (!e.bridge || e.flags & 1 || compOf.has(e.id)) continue;
    const c = { edges: [], i: comps.length }, st = [e]; compOf.set(e.id, c);
    while (st.length) { const q = st.pop(); c.edges.push(q); for (const k of [q.a, q.b]) for (const o of adj.get(k)) if (o.bridge && !(o.flags & 1) && !compOf.has(o.id)) { compOf.set(o.id, c); st.push(o); } }
    comps.push(c);
  }
  // ---- per component: samples, crossings ----
  for (const c of comps) {
    const S = []; // {x, z, s, e, nb: [[j, w]]}
    const nodeS = new Map();
    const ns = (k) => { if (!nodeS.has(k)) { const n = nodes.get(k); nodeS.set(k, S.length); S.push({ x: n.x, z: n.z, node: k, nb: [] }); } return nodeS.get(k); };
    c.eS = new Map(); // edge id -> [[sample, s], ...]
    for (const e of c.edges) {
      const list = [[ns(e.a), 0]]; let acc = 0;
      for (let i = 2; i < e.pts.length; i += 2) {
        const ax = e.pts[i - 2], az = e.pts[i - 1], bx = e.pts[i], bz = e.pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / STEP));
        for (let k = 1; k <= n; k++) {
          if (i === e.pts.length - 2 && k === n) break;
          S.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, nb: [], e: e.id }); list.push([S.length - 1, acc + L * k / n]);
        }
        acc += L;
      }
      list.push([ns(e.b), e.len]);
      for (let i = 1; i < list.length; i++) { const w = Math.max(0.01, list[i][1] - list[i - 1][1]); S[list[i - 1][0]].nb.push([list[i][0], w]); S[list[i][0]].nb.push([list[i - 1][0], w]); }
      c.eS.set(e.id, list);
    }
    c.S = S; c.nodeS = nodeS;
    c.cls = c.edges.reduce((best, e) => (GRADE[e.cls] !== undefined && (GRADE[best] === undefined || GRADE[e.cls] < GRADE[best]) ? e.cls : best), c.edges[0].cls);
    c.layer = Math.max(...c.edges.map((e) => e.layer || 0));
    c.name = [...new Set(c.edges.map((e) => e.name || e.ref).filter(Boolean))].join(' / ') || c.edges[0].cls;
    // what crosses under (or over) it
    c.cross = [];
    const mine = new Set(c.edges.map((e) => e.id)), touch = new Set(); for (const e of c.edges) for (const k of [e.a, e.b]) for (const o of adj.get(k)) touch.add(o.id);
    for (const e of c.edges) {
      const list = c.eS.get(e.id);
      for (let i = 1; i < list.length; i++) {
        const A = S[list[i - 1][0]], B = S[list[i][0]], seen = new Set();
        for (let gx = Math.floor(Math.min(A.x, B.x) / SG); gx <= Math.floor(Math.max(A.x, B.x) / SG); gx++) for (let gz = Math.floor(Math.min(A.z, B.z) / SG); gz <= Math.floor(Math.max(A.z, B.z) / SG); gz++) for (const si of grid.get(gx * 100000 + gz) || []) {
          if (seen.has(si)) continue; seen.add(si);
          const o = segs[si]; if (o.kind === 'road' && (mine.has(o.ref.id) || touch.has(o.ref.id))) continue;
          const den = (B.x - A.x) * (o.bz - o.az) - (B.z - A.z) * (o.bx - o.ax); if (Math.abs(den) < 1e-9) continue;
          const u = ((o.ax - A.x) * (o.bz - o.az) - (o.az - A.z) * (o.bx - o.ax)) / den, v = ((o.ax - A.x) * (B.z - A.z) - (o.az - A.z) * (B.x - A.x)) / den;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
          if (c.cross.some((q) => q.ref === o.ref && q.kind === o.kind && Math.hypot(q.x - x, q.z - z) < 8)) continue;
          const l1 = Math.hypot(B.x - A.x, B.z - A.z) || 1, l2 = Math.hypot(o.bx - o.ax, o.bz - o.az) || 1, sin = Math.abs(den) / (l1 * l2);
          if (sin < 0.25) continue; // running alongside (a track on the same bridge, a frontage road), not passing under
          let vs = 0; if (o.kind === 'road') { const p = o.ref.pts; for (let m = 2; m < p.length; m += 2) { const ll = Math.hypot(p[m] - p[m - 2], p[m + 1] - p[m - 1]); if (p[m - 2] === o.ax && p[m - 1] === o.az && p[m] === o.bx && p[m + 1] === o.bz) { vs += v * ll; break; } vs += ll; } }
          c.cross.push({ kind: o.kind, ref: o.ref, x, z, sin, seg: si, k: o.kind === 'road' ? vs / (o.ref.len || 1) : 0, myE: e, myK: (list[i - 1][1] + (list[i][1] - list[i - 1][1]) * u) / (e.len || 1) });
        }
      }
    }
  }
  // which bridge is over which: higher OSM layer, else the one that was higher before
  const above = new Map(comps.map((c) => [c, new Set()])); // c -> comps that must be solved first (they're under c)
  for (const c of comps) for (const q of c.cross) {
    if (q.kind !== 'road' || !q.ref.bridge || q.ref.flags & 1) continue;
    const o = compOf.get(q.ref.id); if (!o || o === c) continue;
    const myL = q.myE.layer || 0, oL = q.ref.layer || 0;
    const over = myL !== oL ? myL > oL : oldY(q.myE, q.myK) >= oldY(q.ref, q.k);
    q.under = over ? o : null; q.over = !over;
    if (over) above.get(c).add(o);
  }
  const order = [], state = new Map();
  const visit = (c) => { if (state.get(c) === 2) return; if (state.get(c) === 1) return; state.set(c, 1); for (const o of above.get(c)) visit(o); state.set(c, 2); order.push(c); };
  for (const c of comps) visit(c);
  // ---- solve ----
  const prof = new Map(), nodeY = new Map(), report = [];
  const solvedY = new Map(); // edge id -> fn(k) for solved bridges
  const push = (h, d, i) => { h.push([d, i]); let j = h.length - 1; while (j > 0) { const p = (j - 1) >> 1; if (h[p][0] <= h[j][0]) break; [h[p], h[j]] = [h[j], h[p]]; j = p; } };
  const pop = (h) => { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let j = 0; for (;;) { const l = 2 * j + 1, r = l + 1; let m = j; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === j) break; [h[m], h[j]] = [h[j], h[m]]; j = m; } } return top; };
  const lifts = []; // [x, z, y, half width, [no-lift segments], a bridge end] approach roads raised onto embankments
  // output: per edge, heights every PROF_STEP m (and the bridge's own nodes)
  const emit = (c, y) => {
    for (const e of c.edges) {
      const list = c.eS.get(e.id), m = Math.max(1, Math.round(e.len / PROF_STEP)), out = [];
      for (let k = 0; k <= m; k++) {
        const s = (e.len * k) / m; let j = 1; while (j < list.length - 1 && list[j][1] < s) j++;
        const [i0, s0] = list[j - 1], [i1, s1] = list[j], f = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
        out.push(Math.round((y[i0] + (y[i1] - y[i0]) * Math.max(0, Math.min(1, f))) * 100) / 100);
      }
      prof.set(e.id, out);
      solvedY.set(e.id, (k) => profY(out, k));
    }
    for (const [k, i] of c.nodeS) nodeY.set(k, Math.round(y[i] * 100) / 100);
  };
  for (const c of order) {
    const S = c.S, nB = S.length; // bridge samples first, then the approach samples
    for (const p of S) { p.g = gnd(p.x, p.z); p.L = p.g; }
    // ---- approaches: from a bridge end with one road going on, follow that road back up to EXT m (through plain
    // bends, not junctions or other bridges). Those samples may rise over their ground (an embankment: the terrain
    // under the road is lifted to match) where the clearance needs more height than the ends alone allow.
    const EXT = c.cls === 'motor' || c.cls === 'trunk' ? 260 : 140, fixedEnds = new Map();
    const inComp = new Set(c.edges.map((e) => e.id));
    for (const [k, i] of c.nodeS) {
      const ad = adj.get(k), roads = ad.filter((o) => !inComp.has(o.id));
      if (!roads.length) continue; // a loose end (a dock, the map edge): held by the other end
      const endY = S[i].g >= WATER_Y + 0.3 ? S[i].g : Math.max(S[i].g, nodes.get(k).y);
      if (!liftEnds || roads.length > 1 || roads[0].bridge || roads[0].flags & 1) { fixedEnds.set(i, endY); continue; } // a junction at the end
      let o = roads[0], from = k, prev = i, acc = 0, guard = 0;
      for (;;) {
        const fwd = o.a === from, P = o.pts, np = P.length / 2, pts = [];
        for (let m = 0; m < np; m++) { const q = fwd ? m : np - 1 - m; pts.push([P[q * 2], P[q * 2 + 1]]); }
        let stop = false;
        for (let m = 1; m < pts.length && !stop; m++) {
          const [ax, az] = pts[m - 1], [bx, bz] = pts[m], L = Math.hypot(bx - ax, bz - az), nn = Math.max(1, Math.ceil(L / STEP));
          for (let q = 1; q <= nn; q++) {
            const d = L * q / nn; if (acc + d > EXT) { stop = true; break; }
            const x = ax + (bx - ax) * q / nn, z = az + (bz - az) * q / nn, j = S.length;
            S.push({ x, z, nb: [[prev, L / nn]], ext: true, w: o.width, g: gnd(x, z) }); S[j].L = S[j].g; S[prev].nb.push([j, L / nn]); prev = j;
            if (m === pts.length - 1 && q === nn) S[j].node = fwd ? o.b : o.a;
          }
          if (!stop) acc += L;
        }
        if (stop) { fixedEnds.set(prev, S[prev].g); break; }
        const far = fwd ? o.b : o.a, nx = (adj.get(far) || []).filter((q) => q !== o);
        if (nx.length !== 1 || nx[0].bridge || nx[0].flags & 1 || ++guard > 30) { fixedEnds.set(prev, S[prev].g); break; }
        from = far; o = nx[0];
      }
    }
    if (!fixedEnds.size) for (const [k, i] of c.nodeS) if (adj.get(k).length === 1) fixedEnds.set(i, Math.max(S[i].g, Math.min(nodes.get(k).y, WATER_Y + 1)));
    if (!fixedEnds.size) { const i = c.nodeS.values().next().value; fixedEnds.set(i, Math.max(S[i].g, nodes.get(S[i].node).y)); }
    const n = S.length;
    // ---- wet stretches: how far each wet sample is from dry ground, and the deepest point of its stretch ----
    const dW = new Float64Array(n).fill(Infinity); const heap = [];
    const wet = (p) => !p.ext && p.g < -0.6;
    for (let i = 0; i < n; i++) if (!wet(S[i])) { dW[i] = 0; push(heap, 0, i); }
    while (heap.length) { const [d, i] = pop(heap); if (d > dW[i]) continue; for (const [j, w] of S[i].nb) if (d + w < dW[j]) { dW[j] = d + w; push(heap, d + w, j); } }
    const reg = new Int32Array(n).fill(-1), regMax = [];
    for (let i = 0; i < n; i++) { if (!wet(S[i]) || reg[i] >= 0) continue; const r = regMax.length; let m = 0; const st = [i]; reg[i] = r; while (st.length) { const q = st.pop(); m = Math.max(m, dW[q] === Infinity ? 1e4 : dW[q]); for (const [j] of S[q].nb) if (reg[j] < 0 && wet(S[j])) { reg[j] = r; st.push(j); } } regMax.push(m); }
    for (let i = 0; i < n; i++) if (reg[i] >= 0) { const e = byId.get(S[i].e) || c.edges[0]; S[i].L = Math.max(S[i].L, WATER_Y + waterClear(e.cls, e.name, regMax[reg[i]], dW[i])); }
    for (const K of KNOWN) for (let i = 0; i < nB; i++) if (Math.hypot(S[i].x - K.x, S[i].z - K.z) < K.r) S[i].L = Math.max(S[i].L, K.y);
    // ---- roads, railways and lower decks underneath ----
    const T = deckT(c.cls), noLift = [];
    // the most height the deck can get anywhere (12% from the fixed ends): a road crossing too close to an end at grade
    // (OSM's bridge way overlapping a street at the abutment) is taken as level with it, not as passing under
    const U12 = new Float64Array(n).fill(Infinity); { const h = []; for (const [i, yy] of fixedEnds) { U12[i] = yy; push(h, yy, i); } while (h.length) { const [yy, i] = pop(h); if (yy > U12[i]) continue; for (const [j, w] of S[i].nb) if (yy + 0.12 * w < U12[j]) { U12[j] = yy + 0.12 * w; push(h, U12[j], j); } } }
    c.atGrade = [];
    const dFix = new Float64Array(n).fill(Infinity); { const h = []; for (const [i] of fixedEnds) { dFix[i] = 0; push(h, 0, i); } while (h.length) { const [dd, i] = pop(h); if (dd > dFix[i]) continue; for (const [j, w] of S[i].nb) if (dd + w < dFix[j]) { dFix[j] = dd + w; push(h, dFix[j], j); } } }
    for (const q of c.cross) {
      if (q.over) continue;
      let below, clr = ROAD_CLEAR, w;
      if (q.kind === 'rail') { below = gnd(q.x, q.z); clr = RAIL_CLEAR; w = 4; }
      else if (q.ref.bridge) { const f = solvedY.get(q.ref.id); below = f ? f(q.k) : oldY(q.ref, q.k); w = q.ref.width; }
      else { below = gnd(q.x, q.z); w = q.ref.width; if (q.ref.cls === 'track' || q.ref.cls === 'service') clr = 4.2; }
      const need = below + clr + T, o = segs[q.seg], half = w / 2 + 1.5;
      const ox = o.bx - o.ax, oz = o.bz - o.az, ol2 = ox * ox + oz * oz || 1, foot = [];
      for (let i = 0; i < nB; i++) { // every deck sample over the other road's footprint
        const p = S[i]; if (Math.abs(p.x - q.x) > 70 || Math.abs(p.z - q.z) > 70) continue;
        const t = ((p.x - o.ax) * ox + (p.z - o.az) * oz) / ol2, d = Math.hypot(o.ax + ox * t - p.x, o.az + oz * t - p.z);
        if (d <= half) foot.push(i);
      }
      q.need = need;
      if (foot.some((i) => need > U12[i] + 1 && dFix[i] < 16 && Math.abs(U12[i] - 0.12 * dFix[i] - below) < 1.2)) { // level with it: the deck stays on that road's surface across it
        q.atGrade = true; c.atGrade.push([Math.round(q.x), Math.round(q.z)]);
        for (const i of foot) fixedEnds.set(i, Math.max(S[i].g, below));
        continue;
      }
      noLift.push([o.ax, o.az, o.bx, o.bz, w / 2 + 1, q.kind === 'rail']);
      for (const i of foot) S[i].L = Math.max(S[i].L, need);
    }
    const isA = fixedEnds;
    const dist = (src, ok) => { const d = new Float64Array(n).fill(Infinity), h = []; for (const i of src) { d[i] = 0; push(h, 0, i); } while (h.length) { const [dd, i] = pop(h); if (dd > d[i]) continue; for (const [j, w] of S[i].nb) if (ok(j) && dd + w < d[j]) { d[j] = dd + w; push(h, dd + w, j); } } return d; };
    const ends = [...c.nodeS.entries()].filter(([k]) => adj.get(k).some((o) => !inComp.has(o.id)) || adj.get(k).length === 1).map(([, i]) => i);
    const dE = ends.map((i) => dist([i], (j) => j < nB));
    const envelope = (g) => {
      // U: as high as the grade allows from the fixed ends; Lo: as low as the grade allows under the clearances
      const U = new Float64Array(n).fill(Infinity), Lo = new Float64Array(n).fill(-Infinity), h1 = [], h2 = [];
      for (const [i, y] of isA) { U[i] = y; push(h1, y, i); }
      while (h1.length) { const [y, i] = pop(h1); if (y > U[i]) continue; for (const [j, w] of S[i].nb) if (y + g * w < U[j]) { U[j] = y + g * w; push(h1, U[j], j); } }
      for (let i = 0; i < n; i++) if (S[i].L > S[i].g + 0.01) { Lo[i] = S[i].L; push(h2, -Lo[i], i); } // only real clearances spread
      while (h2.length) { const [ny, i] = pop(h2); const y = -ny; if (y < Lo[i]) continue; for (const [j, w] of S[i].nb) if (y - g * w > Lo[j]) { Lo[j] = y - g * w; push(h2, -Lo[j], j); } }
      // approaches and the bridge ends: on their ground unless the clearance needs them up
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) y[i] = isA.has(i) ? isA.get(i) : Math.max(S[i].g, Math.min(U[i], Lo[i]));
      // the deck: a straight span between its ends (inverse-distance blend: plain interpolation on a simple bridge)
      for (let i = 0; i < nB; i++) {
        if (isA.has(i) || ends.includes(i)) continue;
        let s = 0, w = 0, hit = null; ends.forEach((ei, a) => { const d = dE[a][i]; if (d < 0.01) hit = y[ei]; else if (d < Infinity) { s += y[ei] / d; w += 1 / d; } });
        const base = hit ?? (w ? s / w : S[i].g);
        y[i] = Math.max(S[i].g, Math.min(U[i], Math.max(base, Lo[i])));
      }
      let short = 0; for (let i = 0; i < n; i++) if (S[i].L > S[i].g + 0.01) short = Math.max(short, S[i].L - y[i]);
      return { y, U, Lo, short };
    };
    const g0 = GRADE[c.cls] ?? 0.08;
    let g = g0, best = envelope(g);
    while (best.short > 0.3 && g < 0.12) { g = Math.min(0.12, g * 1.3); best = envelope(g); }
    const y = best.y;
    // vertical curves: relax toward the neighbours, keep the fixed ends, the grade cap and the clearances. Approach
    // samples the clearance doesn't need stay on their ground.
    const L = S.map((p) => p.L), y2 = new Float64Array(n), pin = (i) => isA.has(i) || (S[i].ext && best.Lo[i] <= S[i].g + 0.05);
    for (let it = 0; it < 90; it++) {
      for (let i = 0; i < n; i++) { if (pin(i)) { y2[i] = y[i]; continue; } let s = 0, w = 0; for (const [j, ww] of S[i].nb) { s += y[j] / ww; w += 1 / ww; } y2[i] = 0.5 * y[i] + 0.5 * (w ? s / w : y[i]); }
      for (let i = 0; i < n; i++) y[i] = pin(i) ? y2[i] : Math.max(S[i].g, Math.min(Math.max(best.U[i] + 0.5, S[i].g), Math.max(y2[i], Math.min(L[i], best.U[i]))));
    }
    // embankments: approach samples (and the bridge's own end points) that ended up over their ground
    for (let i = 0; i < n; i++) if ((S[i].ext || ends.includes(i)) && y[i] > S[i].g + 0.05) lifts.push([S[i].x, S[i].z, y[i], (S[i].w || c.edges[0].width) / 2 + 1.5, noLift, !S[i].ext]);
    for (let i = nB; i < n; i++) if (S[i].node !== undefined && y[i] > S[i].g + 0.05) nodeY.set(S[i].node, Math.round(y[i] * 100) / 100);
    if (debug && debug(c)) { // walk each chain from a fixed end, printing distance, height, ground, need
      console.log(c.name, 'g', g, 'fixed', [...isA].map(([i, yy]) => `${i}:${yy.toFixed(1)}`).join(' '));
      for (const q of c.cross) console.log('  cross', q.kind, q.ref ? `${q.ref.id} ${q.ref.cls} "${q.ref.name}" bridge=${q.ref.bridge}` : '', Math.round(q.x), Math.round(q.z), 'sin', q.sin.toFixed(2), q.over ? 'OVER' : 'need ' + q.need?.toFixed(1));
      const seen = new Set();
      for (const [i0] of isA) { let i = i0, d = 0, line = ''; while (i !== undefined && !seen.has(i)) { seen.add(i); if (Math.round(d) % 16 < 4) line += ` ${Math.round(d)}${S[i].ext ? 'e' : ''}:${y[i].toFixed(1)}/${S[i].g.toFixed(1)}${S[i].L > S[i].g + 0.05 ? '^' + S[i].L.toFixed(1) : ''}`; const nx = S[i].nb.find(([j]) => !seen.has(j)); if (!nx) break; d += nx[1]; i = nx[0]; } console.log(line); }
    }
    emit(c, y);
    c.y = y; c.dEnd = dist([...isA.keys()], () => true);
    let worst = 0; for (let i = 0; i < n; i++) if (L[i] > S[i].g + 0.01) worst = Math.max(worst, L[i] - y[i]);
    let maxG = 0, lift = 0; for (let i = 0; i < n; i++) { if (S[i].ext || ends.includes(i)) lift = Math.max(lift, y[i] - S[i].g); if (i < nB) for (const [j, w] of S[i].nb) if (j < nB && w > 1) maxG = Math.max(maxG, Math.abs(y[j] - y[i]) / w); }
    report.push({ atGrade: c.atGrade.length ? c.atGrade : undefined, lift: Math.round(lift * 10) / 10, g: g0 === g ? undefined : Math.round(g * 1000) / 10, name: c.name, cls: c.cls, edges: c.edges.length, len: Math.round(c.edges.reduce((s, e) => s + e.len, 0)), top: Math.round(Math.max(...y) * 10) / 10, grade: Math.round(maxG * 1000) / 10, short: Math.round(worst * 10) / 10, at: [Math.round(S[0].x), Math.round(S[0].z)], under: c.cross.filter((q) => !q.over).length });
  }
  // twin decks: two one-way carriageways side by side (Centennial, I-74, I-80 ...) are separate bridges in OSM and
  // were solved apart; away from their ends the lower one comes up to the higher, so they stand level side by side
  const tg = new Map(), TG = 30;
  for (const c of comps) { if (!c.y) continue; for (const e of c.edges) { const list = c.eS.get(e.id); for (let j = 1; j < list.length; j++) { const p = c.S[list[j][0]], q = c.S[list[j - 1][0]], l = Math.hypot(p.x - q.x, p.z - q.z) || 1; const rec = { c, i: list[j][0], x: p.x, z: p.z, ux: (p.x - q.x) / l, uz: (p.z - q.z) / l, w: e.width }; const k = Math.floor(p.x / TG) + ',' + Math.floor(p.z / TG); if (!tg.has(k)) tg.set(k, []); tg.get(k).push(rec); } } }
  const raise = new Map();
  for (const list of tg.values()) for (const p of list) {
    let best = -Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const q of tg.get((Math.floor(p.x / TG) + dx) + ',' + (Math.floor(p.z / TG) + dz)) || []) {
      if (q.c === p.c || Math.abs(p.ux * q.ux + p.uz * q.uz) < 0.97 || Math.hypot(q.x - p.x, q.z - p.z) > (p.w + q.w) / 2 + 7) continue;
      best = Math.max(best, q.c.y[q.i]);
    }
    if (best > p.c.y[p.i] + 0.02) { const f = Math.max(0, Math.min(1, (p.c.dEnd[p.i] - 25) / 40)); if (f > 0) raise.set(p, p.c.y[p.i] + (best - p.c.y[p.i]) * f); }
  }
  const touched = new Set(); for (const [p, v] of raise) { p.c.y[p.i] = Math.max(p.c.y[p.i], v); touched.add(p.c); }
  for (const c of touched) { // a light smoothing over the raised stretch, ends kept
    const y = c.y, nB = c.eS.size ? Math.max(...[...c.eS.values()].flat().map(([i]) => i)) + 1 : 0;
    for (let it = 0; it < 6; it++) { const y2 = Float64Array.from(y); for (let i = 0; i < nB; i++) { if (c.dEnd[i] < 25) continue; let s = 0, w = 0; for (const [j, ww] of c.S[i].nb) if (j < nB) { s += y[j] / ww; w += 1 / ww; } if (w) y2[i] = Math.max(y[i] - 0.05, 0.5 * y[i] + 0.5 * s / w); } y.set(y2); }
    emit(c, y);
  }
  return { prof, nodeY, report, lifts, twins: touched.size };
}

// Height along an edge with a profile (k = 0..1 from node a to node b): src/city/data.js edgeY does the same.
export function profY(P, k) { const f = Math.max(0, Math.min(1, k)) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)); return P.length < 2 ? P[0] : P[i] + (P[i + 1] - P[i]) * (f - i); }

// Embankments: raises the 8 m ground height nodes under and beside the lifted approach roads. lifts from solveBridges:
// [x, z, y, half width, no-lift segments, a bridge end]; the top is flat to the half width (+2 m), then the sides fall
// 1 in 1.5. nodeY(gx, gz) -> current height of node (gx * 8, gz * 8); raise(gx, gz, y) sets it.
// Nodes over a road or railway that passes under a bridge stay as they are (the road below keeps its clearance), under
// any bridge, not just the one whose embankment it is (twin carriageways stand side by side, and one's side slope
// reaches the track under the other). Along a railway that covers every corner of the 8 m ground cells the track runs
// through (the ground there is a blend of the four corners, and a train rides that ground), except the corners of a
// bridge end's own cell: an abutment right beside a track still comes up to its deck. Before, only nodes within 3 m of
// a track under the same bridge were kept, so the slope of an abutment 13 m away raised the track, the next pass
// raised the deck to clear the raised track, and so on: I-80 at Colona buried the Iowa Interstate Railroad 13 m deep
// and climbed to 21 m over it.
export function applyLifts(lifts, nodeY, raise) {
  let n = 0;
  const keep = [], seen = new Set(), KG = 64, kgrid = new Map();
  for (const l of lifts) for (const s of l[4]) {
    if (seen.has(s)) continue; seen.add(s);
    const [ax, az, bx, bz, r, isRail] = s, dx = bx - ax, dz = bz - az, l2 = Math.hypot(dx, dz) || 1, R = isRail ? r + 8 * (Math.abs(dx) + Math.abs(dz)) / l2 : r, i = keep.length;
    keep.push([ax, az, bx, bz, R, r]);
    for (let gx = Math.floor((Math.min(ax, bx) - R) / KG); gx <= Math.floor((Math.max(ax, bx) + R) / KG); gx++) for (let gz = Math.floor((Math.min(az, bz) - R) / KG); gz <= Math.floor((Math.max(az, bz) + R) / KG); gz++) { const k = gx * 100000 + gz; if (!kgrid.has(k)) kgrid.set(k, []); kgrid.get(k).push(i); }
  }
  const kept = (px, pz, narrow) => (kgrid.get(Math.floor(px / KG) * 100000 + Math.floor(pz / KG)) || []).some((i) => { const [ax, az, bx, bz, R, r] = keep[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)); return Math.hypot(ax + dx * u - px, az + dz * u - pz) < (narrow ? r : R); });
  for (const [x, z, y, half0, , isEnd] of lifts) {
    const half = half0 + 2, gHere = nodeY(Math.round(x / 8), Math.round(z / 8)) ?? y, R = half + Math.max(0, y - Math.min(gHere, y)) * 1.5 + 8;
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8); // the 4 corners of the cell it's in come right up (the ground there is a blend of them)
    for (let gx = Math.floor((x - R) / 8); gx <= Math.ceil((x + R) / 8); gx++) for (let gz = Math.floor((z - R) / 8); gz <= Math.ceil((z + R) / 8); gz++) {
      const px = gx * 8, pz = gz * 8, corner = (gx === cx || gx === cx + 1) && (gz === cz || gz === cz + 1), d = corner ? 0 : Math.hypot(px - x, pz - z), t = y - Math.max(0, d - half) / 1.5, cur = nodeY(gx, gz);
      if (cur === null || t <= cur + 0.02) continue;
      if (kept(px, pz, corner && isEnd)) continue;
      if (raise(gx, gz, t)) n++;
    }
  }
  return n;
}

// ---------- railway bridges ----------
// The rail tracks have no bridge tags in the map data (rail.json), so they're found where a track crosses water: the
// Crescent swing bridge (Davenport - Rock Island), the Government Bridge's upper deck (rail over the road), Sylvan
// Slough, the Rock River and the creeks. Over the water a track stays CLEAR m up (the Crescent and the sloughs are low
// swing / girder bridges); on the Government Bridge it runs on top of the truss, RAIL_ON_GOV m over the road deck
// (assets/src/landmarks.py govtruss: the rail deck at H + 0.8). Off the water it comes down at RAIL_GRADE to meet
// the ground; the whole raised stretch becomes a span (a viaduct where it's over land).
// tracks: [[x, z, ...], ...]; upper(x, z) -> the height a track must reach there (a double-deck bridge) or null.
// Returns [{pts: [x, z, ...], prof: [y, ...]}] (prof at each point; src/city/data.js railY reads them).
export const RAIL_GRADE = 0.03, RAIL_ON_GOV = 9.8;
// joins track pieces end to end where exactly two ends meet (OSM splits a bridge's track at every tag change), so a
// river crossing is measured as one piece of water
export function chainTracks(tracks) {
  const key = (x, z) => `${Math.round(x / 2)},${Math.round(z / 2)}`, ends = new Map(), list = tracks.map((t) => t.slice());
  const endKeys = (t) => [key(t[0], t[1]), key(t[t.length - 2], t[t.length - 1])];
  list.forEach((t, i) => { for (const k of endKeys(t)) { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const alive = list.map(() => true), rev = (t) => { const r = []; for (let i = t.length - 2; i >= 0; i -= 2) r.push(t[i], t[i + 1]); return r; };
  for (let i = 0; i < list.length; i++) {
    if (!alive[i]) continue;
    for (let grown = true; grown;) {
      grown = false;
      for (const [side, k] of endKeys(list[i]).entries()) {
        const at = (ends.get(k) || []).filter((j) => alive[j]); if (at.length !== 2) continue;
        const j = at[0] === i ? at[1] : at[0]; if (j === i) continue;
        let o = list[j]; const [oa] = endKeys(o);
        if (side === 1) { if (oa !== k) o = rev(o); list[i] = list[i].concat(o.slice(2)); }
        else { if (oa === k) o = rev(o); list[i] = o.concat(list[i].slice(2)); }
        alive[j] = false; for (const kk of endKeys(list[i])) { if (!ends.has(kk)) ends.set(kk, []); if (!ends.get(kk).includes(i)) ends.get(kk).push(i); }
        grown = true; break;
      }
    }
  }
  return list.filter((t, i) => alive[i]);
}
export function solveRail({ tracks, ground, upper = () => null }) {
  const gnd = (x, z) => ground(x, z) ?? 0, chains = chainTracks(tracks);
  // samples every 4 m along each chained track, with the heights the water and the double deck ask for
  const C = chains.map((t) => {
    const S = []; let acc = 0;
    for (let i = 2; i < t.length; i += 2) {
      const ax = t[i - 2], az = t[i - 1], bx = t[i], bz = t[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 4));
      for (let k = i === 2 ? 0 : 1; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; S.push({ x, z, s: acc + L * k / n, g: gnd(x, z) }); }
      acc += L;
    }
    const n = S.length;
    for (let i = 0; i < n;) { // wet runs and their widths
      if (S[i].g >= -0.6) { i++; continue; }
      let j = i; while (j < n && S[j].g < -0.6) j++;
      // a run along the shore (land close beside the track at its middle) is a causeway, not a crossing
      const m = S[(i + j) >> 1], m2 = S[Math.min(n - 1, ((i + j) >> 1) + 1)], dl = Math.hypot(m2.x - m.x, m2.z - m.z) || 1, px = -(m2.z - m.z) / dl, pz = (m2.x - m.x) / dl;
      const shore = [-40, -25, 25, 40].some((o) => gnd(m.x + px * o, m.z + pz * o) >= -0.6);
      const w = S[Math.min(n - 1, j)].s - S[i].s, clear = shore && w >= 40 ? 0.8 : w >= 300 ? 8 : w >= 40 ? 5 : 2.5;
      for (let k = i; k < j; k++) S[k].L = WATER_Y + clear;
      i = j;
    }
    for (const p of S) { const u = upper(p.x, p.z); if (u !== null) p.L = Math.max(p.L ?? -Infinity, u); }
    return { S, y: null };
  }).filter((c) => c.S.length > 1);
  const solve = (c) => {
    const S = c.S, n = S.length;
    if (!S.some((p) => p.L !== undefined)) { c.y = null; return; }
    // near a crossing the ground itself is a requirement too, so the track bridges the river banks and dips at the
    // grade instead of following them
    const near = new Float64Array(n).fill(Infinity);
    for (let i = 0, last = -Infinity; i < n; i++) { if (S[i].L !== undefined) last = S[i].s; near[i] = S[i].s - last; }
    for (let i = n - 1, last = Infinity; i >= 0; i--) { if (S[i].L !== undefined) last = S[i].s; near[i] = Math.min(near[i], last - S[i].s); }
    const y = S.map((p, i) => (near[i] < 300 ? Math.max(p.L ?? -Infinity, p.g) : p.L ?? -Infinity));
    for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - RAIL_GRADE * (S[i].s - S[i - 1].s));
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - RAIL_GRADE * (S[i + 1].s - S[i].s));
    for (let i = 0; i < n; i++) y[i] = Math.max(y[i], S[i].g);
    c.y = y;
  };
  // a raised end of one track holds up the tracks that carry on from it (a junction at a bridge end): a few rounds
  // (any sample of another track within 4 m of a raised end: tracks meet end to end or branch off mid-way)
  const endIdx = new Map(); C.forEach((c, ci) => c.S.forEach((p, i) => { const k = `${Math.round(p.x / 3)},${Math.round(p.z / 3)}`; if (!endIdx.has(k)) endIdx.set(k, []); endIdx.get(k).push([ci, i]); }));
  // a lone stretch of track touching no other (an old spur running out into the water) stays as it is
  const touches = (ci, p) => { const kx = Math.round(p.x / 3), kz = Math.round(p.z / 3); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const [cj, j] of endIdx.get(`${kx + dx},${kz + dz}`) || []) if (cj !== ci && Math.hypot(C[cj].S[j].x - p.x, C[cj].S[j].z - p.z) < 4) return true; return false; };
  C.forEach((c, ci) => { if (!touches(ci, c.S[0]) && !touches(ci, c.S[c.S.length - 1])) for (const p of c.S) delete p.L; });
  for (const c of C) solve(c);
  for (let round = 0; round < 4; round++) {
    let changed = 0;
    C.forEach((c, ci) => {
      if (!c.y) return;
      for (const i of [0, c.S.length - 1]) {
        if (c.y[i] <= c.S[i].g + 0.15) continue;
        const k = `${Math.round(c.S[i].x / 3)},${Math.round(c.S[i].z / 3)}`;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          const [kx, kz] = k.split(',').map(Number);
          for (const [cj, j] of endIdx.get(`${kx + dx},${kz + dz}`) || []) {
            if (cj === ci) continue; const o = C[cj], p = o.S[j];
            if (Math.hypot(p.x - c.S[i].x, p.z - c.S[i].z) > 4 || (o.y && o.y[j] >= c.y[i] - 0.02) || (p.L ?? -Infinity) >= c.y[i] - 0.02) continue;
            p.L = c.y[i]; changed++;
          }
        }
      }
    });
    if (!changed) break;
    for (const c of C) solve(c);
  }
  // the raised stretches (with a sample of ground at each end), every other sample
  const out = [];
  for (const c of C) {
    if (!c.y) continue; const S = c.S, y = c.y, n = S.length;
    for (let i = 0; i < n;) {
      if (y[i] <= S[i].g + 0.15) { i++; continue; }
      let j = i; while (j < n && y[j] > S[j].g + 0.15) j++;
      const a = Math.max(0, i - 1), b = Math.min(n - 1, j), pts = [], prof = [];
      for (let k = a; k <= b; k += (k === b ? 1 : Math.min(2, b - k))) { pts.push(Math.round(S[k].x * 10) / 10, Math.round(S[k].z * 10) / 10); prof.push(Math.round(y[k] * 100) / 100); }
      if (S[b].s - S[a].s > 6) out.push({ pts, prof });
      i = j;
    }
  }
  return out;
}
// The Government Bridge's upper (rail) deck over the water, from its road deck's profile: upper(x, z) for solveRail.
export function govUpper(edges, prof, ground) {
  const gov = edges.filter((e) => e.bridge && /Government/i.test(e.name) && prof.has(e.id));
  return (x, z) => {
    if ((ground(x, z) ?? 0) >= -0.6) return null;
    for (const e of gov) {
      const P = e.pts; let acc = 0;
      for (let i = 2; i < P.length; i += 2) {
        const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, l2 = dx * dx + dz * dz || 1, L = Math.sqrt(l2), u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(ax + dx * u - x, az + dz * u - z) < 6) return profY(prof.get(e.id), (acc + u * L) / (e.len || 1)) + RAIL_ON_GOV;
        acc += L;
      }
    }
    return null;
  };
}
