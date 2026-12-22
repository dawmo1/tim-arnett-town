// Where a wide roadside sign can stand (2026-12-22): the "Welcome to ___" boards at the town limits (landmarks.js) and the
// region modules' wide signs (detail.js regionPlaces). The map data only says where a road crosses the town line and which
// way it runs, and a town line usually runs down a street or through a junction, so the old spot (right of that one road)
// was often another road's lane. tools/check-signs.mjs tries every one of them.
import { G, C, edgesNear, nearestEdge, closestOnEdge, pointOnEdge, terrainHeight, classAt } from './data.js';
import { roadHit, inBuilding } from './detail.js';
import { doorsIn, doorHit } from './doors.js';

const BADGROUND = new Set([C.water, C.pond, C.creek, C.parking, C.walk, C.road, C.building, C.rail]);
// can a board w metres wide, facing along (sin h, cos h), stand at (x, z)?
export function signFits(x, z, h, w) {
  const ux = Math.cos(h), uz = -Math.sin(h), D = doorsIn(x - 15, z - 15, x + 15, z + 15), y = terrainHeight(x, z);
  if (y < 0.6) return false;
  for (let k = -2; k <= 2; k++) {
    const px = x + ux * w * k / 4, pz = z + uz * w * k / 4;
    if (roadHit(px, pz, 1.2) || BADGROUND.has(classAt(px, pz)) || inBuilding(px, pz, 2.5) || doorHit(D, px, pz, 1)) return false;
    if (Math.abs(terrainHeight(px, pz) - y) > 0.9) return false; // (a ditch or a bank)
  }
  for (const id of edgesNear(x, z, 25)) { const e = G.edges[id]; if (e) for (const k of [e.a, e.b]) if (G.adj[k].length > 2 && Math.hypot(G.nodes.x[k] - x, G.nodes.z[k] - z) < e.width / 2 + 9) return false; } // (not in a corner's sight line)
  return true;
}
// The nearest spot beside the road at (x, z) for drivers heading along h: on their right if it can be, square to the road,
// up to 130 m along it. Returns { x, z, h (the way it faces), d (how far it moved) } or null.
export function signSpot(x, z, h, w) {
  const q = nearestEdge(x, z, 45, (e) => e.cls !== 'service' && !e.bridge && !(e.flags & 1)); if (!q) return null;
  let best = null;
  const e = q.e, look = (e, s0, sgn, used, left) => { // (sgn: which way along the edge the driver goes; used: m already walked)
    const L = e.cum[e.cum.length - 1];
    for (let s = s0; s >= 0 && s <= L; s += 5 * left) {
      const walk = used + Math.abs(s - s0); if (walk > 130 || (best && walk > best.c)) return;
      const p = pointOnEdge(e, s), hd = p.h + (sgn < 0 ? Math.PI : 0); if (e.bridge) return;
      for (const side of e.cls === 'motor' ? [1] : [1, -1]) for (const out of [1.8, 3.2, 5]) { // (right of a driver heading hd is (-cos, sin))
        const off = side * (e.width / 2 + out + w / 2), sx = p.x - Math.cos(hd) * off, sz = p.z + Math.sin(hd) * off, c = walk + (side < 0 ? 25 : 0) + out;
        if (best && c >= best.c) continue;
        if (signFits(sx, sz, hd + Math.PI, w)) best = { x: sx, z: sz, h: hd + Math.PI, c };
      }
    }
    // on past the end of the edge, along the street that carries on from it
    const end = left > 0 ? e.b : e.a, used2 = used + (left > 0 ? L - s0 : s0); if (used2 > 125) return;
    for (const id of G.adj[end]) { const f = G.edges[id]; if (!f || f === e || f.cls !== e.cls || (f.name || '') !== (e.name || '') || seen.has(f)) continue; seen.add(f); const a = f.a === end; look(f, a ? 0 : f.cum[f.cum.length - 1], a === (left > 0) ? sgn : -sgn, used2, a ? 1 : -1); }
  }, seen = new Set([e]);
  const c = closestOnEdge(e, x, z), s = c.s ?? 0, p = pointOnEdge(e, s), sgn = Math.sin(p.h) * Math.sin(h) + Math.cos(p.h) * Math.cos(h) >= 0 ? 1 : -1;
  look(e, s, sgn, 0, 1); look(e, s, sgn, 0, -1);
  return best && { x: best.x, z: best.z, h: best.h, d: Math.hypot(best.x - x, best.z - z) };
}
