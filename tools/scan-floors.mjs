// Walk-in probe for the models you can stand on or go into (the region houses and blocks):
// loads each GLB headless and places it as the game does (landmarks.js placeModel: hand boxes, generated walls, halls,
// modelfloors.js floors), then runs the game's own on-foot physics (main.js updatePlayer's moves: the steep-step check,
// collide.js pushOutCircle with feet height, gravity, the floor: the room's / the map's, or a model floor over it, and
// interiors.js updateRoom for the room you're in) and the third-person camera's collision (rayBuildings + camReach):
//   fall   - a walker standing on a drawn floor (every storey, porch and deck, from 1 m grid points) walks 4 m in 8
//            directions; counted when they end up more than 0.4 m under a drawn floor they were over (fell through)
//   wall   - the same walks: counted when a step crosses a drawn wall (a near-vertical triangle 0.4-1.7 m over the feet)
//   stairs - every stairs (a house's ramp): walk up from the bottom and down from the top; counted when they don't arrive
//   cam    - from those spots, the camera at 8 yaws x 3 pitches: counted when the line from the player's head to the
//            camera crosses a drawn triangle (the camera sees through a wall, floor or ceiling)
//   reach  - spots a walker can't get to from the yard round the house (1 and 2 m walks, through a garage too; stairs
//            link their ends)
//   node scan-floors.mjs [--only a,b] [--old] [--json out.json] [--map] [--slice h]
//   --old: the physics and camera without modelfloors.js (floors from the halls' rectangles and the map only), for a
//          before / after
import { ROOT } from './headless.mjs';
import fs from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const addons = pathToFileURL(ROOT + 'vendor/addons/').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(addons)} + s.slice(13), shortCircuit: true }; return next(s, c); }`));
// a walk-in shop's clerk and customers need the people models, which don't load here: stand-ins with no body
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { if (s === './character.js' && (c.parentURL.endsWith('/interiors.js') || c.parentURL.endsWith('/walkin.js'))) return { url: ${JSON.stringify(pathToFileURL(ROOT + 'tools/character-stub.mjs').href)}, shortCircuit: true }; return next(s, c); }`));

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only') ? arg('--only').split(',') : null, OLD = process.argv.includes('--old');
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const data = await import(ROOT + 'src/city/data.js');
const { loadData, D, fetchTile, terrainHeight, surfaceHeight, isLand, offMap } = data;
const collide = await import(ROOT + 'src/city/collide.js');
const FL = await import(ROOT + 'src/modelfloors.js');
const LM = await import(ROOT + 'src/landmarks.js');
const { loadRegionsNear } = await import(ROOT + 'src/regions/index.js');
await loadData();
const quiet = console.warn; console.warn = () => {};
const scene = new THREE.Scene(); const interior = await import(ROOT + 'src/interiors.js'); interior.initInteriors(scene);
LM.initLandmarks(scene, { addHeli() {}, addBoat() {}, onCasino: () => null, horn() {} });
await loadRegionsNear(12000, 0, 1e6);
const { MODELS, solidify, placeModel, runGenJobs, genJobs } = LM.scanHooks;
const { stores } = await import(ROOT + 'src/economy.js'); // (no corner stores here: their clerks need the people models)
console.warn = quiet;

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
async function fetchBox(x0, z0, x1, z1) {
  const out = [];
  for (let tz = Math.floor(z0 / 200); tz <= Math.floor(z1 / 200); tz++) for (let tx = Math.floor(x0 / 200); tx <= Math.floor(x1 / 200); tx++) if (D.tileSet.has(`${tx}_${tz}`)) out.push(fetchTile(tx, tz).catch(() => null));
  await Promise.all(out);
}

// ---------- the drawn triangles, bucketed by 1 m in xz, for segment tests ----------
function triSet(meshes) {
  const T = [], grid = new Map(), v = new THREE.Vector3();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count, P = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z); }
    for (let i = 0; i < n; i += 3) { const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2; T.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c * 3], P[c * 3 + 1], P[c * 3 + 2]); }
  }
  const nt = T.length / 9, ny = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const o = t * 9, ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
    const nx = ay * bz - az * by, nyy = az * bx - ax * bz, nz = ax * by - ay * bx; ny[t] = Math.abs(nyy) / (Math.hypot(nx, nyy, nz) || 1);
    const x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]), z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
    for (let j = Math.floor(z0); j <= Math.floor(z1); j++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) { const k = i * 100003 + j; let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(t); }
  }
  const stamp = new Int32Array(nt); let ray = 0, lastT = -1;
  // does the segment p -> q cross a triangle (filter(t, ny) picks which)? returns the hit fraction or -1
  function cross(px, py, pz, qx, qy, qz, filter) {
    ray++;
    const dx = qx - px, dy = qy - py, dz = qz - pz, L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 0.5));
    let best = -1;
    for (let s = 0; s <= n; s++) {
      const cx = px + (dx * s) / n, cz = pz + (dz * s) / n;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = grid.get((Math.floor(cx) + di) * 100003 + Math.floor(cz) + dj); if (!a) continue;
        for (const t of a) {
          if (stamp[t] === ray) continue; stamp[t] = ray;
          if (filter && !filter(t, ny[t])) continue;
          const o = t * 9, e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
          const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
          if (Math.abs(det) < 1e-12) continue;
          const inv = 1 / det, sx = px - T[o], sy = py - T[o + 1], sz = pz - T[o + 2], u = (sx * hx + sy * hy + sz * hz) * inv; if (u < 0 || u > 1) continue;
          const qx2 = sy * e1z - sz * e1y, qy2 = sz * e1x - sx * e1z, qz2 = sx * e1y - sy * e1x, w = (dx * qx2 + dy * qy2 + dz * qz2) * inv; if (w < 0 || u + w > 1) continue;
          const f = (e2x * qx2 + e2y * qy2 + e2z * qz2) * inv; if (f > 1e-4 && f < 1 && (best < 0 || f < best)) { best = f; lastT = t; }
        }
      }
    }
    return best;
  }
  // the last hit triangle's height span (y0, y1) and its longest side across the ground
  const info = () => { const o = lastT * 9; return { y0: Math.min(T[o + 1], T[o + 4], T[o + 7]), y1: Math.max(T[o + 1], T[o + 4], T[o + 7]), w: Math.max(Math.hypot(T[o] - T[o + 3], T[o + 2] - T[o + 5]), Math.hypot(T[o] - T[o + 6], T[o + 2] - T[o + 8]), Math.hypot(T[o + 3] - T[o + 6], T[o + 5] - T[o + 8])) }; };
  return { cross, nt, info };
}

// ---------- the game's on-foot physics (main.js updatePlayer, the parts that touch floors and walls) ----------
function stepPlayer(me, mx, mz, speed, dt) {
  const ox = me.x, oz = me.z;
  me.x += mx * speed * dt; me.z += mz * speed * dt;
  if (!interior.room && (offMap(me.x, me.z) || (isLand(me.x, me.z, me.y) && surfaceHeight(me.x, me.z, me.y) - me.y > 0.7))) { me.x = ox; me.z = oz; }
  const p = collide.pushOutCircle(me.x, me.z, 0.4, me.y); me.x = p.x; me.z = p.z;
  me.vy -= 20 * dt; me.y += me.vy * dt;
  const base = interior.room ? interior.room.y : surfaceHeight(me.x, me.z, me.y);
  const gh = OLD ? base : FL.standHeight(me.x, me.z, me.y, base, me.climb ??= {}, Math.hypot(me.x - ox, me.z - oz));
  if (me.y <= gh + 0.05 && me.vy <= 0) { me.y = gh; me.vy = 0; }
  stores.length = 0; interior.updateRoom(dt, me, null);
}
function place(me, x, y, z) { Object.assign(me, { x, y, z, vy: 0, veh: null, climb: {} }); stores.length = 0; interior.updateRoom(0, me, null); for (let k = 0; k < 4; k++) stepPlayer(me, 0, 0, 0, 1 / 30); }
// the third-person camera on foot (main.js updateCamera): walls (rayBuildings), then floors and ceilings (camReach)
function camPos(me, yaw, pitch) {
  const ty = me.y + 1.6, cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = -Math.sin(pitch), dz = Math.cos(yaw) * cp;
  const sh = OLD ? 0.55 : Math.max(0, Math.min(0.55, collide.rayBuildings(me.x, ty, me.z, -Math.cos(yaw), 0, Math.sin(yaw), 0.9) - 0.35));
  const ax = me.x - Math.cos(yaw) * sh, az = me.z + Math.sin(yaw) * sh, dist = 4.2;
  let back = collide.rayBuildings(ax, ty, az, -dx, -dy, -dz, dist);
  if (!OLD) back = Math.min(back, FL.camReach(ax, ty, az, -dx, -dy, -dz, Math.min(dist, back - 0.3)) + 0.3);
  const d = OLD ? Math.max(0.8, Math.min(dist, back - 0.3)) : Math.max(0.35, Math.min(dist, back - 0.4));
  const camX = ax - dx * d, camZ = az - dz * d;
  const floorY = interior.room ? interior.room.y + 0.35 : isLand(camX, camZ, ty) ? data.groundHeight(camX, camZ, ty) + 0.35 : 0;
  const capY = OLD ? Infinity : FL.camCap(ax, ty, az, camX, camZ);
  return { ax, ay: ty, az, x: camX, y: Math.max(floorY, Math.min(capY, ty - dy * d)), z: camZ };
}

const DIRS = [...Array(8).keys()].map((k) => [Math.sin((k * Math.PI) / 4), Math.cos((k * Math.PI) / 4)]);
async function probe(L) {
  const file = ROOT + 'assets/models/' + (L.path || `landmarks/${L.file}.glb`);
  if (!fs.existsSync(file)) return { name: L.id || L.file, err: 'no file' };
  await fetchBox(L.x - 250, L.z - 250, L.x + 250, L.z + 250);
  if (L.y === undefined) { L.y = terrainHeight(L.x, L.z) + (L.dy || 0); solidify(L); }
  const g = await parse(file);
  if (L.halls?.some((h) => h.kind === 'casino')) L.halls = L.halls.map((h) => ({ ...h, kind: 'hall' }));
  placeModel(L, g);
  while (genJobs.some((j) => j.L === L && !j.it)) await new Promise((r) => setTimeout(r, 2));
  runGenJobs(1e9);
  const root = L.obj; root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (/_lod1$/.test(p.name)) return; meshes.push(o); });
  const ts = triSet(meshes), F = L.floors;
  const res = { name: L.id || L.file, spots: 0, walks: 0, fall: [], wall: [], stairs: [], stairsN: 0, cams: 0, cam: [] };
  if (!F) return { ...res, err: 'no floors' };
  // spots: every storey / hall floor (rooms) on a 1 m grid where a drawn floor is within 0.3 m of the room's height, and
  // for a model with no rooms (a shell with a porch), the drawn surfaces from 0.3 to 2.5 m over the ground
  const spots = [], seen = new Set();
  const addSpot = (x, z, y) => { const k = `${Math.round(x)},${Math.round(z)},${Math.round(y * 2)}`; if (!seen.has(k)) { seen.add(k); spots.push([x, z, y]); } };
  for (const R of L.rooms || []) {
    if (R.ramp) continue;
    for (let u = -R.w / 2 + 0.5; u < R.w / 2; u += 1) for (let v = -R.d / 2 + 0.5; v < R.d / 2; v += 1) {
      const x = R.x + u * R.cs + v * R.sn, z = R.z - u * R.sn + v * R.cs, f = FL.floorAt(x, z, R.y0 + 0.3, 0.3);
      if (Math.abs(f - R.y0) < 0.35) addSpot(x, z, f);
    }
  }
  if (!L.rooms?.length) for (let z = F.z0 + 0.5; z < F.z1; z += 1) for (let x = F.x0 + 0.5; x < F.x1; x += 1) {
    const gy = terrainHeight(x, z), f = FL.floorAt(x, z, gy + 2.5, 0);
    if (f > gy + 0.3 && f < gy + 2.5 && FL.ceilAt(x, z, f, 0.05) > f + 2) addSpot(x, z, f);
  }
  const me = { x: 0, y: 0, z: 0, vy: 0 };
  for (const [x, z, y] of spots) {
    place(me, x, y + 0.02, z);
    if (me.y < y - 0.4) { res.fall.push({ x: +x.toFixed(1), z: +z.toFixed(1), y: +(y - L.y).toFixed(2), got: +(me.y - L.y).toFixed(2), how: 'stand' }); continue; }
    res.spots++;
    for (const [mx, mz] of DIRS) {
      place(me, x, y + 0.02, z); res.walks++;
      let bad = null;
      for (let s = 0; s < 22 && !bad; s++) { // 4 m at 6 m/s, 30 fps
        const ox = me.x, oy = me.y, oz = me.z, under = FL.floorAt(me.x + mx * 0.2, me.z + mz * 0.2, me.y, 0.45);
        stepPlayer(me, mx, mz, 6, 1 / 30);
        const f = FL.floorAt(me.x, me.z, oy, 0.2); // a drawn floor at (or a sill's height over) the feet you had
        if (f > -Infinity && me.y < f - 0.4 && under > -Infinity) bad = ['fall', { x: +me.x.toFixed(1), z: +me.z.toFixed(1), y: +(f - L.y).toFixed(2), got: +(me.y - L.y).toFixed(2) }];
        else {
          const hit = ts.cross(ox, oy + 1.0, oz, me.x + mx * 0.25, oy + 1.0, me.z + mz * 0.25, (t, ny) => ny < 0.4);
          if (hit >= 0) { const I = ts.info(); bad = ['wall', { x: +me.x.toFixed(1), z: +me.z.toFixed(1), y: +(oy - L.y).toFixed(2), span: [+(I.y0 - oy).toFixed(2), +(I.y1 - oy).toFixed(2)], w: +I.w.toFixed(2) }]; }
        }
      }
      if (bad) res[bad[0]].push(bad[1]);
    }
    // the camera from here
    place(me, x, y + 0.02, z);
    for (let k = 0; k < 8; k++) for (const pitch of [-0.45, 0.22, 0.85]) {
      const c = camPos(me, (k * Math.PI) / 4, pitch); res.cams++;
      // from the head (not the shoulder anchor: a wall at your shoulder isn't the camera's doing) to the camera
      const hit = ts.cross(me.x, me.y + 1.6, me.z, c.x, c.y, c.z, null);
      if (hit >= 0) { const I = ts.info(); res.cam.push({ x: +x.toFixed(1), z: +z.toFixed(1), y: +(y - L.y).toFixed(2), yaw: k * 45, pitch, span: [+(I.y0 - y).toFixed(2), +(I.y1 - y).toFixed(2)], w: +I.w.toFixed(2), at: +hit.toFixed(2), cy: +(c.y - y).toFixed(2), d: +Math.hypot(c.x - me.x, c.z - me.z).toFixed(2) }); }
    }
  }
  // reach: which floor spots you can walk to from the yard (a doorway walled off, a room you can't get into): links
  // between neighbouring spots (a 1 m walk), from yard spots round the house (open ground with no model floor over it)
  const good = spots.filter(([x, z, y]) => { place(me, x, y + 0.02, z); return me.y >= y - 0.4; });
  // (and the ground under a roof outside the rooms, a garage or a carport: walked through, but not a way in by itself)
  const xs = good.map((p) => p[0]), zs = good.map((p) => p[1]), yard = [], under = [];
  // (the covered ground on a 0.5 m grid: a garage is narrow between its cars and benches)
  if (good.length) for (let z = Math.min(...zs) - 8; z <= Math.max(...zs) + 8; z += 0.5) for (let x = Math.min(...xs) - 8; x <= Math.max(...xs) + 8; x += 0.5) {
    const gy = terrainHeight(x, z), whole = Number.isInteger(z - Math.min(...zs)) && Number.isInteger(x - Math.min(...xs));
    if (FL.floorAt(x, z, gy + 3, 0) < gy + 0.25) { const open = FL.ceilAt(x, z, gy + 0.25) === Infinity; if (open && !whole) continue; place(me, x, gy + 0.02, z); if (!interior.room && Math.abs(me.y - gy) < 0.3 && Math.hypot(me.x - x, me.z - z) < 0.2) (open ? yard : under).push([x, z, gy]); }
  }
  const all = [...good, ...yard, ...under], link = new Map(all.map((sp) => [sp, []]));
  // the stairs: the spots by each ramp's two ends are joined (the stairs test below walks them)
  for (const sp of all) for (const [mx, mz] of DIRS) {
    place(me, sp[0], sp[2] + 0.02, sp[1]);
    for (const n of [10, 10]) { // 1 m, then on to 2 m (over a doorstep between two storey heights, where no spot is)
      for (let s = 0; s < n; s++) stepPlayer(me, mx, mz, 3, 1 / 30);
      for (const q of all) if (q !== sp && Math.abs(q[2] - me.y) < 0.5 && Math.hypot(q[0] - me.x, q[1] - me.z) < 0.75) link.get(sp).push(q);
    }
  }
  for (const R of L.rooms || []) {
    if (!R.ramp) continue;
    const [ax, a, b, y0, y1] = R.ramp, end = (s2, yy) => { const u = ax === 'u' ? s2 : 0, v = ax === 'v' ? s2 : 0, x = R.x + u * R.cs + v * R.sn, z = R.z - u * R.sn + v * R.cs; let best = null, bd = 2; for (const q of good) { const d = Math.hypot(q[0] - x, q[1] - z) + Math.abs(q[2] - (R.y0 + yy - y0)); if (d < bd) { bd = d; best = q; } } return best; };
    const lo = end(a + Math.sign(b - a) * 0.4, y0) || end(a - Math.sign(b - a) * 0.8, y0), hi = end(b + Math.sign(b - a) * 0.8, y1);
    if (lo && hi) { link.get(lo).push(hi); link.get(hi).push(lo); }
  }
  const seeds = new Set(yard), seen2 = new Set(yard), todo = [...yard];
  while (todo.length) { const sp = todo.pop(); for (const q of link.get(sp)) if (!seen2.has(q)) { seen2.add(q); todo.push(q); } }
  res.stranded = good.filter((sp) => !seen2.has(sp)).map(([x, z, y]) => ({ x: +x.toFixed(1), z: +z.toFixed(1), y: +(y - L.y).toFixed(2) }));
  res.good = good.length; res.seeds = seeds.size;
  if (process.argv.includes('--map')) { // a top view per storey: # reached, o cut off, S a seed
    const lv = [...new Set(good.map((sp) => Math.round((sp[2] - L.y) * 2) / 2))].sort((p, q) => p - q);
    for (const l of lv) {
      const g2 = good.filter((sp) => Math.round((sp[2] - L.y) * 2) / 2 === l), xs = g2.map((p) => p[0]), zs = g2.map((p) => p[1]);
      const x0 = Math.min(...xs), z0 = Math.min(...zs), W2 = Math.round(Math.max(...xs) - x0) + 1, H2 = Math.round(Math.max(...zs) - z0) + 1, rows = [...Array(H2)].map(() => Array(W2).fill(' '));
      for (const sp of g2) rows[Math.round(sp[1] - z0)][Math.round(sp[0] - x0)] = seeds.has(sp) ? 'S' : seen2.has(sp) ? '#' : 'o';
      console.log(`  +${l} m (x from ${x0.toFixed(1)}, z from ${z0.toFixed(1)} down)`); for (const r of rows) console.log('   |' + r.join(''));
    }
  }
  // stairs: up from the bottom, down from the top
  for (const R of L.rooms || []) {
    if (!R.ramp) continue;
    const [ax, a, b, y0, y1] = R.ramp, along = (s) => { const u = ax === 'u' ? s : 0, v = ax === 'v' ? s : 0; return [R.x + u * R.cs + v * R.sn, R.z - u * R.sn + v * R.cs]; };
    const dirOf = (s0, s1) => { const [p, q] = [along(s0), along(s1)]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const base = R.y0;
    // (a foot of the stairs against a wall is stepped onto from the side: tried too, from either side)
    const pt = (s2, t) => { const u = ax === 'u' ? s2 : t, v = ax === 'v' ? s2 : t; return [R.x + u * R.cs + v * R.sn, R.z - u * R.sn + v * R.cs]; }, half = ax === 'u' ? R.d / 2 : R.w / 2;
    for (const [s0, s1, yS, yE] of [[a, b, y0, y1], [b, a, y1, y0]]) {
      const dir = Math.sign(s1 - s0), [mx, mz] = dirOf(s0, s1), want = base + (yE - y0);
      const ways = [[pt(s0 - dir * 0.6, 0), null], ...[-1, 1].map((k) => [pt(s0 + dir * 0.4, k * (half + 0.7)), pt(s0 + dir * 0.4, 0)])];
      let startY = 0;
      res.stairsN++;
      for (const [[px, pz], side] of ways) {
        place(me, px, base + (yS - y0) + 0.05, pz); if (!startY) startY = me.y;
        if (side) { const l = Math.hypot(side[0] - px, side[1] - pz); for (let s = 0; s < Math.ceil((l / 2.4) * 30); s++) stepPlayer(me, (side[0] - px) / l, (side[1] - pz) / l, 2.4, 1 / 30); }
        for (let s = 0; s < Math.ceil((Math.abs(s1 - s0) + 1.2) / 2.4 * 30); s++) { stepPlayer(me, mx, mz, 2.4, 1 / 30); }
        if (Math.abs(me.y - want) <= 0.35) break;
      }
      if (Math.abs(me.y - want) > 0.35) res.stairs.push({ from: +(startY - L.y).toFixed(2), want: +(want - L.y).toFixed(2), got: +(me.y - L.y).toFixed(2), at: [+me.x.toFixed(1), +me.z.toFixed(1)] });
    }
  }
  // --slice h: a top view at h m over the base, 0.25 m a character: drawn walls '|', collision '#', both '%', walk-throughs 'X'
  if (arg('--slice')) {
    const hy = L.y + +arg('--slice'), C2 = 0.25, x0 = F.x0, z0 = F.z0, nx = Math.ceil((F.x1 - F.x0) / C2), nz = Math.ceil((F.z1 - F.z0) / C2);
    const g2 = [...Array(nz)].map(() => Array(nx).fill(' '));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * C2, z = z0 + (j + 0.5) * C2;
      const drawn = ts.cross(x - C2 / 2, hy, z, x + C2 / 2, hy, z, (t, n) => n < 0.4) >= 0 || ts.cross(x, hy, z - C2 / 2, x, hy, z + C2 / 2, (t, n) => n < 0.4) >= 0;
      const box = collide.pushOutCircle(x, z, 0.01, hy - 1).hit;
      g2[j][i] = drawn && box ? '%' : drawn ? '|' : box ? '#' : FL.floorAt(x, z, hy, 0) > hy - 1.5 ? '.' : ' ';
    }
    for (const p of res.wall) if (Math.abs(p.y + L.y + 1 - hy) < 1) { const i = Math.floor((p.x - x0) / C2), j = Math.floor((p.z - z0) / C2); if (g2[j]?.[i] !== undefined) g2[j][i] = 'X'; }
    console.log(`slice +${arg('--slice')} m: x from ${x0}, z from ${z0} (down), 0.25 m`);
    for (const r of g2) if (r.some((c) => c !== ' ')) console.log(r.join(''));
  }
  // tidy up: this model's rooms and collision out of the way of the next one
  for (const R of L.rooms || []) interior.removeHall(R);
  return res;
}

const pick = MODELS.filter((L) => (L.house || L.own) && !L.drive && (!ONLY || ONLY.includes(L.id || L.file) || ONLY.includes(L.file)));
const out = [];
for (const L of pick) {
  let r; try { r = await probe(L); } catch (e) { r = { name: L.id || L.file, err: String(e.stack || e).slice(0, 300) }; }
  out.push(r);
  if (r.err && !r.spots) { console.log(`${r.name.padEnd(26)} ${r.err}`); continue; }
  const pc = (a, n) => (n ? ((100 * a) / n).toFixed(1) + '%' : '-');
  console.log(`${r.name.padEnd(26)} cut off ${String(r.stranded?.length ?? '-').padStart(3)} of ${r.good}  spots ${String(r.spots).padStart(4)}  walks ${String(r.walks).padStart(5)}  fall ${String(r.fall.length).padStart(4)}  wall ${String(r.wall.length).padStart(4)}  stairs ${r.stairsN - r.stairs.length}/${r.stairsN}  cam clips ${String(r.cam.length).padStart(4)} of ${r.cams} (${pc(r.cam.length, r.cams)})` +
    (r.fall.length ? `  fall e.g. ${r.fall.slice(0, 2).map((p) => `@${p.x},${p.z} floor +${p.y} -> +${p.got}`).join('; ')}` : '') +
    (r.stairs.length ? `  stairs e.g. ${r.stairs.slice(0, 2).map((p) => `+${p.from} -> +${p.got} (want +${p.want})`).join('; ')}` : ''));
}
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
