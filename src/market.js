// The BargeX stock exchange (the phone browser's www.bargex.com, src/web/sites/stocks.js): parody Quad Cities companies.
// Every client sees the same prices at the same time with no network traffic: a price is a fixed function of the clock
// (net.now(), set by main.js), built from three parts:
//  1. quiet day-to-day noise: layered smooth value noise from a fixed seed (minutes up to a month), sized so a big
//     company moves about 1-2% on a normal day, squeezed softly into a band round its normal level (mean reversion:
//     nothing climbs or sinks for ever);
//  2. scheduled company events (2026-12-19 overhaul, Dain: "give each stock events that raise, drop, or flatline, or jump
//     up or plummet down"): earnings every 6 game days per company (beat / miss / as expected) and random news picked
//     from the clock (good / bad news, a sudden jump, a crash, a slow rally or slide, a dead-quiet spell); each eases in
//     over minutes and fades back out over a day or two, so the price always drifts home again. The same events for
//     everyone, with a news line each (newsFeed);
//  3. what players do (crimes, big trades), shared online through rooms/WORLD/mkt (net.js watchMarket / bumpMarket).
// Penny stocks are cheap and wild (huge jumps, crashes to pennies). On top of shares: shorts, leveraged longs (2-5x with
// a margin call), dividends paid into the bank every 4 game days (1-2% a real day), and bonds (a coupon every game day,
// 2.5-4% a real day, face value back at maturity, the riskier ones can default). Everything you hold is saved in the profile's `inv`.
export const STOCKS = [
  { tk: 'BUCK', name: 'Buck & Doe Tractor Co.', short: 'Buck & Doe', sec: 'Industrial', what: 'Tractors and farm equipment, based in Moline', base: 412, vol: 0.9, div: 0.016, color: '#3d8b37' },
  { tk: 'BELL', name: 'Arnett Belle Riverboat Casino', short: 'Arnett Belle', sec: 'Leisure', what: 'Riverboat casino on the Mississippi', base: 58, vol: 1.5, div: 0.014, color: '#b8862b' },
  { tk: 'KATS', name: 'Channel Kat Water Taxi Lines', short: 'Channel Kat', sec: 'Transport', what: 'Riverboats between the Quad Cities', base: 14, vol: 1.4, div: 0, color: '#2f86b8' },
  { tk: 'QCBR', name: 'Quad City Bank & Rust', short: 'Bank & Rust', sec: 'Finance', what: 'Banking and ATMs', base: 96, vol: 0.7, div: 0.02, color: '#1f4e8c' },
  { tk: 'SAPY', name: "Sappy Joe's Pizza", short: "Sappy Joe's", sec: 'Consumer', what: 'Taco pizza and the birthday sundae', base: 31, vol: 1.2, div: 0.012, color: '#d8402f' },
  { tk: 'HIFE', name: 'Hi-Fee Supermarkets', short: 'Hi-Fee', sec: 'Consumer', what: 'Grocery stores', base: 73, vol: 0.6, div: 0.018, color: '#c62828' },
  { tk: 'TMRT', name: 'Tim-Mart Convenience Stores', short: 'Tim-Mart', sec: 'Consumer', what: 'Gas stations and convenience stores', base: 22, vol: 1.2, div: 0.01, color: '#e0a526' },
  { tk: 'BLUE', name: 'Bluelight Fleet Supply', short: 'Bluelight Fleet', sec: 'Industrial', what: 'Police vehicles and equipment', base: 47, vol: 1.1, div: 0.012, color: '#2a5bd7' },
  { tk: 'ARMS', name: 'Arnett Arms Holdings', short: 'Arnett Arms', sec: 'Industrial', what: 'Firearms and ammunition, family owned', base: 88, vol: 1.2, div: 0.014, color: '#a3261f' },
  { tk: 'MOLI', name: 'Mutual of Moline Insurance', short: 'Mutual of Moline', sec: 'Finance', what: 'Vehicle insurance', base: 64, vol: 0.8, div: 0.02, color: '#6a4bb5' },
  { tk: 'QJET', name: 'QuadJet Airways', short: 'QuadJet', sec: 'Transport', what: 'Regional airline at Quad City International', base: 19, vol: 1.7, div: 0, color: '#11a3a3' },
  { tk: 'GNSK', name: 'Genesick Health System', short: 'Genesick', sec: 'Health', what: 'Hospitals and clinics', base: 121, vol: 0.7, div: 0.014, color: '#0f8a6a' },
  { tk: 'ARSD', name: 'Arsenal Island Dynamics', short: 'Arsenal Dynamics', sec: 'Industrial', what: 'Defense contractor', base: 205, vol: 1.0, div: 0.014, color: '#556b2f' },
  // (Dain 2026-12-21: "introduce even more stocks"; a new ticker never changes an old one's prices: each has its own key)
  { tk: 'ALCT', name: 'Alcoat Rolling Mills', short: 'Alcoat', sec: 'Industrial', what: 'Aluminium sheet from the big mill in Riverdale', base: 138, vol: 0.9, div: 0.015, color: '#8a9aa8' },
  { tk: 'SLOU', name: 'Slough Street Mortgage', short: 'Slough Street', sec: 'Finance', what: 'Home loans and refinancing', base: 41, vol: 1.1, div: 0.017, color: '#3c6e71' },
  { tk: 'WHIF', name: "Whiffy's Ice Cream", short: "Whiffy's", sec: 'Consumer', what: 'Hand-dipped cones and shakes since forever', base: 27, vol: 1.0, div: 0.013, color: '#e88fb0' },
  { tk: 'BARG', name: 'Big Muddy Barge Lines', short: 'Big Muddy', sec: 'Transport', what: 'Grain and coal barges on the Mississippi', base: 56, vol: 1.2, div: 0.015, color: '#6d5a3a' },
  { tk: 'BNDT', name: 'River Blandits Baseball Club', short: 'River Blandits', sec: 'Leisure', what: 'Minor league baseball at the ballpark by the river', base: 18, vol: 1.4, div: 0, color: '#c8102e' },
  { tk: 'PILL', name: 'Pill Hill Pharmacy', short: 'Pill Hill', sec: 'Health', what: 'Drug stores and drive-thru pharmacies', base: 66, vol: 0.8, div: 0.014, color: '#2e9cca' },
  { tk: 'RIVR', name: 'River Bandwidth Cable', short: 'River Bandwidth', sec: 'Tech', what: 'Cable TV and internet, when it works', base: 34, vol: 1.0, div: 0.011, color: '#5b3fa0' },
  { tk: 'CORX', name: 'Cornfield Computing', short: 'Cornfield', sec: 'Tech', what: 'Data centres in the middle of the corn', base: 152, vol: 1.5, div: 0, color: '#2f9e44' },
  { tk: 'PIXL', name: 'Pixel Prairie Games', short: 'Pixel Prairie', sec: 'Tech', what: 'A game studio in downtown Davenport', base: 24, vol: 1.8, div: 0, color: '#ff6f3c' },
  { tk: 'MIDA', name: 'MidAmeriCorn Energy', short: 'MidAmeriCorn', sec: 'Energy', what: 'Power and gas for the whole area', base: 84, vol: 0.5, div: 0.02, color: '#f0b429' },
  { tk: 'ETHL', name: 'Prairie Gold Ethanol', short: 'Prairie Gold', sec: 'Energy', what: 'Turns corn into fuel', base: 29, vol: 1.3, div: 0.012, color: '#c9a227' },
  { tk: 'RIVF', name: 'Riverfront Realty Trust', short: 'Riverfront Realty', sec: 'Real Estate', what: 'Lofts and apartments downtown', base: 47, vol: 0.7, div: 0.019, color: '#7d5ba6' },
  { tk: 'MALL', name: 'Two Parks Mall Trust', short: 'Two Parks', sec: 'Real Estate', what: 'Owns the big shopping malls', base: 21, vol: 1.1, div: 0.018, color: '#b5651d' },
];
// Penny stocks (2026-12-19): tiny companies at pennies to a few dollars. They swing 5-10% on a quiet day, and their news
// is huge: a jump can double or triple them, a crash can leave them at a cent or two for days. No dividends.
export const PENNY = [
  { tk: 'MUDD', name: 'Mud Flats Mining Corp.', short: 'Mud Flats', sec: 'Penny', what: 'Says there is gold in the Rock River. There is mud.', base: 0.42, vol: 9.7, color: '#8d6e4a', penny: true },
  { tk: 'HOGZ', name: 'Hog Heaven BioFuels', short: 'Hog Heaven', sec: 'Penny', what: 'Turns pig farm leftovers into fuel. Allegedly.', base: 1.35, vol: 8.3, color: '#d4789a', penny: true },
  { tk: 'BAIT', name: 'Slough Bait & Tackle Inc.', short: 'Slough Bait', sec: 'Penny', what: 'One bait shop on Credit Island and big plans', base: 0.18, vol: 10.6, color: '#4f8f6f', penny: true },
  { tk: 'VAPR', name: 'Cloud Nine Vapor Holdings', short: 'Cloud Nine', sec: 'Penny', what: 'Vape lounges in strip malls', base: 2.8, vol: 7.4, color: '#9b7fd4', penny: true },
  { tk: 'ZAPP', name: 'Zapp River Power Startups', short: 'Zapp River', sec: 'Penny', what: 'Water wheels on the Mississippi that power one lamp', base: 0.07, vol: 11.5, color: '#e6c229', penny: true },
];
// Crypto (Dain, 2026-12-17): parody coins on the same exchange, bought and held like shares (whole coins, saved in `inv`),
// priced the same way from the clock (everyone sees the same) but far wilder: their own swings plus one shared
// "crypto market" wave they all ride together, so the whole board pumps and dumps at once. `crypto: true` keeps them out
// of the stock-only limits. Player-made meme coins are a different thing: src/memecoins.js (the Moonbarge launchpad).
export const CRYPTO = [
  { tk: 'CORN', name: 'Bitcorn', short: 'Bitcorn', sec: 'Crypto', what: 'The original digital corn, mined in Iowa', base: 4200, vol: 1.0, color: '#f2a900', crypto: true, icon: '🌽' },
  { tk: 'ETHN', name: 'Ethanolium', short: 'Ethanolium', sec: 'Crypto', what: 'Smart contracts that run on corn fuel', base: 260, vol: 1.25, color: '#7a8cf0', crypto: true, icon: '⛽' },
  { tk: 'SOYA', name: 'Soylana', short: 'Soylana', sec: 'Crypto', what: 'Fast, cheap and down twice a week', base: 38, vol: 1.6, color: '#9945ff', crypto: true, icon: '🫘' },
  { tk: 'DAWG', name: 'Dawgecoin', short: 'Dawgecoin', sec: 'Crypto', what: 'Much river. Very barge. Wow.', base: 0.18, vol: 1.9, color: '#c2a633', crypto: true, icon: '🐕' },
  { tk: 'TOAD', name: 'Toadcoin', short: 'Toadcoin', sec: 'Crypto', what: 'A frog from the Mississippi with a cult following', base: 0.042, vol: 2.3, color: '#3fa34d', crypto: true, icon: '🐸' },
];
export const SECTORS = ['Industrial', 'Finance', 'Consumer', 'Transport', 'Leisure', 'Health', 'Tech', 'Energy', 'Real Estate'];
// Sector funds (ETFs, Dain 2026-12-21): a basket of every company in a sector (or the penny board), equal weight. Its price
// is its base x the basket's average move, plus a small push of its own from players' trades (a deep book: $30M of
// depth, at most +-3%). No news or earnings of their own (their page shows the members' news); dividend = the members'
// average less a 0.1% fee; leverage up to 3x.
export const ETFS = [
  ['QCIX', 'QC Index Fund', 'All', '#e9c46a', 100], // (the QC index itself, buyable: Dain 2026-12-21; price = the index / 10)
  ['XIND', 'Heartland Industrial Fund', 'Industrial', '#556b2f', 60],
  ['XFIN', 'River City Financials Fund', 'Finance', '#1f4e8c', 40],
  ['XCON', 'Main Street Consumer Fund', 'Consumer', '#d8402f', 35],
  ['XTRN', 'Rail & River Transport Fund', 'Transport', '#2f86b8', 30],
  ['XFUN', 'Leisure & Gaming Fund', 'Leisure', '#b8862b', 25],
  ['XHLT', 'Health Care Fund', 'Health', '#0f8a6a', 50],
  ['XTEC', 'Silicon Prairie Tech Fund', 'Tech', '#5b3fa0', 45],
  ['XNRG', 'Corn Belt Energy Fund', 'Energy', '#f0b429', 30],
  ['XRET', 'Riverfront Real Estate Fund', 'Real Estate', '#7d5ba6', 25],
  ['XPNY', 'Penny Lottery Fund', 'Penny', '#9b7fd4', 5],
].map(([tk, name, of, color, base]) => {
  const hold = (of === 'Penny' ? PENNY : STOCKS).filter((s) => of === 'All' || s.sec === of).map((s) => s.tk);
  const mem = hold.map((t) => [...STOCKS, ...PENNY].find((s) => s.tk === t)), divs = mem.map((m) => m.div || 0);
  const div = Math.max(0, divs.reduce((a, d) => a + d, 0) / divs.length - 0.001);
  return { tk, name, short: name.replace(/ Fund$/, ''), sec: 'Fund', of, what: of === 'All' ? `The whole QC index: all ${hold.length} big companies in one ticket` : of === 'Penny' ? 'Every penny stock in one ticket: still wild' : `Every ${of.toLowerCase()} company on BargeX in one ticket`, hold, base, vol: mem.reduce((a, m) => a + m.vol, 0) / mem.length / Math.sqrt(mem.length), div: Math.round(div * 1e4) / 1e4, color, etf: true };
});
export const ALL = [...STOCKS, ...PENNY, ...ETFS, ...CRYPTO];
export const byTk = Object.fromEntries(ALL.map((s) => [s.tk, s]));
let clock = () => Date.now();
export function setClock(f) { clock = f; }
export const now = () => clock();
const MIN = 60000, HOUR = 3600000, DAY = 86400000, SEED = 1121; // fixed seed: every client gets the same market
export const GDAY = 2280000; // one game day in real ms (daynight.js DAY_SECONDS = 2280; not imported so this file runs in node)
export const decimals = (p) => (p < 1 ? 4 : 2);

// ---------- the quiet noise ----------
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7 + SEED * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; // -1..1
const hash01 = (i, k) => (hash(i, k) + 1) / 2;
// ---------- the day seed (review ECO-10, 2026-12-20) ----------
// Company news, earnings results and bond defaults used to come from the clock alone, so anyone could compute next
// week's crash today. Now each real (UTC) day has a random number at rooms/WORLD/mktSeed/{day} (net.js watchMktSeed:
// written once by the first game that sees the day start, the rules allow only today's key, once), mixed into those
// hashes for things that happen on that day. Past days stay the same for everyone (charts don't change); a day without
// a seed (rules not published, offline, or before SEED_FROM) keeps the old fixed hashes, so the history before the
// change never moves. The quiet noise stays seeded by the clock (it is small).
export const SEED_FROM = 20809; // 2026-12-22 UTC: days before it never use a seed
let seeds = {};
export const dayKey = (ms) => Math.floor(ms / DAY);
export function setSeeds(m) {
  const n = {};
  for (const [d, v] of Object.entries(m || {})) if (/^[0-9]{5,6}$/.test(d) && Number.isFinite(v) && v >= 1) n[d] = Math.floor(v);
  if (JSON.stringify(n) === JSON.stringify(seeds)) return;
  seeds = n; evCache.clear();
}
export const seedOf = (day) => seeds[day] || 0;
// the salt for something happening at ms (0 = the old hash)
const saltAt = (ms) => { const d = Math.floor(ms / DAY); return d >= SEED_FROM && seeds[d] ? 1 + (seeds[d] % 999983) : 0; };
const hashS = (i, k, salt) => { if (!salt) return hash01(i, k); const s = Math.sin(i * 127.1 + k * 311.7 + SEED * 74.7 + salt * 0.6180339887) * 43758.5453; return s - Math.floor(s); }; // 0..1; salt 0 = hash01
// smooth value noise: a Catmull-Rom curve through random knots (the slope never stops dead at a knot)
function noise(x, k) {
  const i = Math.floor(x), f = x - i, a = hash(i - 1, k), b = hash(i, k), c = hash(i + 1, k), d = hash(i + 2, k);
  return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f) * 0.8;
}
// [period in minutes, size, clustered]. Sized (2026-12-19) so vol 1 moves about 1.2% on a typical day, 3-4% over a
// week and 6-8% over a month (the old layers moved ~15% a day). The short layers ride a slow volatility envelope (busy
// spells and quiet ones) and go almost still during a company's flat spell.
const LAYERS = [[2, 0.0008, 1], [7, 0.0015, 1], [23, 0.0026, 1], [80, 0.0045, 1], [300, 0.0075, 1], [1440, 0.0145, 0], [4320, 0.02, 0], [14400, 0.03, 0], [43200, 0.042, 0]];
const tkKey = (tk) => tk.charCodeAt(0) * 7 + tk.charCodeAt(1) * 13 + tk.charCodeAt(2) * 31 + (tk.charCodeAt(3) || 0) * 3;
const KEY = Object.fromEntries(ALL.map((s) => [s.tk, tkKey(s.tk)]));
function logMove(s, m, calm = 1) {
  const k = KEY[s.tk] ?? tkKey(s.tk), busy = 0.45 + 1.1 * Math.abs(noise(m / 700 + k * 0.11, k * 10 + 97)); // the volatility envelope
  let v = 0;
  for (let j = 0; j < LAYERS.length; j++) { const [p, a, c] = LAYERS[j]; v += a * (c ? busy * calm : 1) * noise(m / p + k * 0.37, k * 10 + j); }
  return v * s.vol;
}

// ---------- scheduled company events ----------
// Every BLOCK (4 real hours, offset per company) a company may get one piece of news at a time picked from the clock;
// earnings come every EARN (6 game days) on its own day. An event: { tk, t, k: kind, a: log-size, r: ease-in ms, d: fade
// ms, len: flat spell ms }. Its move eases in over `r` (a fast reaction, then a small overshoot) and fades over `d`.
const BLOCK = 8 * HOUR, EARN = 90 * GDAY, LOOK = 14 * DAY; // (anything older than LOOK has faded out: the last 3 days of it fade smoothly to nothing)
// kind: [chance share, size range (log), ease-in ms, fade ms]; stocks, penny stocks and coins have their own tables
const KINDS = {
  // (ease-ins lengthened 2026-12-21, Dain: "they just go straight up or down": a 3-minute move drew as a cliff on every chart)
  stock: { good: [30, [0.006, 0.018], 20 * MIN, 3 * DAY], bad: [30, [-0.018, -0.006], 20 * MIN, 3 * DAY], jump: [5, [0.06, 0.13], 40 * MIN, 5 * DAY], crash: [4, [-0.2, -0.09], 40 * MIN, 4 * DAY],
    rally: [8, [0.012, 0.03], 120 * MIN, 3 * DAY], slide: [8, [-0.03, -0.012], 120 * MIN, 3 * DAY], flat: [16, [0, 0], 0, 0] },
  penny: { good: [24, [0.04, 0.12], 15 * MIN, 3 * DAY], bad: [24, [-0.12, -0.04], 15 * MIN, 3 * DAY], jump: [8, [0.45, 1.25], 25 * MIN, 4 * DAY], crash: [8, [-2.0, -0.6], 25 * MIN, 5 * DAY],
    rally: [9, [0.1, 0.25], 90 * MIN, 3 * DAY], slide: [9, [-0.25, -0.1], 90 * MIN, 3 * DAY], flat: [14, [0, 0], 0, 0] },
  crypto: { good: [26, [0.03, 0.07], 12 * MIN, 2 * DAY], bad: [26, [-0.07, -0.03], 12 * MIN, 2 * DAY], jump: [12, [0.1, 0.25], 20 * MIN, 3 * DAY], crash: [12, [-0.3, -0.1], 20 * MIN, 3 * DAY],
    rally: [9, [0.05, 0.12], 90 * MIN, 2 * DAY], slide: [9, [-0.12, -0.05], 90 * MIN, 2 * DAY], flat: [6, [0, 0], 0, 0] },
};
const RATE = { stock: 0.18, penny: 0.3, crypto: 0.22 }; // chance of news in a block
const kindsOf = (s) => (s.penny ? 'penny' : s.crypto ? 'crypto' : 'stock');
const evCache = new Map();
function blockEvent(s, b) {
  const key = s.tk + b; let e = evCache.get(key);
  if (e !== undefined) return e;
  if (evCache.size > 40000) evCache.clear();
  const k = KEY[s.tk], tab = kindsOf(s), sa = saltAt(b * BLOCK + bPh(k)), H = (i, j) => hashS(i, j, sa); // (salted by the day the block starts)
  e = null;
  if (H(b, k * 3 + 11) < RATE[tab]) {
    const T = KINDS[tab], tot = Object.values(T).reduce((a, x) => a + x[0], 0);
    let u = H(b, k * 3 + 12) * tot, kind = 'flat';
    for (const [n, x] of Object.entries(T)) { if ((u -= x[0]) < 0) { kind = n; break; } }
    const [, [lo, hi], r, d] = T[kind], off = H(b, k * 3 + 13) * BLOCK * 0.9;
    const t = Math.round(b * BLOCK + bPh(k) + off);
    e = { tk: s.tk, t, k: kind, a: lo + (hi - lo) * H(b, k * 3 + 14), r, d: d * (0.7 + 0.6 * H(b, k * 3 + 15)), len: kind === 'flat' ? (3 + 4 * H(b, k * 3 + 16)) * HOUR : 0, v: Math.floor(H(b, k * 3 + 17) * 1e6) };
  }
  evCache.set(key, e);
  return e;
}
// earnings: every EARN per company, its own phase; beat / miss / as expected
function earnEvent(s, q) {
  const key = s.tk + 'E' + q; let e = evCache.get(key);
  if (e !== undefined) return e;
  const k = KEY[s.tk], t = Math.round(q * EARN + ePh(k)), sa = saltAt(t), u = hashS(q, k * 5 + 21, sa), z = hashS(q, k * 5 + 22, sa); // (salted by its own day)
  const big = s.penny ? 3.5 : s.crypto ? 0 : 1; // (coins have no earnings)
  if (!big) e = null;
  else if (u < 0.42) e = { tk: s.tk, t, k: 'beat', a: big * (0.01 + 0.045 * z * z), r: 25 * MIN, d: 4 * DAY, len: 0, v: Math.floor(z * 1e6) };
  else if (u < 0.8) e = { tk: s.tk, t, k: 'miss', a: -big * (0.012 + 0.05 * z * z), r: 25 * MIN, d: 4 * DAY, len: 0, v: Math.floor(z * 1e6) };
  else e = { tk: s.tk, t, k: 'inline', a: big * 0.004 * (z - 0.5), r: 5 * MIN, d: 2 * DAY, len: 0, v: Math.floor(z * 1e6) };
  evCache.set(key, e);
  return e;
}
// each company's own phase (spread evenly, so earnings and news don't all land at once)
const bPh = (k) => Math.floor(hash01(k, 7001) * BLOCK), ePh = (k) => Math.floor(hash01(k, 7002) * EARN);
const blockOf = (s, ms) => Math.floor((ms - bPh(KEY[s.tk])) / BLOCK);
const earnOf = (s, ms) => Math.floor((ms - ePh(KEY[s.tk])) / EARN);
// every event of tk that started in (from, to]
export function eventsOf(tk, from, to) {
  const s = byTk[tk]; if (!s || s.etf) return [];
  const out = [];
  for (let b = blockOf(s, from) - 1; b <= blockOf(s, to); b++) { const e = blockEvent(s, b); if (e && e.t > from && e.t <= to) out.push(e); }
  for (let q = earnOf(s, from) - 1; q <= earnOf(s, to); q++) { const e = earnEvent(s, q); if (e && e.t > from && e.t <= to) out.push(e); }
  return out.sort((a, b) => a.t - b.t);
}
// the next earnings date of tk after ms
export function nextEarnings(tk, ms = now()) { const s = byTk[tk]; if (!s || s.crypto || s.etf) return 0; for (let q = earnOf(s, ms); ; q++) { const t = Math.round(q * EARN + ePh(KEY[s.tk])); if (t > ms) return t; } }
// ease-in with a little overshoot (same shape as players' news)
const ease = (dt, r) => (r <= 0 ? 1 : (1 - Math.exp(-dt / r)) + 0.22 * (Math.exp(-dt / (3.5 * r)) - Math.exp(-dt / r)));
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// { shift: log move from events now, calm: 0.12..1 (a flat spell stills the short noise) }
function eventState(s, ms) {
  let shift = 0, calm = 1;
  const one = (e) => {
    if (!e || e.t > ms) return;
    const dt = ms - e.t;
    if (e.k === 'flat') { if (dt < e.len) { const w = smooth(Math.min(dt, e.len - dt) / (25 * MIN)); calm *= 1 - 0.88 * w; } return; }
    if (dt >= LOOK) return;
    shift += e.a * ease(dt, e.r) * Math.exp(-dt / e.d) * (1 - smooth((dt - LOOK + 3 * DAY) / (3 * DAY)));
  };
  const b1 = blockOf(s, ms), b0 = blockOf(s, ms - LOOK);
  for (let b = b0; b <= b1; b++) one(blockEvent(s, b));
  if (!s.crypto) { const q1 = earnOf(s, ms), q0 = earnOf(s, ms - LOOK); for (let q = q0; q <= q1; q++) one(earnEvent(s, q)); }
  return { shift, calm };
}

// ---------- what players did ----------
// what YOU did moves your market: per ticker { d: fraction, t: ms }, fading with a 3-hour time constant
// h: holdings { tk: { n, c: what they cost in all } }; s: shorts; l: leveraged longs; b: bonds; dv: dividends counted up to
export const inv = { h: {}, e: {}, s: {}, l: {}, b: {}, dv: 0 };
const TAU = 3 * HOUR;
const fade = (e, ms) => (e && ms >= e.t ? e.d * Math.exp(-(ms - e.t) / TAU) : 0); // (none before it happened)
// How the price takes a piece of player news: a fast move over the first few minutes, a small overshoot, then it settles
// and fades out over hours (TAU). Only the latest event's own share eases in (the record keeps the running total).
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

// ---------- the price ----------
// The quiet noise plus players' doings are squeezed softly into a narrow band (big companies about +13% / -15% of their
// normal level), then the company's events go on top, and the total is squeezed into a wider band, so even a pile of bad
// news can't sink a big company for good and a run of good news can't lift it for ever.
const squeeze = (L, up, down) => (L > 0 ? up * Math.tanh(L / up) : down * Math.tanh(L / down));
const BAND = { stock: [0.12, 0.16, 0.4, 0.55], penny: [0.7, 1.1, 1.7, 3.4], crypto: [0.6, 0.8, 1.0, 1.3] };
// the price of a share at ms
export function price(tk, ms = now()) {
  const s = byTk[tk]; if (!s) return 0;
  if (s.etf) return fundPrice(s, ms);
  const m = ms / MIN, ev = eventState(s, ms), band = BAND[kindsOf(s)], c = ctlState(s, ms);
  let L;
  if (s.crypto) L = cryptoMove(s, m, ev.calm);
  else L = logMove(s, m, ev.calm);
  L = squeeze(L * c.vol + Math.log(Math.max(0.05, 1 + effect(tk, ms))), band[0], band[1]);
  L = squeeze(L + ev.shift, band[2], band[3]) + c.shift; // (an admin's move goes on top, unsqueezed: +20% is +20%)
  const p = s.base * Math.exp(L), dp = p < 1 ? 1e4 : 100;
  return Math.max(s.penny ? 0.0005 : s.crypto ? s.base * 0.05 : 0.5, Math.round(p * dp) / dp);
}
// a fund: the members' average move (each member's price as it is, admin moves included), its own small push from
// players' trades, and only the admin moves aimed at the fund itself
function fundPrice(s, ms) {
  let v = 0; for (const t of s.hold) v += price(t, ms) / byTk[t].base;
  let L = Math.log(v / s.hold.length) + squeeze(Math.log(Math.max(0.05, 1 + effect(s.tk, ms))), 0.03, 0.03);
  if (ctls.length) for (const c of ctls) if (c.tk === s.tk) { const w = ctlWeight(c, ms); if (w && c.k !== 'v') L += c.a * w; }
  const p = s.base * Math.exp(L), dp = p < 1 ? 1e4 : 100;
  return Math.max(s.penny ? 0.0005 : 0.05, Math.round(p * dp) / dp);
}
// ---------- admin controls (hidden economy rebalancing, src/econ.js from rooms/WORLD/econ/st) ----------
// A control is { tk: a ticker | 'MKT' (every stock and penny stock) | 'COIN' (every coin), k: 'm' move | 'v' volatility,
// a: log move (m), x: noise multiplier (v), t: start (server ms), r: ease-in ms, e?: end (when it starts to fade), f?: fade
// ms, n?: headline, v?: picks the stock news line }. Nothing changes before t, so charts never jump when one is added; an
// end only touches what comes after it. Same records on every client = same prices for everyone.
let ctls = [], ctlBy = new Map();
const ctlFor = (s) => { let l = ctlBy.get(s.tk); if (!l) { l = ctls.filter((c) => c.tk === s.tk || (c.tk === 'MKT' && !s.crypto) || (c.tk === 'COIN' && s.crypto)); ctlBy.set(s.tk, l); } return l; };
export function setControls(map) {
  const ok = (v) => Number.isFinite(v);
  ctls = Object.entries(map || {}).map(([id, c]) => ({ id, ...c })).filter((c) => c && typeof c.tk === 'string' && (byTk[c.tk] || c.tk === 'MKT' || c.tk === 'COIN')
    && ok(c.t) && ok(c.r) && c.r >= 0 && (c.k === 'v' ? ok(c.x) && c.x >= 0 : ok(c.a)) && (c.e === undefined || ok(c.e)) && (c.f === undefined || ok(c.f)));
  ctls.sort((a, b) => a.t - b.t);
  ctlBy = new Map(); // (prices read the new list from the next call on)
}
export const controls = () => ctls;
// how far in a control is at ms: 0 before t, eased up to 1 over r, back to 0 over f after e
export function ctlWeight(c, ms) {
  if (ms <= c.t) return 0;
  let w = c.r > 0 ? smooth((ms - c.t) / c.r) : 1;
  if (Number.isFinite(c.e) && ms > c.e) w *= 1 - ((c.f || 0) > 0 ? smooth((ms - c.e) / c.f) : 1);
  return w;
}
function ctlState(s, ms) {
  const l = ctls.length ? ctlFor(s) : null;
  if (!l || !l.length) return NO_CTL;
  let shift = 0, vol = 1;
  for (const c of l) { const w = ctlWeight(c, ms); if (!w) continue; if (c.k === 'v') vol *= 1 + (c.x - 1) * w; else shift += c.a * w; }
  return { shift, vol };
}
const NO_CTL = { shift: 0, vol: 1 };
// the kind of company news a move looks like (for its tag and the stock news line)
export function ctlKind(c) {
  if (!c.a) return 'good';
  if (Math.abs(c.a) >= 0.08 && c.r <= 30 * MIN) return c.a > 0 ? 'jump' : 'crash';
  if (c.r >= 90 * MIN) return c.a > 0 ? 'rally' : 'slide';
  return c.a > 0 ? 'good' : 'bad';
}
// crypto: its own layers times vol, plus the shared crypto wave (tamed 2026-12-19: about 3-5% on a normal day)
const CLAYERS = [[1, 0.0012, 1], [6, 0.003, 1], [40, 0.007, 1], [240, 0.014, 1], [1440, 0.03, 0], [10080, 0.07, 0], [43200, 0.12, 0]];
function cryptoMove(s, m, calm) {
  let v = 0, w = 0;
  CLAYERS.forEach(([p, a, c]) => { const f = c ? calm : 1; v += a * noise(m / p + 3.1, 900 + p) ; w += a * f * noise(m / p + 7.7 + KEY[s.tk] * 0.13, 950 + p + KEY[s.tk]); });
  return v * 1.0 + w * 0.8 * s.vol;
}
// n prices ending now, `span` minutes apart
export function history(tk, n, span = 1) {
  const t = Math.floor(now() / MIN) * MIN, out = [];
  for (let i = n - 1; i >= 0; i--) out.push(i ? price(tk, t - i * span * MIN) : price(tk)); // (the last point: right now)
  return out;
}
// n candles ending now, each `span` minutes: [{ o, h, l, c, t }] (high / low sampled inside the candle)
export function candles(tk, n, span) {
  const end = now(), step = span * MIN, t0 = Math.floor(end / step) * step, out = [];
  const sub = Math.max(4, Math.min(12, Math.round(span / 2)));
  for (let i = n - 1; i >= 0; i--) {
    const a = t0 - i * step, b = Math.min(end, a + step);
    let o = price(tk, a), hi = o, lo = o, c = o;
    for (let j = 1; j <= sub; j++) { c = price(tk, a + (b - a) * j / sub); if (c > hi) hi = c; if (c < lo) lo = c; }
    out.push({ o, h: hi, l: lo, c, t: a });
  }
  return out;
}
export const change = (tk, minutes = 1440) => { const a = price(tk, now() - minutes * MIN), b = price(tk); return (b - a) / a; };
// a day's open / high / low (the last 24 hours) and the 30-day range
export function stats(tk) {
  const t = now(), d = candles(tk, 24, 60), m = [];
  for (let i = 0; i <= 60; i++) m.push(price(tk, t - i * 12 * HOUR));
  return { open: d[0].o, high: Math.max(...d.map((c) => c.h)), low: Math.min(...d.map((c) => c.l)), hi30: Math.max(...m), lo30: Math.min(...m) };
}
// how jumpy a stock is, in words (from its quiet noise and its news table)
export const riskOf = (s) => (s.etf ? (s.of === 'Penny' ? 'High' : 'Low') : s.crypto ? 'Very high' : s.penny ? 'Extreme' : s.vol >= 1.4 ? 'High' : s.vol >= 1 ? 'Medium' : 'Low');
// an index: the average move of a group, scaled to 1000 at their normal levels
export function indexOf(list, ms = now()) { let v = 0; for (const s of list) v += price(s.tk, ms) / s.base; return 1000 * v / list.length; }
export function indexHistory(list, n, span) { const t = Math.floor(now() / MIN) * MIN, out = []; for (let i = n - 1; i >= 0; i--) out.push(indexOf(list, i ? t - i * span * MIN : now())); return out; }

// ---------- news lines ----------
const pick = (arr, v) => arr[v % arr.length];
const FLAVOR = {
  BUCK: { good: ['wins a big order from Iowa co-ops', 'shows off a self-driving combine'], bad: ['recalls a batch of mowers', 'warns a wet spring will hurt sales'] },
  BELL: { good: ['reports a record weekend on the boat', 'adds a high-roller poker room'], bad: ['is fined over a slot machine glitch', 'sees fewer gamblers after a cold snap'] },
  KATS: { good: ['adds a late-night river route', 'sells out its summer passes'], bad: ['docks a boat for repairs', 'cancels trips as the river rises'] },
  QCBR: { good: ['raises its savings rate and wins customers', 'reports fewer bad loans'], bad: ['has its ATMs go down across Davenport', 'sets money aside for bad loans'] },
  SAPY: { good: ['brings back the birthday sundae', 'opens a new Moline location'], bad: ['raises taco pizza prices', 'gets a health inspector visit'] },
  HIFE: { good: ['wins a price war on eggs', 'opens a new store in Bettendorf'], bad: ['recalls bagged salad', 'loses shoppers to Tim-Mart'] },
  TMRT: { good: ['sells a record number of hot dogs', 'adds car washes to its stations'], bad: ['is hit by a string of hold-ups', 'faces a fuel price squeeze'] },
  BLUE: { good: ['lands a new police cruiser order', 'wins a state patrol contract'], bad: ['is hit by a cruiser recall', 'loses a city contract'] },
  ARMS: { good: ['reports strong ammunition sales', 'opens a new range in Milan'], bad: ['faces a lawsuit over a jammed rifle', 'sees gun sales cool off'] },
  MOLI: { good: ['raises premiums with few complaints', 'reports a quiet month for claims'], bad: ['is buried in car claims', 'faces a big hail claim bill'] },
  QJET: { good: ['adds flights to Chicago and Denver', 'fills nearly every seat this month'], bad: ['grounds two planes for checks', 'faces a pilot shortage'] },
  GNSK: { good: ['opens a new clinic in East Moline', 'wins a big health plan contract'], bad: ['faces a billing probe', 'is short of nurses'] },
  ARSD: { good: ['wins an Army contract on the island', 'shows off a new armoured truck'], bad: ['sees a contract go to a rival', 'has a test go wrong at the island'] },
  ALCT: { good: ['lands a big order from carmakers', 'restarts a second rolling line'], bad: ['idles a line as aluminium prices sag', 'faces a fine over the river outflow'] },
  SLOU: { good: ['sees a rush of refinancing', 'reports fewer missed payments'], bad: ['is squeezed as rates climb', 'sets money aside for bad loans'] },
  WHIF: { good: ['sells out of its summer flavour', 'opens a new stand in Bettendorf'], bad: ['shuts its stands for a cold snap', 'loses a freezer full of stock'] },
  BARG: { good: ['moves a record grain harvest', 'adds new tow boats'], bad: ['ties up barges as the river runs low', 'is held up at Lock and Dam 15'] },
  BNDT: { good: ['sells out the ballpark for fireworks night', 'signs a hot prospect'], bad: ['loses ten in a row', 'rains out a whole homestand'] },
  PILL: { good: ['opens a drive-thru in Moline', 'wins a big health plan deal'], bad: ['is short of pharmacists', 'is fined over a pricing mix-up'] },
  RIVR: { good: ['signs up a wave of new customers', 'finally upgrades Rock Island to fibre'], bad: ['has its internet go down across Davenport', 'raises prices and loses customers'] },
  CORX: { good: ['opens a new data centre near Eldridge', 'signs a huge cloud contract'], bad: ['overheats a server hall in a heat wave', 'loses its biggest customer'] },
  PIXL: { good: ['has a surprise hit game', 'gets a big publishing deal'], bad: ['delays its next game again', 'lays off part of its studio'] },
  MIDA: { good: ['gets a rate rise approved', 'finishes a new wind farm'], bad: ['is fined after a long blackout', 'faces a big storm repair bill'] },
  ETHL: { good: ['gets a boost from new fuel rules', 'buys corn cheap after a big harvest'], bad: ['shuts a plant for repairs', 'is hit by high corn prices'] },
  RIVF: { good: ['fills its new riverfront lofts', 'raises rents with few move-outs'], bad: ['sees empty units pile up downtown', 'faces a flood repair bill'] },
  MALL: { good: ['signs a big new anchor store', 'has a record holiday season'], bad: ['loses an anchor store', 'sees foot traffic fall again'] },
};
const GEN = {
  good: ['lands a new contract', 'gets an analyst upgrade', 'raises its outlook', 'announces a share buyback'],
  bad: ['gets an analyst downgrade', 'cuts its outlook', 'loses a big customer', 'reports a data breach'],
  jump: ['soars on takeover talk', 'rockets after a surprise deal', 'surges on a blowout sales report'],
  crash: ['plunges after its boss quits', 'craters on an accounting probe', 'collapses after a deal falls through'],
  rally: ['climbs steadily as buyers pile in', 'rallies on upbeat chatter'],
  slide: ['drifts lower as investors sell', 'slides on weak demand'],
  flat: ['trading goes quiet', 'barely moves as traders wait'],
  beat: ['beats earnings forecasts', 'tops profit estimates'],
  miss: ['misses earnings forecasts', 'reports a surprise loss'],
  inline: ['earnings come in as expected', 'reports results right on target'],
};
const PENNY_GEN = {
  good: ['gets hyped on a stock forum', 'says it found a new investor'],
  bad: ['delays its annual report again', 'loses its only big customer'],
  jump: ['explodes higher on a viral post', 'skyrockets on a mystery buyout rumour', 'goes to the moon on a forum frenzy'],
  crash: ['crashes after its CEO vanishes', 'collapses on a fraud warning', 'is nearly wiped out after a failed test'],
  rally: ['keeps climbing as the hype builds'], slide: ['bleeds lower day after day'], flat: ['sits there doing nothing'],
  beat: ['reports actual revenue, shocking traders'], miss: ['reports a loss bigger than its sales'], inline: ['posts results nobody reads'],
};
const COIN_GEN = {
  good: ['gets listed on a big exchange', 'picks up a famous backer'], bad: ['is hit by a wallet hack', 'gets a warning from regulators'],
  jump: ['moons after a celebrity post', 'rips higher as buyers pile in'], crash: ['crashes after an exchange freezes withdrawals', 'dumps hard as whales sell'],
  rally: ['grinds higher all day'], slide: ['bleeds out slowly'], flat: ['goes sideways for hours'],
};
export function newsText(e) {
  const s = byTk[e.tk], n = s.short || s.name, f = FLAVOR[e.tk];
  if (f && f[e.k] && e.v % 3 !== 0) return `${n} ${pick(f[e.k], e.v)}`;
  const G = s.crypto ? COIN_GEN : s.penny ? PENNY_GEN : GEN;
  if (e.k === 'flat') return `${n}: ${pick(G.flat, e.v)}`;
  return `${n} ${pick(G[e.k] || GEN[e.k], e.v)}`;
}
// market news, newest first: company events in the last `hours` across every listing (or just tk)
export function newsFeed(hours = 24, tk = null, ms = now()) {
  const out = [];
  for (const s of tk ? (byTk[tk].etf ? byTk[tk].hold.map((t) => byTk[t]) : [byTk[tk]]) : ALL) for (const e of eventsOf(s.tk, ms - hours * HOUR, ms)) {
    const before = price(s.tk, e.t - MIN), after = price(s.tk, Math.min(ms, e.t + Math.max(e.r * 3, 20 * MIN)));
    out.push({ ...e, text: newsText(e), move: e.k === 'flat' ? 0 : after / before - 1 });
  }
  // admin moves read like any other company news (a headline of their own, or a stock line picked like the rest);
  // market-wide ones only with a headline
  for (const c of ctls) {
    if (c.k !== 'm' || c.t <= ms - hours * HOUR || c.t > ms || (tk && c.tk !== tk && !(c.n && c.tk === 'MKT' && !byTk[tk].crypto) && !(c.n && c.tk === 'COIN' && byTk[tk].crypto))) continue;
    const k = ctlKind(c), one = byTk[c.tk];
    if (!one && !c.n) continue;
    const at = Math.min(ms, c.t + Math.max(c.r * 1.2, 20 * MIN));
    const move = one ? price(c.tk, at) / price(c.tk, c.t - MIN) - 1 : Math.exp(c.a * ctlWeight(c, at)) - 1;
    out.push({ tk: one ? c.tk : null, t: c.t, k, a: c.a, r: c.r, v: c.v || 0, text: c.n || newsText({ tk: c.tk, k, v: Math.floor(c.v || 0) }), move });
  }
  return out.sort((a, b) => b.t - a.t);
}

// ---------- game events (main.js / phone.js report what the player did) ----------
const EVENTS = {
  robbery: [['TMRT', -0.035]], casino: [['BELL', -0.09], ['QCBR', -0.01]], copcar: [['BLUE', 0.03]], hitcop: [['BLUE', 0.008]],
  killcop: [['BLUE', 0.015]], carjack: [['MOLI', -0.015]], steal: [['MOLI', -0.01]], crash: [['MOLI', -0.008]],
  kill: [['GNSK', 0.008], ['ARMS', 0.006]], gunfire: [['ARMS', 0.003]], death: [['GNSK', 0.015], ['PILL', 0.005]], military: [['ARSD', -0.07]],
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
// what players are moving now, newest first: [{ tk, d (now), t, w, n }] (shared online, else your own)
export function movers() {
  const t = now(), src = shared || inv.e;
  return Object.entries(src).map(([tk, e]) => ({ tk, d: fade(e, t), t: e.t, w: e.w || '', n: e.n || '' })).filter((m) => byTk[m.tk] && Math.abs(m.d) > 0.004).sort((a, b) => b.t - a.t);
}

// ---------- your portfolio ----------
export const held = (tk) => inv.h[tk]?.n || 0;
// ---------- players' own trades move the price (Dain, 2026-12-17) ----------
// A trade of `dollars` pushes the price by 10% x sqrt(dollars / depth), at most 6% a trade: depth is $2M for a cheap stock,
// 80,000 x its base price for dear ones (half that for crypto, a fifth for penny stocks: thin books). Buys and covers
// push up, sells and new shorts push down. A trade fills at the average of the price before and after its own push, plus
// a 0.25% commission, so a round trip always loses a little.
export const COMM = 0.0025;
export function impact(tk, dollars) {
  const s = byTk[tk]; if (!s || !(dollars > 0)) return 0;
  const depth = s.etf ? 3e7 : Math.max(2e6, s.base * 8e4) * (s.crypto ? 0.5 : s.penny ? 0.2 : 1); // (a fund: a deep book, $30M)
  return Math.min(0.06, 0.1 * Math.sqrt(dollars / depth));
}
const KIND = { buy: 'buy', sell: 'sell', short: 'short', cover: 'cover' };
// Your own recent pushes on each ticker (fading like any effect). A trade against them (selling what you bought,
// covering a short) fills as if they weren't there (review ECO-02: buying in many small lots climbed the price lot by
// lot, then one sale, pushed down by at most 6%, filled near the top: a round trip made 3-7% a minute).
const myP = {};
const myPush = (tk) => fade(myP[tk], now());
function move(tk, d, kind, push) {
  const t = now();
  if (push) myP[tk] = { d: myPush(tk) + d, t: t - 1 };
  inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, ownEffect(tk, t) + d)), t: t - 1, w: kind };
  if (shared) shared[tk] = bumped(shared[tk], d, t - 1, kind, who());
  if (push) pusher?.(tk, d, kind);
}
let who = () => ''; // (your name on the news line: watchShorts' ctx.name)
// the fill price of trading n (side +1 buys / covers, -1 sells / shorts) at the current price, with the push undone after
function fill(tk, n, side) {
  const se = inv.e[tk], sv = shared ? shared[tk] : undefined, own = myPush(tk), undo = own && Math.sign(own) !== side ? -own : 0;
  if (undo) move(tk, undo, '', false);
  // (against your own push the trade first gives it back, at no cost: only the push past it moves your fill; the move
  // it makes on the market is the bigger of the two, so the price ends up where it would be without you)
  const p0 = price(tk), full = side * impact(tk, p0 * n), d = undo ? side * Math.max(0, Math.abs(full) - Math.abs(undo)) : full;
  if (!d && !undo) return { p: p0, d };
  if (d) move(tk, d, '', false);
  const p1 = price(tk);
  if (se === undefined) delete inv.e[tk]; else inv.e[tk] = se;
  if (shared) { if (sv === undefined) delete shared[tk]; else shared[tk] = sv; }
  return { p: (p0 + p1) / 2, d: undo ? side * Math.max(Math.abs(full), Math.abs(undo)) : full };
}
// what n would cost / fetch now: { p (fill price), total, move }
export function quote(tk, n, side) {
  n = Math.floor(n); if (!byTk[tk] || n < 1) return null;
  const f = fill(tk, n, side);
  return { p: f.p, total: side > 0 ? Math.ceil(f.p * n * (1 + COMM)) : Math.floor(f.p * n * (1 - COMM)), move: f.d };
}
export const MAX_UNITS = 1e8; // (the rules' cap on shares in one holding / short; leveraged positions 1e9)
export function buy(tk, n, pay) {
  n = Math.floor(n);
  if (!byTk[tk] || n < 1 || held(tk) + n > MAX_UNITS) return false;
  payDividends(); // (dividends already earned go to the old share count first)
  const f = fill(tk, n, 1), cost = Math.ceil(f.p * n * (1 + COMM));
  if (!pay(cost, `Bought ${n} ${tk}`)) return false;
  if (f.d) move(tk, f.d, KIND.buy, true);
  const h = (inv.h[tk] ||= { n: 0, c: 0 });
  h.n += n; h.c += cost;
  if (!inv.dv) inv.dv = now();
  return cost;
}
// shares sold at today's price (with the sale's own push and the commission); returns what they fetched
export function sell(tk, n) {
  const h = inv.h[tk]; n = Math.floor(n);
  if (!h || n < 1 || n > h.n) return 0;
  payDividends();
  const f = fill(tk, n, -1), got = Math.floor(f.p * n * (1 - COMM));
  if (f.d) move(tk, f.d, KIND.sell, true);
  h.c = Math.round(h.c * (1 - n / h.n)); h.n -= n;
  if (!h.n) delete inv.h[tk];
  return got;
}
// { value, cost, stocks, shorts, lev, bonds }: what everything would fetch now and what it cost
export function portfolio() {
  let sv = 0, sc = 0, xv = 0, xc = 0, lv = 0, lc = 0, bv = 0, bc = 0;
  for (const [tk, h] of Object.entries(inv.h)) { sv += price(tk) * h.n; sc += h.c; }
  for (const [tk, x] of Object.entries(inv.s)) { xv += shortPayout(tk); xc += x.c; } // (a short counts as what closing it pays back)
  for (const [tk, x] of Object.entries(inv.l)) { lv += Math.max(0, levEquity(tk)); lc += x.m; }
  for (const id of Object.keys(inv.b)) { bv += bondValue(id); bc += inv.b[id].n * inv.b[id].p; }
  return { value: Math.round(sv + xv + lv + bv), cost: Math.round(sc + xc + lc + bc), stocks: Math.round(sv), shorts: Math.round(xv), lev: Math.round(lv), bonds: Math.round(bv) };
}

// ---------- dividends (2026-12-19) ----------
// Every DIV_EVERY (4 game days, ~2.5 real hours) every share you hold of a company that pays one earns its price at that
// moment x `div` x DIV_EVERY / DAY, paid into the bank as one "Dividends" line. `div` is the yield a REAL day (Phase 5,
// review ECO-06, Dain 2026-12-20: "lower, but still fun and reasonable": 1-2% a real day; it was 6-8%). Paid when you
// next play for payouts you held through, at most a real day of them (DIV_BACK).
export const DIV_EVERY = 4 * GDAY, DIV_BACK = Math.floor(DAY / DIV_EVERY); // (9 payouts = 22.8 real hours)
export const divYield = (tk) => byTk[tk]?.div || 0; // a real day
export const divPer = (tk) => divYield(tk) * DIV_EVERY / DAY; // one payout
export const nextDividend = (ms = now()) => (Math.floor(ms / DIV_EVERY) + 1) * DIV_EVERY;
let divOut = null; // (the caller's bank: watchShorts sets it)
export function dividendsDue(ms = now()) {
  if (!inv.dv) return { amt: 0, n: 0, upto: ms };
  let amt = 0, n = 0;
  const first = Math.max(Math.floor(inv.dv / DIV_EVERY) + 1, Math.floor(ms / DIV_EVERY) - (DIV_BACK - 1));
  for (let k = first; k * DIV_EVERY <= ms; k++) {
    const T = k * DIV_EVERY; n++;
    for (const [tk, h] of Object.entries(inv.h)) { const y = divPer(tk); if (y) amt += h.n * price(tk, T) * y; }
  }
  return { amt: Math.floor(amt), n, upto: ms };
}
export function payDividends(ms = now()) {
  const d = dividendsDue(ms);
  inv.dv = ms;
  if (d.amt > 0 && divOut) divOut(d.amt, d.n);
  return d.amt;
}

// ---------- short positions (Dain, 2026-12-17) ----------
// Borrow N shares (or house coins) and sell them at today's price; close later by buying them back. You put up 150% of
// the position as collateral from the bank; closing pays back collateral + (entry - now) x N minus the borrow fee (0.2%
// of the entry value a day for stocks, 1% for crypto and penny stocks, by real time). If losses eat the collateral down to
// 25% of the position's value it's a margin call: closed for you, whatever is left (never below zero) goes to the bank.
// Saved as s: { tk: { n, p (average entry), m (collateral held), c (collateral put up), t (fees paid up to), k (checked) } }.
export const SHORT = { margin: 1.5, keep: 0.25, fee: 0.002, cfee: 0.01 };
export const shortRate = (tk) => (byTk[tk]?.crypto || byTk[tk]?.penny ? SHORT.cfee : SHORT.fee);
export const shortOf = (tk) => inv.s[tk] || null;
const feeOf = (tk, x, ms) => x.p * x.n * shortRate(tk) * Math.max(0, ms - x.t) / DAY;
export function shortEquity(tk, ms = now(), p = price(tk, ms)) { const x = inv.s[tk]; return x ? x.m + (x.p - p) * x.n - feeOf(tk, x, ms) : 0; }
export function shortPayout(tk) { const x = inv.s[tk]; if (!x) return 0; const f = fill(tk, x.n, 1); return Math.max(0, Math.floor(shortEquity(tk, now(), f.p * (1 + COMM)))); }
export const shortFee = (tk, ms = now()) => (inv.s[tk] ? feeOf(tk, inv.s[tk], ms) : 0);
const settle = (tk, x, ms) => { x.m -= feeOf(tk, x, ms); x.t = ms; };
export function openShort(tk, n, pay) {
  n = Math.floor(n);
  if (!byTk[tk] || n < 1 || (inv.s[tk]?.n || 0) + n > MAX_UNITS) return false;
  const f = fill(tk, n, -1), p = f.p * (1 - COMM), t = now();
  const col = Math.ceil(p * n * SHORT.margin);
  if (!pay(col, `Short ${n} ${tk}`)) return false;
  if (f.d) move(tk, f.d, KIND.short, true);
  const x = inv.s[tk];
  if (x) { settle(tk, x, t); x.p = (x.p * x.n + p * n) / (x.n + n); x.n += n; x.m += col; x.c += col; x.k = t; }
  else inv.s[tk] = { n, p, m: col, c: col, t, k: t };
  return col;
}
export function closeShort(tk, n) {
  const x = inv.s[tk]; if (!x) return 0;
  const t = now(); n = Math.min(x.n, Math.floor(n ?? x.n)); if (n < 1) return 0;
  settle(tk, x, t);
  const fl = fill(tk, n, 1), back = fl.p * (1 + COMM);
  const f = n / x.n, got = Math.max(0, Math.floor(x.m * f + (x.p - back) * n));
  if (fl.d) move(tk, fl.d, KIND.cover, true);
  x.m *= 1 - f; x.c *= 1 - f; x.n -= n;
  if (x.n < 1 || x.m <= 0) delete inv.s[tk];
  return got;
}
// the minutes to look at between `from` and `to`: every minute of the last 6 hours, every 5 before that (30 days at most)
function* steps(from, to) {
  from = Math.max(from, to - 30 * DAY);
  const fine = to - 6 * HOUR;
  for (let m = Math.floor(from / MIN) + 1; m * MIN <= to; m += m * MIN < fine ? 5 : 1) yield m * MIN;
}
export function checkShorts(ms = now()) {
  const out = [];
  for (const [tk, x] of Object.entries(inv.s)) {
    let hit = 0;
    for (const t of steps(x.k || x.t, ms)) { const p = price(tk, t); if (shortEquity(tk, t, p) <= SHORT.keep * p * x.n) { hit = t; break; } }
    if (!hit) { const p = price(tk, ms); if (shortEquity(tk, ms, p) <= SHORT.keep * p * x.n) hit = ms; }
    if (hit) { const p = price(tk, hit), got = Math.max(0, Math.floor(shortEquity(tk, hit, p))); out.push({ tk, n: x.n, got, p }); delete inv.s[tk]; } else x.k = ms;
  }
  return out;
}

// ---------- leveraged longs (2026-12-19: "let people access tools like leveraging") ----------
// Buy with borrowed money: at 2x you put up half and BargeX lends the rest, at 5x a fifth. Gains and losses are on the
// whole position, interest runs on the borrowed part (LEV.rate a real day), and if your equity falls to LIQ / x of the
// position's value (10% at 5x, 25% at 2x) it is liquidated: sold for you, what's left (never below zero) to the bank.
// Big companies up to 5x, coins 3x, penny stocks 2x. One position per stock: { n, p entry, x, m margin put up, d borrowed,
// t interest paid up to, k checked up to }. Leveraged shares earn no dividends.
export const LEV = { rate: 0.004, liq: 0.5 };
export const levMax = (tk) => (byTk[tk]?.penny ? 2 : byTk[tk]?.crypto || byTk[tk]?.etf ? 3 : 5);
export const levOf = (tk) => inv.l[tk] || null;
const levInt = (x, ms) => x.d * LEV.rate * Math.max(0, ms - x.t) / DAY;
export function levEquity(tk, ms = now(), p = price(tk, ms)) { const x = inv.l[tk]; return x ? x.n * p - x.d - levInt(x, ms) : 0; }
export const levInterest = (tk, ms = now()) => (inv.l[tk] ? levInt(inv.l[tk], ms) : 0);
export const levLine = (tk, ms = now()) => { const x = inv.l[tk]; return x ? x.n * price(tk, ms) * LEV.liq / x.x : 0; }; // equity at which it's liquidated
// the price at which it would be liquidated (ignoring interest still to come)
export function levLiqPrice(tk) { const x = inv.l[tk]; if (!x) return 0; const due = x.d + levInt(x, now()); return due / (x.n * (1 - LEV.liq / x.x)); }
// what closing it now would pay back
export function levPayout(tk) { const x = inv.l[tk]; if (!x) return 0; const f = fill(tk, x.n, -1); return Math.max(0, Math.floor(levEquity(tk, now(), f.p * (1 - COMM)))); }
// open (or add to) a position of n at x leverage; pay(amount, why) takes the margin. Returns the margin or false
export function openLev(tk, n, x, pay) {
  n = Math.floor(n); x = Math.round(x);
  if (!byTk[tk] || n < 1 || x < 2 || x > levMax(tk) || (inv.l[tk]?.n || 0) + n > MAX_UNITS * 10) return false;
  const cur = inv.l[tk];
  if (cur && cur.x !== x) return false;
  const f = fill(tk, n, 1), cost = f.p * n * (1 + COMM), m = Math.ceil(cost / x), t = now();
  if (!pay(m, `Leveraged ${x}x ${n} ${tk}`)) return false;
  if (f.d) move(tk, f.d, KIND.buy, true);
  if (cur) { cur.d += levInt(cur, t); cur.t = t; cur.p = (cur.p * cur.n + f.p * n) / (cur.n + n); cur.n += n; cur.m += m; cur.d += cost - m; cur.k = t; }
  else inv.l[tk] = { n, p: f.p, x, m, d: cost - m, t, k: t };
  if (!inv.dv) inv.dv = t;
  return m;
}
// sell the whole position: pays back the loan and interest; returns what goes to the bank
export function closeLev(tk) {
  const x = inv.l[tk]; if (!x) return 0;
  const f = fill(tk, x.n, -1), got = Math.max(0, Math.floor(levEquity(tk, now(), f.p * (1 - COMM))));
  if (f.d) move(tk, f.d, KIND.sell, true);
  delete inv.l[tk];
  return got;
}
export function checkLev(ms = now()) {
  const out = [];
  for (const [tk, x] of Object.entries(inv.l)) {
    let hit = 0;
    for (const t of steps(x.k || x.t, ms)) { const p = price(tk, t); if (levEquity(tk, t, p) <= x.n * p * LEV.liq / x.x) { hit = t; break; } }
    if (!hit) { const p = price(tk, ms); if (levEquity(tk, ms, p) <= x.n * p * LEV.liq / x.x) hit = ms; }
    if (hit) { const p = price(tk, hit), got = Math.max(0, Math.floor(levEquity(tk, hit, p))); out.push({ tk, n: x.n, x: x.x, got, p }); delete inv.l[tk]; } else x.k = ms;
  }
  return out;
}

// ---------- bonds (2026-12-19; rates per real day since Phase 5, 2026-12-20) ----------
// $1,000 a bond. A coupon every game day after you buy, face value back after `term` game days. The issuer can default
// (chance `pd` a game day, the same day for everyone, salted by the day seed): coupons stop and you get `rec` of face
// back. Selling early fetches 98% of today's price. Saved as b: { id: { k kind, n count, p paid each, t bought, c
// coupons paid } } (unchanged: a lot bought before Phase 5 keeps its price and time; only the coupons from now on are
// the new size). Rates (review ECO-03, Dain 2026-12-20: "2.5%-4% at most depending on health / risk"): `cpd` is the
// interest a real day, `cp` (a game day's coupon) = cpd x GDAY / DAY. They used to be 0.4-1.6% a game day, 16-20% a
// real day. Defaults are rare enough that the riskier bonds still pay a little more on average (each about 0.1-0.3% a
// real day over the treasury after defaults: 2.76 / 2.91 / 2.93% against 2.5%). At most a real day of coupons is paid
// for time you weren't playing (BOND_OFF).
export const FACE = 1000, BOND_LOTS = 12, BOND_MAX = 2000, BOND_OFF = DAY;
const perGday = (cpd) => cpd * GDAY / DAY;
export const BONDS = [
  { k: 'TRES', name: 'Quad Cities River Treasury', what: 'Backed by the river cities. As safe as it gets.', cpd: 0.025, term: 38, pd: 0, rec: 1, risk: 'None', color: '#4f8fd8' },
  { k: 'MUNI', name: 'Davenport City Bond', what: 'Pays for potholes and floodwalls', cpd: 0.029, term: 57, pd: 0.00012, rec: 0.6, risk: 'Low', color: '#3fae8a' },
  { k: 'CORP', name: 'Buck & Doe Corporate Bond', what: 'Lending to the tractor maker', cpd: 0.034, term: 76, pd: 0.00029, rec: 0.5, risk: 'Medium', color: '#3d8b37' },
  { k: 'JUNK', name: 'QuadJet High-Yield Bond', what: 'Big coupons from an airline that is always nearly broke', cpd: 0.04, term: 57, pd: 0.00036, rec: 0.3, risk: 'High', color: '#e0662c' },
].map((b) => ({ ...b, cp: perGday(b.cpd) }));
export const bondKind = Object.fromEntries(BONDS.map((b) => [b.k, b]));
const bKey = (k) => tkKey(k) + 5000;
const gday = (ms) => Math.floor(ms / GDAY);
// does the issuer default on game day g? (everyone sees the same; salted by the day seed of that game day's start)
export const defaults = (k, g) => { const b = bondKind[k]; return !!b && b.pd > 0 && hashS(g, bKey(k), saltAt(g * GDAY)) < b.pd; };
// the last default of kind k in the past `days` game days (for the news / the bond list), or 0
export function lastDefault(k, days = 30, ms = now()) { for (let g = gday(ms); g > gday(ms) - days; g--) if (defaults(k, g)) return g * GDAY; return 0; }
// today's price of a new bond (face, nudged by rates; a recent default makes that issuer's new bonds cheap)
export function bondPrice(k, ms = now()) {
  const b = bondKind[k]; if (!b) return FACE;
  let p = FACE * (1 + 0.004 * noise(ms / (720 * MIN), bKey(k)) * (1 + b.pd * 60));
  const d = lastDefault(k, 6, ms); if (d) p *= 1 - 0.12 * Math.exp(-(ms - d) / (3 * GDAY));
  return Math.round(p * 100) / 100;
}
// what one lot is worth now (selling early: 98% of today's price, or less if its issuer is wobbling)
export function bondValue(id, ms = now()) { const x = inv.b[id]; if (!x) return 0; return Math.floor(x.n * bondPrice(x.k, ms) * 0.98); }
export const bondMature = (x) => x.t + bondKind[x.k].term * GDAY;
export function buyBond(k, n, pay) {
  const b = bondKind[k]; n = Math.floor(n);
  if (!b || n < 1 || n > BOND_MAX || Object.keys(inv.b).length >= BOND_LOTS) return false;
  const p = bondPrice(k), cost = Math.ceil(p * n), t = Math.round(now());
  if (!pay(cost, `Bought ${n} ${b.name}`)) return false;
  inv.b[k + t.toString(36)] = { k, n, p, t, c: 0 };
  if (!inv.dv) inv.dv = t; // (the stamp always goes along with bonds / leverage: net.js pickProfile relies on it)
  return cost;
}
export function sellBond(id) { const v = bondValue(id); if (!inv.b[id]) return 0; delete inv.b[id]; return v; }
// coupons, maturities and defaults since the last look: [{ id, k, kind: 'coupon' | 'mature' | 'default', amt, n }]
export function checkBonds(ms = now()) {
  const out = [];
  for (const [id, x] of Object.entries(inv.b)) {
    const b = bondKind[x.k]; if (!b) { delete inv.b[id]; continue; }
    const end = bondMature(x), upto = Math.min(ms, end);
    // a default on any game day from the day after it was bought up to now
    let dflt = 0;
    for (let g = gday(x.t + x.c * GDAY) + 1; g <= gday(upto); g++) if (defaults(x.k, g)) { dflt = g * GDAY; break; }
    const stop = dflt || upto, due = Math.min(b.term, Math.floor((stop - x.t) / GDAY)) - x.c;
    // (away longer than BOND_OFF: only the last real day of coupons is paid, the rest are skipped)
    if (due > 0) { const pay = Math.min(due, Math.floor(BOND_OFF / GDAY)), amt = Math.floor(x.n * FACE * b.cp * pay); x.c += due; if (amt) out.push({ id, k: x.k, kind: 'coupon', amt, n: x.n }); }
    if (dflt) { out.push({ id, k: x.k, kind: 'default', amt: Math.floor(x.n * FACE * b.rec), n: x.n }); delete inv.b[id]; }
    else if (ms >= end) { out.push({ id, k: x.k, kind: 'mature', amt: x.n * FACE, n: x.n }); delete inv.b[id]; }
  }
  return out;
}

// ---------- portfolio value over time (this browser only: a per-viewer chart) ----------
const PV_KEY = 'tat-bx-pv';
export function pvHistory() { try { const a = JSON.parse(localStorage.getItem(PV_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
export function notePv(ms = now()) {
  const v = portfolio().value; let a = pvHistory();
  const last = a[a.length - 1];
  if (last && ms - last[0] < 5 * MIN && Math.abs(last[1] - v) < Math.max(50, v * 0.002)) return;
  if (!v && (!last || !last[1])) return;
  a.push([Math.round(ms), v]); if (a.length > 700) a = a.slice(-700);
  try { localStorage.setItem(PV_KEY, JSON.stringify(a)); } catch { /* private mode */ }
}

// main.js: { addBank(n, why), text(from, msg), save(), name() }: margin calls, liquidations, dividends and bonds
// checked every 20 s while playing (and once at the start, for everything that happened while you were away)
let shortTimer = 0;
const fmt = (p) => '$' + p.toFixed(decimals(p));
const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
export function tickAccount(c) {
  let dirty = false;
  for (const r of checkShorts()) { dirty = true; if (r.got) c.addBank(r.got, `Margin call ${r.tk}`); c.text?.('BargeX', `Margin call: your short of ${r.n.toLocaleString('en-US')} ${r.tk} was closed at ${fmt(r.p)}. ${r.got ? `${usd(r.got)} of your collateral went back to your bank.` : 'Your collateral is gone.'}`); }
  for (const r of checkLev()) { dirty = true; if (r.got) c.addBank(r.got, `Liquidated ${r.tk}`); c.text?.('BargeX', `Liquidated: your ${r.x}x position of ${r.n.toLocaleString('en-US')} ${r.tk} was sold at ${fmt(r.p)} to pay back the loan. ${r.got ? `${usd(r.got)} went back to your bank.` : 'Nothing was left.'}`); }
  const bl = checkBonds();
  if (bl.length) {
    dirty = true;
    const cp = bl.filter((r) => r.kind === 'coupon').reduce((a, r) => a + r.amt, 0);
    if (cp) c.addBank(cp, 'Bond interest');
    for (const r of bl) {
      const b = bondKind[r.k];
      if (r.kind === 'mature') { c.addBank(r.amt, `Bond paid back: ${r.k}`); c.text?.('BargeX', `Your ${r.n.toLocaleString('en-US')} ${b.name}${r.n > 1 ? 's' : ''} matured: ${usd(r.amt)} paid into your bank.`); }
      if (r.kind === 'default') { if (r.amt) c.addBank(r.amt, `Bond default: ${r.k}`); c.text?.('BargeX', `Bad news: ${b.name.replace(/ Bond$/, '')} defaulted. Your ${r.n.toLocaleString('en-US')} bond${r.n > 1 ? 's' : ''} paid back only ${usd(r.amt)}.`); }
    }
  }
  const had = inv.dv;
  divOut = (amt, n) => { c.addBank(amt, 'Dividends'); if (n > 1) c.text?.('BargeX', `Dividends: ${usd(amt)} paid into your bank for ${n} payouts while you were away.`); };
  if (Object.keys(inv.h).length) { const due = dividendsDue(); if (due.n) { payDividends(); dirty = true; } } else if (had) inv.dv = now();
  notePv();
  if (dirty) c.save?.();
}
export function watchShorts(c) {
  clearInterval(shortTimer);
  if (c.name) who = () => String(c.name() || '');
  divOut = (amt) => c.addBank(amt, 'Dividends');
  shortTimer = setInterval(() => tickAccount(c), 20000);
}
// the profile's `inv` record, and back (only known tickers; effects that have faded out are dropped)
export function invData() {
  const t = now(), e = {};
  for (const tk of Object.keys(inv.e)) { const d = ownEffect(tk, t); if (Math.abs(d) > 0.002) e[tk] = { d: Math.round(d * 1e4) / 1e4, t: Math.round(t) }; }
  const h = {}; for (const [tk, x] of Object.entries(inv.h)) if (byTk[tk] && x.n > 0) h[tk] = { n: x.n, c: Math.round(x.c) };
  const out = { h, e };
  const sh = {}; for (const [tk, x] of Object.entries(inv.s)) if (byTk[tk] && x.n > 0) sh[tk] = { n: x.n, p: Math.round(x.p * 1e4) / 1e4, m: Math.round(x.m * 100) / 100, c: Math.round(x.c), t: Math.round(x.t), k: Math.round(x.k) };
  if (Object.keys(sh).length) out.s = sh;
  const l = {}; for (const [tk, x] of Object.entries(inv.l)) if (byTk[tk] && x.n > 0) l[tk] = { n: x.n, p: Math.round(x.p * 1e4) / 1e4, x: x.x, m: Math.round(x.m * 100) / 100, d: Math.round(x.d * 100) / 100, t: Math.round(x.t), k: Math.round(x.k) };
  if (Object.keys(l).length) out.l = l;
  const b = {}; for (const [id, x] of Object.entries(inv.b)) if (bondKind[x.k] && x.n > 0) b[id] = { k: x.k, n: x.n, p: x.p, t: x.t, c: x.c };
  if (Object.keys(b).length) out.b = b;
  if (inv.dv) out.dv = Math.round(inv.dv);
  return out;
}
export function setInvData(d) {
  inv.h = {}; inv.e = {}; inv.s = {}; inv.l = {}; inv.b = {}; inv.dv = 0;
  if (!d || typeof d !== 'object') return;
  const ok = (v) => Number.isFinite(v);
  for (const [tk, x] of Object.entries(d.s || {})) if (byTk[tk] && x && ok(x.n) && x.n >= 1 && ok(x.p) && x.p > 0 && ok(x.m) && ok(x.t)) inv.s[tk] = { n: Math.floor(x.n), p: x.p, m: x.m, c: ok(x.c) ? x.c : x.m, t: x.t, k: ok(x.k) ? x.k : x.t };
  for (const [tk, x] of Object.entries(d.l || {})) if (byTk[tk] && x && ok(x.n) && x.n >= 1 && ok(x.p) && x.p > 0 && ok(x.x) && ok(x.m) && ok(x.d) && ok(x.t)) inv.l[tk] = { n: Math.floor(x.n), p: x.p, x: Math.round(x.x), m: x.m, d: x.d, t: x.t, k: ok(x.k) ? x.k : x.t };
  for (const [id, x] of Object.entries(d.b || {})) if (x && bondKind[x.k] && ok(x.n) && x.n >= 1 && ok(x.p) && ok(x.t) && ok(x.c)) inv.b[id] = { k: x.k, n: Math.floor(x.n), p: x.p, t: x.t, c: Math.floor(x.c) };
  for (const [tk, x] of Object.entries(d.h || {})) if (byTk[tk] && x && ok(x.n) && x.n >= 1) inv.h[tk] = { n: Math.floor(x.n), c: Math.max(0, +x.c || 0) };
  for (const [tk, x] of Object.entries(d.e || {})) if (byTk[tk] && x && ok(x.d) && ok(x.t)) inv.e[tk] = { d: Math.max(-0.4, Math.min(0.4, x.d)), t: x.t };
  // an old save with shares but no dividend stamp starts counting now (nothing paid back for before this update)
  inv.dv = ok(d.dv) && d.dv > 0 ? d.dv : Object.keys(inv.h).length ? now() : 0;
}
