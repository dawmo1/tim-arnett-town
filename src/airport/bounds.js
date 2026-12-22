// The airfield's edge: one ring round everything that's off limits, in map metres. A point with a third number is where a
// stretch without fence starts: 1 a building closes it, 2 a taxiway to a tenant's ramp (open, with warning boards), a
// name: one of ground.js's gates. No imports, so node can check it.
export const RING = [
  [4150, 8025], [5034, 8025, 2], [5082, 8025], [5128, 8025, 2], [5176, 8025], [5255, 8025], [5280, 8005], [5280, 7825], [5215, 7757], [5122, 7692], [5080, 7480], [5290, 7400], [5330, 7430], [5400, 7480], [5423, 7560], [5468, 7609], [5533, 7657], [5575, 7660], [5600, 7638], [5600, 7575], [5770, 7574],
  [5777.4, 7579.3, 'gA'], [5786.3, 7586], [5857, 7636, 1], [5843, 7655, 1], [5940, 7728, 1], [6002.5, 7759], [6032, 7780], [6058, 7800], [6075, 7850], [6075, 7943], [6115, 7947],
  [6182.1, 7885.1, 'gB'], [6190.2, 7877.6], [6220, 7850], [6290, 7808], [6420, 7803], [6478, 7826], [6560, 7850], [6640, 7880], [6700, 7950], [6726, 7980], [6732, 7979, 'gC'], [6743.2, 7976.6], [6776, 7996], [6782, 8040],
  [6925, 8040, 2], [6975, 8040], [7190, 8040, 2], [7240, 8040], [7270, 8040], [7300, 8100], [7340, 8200], [7340, 8330], [7200, 8450], [6960, 8600], [7020, 8900], [7000, 9000], [6400, 9040], [6382, 8960, 2], [6346, 8956], [6312, 8952, 2], [6268, 8947], [6172, 8937],
  [6164.9, 8940.4, 'gD'], [6154, 8940.4], [6152, 8915], [5650, 8915], [5645, 8925], [5490, 8950], [5470, 8990], [5442, 9060], [5432, 9138, 2], [5394, 9142], [5300, 9150], [5100, 9130], [5040, 9060], [5190, 8850], [4900, 8830], [4100, 8800], [4100, 8420], [4120, 8025],
];
let bx = null;
export function airside(x, z) {
  if (!bx) { bx = [Infinity, Infinity, -Infinity, -Infinity]; for (const [a, b] of RING) { bx[0] = Math.min(bx[0], a); bx[1] = Math.min(bx[1], b); bx[2] = Math.max(bx[2], a); bx[3] = Math.max(bx[3], b); } }
  if (x < bx[0] || z < bx[1] || x > bx[2] || z > bx[3]) return false;
  let c = false; for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) { const [a, b] = RING[i], [e, f] = RING[j]; if (b > z !== f > z && x < ((e - a) * (z - b)) / (f - b) + a) c = !c; }
  return c;
}
// the runways' centre lines and half widths (OpenStreetMap)
const RW = [[4207, 8228, 7261, 8289, 23], [5183, 7590, 6944, 8933, 23], [5151, 9059, 5955, 8360, 23]];
export function runway(x, z, pad = 6) {
  for (const [a, b, c, d, w] of RW) { const L = Math.hypot(c - a, d - b), u = (c - a) / L, v = (d - b) / L, s = (x - a) * u + (z - b) * v; if (s > -20 && s < L + 20 && Math.abs((z - b) * u - (x - a) * v) < w + pad) return true; }
  return false;
}
