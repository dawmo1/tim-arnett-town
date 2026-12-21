// BETtendorf Sportsbook (Dain, 2026-12-21: "sports betting app"): fake leagues of Quad Cities teams, fixtures from the
// clock (the same for everyone), odds with a house margin, results decided at kick-off and played out live.
// - Fixtures: each league plays a round of 4 games every CYCLE (40 real minutes), its own offset into the cycle, each
//   game DUR minutes long. Pairings and team form come from hashes of the round (public: the odds are worked out from
//   them). Bets are open for the next ROUNDS_AHEAD rounds and close at kick-off (the server's clock when online).
// - Results: each minute of a game comes from that real minute's seed bookSeed/{minute} = { k, r } (top level, rules from
//   tools/rules-music.mjs): r is the server's time of the first write, which the rules only allow at or after that
//   minute, so nobody can know more of a game than the minute being played. Offline: random seeds made here.
// - Live betting (Dain, 2026-12-21: "bet on active games ... like kalshi where the odds are shown of whos gonna win"):
//   once a game is under way its moneyline and over / under are repriced every minute from the score so far and the
//   chance of what's left (`chances`, `liveMarket`); the price covers the whole minute being played (its seed is known),
//   so watching the score gives no edge. A side over ~95% is closed. Parlays were dropped (Dain): singles only.
// - Odds: each team's score is a distribution (Poisson goals / runs / points; touchdowns + field goals), a tie goes to
//   overtime, so moneyline and over / under probabilities are exact sums; price = 1 / (p x (1 + margin)), the margin
//   from econ.js odds.bk (admin `odds book <margin %>`, default 6%).
// - Bets (saved in the profile as `sb`, a JSON string, rules field added): one pick each, stake from the bank, MIN_STAKE..MAX_STAKE, payout capped at MAX_PAYOUT. Settled into the bank
//   by this game once every leg's game is over, also on the next load after a break (`settle`, every 5 s).
// No DOM here.
import { net, fbDb } from './net.js';
import { odds as econOdds } from './econ.js';

export const MIN = 60000, CYCLE = 40 * MIN, ROUNDS_AHEAD = 3, MAX_LEGS = 1, MIN_STAKE = 10, MAX_STAKE = 50000, MAX_PAYOUT = 500000, MAX_OPEN = 20, KEEP_SETTLED = 40;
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
// A game is played minute by minute: minute j of a game (j = 0 .. dur-1) is decided by the seed of the real minute it
// is played in (bookSeed/{kick-off minute + j}), overtime by the seed of the end minute. Each seed can only be written
// at or after its own minute, so while a game is live nobody can know more than the minute being played: that's what
// makes live betting safe. The minute's scoring is Poisson with 1/dur of the game's rate, so the whole game has exactly
// the distribution the pre-match odds are worked out from.
function draw(pmf, R) { let u = R(), x = 0; for (; x < pmf.length - 1; x++) { u -= pmf[x]; if (u <= 0) break; } return x; }
function drawPois(lam, R) { if (lam > 30) { const n = Math.round(lam + Math.sqrt(lam) * Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(2 * Math.PI * R())); return Math.max(0, n); } const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; }
const kMinOf = (g) => g.k / MIN;
// one minute's scoring plays [{ t (0-1 of the game), side, pts }], or null while its seed is unknown
function slice(g, j) {
  g._sl = g._sl || [];
  const s = seedOf(kMinOf(g) + j);
  if (s === undefined) return null;
  const c = g._sl[j]; if (c && c.s === s) return c.ev;
  const R = rng(hash('min', s, g.id, j)), L = g.L, n = L.dur, ev = [];
  const at = () => (j + R()) / n;
  const plays = (side, k, pts) => { for (let x = 0; x < k; x++) ev.push({ t: at(), side, pts }); };
  for (const side of ['H', 'A']) {
    const lam = side === 'H' ? g.lamH : g.lamA;
    if (L.sport === 'football') { plays(side, drawPois(lam / n, R), 7); plays(side, drawPois((side === 'H' ? g.lam2H : g.lam2A) / n, R), 3); }
    else if (L.sport === 'basketball') { let left = drawPois(lam / n, R); while (left > 0) { const p = left === 1 ? 1 : R() < 0.3 && left >= 3 ? 3 : 2; ev.push({ t: at(), side, pts: p }); left -= p; } }
    else plays(side, drawPois(lam / n, R), 1);
  }
  ev.sort((x, y) => x.t - y.t);
  g._sl[j] = { s, ev };
  return ev;
}
// the score after minutes 0..j (null while a seed is missing; asks for the missing ones)
export function scoreThrough(g, j) {
  let h = 0, a = 0, miss = false;
  for (let x = 0; x <= j; x++) { const ev = slice(g, x); if (!ev) { ask(kMinOf(g) + x); miss = true; continue; } for (const e of ev) { if (e.side === 'H') h += e.pts; else a += e.pts; } }
  return miss ? null : { h, a };
}
// the whole game: final score and every scoring play, or null while a seed is unknown
export function result(g) {
  const n = g.L.dur, sc = scoreThrough(g, n - 1);
  if (!sc) return null;
  let { h, a } = sc, ot = false;
  const ev = []; for (let j = 0; j < n; j++) ev.push(...slice(g, j));
  if (h === a) {
    const s = seedOf(kMinOf(g) + n); if (s === undefined) { ask(kMinOf(g) + n); return null; }
    ot = true; const side = rng(hash('ot', s, g.id))() < g.q ? 'H' : 'A'; ev.push({ t: 1, side, pts: g.L.ot, ot: true }); if (side === 'H') h += g.L.ot; else a += g.L.ot;
  }
  return { h, a, ot, ev, win: h > a ? 'H' : 'A', total: h + a };
}
// the minute of the game being played at t (-1 before kick-off, dur after the end)
export const minuteAt = (g, t = now()) => (t < g.k ? -1 : Math.min(g.L.dur, Math.floor((t - g.k) / MIN)));
// where a game is at time t: { st: 'soon' | 'live' | 'final' | 'wait' (a seed not in yet), h, a, clock text }
export function state(g, t = now()) {
  if (t < g.k) return { st: 'soon', h: 0, a: 0 };
  if (t >= g.end) {
    const res = result(g);
    return res ? { st: 'final', h: res.h, a: res.a, ot: res.ot, clock: res.ot ? `Final/${g.L.otName}` : 'Final' } : { st: 'wait', h: 0, a: 0 };
  }
  const j = minuteAt(g, t), f = (t - g.k) / (g.end - g.k);
  let h = 0, a = 0;
  for (let x = 0; x <= j; x++) { const ev = slice(g, x); if (!ev) { ask(kMinOf(g) + x); return { st: 'live', h: 0, a: 0, clock: 'Starting', stale: true }; } for (const e of ev) if (e.t <= f) { if (e.side === 'H') h += e.pts; else a += e.pts; } }
  const per = g.L.per, pi = Math.min(per.length - 1, Math.floor(f * per.length));
  return { st: 'live', h, a, clock: per[pi] + (g.L.sport === 'baseball' ? '' : ' ' + Math.max(0, Math.ceil((1 - (f * per.length - pi)) * 15)) + "'") };
}
// a leg's outcome: 'win' | 'lose' | null (not decided yet)
export function legResult(leg) {
  const g = gameById(leg[0]); if (!g) return 'void';
  if (now() < g.end) return null;
  const res = result(g); if (!res) return null;
  const p = leg[1];
  if (p === 'H' || p === 'A') return res.win === p ? 'win' : 'lose';
  const line = +leg[2];
  return (p === 'O' ? res.total > line : res.total < line) ? 'win' : 'lose';
}

// ---------- live chances ----------
// the remaining scoring of one side over a share r of the game (array index = points)
function restPmf(L, lam, lam2, r) {
  if (r <= 0) return [1];
  if (L.sport === 'football') { const pt = poisson(lam * r, 12), pf = poisson(lam2 * r, 9), out = new Array(7 * 12 + 3 * 9 + 1).fill(0); for (let a = 0; a <= 12; a++) for (let b = 0; b <= 9; b++) out[7 * a + 3 * b] += pt[a] * pf[b]; return out; }
  if (L.sport === 'basketball') { const m = lam * r; return m < 20 ? poisson(m, Math.ceil(m + 8 * Math.sqrt(m) + 10)) : poissonBig(m, Math.max(0, Math.floor(m - 7 * Math.sqrt(m))), Math.ceil(m + 7 * Math.sqrt(m))); }
  return poisson(lam * r, 25);
}
// chances once minute j has been played: { pHome, pOver, h, a } (j = -1: before kick-off); null while a seed is missing
const chanceCache = new Map();
export function chances(g, j) {
  if (j < 0) return { pHome: g.pHome, pOver: g.pOver, h: 0, a: 0 };
  const sc = scoreThrough(g, Math.min(j, g.L.dur - 1)); if (!sc) return null;
  const key = `${g.id}|${j}|${sc.h}|${sc.a}`;
  if (chanceCache.has(key)) return chanceCache.get(key);
  const L = g.L, r = Math.max(0, (L.dur - 1 - j) / L.dur), X = restPmf(L, g.lamH, g.lam2H, r), Y = restPmf(L, g.lamA, g.lam2A, r);
  let pH = 0, pO = 0;
  for (let x = 0; x < X.length; x++) { const px = X[x]; if (px < 1e-12) continue;
    for (let y = 0; y < Y.length; y++) { const p = px * Y[y]; if (p < 1e-14) continue;
      const hh = sc.h + x, aa = sc.a + y;
      if (hh > aa) { pH += p; if (hh + aa > g.line) pO += p; } else if (hh === aa) { pH += p * g.q; if (hh + aa + L.ot > g.line) pO += p; } else if (hh + aa > g.line) pO += p;
    } }
  const out = { pHome: Math.min(1, pH), pOver: Math.min(1, pO), h: sc.h, a: sc.a };
  if (chanceCache.size > 3000) chanceCache.clear();
  chanceCache.set(key, out);
  return out;
}
// the home side's chance after each minute so far (for the chart): [pregame, after minute 0, ...]
export function chanceTrail(g, t = now()) {
  const last = Math.min(g.L.dur - 1, minuteAt(g, t)), out = [g.pHome]; // (through the minute being played: its chance is what the price shows)
  for (let j = 0; j <= last; j++) { const c = chances(g, j); if (!c) break; out.push(c.pHome); }
  const res = t >= g.end ? result(g) : null; if (res) out.push(res.win === 'H' ? 1 : 0);
  return out;
}
// the live market of a game at t: { j, c chances, P prices (null = that side is closed) } or null (not live / no data)
export const LIVE_MIN_PRICE = 1.05;
export function liveMarket(g, t = now(), m = margin()) {
  const j = minuteAt(g, t);
  if (j < 0 || j >= g.L.dur || t >= g.end - 3000) return null;
  const c = chances(g, j); if (!c) return null;
  const pr = (p) => { const d = price(p, m); return p > 0.005 && 1 / (p * (1 + m)) >= LIVE_MIN_PRICE ? d : null; };
  return { j, c, P: { H: pr(c.pHome), A: pr(1 - c.pHome), O: pr(c.pOver), U: pr(1 - c.pOver) } };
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
// a bet: one leg [game id, pick, line, odds, j?]; j = the minute of the game a live bet was placed in (none = before
// kick-off). A leg placed outside its window (a changed clock) is void and the stake comes back.
function legOk(bet, leg) {
  const g = gameById(leg[0]); if (!g) return false;
  if (now() - g.end > SEED_KEEP) return false; // (too old to look up)
  if (Number.isInteger(leg[4])) return bet.t >= g.k + leg[4] * MIN && bet.t < g.k + (leg[4] + 1) * MIN && bet.t < g.end;
  return bet.t < g.k;
}
// the price of a pick right now: { d odds, j live minute | undefined } or an error string
export function quoteNow(id, pick, t = now()) {
  const g = gameById(id);
  if (!g || !/^[HAOU]$/.test(pick)) return 'That market is gone';
  if (t < g.k - 5000) return { d: prices(g)[pick] };
  if (t < g.k) return 'Betting reopens once the game is under way';
  const lm = liveMarket(g, t);
  if (!lm) return t >= g.end - 3000 ? 'That game is over' : 'Odds are updating: try again in a moment';
  if (!lm.P[pick]) return 'That side is closed: it is all but decided';
  return { d: lm.P[pick], j: lm.j };
}
// picks: [[game id, pick]] (one); '' or an error. `seen` = the odds the player was shown: a move against them refuses.
export function place(picks, stake, seen) {
  if (!ctx?.ready?.()) return 'Still loading your account';
  stake = Math.floor(+stake || 0);
  if (!picks.length) return 'Pick something first';
  if (picks.length > MAX_LEGS) return 'One pick per bet';
  if (stake < MIN_STAKE) return `The smallest bet is $${MIN_STAKE}`;
  if (stake > MAX_STAKE) return `The biggest bet is $${MAX_STAKE.toLocaleString('en-US')}`;
  if (openBets().length >= MAX_OPEN) return `You have ${MAX_OPEN} open bets: wait for some to settle`;
  const t = now(), [id, pick] = picks[0], q0 = quoteNow(id, pick, t);
  if (typeof q0 === 'string') return q0;
  if (Number.isFinite(seen) && q0.d < seen - 0.004) return `The odds moved to ${q0.d.toFixed(2)}: check and place again`;
  const g = gameById(id), leg = [id, pick, g.line, q0.d];
  if (q0.j !== undefined) leg.push(q0.j);
  const q = quote([leg], stake);
  if (Math.floor(ctx.bank()) < stake) return 'Not enough in your bank (bets come out of the bank)';
  if (!ctx.pay(stake, q0.j !== undefined ? 'Sportsbook: live bet' : 'Sportsbook bet')) return 'Not enough in your bank';
  B.b.unshift({ i: 'k' + (++B.n).toString(36) + t.toString(36).slice(-4), s: stake, o: q.o, t: Math.round(t), l: [leg], r: 0, w: 0 });
  trim(); dirty = true; ctx.save?.();
  return '';
}
function trim() { const open = B.b.filter((x) => !x.r), done = B.b.filter((x) => x.r).slice(0, KEEP_SETTLED); B.b = [...open, ...done].sort((x, y) => y.t - x.t); }
export function settle() {
  if (!ctx?.ready?.()) return;
  let any = false;
  for (const bet of B.b) {
    if (bet.r) continue;
    let lost = false, wait = false;
    const ok = bet.l.map((leg) => legOk(bet, leg));
    bet.l.forEach((leg, i) => { if (!ok[i]) return; const r = legResult(leg); if (r === null) wait = true; else if (r === 'lose') lost = true; });
    if (lost) { bet.r = 2; bet.w = 0; any = true; ctx.feed?.(`Sportsbook: your bet lost ($${bet.s.toLocaleString('en-US')})`); continue; }
    if (wait) continue;
    if (!ok.some(Boolean)) { bet.r = 3; bet.w = bet.s; ctx.addBank(bet.s, 'Sportsbook: bet voided, stake back'); any = true; continue; }
    const o = bet.l.reduce((a, leg, i) => a * (ok[i] ? leg[3] : 1), 1); // (void legs of an old multi-leg bet count as odds 1)
    bet.r = 1; bet.w = Math.min(MAX_PAYOUT, Math.floor(bet.s * o)); any = true;
    ctx.addBank(bet.w, 'Sportsbook: bet won');
    ctx.feed?.(`Sportsbook: your bet won $${bet.w.toLocaleString('en-US')}`);
  }
  if (any) { trim(); dirty = true; ctx.save?.(); }
}
// tests
export const _B = () => B;
