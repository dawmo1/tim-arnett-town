// Room for a car: is a car-sized box at (x, z, heading h) clear of every other vehicle? Used wherever a car is put down
// out of nowhere (traffic spawns, parked cars, deliveries, mod shop exits), so no car ever appears inside another.
// Boxes are 2D (top view) oriented rectangles; heights are only used to skip things on another level (a bridge deck).
import { TYPES } from './vehicles.js';

const dims = (o) => { const T = o.T || TYPES[o.ti] || {}; return [(T.len || 4.6) / 2, (T.wid || 1.9) / 2]; };
// do two oriented rectangles (centre, heading, half length along the heading, half width) overlap, with margin m?
export function boxesOverlap(ax, az, ah, al, aw, bx, bz, bh, bl, bw, m = 0) {
  al += m; aw += m;
  const dx = bx - ax, dz = bz - az;
  const axes = [[Math.sin(ah), Math.cos(ah)], [Math.cos(ah), -Math.sin(ah)], [Math.sin(bh), Math.cos(bh)], [Math.cos(bh), -Math.sin(bh)]];
  for (const [ux, uz] of axes) {
    const ra = al * Math.abs(Math.sin(ah) * ux + Math.cos(ah) * uz) + aw * Math.abs(Math.cos(ah) * ux - Math.sin(ah) * uz);
    const rb = bl * Math.abs(Math.sin(bh) * ux + Math.cos(bh) * uz) + bw * Math.abs(Math.cos(bh) * ux - Math.sin(bh) * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb) return false;
  }
  return true;
}
// the first vehicle in `list` a car of type ti (or a {len, wid} T) at (x, z, h) would overlap; null when clear
export function carAt(list, x, z, h, ti, opts = {}) {
  const T = typeof ti === 'number' ? TYPES[ti] : ti, hl = (T?.len || 4.6) / 2, hw = (T?.wid || 1.9) / 2, m = opts.margin ?? 0.4, y = opts.y;
  for (const o of list) {
    if (!o || o === opts.ignore || o.exploded && o.sinkT > 0 || o.T?.heli && (o.air > 0 || o.y - (y ?? o.y) > 3)) continue;
    if (Math.abs(o.x - x) > 25 || Math.abs(o.z - z) > 25) continue;
    if (y !== undefined && o.y !== undefined && Math.abs(o.y - y) > 2.5) continue;
    const [ol, ow] = dims(o);
    if (boxesOverlap(x, z, h, hl, hw, o.x, o.z, o.h || 0, ol, ow, m)) return o;
  }
  return null;
}
export const spotClear = (list, x, z, h, ti, opts) => !carAt(list, x, z, h, ti, opts);
// A clear spot near (x, z) for a car facing h: the spot itself, else steps forward / back along the heading, then to
// the sides, up to `reach` metres. ok(x, z) can refuse a spot (off the road, in a wall). Returns {x, z} or null.
export function freeSpot(list, x, z, h, ti, opts = {}) {
  const reach = opts.reach ?? 30, ok = opts.ok || (() => true), fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  const T = typeof ti === 'number' ? TYPES[ti] : ti, step = Math.max(2.5, ((T?.len || 4.6) + 1) / 2);
  const tries = [[0, 0]];
  for (let d = step; d <= reach; d += step) tries.push([d, 0], [-d, 0]);
  for (const s of [3.2, -3.2, 6.4, -6.4]) for (let d = 0; d <= reach / 2; d += step) tries.push([d, s], ...(d ? [[-d, s]] : []));
  for (const [a, b] of tries) {
    const px = x + fx * a + rx * b, pz = z + fz * a + rz * b;
    if (!ok(px, pz)) continue;
    if (spotClear(list, px, pz, h, ti, opts)) return { x: px, z: pz };
  }
  return null;
}
