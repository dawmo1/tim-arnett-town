// The grounds of Balmy's casino in Rock Island (src/balmys.js): the map has the whole site as one paved lot; the real one
// has lawns and beds of ornamental grass round the hotel, the garage and the roadside sign. Pure data (no imports).
const P = [], tree = (x, z, t = 0, s = 1) => P.push({ kind: 'tree', x, z, tree: t, scale: s }), shrub = (x, z, s) => P.push({ kind: 'shrub', x, z, scale: s });
// along the hotel (its north-west face runs from -2872.8, 7013.8 on the heading -0.7425, 0.6699) and the garage's north side
for (let s = 13; s < 84; s += 2.4) { const o = 2.3 + (s % 3) * 0.35; shrub(-2872.8 - 0.7425 * s - 0.67 * o, 7013.8 + 0.6699 * s - 0.7425 * o, 0.8 + (s % 5) * 0.12); }
for (const [s, o, t] of [[16, 12, 2], [27, 14, 0], [40, 12, 2], [52, 15, 0], [64, 13, 2]]) tree(-2872.8 - 0.7425 * s - 0.67 * o, 7013.8 + 0.6699 * s - 0.7425 * o, t, 0.8);
for (let i = 0; i < 26; i++) shrub(-3172 + i * 3.7, 7074.6 + i * 1.235, 0.9 + (i % 4) * 0.12);
for (let i = 0; i < 5; i++) tree(-3168 + i * 21, 7068 + i * 6.9, 2, 0.85);
for (let i = 0; i < 9; i++) shrub(-3015.5 + i * 0.95, 6901.6 - (i % 2) * 0.8, 0.8); // round the sign's foot
for (let i = 0; i < 9; i++) shrub(-3016.5 + i * 0.95, 6906.6 + (i % 2) * 0.8, 0.8);
for (const [x, z] of [[-2905, 7120], [-2902, 7138], [-2910, 7168], [-2925, 7196], [-2990, 7236], [-3025, 7222]]) tree(x, z, 0, 1);
export const PLANTS = P;

// The map's ground classes (4 m cells) of a tile, with the paved ground round the casino as lawn, apart from the drive and
// the walk along the front (city/data.js, as a tile is read). 0 lawn, 5 paved, 11 building
const PLAZA = [[-3072, 7058, -3004, 7096], [-3004, 7070, -2948, 7090], [-2958, 7048, -2934, 7064]];
export function lawns(c, ox, oz) {
  if (ox + 200 < -3205 || ox > -2850 || oz + 200 < 6895 || oz > 7245) return c;
  for (let j = 0; j < 50; j++) for (let i = 0; i < 50; i++) {
    const x = ox + i * 4 + 2, z = oz + j * 4 + 2, k = c[j * 50 + i];
    if ((k !== 5 && k !== 11 && k !== 6) || x < -3205 || x > -2850 || z < 6895 || z > 7245) continue;
    c[j * 50 + i] = PLAZA.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]) ? 5 : 0;
  }
  return c;
}
