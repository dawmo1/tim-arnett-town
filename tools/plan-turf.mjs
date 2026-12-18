// Crew turf zones (src/turf.js): rough little neighbourhood zones with gaps between them, never over a home people
// can own. Run from tools/: node plan-turf.mjs  -> rewrites the ZONES table in ../src/turf.js.
// Anchors: Davenport's neighbourhood list (city/data.js HOODS, lat/lon) and, elsewhere, real places from the map's own
// data (city halls, libraries, parks: data/index.json poi). Each zone is an irregular 14-point outline (seeded by its
// name) inside its disc; discs are shrunk until neighbours keep a 200 m gap; every property listing (region `props`:
// condos, houses, lofts, garages, hangars) closer than its radius + 90 m becomes a 90 m hole cut out of the zone.
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname;
const M_LAT = 110574, M_LON = 111320 * Math.cos((41.5236 * Math.PI) / 180);
const ll = (lat, lon) => [Math.round((lon + 90.5776) * M_LON), Math.round(-(lat - 41.5236) * M_LAT)];
const A = [
  // Davenport (the same points as the HUD's area names)
  ['Downtown Davenport', ...ll(41.5225, -90.5755), 600], ['East Village', ...ll(41.5315, -90.5461), 550], ['Hilltop', ...ll(41.5305, -90.5760), 450],
  ['Vander Veer', ...ll(41.5395, -90.5715), 450], ['Central Davenport', ...ll(41.5470, -90.5720), 550], ['Gold Coast', ...ll(41.5275, -90.5880), 400],
  ['West End', ...ll(41.5195, -90.6060), 550], ['Fejervary', ...ll(41.5160, -90.6150), 400], ['Northwest Davenport', ...ll(41.5520, -90.6120), 650],
  ['NorthPark', ...ll(41.5635, -90.5741), 500], ['Kimberly Road', ...ll(41.5585, -90.5870), 450], ['Prospect Park', ...ll(41.5420, -90.5520), 450],
  ['Lincoln Park', ...ll(41.5370, -90.6000), 450], ['Garfield Park', ...ll(41.5420, -90.5950), 400], ['Hillcrest', ...ll(41.5490, -90.6300), 550],
  // Bettendorf, Riverdale, Panorama Park
  ['Downtown Bettendorf', 5698, -145, 500], ['Middle Road', 6412, -2158, 500], ['Devils Glen', 8172, -1215, 450], ['Duck Creek', 3952, -2248, 420],
  ['Crow Creek', 8270, -4857, 450], ['Riverdale', 9362, -1756, 380], ['Panorama Park', 10233, -3772, 300],
  // Rock Island and Milan
  ['Downtown Rock Island', 150, 1580, 520], ['Augustana', 2300, 2250, 430], ['Longview', 220, 3048, 380], ['Douglas Park', -800, 3150, 330],
  ['Saukie', 2183, 4764, 450], ['Milan', 962, 8191, 480],
  // Moline, East Moline, Silvis, Carbon Cliff, Coal Valley, Colona
  ['Downtown Moline', 4980, 1850, 520], ['Stephens Park', 4008, 2620, 360], ['Karstens Park', 3990, 3706, 380], ['Avenue of the Cities', 8285, 4400, 480],
  ['SouthPark', 6020, 5882, 480], ['Downtown East Moline', 11228, 916, 480], ['Silvis', 13409, 1260, 430], ['Carbon Cliff', 15144, 2091, 380],
  ['Coal Valley', 9665, 8884, 430],
  // Colona (Dain, 2026-12-17: "way more zones"): city hall and the post office, the old town by the Green River, the
  // parks, the west side and the I-80 truck stops at both exits
  ['Downtown Colona', 18330, 5950, 320], ['Central Colona', 18350, 5250, 260], ['Gailliaert Park', 18450, 4550, 260],
  ['Old Colona', 19110, 4640, 300], ['Greenwood Park', 19200, 5780, 300], ['West Colona', 17620, 5500, 300],
  ['Colona Truck Stops', 17800, 4420, 260], ['I-80 Exit 7', 20240, 4150, 260],
  // up the river and out east
  ['Le Claire', 19190, -8208, 430], ['Port Byron', 20146, -8989, 380],
  // Geneseo (Dain, 2026-12-17: "way more zones"): downtown round City Hall and State St, City Park, the Route 6 strip
  // (Hy-Vee, Culver's), Richmond Hill, the west end (Danny Boy's), the north-west, the north side by
  // Hammond-Henry, the high school, St Malachy's and the library, Lodge Park, Champion Park, East Chicago St,
  // the south-east (Farm & Fleet, Liberty Village) and the Water Tower / aquatic centre
  ['Downtown Geneseo', 35200, 7820, 400], ['Route 6 Strip', 35050, 9650, 380], ['Richmond Hill', 34200, 9600, 340],
  ['West Geneseo', 34050, 8450, 380], ['Northwest Geneseo', 34400, 7250, 340], ['North Side', 35250, 6650, 340],
  ['St. Malachy\'s', 36150, 6750, 320], ['Lodge Park', 36700, 5900, 340], ['Champion Park', 36550, 7450, 300],
  ['East Chicago Street', 36250, 8300, 320], ['Anderson Park', 35500, 8850, 300], ['Southeast Geneseo', 36300, 9400, 380],
].map(([name, x, z, r]) => ({ name, x, z, r }));

const REGIONS = fs.readdirSync(ROOT + 'src/regions').filter((f) => f.endsWith('.js') && !/^(_|index|example)/.test(f));
const props = [];
for (const f of REGIONS) { const m = (await import(ROOT + 'src/regions/' + f)).default; for (const p of m?.props || []) props.push({ id: p.id, x: p.x, z: p.z }); }
const GAP = 200, HOLE = 90;
// Rock Island Arsenal is no turf (Dain 2026-12-17): its island mask comes straight out of src/arsenal.js
const ars = fs.readFileSync(ROOT + 'src/arsenal.js', 'utf8');
const inBase = new Function(ars.slice(ars.indexOf('const ZONE = '), ars.indexOf('\n}\n', ars.indexOf('export function inBase')) + 3).replace('export function', 'function') + '\nreturn inBase;')();
for (let pass = 0; pass < 20; pass++) {
  let moved = false;
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j], d = Math.hypot(a.x - b.x, a.z - b.z), over = a.r + b.r + GAP - d;
    if (over > 0) { const k = over / (a.r + b.r); a.r -= a.r * k + 1; b.r -= b.r * k + 1; moved = true; }
  }
  if (!moved) break;
}
let seed = 0;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const out = A.filter((a) => a.r >= 180).map((a) => {
  seed = [...a.name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = Math.round(a.r), N = 14, pts = [];
  for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.25, k = 0.74 + rnd() * 0.26; let kk = k; while (kk > 0.2 && inBase(a.x + Math.sin(t) * r * kk, a.z - Math.cos(t) * r * kk)) kk -= 0.02; // pulled back off the island
    pts.push(Math.round(a.x + Math.sin(t) * r * kk), Math.round(a.z - Math.cos(t) * r * kk)); }
  // Downtown Davenport keeps its apartments inside the turf (Dain, 2026-12-18: the one exception)
  const holes = a.name === 'Downtown Davenport' ? [] : props.filter((p) => Math.hypot(p.x - a.x, p.z - a.z) < r + HOLE).map((p) => [Math.round(p.x), Math.round(p.z), HOLE]);
  const id = a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { id, name: a.name, x: a.x, z: a.z, r, pts, holes };
});
const file = ROOT + 'src/turf.js', src = fs.readFileSync(file, 'utf8');
const body = '[\n' + out.map((z) => '  ' + JSON.stringify(z)).join(',\n') + ',\n]';
fs.writeFileSync(file, src.replace(/(\/\/ ZONES-START\n export const ZONES = |\/\/ ZONES-START\nexport const ZONES = )[\s\S]*?(;\n\/\/ ZONES-END)/, `$1${body}$2`));
console.log(out.length, 'zones;', out.reduce((n, z) => n + z.holes.length, 0), 'property holes;', props.length, 'listings checked');
for (const z of out) console.log(z.id.padEnd(24), z.r, z.holes.length ? z.holes.length + ' holes' : '');
