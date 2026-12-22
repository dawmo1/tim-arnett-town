// Scratch-off tickets (Dain, 2026-12-22: "Add scratch off tickets at gas stations you can actually scratch off after
// purchasing"). Sold at the counter of gas stations only (stores with sub 'fuel'), online only (story mode's Flynn is
// 17). This file is the lottery itself, with no DOM in it so node can check the odds (millions of tickets):
//   TICKETS  the six games: price, how it's played, and the printed prize table [prize, one ticket in N wins it]
//            (short: for the bank statement, whose lines hold 24 characters)
//   deal()   everything printed under the foil, worked out from a ticket's seed alone
//   the wallet  tickets you've bought and not finished, part of your save (profile field `sct`, 2026-12-22: Dain asked for
//            them on the account), so they go in with the money that bought them or the prize they paid, in one write
// A ticket is just { i: number, k: game, a, b: seed, r: scratched spots }: what it's worth is settled the moment it's
// bought (the seed), so closing or reloading can't reroll it, and there's no dollar figure in the save. A ticket
// leaves the wallet before its prize is paid, so it can only be paid once. NEVER change a game's table, kind or the
// order deal() draws in once it's live: tickets already bought would turn into other tickets. Add a new game instead.
// The screen is src/minigames/scratch.js, the printing src/minigames/scratchart.js.
import { STORY } from './story/mode.js';
import { payCounter, canPayCounter, addCash, addBank } from './economy.js';
import { odds } from './econ.js';

export const TICKETS = [
  { id: 'corn', name: 'Corn Cash', short: 'Corn Cash', price: 5, kind: 'match', cells: 9, tag: 'All ears for cash',
    how: 'Match 3 like amounts, win that amount.',
    table: [[5, 8], [10, 11], [15, 22], [25, 40], [50, 100], [100, 250], [250, 900], [500, 2500], [5000, 25000]] },
  { id: 'pothole', name: 'Pothole Payday', short: 'Pothole', price: 10, kind: 'numbers', win: 3, cells: 10, max: 40, tag: 'Hit one, get paid for once',
    how: 'Match any of YOUR POTHOLES to a number on the CITY LIST, win the prize shown under it.',
    table: [[10, 8], [20, 10], [30, 25], [50, 36], [100, 90], [250, 400], [500, 1000], [2500, 8000], [25000, 50000]] },
  { id: 'meat', name: 'Loose Meat Loot', short: 'Loose Meat', price: 25, kind: 'rows', cells: 5, tag: 'Served on a bun with no questions',
    how: 'Get 3 of the same in one ORDER, win the prize for that order.',
    table: [[25, 8], [50, 10], [75, 24], [125, 40], [250, 90], [500, 300], [1000, 800], [5000, 5000], [50000, 40000]] },
  { id: 'fifth', name: 'The Fifth City', short: 'Fifth City', price: 50, kind: 'find', cells: 12, mult: [1, 2, 3, 5, 10], tag: 'The Quad Cities. All five of them.',
    how: 'Find the FIFTH CITY, win the prize under it. The MULTIPLIER applies to everything you win.',
    table: [[50, 8], [100, 10], [150, 22], [250, 45], [500, 90], [1000, 250], [2500, 1000], [10000, 6000], [150000, 60000]] },
  { id: 'catfish', name: 'Catfish Kingpin', short: 'Catfish', price: 100, kind: 'numbers', win: 4, cells: 15, max: 50, wild: true, bonus: true, tag: 'He runs this river',
    how: 'Match YOUR LINES to a KINGPIN NUMBER, win that prize. Hook a CATFISH, win double the prize under it. The BONUS CATCH pays on its own.',
    table: [[100, 8], [200, 10], [300, 22], [500, 40], [1000, 85], [2500, 320], [5000, 1100], [25000, 8000], [500000, 100000]] },
  { id: 'gold', name: "The Mayor's Gold", short: "Mayor's Gold", price: 500, kind: 'beat', cells: 6, mult: [1, 2, 5, 10], tag: 'He signed it. Twice.',
    how: 'In any hand, YOUR CARD beats the MAYOR\'S CARD: win that prize. Aces are high. The MULTIPLIER applies to everything you win.',
    table: [[500, 7], [1000, 10], [1500, 22], [2500, 40], [5000, 80], [10000, 240], [25000, 1000], [100000, 10000], [1000000, 60000]] },
];
export const byId = Object.fromEntries(TICKETS.map((t) => [t.id, t]));
export const top = (t) => t.table[t.table.length - 1][0];
export const rtp = (t) => t.table.reduce((s, [p, n]) => s + p / n, 0) / t.price; // the share of its price a ticket pays back
export const winChance = (t) => t.table.reduce((s, [, n]) => s + 1 / n, 0);
export const oneIn = (t) => Math.round((1 / winChance(t)) * 100) / 100;

// a small seeded generator (sfc32): 32 random bits a draw
function rng(a, b) {
  let c = 0x9e3779b9, d = 1; a |= 0; b |= 0;
  const next = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 12; i++) next();
  return next;
}
const int = (r, n) => Math.min(n - 1, Math.floor(r() * n));
const pick = (r, a) => a[int(r, a.length)];
function mix(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = int(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// the prize a seed wins (0 = nothing)
function drawPrize(t, r) { let u = r(); for (const [p, n] of t.table) if ((u -= 1 / n) < 0) return p; return 0; }
// P as up to `max` printed prizes that add up to it
function split(r, P, D, max) {
  if (max > 1 && r() < 0.62) for (let go = 0; go < 8; go++) {
    const out = []; let left = P;
    while (left > 0 && out.length < max) { const c = D.filter((d) => d <= left && d < P); if (!c.length) break; const d = out.length === max - 1 ? left : pick(r, c); if (!D.includes(d)) break; out.push(d); left -= d; }
    if (!left && out.length > 1) return out;
  }
  return [P];
}
// what a losing spot shows: any printed prize, the big ones more often than they come up (every real ticket does it)
const tease = (r, D) => D[Math.min(D.length - 1, Math.floor(Math.pow(r(), 0.75) * D.length))];

// everything under the foil. spots: [{ g: panel, win, ... }] in scratching order; prize = what the rules on the ticket pay
export function deal(t, a, b) {
  const r = rng(a, b), P = drawPrize(t, r), D = t.table.map((x) => x[0]), L = { prize: P, spots: [] };
  let pay = P, m = 1;
  if (t.mult) { // the multiplier box: a win is often a smaller prize times it
    const ok = P ? t.mult.filter((k) => k > 1 && D.includes(P / k)) : [];
    m = P ? (ok.length && r() < 0.5 ? pick(r, ok) : 1) : pick(r, t.mult); pay = P / m; L.mult = m;
  }
  let extra = 0;
  if (t.bonus) { const ok = D.filter((d) => d === P || D.includes(P - d)); if (P && r() < 0.25) { extra = pick(r, ok); pay = P - extra; } L.bonus = extra; }
  const S = L.spots;
  if (t.kind === 'match') {
    const rest = D.filter((d) => d !== P), bag = mix(r, [...rest, ...rest]).slice(0, t.cells - (P ? 3 : 0));
    for (const v of mix(r, [...bag, ...(P ? [P, P, P] : [])])) S.push({ g: 'a', amt: v, win: !!P && v === P });
  } else if (t.kind === 'numbers') {
    const nums = mix(r, Array.from({ length: t.max }, (_, i) => i + 1)), W = nums.splice(0, t.win), parts = pay ? split(r, pay, D, 4) : [];
    L.numbers = W;
    const yours = parts.map((v) => (t.wild && D.includes(v / 2) && r() < 0.3 ? { cat: true, amt: v / 2, win: true } : { n: pick(r, W), amt: v, win: true }));
    while (yours.length < t.cells) yours.push({ n: nums.pop(), amt: tease(r, D), win: false });
    for (const n of W) S.push({ g: 'w', n, key: true, win: false });
    for (const y of mix(r, yours)) S.push({ g: 'a', ...y });
    if (t.bonus) S.push({ g: 'x', bonus: extra, win: extra > 0 });
  } else if (t.kind === 'rows') {
    const parts = pay ? split(r, pay, D, 3) : [], rows = parts.map((v) => { const s = int(r, 7); return { sym: [s, s, s], amt: v, win: true }; });
    while (rows.length < t.cells) { const s = mix(r, [0, 1, 2, 3, 4, 5, 6]); rows.push({ sym: r() < 0.6 ? mix(r, [s[0], s[0], s[1]]) : s.slice(0, 3), amt: tease(r, D), win: false }); }
    mix(r, rows).forEach((w, i) => { for (const s of w.sym) S.push({ g: 'a', row: i, sym: s, win: w.win }); S.push({ g: 'a', row: i, amt: w.amt, win: w.win }); });
  } else if (t.kind === 'find') {
    const parts = pay ? split(r, pay, D, 4) : [], c = parts.map((v) => ({ city: 4, amt: v, win: true }));
    while (c.length < t.cells) c.push({ city: int(r, 4), amt: tease(r, D), win: false });
    for (const v of mix(r, c)) S.push({ g: 'a', ...v });
    S.push({ g: 'x', mult: m, win: false });
  } else if (t.kind === 'beat') {
    const parts = pay ? split(r, pay, D, 3) : [], h = parts.map((v) => { const y = 5 + int(r, 10); return { you: y, him: 2 + int(r, y - 2), amt: v, win: true }; });
    while (h.length < t.cells) { const x = 5 + int(r, 10); h.push({ you: 2 + int(r, x - 2), him: x, amt: tease(r, D), win: false }); }
    mix(r, h).forEach((w, i) => { const su = mix(r, [0, 1, 2, 3]); S.push({ g: 'a', row: i, card: w.you, suit: su[0], win: w.win }, { g: 'a', row: i, card: w.him, suit: su[1], him: true, win: false }, { g: 'a', row: i, amt: w.amt, win: w.win }); });
    S.push({ g: 'x', mult: m, win: false });
  }
  return L;
}
// the ticket read by its own printed rules, looking only at what's shown (the check that deal() is honest)
export function judge(t, L) {
  const S = L.spots; let sum = 0;
  if (t.kind === 'match') { const c = {}; for (const s of S) c[s.amt] = (c[s.amt] || 0) + 1; for (const [v, n] of Object.entries(c)) if (n >= 3) sum += +v; }
  if (t.kind === 'numbers') { const W = S.filter((s) => s.key).map((s) => s.n); for (const s of S) if (s.g === 'a') sum += s.cat ? 2 * s.amt : W.includes(s.n) ? s.amt : 0; else if (s.g === 'x') sum += s.bonus; }
  if (t.kind === 'rows') for (let i = 0; i < t.cells; i++) { const w = S.filter((s) => s.row === i); if (w[0].sym === w[1].sym && w[1].sym === w[2].sym) sum += w[3].amt; }
  if (t.kind === 'find') for (const s of S) if (s.city === 4) sum += s.amt;
  if (t.kind === 'beat') for (let i = 0; i < t.cells; i++) { const w = S.filter((s) => s.row === i); if (w[0].card > w[1].card) sum += w[2].amt; }
  return sum * (S.find((s) => s.mult)?.mult || 1);
}

// ---------- the wallet ----------
export const MAX_HELD = 50, TO_BANK = 5000; // (prizes from $5,000 go straight into the bank)
const freshWallet = () => ({ n: 1, t: [], c: 0, w: 0, best: 0 }); // n: the next ticket's number, c / w / best: scratched, won in all, biggest win
let W = freshWallet(), subs = null;
export function initScratch(c) { subs = c; }
const wallet = () => W;
const int32 = (v) => Number.isInteger(v) && v >= -2147483648 && v <= 2147483647;
const num = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? Math.min(1e12, Math.floor(v)) : d);
// the save's `sct` = { n, c, w, b, t: ['game.seed.seed.scratched.number', ...] } (nothing until a first ticket is bought)
export const data = () => (W.n > 1 ? { n: W.n, c: W.c, w: W.w, b: W.best, ...(W.t.length ? { t: W.t.map((x) => [x.k, x.a, x.b, x.r, x.i].join('.')) } : {}) } : undefined);
export function setData(d) {
  W = freshWallet(); if (!d || typeof d !== 'object') return;
  W.n = Math.max(1, num(d.n, 1)); W.c = num(d.c); W.w = num(d.w); W.best = num(d.b);
  const seen = new Set();
  for (const q of Object.values(d.t || {})) {
    const [k, ...v] = String(q).split('.'), [a, b, r, i] = v.map(Number);
    if (W.t.length >= MAX_HELD || !byId[k] || v.length !== 4 || !int32(a) || !int32(b) || !Number.isInteger(r) || !Number.isInteger(i) || i < 1 || seen.has(i)) continue;
    seen.add(i); W.t.push({ i, k, a, b, r: r >>> 0 }); W.n = Math.max(W.n, i + 1);
  }
}
export const held = () => wallet().t;
export const count = () => wallet().t.length;
export const room = () => MAX_HELD - count();
export const totals = () => { const w = wallet(); return { played: w.c, won: w.w, best: w.best }; };

function seeds() { const u = new Int32Array(2); crypto.getRandomValues(u); return u; }
// n tickets of one game, paid at the counter (cash, then the bank card): the tickets, or a message
export function buy(id, n = 1) {
  const t = byId[id]; if (!t || STORY) return 'Not for sale';
  n = Math.max(1, Math.min(10, Math.round(n)));
  if (room() < n) return room() ? `You can hold ${room()} more ticket${room() === 1 ? '' : 's'}` : `You're holding ${MAX_HELD} tickets. Scratch some first`;
  if (!canPayCounter(t.price * n)) return 'Not enough money';
  const w = wallet(), out = [];
  for (let k = 0; k < n; k++) {
    let [a, b] = seeds();
    for (let go = 0; odds.cap > 0 && go < 300 && deal(t, a, b).prize > odds.cap; go++) [a, b] = seeds(); // (an admin's cap on winnings: econ.js)
    out.push({ i: w.n++, k: id, a, b, r: 0 });
  }
  if (!payCounter(t.price * n, `Scratch-off ${t.short}`)) return 'Not enough money';
  w.t.push(...out); subs?.save?.();
  return out;
}
// spots scratched so far (a bit each), so a half-done ticket opens the way you left it
export function progress(i, r) { const x = held().find((q) => q.i === i); if (x) { x.r = r >>> 0; subs?.dirty?.(); } }
// a finished ticket: out of the wallet first, then its prize is paid. Returns the prize (null = it's not yours to claim)
export function settle(i) {
  const w = wallet(), at = w.t.findIndex((q) => q.i === i); if (at < 0) return null;
  const [x] = w.t.splice(at, 1), t = byId[x.k], P = deal(t, x.a, x.b).prize;
  w.c++; w.w += P; w.best = Math.max(w.best, P);
  if (P >= TO_BANK) { addBank(P, `Scratch-off ${t.short}`); subs?.feed?.(`+$${P.toLocaleString('en-US')} scratch-off prize, paid into your bank`); } else if (P) addCash(P, `Scratch-off ${t.short}`);
  if (P) subs?.save?.(); else subs?.dirty?.();
  return P;
}
