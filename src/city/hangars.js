// Hangars that are properties (tier 'hangar' in regions/davenport.js, regions/moline.js and regions/geneseo.js): the door spots.
// The building whose footprint holds one is drawn as a metal hangar (tile.js) and gets big doors (property.js).
// Keep in step with those region props.
export const HANGAR_DOORS = [
  [-496.3, -9566.6], [-452, -9567.4], [-340, -9568.8], // Davenport Municipal A, B, C
  [6960, 7917], [7040, 7918], [7170, 7921], [5090, 7938.6], // Quad City International east ramp 1-3, west ramp corporate
  [36703.5, 8555.2], // Geneseo: the farm shed off Ford Rd on the east edge of town, doors onto the fields
];
// is one of them inside this footprint (or within 4 m of its walls: the door sits just outside)
export function hangarIn(pts, inPoly) {
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { a = Math.min(a, pts[i]); b = Math.max(b, pts[i]); c = Math.min(c, pts[i + 1]); d = Math.max(d, pts[i + 1]); }
  for (const [x, z] of HANGAR_DOORS) {
    if (x < a - 4 || x > b + 4 || z < c - 4 || z > d + 4) continue;
    for (const [ox, oz] of [[0, 0], [0, -4], [0, 4], [-4, 0], [4, 0]]) if (inPoly(x + ox, z + oz, pts)) return true;
  }
  return false;
}
