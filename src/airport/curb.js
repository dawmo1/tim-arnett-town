// People outside the terminal: travellers with bags at the curb, at the taxi rank and going in and out of the doors. Only
// while you're near, and the same few walkers the whole time (they turn round out of sight behind the glass or by a car).
import { addScripted, dropScripted } from '../npc.js';
import { setProp } from '../character.js';
import { T, hd } from './terminal.js';

// standing: [a, b, heading in the building's frame, pose]
const STAND = [[25.6, -1.7, 2.6, 'phone'], [36.5, -1.75, 3.4, 0], [37.6, -1.6, -1.2, 0], [53.2, -1.7, 3.1, 'phone'], [71.5, -1.75, 2.2, 0], [84.2, -1.7, 3.6, 'phone'], [108.4, -1.7, 3, 0], [109.6, -1.6, -1.6, 0], [150.5, -1.6, 3.2, 'phone'], [167.4, -1.6, 2.7, 0]];
// walking to and fro along the front, between the doors' walk-ups: [from a, to a, b, start]
const WALK = [[7, 24.5, -0.7, 0.2], [57, 36, -0.7, 0.6], [94.5, 67.5, -0.7, 0.1], [105.5, 119, -0.7, 0.8], [165.5, 182, -1.1, 0.4]];
let on = null;
export function updateCurb(me, low) {
  const [x, z] = T(75, -4), d = Math.hypot(me.x - x, me.z - z);
  if (!on) { if (d > 110) return; on = []; const n = low ? 2 : 1;
    STAND.forEach(([a, b, h, pose], i) => { if (i % n) return; const [px, pz] = T(a, b), w = addScripted('walk', px, pz, hd(h)); w.script.pose = pose ? { [pose]: true } : {}; w.curb = 1; if (i % 3 === 1) setProp(w.ch, 'duffelBack', true); on.push({ w }); });
    WALK.forEach(([a, c, b, k], i) => { if (i % n) return; const [px, pz] = T(a + (c - a) * k, b), w = addScripted('walk', px, pz, 0); w.curb = 1; if (i % 2) setProp(w.ch, 'duffelBack', true); on.push({ w, to: c, a, c, b }); });
    return; }
  if (d > 150) { for (const o of on) dropScripted(o.w); on = null; return; }
  for (const o of on) { if (!o.to || o.w.dead || o.w.mode !== 'script') continue; const [tx, tz] = T(o.to, o.b), dx = tx - o.w.x, dz = tz - o.w.z; if (Math.hypot(dx, dz) < 1) o.to = o.to === o.c ? o.a : o.c; else { o.w.h = Math.atan2(dx, dz); o.w.script.speed = 1.25; } }
}
export const curbCases = () => STAND.map(([a, b, h], i) => [...T(a + 0.45, b + 0.15), hd(h), i]);
