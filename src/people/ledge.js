// Climbing and vaulting (Phase 10, ANI-02): jump at something low in front of you and you go over or up it.
// findLedge looks for a ledge 0.6-2.2 m over your feet within an arm's reach in front, in the collision boxes (map
// buildings, walls, fences and every landmark / region model's boxes: W.rayBuildings and W.solidTopAt), and on parked
// vehicles. What it finds decides the move:
//   - thin and low (a fence, a garden wall, a bonnet): a speed vault over it to the ground on the far side;
//   - a top you can stand on: a quick mantle onto it under 1.3 m, a full climb (hands, haul, knee up) above that.
// Nothing is offered that would put you inside a wall or under the map: the landing spot has to be clear for a body
// (W.pushOutCircle at that height), the head has to fit over the top, and the far side's ground has to be there and
// no more than 3.5 m down. The move itself (main.js me.move) arcs over the top, so the path never cuts through it.
export const LEDGE_MIN = 0.6, LEDGE_MAX = 2.2;

// W: world.js; p: { x, y, z, h }; cars: vehicles to vault (parked ones); pushCar(x, z, r, v): pushes a circle out of a car
// Returns { kind: 'vault' | 'climb', dur, to: { x, y, z }, peak } or null.
export function findLedge(W, p, cars, pushCar) {
  const fx = Math.sin(p.h), fz = Math.cos(p.h);
  // a car in front: over the bonnet (or the boot), the far side clear and on the ground
  for (const v of cars) {
    if (!v.T || v.T.bike || v.T.boat || v.T.heli || v.T.plane || Math.abs(v.x - p.x) > 5 || Math.abs(v.z - p.z) > 5) continue;
    const top = (v.y ?? 0) + Math.min(v.T.hgt, 1.6) * (v.T.hgt > 1.95 ? 1 : 0.62); // (a car: the bonnet line; a van: its roof is too high)
    const rise = top - p.y;
    if (rise < 0.3 || rise > 1.5) continue;
    const ax = p.x + fx * 0.9, az = p.z + fz * 0.9, q = pushCar(ax, az, 0.3, v);
    if (Math.hypot(q.x - ax, q.z - az) < 1e-3) continue;
    // across: far enough to clear the car's width (or its length, end on)
    const c = Math.abs(Math.cos(v.h - p.h)), across = (v.T.wid * c + v.T.len * (1 - c)) * 0.5 + 1.0 + Math.hypot(v.x - p.x, v.z - p.z) * 0.6;
    const tx = p.x + fx * Math.min(5, across), tz = p.z + fz * Math.min(5, across);
    const ty = W.groundHeight(tx, tz);
    if (!(ty > p.y - 3.5) || W.pushOutCircle(tx, tz, 0.4, ty).hit || Math.hypot(pushCar(tx, tz, 0.4, v).x - tx, pushCar(tx, tz, 0.4, v).z - tz) > 1e-3) return null;
    return { kind: 'vault', dur: 0.75, to: { x: tx, y: ty, z: tz }, peak: top + 0.2 };
  }
  // a wall in front: the nearest box face at knee, waist or chest height within reach
  let t = Infinity;
  for (const dy of [0.45, 0.9, 1.4]) { const d = W.rayBuildings(p.x, p.y + dy, p.z, fx, 0, fz, 1.1); if (d < t) t = d; }
  if (t > 1.05) return null;
  // the top: the highest box top just past the face that's within reach (a roof, a wall top, a parapet, a ledge)
  const ix = p.x + fx * (t + 0.15), iz = p.z + fz * (t + 0.15);
  let top = W.solidTopAt(ix, iz, p.y + LEDGE_MAX, 0);
  const roof = W.roofAt ? W.roofAt(ix, iz) : -Infinity;
  if (roof - p.y > LEDGE_MIN && roof - p.y < LEDGE_MAX + 0.01 && !(top > roof)) top = roof;
  const rise = top - p.y;
  if (!(rise >= LEDGE_MIN - 0.1 && rise <= LEDGE_MAX)) return null;
  // the head fits over it: no box from the top up to head height just past the face
  if (W.rayBuildings(ix, top + 0.25, iz, 0, 1, 0, 1.7) < 1.6) return null;
  // how deep the top is: step along it until it drops away
  let depth = 0;
  for (let d = 0.2; d <= 1.6; d += 0.2) {
    const sx = p.x + fx * (t + d), sz = p.z + fz * (t + d);
    const st = W.solidTopAt(sx, sz, top + 0.3, 0), rf = W.roofAt ? W.roofAt(sx, sz) : -Infinity;
    if (Math.max(st, Math.abs(rf - top) < 0.3 ? rf : -Infinity) < top - 0.35) break;
    depth = d;
  }
  if (depth < 0.9 && rise < 1.45) { // a fence or a low wall: over it
    const tx = p.x + fx * (t + depth + 0.75), tz = p.z + fz * (t + depth + 0.75), ty = W.groundHeight(tx, tz);
    if (ty > p.y - 3.5 && ty < top - 0.4 && !W.pushOutCircle(tx, tz, 0.4, ty).hit && W.lineOfSight(p.x, top + 0.45, p.z, tx, top + 0.45, tz))
      return { kind: 'vault', dur: 0.62 + rise * 0.1, to: { x: tx, y: ty, z: tz }, peak: top + 0.3 };
  }
  // onto the top: stand 0.45 m past the edge (or on what there is of it), with room for a body
  const on = Math.min(0.45, Math.max(0.2, depth - 0.05));
  const tx = p.x + fx * (t + on), tz = p.z + fz * (t + on);
  if (W.pushOutCircle(tx, tz, 0.3, top + 0.05).hit) return null;
  return rise < 1.3 ? { kind: 'climb', dur: 0.55 + rise * 0.2, to: { x: tx, y: top + 0.05, z: tz }, peak: top + 0.25, mantle: true }
    : { kind: 'climb', dur: 0.9 + (rise - 1.3) * 0.35, to: { x: tx, y: top + 0.05, z: tz }, peak: top + 0.25 };
}
