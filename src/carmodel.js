// Vehicles built from the Blender models (assets/src/cars.py -> assets/models/cars.glb).
// Each type is a node "car_<key>" whose children are named "<key>__<part>": body, cabin, doors,
// hood, trunk, bumpers, details, interior, cargo, rotor... plus empties for wheels (w_FL...; trucks
// add w_RL2... for duals and tandems), seats (seat_D...) and lamps (lamp_head_L...). Paint, glass and
// lamps get game materials; everything else keeps the shared materials from the file.
// Every part holds a high and a low detail mesh (<part>_hi / <part>_lo); a per-car switch shows one
// or the other by camera distance (see LodSwitch). Models without _lo meshes just stay as they are.
import * as THREE from 'three';
import { gltf, loadLate, loadLazy, dropLazy } from './assets.js';
import { NEXT } from './carfiles.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHADOW_ONLY_LAYER } from './shadowcache.js';
import { sky } from './daynight.js';
import { setQuiet, subVersion } from './matrices.js';

export const KEYS = ['sedan', 'sports', 'truck', 'van', 'bike', 'scooter', 'police', 'bus', 'boat', 'heli', 'hatch', 'suv', 'pickup', 'minivan',
  'muscle', 'convertible', 'limo', 'monster', 'taxi', 'garbage', 'tow', 'ambulance', 'fire'];
const SECOND = { police: 0xdcdcd8, truck: 0xdcdcd8, ambulance: 0xdededc, garbage: 0x2e7d32, bus: 0xdcdcd8, boat: 0xdededc, heli: 0xdededc, fire: 0xd8d8d8 };
// The types added in the 2026-12-08 overhaul (TYPES 28 on) come from assets/src/cars2.py, with the same parts contract
// (and cars.glb's shared wheels). Which file a type ships in: carfiles.js.
KEYS.length = 28;
KEYS.push('compact', 'coupe', 'wagon', 'luxury', 'supercar', 'classic', 'landyacht', 'offroad', 'lifted', 'dually', 'policesuv', 'interceptor',
  'sheriff', 'hearse', 'schoolbus', 'stepvan', 'icecream', 'rv', 'semi', 'tractor', 'combine', 'atv', 'dirtbike', 'golfcart', 'jetski', 'pontoon');
Object.assign(SECOND, { policesuv: 0xdcdcd8, interceptor: 0xdcdcd8, sheriff: 0xdcdcd8, rv: 0xdedbd2, schoolbus: 0xe4e2da, golfcart: 0xdcdcd8, pontoon: 0xdcdcd8, jetski: 0xdcdcd8, icecream: 0xe0dbd0, compact: 0xdcdcd8, classic: 0xdad6ca, tractor: 0xdcdcd8, combine: 0xdcdcd8 });
// liveries that don't take the car's colour: black-and-white police, the county's green, school bus yellow, the parcel van's brown
const FIXED = { police: 0x15171b, policesuv: 0x15171b, interceptor: 0x15171b, sheriff: 0x284a2c, schoolbus: 0xf0b21a, stepvan: 0x5a3b22 };
// The 0.8.00 "cars and people" types (TYPES 54 on) come from assets/src/cars3.py, same parts contract.
KEYS.length = 54;
KEYS.push('hothatch', 'sedan90', 'beater', 'compsedan', 'evsedan', 'crossover', 'suv90', 'fullsuv', 'stretchsuv', 'oldpickup', 'cargovan', 'workvan',
  'muscle70', 'pony', 'gt', 'vroadster', 'rally', 'drift', 'lowrider', 'donk', 'keitruck', 'farmtruck', 'stake', 'dump', 'mixer', 'bucket', 'rollback',
  'shuttle', 'partybus', 'gokart', 'cruiser', 'sportbike');
// second colours: a primer door and roof on the rust bucket, the cream vinyl top, the '70s stripes, white work bodies
Object.assign(SECOND, { beater: 0x8b8d88, lowrider: 0xdad6ca, muscle70: 0x111214, dump: 0x3a3d40, mixer: 0xdcdcd8, bucket: 0xdcdcd8, rollback: 0x2b2e33,
  shuttle: 0xdcdcd8, partybus: 0xdcdcd8, gokart: 0xdcdcd8, sportbike: 0x15171b, stake: 0x2b2e33, cargovan: 0xdcdcd8, workvan: 0xdcdcd8 });
FIXED.shuttle = 0xdcdcd8; // airport shuttles are white
// Big Muddy Defense Surplus's trucks and transport helicopter (TYPES 86 on) come from assets/src/cars4.py.
// Matte paint (the surplus site's finishes recolour it), dark steel wheels.
KEYS.length = 86;
KEYS.push('mudcat', 'packmule', 'riverhawk');
const MIL_KEYS = new Set(['mudcat', 'packmule', 'riverhawk']);
const POLICE_KEYS = new Set(['police', 'policesuv', 'interceptor', 'sheriff']);
const BIKE_KEYS = new Set(['bike', 'scooter', 'dirtbike', 'cruiser', 'sportbike']);
const BIG_WHEELS = new Set(['truck', 'bus', 'garbage', 'tow', 'ambulance', 'fire', 'schoolbus', 'stepvan', 'icecream', 'rv', 'semi',
  'stake', 'dump', 'mixer', 'bucket', 'rollback', 'shuttle', 'partybus', 'packmule']);
const CHROME_RIMS = new Set(['lowrider', 'donk', 'vroadster']); // wire wheels and big chrome rims
const KART_KEYS = new Set(['gokart']); // tiny wide wheels (makeWheel)
const FARM_KEYS = new Set(['tractor', 'combine']); // yellow rims
// which of cars.glb's wheels a type rolls on ('wheel' unless named here): cast bike, wire-spoked bike, truck steel, farm lugs
const WHEEL_OF = { bike: 'bike', scooter: 'bike', sportbike: 'bike', dirtbike: 'wire', cruiser: 'wire', tractor: 'farm', combine: 'farm' };
for (const k of BIG_WHEELS) WHEEL_OF[k] = 'truck';
for (const [w, l] of Object.entries({
  multi: 'luxury wagon limo hearse evsedan coupe crossover compsedan', five: 'muscle classic landyacht muscle70 pony vroadster lowrider oldpickup farmtruck', blade: 'sports convertible gt drift hothatch rally',
  turbine: 'supercar', six: 'suv pickup monster offroad lifted dually fullsuv stretchsuv suv90 atv mudcat', steel: 'police policesuv interceptor sheriff taxi van workvan cargovan beater sedan90 keitruck',
})) for (const k of l.split(' ')) WHEEL_OF[k] = w;
let T = null;
function templates() {
  if (T) return T;
  const g = gltf('cars'); if (!g) return null;
  T = { types: new Map(), wheel: null, wheels: {} };
  for (const c of g.scene.children) {
    if (c.name.startsWith('car_')) T.types.set(c.name.slice(4), c);
    else if (c.name === 'wheel') T.wheel = c;
    else if (c.name.startsWith('wheel_')) T.wheels[c.name.slice(6)] = c;
  }
  if (T.wheel) wheelBacks(T.wheel);
  for (const k in T.wheels) if (!['bike', 'wire', 'farm'].includes(k)) wheelBacks(T.wheels[k]);
  unfoldTwins(g.scene);
  return T;
}

// ---------- types that come later (carfiles.js) ----------
// Only the START types are in before play. typeIn(ti) says whether a type's model is here; typeReady(ti) also asks for it
// when it isn't, so whoever places cars on the street (traffic, kerbs, farmyards) just skips that car for now. A car that
// has to exist at once (another player's, yours, a mission's) wears the nearest START model until its own is in, a second
// or so later (vehicles.js dressLate).
const standin = { bus: 'truck', garbage: 'truck', tow: 'pickup', ambulance: 'van', fire: 'truck', schoolbus: 'truck', stepvan: 'van', icecream: 'van', rv: 'truck', semi: 'truck', stake: 'truck', dump: 'truck', mixer: 'truck', bucket: 'truck',
  rollback: 'truck', shuttle: 'van', partybus: 'truck', packmule: 'truck', mudcat: 'suv', offroad: 'suv', policesuv: 'police', interceptor: 'police', sheriff: 'police', fullsuv: 'suv', stretchsuv: 'suv', suv90: 'suv', lifted: 'pickup', dually: 'pickup',
  monster: 'pickup', oldpickup: 'pickup', keitruck: 'pickup', farmtruck: 'pickup', cargovan: 'van', workvan: 'van', dirtbike: 'bike', cruiser: 'bike', sportbike: 'bike', hothatch: 'hatch', supercar: 'sports', gt: 'sports', drift: 'sports', rally: 'hatch',
  convertible: 'sports', vroadster: 'sports', heli: null, riverhawk: null, boat: null, jetski: null, pontoon: null, tractor: null, combine: null, atv: null, golfcart: null, gokart: null };
export function standinFor(ti) { const k = KEYS[ti], s = k && (standin[k] === undefined ? 'sedan' : standin[k]); return s ? KEYS.indexOf(s) : -1; }
// the jet and tank, and the prop planes, come in files of their own (military.js, planes.js); the e-bike's is ebikemodel.js's
const OTHER = { 23: ['planes', 'planes.glb'], 24: ['planes', 'planes.glb'], 26: ['military', 'military.glb'], 27: ['military', 'military.glb'] };
export const typeIn = (ti) => (OTHER[ti] ? !!gltf(OTHER[ti][0]) : !KEYS[ti] || !gltf('cars') || templates().types.has(KEYS[ti]));
const coming = new Map(), arrived = new Set();
export const onTypeIn = (fn) => arrived.add(fn); // fn(ti) each time a type's model has come in
export function needType(ti) { // resolves true once it's in, false if the file wouldn't load (asked again, it tries again)
  if (typeIn(ti)) return Promise.resolve(true);
  const f = OTHER[ti] || [null, `cars/${KEYS[ti]}.glb`], id = f[1];
  if (!coming.has(id)) coming.set(id, (async () => {
    if (!f[0] && !templates()) return false; // (no cars at all: the plain shapes stay)
    const g = await (f[0] ? loadLate(...f) : loadLazy(id));
    if (!g) { setTimeout(() => coming.delete(id), 8000); return false; }
    if (!f[0]) { unfoldTwins(g.scene); for (const c of g.scene.children) if (c.name.startsWith('car_')) templates().types.set(c.name.slice(4), c); warmCarType(ti); dropLazy(id); }
    for (const [k, o] of f[0] ? Object.entries(OTHER) : [[ti, f]]) if (o[1] === id) for (const fn of arrived) fn(+k);
    return true;
  })());
  return coming.get(id);
}
export const typeReady = (ti) => typeIn(ti) || (needType(ti), false);
let resting = false;
export async function loadRest() { // the rest of the road, one file after another, once you're in the world
  if (resting) return; resting = true;
  for (const k of NEXT) { await needType(KEYS.indexOf(k)); await new Promise((r) => setTimeout(r, 60)); }
}

// Most of a car is the same on both sides, so the files hold only the left half of that (meshes named <part>_hm, and _lm for
// the low-detail model): about 40% less to download. Here each part's _hi / _lo mesh gets those triangles and their mirror
// image (a left door's half makes the right door), one mesh per material as before, and the halves go.
const TWIN = { doorL: 'doorR', doorR: 'doorL', doorL2: 'doorR2', doorR2: 'doorL2' };
function unfoldTwins(scene) {
  const made = new Map(); // (a model made from another's meshes shares the result)
  for (const car of scene.children) {
    if (!car.name.startsWith('car_')) continue;
    const at = {};
    for (const p of car.children) at[p.name.split('__')[1]] = p;
    const node = (p, sfx) => p?.children.find((c) => c.name.replace(/_\d+$/, '').endsWith(sfx));
    const list = (n) => { const a = []; n?.traverse((m) => { if (m.isMesh) a.push(m); }); return a; };
    const todo = [];
    for (const part in at) for (const [full, half] of [['_hi', '_hm'], ['_lo', '_lm']]) {
      const own = list(node(at[part], half)), other = TWIN[part] ? list(node(at[TWIN[part]], half)) : own;
      if (own.length || other.length) todo.push({ part, full, base: node(at[part], full), own, other });
    }
    for (const { part, full, base, own, other } of todo) {
      const byMat = new Map();
      for (const [a, k] of [[list(base), 0], [own, 0], [other, 1]]) for (const m of a) { let L = byMat.get(m.material); if (!L) byMat.set(m.material, (L = [])); L.push([m.geometry, k]); }
      const holder = new THREE.Group(); holder.name = `${car.name.slice(4)}__${part}${full}`;
      for (const [mat, L] of byMat) {
        const id = L.map(([g, k]) => g.id + (k ? 'm' : '')).join();
        let g = made.get(id); if (!g) made.set(id, (g = joinTwins(L)));
        const m = new THREE.Mesh(g, mat); m.name = holder.name + '_' + (holder.children.length + 1); holder.add(m);
      }
      if (base) at[part].remove(base);
      at[part].add(holder);
    }
    for (const part in at) for (const h of ['_hm', '_lm']) { const n = node(at[part], h); if (n) at[part].remove(n); }
  }
}
// geometries -> one ([geometry, mirrored?]); texture places are kept only where one of them has them
function joinTwins(L) {
  let nv = 0, ni = 0; const uv = L.some(([g]) => g.attributes.uv);
  for (const [g] of L) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = uv && new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const [g, mir] of L) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, s = mir ? -1 : 1;
    for (let k = 0; k < p.count; k++) {
      const o = (v + k) * 3;
      P[o] = s * p.getX(k); P[o + 1] = p.getY(k); P[o + 2] = p.getZ(k); N[o] = s * n.getX(k); N[o + 1] = n.getY(k); N[o + 2] = n.getZ(k);
      if (U && t) { U[(v + k) * 2] = t.getX(k); U[(v + k) * 2 + 1] = t.getY(k); }
    }
    const c = g.index ? g.index.count : p.count, at = (k) => v + (g.index ? g.index.getX(k) : k);
    for (let k = 0; k < c; k += 3) { I[i++] = at(k); I[i++] = at(mir ? k + 2 : k + 1); I[i++] = at(mir ? k + 1 : k + 2); }
    v += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (U) out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere();
  return out;
}

// ---------- materials ----------
// Every car material is the game's own (the file's materials are swapped by name): car paint with a clear coat,
// metallic flake and pearl, glass that turns into a mirror at grazing angles, chrome, rims, tyres, lamps. They all
// reflect a small "street" environment of their own (sky, a ring of buildings, the road: see updateCarEnv), so paint
// picks up a city skyline the way GTA cars do instead of the plain sky. Paint also gets dirt (low down), rain (wet,
// glossy, darker) and, once a car is hurt, scrapes and soot where it was hit (a per-car copy: scuffPaint).
// Quality: Low has no clear coat / sheen / iridescence (a cheaper shader) and refreshes the reflections rarely.
let carQ = 'medium', dentCap = 16;
const carEnv = { tex: null, rt: null, pmrem: null, scene: null, every: 8, t: 0, sig: [], blocks: null, ground: null };
const CAR_MATS = new Set(); // every material that reflects the car environment
const PAINTS = new Set(); // paints (their clear coat follows the quality)
export const carWet = { value: 0 }; // 0 dry .. 1 soaked (main.js sets it from the weather)
const envd = (m) => { m.envMap = carEnv.tex; CAR_MATS.add(m); return m; };
// a little value noise in car space, shared by the paint shaders
const NOISE = `
  float cH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float cN3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cH3(i), cH3(i + vec3(1, 0, 0)), f.x), mix(cH3(i + vec3(0, 1, 0)), cH3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(cH3(i + vec3(0, 0, 1)), cH3(i + vec3(1, 0, 1)), f.x), mix(cH3(i + vec3(0, 1, 1)), cH3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// aCar: each vertex's place in the car's own space (x left, y up from the road, z forward), added to every car mesh by
// carSpace() so a part's pivot doesn't matter (the hood is as high as it really is). uScuff: damage per side (f, b, l, r).
function paintShader(m, flake, scuff) {
  m.userData.flake = flake;
  m.userData.u = { uDirt: { value: m.userData.dirt || 0 }, uScuff: { value: new THREE.Vector4() }, uSize: { value: new THREE.Vector2(4.6, 1.8) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u, { uWet: carWet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCar; varying vec3 vCar;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = aCar;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCar; uniform float uDirt, uWet; uniform vec4 uScuff; uniform vec2 uSize;${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        float h = vCar.y, nz = cN3(vCar * vec3(3.0, 5.0, 3.0));
        // road grime: thick along the sills and behind the wheels, fading by the waist line
        float dk = uDirt * (1.0 - smoothstep(0.15 + nz * 0.25, 0.85 + nz * 0.2, h)) * (0.6 + 0.4 * cN3(vCar * 11.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.26, 0.2), dk);
        roughnessFactor = mix(roughnessFactor, 0.92, dk);
        ${flake ? `// metallic flake: tiny facets that catch the light one by one
        float fl = cH3(floor(vCar * 700.0));
        roughnessFactor = clamp(roughnessFactor * (0.55 + fl * 0.9), 0.14, 1.0);
        diffuseColor.rgb *= 0.9 + fl * 0.2;` : ''}
        ${scuff ? `// scrapes and soot where it was hit: long scratches through to primer and bare metal, dark smudges round them
        vec2 hs = uSize * 0.5; float zf = vCar.z / hs.x, xl = vCar.x / hs.y;
        float wz = smoothstep(0.3, 0.9, zf) * uScuff.x + smoothstep(0.3, 0.9, -zf) * uScuff.y + smoothstep(0.4, 0.95, xl) * uScuff.z + smoothstep(0.4, 0.95, -xl) * uScuff.w;
        wz = clamp(wz * smoothstep(0.25, 0.75, cN3(vCar * 2.5)) * 1.6, 0.0, 1.0);
        float sc = smoothstep(0.7, 0.74, cN3(vCar * vec3(1.5, 60.0, 2.0))) * smoothstep(0.45, 0.7, cN3(vCar * 5.0 + 4.0));
        float soot = smoothstep(0.45, 0.85, cN3(vCar * 4.0 + 9.0)) * wz;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.4, soot * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.43, 0.42), vec3(0.72, 0.73, 0.74), cN3(vCar * 30.0)), sc * wz);
        roughnessFactor = mix(roughnessFactor, 0.75, max(soot * 0.6, sc * wz));` : ''}
        // rain: darker, glossier paint (and dirt), beading high up more than low down
        float wt = uWet * (0.75 + 0.25 * smoothstep(0.3, 1.2, h));
        diffuseColor.rgb *= 1.0 - 0.16 * wt;
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.08), wt);
      }`)
      // paint falls darker as it turns away from you (the coat's shine takes over there) and down towards the road's shade,
      // which is what makes a panel's shape readable; metallics do it most
      .replace('#include <lights_physical_fragment>', `{
        float nv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        diffuseColor.rgb *= mix(${flake ? '0.42' : '0.6'}, 1.0, pow(nv, 0.75)) * (0.66 + 0.34 * smoothstep(0.12, 0.8, vCar.y));
        diffuseColor.rgb *= 1.0 - 0.36 * smoothstep(0.35, 0.8, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))); // (white paint would glow in the sun)
      }
      #include <lights_physical_fragment>`)
      // a sun glint off a near-mirror facet can overflow the half-float frame (black specks after tone mapping)
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(48.0));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'carpaint' + (flake ? 'F' : '') + (scuff ? 'S' : '');
  return m;
}
// finish: 0 gloss, 1 metallic, 2 matte, 3 pearlescent (iridescent), 4 chrome; pearl: a sheen colour over the base
export function makePaint(color, finish = 0, pearl = null, dirt = 0) {
  const c = new THREE.Color(color), hasPearl = pearl !== null && pearl !== undefined;
  if (dirt) c.lerp(new THREE.Color(0x6b5a45), dirt * 0.05);
  let m;
  if (finish === 4) m = new THREE.MeshPhysicalMaterial({ color: c.lerp(new THREE.Color(0xffffff), 0.35), roughness: 0.06, metalness: 1, envMapIntensity: 1.6 });
  else if (finish === 2) m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.62, metalness: 0.1, envMapIntensity: 0.55 });
  else {
    const met = finish === 1 || finish === 3 || hasPearl;
    m = new THREE.MeshPhysicalMaterial({ color: c, roughness: met ? 0.36 : 0.42, metalness: finish === 1 ? 0.62 : finish === 3 ? 0.4 : met ? 0.3 : 0.05, envMapIntensity: 1.35 });
    m.userData.cc = { clearcoat: 1, clearcoatRoughness: 0.1 };
    if (hasPearl) { m.userData.cc.sheen = 1; m.sheenColor = new THREE.Color(pearl); m.sheenRoughness = 0.35; }
    if (finish === 3) { m.userData.cc.iridescence = 0.7; m.iridescenceIOR = 1.6; }
  }
  m.userData.dirt = Math.min(1, dirt * 0.3); m.userData.finish = finish;
  paintShader(m, finish === 1 || finish === 3 || hasPearl, false);
  paintQuality(m);
  PAINTS.add(m);
  return envd(m);
}
function paintQuality(m) {
  const cc = m.userData.cc; if (!cc) return;
  const on = carQ !== 'low';
  m.clearcoat = on ? cc.clearcoat : 0; m.clearcoatRoughness = cc.clearcoatRoughness;
  m.sheen = on && cc.sheen ? cc.sheen : 0; m.iridescence = on && cc.iridescence ? cc.iridescence : 0;
  // without the coat the base itself has to look glossy
  if (m.userData.r0 === undefined) m.userData.r0 = m.roughness;
  m.roughness = on ? m.userData.r0 : m.userData.r0 * 0.7;
}
const paints = new Map();
// stock paint with a little dirt: level 0 clean .. 3 grimy (one cached material per colour and level)
export function paintMaterial(color, dirt = 0) {
  const key = color * 4 + dirt;
  let m = paints.get(key);
  if (!m) paints.set(key, (m = makePaint(color, 0, null, dirt)));
  return m;
}
// A per-car copy of a paint that shows scrapes and soot on the sides it was hit (f, b, l, r: 0..1). Only damaged cars
// get one (dropScuff frees them; repair puts the shared paint back).
export function scuffPaint(v, src, f, b, l, r) {
  if (src.userData.scuffOf) src = src.userData.scuffOf;
  const C = v.scuffMats || (v.scuffMats = new Map());
  let m = C.get(src);
  if (!m) {
    m = src.clone(); m.userData = { ...src.userData, scuffOf: src };
    paintShader(m, !!src.userData.flake, true);
    m.userData.u.uDirt.value = src.userData.dirt || 0;
    m.userData.u.uSize.value.set(v.T.len, v.T.wid);
    CAR_MATS.add(m); PAINTS.add(m); m.envMap = carEnv.tex; C.set(src, m);
  }
  m.userData.u.uScuff.value.set(f, b, l, r);
  return m;
}
export function dropScuff(v) { if (!v.scuffMats) return; for (const m of v.scuffMats.values()) { CAR_MATS.delete(m); PAINTS.delete(m); m.dispose(); } v.scuffMats = null; }
export function setCarQuality(q) {
  carEnv.every = q === 'low' ? 40 : q === 'medium' ? 8 : 4;
  dentCap = q === 'low' ? 6 : q === 'medium' ? 16 : 40;
  lodDist = q === 'low' ? 13 : q === 'medium' ? 24 : 30; farDist = q === 'low' ? 30 : q === 'medium' ? 42 : 55;
  if (q === carQ) return; carQ = q;
  for (const m of PAINTS) paintQuality(m);
}
// glass: a dark tint you can see the cabin through, turning into a mirror of the street toward its edges (Fresnel)
// cracked: a web of white cracks (cells round a few impact points, in car space so every pane breaks differently)
export function glassMaterial(color = 0x1a232c, opacity = 0.42, cracked = false) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: cracked ? 0.2 : 0.03, metalness: 0.0, transparent: true, opacity, envMapIntensity: 1.5, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    if (cracked) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCar; varying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = aCar;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCar;${NOISE}
        // distance to the nearest cell edge (2D cells on the pane's plane, picked from the car-space position)
        float crackEdge(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(cH3(vec3(i + g, 1.0)), cH3(vec3(i + g, 7.0)));
            float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { vec3 an = abs(normalize(vNormal)); vec2 q = an.x > 0.6 ? vCar.zy : an.y > 0.6 ? vCar.xz : vCar.xy;
          float e = min(crackEdge(q * 7.0) * 1.2, crackEdge(q * 24.0 + 3.0) + 0.015 + 0.2 * cN3(vCar * 3.0));
          float c = 1.0 - smoothstep(0.0, 0.07, e); // (crazed: fine crumbs inside bigger cells, the way safety glass goes before it falls out)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.95), c); diffuseColor.a = max(diffuseColor.a, c * 0.9); }`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
      float fr = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
      diffuseColor.a = mix(diffuseColor.a, 1.0, fr * 0.85);
      outgoingLight = min(outgoingLight, vec3(48.0));
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (cracked ? 'carglassX' : 'carglass');
  return envd(m);
}
let crackedGlass = null;
export const CRACKED = () => crackedGlass || (crackedGlass = glassMaterial(0x6c7a86, 0.6, true));
export const GLASS = glassMaterial();
const lampMat = (o) => envd(new THREE.MeshStandardMaterial(o));
// any extra car material that should reflect the street (carmods' rims)
export const carMat = (o) => envd(new THREE.MeshStandardMaterial(o));
export const LAMP = {
  headOff: lampMat({ color: 0xe6ebf0, roughness: 0.05, metalness: 0.85, envMapIntensity: 1.8 }), // a chrome reflector behind a clear lens
  headOn: lampMat({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 2.6, roughness: 0.1 }),
  tailOff: lampMat({ color: 0x6a0a0a, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.3 }),
  tailOn: lampMat({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.3, roughness: 0.2 }),
  // braking: clearly brighter than plain tail lights, so the lens itself flares up (bloom does the glow)
  tailBrake: lampMat({ color: 0xff3030, emissive: 0xff1a12, emissiveIntensity: 4.2, roughness: 0.2 }),
  revOff: lampMat({ color: 0x84888d, roughness: 0.12, metalness: 0.75, envMapIntensity: 0.9 }),
  revOn: lampMat({ color: 0xffffff, emissive: 0xf4f6ff, emissiveIntensity: 2.4, roughness: 0.1 }),
  drlOn: lampMat({ color: 0xffffff, emissive: 0xeef4ff, emissiveIntensity: 3.2, roughness: 0.1 }), // daytime running lights: a crisp white strip
};
// the file's shared materials, swapped by name for these (the rest, like decals, are handled where they're used)
const STOCK = {
  chrome: () => envd(new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.07, metalness: 1, envMapIntensity: 1.5 })),
  rim: () => envd(new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.2, metalness: 1, envMapIntensity: 1.3 })),
  trim: () => envd(new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.8 })),
  tire: () => envd(new THREE.MeshStandardMaterial({ color: 0x262628, roughness: 0.86, metalness: 0, envMapIntensity: 0.4 })),
  disc: () => envd(new THREE.MeshStandardMaterial({ color: 0x77787b, roughness: 0.38, metalness: 0.9, envMapIntensity: 0.9 })),
  caliper: () => envd(new THREE.MeshStandardMaterial({ color: 0x4a4b4f, roughness: 0.45, metalness: 0.5 })),
  interior: () => envd(new THREE.MeshStandardMaterial({ color: 0x4b4743, roughness: 0.8, metalness: 0, envMapIntensity: 0.5 })),
  lamp_amber: () => envd(new THREE.MeshStandardMaterial({ color: 0xe0650a, roughness: 0.12, metalness: 0.3, envMapIntensity: 1.3 })),
  steel: () => envd(new THREE.MeshStandardMaterial({ color: 0xa9adb2, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.0 })), // brushed aluminium and galvanised steel
  implement: () => envd(new THREE.MeshStandardMaterial({ color: 0xf2c21a, roughness: 0.4, metalness: 0.05, envMapIntensity: 0.9 })), // machinery yellow
  rubber: () => stockMaterial('tire'),
  under: () => new THREE.MeshBasicMaterial({ color: 0x060606 }),
};
const stockMats = new Map();
// the game's material for a file material name (null: keep the file's)
export function stockMaterial(name) {
  if (!STOCK[name]) return null;
  let m = stockMats.get(name); if (!m) { stockMats.set(name, (m = STOCK[name]())); m.name = m.name || name; }
  return m;
}
// adds aCar (see paintShader) to every mesh of a model, once per geometry: the vertex in the model root's space
const carSpaced = new WeakSet();
export function carSpace(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), mtx = new THREE.Matrix4(), p = new THREE.Vector3();
  root.traverse((m) => {
    if (!m.isMesh || carSpaced.has(m.geometry)) return;
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal;
    mtx.multiplyMatrices(inv, m.matrixWorld); carSpaced.add(m.geometry);
    if (N?.array instanceof Float32Array && N.isBufferAttribute) { // (normals as 16-bit numbers: finer than the eye can tell, a third smaller here and on the graphics chip)
      const b = new Int16Array(N.count * 4); for (let i = 0; i < N.count; i++) { b[i * 4] = Math.round(N.getX(i) * 32767); b[i * 4 + 1] = Math.round(N.getY(i) * 32767); b[i * 4 + 2] = Math.round(N.getZ(i) * 32767); }
      m.geometry.setAttribute('normal', new THREE.BufferAttribute(b, 4, true));
    }
    // (a part that isn't moved within the car: its place in the car is its position, so the same numbers do for both)
    if (P.isBufferAttribute && mtx.elements.every((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) < 1e-5)) { m.geometry.setAttribute('aCar', P); return; }
    const a = new Uint16Array(P.count * 4); // (half floats: to a few millimetres, and only dirt, rain and scrapes go by it)
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(mtx); a[i * 4] = THREE.DataUtils.toHalfFloat(p.x); a[i * 4 + 1] = THREE.DataUtils.toHalfFloat(p.y); a[i * 4 + 2] = THREE.DataUtils.toHalfFloat(p.z); }
    m.geometry.setAttribute('aCar', new THREE.Float16BufferAttribute(a, 4));
  });
}

// ---------- the street the cars reflect ----------
// A tiny scene: the game's own sky dome, a ring of city blocks (lit windows at night) with gaps for the streets, and
// dark asphalt below, turned into a prefiltered environment map. Rebuilt only when the sky has changed enough, and at
// most every few seconds (Low: every 40 s), so it costs nothing most frames.
function facade(night) {
  // broad, soft shapes: fine window grids turn into noise once blurred onto a curved panel
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  let s = night ? 7 : 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = night ? '#08090c' : '#9a9087'; g.fillRect(0, 0, 32, 64);
  for (let y = 3; y < 62; y += 8) {
    if (night) { for (let x = 2; x < 30; x += 7) { if (rnd() < 0.45) { g.fillStyle = rnd() < 0.6 ? '#ffc870' : '#cfdcff'; g.fillRect(x, y, 5, 4); } } }
    else { g.fillStyle = rnd() < 0.5 ? '#4a525c' : '#5c6670'; g.fillRect(1, y, 30, 4); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function initCarEnv(renderer, skyMat) {
  carEnv.pmrem = new THREE.PMREMGenerator(renderer);
  const S = (carEnv.scene = new THREE.Scene());
  S.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), skyMat));
  carEnv.ground = new THREE.Mesh(new THREE.CircleGeometry(9.6, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4c4d50 }));
  carEnv.ground.position.y = -0.55; S.add(carEnv.ground);
  carEnv.day = facade(false); carEnv.night = facade(true);
  const bm = (carEnv.blocks = new THREE.MeshBasicMaterial({ map: carEnv.day }));
  const geos = [];
  for (let i = 0; i < 22; i++) {
    if (i % 6 === 2) continue; // a street running off to the horizon
    const a = (i / 22) * Math.PI * 2 + Math.sin(i * 7.1) * 0.05;
    const h = 1.2 + (((Math.sin(i * 12.9898) * 43758.5) % 1) + 1) % 1 * 3.6, w = 2.2 + (i % 3) * 0.5, r = 7.2 + (i % 4) * 0.5;
    const g = new THREE.BoxGeometry(w, h, 1.2);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w * 0.3, uv.getY(k) * h * 0.25);
    g.translate(0, h / 2 - 0.55, 0); g.rotateY(-a + Math.PI / 2); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    geos.push(g);
  }
  S.add(new THREE.Mesh(mergeGeometries(geos), bm));
  carEnv.t = 0; refreshCarEnv(true);
}
const envCol = new THREE.Color();
function refreshCarEnv(force) {
  const E = carEnv; if (!E.pmrem) return;
  const n = sky.night, sig = [n, sky.dusk, sky.cloud, sky.wet, Math.round((sky.sunDir.x + 1) * 4), Math.round((sky.sunDir.z + 1) * 4)];
  if (!force && sig.every((x, i) => Math.abs(x - (E.sig[i] ?? -9)) < 0.03)) return;
  E.sig = sig;
  const day = 1 - n, dim = 0.25 + 0.75 * day * (1 - sky.cloud * 0.35);
  E.blocks.map = n > 0.55 ? E.night : E.day;
  E.blocks.color.setScalar(n > 0.55 ? 1 : dim);
  E.ground.material.color.copy(envCol.setHex(0x4c4d50).multiplyScalar(0.15 + 0.85 * day).lerp(new THREE.Color(0x0c0d10), sky.wet * 0.5));
  const rt = E.pmrem.fromScene(E.scene, 0, 0.1, 50);
  const old = E.rt; E.rt = rt; E.tex = rt.texture;
  for (const m of CAR_MATS) { if (!m.envMap) m.needsUpdate = true; m.envMap = E.tex; }
  if (old) old.dispose();
}
// called every frame from main.js (a timer, unless the sky has changed)
export function updateCarEnv(now = performance.now() / 1000) {
  if (now < carEnv.t) return;
  carEnv.t = now + carEnv.every; refreshCarEnv(false);
}
// materials for the shader prewarm (one of each kind)
// (2026-12-10: every lamp state and the decal sheets too: each one compiled the first time a car showed it, a hitch)
export const carWarmMats = () => {
  if (!DECAL.map) DECAL.map = decals(); if (!DECAL2.map) DECAL2.map = decals2(); if (!DECAL3.map) DECAL3.map = decals3();
  return [paintMaterial(0x808080), makePaintKind(1), makePaintKind(2), GLASS, ...Object.values(LAMP), DECAL, DECAL2, DECAL3, ...Object.keys(STOCK).map(stockMaterial)];
};
const makePaintKind = (f) => finishPaint(0x808080, f, null);
const finishes = new Map();
// carmods' paint jobs: one shared material per colour, finish and pearl
export function finishPaint(c, f, p) {
  const k = `${c}:${f}:${p ?? ''}`;
  let m = finishes.get(k); if (!m) finishes.set(k, (m = makePaint(c, f, p)));
  return m;
}
let decalTex = null;
// one small atlas: plate, taxi sign, ambulance stripe and cross, tow hazard stripes, bus sign (glTF UVs: v=0 at the top)
function decals() {
  if (decalTex) return decalTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  // Blender uvbox (u0,v0,u1,v1) -> canvas x = u*512, y = (1 - v)*512
  const R = (u0, v0, u1, v1) => [u0 * 512, (1 - v1) * 512, (u1 - u0) * 512, (v1 - v0) * 512];
  // cars.py lays its UVs out to read left to right from outside, so text is drawn the normal way round
  const mirrorText = (t, cx, ty) => g.fillText(t, cx, ty);
  let [x, y, w, h] = R(0, 0, 0.5, 0.25); // Iowa-style plate
  g.fillStyle = '#f4f1e6'; g.fillRect(x, y, w, h); g.fillStyle = '#2a4e8a'; g.fillRect(x, y, w, h * 0.22);
  g.fillStyle = '#fff'; g.font = `bold ${h * 0.16}px Arial`; g.textAlign = 'center'; mirrorText('IOWA', x + w / 2, y + h * 0.17);
  g.fillStyle = '#16233d'; g.font = `bold ${h * 0.42}px Arial Narrow, Arial`; mirrorText('TIM 2026', x + w / 2, y + h * 0.75);
  [x, y, w, h] = R(0.5, 0.75, 1, 1); // taxi roof sign
  g.fillStyle = '#ffd23a'; g.fillRect(x, y, w, h); g.fillStyle = '#111'; g.font = `900 ${h * 0.55}px Arial Black, Arial`; mirrorText('TAXI', x + w / 2, y + h * 0.72);
  [x, y, w, h] = R(0, 0.25, 0.5, 0.5); // ambulance stripe
  g.fillStyle = '#d32f2f'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * 0.42}px Arial Black, Arial`; g.fillText('AMBULANCE', x + w / 2, y + h * 0.66, w * 0.92);
  [x, y, w, h] = R(0.5, 0.25, 0.75, 0.5); // star-ish cross
  g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.fillStyle = '#1e5fbf';
  for (const r of [0, Math.PI / 3, -Math.PI / 3]) { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(r); g.fillRect(-w * 0.1, -h * 0.42, w * 0.2, h * 0.84); g.restore(); }
  [x, y, w, h] = R(0.75, 0.25, 1, 0.5); // hazard stripes
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); // (the stripes used to run on into the star)
  g.fillStyle = '#f6c21c'; g.fillRect(x, y, w, h); g.fillStyle = '#111';
  for (let k = -8; k < 8; k++) { g.beginPath(); g.moveTo(x + k * 20, y + h); g.lineTo(x + k * 20 + 10, y + h); g.lineTo(x + k * 20 + 10 + h, y); g.lineTo(x + k * 20 + h, y); g.fill(); }
  g.restore();
  [x, y, w, h] = R(0, 0.5, 1, 0.625); // bus destination
  g.fillStyle = '#111'; g.fillRect(x, y, w, h); g.fillStyle = '#ffb300'; g.font = `bold ${h * 0.6}px monospace`; mirrorText('12  ARNETT AVE', x + w / 2, y + h * 0.72);
  decalTex = new THREE.CanvasTexture(c); decalTex.colorSpace = THREE.SRGBColorSpace; decalTex.flipY = false; decalTex.anisotropy = 4;
  return decalTex;
}
const DECAL = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
// the second atlas (cars2.py 'decal2', same box layout as its UV_* constants): school bus, sheriff, parcel van, ice cream, Doe badges
let decal2Tex = null;
function decals2() {
  if (decal2Tex) return decal2Tex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  const R = (u0, v0, u1, v1) => [u0 * 512, (1 - v1) * 512, (u1 - u0) * 512, (v1 - v0) * 512];
  const word = (t, x, y, w, h, bg, fg, font, k = 0.62) => { g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; g.font = `${font} ${h * k}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 2, y + h / 2 + h * 0.04, w * 0.94); };
  word('SCHOOL BUS', ...R(0, 0.875, 1, 1), '#f0b21a', '#111', '900');
  word('SHERIFF', ...R(0, 0.75, 1, 0.875), '#284a2c', '#e8c35a', '900');
  word('PDQ PARCEL', ...R(0, 0.625, 1, 0.75), '#eab317', '#3d2614', 'italic 900');
  word('Mr. Scoops', ...R(0, 0.5, 0.5, 0.625), '#f7c6d9', '#c2185b', 'italic 900', 0.55);
  let [x, y, w, h] = R(0.5, 0.5, 0.75, 0.625); // the menu board: a cone, a popsicle and prices
  g.fillStyle = '#bfe3f5'; g.fillRect(x, y, w, h);
  g.fillStyle = '#d9a04a'; g.beginPath(); g.moveTo(x + w * 0.2, y + h * 0.45); g.lineTo(x + w * 0.4, y + h * 0.45); g.lineTo(x + w * 0.3, y + h * 0.92); g.fill();
  g.fillStyle = '#f48fb1'; g.beginPath(); g.arc(x + w * 0.3, y + h * 0.36, w * 0.11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffb74d'; g.fillRect(x + w * 0.58, y + h * 0.2, w * 0.2, h * 0.5); g.fillStyle = '#8d6e63'; g.fillRect(x + w * 0.66, y + h * 0.7, w * 0.04, h * 0.2);
  [x, y, w, h] = R(0.75, 0.5, 1, 0.625); // Doe: a leaping deer on green
  g.fillStyle = '#2f6b2a'; g.fillRect(x, y, w, h); g.fillStyle = '#f2c21a';
  g.beginPath(); g.ellipse(x + w * 0.5, y + h * 0.5, w * 0.24, h * 0.13, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x + w * 0.68, y + h * 0.38); g.lineTo(x + w * 0.82, y + h * 0.18); g.lineTo(x + w * 0.86, y + h * 0.26); g.lineTo(x + w * 0.74, y + h * 0.44); g.fill();
  for (const [a, b] of [[0.32, 0.6], [0.4, 0.62], [0.58, 0.58], [0.66, 0.55]]) { g.save(); g.translate(x + w * a, y + h * b); g.rotate(a < 0.5 ? 0.7 : -0.5); g.fillRect(-w * 0.015, 0, w * 0.03, h * 0.28); g.restore(); }
  g.font = `900 ${h * 0.2}px Arial Black, Arial`; g.textAlign = 'center'; g.fillText('DOE', x + w * 0.5, y + h * 0.92);
  word('POLICE', ...R(0, 0.375, 1, 0.5), '#15171b', '#fff', '900');
  word('DAVENPORT COMMUNITY SCHOOLS', ...R(0, 0.25, 1, 0.375), '#f0b21a', '#111', 'bold', 0.5);
  [x, y, w, h] = R(0, 0, 0.25, 0.25); // STOP: white letters on a red octagon (the octagon itself is the mesh)
  g.fillStyle = '#c62828'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * 0.3}px Arial Black, Arial`; g.textAlign = 'center'; g.fillText('STOP', x + w / 2, y + h * 0.6);
  [x, y, w, h] = R(0.25, 0, 1, 0.125); // the motorhome's swoosh with its maker
  g.fillStyle = '#f4f2ec'; g.fillRect(x, y, w, h);
  for (const [col, o] of [['#8d2a1e', 0], ['#c9772b', 0.22], ['#e6b84a', 0.44]]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + h * (0.55 + o * 0.5)); g.bezierCurveTo(x + w * 0.4, y + h * (0.1 + o), x + w * 0.7, y + h * (0.9 - o * 0.3), x + w, y + h * (0.3 + o)); g.lineTo(x + w, y + h * (0.42 + o)); g.bezierCurveTo(x + w * 0.7, y + h, x + w * 0.4, y + h * (0.25 + o), x, y + h * (0.7 + o * 0.5)); g.fill(); }
  g.fillStyle = '#5a2a1e'; g.font = `italic 900 ${h * 0.34}px Arial Black, Arial`; g.textAlign = 'left'; g.fillText('Wanderlust', x + w * 0.04, y + h * 0.32);
  [x, y, w, h] = R(0.25, 0.125, 0.5, 0.25); // slow-moving vehicle triangle
  g.fillStyle = '#ff6d00'; g.fillRect(x, y, w, h);
  decal2Tex = new THREE.CanvasTexture(c); decal2Tex.colorSpace = THREE.SRGBColorSpace; decal2Tex.flipY = false; decal2Tex.anisotropy = 4;
  return decal2Tex;
}
const DECAL2 = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
// the third atlas (cars3.py 'decal3', same boxes as its UV_* constants): shuttle and party bus bands, the power company,
// the ready-mix drum, the rally livery, rust (cut out: alphaTest), the aggregate hauler, chevrons, the kart's number
let decal3Tex = null;
function decals3() {
  if (decal3Tex) return decal3Tex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  const R = (u0, v0, u1, v1) => [u0 * 512, (1 - v1) * 512, (u1 - u0) * 512, (v1 - v0) * 512];
  const text = (t, x, y, w, h, fg, font, k = 0.6, cx = 0.5) => { g.fillStyle = fg; g.font = `${font} ${h * k}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w * cx, y + h / 2 + h * 0.04, w * 0.94); };
  let [x, y, w, h] = R(0, 0.875, 1, 1); // airport shuttle: a blue band with a swoosh and the airport's name
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h); g.fillStyle = '#1d4f91'; g.fillRect(x, y + h * 0.72, w, h * 0.28); g.fillStyle = '#4fa3e0'; g.fillRect(x, y + h * 0.64, w, h * 0.06);
  text('QUAD CITY INTL  ·  AIRPORT SHUTTLE', x, y, w, h * 0.62, '#1d4f91', 'italic 900', 0.62);
  [x, y, w, h] = R(0, 0.75, 1, 0.875); // party bus: neon on black
  g.fillStyle = '#0b0b10'; g.fillRect(x, y, w, h);
  for (let k = 0; k < 40; k++) { g.fillStyle = ['#ff3ab8', '#00e5ff', '#b03aff', '#ffd600'][k % 4]; g.beginPath(); g.arc(x + ((k * 97) % w), y + ((k * 53) % h), 1.5 + (k % 3), 0, Math.PI * 2); g.fill(); }
  g.shadowColor = '#ff3ab8'; g.shadowBlur = 12; text('PARTY BUS', x, y, w * 0.6, h, '#ff6ad0', 'italic 900', 0.7); g.shadowColor = '#00e5ff'; text('QC NIGHTS', x + w * 0.6, y, w * 0.4, h, '#7ff3ff', 'italic 900', 0.5); g.shadowBlur = 0;
  [x, y, w, h] = R(0, 0.625, 1, 0.75); // the power company
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h); g.fillStyle = '#2e7d32';
  g.beginPath(); g.moveTo(x + w * 0.05, y + h * 0.1); g.lineTo(x + w * 0.09, y + h * 0.1); g.lineTo(x + w * 0.07, y + h * 0.45); g.lineTo(x + w * 0.1, y + h * 0.45); g.lineTo(x + w * 0.05, y + h * 0.92); g.lineTo(x + w * 0.065, y + h * 0.55); g.lineTo(x + w * 0.04, y + h * 0.55); g.fill();
  text('MIDRIVER POWER & LIGHT', x + w * 0.08, y, w * 0.92, h, '#2e7d32', '900', 0.55);
  [x, y, w, h] = R(0, 0.5, 1, 0.625); // ready-mix
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h); g.fillStyle = '#c62828'; g.fillRect(x, y, w, h * 0.12); g.fillRect(x, y + h * 0.88, w, h * 0.12);
  text('BIG RIVER READY MIX', x, y, w, h, '#1d4f91', 'italic 900', 0.56);
  [x, y, w, h] = R(0, 0.375, 1, 0.5); // rally: front doors a number roundel and a sponsor, rear doors the stripes
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h);
  g.fillStyle = '#1565c0'; g.fillRect(x, y + h * 0.7, w, h * 0.3); g.fillStyle = '#e0a526'; g.fillRect(x, y + h * 0.62, w, h * 0.08);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + w * 0.16, y + h * 0.36, h * 0.3, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 4; g.stroke();
  text('23', x + w * 0.02, y + h * 0.06, w * 0.28, h * 0.6, '#111', '900', 0.8);
  text('CORNBELT', x + w * 0.3, y, w * 0.2, h * 0.6, '#c62828', 'italic 900', 0.6);
  text('RALLY QC', x + w * 0.5, y, w * 0.5, h * 0.62, '#1565c0', 'italic 900', 0.6);
  [x, y, w, h] = R(0, 0.25, 0.5, 0.375); // rust: a ragged patch, the rest cut away
  g.clearRect(x, y, w, h);
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 520; k++) {
    const a = rnd() * Math.PI * 2, d = Math.pow(rnd(), 0.6), px = x + w / 2 + Math.cos(a) * d * w * 0.46, py = y + h / 2 + Math.sin(a) * d * h * 0.44;
    g.fillStyle = ['#6b3a1c', '#8a4b22', '#54301a', '#9c5a2a', '#3f2615'][Math.floor(rnd() * 5)];
    g.beginPath(); g.arc(px, py, 2 + rnd() * 6 * (1 - d * 0.7), 0, Math.PI * 2); g.fill();
  }
  [x, y, w, h] = R(0.5, 0.25, 1, 0.375); // the aggregate hauler
  g.fillStyle = '#f2c21a'; g.fillRect(x, y, w, h); text('ROCK RIVER', x, y, w, h * 0.55, '#111', '900', 0.7); text('AGGREGATE', x, y + h * 0.48, w, h * 0.5, '#111', 'bold', 0.62);
  [x, y, w, h] = R(0, 0.125, 0.5, 0.25); // red and white chevrons
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h); g.fillStyle = '#d32f2f';
  for (let k = -4; k < 12; k++) { g.beginPath(); g.moveTo(x + k * 28, y + h); g.lineTo(x + k * 28 + 14, y + h); g.lineTo(x + k * 28 + 14 + h * 0.5, y + h / 2); g.lineTo(x + k * 28 + 14, y); g.lineTo(x + k * 28, y); g.lineTo(x + k * 28 + h * 0.5, y + h / 2); g.fill(); }
  [x, y, w, h] = R(0.5, 0.125, 1, 0.25); // the kart's number board
  g.fillStyle = '#ffd600'; g.fillRect(x, y, w, h); text('7', x, y, w, h, '#111', '900', 0.9);
  [x, y, w, h] = R(0, 0, 0.5, 0.125); // FARM
  g.fillStyle = '#f4f4f2'; g.fillRect(x, y, w, h); text('FARM', x, y, w, h, '#2f6b2a', '900', 0.7);
  decal3Tex = new THREE.CanvasTexture(c); decal3Tex.colorSpace = THREE.SRGBColorSpace; decal3Tex.flipY = false; decal3Tex.anisotropy = 4;
  return decal3Tex;
}
const DECAL3 = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, alphaTest: 0.5 });
const MIL_RIM = new THREE.MeshStandardMaterial({ color: 0x2c2f26, roughness: 0.7, metalness: 0.25 }); // military steel wheels
// the military vehicles' stock paint: matte (one cached material per colour)
const milPaints = new Map();
function milPaint(c) { let m = milPaints.get(c); if (!m) milPaints.set(c, (m = makePaint(c, 2, null, 1))); return m; }

// ---------- level of detail ----------
// High detail within lodDist metres of the camera, low beyond (with a little hysteresis so a car on the
// edge doesn't flicker). The renderer calls update(camera) on anything flagged isLOD while drawing, so no
// per-frame bookkeeping is needed elsewhere. Far cars are drawn as instanced boxes by vehicles.js anyway.
let lodDist = 30, farDist = 55; // (setCarQuality: closer in on Low, whose cars also turn into boxes sooner: main.js farCarDist)
const LOD_RE = /_(hi|lo)(?:_\d+)?$/, lodTmp = new THREE.Vector3(), camTmp = new THREE.Vector3();
let lodSeq = 0;
class LodSwitch extends THREE.Object3D {
  constructor(hi, lo) { super(); this.isLOD = true; this.autoUpdate = true; this.hi = hi; this.lo = lo; this.near = null; this.far = false; this.mode = -1; this.mg = null; this.near0 = null; this.okC = false; this.tick = (lodSeq++) & 3; }
  update(camera) {
    const g = this.parent; if (!g) return;
    lodTmp.setFromMatrixPosition(g.matrixWorld); camTmp.setFromMatrixPosition(camera.matrixWorld);
    const d = lodTmp.distanceTo(camTmp) * (camera.zoom ? 1 / camera.zoom : 1);
    const near = d < lodDist * (this.near === false ? 0.9 : 1.1);
    this.near = near;
    // While the car is untouched (no dent, open door, lost bumper, smashed window or odd material) merged models
    // stand in for its parts: far away the merged low-detail model is the car (a draw call per material instead of one
    // per part and material: mode 2). Up close the merged high-detail body is drawn (mode 4: the wheels stay separate
    // parts so they can spin and steer; mode 5: a car whose wheels haven't turned yet, like most parked cars, has them
    // merged too), and the merged low-detail model throws the shadow in place of ~40 detailed shadow draws (soft
    // shadows hide the difference; mode 3 is that shadow with the separate detailed parts; in every merged mode it is
    // one shadow-only mesh, mg.proxy). Otherwise the parts as
    // before: detailed (0) or low detail (1).
    // (the far model's check runs every frame up close and on a change of range, every fourth frame beyond: a dent or
    // an opened door 30 m+ away shows at most 3 frames later; lamps and paint follow every frame through syncMerged)
    const mg = this.mg; let ok = false;
    if (mg) { if (near || this.near0 !== near || (this.tick = (this.tick + 1) & 3) === 0) { this.near0 = near; this.okC = mergedOk(mg); } ok = this.okC; }
    if (ok && near && mg.near === undefined && readyForNear(mg)) setupNear(mg); // built the first time the car is near and as built
    let mode = near ? 0 : 1;
    if (ok) mode = !near ? 2 : !mg.near || !nearOk(mg.near) ? 3 : wheelsAtRest(mg.near) ? 5 : 4;
    if (ok) syncMerged(mg, mode >= 4);
    if (mg) quietParts(mg, mode);
    if (mode >= 1 && mg) { const far = mode === 2 && d > farDist * (this.far ? 0.93 : 1.07); if (far !== this.far) { this.far = far; showFar(mg, far); } }
    if (mode === this.mode) return;
    const was = this.mode; this.mode = mode;
    const hiOn = mode === 0 || mode === 3, wheelOn = hiOn || mode === 4;
    for (const o of this.hi) o.visible = o.userData.inWheel ? wheelOn : hiOn;
    for (const o of this.lo) o.visible = mode === 1;
    if (!mg) return;
    mg.holder.visible = mode >= 2;
    for (const C of mg.classes) C.mesh.visible = mode === 2;
    if (mg.near) { for (const C of mg.near.classes) C.mesh.visible = C.wheel ? mode === 5 : mode >= 4; }
    if (mg.proxy) mg.proxy.visible = mode >= 2;
    if ((mode >= 3) !== (was >= 3)) for (const m of mg.hiCast) m.castShadow = mode < 3;
    // parts are about to be drawn again: their matrices now (hidden parts' aren't kept up to date, and this frame's
    // were worked out before the switch: a car that had moved showed its parts where it used to be for a frame)
    if (mode !== 2 && mode !== 5) g.updateMatrixWorld(true);
  }
}
// ---------- parts that need no world matrices while the merged model stands in ----------
// A car is ~160 objects, and in the merged modes (2, 4, 5) every part under its model root (and, in 2 and 5, under
// its wheels) is hidden. matrices.js skips whatever is under a "quiet" object, the way it skips a hidden object's
// children (flagged if the car moved, brought up to date when the parts show again). Only for a container that holds
// nothing but the switch's own detailed / simple parts: a car with anything else in there (a mod's extra mesh) is
// walked as before, and adding or removing a part wakes the container at once (matrices.js).
function pureLod(o, set) { // every mesh under o sits inside one of the switch's nodes
  if (set.has(o)) return true;
  if (o.isMesh || o.isLine || o.isPoints || o.isLight || o.isBone) return false;
  for (const c of o.children) if (!pureLod(c, set)) return false;
  return true;
}
function quietParts(mg, mode) {
  for (const P of mg.quiet) {
    const o = P.o;
    const sv = subVersion(o);
    if (P.v !== sv) { P.v = sv; P.ok = o.parent === mg.body && pureLod(o, mg.lodSet); }
    setQuiet(o, P.ok && (mode === 2 || mode === 5 || (mode === 4 && !P.wheel)));
  }
}
// ---------- merged far model ----------
const mergeCache = new Map(); // car key -> { classes: [{ cast, glass, geo, names: [material name per group] }] }
const NODE_TOL = 1e-4;
// draws nothing in the main pass, only into the shadow map (its layer keeps it out of the main pass: shadowcache.js)
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
// plain indexed position / normal / uv copy of a mesh's geometry in body space (mirrored wheels get their winding flipped)
function bakeGeo(m, mtx) {
  const src = m.geometry, P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, n = P.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i);
    if (N) { nrm[i * 3] = N.getX(i); nrm[i * 3 + 1] = N.getY(i); nrm[i * 3 + 2] = N.getZ(i); }
    if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
  }
  const idx = src.index ? Array.from({ length: src.index.count }, (_, i) => src.index.getX(i)) : Array.from({ length: n }, (_, i) => i);
  if (mtx.determinant() < 0) for (let i = 0; i + 2 < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.applyMatrix4(mtx);
  return g; // (aCar is added to the merged result: mergeClasses)
}
// body space = car space (paintShader), so a merged geometry's aCar is its position: the same attribute object under two
// names (one GL buffer bound to both). A copy doubled the merged models' position memory (review PRF-06). Merged models
// are never dented (a dent falls back to the parts), and a geometry clone() splits the two again anyway.
function shareCar(g) { g.setAttribute('aCar', g.attributes.position); return g;
}
const classOf = (m, name) => (name === 'glass' ? 2 : m.castShadow ? 0 : 1);
const matKey = (m) => m.userData.mn ?? (m.material.name || m.material.uuid); // wheel parts have no template name: their file material
// meshes -> [{ c, geo, keys }]: merged in body space, one mesh per class (classify), one group per material key
function mergeClasses(meshes, inv, classify) {
  const groups = new Map(), mtx = new THREE.Matrix4();
  for (const m of meshes) {
    const k = matKey(m), c = classify(m, k);
    let G = groups.get(c); if (!G) groups.set(c, (G = new Map()));
    let a = G.get(k); if (!a) G.set(k, (a = []));
    a.push(bakeGeo(m, mtx.multiplyMatrices(inv, m.matrixWorld)));
  }
  const out = [];
  for (const [c, G] of [...groups].sort((a, b) => a[0] - b[0])) {
    const keys = [...G.keys()], geo = mergeGeometries(keys.map((k) => mergeGeometries(G.get(k), false)), true);
    if (!geo) continue;
    shareCar(geo); geo.computeBoundingSphere();
    out.push({ c, geo, keys });
  }
  return out;
}
// one mesh per class for this car, wearing the car's own materials (the first part mesh with each material key);
// members: every part mesh, paired with the one whose material its group shows (they must keep matching)
function classMeshes(tplClasses, meshes, classify, holder, cast) {
  const out = [];
  for (const C of tplClasses) {
    const reps = C.keys.map((k) => meshes.find((m) => matKey(m) === k && classify(m, k) === C.c));
    if (reps.some((r) => !r)) return null;
    const mats = reps.map((r) => r.material), mesh = new THREE.Mesh(C.geo, mats.slice());
    mesh.castShadow = cast(C); mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
    if (C.c === 2) mesh.renderOrder = 2;
    holder.add(mesh);
    const members = meshes.filter((m) => classify(m, matKey(m)) === C.c).map((m) => [m, reps[C.keys.indexOf(matKey(m))]]);
    out.push({ mesh, tpl: C, reps, mats: mesh.material, members, c: C.c, wheel: !!C.wheel });
  }
  return out;
}
// The far level (past farDist): the merged simple model with its vertices gathered into cells, 1,500 triangles at most
// for the whole car. It's only another index over the same vertices and the same material groups, worked out once a type.
const FAR_TRIS = 1500;
function gather(geo, cell) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, I = geo.index.array, idx = [], groups = [];
  for (const G of geo.groups) {
    const cells = new Map(), rep = new Map(), at = idx.length, seen = new Set();
    for (let i = G.start; i < G.start + G.count; i++) {
      const v = I[i], o = v * 3; if (rep.has(v)) continue;
      // (a cell keeps faces that look different ways apart, or a roof's edge would take the window's shade)
      const nx = Math.abs(N[o]), ny = Math.abs(N[o + 1]), nz = Math.abs(N[o + 2]), ax = nx > ny && nx > nz ? 0 : ny > nz ? 2 : 4;
      const k = (((Math.round(P[o] / cell) + 512) * 1024 + Math.round(P[o + 1] / cell) + 512) * 1024 + Math.round(P[o + 2] / cell) + 512) * 8 + ax + (N[o + ax / 2] < 0 ? 1 : 0);
      let c = cells.get(k); if (!c) cells.set(k, (c = v)); rep.set(v, c);
    }
    for (let i = G.start; i < G.start + G.count; i += 3) {
      const a = rep.get(I[i]), b = rep.get(I[i + 1]), c = rep.get(I[i + 2]); if (a === b || b === c || a === c) continue;
      const same = (p, q) => P[p * 3] === P[q * 3] && P[p * 3 + 1] === P[q * 3 + 1] && P[p * 3 + 2] === P[q * 3 + 2];
      if (same(a, b) || same(b, c) || same(a, c)) continue;
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = (lo * 65536 + (a + b + c - lo - hi)) * 65536 + hi; if (seen.has(k)) continue; seen.add(k);
      idx.push(a, b, c);
    }
    groups.push([at, idx.length - at, G.materialIndex]);
  }
  return { idx, groups };
}
function makeFar(tpl) {
  // (the coarseness that uses the budget best, found by halving: too fine is over it, too coarse loses the lamps)
  const count = (o) => o.reduce((n, x) => n + x.idx.length / 3, 0), at = (cell) => tpl.map((C) => gather(C.geo, cell));
  let lo = 0.02, hi = 0.4, out = null;
  for (let k = 0; k < 6; k++) { const cell = (lo + hi) / 2, o = at(cell); if (count(o) <= FAR_TRIS) { out = o; hi = cell; } else lo = cell; }
  if (!out) out = at(0.5);
  tpl.forEach((C, i) => {
    const g = new THREE.BufferGeometry();
    for (const k in C.geo.attributes) g.setAttribute(k, C.geo.attributes[k]);
    g.setIndex(out[i].idx); for (const q of out[i].groups) g.addGroup(...q);
    g.boundingSphere = C.geo.boundingSphere; C.far = g;
  });
}
function showFar(mg, far) {
  if (far && !mg.classes[0].tpl.far) makeFar(mg.classes.map((C) => C.tpl));
  for (const C of mg.classes) C.mesh.geometry = far ? C.tpl.far : C.tpl.geo;
  if (mg.proxy) { const C = mg.classes.find((q) => q.c === 0); mg.proxy.geometry = C.mesh.geometry; }
}
const inWheel = (o) => { for (let p = o; p; p = p.parent) if (p.userData.spin || p.userData.caliper || p.userData.front !== undefined) return true; return false; };
function setupMerged(sw, g, body, key) {
  const meshes = [];
  for (const n of sw.lo) n.traverse((m) => { if (m.isMesh) meshes.push(m); });
  if (!meshes.length || meshes.some((m) => Array.isArray(m.material))) return;
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  let tpl = mergeCache.get(key);
  if (!tpl) { tpl = mergeClasses(meshes, inv, classOf); mergeCache.set(key, tpl); }
  // what must stay as built for the merged model to match: every node from the low-detail meshes up to the body
  const nodes = new Set();
  for (const m of meshes) for (let o = m; o && o !== body; o = o.parent) nodes.add(o);
  // (wheels may spin, steer and ride the suspension: animateWheels)
  const rec = [...nodes].map((o) => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), wheel: o.parent?.userData?.spin === o || !!o.userData.spin, lo: sw.lo.includes(o) }));
  const holder = new THREE.Object3D(); holder.visible = false;
  const classes = classMeshes(tpl, meshes, classOf, holder, (C) => C.c === 0);
  if (!classes) return;
  const mg = { holder, body, rec, geos: meshes.map((m) => [m, m.geometry, sw.lo.includes(m)]), classes };
  const cast = classes.find((C) => C.c === 0);
  if (cast) { mg.proxy = new THREE.Mesh(cast.mesh.geometry, SHADOW_ONLY); mg.proxy.castShadow = true; mg.proxy.matrixAutoUpdate = false; mg.proxy.visible = false; mg.proxy.layers.set(SHADOW_ONLY_LAYER); holder.add(mg.proxy); cast.mesh.castShadow = false; } // (only the shadow pass draws that layer; it throws the far model's shadow too: one draw, where the model itself was one per material)
  mg.hiCast = [];
  for (const n of sw.hi) { n.userData.inWheel = inWheel(n); n.traverse((m) => { if (m.isMesh && m.castShadow) mg.hiCast.push(m); }); }
  sw.add(holder); sw.mg = mg;
  mg.lodSet = new Set([...sw.hi, ...sw.lo]);
  mg.quiet = body.children.filter((c) => c.children.length).map((o) => ({ o, v: -1, ok: false, wheel: inWheel(o) }));
  mg.sw = sw; mg.key = key; mg.near = undefined; // the near model waits until the car is first seen up close (most never are)
}
// ---------- merged near model ----------
// The high-detail parts merged the same way: the body (doors, hood, glass, interior...) as one mesh per material
// (glass apart, it draws last), and the wheels with their calipers as another, used only while every wheel still
// sits as built (they can't spin or steer once merged). Made the first time the car is up close and exactly as built
// (wheels included: the template bakes them where they sit), so a car type nobody walks up to costs nothing.
const nearCache = new Map();
// Template memory (review PRF-05): each type's merged far / near geometry is held only while cars of that type are
// about. Every built car counts as a user of its type (buildCarMesh), freeCarMesh lets go; a type with no users for
// TPL_IDLE (or that only the loading screen's shader warm-up ever built: prewarmCars) has its templates dropped and
// rebuilt the next time a car of it turns up (a few ms). A car that's never freed only keeps its type's templates: a
// miscount can at worst rebuild a template or re-upload a geometry, never break a car.
const tplUse = new Map(); // car key -> { n: cars holding it, t: when the last real one let go }
const TPL_IDLE = 10 * 60e3;
function tplHold(key) { let u = tplUse.get(key); if (!u) tplUse.set(key, (u = { n: 0, t: 0 })); u.n++; }
function tplFree(key, warm) { const u = tplUse.get(key); if (!u) return; u.n = Math.max(0, u.n - 1); if (!warm) u.t = Date.now(); }
function dropTpl(cache, key) { const tpl = cache.get(key); if (!tpl) return; for (const C of tpl) { C.geo.dispose(); C.far?.dispose(); C.far = null; } cache.delete(key); }
export function sweepCarTemplates(now = Date.now()) {
  for (const [key, u] of tplUse) if (u.n === 0 && now - u.t > TPL_IDLE) { dropTpl(mergeCache, key); dropTpl(nearCache, key); tplUse.delete(key); }
}
if (typeof setInterval === 'function' && typeof window !== 'undefined') setInterval(() => sweepCarTemplates(), 60e3);
const nearClass = (m, k) => (inWheel(m) ? 3 : k === 'glass' ? 2 : 0);
function readyForNear(mg) {
  for (const r of mg.rec) if (!sameNode(r)) return false; // (wheels too: not turned, steered or riding the suspension)
  for (const n of mg.sw.hi) { let bad = false; n.traverse((m) => { if (m.isMesh && (m.userData.pos0 || (!m.visible && !m.userData.lodNode))) bad = true; }); if (bad) return false; }
  return true;
}
function setupNear(mg) {
  const { sw, body, key } = mg, hiMeshes = [];
  mg.near = null;
  for (const n of sw.hi) n.traverse((m) => { if (m.isMesh) hiMeshes.push(m); });
  if (!hiMeshes.length || hiMeshes.some((m) => Array.isArray(m.material))) return;
  body.updateMatrixWorld(true); // (hidden parts' world matrices aren't kept up to date: main.js sceneMatrices)
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  let tpl = nearCache.get(key);
  if (!tpl) { tpl = mergeClasses(hiMeshes, inv, nearClass).map((C) => ({ ...C, wheel: C.c === 3 })); nearCache.set(key, tpl); }
  const classes = classMeshes(tpl, hiMeshes, nearClass, mg.holder, () => false);
  if (!classes) return;
  const snap = (o) => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  const nodes = new Set(), wnodes = new Set();
  for (const m of hiMeshes) for (let o = m; o && o !== body; o = o.parent) (inWheel(o) ? wnodes : nodes).add(o);
  mg.near = { classes, rec: [...nodes].map(snap), wrec: [...wnodes].map(snap), geos: hiMeshes.map((m) => [m, m.geometry, !!m.userData.lodNode]) };
}
function sameNode(r) {
  const o = r.o;
  if (o.parent !== r.parent) return false;
  if (Math.abs(o.position.x - r.p.x) + Math.abs(o.position.y - r.p.y) + Math.abs(o.position.z - r.p.z) > NODE_TOL) return false;
  if (Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL) return false;
  return Math.abs(o.quaternion.x - r.q.x) + Math.abs(o.quaternion.y - r.q.y) + Math.abs(o.quaternion.z - r.q.z) + Math.abs(o.quaternion.w - r.q.w) <= NODE_TOL;
}
// every part mesh still wears the material its merged group shows (paint jobs, mods, one cracked pane...)
function sameMats(classes) {
  for (const C of classes) for (const [m, rep] of C.members) if (m.material !== rep.material) return false;
  return true;
}
function nearOk(N) {
  for (const [m, geo, node] of N.geos) if (m.geometry !== geo || (!node && !m.visible)) return false; // (switch nodes: shown and hidden by the switch)
  for (const r of N.rec) if (!sameNode(r) || (!r.o.visible && !r.o.userData.lodNode)) return false;
  for (const r of N.wrec) { const o = r.o; if (o.parent !== r.parent || Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL || (!o.visible && !o.userData.lodNode)) return false; } // rims swapped, scaled or hidden
  return sameMats(N.classes);
}
function wheelsAtRest(N) { for (const r of N.wrec) if (!sameNode(r)) return false; return true; }
function mergedOk(mg) {
  for (const [m, geo, lo] of mg.geos) if (m.geometry !== geo || (!m.visible && !lo)) return false; // (lo nodes: shown and hidden by the switch)
  for (const r of mg.rec) {
    const o = r.o;
    if (o.parent !== r.parent || (!r.lo && !o.visible)) return false;
    if (Math.abs(o.position.x - r.p.x) + (r.wheel ? 0 : Math.abs(o.position.y - r.p.y)) + Math.abs(o.position.z - r.p.z) > NODE_TOL) return false;
    if (Math.abs(o.scale.x - r.s.x) + Math.abs(o.scale.y - r.s.y) + Math.abs(o.scale.z - r.s.z) > NODE_TOL) return false;
    if (!r.wheel && Math.abs(o.quaternion.x - r.q.x) + Math.abs(o.quaternion.y - r.q.y) + Math.abs(o.quaternion.z - r.q.z) + Math.abs(o.quaternion.w - r.q.w) > NODE_TOL) return false;
  }
  return sameMats(mg.classes);
}
// follow the body (suspension, tilt) and wear whatever materials the parts wear now (paint, lamps, glass, burnt)
function syncMerged(mg, near) {
  const h = mg.holder, b = mg.body;
  h.position.copy(b.position); h.quaternion.copy(b.quaternion); h.scale.copy(b.scale); h.updateMatrixWorld(true);
  for (const C of near ? mg.near.classes : mg.classes) {
    for (let i = 0; i < C.reps.length; i++) C.mats[i] = C.reps[i].material;
    if (C.mesh.material !== C.mats) C.mesh.material = C.mats;
  }
}
// pair up <part>_hi / <part>_lo siblings (and the brake calipers, which only exist in high detail)
function lodSwitch(g) {
  const hi = [], lo = [];
  g.traverse((o) => {
    const m = LOD_RE.exec(o.name); if (!m || !o.parent) return;
    const other = m[1] === 'hi' ? 'lo' : 'hi', sib = o.parent.children.some((c) => { const n = LOD_RE.exec(c.name); return n && n[1] === other; });
    if (sib) (m[1] === 'hi' ? hi : lo).push(o);
    else if (o.userData.caliper) hi.push(o);
    else return;
    o.userData.lodNode = true;
  });
  return lo.length ? new LodSwitch(hi, lo) : null;
}

// ---------- the underside: a dark floor pan, axles and an exhaust; how far the body can come down over the wheels ----------
// Worked out once per model, the first time one is built (before carSpace, so the new parts get aCar like the rest).
// Looking up from low down (a car on its roof, on a ramp, the camera at the kerb) you saw through the hubs and into the
// body (single-sided panels); the pan is one flat downward-facing layer under everything between the wheels, in the
// same flat black as the models' own 'under' parts, merged into the LOD models like any other part (no extra draws).
const WHEEL_R = 0.33;
// the wheels' drawn steering lock where a full 0.5 rad would push a tyre through the body: the bus's front tyres sit inside
// its skirts, and the monster truck's huge tyres swing in under the raised body (the handling is unchanged)
const STEER_MAX = { bus: 0.2, monster: 0.2 };
const NO_PAN = new Set([...BIKE_KEYS, 'boat', 'heli', 'jetski', 'pontoon', 'monster', 'tractor', 'combine', 'atv', 'golfcart', 'riverhawk']);
const archRoom = new Map(); // key -> metres the body can come down over its wheels before a tyre shows through (Infinity: no arches)
// a wheel's half width (as makeWheel scales the shared wheel; its tyre is 0.112 m either side of the hub)
function wheelHalfW(key, r) {
  const sx = r / WHEEL_R;
  return 0.112 * (BIKE_KEYS.has(key) ? 0.4 : KART_KEYS.has(key) ? sx * 2.2 : BIG_WHEELS.has(key) ? sx * 0.95 : FARM_KEYS.has(key) ? sx * (r > 0.7 ? 0.85 : 0.8) : sx);
}
// the body's triangles in the model's own space (high detail, glass left out), bucketed on a 25 cm grid in x / z
const GC = 0.25, LO_NAME = /_lo(?:_\d+)?$/;
function bodyGrid(src) {
  src.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(src.matrixWorld).invert(), mtx = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const cells = new Map(), tris = [], box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  src.traverse((m) => {
    if (!m.isMesh || m.material?.name === 'glass') return;
    for (let o = m; o && o !== src; o = o.parent) if (LO_NAME.test(o.name)) return;
    const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count;
    mtx.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(mtx); b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(mtx); c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(mtx);
      const t = tris.length; tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z);
      box.x0 = Math.min(box.x0, x0); box.x1 = Math.max(box.x1, x1); box.z0 = Math.min(box.z0, z0); box.z1 = Math.max(box.z1, z1);
      for (let gx = Math.floor(x0 / GC); gx <= Math.floor(x1 / GC); gx++) for (let gz = Math.floor(z0 / GC); gz <= Math.floor(z1 / GC); gz++) {
        const k = gx * 4096 + gz; let L = cells.get(k); if (!L) cells.set(k, (L = [])); L.push(t);
      }
    }
  });
  return { cells, tris, box };
}
// the heights where the body crosses the vertical line through (x, z), lowest first
function surfaces(G, x, z) {
  const L = G.cells.get(Math.floor(x / GC) * 4096 + Math.floor(z / GC)), T = G.tris, out = [];
  if (!L) return out;
  for (const t of L) {
    const ax = T[t], az = T[t + 2], bx = T[t + 3], bz = T[t + 5], cx = T[t + 6], cz = T[t + 8];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, k = 1 - u - w;
    if (u < -1e-6 || w < -1e-6 || k < -1e-6) continue;
    out.push(u * T[t + 1] + w * T[t + 4] + k * T[t + 7]);
  }
  return out.sort((p, q) => p - q);
}
function underside(key, src) {
  if (archRoom.has(key)) return;
  const wheels = [];
  for (const c of src.children) {
    const part = c.name.split('__')[1] || c.name;
    if (part.startsWith('w_') && !c.children.length) { const r = Math.max(KART_KEYS.has(key) ? 0.1 : 0.2, c.position.y); wheels.push({ x: c.position.x, y: c.position.y, z: c.position.z, r, hw: wheelHalfW(key, r), front: part.includes('F') }); }
  }
  if (!wheels.length || key === 'monster') { archRoom.set(key, Infinity); return; } // (the monster truck's body rides 95 cm up on its own wheels)
  const G = bodyGrid(src);
  // arches: from the top of each tyre (across its tread, along its front and back) up to the first skin above it
  // (the wheel-well liner or arch roof, else the wing, the quarter panel, a bed floor). The liners sit ~5.5 cm over
  // the tyres; a low car whose wings come down past its tyre tops (the roof of the arch under the shoulder line) gets
  // no travel at all, so a bump never pushes the tyre up through it. Never more than 5 cm.
  let room = Infinity;
  for (const w of wheels) for (const fx of [-0.6, -0.3, 0, 0.3, 0.6]) for (const fz of [-0.6, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6]) {
    const x = w.x + fx * w.hw, dz = fz * w.r, top = w.y + Math.sqrt(w.r * w.r - dz * dz);
    const hit = surfaces(G, x, w.z + dz).find((s) => s > w.y + w.r * 0.3);
    if (hit !== undefined && hit > w.y + w.r * 0.3) room = Math.min(room, hit - top);
  }
  archRoom.set(key, Math.max(0, Math.min(0.05, room - 0.015))); // (a margin for the skin between the samples)
  if (NO_PAN.has(key)) return;
  // the pan: 20 cm cells wherever the body is overhead at every corner, clear of the tyres (the front ones as they steer)
  const C = 0.2, B = G.box, cells = [];
  const clear = (x0, x1, z0, z1) => wheels.every((w) => { const m = w.hw + (w.front ? 0.17 : 0.05); return x1 < w.x - m || x0 > w.x + m || z1 < w.z - w.r - 0.07 || z0 > w.z + w.r + 0.07; });
  for (let x0 = B.x0 + 0.02; x0 + C <= B.x1 - 0.02 + 1e-6; x0 += C) for (let z0 = B.z0 + 0.02; z0 + C <= B.z1 - 0.02 + 1e-6; z0 += C) {
    const x1 = x0 + C, z1 = z0 + C;
    if (!clear(x0, x1, z0, z1)) continue;
    let lo = Infinity;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) { const s = surfaces(G, x, z); if (!s.length) { lo = -Infinity; break; } lo = Math.min(lo, s[0]); }
    if (lo > -Infinity) cells.push([x0, x1, z0, z1, lo]);
  }
  if (cells.length < 6) return;
  const lows = cells.map((c) => c[4]).sort((p, q) => p - q);
  const y = Math.max(0.1, lows[Math.floor(lows.length * 0.45)] - 0.02);
  const pan = [];
  const zf = Math.max(...wheels.map((w) => w.z)), zb = Math.min(...wheels.map((w) => w.z));
  // (only between the axles and 30 cm past them: further out, under a bumper that curves up, it showed as a flat grey
  // plate behind the car; Dain 2026-12-19)
  for (const [x0, x1, z0, z1, lo] of cells) if (lo >= y + 0.005 && z0 > zb - 0.3 && z1 < zf + 0.3) pan.push([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z0], [x1, y, z1], [x0, y, z1], [x0, y, z0], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1]); // (both ways: from above it's the floor seen through a pickup's bed or the windows)
  if (pan.length < 72) return;
  // (no axle beams, pipes or silencer since 2026-12-19: from behind they showed as black bars hanging under the bumper;
  // the tailpipes are the model's own tips, cars.py)
  const add = (part, tris, mat) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(tris.length * 3);
    tris.forEach((p, i) => pos.set(p, i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
    const holder = new THREE.Object3D(); holder.name = `${key}__${part}`;
    for (const d of ['hi', 'lo']) { const m = new THREE.Mesh(g, mat); m.name = `${key}__${part}_${d}`; holder.add(m); }
    src.add(holder);
  };
  add('underpan', pan, new THREE.MeshBasicMaterial({ name: 'under' }));
}
// The shared wheel is open on its inner side: from under the car you saw straight through the hub. A dark backing
// disc (both ways round) goes into each tyre mesh, so it costs no extra draws.
function wheelBacks(wheel) {
  wheel.traverse((m) => {
    if (!m.isMesh || m.material?.name !== 'tire' || m.userData.backed) return;
    m.userData.backed = true;
    let lo = false; for (let o = m; o; o = o.parent) if (LO_NAME.test(o.name)) lo = true;
    const x = lo ? -0.096 : -0.086, r = lo ? 0.216 : 0.21, n = lo ? 12 : 24, tris = [];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, c = [x, 0, 0], p = [x, Math.cos(a0) * r, Math.sin(a0) * r], q = [x, Math.cos(a1) * r, Math.sin(a1) * r];
      tris.push(c, p, q, c, q, p);
    }
    appendTris(m, tris);
  });
}
// add triangles (points in the mesh's own space) to a mesh's geometry, keeping its attributes (made up for the new ones)
function appendTris(m, tris) {
  const g = m.geometry, n0 = g.attributes.position.count, n1 = tris.length, out = new THREE.BufferGeometry();
  const extra = new THREE.BufferGeometry(); extra.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3)); extra.computeVertexNormals();
  for (const name of Object.keys(g.attributes)) {
    const A = g.attributes[name], E = extra.attributes[name], k = A.itemSize, arr = new Float32Array((n0 + n1) * k), get = [A.getX, A.getY, A.getZ, A.getW];
    for (let i = 0; i < n0; i++) for (let j = 0; j < k; j++) arr[i * k + j] = get[j].call(A, i);
    for (let i = 0; i < n1; i++) for (let j = 0; j < k; j++) arr[(n0 + i) * k + j] = E ? E.array[i * k + j] : arr[j];
    out.setAttribute(name, new THREE.BufferAttribute(arr, k));
  }
  const idx = [];
  if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i)); else for (let i = 0; i < n0; i++) idx.push(i);
  for (let i = 0; i < n1; i++) idx.push(n0 + i);
  out.setIndex(idx);
  m.geometry = out;
}

// ---------- build one vehicle mesh ----------
// the once-per-type set-up (underside, car space) done ahead, behind the loading screen, so the first car of a type
// doesn't cost a frame when it turns up on the street
export function warmCarType(ti) {
  const t = templates(); if (!t) return false;
  const key = KEYS[ti], src = t.types.get(key); if (!src || src.userData.carSpace) return false;
  src.userData.carSpace = true; underside(key, src); carSpace(src);
  return true;
}
export const carTypeCount = () => KEYS.length;
export function buildCarMesh(ti, color, opts = {}) {
  const t = templates(); if (!t) return null;
  const key = KEYS[ti], src = t.types.get(key); if (!src) return null;
  if (!DECAL.map) DECAL.map = decals();
  const dirt = key === 'beater' ? 3 : opts.dirt ?? 0; // (the rust bucket is never clean)
  if (FIXED[key] !== undefined) color = FIXED[key]; // (police: black and white)
  if (!src.userData.carSpace) { src.userData.carSpace = true; underside(key, src); carSpace(src); }
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const root = src.clone(true);
  root.position.set(0, 0, 0);
  body.add(root);
  const parts = { model: true, wheels: [], seats: {}, lamps: { head: [], tail: [] }, exhaust: [], meshes: [], lampMeshes: [], glass: [], key, parts: {} };
  const glassMat = GLASS; // replaced by a per-car copy the first time it cracks
  parts.glassMat = glassMat;
  const p1 = MIL_KEYS.has(key) ? milPaint(color) : paintMaterial(color, dirt), p2 = paintMaterial(SECOND[key] ?? 0xdcdcd8, dirt);
  for (const c of [...root.children]) {
    const part = c.name.split('__')[1] || c.name;
    if (!c.isMesh && !c.isGroup && c.children.length === 0) {
      // empties: wheels, seats, lamps
      const p = c.position;
      if (part.startsWith('w_')) parts.wheels.push(makeWheel(t.wheels[WHEEL_OF[key]] || t.wheel, p, part, key, src.children.some((o) => o !== c && /(^|__)w_/.test(o.name) && Math.abs(o.position.z - p.z) < 0.02 && o.position.x * p.x > 0 && Math.abs(o.position.x) > Math.abs(p.x) + 0.05)));
      else if (part.startsWith('seat_')) parts.seats[part.slice(5)] = p.clone();
      else if (part.startsWith('lamp_head')) parts.lamps.head.push([p.x, p.y, p.z]);
      else if (part.startsWith('lamp_tail')) parts.lamps.tail.push([p.x, p.y, p.z]);
      else if (part.startsWith('exh_')) parts.exhaust.push([p.x, p.y, p.z]); // tailpipe tips (vehfx: smoke, backfire flames)
      root.remove(c);
      continue;
    }
    parts.parts[part] = c;
    c.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = false;
      const n = m.material.name; m.userData.mn = n; // template material name (LodSwitch's merged far model groups by it)
      if (n === 'paint') m.material = p1;
      else if (n === 'paint2') m.material = p2;
      else if (n === 'glass') { m.material = glassMat; parts.glass.push(m); m.castShadow = false; m.renderOrder = 2; }
      else if (n === 'lamp_head') { m.material = LAMP.headOff; parts.lampMeshes.push([m, 'head']); }
      else if (n === 'lamp_tail') { m.material = LAMP.tailOff; parts.lampMeshes.push([m, 'tail']); }
      else if (n === 'lamp_rev') { m.material = LAMP.revOff; parts.lampMeshes.push([m, 'rev']); }
      else if (n === 'lamp_drl') { m.material = LAMP.revOff; parts.lampMeshes.push([m, 'drl']); }
      else if (n === 'decal' || n === 'plate') m.material = DECAL;
      else if (n === 'decal2') { if (!DECAL2.map) DECAL2.map = decals2(); m.material = DECAL2; }
      else if (n === 'decal3') { if (!DECAL3.map) DECAL3.map = decals3(); m.material = DECAL3; m.castShadow = false; }
      else { const sm = stockMaterial(n); if (sm) m.material = sm; if (n === 'interior' || n === 'under') m.castShadow = false; }
      twoSided(m.material, n);
      // small bits inside the body's own shadow (lamps, plates, chrome) skip the shadow pass: a draw call each, per car
      if (SHADOWLESS.has(n)) m.castShadow = false;
      parts.meshes.push(m);
    });
  }
  for (const w of parts.wheels) body.add(w);
  // the monster truck shares the pickup's body, whose bed floor is only drawn from above where the underside pan
  // (skipped for the monster: its body rides up on its own wheels) hides the gaps beside the wheel tubs; seen from
  // its raised height you looked straight through to the ground. A solid floor plate closes the bed (Dain, 2026-12-17).
  if (key === 'monster' && parts.parts.body) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.08, 1.82), stockMaterial('trim') || new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.8 }));
    plate.name = 'bedfloor'; plate.userData.mn = 'trim'; plate.position.set(0, 0.88, -1.93); plate.castShadow = true;
    parts.parts.body.add(plate); parts.meshes.push(plate);
  }
  const sw = lodSwitch(g); if (sw) { g.add(sw); parts.lod = sw; setupMerged(sw, g, body, key); if (sw.mg) { sw.mg.warm = !!opts.warm; tplHold(key); } }
  const P = parts.parts;
  parts.hood = P.hood; parts.trunk = P.trunk; parts.bumpF = P.bumpF; parts.bumpR = P.bumpR;
  parts.doorL = P.doorL; parts.doorR = P.doorR; parts.doorL2 = P.doorL2; parts.doorR2 = P.doorR2;
  if (key === 'monster') { for (const c of root.children) c.position.y += 0.95; for (const w of parts.wheels) { w.scale.set(w.scale.x * 2, w.scale.y * 2.3, w.scale.z * 2.3); w.position.y = 0.95; w.position.x *= 1.5; } for (const k in parts.seats) parts.seats[k].y += 0.95; for (const e of [...parts.exhaust, ...parts.lamps.head, ...parts.lamps.tail]) e[1] += 0.95; }
  if (P.rotor) g.userData.rotor = P.rotor;
  if (P.tailrotor) g.userData.tailrotor = P.tailrotor; // (spun about its own x axis: main.js)
  // light bars (police, ambulance, fire) get flare spots on the roof
  if (POLICE_KEYS.has(key) || key === 'ambulance' || key === 'fire') {
    const box = new THREE.Box3().setFromObject(P.cabin || P.body || root);
    const y = box.max.y + 0.12, z = POLICE_KEYS.has(key) ? (box.min.z + box.max.z) / 2 : box.max.z - 0.35;
    g.userData.lights = [{ color: { setHex() {} } }, { color: { setHex() {} } }]; // the old light-bar API (now drawn by carlights.js)
    parts.lamps.bar = [[0.35, y, z], [-0.35, y, z]];
  }
  if (key !== 'monster') lensBoxes(root, parts, key);
  // a stand-in for the old "driver head" (people are seated in cars by main.js now)
  const head = new THREE.Object3D(); head.visible = false; body.add(head);
  g.userData.driverHead = head;
  parts.noSteer = BIKE_KEYS.has(key);
  parts.steerMax = STEER_MAX[key] ?? Infinity;
  parts.room = archRoom.get(key) ?? Infinity; // (carmods: how low the suspension can go; animateWheels: how far a bump pushes a wheel up)
  g.userData.body = body;
  g.userData.parts = parts;
  g.userData.lamps = { head: parts.lamps.head, tail: parts.lamps.tail, rev: parts.lamps.rev || null, bar: parts.lamps.bar || null, size: ti === 4 || ti === 5 || ['dirtbike', 'atv', 'golfcart', 'jetski', 'gokart', 'cruiser', 'sportbike', 'keitruck'].includes(key) ? 0.9 : 1.25 };
  return g;
}
// Where each lamp's glass really is and how big: the lamp empties are only roughly there. Every lamp becomes
// [x, y, z of its face, half width, half height], measured once per type; the reverse lamps get spots of their own.
const lensCache = new Map();
function lensBoxes(root, parts, key) {
  let C = lensCache.get(key);
  if (!C) {
    C = {}; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), p = new THREE.Vector3(), P = {};
    for (const [o, kind] of parts.lampMeshes) { const a = o.geometry?.attributes.position; if (!a) continue; m.multiplyMatrices(inv, o.matrixWorld); const L = P[kind] || (P[kind] = []); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m); L.push([p.x, p.y, p.z]); } }
    const box = (pts, back) => { let a = 9, b = -9, c = 9, d = -9, z = back ? 99 : -99; for (const [x, y, w] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); z = back ? Math.min(z, w) : Math.max(z, w); } return [(a + b) / 2, (c + d) / 2, z, Math.min(0.45, (b - a) / 2), Math.min(0.25, (d - c) / 2)]; };
    for (const kind of ['head', 'tail']) {
      const A = parts.lamps[kind], pts = P[kind]; if (!pts) continue;
      C[kind] = A.map((l) => { // the glass nearest this lamp (a strip right across the car is split between the two)
        const near = pts.filter((q) => Math.abs(q[2] - l[2]) < 0.45 && Math.abs(q[1] - l[1]) < 0.3 && Math.abs(q[0] - l[0]) < 0.5 && A.every((o) => o === l || Math.hypot(q[0] - l[0], q[1] - l[1]) <= Math.hypot(q[0] - o[0], q[1] - o[1])));
        return near.length > 2 ? box(near, kind === 'tail') : l;
      });
    }
    if (P.rev) { const l = P.rev.filter((q) => q[0] > 0.02), r = P.rev.filter((q) => q[0] < -0.02); C.rev = [l, r].filter((q) => q.length > 2).map((q) => box(q, true)); if (!C.rev.length) C.rev = null; }
    lensCache.set(key, C);
  }
  if (C.head) parts.lamps.head = C.head; if (C.tail) parts.lamps.tail = C.tail; if (C.rev) parts.lamps.rev = C.rev;
}
// The car files mark every material double-sided (cars.py's panels are single sheets: a wing, a door skin, a bed
// side, the inside of a wheel arch), but the game swaps them for its own materials, which drew one side only, so a
// panel seen from behind (through a window, under a wheel arch, inside a bed or a van's open back) vanished and you
// saw straight through the car. Opaque car materials draw both sides again (decals and glass stay one-sided).
const ONE_SIDED = new Set(['glass', 'decal', 'decal2', 'decal3', 'plate', 'under']);
function twoSided(mt, n) {
  if (!mt || mt.transparent || mt.side === THREE.DoubleSide || ONE_SIDED.has(n)) return;
  mt.side = THREE.DoubleSide; mt.needsUpdate = true;
}
const SHADOWLESS = new Set(['lamp_head', 'lamp_tail', 'lamp_rev', 'lamp_drl', 'lamp_amber', 'decal', 'plate', 'chrome', 'rim', 'caliper', 'under']);
function makeWheel(src, p, part, key, inner) {
  const w = new THREE.Group(); // steering pivot
  const spin = src.clone(true); spin.userData.kind = src.name; spin.position.set(0, 0, 0);
  // the inner tyre of a pair sits behind the outer one: the plain wheel does (2,000 triangles less each)
  if (inner) { const h = spin.children.find((c) => /_hi$/.test(c.name)), l = spin.children.find((c) => /_lo$/.test(c.name)); if (h && l) { spin.remove(h); l.name = src.name + '_inner'; l.visible = true; } }
  w.add(spin); w.userData.spin = spin;
  const r = Math.max(KART_KEYS.has(key) ? 0.1 : 0.2, p.y);
  let sx = r / WHEEL_R, sw = sx;
  if (BIKE_KEYS.has(key)) sw = 0.4;
  else if (KART_KEYS.has(key)) sw = sx * 2.2; // (kart slicks: about as wide as they are tall)
  else if (BIG_WHEELS.has(key)) sw = sx * 0.95;
  else if (FARM_KEYS.has(key)) sw = sx * (p.y > 0.7 ? 0.85 : 0.8); // (big, but not as wide as they are tall)
  // the rim's face is modelled on +x (the car's left); right-side wheels are mirrored so it faces out
  spin.scale.set(p.x < -0.01 ? -sw : sw, sx, sx);
  w.position.copy(p);
  // brake caliper: steers with the wheel but doesn't spin
  const cal = spin.children.find((c) => /^caliper/.test(c.name));
  if (cal) { spin.remove(cal); cal.scale.multiply(spin.scale); cal.userData.caliper = true; w.add(cal); }
  w.userData.front = part.includes('F');
  w.userData.r = r;
  spin.traverse((m) => { if (!m.isMesh) return; const n = m.material?.name; m.castShadow = !SHADOWLESS.has(n); const sm = stockMaterial(n); if (sm) m.material = sm; twoSided(m.material, n); }); // the tyre's shadow covers the rim
  if (cal) { const sm = stockMaterial('caliper'); if (sm) cal.material = sm; }
  if (FARM_KEYS.has(key)) spin.traverse((m) => { if (m.isMesh && m.material?.name === 'rim') m.material = stockMaterial('implement'); }); // Doe yellow wheels
  if (MIL_KEYS.has(key)) spin.traverse((m) => { if (m.isMesh && m.material?.name === 'rim') m.material = MIL_RIM; });
  if (CHROME_RIMS.has(key)) { const ch = stockMaterial('chrome'); spin.traverse((m) => { if (m.isMesh && m.material?.name === 'rim') m.material = ch; }); }
  return w;
}

// headlights / tail lamps glow when the lights are on, brighter when braking (swapped per car only when it changes)
export function setCarLamps(v, on, braking, reversing = false) {
  const P = v.mesh.userData.parts; if (!P || !P.lampMeshes) return;
  const hs = on ? 1 : 0, ts = braking ? 2 : on ? 1 : 0, rs = reversing && !v.brokenTail ? 1 : 0, st = hs * 3 + ts + rs * 9;
  if (P.lampState === st) return;
  P.lampState = st;
  const tail = v.brokenTail ? LAMP.tailOff : [LAMP.tailOff, LAMP.tailOn, LAMP.tailBrake][ts];
  for (const [m, kind] of P.lampMeshes) m.material = kind === 'head' ? (hs && !v.brokenHead ? LAMP.headOn : LAMP.headOff) : kind === 'rev' ? (rs ? LAMP.revOn : LAMP.revOff) : kind === 'drl' ? (hs && !v.brokenHead ? LAMP.drlOn : LAMP.revOff) : tail;
}

// spin the wheels and turn the front ones. The models face +z with their left side on +x, so a positive rotation.y turns
// a wheel left, the same sign as a left turn (+steer, +yaw: vehicles.js). (Before 2026-12-10 the driven car's wheels
// turned the wrong way: -steerIn.)
// ground(x, z, y): pass the world's ground height for a car near the camera, and each wheel follows the road under
// itself (a crown, a dip, the change of slope at the top of a hill) instead of the body's average plane.
export function animateWheels(v, dt, ground = null) {
  const P = v.mesh.userData.parts; if (!P || !P.model) return;
  const yawRate = v.prevH === undefined ? 0 : ((v.h - v.prevH + Math.PI * 3) % (Math.PI * 2) - Math.PI) / Math.max(dt, 1e-3);
  v.prevH = v.h;
  const sp = v.speed || 0;
  const steer = v.steerIn !== undefined && v.steerIn !== null ? v.steerIn * 0.5 : Math.max(-0.5, Math.min(0.5, yawRate * v.T.len * 0.5 / Math.max(2, Math.abs(sp)) * Math.sign(sp || 1)));
  v.steerVis = (v.steerVis || 0) + (steer - (v.steerVis || 0)) * Math.min(1, dt * 8);
  // a bump pushes the wheels up into the arches only as far as the room left over a lowered body (a bump stop)
  // What's left above the tyres: the arch gap carmods.js measured (P.gap, falling back to P.room) less however far the
  // body was lowered (P.drop). A lowered car used to keep 3 cm of travel at least, on top of a drop that had already
  // used up the gap, so a bump, a lean or a kerb pushed the tyre up through the wing (Dain, 2026-12-19).
  const room = Math.max(0, (P.gap ?? P.room) - (P.drop || 0)); // (Infinity: no arches)
  if (room < Infinity) { const stop = -Math.min(0.03, room); if ((v.sy || 0) < stop) v.sy = stop; }
  // The springs lean, dive and squat the body (v.sr roll, v.sp pitch, v.sy heave) and the wheels hang off the body, so
  // a lean used to push the outside tyres into the road and lift the inside ones off it. Each wheel now moves the other
  // way in the body by as much, so it stays on the road and the body moves over it (up into the arch only as far as
  // the arch has room). Tipping over (fr / fp) and flying don't count: then the wheels do leave the ground.
  const car = !v.T.bike && !v.T.boat && !v.T.heli && !v.T.plane, air = v.air > 0 || v.upset;
  const sr = car && !air ? v.sr || 0 : 0, spp = car && !air ? v.sp || 0 : 0, sy = v.sy || 0;
  const upMax = room < Infinity ? Math.min(0.14, room) : 0.14;
  const probe = ground && car && !air && v.y !== undefined, ch = Math.cos(v.h), sh = Math.sin(v.h), gp = v.gp || 0, gr = v.gr || 0;
  for (const w of P.wheels) {
    if (w.userData.y0 === undefined) w.userData.y0 = w.position.y;
    let dy = -sy + w.position.z * spp - w.position.x * sr;
    if (probe) { // the road right under this tyre, against where the body's plane puts it
      const wx = v.x + sh * w.position.z + ch * w.position.x, wz = v.z + ch * w.position.z - sh * w.position.x;
      const want = ground(wx, wz, v.y + 1) - (v.y - w.position.z * gp + w.position.x * gr);
      const d = Math.abs(want) < 0.4 ? want : 0; // (a ledge or a wall foot isn't something the wheel drops onto)
      w.userData.gd = (w.userData.gd || 0) + (d - (w.userData.gd || 0)) * Math.min(1, dt * 14);
      dy += w.userData.gd;
    } else if (w.userData.gd) w.userData.gd = 0;
    w.position.y = w.userData.y0 + Math.max(-0.16, Math.min(upMax, dy)); // wheels stay on the road while the body moves on its springs
    if (car) { w.rotation.x = -spp; w.rotation.z = -sr; } // (and stay upright on it)
    w.userData.spin.rotation.x += (sp * dt) / w.userData.r;
    if (w.userData.front && !P.noSteer) w.rotation.y = Math.max(-P.steerMax, Math.min(P.steerMax, v.steerVis)); // (a bike's fork is part of its frame: its wheel stays straight rather than turn through the fork legs)
  }
}

// ---------- damage: dents, a crumpled hood ----------
// A dented mesh gets its own copy of the geometry plus the factory positions / normals, so repair can undo it.
// freeCarMesh: when a car goes for good, those copies are freed (they stayed on the GPU for every dented car before).
export function freeCarMesh(root) { if (root) forgetDents(root); root?.traverse((o) => { if (o.userData.own) o.geometry.dispose(); const mg = o.isLOD && o.mg; if (mg && !mg.freed) { mg.freed = true; tplFree(mg.key, mg.warm); } }); for (const v of dentedCars) if (v.mesh === root) dentedCars.delete(v); }
const dentedCars = new Set();
function pruneDented() { for (const v of dentedCars) if (!v.mesh || !v.mesh.parent || v.exploded) dentedCars.delete(v); }
function own(m) {
  if (m.userData.pos0) return;
  const g0 = m.geometry; // (the shared model's own arrays are the factory shape: never written to, so no second copy)
  m.geometry = g0.clone(); m.userData.own = true;
  m.userData.pos0 = g0.attributes.position.array;
  if (g0.attributes.normal) m.userData.nrm0 = g0.attributes.normal.array;
}
// The bent mesh's normals. The factory ones come from the body's own surface (smooth across the panels' many separate
// corners), so only the turn the bend gave each triangle's corners is added to them: a dent never shows as facets, and
// metal nothing touched keeps its exact shine.
let fA = new Float32Array(0), fB = new Float32Array(0);
function faceNormals(ix, a, n, out) {
  out.fill(0, 0, n * 3);
  const N = ix ? ix.length : n;
  for (let t = 0; t < N; t += 3) {
    const p = (ix ? ix[t] : t) * 3, q = (ix ? ix[t + 1] : t + 1) * 3, r = (ix ? ix[t + 2] : t + 2) * 3;
    const ux = a[q] - a[p], uy = a[q + 1] - a[p + 1], uz = a[q + 2] - a[p + 2], vx = a[r] - a[p], vy = a[r + 1] - a[p + 1], vz = a[r + 2] - a[p + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[p] += x; out[p + 1] += y; out[p + 2] += z; out[q] += x; out[q + 1] += y; out[q + 2] += z; out[r] += x; out[r + 1] += y; out[r + 2] += z;
  }
}
function bentNormals(m) {
  const g = m.geometry, N = g.attributes.normal, n0 = m.userData.nrm0, o = m.userData.pos0, a = g.attributes.position.array, n = g.attributes.position.count;
  if (!N || !n0) { g.computeVertexNormals(); return; }
  if (fA.length < n * 3) { fA = new Float32Array(n * 3); fB = new Float32Array(n * 3); }
  const ix = g.index ? g.index.array : null, nn = N.array, st = N.isInterleavedBufferAttribute ? 3 : nn.length / n;
  const q = nn instanceof Int8Array ? 127 : nn instanceof Int16Array ? 32767 : 1;
  faceNormals(ix, o, n, fA); faceNormals(ix, a, n, fB);
  for (let i = 0; i < n; i++) {
    const j = i * 3, k = i * st;
    const l0 = Math.hypot(fA[j], fA[j + 1], fA[j + 2]) || 1, l1 = Math.hypot(fB[j], fB[j + 1], fB[j + 2]) || 1;
    const x = n0[k] / q + fB[j] / l1 - fA[j] / l0, y = n0[k + 1] / q + fB[j + 1] / l1 - fA[j + 1] / l0, z = n0[k + 2] / q + fB[j + 2] / l1 - fA[j + 2] / l0;
    const l = q / (Math.hypot(x, y, z) || 1);
    nn[k] = x * l; nn[k + 1] = y * l; nn[k + 2] = z * l;
  }
  N.needsUpdate = true;
}
// Uneven metal: a smooth bumpiness by place on the car. Corners that share a spot (every panel edge has several) always
// get the same push, so a dent can't pull a seam open.
const bumpy = (x, y, z) => 1 + 0.14 * Math.sin(x * 9.1 + z * 5.3 + 1.7) + 0.12 * Math.sin(y * 11.3 - z * 8.7 + x * 3.1);
const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
const MAX_DENT = 0.16; // no point sinks further than this from where it started, however many hits (deeper turned
// thin panels inside out, so you saw through the car)
const toRoot = new THREE.Matrix4(), wv = new THREE.Vector3();
// over or beside a wheel: the closer the panel's factory spot is to the tyre, the less it gives (0..1)
function wheelRoom(wheels, p) {
  let k = 1;
  for (const w of wheels) {
    if (Math.abs(p.x) < Math.abs(w.x) - 0.45 || Math.sign(p.x) !== Math.sign(w.x)) continue;
    const gap = Math.hypot(p.y - w.y, p.z - w.z) - w.r;
    if (gap < 0.3) k *= Math.max(0, gap - 0.04) / 0.26;
  }
  return k;
}
// push vertices of every panel near car-local point (lx, ly, lz) inward along (nx, ny, nz), with falloff.
// The bending is spread over the next few frames (dentTick, DENT_MS of each): a car is a hundred thousand corners, and
// bending the lot in the frame of the hit was the stutter in every crash (Dain, 2026-12-23).
const DENT_MS = 2, bends = []; // bends: { v, m, hits: [[lx, ly, lz, nx, ny, nz, depth, radius], ...] }, a panel each
export function dent(v, lx, ly, lz, nx, nz, depth, radius = 1.0, ny = -0.15) {
  const P = v.mesh.userData.parts; if (!P || !P.model) return;
  // each dented car keeps its own copy of the panels: only so many at once (fewest on Low)
  if (!P.dented) { pruneDented(); if (dentedCars.size >= dentCap) return; P.dented = true; dentedCars.add(v); }
  const hit = [lx, ly, lz, nx, ny, nz, depth, radius];
  for (const m of P.meshes) { // (the cabin's lining and seats give way with the metal: left alone they came through it)
    if (!m.parent) continue;
    const j = bends.find((q) => q.m === m); if (j) j.hits.push(hit); else bends.push({ v, m, hits: [hit] });
  }
}
export const forgetDents = (root) => { for (let i = bends.length - 1; i >= 0; i--) if (bends[i].v.mesh === root) bends.splice(i, 1); };
const rootInv = new THREE.Matrix4();
// once a frame (main.js): the panels waiting to be bent, as many as fit in the time
export function dentTick(ms = DENT_MS) {
  if (!bends.length) return;
  const t0 = performance.now(); let car = null, wheels = null, root = null, n = 0;
  while (n < bends.length && (n === 0 || performance.now() - t0 < ms)) {
    const { v, m, hits } = bends[n++];
    if (car !== v) {
      car = v; root = v.mesh?.userData.body?.children[0]; if (!root || !v.mesh.userData.parts?.wheels) { car = root = null; continue; } root.updateWorldMatrix(true, true);
      // the wheels in the body's frame: a wing over a tyre is only pushed in as far as it stays clear of it
      rootInv.copy(root.matrixWorld).invert();
      wheels = v.mesh.userData.parts.wheels.filter((w) => w.userData.r).map((w) => { w.getWorldPosition(wv).applyMatrix4(rootInv); return { x: wv.x, y: wv.y, z: wv.z, r: w.userData.r }; });
    }
    let on = m; while (on && on !== root) on = on.parent; // (knocked off since: it flies as it is)
    if (on) bendMesh(m, root, wheels, hits);
  }
  bends.splice(0, n);
}
function bendMesh(m, root, wheels, hits) {
  let moved = false;
  toRoot.multiplyMatrices(rootInv, m.matrixWorld);
  for (const [lx, ly, lz, nx, ny, nz, depth, radius] of hits) {
    tmp.set(lx, ly, lz); root.localToWorld(tmp); m.worldToLocal(tmp);
    dir.set(lx + nx, ly + ny, lz + nz); root.localToWorld(dir); m.worldToLocal(dir); dir.sub(tmp).normalize(); // push direction in this mesh's frame
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.center.distanceTo(tmp) > g.boundingSphere.radius + radius) continue;
    const small = g.boundingSphere.radius < 0.3 && m.userData.mn !== 'plate'; // (mirrors, handles, lamps: bent they'd only smear, so they move in whole with the metal round them; a plate bends)
    own(m);
    const pos = m.geometry.attributes.position, a = pos.array, o = m.userData.pos0, r2 = radius * radius;
    if (small) {
      const c = m.geometry.boundingSphere?.center || g.boundingSphere.center, S = m.userData.shift || (m.userData.shift = [0, 0, 0]);
      const cx = c.x + S[0] - tmp.x, cy = c.y + S[1] - tmp.y, cz = c.z + S[2] - tmp.z, d2 = cx * cx + cy * cy * 0.6 + cz * cz; if (d2 > r2) continue;
      wv.copy(c).applyMatrix4(toRoot);
      const k = (1 - d2 / r2) * depth * bumpy(wv.x, wv.y, wv.z) * wheelRoom(wheels, wv);
      S[0] += dir.x * k; S[1] += dir.y * k; S[2] += dir.z * k;
      const e = Math.hypot(S[0], S[1], S[2]); if (e > MAX_DENT) for (let q = 0; q < 3; q++) S[q] *= MAX_DENT / e;
      for (let i = 0; i < a.length; i++) a[i] = o[i] + S[i % 3];
      pos.needsUpdate = true; continue;
    }
    for (let i = 0; i < pos.count; i++) {
      const i3 = i * 3, dx = a[i3] - tmp.x, dy = a[i3 + 1] - tmp.y, dz = a[i3 + 2] - tmp.z, d2 = dx * dx + dy * dy * 0.6 + dz * dz;
      if (d2 > r2) continue;
      let k = (1 - d2 / r2) * depth;
      wv.set(o[i3], o[i3 + 1], o[i3 + 2]).applyMatrix4(toRoot);
      k *= bumpy(wv.x, wv.y, wv.z);
      k *= wheelRoom(wheels, wv);
      if (k <= 0) continue;
      let ex = a[i3] + dir.x * k - o[i3], ey = a[i3 + 1] + dir.y * k - o[i3 + 1], ez = a[i3 + 2] + dir.z * k - o[i3 + 2];
      const e = Math.hypot(ex, ey, ez);
      if (e > MAX_DENT) { const c = MAX_DENT / e; ex *= c; ey *= c; ez *= c; }
      a[i3] = o[i3] + ex; a[i3 + 1] = o[i3 + 1] + ey; a[i3 + 2] = o[i3 + 2] + ez;
      moved = true;
    }
  }
  if (moved) { m.geometry.attributes.position.needsUpdate = true; bentNormals(m); }
}
// A crashed car for the loading screen's shader warm-up (hub/graphics.js): its panels on their own, cracked glass,
// scraped paint. A player's first crash used to compile these in the middle of it.
export function crashedCar(ti) {
  const m = buildCarMesh(ti, 0x808080, { warm: true }); if (!m) return null;
  const P = m.userData.parts; if (!P?.model) return m;
  const v = { mesh: m, T: { len: 4.6, wid: 1.9 }, dz: { f: 40, b: 40, l: 40, r: 40 } };
  for (const q of P.meshes) own(q);
  scuffCar(v); for (const q of P.glass) q.material = CRACKED();
  return m;
}
// Dents from the damage each side has taken (v.dz), for the hits this screen didn't see itself (other players' cars,
// a car that was out of sight): a few dents spread along that side, placed from the car's id so they don't jump about.
// damageZone counts the dents it makes itself in parts.dentZ, so a local hit isn't dented twice.
const h01 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
export function syncDents(v) {
  const P = v.mesh.userData.parts; if (!P || !P.model || v.T.heli || v.T.boat || v.T.bike || v.T.mil || !v.mesh.visible || !v.dz) return;
  const sum = v.dz.f + v.dz.b + v.dz.l + v.dz.r; if (sum === P.dzSeen) return;
  P.dzSeen = sum;
  const D = P.dentZ || (P.dentZ = { f: 0, b: 0, l: 0, r: 0 }), L = v.T.len, Wd = v.T.wid;
  for (const z of ['f', 'b', 'l', 'r']) {
    if ((v.dz[z] || 0) < D[z]) D[z] = v.dz[z] || 0; // (repaired)
    for (let n = 0; n < 3 && (v.dz[z] || 0) - D[z] >= 6; n++) {
      const step = Math.min((v.dz[z] || 0) - D[z], 30), k = String(v.id) + z + Math.round(D[z]), a = h01(k) - 0.5, b = h01(k + 'y');
      const depth = Math.min(0.2, step * 0.006), rad = 0.75 + Math.min(0.5, step * 0.015), ly = 0.45 + b * 0.4;
      if (z === 'f') dent(v, a * Wd * 0.7, ly, L / 2 - 0.1, 0, -1, depth, rad * 0.9);
      else if (z === 'b') dent(v, a * Wd * 0.7, ly, -L / 2 + 0.1, 0, 1, depth, rad * 0.9);
      else dent(v, (z === 'l' ? 1 : -1) * (Wd / 2 - 0.05), ly, a * L * 0.6, z === 'l' ? -1 : 1, 0, depth, rad);
      D[z] += step;
    }
  }
}
// Scrapes and soot on the paint where it was hit (see scuffPaint): from about a third of the way to a crumpled side.
export function scuffCar(v) {
  const P = v.mesh.userData.parts; if (!P || !P.model || !v.dz) return;
  const k = (z) => Math.min(1, Math.max(0, (v.dz[z] - 6) / 35));
  const f = k('f'), b = k('b'), l = k('l'), r = k('r');
  if (f + b + l + r <= 0) return;
  for (const m of P.meshes) {
    const mt = m.material, src = mt && (mt.userData.scuffOf || (mt.userData.u && PAINTS.has(mt) ? mt : null));
    if (src) m.material = scuffPaint(v, src, f, b, l, r);
  }
}
// back to the shared paint (repair)
export function unScuff(v) {
  const P = v.mesh.userData.parts; if (!P || !v.scuffMats) return;
  v.mesh.userData.body.traverse((m) => { if (m.isMesh && m.material?.userData?.scuffOf) m.material = m.material.userData.scuffOf; });
  dropScuff(v);
}
// The hood folds as the front caves in (amt 0..1, absolute): it shortens and buckles up in the middle.
export function crumple(v, amt) {
  const P = v.mesh.userData.parts, hood = P && P.hood; if (!hood || !v.mesh.visible) return;
  hood.traverse((m) => {
    if (!m.isMesh) return;
    const d = amt - (m.userData.crumple || 0); if (d < 0.02) return;
    own(m); m.userData.crumple = amt;
    const a = m.geometry.attributes.position.array, o = m.userData.pos0;
    let z0 = Infinity, z1 = -Infinity;
    for (let i = 2; i < o.length; i += 3) { z0 = Math.min(z0, o[i]); z1 = Math.max(z1, o[i]); }
    const L = z1 - z0 || 1;
    for (let i = 0; i < a.length; i += 3) {
      const t = (o[i + 2] - z0) / L; // 0 at the windshield, 1 at the nose
      a[i + 1] += d * Math.sin(Math.PI * t) * 0.16 * L;
      a[i + 2] -= d * t * 0.3 * L;
    }
    m.geometry.attributes.position.needsUpdate = true; bentNormals(m);
  });
}
// back to factory shape (Arnett Auto)
export function unDent(v) {
  forgetDents(v.mesh);
  v.mesh.userData.body.traverse((m) => {
    const o = m.userData && m.userData.pos0; if (!o) return;
    const g = m.geometry; g.attributes.position.array.set(o); g.attributes.position.needsUpdate = true;
    if (m.userData.nrm0) { g.attributes.normal.array.set(m.userData.nrm0); g.attributes.normal.needsUpdate = true; }
    m.userData.crumple = 0; m.userData.shift = null;
  });
}
