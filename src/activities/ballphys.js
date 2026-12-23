// How a ball moves in the TBK's fieldhouse, and where everything there stands (tbk.js draws it and plays with it). No page
// needed: node can throw a thousand shots at it. Map metres; heights are over the hall's floor.
export const G = 9.8, AT = { x: 9456.5, z: -7689.8, w: 175, d: 118.4 };
export const WALL = { z0: -7748.6, z1: -7631.0 }, PITCH = { x0: 9369.3, x1: 9457.7, ...WALL }, HALLX = { x0: 9458.4, x1: 9543.6, ...WALL };
// goals: the line's x, which way the net lies, the middle; half the mouth, its height, how deep
export const CZ = -7689.8, GOALS = [{ x: 9375, s: -1 }, { x: 9454, s: 1 }], GW = 3.66, GH = 2.44, GD = 1.7;
// courts: four along the hall, two deep; a hoop at each end (the rim's middle; s: which way the board faces along z)
export const COURTS = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) COURTS.push({ i, j, x: 9469 + i * 17.5, z: -7650.6 - j * 30 });
export const RIM = 3.05, RING = 0.235, HOOPS = COURTS.flatMap((c) => [1, -1].map((e) => ({ c, x: c.x, z: c.z + e * 12.42, s: -e, bz: c.z + e * 12.8 })));
export const SAND = [0, 1, 2, 3].map((j) => ({ x: 9537.5, z: -7641.1 - j * 15, j })), SW = 4.5, SD = 6.5, NET = 2.3;
export const STANDS = [0, 1, 2, 3].map((i) => ({ x: COURTS[i].x + 5.4, z: -7633.4, c: COURTS[i] })), SPOT = { x: 9386, z: CZ };
export const KIND = { soc: { R: 0.11, e: 0.6, roll: 1.5, drag: 0.012, B: PITCH }, bb: { R: 0.12, e: 0.74, roll: 0.8, drag: 0.004, B: HALLX }, vb: { R: 0.105, e: 0.35, roll: 5, drag: 0, B: HALLX } };

export const still = (b) => !b.vx && !b.vy && !b.vz;
export function step(b, dt) { // rolls and flies a ball on; what it met goes in b.hits
  b.hits.length = 0; if (b.o || still(b)) return; const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) sub(b, h);
  const v = Math.hypot(b.vx, b.vz); b.spin += (v * dt) / b.K.R; if (v > 0.05) b.dir = Math.atan2(b.vx, b.vz);
}
function sub(b, h) {
  const K = b.K, R = K.R, x0 = b.x, y0 = b.y, v = Math.hypot(b.vx, b.vy, b.vz), dr = 1 - K.drag * v * h;
  b.vy -= G * h; b.vx *= dr; b.vy *= dr; b.vz *= dr; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  if (b.y < R) { b.y = R; if (b.vy < -0.7) { b.hits.push(['floor', Math.min(1, -b.vy / 6)]); b.vy *= -K.e; b.vx *= 0.96; b.vz *= 0.96; } else { b.vy = 0; const s = Math.hypot(b.vx, b.vz), q = Math.max(0, s - K.roll * h) / (s || 1); b.vx *= q; b.vz *= q; if (s < 0.06) b.vx = b.vz = 0; } }
  if (b.y > 12) { b.y = 12; b.vy = -Math.abs(b.vy) * 0.4; }
  const L = K.B; if (b.x < L.x0 + R) { b.x = L.x0 + R; b.vx = Math.abs(b.vx) * 0.6; b.hits.push(['wall', Math.min(1, Math.abs(b.vx) / 6)]); } else if (b.x > L.x1 - R) { b.x = L.x1 - R; b.vx = -Math.abs(b.vx) * (b.kind === 'soc' ? 0.25 : 0.6); b.hits.push(['wall', Math.min(1, Math.abs(b.vx) / 6)]); }
  if (b.z < L.z0 + R) { b.z = L.z0 + R; b.vz = Math.abs(b.vz) * 0.6; b.hits.push(['wall', Math.min(1, Math.abs(b.vz) / 6)]); } else if (b.z > L.z1 - R) { b.z = L.z1 - R; b.vz = -Math.abs(b.vz) * 0.6; b.hits.push(['wall', Math.min(1, Math.abs(b.vz) / 6)]); }
  if (b.kind === 'soc') goals(b, x0); else if (b.kind === 'bb') hoops(b, y0, h);
}
function goals(b, x0) {
  const R = b.K.R;
  for (const g of GOALS) {
    const d = (b.x - g.x) * g.s, d0 = (x0 - g.x) * g.s, dz = b.z - CZ; if (d < -0.4 || d > GD + 0.4 || Math.abs(dz) > GW + 0.6) { if (b.goal === g) b.goal = null; continue; }
    if (b.goal !== g) { // the woodwork: two posts and the bar
      for (const s of [-1, 1]) { const px = b.x - g.x, pz = dz - s * GW, l = Math.hypot(px, pz) || 1e-6, o = R + 0.06 - l; if (o > 0 && b.y < GH + 0.1) hitOff(b, px / l, 0, pz / l, o, 'post'); }
      if (Math.abs(dz) < GW + 0.1) { const px = b.x - g.x, py = b.y - GH, l = Math.hypot(px, py) || 1e-6, o = R + 0.06 - l; if (o > 0) hitOff(b, px / l, py / l, 0, o, 'post'); }
      const dn = (b.x - g.x) * g.s; if (d0 <= R && dn > R && Math.abs(b.z - CZ) < GW && b.y < GH) { b.goal = g; b.hits.push(['goal', 1, g]); }
      else if (dn > R && dn < GD + R && Math.abs(b.z - CZ) < GW + R && b.y < GH + R && d0 > 0) { b.vx *= -0.3; b.vz *= -0.3; b.x = x0 + (g.s > 0 ? 1 : -1) * 0.02; b.z += Math.sign(dz) * 0.02; } // (off the outside of the net)
    } else { // in the net
      if (d > GD - R) { b.x = g.x + g.s * (GD - R); b.vx *= -0.1; b.vz *= 0.5; } if (Math.abs(dz) > GW - R) { b.z = CZ + Math.sign(dz) * (GW - R); b.vz *= -0.1; } if (b.y > GH - R) { b.y = GH - R; b.vy = -0.2; }
      if (d < 0) b.goal = null;
    }
  }
}
function hitOff(b, nx, ny, nz, over, what, e = 1.55) { b.x += nx * over; b.y += ny * over; b.z += nz * over; const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn >= 0) return; b.vx -= e * vn * nx; b.vy -= e * vn * ny; b.vz -= e * vn * nz; if (vn < -0.4) { b.hits.push([what, Math.min(1, -vn / 5)]); if (what === 'rim') b.rim = true; } }
function hoops(b, y0, h) {
  const R = b.K.R; if (b.y < 2 || b.y > 5) { if (b.in && b.y < 2.4) b.in = null; return; }
  for (const H of HOOPS) {
    const dx = b.x - H.x, dz = b.z - H.z; if (Math.abs(dx) > 1.4 || Math.abs(dz) > 1.2) continue;
    { const n = (b.z - H.bz) * H.s; if (Math.abs(dx) < 0.92 && b.y > RIM - 0.2 && b.y < RIM + 1.0 && n < R && n > -0.2) { const f = n > -0.03 ? 1 : -1; b.z = H.bz + H.s * (f > 0 ? R : -0.06 - R); if (b.vz * H.s * f < 0) { b.hits.push(['board', Math.min(1, Math.abs(b.vz) / 5)]); b.vz *= -0.6; b.vx *= 0.92; } } }
    const d = Math.hypot(dx, dz) || 1e-6, px = H.x + (dx / d) * RING, pz = H.z + (dz / d) * RING, nx = b.x - px, ny = b.y - RIM, nz = b.z - pz, L = Math.hypot(nx, ny, nz) || 1e-6, over = R - 0.025 - L; // (a kind rim: the ball counts as an inch slimmer)
    if (over > 0 && !b.in) hitOff(b, nx / L, ny / L, nz / L, over, 'rim', 1.4);
    if (!b.in && b.vy < 0 && y0 >= RIM && b.y < RIM && d < RING - 0.03) { b.in = H; b.vx *= 0.3; b.vz *= 0.3; b.vy *= 0.55; b.hits.push(['in', 1, H]); }
    if (b.in === H) { if (b.y > RIM - 0.45) { b.vx -= dx * 40 * h; b.vz -= dz * 40 * h; b.vx *= 1 - 8 * h; b.vz *= 1 - 8 * h; } else b.in = null; }
  }
}
// the throw that drops into a hoop from here: speed at that loft
export function arcTo(x, y, z, H, loft = 0.93) { const d = Math.hypot(H.x - x, H.z - z), dy = RIM + 0.02 - y, lo = Math.max(loft, Math.atan((2 * dy) / Math.max(0.3, d) + 0.8)), t = Math.tan(lo), c = Math.cos(lo), q = 2 * c * c * (d * t - dy); return { v: q > 0 ? Math.sqrt((G * d * d) / q) * (1.009 + d * 0.0005) : 9, d, yaw: Math.atan2(H.x - x, H.z - z), loft: lo }; }
