// What you ordered, in your hand till it's gone (Dain, 2026-12-22: "show people drinking drinks they have ordered"; store
// snacks go the same way). hold(kind, { booze }) puts it in your left hand; you sip or bite by yourself every few seconds,
// walking or at a table, and the booze comes with each sip (the whole glass adds up to what it always did). Aiming, a
// fight, a vehicle, water or a fall ends it. holdFood is the same thing. The model and the arm: people/item.js.
import { KINDS, isFood } from './people/item.js';
import { drink } from './drunk.js';
import * as playact from './playact.js';
import * as anim from './anim.js';

const SIPS = { shot: 1, whiskey: 3, donut: 3, jerky: 3, candy: 3, hotdog: 4, margarita: 4, wine: 4, cocktail: 4 };
let C = null, H = null; // H: { kind, n, left, booze (each), t (to the next), p }
export function initDrinks(c) { C = c; } // { me(), fists(), sound(name), busy() }
export function hold(kind, { booze = 0 } = {}) {
  if (!KINDS.includes(kind)) kind = 'soda';
  const me = C?.me(); if (!me || me.veh || me.dead) { if (booze) drink(booze); return; }
  if (H) for (; H.left > 0; H.left--) if (H.booze) drink(H.booze); // the last one goes down first
  const n = SIPS[kind] || 5; H = { kind, n, left: n, booze: booze / n, t: kind === 'shot' ? 0.9 : 1.6, p: 0, bit: false };
  C.fists();
}
export const holdFood = hold;
export const holding = () => H?.kind || null;
export function drop() { if (H) { if (!isFood(H.kind)) C.sound('clink'); H = null; } const ch = C?.me()?.ch; if (ch) ch.item = null; }
export function tick(dt) {
  if (!H) return; const me = C.me();
  if (me.veh || me.dead || me.swim || me.sky || me.ch.rag || me.enter || C.busy()) { drop(); return; }
  const S = playact.seated(), food = isFood(H.kind);
  if (S) { // at a table: the pose lifts it (people/play.js sip)
    const g = playact.gesture(); H.p = 0;
    if (g === 'sip') { if (!H.bit && playact.gestureK() > 0.55) bite(food); } else { H.bit = false; if ((g === 'idle' || g === 'lean' || g === 'follow') && (H.t -= dt) <= 0) { playact.act('sip'); H.t = 7 + Math.random() * 5; } }
  } else if (H.p > 0) { H.p += dt / (food ? 1.5 : 1.9); if (!H.bit && H.p > 0.5) bite(food); if (H.p >= 1) { H.p = 0; H.bit = false; } } else if ((H.t -= dt) <= 0) { H.p = 0.001; H.bit = false; H.t = food ? 1.6 : 5 + Math.random() * 3; }
  if (H.left <= 0 && H.p === 0 && !(S && playact.gesture() === 'sip')) { drop(); return; }
  const I = (me.ch.item ||= { kind: H.kind }); I.kind = H.kind; I.level = H.left / H.n; I.p = H.p; I.auto = 0;
}
function bite(food) { H.bit = true; H.left--; if (H.booze) drink(H.booze); C.sound(food ? 'bite' : 'gulp'); }
// for other players: [code, kind + how much is left] while it's just in your hand; at a table the kind rides the gesture
export const net = () => (H ? [anim.codeOf(H.p > 0 ? 'holdSip' : 'hold'), KINDS.indexOf(H.kind) + Math.round((H.left / H.n) * 90) / 100] : null);
export const netKind = () => (H ? KINDS.indexOf(H.kind) + 1 : 0);
// a casino's or a bar's people (playact.js folkAct: q.g their gesture; auto: they sip by themselves)
const BAR = ['beer', 'beer', 'whiskey', 'cocktail', 'mud', 'bottle', 'wine'];
export function folk(p, q) {
  const I = (p.ch.item ||= { kind: BAR[Math.floor(Math.random() * BAR.length)], level: 0.4 + Math.random() * 0.6, p: 0 });
  if (q.g === 'sip') q.sipped = true; else if (q.sipped) { q.sipped = false; I.level = I.level < 0.25 ? 1 : I.level - 0.15; }
}
export const regular = (ch, kind = BAR[Math.floor(Math.random() * BAR.length)]) => { if (ch) ch.item = { kind, level: 0.3 + Math.random() * 0.7, p: 0, auto: 2 + Math.random() * 10 }; };
// another player's action (hub/remotes.js): seated: at a table, the number that came with the gesture; puts it in their hand; true = nothing else to play
export function remote(r, ra, dt, seated) {
  const h = ra && (ra.n === 'hold' || ra.n === 'holdSip'), k = seated !== null ? Math.floor(seated + 0.001) - 1 : h ? Math.floor(ra.k + 0.001) : -1;
  if (k < 0 || !KINDS[k]) { if (!ra || ra.n !== 'phone') r.ch.item = null; return false; }
  const I = (r.ch.item ||= { level: 1, p: 0 }); I.kind = KINDS[k]; if (h) I.level = Math.min(1, (ra.k - k) / 0.9);
  I.p = I.p > 0 && seated === null ? (I.p + dt / 1.9 >= 1 ? 0 : I.p + dt / 1.9) : 0; const s = h && ra.n === 'holdSip'; if (s && !r.sipOn && !I.p) I.p = 0.001; r.sipOn = s;
  return h;
}
