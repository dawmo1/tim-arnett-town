// Two dice thrown down the craps table: a small rigid-body run (eight corners against the cloth and the walls, with
// friction and bounce), worked out in full before anything is drawn. The numbers are decided before the throw (rules2.js
// throwDice), so once it's known which side ends up on top the pips are put on to match.
import { clamp } from './core.js';
const V = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; // the six sides, by which way they face
const rot = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const norm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const spinQ = (q, w, dt) => { const [x, y, z, s] = q, k = dt / 2; return norm([x + k * (w[0] * s + w[1] * z - w[2] * y), y + k * (w[1] * s + w[2] * x - w[0] * z), z + k * (w[2] * s + w[0] * y - w[1] * x), s - k * (w[0] * x + w[1] * y + w[2] * z)]); };

// L: the table: { x0, x1, y0, y1 } in the board's own units (y down the screen), h: half a die. The dice come from the
// right end (or the bottom of a tall board) and go for the far wall. -> { T, at(t) -> [{ p, q }, ...], hits, pips }
export function throwPath(L, h, vals) {
  const G = 1900, tall = L.y1 - L.y0 > L.x1 - L.x0, R = () => Math.random() - 0.5, inv = 6 / (4 * h * h); // (1 / the moment of inertia of a cube of mass 1)
  for (let tries = 0; ; tries++) {
    const B = [0, 1].map((i) => tall ? { p: [(L.x0 + L.x1) / 2 + (i ? 1 : -1) * h * 1.6 + R() * 30, L.y1 + h, 70 + R() * 20], v: [R() * 90, -(L.y1 - L.y0) * (1.5 + Math.random() * 0.25), 90 + R() * 70] }
      : { p: [L.x1 + h, (L.y0 + L.y1) / 2 + (i ? 1 : -1) * h * 1.6 + R() * 40, 70 + R() * 20], v: [-(L.x1 - L.x0) * (1.45 + Math.random() * 0.25), R() * 170, 90 + R() * 70] });
    for (const b of B) { b.q = norm([R(), R(), R(), R()]); b.w = [R() * 34, (tall ? 0 : -14) + R() * 26, R() * 30]; if (tall) b.w[0] += 14; }
    const rec = [], hits = [], dt = 1 / 240; let still = 0, t = 0;
    for (let n = 0; n < 240 * 4 && still < 24; n++, t += dt) {
      let mv = 0;
      for (const b of B) {
        b.v[2] -= G * dt;
        for (let it = 0; it < 3; it++) for (let c = 0; c < 8; c++) {
          const r = rot(b.q, [c & 1 ? h : -h, c & 2 ? h : -h, c & 4 ? h : -h]), x = b.p[0] + r[0], y = b.p[1] + r[1], z = b.p[2] + r[2];
          const touch = []; if (z < 0) touch.push([[0, 0, 1], -z, 0.34]); if (z < h * 3) { if (x < L.x0) touch.push([[1, 0, 0], L.x0 - x, 0.42]); else if (x > L.x1 && b.in) touch.push([[-1, 0, 0], x - L.x1, 0.3]); if (y < L.y0) touch.push([[0, 1, 0], L.y0 - y, 0.42]); else if (y > L.y1 && b.in) touch.push([[0, -1, 0], y - L.y1, 0.3]); }
          for (const [nn, dep, e] of touch) {
            const w = cross(b.w, r), u = [b.v[0] + w[0], b.v[1] + w[1], b.v[2] + w[2]], vn = dot(u, nn);
            if (vn < 0) {
              const rn = cross(r, nn), jn = (-(1 + (vn < -60 ? e : 0)) * vn) / (1 + inv * dot(rn, rn));
              const vt = [u[0] - vn * nn[0], u[1] - vn * nn[1], u[2] - vn * nn[2]], s = Math.hypot(...vt), J = [jn * nn[0], jn * nn[1], jn * nn[2]];
              if (s > 0.01) { const d = vt.map((v) => v / s), rt = cross(r, d), jt = Math.min(0.55 * jn, s / (1 + inv * dot(rt, rt))); for (let k = 0; k < 3; k++) J[k] -= jt * d[k]; }
              const a = cross(r, J); for (let k = 0; k < 3; k++) { b.v[k] += J[k]; b.w[k] += a[k] * inv; }
              if (vn < -130 && !(hits.length && t - hits[hits.length - 1][0] < 0.05)) hits.push([t, clamp(-vn / 700, 0.15, 1)]);
            }
            for (let k = 0; k < 3; k++) b.p[k] += nn[k] * dep * 0.3;
          }
        }
        if (!b.in && b.p[0] < L.x1 - h * 1.8 && b.p[1] < L.y1 - h * 1.8) b.in = true;
        for (let k = 0; k < 3; k++) { b.p[k] += b.v[k] * dt; b.w[k] *= 0.9985; b.v[k] *= 0.9995; } b.q = spinQ(b.q, b.w, dt);
        mv = Math.max(mv, Math.hypot(...b.v) / 14, Math.hypot(...b.w) / 0.7);
      }
      const d = [0, 1, 2].map((k) => B[1].p[k] - B[0].p[k]), l = Math.hypot(...d) || 1, m = h * 2.5; // the two dice knock each other apart
      if (l < m) { const u = d.map((v) => v / l), rv = dot([0, 1, 2].map((k) => B[1].v[k] - B[0].v[k]), u); if (rv < 0) for (let k = 0; k < 3; k++) { B[0].v[k] += u[k] * rv * 0.75; B[1].v[k] -= u[k] * rv * 0.75; } for (let k = 0; k < 2; k++) { B[0].p[k] -= u[k] * (m - l) * 0.08; B[1].p[k] += u[k] * (m - l) * 0.08; } }
      still = mv < 1 ? still + 1 : 0;
      if (n % 2 === 0) rec.push(B.map((b) => ({ p: [...b.p], q: [...b.q] })));
    }
    // which side is up, and is it lying flat? (cocked dice are thrown again; the last try is taken as it lies)
    const up = B.map((b) => { let best = 0, k = 0; AX.forEach((a, i) => { const z = rot(b.q, a)[2]; if (z > best) { best = z; k = i; } }); return [k, best]; });
    if ((still < 24 || up.some((u) => u[1] < 0.985) || B.some((b) => b.p[2] > h * 1.4 || b.p[0] > L.x1 - h || b.p[1] > L.y1 - h)) && tries < 12) continue;
    // the pips: the value wanted goes on the side that's up, 7 minus it underneath, the rest round it as on a real die
    const pips = up.map(([k], i) => { const f = new Array(6), v = vals[i], o = k ^ 1, side = [0, 1, 2, 3, 4, 5].filter((s) => s !== k && s !== o), r = [1, 2, 3, 4, 5, 6].filter((x) => x !== v && x !== 7 - v); f[k] = v; f[o] = 7 - v; const a = r[Math.floor(Math.random() * 4)]; f[side[0]] = a; f[side[1]] = 7 - a; const c = r.find((x) => x !== a && x !== 7 - a); f[side[2]] = c; f[side[3]] = 7 - c; return f; });
    const T = rec.length / 120;
    return { T, hits, pips, at: (s) => rec[clamp(Math.floor(s * 120), 0, rec.length - 1)] };
  }
}

// a die at p (z up off the cloth), turned by q: seen from above and a little from the front
const VIEW = [0, 0.34, 0.94]; // towards the eye
export function drawDie(g, p, q, pips, h, a = 1) {
  const S = (x, y, z) => [x, y - z * 0.36];
  g.save(); g.globalAlpha = a;
  g.fillStyle = `rgba(0,0,0,${clamp(0.42 - p[2] / 600, 0.1, 0.42)})`; g.beginPath(); g.ellipse(p[0] + p[2] * 0.28, p[1] + p[2] * 0.1 + h * 0.2, h * 1.25, h * 1.1, 0, 0, 7); g.fill();
  const k = 1 + p[2] / 900; // (nearer the eye = bigger)
  AX.forEach((ax, i) => {
    const n = rot(q, ax); if (dot(n, VIEW) <= 0.02) return;
    const u = rot(q, AX[(Math.floor(i / 2) * 2 + 2) % 6]), v = rot(q, AX[(Math.floor(i / 2) * 2 + 4) % 6]), c = [p[0] + n[0] * h * k, p[1] + n[1] * h * k, p[2] + n[2] * h * k];
    const P = (s, t) => S(c[0] + (u[0] * s + v[0] * t) * h * k, c[1] + (u[1] * s + v[1] * t) * h * k, c[2] + (u[2] * s + v[2] * t) * h * k);
    const sh = clamp(0.5 + 0.5 * (n[2] * 0.9 - n[0] * 0.25 - n[1] * 0.2), 0.25, 1), r = 0.8;
    g.fillStyle = `rgb(${Math.round(80 + 140 * sh)},${Math.round(8 + 22 * sh)},${Math.round(14 + 26 * sh)})`; g.strokeStyle = g.fillStyle; g.lineWidth = 1.4; g.lineJoin = 'round';
    g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, t], j) => { const A = P(s, t * r), B = P(s * r, t); const [C, D] = j % 2 ? [B, A] : [A, B]; j ? g.lineTo(...C) : g.moveTo(...C); g.quadraticCurveTo(...P(s, t), ...D); }); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * sh})`; for (const [s, t] of V[pips[i]]) { g.beginPath(); for (let m = 0; m < 10; m++) { const A = P(s * 0.52 + Math.cos(m * 0.628) * 0.19, t * 0.52 + Math.sin(m * 0.628) * 0.19); m ? g.lineTo(...A) : g.moveTo(...A); } g.closePath(); g.fill(); }
  });
  g.restore();
}
export const flat = (v) => ({ q: [0, 0, 0, 1], pips: [3, 4, v === 2 || v === 5 ? 1 : 2, v === 2 || v === 5 ? 6 : 5, v, 7 - v] }); // a die at rest showing v (for the tray)
