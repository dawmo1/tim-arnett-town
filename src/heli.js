// Helicopter hit zones, shared by the police helicopters (police.js) and the flyable ones (vehicles.js).
// A bullet is tested against boxes in the helicopter's own frame (x right, y up, z forward, turned by its heading h):
// the cabin, the tail boom and fin, the main rotor disc and the pilot's seat behind the windscreen.
// Zones scale the damage (the tail rotor and the blades are the weak spots) and a pilot hit can kill the pilot outright.
import { rayOBB, raySphere } from './util.js';

// boxes [cx, cy, cz, hx, hy, hz] from the origin; rotor [cx, cy, cz, radius]; pilot sphere [x, y, z, r]
// police: the origin is the middle of the cabin (police.js heliMesh); player: the ground under the skids (carmodel.js)
export const SHAPES = {
  police: { body: [[0, 0, 0.3, 1.2, 0.95, 2.3], [0, 0.2, 2.4, 1.0, 0.5, 0.6]], tail: [[0, 0.3, -3.8, 0.25, 0.25, 2.25], [0, 0.9, -5.9, 0.06, 0.7, 0.4]], rotor: [0, 1.2, 0.3, 5], pilot: [0.45, 0.35, 2.15, 0.45] },
  player: { body: [[0, 1.3, 0.4, 1.2, 0.95, 2.2], [0, 1.6, 2.4, 1.05, 0.5, 0.65]], tail: [[0, 1.55, -3.9, 0.23, 0.23, 2.3], [0, 2.1, -6.0, 0.06, 0.65, 0.4]], rotor: [0, 2.4, 0.4, 5], pilot: [0.45, 1.65, 2.2, 0.45] },
  // the Riverhawk transport (TYPES hshape 'transport', assets/src/cars4.py): cockpit and cabin, the engines on the roof, the long
  // boom and swept fin, a 16.4 m rotor; origin on the ground under the wheels
  transport: { body: [[0, 1.55, 2.9, 1.2, 1.0, 4.1], [0, 2.8, 1.5, 0.95, 0.35, 1.9]], tail: [[0, 2.0, -3.4, 0.4, 0.38, 2.4], [0, 3.1, -7.1, 0.12, 1.15, 0.95]], rotor: [0, 3.9, 2.4, 8.2], pilot: [0.52, 1.7, 5.05, 0.45] },
};
// damage multipliers by zone (a cabin hit is armoured like a cop car)
export const MUL = { body: 0.6, tail: 1.4, rotor: 1.7, pilot: 0.6 };
// chance a round through the windscreen kills the pilot: a pistol about 1 in 3, a rifle 1 in 2
export const pilotChance = (dmg) => Math.min(1, Math.max(0.1, dmg / 70));

// The result of the last heliRay (reused, no allocation): t along the ray, zone name.
export const hit = { t: Infinity, zone: '' };
// o, d: ray origin and unit direction; (x, y, z, h) the helicopter; S one of SHAPES. Returns hit.t (Infinity = missed).
export function heliRay(o, d, x, y, z, h, S, maxT = 1e9) {
  const c = Math.cos(h), s = Math.sin(h);
  hit.t = Infinity; hit.zone = '';
  for (let k = 0; k < 2; k++) {
    const L = k ? S.tail : S.body;
    for (let i = 0; i < L.length; i++) {
      const b = L[i];
      const t = rayOBB(o.x, o.y, o.z, d.x, d.y, d.z, x + b[0] * c + b[2] * s, y + b[1], z - b[0] * s + b[2] * c, c, -s, b[3], b[4], s, c, b[5]);
      if (t < hit.t) { hit.t = t; hit.zone = k ? 'tail' : 'body'; }
    }
  }
  // the pilot, seen through the glass: a hit on the cabin that goes on to pass the seat
  if (hit.zone === 'body') {
    const p = S.pilot;
    const tp = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c, p[3]);
    if (tp < hit.t + 1.4) hit.zone = 'pilot';
  }
  // the rotor disc: mostly air, so a pass through it catches a blade now and then
  const r = S.rotor;
  if (Math.abs(d.y) > 1e-4) {
    const t = (y + r[1] - o.y) / d.y;
    if (t > 0 && t < hit.t && t < maxT) {
      const px = o.x + d.x * t - (x + r[2] * s), pz = o.z + d.z * t - (z + r[2] * c);
      if (px * px + pz * pz < r[3] * r[3] && Math.random() < 0.3) { hit.t = t; hit.zone = 'rotor'; }
    }
  }
  return hit.t;
}
