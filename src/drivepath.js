// Driving a vehicle through a door on its own, the way a driver would (Dain, 2026-12-22: "it super weirdly locks the car
// and turns it then moves it in, make it more natural"): the way in is worked out ahead with a real turning circle (the
// rear wheels follow, the front ones steer), so it curves onto the door's line, backs up first when it's too close or
// too far round, or backs in when it's pointing away; then it's driven along that with pedals: it speeds up, waits short
// of the door while it opens, slows to a stop inside.
// Used by propcut.js (garages, hangars) and modshop.js.
const DS = 0.1, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

// One leg: from s = { x, z, h, k } (k: how far the wheels are turned, 1/m) in direction dir (1 forward, -1 back), steering
// for the line through (lx, lz) along (dx, dz), or holding the wheel at `hold`. Adds samples to out; until(s, n) ends it.
function leg(s, out, P, dir, line, hold, until, max) {
  const { ra, R, look } = P;
  for (let n = 0; n < max / DS; n++) {
    if (until(s, n)) return true;
    const fx = Math.sin(s.h), fz = Math.cos(s.h), bx = s.x - fx * ra, bz = s.z - fz * ra; // (the rear axle)
    let want = hold;
    if (line) {
      const t = (bx - line.x) * line.dx + (bz - line.z) * line.dz + look, tx = line.x + line.dx * t - bx, tz = line.z + line.dz * t - bz, d = Math.hypot(tx, tz) || 1;
      const a = wrap(Math.atan2(tx, tz) - (dir > 0 ? s.h : s.h + Math.PI)); want = Math.abs(a) > 1.5 ? Math.sign(a) / R : (2 * Math.sin(a)) / d;
    }
    s.k += cl(cl(want, -1 / R, 1 / R) - s.k, -0.14 / R, 0.14 / R);
    s.h += s.k * DS; const gx = Math.sin(s.h), gz = Math.cos(s.h), rx = bx + ((fx + gx) / 2) * dir * DS, rz = bz + ((fz + gz) / 2) * dir * DS;
    s.x = rx + gx * ra; s.z = rz + gz * ra;
    out.push({ x: s.x, z: s.z, h: s.h, dir, st: dir * s.k * R });
  }
  return false;
}
const params = (T) => ({ ra: T.len * (T.plane || T.heli ? 0.08 : 0.31), R: T.plane ? Math.max(5, T.len * 0.62) : T.heli ? T.len * 0.6 : T.bike ? 3 : Math.max(3.8, T.len * 1.02), look: Math.max(2.6, T.len * 0.8) });
const halfW = (T) => (T.span || T.wid) / 2;
const corners = (q, T) => { const c = Math.cos(q.h), s = Math.sin(q.h), a = T.len / 2, b = halfW(T); return [[a, b], [a, -b], [-a, b], [-a, -b], [0, b], [0, -b]].map(([f, l]) => [q.x + s * f + c * l, q.z + c * f - s * l]); };
// inside the opening's sides wherever it's through the wall?
function clears(S, T, d) {
  for (let i = 0; i < S.length; i += 2) for (const [x, z] of corners(S[i], T)) { const ox = x - d.x, oz = z - d.z, out = ox * d.nx + oz * d.nz, lat = ox * d.nz - oz * d.nx; if (out < 0.25 && Math.abs(lat) > d.w / 2 - 0.04) return false; }
  return true;
}
function open(S, T, d, blocked) {
  for (let i = 0; i < S.length; i += 5) for (const [x, z] of corners(S[i], T)) if ((x - d.x) * d.nx + (z - d.z) * d.nz > 0.5 && blocked(x, z)) return false;
  return true;
}

// The way in through door d = { x, z, nx, nz (out of the wall), w } for the vehicle v, its middle ending `deep` behind the
// wall. Returns { S, cut }: cut = no room to turn (it's put on the door's line under a cut).
export function planIn(v, d, deep, blocked) {
  const T = v.T, P = params(T), found = [];
  const run = (dir, pre, hold, from = v) => {
    const s = { x: from.x, z: from.z, h: from.h, k: 0 }, S = [{ x: s.x, z: s.z, h: s.h, dir, st: 0 }];
    if (pre) leg(s, S, P, -dir, null, hold / P.R, () => false, pre);
    const ok = leg(s, S, P, dir, { x: d.x, z: d.z, dx: -d.nx, dz: -d.nz }, 0, (q) => (q.x - d.x) * d.nx + (q.z - d.z) * d.nz <= -deep, 60 + deep);
    const e = Math.abs(wrap(s.h - Math.atan2(-d.nx, -d.nz) - (dir < 0 ? Math.PI : 0)));
    return ok && e < 0.12 && clears(S, T, d) ? { S, cost: S.length * DS + pre * 1.6 + (dir < 0 ? 5 : 0) } : null;
  };
  for (const dir of T.plane ? [1] : [1, -1]) for (const pre of T.plane ? [0] : [0, 1.5, 3, 4.5, 6, 8, 10, 13, 16]) for (const hold of pre ? [0, 1, -1] : [0]) { const r = run(dir, pre, hold); if (r) found.push(r); }
  found.sort((a, b) => a.cost - b.cost);
  for (const r of found) if (r.cost < (T.plane || T.heli ? 70 : 36) && open(r.S, T, d, blocked)) return { S: r.S, cut: false };
  const out = T.len / 2 + 6, h = Math.atan2(-d.nx, -d.nz), r = run(1, 0, 0, { x: d.x + d.nx * out, z: d.z + d.nz * out, h });
  return { S: r ? r.S : [{ x: d.x - d.nx * deep, z: d.z - d.nz * deep, h, dir: 1, st: 0 }], cut: true };
}
// The way out: from the door's middle, `deep` behind the wall, nose out, straight through and then round onto the goal
// { x, z, h } (either way along it, whichever there's room for), else just clear of the door.
export function planOut(T, d, deep, goal, blocked) {
  const P = params(T), h0 = Math.atan2(d.nx, d.nz), axis = { x: d.x, z: d.z, dx: d.nx, dz: d.nz }, outOf = (q) => (q.x - d.x) * d.nx + (q.z - d.z) * d.nz;
  const start = () => ({ x: d.x - d.nx * deep, z: d.z - d.nz * deep, h: h0, k: 0 }), clear = T.len / 2 + 0.6;
  for (const h of goal ? [goal.h, goal.h + Math.PI].sort((a, b) => Math.abs(wrap(a - h0)) - Math.abs(wrap(b - h0))) : []) {
    const s = start(), S = [{ ...s, dir: 1, st: 0 }], L = { x: goal.x, z: goal.z, dx: Math.sin(h), dz: Math.cos(h) };
    leg(s, S, P, 1, axis, 0, (q) => outOf(q) > clear, 60);
    const along = Math.abs(wrap(h - h0)) < 0.35; // (straight out: on to the spot itself)
    if (leg(s, S, P, 1, L, 0, (q) => Math.abs(wrap(q.h - h)) < 0.12 && Math.abs((q.x - L.x) * L.dz - (q.z - L.z) * L.dx) < 0.6 && (!along || (q.x - L.x) * L.dx + (q.z - L.z) * L.dz > -0.5), 34) && clears(S, T, d) && open(S, T, d, blocked)) return S;
  }
  const s = start(), S = [{ ...s, dir: 1, st: 0 }]; leg(s, S, P, 1, axis, 0, (q) => outOf(q) > T.len / 2 + 3.2, 60);
  return S;
}

// Driving along it. d: the door; opened(): 0..1; o: { v0 the speed it starts at, stop (come to rest at the end), slow }
export function driver(S, T, d, opened, o = {}) {
  const n = S.length - 1, lead = T.len / 2 + 0.9, vm = o.slow || (T.plane ? 3.8 : 5), A = 2.8;
  const stops = []; for (let i = 1; i <= n; i++) if (S[i].dir !== S[i - 1].dir) stops.push(i - 1); if (o.stop) stops.push(n);
  let gate = -1; if (o.into) for (let i = 0; i <= n; i++) { const q = S[i], out = (q.x - d.x) * d.nx + (q.z - d.z) * d.nz; if (out < lead && (S.slice(i).every((p) => p.dir === q.dir))) { gate = i; break; } }
  let s = 0, v = Math.min(9, o.v0 || 0), rest = 0; const J = { done: false, out: 0, v: 0 };
  if (S[1] && S[1].dir < 0) v = 0;
  J.step = (dt) => {
    const i = Math.min(n, Math.floor(s / DS)), q = S[i], stop = stops.find((k) => k * DS > s + 0.02), wait = gate >= 0 && gate * DS > s - 0.05 && opened() < 0.86;
    let lim = q.dir < 0 ? 3 : vm; if (o.into && gate >= 0 && i > gate - 25) lim = Math.min(lim, 3);
    const near = (k) => Math.sqrt(2 * A * 0.8 * Math.max(0, k * DS - s)) + 0.12; if (stop !== undefined) lim = Math.min(lim, near(stop)); if (wait) lim = Math.min(lim, gate * DS - s < 0.06 ? 0 : near(gate));
    if (!o.into && opened() < 0.86 && (q.x - d.x) * d.nx + (q.z - d.z) * d.nz < 0) lim = 0; // (still inside: the door first)
    v = v > lim ? Math.max(lim, v - Math.max(5, (v - lim) * 6) * dt) : Math.min(lim, v + A * dt);
    if (rest > 0) { rest -= dt; v = 0; }
    const s1 = Math.min(n * DS, s + v * dt), hit = stops.find((k) => k < n && k * DS > s && k * DS <= s1 + 0.03);
    if (hit !== undefined) { s = (hit + 1) * DS; v = 0; rest = 0.28; } else s = s1;
    const f = cl(s / DS, 0, n), a = S[Math.floor(f)], b = S[Math.min(n, Math.floor(f) + 1)], k = f - Math.floor(f);
    J.x = a.x + (b.x - a.x) * k; J.z = a.z + (b.z - a.z) * k; J.h = a.h + wrap(b.h - a.h) * k; J.st = cl(a.st + (b.st - a.st) * k, -1, 1); J.v = v * b.dir; J.out = (J.x - d.x) * d.nx + (J.z - d.z) * d.nz; J.k = n ? f / n : 1;
    J.done = f >= n - (o.stop ? 0.6 : 0.01);
    return J;
  };
  J.finish = () => { s = n * DS; J.step(0); J.done = true; return J; };
  return J;
}
// The vehicle on the ground (or the floor inside) along the way: height and lean eased from the ground under its ends.
export function setOn(v, J, d, ground, lift = 0.02) {
  const y = (f) => { const x = J.x + Math.sin(J.h) * f, z = J.z + Math.cos(J.h) * f, out = (x - d.x) * d.nx + (z - d.z) * d.nz, k = cl((out + 0.2) / 1.6, 0, 1); return d.gy + (Math.max(ground(x, z), d.gy - 2) - d.gy) * k; };
  const a = v.T.len * 0.32, f = y(a), b = y(-a);
  v.x = J.x; v.z = J.z; v.h = J.h; v.y = (f + b) / 2 + lift; v.gp = Math.atan2(b - f, a * 2); v.gr = 0; v.speed = J.v; v.steerIn = J.st; v.vx = v.vz = 0;
}
