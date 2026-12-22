// Gun store mods (Dain, 2026-12-19: "allow people in gun stores to be able to modify weapons ... suppressors, tracers,
// aim sights, all that", "let people just be able to fully modify their guns").
//  - what can go on which gun, prices, and what each part does to the gun (stats live on the WEAPONS entries in
//    main.js: applyStats sets mag / spread / range / dmg / scope and a `mod` record combat.js and main.js read)
//  - one number per weapon says what's fitted (`code`, 18 bits: muzzle 2, sights 3, grip 2, mag 2, light 2, tracer 3,
//    finish 4); a second says what you've bought (`owned`, 29 bits, one per paid part; the luxury finishes in the code number
//    from bit 20, LUX_B), saved as the profile's `gm`
//    ([code, owned] per weapon index) and the fitted code of the gun in hand rides in s[8] (weapon + 64 x code)
//  - the parts drawn on the gun in anyone's hands (gunparts.glb on the model's mount points: empties named rail_ / under_ /
//    side_ / mag_ / maga_ / stk_ / butt_ / comb_<model> from assets/src/weapons.py) and the finish (cached materials)
//  - the scope view (4x / 8x and the built-in scopes): an overlay with a reticle; red dot / holo change the crosshair
import * as THREE from 'three';
import { loadLate } from './assets.js';
import { dressParts, gunMat } from './partmat.js';
import { camo, plate, livery } from './gunpaint.js';

// ---------- the catalogue ----------
// k: key, b: first bit in the code, w: bits, o: first bit in `owned` (option i > 0 is bit o + i - 1), p: base price
export const CATS = [
  { k: 'muz', name: 'Muzzle', b: 0, w: 2, o: 0, opts: [
    { n: 'Standard muzzle', d: 'As it came from the factory' },
    { n: 'Suppressor', p: 2200, d: 'Much quieter, no muzzle flash, you stay off other players\' maps. A little less range' },
    { n: 'Compensator', p: 900, d: 'The muzzle climbs less while firing' },
    { n: 'Muzzle brake', p: 1100, d: 'Less side-to-side kick and less shake' }] },
  { k: 'opt', name: 'Sights', b: 2, w: 3, o: 3, opts: [
    { n: 'Iron sights', d: 'As it came from the factory' },
    { n: 'Red dot', p: 1200, d: 'A red dot to aim with. Steadier aimed shots' },
    { n: 'Holographic sight', p: 1500, d: 'A wide window and a ring. Steadier, quicker aimed shots' },
    { n: '4x scope', p: 2600, d: 'Zooms in four times when you aim' },
    { n: '8x scope', p: 4200, d: 'Zooms in eight times when you aim' },
    // Phase 10 (2026-12-21): scope types, bought into the second owned number (o2 from n1)
    { n: '6x scope', p: 3400, d: 'Zooms in six times when you aim' },
    { n: 'Night vision scope', p: 6800, d: 'Four times zoom, and the dark turns bright green through it' },
    { n: 'Thermal scope', p: 9500, d: 'Six times zoom with a high-contrast heat view that cuts through the dark and the rain' }], o2: 0, n1: 5 },
  { k: 'grip', name: 'Grip', b: 5, w: 2, o: 7, opts: [
    { n: 'No grip', d: 'As it came from the factory' },
    { n: 'Vertical grip', p: 700, d: 'Less kick and spread while firing' },
    { n: 'Angled grip', p: 800, d: 'Up on target faster when you aim' }] },
  { k: 'mag', name: 'Magazine', b: 7, w: 2, o: 9, opts: [
    { n: 'Standard magazine', d: 'As it came from the factory' },
    { n: 'Extended magazine', p: 900, d: 'Half as many rounds again. Reloads a little slower' },
    { n: 'Drum magazine', p: 2500, d: 'More than twice the rounds. Heavy and slow to reload' }] },
  { k: 'lit', name: 'Flashlight / laser', b: 9, w: 2, o: 11, opts: [
    { n: 'None', d: 'Nothing on the rail' },
    { n: 'Flashlight', p: 450, d: 'A beam that lights up the dark' },
    { n: 'Laser sight', p: 650, d: 'A red laser. Tighter shots from the hip' }] },
  { k: 'trc', name: 'Tracers', b: 11, w: 3, o: 13, opts: [
    { n: 'Standard tracers', d: 'Plain yellow streaks' },
    { n: 'Red tracers', p: 300, c: 0xff2a2a }, { n: 'Green tracers', p: 300, c: 0x2aff5c }, { n: 'Blue tracers', p: 300, c: 0x3a9cff },
    { n: 'Purple tracers', p: 400, c: 0xc04dff }, { n: 'Gold tracers', p: 600, c: 0xffc42a }] },
  { k: 'fin', name: 'Finish', b: 14, w: 4, o: 18, opts: [
    { n: 'Factory finish', d: 'As it came from the factory' },
    { n: 'Matte black', p: 250, c: 0x161616, r: 0.85, m: 0.15 },
    { n: 'Olive drab', p: 300, c: 0x3d4724, r: 0.75, m: 0.1 },
    { n: 'Desert tan', p: 300, c: 0x9a845c, r: 0.75, m: 0.1 },
    { n: 'Woodland camo', p: 900, camo: 'wood' },
    { n: 'Urban camo', p: 900, camo: 'urban' },
    { n: 'Digital camo', p: 1100, camo: 'digi' },
    { n: 'Arctic white', p: 600, c: 0xe6eaee, r: 0.55, m: 0.1 },
    { n: 'Crimson', p: 700, c: 0x9c1420, r: 0.4, m: 0.35 },
    { n: 'Hot pink', p: 700, c: 0xff4fa8, r: 0.45, m: 0.2 },
    { n: 'Gold plated', p: 15000, c: 0xd9a63a, r: 0.22, m: 1, all: true },
    { n: 'Chrome', p: 9000, c: 0xeef1f5, r: 0.07, m: 1, all: true },
    // the luxury finishes (Dain, 2026-12-20, Phase 5: something to spend a fortune on): one flat price on any gun, every
    // part of it done over (all), a pattern laid on like the camo (lux: gunpaint.js). Bought in `lux` below, not `owned`.
    { n: '24K gold, hand engraved', p: 250000, flat: true, lux: 'gold', r: 0.3, m: 0.8, all: true, d: 'Solid gold plate with scrollwork cut into every part' },
    { n: 'Platinum', p: 325000, flat: true, lux: 'plat', r: 0.25, m: 0.75, all: true, d: 'Brushed platinum with a polished engraved border' },
    { n: 'Damascus steel', p: 400000, flat: true, lux: 'dama', r: 0.3, m: 0.9, all: true, d: 'Folded steel, the wave pattern etched up through the metal' },
    { n: 'Royal filigree', p: 500000, flat: true, lux: 'royal', r: 0.25, m: 0.65, all: true, d: 'Black lacquer inlaid with gold filigree. The best there is' }] },
  // ---- Phase 10 (2026-12-21): code bits 18-27 (kept in the save's second number, gm2), owned in the second owned number
  { k: 'brl', name: 'Barrel', b: 18, w: 2, o2: 3, n1: 1, opts: [
    { n: 'Standard barrel', d: 'As it came from the factory' },
    { n: 'Extended barrel', p: 1600, d: 'Reaches further and holds tighter when aimed. A touch slower on target' },
    { n: 'Heavy barrel', p: 2400, d: 'Much less kick and further reach. Heavier: slower to aim' }] },
  { k: 'stk', name: 'Stock', b: 20, w: 2, o2: 5, n1: 1, opts: [
    { n: 'Factory stock', d: 'As it came from the factory' },
    { n: 'Skeleton stock', p: 800, d: 'Light: quicker to aim and to move with, a little more kick' },
    { n: 'Padded stock', p: 1200, d: 'A thick recoil pad and a cheek riser: much less kick and shake' }] },
  { k: 'amo', name: 'Ammo', b: 22, w: 3, o2: 7, n1: 1, opts: [
    { n: 'Full metal jacket', d: 'Standard rounds' },
    { n: 'Hollow point', p: 1800, d: 'Hits unarmored people harder. Body armor stops more of it' },
    { n: 'Armor piercing', p: 2400, d: 'Goes through body armor and hurts vehicles more. A little less against bare skin' },
    { n: 'Incendiary', p: 3200, d: 'Rounds that can set people alight and cook off cars. Less damage per hit' },
    { n: 'Explosive', p: 6500, d: 'Each round goes off with a small blast where it lands. Little damage per round' }] },
  { k: 'liv', name: 'Livery', b: 25, w: 3, o2: 11, n1: 1, opts: [
    { n: 'No livery', d: 'Just the finish' },
    { n: 'Tiger stripes', p: 1500, liv: 'tiger' }, { n: 'Flames', p: 1800, liv: 'flames' }, { n: 'Skulls', p: 2000, liv: 'skulls' },
    { n: 'Racing stripes', p: 1200, liv: 'race' }, { n: 'Hearts', p: 1500, liv: 'hearts' }, { n: 'Lightning', p: 1800, liv: 'bolt' },
    { n: 'Stars', p: 1500, liv: 'stars' }] },
];
// the order the shop lists them in (the bits stay where they are)
export const SHOP_ORDER = ['muz', 'brl', 'opt', 'grip', 'stk', 'mag', 'lit', 'amo', 'trc', 'fin', 'liv'];
export const CAT = Object.fromEntries(CATS.map((c) => [c.k, c]));
const get = (code, c) => (code >>> c.b) & ((1 << c.w) - 1);
const put = (code, c, v) => (code & ~(((1 << c.w) - 1) << c.b)) | ((v & ((1 << c.w) - 1)) << c.b);
export const part = (code, k) => get(code | 0, CAT[k]);
const ownBit = (c, i) => 1 << (c.o + i - 1);
// Finishes 12-15 (the luxury ones) don't fit in `owned` (29 bits used, the rules allow numbers under 2^30), so what's
// bought of them is kept in the save's code number from bit LUX_B up (the fitted code itself is 18 bits; s[8] carries only
// those). isLux(C, i): option i of category C is kept there.
const LUX0 = 12, LUX_B = 20;
const isLux = (C, i) => C.k === 'fin' && i >= LUX0;
// Phase 10 (2026-12-21): the newer parts (scope types 5-7, barrels, stocks, ammo, liveries) are bought into a second owned
// number (own2), saved with the high fitted bits (code >>> 18) as the profile's gm2 ([code hi, own2] per weapon index)
const isO2 = (C, i) => C.o2 !== undefined && (C.o === undefined || i >= C.n1);
const o2Bit = (C, i) => 1 << (C.o2 + i - C.n1);
const hasBit = (own, lux, C, i, own2 = 0) => (isLux(C, i) ? !!((lux >>> (i - LUX0)) & 1) : isO2(C, i) ? !!(own2 & o2Bit(C, i)) : !!(own & ownBit(C, i)));
export const LO_MASK = 0x3ffff; // (the fitted bits kept in gm; the rest go in gm2)

// what each gun takes (by model): option indices per category (0 is always there); a missing category = nothing to fit
const ALL = { trc: [1, 2, 3, 4, 5], fin: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] };
const FIN = { fin: ALL.fin };
const AMMO = [1, 2, 3], AMMO_X = [1, 2, 3, 4], LIV = { liv: [1, 2, 3, 4, 5, 6, 7] };
const PISTOL = { muz: [1, 2, 3], brl: [1], opt: [1], mag: [1, 2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV };
const FIT = {
  pistol: PISTOL, heavypistol: PISTOL,
  revolver: { muz: [2, 3], brl: [1], opt: [1], lit: [1, 2], amo: AMMO_X, ...ALL, ...LIV },
  smg: { muz: [1, 2, 3], brl: [1], opt: [1, 2], grip: [1, 2], stk: [1, 2], mag: [1, 2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  microsmg: { muz: [1, 2, 3], opt: [1, 2], mag: [1, 2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  shotgun: { muz: [1, 3], brl: [1, 2], opt: [1, 2], stk: [1, 2], mag: [1], lit: [1, 2], amo: AMMO_X, ...ALL, ...LIV },
  autoshotgun: { muz: [1, 3], brl: [2], opt: [1, 2, 3], stk: [2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  sawnoff: { amo: AMMO_X, ...ALL, ...LIV },
  rifle: { muz: [1, 2, 3], brl: [1, 2], opt: [1, 2, 3, 4, 5, 6, 7], grip: [1, 2], stk: [1, 2], mag: [1, 2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  carbine: { muz: [1, 2, 3], brl: [1, 2], opt: [1, 2, 3, 4, 5, 6], grip: [1, 2], stk: [1, 2], mag: [1, 2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  marksman: { muz: [1, 3], brl: [1, 2], opt: [6, 7], stk: [2], mag: [1, 2], lit: [1, 2], amo: AMMO_X, ...ALL, ...LIV },
  sniper: { muz: [1, 3], brl: [2], opt: [6, 7], stk: [2], mag: [1], lit: [2], amo: AMMO_X, ...ALL, ...LIV },
  lmg: { muz: [2, 3], brl: [2], opt: [1, 2, 3, 5], grip: [1, 2], stk: [2], lit: [1, 2], amo: AMMO, ...ALL, ...LIV },
  minigun: { amo: AMMO, ...ALL, ...LIV }, flamer: { ...FIN, ...LIV }, launcher: { ...FIN, ...LIV }, rpg: { ...FIN, ...LIV }, taser: FIN,
  bat: FIN, knife: FIN, crowbar: FIN, machete: FIN, golfclub: FIN,
};
export const fits = (model) => FIT[model] || null;
export const canFit = (model, k, i) => i === 0 || !!(FIT[model] && FIT[model][k] && FIT[model][k].includes(i));
// a part's price on this gun: dearer guns, dearer parts (a $12,000 minigun's gold costs more than a pistol's)
export function price(w, k, i) {
  const o = CAT[k].opts[i]; if (!o || !o.p) return 0;
  if (o.flat) return o.p; // (the luxury finishes: one price on any gun)
  const sc = Math.max(0.6, Math.min(2.2, 0.6 + (w.price || 400) / 3000));
  return Math.round((o.p * (k === 'trc' ? 1 : sc)) / 10) * 10;
}

// ---------- your guns: fitted + owned, per weapon index ----------
const S = { code: [], own: [], lux: [], own2: [] };
export const code = (i) => S.code[i] | 0;
export const owned = (i, k, j) => j === 0 || hasBit(S.own[i] | 0, S.lux[i] | 0, CAT[k], j, S.own2[i] | 0);
export function fit(i, k, j) { S.code[i] = put(code(i), CAT[k], j); }
export function buy(i, k, j) {
  if (j > 0 && isLux(CAT[k], j)) S.lux[i] = (S.lux[i] | 0) | (1 << (j - LUX0));
  else if (j > 0 && isO2(CAT[k], j)) S.own2[i] = (S.own2[i] | 0) | o2Bit(CAT[k], j);
  else if (j > 0) S.own[i] = (S.own[i] | 0) | ownBit(CAT[k], j);
  fit(i, k, j);
}
// the code with category k set to option j (the shop's preview)
export const withPart = (c, k, j) => put(c | 0, CAT[k], j);
// the save: [code, owned, code, owned, ...] by weapon index (trailing unmodded guns left off); rules: numbers < 2^30.
// The code number also carries the luxury finishes bought, from bit LUX_B (4 bits).
export function data() {
  const out = []; let last = -1;
  const n = Math.max(S.code.length, S.own.length, S.lux.length);
  for (let i = 0; i < n; i++) { const c = (code(i) & LO_MASK) | ((S.lux[i] & 15) << LUX_B), o = S.own[i] | 0; out.push(c, o); if (c || o) last = i; }
  return out.slice(0, (last + 1) * 2);
}
// the second number pair (gm2): [the fitted bits from 18 up, own2] by weapon index, trailing empty ones left off
export function data2() {
  const out = []; let last = -1;
  const n = Math.max(S.code.length, S.own2.length);
  for (let i = 0; i < n; i++) { const c = code(i) >>> 18, o = S.own2[i] | 0; out.push(c, o); if (c || o) last = i; }
  return out.slice(0, (last + 1) * 2);
}
export function setData(a, count = 64, a2 = null) {
  S.code = []; S.own = []; S.lux = []; S.own2 = [];
  const A = Array.isArray(a) ? a : [], B = Array.isArray(a2) ? a2 : [];
  const n = Math.min(count, Math.max(A.length, B.length) >> 1);
  for (let i = 0; i < n; i++) {
    const own = Number.isFinite(A[i * 2 + 1]) ? A[i * 2 + 1] & 0x3fffffff : 0;
    const raw = Number.isFinite(A[i * 2]) ? A[i * 2] : 0, lux = (raw >>> LUX_B) & 15;
    const own2 = Number.isFinite(B[i * 2 + 1]) ? B[i * 2 + 1] & 0x3fffffff : 0, hi = Number.isFinite(B[i * 2]) ? B[i * 2] & 0x3ff : 0;
    let c = (raw & LO_MASK) | (hi << 18);
    for (const C of CATS) { const v = get(c, C); if (v && (v >= C.opts.length || !hasBit(own, lux, C, v, own2))) c = put(c, C, 0); } // (fitted only what was bought)
    S.code[i] = c; S.own[i] = own; S.lux[i] = lux; S.own2[i] = own2;
  }
}

// ---------- stats ----------
// Each WEAPONS entry keeps its plain numbers in w.base the first time; applyStats puts the modded ones on the entry
// (mag, spread, range, dmg, scope) and a `mod` record: kick / yaw / bloom / trauma multipliers, aim speed, aim spread,
// hip spread, reload time, the zoom, suppressed, tracer colour.
export function statsFor(w, c) {
  const B = w.base, m = { kick: 1, yaw: 1, bloom: 1, trauma: 1, aimRate: 1, adsSpread: 1, hipSpread: 1, reload: 1, move: 1, zoom: 0, sight: 0, sup: false, tracer: 0, light: 0, ammo: 0, scopeFx: '' };
  const muz = get(c, CAT.muz), opt = get(c, CAT.opt), grip = get(c, CAT.grip), mag = get(c, CAT.mag), lit = get(c, CAT.lit), trc = get(c, CAT.trc);
  let range = B.range, dmg = B.dmg, magN = B.mag;
  if (muz === 1) { m.sup = true; range = range && range * 0.85; dmg = dmg && dmg * 0.95; m.kick *= 0.9; m.trauma *= 0.85; }
  if (muz === 2) { m.kick *= 0.72; }
  if (muz === 3) { m.yaw *= 0.55; m.kick *= 0.88; m.trauma *= 0.75; }
  if (opt === 1) { m.adsSpread *= 0.85; m.sight = 1; m.zoom = 0.88; }
  if (opt === 2) { m.adsSpread *= 0.82; m.aimRate *= 1.15; m.sight = 2; m.zoom = 0.85; }
  if (opt === 3) { m.adsSpread *= 0.6; m.aimRate *= 0.85; m.zoom = 4; }
  if (opt === 4) { m.adsSpread *= 0.45; m.aimRate *= 0.75; m.zoom = 8; }
  // Phase 10: 6x, night vision (4x), thermal (6x); on a gun with its own scope only the view changes, not the zoom
  if (opt === 5) { m.adsSpread *= 0.5; m.aimRate *= 0.8; m.zoom = 6; }
  if (opt === 6) { m.adsSpread *= 0.6; m.aimRate *= 0.82; m.scopeFx = 'nv'; if (!B.scope) m.zoom = 4; }
  if (opt === 7) { m.adsSpread *= 0.5; m.aimRate *= 0.78; m.scopeFx = 'th'; if (!B.scope) m.zoom = 6; }
  const brl = get(c, CAT.brl), stk = get(c, CAT.stk), amo = get(c, CAT.amo);
  if (brl === 1) { range = range && range * 1.15; m.adsSpread *= 0.85; m.aimRate *= 0.92; }
  if (brl === 2) { range = range && range * 1.2; m.kick *= 0.75; m.trauma *= 0.85; m.aimRate *= 0.82; m.move *= 0.97; }
  if (stk === 1) { m.aimRate *= 1.15; m.move *= 1.04; m.kick *= 1.1; }
  if (stk === 2) { m.kick *= 0.75; m.yaw *= 0.8; m.trauma *= 0.8; m.aimRate *= 0.95; }
  m.ammo = amo;
  if (grip === 1) { m.kick *= 0.75; m.bloom *= 0.85; }
  if (grip === 2) { m.aimRate *= 1.4; m.kick *= 0.9; }
  if (mag === 1) { magN = Math.round(B.mag * 1.5); m.reload *= 1.1; }
  if (mag === 2) { magN = Math.round(B.mag * 2.2); m.reload *= 1.3; m.move *= 0.95; m.aimRate *= 0.9; }
  if (lit === 2) m.hipSpread *= 0.8;
  m.light = lit; m.tracer = trc ? CAT.trc.opts[trc].c : amo === 3 ? 0xff6a1a : amo === 4 ? 0xfff0a0 : 0; // (special rounds' own streaks, unless tracers are fitted)
  return { mag: magN, range, dmg, scope: B.scope || opt >= 3, mod: m };
}
export function applyStats(WEAPONS, codeOf = code) {
  WEAPONS.forEach((w, i) => {
    if (!w.base) w.base = { mag: w.mag, range: w.range, dmg: w.dmg, spread: w.spread, scope: !!w.scope };
    if (w.melee || w.grenade) { w.mod = statsFor(w, 0).mod; return; }
    const s = statsFor(w, codeOf(i));
    if (w.base.mag !== undefined) w.mag = s.mag;
    if (w.base.range !== undefined) w.range = s.range;
    if (w.base.dmg !== undefined) w.dmg = s.dmg;
    w.scope = s.scope; w.mod = s.mod;
  });
}
// what someone else's gun does that you can see and hear (from their s[8] code)
export const remoteLook = (c) => { const a = get(c, CAT.amo); return { sup: get(c, CAT.muz) === 1, ammo: a, tracer: get(c, CAT.trc) ? CAT.trc.opts[get(c, CAT.trc)].c : a === 3 ? 0xff6a1a : a === 4 ? 0xfff0a0 : 0 }; };
// Ammo types (Phase 10): what a round does by what it hits. t: 'flesh' (people, unarmored), 'veh' (vehicles). Armor itself
// is handled by the one who's hit (soak below), from the shooter's code in s[8].
export const AMMO_T = { FMJ: 0, HP: 1, AP: 2, INC: 3, EXP: 4 };
export function ammoK(a, t) {
  if (a === 1) return t === 'veh' ? 0.8 : 1.25;
  if (a === 2) return t === 'veh' ? 1.6 : 0.92;
  if (a === 3) return 0.85;
  if (a === 4) return t === 'veh' ? 0.9 : 0.6;
  return 1;
}
// how much of a hit body armor takes (damageMe's soak, normally 0.7): armor piercing slips through, hollow points flatten on it
export const armorSoak = (a) => (a === 2 ? 0.25 : a === 1 ? 0.85 : 0.7);
// a receiver's cap on a shooter's hit: the biggest multiplier their ammo can give
export const ammoCap = (c) => (get(c | 0, CAT.amo) === 1 ? 1.25 : 1);
// what someone else's gun's ammo is (from their s[8] code)
export const ammoOf = (c) => get(c | 0, CAT.amo);
// a summary line for the shop
export function describe(model, c) {
  const L = [];
  for (const k of SHOP_ORDER) { const C = CAT[k], v = get(c, C); if (v && canFit(model, C.k, v)) L.push(C.opts[v].n); }
  return L.length ? L.join(' · ') : 'Factory';
}

// ---------- drawing the parts ----------
// Modelled in Blender with the guns (assets/src/weapons/gunparts.py -> gunparts.glb, fetched after the loading screen):
// each stands on the mount it's made for, so fitting one is a clone put on the gun's empty of that name. What it's made
// of rides on its vertices (partmat.js), one draw a part.
const mats = {}, lineGeo = {};
function M(name) {
  if (mats[name]) return mats[name];
  if (name === 'beam') return (mats.beam = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  if (name === 'laser') return (mats.laser = new THREE.LineBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  return (mats.spot = new THREE.SpriteMaterial({ map: glowTex(), color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
}
let glowT = null;
function glowTex() {
  if (glowT) return glowT;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (glowT = new THREE.CanvasTexture(c));
}
const PARTS = new Map();
let partsIn = false;
export const partsReady = loadLate('gunparts', 'gunparts.glb').then((g) => { if (g) { dressParts(g.scene); for (const o of [...g.scene.children]) { o.position.set(0, 0, 0); PARTS.set(o.name, o); } } partsIn = true; });
// a part by name (without part_), on point p of the gun
function piece(name, p, s = 1) {
  const src = PARTS.get('part_' + name); if (!src) return null;
  const o = src.clone(true); o.position.copy(p); if (s !== 1) o.scale.setScalar(s);
  return o;
}
export const fistModel = () => PARTS.get('w_fist') || null; // (only for its picture: weaponthumbs.js)

const SMALL = new Set(['pistol', 'heavypistol', 'revolver', 'microsmg']);
const SCOPED = new Set(['sniper', 'marksman']); // (their own scope: the night vision / thermal view only, nothing drawn)
const DOWN = new THREE.Vector3(0, -1, 0);
// Phase 10 barrels: a sleeve screwed onto the muzzle; the muzzle device then sits on its end (len: how far it moves out)
const brlLen = (v, small) => (v === 1 ? (small ? 0.07 : 0.11) : v === 2 ? 0.13 : 0);
// the lamp's beam or the laser's line, on a light part (at its lens)
function lampBeam(o, v, under) {
  const x = under ? 0 : -0.0165, y = under ? -0.0135 : 0;
  if (v === 1) {
    lineGeo.beam ||= new THREE.ConeGeometry(1.1, 7, 18, 1, true).translate(0, -3.5, 0).rotateX(-Math.PI / 2);
    const b = new THREE.Mesh(lineGeo.beam, M('beam')); b.position.set(x, y, 0.047); b.renderOrder = 3; b.name = 'gm_beam'; o.add(b); return b;
  }
  lineGeo.line ||= new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)]);
  const l = new THREE.Line(lineGeo.line, M('laser')); l.position.set(x, y - 0.003, under ? 0.0235 : 0.0285); l.scale.z = 25; l.frustumCulled = false; l.name = 'gm_laser'; o.add(l); return l;
}

// ---------- finishes ----------
// a gun's material with a finish and / or a livery on it: the same program as a factory gun's (partmat.js), other numbers
function finMat(f, lv) {
  if (!f && !lv) return gunMat();
  const F = f ? CAT.fin.opts[f] : null, fin = F && { color: F.camo || F.lux ? 0xffffff : F.c, rough: F.camo ? 0.75 : F.r, metal: F.camo ? 0.1 : F.m, all: !!F.all, map: F.camo ? camo(F.camo) : F.lux ? plate(F.lux) : null, tile: 7 };
  return gunMat(f + '|' + lv, fin, lv ? livery(CAT.liv.opts[lv].liv) : null);
}

// Put the fitted parts and the finish on a held gun model (the gun as weaponModel built it: its own clone, materials
// shared). Cheap when nothing changed. model: the model name; c: the code (0 = factory).
export function dress(m, model, c) {
  if (!m) return;
  c = c | 0;
  if (m.userData.gmCode === c && m.userData.gmIn === partsIn) return;
  m.userData.gmCode = c; m.userData.gmIn = partsIn; // (dressed before the parts were in: done again once they are)
  const old = m.userData.gmParts; if (old) { m.remove(old); m.userData.gmParts = null; m.userData.gmBeam = m.userData.gmLaser = null; }
  delete m.userData.gmMuzzleOut;
  const f = get(c, CAT.fin), lv0 = get(c, CAT.liv), lv = lv0 && canFit(model, 'liv', lv0) ? lv0 : 0, mt = finMat(f, lv);
  const drum = partsIn && get(c, CAT.mag) === 2 && canFit(model, 'mag', 2), frame = partsIn && get(c, CAT.stk) === 1 && canFit(model, 'stk', 1);
  const pts = {};
  m.traverse((o) => {
    if (o.isMesh && o.material.name === 'gun') o.material = mt;
    if (o.name.startsWith('magbody_')) o.visible = !drum; // (the drum takes the place of the gun's own mag)
    if (o.name.startsWith('stockbody_')) o.visible = !frame; // (the skeleton stock, of its own stock)
    const k = /^(rail|under|side|mag|maga|muzzle|stk|butt|comb)_/.exec(o.name); if (k) pts[k[1]] = o.position;
  });
  if (!c || !FIT[model]) return;
  const g = new THREE.Group(), small = SMALL.has(model), _s = small ? '_s' : '';
  const on = (k, pt) => { const v = part(c, k); return v && canFit(model, k, v) && pts[pt] ? v : 0; }, add = (o) => { if (o) g.add(o); return o; };
  const brl = on('brl', 'muzzle'), muz = on('muz', 'muzzle'), stk = on('stk', 'butt'), opt = on('opt', 'rail'), grip = on('grip', 'under'), mag = on('mag', 'maga'), lit = on('lit', 'side');
  if (brl) add(piece('brl' + brl + (brl === 1 ? _s : ''), pts.muzzle));
  const bl = brl ? brlLen(brl, small) : 0;
  if (muz) { const o = add(piece(muz === 1 ? 'sup' + _s : muz === 2 ? 'comp' : 'brake', pts.muzzle)); if (o) o.position.z += bl; }
  if (stk === 1) add(piece('stk1', pts.stk || pts.butt));
  if (stk === 2) { add(piece('stk2', pts.butt)); if (pts.comb) add(piece('stk2c', pts.comb)); }
  if (opt && !(opt >= 6 && SCOPED.has(model))) add(piece('opt' + opt, pts.rail, small ? 0.8 : 1));
  if (grip) add(piece('grip' + grip, pts.under));
  if (mag && pts.mag) {
    if (model === 'shotgun') add(piece('mag1_sg', pts.mag));
    else { const o = add(piece('mag' + mag + _s, mag === 2 ? pts.maga : pts.mag)); if (o) o.quaternion.setFromUnitVectors(DOWN, _d.subVectors(pts.mag, pts.maga).normalize()); } // (along the gun's own mag)
  }
  if (lit) { const under = Math.abs(pts.side.x) < 0.005, o = add(piece('lit' + lit + (under ? '_s' : ''), pts.side)); if (o) m.userData[lit === 1 ? 'gmBeam' : 'gmLaser'] = lampBeam(o, lit, under); }
  const pm = finMat(f, 0);
  g.traverse((o) => { if (o.isMesh && o.material.name === 'gun') o.material = pm; o.userData.gmPart = true; });
  if (bl) m.userData.gmMuzzleOut = bl;
  g.name = 'gm_parts';
  m.add(g); m.userData.gmParts = g;
}
// once a frame for a held gun: the flashlight's beam shows at night; the laser stops at what it hits.
// night 0..1; ray(o, d) -> metres to what's in the way (only for your own gun; others' lasers are a fixed 25 m)
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
const spots = new Map();
export function beams(m, night, ray, scene) {
  if (!m) return;
  const b = m.userData.gmBeam, l = m.userData.gmLaser;
  if (b) b.material.opacity = 0.04 + 0.1 * night;
  if (l && ray && m.visible) {
    l.getWorldPosition(_o); l.getWorldQuaternion(_q); _d.set(0, 0, 1).applyQuaternion(_q);
    const t = Math.min(60, Math.max(0.3, ray(_o, _d))), sc = l.parent ? l.parent.getWorldScale(_s).x || 1 : 1;
    l.scale.z = t / sc;
    let s = spots.get(m); if (!s && scene) { s = new THREE.Sprite(M('spot')); s.scale.setScalar(0.12); s.renderOrder = 4; scene.add(s); spots.set(m, s); }
    if (s) { s.visible = t < 59; s.position.copy(_o).addScaledVector(_d, t - 0.03); }
  } else { const s = spots.get(m); if (s) s.visible = false; }
}

// ---------- the scope view, red dot and holo crosshairs ----------
let ov = null;
function overlay() {
  if (ov) return ov;
  ov = document.createElement('div'); ov.id = 'scopeOv'; ov.hidden = true;
  ov.innerHTML = '<svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid meet"><g class="r4"><path d="M-100 0H-14M14 0H100M0 14V100" /><path d="M-6 6L0 0L6 6" class="chev"/></g>' +
    '<g class="r8"><path d="M-100 0H-3M3 0H100M0 -100V-3M0 3V100" />' + [-40, -30, -20, -10, 10, 20, 30, 40].map((v) => `<circle cx="${v}" cy="0" r="0.9"/><circle cx="0" cy="${v}" r="0.9"/>`).join('') + '<path d="M-100 0H-60M60 0H100M0 60V100M0 -100V-60" class="thick"/></g></svg>';
  (document.getElementById('hud') || document.body).append(ov);
  return ov;
}
let ovOn = false, ovKind = '', ovFx = '';
// k: 0..1 how far into the aim; kind: '4' | '8' | ''; fx: '' | 'nv' (night vision) | 'th' (thermal look), Phase 10
export function scopeView(k, kind, fx = '') {
  const on = k > 0.85 && !!kind;
  if (on === ovOn && kind === ovKind && fx === ovFx) { if (on) ov.style.opacity = String(Math.min(1, (k - 0.85) / 0.12)); return; }
  overlay(); ovOn = on; ovKind = kind; ovFx = fx;
  ov.hidden = !on; ov.className = on ? 'k' + kind + (fx ? ' fx' + fx : '') : '';
}
// the crosshair's look: '' plain, 'dot' red dot, 'holo' ring
let xhKind = null;
export function crosshairKind(kind) {
  if (kind === xhKind) return;
  const el = document.getElementById('crosshair'); if (!el) return;
  xhKind = kind; el.classList.toggle('rdot', kind === 'dot'); el.classList.toggle('rholo', kind === 'holo');
}
// the part of a code you can see on the gun (0 = it looks as it came: ammo and tracers don't show, nor does a part that
// doesn't go on this model)
export function looks(model, c) {
  let out = 0; if (!FIT[model]) return 0;
  for (const C of CATS) { const v = get(c | 0, C); if (v && C.k !== 'amo' && C.k !== 'trc' && canFit(model, C.k, v) && !(C.k === 'opt' && v >= 6 && SCOPED.has(model))) out = put(out, C, v); }
  return out;
}
