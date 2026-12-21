// Hidden economy controls (Dain, 2026-12-20: "change odds of gambling with console commands so i can do hidden economy
// rebalancing whenever money starts inflating, same with stocks"). An admin writes rooms/WORLD/econ (admins only, by
// the rules): `o` = the gambling odds, `st` = stock controls (src/market.js setControls). Every online client applies it
// live; players are never told. Offline and in story mode nothing arrives, so everything stays at its defaults.
// Defaults (Dain, 2026-12-20: players said the plain odds felt low, "raise odds slightly"; an earlier lowering the same
// day never went live): slots win chance x1.02 (95.1% -> 96.5%), blackjack unchanged (99.6%), roulette tilt -0.01
// (97.3% -> 97.8% on red, 98.2% on a number), the Lucky Wheel even ($2,075 a spin). All hidden: paytables don't change.
// The per-player luck (src/luck.js) works on top of these.
// No imports of DOM code: tools can load this file in node to check the numbers.
import * as stats from './stats.js'; // lifetime stats (the menu Profile)
import { setControls } from './market.js';
import * as luck from './luck.js'; // the per-player casino luck layer (src/luck.js)

// all: global payout multiplier (slots: the whole pay; blackjack / roulette: the winnings part), cap: most chips one
// spin / hand pays (0 = no cap), sp: slots pay, sw: slots win chance, bj: blackjack dealer tilt (-1..1, + = house),
// rp: roulette pay, re: roulette tilt (-1..1), bk: the sportsbook's house margin (src/book.js; 0.06 = prices 6% under fair), lk: 1 = the per-player casino luck layer on (src/luck.js), 0 = off, wh: Lucky Wheel weight per prize (missing = 1)
export const DEF = Object.freeze({ all: 1, cap: 0, sp: 1, sw: 1.02, bj: 0, rp: 1, re: -0.01, bk: 0.06, lk: 1 });
// the wheel's default weights (none: every segment as likely); a stored `wh` is the whole table (missing = 1) and replaces it
export const DEF_WH = Object.freeze({});
export const LIMITS = { all: [0, 3], cap: [0, 1e9], sp: [0, 5], sw: [0, 5], bj: [-1, 1], rp: [0, 3], re: [-1, 1], bk: [0, 0.5], lk: [0, 1] };
export const odds = { ...DEF, wh: { ...DEF_WH } };
const num = (v, k) => (Number.isFinite(v) ? Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], v)) : DEF[k]);
export function applyEcon(v) {
  const o = (v && typeof v.o === 'object' && v.o) || {};
  for (const k of Object.keys(DEF)) odds[k] = num(o[k], k);
  const hasWh = o.wh && typeof o.wh === 'object';
  odds.wh = hasWh ? {} : { ...DEF_WH };
  if (hasWh) for (const [p, w] of Object.entries(o.wh)) if (/^\d{1,6}$/.test(p) && Number.isFinite(w) && w >= 0) odds.wh[p] = Math.min(10, w);
  setControls(v && typeof v.st === 'object' ? v.st : {});
}
// the odds record as it should be stored: only what differs from the defaults (null = nothing left: delete it)
export function oddsRecord(o = odds) {
  const r = {};
  for (const k of Object.keys(DEF)) if (o[k] !== DEF[k]) r[k] = o[k];
  const wh = {}; for (const [p, w] of Object.entries(o.wh || {})) if (w !== 1) wh[p] = w;
  if (!sameWh(wh, DEF_WH)) { for (const p of Object.keys(DEF_WH)) if (!(p in wh)) wh[p] = 1; r.wh = wh; } // the whole table
  return Object.keys(r).length ? r : null;
}

export function sameWh(a, b) {
  const w = (t, p) => t[p] ?? 1;
  for (const p of new Set([...Object.keys(a), ...Object.keys(b)])) if (w(a, p) !== w(b, p)) return false;
  return true;
}

// ---------- what the games ask ----------
// the player's own luck for this play (src/luck.js): { W win-chance multiplier, cap most profit a boosted win may bring,
// tag }; only for chips (a casino), never in bars. luckDone records the round.
const HOUSE = { W: 1, cap: Infinity, tag: 'house' };
export const luckWant = (chips, bet, rtp) => (chips && odds.lk ? luck.want(bet, rtp) : HOUSE);
export const luckDone = (chips, bet, back, tag) => { if (chips && bet > 0) { stats.add('cp'); if (back > bet) stats.best('cw', back - bet); } if (chips && odds.lk) luck.done(bet, back, tag); }; // (the Profile's casino stats too)
export const capped = (n) => (odds.cap > 0 ? Math.min(n, odds.cap) : n);
// a multiplier as a short number ("1.5", "0.95")
export const short = (x) => String(Math.round(x * 100) / 100);

// Slots: the whole pay times sp x all; the win chance by redrawing: below 1 a winning line is drawn again with chance
// 1 - sw, above 1 a losing line with chance sw - 1 (the reels then stop on whatever came out). draw() gives a line.
export const slotsPay = () => odds.sp * odds.all;
export function slotsDraw(draw, wins) {
  let s = draw();
  const f = odds.sw;
  if (f < 1 && wins(s) && Math.random() < 1 - f) s = draw();
  else if (f > 1 && !wins(s) && Math.random() < Math.min(1, f - 1)) s = draw();
  return s;
}
// RTP with base return r0 and win chance p (both from slots.js): exact
export function slotsRtp(r0, p, o = odds) {
  const f = o.sw, k = f < 1 ? f + p * (1 - f) : 1 + (1 - p) * Math.min(1, f - 1);
  return r0 * o.sp * o.all * k;
}

// Blackjack: wins pay `all` times their winnings (3:2 blackjack becomes 1.5 x all to 1); the tilt works on the dealer's
// own hits: with chance |bj| a second card is looked at (the top card and one from deeper in the shoe) and the dealer
// takes whichever suits the house (bj > 0: not busting, the higher total) or the player (bj < 0); the other card goes
// back where it was. Every card still comes out of the shoe.
export const bjWin = () => odds.all;
// tilt: this hand's tilt (the house's, or the player's luck worked into it: bjTilt); looks > 1: the bite, the dealer
// picks the best for the house of that many cards (the rest go back where they were)
export function bjDealerCard(shoe, totalWith, tilt = odds.bj, looks = 1) {
  const e = tilt;
  if (looks > 1 && shoe.length > looks) {
    const sc = (c) => { const t = totalWith(c); return t > 21 ? -1 : t; };
    let bi = shoe.length - 1;
    for (let k = 0; k < looks; k++) { const j = Math.floor(Math.random() * (shoe.length - 1)); if (sc(shoe[j]) > sc(shoe[bi])) bi = j; }
    const c = shoe[bi]; shoe[bi] = shoe[shoe.length - 1]; shoe.pop(); return c;
  }
  if (!e || shoe.length < 2 || Math.random() >= Math.abs(e)) return shoe.pop();
  const j = Math.floor(Math.random() * (shoe.length - 1)), a = shoe[shoe.length - 1], b = shoe[j];
  const sc = (c) => { const t = totalWith(c); return t > 21 ? -1 : t; };
  if (e > 0 ? sc(b) > sc(a) : sc(b) < sc(a)) { shoe[j] = a; shoe.pop(); return b; }
  return shoe.pop();
}
// the bite's other half: a card the player hits for is the worse of the top card and two from deeper in the shoe (bust
// worst, then the lowest total); with the dealer's 3 looks a bitten hand wins about 14% instead of about 42% (a third)
export function bjPlayerCard(shoe, totalWith) {
  if (shoe.length < 4) return shoe.pop();
  const sc = (c) => { const t = totalWith(c); return t > 21 ? -1 : t; };
  let bi = shoe.length - 1;
  for (let k = 0; k < 2; k++) { const j = Math.floor(Math.random() * (shoe.length - 1)); if (sc(shoe[j]) < sc(shoe[bi])) bi = j; }
  const c = shoe[bi]; shoe[bi] = shoe[shoe.length - 1]; shoe.pop(); return c;
}
// a hand's tilt for the player's luck W: the house tilt moved so the return is W x the house's (clamped to -1..1)
export function bjTilt(W, o = odds) {
  if (W === 1) return o.bj;
  const goal = bjRtp(o) * W; let lo = -1, hi = 1; // bjRtp falls as the tilt rises
  if (goal >= bjRtp({ ...o, bj: -1 })) return -1;
  if (goal <= bjRtp({ ...o, bj: 1 })) return 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (bjRtp({ ...o, bj: m }) > goal) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// Simulated (4M hands a step, basic strategy, the game's rules): per hand bet, [tilt, winnings paid, stakes lost]
const BJ = [[-1, 0.6902, 0.3958], [-0.9, 0.6722, 0.411], [-0.8, 0.6542, 0.4257], [-0.7, 0.6373, 0.4402], [-0.6, 0.62, 0.4548], [-0.5, 0.6028, 0.4684], [-0.4, 0.5875, 0.4815], [-0.3, 0.5716, 0.4947], [-0.2, 0.5564, 0.5078], [-0.1, 0.5413, 0.5197], [0, 0.5276, 0.5316], [0.1, 0.5131, 0.5434], [0.2, 0.4994, 0.5545], [0.3, 0.4863, 0.5659], [0.4, 0.4735, 0.5766], [0.5, 0.4609, 0.5869], [0.6, 0.4481, 0.5976], [0.7, 0.4361, 0.6074], [0.8, 0.4251, 0.6169], [0.9, 0.4132, 0.6265], [1, 0.4015, 0.6361]];
export function bjRtp(o = odds) {
  const x = (Math.max(-1, Math.min(1, o.bj)) + 1) * 10, i = Math.min(19, Math.floor(x)), f = x - i, a = BJ[i], b = BJ[i + 1];
  const W = a[1] + (b[1] - a[1]) * f, L = a[2] + (b[2] - a[2]) * f;
  return 1 + o.all * W - L;
}

// Roulette: a win pays rp x all times its winnings (35 to 1 becomes 35 x that); the tilt re-spins once in secret: with
// chance re a spin that would leave the player ahead (re < 0: behind) is drawn again before the ball goes.
export const rouletteWin = () => odds.rp * odds.all;
export function rouletteRtp(p, ret, o = odds) { // one bet that comes in with chance p and returns ret per chip
  const r0 = p * (1 + (ret - 1) * o.rp * o.all), e = o.re;
  return e > 0 ? r0 * ((1 - e) + p * e) : e < 0 ? r0 * (1 + (1 - p) * -e) : r0;
}

// The Lucky Wheel: each segment's chance is its prize's weight over the sum (the face and the prize list don't change:
// they only say how many segments each prize has)
export const wheelWeight = (prize) => odds.wh[String(prize)] ?? 1;
export function wheelPick(prizes) {
  const w = prizes.map(wheelWeight), sum = w.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return Math.floor(Math.random() * prizes.length);
  let u = Math.random() * sum;
  for (let i = 0; i < w.length; i++) if ((u -= w[i]) < 0) return i;
  return prizes.length - 1;
}
export function wheelAvg(prizes, wh = odds.wh) {
  let s = 0, n = 0; for (const p of prizes) { const w = wh[String(p)] ?? 1; s += w * p; n += w; }
  return n > 0 ? s / n : 0;
}
// weights for "luck" x: a prize's weight is x ^ log2(prize / 500) (x < 1: the big ones come up less, $500 stays)
export function wheelLuck(prizes, x) {
  const wh = {};
  for (const p of new Set(prizes)) { const w = Math.round(Math.pow(x, Math.log2(p / 500)) * 1000) / 1000; if (w !== 1) wh[p] = Math.min(10, Math.max(0, w)); }
  return wh;
}
