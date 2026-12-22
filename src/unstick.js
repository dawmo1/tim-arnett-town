// A safety net against getting stuck (Dain, 2026-12-09: "some people are having issues with getting stuck in roads"):
// you on foot, or the car you're driving, gets put back on open ground close by when
//  - you're under the ground (below the raw terrain) for a second, or
//  - you're inside a building's walls (a map building's footprint, below its roof) for a second: there's no way out of
//    one (a car door against the wall, a roof that ended, a sharp corner at a low frame rate), or
//  - you've been trying to move for 3 s without getting anywhere and every way out is blocked (the ground's step rule
//    that makes a tall step a wall, the map edge, or the inside of a wall's collision box), or
//  - at the wheel, you've tried both forward and reverse for 6 s and still not moved (a car that can't even back away).
// Pushing into a wall you could just back away from never counts. main.js calls tick() every frame you're in control.
import * as W from './world.js';

const STEP = 0.7; // vehicles.js / main.js: ground this much above you is a wall
const S = { ax: 0, az: 0, t: 0, below: 0, inside: 0, tried: 0, cool: 0, key: null };
export function reset() { S.t = 0; S.below = 0; S.inside = 0; S.tried = 0; S.key = null; }

// o: { car: bool, x, y, z, h, len, wid, try: pushing to move (car: 1 forward, -1 back; on foot: true), else 0 }.
// Returns null, or { x, y, z } to put you (the car's y is its ground).
export function tick(dt, o) {
  S.cool = Math.max(0, S.cool - dt);
  const key = o.car ? 'c' : 'f';
  if (S.key !== key) { reset(); S.key = key; S.ax = o.x; S.az = o.z; }
  if (!W.isLand(o.x, o.z, o.y) || !W.tiles.has(`${Math.floor(o.x / 200)}_${Math.floor(o.z / 200)}`)) { reset(); return null; }
  // under the ground
  S.below = o.y < W.terrainHeight(o.x, o.z) - 0.4 ? S.below + dt : 0;
  // shut in a building
  S.inside = W.walledAt(o.x, o.z) > o.y + 1 ? S.inside + dt : 0;
  let stuck = S.below > 1 || S.inside > 1;
  // trying, and not getting anywhere
  if (Math.hypot(o.x - S.ax, o.z - S.az) > 0.6) { S.ax = o.x; S.az = o.z; S.t = 0; S.tried = 0; }
  else if (o.try) {
    S.t += dt;
    if (o.car) S.tried |= o.try > 0 ? 1 : 2;
    if (S.t > 3 && !stuck && trapped(o)) stuck = true;
    if (S.t > 6 && S.tried === 3) stuck = true;
  }
  // (the wait is there to stop a rescue loop on the pushing rule; inside a building's walls there's no way out at all, so
  // it's cut short: a windshield launch into a warehouse right after the car's own rescue left people in there, QA-04)
  if (!stuck || S.cool > (S.inside > 1 ? 4.5 : 0)) return null;
  const at = spot(o);
  reset(); S.cool = 6;
  if (at) { S.ax = at.x; S.az = at.z; }
  return at;
}

// the step rule (main.js on foot, vehicles.js for cars) at (x, z) from height y: a wall there?
function wall(o, x, z) {
  if (W.offMap(x, z)) return true;
  if (!W.isLand(x, z, o.y)) return false; // (water: you'd swim / sink, not be stuck)
  return (o.car ? W.groundHeight(x, z, o.y) : W.surfaceHeight(x, z, o.y)) - o.y > STEP;
}
// inside a building's or a wall's collision box (pushing out of it can't get you clear)
function boxed(x, z, r, y) {
  const p = W.pushOutCircle(x, z, r, y);
  if (!p.hit) return false;
  return W.pushOutCircle(p.x, p.z, r, y).hit || Math.hypot(p.x - x, p.z - z) > r + 0.6;
}
// every way out blocked?
function trapped(o) {
  if (o.car) {
    const fx = Math.sin(o.h), fz = Math.cos(o.h), L = o.len / 2 + 0.5;
    const ahead = wall(o, o.x + fx * L, o.z + fz * L), behind = wall(o, o.x - fx * L, o.z - fz * L);
    return (ahead && behind) || boxed(o.x, o.z, Math.min(1, o.wid / 2), o.y + 0.5);
  }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (!wall(o, o.x + Math.sin(a) * 0.4, o.z + Math.cos(a) * 0.4)) return boxed(o.x, o.z, 0.4, o.y); }
  return true;
}
// the nearest open spot: on land, inside the map, out of every box and building, no tall step from it (roads and paths
// first); from inside a building out to 70 m (a big warehouse's walls can be that far)
function spot(o) {
  const r = o.car ? Math.max(1.1, o.wid / 2 + 0.3) : 0.45, fx = Math.sin(o.h || 0), fz = Math.cos(o.h || 0), L = o.car ? o.len / 2 - 0.4 : 0;
  const far = W.walledAt(o.x, o.z) > o.y + 1 ? 70 : 24;
  let best = null, bs = Infinity;
  for (let d = o.car ? 1.5 : 0.8; d <= far && !best; d += d < 6 ? 0.75 : d < 24 ? 1.5 : 3) {
    for (let k = 0, n = Math.max(8, Math.round(d * 4)); k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d;
      if (W.offMap(x, z) || !W.isLand(x, z) || !W.tiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`)) continue;
      const y = W.groundHeight(x, z, o.y + 1); // (a deck you're on or just under; else the ground)
      if (Math.abs(y - W.groundHeight(x, z, y - 0.2)) > 0.01) continue; // (a deck overhead that the step rule would call a wall)
      if (W.walledAt(x, z) > y + 1) continue; // (in a building)
      let ok = true;
      for (const s of o.car ? [-L, 0, L] : [0]) if (W.pushOutCircle(x + fx * s, z + fz * s, r, y + 0.5).hit) { ok = false; break; }
      if (!ok) continue;
      let lip = false; // no wall straight round it (you'd be stuck again)
      for (let j = 0; j < 4 && !lip; j++) { const b = (j / 4) * Math.PI * 2; lip = W.groundHeight(x + Math.sin(b) * 0.6, z + Math.cos(b) * 0.6, y) - y > STEP; }
      if (lip) continue;
      const c = W.classAt(x, z), score = d + (c === W.C.road || c === W.C.walk || c === W.C.parking || c === W.C.paved ? 0 : 3) + Math.max(0, Math.abs(y - o.y) - 1);
      if (score < bs) { bs = score; best = { x, y, z }; }
    }
  }
  return best;
}
