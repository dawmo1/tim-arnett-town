// 8-ball's physics and shot finding, with nothing drawn (pool.js shows it, selftest.mjs checks it): balls as circles with
// small steps so nothing tunnels, cushions with pocket mouths, follow / draw / side spin on the cue ball (b.spin = { f, s }).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// table units: playing surface L x H, ball radius R
export const L = 100, H = 50, R = 1.25;
export const FRICTION = 10;
const E_BALL = 0.97, E_RAIL = 0.85, CORNER_GAP = 3, SIDE_GAP = 2.4;
export const MAXV = 125, BREAK = 2.5; // the break hits 2.5x a normal full-power shot
// a ball drops once it hangs over the drawn hole (radius + 0.3) by 40% of its width, so nothing rests in the jaws
export const LIP = 0.3 + 0.6 * R;
export const POCKETS = [[-0.4, -0.4, 2.9], [L / 2, -1, 2.25], [L + 0.4, -0.4, 2.9], [-0.4, H + 0.4, 2.9], [L / 2, H + 1, 2.25], [L + 0.4, H + 0.4, 2.9]];
export const AIMS = [[0.8, 0.8], [L / 2, 0.1], [L - 0.8, 0.8], [0.8, H - 0.8], [L / 2, H - 0.1], [L - 0.8, H - 0.8]];
const COLORS = ['#f4f1e8', '#f2c12e', '#1d4fb8', '#d32a2a', '#5b2a86', '#f07a1a', '#127a3a', '#7a1f1f', '#111'];

// ---------- physics (exported for the self-check) ----------
export function step(balls, h, ev) {
  for (const b of balls) {
    if (b.in) continue;
    if (b.spin) b.spin.f += (0.22 - b.spin.f) * Math.min(1, h * 0.9); // (follow or draw wears off into a plain roll)
    b.x += b.vx * h; b.y += b.vy * h;
    const s = Math.hypot(b.vx, b.vy);
    if (s > 0) { const ns = Math.max(0, s - FRICTION * h); b.vx *= ns / s; b.vy *= ns / s; if (ns < 0.25) b.vx = b.vy = 0; }
    const vx0 = b.vx, vy0 = b.vy;
    // cushions, except across the pocket mouths
    const inCornerY = b.y < CORNER_GAP || b.y > H - CORNER_GAP, inCornerX = b.x < CORNER_GAP || b.x > L - CORNER_GAP;
    if (!inCornerY) {
      if (b.x < R) { b.x = R; if (b.vx < 0) { ev.rail?.(-b.vx); b.vx *= -E_RAIL; b.vy *= 0.97; } }
      else if (b.x > L - R) { b.x = L - R; if (b.vx > 0) { ev.rail?.(b.vx); b.vx *= -E_RAIL; b.vy *= 0.97; } }
    }
    if (!inCornerX && Math.abs(b.x - L / 2) > SIDE_GAP) {
      // shortcut: a ball skimming into a side-pocket jaw snaps back onto the rail line; fine at this scale
      if (b.y < R) { b.y = R; if (b.vy < 0) { ev.rail?.(-b.vy); b.vy *= -E_RAIL; b.vx *= 0.97; } }
      else if (b.y > H - R) { b.y = H - R; if (b.vy > 0) { ev.rail?.(b.vy); b.vy *= -E_RAIL; b.vx *= 0.97; } }
    }
    if (b.spin?.s) { if (vx0 * b.vx < 0) { b.vy -= Math.sign(vx0) * Math.abs(vx0) * b.spin.s * 0.38; b.spin.s *= 0.5; } if (vy0 * b.vy < 0) { b.vx += Math.sign(vy0) * Math.abs(vy0) * b.spin.s * 0.38; b.spin.s *= 0.5; } } // side spin grips the cushion
    if (POCKETS.some(([px, py, pr]) => Math.hypot(b.x - px, b.y - py) < pr + LIP) || b.x < -3 || b.x > L + 3 || b.y < -3 || b.y > H + 3) {
      b.in = true; b.vx = b.vy = 0; ev.pot?.(b);
    }
  }
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.in) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.in) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= 4 * R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const k = (rel * (1 + E_BALL)) / 2, S = a.spin || b.spin, w = a.spin ? a : b, sv = S ? Math.hypot(w.vx, w.vy) : 0, sx = S && sv ? w.vx / sv : 0, sy = S && sv ? w.vy / sv : 0;
      a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny;
      if (sv > 2) { const q = S.f * Math.min(sv, 70) * 0.62 * Math.min(1, rel / sv); w.vx += sx * q; w.vy += sy * q; S.f *= 0.25; } // the cue ball's top or back spin takes over once it has hit
      ev.hit?.(a, b, rel);
    }
  }
}
export function simulate(balls, dt, ev = {}) {
  let vmax = 0; for (const b of balls) if (!b.in) vmax = Math.max(vmax, Math.abs(b.vx), Math.abs(b.vy));
  const n = clamp(Math.ceil((vmax * dt) / (R * 0.4)), 1, 60);
  for (let i = 0; i < n; i++) step(balls, dt / n, ev);
  return balls.some((b) => !b.in && (b.vx || b.vy));
}
export function rack() {
  const balls = [{ n: 0, x: L * 0.25, y: H / 2, vx: 0, vy: 0, in: false }];
  // 8 in the middle, a solid and a stripe in the back corners, the rest shuffled
  const rest = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].sort(() => Math.random() - 0.5);
  const solid = rest.splice(rest.findIndex((n) => n < 8), 1)[0], stripe = rest.splice(rest.findIndex((n) => n > 8), 1)[0];
  let k = 0;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
    let n = row === 2 && i === 1 ? 8 : row === 4 && i === 0 ? solid : row === 4 && i === 4 ? stripe : rest[k++];
    balls.push({ n, x: L * 0.72 + row * R * 1.82 + Math.random() * 0.08, y: H / 2 + (i - row / 2) * R * 2.1 + (Math.random() - 0.5) * 0.08, vx: 0, vy: 0, in: false });
  }
  return balls;
}

// distance from point p to segment ab
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}


export const typeOf = (n) => (n === 0 ? 'cue' : n === 8 ? 'eight' : n < 8 ? 'solid' : 'stripe');
const blocked = (balls, ax, ay, bx, by, skip) => balls.some((o) => !o.in && !skip.includes(o) && segDist(o.x, o.y, ax, ay, bx, by) < 2 * R - 0.05);
// the easiest pot from (cx, cy) on a ball that legal() allows: { ang, power, score } or null
export function bestShot(balls, cx, cy, legal) {
  let best = null;
  for (const t of balls.filter(legal)) for (let p = 0; p < 6; p++) {
    const [ax, ay] = AIMS[p], dTP = Math.hypot(ax - t.x, ay - t.y), ux = (ax - t.x) / dTP, uy = (ay - t.y) / dTP;
    if ((p === 1 || p === 4) && Math.abs(uy) < 0.45) continue; // too shallow for a side pocket
    const gx = t.x - ux * 2 * R, gy = t.y - uy * 2 * R, dCG = Math.hypot(gx - cx, gy - cy); if (dCG < 0.01) continue;
    const vx = (gx - cx) / dCG, vy = (gy - cy) / dCG, cos = vx * ux + vy * uy;
    if (cos < 0.3 || blocked(balls, cx, cy, gx, gy, [balls[0], t]) || blocked(balls, t.x, t.y, ax, ay, [t])) continue;
    const score = cos * cos * 2 - dCG / 120 - dTP / 90, vo = Math.sqrt(2 * FRICTION * dTP) * 1.35 + 6, vc = Math.sqrt((vo / cos) ** 2 + 2 * FRICTION * dCG); // (fast enough to get there with some to spare)
    if (!best || score > best.score) best = { ang: Math.atan2(vy, vx), v: Math.min(MAXV, Math.max(MAXV * 0.2, vc)), score };
  }
  return best;
}
export function placeOk(balls, x, y, behind) {
  if (x < R || x > L - R || y < R || y > H - R || (behind && x > L * 0.25) || POCKETS.some(([qx, qy, pr]) => Math.hypot(x - qx, y - qy) < pr + LIP + 0.2)) return false;
  return balls.every((b) => b.in || b.n === 0 || Math.hypot(b.x - x, b.y - y) > 2 * R + 0.05);
}
