// Gun store mods (Dain, 2026-12-19: "allow people in gun stores to be able to modify weapons ... suppressors, tracers,
// aim sights, all that", "let people just be able to fully modify their guns").
//  - what can go on which gun, prices, and what each part does to the gun (stats live on the WEAPONS entries in
//    main.js: applyStats sets mag / spread / range / dmg / scope and a `mod` record combat.js and main.js read)
//  - one number per weapon says what's fitted (`code`, 18 bits: muzzle 2, sights 3, grip 2, mag 2, light 2, tracer 3,
//    finish 4); a second says what you've bought (`owned`, 29 bits, one per paid part; the luxury finishes in the code number
//    from bit 20, LUX_B), saved as the profile's `gm`
//    ([code, owned] per weapon index) and the fitted code of the gun in hand rides in s[8] (weapon + 64 x code)
//  - the parts drawn on the gun in anyone's hands (procedural meshes on the model's mount points: empties named
//    rail_ / under_ / side_ / mag_ / maga_<model> from assets/src/weapons.py) and the finish (cached materials)
//  - the scope view (4x / 8x and the built-in scopes): an overlay with a reticle; red dot / holo change the crosshair
import * as THREE from 'three';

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
    // part of it done over (all), a pattern laid on like the camo (lux: luxTex). Bought in `lux` below, not `owned`.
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
const geo = new Map(), mats = {};
const G = (key, f) => { let g = geo.get(key); if (!g) { g = f(); geo.set(key, g); } return g; };
function M(name) {
  if (mats[name]) return mats[name];
  const D = {
    gun_metal: { color: 0x1b1c1f, roughness: 0.45, metalness: 0.6 },
    gun_poly: { color: 0x111112, roughness: 0.7, metalness: 0.05 },
    lens: { color: 0x0b1c33, roughness: 0.05, metalness: 0.4 },
    glass: { color: 0x8fd0ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false },
    thermal: { color: 0x2a1f12, roughness: 0.08, metalness: 0.7 },
    nvlens: { color: 0x1f5a2a, roughness: 0.05, metalness: 0.3, emissive: 0x0c3a12, emissiveIntensity: 0.6 },
    pad: { color: 0x1c1c1c, roughness: 0.95, metalness: 0 },
  };
  if (name === 'dot') return (mats.dot = new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  if (name === 'bulb') return (mats.bulb = new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
  if (name === 'beam') return (mats.beam = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  if (name === 'laser') return (mats.laser = new THREE.LineBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  if (name === 'spot') return (mats.spot = new THREE.SpriteMaterial({ map: glowTex(), color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  if (name === 'lspot') return (mats.lspot = new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  const m = new THREE.MeshStandardMaterial(D[name] || D.gun_metal); m.name = name;
  return (mats[name] = m);
}
let glowT = null;
function glowTex() {
  if (glowT) return glowT;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (glowT = new THREE.CanvasTexture(c));
}
const cylZ = (r, l, seg = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, l, seg).rotateX(Math.PI / 2); // along +Z (r at the back)
const boxG = (x, y, z) => new THREE.BoxGeometry(x, y, z);
function mesh(g, m, x = 0, y = 0, z = 0, rx = 0) { const o = new THREE.Mesh(g, M(m)); o.position.set(x, y, z); if (rx) o.rotation.x = rx; o.castShadow = false; return o; }

const SMALL = new Set(['pistol', 'heavypistol', 'revolver', 'microsmg']);
const SCOPED = new Set(['sniper', 'marksman']); // (their own scope: the night vision / thermal view only, nothing drawn)
// the butt of a gun model: the middle of its back face and the top of the gun, in the model's own space (cached per model)
const rearCache = new Map(), _bb = new THREE.Box3(), _bm = new THREE.Matrix4();
function rearOf(m, model) {
  if (rearCache.has(model)) return rearCache.get(model);
  const box = new THREE.Box3();
  const walk = (o, M) => {
    for (const ch of o.children) {
      if (ch.userData.gmPart || ch.name === 'gm_parts') continue;
      ch.updateMatrix(); const M2 = new THREE.Matrix4().multiplyMatrices(M, ch.matrix);
      if (ch.isMesh && ch.geometry) { if (!ch.geometry.boundingBox) ch.geometry.computeBoundingBox(); _bb.copy(ch.geometry.boundingBox).applyMatrix4(M2); box.union(_bb); }
      walk(ch, M2);
    }
  };
  walk(m, _bm.identity());
  const out = box.isEmpty() ? null : { rear: new THREE.Vector3(0, box.min.y + (box.max.y - box.min.y) * 0.62, box.min.z), top: box.max.y };
  rearCache.set(model, out);
  return out;
}
function muzzlePart(v, small) {
  const g = new THREE.Group();
  if (v === 1) { const L = small ? 0.12 : 0.17, R = small ? 0.0155 : 0.019;
    g.add(mesh(G('sup' + small, () => cylZ(R, L, 16)), 'gun_metal', 0, 0, L / 2 - 0.006));
    g.add(mesh(G('supc' + small, () => cylZ(R * 1.04, 0.012, 16)), 'gun_poly', 0, 0, L - 0.01));
    g.add(mesh(G('supb' + small, () => cylZ(R * 1.04, 0.01, 16)), 'gun_poly', 0, 0, 0.004));
  } else if (v === 2) { g.add(mesh(G('comp', () => boxG(0.024, 0.024, 0.05)), 'gun_metal', 0, 0, 0.022));
    for (let i = 0; i < 3; i++) g.add(mesh(G('compc', () => boxG(0.016, 0.004, 0.006)), 'gun_poly', 0, 0.0115, 0.01 + i * 0.012));
  } else if (v === 3) { g.add(mesh(G('brake', () => boxG(0.038, 0.026, 0.056)), 'gun_metal', 0, 0, 0.025));
    for (let i = 0; i < 3; i++) g.add(mesh(G('brakep', () => boxG(0.04, 0.014, 0.007)), 'gun_poly', 0, 0, 0.01 + i * 0.014));
  }
  return g;
}
function opticPart(v, small) {
  const g = new THREE.Group(), s = small ? 0.8 : 1;
  if (v === 1) { // red dot: a short tube on a low mount, the emitter glowing inside
    g.add(mesh(G('rdb', () => boxG(0.022, 0.008, 0.04)), 'gun_metal', 0, 0.004, 0));
    g.add(mesh(G('rdt', () => cylZ(0.0145, 0.045, 16)), 'gun_metal', 0, 0.027, 0));
    g.add(mesh(G('rdl', () => cylZ(0.012, 0.002, 14)), 'glass', 0, 0.027, 0.022));
    g.add(mesh(G('rdd', () => new THREE.SphereGeometry(0.0018, 6, 4)), 'dot', 0, 0.027, -0.012));
  } else if (v === 2) { // holographic: a boxy base with batteries and a square window under a hood
    g.add(mesh(G('hob', () => boxG(0.03, 0.016, 0.066)), 'gun_metal', 0, 0.008, 0));
    g.add(mesh(G('hos', () => boxG(0.004, 0.03, 0.03)), 'gun_metal', -0.015, 0.031, 0.012));
    g.add(mesh(G('hos', () => boxG(0.004, 0.03, 0.03)), 'gun_metal', 0.015, 0.031, 0.012));
    g.add(mesh(G('hoh', () => boxG(0.034, 0.004, 0.034)), 'gun_metal', 0, 0.047, 0.012));
    g.add(mesh(G('hog', () => boxG(0.026, 0.026, 0.002)), 'glass', 0, 0.031, 0.026));
    g.add(mesh(G('hor', () => new THREE.TorusGeometry(0.006, 0.0007, 4, 16)), 'dot', 0, 0.031, 0.0));
  } else if (v === 7) { // thermal: a boxy housing with a big germanium lens and a rubber eyecup, on a picatinny clamp
    g.add(mesh(G('thb', () => boxG(0.026, 0.012, 0.07)), 'gun_metal', 0, 0.006, 0));
    g.add(mesh(G('thh', () => boxG(0.044, 0.05, 0.15)), 'gun_poly', 0, 0.04, 0.005));
    g.add(mesh(G('thf', () => cylZ(0.024, 0.03, 18)), 'gun_metal', 0, 0.04, 0.09));
    g.add(mesh(G('thl', () => cylZ(0.021, 0.002, 18)), 'thermal', 0, 0.04, 0.106));
    g.add(mesh(G('the', () => cylZ(0.016, 0.03, 14, 0.019)), 'gun_poly', 0, 0.04, -0.085));
    g.add(mesh(G('thk', () => new THREE.CylinderGeometry(0.008, 0.008, 0.012, 10).rotateZ(Math.PI / 2)), 'gun_metal', 0.027, 0.05, 0.02));
    g.add(mesh(G('thk2', () => new THREE.CylinderGeometry(0.006, 0.006, 0.012, 10).rotateZ(Math.PI / 2)), 'gun_metal', 0.027, 0.05, -0.02));
  } else if (v >= 3) { // scopes on two rings (night vision: an IR lamp clamped to the side, green-tinted glass)
    const L = v === 4 ? 0.3 : v === 5 ? 0.26 : 0.21, R = 0.0145, OB = v === 4 ? 0.027 : v === 5 ? 0.025 : 0.021, H = 0.042;
    for (const z of [-0.045, 0.045]) { g.add(mesh(G('ringb', () => boxG(0.02, 0.024, 0.016)), 'gun_metal', 0, 0.012, z)); g.add(mesh(G('ring', () => new THREE.TorusGeometry(R + 0.003, 0.003, 6, 16)), 'gun_metal', 0, H, z)); }
    g.add(mesh(G('sct' + v, () => cylZ(R, L * 0.62, 16)), 'gun_metal', 0, H, 0));
    g.add(mesh(G('scb' + v, () => cylZ(R, L * 0.16, 16, OB)), 'gun_metal', 0, H, L * 0.39));
    g.add(mesh(G('sco' + v, () => cylZ(OB, L * 0.09, 16)), 'gun_metal', 0, H, L * 0.51));
    g.add(mesh(G('scl' + v, () => cylZ(OB * 0.9, 0.002, 16)), 'lens', 0, H, L * 0.556));
    g.add(mesh(G('sce', () => cylZ(0.019, 0.05, 16, R)), 'gun_metal', 0, H, -L * 0.36));
    g.add(mesh(G('scel', () => cylZ(0.0165, 0.002, 14)), 'lens', 0, H, -L * 0.386));
    g.add(mesh(G('sctu', () => new THREE.CylinderGeometry(0.009, 0.009, 0.02, 10)), 'gun_metal', 0, H + 0.02, 0));
    if (v === 4) g.add(mesh(G('sctw', () => new THREE.CylinderGeometry(0.009, 0.009, 0.02, 10).rotateZ(Math.PI / 2)), 'gun_metal', 0.02, H, 0));
    if (v === 6) { g.add(mesh(G('nvir', () => cylZ(0.011, 0.06, 12)), 'gun_poly', 0.026, H - 0.004, 0.04)); g.add(mesh(G('nvirl', () => cylZ(0.009, 0.002, 12)), 'nvlens', 0.026, H - 0.004, 0.071)); g.add(mesh(G('nvc', () => boxG(0.016, 0.008, 0.02)), 'gun_metal', 0.016, H - 0.004, 0.04)); g.add(mesh(G('scln', () => cylZ(OB * 0.9, 0.0025, 16)), 'nvlens', 0, H, L * 0.557)); }
  }
  if (s !== 1) g.scale.setScalar(s);
  return g;
}
function gripPart(v) {
  const g = new THREE.Group();
  g.add(mesh(G('gclamp', () => boxG(0.024, 0.01, 0.04)), 'gun_metal', 0, -0.005, 0));
  if (v === 1) g.add(mesh(G('gvert', () => new THREE.CylinderGeometry(0.014, 0.012, 0.095, 12)), 'gun_poly', 0, -0.055, 0.004, 0.12));
  else g.add(mesh(G('gang', () => boxG(0.026, 0.028, 0.075)), 'gun_poly', 0, -0.022, -0.012, -0.6));
  return g;
}
// Phase 10 barrels: a sleeve screwed onto the muzzle; the muzzle device then sits on its end (len: how far it moves out)
const brlLen = (v, small) => (v === 1 ? (small ? 0.07 : 0.11) : v === 2 ? 0.13 : 0);
function barrelPart(v, small) {
  const g = new THREE.Group(), L = brlLen(v, small), R = small ? 0.0085 : 0.011;
  if (v === 1) {
    g.add(mesh(G('bx' + small, () => cylZ(R, L, 14)), 'gun_metal', 0, 0, L / 2));
    g.add(mesh(G('bxc' + small, () => cylZ(R * 1.35, 0.016, 14)), 'gun_metal', 0, 0, 0.008)); // (the coupling nut)
    g.add(mesh(G('bxs' + small, () => new THREE.BoxGeometry(0.003, 0.005, L * 0.7)), 'gun_metal', 0, R + 0.002, L * 0.55)); // (a front sight rib)
  } else {
    g.add(mesh(G('bh', () => cylZ(0.016, L, 16)), 'gun_metal', 0, 0, L / 2));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(mesh(G('bhf', () => new THREE.BoxGeometry(0.004, 0.004, L * 0.7)), 'gun_poly', Math.cos(a) * 0.0155, Math.sin(a) * 0.0155, L * 0.5)); } // (flutes)
    g.add(mesh(G('bhc', () => cylZ(0.019, 0.02, 16)), 'gun_metal', 0, 0, 0.01));
  }
  return g;
}
// Phase 10 stocks: on the butt end of the gun (rear: its back face's middle in the model's space)
function stockPart(v, rear, top) {
  const g = new THREE.Group();
  if (v === 1) { // skeleton: an open frame with a thin pad
    for (const y of [0.018, -0.03]) g.add(mesh(G('sks', () => boxG(0.014, 0.008, 0.11)), 'gun_metal', 0, y, -0.055));
    g.add(mesh(G('skv', () => boxG(0.014, 0.058, 0.01)), 'gun_metal', 0, -0.006, -0.11));
    g.add(mesh(G('skp', () => boxG(0.03, 0.07, 0.012)), 'pad', 0, -0.006, -0.12));
  } else { // padded: a thick recoil pad on the butt and a cheek riser on top
    g.add(mesh(G('spp', () => boxG(0.036, 0.09, 0.028)), 'pad', 0, -0.012, -0.013));
    g.add(mesh(G('spr', () => boxG(0.026, 0.02, 0.09)), 'pad', 0, Math.max(0.03, top - rear.y + 0.006), 0.05));
  }
  g.position.copy(rear);
  return g;
}
function lightPart(v, x, small) {
  const g = new THREE.Group(), side = x > 0.005 ? 1 : 0; // on the right of a long gun's handguard, under a pistol's frame
  const ox = side ? 0.014 : 0, oy = side ? 0 : -0.012;
  if (v === 1) {
    g.add(mesh(G('flb', () => cylZ(0.0115, 0.075, 12)), 'gun_metal', ox, oy, 0));
    g.add(mesh(G('flh', () => cylZ(0.0135, 0.018, 12)), 'gun_metal', ox, oy, 0.036));
    g.add(mesh(G('fll', () => cylZ(0.011, 0.002, 12)), 'bulb', ox, oy, 0.046));
    const beam = mesh(G('beam', () => new THREE.ConeGeometry(1.1, 7, 18, 1, true).translate(0, -3.5, 0).rotateX(-Math.PI / 2)), 'beam', ox, oy, 0.048);
    beam.renderOrder = 3; beam.name = 'gm_beam'; g.add(beam); g.userData.beam = beam;
  } else {
    g.add(mesh(G('lzb', () => boxG(0.02, 0.02, small ? 0.04 : 0.05)), 'gun_metal', ox, oy, 0));
    g.add(mesh(G('lzd', () => cylZ(0.003, 0.002, 8)), 'dot', ox + (side ? 0.002 : 0), oy - 0.004, small ? 0.021 : 0.026));
    const lg = G('lzline', () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)]));
    const line = new THREE.Line(lg, M('laser')); line.position.set(ox + (side ? 0.002 : 0), oy - 0.004, small ? 0.022 : 0.027); line.scale.z = 25; line.frustumCulled = false; line.name = 'gm_laser';
    g.add(line); g.userData.laser = line;
  }
  return g;
}
function magPart(v, model, P, A) {
  const g = new THREE.Group();
  const d = new THREE.Vector3().subVectors(P, A).normalize();
  if (model === 'shotgun') { if (v === 1) { g.add(mesh(G('sgx', () => cylZ(0.0115, 0.12, 12)), 'gun_metal', 0, 0, 0.06)); g.add(mesh(G('sgxc', () => cylZ(0.0132, 0.02, 12)), 'gun_metal', 0, 0, 0.12)); } }
  else if (v === 1) { const L = SMALL.has(model) ? 0.04 : 0.065, w = SMALL.has(model) ? 0.028 : 0.026, dp = SMALL.has(model) ? 0.042 : 0.054;
    const b = mesh(G('mx' + L, () => boxG(w, L, dp)), 'gun_poly'); b.position.copy(d).multiplyScalar(L / 2 - 0.004);
    b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); g.add(b);
    const pl = mesh(G('mxp' + w, () => boxG(w + 0.004, 0.008, dp + 0.006)), 'gun_poly'); pl.position.copy(d).multiplyScalar(L); pl.quaternion.copy(b.quaternion); g.add(pl);
  } else { // a drum: the gun's own mag (magbody_*) is hidden by dress(), so it sits right under the magwell
    const small = SMALL.has(model), R = small ? 0.045 : 0.052, off = R + 0.012, C = d.clone().multiplyScalar(off);
    const neck = mesh(G('drumn' + R, () => boxG(0.026, off, 0.05)), 'gun_poly'); neck.position.copy(d).multiplyScalar(off / 2); neck.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); g.add(neck);
    for (const x of small ? [0] : [-0.03, 0.03]) { // a single drum on a small gun, twin drums either side of the feed on a rifle
      const dr = mesh(G('drum' + R, () => new THREE.CylinderGeometry(R, R, small ? 0.05 : 0.04, 22).rotateZ(Math.PI / 2)), 'gun_poly'); dr.position.copy(C); dr.position.x += x; g.add(dr);
      const hb = mesh(G('drumh' + R, () => new THREE.CylinderGeometry(R * 0.35, R * 0.35, small ? 0.056 : 0.046, 12).rotateZ(Math.PI / 2)), 'gun_metal'); hb.position.copy(dr.position); g.add(hb);
    }
    g.position.copy(A);
    return g;
  }
  g.position.copy(P);
  return g;
}

// ---------- finishes ----------
const finCache = new Map();
let camoTex = {};
function camo(kind) {
  if (camoTex[kind]) return camoTex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  let seed = kind.length * 977; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const P = { wood: ['#4a5a2e', '#2c3a1c', '#6b5a3a', '#141a10'], urban: ['#8a8d90', '#5b5e62', '#2e3033', '#c4c6c8'], digi: ['#6f7a52', '#3f4a2e', '#9c946a', '#20261a'] }[kind];
  x.fillStyle = P[0]; x.fillRect(0, 0, 128, 128);
  for (let k = 1; k < P.length; k++) {
    x.fillStyle = P[k];
    for (let i = 0; i < (kind === 'digi' ? 70 : 9); i++) {
      const px = rnd() * 128, py = rnd() * 128;
      if (kind === 'digi') { const s = 4 + ((rnd() * 3) | 0) * 4; for (const [ox, oy] of [[0, 0], [128, 0], [0, 128], [-128, 0], [0, -128]]) x.fillRect(Math.round((px + ox) / 4) * 4, Math.round((py + oy) / 4) * 4, s * (1 + ((rnd() * 2) | 0)), s); }
      else { const r = 8 + rnd() * 14; for (const [ox, oy] of [[0, 0], [128, 0], [0, 128], [-128, 0], [0, -128]]) { x.beginPath(); for (let a = 0; a < 7; a++) { const ang = (a / 7) * Math.PI * 2, rr = r * (0.6 + rnd() * 0.6); x.lineTo(px + ox + Math.cos(ang) * rr * 1.4, py + oy + Math.sin(ang) * rr); } x.fill(); } }
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return (camoTex[kind] = t);
}
// the luxury finishes' patterns (original designs, drawn here): engraved gold, brushed platinum with an engraved band,
// Damascus waves, gold filigree on black lacquer. Tiling 256 px squares, laid on like the camo.
const luxCache = {};
function luxTex(kind) {
  if (luxCache[kind]) return luxCache[kind];
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  let seed = kind.length * 7919 + 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // a scroll: a spiral with leaves off it, drawn at every wrap offset so the tile has no seams
  const scroll = (cx, cy, r, turn, col, lw) => {
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N], [N, N], [-N, -N], [N, -N], [-N, N]]) {
      x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath();
      for (let a = 0; a < Math.PI * 3.2; a += 0.12) { const rr = r * (1 - a / (Math.PI * 3.6)); x.lineTo(ox + cx + Math.cos(a * turn) * rr, oy + cy + Math.sin(a * turn) * rr); }
      x.stroke();
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.4, px = ox + cx + Math.cos(a * turn) * r, py = oy + cy + Math.sin(a * turn) * r; x.beginPath(); x.ellipse(px, py, r * 0.32, r * 0.12, a * turn + 0.8, 0, Math.PI * 2); x.stroke(); }
    }
  };
  if (kind === 'gold' || kind === 'plat') {
    const g = x.createLinearGradient(0, 0, N, N);
    if (kind === 'gold') { g.addColorStop(0, '#f1cf6a'); g.addColorStop(0.5, '#d9a63a'); g.addColorStop(1, '#f6dc86'); }
    else { g.addColorStop(0, '#f2f4f6'); g.addColorStop(0.5, '#cfd3d8'); g.addColorStop(1, '#eceff2'); }
    x.fillStyle = g; x.fillRect(0, 0, N, N);
    if (kind === 'plat') { for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '120,126,134'},${0.08 + rnd() * 0.1})`; x.fillRect(0, rnd() * N, N, 1); } } // brushed lines
    const cut = kind === 'gold' ? 'rgba(92,58,10,.85)' : 'rgba(70,76,84,.8)', hi = kind === 'gold' ? 'rgba(255,240,190,.7)' : 'rgba(255,255,255,.8)';
    if (kind === 'gold') for (let i = 0; i < 9; i++) { const cx = rnd() * N, cy = rnd() * N, r = 18 + rnd() * 16, t = rnd() < 0.5 ? 1 : -1; scroll(cx + 1, cy + 1, r, t, hi, 1.4); scroll(cx, cy, r, t, cut, 2); }
    else { for (const y of [40, 216]) { x.fillStyle = 'rgba(70,76,84,.55)'; x.fillRect(0, y - 14, N, 2); x.fillRect(0, y + 12, N, 2); for (let i = 0; i < 6; i++) scroll(i * 43 + 20, y, 10, i % 2 ? 1 : -1, 'rgba(70,76,84,.85)', 1.6); } }
  } else if (kind === 'dama') {
    const img = x.createImageData(N, N);
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = (px / N) * Math.PI * 2, v = (py / N) * Math.PI * 2;
      const w = Math.sin(v * 3 + Math.sin(u * 2) * 1.6 + Math.sin(u * 5 + v) * 0.5) * 0.5 + Math.sin(u * 1 + v * 2 + Math.sin(v * 4) * 0.8) * 0.5;
      const t = 0.5 + 0.5 * Math.sin(w * 7), k = (60 + t * 150) | 0, o = (py * N + px) * 4;
      img.data[o] = k; img.data[o + 1] = k + 3; img.data[o + 2] = k + 8; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  } else { // royal: black lacquer, gold filigree, a gold dot border
    x.fillStyle = '#101012'; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 7; i++) { const cx = rnd() * N, cy = rnd() * N, r = 20 + rnd() * 18, t = rnd() < 0.5 ? 1 : -1; scroll(cx, cy, r, t, '#d9a63a', 2.6); scroll(cx, cy, r * 0.55, -t, '#f2cf6a', 1.4); }
    x.fillStyle = '#e6b94a'; for (let i = 0; i < 32; i++) { x.beginPath(); x.arc(i * 8 + 4, 4, 1.6, 0, 7); x.fill(); x.beginPath(); x.arc(i * 8 + 4, N - 4, 1.6, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (luxCache[kind] = t);
}
// Phase 10 liveries: transparent tiling patterns laid over the finish (original designs, drawn here)
const livCache = {};
function livTex(kind) {
  if (livCache[kind]) return livCache[kind];
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  let seed = kind.length * 4241 + 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wrap = (f) => { for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { x.save(); x.translate(ox, oy); f(); x.restore(); } };
  if (kind === 'tiger') { x.fillStyle = 'rgba(240,138,24,.92)'; x.fillRect(0, 0, N, N); x.fillStyle = 'rgba(12,10,8,.95)';
    for (let i = 0; i < 11; i++) { const y0 = (i / 11) * N + rnd() * 8; wrap(() => { x.beginPath(); x.moveTo(-10, y0); for (let k = 0; k <= 8; k++) x.lineTo(k * 34, y0 + Math.sin(k * 1.3 + i) * 9 + (k % 2 ? 6 : -6)); for (let k = 8; k >= 0; k--) x.lineTo(k * 34, y0 + 4 + Math.sin(k * 1.1 + i) * 5); x.fill(); }); } }
  else if (kind === 'flames') { for (let i = 0; i < 7; i++) { const cx = (i / 7) * N + 18, h = 120 + rnd() * 90; wrap(() => { const gr = x.createLinearGradient(0, N, 0, N - h); gr.addColorStop(0, 'rgba(255,40,0,.95)'); gr.addColorStop(0.6, 'rgba(255,150,0,.95)'); gr.addColorStop(1, 'rgba(255,230,80,.9)'); x.fillStyle = gr; x.beginPath(); x.moveTo(cx - 22, N); x.quadraticCurveTo(cx - 26, N - h * 0.5, cx + 4, N - h); x.quadraticCurveTo(cx + 2, N - h * 0.55, cx + 22, N - h * 0.4); x.quadraticCurveTo(cx + 18, N - h * 0.2, cx + 24, N); x.fill(); }); } }
  else if (kind === 'skulls') { for (let i = 0; i < 9; i++) { const cx = rnd() * N, cy = rnd() * N, s = 14 + rnd() * 8; wrap(() => { x.fillStyle = 'rgba(236,232,220,.95)'; x.beginPath(); x.arc(cx, cy, s, 0, 7); x.fill(); x.fillRect(cx - s * 0.55, cy + s * 0.6, s * 1.1, s * 0.6); x.fillStyle = 'rgba(14,14,14,.95)'; x.beginPath(); x.arc(cx - s * 0.38, cy, s * 0.27, 0, 7); x.arc(cx + s * 0.38, cy, s * 0.27, 0, 7); x.fill(); x.beginPath(); x.moveTo(cx, cy + s * 0.25); x.lineTo(cx - s * 0.12, cy + s * 0.5); x.lineTo(cx + s * 0.12, cy + s * 0.5); x.fill(); }); } }
  else if (kind === 'race') { x.fillStyle = 'rgba(250,250,250,.95)'; x.fillRect(0, 84, N, 30); x.fillRect(0, 142, N, 30); x.fillStyle = 'rgba(200,20,30,.95)'; x.fillRect(0, 118, N, 20); }
  else if (kind === 'hearts') { for (let i = 0; i < 14; i++) { const cx = rnd() * N, cy = rnd() * N, s = 8 + rnd() * 9; wrap(() => { x.fillStyle = i % 3 ? 'rgba(255,70,140,.95)' : 'rgba(255,255,255,.95)'; x.beginPath(); x.moveTo(cx, cy + s); x.bezierCurveTo(cx - s * 1.6, cy - s * 0.2, cx - s * 0.6, cy - s * 1.3, cx, cy - s * 0.4); x.bezierCurveTo(cx + s * 0.6, cy - s * 1.3, cx + s * 1.6, cy - s * 0.2, cx, cy + s); x.fill(); }); } }
  else if (kind === 'bolt') { for (let i = 0; i < 5; i++) { const cx = rnd() * N, cy = rnd() * N; wrap(() => { x.fillStyle = 'rgba(255,224,40,.96)'; x.strokeStyle = 'rgba(20,20,20,.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx + 10, cy - 40); x.lineTo(cx - 14, cy + 4); x.lineTo(cx + 2, cy + 4); x.lineTo(cx - 10, cy + 42); x.lineTo(cx + 18, cy - 6); x.lineTo(cx + 2, cy - 6); x.closePath(); x.fill(); x.stroke(); }); } }
  else { for (let i = 0; i < 18; i++) { const cx = rnd() * N, cy = rnd() * N, s = 6 + rnd() * 8; wrap(() => { x.fillStyle = i % 4 ? 'rgba(255,255,255,.95)' : 'rgba(255,205,40,.95)'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? s * 0.45 : s; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); }); } }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return (livCache[kind] = tx);
}
// a livery over the finish: the pattern laid on from three sides like the camo, mixed in by its alpha (tri: the finish
// itself is a laid-on pattern too)
function livShader(m, tex, tri) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.livMap = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriP = position; vTriN = normal;');
    const tw = 'vec3 tw = pow(abs(normalize(vTriN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z); vec3 tp = vTriP * 7.0;\n';
    const base = tri ? 'vec4 tc = texture2D(map, tp.yz) * tw.x + texture2D(map, tp.xz) * tw.y + texture2D(map, tp.xy) * tw.z; diffuseColor *= tc;\n' : '#include <map_fragment>\n';
    const liv = 'vec3 lp = vTriP * 4.0; vec4 lc = texture2D(livMap, lp.zy) * tw.x + texture2D(livMap, lp.zx) * tw.y + texture2D(livMap, lp.xy) * tw.z; diffuseColor.rgb = mix(diffuseColor.rgb, lc.rgb, clamp(lc.a, 0.0, 1.0));\n';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN; uniform sampler2D livMap;')
      .replace('#include <map_fragment>', tw + base + liv);
  };
  m.customProgramCacheKey = () => (tri ? 'gm-tri-liv' : 'gm-liv');
}
// camo is laid on in the model's own space from three sides (no UVs needed), so every part of the gun gets it
function triplanar(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriP = position; vTriN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <map_fragment>', 'vec3 tw = pow(abs(normalize(vTriN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z); vec3 tp = vTriP * 7.0;\n' +
        'vec4 tc = texture2D(map, tp.yz) * tw.x + texture2D(map, tp.xz) * tw.y + texture2D(map, tp.xy) * tw.z; diffuseColor *= tc;');
  };
  m.customProgramCacheKey = () => 'gm-tri';
}
const BODY = new Set(['gun_metal', 'gun_poly', 'gun_tan', 'olive', 'taser_yellow']), ALSO = new Set(['steel', 'grip_rubber', 'gun_wood', 'bat_wood', 'red_paint', 'club_head', 'brass']);
function finished(src, f, lv = 0) {
  const name = (src.name || '').replace(/\.\d+$/, '');
  const F = f ? CAT.fin.opts[f] : null, LV = lv && BODY.has(name) ? CAT.liv.opts[lv] : null;
  if (!LV && (!F || !(BODY.has(name) || (F.all && ALSO.has(name))))) return src;
  const key = src.uuid + '|' + f + '|' + lv;
  let m = finCache.get(key);
  if (m) return m;
  m = src.clone();
  const fin = F && (BODY.has(name) || (F.all && ALSO.has(name))), tri = !!(fin && (F.camo || F.lux));
  if (fin && F.camo) { m.map = camo(F.camo); m.color.set(0xffffff); m.roughness = 0.75; m.metalness = 0.1; if (!LV) triplanar(m); }
  else if (fin && F.lux) { m.map = luxTex(F.lux); m.color.set(0xffffff); m.roughness = F.r; m.metalness = F.m; if (!LV) triplanar(m); }
  else if (fin) { m.map = null; m.color.setHex(F.c); m.roughness = F.r; m.metalness = F.m; }
  if (LV) { if (!fin && m.map) m.map = null; livShader(m, livTex(LV.liv), tri); }
  m.needsUpdate = true;
  finCache.set(key, m);
  return m;
}

// Put the fitted parts and the finish on a held gun model (the gun as weaponModel built it: its own clone, materials
// shared). Cheap when nothing changed. model: the model name; c: the code (0 = factory).
export function dress(m, model, c) {
  if (!m) return;
  c = c | 0;
  if (m.userData.gmCode === c) return;
  m.userData.gmCode = c;
  const old = m.userData.gmParts; if (old) { m.remove(old); m.userData.gmParts = null; m.userData.gmBeam = m.userData.gmLaser = null; }
  // the finish: every mesh of the model itself (not the parts we add) back to its own material, then the finish
  const f = get(c, CAT.fin), lv0 = get(c, CAT.liv), lv = lv0 && canFit(model, 'liv', lv0) ? lv0 : 0;
  m.traverse((o) => { if (!o.isMesh || o.userData.gmPart) return; if (!o.userData.gmMat) o.userData.gmMat = o.material; o.material = f || lv ? finished(o.userData.gmMat, f, lv) : o.userData.gmMat; });
  const drum = get(c, CAT.mag) === 2 && canFit(model, 'mag', 2);
  m.traverse((o) => { if (o.name.startsWith('magbody_')) o.visible = !drum; }); // (the drum takes the place of the gun's own mag)
  if (!c || !FIT[model]) return;
  const pts = {};
  m.traverse((o) => { const k = /^(rail|under|side|mag|maga|muzzle)_/.exec(o.name); if (k) pts[k[1]] = o.position; });
  const g = new THREE.Group(), small = SMALL.has(model);
  const muz = get(c, CAT.muz), opt = get(c, CAT.opt), grip = get(c, CAT.grip), mag = get(c, CAT.mag), lit = get(c, CAT.lit), brl = get(c, CAT.brl), stk = get(c, CAT.stk);
  const bl = brl && canFit(model, 'brl', brl) && pts.muzzle ? brlLen(brl, small) : 0;
  if (bl) { const p = barrelPart(brl, small); p.position.copy(pts.muzzle); g.add(p); }
  if (muz && canFit(model, 'muz', muz) && pts.muzzle) { const p = muzzlePart(muz, small); p.position.copy(pts.muzzle); p.position.z += bl; g.add(p); }
  if (stk && canFit(model, 'stk', stk)) { const B = rearOf(m, model); if (B) g.add(stockPart(stk, B.rear, B.top)); }
  if (opt && canFit(model, 'opt', opt) && pts.rail && !(opt >= 6 && SCOPED.has(model))) { const p = opticPart(opt, small); p.position.copy(pts.rail); g.add(p); }
  if (grip && canFit(model, 'grip', grip) && pts.under) { const p = gripPart(grip); p.position.copy(pts.under); g.add(p); }
  if (mag && canFit(model, 'mag', mag) && pts.mag && pts.maga) g.add(magPart(mag, model, pts.mag, pts.maga));
  if (lit && canFit(model, 'lit', lit) && pts.side) { const p = lightPart(lit, pts.side.x, small); p.position.copy(pts.side); g.add(p); m.userData.gmBeam = p.userData.beam || null; m.userData.gmLaser = p.userData.laser || null; }
  if (f) g.traverse((o) => { if (o.isMesh && (o.material.name === 'gun_metal' || o.material.name === 'gun_poly')) o.material = finished(o.material, f); });
  if (bl) m.userData.gmMuzzleOut = bl; else delete m.userData.gmMuzzleOut;
  g.traverse((o) => { o.userData.gmPart = true; });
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
export function hideSpot(m) { const s = spots.get(m); if (s) s.visible = false; }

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
export const scopeOn = () => ovOn;
// the crosshair's look: '' plain, 'dot' red dot, 'holo' ring
let xhKind = null;
export function crosshairKind(kind) {
  if (kind === xhKind) return;
  const el = document.getElementById('crosshair'); if (!el) return;
  xhKind = kind; el.classList.toggle('rdot', kind === 'dot'); el.classList.toggle('rholo', kind === 'holo');
}
