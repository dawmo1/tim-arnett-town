// The grounds of the Rhythm Ditty Casino Resort (the real Rhythm City, 7077 Elmore Ave): pure data for davenport.js, and
// the place's own axes for src/rhythmsite.js. u runs along the front of the building (east), v out towards Elmore
// Avenue; the building's outline, the drives and the lot aisles all line up with them (OSM).
export const RHYTHM_SITE = { x: 3893.6, z: -7836, a: 0.2672 };
const C = Math.cos(RHYTHM_SITE.a), S = Math.sin(RHYTHM_SITE.a);
export const at = (u, v) => [RHYTHM_SITE.x + u * C - v * S, RHYTHM_SITE.z + u * S + v * C]; // building axes -> map metres
const poly = (...p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(...at(p[i], p[i + 1])); return o; };
const put = (kind, u, v, o = {}) => { const [x, z] = at(u, v); return { kind, x, z, ...o }; };
const LAWN = 0, LOT = 4, PAVED = 5; // ground classes (city/data.js C)

// The map data has the whole site down as one sheet of paving. to: what it becomes, over cells that are one of `from`;
// aisles: stalls (and some parked cars) down both sides of the map's own parking aisles.
export const RHYTHM_GROUND = [
  { to: LOT, from: [PAVED], aisles: true, pts: poly(-232, -62, -113, -102, 98, -158, 236, -184, 262, -12, 236, 60, 152, 158, 100, 134, 31, 129, -16, 131, -166, 170, -236, 70) },
  { to: PAVED, from: [LOT], pts: poly(-34, -30, 22, -30, 22, 26, -24, 26, -34, 4) },
  { to: LAWN, from: [LOT, PAVED], pts: poly(-14, 26, -18, 33, -14, 43, -8, 46, 14, 46, 21, 40, 24, 33, 20, 26) }, // the island in the drive
  { to: LAWN, from: [LOT, PAVED], pts: poly(-9, 53, 14, 53, 8, 74, 6, 98, 8, 148, -1, 148, 0, 98, -2, 74) }, // the median with the sign
  { to: LAWN, from: [LOT, PAVED], pts: poly(-16, 62, -10, 62, -5, 98, -5, 146, -16, 134) },
  { to: LAWN, from: [PAVED], pts: poly(-5, 120, -5, 150, -34, 152, -168, 180, -170, 166, -34, 128) }, { to: LAWN, from: [PAVED], pts: poly(14, 126, 100, 126, 154, 150, 154, 172, 100, 152, 12, 150) }, // along Elmore
  { to: LAWN, from: [LOT, PAVED], pts: poly(14, 66, 21, 74, 23, 122, 30, 130, 14, 148, 11, 98) },
  { to: LAWN, from: [LOT, PAVED], pts: poly(-107, -24, -32, -24, -16, -28, -16, -3, -30, 6, -26, 20, -26, 46, -46, 48, -46, -17, -107, -17) }, // in front of the hotel, west of the drive
  { to: LAWN, from: [LOT, PAVED], pts: poly(18, 2, 71, 2, 74, 6, 99, 6, 99, 12, 58, 12, 58, 43, 29, 43, 31, 30, 27, 16) }, // along the front wall
];

const P = [];
// street trees down the median, on the island and along the front, clear of the sign and the doors
for (const [u, v, s, t = 2] of [[2.5, 62, 0.8], [3, 84, 0.85], [3, 98, 0.8], [3.4, 140, 0.8], [-10, 78, 0.9], [-10, 104, 0.95], [-10.5, 126, 0.9], [17, 84, 0.9], [18, 108, 0.95], [20, 128, 0.9],
  [-11, 39, 0.75], [14, 40, 0.75], [-34, 0, 0.9], [-38, 16, 1], [-36, 34, 0.95], [-42, -10, 0.85], [-54, -20, 0.7], [-74, -20, 0.7], [-94, -20, 0.7],
  [33, 22, 0.9], [44, 34, 1], [52, 20, 0.9], [36, 38, 0.95], [84, 9.6, 0.7], [95, 9.4, 0.75], [100, -2, 0.8, 1], [101, -8, 0.95, 1], [102, -14, 0.85, 1], [-36, 27, 0.8, 1], [-39, 25, 0.95, 1]]) P.push(put('tree', u, v, { tree: t, scale: s }));
// clipped beds: along the hotel, the front wall, the wave corner and round the island's flags
for (let u = -103; u < -36; u += 2.3) P.push(put('shrub', u, -20.6 + (Math.round(u * 7) % 3) * 0.25, { scale: 0.85 + ((Math.round(u * 13) % 5) * 0.06) }));
for (let u = 19; u < 70; u += 1.9) P.push(put('shrub', u, 4.6 + (Math.round(u * 5) % 3) * 0.35, { scale: 0.7 + ((Math.round(u * 11) % 5) * 0.07) }));
for (let k = 0; k < 9; k++) P.push(put('shrub', 73 + k * 1.7, 8.1, { scale: 0.8 }));
for (let k = 0; k < 14; k++) { const b = (k / 14) * 6.283; P.push(put('shrub', 1.5 + Math.cos(b) * 6.4, 34 + Math.sin(b) * 2.7, { scale: 0.65 })); }
for (let k = 0; k < 8; k++) P.push(put('shrub', 1.1 + (k % 2) * 5.6, 124.6 + Math.floor(k / 2) * 2.2, { scale: 0.75 }));
// flags on the island (Iowa's, the country's and the casino's in life), benches and bins by the doors, lamps down the drive
for (const u of [-2, 1.5, 5]) P.push(put('prop', u, 34, { prop: 'flagpole', h: -RHYTHM_SITE.a }));
for (const [k, u, v, h] of [['bench', -12.4, 5.2, 0], ['bench', 13.6, 5.2, 0], ['bin', -8.4, 5.4, 0], ['bin', 16, 5.4, 0], ['planter', -6.6, 7.6, 0], ['planter', 8.6, 7.6, 0]]) P.push(put('prop', u, v, { prop: k, h: h - RHYTHM_SITE.a }));
for (const [u, v] of [[1.8, 74], [2.6, 110], [-29, 34], [31, 26], [-24, 6], [27, 7], [50, 12], [72, 11.4], [-60, -17.6], [-90, -17.6]]) P.push(put('light', u, v));
export const RHYTHM_PLACES = P;
