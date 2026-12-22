// Generated houses' porches (src/city/porch.js), walked with the game's own collision: from the yard up the steps to the
// door must work, and walking at the railings and the deck's sides must not. Fails (exit 1) on a door you can't reach or a
// porch you walk through.   node --max-old-space-size=2500 tools/check-porches.mjs
import { ROOT } from './headless.mjs';
const { loadData, D, fetchTile, tiles, terrainHeight } = await import(ROOT + 'src/city/data.js'), { buildTile } = await import(ROOT + 'src/city/tile.js');
const { addBoxes, removeBoxes, pushOutCircle } = await import(ROOT + 'src/city/collide.js'), { floorAt, standHeight } = await import(ROOT + 'src/modelfloors.js');
await loadData();
let n = 0, blocked = 0, through = 0, steps = 0, most = 0; const ex = [], at = [];
function walk(x, z, tx, tz, y = terrainHeight(x, z)) { // 4 m a second straight at the target for as long as it should take
  const L = Math.hypot(tx - x, tz - z), st = {}; let hx = x, hz = z;
  for (let i = 0; i < (L / 4) * 60 * 1.6; i++) {
    const d = Math.hypot(tx - x, tz - z); if (d < 0.1) break; const p = pushOutCircle(x + ((tx - x) / d) * 0.067, z + ((tz - z) / d) * 0.067, 0.4, y); x = p.x; z = p.z;
    y = standHeight(x, z, y, terrainHeight(x, z), st, Math.hypot(x - hx, z - hz)); hx = x; hz = z;
  }
  return { x, z, y, d: Math.hypot(tx - x, tz - z) };
}
for (const name of ['Davenport', 'Rock Island', 'Moline', 'East Moline', 'Geneseo', 'Le Claire', 'Bettendorf', 'Milan']) {
  const t0 = D.index.towns.find((q) => q.name === name); if (!t0) continue; const cx = Math.floor(t0.x / 200), cz = Math.floor(t0.z / 200);
  for (let a = -2; a <= 2; a += 2) for (let b = -2; b <= 2; b += 2) {
    if (!D.tileSet.has(`${cx + a}_${cz + b}`)) continue;
    await Promise.all([-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => (D.tileSet.has(`${cx + a + i}_${cz + b + j}`) ? fetchTile(cx + a + i, cz + b + j).catch(() => null) : null))));
    const t = tiles.get(`${cx + a}_${cz + b}`); if (!t) continue; const rec = buildTile(t); addBoxes('p', rec.solid || []);
    for (const d of rec.doors || []) {
      const h = d.house; if (!h) continue; n++; const o = 1.0, r = walk(d.x + h.ox * 0.6, d.z + h.oz * 0.6, h.x, h.z); // (d: just past the steps; h: on the porch by the door)
      if (r.d > 0.45 || r.y < h.y - 0.1) { blocked++; ex.push(`${name}: can't reach the door @ ${h.x.toFixed(1)}, ${h.z.toFixed(1)} (${r.d.toFixed(2)} m short, ${(h.y - r.y).toFixed(2)} below, deck ${(h.y - terrainHeight(d.x, d.z)).toFixed(2)} up)`); }
      const up = h.y - terrainHeight(d.x, d.z); if (up > 0.5) steps++; if (up > most) { most = up; at[0] = [Math.round(d.x), Math.round(d.z)]; }
      if (h.porch && r.d < 0.45) for (const e of [-1, 1]) { // from the door sideways, 15 m along the wall: the end railing holds you, and from outside too
        const R = rec.solid.filter((q) => q.rail && Math.hypot(q.cx - h.x, q.cz - h.z) < 7); if (!R.length) continue;
        const s = walk(h.x, h.z, h.x + h.ux * e * 15, h.z + h.uz * e * 15, h.y); if (s.d < 0.3) { through++; ex.push(`${name}: through the side railing @ ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`); }
      }
    }
    removeBoxes('p');
  }
}
console.log(ex.slice(0, 15).join('\n')); console.log(`porches ${n}: door out of reach ${blocked}, walked through ${through}; ${steps} over half a metre up, the highest ${most.toFixed(2)} m @ ${at[0]}`);
process.exit(blocked || through ? 1 : 0);
