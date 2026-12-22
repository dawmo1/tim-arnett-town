// The rules, odds and pays of the newer casino games (craps, baccarat, Three Card Poker, video poker, keno, the horse
// races): no DOM and no drawing in here, so node can load it and check every number. The panels are craps.js,
// baccarat.js, threecard.js, videopoker.js, keno.js and races.js next to it.
//
// House odds: `odds.all` (src/econ.js, the admin's global payout multiplier) scales what a win pays: the winnings part at
// the tables (as in blackjack and roulette), the whole pay on the machines (as on the slots). `odds.cap` caps a payout.
// The player's own luck (src/luck.js) comes in through bend(): one place for all six games.
//
// What each bet gives back at the normal settings (exact, or by a 10M+ round simulation for skill games):
//   craps       pass 98.59%, don't pass 98.64%, odds 100%, come / don't come the same, field 97.22%,
//               place 6/8 98.48%, 5/9 96.00%, 4/10 93.33%, hard 6/8 90.91%, hard 4/10 88.89%, any craps 88.89%, yo 88.89%
//   baccarat    banker 98.94%, player 98.76%, tie 95.16%, pairs 89.64%
//   three card  ante and play 98.0% of what is risked (96.6% of the ante), pair plus 97.68%
//   video poker 98.45% with perfect play (97.3% keeping the cards most people keep)
//   keno        92.3% to 95.1%, by how many numbers are picked
//   races       win and place about 95%, trifecta up to 88% (less on a long shot over 10,000 to 1)
import { odds, capped, luckWant, luckDone } from '../econ.js';

const rnd = Math.random, int = (n) => Math.floor(rnd() * n);
export const pays = () => odds.all; // (what winnings are multiplied by: 1 unless an admin changed it)

// ---------- the player's luck ----------
// lw: what luckWant() gave for this round ({ W, cap, tag }). first: the outcome that came up. draw(): another outcome, as
// likely as the game makes it. back(o): what the player gets back in all (stake included). Returns the outcome to show.
//   W < 1: a winning outcome is swapped for a losing one 1 - W of the time.
//   W > 1: a losing one is swapped for a winning one (never one that brings more than cap) just often enough that the
//          round gives back W times what it would have: worked out from a sample of outcomes, so it comes out right
//          whatever was bet on. good(b): what counts as a win.
export function bend(lw, stake, first, draw, back, { good = (b) => b > stake, n = 260 } = {}) {
  if (!lw || lw.W === 1 || !(stake > 0)) return first;
  const b0 = back(first);
  if (lw.W < 1) {
    if (!good(b0) || rnd() < lw.W) return first;
    let alt = null; for (let i = 0; i < 120; i++) { const o = draw(), b = back(o); if (!good(b)) { if (b < stake) return o; alt ||= o; } }
    return alt || first;
  }
  if (good(b0)) return first;
  const wins = []; let sum = 0, lose = 0, nl = 0, sw = 0;
  for (let i = 0; i < n; i++) { const o = draw(), b = back(o); sum += b; if (!good(b)) { nl++; lose += b; } else if (b - stake <= lw.cap) { wins.push(o); sw += b; } }
  if (!wins.length || !nl) return first;
  const add = (lw.W - 1) * (sum / n), gain = sw / wins.length - lose / nl; // what to add on average; what one swap adds
  return gain > 0 && rnd() < Math.min(1, add / ((nl / n) * gain)) ? wins[int(wins.length)] : first;
}
export const want = luckWant, done = luckDone;
// a payout with the admin's cap on it, never less than the stake that comes back with it
export const cap = (back, stake) => (back > stake ? Math.max(stake, capped(back)) : back);

// ---------- cards ----------
export const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const deck = () => { const d = []; for (let s = 0; s < 4; s++) for (let v = 2; v <= 14; v++) d.push({ v, r: RANKS[v - 2], s: SUITS[s] }); return d; };
// n different cards out of a pile, which is left alone
export function pickN(pile, n) { const L = pile.length, got = []; while (got.length < n) { const i = int(L); if (!got.includes(i)) got.push(i); } return got.map((i) => pile[i]); }

// ---------- craps ----------
export const NUMS = [4, 5, 6, 8, 9, 10];
const TRUE = { 4: 2, 5: 1.5, 6: 1.2, 8: 1.2, 9: 1.5, 10: 2 }, PLACE = { 4: 9 / 5, 5: 7 / 5, 6: 7 / 6, 8: 7 / 6, 9: 7 / 5, 10: 9 / 5 };
export const HARD = { 4: 7, 6: 9, 8: 9, 10: 7 };
export const ODDS_X = { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 }, LAY_X = 6; // (3-4-5x odds; laying up to 6x)
export const CRAPS_MAX = { line: 100000, place: 100000, field: 50000, prop: 10000 };
// where a bet lives: pass passO dont dontO come dcome field yo crap p4.. h4.. c4.. (come bets on their number) o4.. (their
// odds) d4.. (don't come) l4.. (laid odds)
// roll(bets, point, a, b, m): what the dice do to everything on the table: [{ k, res: win | lose | push | move, stake,
// win, to, stay }]. stay: the bet stays up and only the winnings are paid. Nothing is changed in here.
export function roll(bets, point, a, b, m = 1) {
  const t = a + b, on = point > 0, out = [], q = (x) => Math.floor(x * m + 1e-9);
  const W = (k, x, o) => out.push({ k, res: 'win', stake: bets[k], win: q(bets[k] * x), ...o }), L = (k) => out.push({ k, res: 'lose', stake: bets[k], win: 0 }), P = (k) => out.push({ k, res: 'push', stake: bets[k], win: 0 });
  const M = (k, to) => out.push({ k, res: 'move', stake: bets[k], win: 0, to });
  if (bets.field) (t === 2 ? W('field', 2) : t === 12 ? W('field', 3) : [3, 4, 9, 10, 11].includes(t) ? W('field', 1) : L('field'));
  if (bets.crap) (t === 2 || t === 3 || t === 12 ? W('crap', 7) : L('crap'));
  if (bets.yo) (t === 11 ? W('yo', 15) : L('yo'));
  for (const n of NUMS) {
    if (bets['c' + n]) { // the odds on a come bet don't work on a come-out roll: they come back
      if (t === n) { W('c' + n, 1); if (bets['o' + n]) on ? W('o' + n, TRUE[n]) : P('o' + n); } else if (t === 7) { L('c' + n); if (bets['o' + n]) on ? L('o' + n) : P('o' + n); }
    }
    if (bets['d' + n]) { if (t === 7) { W('d' + n, 1); if (bets['l' + n]) W('l' + n, 1 / TRUE[n]); } else if (t === n) { L('d' + n); if (bets['l' + n]) L('l' + n); } }
    if (bets['p' + n] && on) { if (t === n) W('p' + n, PLACE[n], { stay: true }); else if (t === 7) L('p' + n); }
    if (bets['h' + n] && on) { if (t === n && a === b) W('h' + n, HARD[n], { stay: true }); else if (t === n || t === 7) L('h' + n); }
  }
  if (bets.come) { if (t === 7 || t === 11) W('come', 1); else if (t === 2 || t === 3 || t === 12) L('come'); else M('come', 'c' + t); }
  if (bets.dcome) { if (t === 7 || t === 11) L('dcome'); else if (t === 2 || t === 3) W('dcome', 1); else if (t === 12) P('dcome'); else M('dcome', 'd' + t); }
  if (!on) {
    if (bets.pass) { if (t === 7 || t === 11) W('pass', 1); else if (t === 2 || t === 3 || t === 12) L('pass'); }
    if (bets.dont) { if (t === 7 || t === 11) L('dont'); else if (t === 2 || t === 3) W('dont', 1); else if (t === 12) P('dont'); }
  } else if (t === point) {
    if (bets.pass) W('pass', 1); if (bets.passO) W('passO', TRUE[t]); if (bets.dont) L('dont'); if (bets.dontO) L('dontO');
  } else if (t === 7) {
    if (bets.pass) L('pass'); if (bets.passO) L('passO'); if (bets.dont) W('dont', 1); if (bets.dontO) W('dontO', 1 / TRUE[point]);
  }
  return out;
}
export const nextPoint = (point, t) => (point ? (t === point || t === 7 ? 0 : point) : NUMS.includes(t) ? t : 0);
// after a roll: the bets left on the table
export function after(bets, evs) {
  const b = { ...bets };
  for (const e of evs) if (e.res !== 'move' && !e.stay) delete b[e.k];
  for (const e of evs) if (e.res === 'move') { delete b[e.k]; b[e.to] = (b[e.to] || 0) + e.stake; }
  return b;
}
export const gainOf = (evs) => evs.reduce((s, e) => s + (e.res === 'win' ? e.win : e.res === 'lose' ? -e.stake : 0), 0);
export const sumOf = (bets) => Object.values(bets).reduce((a, b) => a + b, 0);
// can't be taken down once a point is on (they've had their good roll): the pass line, and come bets on their number
export const locked = (k, point) => (k === 'pass' && point > 0) || /^c\d/.test(k);
// throw the dice for these bets with the player's luck in them. Every pair of dice is weighed, so it's exact: a losing
// roll becomes a winning one often enough to bring in W times as many wins, a bitten win becomes a seven-out (or nothing)
export function throwDice(bets, point, lw, m = 1) {
  let a = 1 + int(6), b = 1 + int(6);
  if (!lw || lw.W === 1 || !sumOf(bets)) return [a, b];
  const all = []; for (let i = 1; i < 7; i++) for (let j = 1; j < 7; j++) all.push({ i, j, g: gainOf(roll(bets, point, i, j, m)) });
  const g0 = all[(a - 1) * 6 + b - 1].g, up = all.filter((o) => o.g > 0), dn = all.filter((o) => o.g < 0), to = (L) => { const o = L[int(L.length)]; return [o.i, o.j]; };
  if (lw.W < 1) { if (g0 > 0 && rnd() >= lw.W) return dn.length ? to(dn) : to(all.filter((o) => o.g <= 0).length ? all.filter((o) => o.g <= 0) : all); }
  else if (g0 < 0 && up.length) { const ok = up.filter((o) => o.g <= lw.cap); if (ok.length && rnd() < Math.min(1, ((lw.W - 1) * up.length) / dn.length)) return to(ok); }
  return [a, b];
}
// play out what can't be taken back when the panel is shut on the player (they died, got arrested): the dice go on
// without them. Returns what comes back
export function rollOut(bets, point, m = 1) {
  let b = { ...bets }, back = 0;
  for (const k of Object.keys(b)) if (!locked(k, point)) { back += b[k]; delete b[k]; }
  for (let i = 0; i < 2000 && sumOf(b); i++) { const x = 1 + int(6), y = 1 + int(6), ev = roll(b, point, x, y, m); for (const e of ev) if (e.res !== 'lose' && e.res !== 'move') back += e.stake + e.win; b = after(b, ev.map((e) => ({ ...e, stay: false }))); point = nextPoint(point, x + y); }
  return back;
}
export const CRAPS_RTP = 0.985;

// ---------- baccarat ----------
export const bacVal = (c) => (c.v === 14 ? 1 : c.v >= 10 ? 0 : c.v);
const pts = (h) => h.reduce((s, c) => s + bacVal(c), 0) % 10;
export const bacPts = pts;
// a whole hand: next() gives the next card. The third-card rules are the real ones: a natural 8 or 9 ends it; the player
// draws on 0-5; the banker draws by the table below when the player drew, on 0-5 when they stood
export function coup(next) {
  const p = [next()], b = [next()]; p.push(next()); b.push(next());
  if (pts(p) < 8 && pts(b) < 8) {
    let third = null; if (pts(p) <= 5) { third = next(); p.push(third); }
    const B = pts(b);
    if (!third ? B <= 5 : B <= 2 || (B === 3 && bacVal(third) !== 8) || (B === 4 && bacVal(third) >= 2 && bacVal(third) <= 7) || (B === 5 && bacVal(third) >= 4 && bacVal(third) <= 7) || (B === 6 && (bacVal(third) === 6 || bacVal(third) === 7))) b.push(next());
  }
  const P = pts(p), Q = pts(b);
  return { p, b, P, B: Q, win: P > Q ? 'player' : Q > P ? 'banker' : 'tie', pp: p[0].v === p[1].v, bp: b[0].v === b[1].v };
}
export const BAC_PAY = { player: 1, banker: 0.95, tie: 9, pp: 11, bp: 11 }, BAC_MAX = { player: 250000, banker: 250000, tie: 25000, pp: 25000, bp: 25000 };
// what comes back on each bet: { k: back }
export function bacBack(bets, r, m = 1) {
  const o = {};
  for (const [k, s] of Object.entries(bets)) {
    if (!s) continue;
    const won = k === 'pp' ? r.pp : k === 'bp' ? r.bp : r.win === k;
    o[k] = won ? s + Math.floor(s * BAC_PAY[k] * m + 1e-9) : r.win === 'tie' && (k === 'player' || k === 'banker') ? s : 0;
  }
  return o;
}
export const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const BAC_RTP = { player: 0.98765, banker: 0.98942, tie: 0.9516, pp: 0.8964, bp: 0.8964 };
export function shoe(n = 8) { const d = []; for (let i = 0; i < n; i++) d.push(...deck()); for (let i = d.length - 1; i > 0; i--) { const j = int(i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; }

// ---------- Three Card Poker ----------
// a hand as one number, higher wins: its kind x 1e6 + the cards. Kinds: 5 straight flush, 4 three of a kind, 3 straight, 2 flush, 1 pair, 0
export function rank3(h) {
  const v = h.map((c) => c.v).sort((a, b) => b - a), fl = h[0].s === h[1].s && h[1].s === h[2].s;
  const st = v[0] - v[1] === 1 && v[1] - v[2] === 1 ? v[0] : v[0] === 14 && v[1] === 3 && v[2] === 2 ? 3 : 0;
  if (v[0] === v[2]) return 4e6 + v[0];
  if (st) return (fl ? 5e6 : 3e6) + st;
  if (fl) return 2e6 + v[0] * 225 + v[1] * 15 + v[2];
  if (v[0] === v[1]) return 1e6 + v[0] * 15 + v[2]; if (v[1] === v[2]) return 1e6 + v[1] * 15 + v[0];
  return v[0] * 225 + v[1] * 15 + v[2];
}
export const kind3 = (r) => Math.floor(r / 1e6);
export const KIND3 = ['High card', 'Pair', 'Flush', 'Straight', 'Three of a kind', 'Straight flush'];
export const PP_PAY = [0, 1, 4, 6, 30, 40], BONUS = [0, 0, 0, 1, 4, 5], QUAL = 12 * 225; // (queen high opens; pair plus 40 / 30 / 6 / 4 / 1)
export const TCP_MAX = { ante: 100000, pp: 25000 };
export const ppBack = (pp, h, m = 1) => { const x = PP_PAY[kind3(rank3(h))]; return pp && x ? pp + Math.floor(pp * x * m + 1e-9) : 0; };
// ante and play (the same size) against the dealer: { back, res }
export function playBack(ante, h, d, m = 1) {
  const a = rank3(h), b = rank3(d), bonus = Math.floor(ante * BONUS[kind3(a)] * m + 1e-9), w = Math.floor(ante * m + 1e-9);
  if (b < QUAL) return { back: ante * 2 + w + bonus, bonus, res: 'noqual' }; // the ante pays, the play bet pushes
  if (a > b) return { back: ante * 2 + w * 2 + bonus, bonus, res: 'win' };
  return a === b ? { back: ante * 2 + bonus, bonus, res: 'push' } : { back: bonus, bonus, res: 'lose' };
}
export const shouldPlay = (h) => rank3(h) >= 12 * 225 + 6 * 15 + 4; // (queen, six, four or better)
export const TCP_RTP = 0.98;

// ---------- video poker: Jacks or Better, 9 / 5 ----------
export const VP = [ // [name, pays for one credit bet; five credits: the royal pays 800 a credit]
  ['Royal flush', 250], ['Straight flush', 50], ['Four of a kind', 25], ['Full house', 9], ['Flush', 5], ['Straight', 4], ['Three of a kind', 3], ['Two pair', 2], ['Jacks or better', 1],
];
export const vpPay = (row, credits, m = 1) => (row < 0 ? 0 : (row === 0 && credits === 5 ? 800 : VP[row][1]) * credits * m); // in credits
// which row of the table a hand is on, -1 for nothing
export function rank5(h) {
  const n = new Array(15).fill(0); let hi = 0, lo = 15, fl = true; for (const c of h) { n[c.v]++; if (c.v > hi) hi = c.v; if (c.v < lo) lo = c.v; if (c.s !== h[0].s) fl = false; }
  let two = 0, three = 0, four = 0, jacks = false; for (let v = 2; v < 15; v++) { if (n[v] === 2) { two++; if (v > 10) jacks = true; } else if (n[v] === 3) three++; else if (n[v] === 4) four++; }
  if (four) return 2; if (three && two) return 3; if (three) return 6; if (two === 2) return 7; if (two) return jacks ? 8 : -1;
  const st = hi - lo === 4 || (n[14] && n[2] && n[3] && n[4] && n[5]);
  if (st && fl) return lo === 10 ? 0 : 1; return fl ? 4 : st ? 5 : -1;
}
export const VP_RTP = 0.97; // (how most people play)
// the cards most people would keep: a made hand, four to a flush or an open straight, a pair, high cards (the Hold hints and the checks)
export function vpHold(h) {
  const r = rank5(h), n = {}; for (const c of h) n[c.v] = (n[c.v] || 0) + 1;
  if (r >= 0 && r <= 5 && r !== 2) return h.map(() => true);
  const royal = SUITS.map((s) => h.map((c) => c.s === s && c.v >= 10)).find((q) => q.filter(Boolean).length === 4); if (royal) return royal;
  if (r >= 0) return h.map((c) => n[c.v] > 1);
  const four = SUITS.map((s) => h.map((c) => c.s === s)).find((q) => q.filter(Boolean).length === 4); if (four) return four;
  if (Object.values(n).includes(2)) return h.map((c) => n[c.v] > 1);
  const vs = [...new Set(h.map((c) => c.v))].sort((a, b) => a - b); for (let i = 0; i + 3 < vs.length; i++) if (vs[i + 3] - vs[i] === 3 && vs[i + 3] < 14 && vs[i] > 2) { const L = vs.slice(i, i + 4); return h.map((c) => L.includes(c.v)); }
  const high = h.filter((c) => c.v > 10); if (!high.length) return h.map(() => false);
  const suited = high.filter((c) => high.some((o) => o !== c && o.s === c.s)), K = suited.length ? suited.slice(0, 2) : high.sort((a, b) => a.v - b.v).slice(0, 2); return h.map((c) => K.includes(c));
}

// ---------- keno: 80 numbers, 20 come up ----------
// KENO[picked][hits] = what one chip gets back
export const KENO = {
  1: [0, 3.7], 2: [0, 1, 9.5], 3: [0, 0, 2.5, 42], 4: [0, 0, 1, 7, 135], 5: [0, 0, 0, 3.5, 20, 600], 6: [0, 0, 0, 2, 8, 80, 1500],
  7: [0, 0, 0, 1, 4, 30, 300, 2500], 8: [0, 0, 0, 0, 3, 15, 110, 900, 2500], 9: [0, 0, 0, 0, 1, 7, 55, 350, 2000, 2500], 10: [2, 0, 0, 0, 0, 4, 22, 150, 1000, 2500, 2500],
};
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
export const kenoP = (n, k) => (choose(n, k) * choose(80 - n, 20 - k)) / choose(80, 20);
export const kenoRtp = (n) => KENO[n].reduce((s, x, k) => s + x * kenoP(n, k), 0);
export function kenoDraw() { const a = Array.from({ length: 80 }, (_, i) => i + 1); for (let i = 0; i < 20; i++) { const j = i + int(80 - i); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 20); }
export const kenoBack = (bet, picks, drawn, m = 1) => Math.floor(bet * (KENO[picks.length]?.[picks.filter((n) => drawn.includes(n)).length] || 0) * m + 1e-9);

// ---------- the races ----------
export const HORSES = ['Barge Right In', 'Soybean Sally', 'Road Work Ahead', 'Cheese Curd Charlie', 'My Ex’s Truck', 'Walleye Wanda', 'Flood Stage', 'Loose Gravel', 'Sump Pump Sam', 'Corn Dog Day', 'Snow Emergency', 'Taxable Income', 'Two Beers In', 'Rust Belt Romeo', 'Unpaid Parking', 'Hot Dish Harriet', 'Grandma’s Bingo Money', 'Slow Cooker', 'Deer Crossing', 'Casserole Cathy', 'Bridge Is Up', 'Lunch Break Larry', 'Polka Dot Com', 'Mostly Glue', 'Tenderloin Tony', 'Check Engine Light', 'Combine Harvey', 'Ope, Sorry', 'Potluck Prince', 'Left Lane Linda', 'Gas Station Sushi', 'Wrong Way Wayne'];
export const RUNNERS = 8, WIN_BACK = 0.955, TRI_BACK = 0.885, TRI_TOP = 10000, RACE_MAX = { win: 100000, place: 100000, tri: 500 };
const step = (x, s) => Math.floor(x / s + 1e-9) * s;
// a new field: each horse's true chance w (they add up to 1) and what a chip on it to win / to place gets back (stake
// included). A horse's chance of second is its share of what's left once the winner is out, and so on for third
export function makeRace(old = []) {
  const names = HORSES.filter((n) => !old.includes(n)); for (let i = 0; i < RUNNERS; i++) { const j = i + int(names.length - i); [names[i], names[j]] = [names[j], names[i]]; }
  const g = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return s - 3; }; // (about a normal draw, sd 0.7)
  let w = Array.from({ length: RUNNERS }, () => Math.exp(g() * 1.1)), t = w.reduce((a, b) => a + b, 0); w = w.map((x) => Math.min(0.34, Math.max(0.025, x / t))); t = w.reduce((a, b) => a + b, 0); w = w.map((x) => x / t);
  return w.map((p, i) => { const pl = placeP(w, i); return { n: i + 1, name: names[i], w: p, pl, win: price(WIN_BACK / p), place: price(WIN_BACK / pl) }; });
}
// (rounded down to a round price, finer for the short ones)
const price = (x) => Math.max(1.05, x < 3 ? step(x, 0.02) : x < 8 ? step(x, 0.1) : x < 20 ? step(x, 0.2) : step(x, 1));
export function placeP(w, i) { let p = w[i]; for (let j = 0; j < w.length; j++) if (j !== i) p += (w[j] * w[i]) / (1 - w[j]); return p; }
export const triP = (R, a, b, c) => { const A = R[a - 1].w, B = R[b - 1].w, C = R[c - 1].w; return (A * B * C) / ((1 - A) * (1 - A - B)); };
export const triPay = (R, a, b, c) => { const x = TRI_BACK / triP(R, a, b, c); return Math.min(TRI_TOP, x < 100 ? step(x, 0.5) : step(x, 5)); };
export function raceDraw(R) { // the order they come in: horse numbers
  const left = R.map((h) => h.n), out = []; let t = 1;
  while (left.length > 1) { let u = rnd() * t, i = 0; for (; i < left.length - 1; i++) if ((u -= R[left[i] - 1].w) < 0) break; t -= R[left[i] - 1].w; out.push(left.splice(i, 1)[0]); }
  return [...out, left[0]];
}
// bets: { w3: 100, p3: 50, t: { a, b, c, s } }; what comes back per bet
export function raceBack(R, bets, order, m = 1) {
  const o = {};
  for (const h of R) { if (bets['w' + h.n]) o['w' + h.n] = order[0] === h.n ? Math.floor(bets['w' + h.n] * h.win * m + 1e-9) : 0; if (bets['p' + h.n]) o['p' + h.n] = order[0] === h.n || order[1] === h.n ? Math.floor(bets['p' + h.n] * h.place * m + 1e-9) : 0; }
  if (bets.t) { const { a, b, c, s } = bets.t; o.t = order[0] === a && order[1] === b && order[2] === c ? Math.floor(s * triPay(R, a, b, c) * m + 1e-9) : 0; }
  return o;
}
export const raceStake = (b) => Object.entries(b).reduce((s, [k, v]) => s + (k === 't' ? v.s : v), 0);
export const RACE_RTP = 0.94;

// what each game gives back with an admin's settings o (the admin console's odds list): at the tables only the winnings
// are multiplied, so it's 1 - P(lose) + the average winnings x all
export const rtps = (o = odds) => ({
  'craps pass line': 1 - 251 / 495 + (244 / 495) * o.all, 'baccarat banker': 1 - 0.44625 + 0.4586 * 0.95 * o.all, 'baccarat player': 1 - 0.4586 + 0.44625 * o.all,
  'pair plus': 0.2561 + 0.7207 * o.all, 'video poker': 0.9845 * o.all, 'keno (6 spots)': kenoRtp(6) * o.all, 'races win / place': 0.947 * o.all,
});

// video poker and luck: the deal can take a made hand away (a bitten bet), the draw can go either way. pay(hand) is what
// the hand brings back, stake what the player put in
export function vpDeal(lw) {
  const D = deck(); let h = pickN(D, 5);
  if (lw?.W < 1 && rank5(h) >= 0 && rank5(h) < 8 && rnd() >= lw.W) for (let i = 0; i < 40 && rank5(h) >= 0; i++) h = pickN(D, 5);
  return { hand: h };
}
export function vpDraw(lw, stake, hand, hold, pay) {
  const rest = deck().filter((c) => !hand.some((h) => h.v === c.v && h.s === c.s)), miss = hold.filter((x) => !x).length;
  const draw = () => { const n = pickN(rest, miss); let i = 0; return hand.map((c, k) => (hold[k] ? c : n[i++])); };
  return miss ? bend(lw, stake, draw(), draw, pay, { n: 400 }) : hand;
}
