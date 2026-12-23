// School zones (Dain, 2026-12-22): a little circle round every school (not drawn on the maps: Dain, 2026-12-23, it cluttered them). Inside one nobody can hold or fire a
// weapon (fists only), and the clocks of a contract on you and of combat logging stand still. Online only.
// Schools are the real ones on the map (OpenStreetMap); offices and the like that only belong to a school are left out.
import * as W from './world.js';

export const R = 75; // metres
const KINDS = new Set(['school', 'college', 'university']);
let zones = null;
export function all() {
  if (zones || !W.D.index?.poi) return zones || [];
  const out = [];
  for (const p of W.D.index.poi) if (KINDS.has(p.kind) && !/\boffice\b|administrat|warehouse|driving school|transportation/i.test(p.name || '') && !out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 60)) out.push({ x: p.x, z: p.z, r: R, name: p.name || 'School' });
  return (zones = out);
}
export const at = (x, z) => all().find((s) => Math.abs(s.x - x) < s.r && Math.abs(s.z - z) < s.r && Math.hypot(s.x - x, s.z - z) < s.r) || null;
