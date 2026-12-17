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
export const byTk = Object.fromEntries(STOCKS.map((s) => [s.tk, s]));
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
export const inv = { h: {}, e: {} }; // h: holdings { tk: { n: shares, c: what they cost in all } }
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
  let L = logMove(s, m) + Math.log(Math.max(0.05, 1 + effect(tk, ms)));
  if (!s.crypto) L = soft(L);
  return Math.max(0.5, Math.round(s.base * Math.exp(L) * 100) / 100);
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
export function buy(tk, n, pay) {
  n = Math.floor(n); const p = price(tk);
  if (!byTk[tk] || n < 1) return false;
  const cost = Math.ceil(p * n);
  if (!pay(cost, `Bought ${n} ${tk}`)) return false;
  const h = (inv.h[tk] ||= { n: 0, c: 0 });
  h.n += n; h.c += cost;
  return cost;
}
// shares sold at today's price; returns what they fetched (the caller pays it into the bank)
export function sell(tk, n) {
  const h = inv.h[tk]; n = Math.floor(n);
  if (!h || n < 1 || n > h.n) return 0;
  const got = Math.floor(price(tk) * n);
  h.c = Math.round(h.c * (1 - n / h.n)); h.n -= n;
  if (!h.n) delete inv.h[tk];
  return got;
}
export function portfolio() {
  let value = 0, cost = 0;
  for (const [tk, h] of Object.entries(inv.h)) { value += price(tk) * h.n; cost += h.c; }
  return { value: Math.round(value), cost: Math.round(cost) };
}
// the profile's `inv` record, and back (only known tickers; effects that have faded out are dropped)
export function invData() {
  const t = now(), e = {};
  for (const [tk, x] of Object.entries(inv.e)) { const d = ownEffect(tk, t); if (Math.abs(d) > 0.002) e[tk] = { d: Math.round(d * 1e4) / 1e4, t: Math.round(t) }; }
  const h = {}; for (const [tk, x] of Object.entries(inv.h)) if (byTk[tk] && x.n > 0) h[tk] = { n: x.n, c: Math.round(x.c) };
  return { h, e };
}
export function setInvData(d) {
  inv.h = {}; inv.e = {};
  if (!d || typeof d !== 'object') return;
  for (const [tk, x] of Object.entries(d.h || {})) if (byTk[tk] && x && Number.isFinite(x.n) && x.n >= 1) inv.h[tk] = { n: Math.floor(x.n), c: Math.max(0, +x.c || 0) };
  for (const [tk, x] of Object.entries(d.e || {})) if (byTk[tk] && x && Number.isFinite(x.d) && Number.isFinite(x.t)) inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, x.d)), t: x.t };
}
