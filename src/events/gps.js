// The GPS during street events and side jobs (Dain, 2026-12-22: "some missions don't give a waypoint"): the route always
// goes to what the mission wants next: its destination, else the thing or person it's about (the same spot as its map
// icon, so a chase keeps pointing at the one you're after). Business jobs, heist setups, co-op jobs and races set their
// own (ev.wp). A waypoint you had before comes back when the mission's over; one you set or clear yourself during it is
// left alone until the mission moves on to its next step.
import { K, dP } from './kit.js';

let cur = null, kept = null, gps = null, hand = null, last = null, t = 0;
const wp = () => K.ctx.getWaypoint?.() || null;
const ours = (w) => !!w && !!gps && Math.hypot(w.x - gps.x, w.z - gps.z) < 1;
function over() {
  if (cur && (ours(wp()) || (!wp() && gps && !hand))) { K.ctx.clearWaypoint?.(gps.x, gps.z); if (kept && dP(kept.x, kept.z) > 40) K.ctx.waypoint?.(kept.x, kept.z); }
  cur = kept = gps = hand = last = null;
}
// ev: the event you're on ({ dest, x, z }), or null
export function eventGps(dt, ev) {
  if (!K.ctx.getWaypoint) return; // (story mode's own: story/index.js storyGps)
  if (ev?.wp) { cur = kept = gps = hand = last = null; return; }
  if (ev !== cur) { over(); cur = ev; if (ev) { const w = wp(); kept = w && { x: w.x, z: w.z }; t = 0; } }
  if (!ev || (t -= dt) > 0) return;
  t = 0.5;
  const at = ev.dest || ev, x = at.x, z = at.z; if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  const step = !last || Math.hypot(x - last.x, z - last.z) > 60; // (the target jumped: the next step, not someone running)
  last = { x, z };
  const w = wp(), d = dP(x, z);
  if (step) hand = null;
  else if (gps && !hand && !ours(w) && (w || dP(gps.x, gps.z) > 45)) hand = true; // (set or cleared by hand)
  if (hand || d < 40) return;
  if (gps && ours(w) && Math.hypot(gps.x - x, gps.z - z) < 25) return;
  K.ctx.waypoint?.(x, z, !step && ours(w)); gps = { x, z };
}
