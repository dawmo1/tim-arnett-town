// The BargeX stock exchange (the phone browser's www.bargex.com, src/web/sites/stocks.js): parody Quad Cities companies.
// Every client sees the same prices at the same time with no network traffic: a price is a fixed function of the clock
// (net.now(), set by main.js) in 1-minute steps, layered value noise from a fixed seed, so it wanders like a random walk
// at every scale from minutes to weeks. On top of that, what players do moves the market for a while, like GTA V:
// rob corner stores and Tim-Mart dips, wreck cop cars and the cruiser maker climbs, crash a plane and the airline falls.
// Online it's one market for everybody (0.10: rooms/WORLD/mkt, net.js watchMarket / bumpMarket): every player's crimes
// move everyone's prices, and the news says who did it. Offline (or with the rules unpublished) your own doings move
// your own market as before. Holdings and your own effects are saved in the profile (`inv`).
export const STOCKS = [
  { tk: 'BUCK', name: 'Buck & Doe Tractor Co.', what: 'Tractors and farm equipment, based in Moline', base: 412, vol: 1.0, color: '#3d8b37' },
  { tk: 'BELL', name: 'Arnett Belle Riverboat Casino', what: 'Riverboat casino on the Mississippi', base: 58, vol: 1.6, color: '#b8862b' },
  { tk: 'KATS', name: 'Channel Kat Water Taxi Lines', what: 'Riverboats between the Quad Cities', base: 14, vol: 1.4, color: '#2f86b8' },
  { tk: 'QCBR', name: 'Quad City Bank & Rust', what: 'Banking and ATMs', base: 96, vol: 0.6, color: '#1f4e8c' },
  { tk: 'SAPY', name: "Sappy Joe's Pizza", what: 'Taco pizza and the birthday sundae', base: 31, vol: 1.2, color: '#d8402f' },
  { tk: 'HIFE', name: 'Hi-Fee Supermarkets', what: 'Grocery stores', base: 73, vol: 0.7, color: '#c62828' },
  { tk: 'TMRT', name: 'Tim-Mart Convenience Stores', what: 'Gas stations and convenience stores', base: 22, vol: 1.3, color: '#e0a526' },
  { tk: 'BLUE', name: 'Bluelight Fleet Supply', what: 'Police vehicles and equipment', base: 47, vol: 1.1, color: '#2a5bd7' },
  { tk: 'ARMS', name: 'Arnett Arms Holdings', what: 'Firearms and ammunition, family owned', base: 88, vol: 1.2, color: '#a3261f' },
  { tk: 'MOLI', name: 'Mutual of Moline Insurance', what: 'Vehicle insurance', base: 64, vol: 0.8, color: '#6a4bb5' },
  { tk: 'QJET', name: 'QuadJet Airways', what: 'Regional airline at Quad City International', base: 19, vol: 1.8, color: '#11a3a3' },
  { tk: 'GNSK', name: 'Genesick Health System', what: 'Hospitals and clinics', base: 121, vol: 0.7, color: '#0f8a6a' },
  { tk: 'ARSD', name: 'Arsenal Island Dynamics', what: 'Defense contractor', base: 205, vol: 1.0, color: '#556b2f' },
];
// Crypto (Dain, 2026-12-17): parody coins on the same exchange, bought and held like shares (whole coins, saved in `inv`),
// priced the same way from the clock (everyone sees the same) but far wilder: their own swings plus one shared
// "crypto market" wave they all ride together, so the whole board pumps and dumps at once. `crypto: true` keeps them out
// of the stock-only limits. Player-made meme coins are a different thing: src/memecoins.js (the Moonbarge launchpad).
export const CRYPTO = [
  { tk: 'CORN', name: 'Bitcorn', what: 'The original digital corn, mined in Iowa', base: 4200, vol: 1.0, color: '#f2a900', crypto: true, icon: '🌽' },
  { tk: 'ETHN', name: 'Ethanolium', what: 'Smart contracts that run on corn fuel', base: 260, vol: 1.25, color: '#7a8cf0', crypto: true, icon: '⛽' },
  { tk: 'SOYA', name: 'Soylana', what: 'Fast, cheap and down twice a week', base: 38, vol: 1.6, color: '#9945ff', crypto: true, icon: '🫘' },
  { tk: 'DAWG', name: 'Dawgecoin', what: 'Much river. Very barge. Wow.', base: 0.18, vol: 1.9, color: '#c2a633', crypto: true, icon: '🐕' },
  { tk: 'TOAD', name: 'Toadcoin', what: 'A frog from the Mississippi with a cult following', base: 0.042, vol: 2.3, color: '#3fa34d', crypto: true, icon: '🐸' },
];
export const byTk = Object.fromEntries([...STOCKS, ...CRYPTO].map((s) => [s.tk, s]));
let clock = () => Date.now();
export function setClock(f) { clock = f; }
export const now = () => clock();
const MIN = 60000, SEED = 1121; // fixed seed: every client gets the same market

// ---------- the price model ----------
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7 + SEED * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; // -1..1
// smooth value noise: a Catmull-Rom curve through random knots, so the slope never stops dead at a knot (the old
// cosine easing did, which made every layer move in stop-start steps with flat little plateaus between them)
function noise(x, k) {
  const i = Math.floor(x), f = x - i, a = hash(i - 1, k), b = hash(i, k), c = hash(i + 1, k), d = hash(i + 2, k);
  return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f) * 0.8;
}
// [period in minutes, size, clustered]: a few minutes' ticks up to multi-week trends (Dain, 2026-12-17: "more realistic,
// smoother"). The short layers are 'clustered': a slow volatility envelope makes them busy for an hour or two, then
// quiet (idle stretches where the price just drifts), the way real tickers go through calm and choppy spells.
const LAYERS = [[3, 0.0018, 1], [11, 0.004, 1], [37, 0.009, 1], [130, 0.017, 1], [480, 0.028, 0], [1440, 0.042, 0], [4320, 0.07, 0], [14400, 0.13, 0]];
const tkKey = (tk) => tk.charCodeAt(0) * 7 + tk.charCodeAt(1) * 13 + tk.charCodeAt(2) * 31 + (tk.charCodeAt(3) || 0) * 3;
function logMove(s, m) {
  const k = tkKey(s.tk), busy = 0.35 + 1.3 * Math.abs(noise(m / 700 + k * 0.11, k * 10 + 97)); // the volatility envelope
  let v = 0;
  for (let j = 0; j < LAYERS.length; j++) { const [p, a, c] = LAYERS[j]; v += a * (c ? busy : 1) * noise(m / p + k * 0.37, k * 10 + j); }
  return v * s.vol;
}
// what YOU did moves your market: per ticker { d: fraction, t: ms }, fading with a 3-hour time constant
export const inv = { h: {}, e: {}, s: {} }; // h: holdings { tk: { n: shares, c: what they cost in all } }; s: shorts (below)
const TAU = 3 * 3600000;
const fade = (e, ms) => (e && ms >= e.t ? e.d * Math.exp(-(ms - e.t) / TAU) : 0); // (none before it happened)
// How the price takes a piece of news: not a jump in one tick, but a fast move over the first few minutes, a small
// overshoot, then it settles at the new level (and fades out over hours, TAU). Only the latest event's own share
// eases in: what earlier events had already done stays put (the record keeps the running total, rules-checked).
const REACT = 4 * MIN;
const react = (dt) => (1 - Math.exp(-dt / REACT)) + 0.28 * (Math.exp(-dt / (3.5 * REACT)) - Math.exp(-dt / REACT));
const incOf = (tk, w) => { const l = EVENTS[w]; if (!l) return 0; for (const [t, d] of l) if (t === tk) return d; return 0; };
function shown(tk, e, ms) {
  if (!e || !(ms >= e.t)) return 0;
  const inc = incOf(tk, e.w), dt = ms - e.t, k = Math.exp(-dt / TAU);
  return (e.d - inc) * k + inc * k * react(dt);
}
// the shared market (net.js fills it from rooms/WORLD/mkt): { tk: { d, t, w: event kind, n: who } }, null while offline
let shared = null;
export function setShared(m) { shared = m; }
export const isShared = () => !!shared;
const effect = (tk, ms) => shown(tk, shared ? shared[tk] : inv.e[tk], ms); // (what the price shows: news eased in)
const ownEffect = (tk, ms) => fade(inv.e[tk], ms);
// Stocks' swings are squeezed smoothly (Dain, 2026-12-17: "spikes of 15-20, dips of 20-25"): the combined move (noise
// plus players' doings) is eased into about +18% / -24% of the stock's normal level, so the big swings that used to
// reach 30%+ flatten out at the top and bottom instead of being cut off. (s.crypto: coins swing as wide as they like.)
const UP = 0.17, DOWN = 0.27; // log space: e^0.17 = +18.5%, e^-0.27 = -23.7%
const soft = (L) => (L > 0 ? UP * Math.tanh(L / UP) : DOWN * Math.tanh(L / DOWN));
// the price of a share at ms (2 decimals)
export function price(tk, ms = now()) {
  const s = byTk[tk]; if (!s) return 0;
  const m = ms / MIN; // (continuous: it glides between minutes instead of stepping once a minute)
  if (s.crypto) return cryptoPrice(s, m, ms);
  let L = logMove(s, m) + Math.log(Math.max(0.05, 1 + effect(tk, ms)));
  if (!s.crypto) L = soft(L);
  return Math.max(0.5, Math.round(s.base * Math.exp(L) * 100) / 100);
}
// crypto: its own layers (bigger at every scale) times vol, plus the shared crypto wave; 4 decimals under $1
const CLAYERS = [[1, 0.006], [6, 0.015], [40, 0.035], [240, 0.07], [1440, 0.12], [10080, 0.22]];
function cryptoPrice(s, m, ms) {
  let v = 0, w = 0;
  CLAYERS.forEach(([p, a], j) => { v += a * noise(m / p + 3.1, 900 + j); w += a * noise(m / p + 7.7, 950 + j); }); // (v: the shared wave)
  v = v * 1.1 + logMove({ tk: s.tk, vol: 1 }, m) * 0.9 * s.vol + w * 0.4 * s.vol;
  const dp = s.base < 1 ? 1e4 : 100, p = s.base * Math.exp(v) * (1 + effect(s.tk, ms));
  return Math.max(s.base * 0.05, Math.round(p * dp) / dp);
}
// n prices ending now, `span` minutes apart
export function history(tk, n, span = 1) {
  const t = Math.floor(now() / MIN) * MIN, out = [];
  for (let i = n - 1; i >= 0; i--) out.push(i ? price(tk, t - i * span * MIN) : price(tk)); // (the last point: right now)
  return out;
}
export const change = (tk, minutes = 1440) => { const a = price(tk, now() - minutes * MIN), b = price(tk); return (b - a) / a; };

// ---------- game events (main.js / phone.js report what the player did) ----------
const EVENTS = {
  robbery: [['TMRT', -0.035]], casino: [['BELL', -0.09], ['QCBR', -0.01]], copcar: [['BLUE', 0.03]], hitcop: [['BLUE', 0.008]],
  killcop: [['BLUE', 0.015]], carjack: [['MOLI', -0.015]], steal: [['MOLI', -0.01]], crash: [['MOLI', -0.008]],
  kill: [['GNSK', 0.008], ['ARMS', 0.006]], gunfire: [['ARMS', 0.003]], death: [['GNSK', 0.015]], military: [['ARSD', -0.07]],
  plane: [['QJET', -0.07], ['MOLI', -0.02]], killheli: [['BLUE', 0.02], ['QJET', -0.01]],
};
// pusher (main.js): (tk, d, kind) adds to the shared market; batched there (gunfire would be a write a shot)
let pusher = null;
export function setPusher(f) { pusher = f; }
export function event(kind) {
  const list = EVENTS[kind]; if (!list) return;
  const t = now();
  for (const [tk, d] of list) { inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, ownEffect(tk, t) + d)), t: t - 1, w: kind }; pusher?.(tk, d, kind); }
}
// the shared record after adding d at ms (a transaction's update; same clamp and fade as your own)
export function bumped(cur, d, ms, kind, who) {
  const v = Math.max(-0.4, Math.min(0.4, fade(cur && Number.isFinite(cur.d) && Number.isFinite(cur.t) ? cur : null, ms) + d));
  return { d: Math.round(v * 1e4) / 1e4, t: Math.round(ms), w: String(kind || '').slice(0, 12), n: String(who || '').slice(0, 24) };
}
// what's moving the market now, newest first: [{ tk, d (now), t, w, n }] (shared online, else your own)
export function movers() {
  const t = now(), src = shared || inv.e;
  return Object.entries(src).map(([tk, e]) => ({ tk, d: fade(e, t), t: e.t, w: e.w || '', n: e.n || '' })).filter((m) => byTk[m.tk] && Math.abs(m.d) > 0.004).sort((a, b) => b.t - a.t);
}

// ---------- your portfolio ----------
export const held = (tk) => inv.h[tk]?.n || 0;
// ---------- players' own trades move the price (Dain, 2026-12-17) ----------
// A trade of `dollars` pushes the price by 10% x sqrt(dollars / depth), at most 6% a trade: depth is $2M for a cheap stock,
// 80,000 x its base price for dear ones (half that for crypto: thinner books). So $10k of Tim-Mart nudges it ~0.7%, $1M
// ~7% (capped at 6), while $10k of Buck & Doe is ~0.2%. Buys and short covers push up, sells and new shorts push down.
// It goes through the same fading effect as crimes (shared online through rooms/WORLD/mkt, batched by main.js's pusher;
// your own market offline), so the soft limits on stock prices still hold. No free money: a trade fills at the average of
// the price before and after its own push, plus a 0.25% commission, so buying and selling straight back returns the
// price to where it was and loses the commission (and the push fades with time, which always works against you).
export const COMM = 0.0025;
export function impact(tk, dollars) {
  const s = byTk[tk]; if (!s || !(dollars > 0)) return 0;
  const depth = Math.max(2e6, s.base * 8e4) * (s.crypto ? 0.5 : 1);
  return Math.min(0.06, 0.1 * Math.sqrt(dollars / depth));
}
const KIND = { buy: 'buy', sell: 'sell', short: 'short', cover: 'cover' };
// move tk by d now (your own record, and the shared one's local copy online); push: send it to everyone
function move(tk, d, kind, push) {
  const t = now();
  inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, ownEffect(tk, t) + d)), t: t - 1, w: kind };
  if (shared) shared[tk] = bumped(shared[tk], d, t - 1, kind, who());
  if (push) pusher?.(tk, d, kind);
}
let who = () => ''; // (your name on the news line: watchShorts' ctx.name)
// the fill price of trading n (side +1 buys / covers, -1 sells / shorts) at the current price, with the push undone after
function fill(tk, n, side) {
  const p0 = price(tk), d = side * impact(tk, p0 * n);
  if (!d) return { p: p0, d };
  const se = inv.e[tk], sv = shared ? shared[tk] : undefined;
  move(tk, d, '', false);
  const p1 = price(tk);
  if (se === undefined) delete inv.e[tk]; else inv.e[tk] = se;
  if (shared) { if (sv === undefined) delete shared[tk]; else shared[tk] = sv; }
  return { p: (p0 + p1) / 2, d };
}
// what n would cost / fetch / need as collateral now: { p (fill price), total }
export function quote(tk, n, side) {
  n = Math.floor(n); if (!byTk[tk] || n < 1) return null;
  const f = fill(tk, n, side);
  return { p: f.p, total: side > 0 ? Math.ceil(f.p * n * (1 + COMM)) : Math.floor(f.p * n * (1 - COMM)), move: f.d };
}
export function buy(tk, n, pay) {
  n = Math.floor(n);
  if (!byTk[tk] || n < 1) return false;
  const f = fill(tk, n, 1), cost = Math.ceil(f.p * n * (1 + COMM));
  if (!pay(cost, `Bought ${n} ${tk}`)) return false;
  if (f.d) move(tk, f.d, KIND.buy, true);
  const h = (inv.h[tk] ||= { n: 0, c: 0 });
  h.n += n; h.c += cost;
  return cost;
}
// shares sold at today's price (with the sale's own push and the commission); returns what they fetched (the caller pays it into the bank)
export function sell(tk, n) {
  const h = inv.h[tk]; n = Math.floor(n);
  if (!h || n < 1 || n > h.n) return 0;
  const f = fill(tk, n, -1), got = Math.floor(f.p * n * (1 - COMM));
  if (f.d) move(tk, f.d, KIND.sell, true);
  h.c = Math.round(h.c * (1 - n / h.n)); h.n -= n;
  if (!h.n) delete inv.h[tk];
  return got;
}
export function portfolio() {
  let value = 0, cost = 0;
  for (const [tk, h] of Object.entries(inv.h)) { value += price(tk) * h.n; cost += h.c; }
  for (const [tk, x] of Object.entries(inv.s)) { value += shortPayout(tk); cost += x.c; } // (a short counts as what closing it pays back)
  return { value: Math.round(value), cost: Math.round(cost) };
}

// ---------- short positions (Dain, 2026-12-17: "add short positions to the stock market") ----------
// Borrow N shares (or house coins) and sell them at today's price; close later by buying them back. You put up 150% of
// the position as collateral from the bank, held while it's open; closing pays back collateral + (entry - now) x N minus
// the borrow fee (0.2% of the entry value a day for stocks, 1% for crypto, by real time). If losses eat the collateral
// down to 25% of the position's current value it's a margin call: the short is closed for you and whatever is left (never
// less than zero) goes back to the bank. Checked every 20 s while playing (watchShorts) and, after a break, minute by
// minute through the prices you missed, so a spike while you were offline still calls it at the price it happened at.
// Saved in the profile's `inv` as s: { tk: { n, p (average entry), m (collateral held), c (collateral put up), t (fees
// paid up to), k (checked up to) } }. Player meme coins can't be shorted (there's nobody to borrow them from).
export const SHORT = { margin: 1.5, keep: 0.25, fee: 0.002, cfee: 0.01 };
const DAY = 86400000;
export const shortRate = (tk) => (byTk[tk]?.crypto ? SHORT.cfee : SHORT.fee);
export const shortOf = (tk) => inv.s[tk] || null;
const feeOf = (tk, x, ms) => x.p * x.n * shortRate(tk) * Math.max(0, ms - x.t) / DAY;
// what closing the whole short at ms would pay back (can be negative before the clamp)
export function shortEquity(tk, ms = now(), p = price(tk, ms)) { const x = inv.s[tk]; return x ? x.m + (x.p - p) * x.n - feeOf(tk, x, ms) : 0; }
// what closing it all right now would really pay back (buying back moves the price up and pays the commission)
export function shortPayout(tk) { const x = inv.s[tk]; if (!x) return 0; const f = fill(tk, x.n, 1); return Math.max(0, Math.floor(shortEquity(tk, now(), f.p * (1 + COMM)))); }
export const shortFee = (tk, ms = now()) => (inv.s[tk] ? feeOf(tk, inv.s[tk], ms) : 0);
const settle = (tk, x, ms) => { x.m -= feeOf(tk, x, ms); x.t = ms; };
// open (or add to) a short of n at today's price; pay(amount, why) takes the collateral. Returns the collateral or false
export function openShort(tk, n, pay) {
  n = Math.floor(n);
  if (!byTk[tk] || n < 1) return false;
  const f = fill(tk, n, -1), p = f.p * (1 - COMM), t = now(); // (the commission comes off the entry price)
  const col = Math.ceil(p * n * SHORT.margin);
  if (!pay(col, `Short ${n} ${tk}`)) return false;
  if (f.d) move(tk, f.d, KIND.short, true);
  const x = inv.s[tk];
  if (x) { settle(tk, x, t); x.p = (x.p * x.n + p * n) / (x.n + n); x.n += n; x.m += col; x.c += col; x.k = t; }
  else inv.s[tk] = { n, p, m: col, c: col, t, k: t };
  return col;
}
// buy back n of it (all by default): returns what goes back to the bank (0 or more)
export function closeShort(tk, n) {
  const x = inv.s[tk]; if (!x) return 0;
  const t = now(); n = Math.min(x.n, Math.floor(n ?? x.n)); if (n < 1) return 0;
  settle(tk, x, t);
  const fl = fill(tk, n, 1), back = fl.p * (1 + COMM); // (buying them back: its own push up and the commission)
  const f = n / x.n, got = Math.max(0, Math.floor(x.m * f + (x.p - back) * n));
  if (fl.d) move(tk, fl.d, KIND.cover, true);
  x.m *= 1 - f; x.c *= 1 - f; x.n -= n;
  if (x.n < 1 || x.m <= 0) delete inv.s[tk];
  return got;
}
// margin calls since the last check: [{ tk, n, got, p }] (the caller pays `got` into the bank)
export function checkShorts(ms = now()) {
  const out = [];
  for (const [tk, x] of Object.entries(inv.s)) {
    const from = Math.max(x.k || x.t, ms - 30 * DAY);
    let hit = 0;
    for (let m = Math.floor(from / MIN) + 1; m * MIN <= ms; m++) { const t = m * MIN, p = price(tk, t); if (shortEquity(tk, t, p) <= SHORT.keep * p * x.n) { hit = t; break; } }
    if (!hit) { const p = price(tk, ms); if (shortEquity(tk, ms, p) <= SHORT.keep * p * x.n) hit = ms; }
    if (hit) { const p = price(tk, hit), got = Math.max(0, Math.floor(shortEquity(tk, hit, p))); out.push({ tk, n: x.n, got, p }); delete inv.s[tk]; } else x.k = ms;
  }
  return out;
}
// main.js: { addBank(n, why), text(from, msg), save() }: margin calls checked every 20 s
let shortTimer = 0;
export function watchShorts(c) {
  clearInterval(shortTimer);
  if (c.name) who = () => String(c.name() || '');
  shortTimer = setInterval(() => {
    const calls = checkShorts(); if (!calls.length) return;
    for (const r of calls) { if (r.got) c.addBank(r.got, `Margin call ${r.tk}`); c.text?.('BargeX', `Margin call: your short of ${r.n.toLocaleString('en-US')} ${r.tk} was closed at $${r.p.toFixed(r.p < 1 ? 4 : 2)}. ${r.got ? `$${r.got.toLocaleString('en-US')} of your collateral went back to your bank.` : 'Your collateral is gone.'}`); }
    c.save?.();
  }, 20000);
}
// the profile's `inv` record, and back (only known tickers; effects that have faded out are dropped)
export function invData() {
  const t = now(), e = {};
  for (const [tk, x] of Object.entries(inv.e)) { const d = ownEffect(tk, t); if (Math.abs(d) > 0.002) e[tk] = { d: Math.round(d * 1e4) / 1e4, t: Math.round(t) }; }
  const h = {}; for (const [tk, x] of Object.entries(inv.h)) if (byTk[tk] && x.n > 0) h[tk] = { n: x.n, c: Math.round(x.c) };
  const sh = {}; for (const [tk, x] of Object.entries(inv.s)) if (byTk[tk] && x.n > 0) sh[tk] = { n: x.n, p: Math.round(x.p * 1e4) / 1e4, m: Math.round(x.m * 100) / 100, c: Math.round(x.c), t: Math.round(x.t), k: Math.round(x.k) };
  return Object.keys(sh).length ? { h, e, s: sh } : { h, e };
}
export function setInvData(d) {
  inv.h = {}; inv.e = {}; inv.s = {};
  if (!d || typeof d !== 'object') return;
  const ok = (v) => Number.isFinite(v);
  for (const [tk, x] of Object.entries(d.s || {})) if (byTk[tk] && x && ok(x.n) && x.n >= 1 && ok(x.p) && x.p > 0 && ok(x.m) && ok(x.t)) inv.s[tk] = { n: Math.floor(x.n), p: x.p, m: x.m, c: ok(x.c) ? x.c : x.m, t: x.t, k: ok(x.k) ? x.k : x.t };
  for (const [tk, x] of Object.entries(d.h || {})) if (byTk[tk] && x && Number.isFinite(x.n) && x.n >= 1) inv.h[tk] = { n: Math.floor(x.n), c: Math.max(0, +x.c || 0) };
  for (const [tk, x] of Object.entries(d.e || {})) if (byTk[tk] && x && Number.isFinite(x.d) && Number.isFinite(x.t)) inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, x.d)), t: x.t };
}
