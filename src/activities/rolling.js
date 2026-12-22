// How balls move in the games you play in the world: skee-ball, the basketball hoops and mini golf. Plain numbers, no
// drawing, so node can run it too. Metres and seconds, each machine in its own frame (x across, y up, -z away from you).

// ---------- skee-ball ----------
// The lane runs from z 1.3 to -0.95 with a hump at its end that throws the ball at the target board: a board leant back
// (from (z -1.2, y 0.98) up to (z -1.92, y 1.86)) with six holes. The big ring keeps a ball inside it: one that misses
// every cup rolls down it into the 20.
export const SK = {
  W: 0.36, R: 0.038, laneY: 0.72, z0: 1.3, hump: -0.62, lip: -0.95, lipY: 0.9,
  bz: -1.2, by: 0.98, len: 1.137, tilt: Math.atan2(0.88, 0.72), // the board: its foot and its lean
  ring: { v: 0.5, r: 0.31 },
  cups: [{ u: 0, v: 0.27, r: 0.07, p: 20 }, { u: 0, v: 0.44, r: 0.058, p: 30 }, { u: 0, v: 0.63, r: 0.05, p: 40 }, { u: 0, v: 0.91, r: 0.055, p: 50 }, { u: -0.27, v: 0.97, r: 0.052, p: 100 }, { u: 0.27, v: 0.97, r: 0.052, p: 100 }],
};
const ct = Math.cos(SK.tilt), st = Math.sin(SK.tilt);
export const skBoard = (u, v, n = 0) => [u, SK.by + v * st + n * ct, SK.bz - v * ct + n * st]; // a point on the board, n off its face
const laneAt = (z) => { if (z >= SK.hump) return SK.laneY; const t = (SK.hump - z) / (SK.hump - SK.lip); return SK.laneY + (SK.lipY - SK.laneY) * t * t; };
// power 0..1, aim -1..1 (the angle), x0 where it's let go
export function skBall(power, aim, x0 = 0) { return { m: 'lane', x: x0, y: SK.laneY + SK.R, z: SK.z0, vx: aim * 0.62, vy: 0, vz: -(2.7 + power * 3.7), pts: null, t: 0, hits: [] }; }
export function skStep(b, dt) {
  b.hits.length = 0; b.t += dt;
  for (let q = 0, n = 4; q < n && b.pts === null; q++) skSub(b, dt / n);
  if (b.pts === null && b.t > 9) b.pts = 10;
  return b;
}
function skSub(b, h) {
  if (b.m === 'lane') {
    const slope = b.z < SK.hump ? 2 * (SK.lipY - SK.laneY) * (SK.hump - b.z) / (SK.hump - SK.lip) ** 2 : 0;
    b.vz += (9.8 * 0.71 * slope / (1 + slope * slope) + 0.12) * h; // (the hump takes speed off)
    b.x += b.vx * h; b.z += b.vz * h; b.y = laneAt(b.z) + SK.R;
    if (Math.abs(b.x) > SK.W - SK.R) { b.x = Math.sign(b.x) * (SK.W - SK.R); b.vx *= -0.55; b.hits.push(['rail', 0.3]); }
    if (b.vz > 0 && b.z > SK.hump) { b.pts = 0; b.back = true; } // (too soft: it rolls back to you)
    if (b.z <= SK.lip) { const s = 2 * (SK.lipY - SK.laneY) / (SK.hump - SK.lip), v = Math.abs(b.vz); b.m = 'air'; b.vy = v * s / Math.hypot(1, s) * 1.08; b.vz = -v / Math.hypot(1, s); b.hits.push(['hop', 0.5]); }
    return;
  }
  if (b.m === 'air') {
    b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    if (Math.abs(b.x) > 0.42 - SK.R) { b.x = Math.sign(b.x) * (0.42 - SK.R); b.vx *= -0.5; b.hits.push(['rail', 0.3]); }
    const n = (b.y - SK.by) * ct + (b.z - SK.bz) * st - SK.R; // off the board's face
    if (n <= 0) {
      const v = (b.y - SK.by) * st - (b.z - SK.bz) * ct, vn = b.vy * ct + b.vz * st, vv = b.vy * st - b.vz * ct;
      if (v < 0) { b.pts = 10; b.end = 'gutter'; return; }
      b.m = 'board'; b.u = b.x; b.v = v; b.vu = b.vx * 0.55 + (Math.random() - 0.5) * 0.34; b.vv = vv * 0.16; b.hits.push(['thud', Math.min(1, Math.abs(vn) / 4)]);
    }
    if (b.z < -1.95) { b.z = -1.95; b.vz *= -0.3; }
    return;
  }
  // rolling on the board
  b.vv -= 9.8 * 0.71 * st * 0.62 * h; b.vu *= 1 - 0.7 * h; b.u += b.vu * h; b.v += b.vv * h;
  if (b.v > SK.len - SK.R) { b.v = SK.len - SK.R; b.vv = -Math.abs(b.vv) * 0.3; }
  if (Math.abs(b.u) > 0.42 - SK.R) { b.u = Math.sign(b.u) * (0.42 - SK.R); b.vu *= -0.5; }
  for (const c of SK.cups) { const d = Math.hypot(b.u - c.u, b.v - c.v); if (d < c.r - 0.012 && Math.hypot(b.vu, b.vv) < (c.p === 20 ? 9 : 1.05)) { b.pts = c.p; b.end = c; b.hits.push(['pot', 1]); } }
  if (b.pts === null) { // the ring: a ball inside stays inside, one outside rolls round it
    const G = SK.ring, du = b.u, dv = b.v - G.v, d = Math.hypot(du, dv) || 1e-6;
    if (b.in === undefined) b.in = d < G.r;
    const lim = b.in ? G.r - SK.R : G.r + SK.R, over = b.in ? d - lim : lim - d;
    if (over > 0) { const s = b.in ? -1 : 1, nu = (du / d) * s, nv = (dv / d) * s, k = b.vu * nu + b.vv * nv; b.u += nu * over; b.v += nv * over; if (k < 0) { b.vu -= 1.3 * k * nu; b.vv -= 1.3 * k * nv; if (k < -0.4) b.hits.push(['rim', Math.min(1, -k / 2)]); } }
    if (b.v < 0.02) { b.pts = 10; b.end = 'gutter'; }
  }
  const p = skBoard(b.u, b.v, SK.R); b.x = p[0]; b.y = p[1]; b.z = p[2];
}

// ---------- the hoops ----------
export const HP = { R: 0.09, ring: 0.165, tube: 0.011, x: 0, y: 2.18, z: -1.5, board: -1.76, bw: 0.42, by0: 2.08, by1: 2.78, W: 0.56, from: [0, 1.72, 0.55] };
// aim -1..1 across, power 0..1: a set shot at a fixed loft (0.53 is about right on a still rim)
export function hpBall(power, aim, spin = 0) { const v = 4.15 + power * 1.75, a = 0.98; return { x: HP.from[0], y: HP.from[1], z: HP.from[2], vx: aim * 0.8, vy: v * Math.sin(a), vz: -v * Math.cos(a), t: 0, in: false, below: false, done: false, spin, hits: [] }; }
export function hpStep(b, dt, rx = 0) { b.hits.length = 0; b.t += dt; const n = 5, h = dt / n; for (let i = 0; i < n && !b.done; i++) hpSub(b, h, rx); return b; }
function hpSub(b, h, rx) {
  const y0 = b.y; b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  // the backboard
  if (b.z - HP.R < HP.board && b.z > HP.board - 0.12 && b.vz < 0 && Math.abs(b.x - rx) < HP.bw + 0.04 && b.y > HP.by0 - 0.05 && b.y < HP.by1 + 0.05) { b.z = HP.board + HP.R; b.vz *= -0.62; b.vx *= 0.9; b.vy *= 0.94; b.hits.push(['board', Math.min(1, Math.abs(b.vz) / 3)]); }
  // the rim: the nearest point of the ring to the ball
  const dx = b.x - rx, dz = b.z - HP.z, d = Math.hypot(dx, dz) || 1e-6, px = rx + (dx / d) * HP.ring, pz = HP.z + (dz / d) * HP.ring;
  const nx = b.x - px, ny = b.y - HP.y, nz = b.z - pz, L = Math.hypot(nx, ny, nz) || 1e-6, over = HP.R + HP.tube - L;
  if (over > 0) { const ux = nx / L, uy = ny / L, uz = nz / L, vn = b.vx * ux + b.vy * uy + b.vz * uz; b.x += ux * over; b.y += uy * over; b.z += uz * over; if (vn < 0) { const e = 1.55; b.vx -= e * vn * ux; b.vy -= e * vn * uy; b.vz -= e * vn * uz; if (vn < -0.3) { b.hits.push(['rim', Math.min(1, -vn / 3)]); b.rim = true; } } }
  if (!b.in && b.vy < 0 && y0 >= HP.y && b.y < HP.y && d < HP.ring - 0.03) { b.in = true; b.vx *= 0.35; b.vz *= 0.35; b.vy *= 0.6; b.hits.push(['in', 1]); }
  if (b.in && b.y > HP.y - 0.34) { const k = Math.min(1, 9 * h); b.vx -= dx * 40 * h; b.vz -= dz * 40 * h; b.vx *= 1 - k; b.vz *= 1 - k; } // (the net)
  // the cage: side nets and the back
  if (Math.abs(b.x) > HP.W - HP.R) { b.x = Math.sign(b.x) * (HP.W - HP.R); b.vx *= -0.4; }
  if (b.z < -1.8 + HP.R) { b.z = -1.8 + HP.R; b.vz *= -0.35; }
  if (b.y > 3.02) { b.y = 3.02; b.vy = Math.min(0, b.vy); }
  // the return slope: from the back down to the rack at the front
  const fl = 0.78 + Math.max(0, -b.z - 0.2) * 0.22 + HP.R;
  if (b.y < fl && b.z < 0.5) { b.y = fl; if (b.vy < -0.8) { b.hits.push(['floor', Math.min(1, -b.vy / 5)]); b.vy *= -0.42; } else b.vy = 0; b.vz += 9.8 * 0.3 * h; b.vx *= 1 - 1.5 * h; if (b.z > 0.12) b.done = true; }
  if (b.t > 7) b.done = true;
}

// ---------- mini golf ----------
// A hole: rects = the felt, [x0, z0, x1, z1] pieces that touch (their open edges are the rails); h(x, z) = the felt's
// height; walls = extra rails [x0, z0, x1, z1] ; posts = round things [x, z, r]; moving(t) -> { segs, posts } with the
// speed their surface moves at (segs: [x0, z0, x1, z1, vx, vz]); cup [x, z]; tee [x, z]. Units: metres in the hole's frame.
export const GB = { R: 0.0214 * 1.6, cup: 0.075 }; // (a ball drawn a little over life size, so it reads from the camera)
export function rails(rects) {
  const E = [];
  for (let i = 0; i < rects.length; i++) {
    const [x0, z0, x1, z1] = rects[i];
    for (const [ax, az, bx, bz, vert] of [[x0, z0, x1, z0, 0], [x0, z1, x1, z1, 0], [x0, z0, x0, z1, 1], [x1, z0, x1, z1, 1]]) {
      let L = [[vert ? az : ax, vert ? bz : bx]];
      for (let j = 0; j < rects.length; j++) { if (j === i) continue; const [u0, w0, u1, w1] = rects[j];
        const on = vert ? Math.abs(u0 - ax) < 1e-6 || Math.abs(u1 - ax) < 1e-6 || (ax > u0 && ax < u1) : Math.abs(w0 - az) < 1e-6 || Math.abs(w1 - az) < 1e-6 || (az > w0 && az < w1); if (!on) continue;
        const [c0, c1] = vert ? [w0, w1] : [u0, u1]; L = L.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [[a, Math.min(b, c0)], [Math.max(a, c1), b]].filter(([p, q]) => q - p > 1e-6))); }
      for (const [a, b] of L) E.push(vert ? [ax, a, ax, b] : [a, az, b, az]);
    }
  }
  return E;
}
export const inside = (rects, x, z, e = 0) => rects.some(([x0, z0, x1, z1]) => x >= x0 - e && x <= x1 + e && z >= z0 - e && z <= z1 + e);
export function golfBall(H) { return { x: H.tee[0], z: H.tee[1], y: H.h(...H.tee) + GB.R, vx: 0, vz: 0, vy: 0, air: false, in: false, out: false, still: true, hits: [], stop: 0 }; }
export function golfStep(H, b, dt, t) {
  b.hits.length = 0; if (b.in || b.still || b.out) return b;
  const sp = Math.hypot(b.vx, b.vz), n = Math.max(2, Math.min(14, Math.ceil((sp * dt) / 0.018))), h = dt / n;
  for (let i = 0; i < n && !b.in && !b.out && !b.still; i++) golfSub(H, b, h, t - dt + h * (i + 1));
  return b;
}
const EPS = 0.02;
function golfSub(H, b, h, t) {
  const g = H.h(b.x, b.z);
  if (!b.air) {
    const gx = (H.h(b.x + EPS, b.z) - H.h(b.x - EPS, b.z)) / (2 * EPS), gz = (H.h(b.x, b.z + EPS) - H.h(b.x, b.z - EPS)) / (2 * EPS), s = Math.hypot(b.vx, b.vz);
    const q = 1 + gx * gx + gz * gz; b.vx -= (9.8 * 0.714 * gx / q) * h; b.vz -= (9.8 * 0.714 * gz / q) * h;
    const f = 0.62 * h; if (s > 1e-6) { const k = Math.max(0, 1 - f / s - 0.12 * h); b.vx *= k; b.vz *= k; } // (felt: a steady drag)
    const slope = Math.hypot(gx, gz) * 7; b.stop = s < 0.05 && slope < 0.66 ? b.stop + h : 0; if (b.stop > 0.18) { b.still = true; b.vx = b.vz = 0; return; }
    if (s < 0.05 && slope < 0.62) { b.vx *= 0.9; b.vz *= 0.9; }
    b.vy = gx * b.vx + gz * b.vz;
  } else b.vy -= 9.8 * h;
  b.x += b.vx * h; b.z += b.vz * h;
  const g1 = H.h(b.x, b.z);
  if (b.air) { b.y += b.vy * h; if (b.y <= g1 + GB.R) { const v = -b.vy; b.y = g1 + GB.R; if (v > 0.7) { b.vy = v * 0.3; b.hits.push(['land', Math.min(1, v / 3)]); } else { b.air = false; b.vy = 0; } } }
  else { const y = b.y + b.vy * h - 4.9 * h * h; if (y > g1 + GB.R + 0.004) { b.air = true; b.y = y; } else { if (g1 - g > 0.05) { b.x -= b.vx * h; b.z -= b.vz * h; b.vx *= -0.5; b.vz *= -0.5; b.hits.push(['rail', 0.5]); return; } b.y = g1 + GB.R; } } // (a step up is a wall)
  const top = b.y - GB.R - g1; // how far off the felt: over the rails it's out
  // rails, extra walls, things that move
  const seg = (S) => {
    const [x0, z0, x1, z1, wx = 0, wz = 0] = S, ex = x1 - x0, ez = z1 - z0, L = ex * ex + ez * ez || 1e-9, k = Math.max(0, Math.min(1, ((b.x - x0) * ex + (b.z - z0) * ez) / L)), nx = b.x - (x0 + ex * k), nz = b.z - (z0 + ez * k), d = Math.hypot(nx, nz);
    if (d > GB.R + (S[6] || 0) || d < 1e-7) return; const ux = nx / d, uz = nz / d, vn = (b.vx - wx) * ux + (b.vz - wz) * uz; b.x = x0 + ex * k + ux * (GB.R + (S[6] || 0) + 1e-4); b.z = z0 + ez * k + uz * (GB.R + (S[6] || 0) + 1e-4);
    if (vn < 0) { b.vx -= (1 + 0.72) * vn * ux; b.vz -= (1 + 0.72) * vn * uz; if (vn < -0.08) b.hits.push(['rail', Math.min(1, -vn / 3)]); b.stop = 0; }
  };
  const post = ([x, z, r, wx = 0, wz = 0]) => { const nx = b.x - x, nz = b.z - z, d = Math.hypot(nx, nz) || 1e-7; if (d > r + GB.R) return; const ux = nx / d, uz = nz / d, vn = (b.vx - wx) * ux + (b.vz - wz) * uz; b.x = x + ux * (r + GB.R + 1e-4); b.z = z + uz * (r + GB.R + 1e-4); if (vn < 0) { b.vx -= 1.75 * vn * ux; b.vz -= 1.75 * vn * uz; if (vn < -0.08) b.hits.push(['rail', Math.min(1, -vn / 3)]); b.stop = 0; } };
  if (top < 0.11) for (const S of H.E) seg(S);
  if (top < 0.3) { for (const S of H.walls || []) seg(S); for (const p of H.posts || []) post(p); const M = H.moving?.(t); if (M) { for (const S of M.segs || []) seg(S); for (const p of M.posts || []) post(p); } }
  if (!inside(H.rects, b.x, b.z, 0.03)) { if (b.y < H.h(b.x, b.z) + 0.2 || !b.air || top > 0.11) b.out = true; }
  if (H.wet?.(b.x, b.z) && !b.air) { b.out = 'wet'; return; }
  // the cup: slow enough over it, it drops; quick, it lips out
  const cx = H.cup[0] - b.x, cz = H.cup[1] - b.z, d = Math.hypot(cx, cz), s = Math.hypot(b.vx, b.vz);
  if (!b.air && d < GB.cup) { if (s < 1.5 || d < GB.cup * 0.45 && s < 2.1) { b.in = true; b.hits.push(['cup', 1]); } else { const k = 5 * h; b.vx += (cx / d) * k * s; b.vz += (cz / d) * k * s; b.vx *= 1 - 0.8 * h; b.vz *= 1 - 0.8 * h; } }
}
// a stroke: power 0..1 along a direction
export function putt(b, dx, dz, power) { const v = 0.35 + 5.4 * power ** 1.35, L = Math.hypot(dx, dz) || 1; b.vx = (dx / L) * v; b.vz = (dz / L) * v; b.vy = 0; b.still = false; b.stop = 0; b.air = false; }
