// Who you play against at pool, darts and bowling: the townspeople of the bars (easy going), the two alleys' bowlers, and
// Leisure Time's league ladders, where each player you beat brings out a better one. sk = skill 0-1, up = the most they'll
// put on a game. All made up for the game.
import { skey, STORY } from '../story/mode.js';
import { money } from './core.js';
import { stakeLeft } from '../activities/prize.js';
import { randomLook } from '../people/looks.js';

const seeded = (s) => { let a = 7; for (const c of s) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a * 1664525 + 1013904223) | 0; return ((a >>> 8) & 0xffffff) / 0x1000000; }; };
const P = (n, sk, up, f = false, line = '', o) => ({ id: n.toLowerCase().replace(/[^a-z]/g, ''), n, sk, up, line, look: () => randomLook(seeded(n), { female: f, ...o }) });
export const BAR = {
  pool: [P('Lucky Lou', 0.18, 50, false, 'I only play for fun. Mostly.'), P('Minnie', 0.34, 100, true, 'Rack em, hon.'), P('Two-Ton Teddy', 0.48, 200, false, 'Loser buys the wings.')],
  darts: [P('Darlene', 0.2, 50, true, 'Mind the wall this time.'), P('Big Mike', 0.36, 100, false, 'Closest to the bull goes first. I went. I go first.'), P('Quad City Kenny', 0.5, 200, false, 'Wire. Every time, the wire.')],
};
export const LEAGUE = {
  pool: [P('Rookie Ron', 0.25, 50, false, 'Is this the end you hold?'), P('Trish', 0.4, 100, true, 'I break. House rules.'), P('Mitch from Silvis', 0.54, 200, false, 'Union break ends at nine.'), P('Shark Sal', 0.68, 300, true, 'You brought your own chalk? Cute.'), P('Old Walt', 0.82, 500, false, 'Been on table one since 1971.', { old: true }), P('Smooth Eddie', 0.95, 500, false, 'Take your time. I will.')],
  darts: [P('Nervous Neil', 0.25, 50, false, 'Sorry in advance.'), P('Bev', 0.4, 100, true, 'Thursday league, three years running.'), P('Tungsten Tom', 0.54, 200, false, 'Twenty-six grams. Feel that.'), P('Double Deb', 0.68, 300, true, 'I only need the one dart.'), P('The Welder', 0.82, 500, false, 'Steady hands pay the bills.'), P('Maximum Marv', 0.95, 500, false, 'One hundred and eighty. Get used to it.')],
};
export const ALLEY = [P('Gutterball Gary', 0.12, 50, false, 'Bumpers? No? OK.'), P('Pam', 0.32, 100, true, 'League night warm-up.'), P('Turkey Tina', 0.52, 200, true, 'Three in a row and I gobble.'), P('Hook Hanson', 0.7, 300, false, 'It comes back. Watch.'), P('Three Hundred Hal', 0.88, 500, false, 'Only did it the once. Still counts.')];

// the ladder: how many of a league you've beaten (this browser)
const KEY = () => skey('tat-league');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY()) || '{}') || {}; } catch { return {}; } };
export const rung = (g) => Math.min(LEAGUE[g].length, load()[g] || 0);
export function beat(g, i) { const o = load(), was = o[g] || 0; if (i < was) return false; o[g] = i + 1; try { localStorage.setItem(KEY(), JSON.stringify(o)); } catch { /* private window */ } return true; }

// the opponent and stake rows of a game's card (stage.js setup). g: pool / darts / bowl
export function rows(g, list, ladder, first) {
  const top = ladder ? rung(g) : 99, tag = (s) => (s < 0.3 ? 'Easy' : s < 0.5 ? 'Decent' : s < 0.65 ? 'Good' : s < 0.8 ? 'Very good' : 'The best in the room');
  const opts = list.map((p, i) => ({ t: p.n, v: i, off: i > top, sub: i > top ? 'Beat the one before first' : `${tag(p.sk)}${STORY ? '' : ` · plays for up to ${money(p.up)}`}` }));
  if (first) opts.unshift(first);
  const st = { id: 'stake', label: 'Stake', i: 0, opts: [] };
  const fill = (rs) => { const p = list[rs[0].opts[rs[0].i].v], left = stakeLeft(g), v = st.opts[st.i]?.v || 0; st.opts = [{ t: 'Free', v: 0, sub: !p || STORY ? '' : left < 20 ? "They've had enough of your money games today" : 'Just for fun' }]; if (p) for (const n of [20, 50, 100, 200, 300, 500]) if (n <= p.up && n <= left) st.opts.push({ t: money(n), v: n, sub: `Winner takes ${money(n * 2)}` }); let k = st.opts.length - 1; while (k > 0 && st.opts[k].v > v) k--; st.i = k; };
  const R = [{ id: 'who', label: 'Against', opts, i: ladder ? Math.min(top, list.length - 1) : 0 }, st]; fill(R); return { rows: R, change: (rs) => fill(rs) };
}
