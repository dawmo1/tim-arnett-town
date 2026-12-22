// What each entry of the look lists (looks.js) is made of: which model pieces from folk.bin, which painted layer, which
// colours. Tints: 'a' / 'b' the top's two colours, 'c' trousers, 'd' accent, 's' shoes, 'h' hat, or a fixed colour.
// Nothing here changes what a saved look means; it only says how it's built.
import { TOPS, BOTTOMS, SHOES, HAIRS, HATS, GLASSES, BEARDS, MASKS, FEMALE_BODIES } from './looks.js';

export const SLOTS = { face: 0, skin: 1, top: 2, bottom: 3, shoe: 4, hair: 5, beard: 6, hat: 7, eye: 8, over: 9, neck: 10, glass: 11, mask: 12 };
const NAVY = 0x1b2744, GOLD = 0xc9a03f, WHITE = 0xe9e6de, BLACK = 0x17181b, SILVER = 0xc4c9cc, LIME = 0xb9c238, TURNOUT = 0x5e5135;

// m / f = the mesh on men and women, l / lf = its picture, over / neck = pieces on top ([piece, colours])
const COLLAR = (a) => ['collar', { a }];
const TOP = {
  tee: { m: 'tee', f: 'tee_f', l: 'tee', lf: 'tee_f' }, tank: { m: 'tank', f: 'tank_f', l: 'tank', lf: 'tank_f' }, graphic: { m: 'tee', f: 'tee_f', l: 'graphic' }, torn: { m: 'tee', f: 'tee_f', l: 'torn', n: 'skin' }, trap: { m: 'tee', f: 'tee_f', l: 'trap' },
  polo: { m: 'shirt_s', l: 'polo' }, shirt_s: { m: 'shirt_s', l: 'shirt_s' }, shirt_l: { m: 'shirt', l: 'shirt_l' }, flannel: { m: 'shirt', l: 'flannel' }, denim: { m: 'shirt', l: 'denim', n: 0xb0803f }, camo: { m: 'shirt', l: 'camo', n: 0x2b2a22 }, blouse: { m: 'blouse', l: 'blouse' },
  hoodie: { m: 'hoodie', l: 'hoodie', neck: ['hood', { a: 'a' }] }, zip: { m: 'hoodie', l: 'zip', neck: COLLAR('a') }, varsity: { m: 'hoodie', l: 'varsity', neck: COLLAR('b') }, sweater: { m: 'sweater', l: 'sweater' }, cardigan: { m: 'sweater', l: 'cardigan' }, track: { m: 'sweater', l: 'track', neck: COLLAR('b') },
  puffer: { m: 'bulky', l: 'puffer', neck: COLLAR('a') }, coat: { m: 'coat', l: 'coat' }, chore: { m: 'jacket', l: 'chore' }, suit: { m: 'suit', l: 'suit', n: 0x561722 }, jersey: { m: 'jersey', l: 'jersey' }, scrubs: { m: 'jersey', l: 'scrubs' },
  apron: { m: 'tee', f: 'tee_f', l: 'apron', over: ['apron', { a: 'a' }] }, hivis: { m: 'tee', f: 'tee_f', l: 'hivis', over: ['vest_hivis', { a: 'a', n: SILVER }] },
  police: { m: 'uniform', l: 'police', a: NAVY, b: GOLD, n: BLACK, over: ['belt', { a: 0x2c2c2e, b: GOLD }], neck: ['tie', { a: 0x14161c }] }, medic: { m: 'uniform', l: 'medic', a: 0xd9dcdd, b: 0x2a5590, over: ['belt', { a: 0x2c2c2e, b: SILVER }] },
  fire: { m: 'bulky', l: 'fire', a: TURNOUT, b: LIME, n: SILVER, neck: COLLAR(TURNOUT) }, swat: { m: 'sweater', l: 'swat', a: 0x2a2e33, over: ['vest_swat', { a: 0x1d2023 }] }, mascot: { m: 'fur', l: 'mascot', a: 0x83868b, b: 0xd9d1bf },
};
const BOTTOM = {
  jeans: { m: 'jeans', f: 'jeans_f', l: 'jeans', lf: 'jeans_f', a: 'denim', b: 0xb98b4a }, slacks: { m: 'slacks', l: 'slacks', n: 0x3a2c20 }, shorts: { m: 'shorts', l: 'shorts' }, cargo: { m: 'baggy', l: 'cargo' }, sweats: { m: 'sweats', l: 'sweats', b: 'd' },
  police: { m: 'slacks', l: 'b_police', a: 0x192238, n: BLACK }, work: { m: 'baggy', l: 'work', n: SILVER }, fire: { m: 'baggy', l: 'b_fire', a: TURNOUT, b: LIME, n: SILVER }, skirt: { m: 'skirt', l: 'skirt' }, mascot: { m: 'furpants', l: 'b_mascot', a: 0x83868b, n: 0x4a4a4c }, leggings: { m: 'tights', l: 'leggings' }, scrubs: { m: 'baggy', l: 'b_scrubs' },
};
const SHOE = { sneaker: { m: 'sneaker', l: 'sneaker', b: 'trim', r: 0.9 }, dress: { m: 'dress', l: 'dress', b: 0x1c1512, r: 0.5 }, boot: { m: 'boot', l: 'boot', b: 0x2a2018, r: 0.82 } };
// hair: [mesh, picture]
const pic = { short: 'hair_short', long: 'hair_long', pony: 'hair_pony', bob: 'hair_bob', shoulder: 'hair_bob', wavy: 'hair_wavy', buzz: 'hair_b', curly: 'hair_c', afro: 'hair_c', fade: 'hair_f', flattop: 'hair_f', dreads: 'hair_d', braids: 'hair_d', cornrows: 'hair_k' };
const TALL = ['afro', 'mohawk', 'bun', 'dreads', 'manbun', 'flattop', 'spiky', 'pompadour', 'curly'], LONG = ['long', 'shoulder', 'pony', 'wavy', 'braids', 'mullet'], HELMETS = ['swat', 'fire', 'hard', 'police', 'cowboy'];
const HAT = { cap: {}, trucker: {}, beanie: { r: 1 }, bucket: {}, cowboy: { r: 0.8 }, hard: { r: 0.45, b: 0x2a2f36 }, police: { a: NAVY, b: GOLD, n: BLACK, r: 0.75 }, fire: { a: 0x23231f, b: LIME, r: 0.5 }, swat: { a: 0x25282c, n: BLACK, r: 0.7 } };

const COL = (o, layer) => ({ layer, a: o.a ?? 'a', b: o.b ?? 'b', n: o.n, r: o.r });
export function wear(L) {
  const fem = FEMALE_BODIES.includes(L[1]), W = { parts: [], scalp: [0, 0] }, add = (n, slot, o, sq) => { if (n) W.parts.push(sq ? [n, slot, 0, 1] : o ? [n, slot, o] : [n, slot]); };
  const T = TOP[TOPS[L[6]]] || TOP.tee, B = BOTTOM[BOTTOMS[L[9]]] || BOTTOM.jeans, S = SHOE[SHOES[L[11]]] || SHOE.sneaker, mask = MASKS[L[18]], hat = HATS[L[13]];
  add((fem && T.f) || T.m, 'top'); W.top = COL(T, (fem && T.lf) || T.l); add((fem && B.f) || B.m, 'bottom'); W.bottom = COL({ a: 'c', ...B }, (fem && B.lf) || B.l); add(S.m, 'shoe'); W.shoe = COL({ a: 's', ...S }, S.l);
  if (T.over) { add(T.over[0], 'over'); W.over = COL(T.over[1], T.over[0]); } if (T.neck) { add(T.neck[0], 'neck'); W.neck = COL(T.neck[1], T.neck[0]); }
  if (mask === 'mascot') { W.noHead = true; add('mascothead', 'mask'); W.mask = { layer: 'mascothead', a: 0x83868b, b: 0xd9d1bf, n: WHITE, r: 0.95 }; return W; }
  let hair = mask ? null : HAIRS[L[4]]; if (hat && hair && TALL.includes(hair)) hair = hair === 'dreads' ? 'dreads' : 'short'; if (HELMETS.includes(hat) && hair && !LONG.includes(hair)) hair = 'buzz';
  if (hair) { add('hair_' + hair, 'hair', 0, !!hat); if (fem && !hat && (hair === 'pony' || hair === 'bun')) add('hair_locks', 'beard'); // (loose strands round the face)
    W.hairLayer = pic[hair] || 'hair_a'; if (hair !== 'balding') W.scalp = fem ? [0, 1] : [1, 0]; }
  if (hat) { add('hat_' + hat, 'hat'); W.hat = COL({ a: 'h', b: L[14] === 0 ? 0x26282c : WHITE, ...HAT[hat] }, 'hat_' + hat); }
  if (!mask && BEARDS[L[16]] === 'full') add('beard_full', 'beard'); // (the other beards are painted on: folk.js pBeard)
  if (GLASSES[L[15]]) { add('gl_' + GLASSES[L[15]], 'glass'); W.glass = { layer: 'gl_shades', a: L[15] === 1 ? BLACK : 0x4a4038, b: 0x0b0c0f, r: 0.25 }; }
  if (mask === 'ski') { add('ski', 'mask'); W.mask = { layer: 'ski', a: 0x1d1e21, r: 1 }; } else if (mask === 'tim') { add('timmask', 'mask'); W.mask = { layer: 'timmask', a: 0xe8b48e, b: 0x33210f, n: WHITE, r: 0.45 }; }
  add('eyes', 'eye'); return W;
}
