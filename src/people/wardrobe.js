// What each entry of the look lists (looks.js) is made of: which model pieces from folk.bin, which painted layer, which
// colours. Tints: 'a' / 'b' the top's two colours, 'c' trousers, 'd' accent, 's' shoes, 'h' hat, or a fixed colour.
// Nothing here changes what a saved look means; it only says how it's built.
import { TOPS, BOTTOMS, SHOES, HAIRS, HATS, GLASSES, BEARDS, MASKS, FEMALE_BODIES } from './looks.js';

export const SLOTS = { face: 0, skin: 1, top: 2, bottom: 3, shoe: 4, hair: 5, beard: 6, hat: 7, eye: 8, over: 9 };
const NAVY = 0x1f2c4f, GOLD = 0xd9b24a, WHITE = 0xf0eee8, BLACK = 0x17181b;

const TOP = { tee: { m: 'tee', f: 'tee_f', l: 'tee', a: 'a', b: 'b' } };
const BOTTOM = { jeans: { m: 'jeans', f: 'jeans_f', l: 'jeans', a: 'c', b: 0xb98b4a } };
const SHOE = { sneaker: { m: 'sneaker', l: 'sneaker', a: 's', b: 'd', r: 0.8 } };
const HAIR = { short: ['hair_short', 'hair_short'], pony: ['hair_pony', 'hair_pony'] };
const HAT = {};
const BEARD = {};

const L_ = (o, fem) => ({ layer: (fem && o.lf) || o.l, a: o.a, b: o.b, n: o.n, r: o.r });
export function wear(L) {
  const fem = FEMALE_BODIES.includes(L[1]), W = { parts: [] }, add = (n, slot, o) => { if (n) W.parts.push(o ? [n, slot, o] : [n, slot]); };
  const T = TOP[TOPS[L[6]]] || TOP.tee, B = BOTTOM[BOTTOMS[L[9]]] || BOTTOM.jeans, S = SHOE[SHOES[L[11]]] || SHOE.sneaker;
  add((fem && T.f) || T.m, 'top'); W.top = L_(T, fem); add((fem && B.f) || B.m, 'bottom'); W.bottom = L_(B, fem); add(S.m, 'shoe'); W.shoe = L_(S, fem);
  const h = HAIR[HAIRS[L[4]]]; if (h) { add(h[0], 'hair'); W.hairLayer = h[1]; }
  add('eyes', 'eye'); return W;
}
