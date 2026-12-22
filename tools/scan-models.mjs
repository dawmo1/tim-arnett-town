// Collision probe for every placed model (src/landmarks.js MODELS, the region modules' models and the bridge modules):
// loads each GLB headless, places it exactly as the game does (landmarks.js placeModel, the game's own collision grid)
// and throws things at it from 16 sides, at walking height and up the whole height of the model:
//   ray   - a bullet (collide.js rayBuildings, what main.js shoots with) must stop within TOL of the drawn surface
//   walk  - a 0.4 m capsule walking into the wall at sprint speed on a slow frame (0.4 m steps, pushOutCircle with feet height)
//   drive - a sedan at 40 m/s with a 20 fps frame (vehicles.js stepVehicle) must stop at the wall
//   air   - a helicopter at 30 m/s flying into the upper parts (stepVehicle, the same hitWalls planes use)
// A surface counts only where it's at least ~1.2 m wide and 0.5 m tall (railings, posts and cables don't), and from
// 0.45 m above the ground (steps and kerbs you walk over). A ray that goes on into one of the model's walk-in rooms
// (halls, house floors) is a doorway, not a hole. Not counted as holes, listed apart: `open` (over a street's carriageway
// under 4.6 m, or a bridge's drive-through band: kept clear on purpose) and `roof` (a roof slope met side-on).
// `ghost`: collision where nothing is drawn at walking height (an invisible wall, or a box over an open structure);
// `road`: a box at car height poking more than 0.3 m into a carriageway. Only the placed models' collision is in the
// grid (no map buildings).
//   node scan-models.mjs [--only a,b] [--json out.json] [--quick] [--strict] [--svg dir [--y h]] [--dbg x,z]
//   --quick: 8 sides, bullets and walking only (npm run checks); --strict: exit 1 when anything is passable;
//   --svg: a top view per model at its worst height (or h m over its base); --dbg: the boxes at (x, z)
import { ROOT } from './headless.mjs';
import fs from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const addons = pathToFileURL(ROOT + 'vendor/addons/').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(addons)} + s.slice(13), shortCircuit: true }; return next(s, c); }`));

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only') ? arg('--only').split(',') : null, QUICK = process.argv.includes('--quick');
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const data = await import(ROOT + 'src/city/data.js');
const { loadData, D, G, fetchTile, tiles, terrainHeight, groundHeight, isLand, ensureRoads, edgesNear, closestOnEdge, WATER_Y } = data;
const collide = await import(ROOT + 'src/city/collide.js');
const LM = await import(ROOT + 'src/landmarks.js');
const VEH = await import(ROOT + 'src/vehicles.js');
const { loadRegionsNear } = await import(ROOT + 'src/regions/index.js');
await loadData();
const quiet = console.warn; console.warn = () => {}; // (region modules' notes about skipped entries)
const scene = new THREE.Scene(); (await import(ROOT + 'src/interiors.js')).initInteriors(scene);
LM.initLandmarks(scene, { addHeli() {}, addBoat() {}, onCasino: () => null, horn() {} });
await loadRegionsNear(12000, 0, 1e6);
const { MODELS, solidify, placeModel, BRIDGES, buildBridge, runGenJobs = () => {}, genJobs = [], walkIns = [] } = LM.scanHooks; // (the last three: not in older code, for a before/after run)
for (const B of BRIDGES) { await ensureRoads(...B.box); buildBridge(B); }
console.warn = quiet;

// ---------- GLB without its textures (node has no image decoder; only the shapes matter here) ----------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function stripTextures(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jl)));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) { for (const k of Object.keys(m)) if (/Texture$/.test(k)) delete m[k]; if (m.pbrMetallicRoughness) for (const k of Object.keys(m.pbrMetallicRoughness)) if (/Texture$/.test(k)) delete m.pbrMetallicRoughness[k]; delete m.extensions; }
  if (json.extensionsUsed) json.extensionsUsed = json.extensionsUsed.filter((e) => !/texture|materials/i.test(e));
  if (json.extensionsRequired) json.extensionsRequired = json.extensionsRequired.filter((e) => !/texture|materials/i.test(e));
  let js = new TextEncoder().encode(JSON.stringify(json)); const pad = (4 - (js.length % 4)) % 4; js = Buffer.concat([Buffer.from(js), Buffer.alloc(pad, 0x20)]);
  const rest = buf.subarray(20 + jl), out = Buffer.alloc(20 + js.length + rest.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4e4f534a, 16);
  js.copy(out, 20); rest.copy(out, 20 + js.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.length);
}
const parse = (file) => new Promise((res, rej) => loader.parse(stripTextures(fs.readFileSync(file)), '', res, rej));

// ---------- the drawn triangles in a 2 m xz grid, for horizontal rays ----------
function triGrid(meshes) {
  const T = [], cell = 2, grid = new Map(), v = new THREE.Vector3();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count, P = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z); }
    for (let i = 0; i < n; i += 3) { const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2; T.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c * 3], P[c * 3 + 1], P[c * 3 + 2]); }
  }
  const nt = T.length / 9;
  for (let t = 0; t < nt; t++) {
    const o = t * 9, x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]), z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
    for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) { const k = i * 100003 + j; let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(t); }
  }
  let stamp = new Int32Array(nt), ray = 0, last = -1;
  // first hit of a horizontal ray (ox, y, oz) + t (dx, 0, dz), t in (0, max)
  function hit(ox, y, oz, dx, dz, max) {
    ray++; let best = max; last = -1;
    const steps = Math.ceil(max / (cell * 0.5));
    for (let s = 0; s <= steps; s++) {
      const t0 = s * cell * 0.5; if (t0 > best + cell) break;
      const px = ox + dx * t0, pz = oz + dz * t0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = grid.get((Math.floor(px / cell) + di) * 100003 + Math.floor(pz / cell) + dj); if (!a) continue;
        for (const t of a) {
          if (stamp[t] === ray) continue; stamp[t] = ray;
          const o = t * 9;
          if (y < Math.min(T[o + 1], T[o + 4], T[o + 7]) || y > Math.max(T[o + 1], T[o + 4], T[o + 7])) continue;
          // Moller-Trumbore with d = (dx, 0, dz)
          const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
          const px2 = 0 * e2z - dz * e2y, py2 = dz * e2x - dx * e2z, pz2 = dx * e2y - 0 * e2x, det = e1x * px2 + e1y * py2 + e1z * pz2;
          if (Math.abs(det) < 1e-12) continue;
          const inv = 1 / det, sx = ox - T[o], sy = y - T[o + 1], sz = oz - T[o + 2], u = (sx * px2 + sy * py2 + sz * pz2) * inv; if (u < 0 || u > 1) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + 0 * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
          const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > 1e-4 && tt < best) { best = tt; last = t; }
        }
      }
    }
    return best;
  }
  // the drawn outline cut at height y (segments), for the --svg pictures
  function slice(y) {
    const out = [];
    for (let t = 0; t < nt; t++) {
      const o = t * 9, pts = [];
      for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) { const ya = T[o + a + 1], yb = T[o + b + 1]; if ((ya - y) * (yb - y) < 0) { const f = (y - ya) / (yb - ya); pts.push(T[o + a] + (T[o + b] - T[o + a]) * f, T[o + a + 2] + (T[o + b + 2] - T[o + a + 2]) * f); } }
      if (pts.length === 4) out.push(pts);
    }
    return out;
  }
  // how level the surface the last hit() found is (|normal y|: 1 = a flat roof, 0 = a wall)
  function level() {
    if (last < 0) return 0; const o = last * 9;
    const ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; return Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
  }
  return { hit, nt, slice, level };
}

// ---------- probes ----------
const TOL = 0.75; // a bullet / body may sink this far into the drawn wall (boxes a little inside the facade)
async function fetchBox(x0, z0, x1, z1) {
  const out = [];
  for (let tz = Math.floor(z0 / 200); tz <= Math.floor(z1 / 200); tz++) for (let tx = Math.floor(x0 / 200); tx <= Math.floor(x1 / 200); tx++) if (D.tileSet.has(`${tx}_${tz}`)) out.push(fetchTile(tx, tz).catch(() => null));
  await Promise.all(out);
}
// the walk-in shops inside region models (landmarks.js walkIns: the room and its walls are built by interiors.js in the game,
// so here the whole room reads as the doorway's room)
const allHalls = () => [...MODELS.flatMap((L) => (L.rooms || []).map((R) => R)), ...walkIns.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d, y: r.y, cs: Math.cos(r.rot), sn: Math.sin(r.rot) }))];
function inHall(x, y, z) {
  for (const R of allHalls()) {
    const dx = x - R.x, dz = z - R.z;
    if (Math.abs(dx * R.cs - dz * R.sn) < R.w / 2 && Math.abs(dx * R.sn + dz * R.cs) < R.d / 2 && y > R.y - 1.5 && y < R.y + 4) return true;
  }
  return false;
}
const SIDES = ['front', 'front-right', 'right', 'back-right', 'back', 'back-left', 'left', 'front-left'];
// over a street's carriageway (not a service lane or a tunnel) and below 4.6 m over it: the collision there is cut away on
// purpose (modelcollide.js), the traffic drives under arches, awnings and through bridge structures
function onStreet(x, z, y) {
  for (const id of edgesNear(x, z, 30)) {
    const e = G.edges[id]; if (!e || (e.flags & 1) || e.cls === 'service') continue;
    const q = closestOnEdge(e, x, z); if (q.d <= e.width / 2 + 0.6 && y > q.y - 0.3 && y < q.y + 4.9) return true; // (the cut is by 0.5 m columns)
  }
  return false;
}
// Did something moving along these points go through a drawn surface (more than thr behind it)? Q is the last point known
// to be outside; a point is behind a surface when the straight line back from it to Q crosses the mesh.
function passes(tg, pts, y, thr) {
  let [qx, qz] = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const [px, pz] = pts[i], l = Math.hypot(px - qx, pz - qz); if (l < 1e-3) continue;
    const t = tg.hit(qx, y, qz, (px - qx) / l, (pz - qz) / l, l);
    if (t < l) { if (l - t > thr) return true; } else { qx = px; qz = pz; }
  }
  return false;
}
function walkProbe(tg, x, z, dx, dz, tm, feet) {
  let px = x + dx * (tm - 3), pz = z + dz * (tm - 3); const pts = [[px, pz]];
  for (let s = 0; s < 14; s++) {
    px += dx * 0.4; pz += dz * 0.4;
    const q = collide.pushOutCircle(px, pz, 0.4, feet); px = q.x; pz = q.z; pts.push([px, pz]);
  }
  return passes(tg, pts, feet + 1, 0.5); // (the body's centre half a metre behind a drawn surface: it went through)
}
let vid = 0;
// a vehicle driving / flying at the surface: its nose (centre + half its length) must not go through
function vehProbe(tg, type, x, z, dx, dz, tm, y, speed, dt, start, ry, thr) {
  const v = VEH.makeVehicle('probe' + vid++, type, 0xffffff, { x: x + dx * (tm - start), z: z + dz * (tm - start), h: Math.atan2(dx, dz) });
  v.y = y; v.vx = dx * speed; v.vz = dz * speed; v.driver = 'probe'; v.vy = 0;
  const heli = !!VEH.TYPES[type].heli, nose = () => [v.x + Math.sin(v.h) * v.T.len / 2, v.z + Math.cos(v.h) * v.T.len / 2], pts = [nose()];
  for (let s = 0, n = Math.ceil((start + 6) / speed / dt); s < n; s++) {
    VEH.stepVehicle(v, { throttle: 1 }, dt);
    if (heli) v.y = y; // hold the height (only the sideways collision is under test)
    if (v.hp <= 0) v.hp = 1000;
    pts.push(nose());
  }
  return passes(tg, pts, ry, thr);
}
const SEDAN = VEH.V.SEDAN, HELI = VEH.V.HELI;

async function probeModel(L) {
  const file = ROOT + 'assets/models/' + (L.path || `landmarks/${L.file}.glb`);
  if (!fs.existsSync(file)) return { name: L.file, err: 'no file' };
  await fetchBox(L.x - 250, L.z - 250, L.x + 250, L.z + 250);
  if (L.y === undefined) { L.y = terrainHeight(L.x, L.z) + (L.dy || 0); solidify(L); }
  const g = await parse(file);
  if (L.halls?.some((h) => h.kind === 'casino')) L.halls = L.halls.map((h) => ({ ...h, kind: 'hall' })); // (the casino floor's dealers need the people models, not in node)
  const tp = performance.now(); placeModel(L, g);
  while (genJobs.some((j) => j.L === L && !j.it)) await new Promise((r) => setTimeout(r, 2)); // (its road chunks)
  runGenJobs(1e9); const placeMs = performance.now() - tp;
  const root = L.obj; root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !/_lod1$/.test(o.name) && !/_lod1$/.test(o.parent?.name || '')) { let p = o, far = false; while (p) { if (/_lod1$/.test(p.name)) far = true; p = p.parent; } if (!far) meshes.push(o); } });
  const tg = triGrid(meshes);
  // the model's frame: heading h; extents of its vertices along u (right) and v (forward)
  const a0 = L.h || 0, fx = Math.sin(a0), fz = Math.cos(a0), rx = Math.cos(a0), rz = -Math.sin(a0);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, y1 = -Infinity, y0 = Infinity; const vv = new THREE.Vector3();
  for (const m of meshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 4000))) { vv.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const dx = vv.x - L.x, dz = vv.z - L.z, u = dx * rx + dz * rz, v = dx * fx + dz * fz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); y0 = Math.min(y0, vv.y); y1 = Math.max(y1, vv.y); } }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, cx = L.x + cu * rx + cv * fx, cz = L.z + cu * rz + cv * fz, R = Math.hypot(u1 - u0, v1 - v0) / 2 + 6;
  await fetchBox(cx - R, cz - R, cx + R, cz + R);
  const res = { name: L.id || L.file, file: L.path || L.file, x: Math.round(L.x), z: Math.round(L.z), tris: tg.nt, boxes: (L.solid || []).length, gen: (L.gen || []).length, ms: Math.round(placeMs), open: 0, n: 0, ray: [], walk: [], drive: [], air: [], doors: 0, ghost: 0, roof: 0, road: [] };
  const heights = [0.9, 1.6]; for (let hh = 3; hh < y1 - L.y - 0.5; hh = hh < 10 ? hh + 3.5 : hh * 1.45) heights.push(hh);
  const nd = QUICK ? 8 : 16;
  for (let k = 0; k < nd; k++) {
    const a = a0 + (k * 2 * Math.PI) / nd, nx = Math.sin(a), nz = Math.cos(a), lx = Math.cos(a), lz = -Math.sin(a); // outward normal, lateral
    // width of the model across this direction
    let w0 = Infinity, w1 = -Infinity; for (const [u, v] of [[u0, v0], [u0, v1], [u1, v0], [u1, v1]]) { const x = L.x + u * rx + v * fx - cx, z = L.z + u * rz + v * fz - cz, l = x * lx + z * lz; w0 = Math.min(w0, l); w1 = Math.max(w1, l); }
    const step = Math.max(1.2, (w1 - w0) / (QUICK ? 20 : 40));
    for (let l = w0 + step / 2; l < w1; l += step) {
      const ox = cx + nx * R + lx * l, oz = cz + nz * R + lz * l, dx = -nx, dz = -nz;
      for (const hh of heights) {
        const y = L.y + hh;
        const tm = tg.hit(ox, y, oz, dx, dz, 2 * R), lvl = tg.level();
        const tc = collide.rayBuildings(ox, y, oz, dx, 0, dz, 2 * R);
        if (tm >= 2 * R) { if (hh < 2 && tc < 2 * R) { const gx = ox + dx * tc, gz = oz + dz * tc; if (y - terrainHeight(gx, gz) > 0.45 && y - terrainHeight(gx, gz) < 2) res.ghost++; } continue; }
        const hx = ox + dx * tm, hz = oz + dz * tm, gnd = isLand(hx, hz) ? groundHeight(hx, hz, y) : WATER_Y, above = y - gnd;
        if (above < 0.45) continue; // a step (or underground)
        // big enough to matter: both sideways neighbours and one above/below hit the same surface
        const near = (ddx, ddy) => Math.abs(tg.hit(ox + lx * ddx, y + ddy, oz + lz * ddx, dx, dz, 2 * R) - tm) < 1.2;
        if (!near(0.6, 0) || !near(-0.6, 0) || !(near(0, 0.5) || near(0, -0.5))) continue;
        if (onStreet(hx, hz, y)) { res.open++; continue; } // over a carriageway, under lorry height: kept clear on purpose
        if (L.drive) { const hv = (hx - L.x) * fx + (hz - L.z) * fz, deck = L.y + hv * Math.tan(L.pitch || 0); if (y > deck - 2 && y < deck + L.drive) { res.open++; continue; } } // a bridge's drive-through band
        if (lvl > 0.75 && y - (isLand(hx, hz) ? groundHeight(hx, hz, y) : WATER_Y) > 2.5) { res.roof++; continue; } // a roof's slope met side-on (what lands on it is the aircraft code's ground query: W.solidTopAt)
        res.n++;
        const side = SIDES[Math.round((k / nd) * 8) % 8], at = { x: +hx.toFixed(1), z: +hz.toFixed(1), y: +above.toFixed(1), side, dx: +dx.toFixed(4), dz: +dz.toFixed(4) };
        const intoRoom = inHall(ox + dx * (tm + 1.2), gnd, oz + dz * (tm + 1.2)) || inHall(ox + dx * (tm + 3), gnd, oz + dz * (tm + 3));
        if (tc > tm + TOL) { if (intoRoom && above < 3) { res.doors++; continue; } res.ray.push({ ...at, by: +(tc - tm).toFixed(1) }); }
        if (tc < tm - 0.3) continue; // something stops you before this surface (it was reached through an opening): nothing to walk or drive into
        if (above < 2 && isLand(hx, hz)) {
          if (!intoRoom && walkProbe(tg, ox, oz, dx, dz, tm, gnd)) res.walk.push(at);
          if (hh === 0.9 && !QUICK && !intoRoom && vehProbe(tg, SEDAN, ox, oz, dx, dz, tm, groundHeight(ox + dx * (tm - 14), oz + dz * (tm - 14)), 40, 0.05, 14, y, 0.6)) res.drive.push(at);
        } else if (above > 3 && !QUICK && heights.indexOf(hh) % 2 === 0) {
          if (vehProbe(tg, HELI, ox, oz, dx, dz, tm, y - 1, 30, 0.05, 14, y, 1)) res.air.push(at);
        }
      }
    }
  }
  if (arg('--svg')) {
    const fails = [...res.ray.map((p) => ['ray', p]), ...res.walk.map((p) => ['walk', p]), ...res.drive.map((p) => ['drive', p]), ...res.air.map((p) => ['air', p])];
    const hs = {}; for (const [, p] of fails) hs[Math.round(p.y)] = (hs[Math.round(p.y)] || 0) + 1;
    const hy = +(arg('--y') || Object.entries(hs).sort((a, b) => b[1] - a[1])[0]?.[0] || 1.2);
    res.svgY = hy; fs.mkdirSync(arg('--svg'), { recursive: true });
    fs.writeFileSync(`${arg('--svg')}/${(res.name + '_' + res.x).replace(/[^\w.-]/g, '_')}.svg`, svgOf(cx, cz, R, hy, tg, fails, L));
  }
  if (arg('--dbg')) { // --dbg x,z: the boxes there and the drawn surfaces' heights on a ray through it from the west
    const [qx, qz] = arg('--dbg').split(',').map(Number);
    for (const b of collide.boxesNear(qx, qz, 1.5)) console.log('box', b.gen ? 'gen' : 'hand', b.cx.toFixed(1), b.cz.toFixed(1), 'hu', b.hu.toFixed(2), 'hv', b.hv.toFixed(2), 'y', (b.y0 - L.y).toFixed(1), '..', (b.y0 + b.h - L.y).toFixed(1), b.owner);
    console.log('base', L.y, 'ray from +z at base+3.4:', collide.rayBuildings(qx, L.y + 3.4, qz + 5, 0, 0, -1, 10), 'from -z', collide.rayBuildings(qx, L.y + 3.4, qz - 5, 0, 0, 1, 10));
  }
  await ensureRoads(cx - R, cz - R, cx + R, cz + R);
  for (const b of [...collide.boxesNear(cx, cz, R)].filter((b) => (b.owner === 'lm-' + L.uid || b.owner === 'lmg-' + L.uid) && !b.high && b.y0 + b.h > L.y + 0.5)) {
    let worst = 0, at = null;
    const su = Math.max(0.25, Math.min(0.5, b.hu)), sv = Math.max(0.25, Math.min(0.5, b.hv));
    for (let u = -b.hu; u <= b.hu + 1e-6; u += su) for (let v = -b.hv; v <= b.hv + 1e-6; v += sv) {
      const x = b.cx + u * b.ux + v * b.vx, z = b.cz + u * b.uz + v * b.vz;
      for (const id of edgesNear(x, z, 30)) {
        const e = G.edges[id]; if (!e || (e.flags & 1)) continue;
        const q = closestOnEdge(e, x, z), pen = e.width / 2 - q.d;
        if (pen > worst && b.y0 < q.y + 2 && b.y0 + b.h > q.y + 0.3) { // (at car height over that road: not under it, not overhead)
           worst = pen; at = { x: +x.toFixed(1), z: +z.toFixed(1), road: (e.name || e.cls), gen: !!b.gen }; }
      }
    }
    if (worst > 0.3) res.road.push({ ...at, by: +worst.toFixed(2) });
  }
  // done with the meshes (the collision stays registered, as in the game)
  root.traverse((o) => o.geometry?.dispose()); L.obj = null;
  for (const R of L.rooms || []) { /* keep the halls: the doorway test for the next models uses them */ }
  return res;
}

// top view at height hy over the model's base: drawn outline (black), hand boxes (red), generated boxes (blue), and the
// probes that went through (orange ray, magenta walk, purple drive, cyan air)
function svgOf(cx, cz, R, hy, tg, fails, L) {
  const S = 800 / (2 * R), X = (x) => ((x - cx + R) * S).toFixed(1), Z = (z) => ((z - cz + R) * S).toFixed(1), y = L.y + hy;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="830" viewBox="0 0 800 830"><rect width="800" height="830" fill="#fff"/>`;
  for (const b of collide.boxesNear(cx, cz, R)) {
    if (y < b.y0 || y > b.y0 + b.h) continue;
    const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, k]) => `${X(b.cx + b.ux * b.hu * a + b.vx * b.hv * k)},${Z(b.cz + b.uz * b.hu * a + b.vz * b.hv * k)}`).join(' ');
    o += `<polygon points="${c}" fill="${b.gen ? '#4a90e2' : '#e24a4a'}" fill-opacity="0.35" stroke="${b.gen ? '#1f5fa8' : '#a81f1f'}" stroke-width="0.6"/>`;
  }
  for (const s of tg.slice(y)) o += `<line x1="${X(s[0])}" y1="${Z(s[1])}" x2="${X(s[2])}" y2="${Z(s[3])}" stroke="#000" stroke-width="1"/>`;
  const col = { ray: '#ff8c00', walk: '#e0e', drive: '#7b2cbf', air: '#00bcd4' };
  for (const [k, p] of fails) if (Math.abs(p.y - hy) < 1.2 || k === 'air') o += `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="3" fill="${col[k]}"/>`;
  o += `<text x="8" y="822" font-family="sans-serif" font-size="14">${L.id || L.file} at ${hy} m over its base: outline black, hand boxes red, generated blue; through: ray orange, walk magenta, drive purple, air cyan</text></svg>`;
  return o;
}
const picked = MODELS.filter((L) => !ONLY || ONLY.includes(L.id || L.file) || ONLY.includes(L.file));
// (with --only, the walk-in interiors at the same spot come too: their halls and room walls go with the shell)
const list = ONLY ? MODELS.filter((L) => picked.includes(L) || (/_int$/.test(L.file) && picked.some((P) => Math.hypot(P.x - L.x, P.z - L.z) < 60))) : picked;
const out = [];
const t0 = Date.now();
// halls first: place the walk-in interiors (_int) before the shells, so a doorway into them reads as one
list.sort((a, b) => (/_int$/.test(b.file) ? 1 : 0) - (/_int$/.test(a.file) ? 1 : 0));
for (const L of list) {
  let r; try { r = await probeModel(L); } catch (e) { r = { name: L.id || L.file, err: String(e.message || e).slice(0, 80) }; }
  out.push(r);
  const pct = (a) => (r.n ? Math.round((100 * a.length) / r.n) : 0);
  if (r.err) console.log(`${r.name.padEnd(22)} ERROR ${r.err}`);
  else console.log(`${r.name.padEnd(22)} ${String(r.x).padStart(6)},${String(r.z).padStart(6)} probes ${String(r.n).padStart(5)}  ray ${String(r.ray.length).padStart(4)} (${pct(r.ray)}%)  walk ${String(r.walk.length).padStart(4)}  drive ${String(r.drive.length).padStart(4)}  air ${String(r.air.length).padStart(4)}  doors ${r.doors}  open ${r.open}  roof ${r.roof}  ghost ${r.ghost}  road ${r.road.length}  boxes ${r.boxes}+${r.gen} (${r.ms} ms)` +
    (r.ray.length ? `  e.g. ${r.ray.slice(0, 2).map((p) => `${p.side} @${p.x},${p.z} +${p.y}m`).join('; ')}` : ''));
}
const bad = out.filter((r) => !r.err && (r.ray.length + r.walk.length + r.drive.length + r.air.length + r.road.length) > 0);
console.log(`\n${out.length} models, ${bad.length} passable somewhere, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
if (process.argv.includes('--strict') && bad.length) process.exit(1);
process.exit(0); // (the game modules it loads keep timers running)
