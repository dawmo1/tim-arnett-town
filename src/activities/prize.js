// Small cash prizes for good scores at the activities (Phase 10, ACT-21), kept sane: each activity pays out at most
// DAY_CAP dollars a Central day, and each prize after the first few of the day is worth less (x0.6 for the 4th, x0.4 from
// the 6th), so grinding one activity all evening brings in pocket money, not a living. Kept in this browser
// (localStorage tat-act-pay: { day, [id]: { n, paid } }); a cleared browser resets the day, which is fine at these amounts.
// Personal bests per activity sit in tat-act-best (feet, pounds, pins, strokes...).
import { STORY, skey } from '../story/mode.js';

export const DAY_CAP = { fish: 1500, golf: 1200, bowl: 1000, trap: 1000, pull: 1200, jump: 1000, drivein: 0, bat: 800, arcade: 800, minigolf: 1000, axe: 800, hoops: 800, pens: 700, vball: 800 };
const KEY = () => skey('tat-act-pay'), BEST = () => skey('tat-act-best');
// the Central (UTC-6) date, the same day the dailies use
export const dayKey = (ms = Date.now()) => new Date(ms - 6 * 3600e3).toISOString().slice(0, 10);
function load() { try { const o = JSON.parse(localStorage.getItem(KEY()) || '{}'); return o && o.day === dayKey() ? o : { day: dayKey() }; } catch { return { day: dayKey() }; } }
function save(o) { try { localStorage.setItem(KEY(), JSON.stringify(o)); } catch { /* private window */ } }
// what a prize of `amount` would really pay now (no booking)
export function worth(id, amount) {
  const o = load(), s = o[id] || { n: 0, paid: 0 }, cap = DAY_CAP[id] ?? 800;
  const k = s.n < 3 ? 1 : s.n < 5 ? 0.6 : 0.4;
  const u = amount < 50 ? 1 : 5; // (whole dollars for a small fish, round fives for the rest)
  return Math.max(0, Math.min(Math.max(1, Math.round(amount * k / u)) * u, cap - s.paid));
}
// books a prize and returns the dollars to pay (0 once today's cap is reached)
export function prize(id, amount) {
  if (!(amount > 0)) return 0;
  const pay = worth(id, amount), o = load(), s = (o[id] ||= { n: 0, paid: 0 });
  s.n++; s.paid += pay; save(o);
  return pay;
}
// Games for money against a townsperson (pool, darts, bowling): what you can be up on the day, wins less losses. Past it
// they'll only play you for fun.
export const STAKE_DAY = { pool: 2000, darts: 2000, bowl: 1000 };
export function stakeLeft(id) { if (STORY) return 0; const o = load(); return Math.max(0, STAKE_DAY[id] - (o.st?.[id] || 0)); }
export function stakeResult(id, net) { const o = load(); o.st ||= {}; o.st[id] = Math.max(-5000, (o.st[id] || 0) + net); save(o); }
export function left(id) { const o = load(); return Math.max(0, (DAY_CAP[id] ?? 800) - (o[id]?.paid || 0)); }
// personal bests: better(a, b) says whether a beats b (default: higher is better)
export function best(id) { try { return JSON.parse(localStorage.getItem(BEST()) || '{}')[id] ?? null; } catch { return null; } }
export function record(id, v, lower = false) {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(BEST()) || '{}') || {}; } catch { /* */ }
  const b = o[id], better = b == null || (lower ? v < b : v > b);
  if (better) { o[id] = v; try { localStorage.setItem(BEST(), JSON.stringify(o)); } catch { /* */ } }
  return better;
}
export const story = STORY;
