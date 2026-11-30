// Readers (and a ground-height writer) for a built data/ folder, shared by the post-process tools (fix-bridges,
// scan-bridges).
import fs from 'node:fs';

// Tile ground heights (src/city/data.js decodeHeights + terrainHeight): ground(x, z) in metres, null off the tiles.
// ground.raise(gx, gz, y) lifts the 8 m height node (gx, gz) (world index: x = gx * 8) to at least y in every tile
// holding it (kept in memory; ground.save() writes the changed tiles back, in the 2 cm delta format).
export function tileGround(DATA) {
  const tileSet = new Set(fs.readdirSync(DATA + 'tiles').map((f) => f.slice(0, -5))), cache = new Map(), dirty = new Map();
  const tileH = (k) => {
    if (dirty.has(k)) return dirty.get(k);
    if (cache.has(k)) return cache.get(k);
    let H = null;
    if (tileSet.has(k)) {
      const j = JSON.parse(fs.readFileSync(DATA + 'tiles/' + k + '.json'));
      H = new Float32Array(676);
      if (typeof j.h === 'number') H.fill(j.h / 100);
      else if (!j.hd) { const u = Buffer.from(j.h, 'base64'); for (let i = 0; i < 676; i++) H[i] = u.readInt16LE(i * 2) / 100; }
      else { const u = Buffer.from(j.hd, 'base64'), i16 = (p) => ((u[p] | (u[p + 1] << 8)) << 16) >> 16; let q = i16(0), p = 2; H[0] = q / 50; for (let i = 1; i < 676; i++) { const d = u[p++]; if (d === 128) { q = i16(p); p += 2; } else q += (d << 24) >> 24; H[i] = q / 50; } }
    }
    if (cache.size > 3000) cache.clear();
    cache.set(k, H); return H;
  };
  const ground = (x, z) => {
    const tx = Math.floor(x / 200), tz = Math.floor(z / 200), H = tileH(`${tx}_${tz}`); if (!H) return null;
    const fx = (x - tx * 200) / 8, fz = (z - tz * 200) / 8, i = Math.min(24, Math.floor(fx)), j = Math.min(24, Math.floor(fz)), ax = fx - i, az = fz - j;
    return (H[j * 26 + i] * (1 - ax) + H[j * 26 + i + 1] * ax) * (1 - az) + (H[j * 26 + 26 + i] * (1 - ax) + H[j * 26 + 27 + i] * ax) * az;
  };
  ground.node = (gx, gz) => { const tx = Math.floor(gx / 25), tz = Math.floor(gz / 25), H = tileH(`${tx}_${tz}`); return H ? H[(gz - tz * 25) * 26 + gx - tx * 25] : null; };
  ground.raise = (gx, gz, y) => {
    y = Math.round(y * 50) / 50; let n = 0;
    for (let tx = Math.ceil((gx - 25) / 25); tx <= Math.floor(gx / 25); tx++) for (let tz = Math.ceil((gz - 25) / 25); tz <= Math.floor(gz / 25); tz++) { // a node on a tile edge is in both tiles
      const k = `${tx}_${tz}`, H = tileH(k); if (!H) continue;
      const i = (gz - tz * 25) * 26 + gx - tx * 25; if (H[i] >= y - 1e-6) continue;
      H[i] = y; dirty.set(k, H); n++;
    }
    return n;
  };
  ground.save = () => {
    for (const [k, H] of dirty) {
      const j = JSON.parse(fs.readFileSync(DATA + 'tiles/' + k + '.json')), Q = Array.from(H, (v) => Math.round(v * 50)); // 2 cm units
      const bytes = [], i16 = (v) => bytes.push(v & 255, (v >> 8) & 255); i16(Q[0]);
      for (let m = 1; m < 676; m++) { const d = Q[m] - Q[m - 1]; if (d > -128 && d < 128) bytes.push(d & 255); else { bytes.push(128); i16(Q[m]); } }
      const o = { hd: Buffer.from(bytes).toString('base64') }; for (const [kk, v] of Object.entries(j)) if (kk !== 'hd' && kk !== 'h') o[kk] = v;
      fs.writeFileSync(DATA + 'tiles/' + k + '.json', JSON.stringify(o));
    }
    const n = dirty.size; dirty.clear(); return n;
  };
  return ground;
}

// The road graph, every chunk (edges and nodes repeat across chunks: the first copy is kept).
// nodes: Map id -> {x, z, y}; edges: [{id, a, b, cls, lf, lb, name, bridge, width, pts (flat), flags, ref, layer, rise, prof, len}]
export function loadRoads(DATA) {
  const I = JSON.parse(fs.readFileSync(DATA + 'index.json')), CL = I.roads.classes;
  const nodes = new Map(), byId = new Map();
  for (const f of fs.readdirSync(DATA + 'roads')) {
    const r = JSON.parse(fs.readFileSync(DATA + 'roads/' + f));
    for (let i = 0; i < r.n.length; i += 6) if (!nodes.has(r.n[i])) nodes.set(r.n[i], { x: r.n[i + 1], z: r.n[i + 2], y: r.n[i + 3] });
    for (const e of r.e) if (!byId.has(e[0])) {
      const [id, a, b, cls, lf, lb, , name, bridge, width, pts, flags = 0, ref = '', layer = 0, , rise = 0, prof = null] = e;
      let len = 0; for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
      byId.set(id, { id, a, b, cls: CL[cls], lf, lb, name, bridge: !!bridge, width, pts, flags, ref, layer, rise, prof, len });
    }
  }
  return { I, nodes, edges: [...byId.values()], byId };
}
