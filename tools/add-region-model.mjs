// Places a house (or any building) model Dain sends into a town region, in one go. See docs/geneseo-models.md.
//   cd tools
//   node add-region-model.mjs <model.glb> --name 121-s-vail-st --address "121 S Vail St, Geneseo, IL" [options]
// It:
//   1. inspects the GLB (groups, triangles, materials, textures, lights, bounds; front = +z, y up, metres)
//   2. geocodes the address (US Census geocoder, then Nominatim) or takes --at lat,lon / --xz x,z, finds the street
//      and the real building footprint in data/tiles, and works out where the model goes and which way it faces
//   3. optimises it for the web: drops the model's own ground / street / curb / sidewalk and its lights, merges every
//      mesh into one draw per material (identical materials shared), shrinks textures over --tex px, and meshopt-packs
//      it (pack-glb.mjs). The outside is <name>_lod0, the rooms <name>_int (hidden from a distance in game)
//   4. works out collision (walls with the doorways left open, furniture, fences, sheds and parked cars), the
//      walk-in floors (one per storey, stairs as ramps) and the OSM / Microsoft building box to clear
//   5. prints the region entry, and with --write puts it in src/regions/<region>.js (replacing an older one)
// Options:
//   --region geneseo        the region module (default geneseo)
//   --address "..."         street address to geocode;  --at lat,lon  a point;  --xz x,z  game metres
//   --pick n                use the n-th nearest footprint (0 = nearest) instead of the automatic choice
//   --h deg                 heading override (0: the model's front faces south (+z), 90: east, 180: north, -90: west)
//   --shift a,b             move the model a m to its right and b m forward (its own axes) after matching
//   --label "..."           the name shown for its rooms (default: the address)
//   --tex 1024              largest texture side kept
//   --ruin                  also write <name>-ruin.glb, a burnt-out, collapsed copy (for story-mode explosions)
//   --sat <dir>             write a satellite check picture (sat-<name>.svg) with the footprints and the model
//   --doors-only            only (re)write the entry's door leaves (doors), keeping its placement (no geocoding)
//   --write                 write the GLB(s) into assets/models/regions/<region>/ and the entry into the region file
//   --dry                   inspect and match only
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { project, unproject } from './map-config.mjs';
import { readGlb, writeGlb, NCOMP, readAcc, mul, local, I4, det3 } from './glb-lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const flag = (k) => args.includes('--' + k);
const input = args.find((a) => /\.glb$/i.test(a) && !a.startsWith('--'));
if (!input) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(1); }
const NAME = opt('name') || input.replace(/^.*\//, '').replace(/\.glb$/, '');
const REGION = opt('region', 'geneseo'), TEX = +opt('tex', 1024);
const ADDRESS = opt('address'), LABEL = opt('label') || (ADDRESS ? ADDRESS.split(',')[0] : NAME);
const r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- 1. inspect + flatten
const src = readFileSync(input), { json, bin } = readGlb(src);
const MB = (b) => (b / 1048576).toFixed(2) + ' MB';
console.log(`\n== ${input} (${MB(src.length)}), made by ${json.asset?.generator || '?'}`);
// every primitive, in model space, with the names of the nodes above it
const prims = [];
function walk(i, P, chain) {
  const n = json.nodes[i], W = mul(P, local(n)), ch = [...chain, n.name || ''];
  if (n.mesh !== undefined) for (const p of json.meshes[n.mesh].primitives) if (p.mode === undefined || p.mode === 4) prims.push({ p, W, chain: ch });
  for (const c of n.children || []) walk(c, W, ch);
}
for (const r of json.scenes[json.scene || 0].nodes) walk(r, I4, []);
for (const q of prims) {
  const P = readAcc(json, bin, q.p.attributes.POSITION), W = q.W, pos = new Float32Array(P.length);
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let k = 0; k < P.length; k += 3) {
    const x = P[k], y = P[k + 1], z = P[k + 2];
    pos[k] = W[0] * x + W[4] * y + W[8] * z + W[12]; pos[k + 1] = W[1] * x + W[5] * y + W[9] * z + W[13]; pos[k + 2] = W[2] * x + W[6] * y + W[10] * z + W[14];
    for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], pos[k + c]); b[c + 3] = Math.max(b[c + 3], pos[k + c]); }
  }
  q.pos = pos; q.b = b; q.n = P.length / 3;
  q.tris = (q.p.indices !== undefined ? json.accessors[q.p.indices].count : q.n) / 3;
  q.top = q.chain[1] || q.chain[0]; // the top-level group under the scene root (Site, House_Exterior_Floor1, ...)
  q.leaf = q.chain.filter(Boolean).slice(-1)[0] || '';
}
const tris = prims.reduce((s, q) => s + q.tris, 0);
const groups = new Map(); for (const q of prims) { const g = groups.get(q.top) || { tris: 0, n: 0, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }; g.tris += q.tris; g.n++; for (let c = 0; c < 3; c++) { g.b[c] = Math.min(g.b[c], q.b[c]); g.b[c + 3] = Math.max(g.b[c + 3], q.b[c + 3]); } groups.set(q.top, g); }
console.log(`${json.nodes.length} nodes, ${prims.length} mesh parts, ${tris} triangles, ${json.materials?.length || 0} materials, ${json.images?.length || 0} textures, ${json.extensions?.KHR_lights_punctual?.lights?.length || 0} lights`);
for (const [k, g] of groups) console.log(`  ${(k || '(root)').padEnd(24)} ${String(g.tris).padStart(6)} tris  x ${r1(g.b[0])}..${r1(g.b[3])}  y ${r1(g.b[1])}..${r1(g.b[4])}  z ${r1(g.b[2])}..${r1(g.b[5])}`);
const texSizes = (json.images || []).map((im) => { const v = json.bufferViews[im.bufferView], d = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); return im.mimeType === 'image/png' ? `${d.readUInt32BE(16)}x${d.readUInt32BE(20)}` : im.mimeType; });
if (texSizes.length) console.log(`  textures: ${texSizes.join(' ')}`);
const vc = prims.filter((q) => q.p.attributes.COLOR_0 || q.p.attributes.COLOR_1).length;
console.log(`  vertex colours on ${vc} of ${prims.length} parts; named doors: ${[...new Set(prims.filter((q) => q.chain.some((c) => /door/i.test(c))).map((q) => q.chain.filter((c) => /door/i.test(c)).pop()))].join(', ') || 'none'}`);

// what goes where: dropped (the model's own ground and street: the map has its own), site (yard), outside, rooms
const SITE = /^(site|yard|lot|grounds?)$/i, ROOMS = /interior/i;
const isSite = (q) => q.chain.some((c) => SITE.test(c));
const flatBig = (q) => q.b[4] - q.b[1] < 0.35 && (q.b[3] - q.b[0] > 40 || q.b[5] - q.b[2] > 40);
const DROPN = /^(ground|street|road|curb|kerb|sidewalk|gravel_parking|terrain)$/i;
for (const q of prims) q.drop = isSite(q) && (DROPN.test(q.leaf) || flatBig(q) || q.chain.some((c) => /_(ct|st|dr|ave|rd|ln)$/i.test(c)));
// the street side: the dropped sidewalk / street's nearest edge (kept yard paving is cut there)
const streetBits = prims.filter((q) => q.drop && !/ground|terrain/i.test(q.leaf) && q.b[5] - q.b[2] < 40);
const streetZ = streetBits.length ? Math.min(...streetBits.map((q) => q.b[2])) : Infinity;
const roadZ = prims.filter((q) => q.drop && /street|road|_(ct|st|dr|ave|rd|ln)$/i.test(q.leaf));
// the front street runs along x in front of the house (a corner lot's side street, running along z, is not it)
const frontRoad = roadZ.filter((q) => q.b[3] - q.b[0] > q.b[5] - q.b[2]).sort((p, q) => q.b[5] - p.b[5])[0] || roadZ[0];
const modelRoadZ = frontRoad ? (frontRoad.b[2] + frontRoad.b[5]) / 2 : null;
// the rooms: anything in an "Interior" group, and what is inside an upper storey group (House_Floor2) except its walls
for (const q of prims) q.int = !q.drop && (q.chain.some((c) => ROOMS.test(c)) || (/floor_?\d/i.test(q.top) && !/exterior/i.test(q.top) && !q.chain.slice(2).some((c) => /wall|window|roof/i.test(c))));
const keep = prims.filter((q) => !q.drop);
// the main house: its Foundation, else every non-yard part
const fnd = keep.find((q) => /^foundation$/i.test(q.leaf));
const bldg = keep.filter((q) => !isSite(q) && !q.chain.some((c) => /security_cam/i.test(c)));
const bb = (list) => list.reduce((b, q) => [Math.min(b[0], q.b[0]), Math.min(b[1], q.b[1]), Math.min(b[2], q.b[2]), Math.max(b[3], q.b[3]), Math.max(b[4], q.b[4]), Math.max(b[5], q.b[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
const B = bb(bldg), house = fnd ? fnd.b : B;
const hc = [(house[0] + house[3]) / 2, (house[2] + house[5]) / 2];
console.log(`  house body x ${r1(house[0])}..${r1(house[3])} z ${r1(house[2])}..${r1(house[5])} (${r1(house[3] - house[0])} x ${r1(house[5] - house[2])} m), all buildings x ${r1(B[0])}..${r1(B[3])} z ${r1(B[2])}..${r1(B[5])}, up to ${r1(B[4])} m`);
console.log(`  dropped: ${[...new Set(prims.filter((q) => q.drop).map((q) => q.leaf))].join(', ')}; model street centre at z ${modelRoadZ === null ? '?' : r1(modelRoadZ)}`);

// ---------------------------------------------------------------- 4a. collision, floors, stairs (model space)
const isFloor = (q) => /(^|_)(floor|slab|foundation|deck)$/i.test(q.leaf) && !/attic|ceiling|roof/i.test(q.chain.join('/'));
const floorsY = [...new Set([0, ...keep.filter((q) => !isSite(q) && isFloor(q) && q.b[4] - q.b[1] < 1.2 && (q.b[3] - q.b[0]) * (q.b[5] - q.b[2]) > 4).map((q) => Math.round(q.b[4] * 20) / 20)])].sort((a, b) => a - b);
const floorOf = (y) => floorsY.filter((f) => f <= y + 0.6).pop() ?? 0;
const solids = [], doors = [];
const dx = (q) => q.b[3] - q.b[0], dy = (q) => q.b[4] - q.b[1], dz = (q) => q.b[5] - q.b[2];
const inStairs = (q) => q.chain.some((c) => /stair/i.test(c));
const slabs = [];
const stairBox = keep.some(inStairs) ? bb(keep.filter(inStairs)) : null;
const near = (q, b, m) => b && q.b[0] < b[3] + m && q.b[3] > b[0] - m && q.b[2] < b[5] + m && q.b[5] > b[2] - m;
for (const q of keep) {
  if (inStairs(q) || q.chain.some((c) => /roof|ceiling|security_cam|vegetation|landscap|tree|porch_(couch|decor)/i.test(c))) continue;
  // railings (low and thin, off the ground): porch rails and handrails outside the walls, and the rail round the stair
  // opening upstairs, are left out, so the steps and the top of the stairs stay wide enough (you can step off a porch)
  if (dy(q) < 1.2 && q.b[1] > 0.2 && !q.chain.some((c) => /fence/i.test(c)) && (near(q, stairBox, 0.5) || !near(q, house, -0.3))) continue;
  const site = isSite(q), f = floorOf(q.b[1]), thin = Math.min(dx(q), dz(q)) < 0.5, len = Math.max(dx(q), dz(q));
  if (q.b[1] > f + 0.6 || q.b[4] < f + 0.8) continue; // not in the way at that floor (window glass, headers, trims)
  const wallish = q.chain.some((c) => /wall|fence|stub|garage_|bumpout|^walls$/i.test(c)) || (!site && !q.int);
  if (thin && len > 0.25 && wallish && (!site || q.chain.some((c) => /fence/i.test(c)))) {
    // a door leaf standing in its frame: leave the doorway open
    if (len > 0.65 && len < 1.4 && dy(q) > 1.8 && dy(q) < 2.6 && Math.abs(q.b[1] - f) < 0.2 && !q.chain.some((c) => /fence/i.test(c))) { doors.push({ x: (q.b[0] + q.b[3]) / 2, z: (q.b[2] + q.b[5]) / 2, y: f, w: len, name: q.leaf }); continue; }
    slabs.push({ q, f, ax: dx(q) >= dz(q) ? 'x' : 'z' });
  }
}
// walls: the pieces on one line, merged into runs
const lines = new Map();
for (const s of slabs) { const c = s.ax === 'x' ? (s.q.b[2] + s.q.b[5]) / 2 : (s.q.b[0] + s.q.b[3]) / 2, k = `${s.ax}|${Math.round(c / 0.12)}|${s.f}`; (lines.get(k) || lines.set(k, []).get(k)).push(s); }
for (const [k, list] of lines) {
  const [ax, , f] = k.split('|'), a0 = ax === 'x' ? 0 : 2, c0 = ax === 'x' ? 2 : 0;
  list.sort((p, q) => p.q.b[a0] - q.q.b[a0]);
  let run = null;
  const flush = () => { if (!run) return; const len = run.a1 - run.a0, th = Math.max(0.2, run.c1 - run.c0), ca = (run.a0 + run.a1) / 2, cc = (run.c0 + run.c1) / 2;
    // (each run 0.15 m shorter at both ends: doorways a little wider than drawn, for the 0.4 m body; corners stay shut)
    const hl = len > 0.6 ? len / 2 - 0.15 : len / 2; if (len > 0.3) solids.push(ax === 'x' ? [ca, cc, hl, th / 2, run.y1 - +f, +f] : [cc, ca, th / 2, hl, run.y1 - +f, +f]); run = null; };
  for (const { q } of list) {
    if (run && q.b[a0] <= run.a1 + 0.03) { run.a1 = Math.max(run.a1, q.b[a0 + 3]); run.c0 = Math.min(run.c0, q.b[c0]); run.c1 = Math.max(run.c1, q.b[c0 + 3]); run.y1 = Math.max(run.y1, q.b[4]); }
    else { flush(); run = { a0: q.b[a0], a1: q.b[a0 + 3], c0: q.b[c0], c1: q.b[c0 + 3], y1: q.b[4] }; }
  }
  flush();
}
// solid blocks: shells modelled as one box (a plain house with no rooms), sheds, parked cars, AC units
for (const q of keep) {
  if (inStairs(q) || q.int) continue;
  if (!isSite(q) && dx(q) > 0.8 && dz(q) > 0.8 && dy(q) > 1.5 && q.b[1] < floorOf(q.b[1]) + 0.6 && !/roof|chimney|porch|foundation/i.test(q.chain.join('/'))) solids.push([(q.b[0] + q.b[3]) / 2, (q.b[2] + q.b[5]) / 2, dx(q) / 2, dz(q) / 2, dy(q), q.b[1]]);
}
for (const g of new Set(keep.filter((q) => isSite(q) && q.chain.some((c) => /shed|pickup|truck|car$|suv|ac_unit|utility|mailbox|lamp_post|grill/i.test(c))).map((q) => q.chain.find((c) => /shed|pickup|truck|car$|suv|ac_unit|utility|mailbox|lamp_post|grill/i.test(c))))) {
  const b = bb(keep.filter((q) => isSite(q) && q.chain.includes(g))); solids.push([(b[0] + b[3]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2, (b[5] - b[2]) / 2, b[4] - b[1], b[1]]);
}
// garage cars and the furniture in the rooms: clusters of touching pieces, as boxes (low rugs and wall art skipped)
const furn = keep.filter((q) => !inStairs(q) && !isSite(q) && (q.int || q.chain.some((c) => /garage/i.test(c) && !/wall|slab|roof|door/i.test(c))) && !q.chain.slice(2).some((c) => /wall|floor|stub|beam/i.test(c))
  && q.b[4] > floorOf(q.b[1]) + 0.4 && q.b[1] < floorOf(q.b[1]) + 1.2 && (dy(q) > 0.3 || dx(q) * dz(q) > 0.3) && dx(q) < 6 && dz(q) < 6 && !near(q, stairBox, 0.3)); // (legs join their table top; the stair rails are left out)
const clus = [];
for (const q of furn) {
  const f = floorOf(q.b[1]); let c = { b: [...q.b], f };
  for (let again = true; again;) { again = false; for (let i = clus.length - 1; i >= 0; i--) { const o = clus[i]; if (o.f === f && o.b[0] < c.b[3] + 0.05 && o.b[3] > c.b[0] - 0.05 && o.b[2] < c.b[5] + 0.05 && o.b[5] > c.b[2] - 0.05) { for (let k = 0; k < 3; k++) { c.b[k] = Math.min(c.b[k], o.b[k]); c.b[k + 3] = Math.max(c.b[k + 3], o.b[k + 3]); } clus.splice(i, 1); again = true; } } }
  clus.push(c);
}
let nFurn = 0;
for (const c of clus) { const w = c.b[3] - c.b[0], d = c.b[5] - c.b[2]; if (w * d > 14 || (w < 0.2 && d < 0.2)) continue; /* (not a whole room; not a lone thin pole) */ solids.push([(c.b[0] + c.b[3]) / 2, (c.b[2] + c.b[5]) / 2, w / 2, d / 2, Math.min(c.b[4], c.f + 2.2) - c.f, c.f]); nFurn++; }
// walk-in floors: each storey's floor slabs (rooms), and the stairs as ramps between storeys
const halls = [];
const floorParts = keep.filter((q) => !isSite(q) && /(^|_)floor$/i.test(q.leaf) && !/attic|ceiling|roof/i.test(q.chain.join('/')) && dy(q) < 0.4 && dx(q) * dz(q) > 1);
// porch decks and stoops are floors too (you'd walk through them at ground level otherwise)
// (named Porch / Stoop / Deck, or an unnamed solid slab from the ground inside a *Porch group, e.g. Wrap_Porch)
floorParts.push(...keep.filter((q) => !isSite(q) && (/(^|_)(porch|stoop|deck)$/i.test(q.leaf) || (q.chain.some((c) => /porch$/i.test(c)) && q.b[1] < 0.05 && dy(q) > 0.2 && q.p.indices !== undefined && json.accessors[q.p.indices].count >= 36)) && dy(q) <= 0.7 && q.b[4] > 0.2 && q.b[4] < 1.3 && dx(q) * dz(q) > 2));
for (const q of floorParts) halls.push({ x: (q.b[0] + q.b[3]) / 2, z: (q.b[2] + q.b[5]) / 2, w: dx(q), d: dz(q), up: Math.round(q.b[4] * 100) / 100 });
// merge identical rects (floors split by material)
for (let i = halls.length - 1; i >= 0; i--) if (halls.findIndex((h) => Math.abs(h.x - halls[i].x) < 0.05 && Math.abs(h.z - halls[i].z) < 0.05 && Math.abs(h.up - halls[i].up) < 0.05) < i) halls.splice(i, 1);
const stepParts = keep.filter((q) => inStairs(q) && dx(q) < 1.6 && dz(q) < 1.6 && dx(q) > 0.5 && dz(q) > 0.15 && Math.abs(q.b[1] - floorOf(q.b[1])) < 0.1 && dy(q) > 0.1);
const ramps = [];
if (stepParts.length >= 4) {
  const S = bb(stepParts), ax = S[3] - S[0] > S[5] - S[2] ? 0 : 2, f0 = floorOf(S[1]), f1 = halls.map((h) => h.up).filter((y) => y > f0 + 1.5).sort((a, b) => a - b)[0] ?? S[4];
  const pts = stepParts.map((q) => [(q.b[ax] + q.b[ax + 3]) / 2, q.b[4]]), lo = pts.reduce((a, b) => (b[1] < a[1] ? b : a)), hi = pts.reduce((a, b) => (b[1] > a[1] ? b : a));
  const sgn = Math.sign(hi[0] - lo[0]), a0 = sgn > 0 ? S[ax] : S[ax + 3], a1 = sgn > 0 ? S[ax + 3] : S[ax];
  // a flat landing past the top step (inside the walls), so walking straight off the top doesn't drop you back down
  if (sgn > 0) S[ax + 3] = Math.min(S[ax + 3] + 0.8, house[ax + 3] - 0.15); else S[ax] = Math.max(S[ax] - 0.8, house[ax] + 0.15);
  ramps.push({ x: (S[0] + S[3]) / 2, z: (S[2] + S[5]) / 2, w: S[3] - S[0], d: S[5] - S[2], up: f0, ramp: [ax === 0 ? 'u' : 'v', r2(a0 - (S[ax] + S[ax + 3]) / 2), r2(a1 - (S[ax] + S[ax + 3]) / 2), f0, f1] }); // along the room's own x (u) or z (v), from its centre
}
console.log(`  floors at y ${floorsY.join(', ')}; ${solids.length} collision boxes (${nFurn} furniture), ${doors.length} doorways left open${doors.length ? ' (' + doors.map((d) => `${r1(d.x)},${r1(d.z)}`).join(' ') + ')' : ''}, ${halls.length} walk-in floors, ${ramps.length} stairs`);
// the door leaves drawn shut in the outside walls (front, back, slider, garage side doors): the game leaves them out
// (landmarks.js), so the doorway is open while the house's drawn walls are solid. [cx, cz, half x, half z, height, base,
// turn (a leaf standing open at an angle: its own axes, turned from the model's)]
// (a leaf drawn standing open at an angle in an inside wall's doorway counts too: its own thinnest direction is found)
const leaves = [];
for (const q of keep) {
  if (isSite(q) || inStairs(q) || (q.int && !q.chain.some((c) => /wall|door/i.test(c))) || q.chain.some((c) => /roof|ceiling|window|garage_door/i.test(c))) continue;
  if (dy(q) < 1.8 || dy(q) > 2.6 || !floorsY.some((f) => Math.abs(q.b[1] - f) < 0.2) || Math.max(dx(q), dz(q)) > 1.9 || Math.hypot(dx(q), dz(q)) < 0.65) continue;
  let best = null;
  for (let k = 0; k < 180; k++) {
    const an = (k * Math.PI) / 180, c = Math.cos(an), sn = Math.sin(an); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < q.pos.length; i += 3) { const x = q.pos[i], z = q.pos[i + 2], u = x * c - z * sn, v = x * sn + z * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    if (!best || v1 - v0 < best.t) best = { t: v1 - v0, an, u: (u0 + u1) / 2, v: (v0 + v1) / 2, len: u1 - u0 };
  }
  if (best.t > 0.08 || best.len < 0.65 || best.len > (q.int || best.an % (Math.PI / 2) > 0.02 ? 1.2 : 1.9)) continue;
  const c = Math.cos(best.an), sn = Math.sin(best.an), cx = best.u * c + best.v * sn, cz = -best.u * sn + best.v * c; // (back from the leaf's own frame)
  const square = Math.abs(Math.sin(2 * best.an)) < 0.02;
  leaves.push(square ? [cx, cz, dx(q) / 2, dz(q) / 2, dy(q), q.b[1]] : [cx, cz, best.len / 2, best.t / 2, dy(q), q.b[1], best.an]);
}
console.log(`  door leaves: ${leaves.map((d) => `${r1(d[0])},${r1(d[1])} (${r1(2 * Math.max(d[2], d[3]))} m)`).join(' ') || 'none'}`);
// --doors-only: just the door leaves, into the region entry already written (its placement as it is)
if (flag('doors-only')) {
  const rf = `${root}src/regions/${REGION}.js`, lines2 = readFileSync(rf, 'utf8').split('\n'), at = lines2.findIndex((l) => l.includes(`file: '${NAME}'`));
  if (at < 0) throw new Error(`no entry for ${NAME} in ${rf}`);
  const num = (k) => +lines2[at].match(new RegExp(`\\b${k}: (-?[\\d.]+)`))[1], ax = num('x'), az = num('z'), hh = num('h'), c = Math.cos(hh), s = Math.sin(hh);
  const dw = leaves.map(([x, z, hx, hz, h, up, an]) => [r2(ax + x * c + z * s), r2(az - x * s + z * c), r2(hx), r2(hz), r2(h), r2(up), ...(an ? [r2(an)] : [])]);
  lines2[at] = lines2[at].replace(/, doors: \[\[.*?\]\](?=[,}])/, '').replace(/, solid: \[/, `, doors: ${JSON.stringify(dw).replace(/,/g, ', ')}, solid: [`);
  if (flag('write')) { writeFileSync(rf, lines2.join('\n')); console.log(`  doors written to ${rf}`); } else console.log(lines2[at].slice(0, 400));
  process.exit(0);
}

// ---------------------------------------------------------------- 2. where is it in the real town?
const curl = (url) => execFileSync('curl', ['-s', '-m', '40', '-A', 'tat-map-tool/1.0', url], { maxBuffer: 1 << 26 });
async function geocode(addr) {
  const m = addr.match(/^(.*?),\s*([^,]+),\s*([A-Z]{2})/i) || [];
  try {
    const u = `https://geocoding.geo.census.gov/geocoder/locations/address?street=${encodeURIComponent(m[1] || addr)}&city=${encodeURIComponent(m[2] || '')}&state=${encodeURIComponent(m[3] || 'IL')}&benchmark=Public_AR_Current&format=json`;
    const hit = JSON.parse(curl(u)).result.addressMatches[0];
    if (hit) return { lat: hit.coordinates.y, lon: hit.coordinates.x, by: `US Census (${hit.matchedAddress}, side ${hit.tigerLine.side})` };
  } catch (e) { /* fall through */ }
  const n = JSON.parse(curl(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(addr)}`))[0];
  if (n) return { lat: +n.lat, lon: +n.lon, by: `Nominatim (${n.display_name})` };
  throw new Error('address not found: ' + addr);
}
let X, Z, how;
if (opt('xz')) { [X, Z] = opt('xz').split(',').map(Number); how = 'given x/z'; }
else if (opt('at')) { const [la, lo] = opt('at').split(',').map(Number); [X, Z] = project(la, lo); how = 'given lat/lon'; }
else if (ADDRESS) { const g = await geocode(ADDRESS); [X, Z] = project(g.lat, g.lon); how = g.by; }
else throw new Error('give --address, --at or --xz');
console.log(`\n== ${ADDRESS || ''} -> game ${r1(X)}, ${r1(Z)} (${how})`);
// footprints and streets around it
const bld = [];
for (let tx = Math.floor((X - 80) / 200); tx <= Math.floor((X + 80) / 200); tx++) for (let tz = Math.floor((Z - 80) / 200); tz <= Math.floor((Z + 80) / 200); tz++) {
  const f = `${root}data/tiles/${tx}_${tz}.json`; if (!existsSync(f)) continue;
  for (const b of JSON.parse(readFileSync(f)).b) { const pts = []; for (let i = 0; i < b[0].length; i += 2) pts.push([b[0][i] + tx * 200, b[0][i + 1] + tz * 200]); bld.push({ pts, id: b[7]?.id, ms: !!b[7]?.ms }); }
}
function rect(pts) { // the smallest box round a footprint
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(ang), s = Math.sin(ang);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of pts) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0), um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    if (!best || area < best.area) best = { area, ang, L: u1 - u0, Wd: v1 - v0, cx: um * c - vm * s, cz: um * s + vm * c };
  }
  return best;
}
const inPoly = (x, z, P) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; return o; };
const edgeDist = (x, z, P) => { let d = inPoly(x, z, P) ? 0 : 1e9; if (d) for (let i = 0; i < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2)); d = Math.min(d, Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z)); } return d; };
const roads = [];
for (let cx = Math.floor((X - 300) / 2000); cx <= Math.floor((X + 300) / 2000); cx++) for (let cz = Math.floor((Z - 300) / 2000); cz <= Math.floor((Z + 300) / 2000); cz++) {
  const f = `${root}data/roads/${cx}_${cz}.json`; if (existsSync(f)) for (const e of JSON.parse(readFileSync(f)).e) roads.push({ name: e[7] || '', w: e[6], pts: e[10] });
}
function nearRoad(x, z, want) {
  let best = null;
  for (const r of roads) {
    if (want && !want.test(r.name)) continue;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const ax = r.pts[i], az = r.pts[i + 1], bx = r.pts[i + 2], bz = r.pts[i + 3], L2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2));
      const px = ax + t * (bx - ax), pz = az + t * (bz - az), d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) best = { d, px, pz, ang: Math.atan2(bz - az, bx - ax), name: r.name, w: r.w };
    }
  }
  return best;
}
const streetWord = ADDRESS && ADDRESS.split(',')[0].replace(/^\d+\s+/, '').replace(/^(n|s|e|w|north|south|east|west)\.?\s+/i, '').split(/\s+/)[0];
const want = streetWord ? new RegExp(`\\b${streetWord}\\b`, 'i') : null;
let road = nearRoad(X, Z, want) || nearRoad(X, Z);
console.log(`  street: ${road.name || '(unnamed)'} ${r1(road.d)} m from the address point`);
// footprints: the address point sits on the street side of its house; the house is the nearest footprint on that side
const side = Math.sign((X - road.px) * -Math.sin(road.ang) + (Z - road.pz) * Math.cos(road.ang)) || 1;
const cand = bld.map((b) => { const r = rect(b.pts); const s = Math.sign((r.cx - road.px) * -Math.sin(road.ang) + (r.cz - road.pz) * Math.cos(road.ang)); return { ...b, r, d: edgeDist(X, Z, b.pts), side: s }; })
  .filter((b) => b.r.area > 40 && b.r.area < 600).sort((a, b) => (a.side !== side) - (b.side !== side) || a.d - b.d);
cand.slice(0, 4).forEach((b, i) => console.log(`  footprint ${i}: centre ${r1(b.r.cx)}, ${r1(b.r.cz)}, ${r1(b.r.L)} x ${r1(b.r.Wd)} m, ${r1(b.d)} m away, ${b.side === side ? 'same side' : 'across the street'}${b.ms ? ' (Microsoft)' : ` (OSM ${b.id})`}`));
const pick = flag('nomatch') ? null : cand.filter((b) => b.d < 45)[+opt('pick', 0)] || null; // (none: a new house the map has no outline for yet)
const angd = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
let H, AX, AZ, fr = road;
if (pick) {
  // heading: the model's front (+z) faces the street, square to the footprint's nearer side
  fr = nearRoad(pick.r.cx, pick.r.cz, want) || road;
  const toward = Math.atan2(fr.px - pick.r.cx, fr.pz - pick.r.cz);
  const sideH = [0, 1, 2, 3].map((k) => pick.r.ang + (k * Math.PI) / 2).map((a) => Math.atan2(-Math.sin(a), Math.cos(a))).sort((a, b) => angd(a, toward) - angd(b, toward))[0];
  H = angd(sideH, toward) < 0.35 ? sideH : toward;
} else {
  console.log('  no footprint here in the map data: placed off the street the way the model has it (its street line on the real one)');
  const toward = Math.atan2(road.px - X, road.pz - Z);
  H = [road.ang + Math.PI / 2, road.ang - Math.PI / 2].map((a) => Math.atan2(Math.cos(a), Math.sin(a))).sort((a, b) => angd(a, toward) - angd(b, toward))[0]; // square to the street
}
if (opt('h') !== undefined) H = (+opt('h') * Math.PI) / 180;
const cosH = Math.cos(H), sinH = Math.sin(H);
const toWorld = (lx, lz) => [lx * cosH + lz * sinH, -lx * sinH + lz * cosH];
if (pick) {
  // anchor (the model's origin) so the house body's centre lands on the footprint's centre, or the centre of all its
  // buildings when the footprint is closer to that size (an attached garage drawn as one outline)
  const attached = bb(bldg.filter((q) => !q.chain.some((c) => /porch|stoop|security|roof|eave|chimney/i.test(c)) || /^garage/i.test(q.top)));
  const fit = (b) => { const s = [b[3] - b[0], b[5] - b[2]].sort((p, q) => p - q), f = [pick.r.L, pick.r.Wd].sort((p, q) => p - q); return Math.abs(s[0] - f[0]) + Math.abs(s[1] - f[1]); };
  if (!fnd || fit(attached) < fit(house)) { hc[0] = (attached[0] + attached[3]) / 2; hc[1] = (attached[2] + attached[5]) / 2; console.log(`  (the footprint fits the house with its garage: centred on that, ${r1(attached[3] - attached[0])} x ${r1(attached[5] - attached[2])} m)`); }
  const [ox, oz] = toWorld(hc[0], hc[1]); AX = pick.r.cx - ox; AZ = pick.r.cz - oz;
} else {
  // the model's street centre line (else 15 m in front of the house) on the real street, square across from the address
  const [ox, oz] = toWorld(hc[0], modelRoadZ ?? house[5] + 15); AX = road.px - ox; AZ = road.pz - oz;
}
if (opt('shift')) { const [a, b] = opt('shift').split(',').map(Number), [sx, sz] = toWorld(a, b); AX += sx; AZ += sz; }
if (opt('xz') && flag('exact')) { AX = X; AZ = Z; }
const frontD = pick ? fr.d - (house[5] - hc[1]) : NaN; // street centre to the front wall
console.log(`  -> anchor ${r1(AX)}, ${r1(AZ)}, heading ${r1((H * 180) / Math.PI)} deg (front faces ${['south', 'east', 'north', 'west'][((Math.round(H / (Math.PI / 2)) % 4) + 4) % 4]}); real front wall ${r1(frontD)} m from the street centre${modelRoadZ !== null ? `, model's ${r1(modelRoadZ - house[5])} m` : ''}`);

// ---------------------------------------------------------------- the region entry
const W2 = (x, z) => { const [a, b] = toWorld(x, z); return [r2(AX + a), r2(AZ + b)]; };
// the map's own buildings under these boxes go: the house body (its foundation, else all the buildings) and a
// separate garage. A footprint goes when a corner or the centre of a box is inside it (city/data.js lotHits).
const clearOf = (b, pad = 0.5) => {
  const cs = [[b[0] - pad, b[2] - pad], [b[3] + pad, b[2] - pad], [b[0] - pad, b[5] + pad], [b[3] + pad, b[5] + pad]].map(([x, z]) => W2(x, z));
  const x0 = Math.min(...cs.map((c) => c[0])), x1 = Math.max(...cs.map((c) => c[0])), z0 = Math.min(...cs.map((c) => c[1])), z1 = Math.max(...cs.map((c) => c[1]));
  return [r2((x0 + x1) / 2), r2((z0 + z1) / 2), r2((x1 - x0) / 2), r2((z1 - z0) / 2)];
};
const garage = bldg.filter((q) => q.chain.some((c) => /^garage$/i.test(c)));
const clears = [clearOf(fnd ? fnd.b : B)];
if (fnd && garage.length) { const g = bb(garage); if (g[0] > house[3] + 0.5 || g[3] < house[0] - 0.5 || g[2] > house[5] + 0.5 || g[5] < house[2] - 0.5) clears.push(clearOf(g)); }
const lotHit = (L, P) => [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, f]) => inPoly(L[0] + a * L[2], L[1] + f * L[3], P));
const gone = bld.filter((b) => clears.some((L) => lotHit(L, b.pts)));
console.log(`  clear boxes take out ${gone.length} map footprint(s): ${gone.map((b) => (b.pts === pick?.pts ? 'the matched one' : `${r1(rect(b.pts).cx)},${r1(rect(b.pts).cz)}`) + (b.ms ? ' (MS)' : ` (OSM ${b.id})`)).join(', ') || 'none'}`);
if (pick && !gone.some((b) => b.pts === pick.pts)) console.log('  WARNING: the matched footprint is not cleared: move the model (--shift) or check the match');
const touch = bld.filter((b) => !gone.includes(b) && b.pts !== pick?.pts && b.pts.some(([x, z]) => { const lx = (x - AX) * cosH - (z - AZ) * sinH, lz = (x - AX) * sinH + (z - AZ) * cosH; return lx > B[0] && lx < B[3] && lz > B[2] && lz < B[5]; }));
if (touch.length) console.log(`  note: ${touch.length} map footprint(s) still overlap the model's buildings: ${touch.map((b) => `${r1(rect(b.pts).cx)},${r1(rect(b.pts).cz)}`).join(', ')} (a merged Microsoft outline? see docs/geneseo-models.md)`);
const solidW = solids.map(([x, z, hx, hz, h, up]) => { const [wx, wz] = W2(x, z); return [wx, wz, r2(hx), r2(hz), r2(h), r2(up)]; });
const hallW = [...halls, ...ramps].map((h) => { const [wx, wz] = W2(h.x, h.z); const o = { x: wx, z: wz, w: r2(h.w), d: r2(h.d), up: h.up };
  if (h.ramp) o.ramp = h.ramp; return o; });
const entry = { file: NAME, id: NAME, x: r2(AX), z: r2(AZ), h: r2(H), ground: true, load: 450, own: true, clear: clears };
if (leaves.length) entry.doors = leaves.map(([x, z, hx, hz, h, up, an]) => { const [wx, wz] = W2(x, z); return [wx, wz, r2(hx), r2(hz), r2(h), r2(up), ...(an ? [r2(an)] : [])]; });
entry.solid = solidW;
if (hallW.length) entry.house = { name: LABEL, floors: hallW };
if (flag('ruin')) entry.ruin = NAME + '-ruin';

// ---------------------------------------------------------------- 3. optimise: one draw per material, textures capped
function buildGlb(ruin) {
  // materials: identical ones shared; the ruin's are charred
  const mkey = new Map(), mats = [], remapM = new Map();
  (json.materials || []).forEach((m, i) => {
    const c = JSON.parse(JSON.stringify(m)); delete c.name;
    if (ruin) { const p = c.pbrMetallicRoughness || (c.pbrMetallicRoughness = {}); const f = p.baseColorFactor || [1, 1, 1, 1]; p.baseColorFactor = [f[0] * 0.12 + 0.015, f[1] * 0.11 + 0.012, f[2] * 0.1 + 0.01, f[3]]; p.roughnessFactor = 1; p.metallicFactor = 0; delete c.emissiveFactor; delete c.emissiveTexture; if (c.extensions) delete c.extensions.KHR_materials_emissive_strength; }
    const k = JSON.stringify(c); if (!mkey.has(k)) { mkey.set(k, mats.length); mats.push(c); } remapM.set(i, mkey.get(k));
  });
  const parts = keep.filter((q) => !ruin || !q.int || true);
  const groupsOut = new Map(); // `${node}|${mat}|${attrs}` -> parts
  for (const q of parts) {
    const node = q.int ? 'int' : 'lod0', m = q.p.material === undefined ? -1 : remapM.get(q.p.material);
    const sig = ['TEXCOORD_0', 'COLOR_0'].filter((a) => q.p.attributes[a] !== undefined).join(',');
    const k = `${node}|${m}|${sig}`; (groupsOut.get(k) || groupsOut.set(k, []).get(k)).push(q);
  }
  const chunks = [], views = [], accs = []; let off = 0;
  const addView = (buf, target) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf); off += buf.length; return views.length - 1; };
  const addAcc = (arr, type, ct, target, mm) => { const v = addView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target); accs.push({ bufferView: v, componentType: ct, count: arr.length / NCOMP[type], type, ...(mm || {}) }); return accs.length - 1; };
  const meshes = { lod0: [], int: [] };
  // ruin: everything above a ragged line falls in (roofs and upper floors end up as a heap on the ground floor)
  const cut = (x, z) => floorsY[1 % floorsY.length] + 0.6 + 1.3 * (0.5 + 0.5 * Math.sin(x * 1.7 + z * 0.9) * Math.cos(z * 1.3 - x * 0.4));
  for (const [k, list] of groupsOut) {
    const [node, m, sig] = k.split('|'), hasUV = sig.includes('TEXCOORD_0'), hasC = sig.includes('COLOR_0');
    const nv = list.reduce((s, q) => s + q.n, 0), ni = list.reduce((s, q) => s + q.tris * 3, 0);
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = hasUV ? new Float32Array(nv * 2) : null;
    const cSize = hasC ? NCOMP[json.accessors[list[0].p.attributes.COLOR_0].type] : 0, C = hasC ? new Float32Array(nv * 4) : null;
    const IDX = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v0 = 0, i0 = 0;
    for (const q of list) {
      P.set(q.pos, v0 * 3);
      const W = q.W, nrm = q.p.attributes.NORMAL !== undefined ? readAcc(json, bin, q.p.attributes.NORMAL) : null;
      // normal matrix (rotation + scale; the inverse transpose of the upper 3x3)
      const a = [W[0], W[1], W[2], W[4], W[5], W[6], W[8], W[9], W[10]], d = det3(W);
      const inv = [(a[4] * a[8] - a[5] * a[7]) / d, (a[2] * a[7] - a[1] * a[8]) / d, (a[1] * a[5] - a[2] * a[4]) / d, (a[5] * a[6] - a[3] * a[8]) / d, (a[0] * a[8] - a[2] * a[6]) / d, (a[2] * a[3] - a[0] * a[5]) / d, (a[3] * a[7] - a[4] * a[6]) / d, (a[1] * a[6] - a[0] * a[7]) / d, (a[0] * a[4] - a[1] * a[3]) / d];
      for (let k2 = 0; k2 < q.n; k2++) {
        const x = nrm ? nrm[k2 * 3] : 0, y = nrm ? nrm[k2 * 3 + 1] : 1, z = nrm ? nrm[k2 * 3 + 2] : 0;
        let nx = inv[0] * x + inv[1] * y + inv[2] * z, ny = inv[3] * x + inv[4] * y + inv[5] * z, nz = inv[6] * x + inv[7] * y + inv[8] * z; const l = Math.hypot(nx, ny, nz) || 1;
        N[(v0 + k2) * 3] = nx / l; N[(v0 + k2) * 3 + 1] = ny / l; N[(v0 + k2) * 3 + 2] = nz / l;
      }
      if (hasUV) UV.set(readAcc(json, bin, q.p.attributes.TEXCOORD_0), v0 * 2);
      if (hasC) { const c = readAcc(json, bin, q.p.attributes.COLOR_0); for (let k2 = 0; k2 < q.n; k2++) for (let j = 0; j < 4; j++) C[(v0 + k2) * 4 + j] = j < cSize ? c[k2 * cSize + j] : 1; }
      // the yard's paving stops where the map's sidewalk starts
      if (isSite(q) && dy(q) < 0.3) for (let k2 = 0; k2 < q.n; k2++) P[(v0 + k2) * 3 + 2] = Math.min(P[(v0 + k2) * 3 + 2], streetZ);
      if (ruin && !isSite(q)) for (let k2 = 0; k2 < q.n; k2++) { const o = (v0 + k2) * 3, c = cut(P[o], P[o + 2]); if (P[o + 1] > c) P[o + 1] = c + (P[o + 1] - c) * 0.08; }
      const ind = q.p.indices !== undefined ? readAcc(json, bin, q.p.indices) : Float32Array.from({ length: q.n }, (_, k2) => k2);
      const flip = d < 0;
      for (let t = 0; t < ind.length; t += 3) { IDX[i0 + t] = ind[t] + v0; IDX[i0 + t + 1] = ind[flip ? t + 2 : t + 1] + v0; IDX[i0 + t + 2] = ind[flip ? t + 1 : t + 2] + v0; }
      v0 += q.n; i0 += ind.length;
    }
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let k2 = 0; k2 < P.length; k2++) { mn[k2 % 3] = Math.min(mn[k2 % 3], P[k2]); mx[k2 % 3] = Math.max(mx[k2 % 3], P[k2]); }
    const attributes = { POSITION: addAcc(P, 'VEC3', 5126, 34962, { min: mn, max: mx }), NORMAL: addAcc(N, 'VEC3', 5126, 34962) };
    if (hasUV) attributes.TEXCOORD_0 = addAcc(UV, 'VEC2', 5126, 34962);
    if (hasC) attributes.COLOR_0 = addAcc(C, 'VEC4', 5126, 34962);
    meshes[node].push({ attributes, indices: addAcc(IDX, 'SCALAR', IDX instanceof Uint32Array ? 5125 : 5123, 34963), ...(+m >= 0 ? { material: +m } : {}) });
  }
  // textures used by the kept materials, shrunk to TEX px
  const usedT = new Set(); const scan = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (/Texture$/.test(k) && v && v.index !== undefined) usedT.add(v.index); else scan(v); } };
  mats.forEach(scan);
  const tMap = new Map(), textures = [], images = [], samplers = [], sMap = new Map();
  for (const ti of [...usedT].sort((a, b) => a - b)) {
    const t = json.textures[ti], im = json.images[t.source], v = json.bufferViews[im.bufferView];
    let data = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    // (only decoded when it has to change; a PNG pngjs can't read, e.g. one with trailing bytes, is padded clean first)
    if (im.mimeType === 'image/png' && (ruin || data.readUInt32BE(16) > TEX || data.readUInt32BE(20) > TEX)) {
      let png; try { png = PNG.sync.read(Buffer.from(data)); } catch (e) { const end = data.indexOf('IEND') + 8; png = PNG.sync.read(Buffer.from(data.subarray(0, end))); }
      if (png.width > TEX || png.height > TEX) {
        const k = Math.ceil(Math.max(png.width, png.height) / TEX), w = Math.max(1, Math.floor(png.width / k)), h = Math.max(1, Math.floor(png.height / k)), o = new PNG({ width: w, height: h });
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) s += png.data[((y * k + yy) * png.width + x * k + xx) * 4 + c]; o.data[(y * w + x) * 4 + c] = s / (k * k); }
        png = o;
      }
      if (ruin) for (let p = 0; p < png.data.length; p += 4) { png.data[p] *= 0.55; png.data[p + 1] *= 0.5; png.data[p + 2] *= 0.45; }
      data = PNG.sync.write(png, { colorType: png.data.some((_, p) => p % 4 === 3 && png.data[p] < 255) ? 6 : 2 });
    }
    let si = -1; if (t.sampler !== undefined) { const sk = JSON.stringify(json.samplers[t.sampler]); if (!sMap.has(sk)) { sMap.set(sk, samplers.length); samplers.push(json.samplers[t.sampler]); } si = sMap.get(sk); }
    images.push({ bufferView: addView(Buffer.from(data)), mimeType: im.mimeType });
    tMap.set(ti, textures.length); textures.push({ source: images.length - 1, ...(si >= 0 ? { sampler: si } : {}), ...(t.extensions ? { extensions: t.extensions } : {}) });
  }
  const fix = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (/Texture$/.test(k) && v && v.index !== undefined) v.index = tMap.get(v.index); else fix(v); } };
  mats.forEach(fix);
  const nodes = [], sceneNodes = [], outMeshes = [];
  for (const [key, suffix] of [['lod0', '_lod0'], ['int', '_int']]) if (meshes[key].length) { outMeshes.push({ name: NAME + suffix, primitives: meshes[key] }); nodes.push({ name: NAME + suffix, mesh: outMeshes.length - 1 }); sceneNodes.push(nodes.length - 1); }
  const used = (json.extensionsUsed || []).filter((e) => e !== 'KHR_lights_punctual' && JSON.stringify(mats).includes(e) || (e === 'KHR_texture_transform' && JSON.stringify(mats).includes(e)));
  const out = { asset: { version: '2.0', generator: 'tools/add-region-model.mjs' }, scene: 0, scenes: [{ nodes: sceneNodes }], nodes, meshes: outMeshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }],
    ...(textures.length ? { textures, images, samplers } : {}), ...(used.length ? { extensionsUsed: [...new Set(used)] } : {}) };
  return writeGlb(out, Buffer.concat(chunks));
}

// ---------------------------------------------------------------- satellite check picture
function satellite(dir) {
  const [lat, lon] = unproject(AX, AZ), Zm = 19, n = 2 ** Zm;
  const tx = ((lon + 180) / 360) * n, ty = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const R = 3, x0 = Math.floor(tx) - R, y0 = Math.floor(ty) - R, S = 256 * (2 * R + 1);
  const pix = (x, z) => { const [la, lo] = unproject(x, z); const px = (((lo + 180) / 360) * n - x0) * 256, py = (((1 - Math.log(Math.tan((la * Math.PI) / 180) + 1 / Math.cos((la * Math.PI) / 180)) / Math.PI) / 2) * n - y0) * 256; return `${px.toFixed(1)},${py.toFixed(1)}`; };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}">`;
  for (let j = 0; j <= 2 * R; j++) for (let i = 0; i <= 2 * R; i++) {
    const img = curl(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Zm}/${y0 + j}/${x0 + i}`);
    svg += `<image x="${i * 256}" y="${j * 256}" width="256" height="256" xlink:href="data:image/jpeg;base64,${img.toString('base64')}"/>`;
  }
  for (const b of bld) svg += `<polygon points="${b.pts.map(([x, z]) => pix(x, z)).join(' ')}" fill="none" stroke="${b.pts === pick?.pts ? '#ff0' : '#0ff'}" stroke-width="2"/>`;
  for (const r of roads) if (r.pts.some((v, i) => Math.abs(v - (i % 2 ? AZ : AX)) < 200)) { let d = ''; for (let i = 0; i < r.pts.length; i += 2) d += pix(r.pts[i], r.pts[i + 1]) + ' '; svg += `<polyline points="${d}" fill="none" stroke="#f80" stroke-width="2" stroke-dasharray="6,4"/>`; }
  for (const [x, z, hx, hz] of solidW) { const c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => { const [p, q] = [a * cosH + b * sinH, -a * sinH + b * cosH]; return pix(x + p, z + q); }); svg += `<polygon points="${c.join(' ')}" fill="#f00" fill-opacity="0.45" stroke="#f00" stroke-width="1"/>`; }
  const hb = [[house[0], house[2]], [house[3], house[2]], [house[3], house[5]], [house[0], house[5]]].map(([x, z]) => { const [a, b] = W2(x, z); return pix(a, b); });
  svg += `<polygon points="${hb.join(' ')}" fill="none" stroke="#f0f" stroke-width="3"/>`;
  const [fx, fz] = W2(hc[0], house[5] + 4); svg += `<line x1="${pix(...W2(hc[0], hc[1])).split(',')[0]}" y1="${pix(...W2(hc[0], hc[1])).split(',')[1]}" x2="${pix(fx, fz).split(',')[0]}" y2="${pix(fx, fz).split(',')[1]}" stroke="#f0f" stroke-width="3"/>`;
  svg += `<circle cx="${pix(X, Z).split(',')[0]}" cy="${pix(X, Z).split(',')[1]}" r="6" fill="#0f0"/><text x="10" y="30" font-size="24" fill="#fff" stroke="#000" stroke-width="1">${LABEL}: yellow = matched footprint, magenta = model house + front, red = collision, green = geocode</text></svg>`;
  mkdirSync(dir, { recursive: true }); const f = `${dir}/sat-${NAME}.svg`; writeFileSync(f, svg); console.log(`  satellite check: ${f}`);
}
if (opt('sat')) satellite(opt('sat'));
if (flag('dry')) process.exit(0);

// ---------------------------------------------------------------- 5. write
const dir = `${root}assets/models/regions/${REGION}`, outs = [[NAME, false], ...(flag('ruin') ? [[NAME + '-ruin', true]] : [])];
console.log('\n== files');
for (const [n, ruin] of outs) {
  const glb = buildGlb(ruin), f = flag('write') ? `${dir}/${n}.glb` : `/tmp/${n}.glb`;
  mkdirSync(dir, { recursive: true }); writeFileSync(f, glb);
  execFileSync(process.execPath, [`${root}tools/pack-glb.mjs`, f], { stdio: 'ignore' });
  const o = readGlb(readFileSync(f)).json;
  console.log(`  ${f}: ${MB(glb.length)} merged, ${MB(readFileSync(f).length)} packed (was ${MB(src.length)}); ${o.meshes.reduce((s, m) => s + m.primitives.length, 0)} draws (was ${prims.length}), ${o.materials.length} materials, ${o.images?.length || 0} textures`);
}
const js = '    ' + JSON.stringify(entry).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=\S)/g, ', ') + `, // ${ADDRESS || NAME} (tools/add-region-model.mjs)`;
console.log('\n== region entry\n' + js);
if (flag('write')) {
  const rf = `${root}src/regions/${REGION}.js`; let s = readFileSync(rf, 'utf8');
  const lines2 = s.split('\n'), at = lines2.findIndex((l) => l.includes(`file: '${NAME}'`));
  if (at >= 0) lines2[at] = js;
  else { const mk = lines2.findIndex((l) => l.includes('add-region-model: new entries go above')); if (mk < 0) throw new Error(`no "add-region-model: new entries go above" line in ${rf}`); lines2.splice(mk, 0, js); }
  writeFileSync(rf, lines2.join('\n')); console.log(`  written to ${rf}`);
}
