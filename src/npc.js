// Townspeople. Each player has their own crowd around them (only what you do to them matters):
// people walk Davenport's sidewalks, cross at corners (waiting for the walk signal at traffic
// lights), and the mix fits the neighbourhood and the hour: office workers downtown, students by
// Palmer, shoppers at NorthPark, joggers and dog walkers on the riverfront, bus stops, buskers,
// food carts, road crews, mail carriers, cyclists, people mowing lawns, bar crowds at night and
// crowds at the ballpark and the bandshell on summer evenings.
// When trouble starts they run, cower, put their hands up, call the cops, or (some of them) fight back.
// Online in a group, the group host's crowd is everyone's crowd (ambnet.js): the others show it as 'net' walkers that
// follow the host's updates (built from the same seed, so they look the same) instead of thinking for themselves.
import * as THREE from 'three';
import { density, busy, hourly, streetKind } from './density.js';
import { createFarPeople } from './people/farfolk.js';
import { TOPS } from './people/looks.js';
import { tickStreet } from './street.js';
import * as W from './world.js';
import { G, pointOnEdge } from './city/data.js';
import { nodeRadius } from './city/tile.js';
import { doorsIn } from './city/doors.js';
import { angDiff, clamp } from './util.js';
import { buildEbikeMesh } from './ebikemodel.js';
import { rideEbike, afterRide } from './ebike.js';
import { doorSpot, follow } from './jack.js';
import { makeCharacter, randomLook, roleLook, animateCharacter, placeCharacter, mat, disposeCharacter, setProp } from './character.js';
import { ragdoll, release, ragPos, standUp } from './ragdoll.js';
import { signalState } from './traffic.js';
import { sky } from './daynight.js';
import { SEASON } from './season.js';
import { turfAt, gangLook, gangById, warnLine, GANGS } from './gangs.js';
import { moveInfo, react as reactHit, push as pushBack } from './combat.js';
import { spotFor } from './cover.js';
import { withSeed, pedPredict, POSE_KEYS, FL } from './netsync.js';

export const walkers = [];
export const fleeing = [];
let scene, ctx = { target: () => null, targetOf: () => null, hitPlayer() {}, shot() {}, vehicles: () => [], allVehicles: () => [], threat: () => null, focus: () => null, foci: null, spawnOn: () => true, quality: () => 'medium', player: () => null };
export function setNpcContext(c) { ctx = { ...ctx, ...c }; }
const pickW = (list) => { let t = 0; for (const [, w] of list) t += w; let x = Math.random() * t; for (const [v, w] of list) { x -= w; if (x <= 0) return v; } return list[0][0]; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- dogs ----------
function makeDog(color) {
  const g = new THREE.Group();
  const part = (sx, sy, sz, x, y, z, c = color) => { const m = new THREE.Mesh(boxGeo(sx, sy, sz), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  part(0.28, 0.28, 0.7, 0, 0.45, 0);
  part(0.24, 0.24, 0.3, 0, 0.62, 0.42);
  part(0.12, 0.1, 0.16, 0, 0.56, 0.62, 0x222222);
  part(0.06, 0.12, 0.06, 0.08, 0.8, 0.38); part(0.06, 0.12, 0.06, -0.08, 0.8, 0.38);
  const tail = part(0.06, 0.06, 0.3, 0, 0.6, -0.45);
  const legs = [];
  for (const [x, z] of [[0.1, 0.25], [-0.1, 0.25], [0.1, -0.25], [-0.1, -0.25]]) {
    const leg = new THREE.Group(); leg.position.set(x, 0.32, z); g.add(leg);
    const m = new THREE.Mesh(boxGeo(0.08, 0.32, 0.08), mat(color)); m.position.y = -0.16; leg.add(m);
    legs.push(leg);
  }
  return { g, legs, tail, t: 0 };
}

// ---------- looks by role ----------
const ROLE_LOOK = { office: 'office', worker: 'worker', mail: 'mail', jogger: 'jogger', vendor: 'vendor', student: 'student', shopper: null, bar: 'bar' };
const lookFor = (role) => { const L = role.startsWith('gang:') ? gangLook(gangById(role.slice(5)), roleLook) : roleLook(ROLE_LOOK[role] || role); return SEASON.name === 'winter' && WRAP.has(role) ? wrapUp(L) : L; };
// winter: bare arms and shorts go under a coat (worked out from the look itself, so every screen agrees)
const WRAP = new Set(['walk', 'dog', 'shopper', 'student', 'elderly', 'protest', 'bar']), COATS = ['coat', 'puffer', 'hoodie', 'puffer', 'zip', 'coat'].map((n) => TOPS.indexOf(n)), BARE = ['tee', 'tank', 'polo', 'shirt_s', 'blouse', 'jersey', 'graphic', 'torn', 'trap', 'shirt_l', 'cardigan'].map((n) => TOPS.indexOf(n));
function wrapUp(L) { const k = L[7] + L[10] * 3 + L[5]; if (BARE.includes(L[6])) L[6] = COATS[k % COATS.length]; if (L[9] === 2) L[9] = 0; if (!L[13] && k % 3 === 0) { L[13] = 2; L[14] = L[10]; } return L; }

// ---------- props ----------
const PROP = {};
function propMats() {
  if (PROP.ready) return;
  PROP.ready = true;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#1565c0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.fillText('BUS', 64, 58); g.font = 'bold 22px Arial'; g.fillText('STOP', 64, 92);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  PROP.busSign = new THREE.MeshStandardMaterial({ map: t });
}
// Prop shapes (bike frames, bags, dogs, carts, cones...) are shared by size: they used to be made new for every person
// and street scene and were never freed when those went (a few hundred geometries an hour of play)
const GEO = new Map();
const sharedGeo = (k, make) => { let g = GEO.get(k); if (!g) GEO.set(k, (g = make())); return g; };
const boxGeo = (sx, sy, sz) => sharedGeo(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz));
function box(parent, c, sx, sy, sz, x, y, z, m) { const b = new THREE.Mesh(boxGeo(sx, sy, sz), m || mat(c)); b.position.set(x, y, z); b.castShadow = true; parent.add(b); return b; }
function propGroup(x, z, h) { const g = new THREE.Group(); g.position.set(x, W.groundHeight(x, z), z); g.rotation.y = h; scene.add(g); return g; }
function addBoard(ch) { // a skateboard under their feet
  const b = new THREE.Group(); ch.g.add(b);
  box(b, pick([0x111111, 0xc62828, 0x1565c0, 0x2e7d32]), 0.22, 0.03, 0.8, 0, 0.1, 0);
  for (const z of [0.28, -0.28]) box(b, 0xf5f5f5, 0.2, 0.05, 0.05, 0, 0.05, z);
  b.rotation.y = Math.PI / 2;
  return b;
}
const holdProps = {
  bag: (ch) => setProp(ch, 'bag'),
  backpack: (ch) => setProp(ch, 'backpack'),
  mailbag: (ch) => setProp(ch, 'mailbag'),
  guitar: (ch) => setProp(ch, 'guitar'),
  mower: (ch) => { const m = new THREE.Group(); m.position.set(0, 0, 0.9); ch.g.add(m); box(m, 0xc62828, 0.55, 0.28, 0.6, 0, 0.22, 0); box(m, 0x212121, 0.05, 0.6, 0.05, 0.2, 0.55, -0.35).rotation.x = -0.6; box(m, 0x212121, 0.05, 0.6, 0.05, -0.2, 0.55, -0.35).rotation.x = -0.6; return m; },
};

// ---------- the sidewalk network (derived from the roads) ----------
const SIDEWALK = (e) => e.cls !== 'service' && e.cls !== 'motor' && e.cls !== 'trunk' && !e.bridge;
const swOff = (e) => e.width / 2 + 1.1;
const nodeTrim = (k) => (G.adj[k].length >= 2 ? nodeRadius(k) + 1.0 : 0.5);
function sidePose(e, s, side, lat = 0) {
  const q = pointOnEdge(e, s), o = (swOff(e) + lat) * side;
  return { x: q.x - Math.cos(q.h) * o, z: q.z + Math.sin(q.h) * o, h: q.h };
}
// Walk state: e, s, dir (+1 toward b), side (+1 = right of a->b), lat (personal lane)
// Where a building stands right up to the street, the way narrows to the kerb: how far (0-1) people have to keep over
// at each 3 m of an edge's side, worked out the first time someone walks it.
const pinched = new Map();
function pinch(e, s, side) {
  const key = e.id * 2 + (side > 0 ? 1 : 0); let P = pinched.get(key);
  if (P === undefined) {
    const n = Math.ceil(e.len / 3) + 1, raw = new Uint8Array(n); let any = false;
    for (let i = 0; i < n; i++) for (const lat of [-0.4, 0.55]) { const q = sidePose(e, Math.min(e.len, i * 3), side, lat); if (W.walledAt(q.x, q.z) > W.groundHeight(q.x, q.z) + 1) { raw[i] = 1; any = true; } }
    P = null; if (any) { P = new Float32Array(n); for (let i = 0; i < n; i++) P[i] = raw[i] || raw[i - 1] || raw[i + 1] ? 1 : raw[i - 2] || raw[i + 2] ? 0.5 : 0; }
    if (pinched.size > 4000) pinched.clear(); pinched.set(key, P);
  }
  if (!P) return 0; const f = s / 3, i = Math.max(0, Math.min(P.length - 1, Math.floor(f))); return P[i] + ((P[i + 1] ?? P[i]) - P[i]) * (f - i);
}
function walkPose(w) { const k = pinch(w.e, w.s, w.side), p = sidePose(w.e, w.s, w.side, k ? w.lat + (-1.35 + w.lat * 0.3 - w.lat) * k : w.lat); return { x: p.x, z: p.z, h: w.dir > 0 ? p.h : p.h + Math.PI }; }
function chooseLink(w) {
  const k = w.dir > 0 ? w.e.b : w.e.a, P = walkPose(w);
  const opts = [];
  for (const id of G.adj[k]) {
    const e2 = G.edges[id]; if (!SIDEWALK(e2) || (e2 === w.e && G.adj[k].length > 1)) continue;
    const dir2 = e2.a === k ? 1 : -1, s2 = dir2 > 0 ? Math.min(e2.len / 2, nodeTrim(k)) : Math.max(e2.len / 2, e2.len - nodeTrim(k));
    for (const side2 of [1, -1]) {
      const Q = sidePose(e2, s2, side2, w.lat), d = Math.hypot(Q.x - P.x, Q.z - P.z);
      const cross = d > 9; // anything further than the corner means crossing a street
      const straight = Math.abs(angDiff(P.h, dir2 > 0 ? Q.h : Q.h + Math.PI)) < 0.6;
      opts.push([{ e: e2, dir: dir2, s: s2, side: side2, Q, cross, k }, (cross ? 0.35 : 1) * (straight ? 1.6 : 1) * (e2 === w.e ? 0.05 : 1)]);
    }
  }
  if (!opts.length) return null;
  return pickW(opts);
}
function canCross(w, L, tSec) {
  const hc = Math.atan2(L.Q.x - w.x, L.Q.z - w.z);
  if (G.nodes.ctrl[L.k] === 1 && G.adj[L.k].length >= 3) return signalState(L.k, hc + Math.PI / 2, tSec) === 'r'; // walk signal: the crossed road has red
  const mx = (w.x + L.Q.x) / 2, mz = (w.z + L.Q.z) / 2;
  for (const v of ctx.vehicles()) {
    if (Math.abs(v.x - mx) > 22 || Math.abs(v.z - mz) > 22 || Math.hypot(v.vx || 0, v.vz || 0) < 2.5) continue;
    if ((mx - v.x) * (v.vx || 0) + (mz - v.z) * (v.vz || 0) > 0) return false; // coming this way
  }
  return true;
}

// ---------- spawning ----------
// from the map data: Modern Woodmen Park, LeClaire Park, Palmer College, NorthPark Mall
const VENUES = [{ x: -372, z: 558, name: 'ballpark' }, { x: -52, z: 513, name: 'bandshell' }];
const PALMER = { x: 318, z: -544 }, NORTHPARK = { x: 290, z: -4413 };
function roleMix(x, z, hour) {
  const d = streetKind(x, z), night = hour < 6 || hour > 21, eve = hour >= 17 && hour <= 23, work = hour >= 7 && hour <= 18, lunch = hour >= 11.3 && hour <= 13.6, rush = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 18.2);
  if (d === 'rural') return [['jogger', work ? 3 : 0], ['cyclist', work || eve ? 4 : 0.2], ['dog', 4], ['walk', 5]]; // (no bus stops or lawn mowers between the cornfields)
  const m = [['walk', 30], ['dog', 7], ['phone', 4], ['chat', 6]], centre = d === 'downtown' || d === 'village', water = d === 'riverfront' || d === 'river';
  const add = (k, w) => { if (w > 0) m.push([k, w]); };
  if (d === 'downtown') { add('office', work ? (rush || lunch ? 48 : 30) : 4); add('shopper', 10); add('busstop', rush ? 8 : 5); add('musician', eve || work ? 2.5 : 0); add('cart', lunch ? 5 : work ? 2 : 0); add('crew', work ? 2 : 0); add('mail', work ? 2 : 0); add('cyclist', 5); add('jogger', 2); }
  else if (d === 'village') { add('shopper', 10); add('cyclist', 6); add('musician', 2); add('cart', work ? (lunch ? 3 : 1) : 0); add('busstop', 2); add('chat', 6); }
  else if (d === 'strip') { add('shopper', 20); add('office', work ? 8 : 0); add('busstop', 4); add('cart', lunch ? 2 : 0); add('crew', work ? 2 : 0); add('cyclist', 4); add('chat', 6); add('elderly', work ? 6 : 1); }
  else if (d === 'campus') { add('student', night ? 14 : 70); add('cyclist', 8); add('jogger', 6); add('skaters', 2); add('chat', 8); add('busstop', 3); }
  else if (water) { add('jogger', 22); add('dog', 10); add('cyclist', 15); add('cart', work || eve ? 3 : 0); add('musician', 2); add('chat', 6); add('shopper', d === 'river' ? 14 : 0); }
  else if (d === 'north' || d === 'shops') { add('shopper', 35); add('busstop', 4); add('crew', work ? 2 : 0); add('cyclist', 2); }
  else { add('jogger', 6); add('cyclist', 6); add('mail', work ? 4 : 0); add('mower', work && hour > 9 && SEASON.name !== 'winter' && !sky.snowing ? 5 : 0); add('crew', work ? 2 : 0); add('busstop', rush ? 4 : 2); add('dog', 8); }
  // everyday street life
  add('elderly', work ? 5 : 2); add('pair', 7); add('smoker', centre ? 4 : 1.5); add('coffee', d === 'downtown' ? 4 : 1);
  add('sweeper', (work && centre) || (d === 'downtown' && hour >= 3 && hour < 6) ? 1.5 : 0); add('carwash', work && (d === 'west' || d === 'suburb' || d === 'north') && SEASON.name !== 'winter' ? 1.5 : 0);
  add('bench', centre || water || d === 'campus' ? 4 : 1.5);
  add('stretch', water ? 4 : 0.6); add('skaters', water || d === 'village' ? 2 : 0.4);
  add('preacher', d === 'downtown' && work ? 0.8 : 0); add('protest', d === 'downtown' && work ? 0.7 : 0); add('mascot', (water || d === 'north') && (work || eve) ? 0.6 : 0);
  const turf = turfAt(x, z);
  if (turf) { add('gang', night ? 30 : 16); add('smoker', 3); }
  if (Math.hypot(x - PALMER.x, z - PALMER.z) < 350) add('student', 45);
  if (Math.hypot(x - NORTHPARK.x, z - NORTHPARK.z) < 450) add('shopper', 40);
  if (night) for (const r of m) if (['bench', 'office', 'mail', 'mower', 'crew', 'cart', 'shopper', 'elderly', 'carwash', 'preacher', 'protest', 'mascot', 'coffee', 'busstop'].includes(r[0]) || (r[0] === 'student' && d !== 'campus')) r[1] *= 0.05;
  return m;
}
// out of the camera's sight (or far enough not to notice)
function hidden(x, z, cam) {
  if (!cam) return true;
  const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz) || 1;
  return d > 105 || (dx * cam.fx + dz * cam.fz) / d < 0.3;
}
let groups = []; // {props: [Object3D], members: [walker], x, z}
// fields set later, declared up front as undefined (reads are unchanged): a walker that grows new fields one by one
// takes on a new hidden class each time, which kept updateWalkers deoptimizing back to slow baseline code
// (review PRF-09) the late numbers written every frame start as 0, not undefined: a field that starts undefined can only
// ever hold a boxed number, so each frame's write made a new heap object per walker (most of updateWalkers' garbage).
// Only fields every reader treats the same at 0 and undefined (|| 0, > 0, a sum) are here.
const W_NUM = new Set(['look', 'waveT', 'startle', 'wary', 'animDt', 'shoveT', 'freezeT', 's']);
const W_LATE = Object.fromEntries(('yanked letGo route downT seed nid owner net np ns shots foeUid predDead ragAt modeT watch enemy cd s link leaveNow goal freezeT fleeSp fh wary spd pending limp heldUp giveUp gang fz fx fpose ' +
  'farCol dir coverAt carT warnT wait up texting stagger shoveT runT runH popT onRoad look fixed ducked covT cov commentCd clutch chain burnT ' +
  'bumpCd bubble animDt animPh warned skate side scripted script saidAt pose mv e dog chatty cane call aimT ' +
  'persona pain painT hitN hurt act actCd waveT greetCd phOn panicArms startle startX startZ sip dialing backCall backFace staggerDur staggerKind staggerSx').split(' ').map((k) => [k, W_NUM.has(k) ? 0 : undefined]));
// seed: everything random about them (look, props, dog, temper, pace) comes from it, so another player's screen can
// build the very same person from the seed alone (ambnet.js)
const newSeed = () => (Math.random() * 2147483647) | 0;
function newWalker(role, x, z, h, grp, seed = newSeed()) {
  const w = withSeed(seed, () => buildWalker(role, x, z, h, grp));
  w.seed = seed;
  w.persona = personaOf(seed, w);
  return w;
}
// How someone takes a hit, from their seed (no Math.random: a mirror on another screen is the same person).
//   tough: squares up and fights back (never against a gun) · coward: drops and cowers, begging
//   holder: holds the face / backs off shouting, then runs or calls the cops · caller: backs off and dials 911 · runner: legs it
const PERSONA = ['runner', 'runner', 'runner', 'holder', 'holder', 'holder', 'coward', 'coward', 'tough', 'caller'];
const seedHash = (seed, k) => (Math.imul((seed | 0) ^ k, 2654435761) >>> 0) / 4294967296;
function personaOf(seed, w) {
  if (w.temper === 'brawler') return 'tough';
  const p = PERSONA[Math.floor(seedHash(seed, 0x5bd1e995) * PERSONA.length)];
  return w.role === 'elderly' && p === 'tough' ? 'holder' : p;
}
// a coffee or a cigarette on the go for some of the people walking about (from the seed as well)
function streetExtras(w) {
  if (w.grp || w.texting || w.cane || w.skate || !['walk', 'office', 'student'].includes(w.role) || w.ch.props?.bag) return;
  const r = seedHash(w.seed, 0x27d4eb2f);
  if (r < 0.13) { setProp(w.ch, 'coffee'); w.sip = 'drink'; } else if (r < 0.19) { setProp(w.ch, 'cig'); w.sip = 'smoke'; }
}
function buildWalker(role, x, z, h, grp) {
  const ch = makeCharacter(lookFor(role));
  if (role.startsWith('gang:') || role === 'crook') ch.style = 'gang'; else if (role === 'elderly') ch.style = 'old'; // walk styles (people/pose.js)
  scene.add(ch.g);
  const w = { ch, role, x, z, y: W.groundHeight(x, z), h, hp: 40, dead: null, panic: 0, mode: 'walk', grp,
    temper: Math.random() < 0.18 ? 'brawler' : Math.random() < 0.027 ? 'gunman' : 'normal', speed: 1.15 + Math.random() * 0.5, lat: (Math.random() - 0.5) * 0.9, shirt: ch.shirtColor,
    react: 0.25 + Math.random() ** 2 * 0.75, ...W_LATE }; // seconds to notice danger: most are quickish, a few are slow
  if (role === 'office') w.speed += 0.2;
  if ((role === 'walk' || role === 'office' || role === 'student' || role === 'shopper') && Math.random() < 0.15) w.texting = true; // eyes on the phone
  if (role === 'elderly') w.react += 0.3;
  if (role === 'jogger') w.speed = 3 + Math.random() * 0.8;
  if (role === 'cyclist') { w.speed = 4 + Math.random() * 1.5; w.speed = Math.min(w.speed, 4.6); w.bikeCol = pick([0xc62828, 0x1565c0, 0x212121, 0x2e7d32, 0xf9a825]); w.pose = 'bike'; }
  if (role === 'shopper' && Math.random() < 0.8) holdProps.bag(ch);
  if (role === 'student') holdProps.backpack(ch);
  if (role === 'mail') holdProps.mailbag(ch);
  if (role === 'elderly') { w.speed = 0.75 + Math.random() * 0.25; if (Math.random() < 0.6) { setProp(ch, 'cane'); w.cane = true; } }
  if (role === 'dog') { w.dog = makeDog(pick([0x8d6e63, 0xf5f5f5, 0x212121, 0xd7a35a, 0x5d4037])); scene.add(w.dog.g); w.dog.g.position.set(x, w.y, z); }
  walkers.push(w);
  return w;
}
// the nearest door within r: a tile's own (shop fronts, front doors) or a region one (real shops, businesses, homes)
function doorAt(x, z, r) {
  const t = W.doorNear(x, z, r); if (t) return t;
  let best = null, bd = r * r;
  for (const c of doorsIn(x - r, z - r, x + r, z + r)) { if (c.car || c.r < 1.2) continue; const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; best = c; } }
  return best;
}
function startWalking(w, e, s, side, dir) { w.mode = 'walk'; w.e = e; w.s = s; w.side = side; w.dir = dir; w.link = null; }
function spawnOne(focus, cam, R, hour) {
  for (let tries = 0; tries < 6; tries++) {
    const a = Math.random() * Math.PI * 2, r = 35 + (R - 35) * Math.random() ** 1.5; // busier close to you
    const q = W.nearestEdge(focus.x + Math.cos(a) * r, focus.z + Math.sin(a) * r, 40, SIDEWALK);
    if (!q || q.e.len < 16) continue;
    // clear of the junction mouths at both ends (4 m from a node is out in the crossing street at a junction)
    const lo = G.adj[q.e.a].length >= 3 ? nodeTrim(q.e.a) + 3 : 4, hi = q.e.len - (G.adj[q.e.b].length >= 3 ? nodeTrim(q.e.b) + 3 : 4);
    if (hi - lo < 8) continue;
    const side = Math.random() < 0.5 ? 1 : -1, s = Math.max(lo, Math.min(hi, q.s));
    const p = sidePose(q.e, s, side);
    if (!W.isLand(p.x, p.z) || W.pushOutCircle(p.x, p.z, 0.4).hit) continue;
    if (!hidden(p.x, p.z, cam)) continue;
    const role = pickW(roleMix(p.x, p.z, hour));
    if (['walk', 'dog', 'office', 'shopper', 'student', 'jogger', 'cyclist', 'mail', 'elderly', 'pair'].includes(role)) {
      const w = newWalker(role === 'pair' ? 'walk' : role, p.x, p.z, 0, null);
      if (role !== 'pair') streetExtras(w);
      // (most of them heading your way, so a street has faces coming towards you as well as backs)
      const ahead = sidePose(q.e, Math.min(q.e.len, s + 1), side), toMe = (ahead.x - p.x) * (focus.x - p.x) + (ahead.z - p.z) * (focus.z - p.z) > 0 ? 1 : -1, dir = Math.random() < 0.68 ? toMe : -toMe;
      startWalking(w, q.e, s, side, dir);
      if (role === 'pair') { // a couple / two friends side by side, chatting
        const b = newWalker('walk', p.x, p.z, 0, null);
        startWalking(b, q.e, s, side, dir); b.buddyOf = w; w.lat = -0.35; b.lat = 0.35; b.speed = w.speed; w.chatty = b.chatty = true;
        return 2;
      }
      return 1;
    }
    const seed = newSeed();
    return withSeed(seed, () => spawnScene(role, q.e, s, side, p, seed));
  }
  return 0;
}
// small set pieces: bus stops, buskers, carts, road crews, chatting groups, lawn mowing
// (run with a seeded Math.random: desc lets other players rebuild the same scene, props and people, from the seed)
let lastGroup = null;
function spawnScene(role, e, s, side, p, seed = 0) {
  propMats();
  const face = sidePose(e, s, side).h + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // facing the street
  const grp = { props: [], members: [], x: p.x, z: p.z, desc: { role, eid: e.id, s, side, seed } };
  // nobody standing in a carriageway (traffic can't get past someone who never moves): such a scene isn't kept
  const inRoad = (x, z) => { const q = W.nearestEdge(x, z, 15); return !!q && q.e.cls !== 'service' && q.e.cls !== 'track' && q.d < q.e.width / 2 + 0.2; };
  const add = (r, dx, dz, h, fixed) => { const x = p.x + dx, z = p.z + dz; if (role !== 'carwash' && inRoad(x, z)) grp.bad = true; const w = newWalker(r, x, z, h, grp); w.mode = 'fixed'; w.fixed = { x, z, h, ...fixed }; grp.members.push(w); return w; };
  const fx = Math.sin(face), fz = Math.cos(face), ax = Math.cos(face), az = -Math.sin(face); // forward / along the kerb
  if (role === 'busstop') {
    const g = propGroup(p.x - fx * 0.6, p.z - fz * 0.6, face); grp.props.push(g);
    box(g, 0x546e7a, 0.08, 2.6, 0.08, 1.4, 1.3, 0.4); box(g, 0, 0.5, 0.5, 0.04, 1.4, 2.4, 0.47, PROP.busSign); // on the front of the pole, not through it
    box(g, 0x6d4c41, 1.6, 0.08, 0.45, -0.2, 0.48, 0); box(g, 0x37474f, 0.06, 0.45, 0.06, -0.9, 0.24, 0); box(g, 0x37474f, 0.06, 0.45, 0.06, 0.5, 0.24, 0);
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) add('walk', -fx * 0.55 + ax * (i - 0.5) * 0.7, -fz * 0.55 + az * (i - 0.5) * 0.7, face, { pose: i === 0 || Math.random() < 0.4 ? 'sit' : 'phone' });
  } else if (role === 'musician') {
    const w = add('walk', 0, 0, face, { pose: 'play' }); holdProps.guitar(w.ch);
    const g = propGroup(p.x + fx * 0.6, p.z + fz * 0.6, face); grp.props.push(g); box(g, 0x3e2723, 0.6, 0.18, 0.3, 0, 0.09, 0); // open guitar case
    for (let i = 0; i < 3; i++) add('walk', fx * (2.4 + Math.random()) + ax * (i - 1) * 1.1, fz * (2.4 + Math.random()) + az * (i - 1) * 1.1, face + Math.PI, { pose: 'stand' });
  } else if (role === 'cart') {
    const g = propGroup(p.x, p.z, face); grp.props.push(g);
    box(g, 0xd32f2f, 1.5, 0.9, 0.8, 0, 0.75, 0); box(g, 0xeceff1, 1.52, 0.1, 0.82, 0, 1.22, 0); box(g, 0x212121, 0.05, 1.4, 0.05, 0, 1.9, 0);
    const um = new THREE.Mesh(sharedGeo('umbrella', () => new THREE.ConeGeometry(1.1, 0.5, 8)), mat(pick([0xffeb3b, 0xff7043, 0x29b6f6]))); um.position.set(0, 2.7, 0); g.add(um);
    for (const zz of [-0.25, 0.25]) { const wh = new THREE.Mesh(sharedGeo('cartWheel', () => new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10)), mat(0x212121)); wh.rotation.z = Math.PI / 2; wh.position.set(0.75, 0.2, zz); g.add(wh); }
    add('vendor', -fx * 0.9, -fz * 0.9, face, { pose: 'stand' });
    if (Math.random() < 0.7) add('walk', fx * 1.2, fz * 1.2, face + Math.PI, { pose: 'stand' });
    grp.cart = { x: p.x, z: p.z };
  } else if (role === 'crew') {
    // cones on the parking lane, workers on the kerb
    const q = pointOnEdge(e, s), o = (e.width / 2 - 1) * side;
    const g = propGroup(q.x - Math.cos(q.h) * o, q.z + Math.sin(q.h) * o, q.h); grp.props.push(g);
    for (let i = -2; i <= 2; i++) { const c = new THREE.Mesh(sharedGeo('cone', () => new THREE.ConeGeometry(0.2, 0.7, 8)), mat(0xff6d00)); c.position.set(0, 0.35, i * 2.2); g.add(c); box(g, 0xffffff, 0.22, 0.08, 0.22, 0, 0.42, i * 2.2); }
    box(g, 0x8d6e63, 1.2, 0.05, 2.2, side * -0.4, 0.03, 0); // a dug-up patch
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) add('worker', ax * (i - 1) * 1.6 - fx * 0.2, az * (i - 1) * 1.6 - fz * 0.2, face + (i % 2 ? Math.PI : 0) + 0.3, { pose: 'chat' });
  } else if (role === 'chat') {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * 0.85, z = Math.sin(a) * 0.85; add('walk', x - fx * 0.3, z - fz * 0.3, Math.atan2(-x, -z), { pose: 'chat' }); }
  } else if (role === 'bench') { // a bench at the back of the sidewalk: a phone, a chat, a coffee
    const bx = p.x - fx * 1.0, bz = p.z - fz * 1.0;
    if (W.pushOutCircle(bx, bz, 0.95).hit || !W.isLand(bx, bz)) return 0;
    const g = propGroup(bx, bz, face); grp.props.push(g);
    const wood = pick([0x6d4c41, 0x4e342e, 0x2e7d32, 0x37474f]);
    box(g, wood, 1.8, 0.06, 0.44, 0, 0.46, 0); box(g, wood, 1.8, 0.36, 0.05, 0, 0.74, -0.22);
    for (const sx of [-0.8, 0.8]) { box(g, 0x212121, 0.06, 0.46, 0.4, sx, 0.23, 0); box(g, 0x212121, 0.06, 0.4, 0.05, sx, 0.68, -0.22); }
    const n = Math.random() < 0.5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const pose = n === 2 && Math.random() < 0.6 ? 'benchChat' : pick(['benchText', 'benchText', 'benchDrink', 'sit']);
      const o = n === 1 ? (Math.random() - 0.5) * 0.8 : (i - 0.5) * 0.85;
      const w = add('walk', -fx * 0.92 + ax * o, -fz * 0.92 + az * o, face + (pose === 'benchChat' ? (i ? 0.5 : -0.5) : 0), { pose });
      if (pose === 'benchDrink') setProp(w.ch, 'coffee');
    }
  } else if (role === 'bender') { // two drivers after a bump, out of their cars and arguing (street.js stops the cars)
    const L = [['You came out of nowhere!', 'Look at my bumper!', 'I had the light!'], ['You stopped short!', 'My premiums...', 'Were you on your phone?']];
    for (const i of [0, 1]) add('walk', ax * (i ? 0.6 : -0.6) - fx * 0.2, az * (i ? 0.6 : -0.6) - fz * 0.2, Math.atan2(ax * (i ? -1 : 1), az * (i ? -1 : 1)), { pose: 'chat', lines: L[i] });
    if (Math.random() < 0.6) add('walk', -fx * 1.1 + ax * 1.8, -fz * 1.1 + az * 1.8, face, { pose: 'phone' });
  } else if (role === 'stranded') { // a car that quit: its driver on the phone beside it
    add('walk', -fx * 0.3, -fz * 0.3, face + 0.4, { pose: 'phone', lines: ['It just died.', 'Yeah, steam everywhere.', 'How long for the tow?'] });
  } else if (role === 'pulled') { // a traffic stop: the officer at the kerb-side window
    add('police', fx * 0.45, fz * 0.45, face, { pose: 'chat', lines: ['License and registration.', 'Know how fast you were going?', 'Sit tight.', 'Drive safe, now.'] });
  } else if (role === 'phone') {
    add('walk', -fx * 0.4, -fz * 0.4, face + (Math.random() - 0.5), { pose: 'phone' });
  } else if (role === 'gang') { // a crew hanging out on their corner
    const g = turfAt(p.x, p.z); if (!g) return 0;
    const n = 3 + Math.floor(Math.random() * 2), deal = Math.random() < 0.3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = Math.cos(a) * 1.1 - fx * 0.6, z = Math.sin(a) * 1.1 - fz * 0.6;
      const pose = deal && i < 2 ? 'chat' : ['chat', 'smoke', 'phone', 'stand'][Math.floor(Math.random() * 4)];
      const w = add('gang:' + g.id, x, z, Math.atan2(-x, -z), { pose });
      w.gang = g.id; w.temper = Math.random() < 0.18 ? 'gunman' : 'brawler'; w.farCol = parseInt(g.color.slice(1), 16);
      if (pose === 'smoke') setProp(w.ch, 'cig');
    }
    grp.gang = g.id;
  } else if (role === 'smoker') { // leaning on the wall behind the sidewalk, smoking
    const t = W.rayBuildings(p.x, W.groundHeight(p.x, p.z) + 1, p.z, -fx, 0, -fz, 6);
    if (t >= 6) return 0;
    const n = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < n; i++) { const w = add('walk', -fx * (t - 0.35) + ax * i * 0.8, -fz * (t - 0.35) + az * i * 0.8, face, { pose: 'lean' }); setProp(w.ch, 'cig'); }
  } else if (role === 'coffee') {
    const w = add('walk', -fx * 0.5, -fz * 0.5, face + (Math.random() - 0.5), { pose: 'coffee' }); setProp(w.ch, 'coffee');
    if (Math.random() < 0.5) { const b = add('walk', -fx * 0.5 + ax * 0.9, -fz * 0.5 + az * 0.9, face + Math.PI / 2, { pose: 'chat' }); void b; }
  } else if (role === 'sweeper') {
    const w = add('worker', -fx * 0.4, -fz * 0.4, face + Math.PI / 2, { pose: 'sweep' }); setProp(w.ch, 'cane');
  } else if (role === 'carwash') {
    const car = ctx.allVehicles().find((v) => v.mode === 'parked' && !v.T.bike && Math.hypot(v.x - p.x, v.z - p.z) < 25);
    if (!car) return 0;
    const lx = Math.cos(car.h), lz = -Math.sin(car.h), o = car.T.wid / 2 + 0.55;
    const x = car.x + lx * o - p.x, z = car.z + lz * o - p.z;
    add('walk', x, z, car.h - Math.PI / 2, { pose: 'wash', lines: ['Missed a spot...', 'Sparkling!'] });
  } else if (role === 'stretch') {
    add('jogger', -fx * 0.3, -fz * 0.3, face + Math.PI / 2, { pose: 'stretch' });
  } else if (role === 'preacher') {
    add('preacher', -fx * 0.6, -fz * 0.6, face, { pose: 'preach', lines: ['Repent!', 'The end is near!', 'Turn back!', 'Mayor Tim sees all!', 'Love thy neighbor!'] });
    for (let i = 0; i < Math.floor(Math.random() * 3); i++) add('walk', fx * 2.5 + ax * (i - 0.5) * 1.2, fz * 2.5 + az * (i - 0.5) * 1.2, face + Math.PI, { pose: Math.random() < 0.5 ? 'phone' : 'stand' });
  } else if (role === 'protest') {
    const n = 3 + Math.floor(Math.random() * 3);
    const chants = ['Fix the potholes!', 'Save the riverfront!', 'Four more years!', 'Re-elect Tim!', 'Lower the rent!', 'Bring back the trolley!'];
    for (let i = 0; i < n; i++) { const w = add('protest', -fx * 0.4 + ax * (i - n / 2) * 1.1, -fz * 0.4 + az * (i - n / 2) * 1.1, face, { pose: 'sign', lines: chants }); setProp(w.ch, 'sign'); }
  } else if (role === 'mascot') {
    add('mascot', -fx * 0.5, -fz * 0.5, face, { pose: 'dance', lines: ['Woo!', 'Go River Rats!', 'High five!'] });
  } else if (role === 'skaters') {
    const n = 2 + Math.floor(Math.random() * 2), dir = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) { const w = newWalker('skater', p.x, p.z, 0, null); startWalking(w, e, Math.max(2, Math.min(e.len - 2, s + i * 2.5 * dir)), side, dir); w.speed = 4.2 + Math.random() * 0.6; w.skate = true; addBoard(w.ch); }
    return n;
  } else if (role === 'mower') {
    // out on a front lawn, back and forth
    const lx = p.x - fx * 6, lz = p.z - fz * 6;
    if (W.classAt(lx, lz) !== W.C.lawn || W.pushOutCircle(lx, lz, 3).hit) return 0;
    const w = add('walk', -fx * 6, -fz * 6, face, { pose: 'mow' }); holdProps.mower(w.ch);
    w.mow = { x: lx, z: lz, ax, az, t: Math.random() * 10 };
  } else return 0;
  if (grp.bad) { removeGroup(grp); return 0; }
  groups.push(grp); lastGroup = grp;
  return grp.members.length;
}
// crowds at the ballpark / bandshell on summer evenings, and outside bars at night
function spawnCrowd(x, z, n, faceX, faceZ) {
  const grp = { props: [], members: [], x, z, crowd: true };
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 9, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (!W.isLand(px, pz) || W.pushOutCircle(px, pz, 0.4).hit) continue;
    const road = W.nearestEdge(px, pz, 12); if (road && road.d < road.e.width / 2 + 0.6) continue; // not in the street
    const w = newWalker('walk', px, pz, Math.atan2(faceX - px, faceZ - pz), grp);
    w.mode = 'fixed'; w.fixed = { x: px, z: pz, h: w.h, pose: Math.random() < 0.4 ? 'chat' : Math.random() < 0.3 ? 'cheer' : 'stand' };
    grp.members.push(w);
  }
  groups.push(grp);
  return grp;
}
let rivalT = 40;
// Two crews clash: a rival group walks up to a gang hanging out and it kicks off.
function manageRivals(focus, dt) {
  rivalT -= dt; if (rivalT > 0) return; rivalT = 50 + Math.random() * 70;
  const home = groups.find((g) => g.gang && g.members.some((m) => !m.dead && m.mode === 'fixed') && Math.hypot(g.x - focus.x, g.z - focus.z) < 120);
  if (!home) return;
  const others = GANGS.filter((g) => g.id !== home.gang), rival = others[Math.floor(Math.random() * others.length)];
  const a = Math.random() * Math.PI * 2, rx = home.x + Math.cos(a) * 24, rz = home.z + Math.sin(a) * 24;
  if (!W.isLand(rx, rz) || W.pushOutCircle(rx, rz, 1).hit) return;
  const crew = [];
  for (let i = 0; i < 3; i++) { const w = newWalker('gang:' + rival.id, rx + (i - 1) * 1.2, rz, 0, null); w.gang = rival.id; w.temper = Math.random() < 0.2 ? 'gunman' : 'brawler'; w.farCol = parseInt(rival.color.slice(1), 16); crew.push(w); }
  const locals = home.members.filter((m) => !m.dead);
  for (const w of crew) { w.enemy = locals[Math.floor(Math.random() * locals.length)]; say(w, `${rival.name}!`); goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee', false); w.modeT = 30; }
  for (const m of locals) { m.enemy = crew[Math.floor(Math.random() * crew.length)]; goHostile(m, m.temper === 'gunman' ? 'gun' : 'melee', false); m.modeT = 30; }
}
let crowdT = 0;
function manageCrowds(focus, hour, dt) {
  manageRivals(focus, dt);
  crowdT -= dt; if (crowdT > 0) return; crowdT = 8;
  const evening = hour >= 17.5 && hour <= 22.5, late = hour >= 21 || hour < 2;
  for (const v of VENUES) {
    if (Math.hypot(v.x - focus.x, v.z - focus.z) > 260 || !evening || groups.some((g) => g.venue === v.name)) continue;
    // gather on open ground near the venue (or the closest sidewalk)
    let sp = null;
    for (let i = 0; i < 20 && !sp; i++) { const a = Math.random() * 6.28, r = 20 + Math.random() * 50, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; if (W.isLand(x, z) && !W.pushOutCircle(x, z, 4).hit) sp = { x, z }; }
    sp = sp || W.sidewalkSpot({ x: v.x, z: v.z, r: 60 });
    spawnCrowd(sp.x, sp.z, ctx.quality() === 'low' ? 8 : 18, v.x, v.z).venue = v.name;
  }
  if (late) for (const b of W.D.index.poi) {
    if ((b.kind !== 'bar' && b.kind !== 'pub') || Math.hypot(b.x - focus.x, b.z - focus.z) > 220 || groups.some((g) => g.bar === b)) continue;
    const q = W.nearestEdge(b.x, b.z, 60, SIDEWALK); if (!q) continue;
    const dx = b.x - q.x, dz = b.z - q.z, l = Math.hypot(dx, dz) || 1, o = q.e.width / 2 + 1.3;
    spawnCrowd(q.x + (dx / l) * o, q.z + (dz / l) * o, 3 + Math.floor(Math.random() * 4), b.x, b.z).bar = b;
  }
}
// Cyclists ride the game's real bike (ebikemodel.js): feet going round with the pedals, wheels turning at the speed they
// go, leaning into corners. Knocked off or frightened away, they leave it lying where it was.
function dropBike(w) { if (w.cy) { scene.remove(w.cy.mesh); w.cy = null; } }
function rideBike(w, dt) {
  if (!w.cy) { const mesh = buildEbikeMesh(w.bikeCol || 0x1565c0); if (!mesh) return null; scene.add(mesh); w.cy = { mesh, x: w.x, z: w.z, h: w.h, tilt: 0, sp: 0 }; }
  const b = w.cy; b.mesh.visible = true;
  const d = Math.hypot(w.x - b.x, w.z - b.z), sp = dt > 0 ? Math.min(8, d / dt) : 0; b.sp += (sp - b.sp) * Math.min(1, dt * 6);
  const turn = dt > 0 ? angDiff(b.h, w.h) / dt : 0; b.tilt += (clamp(-Math.atan2(turn * b.sp, 9.8), -0.32, 0.32) - b.tilt) * Math.min(1, dt * 5);
  b.x = w.x; b.z = w.z; b.h = w.h; b.vx = Math.sin(w.h) * b.sp; b.vz = Math.cos(w.h) * b.sp;
  const s = Math.sin(w.h) * 0.55, c = Math.cos(w.h) * 0.55, hf = W.groundHeight(w.x + s, w.z + c, w.y + 1), hb = W.groundHeight(w.x - s, w.z - c, w.y + 1);
  b.mesh.position.set(w.x, (hf + hb) / 2, w.z); b.mesh.rotation.y = w.h; b.pitch = (b.pitch || 0) + (clamp(Math.atan2(hb - hf, 1.1), -0.35, 0.35) - (b.pitch || 0)) * Math.min(1, dt * 8);
  const U = b.mesh.userData; U.body.rotation.set(b.pitch, 0, b.tilt); for (const q of U.parts.wheels) { q.userData.spin.rotation.x += (b.sp / q.userData.r) * dt; if (q.userData.front) q.rotation.y = clamp(turn * 0.25, -0.4, 0.4); }
  return rideEbike(w.ch, b, dt, b.sp > 0.4);
}
// how fast a cyclist rolls: down to a walking pace behind someone on foot, easing off for the corner coming up
function bikeWay(w, dt) {
  const fx = Math.sin(w.h), fz = Math.cos(w.h); let k = 1;
  for (const o of walkers) { if (o === w || o.dead) continue; const dx = o.x - w.x, dz = o.z - w.z; if (dx > 7 || dx < -7 || dz > 7 || dz < -7) continue; const a = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); if (a > 0.3 && a < 6 && l < 0.8) k = Math.min(k, a < 1.6 ? 0.12 : 0.3); }
  if (w.e) { const left = w.dir > 0 ? w.e.len - w.s : w.s; if (left < 14) k = Math.min(k, 0.5); }
  w.roll = (w.roll ?? 1) + (k - (w.roll ?? 1)) * Math.min(1, dt * (k < (w.roll ?? 1) ? 5 : 1.5)); return w.roll;
}
function layBike(w) { // off it: it goes down on its side, and they're on foot from here on
  const b = w.cy; w.pose = null; w.speed = 1.3; if (!b) return; w.offBike = 1;
  b.mesh.userData.body.rotation.set(0, 0, 1.38); b.mesh.userData.body.position.y = 0.12;
}
export function removeWalker(w) {
  dropBike(w);
  scene.remove(w.ch.g); release(w.ch); disposeCharacter(w.ch);
  if (w.dog) scene.remove(w.dog.g);
  const i = walkers.indexOf(w); if (i >= 0) walkers.splice(i, 1);
}
// for street.js: a small scene put down on purpose at a spot on a street, and someone from a bus stop getting on a bus
export function putScene(role, e, s, side) {
  const p = sidePose(e, s, side); if (!W.isLand(p.x, p.z) || W.pushOutCircle(p.x, p.z, 0.4).hit) return null;
  lastGroup = null; const seed = newSeed(), n = withSeed(seed, () => spawnScene(role, e, s, side, p, seed)); return n ? lastGroup : null;
}
export function dropScene(g) { if (g && groups.includes(g)) removeGroup(g); }
export function board(g) { const w = g.members.find((m) => !m.dead && m.mode === 'fixed' && walkers.includes(m)); if (!w) return false; removeWalker(w); g.members[g.members.indexOf(w)] = { gone: true }; return true; }
export function getOff(e, s, side) { const p = sidePose(e, s, side); if (W.pushOutCircle(p.x, p.z, 0.4).hit) return; const w = newWalker(Math.random() < 0.4 ? 'office' : 'walk', p.x, p.z, p.h, null); startWalking(w, e, s, side, Math.random() < 0.5 ? 1 : -1); }
function removeGroup(g) { for (const m of g.members) if (walkers.includes(m)) removeWalker(m); for (const p of g.props) scene.remove(p); groups = groups.filter((x) => x !== g); }

// ---------- reactions ----------
// Something scary happened at (x, z). kind: 'gunfire' | 'attack' | 'explosion'
export function scare(x, z, radius, kind = 'gunfire') {
  for (const w of walkers) {
    if (w.dead || w.mode === 'gone' || w.mode === 'hostile' || w.mode === 'net' || (w.mode === 'reclaim' && kind !== 'explosion')) continue;
    const d = Math.hypot(w.x - x, w.z - z);
    if (d > radius) continue;
    if (w.temper === 'gunman' && d < 30 && kind !== 'explosion' && Math.random() < 0.5) { goHostile(w, 'gun'); continue; }
    if (w.call) continue; // already on the phone to the cops
    // calm people take their own moment to clock it (a bang is hard to miss), then run, hide or trip (see w.pending)
    if (CALM.has(w.mode)) { if (!w.pending) w.pending = { t: reactT(w) * (kind === 'explosion' ? 0.5 : 1), x, z }; continue; }
    if (Math.random() < 0.3) hideFrom(w, x, z);
    else startFlee(w, x, z);
  }
}
// how long this person takes to react to danger; phones and chats make it worse
const reactT = (w) => w.react + (w.texting || w.chatty || (w.fixed && (w.fixed.pose === 'phone' || w.fixed.pose === 'chat')) ? 0.45 : 0);
// Gunfire: everyone within radius reacts at once; further out (to 2.2x, at most 70 m) people look round at the first
// shot, and a second one nearby within 4 s sends them off too.
let lastBang = null;
export function panicNear(x, z, radius) {
  const far = Math.min(70, radius * 2.2), now = performance.now();
  const again = radius >= 25 && lastBang && now - lastBang.t < 4000 && Math.abs(lastBang.x - x) < 30 && Math.abs(lastBang.z - z) < 30;
  if (radius >= 25) lastBang = { x, z, t: now };
  scare(x, z, again ? far : radius, 'gunfire');
  if (radius < 25 || again) return;
  for (const o of walkers) {
    if (o.dead || o.mode === 'net' || !CALM.has(o.mode) || o.pending || o.ch.rag || Math.abs(o.x - x) > far || Math.abs(o.z - z) > far) continue;
    const d = Math.hypot(o.x - x, o.z - z); if (d <= radius || d > far) continue;
    o.ch.flinch = Math.max(o.ch.flinch || 0, 0.3); o.startle = 0.9 + Math.random() * 0.8; o.startX = x; o.startZ = z;
  }
}
// A crash, a fistfight or someone down (no shooting): people stop, gather round and film it.
const WATCH_LINES = { alarm: ['Hey! Is that your car?!', "Somebody's stealing a car!", 'Ugh, that alarm...', "I'm calling the cops!", 'Hey! Stop!'], crash: ['Whoa!', 'Did you see that?!', 'Is everyone OK?', "I'm calling 911!", 'Oh my god!'], fight: ['Fight! Fight!', 'Break it up!', 'Ooooh!', 'Somebody stop them!', 'Get him!'], down: ['Is he OK?!', 'Call an ambulance!', 'Oh no...', 'Somebody help!'] };
export function incident(x, z, kind = 'crash') {
  let n = 0;
  for (const w of walkers) {
    if (w.dead || !CALM.has(w.mode) || w.mode === 'watch' || w.grp?.crowd) continue;
    const d = Math.hypot(w.x - x, w.z - z);
    if (d > 32 || Math.random() > 0.55 || n > 9) continue;
    const a = Math.atan2(w.x - x, w.z - z) + (Math.random() - 0.5) * 0.6, r = 4.5 + Math.random() * 3;
    const r2 = Math.random(), pose = kind === 'fight' && r2 < 0.35 ? { clap: true } : r2 < 0.55 ? { film: true } : r2 < 0.75 ? { point: true } : r2 < 0.88 ? { phone: true } : { cower: false, clutch: true };
    w.mode = 'watch'; w.watch = { x, z, sx: x + Math.sin(a) * r, sz: z + Math.cos(a) * r, t: 14 + Math.random() * 12, pose, lines: WATCH_LINES[kind] || WATCH_LINES.crash };
    if (r2 >= 0.75 && r2 < 0.88 && n === 0) ctx.callIn?.(x, z);
    n++;
  }
}
function startFlee(w, x, z, short) {
  if (!short && Math.random() < 0.4 && w.mode !== 'flee') say(w, line('scream'));
  const was = w.mode;
  w.mode = 'flee'; w.modeT = short ? 2 : 6 + Math.random() * 4; w.fx = x; w.fz = z; w.fleeSp = 0; w.freezeT = 0;
  w.act = null; w.hurt = null; w.dialing = false; w.panicArms = !short && Math.random() < 0.45;
  w.fh = Math.atan2(w.x - x, w.z - z) + (Math.random() - 0.5) * 0.8;
  w.watch = null;
  // panic spreads: people nearby notice the screaming and run a moment later
  if (!short && was !== 'flee') for (const n of walkers) {
    if (n === w || n.dead || n.pending || !CALM.has(n.mode)) continue;
    const d = Math.hypot(n.x - w.x, n.z - w.z);
    if (d < 11) n.pending = { t: reactT(n) + d * 0.06 + Math.random() * 0.3, x, z };
  }
}
const CALM = new Set(['walk', 'link', 'fixed', 'watch', 'enter', 'tocar']);
// A witness phoning the cops (wanted.js): backs away from (x, z) at a brisk walk, phone to the ear, for the length of the call.
export function witnessFlee(w, x, z) {
  if (w.dead || w.ch.rag || w.mode === 'net' || w.mode === 'reclaim') return; // (a jacked driver going back for their car is busy)
  w.pending = null;
  if (w.mode === 'cower' || w.mode === 'flee') return; // already getting away: just dials as well
  if (Math.random() < 0.5) say(w, pick(['I\'m calling the cops!', 'Police! Hurry!', 'Hello, 911?', 'Oh my god... 911!']), 2.6);
  startFlee(w, x, z, true);
  w.modeT = 9 + Math.random() * 3; w.fleeSp = 3.4; w.dialing = true; // (phone to the ear while they go)
}
// take cover behind a parked car (on the far side from the danger), else crouch where you are
function hideFrom(w, x, z) {
  let best = null, bd = 12;
  for (const v of ctx.allVehicles()) {
    if (v.mode !== 'parked' && Math.abs(v.speed || 0) > 1) continue;
    const d = Math.hypot(v.x - w.x, v.z - w.z); if (d > bd) continue;
    const ox = v.x - x, oz = v.z - z, ol = Math.hypot(ox, oz) || 1;
    if (ol < 4) continue;
    bd = d; best = { x: v.x + (ox / ol) * (v.T.wid / 2 + 0.7), z: v.z + (oz / ol) * (v.T.wid / 2 + 0.7) };
  }
  w.mode = 'cower'; w.modeT = 4 + Math.random() * 4; w.fx = x; w.fz = z; w.watch = null; w.act = null;
  w.coverAt = best;
}
function goHostile(w, kind, join = true) {
  w.act = null; w.hurt = null;
  w.mode = 'hostile'; w.hostile = kind; w.modeT = 18; w.cd = kind === 'gun' ? 1.2 : 0.6; w.call = null; w.watch = null; w.chain = null;
  if (kind === 'melee' && w.bat === undefined) w.bat = Math.random() < (w.gang ? 0.12 : 0.07); // few people carry a bat
  if (!join) return;
  // their friends (and the odd hothead nearby) pile in
  for (const n of walkers) {
    if (n === w || n.dead || n.mode === 'hostile' || n.mode === 'net' || n.gang !== w.gang) continue;
    const d = Math.hypot(n.x - w.x, n.z - w.z);
    if ((n.grp && n.grp === w.grp) || (w.gang && d < 30) || (n.temper === 'brawler' && d < 14 && Math.random() < 0.35)) {
      n.enemy = w.enemy; n.foeUid = w.foeUid; setTimeout(() => { if (!n.dead && CALM.has(n.mode)) { say(n, line('fight')); goHostile(n, n.temper === 'gunman' || (w.gang && Math.random() < 0.15) ? 'gun' : 'melee', false); } }, 300 + Math.random() * 900);
    }
  }
}
// Physical hit: dead bodies flop, the living get knocked down and then get up and react.
// after: 'flee' runs straight off once up (tripping over their own feet); otherwise a moment dazed, then they react
// the way they would to a hit (afterHit)
export function knock(w, vel, dead, getUp = 1.8 + Math.random(), after = 'daze') { // (getUp: a taser holds them down longer)
  if (w.mode === 'net') return false;
  const r = ragdoll(w.ch, vel, dead ? { dead: true } : {
    getUp,
    onUp: (p, h) => {
      w.x = p.x; w.z = p.z; w.h = h;
      if (w.dead || w.mode === 'reclaim') return;
      if (w.temper !== 'normal' && Math.random() < 0.8) goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee');
      else if (after === 'flee' || w.mode === 'script') { if (w.mode !== 'script') startFlee(w, p.x - vel.x, p.z - vel.z); }
      else {
        w.act = null; w.mode = 'daze'; w.modeT = 0.9 + Math.random() * 1.3;
        w.hurt = { fx: p.x - vel.x * 0.6, fz: p.z - vel.z * 0.6, kind: 'head', byNpc: false };
        if (Math.random() < 0.6) say(w, pick(DAZE_LINES), 1.8);
      }
    },
  });
  return !!r;
}
export function flinch(w) { if (w.mode === 'net') return; w.ch.flinch = 1; say(w, line('hurt'), 1.2); interrupt(w); }
// The player hurt this person without killing them.
export function provoke(w) {
  if (w.dead || w.mode === 'net') return;
  if (w.temper !== 'normal') say(w, line('fight'));
  if (w.gang) goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee');
  else if (w.temper === 'brawler') goHostile(w, 'melee');
  else if (w.temper === 'gunman') goHostile(w, 'gun');
  else startFlee(w, w.x - Math.sin(w.h), w.z - Math.cos(w.h));
}
// ---------- taking a hit (main.js hurtWalker, anything that doesn't kill or floor them outright) ----------
// The blow lands with weight: the head snaps or they fold over (combat.js react), they stagger a step or two back the way
// it pushed them (mode 'hurt', people/pose.js reel), a head shot ends with their hands to the face. Hits stack up: a
// third one in quick succession (or a clean shot to the jaw, or being badly hurt) puts them on the ground, and they get
// up dazed. Then they react the way they are (persona): some fight back, some cower, some hold their face and back off
// shouting, some call the cops, most run. People round about gasp, flinch and step back.
// dx, dz: the blow's direction; hy: how high it landed above their feet; force: knockback (combat.js MOVES, guns 2-7).
const CALMISH = new Set([...CALM, 'flee', 'cower', 'hurt', 'daze', 'backoff']);
const TOUGH_LINES = ["Oh, you're gonna regret that!", 'You hit me?!', "Big mistake, pal!", "That's it!", 'Come on then!'];
const PLEAD_LINES = ['Please! Stop!', "Don't hurt me!", 'Leave me alone!', 'I give up!', 'OK! OK!'];
const FACE_LINES = ['My nose!', 'Ow, my face!', 'What the hell?!', 'Are you crazy?!', 'You broke my nose!'];
const BACK_LINES = ['What is wrong with you?!', 'Stay away from me!', 'Psycho!', "I'm calling the cops!", 'Get away!', 'Somebody help!'];
const DAZE_LINES = ['Ugh...', 'Ohh, my head...', 'What happened...', 'Uhh...'];
const GASP_LINES = ['Whoa!', 'Oh!', 'Oh my god!', 'Jeez!', 'Did you see that?!', 'Hey!', 'Yikes!'];
export function hitReact(w, dx, dz, hy = 1.2, force = 3, dmg = 10, byNpc = false) {
  if (w.dead || w.mode === 'net' || w.ch.rag) return;
  const now = performance.now() / 1000;
  if (now - (w.painT || 0) > 3) { w.pain = 0; w.hitN = 0; } // (hits stack while they keep coming)
  w.pain = (w.pain || 0) + dmg; w.hitN = (w.hitN || 0) + 1; w.painT = now;
  const big = Math.min(1, force / 6), kind = reactHit(w.ch, w.h, dx, dz, hy, big) || 'gut', sx = w.ch.react?.sx || 1;
  say(w, line('hurt'), 1.2);
  if (hy < 0.8) w.limp = 30; else if (hy < 1.5 && Math.random() < 0.6) w.clutch = 12;
  // floored: badly hurt, shot in the leg while running, a third hit in a row, or a clean one to the head
  const running = w.mode === 'flee' || (w.fleeSp || 0) > 2;
  const badly = w.hp < 15 && Math.random() < 0.55, trip = hy < 0.8 && running && Math.random() < 0.6;
  const stacked = w.hitN >= 3 && w.pain >= 26 && Math.random() < (w.mode === 'hostile' ? 0.4 : 0.65);
  const rocked = kind === 'head' && force >= 2.9 && w.hitN >= 2 && Math.random() < 0.3;
  if (w.mode !== 'script' && ((!byNpc && (badly || trip || stacked || rocked)) || (byNpc && stacked))) {
    const kf = 1.3 + force * 0.3, down = badly ? 3.5 + Math.random() * 4 : 1.3 + Math.random() * 1.1;
    if (knock(w, { x: dx * kf, y: 0.7, z: dz * kf }, false, down)) {
      if (badly || trip) { w.limp = 45; w.clutch = 30; }
      gasp(w.x, w.z, w);
      return;
    }
  }
  if (!CALMISH.has(w.mode)) { // fighting, scripted, held up, back for their car: as before, with a stagger for fighters
    interrupt(w); if (!byNpc) provoke(w);
    if (w.mode === 'hostile' && w.hostile === 'melee') { w.stagger = Math.max(w.stagger || 0, 0.2 + force * 0.09); w.staggerDur = w.stagger; w.staggerKind = kind; w.staggerSx = sx; }
    if (force >= 2.5 || w.mode === 'hostile') pushBack(w, dx, dz, 0.1 + 0.1 * force);
    return;
  }
  if (!byNpc) gasp(w.x, w.z, w);
  if (w.mode === 'cower' && w.persona === 'coward' && !w.coverAt) { // curled up already: they stay down and beg
    w.modeT = Math.max(w.modeT, 2.5); say(w, pick(PLEAD_LINES), 1.8); return;
  }
  w.act = null; w.watch = null; w.pending = null; w.freezeT = 0;
  w.mode = 'hurt';
  const leg = kind === 'leg'; // (RAG-02: shot in the leg, down onto that knee for a beat: people/pose.js kneeDropPose)
  w.hurt = { t: 0, dur: leg ? 1.3 + big * 0.5 : 0.36 + big * 0.5 + (kind === 'head' ? 0.1 : 0), v: leg ? 0.15 : 0.6 + force * 0.45, dx, dz, kind, sx, fx: w.x - dx * 3, fz: w.z - dz * 3, byNpc, face: kind === 'head' && hy > 1.3 };
}
// the stagger's over (or they're up from the ground): what this person does about it
function afterHit(w) {
  const H = w.hurt || {}; w.hurt = null;
  const fx = H.fx ?? w.x - Math.sin(w.h), fz = H.fz ?? w.z - Math.cos(w.h);
  const th = ctx.threat(), armed = !!(th && th.armed);
  if (w.gang || w.temper !== 'normal') { say(w, line('fight')); w.enemy = null; goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee'); return; }
  if (!H.byNpc && w.persona === 'tough' && !armed) { say(w, pick(TOUGH_LINES), 2.2); w.enemy = null; goHostile(w, 'melee'); return; }
  if (w.persona === 'coward') { w.mode = 'cower'; w.modeT = 3 + Math.random() * 3; w.fx = fx; w.fz = fz; w.coverAt = null; say(w, pick(PLEAD_LINES), 2); return; }
  if (w.persona === 'holder' || w.persona === 'caller') {
    w.mode = 'backoff'; w.modeT = 1.5 + Math.random() * 1.5; w.fx = fx; w.fz = fz;
    w.backCall = w.persona === 'caller' || Math.random() < 0.3; w.backFace = H.kind === 'head';
    say(w, pick(w.backFace ? FACE_LINES : BACK_LINES), 2.2);
    return;
  }
  startFlee(w, fx, fz);
}
// people round about: a gasp, a flinch, heads turn, the closest step back out of it
let gaspAt = 0;
function gasp(x, z, victim) {
  const now = performance.now(); if (now - gaspAt < 600) return; gaspAt = now;
  let n = 0;
  for (const o of walkers) {
    if (o === victim || o.dead || o.mode === 'net' || o.mode === 'watch' || !CALM.has(o.mode) || o.ch.rag) continue;
    const ddx = o.x - x, ddz = o.z - z; if (Math.abs(ddx) > 14 || Math.abs(ddz) > 14) continue;
    const d = Math.hypot(ddx, ddz); if (d > 14) continue;
    o.ch.flinch = Math.max(o.ch.flinch || 0, 0.6); o.startle = 1.4 + Math.random() * 1.2; o.startX = x; o.startZ = z;
    if (n < 2 && Math.random() < 0.55) { say(o, pick(GASP_LINES), 1.6); n++; }
    if (d < 5 && o.mode !== 'fixed' && Math.random() < 0.5) { startFlee(o, x, z, true); o.modeT = 0.7 + Math.random() * 0.4; o.fleeSp = 2.3; }
  }
}
// a horn blast right by them: heads snap round, a jump, someone yells back (a car horn: main.js)
const HONK_LINES = ['Jeez!', 'Whoa!', 'Hey, relax!', 'I see you!', 'OK, OK!', 'Ugh, really?'];
export function startleNear(x, z, r = 16) {
  let n = 0;
  for (const o of walkers) {
    if (o.dead || o.mode === 'net' || !CALM.has(o.mode) || o.ch.rag || Math.abs(o.x - x) > r || Math.abs(o.z - z) > r) continue;
    const d = Math.hypot(o.x - x, o.z - z); if (d > r) continue;
    o.ch.flinch = Math.max(o.ch.flinch || 0, d < 8 ? 0.8 : 0.4); o.startle = 0.9 + Math.random() * 0.8; o.startX = x; o.startZ = z;
    if (n < 1 && d < 10 && Math.random() < 0.45) { say(o, pick(HONK_LINES), 1.6); n++; }
    if (o.onRoad && o.mode === 'link') o.panic = 1.5; // (crossing: hurry across)
  }
}
// After running off: walk again from the nearest sidewalk.
function calmDown(w) {
  w.pending = null; w.act = null; w.hurt = null; w.dialing = false; // whatever scared them before is old news
  const q = W.nearestEdge(w.x, w.z, 40, SIDEWALK);
  if (!q) { w.mode = 'gone'; w.modeT = 3; return; }
  const s = Math.max(2, Math.min(q.e.len - 2, q.s));
  // which side of the road we're on: compare with the right-hand normal of a->b
  const side = (w.x - q.x) * -Math.cos(q.h) + (w.z - q.z) * Math.sin(q.h) >= 0 ? 1 : -1;
  startWalking(w, q.e, s, side, Math.random() < 0.5 ? 1 : -1);
  const P = walkPose(w);
  w.mode = 'link'; w.link = { Q: { x: P.x, z: P.z }, calm: true };
}

// something to do for a bit while out walking (see updateWalkers)
const CALL_LINES = ['Yeah?', "I'm on my way.", 'No way!', 'Uh-huh...', "Can't talk now.", 'Love you too.', 'Did you see the game?', "I'll be there in five."];
const TALK_LINES = ['How have you been?!', 'Long time!', 'How are the kids?', 'Crazy weather, huh?', 'No way, really?', 'We should get lunch!'];
function startAct(w) {
  const r = Math.random();
  if (r < 0.34) { // a shop window on the building side
    for (const sg of [1, -1]) {
      const fx = -Math.sin(w.h + (Math.PI / 2) * sg), fz = -Math.cos(w.h + (Math.PI / 2) * sg);
      if (W.rayBuildings(w.x, (w.y || 0) + 1.2, w.z, fx, 0, fz, 5.5) < 5.5) return { n: 'window', stop: true, t: 4 + Math.random() * 6, h: Math.atan2(fx, fz), pose: P_BROWSE };
    }
  }
  if (r < 0.48) return { n: 'call', t: 8 + Math.random() * 10, pose: P_PHONE, slow: 0.72, lines: CALL_LINES };
  if (r < 0.76) return { n: 'check', stop: true, t: 2 + Math.random() * 4, h: w.h, pose: P_TEXT };
  if (r < 0.88) return { n: 'tie', stop: true, t: 2.8 + Math.random() * 1.8, h: w.h, pose: P_TIE };
  return { n: 'lost', stop: true, t: 2.5 + Math.random() * 2.5, h: w.h, pose: P_NONE };
}
// someone walking the other way right by them: a wave and a hello, or (now and then) they know each other and stop to talk
function greet(w) {
  for (const o of walkers) {
    if (o === w || o.mode !== 'walk' || o.act || o.grp || o.call || o.buddyOf === w || w.buddyOf === o || o.dead) continue;
    const dx = o.x - w.x, dz = o.z - w.z; if (Math.abs(dx) > 2.8 || Math.abs(dz) > 2.8) continue;
    if (Math.hypot(dx, dz) > 2.8 || Math.cos(angDiff(w.h, o.h)) > -0.5) continue;
    o.greetCd = 10;
    say(w, line('greet'), 1.8);
    if (Math.random() < 0.3 && !o.buddyOf && !o.skate && o.role !== 'jogger' && o.role !== 'cyclist') {
      const t = 6 + Math.random() * 9;
      o.act = { n: 'talk', stop: true, t, h: Math.atan2(w.x - o.x, w.z - o.z), pose: P_CHAT, lines: TALK_LINES };
      return (w.act = { n: 'talk', stop: true, t, h: Math.atan2(dx, dz), pose: P_CHAT, lines: TALK_LINES });
    }
    w.waveT = 1.3; o.waveT = 1.1;
    return null;
  }
  return null;
}

// ---------- far-away people: one instanced figure each, walking (people/farfolk.js) ----------
let farFolk = null;
export function initWalkers(s) { scene = s; farFolk = createFarPeople(s); }

// ---------- per frame ----------
let spawnT = 0, spawnI = 0, netCount = 0;
// how many separate places the foci make (players bunched together share one crowd: no more people than for one)
function clusters(F, R) {
  let n = 0;
  for (let i = 0; i < F.length; i++) { let lone = true; for (let j = 0; j < i; j++) if (Math.hypot(F[i].x - F[j].x, F[i].z - F[j].z) < R * 1.5) { lone = false; break; } if (lone) n++; }
  return Math.min(3, Math.max(1, n));
}
const freeModes = new Set(['flee', 'cower', 'hostile', 'gone', 'surrender', 'reclaim', 'hurt', 'daze', 'backoff', 'grabbed']);
// the poses most walkers are in, made once (they're only read: drawWalker copies them into the animation state)
const P_NONE = {}, P_COWER = { cower: true }, P_HANDSUP = { handsUp: true }, P_BEG = { beg: true }, P_PLAYDEAD = { playDead: true }, P_PHONE = { phone: true },
  P_CHAT = { chat: true }, P_TEXT = { text: true }, P_CANE = { cane: true }, P_SKATE = { skate: true },
  P_PANIC = { panic: true }, P_DAZE = { daze: true }, P_FACE = { holdFace: true }, P_FACE_BACK = { holdFace: true, moveRel: Math.PI },
  P_POINT_BACK = { point: true, moveRel: Math.PI }, P_BROWSE = { browse: true }, P_TIE = { tie: true }, P_WAVE = { wave: true },
  P_DRINK = { drink: true }, P_SMOKE = { smoke: true };
// cam: {x, z, fx, fz} (position + flat look direction)
let followFor = 0; // seconds we've been following the group host's crowd (spawnOn false)
export function updateWalkers(dt, tSec, nowMs, cam) {
  const focus = ctx.focus(), q = ctx.quality(), hour = sky.hour ?? 12;
  const want = (q === 'low' ? 26 : q === 'medium' ? 66 : 88) * hourly(hour); // (rush hour, lunch, the small hours: density.js)
  const R = q === 'low' ? 150 : 190, nearR = q === 'low' ? 45 : 70;
  if (focus) {
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = 0.2;
      // foci: where people are wanted (just us, or for a group host every player in the group, each with their own
      // view so people still appear out of sight). spawnOn: false while we follow the group host's crowd instead.
      const F = ctx.foci ? ctx.foci() : [focus];
      for (const f of F) if (!f.cam) f.cam = f === F[0] ? cam : null;
      const near = (x, z) => { let d = Infinity; for (const f of F) d = Math.min(d, Math.hypot(x - f.x, z - f.z)); return d; };
      const unseen = (x, z) => F.every((f) => hidden(x, z, f.cam));
      const own = walkers.length - netCount, spawning = ctx.spawnOn();
      followFor = spawning ? 0 : followFor + 0.2;
      if (spawning) {
        const f = F[spawnI++ % F.length];
        const cap = Math.max(2, Math.round(want * density(f.x, f.z) * busy(f.x, f.z))) * clusters(F, R); // (how busy it is there: density.js)
        if (own < cap) spawnOne(f, f.cam, R, hour);
        // the evening empties the streets: over the hour's number, someone out of sight goes home
        else if (own > cap * 1.25 + 2) { const w = walkers.find((o) => !o.grp && !o.net && !o.dead && !o.call && !o.jacked && !o.evOwned && (o.mode === 'walk' || o.mode === 'link') && unseen(o.x, o.z)); if (w) removeWalker(w); else { const g = groups.find((o) => !o.net && o.desc && !o.busy && !o.gang && unseen(o.x, o.z)); if (g) removeGroup(g); } }
        manageCrowds(f, hour, 0.2); tickStreet(f, 0.2, unseen);
      }
      // following the group host's crowd: our own calm leftovers go as soon as nobody in the group can see them
      // (the host's people are here already; keeping both would double the crowd)
      for (const g of [...groups]) if (!g.net && ((near(g.x, g.z) > R + 90 || !spawning) && unseen(g.x, g.z))) removeGroup(g);
      for (const w of [...walkers]) {
        if (w.grp || w.mode === 'script' || w.mode === 'net' || w.evOwned) continue;
        const d = near(w.x, w.z);
        if ((d > R + 40 && unseen(w.x, w.z)) || d > R + 160 || (w.mode === 'gone' && w.modeT <= 0) || (w.dead && nowMs - w.dead.t > 90000 && unseen(w.x, w.z))) removeWalker(w);
        else if (!spawning && !w.dead && !w.call && !w.jacked && (w.mode === 'walk' || w.mode === 'link') && (unseen(w.x, w.z) || (followFor > 20 && F.length > 1 && d > 90))) removeWalker(w);
        // (review NET-04: standing together, someone in the group nearly always sees them, so a follower kept sending its
        // own leftovers for the whole session beside the host's crowd; after 20 s of following, calm walkers 90 m+ from
        // every group player go even if seen: a few pixels tall there, far walkers are drawn as simple figures)
      }
    }
  }
  const target = ctx.target(), th = ctx.threat();
  farFolk.begin(tSec); animFrame++;
  let plNow = null;
  for (const w of walkers) {
    let speed = 0, pose = P_NONE;
    if (w.mode === 'net') { netStep(w, dt, cam, nearR, nowMs, tSec); continue; }
    if (w.ch.rag) {
      const p = ragPos(w.ch); w.x = p.x; w.z = p.z; w.y = W.groundHeight(p.x, p.z);
      if (w.dead) { w.dead.x = p.x; w.dead.z = p.z; }
      w.ch.g.visible = true; if (w.dog) w.dog.g.visible = false;
      continue;
    }
    if (w.yanked > 0 && !w.dead) { // someone's moving them (src/carjack.js); let go of if that stops for any reason
      if ((w.yanked -= dt) <= 0) w.letGo?.({ x: 0, y: 0.5, z: 0 });
      else { w.x = w.ch.g.position.x; w.z = w.ch.g.position.z; w.ch.g.visible = true; }
      continue;
    }
    if (w.ch.getUp > 0 && !w.dead && w.mode !== 'script') { // getting up: they stay put until they're on their feet, then do whatever they're going to (they used to run off lying down)
      const left = w.ch.getUp;
      w.y = W.groundHeight(w.x, w.z); drawWalker(w, cam, 0, P_NONE, dt, nearR);
      if (!w.ch.g.visible) w.ch.getUp = Math.max(0, left - dt); // (too far off to be animated)
      continue;
    }
    if (w.dead) {
      w.x = w.dead.x; w.z = w.dead.z; w.h = w.dead.h;
    } else if (w.mode === 'script') {
      speed = w.script.speed; pose = w.script.pose;
    } else if (freeModes.has(w.mode)) {
      w.modeT -= dt;
      if (w.mode === 'flee') {
        const fs = w.fleeSp || 6; // fleeSp: a brisk step out of the way rather than a sprint
        const p = W.pushOutCircle(w.x + Math.sin(w.fh) * fs * dt, w.z + Math.cos(w.fh) * fs * dt, 0.4);
        if (Math.hypot(p.x - w.x, p.z - w.z) < fs * dt * 0.5) w.fh += 1.2;
        if (W.isLand(p.x, p.z)) { w.x = p.x; w.z = p.z; } else w.fh += Math.PI;
        w.h = w.fh; speed = fs + 1;
        pose = w.dialing ? P_PHONE : w.panicArms && fs > 4 ? P_PANIC : P_NONE;
        if (w.modeT <= 0) { if (w.grp) { w.mode = 'gone'; w.modeT = 20; } else calmDown(w); }
      } else if (w.mode === 'hurt') { // staggering back from a blow
        const H = w.hurt, k = Math.min(1, (H.t += dt) / H.dur), v = H.v * 2.2 * (1 - k) * (1 - k);
        const p = W.pushOutCircle(w.x + H.dx * v * dt, w.z + H.dz * v * dt, 0.35);
        if (W.isLand(p.x, p.z)) { w.x = p.x; w.z = p.z; }
        if (H.kind !== 'back') w.h += angDiff(w.h, Math.atan2(-H.dx, -H.dz)) * Math.min(1, dt * 3);
        pose = { reel: { k, kind: H.kind, sx: H.sx }, holdFace: H.face && k > 0.5 };
        if (k >= 1) afterHit(w);
      } else if (w.mode === 'grabbed') { // taken down from behind (people/brawl.js): held, clawing at the arm, until the takedown lands
        pose = { act: { n: 'takenDown', k: Math.min(1, 1 - w.modeT / 0.75), side: 1 } };
        if (w.modeT <= -1.5) { w.mode = 'daze'; w.modeT = 1; } // (the takedown never landed: the player was hit off it)
      } else if (w.mode === 'daze') { // back on their feet, not all there yet
        pose = P_DAZE;
        if (w.modeT <= 0) afterHit(w);
      } else if (w.mode === 'backoff') { // backing away from you, holding their face or pointing and shouting
        const ax = w.x - w.fx, az = w.z - w.fz, d = Math.hypot(ax, az) || 1;
        const p = W.pushOutCircle(w.x + (ax / d) * 1.1 * dt, w.z + (az / d) * 1.1 * dt, 0.35);
        if (W.isLand(p.x, p.z)) { w.x = p.x; w.z = p.z; }
        w.h += angDiff(w.h, Math.atan2(-ax, -az)) * Math.min(1, dt * 5);
        speed = 1.3; pose = w.backFace ? P_FACE_BACK : P_POINT_BACK;
        if (Math.random() < dt * 0.5) say(w, pick(BACK_LINES), 2);
        if (w.modeT <= 0) { if (w.backCall) witnessFlee(w, w.fx, w.fz); else startFlee(w, w.fx, w.fz); }
      } else if (w.mode === 'cower') {
        if (w.coverAt) {
          const dx = w.coverAt.x - w.x, dz = w.coverAt.z - w.z, d = Math.hypot(dx, dz);
          if (d > 0.4) { const p = W.pushOutCircle(w.x + (dx / d) * 5 * dt, w.z + (dz / d) * 5 * dt, 0.35); w.x = p.x; w.z = p.z; w.h = Math.atan2(dx, dz); speed = 6; w.modeT += dt; if (d > 20) w.coverAt = null; }
          else w.coverAt = null;
        }
        if (!w.coverAt) { w.h += angDiff(w.h, Math.atan2(w.fx - w.x, w.fz - w.z) + Math.PI) * Math.min(1, dt * 5); pose = P_COWER; }
        if (w.modeT <= 0) startFlee(w, w.fx, w.fz);
      } else if (w.mode === 'hostile') {
        const tg = w.foeUid ? ctx.targetOf(w.foeUid) : target; // (provoked by another player in the group: goes after them)
        hostileStep(w, dt, tg);
        speed = w.spd || 0;
        pose = w.fpose || { aim: true, weapon: 'gun' };
        const foe = w.enemy || tg;
        if (w.soldier && (w.modeT <= 0 || !foe || foe.dead)) { w.mode = 'script'; w.enemy = null; w.foeUid = null; }
        else if (!w.soldier && (w.modeT <= 0 || !foe || foe.dead || Math.hypot(foe.x - w.x, foe.z - w.z) > 70)) { if (w.gang) { w.mode = 'gone'; w.modeT = 30; calmDown(w); } else startFlee(w, foe ? foe.x : w.x, foe ? foe.z : w.z); }
      } else if (w.mode === 'surrender') {
        if (th) w.h += angDiff(w.h, Math.atan2(th.x - w.x, th.z - w.z)) * Math.min(1, dt * 6);
        if (th && th.aimAt === w) { w.modeT = Math.max(w.modeT, 1.2); w.heldUp = (w.heldUp || 0) + dt; }
        pose = P_HANDSUP;
        // held at gunpoint a while: beg on their knees, throw you their wallet, or drop and play dead
        if (w.heldUp > 2.5) {
          if (!w.giveUp) { const r = Math.random(); w.giveUp = r < 0.45 ? 'beg' : r < 0.8 ? 'cash' : 'dead'; say(w, w.giveUp === 'beg' ? pick(["Please don't shoot!", 'I have kids!', 'Please!']) : w.giveUp === 'cash' ? pick(['Take it! Take it!', "Here, it's all I have!"]) : '...'); if (w.giveUp === 'cash') ctx.dropCash?.(w.x + Math.sin(w.h) * 1.2, w.z + Math.cos(w.h) * 1.2, 15 + Math.floor(Math.random() * 60)); }
          pose = w.giveUp === 'beg' ? P_BEG : w.giveUp === 'dead' ? P_PLAYDEAD : P_HANDSUP;
        }
        if (w.modeT <= 0) { if (Math.random() < 0.3) { w.mode = 'cower'; w.modeT = 3; w.fx = th ? th.x : w.x; w.fz = th ? th.z : w.z; } else startFlee(w, th ? th.x : w.x, th ? th.z : w.z); }
      } else if (w.mode === 'reclaim') {
        // a jacked driver back for their car: to the driver's door while you're still sitting there, then they haul
        // you out and drive off in it; get moving first and they chase you on foot instead
        const c = w.reclaim, v = c.v, d = c.door(), dx = d.x - w.x, dz = d.z - w.z, dist = Math.hypot(dx, dz), vs = Math.hypot(v.vx || 0, v.vz || 0);
        const mine = c.mine(); if (mine) w.seenMine = true;
        if (v.exploded || (!mine && (w.seenMine || !c.coming())) || vs > 3.5 || w.modeT <= 0) {
          w.reclaim = null; say(w, pick(['Get back here!', "You're dead!", 'My car!']), 2.4);
          if (c.mine() || vs > 3.5) { w.enemy = null; goHostile(w, 'melee', false); w.modeT = 12; } else startFlee(w, v.x, v.z);
        } else if (dist < 0.35) {
          if (c.grab(w)) { w.reclaim = null; w.enemy = null; w.mode = 'hostile'; w.hostile = 'melee'; w.modeT = 12; continue; } // (main.js moves them from here: they pull you out and get in; if that fails they fight)
          w.reclaim = null; w.enemy = null; goHostile(w, 'melee', false); w.modeT = 12;
        } else {
          if (follow(w, v, 0, 6, dt, ctx.allVehicles()) < 0) w.modeT -= dt * 4; // (round the car to the door, not through it; no way there: they give up sooner)
          speed = 7;
        }
      } else if (w.mode === 'gone') {
        w.ch.g.visible = false; if (w.dog) w.dog.g.visible = false;
        continue;
      }
    } else {
      // a car coming straight at you: after your own reaction time, dive clear if it's close or fast,
      // otherwise most just step out of the way and some freeze up for a moment
      if (w.mode !== 'fixed' || (w.fixed.pose !== 'sit' && !w.fixed.pose.startsWith?.('bench'))) {
        let car = null;
        for (const v of ctx.vehicles()) {
          const vs = Math.hypot(v.vx || 0, v.vz || 0);
          if (vs < 6) continue;
          const dx = w.x - v.x, dz = w.z - v.z;
          if (Math.abs(dx) > 22 || Math.abs(dz) > 22) continue;
          const along = (dx * v.vx + dz * v.vz) / vs, lat = (dx * v.vz - dz * v.vx) / vs;
          if (along > 0 && along / vs < 1.8 && Math.abs(lat) < 2.3) { car = { v, vs, lat, tt: along / vs }; break; }
        }
        if (!car) w.carT = 0;
        else if ((w.carT = (w.carT || 0) + dt) > reactT(w)) {
          const { v, vs } = car, side = car.lat >= 0 ? 1 : -1, ax = w.x - (v.vz / vs) * side * 5, az = w.z + (v.vx / vs) * side * 5, r = Math.random();
          w.carT = 0; w.freezeT = 0;
          if (car.tt < 0.7 || vs > 17 || r < 0.2) startFlee(w, ax, az, true);
          else if (r < 0.7 && !w.grp) { startFlee(w, ax, az, true); w.modeT = 0.9; w.fleeSp = 2.6; if (r < 0.35) say(w, pick(['Hey!', 'Whoa!', 'Watch it!'])); }
          else { w.freezeT = 0.5 + Math.random() * 0.7; say(w, 'Whoa!'); }
          if (w.mode === 'flee') continue;
        }
      }
      if (w.freezeT > 0) { // frozen in the road, arms up over the head
        w.freezeT -= dt; w.y = W.groundHeight(w.x, w.z);
        drawWalker(w, cam, 0, P_COWER, dt, nearR);
        continue;
      }
      // someone nearby started screaming: run (or hide, or trip over your own feet)
      if (w.pending) {
        w.pending.t -= dt;
        w.h += angDiff(w.h, Math.atan2(w.pending.x - w.x, w.pending.z - w.z)) * Math.min(1, dt * 6);
        if (w.pending.t <= 0) {
          const P = w.pending; w.pending = null; const r = Math.random();
          if (r < 0.22) hideFrom(w, P.x, P.z);
          else if (r < 0.28) { startFlee(w, P.x, P.z); knock(w, { x: Math.sin(w.fh) * 2.5, y: 1, z: Math.cos(w.fh) * 2.5 }, false, undefined, 'flee'); say(w, 'Whoa!'); }
          else startFlee(w, P.x, P.z);
          continue;
        }
      }
      if (w.mode === 'watch') { // rubbernecking: film it, point, call it in
        const W_ = w.watch; W_.t -= dt;
        const dx = W_.sx - w.x, dz = W_.sz - w.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { const p = W.pushOutCircle(w.x + (dx / d) * 2.2 * dt, w.z + (dz / d) * 2.2 * dt, 0.35); w.x = p.x; w.z = p.z; w.h += angDiff(w.h, Math.atan2(dx, dz)) * Math.min(1, dt * 6); speed = 2.6; }
        else { w.h += angDiff(w.h, Math.atan2(W_.x - w.x, W_.z - w.z)) * Math.min(1, dt * 4); pose = W_.pose; }
        if (Math.random() < dt * 0.15) say(w, pick(W_.lines));
        if (W_.t <= 0) { w.watch = null; calmDown(w); }
        w.y = W.groundHeight(w.x, w.z);
        drawWalker(w, cam, speed, pose, dt, nearR);
        continue;
      }
      if (w.mode === 'enter' || w.mode === 'tocar') { // walking into a shop / over to their parked car
        const T_ = w.goal, G_ = T_, dx = G_.x - w.x, dz = G_.z - w.z; let d = Math.hypot(dx, dz);
        if (w.mode === 'tocar' && (!T_.v || T_.v.mode !== 'parked')) { w.goal = null; calmDown(w); continue; }
        if (w.mode === 'tocar') { // round the car (and its neighbours) to the driver's door
          if (d > 0.35) { d = 0; speed = w.speed * 1.45; if (follow(w, T_.v, 0, w.speed, dt, ctx.allVehicles(), 7) < 0) { w.goal = null; calmDown(w); continue; } w.y = W.groundHeight(w.x, w.z); drawWalker(w, cam, speed, pose, dt, nearR); continue; }
          w.h += angDiff(w.h, T_.v.h - Math.PI / 2) * Math.min(1, dt * 7);
        }
        if (d > 0.35) { w.x += (dx / d) * w.speed * dt; w.z += (dz / d) * w.speed * dt; w.h += angDiff(w.h, Math.atan2(dx, dz)) * Math.min(1, dt * 7); speed = w.speed * 1.45; }
        else if (w.mode === 'enter') { w.mode = 'gone'; w.modeT = 0; }
        else { // at the driver's door: open it, get in, drive away (a lane full of traffic: wait a few seconds for a gap)
          T_.wait = (T_.wait || 0) - dt;
          if (T_.wait <= 0) {
            T_.v.doorOpen = 1; T_.v.doorCloseAt = performance.now() + 1500;
            if (ctx.driveOff && ctx.driveOff(T_.v)) { w.mode = 'gone'; w.modeT = 0; }
            else if ((T_.tries = (T_.tries || 0) + 1) < 12) T_.wait = 0.5;
            else { w.goal = null; calmDown(w); }
          }
        }
        w.y = W.groundHeight(w.x, w.z);
        drawWalker(w, cam, speed, pose, dt, nearR);
        continue;
      }
      // now and then: pop into a shop, or walk over to a parked car and drive off
      // (not someone with a dog, a bike or a board, a jogger or the mail carrier: their dog / bike would vanish with them)
      if (w.mode === 'walk' && !w.grp && !w.buddyOf && !w.dog && !w.skate && w.pose !== 'bike' && w.role !== 'jogger' && w.role !== 'cyclist' && w.role !== 'mail' && Math.random() < dt * 0.012) {
        const fx = -Math.sin(w.h + Math.PI / 2 * w.side), fz = -Math.cos(w.h + Math.PI / 2 * w.side);
        const t = W.rayBuildings(w.x, (w.y || 0) + 1, w.z, fx, 0, fz, 7);
        // into a building only where it has a door (tile.js doors: shops, front doors), and through that door
        const door = t < 7 ? doorAt(w.x + fx * t, w.z + fz * t, 3) : null;
        if (door) { w.mode = 'enter'; w.goal = { x: door.x, z: door.z }; }
        else if (t >= 7) {
          const car = ctx.allVehicles().find((v) => v.mode === 'parked' && !v.T.bike && !v.T.boat && !v.T.heli && !v.mods && Math.hypot(v.x - w.x, v.z - w.z) < 18);
          if (car) {
            const d = doorSpot(car, 0);
            w.mode = 'tocar'; w.route = null; w.goal = { v: car, x: d.x, z: d.z };
          }
        }
      }
      // you: walk into people and they push back; get close and they'll say something about you
      const pl = plNow || (plNow = ctx.player()); // (once a frame, not once a walker)
      w.bumpCd = (w.bumpCd || 0) - dt; w.commentCd = (w.commentCd || 0) - dt;
      if (pl && !pl.dead) {
        const dx = pl.x - w.x, dz = pl.z - w.z, d = Math.hypot(dx, dz);
        if (!pl.inVeh && d < 0.8 && pl.speed > 1 && w.bumpCd <= 0) {
          w.bumpCd = 3; w.ch.hitT = 0.8; w.ch.hitX = 0; w.ch.hitZ = -1;
          w.h = Math.atan2(dx, dz);
          if (w.temper === 'brawler' && Math.random() < 0.45) { say(w, pick(['Watch it!', 'You wanna go?!', 'Back off!'])); w.shoveT = 0.5; ctx.shove?.(w); if (Math.random() < 0.3) { w.enemy = null; goHostile(w, 'melee'); } }
          else say(w, pick(['Excuse me!', 'Watch it!', 'Hey!', 'Rude!', 'Ow, my foot!']));
        } else if (d < 5.5 && w.commentCd <= 0 && Math.random() < dt * 0.35) { w.commentCd = 25; w.look = angDiff(w.h, Math.atan2(dx, dz)); say(w, commentOn(pl), 2.6); }
      }
      if (w.shoveT > 0) { w.shoveT -= dt; pose = { shove: 1 - w.shoveT / 0.5 }; }
      // a gun in the street
      let look = 0, hurry = 1;
      if (th && !w.call) {
        const d = Math.hypot(th.x - w.x, th.z - w.z);
        if (th.aimAt === w && w.gang) { say(w, line('fight')); goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee'); continue; }
        if (w.gang && th.armed && d < 8) { // flashing a weapon on their block
          w.warnT = (w.warnT || 0) + dt;
          if (w.warnT > 0.5 && !w.warned) { w.warned = true; say(w, warnLine(gangById(w.gang)), 2.6); }
          if (w.warnT > 4.5) { goHostile(w, w.temper === 'gunman' ? 'gun' : 'melee'); continue; }
        } else if (w.gang) w.warnT = Math.max(0, (w.warnT || 0) - dt);
        if (th.aimAt === w) {
          scare(w.x, w.z, 15, 'gunfire'); // bystanders scatter first
          if (w.temper === 'gunman' && Math.random() < 0.7) goHostile(w, 'gun');
          else if (w.temper === 'brawler' && Math.random() < 0.25) goHostile(w, 'melee');
          else { w.mode = 'surrender'; w.modeT = 2.5 + Math.random() * 2; w.panic = 0; w.heldUp = 0; w.giveUp = null; }
          continue;
        }
        if (th.armed && d < 13) {
          w.wary = (w.wary || 0) + dt;
          look = angDiff(w.h, Math.atan2(th.x - w.x, th.z - w.z)); hurry = 1.5;
          if (w.wary > 2.5 && d < 8 && (w.mode === 'fixed' || Math.random() < 0.01)) { startFlee(w, th.x, th.z); w.wary = 0; continue; }
        } else w.wary = Math.max(0, (w.wary || 0) - dt);
      }
      if (w.startle > 0) { // something just happened nearby (gasp): heads turn, and they stop for a beat
        w.startle -= dt; look = angDiff(w.h, Math.atan2(w.startX - w.x, w.startZ - w.z)); if (w.startle > 0.7) hurry = 0;
      }
      w.look = Math.max(-1.1, Math.min(1.1, look));
      if (w.panic > 0) { w.panic -= dt; hurry = 2.6; }
      if (w.waveT > 0) w.waveT -= dt;
      // street life on the move: now and then they stop at a shop window, take a call, check their phone, tie a lace,
      // look about for an address; people passing each other say hi, and some stop for a chat
      let A = w.mode === 'walk' && !w.call ? w.act : null;
      if (w.mode === 'walk' && !w.call && !A && !w.grp && !w.buddyOf && !w.chatty && !w.skate && w.pose !== 'bike' && w.role !== 'jogger' && w.role !== 'cyclist' && !w.jacked) {
        if ((w.actCd = (w.actCd ?? 6 + Math.random() * 30) - dt) <= 0) { A = w.act = startAct(w); w.actCd = 14 + Math.random() * 40; }
        else if ((w.greetCd = (w.greetCd ?? 3 + Math.random() * 8) - dt) <= 0) { w.greetCd = 3 + Math.random() * 5; A = greet(w); }
      }
      if (A && (A.t -= dt) <= 0) { w.act = null; A = null; }
      if (w.call) pose = P_PHONE;
      else if (A && A.stop) { // standing still for it
        w.h += angDiff(w.h, A.h) * Math.min(1, dt * 4); pose = w.waveT > 0 ? P_WAVE : A.pose;
        if (A.n === 'lost') w.look = Math.sin(tSec * 1.8 + w.lat * 7) * 1.0;
        if (A.lines && Math.random() < dt * 0.15) say(w, pick(A.lines), 2.2);
      } else if (w.mode === 'walk') {
        if (A) hurry *= A.slow || 1;
        if (w.pose === 'bike') hurry *= bikeWay(w, dt);
        w.s += w.speed * hurry * dt * w.dir;
        const k = w.dir > 0 ? w.e.b : w.e.a, end = w.dir > 0 ? w.e.len - nodeTrim(k) : nodeTrim(k);
        if (w.dir > 0 ? w.s >= end : w.s <= end) {
          w.s = end;
          const L = chooseLink(w);
          if (L) { w.mode = 'link'; w.link = L; w.wait = 0; } else w.dir = -w.dir;
        }
        if (w.buddyOf && w.buddyOf.mode === 'walk' && w.buddyOf.e === w.e) { w.s = w.buddyOf.s; w.dir = w.buddyOf.dir; }
        if (w.mode === 'walk') { const p = walkPose(w); w.x = p.x; w.z = p.z; w.h += angDiff(w.h, p.h) * Math.min(1, dt * (w.pose === 'bike' ? 4 : 8)); }
        speed = w.speed * hurry * (w.role === 'jogger' ? 1.3 : 1.45);
        if (w.sip === 'drink') pose = P_DRINK; else if (w.sip === 'smoke') pose = P_SMOKE;
        if (w.chatty) pose = P_CHAT;
        if (w.texting) pose = P_TEXT;
        if (A) { pose = A.pose; if (A.lines && Math.random() < dt * 0.12) say(w, pick(A.lines), 2.2); }
        if (w.waveT > 0) pose = P_WAVE;
        if (w.cane) pose = P_CANE;
        if (w.skate) pose = P_SKATE;
      } else if (w.mode === 'link') {
        const L = w.link, dx = L.Q.x - w.x, dz = L.Q.z - w.z, d = Math.hypot(dx, dz);
        if (L.cross && !L.go) { // wait at the kerb for the walk signal or a gap in traffic
          if (canCross(w, L, tSec)) L.go = true;
          else { // looking up and down the street while they wait
            w.h += angDiff(w.h, Math.atan2(dx, dz)) * Math.min(1, dt * 4); w.wait = (w.wait || 0) + dt; if (w.wait > 45) L.go = true;
            if (!w.texting && !(w.startle > 0)) w.look = Math.sin(tSec * 0.9 + w.lat * 11) * 0.95;
            if (w.texting) pose = P_TEXT;
          }
        }
        if (w.act && !w.act.stop) pose = w.act.pose; // (still on that call while they cross)
        if (!L.cross || L.go) {
          const sp = w.speed * hurry * (L.cross ? 1.3 : 1);
          if (d < sp * dt + 0.05) {
            if (L.calm) w.mode = 'walk'; else startWalking(w, L.e, L.s, L.side, L.dir);
            w.link = null; w.onRoad = false;
          } else { w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt; w.h += angDiff(w.h, Math.atan2(dx, dz)) * Math.min(1, dt * (w.pose === 'bike' ? 4 : 8)); speed = sp * 1.45; w.onRoad = !!L.cross; }
        }
      } else if (w.mode === 'fixed') {
        const f = w.fixed;
        if (w.mow) { // push the mower back and forth across the lawn
          w.mow.t += dt;
          const u = Math.sin(w.mow.t * 0.25) * 5, dir = Math.cos(w.mow.t * 0.25) > 0 ? 1 : -1;
          w.x = w.mow.x + w.mow.ax * u; w.z = w.mow.z + w.mow.az * u; w.h = Math.atan2(w.mow.ax * dir, w.mow.az * dir); speed = 1.2;
        } else { w.x = f.x; w.z = f.z; w.h += angDiff(w.h, f.h + look) * Math.min(1, dt * 3); }
        const bench = f.pose === 'sit' || f.pose === 'benchText' || f.pose === 'benchChat' || f.pose === 'benchDrink';
        pose = { sit: bench, chat: f.pose === 'chat' || f.pose === 'play' || f.pose === 'benchChat', phone: f.pose === 'phone', text: f.pose === 'benchText', handsUp: f.pose === 'cheer' && Math.sin(tSec * 2 + w.x) > 0.6,
          lean: f.pose === 'lean', smoke: f.pose === 'lean' || f.pose === 'smoke', drink: f.pose === 'coffee' || f.pose === 'benchDrink', sweep: f.pose === 'sweep', wash: f.pose === 'wash', stretch: f.pose === 'stretch',
          preach: f.pose === 'preach', sign: f.pose === 'sign', dance: f.pose === 'dance', wave: w.waveT > 0 };
        if (f.pose === 'sweep') { f.t = (f.t || 0) + dt; w.x = f.x + Math.sin(f.h + Math.PI / 2) * Math.sin(f.t * 0.2) * 3; w.z = f.z + Math.cos(f.h + Math.PI / 2) * Math.sin(f.t * 0.2) * 3; speed = 0.6; }
        if (f.lines && Math.random() < dt * 0.12) say(w, pick(f.lines), 2.5);
      }
    }
    w.y = w.floorY ?? W.groundHeight(w.x, w.z); // floorY: bar regulars stand on the bar's floor (venues.js)
    drawWalker(w, cam, speed, pose, dt, nearR);
  }
  farFolk.end();
  updateFleeing(dt);
}

let animFrame = 0, animSeq = 0;
// one person on screen: full body up close, an instanced stand-in farther away
function drawWalker(w, cam, speed, pose, dt, nearR) {
    w.np = pose; w.ns = speed; // (what ambnet.js sends: the pose they're in)
    // far away: a simple instanced figure instead of the full body
    const dcam = cam ? Math.hypot(w.x - cam.x, w.z - cam.z) : 0;
    const far = dcam > nearR && !w.dead;
    w.ch.g.visible = !far;
    if (w.dog) w.dog.g.visible = !far && !w.dead;
    if (w.cy && far) { w.cy.mesh.visible = !!w.offBike && dcam < 120; w.cy.x = w.x; w.cy.z = w.z; w.cy.h = w.h; }
    if (far) {
      if (dcam < 280) farFolk.put(w, speed, pose, dt);
      return;
    }
    const sitting = w.mode === 'fixed' && !w.dead && (w.fixed.pose === 'sit' || w.fixed.pose.startsWith?.('bench'));
    if (w.pose === 'bike' && (w.dead || w.ch.rag || freeModes.has(w.mode))) layBike(w);
    const ride = w.pose === 'bike' ? rideBike(w, dt) : null;
    if (!ride) placeCharacter(w.ch, w.x, w.y + (sitting ? 0.02 : 0), w.z, w.h);
    if (w.limp > 0) w.limp -= dt; if (w.clutch > 0) w.clutch -= dt;
    const anim = { speed, dead: !!w.dead, phone: !!w.call || pose.phone, look: w.mode === 'walk' || w.mode === 'fixed' || w.mode === 'link' ? w.look || 0 : 0, limp: w.limp > 0, clutch: w.clutch > 0, ...pose };
    if (w.pose === 'bike') { anim.sit = true; anim.speed = 0; if (ride) Object.assign(anim, ride); }
    const ph = !w.dead && !!(anim.phone || anim.text || anim.film); // (a phone in the hand when they're on it)
    if (ph !== !!w.phOn) { w.phOn = ph; setProp(w.ch, 'phone', ph); }
    // animation level of detail: past 30 m the pose updates every other frame, behind the camera every fourth
    // (each with the time it skipped); a calm walker that far off looks the same, and it halves the bone work
    w.animDt = (w.animDt || 0) + dt;
    const behind = cam && dcam > 6 && ((w.x - cam.x) * cam.fx + (w.z - cam.z) * cam.fz) < -0.2 * dcam;
    const every = w.dead || (ride && dcam < 45) || freeModes.has(w.mode) || w.mode === 'script' ? 1 : behind ? 4 : dcam > 30 ? 2 : 1;
    if (w.animPh === undefined) w.animPh = animSeq++;
    if ((animFrame + w.animPh) % every === 0) { animateCharacter(w.ch, w.animDt, anim); w.animDt = 0; if (ride) afterRide(w.ch); }
    if (w.dog && !w.dead) {
      const dg = w.dog, side = 0.8;
      const tx = w.x - Math.sin(w.h) * 1.1 + Math.cos(w.h) * side, tz = w.z - Math.cos(w.h) * 1.1 - Math.sin(w.h) * side;
      const dx = tx - dg.g.position.x, dz = tz - dg.g.position.z, dd = Math.hypot(dx, dz);
      if (dd > 6) dg.g.position.set(tx, 0, tz);
      else { dg.g.position.x += dx * Math.min(1, dt * 6); dg.g.position.z += dz * Math.min(1, dt * 6); }
      dg.g.position.y = W.groundHeight(dg.g.position.x, dg.g.position.z);
      if (dd > 0.05) dg.g.rotation.y = Math.atan2(dx, dz);
      dg.t += dt * (2 + speed * 3);
      dg.legs.forEach((l, i) => { l.rotation.x = Math.sin(dg.t + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * Math.min(0.8, speed * 0.2); });
      dg.tail.rotation.y = Math.sin(dg.t * 3) * 0.5;
    }
  }

// ---------- drivers who got out of their cars ----------
function updateFleeing(dt) {
  for (let i = fleeing.length - 1; i >= 0; i--) {
    const f = fleeing[i];
    f.t -= dt;
    if (f.ch.rag) continue;
    let spd = 6;
    if (f.angry && f.t > 0) {
      // an angry driver storms over and squares up (the same fist-fight moves as anyone else)
      const t = ctx.target();
      let pose = { melee: { n: 'jab', k: 0 }, weapon: 'none' };
      if (t && !t.dead) {
        const r = brawl(f, dt, t, (info, n, fx, fz) => ctx.hitPlayer(info.dmg * 0.6, 'an angry driver', { hostile: 'melee', h: f.h, x: f.x, z: f.z }, { n, down: !!info.down, fx, fz }));
        spd = r.spd; pose = r.pose;
        if (Math.hypot(t.x - f.x, t.z - f.z) > 40) f.angry = false;
      }
      placeCharacter(f.ch, f.x, W.groundHeight(f.x, f.z), f.z, f.h);
      animateCharacter(f.ch, dt, { speed: spd, ...pose });
      if (f.t <= 4) { f.angry = false; f.t = 8; }
      continue;
    }
    const p = W.pushOutCircle(f.x + Math.sin(f.h) * 6 * dt, f.z + Math.cos(f.h) * 6 * dt, 0.4);
    if (Math.hypot(p.x - f.x, p.z - f.z) < 6 * dt * 0.4) f.h += 1.3;
    f.x = p.x; f.z = p.z;
    placeCharacter(f.ch, f.x, W.groundHeight(f.x, f.z), f.z, f.h);
    animateCharacter(f.ch, dt, { speed: spd + 1 });
    if (f.t <= 0) { scene.remove(f.ch.g); disposeCharacter(f.ch); fleeing.splice(i, 1); }
  }
}

// A townsperson who decided to fight: square up and trade punches (brawl), or keep distance and shoot from cover.
function hostileStep(w, dt, t) {
  w.spd = 0; w.ducked = false;
  if (w.enemy) { if (w.enemy.dead || !walkers.includes(w.enemy)) w.enemy = null; else t = w.enemy; }
  if (!t || t.dead) { w.fpose = w.hostile === 'gun' ? { weapon: 'gun' } : guard(w); return; }
  if (w.hostile === 'melee') {
    const r = brawl(w, dt, t, (info, n, fx, fz) => {
      const dmg = info.dmg * (w.bat ? 0.55 : 0.7);
      if (t === w.enemy) ctx.hurtNpc?.(t, dmg, fx, fz, info.down ? 6.5 : info.force);
      else ctx.hitPlayer(dmg, 'an angry local', w, { n, down: !!info.down, fx, fz });
    });
    w.spd = r.spd; w.fpose = r.pose;
    return;
  }
  gunStep(w, dt, t);
}

// ---------- fist fights ----------
// NPCs fight with the player's moves and timing (src/combat.js MOVES): a wind-up, the blow lands on the contact frame
// (if you're still in reach and in front of them), then recovery. Their wind-ups are stretched (TELE) so you can see a
// punch coming and step back or sidestep, and a hit during the wind-up staggers them and cancels it. Everyone else in
// the fight keeps a ring round you and circles, and only one of them throws at a time (swingingAt).
const NPC_COMBOS = { fists: [['jab', 'cross'], ['jab', 'cross', 'hook'], ['hook'], ['jab', 'jab', 'cross'], ['cross', 'upper'], ['jab', 'hook']], bat: [['swingR'], ['swingR', 'swingL'], ['smash'], ['swingL']] };
const TELE = 1.9;
const swingingAt = new Map(); // target (a walker, or PLAYER) -> { f, at }: whose turn it is to throw at them
const PLAYER = {}; // (ctx.target() makes a fresh object every frame)
const foeKeys = new Map(), foeKey = (uid) => { let k = foeKeys.get(uid); if (!k) foeKeys.set(uid, (k = {})); return k; }; // the same for other players
const guard = (f) => (f.bat ? { melee: { n: 'swingR', k: 0 }, weapon: 'bat' } : { melee: { n: 'jab', k: 0 }, weapon: 'none' });
function hasTurn(t, f) {
  const h = swingingAt.get(t);
  if (!h || h.f === f) return true;
  const o = h.f;
  if (o.dead || o.ch?.rag || (!o.mv && performance.now() - h.at > 2500) || (o.mode !== undefined && o.mode !== 'hostile') || o.angry === false) { swingingAt.delete(t); return true; }
  return false;
}
// Phase 10 (ANI-04, people/brawl.js): the punch coming at the player (who's throwing it, seconds before it lands), a
// counter that knocks it aside (they reel and lose their turn), and a takedown from behind on someone unaware
export function incomingSwing() {
  const h = swingingAt.get(PLAYER), f = h && h.f, mv = f && f.mv;
  if (!mv || mv.done || f.dead || f.ch?.rag) return null;
  const info = moveInfo(mv.n);
  return { f, left: info.dur * info.hit * TELE - mv.t };
}
export function counterHit(f) {
  f.mv = null; f.chain = null; f.stagger = f.staggerDur = 0.85; f.staggerKind = 'head'; f.staggerSx = Math.random() < 0.5 ? 1 : -1;
  f.cd = Math.max(f.cd || 0, 1.3); endTurn(f);
}
export const unaware = (w) => !!w && !w.dead && w.mode !== 'net' && CALM.has(w.mode) && !w.ch.rag && !w.pending && !(w.ch.getUp > 0);
export function grab(w, h) { // held from behind: facing away from the one holding them
  if (!unaware(w)) return false;
  w.act = null; w.watch = null; w.pending = null; w.mode = 'grabbed'; w.modeT = 0.75; w.h = h;
  return true;
}
function endTurn(f) { for (const [t, h] of swingingAt) if (h.f === f) swingingAt.delete(t); }
// hit while winding up: the swing's cancelled and they stagger; hit later in a combo: the rest of it is dropped
function interrupt(w) {
  if (!w.mv) { if (w.mode === 'hostile' && w.hostile === 'melee') { w.stagger = Math.max(w.stagger || 0, 0.22); w.staggerDur = Math.max(w.staggerDur || 0, w.stagger); } return; }
  if (!w.mv.done) { w.mv = null; w.stagger = w.staggerDur = 0.5 + Math.random() * 0.25; w.cd = Math.max(w.cd || 0, 0.7); endTurn(w); }
  w.chain = null;
}
function stepTo(f, ux, uz, dist) {
  const p = W.pushOutCircle(f.x + ux * dist, f.z + uz * dist, 0.4);
  if (W.isLand(p.x, p.z)) { f.x = p.x; f.z = p.z; }
}
// one frame of a fighter f going after t; hurt(info, move, fx, fz) lands a blow. Returns { spd, pose }.
function brawl(f, dt, t, hurt) {
  const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d;
  const style = f.bat ? 'bat' : 'fists', pose = (m) => ({ melee: m, weapon: f.bat ? 'bat' : 'none' }), idle = style === 'bat' ? 'swingR' : 'jab';
  f.cd = (f.cd || 0) - dt;
  if (f.stagger > 0) { // rocked by a hit: they reel back a step before they can do anything
    f.stagger -= dt; f.h += angDiff(f.h, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
    return { spd: 0, pose: { reel: { k: 1 - Math.max(0, f.stagger) / (f.staggerDur || 0.5), kind: f.staggerKind || 'head', sx: f.staggerSx || 1 }, weapon: f.bat ? 'bat' : 'none' } };
  }
  const mv = f.mv;
  if (mv) {
    const info = moveInfo(mv.n), wind = info.dur * info.hit * TELE, rest = info.dur * (1 - info.hit);
    mv.t += dt;
    const k = mv.t < wind ? (mv.t / wind) * info.hit : Math.min(1, info.hit + ((mv.t - wind) / rest) * (1 - info.hit));
    if (!mv.done) {
      // square up, then commit (they stop tracking you late in the wind-up, so a sidestep makes them miss); step in
      f.h += angDiff(f.h, Math.atan2(dx, dz)) * Math.min(1, dt * (mv.t < wind * 0.55 ? 12 : 1.5));
      if (d > 1.0) stepTo(f, ux, uz, ((info.lunge * 1.3) / wind) * dt);
      if (mv.t >= wind) {
        mv.done = true;
        const fx = Math.sin(f.h), fz = Math.cos(f.h), facing = (dx * fx + dz * fz) / d;
        if (!t.ch && !t.uid && ctx.dodging?.()) ctx.swish?.(f.x, f.z, style === 'bat'); // (the player slipped it: people/brawl.js)
        else if (d <= info.range + 0.15 && facing > 0.6 && !t.inVeh && !t.dead) hurt(info, mv.n, fx, fz);
        else ctx.swish?.(f.x, f.z, style === 'bat');
      }
    }
    if (k >= 1) {
      f.mv = null;
      const next = f.chain && f.chain.shift();
      if (next && d < info.range + 0.7 && !t.dead) f.mv = { n: next, t: 0, done: false };
      else { endTurn(f); f.chain = null; f.cd = 0.8 + Math.random() * 1.3; f.backT = 0.35 + Math.random() * 0.4; f.orbit = Math.random() < 0.5 ? 1 : -1; }
    }
    return { spd: 0, pose: pose({ n: mv.n, k }) };
  }
  // between swings: keep fighting distance, circle, wait for a turn
  f.h += angDiff(f.h, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
  const reach = style === 'bat' ? 1.8 : 1.15;
  const tk = t.ch ? t : t.uid ? foeKey(t.uid) : PLAYER;
  const mine = f.cd <= 0 && !t.inVeh && hasTurn(tk, f);
  let mx = 0, mz = 0, sp = 1.7;
  if (f.backT > 0) { f.backT -= dt; mx = -ux; mz = -uz; sp = 2.2; } // a step back after a combo
  else if (mine && d > reach) { mx = ux; mz = uz; sp = d > 4 ? 5.5 : 3.2; } // close in
  else if (mine) { // throw
    swingingAt.set(tk, { f, at: performance.now() });
    f.chain = pick(NPC_COMBOS[style]).slice();
    f.mv = { n: f.chain.shift(), t: 0, done: false };
    return { spd: 0, pose: pose({ n: f.mv.n, k: 0 }) };
  } else { // hold a ring round them and drift sideways
    if (f.orbit === undefined || f.ring === undefined) { f.orbit = Math.random() < 0.5 ? 1 : -1; f.ring = 2.1 + Math.random() * 0.8; }
    f.orbitT = (f.orbitT || 0) - dt;
    if (f.orbitT <= 0) { f.orbitT = 1 + Math.random() * 2; if (Math.random() < 0.4) f.orbit = -f.orbit; }
    const off = Math.max(-1, Math.min(1, (d - (t.inVeh ? 1.8 : f.ring)) * 1.5));
    mx = ux * off - uz * f.orbit * 0.5; mz = uz * off + ux * f.orbit * 0.5;
    if (d > 6) sp = 5;
  }
  for (const o of walkers) { // keep out of each other's way
    if (o === f || o.dead || Math.abs(o.x - f.x) > 1.2 || Math.abs(o.z - f.z) > 1.2) continue;
    const ox = f.x - o.x, oz = f.z - o.z, ol = Math.hypot(ox, oz);
    if (ol > 0.01 && ol < 1.15) { mx += (ox / ol) * (1.15 - ol) * 2.5; mz += (oz / ol) * (1.15 - ol) * 2.5; }
  }
  const ml = Math.hypot(mx, mz);
  if (ml < 0.08) return { spd: 0, pose: pose({ n: idle, k: 0 }) };
  const v = sp * Math.min(1, ml);
  stepTo(f, mx / ml, mz / ml, v * dt);
  return { spd: v + 0.5, pose: pose({ n: idle, k: 0 }) };
}

// ---------- gunmen: shoot from cover ----------
// Find something solid between them and their target (a parked car, a low wall, a corner), get behind it, then duck
// down and pop up to shoot in turns. No cover near: keep a distance and shoot standing.
function gunStep(w, dt, t) {
  const dx = t.x - w.x, dz = t.z - w.z, d = Math.hypot(dx, dz) || 0.01, wy = w.y || 0;
  w.covT = (w.covT || 0) - dt;
  if (w.covT <= 0) { w.covT = 3.5 + Math.random() * 2; w.cov = d < 45 ? spotFor(w.x, w.z, wy, t.x, t.z, 10) : null; }
  let move = 0, mx = dx / d, mz = dz / d, inCov = false;
  if (w.cov) {
    const cx = w.cov.x - w.x, cz = w.cov.z - w.z, cd = Math.hypot(cx, cz);
    if (cd > 0.3) { move = 5.5; mx = cx / cd; mz = cz / cd; } else inCov = true;
    if (cd > 20) w.cov = null;
  } else move = d > 16 ? 4.5 : d < 7 ? -2 : 0;
  if (w.anchor) { move = 0; w.cov = null; inCov = false; } // (a guard on a tower: stays up there; arsenal.js)
  if (move) { stepTo(w, mx * Math.sign(move), mz * Math.sign(move), Math.abs(move) * dt); w.spd = Math.abs(move) + 1; }
  w.h += angDiff(w.h, move > 0 && !inCov ? Math.atan2(mx, mz) : Math.atan2(dx, dz)) * Math.min(1, dt * 8);
  // in cover: duck, pop up for a few shots, duck again
  if (inCov) { w.popT = (w.popT || 0) - dt; if (w.popT <= 0) { w.up = !w.up; w.popT = w.up ? 1.3 + Math.random() * 0.7 : 1.2 + Math.random() * 1.6; } }
  else w.up = true;
  w.ducked = inCov && !w.up && !w.cov.high;
  w.fpose = inCov && !w.up ? (w.cov.high ? { weapon: 'gun' } : { cover: true, weapon: 'gun' }) : move > 0 && !inCov ? { weapon: 'gun' } : { aim: true, weapon: 'gun' };
  if (w.rifle) w.fpose = { ...w.fpose, wmodel: 'carbine', rifle: true, carry: !w.fpose.aim && !w.fpose.cover };
  w.cd -= dt;
  if (w.cd > 0 || !w.up || (move > 0 && !inCov)) return;
  if (d < (w.rifle ? 70 : 35) && W.lineOfSight(w.x, wy + 1.4, w.z, t.x, (t.y || 0) + 1.2, t.z)) {
    // (soldiers: carbines, short bursts, further and a bit better aimed; arsenal.js)
    w.burst = w.rifle ? ((w.burst || 0) + 1) % 4 : 0;
    w.cd = w.rifle ? (w.burst ? 0.13 : 0.9 + Math.random() * 0.8) : 1.1 + Math.random() * 0.7;
    const hit = Math.random() < (t.inVeh ? (w.rifle ? 0.2 : 0.12) : w.rifle ? Math.max(0.12, 0.34 - d / 400) : 0.25), ty = (t.y || 0) + 1.2;
    ctx.shot(w, hit ? { x: t.x, y: ty, z: t.z } : { x: t.x + (Math.random() - 0.5) * 4, y: ty, z: t.z + (Math.random() - 0.5) * 4 });
    if (Math.random() < 0.5) scare(w.x, w.z, 28);
    if (hit && t === w.enemy) ctx.hurtNpc?.(t, 12 + Math.random() * 8, dx / d, dz / d, 3);
    else if (hit) ctx.hitPlayer(w.rifle ? 6 + Math.random() * 4 : 7 + Math.random() * 4, w.rifle ? 'an Arsenal soldier' : 'an armed local', w);
  }
}

export function spawnFleeing(x, z, h, down = 0, angry = false) {
  const ch = makeCharacter(randomLook());
  scene.add(ch.g);
  ch.g.position.set(x, W.groundHeight(x, z), z); ch.g.rotation.y = h;
  const f = { ch, x, z, h, t: (angry ? 16 : 8) + down, angry };
  if (!angry && down > 0) ragdoll(ch, { x: Math.sin(h) * 4, y: 2.5, z: Math.cos(h) * 4 }, { getUp: down, onUp: (p, hh) => { f.x = p.x; f.z = p.z; f.h = hh; } });
  fleeing.push(f);
}
// A driver dragged out of (or bailing from) their car (carjack.js): a real townsperson who can be shot or chased.
// fall = an impulse {x, y, z} to throw them to the ground first (they get up after o.down seconds); then they react:
//   'flee' run off · 'fight' come at you with fists · 'gun' pull a gun · 'call' stand there phoning the cops (o.onCall(w))
//   'surrender' hands up and back away (held up at gunpoint), then run
const JACK_LINES = { fight: ['My car!', 'Get out of my car!', "You're dead!", 'Oh, hell no!'], gun: ['Big mistake!', "That's my ride!", 'You picked the wrong car!'],
  call: ['Police? My car just got stolen!', 'Hello, 911? Someone took my car!', "I'm calling the cops!"], flee: ['My car!', 'Take it! Take it!', 'Help!', 'Thief!'], surrender: ["Don't shoot!", "OK, OK! It's yours!", 'Easy! Easy!'] };
export function spawnJacked(x, z, h, react, o = {}) {
  const w = newWalker(o.gang ? 'gang:' + o.gang : o.role || 'walk', x, z, h, null);
  if (o.ch) { scene.remove(w.ch.g); disposeCharacter(w.ch); w.ch = o.ch; } // (the same person who was sat in the car)
  if (o.gang) w.gang = o.gang;
  w.temper = react === 'gun' ? 'gunman' : react === 'fight' ? 'brawler' : 'normal';
  w.texting = false; w.jacked = true;
  w.ch.g.position.set(x, w.y, z); w.ch.g.rotation.set(0, h, 0); w.ch.g.updateMatrixWorld(true); // (a ragdoll starts from the body's matrix)
  w.mode = 'flee'; w.modeT = 99; w.fh = h; w.fleeSp = 0.01; // (held still while on the ground)
  const from = () => { const t = ctx.target(); return t ? { x: t.x, z: t.z } : { x: x - Math.sin(h), z: z - Math.cos(h) }; };
  const go = () => {
    if (w.dead) return;
    const f = from();
    w.fleeSp = 0; w.h = Math.atan2(f.x - w.x, f.z - w.z);
    if (react !== 'call') say(w, pick(JACK_LINES[react] || JACK_LINES.flee), 2.4);
    if (react === 'pull' && o.car && (o.car.mine() || o.car.coming())) { w.mode = 'reclaim'; w.modeT = 9; w.reclaim = o.car; say(w, pick(["That's MY car!", 'Get out of my car!', 'Oh, hell no!']), 2.4); }
    else if (react === 'pull' || react === 'fight') { w.enemy = null; goHostile(w, 'melee', false); w.modeT = 14; }
    else if (react === 'gun') { w.enemy = null; goHostile(w, 'gun', false); w.modeT = 16; w.cd = 0.5; }
    else if (react === 'call') { calmDown(w); say(w, pick(JACK_LINES.call), 3.5); o.onCall?.(w); }
    else if (react === 'surrender') { w.mode = 'surrender'; w.modeT = 1.6 + Math.random(); w.heldUp = 0; w.giveUp = null; }
    else startFlee(w, f.x, f.z);
  };
  // held: someone else moves the body (being pulled out of the car, climbing out of it: src/carjack.js) until letGo
  if (o.hold) {
    w.yanked = o.hold;
    w.letGo = (vel, down) => {
      w.yanked = 0; w.letGo = null; if (w.dead || w.ch.rag) return;
      w.x = w.ch.g.position.x; w.z = w.ch.g.position.z; w.h = w.ch.g.rotation.y;
      if (!vel) { go(); return; }
      ragdoll(w.ch, vel, { getUp: down || 1.4, stagger: 0, onUp: (p, hh) => { w.x = p.x; w.z = p.z; w.h = hh; go(); } }) || go();
    };
    return w;
  }
  if (o.fall) ragdoll(w.ch, o.fall, { getUp: o.down || 1.4, onUp: (p, hh) => { w.x = p.x; w.z = p.z; w.h = hh; go(); } }) || go();
  else go();
  return w;
}
// a food cart near (x, z), for buying a snack
export function cartNear(x, z, r) { for (const g of groups) if (g.cart && Math.hypot(g.cart.x - x, g.cart.z - z) < r) return g.cart; return null; }
// Paramedics got here in time: back on their feet (and very keen to leave).
export function revive(w) {
  if (!walkers.includes(w) || w.mode === 'net') return false;
  w.dead = null; w.hp = 40;
  if (w.ch.rag) standUp(w.ch); else { w.ch.getUp = w.ch.getUpDur = 1.25; w.ch.getUpFace = false; } // get up off the ground
  if (w.grp) { w.mode = 'gone'; w.modeT = 25; } else calmDown(w);
  return true;
}

// ---------- speech bubbles ----------
const bubbleCache = new Map();
function bubbleTex(text) {
  if (bubbleCache.has(text)) return bubbleCache.get(text);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.94)'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(6, 6, 244, 62, 18); g.moveTo(110, 66); g.lineTo(128, 90); g.lineTo(146, 66); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 38, 230);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; bubbleCache.set(text, t);
  return t;
}
// Show a short line over someone's head for a few seconds (only near the player).
export function say(w, text, secs = 2.2) {
  if (!w || !w.ch || w.dead) return;
  const now = performance.now();
  if (w.saidAt && now - w.saidAt < 1500) return;
  w.saidAt = now;
  if (w.bubble) w.ch.g.remove(w.bubble);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(text), depthTest: true, transparent: true }));
  s.scale.set(1.9, 0.7, 1); s.position.y = 2.45; w.ch.g.add(s); w.bubble = s;
  setTimeout(() => { if (w.bubble === s) { w.ch.g.remove(s); w.bubble = null; } }, secs * 1000);
}
const LINES = { scream: ['AAAH!', 'Help!', 'Run!', 'Oh no!', 'Somebody help!'], hurt: ['Oof!', 'Ow!', 'Ugh!', 'Hey!'], greet: ['Hi!', 'Hey there!', 'Morning!', "How's it going?", 'Go Hawks!'], insulted: ['Excuse me?!', 'Get lost!', "What's your problem?", 'Rude.', 'Watch it, pal!'], fight: ['You want some?!', "Let's go!", 'Big mistake!'] };
export const line = (k) => pick(LINES[k]);
// what people say when you walk by (your clothes, your car, your rap sheet)
function commentOn(p) {
  if (p.stars >= 2) return pick(["Hey, aren't you the one from the news?!", "That's them! From the TV!", "I'm calling the cops!", 'Oh no. Not you again.']);
  if (p.mask === 'tim') return pick(["Mayor Tim?! Wait...", 'Nice mask. Vote Tim!', "Are you... the mayor?"]);
  if (p.mask) return pick(['Nice mask, creep.', 'Why are you wearing a mask?!', 'Uh... hi?']);
  if (p.armed) return pick(['Put that away!', 'Is that thing real?!', 'Whoa, easy with that!']);
  if (p.inVeh && p.vehSpeed > 14) return pick(['Slow down!', 'Learn to drive!', 'Maniac!', "There's kids around here!"]);
  if (p.inVeh && p.fancy) return pick(['Nice ride!', 'Sweet car!', 'Whoa, look at that car.']);
  if (p.top === 'suit') return pick(['Nice suit.', 'Big meeting today?', 'Fancy!']);
  if (p.top === 'hivis') return pick(['Fix the potholes!', 'When will the road be done?']);
  if (p.top === 'tank') return pick(['Gun show in town?', 'Nice arms.', 'Bit cold for that, no?']);
  return pick(['Hey.', 'Nice day, huh?', 'Love the shoes.', 'Go Hawks!', 'How ya doing?', 'Morning!', 'You lost?', 'Mm-hm.']);
}

// ---------- scripted people (street events drive them directly) ----------
export function addScripted(role, x, z, h, look) {
  const w = newWalker(role, x, z, h, null);
  if (look) { scene.remove(w.ch.g); disposeCharacter(w.ch); w.ch = makeCharacter(look); scene.add(w.ch.g); }
  w.mode = 'script'; w.script = { speed: 0, pose: {} }; w.scripted = true;
  return w;
}
// Arsenal soldiers (arsenal.js): a scripted walker that opens fire with a carbine, then back to its post (script)
export function soldierFight(w, foe) {
  if (w.dead || w.mode === 'hostile') return;
  w.soldier = true; w.rifle = true; w.gang = w.gang || 'army'; w.temper = 'gunman'; w.enemy = foe || null;
  goHostile(w, 'gun', false); w.modeT = 1e9;
}
export function dropScripted(w) { if (walkers.includes(w)) removeWalker(w); }
export function freeScripted(w, fromX, fromZ) { if (w.mode === 'script') startFlee(w, fromX, fromZ); }

// ---------- other players' people (ambnet.js) ----------
export const groupsList = () => groups;
// someone another player simulates: the same person from their seed, moved by their updates (w.net)
export function addMirror(role, seed, x, z, h, extra) {
  const w = newWalker(role, x, z, h, null, seed);
  if (role.startsWith('gang:')) { w.gang = role.slice(5); const g = gangById(w.gang); if (g) w.farCol = parseInt(g.color.slice(1), 16); }
  if (extra.includes('s')) { withSeed(seed + 1, () => addBoard(w.ch)); w.skate = true; }
  streetExtras(w);
  w.mode = 'net'; w.net = null; netCount++;
  return w;
}
// a street scene another player spawned: rebuilt here from its seed (props and people); its people follow theirs
export function mirrorScene(d) {
  const e = G.edges[d.eid];
  if (!e || !(d.s >= 0)) return null;
  lastGroup = null;
  const n = withSeed(d.seed, () => spawnScene(d.role, e, d.s, d.side, sidePose(e, d.s, d.side), d.seed));
  if (!n || !lastGroup) return null;
  const g = lastGroup; g.net = true;
  for (const m of g.members) { m.mode = 'net'; m.net = null; netCount++; }
  return g;
}
// a person in another player's co-op job (jobnet.js): built from the look they sent, moved by their updates like a mirror
export function addPuppet(role, look, x, z, h) {
  const w = newWalker(role, x, z, h, null);
  if (Array.isArray(look) && look.length) { scene.remove(w.ch.g); disposeCharacter(w.ch); w.ch = makeCharacter(look); scene.add(w.ch.g); }
  w.mode = 'net'; w.net = null; w.scripted = true; netCount++;
  return w;
}
export function dropMirror(w) { if (walkers.includes(w)) { if (w.mode === 'net') netCount--; removeWalker(w); } }
export function dropMirrorGroup(g) { for (const m of g.members) if (walkers.includes(m) && m.mode === 'net') netCount--; removeGroup(g); }
// the player who ran this street scene left while it's in view: it's ours now, people and props as they stand (the
// usual far / unseen rule takes it away later)
export function adoptMirrorGroup(g) {
  g.net = false;
  for (const w of g.members) {
    if (!walkers.includes(w) || w.mode !== 'net') continue;
    netCount--; w.owner = null; w.nid = null; w.net = null;
    if (w.dead || w.ch.rag || !w.fixed) { w.mode = 'gone'; w.modeT = 30; } else w.mode = 'fixed';
  }
}
// the player who ran them left: they're ours now (walk on from the nearest sidewalk)
export function adoptMirror(w) {
  if (w.mode !== 'net') return;
  netCount--; w.owner = null; w.nid = null; w.net = null;
  if (w.grp) { w.grp.net = false; }
  if (w.dead || w.ch.rag) { w.mode = 'gone'; w.modeT = 30; return; }
  calmDown(w);
}
const poseCache = new Map();
function poseOf(bits, flags, tSec) {
  if (flags & FL.swing) return { melee: { n: 'jab', k: (tSec * 1.4) % 1 }, weapon: flags & FL.bat ? 'bat' : 'none' };
  const key = bits * 64 + (flags & (FL.gun | FL.bat));
  let p = poseCache.get(key);
  if (!p) {
    p = {};
    for (let i = 0; i < POSE_KEYS.length; i++) if (bits & (1 << i)) p[POSE_KEYS[i]] = true;
    if (flags & FL.gun) p.weapon = 'gun'; else if (flags & FL.bat) p.weapon = 'bat';
    poseCache.set(key, p);
  }
  return p;
}
// one frame of someone else's person: where they'll be by now (their last update carried on at its velocity), falls
// and deaths as ragdolls here, getting back up when they do
function netStep(w, dt, cam, nearR, nowMs, tSec) {
  const N = w.net, now = performance.now();
  if (!N) { // a scene member whose own update hasn't come in yet: as the scene placed them
    const f = w.fixed;
    if (f) { w.y = W.groundHeight(w.x, w.z); drawWalker(w, cam, 0, { sit: f.pose === 'sit' || f.pose.startsWith?.('bench'), text: f.pose === 'benchText', chat: f.pose === 'chat' || f.pose === 'play' || f.pose === 'benchChat', phone: f.pose === 'phone', lean: f.pose === 'lean', smoke: f.pose === 'lean' || f.pose === 'smoke' }, dt, nearR); }
    else w.ch.g.visible = false;
    return;
  }
  const dead = !!(N.flags & FL.dead), down = !!(N.flags & FL.down);
  if (N.flags & FL.gone && !dead) { w.ch.g.visible = false; if (w.dog) w.dog.g.visible = false; return; }
  if ((dead || down) && !w.ch.rag) { ragdoll(w.ch, { x: N.vx * 0.8, y: 1.6, z: N.vz * 0.8 }, dead ? { dead: true } : { getUp: 1e9 }); w.ragAt = now; }
  if (dead && !w.dead) { w.dead = { x: w.x, z: w.z, h: w.h, t: nowMs }; if (w.ch.rag) w.ch.rag.dead = true; }
  // up again (or never went down: our own guess from a hit we landed was wrong), once their word is newer than our fall
  if (!dead && !down && w.ch.rag && N.at > (w.ragAt || 0) + 400) { standUp(w.ch); if (w.dead) { w.dead = null; w.hp = 40; w.predDead = false; } }
  if (w.ch.rag) {
    const p = ragPos(w.ch); w.x = p.x; w.z = p.z; w.y = W.groundHeight(p.x, p.z);
    if (w.dead) { w.dead.x = p.x; w.dead.z = p.z; }
    w.ch.g.visible = true; if (w.dog) w.dog.g.visible = false;
    return;
  }
  if (dead) { w.x = w.dead.x; w.z = w.dead.z; }
  else {
    const age = (now - N.at) / 1000, P = pedPredict(N, age);
    if (age < 1.5) { w.x += N.vx * dt; w.z += N.vz * dt; }
    const ex = P.x - w.x, ez = P.z - w.z;
    if (ex * ex + ez * ez > 64) { w.x = P.x; w.z = P.z; } else { const k = Math.min(1, dt * 4); w.x += ex * k; w.z += ez * k; }
    w.h += angDiff(w.h, N.h) * Math.min(1, dt * 8);
  }
  if (N.shots !== (w.shotsSeen ?? N.shots)) ctx.netShot?.(w);
  w.shotsSeen = N.shots;
  const sp = Math.hypot(N.vx, N.vz);
  const speed = sp < 0.2 ? 0 : sp < 2.6 ? sp * 1.45 : sp + 1;
  w.y = W.groundHeight(w.x, w.z);
  drawWalker(w, cam, speed, poseOf(N.pose, N.flags, tSec), dt, nearR);
}
