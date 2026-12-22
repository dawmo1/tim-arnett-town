// Region `ground` entries (src/regions): what a patch of the map's ground really is, where the data only has it as one
// sheet of paving (a casino's lawns and lots). { pts: [x, z, ...], to, from: [classes], aisles }: ground cells inside the
// outline that are one of `from` become `to`; aisles paints stalls down both sides of the tile's own parking aisles
// (t.l.pa) inside it, with a lamp between the rows now and then and a car in some of them. Runs once, as a tile arrives,
// before anything is built from it, so every game sees the same lot.
import { regionsIn } from '../regions/index.js';
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const LOT = 4, W = 2.7, D = 5.4, HALF = 3.1; // stall width and depth, half the aisle

export function repaint(t, TILE, roadNear) { // roadNear(x, z): how far the nearest road's edge is
  const list = []; for (const r of regionsIn(t.ox, t.oz, t.ox + TILE, t.oz + TILE)) for (const g of r.ground || []) list.push(g);
  if (!list.length) return;
  let hit = false;
  for (const g of list) for (let j = 0; j < 50; j++) for (let i = 0; i < 50; i++) {
    const k = j * 50 + i; if (g.from.includes(t.c[k]) && inside(t.ox + i * 4 + 2, t.oz + j * 4 + 2, g.pts)) { t.c[k] = g.to; hit = true; }
  }
  if (!hit) return;
  const lines = (t.l.pa || []).map((P) => { const o = []; for (let i = 0; i < P.length; i += 2) o.push([P[i], P[i + 1]]); return o; });
  const cls = (x, z) => (x < 0 || z < 0 || x >= TILE || z >= TILE ? -1 : t.c[Math.floor(z / 4) * 50 + Math.floor(x / 4)]);
  const off = (x, z, not) => { let b = 1e9; for (const P of lines) for (let i = 1; i < P.length; i++) { if (P === not) continue; const [ax, az] = P[i - 1], dx = P[i][0] - ax, dz = P[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(ax + dx * u - x, az + dz * u - z)); } return b; };
  const stalls = [], lamps = [], cars = [];
  for (const g of list) if (g.aisles) for (const P of lines) for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az), n = Math.floor((L - 2) / W); if (n < 2) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, s0 = (L - n * W) / 2;
    for (const side of [1, -1]) {
      const nx = -uz * side, nz = ux * side; let open = false;
      for (let k = 0; k <= n; k++) {
        const s = s0 + k * W, mx = ax + ux * (s + W / 2) + nx * (HALF + D / 2), mz = az + uz * (s + W / 2) + nz * (HALF + D / 2);
        const ok = k < n && inside(mx + t.ox, mz + t.oz, g.pts) && [0.4, D - 0.4].every((d) => cls(mx + nx * (d - D / 2), mz + nz * (d - D / 2)) === LOT) && off(mx, mz, P) > HALF + 1.4 && roadNear(mx + t.ox, mz + t.oz) > 2.4;
        const lx = ax + ux * s + nx * HALF, lz = az + uz * s + nz * HALF;
        if (ok || open) stalls.push(lx + t.ox, lz + t.oz, lx + nx * D + t.ox, lz + nz * D + t.oz);
        if (ok) {
          if (hash(mx + t.ox, mz + t.oz) < 0.3) cars.push(mx, mz, Math.atan2(nx, nz) + (hash(mz, mx) < 0.7 ? 0 : Math.PI), 1);
          if (side > 0 && k % 12 === 6) lamps.push({ x: ax + ux * s + nx * (HALF + D + 0.7) + t.ox, z: az + uz * s + nz * (HALF + D + 0.7) + t.oz, h: Math.atan2(nx, nz) });
        }
        open = ok;
      }
    }
  }
  if (!stalls.length) return;
  t.stalls = stalls; t.lotLamps = lamps; t.k = [...t.k, ...cars];
}
