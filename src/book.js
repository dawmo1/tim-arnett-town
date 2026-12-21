// BETtendorf Sportsbook (Dain, 2026-12-21: "sports betting app"): fake leagues of Quad Cities teams, fixtures from the
// clock (the same for everyone), odds with a house margin, results decided at kick-off and played out live.
// - Fixtures: each league plays a round of 4 games every CYCLE (40 real minutes), its own offset into the cycle, each
//   game DUR minutes long. Pairings and team form come from hashes of the round (public: the odds are worked out from
//   them). Bets are open for the next ROUNDS_AHEAD rounds and close at kick-off (the server's clock when online).
// - Results: a game's score comes from the kick-off seed bookSeed/{kick-off minute} = { k, r } (top level, rules from
//   tools/rules-music.mjs): r is the server's time of the first write, which the rules only allow at or after kick-off,
//   so nobody can work a result out before betting closes. Offline: a random seed made here after kick-off.
// - Odds: each team's score is a distribution (Poisson goals / runs / points; touchdowns + field goals), a tie goes to
//   overtime, so moneyline and over / under probabilities are exact sums; price = 1 / (p x (1 + margin)), the margin
//   from econ.js odds.bk (admin `odds book <margin %>`, default 6%).
// - Bets (saved in the profile as `sb`, a JSON string, rules field added): a single or a parlay of up to MAX_LEGS legs
//   from different games, stake from the bank, MIN_STAKE..MAX_STAKE, payout capped at MAX_PAYOUT. Settled into the bank
//   by this game once every leg's game is over, also on the next load after a break (`settle`, every 5 s).
// No DOM here.
import { net, fbDb } from './net.js';
import { odds as econOdds } from './econ.js';

export const MIN = 60000, CYCLE = 40 * MIN, ROUNDS_AHEAD = 3, MAX_LEGS = 4, MIN_STAKE = 10, MAX_STAKE = 50000, MAX_PAYOUT = 500000, MAX_OPEN = 20, KEEP_SETTLED = 40;
const SEED_KEEP = 30 * 86400000;

// ---------- leagues and teams ----------
// rating: 1 = average (strength goes into each side's scoring rate); sport decides the score model
export const LEAGUES = [
  { id: 'h', name: 'River Ice League', short: 'RIL', sport: 'hockey', icon: '🏒', off: 0, dur: 12, base: 2.9, home: 1.08, ot: 1, per: ['P1', 'P2', 'P3'], otName: 'OT',
    teams: [['Davenport Dredgers', 'DAV', 1.15], ['Moline Ironmen', 'MOL', 1.1], ['Rock Island Rivets', 'RI', 1.0], ['Bettendorf Barge Rats', 'BET', 0.92], ['East Moline Plowshares', 'EM', 0.95], ['Le Claire Eagles', 'LEC', 0.88], ['Silvis Switchmen', 'SIL', 1.02], ['Geneseo Green Wave', 'GEN', 0.97]] },
  { id: 'f', name: 'Corn Belt Football', short: 'CBF', sport: 'football', icon: '🏈', off: 10, dur: 18, base: 2.6, fg: 1.6, home: 1.07, ot: 3, per: ['Q1', 'Q2', 'Q3', 'Q4'], otName: 'OT',
    teams: [['Quad City Combines', 'QCC', 1.18], ['Davenport Steamwheelers', 'DSW', 1.06], ['Moline Tractors', 'MTR', 1.1], ['Rock Island Arsenal', 'RIA', 1.0], ['Bettendorf Bridgemen', 'BBM', 0.9], ['Milan Mudcats', 'MIL', 0.86], ['Coal Valley Miners', 'CVM', 0.95], ['Port Byron Pilots', 'PBP', 0.93]] },
  { id: 'b', name: 'Mississippi Valley Baseball', short: 'MVB', sport: 'baseball', icon: '⚾', off: 20, dur: 16, base: 4.4, home: 1.05, ot: 1, per: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'], otName: 'Extras',
    teams: [['Quad Cities River Hogs', 'QRH', 1.12], ['Davenport Lockmasters', 'DLM', 1.05], ['Moline Muskies', 'MMU', 1.0], ['Rock Island Islanders', 'RII', 1.08], ['Bettendorf Bluffs', 'BBL', 0.95], ['Colona Catfish', 'COL', 0.88], ['Riverdale Rapids', 'RIV', 0.93], ['Andalusia Ferrymen', 'AND', 0.96]] },
  { id: 'k', name: 'Quad Hoops Association', short: 'QHA', sport: 'basketball', icon: '🏀', off: 30, dur: 14, base: 104, home: 1.012, k: 0.14, ot: 5, per: ['Q1', 'Q2', 'Q3', 'Q4'], otName: 'OT',
    teams: [['Davenport Riverkings', 'DRK', 1.06], ['Moline Mallards', 'MML', 1.03], ['Rock Island Raptors', 'RIR', 1.0], ['Bettendorf Bobcats', 'BBC', 0.97], ['East Moline Express', 'EME', 1.01], ['Quad City Corn Dogs', 'QCD', 0.95], ['Silvis Sprockets', 'SSP', 0.98], ['Eldridge Elks', 'ELK', 0.96]] },
];
export const leagueOf = (id) => LEAGUES.find((L) => L.id === id);

// ---------- deterministic randomness ----------
export function hash(...parts) { let h = 2166136261; for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- fixtures ----------
export const kickoff = (L, r) => r * CYCLE + L.off * MIN;
export const roundAt = (L, t) => Math.floor((t - L.off * MIN) / CYCLE); // the round whose kick-off is at or before t
// a team's form for the day (0.9-1.1), public
const form = (L, ti, r) => 0.9 + 0.2 * rng(hash('form', L.id, ti, Math.floor(r / 36)))();
// game id: <kick-off minute><league><index 0-3>
export const gameId = (L, r, i) => `${kickoff(L, r) / MIN}${L.id}${i}`;
export function parseId(id) {
  const m = /^(\d{6,9})([a-z])([0-3])$/.exec(String(id || ''));
  if (!m) return null;
  const L = leagueOf(m[2]); if (!L) return null;
  const k = +m[1] * MIN, r = roundAt(L, k);
  return kickoff(L, r) === k ? { L, r, i: +m[3] } : null;
}
export function round(L, r) {
  const R = rng(hash('pair', L.id, r)), order = L.teams.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return [0, 1, 2, 3].map((i) => game(L, r, i, order[i * 2], order[i * 2 + 1]));
}
export function gameById(id) { const p = parseId(id); return p ? round(p.L, p.r)[p.i] : null; }
const cache = new Map();
function game(L, r, i, h, a) {
  const id = gameId(L, r, i);
  if (cache.has(id)) return cache.get(id);
  const Rh = L.teams[h][2] * form(L, h, r), Ra = L.teams[a][2] * form(L, a, r);
  const g = { id, L, r, i, h, a, k: kickoff(L, r), end: kickoff(L, r) + L.dur * MIN, Rh, Ra };
  Object.assign(g, model(L, Rh, Ra));
  if (cache.size > 600) cache.clear();
  cache.set(id, g);
  return g;
}

// ---------- the score model ----------
function poisson(lam, max) { const p = new Array(max + 1); p[0] = Math.exp(-lam); for (let k = 1; k <= max; k++) p[k] = (p[k - 1] * lam) / k; return p; }
// large rates (basketball): built from the mode outwards (exp(-104) underflows)
function poissonBig(lam, lo, hi) {
  const m = Math.floor(lam), p = new Array(hi + 1).fill(0); p[m] = 1;
  for (let k = m + 1; k <= hi; k++) p[k] = (p[k - 1] * lam) / k;
  for (let k = m - 1; k >= lo; k--) p[k] = (p[k + 1] * k + p[k + 1]) / lam; // p[k] = p[k+1] * (k+1) / lam
  const s = p.reduce((x, y) => x + y, 0); return p.map((x) => x / s);
}
// a team's points distribution (array index = points) and its scoring rate(s)
function dist(L, R, Ro, home) {
  const s = Math.pow(R / Ro, L.k || 0.5) * (home ? L.home : 1 / Math.sqrt(L.home)); // (k: how much strength moves the scoring rate)
  if (L.sport === 'football') {
    const td = L.base * s, fg = L.fg * Math.sqrt(s), pt = poisson(td, 12), pf = poisson(fg, 9), out = new Array(7 * 12 + 3 * 9 + 1).fill(0);
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= 9; b++) out[7 * a + 3 * b] += pt[a] * pf[b];
    return { pmf: out, lam: td, lam2: fg };
  }
  if (L.sport === 'basketball') { const lam = L.base * s; return { pmf: poissonBig(lam, Math.max(0, Math.floor(lam - 60)), Math.ceil(lam + 60)), lam }; }
  const lam = L.base * s; return { pmf: poisson(lam, 25), lam };
}
function model(L, Rh, Ra) {
  const H = dist(L, Rh, Ra, true), A = dist(L, Ra, Rh, false), q = H.lam / (H.lam + A.lam); // q: home's chance in overtime
  let pH = 0, pTie = 0;
  const tot = new Map();
  const add = (t, p) => tot.set(t, (tot.get(t) || 0) + p);
  for (let x = 0; x < H.pmf.length; x++) { const px = H.pmf[x]; if (px < 1e-12) continue;
    for (let y = 0; y < A.pmf.length; y++) { const p = px * A.pmf[y]; if (p < 1e-14) continue;
      if (x > y) { pH += p; add(x + y, p); } else if (x === y) { pTie += p; add(x + y + L.ot, p); } else add(x + y, p);
    } }
  const pHome = pH + pTie * q;
  // the over / under line: the half point that splits the totals closest to even
  const ts = [...tot.keys()].sort((a, b) => a - b); let cum = 0, line = ts[0] + 0.5, best = 9;
  for (const t of ts) { cum += tot.get(t); const d = Math.abs(cum - 0.5); if (d < best) { best = d; line = t + 0.5; } }
  let pOver = 0; for (const [t, p] of tot) if (t > line) pOver += p;
  return { lamH: H.lam, lamA: A.lam, lam2H: H.lam2, lam2A: A.lam2, pmfH: H.pmf, pmfA: A.pmf, q, pHome, line, pOver };
}
export const margin = () => (Number.isFinite(econOdds.bk) ? econOdds.bk : 0.06);
// decimal odds for a chance p with the house margin
export const price = (p, m = margin()) => Math.max(1.01, Math.min(50, Math.round((100 / (Math.max(0.001, p) * (1 + m)))) / 100));
export function prices(g, m = margin()) { return { H: price(g.pHome, m), A: price(1 - g.pHome, m), O: price(g.pOver, m), U: price(1 - g.pOver, m) }; }
export const american = (d) => (d >= 2 ? '+' + Math.round((d - 1) * 100) : '-' + Math.round(100 / (d - 1)));
export const teamName = (g, side) => g.L.teams[side === 'H' ? g.h : g.a][0];
export const teamShort = (g, side) => g.L.teams[side === 'H' ? g.h : g.a][1];
export function pickText(g, pick, line = g.line) { return pick === 'H' ? teamName(g, 'H') : pick === 'A' ? teamName(g, 'A') : `${pick === 'O' ? 'Over' : 'Under'} ${line}`; }

// ---------- seeds ----------
const seeds = new Map(); // kick-off minute -> r
const asking = new Set();
const LKEY = 'tat-book-seeds';
let local = {}; try { local = JSON.parse(localStorage.getItem(LKEY) || '{}') || {}; } catch { local = {}; }
const now = () => (net.online && net.now ? net.now() : Date.now());
export const clock = now;
// the seed of a kick-off (undefined while unknown: ask() fetches it / writes it after kick-off)
export function seedOf(kMin) {
  if (seeds.has(kMin)) return seeds.get(kMin);
  if (!fbDb() && local[kMin]) return local[kMin];
  return undefined;
}
export function ask(kMin) {
  if (seeds.has(kMin) || asking.has(kMin) || now() < kMin * MIN) return;
  const d = fbDb();
  if (!d) { // offline: a seed of our own, kept here
    if (!local[kMin]) { const r = new Uint32Array(1); crypto.getRandomValues(r); local[kMin] = 1 + (r[0] % 2147483646); for (const k of Object.keys(local)) if (+k * MIN < Date.now() - SEED_KEEP) delete local[k]; try { localStorage.setItem(LKEY, JSON.stringify(local)); } catch { /* private mode */ } }
    return;
  }
  asking.add(kMin);
  const { M, db } = d, ref = M.ref(db, 'bookSeed/' + kMin);
  const read = () => M.get(ref).then((s) => { const v = s.val(); if (v && Number.isFinite(v.r)) seeds.set(kMin, v.r); });
  read().then(() => {
    if (seeds.has(kMin)) return;
    return M.set(ref, { k: kMin, r: M.serverTimestamp() }).then(read, read); // (refused = someone got there first, or the clock: read what's there)
  }).catch(() => {}).finally(() => setTimeout(() => asking.delete(kMin), seeds.has(kMin) ? 0 : 4000));
}

// ---------- results ----------
// draw from a distribution with a seeded rng
function draw(pmf, R) { let u = R(), x = 0; for (; x < pmf.length - 1; x++) { u -= pmf[x]; if (u <= 0) break; } return x; }
function drawPois(lam, R) { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; }
// the whole game: final score and every scoring play with its time (0-1 of the game), or null while the seed is unknown
export function result(g) {
  const s = seedOf(g.k / MIN);
  if (s === undefined) return null;
  if (g._res && g._res.s === s) return g._res;
  const R = rng(hash('res', s, g.id)), ev = [];
  const L = g.L;
  const scorePlays = (side, n, pts) => { for (let j = 0; j < n; j++) ev.push({ t: R(), side, pts }); };
  let h = 0, a = 0;
  if (L.sport === 'football') {
    const th = drawPois(g.lamH, R), fh = drawPois(g.lam2H, R), ta = drawPois(g.lamA, R), fa = drawPois(g.lam2A, R);
    scorePlays('H', th, 7); scorePlays('H', fh, 3); scorePlays('A', ta, 7); scorePlays('A', fa, 3); h = 7 * th + 3 * fh; a = 7 * ta + 3 * fa;
  } else if (L.sport === 'basketball') {
    h = draw(g.pmfH, R); a = draw(g.pmfA, R);
    for (const [side, n] of [['H', h], ['A', a]]) { let left = n; while (left > 0) { const p = left === 1 ? 1 : R() < 0.3 && left >= 3 ? 3 : 2; ev.push({ t: R(), side, pts: p }); left -= p; } }
  } else { h = draw(g.pmfH, R); a = draw(g.pmfA, R); scorePlays('H', h, 1); scorePlays('A', a, 1); }
  ev.sort((x, y) => x.t - y.t);
  let ot = false;
  if (h === a) { ot = true; const side = R() < g.q ? 'H' : 'A'; ev.push({ t: 1, side, pts: L.ot, ot: true }); if (side === 'H') h += L.ot; else a += L.ot; }
  g._res = { s, h, a, ot, ev, win: h > a ? 'H' : 'A', total: h + a };
  return g._res;
}
// where a game is at time t: { st: 'soon' | 'live' | 'final' | 'wait' (over, the seed not in yet), h, a, clock text }
export function state(g, t = now()) {
  if (t < g.k) return { st: 'soon', h: 0, a: 0 };
  const res = result(g);
  if (!res) { ask(g.k / MIN); return { st: t >= g.end ? 'wait' : 'live', h: 0, a: 0, clock: 'Starting' }; }
  const f = Math.min(1, (t - g.k) / (g.end - g.k));
  if (f >= 1) return { st: 'final', h: res.h, a: res.a, ot: res.ot, clock: res.ot ? `Final/${g.L.otName}` : 'Final' };
  let h = 0, a = 0; for (const e of res.ev) if (!e.ot && e.t <= f) { if (e.side === 'H') h += e.pts; else a += e.pts; }
  const per = g.L.per, pi = Math.min(per.length - 1, Math.floor(f * per.length));
  return { st: 'live', h, a, clock: per[pi] + (g.L.sport === 'baseball' ? '' : ' ' + Math.max(0, Math.ceil((1 - (f * per.length - pi)) * 15)) + "'") };
}
// a leg's outcome: 'win' | 'lose' | null (not decided yet)
export function legResult(leg) {
  const g = gameById(leg[0]); if (!g) return 'void';
  const st = state(g); if (st.st !== 'final') return null;
  const res = result(g), p = leg[1];
  if (p === 'H' || p === 'A') return res.win === p ? 'win' : 'lose';
  const line = +leg[2];
  return (p === 'O' ? res.total > line : res.total < line) ? 'win' : 'lose';
}

// ---------- fixtures lists for the site ----------
export function upcoming(t = now()) { // every game from the live round to ROUNDS_AHEAD ahead, by kick-off
  const out = [];
  for (const L of LEAGUES) { const r0 = roundAt(L, t); for (let r = r0; r <= r0 + ROUNDS_AHEAD; r++) for (const g of round(L, r)) if (g.end > t - 5 * MIN) out.push(g); }
  return out.sort((x, y) => x.k - y.k || x.L.off - y.L.off || x.i - y.i);
}
export function recent(t = now(), rounds = 3) {
  const out = [];
  for (const L of LEAGUES) { const r0 = roundAt(L, t); for (let r = r0 - rounds; r <= r0; r++) for (const g of round(L, r)) if (g.end <= t) out.push(g); }
  return out.sort((x, y) => y.k - x.k || x.i - y.i);
}

// ---------- bets ----------
// a bet: { i id, s stake, o odds (product, 2 dp), t placed (clock ms), l: [[game id, pick H|A|O|U, line, odds]], r 0 open 1 won 2 lost 3 void, w paid out }
let B = { b: [], n: 0 }, dirty = false, ctx = null;
// main.js: { ready() (profile loaded), bank(), pay(n, why) -> bool (from the bank only), addBank(n, why), save(), feed(text), online() }
export function initBook(c) { ctx = c; setInterval(settle, 5000); }
export function setData(s) {
  let v = null; try { v = typeof s === 'string' ? JSON.parse(s) : null; } catch { v = null; }
  B = v && Array.isArray(v.b) ? { b: v.b.filter((x) => x && Array.isArray(x.l) && Number.isFinite(x.s)), n: +v.n || 0 } : { b: [], n: 0 };
  setTimeout(settle, 1500);
}
export function data() { return B.b.length ? JSON.stringify(B) : undefined; }
export const takeDirty = () => { const d = dirty; dirty = false; return d; };
export const bets = () => B.b;
export const openBets = () => B.b.filter((x) => !x.r);
export function quote(legs, stake) {
  const o = Math.round(legs.reduce((a, l) => a * l[3], 1) * 100) / 100;
  return { o, win: Math.min(MAX_PAYOUT, Math.floor(stake * o)) };
}
// legs: [[game id, pick]]; '' or an error
export function place(picks, stake) {
  if (!ctx?.ready?.()) return 'Still loading your account';
  stake = Math.floor(+stake || 0);
  if (!picks.length) return 'Pick something first';
  if (picks.length > MAX_LEGS) return `Parlays are ${MAX_LEGS} legs at most`;
  if (stake < MIN_STAKE) return `The smallest bet is $${MIN_STAKE}`;
  if (stake > MAX_STAKE) return `The biggest bet is $${MAX_STAKE.toLocaleString('en-US')}`;
  if (openBets().length >= MAX_OPEN) return `You have ${MAX_OPEN} open bets: wait for some to settle`;
  const t = now(), seen = new Set(), legs = [];
  for (const [id, pick] of picks) {
    const g = gameById(id);
    if (!g || !/^[HAOU]$/.test(pick)) return 'That market is gone';
    if (t >= g.k - 5000) return `Betting on ${teamShort(g, 'H')} vs ${teamShort(g, 'A')} closed at kick-off`;
    if (seen.has(id)) return 'A parlay takes one pick per game';
    seen.add(id);
    legs.push([id, pick, g.line, prices(g)[pick]]);
  }
  const q = quote(legs, stake);
  if (Math.floor(ctx.bank()) < stake) return 'Not enough in your bank (bets come out of the bank)';
  if (!ctx.pay(stake, legs.length > 1 ? `Sportsbook: ${legs.length}-leg parlay` : 'Sportsbook bet')) return 'Not enough in your bank';
  B.b.unshift({ i: 'k' + (++B.n).toString(36) + t.toString(36).slice(-4), s: stake, o: q.o, t: Math.round(t), l: legs, r: 0, w: 0 });
  trim(); dirty = true; ctx.save?.();
  return '';
}
function trim() { const open = B.b.filter((x) => !x.r), done = B.b.filter((x) => x.r).slice(0, KEEP_SETTLED); B.b = [...open, ...done].sort((x, y) => y.t - x.t); }
// a leg's game kicked off before the bet was placed (a changed clock): void
export function settle() {
  if (!ctx?.ready?.()) return;
  let any = false;
  for (const bet of B.b) {
    if (bet.r) continue;
    let lost = false, wait = false, void_ = false;
    for (const leg of bet.l) {
      const g = gameById(leg[0]);
      if (!g || bet.t >= g.k) { void_ = true; continue; }
      if (now() - g.end > SEED_KEEP) { void_ = true; continue; } // (too old to look up: the stake back)
      const r = legResult(leg);
      if (r === null) { wait = true; ask(g.k / MIN); } else if (r === 'lose') lost = true;
    }
    if (lost) { bet.r = 2; bet.w = 0; any = true; ctx.feed?.(`Sportsbook: your ${bet.l.length > 1 ? bet.l.length + '-leg parlay' : 'bet'} lost ($${bet.s.toLocaleString('en-US')})`); continue; }
    if (wait) continue;
    if (void_ && bet.l.every((leg) => { const g = gameById(leg[0]); return !g || bet.t >= g.k || now() - g.end > SEED_KEEP; })) { bet.r = 3; bet.w = bet.s; ctx.addBank(bet.s, 'Sportsbook: bet voided, stake back'); any = true; continue; }
    // won (void legs count as odds 1)
    const o = bet.l.reduce((a, leg) => { const g = gameById(leg[0]); return a * (!g || bet.t >= g.k || now() - g.end > SEED_KEEP ? 1 : leg[3]); }, 1);
    bet.r = 1; bet.w = Math.min(MAX_PAYOUT, Math.floor(bet.s * o)); any = true;
    ctx.addBank(bet.w, bet.l.length > 1 ? 'Sportsbook: parlay won' : 'Sportsbook: bet won');
  }
  if (any) { trim(); dirty = true; ctx.save?.(); }
}
// tests
export const _B = () => B;
