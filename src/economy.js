// Money, things to buy, stores to rob and the crime-spree goals. Local to each player
// (nothing is saved between sessions).
import { addEntry } from './entrydoors.js';
import { SHOPS as SALONS } from './activities/salon.js';
import { skey, STORY } from './story/mode.js';
import * as statement from './statement.js'; // the longer statement kept in this browser (src/statement.js)
import * as THREE from 'three';
import * as W from './world.js';
import { lots, lotHits, lotNear, pointOnEdge, TILE } from './city/data.js';
import { realOnly, REAL_ONLY, loadRegionsNear } from './regions/index.js';
import { doorOf } from './walkin.js';
import { addDoor } from './city/doors.js';
import { sign } from './activities/kit.js';

// cash: the wallet (a hospital bill or a fine comes out of it). bank: Quad City Bank & Rust, safe when you die and used
// first for website buys; tx: its statement, newest first ({ a: amount, w: what, t: ms }). Both saved (profile `bank`).
export const eco = { cash: 200, bank: 0, chips: 0, tx: [], cl: [], robbed: 0, jacked: 0, copCars: 0, done: new Set() };
let scene, hooks = { announce() {}, sound() {}, feed() {} };
export function initEconomy(s, h) { scene = s; hooks = { ...hooks, ...h }; markStores(stores); }

// cash log (Dain 2026-12-17: admins see where someone's money came from and went, console balance): main.js logs each
// change of cash with the latest reason given within a few seconds (noteWhy: addCash's why, a bank move, a feed line)
let why0 = '', whyAt = 0;
export function noteWhy(w) { if (w) { why0 = String(w).slice(0, 40); whyAt = performance.now(); } }
export function logCash(a, why) {
  a = Math.round(a); if (!a) return;
  const w = why ? String(why).slice(0, 40) : performance.now() - whyAt < 4000 && why0 ? why0 : 'unknown'; // (no reason given nearby: say so, review ECO-15)
  const top = eco.cl[0];
  if (top && top.w === w && Date.now() - top.t < 3000 && Math.sign(top.a) === Math.sign(a)) { top.a += a; top.t = Date.now(); statement.bumpCash(a, w, top.t); return; } // (one sale paid in pieces)
  eco.cl.unshift({ a, w, t: Date.now() });
  statement.record('c', a, w, eco.cl[0].t);
  if (eco.cl.length > 30) eco.cl.length = 30;
}
let logged = 0, logOn = false;
export const cashLogOn = (on) => { logOn = !!on; }; // cash changes addCash already logged since main.js last looked
export function takeLogged() { const n = logged; logged = 0; return n; }
export const cashLog = () => eco.cl.map((c) => ({ a: c.a, w: c.w, t: c.t }));
export function setCashLog(l) { eco.cl = (Array.isArray(l) ? l : l && typeof l === 'object' ? Object.values(l) : []).filter((c) => c && Number.isFinite(c.a) && Number.isFinite(c.t)).slice(0, 30).map((c) => ({ a: Math.round(c.a), w: String(c.w || '').slice(0, 40), t: c.t })); }
export function addCash(n, why) {
  if (why) noteWhy(why);
  const was = eco.cash;
  eco.cash = Math.max(0, Math.round(eco.cash + n));
  if (eco.cash !== was && logOn) { logCash(eco.cash - was, why); logged += eco.cash - was; }
  if (n > 0 && why) hooks.feed(`+$${Math.round(n).toLocaleString('en-US')} ${why}`);
}
export function spend(n, why) { if (eco.cash < n) return false; if (why) noteWhy(why); eco.cash -= n; return true; }
// a store counter (Phase 5, review UIX-08): cash first, then the bank card for the rest (websites go the other way:
// payFromBank). false, nothing taken, when both together fall short. canPayCounter: the same test without paying.
export const canPayCounter = (n) => eco.cash + Math.max(0, eco.bank) >= Math.max(0, Math.round(+n || 0));
export function payCounter(n, why = 'Store purchase') {
  n = Math.max(0, Math.round(+n || 0));
  if (!canPayCounter(n)) return false;
  noteWhy(why);
  const c = Math.min(eco.cash, n); eco.cash -= c;
  if (n - c) { eco.bank -= n - c; logTx(-(n - c), why); }
  return true;
}

// ---------- casino chips (Dain, 2026-12-18: "people have to buy chips to gamble and then can exchange their chips") ----------
// Bought at a casino's cashier cage with cash or the bank card, one chip = $1; every casino game bets and pays in chips;
// cashed back in at the cage, into cash or the bank. Kept between visits (profile field chp).
export const CHIPS_MAX = 1e9;
export function buyChips(n) {
  n = Math.max(0, Math.round(+n || 0));
  if (!n || eco.chips + n > CHIPS_MAX || !payFromBank(n, 'Casino chips')) return false;
  eco.chips += n; noteWhy('Casino chips'); return true;
}
export function cashChips(n, toBank = false) {
  n = Math.min(eco.chips, Math.max(0, Math.round(+n || 0))); if (!n) return 0;
  eco.chips -= n;
  if (toBank) addBank(n, 'Casino chips cashed'); else addCash(n, 'cashed in chips');
  return n;
}
export const spendChips = (n) => { n = Math.round(n); if (!(n >= 0) || eco.chips < n) return false; eco.chips -= n; return true; };
export const addChips = (n) => { n = Math.round(n); if (n > 0) eco.chips = Math.min(CHIPS_MAX, eco.chips + n); };
export const setChips = (n) => { eco.chips = Number.isFinite(n) ? Math.max(0, Math.min(CHIPS_MAX, Math.round(n))) : 0; };

// ---------- bank ----------
const TX_MAX = 30;
export function logTx(a, w) {
  a = Math.round(a); if (!a) return; // (a bank line alone doesn't label cash changes: only moves that touch cash note it)
  eco.tx.unshift({ a, w: String(w || '').slice(0, 24), t: Date.now() });
  statement.record('b', a, w, eco.tx[0].t);
  if (eco.tx.length > TX_MAX) eco.tx.length = TX_MAX;
}
const whole = (n) => Math.max(0, Math.floor(+n || 0));
// cash -> bank, bank -> cash: false when there isn't that much
// story mode: Flynn's account holds at most $8,000 (Dain, 2026-12-15); money paid in past that comes as cash
export const BANK_MAX = STORY ? 8000 : 1e9;
export const bankRoom = () => Math.max(0, BANK_MAX - Math.max(0, eco.bank));
export function deposit(n) { n = whole(n); if (!n || eco.cash < n || eco.bank + n > BANK_MAX) return false; eco.cash -= n; eco.bank += n; noteWhy('Cash deposit'); logTx(n, 'Cash deposit'); return true; }
export function withdraw(n) { n = whole(n); if (!n || eco.bank < n || eco.cash + n > 1e9) return false; eco.bank -= n; eco.cash += n; noteWhy('Cash withdrawal'); logTx(-n, 'Cash withdrawal'); return true; }
// a website / card purchase: the bank first, then cash for the rest (false, nothing taken, when both together fall short)
export function payFromBank(n, why = 'Card payment') {
  n = Math.max(0, Math.round(+n || 0));
  const bk = Math.max(0, eco.bank); // (an overdrawn bank has nothing to spend: cash only)
  if (bk + eco.cash < n) return false;
  const b = Math.min(bk, n);
  if (n - b) noteWhy(why);
  eco.bank -= b; eco.cash -= n - b;
  if (b) logTx(-b, why);
  return true;
}
// money paid straight into the bank (business income, sold shares; it pays off an overdraft first); a negative n takes
// it out (never below 0, or lower than an overdraft already is)
export function addBank(n, why) {
  n = Math.round(n); if (!n) return;
  if (n > 0 && eco.bank + n > BANK_MAX) { // (over the cap: the rest is paid out in cash)
    const over = Math.min(n, eco.bank + n - BANK_MAX); n -= over; noteWhy(why); eco.cash = Math.min(1e9, eco.cash + over);
    hooks.feed(`+$${over.toLocaleString('en-US')} cash${STORY ? ': your bank account is full ($8,000 max)' : ''}`);
    if (!n) return;
  }
  eco.bank = n > 0 ? Math.min(BANK_MAX, eco.bank + n) : Math.max(Math.min(0, eco.bank), eco.bank + n);
  logTx(n, why || 'Deposit');
  if (n > 0 && why) hooks.feed(`+$${n.toLocaleString('en-US')} to your bank: ${why}`);
}
// a bill that must be paid (a deductible for a car you destroyed): the bank, then cash, and whatever's left puts the
// bank in the red (Dain 2026-12-09). Returns how much was overdrawn.
export const DEBT_MAX = 1e7;
// a purchase that already went through (a car bought off the market, a coin, a contract) but the money was spent
// meanwhile: take what's there, never into the red. Buying never puts you in debt; only bills do (Dain 2026-12-18:
// "people can go into debt but not from buying stuff, from like destroying others cars")
export function payUpTo(n, why) {
  n = Math.max(0, Math.round(+n || 0)); if (!n) return 0;
  const b = Math.min(Math.max(0, eco.bank), n); eco.bank -= b;
  const c = Math.min(eco.cash, n - b); if (c) noteWhy(why); eco.cash -= c;
  if (b) logTx(-b, why);
  return b + c;
}
export function chargeDebt(n, why) {
  n = Math.max(0, Math.round(+n || 0)); if (!n) return 0;
  const b = Math.min(Math.max(0, eco.bank), n); eco.bank -= b;
  const c = Math.min(eco.cash, n - b); if (c) noteWhy(why); eco.cash -= c;
  const over = n - b - c; eco.bank = Math.max(-DEBT_MAX, eco.bank - over);
  logTx(-(b + over), why);
  return over;
}
// ---------- interest (0.10, Dain 2026-12-11) ----------
// Once a game day (38 real minutes: daynight.js DAY_SECONDS; it was 24 minutes, the old day, until Phase 5 / review
// ECO-16), the first time you're playing in it: 0.2% on a positive balance (at most $2,500),
// or 0.5% charged on an overdraft (at most $5,000). The last day paid is kept in the browser and read back from the
// statement's last 'Interest' line, so a reload can't collect twice (no new save field: no rules change).
export const RATE = 0.002, CAP = 2500, OD_RATE = 0.005, OD_CAP = 5000, IDAY = 2280000;
const IKEY = skey('tat-interest-g'); // (a new key: the old one held day numbers of the 24-minute day)
export const interestFor = (b) => (b > 0 ? Math.min(CAP, Math.floor(b * RATE)) : b < 0 ? -Math.min(OD_CAP, Math.max(1, Math.round(-b * OD_RATE))) : 0);
let iDay = -1;
// call every few seconds while playing, with the shared clock (ms)
export function tickInterest(ms) {
  const day = Math.floor(ms / IDAY);
  if (iDay < 0) {
    let ls = -1; try { ls = +(localStorage.getItem(IKEY) || -1); } catch { /* private mode */ }
    const t = eco.tx.find((x) => x.w === 'Interest' || x.w === 'Overdraft interest');
    iDay = Math.max(ls, t ? Math.floor(t.t / IDAY) : -1);
    if (iDay < 0) { iDay = day; keepDay(); return; } // (a brand-new account: the first payment comes with the next day)
  }
  if (day <= iDay) return;
  iDay = day; keepDay();
  const n = interestFor(eco.bank); if (!n) return;
  if (n > 0) addBank(n, 'Interest');
  else { eco.bank = Math.max(-DEBT_MAX, eco.bank + n); logTx(n, 'Overdraft interest'); hooks.feed(`-$${(-n).toLocaleString('en-US')} overdraft interest`); }
  hooks.saved?.();
}
function keepDay() { try { localStorage.setItem(IKEY, String(iDay)); } catch { /* ignore */ } }
// time to the next payment (ms), for the bank page
export const nextInterest = (ms) => IDAY - (ms % IDAY);
// the profile's `bank` record, and back
export const bankData = () => ({ b: Math.round(eco.bank), tx: eco.tx.slice(0, TX_MAX).map((x) => ({ a: x.a, w: x.w, t: x.t })) });
export function setBankData(d) {
  iDay = -1; // (worked out again from this statement)
  if (!d || typeof d !== 'object') return;
  if (Number.isFinite(d.b)) eco.bank = Math.max(-DEBT_MAX, Math.min(BANK_MAX, Math.round(d.b)));
  const tx = Array.isArray(d.tx) ? d.tx : d.tx && typeof d.tx === 'object' ? Object.values(d.tx) : [];
  eco.tx = tx.filter((x) => x && Number.isFinite(x.a) && Number.isFinite(x.t)).slice(0, TX_MAX).map((x) => ({ a: x.a, w: String(x.w || ''), t: x.t }));
}

// ---------- goals ----------
export const GOALS = [
  { id: 'rob', text: 'Rob 5 stores', reward: 1200, max: 5, get: () => eco.robbed },
  { id: 'casino', text: 'Rob the riverboat casino', reward: 3000 },
  { id: 'lose4', text: 'Escape a 4-star chase', reward: 800 },
  { id: 'lose5', text: 'Escape a 5-star chase', reward: 2000 },
  { id: 'survive5', text: 'Survive 60 seconds at 5 stars', reward: 1500 },
  { id: 'heli', text: 'Take down a police helicopter', reward: 1000 },
  { id: 'copcar', text: 'Steal a police car', reward: 500 },
  { id: 'cops5', text: 'Wreck 5 police cars', reward: 900, max: 5, get: () => eco.copCars },
  { id: 'jack10', text: 'Carjack 10 cars', reward: 700, max: 10, get: () => eco.jacked },
];
export function goalDone(id) {
  if (eco.done.has(id)) return;
  const g = GOALS.find((x) => x.id === id);
  if (!g) return;
  eco.done.add(id);
  addCash(g.reward);
  hooks.announce('GOAL COMPLETE', `${g.text} · +$${g.reward.toLocaleString('en-US')}`);
  hooks.sound('goal');
}
export function checkCountGoals() { for (const g of GOALS) if (g.max && g.get() >= g.max) goalDone(g.id); }

// ---------- stores ----------
// kind: 'rob' (walk in, aim a gun at the clerk to empty the till), 'guns', 'meds', 'body', 'clothes', 'casino', 'bar' (venues.js),
// 'mart' (a real gas station or corner store's counter: snacks, drinks, basic rounds; no robbing)
// counter: true = a real business in a 1:1 town (regions REAL_ONLY): no walk-in building, a ring at its real front door
// inside: a 1:1 town's walk-in room inside its real building (the region entry's room; see insideStore)
export const stores = [];
// kinds that are a real building you walk into (built by interiors.js): [width, depth] in m
export const WALK_IN = { rob: [14, 11], guns: [16, 11], clothes: [18, 13], bar: [16, 12], furniture: [20, 14] };
// Made-up names on real gas stations and corner stores across the Quad Cities.
const ROB_NAMES = ['Tim-Mart', 'Arnett Gas', 'Big River Liquor', 'Hilltop Pantry', 'QuikTim', 'River Bend Fuel', 'Corner Tim', 'Bluff Mart', 'Lucky Penny Mart', 'Mississippi Mini Mart', 'Quad Stop', 'Eagle Point Liquor', 'Kimberly Quick Stop', 'Brady Street Market', 'Village Pantry', 'Northside Gas',
  'Rock River Fuel', 'Deere Country Mart', 'Avenue of the Cities Stop', 'Blackhawk Gas & Go', 'Hy-Tim', 'Lock 15 Liquors', 'Silvis Switchyard Mart', 'Geneseo Gas & Grub', 'Bettendorf Bargain Fuel', 'Barge Stop', 'Corn Belt Convenience', 'Milan Mini Mart'];
// gas stations (OSM fuel points: robbery.js gives them a back-office safe and customers at the pumps) and liquor stores
const FUEL_NAMES = ['Arnett Gas', 'River Bend Fuel', 'Northside Gas', 'Rock River Fuel', 'Blackhawk Gas & Go', 'Bettendorf Bargain Fuel', 'Barge Stop', 'Quad Stop', 'Kwik Tim', 'Casey-ish General Store', 'Hy-Tim Fuel Saver', 'Git-N-Gone', 'Fill & Flee', 'Bluff Fuel'];
const LIQUOR_NAMES = ['Big River Liquor', 'Eagle Point Liquor', 'Lock 15 Liquors', 'Bottoms Up Liquor', 'Corn Belt Spirits', 'Last Call Liquor'];
// Parody names on Davenport's real bars and pubs (OSM bar / pub points).
const BAR_NAMES = ["Tim's Tap", 'The Rusty Barge', 'Quad City Swill', 'The Leaky Levee', 'Lock & Dam Lounge', 'The Muddy Paddle', "Arnett's Last Call", 'The Drunken Bix',
  'Skybridge Spirits', 'Bettendorf Bad Decisions', 'The Floodwall', 'Hangover Hill', 'River Rat Saloon', 'The Tipsy Towboat', 'Brady Street Brawlhouse', 'Cornbelt Cocktails',
  'Pint of No Return', 'The Barge Inn', 'Palmer Spine & Stein', 'The Hawkeye Hiccup', 'Credit Island Tab', 'Duck Creek Dive', 'The Fog Horn', 'Two Rivers Too Many',
  'Kimberly Road Rage', 'The Sinking Paddlewheel', 'Iowa Nice & Icy', 'Village Idiot Pub', 'The Corn Mash', 'Centennial Bridge Burner'];
// a sidewalk spot in front of a point of interest: {x, z} to stand on, door toward the building
const street = (e) => e.cls !== 'service' && !e.bridge;
const spot = (e, qx, qz, nx, nz) => { const off = e.width / 2 + 1.6, x = qx + nx * off, z = qz + nz * off; return { x, z, doorX: x + nx * 2.2, doorZ: z + nz * 2.2, face: Math.atan2(nx, nz) }; };
function frontOf(px, pz) {
  const q = W.nearestEdge(px, pz, 80, street);
  if (!q) return null;
  const dx = px - q.x, dz = pz - q.z, l = Math.hypot(dx, dz) || 1;
  return spot(q.e, q.x, q.z, dx / l, dz / l);
}
// spots for a walk-in store: in front of (px, pz), then slid 10..60 m along that road on the same side;
// `far` (Arnett Arms, Tim's Threads) then tries the roads round points 60 and 120 m away
function* spots(px, pz, far) {
  const q = W.nearestEdge(px, pz, 80, street);
  if (q) {
    yield frontOf(px, pz);
    const side = Math.sign((px - q.x) * Math.cos(q.h) - (pz - q.z) * Math.sin(q.h)) || 1;
    for (let off = 10; off <= 60; off += 10) for (const s of [q.s + off, q.s - off]) {
      if (s < 0 || s > q.e.len) continue;
      const p = pointOnEdge(q.e, s);
      yield spot(q.e, p.x, p.z, side * Math.cos(p.h), -side * Math.sin(p.h));
    }
  }
  if (far) for (const r of [60, 120]) for (let a = 0; a < 8; a++) yield* spots(px + r * Math.cos(a * Math.PI / 4), pz + r * Math.sin(a * Math.PI / 4), false);
}
// a walk-in store's lot: front wall 2 m behind the sidewalk spot, door facing the street, 1 m spare round it
const lotOf = (s) => ({ x: s.cx, z: s.cz, fx: Math.sin(s.face), fz: Math.cos(s.face), hw: s.w / 2 + 1, hd: s.d / 2 + 1 });
const corners = (L) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, f]) => [L.x + L.fz * a * L.hw + L.fx * f * L.hd, L.z - L.fx * a * L.hw + L.fz * f * L.hd]);
const apart = (A, B) => [[A.fz, -A.fx, A.hw], [A.fx, A.fz, A.hd]].some(([ax, az, h]) => { const p = corners(B).map(([x, z]) => (x - A.x) * ax + (z - A.z) * az); return Math.min(...p) >= h || Math.max(...p) <= -h; });
const overlaps = (A, B) => !apart(A, B) && !apart(B, A);
const polyArea = (p) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2; };
// the store's walls must stay off every road (centreline + half width; service lanes too, bridges pass over)
function onRoad(s) {
  const fx = Math.sin(s.face), fz = Math.cos(s.face);
  for (const id of W.edgesNear(s.cx, s.cz, 30)) {
    const e = W.G.edges[id], { pts } = e, r = e.width / 2;
    if (e.bridge) continue;
    for (let i = 2; i < pts.length; i += 2) {
      const n = Math.ceil(Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      for (let k = 0; k <= n; k++) {
        const dx = pts[i - 2] + ((pts[i] - pts[i - 2]) * k) / n - s.cx, dz = pts[i - 1] + ((pts[i + 1] - pts[i - 1]) * k) / n - s.cz;
        if (Math.abs(dx * fz - dz * fx) < s.w / 2 + r && Math.abs(dx * fx + dz * fz) < s.d / 2 + r) return true;
      }
    }
  }
  return false;
}
// tiles whose buildings city/data.js checks against lot L
const lotTiles = (L) => { const out = []; for (let tx = Math.floor((L.x - 230) / TILE); tx <= Math.floor((L.x + 30) / TILE); tx++) for (let tz = Math.floor((L.z - 230) / TILE); tz <= Math.floor((L.z + 30) / TILE); tz++) if (lotNear(L, tx * TILE, tz * TILE)) out.push([tx, tz]); return out; };
// a lot is fine when it misses roads, other lots and landmarks, and every OSM building it would knock down is
// small (under 2.5x the lot): a big block or mall next to a store stays, the store moves along the street instead
async function fits(s, tileB) {
  const L = lotOf(s), big = 2.5 * 4 * L.hw * L.hd;
  if (onRoad(s) || [...stores.filter((o) => o.w && !o.inside).map(lotOf), ...lots.extra].some((o) => overlaps(L, o))) return false;
  for (const [tx, tz] of lotTiles(L)) for (const rec of await tileB(tx, tz)) if (lotHits(L, rec[0], tx * TILE, tz * TILE) && polyArea(rec[0]) > big) return false;
  return true;
}
// the first spot near (px, pz) whose lot fits; no spot -> no store (there are plenty)
async function place(store, px, pz, tileB, far = false) {
  for (const f of spots(px, pz, far)) {
    const s = { ...store, ...f, rk: [px, pz], cooldown: 0, progress: 0 }; // (rk: the real place, robbery.js's shared cool-downs go by it)
    [s.w, s.d] = WALK_IN[s.kind];
    s.cx = s.x + Math.sin(s.face) * (2 + s.d / 2); s.cz = s.z + Math.cos(s.face) * (2 + s.d / 2);
    if (await fits(s, tileB)) { stores.push(s); return; }
  }
}
// stable pick from a list by position (so a store keeps its name whatever order the map loads in)
const hashPick = (list, x, z) => list[Math.abs(Math.floor(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453)) % list.length];
// Davenport's hand-placed stores; every other town gets an Arnett Arms and a Tim's Threads near its middle (planned with that chunk)
const FIXED = [[60, -330, 'Arnett Arms', 'guns'], [300, -3990, 'Arnett Arms', 'guns'], [1, -1396, 'Arnett Auto', 'body'], [230, 40, "Tim's Threads", 'clothes'], [420, -4200, "Tim's Threads", 'clothes'],
  // the furniture stores (furnstore.js), on the real stores' spots (OSM): Ashley HomeStore on Elmore Avenue and on 16th Street
  // in Moline (both stand 200+ m back across their car parks, so these sit on the street in front), Slumberland on East
  // Kimberly Road, HomeGoods by Elmore and Kimberly
  [4105, -5264, 'Smashley HomeStore', 'furniture'], [5919, 6134, 'Smashley HomeStore', 'furniture'], [954, -4097, 'Slumberbland Furniture', 'furniture'], [4393, -4364, 'HomeBads', 'furniture'],
  ...SALONS]; // barbers and tattoo parlours on the real shops' spots (src/activities/salon.js), walked into like the casino
const ROB_KINDS = ['fuel', 'convenience', 'alcohol'];
// Plans the stores whose real spot lies in `area` (one 2 km road chunk; city/data.js calls this lazily as you travel).
// Density matches Davenport's: up to 2 robbable gas/corner stores per chunk (220 m apart), every real bar, the hospital pharmacies.
async function planStores(tileB, area) {
  const inA = (p) => p.x >= area.x0 && p.x < area.x1 && p.z >= area.z0 && p.z < area.z1;
  const poi = W.D.index.poi.filter(inA);
  const spaced = (list, minD) => { const out = []; for (const p of list) if (!out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < minD)) out.push(p); return out; };
  const made = (p) => !realOnly(p.x, p.z); // 1:1 towns get no made-up stores (their real ones come from the region's `stores`)
  const rob = spaced(poi.filter((p) => made(p) && ROB_KINDS.includes(p.kind)).sort((a, b) => a.x - b.x || a.z - b.z), 220).slice(0, 2);
  const bars = poi.filter((p) => made(p) && (p.kind === 'bar' || p.kind === 'pub'));
  const fixed = FIXED.filter(([x, z]) => inA({ x, z }));
  for (const t of W.D.index.towns) {
    if (t.name === 'Davenport' || !inA(t) || !made(t) || !(t.pop >= 1500 || t.place === 'city' || t.place === 'town')) continue;
    // at the real shop nearest the town's middle
    const shops = W.D.index.poi.filter((p) => p.name && Math.hypot(p.x - t.x, p.z - t.z) < Math.max(600, t.r * 0.6) && (p.kind === 'clothes' || p.kind === 'department_store' || p.kind === 'mall' || p.kind === 'hardware' || p.kind === 'supermarket' || p.kind === 'convenience'));
    const near = (k) => shops.filter((p) => !k || p.kind === k).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
    const g = near('hardware') || near() || t, c = near('clothes') || near('department_store') || shops.find((p) => p !== g) || { x: t.x + 120, z: t.z };
    fixed.push([g.x, g.z, 'Arnett Arms', 'guns'], [c.x, c.z, "Tim's Threads", 'clothes']);
  }
  // fetch the tiles round every spot at once (the checks below then wait on them one by one)
  await Promise.all([...rob, ...bars, ...fixed.map(([x, z]) => ({ x, z }))].flatMap((p) => lotTiles({ x: p.x, z: p.z, hw: 0, hd: 0 })).map(([tx, tz]) => tileB(tx, tz)));
  const before = stores.length;
  for (const p of rob) { const breeze = STORY && Math.hypot(p.x - 1556, p.z + 1662) < 60; await place({ name: breeze ? 'Breeze Market' : hashPick(p.kind === 'fuel' ? FUEL_NAMES : p.kind === 'alcohol' ? LIQUOR_NAMES : ROB_NAMES, p.x, p.z), kind: 'rob', sub: p.kind === 'fuel' ? 'fuel' : p.kind === 'alcohol' ? 'liquor' : 'corner', px: p.x, pz: p.z, ...(breeze ? { noRob: true } : {}) }, p.x, p.z, tileB); } // (story mode: the corner store on Davenport's Kwik Shop spot is Breeze Market, Mission 1; sub / px, pz: robbery.js, the real gas station's pumps)
  for (const [x, z, name, kind] of fixed) {
    if (WALK_IN[kind]) await place({ name, kind }, x, z, tileB, true);
    else { const f = frontOf(x, z); if (f) { const s = { name, kind, ...f, under: kind === 'barber' || kind === 'tattoo', cooldown: 0, progress: 0 }; stores.push(s); if (s.under) shopEntry(s); } } // (under: the shop inside is a room under its door, interiors.js)
  }
  // the 1:1 towns' real shops (src/regions/<id>.js `stores`): a counter ring at the business's own front door
  if (REAL_ONLY.some((b) => b[0] < area.x1 && b[2] > area.x0 && b[1] < area.z1 && b[3] > area.z0)) {
    for (const r of await loadRegionsNear((area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2, (area.x1 - area.x0) / 2)) for (const s of r?.stores || []) {
      if (!inA(s)) continue;
      if (s.room) { if (s.model) hallStore(s); else stores.push(insideStore(s)); continue; } // a walk-in shop inside its real building (shops: walkin.js, the room comes with the model; bars: insideStore)
      const f = s.door ? { x: s.door[0], z: s.door[1], face: 0 } : frontOf(s.x, s.z); // door: the ring's exact spot (a shop set back from the street)
      if (f) stores.push({ name: s.name, kind: s.kind, ...f, counter: true, cooldown: 0, progress: 0 });
    }
  }
  for (const h of W.D.index.hospitals) if (inA(h)) { const f = frontOf(h.x, h.z); if (f) stores.push({ name: 'Hospital pharmacy', kind: 'meds', ...f }); }
  // downtown bars sit door to door: a bar slides along the street past the stores and bars already placed
  for (const p of bars) await place({ name: hashPick(BAR_NAMES, p.x, p.z), kind: 'bar' }, p.x, p.z, tileB);
  const added = stores.slice(before);
  for (const s of added) { addDoor(s.x, s.z, 1.3); if (s.doorX !== undefined) addDoor(s.doorX, s.doorZ, 1.5); } // street props keep clear (city/doors.js; planned before the tiles round them build)
  if (scene) markStores(added);
  return added;
}
// A 1:1 town's walk-in store (a region `stores` entry with a room): the room stands inside the real building, which is a
// region model (landmarks.js cuts the doorway into it), so it has no lot of its own. x, z: the sidewalk just outside the door.
function insideStore(s) {
  const r = s.room, cs = Math.cos(r.rot), sn = Math.sin(r.rot), fz = -r.d / 2 - 2; // (local z of the sidewalk spot)
  return { name: s.name, kind: s.kind, food: s.food, x: r.x + r.door * cs + fz * sn, z: r.z - r.door * sn + fz * cs, face: r.rot, cx: r.x, cz: r.z, w: r.w, d: r.d, inside: r, cooldown: 0, progress: 0 };
}
// city/data.js awaits this for each chunk before building tiles near it, and drops any OSM building on these lots
lots.plan = async (tileB, area) => (await planStores(tileB, area)).filter((s) => s.w && !s.inside).map(lotOf);
// a barber's or tattoo parlour's door, put on the building behind its spot; you (and its ring) stand right in front of it then
function shopEntry(s) {
  const t = s.kind === 'tattoo', wallAt = (a, r) => { const d = W.rayBuildings(s.x, W.groundHeight(s.x, s.z) + 1.3, s.z, Math.sin(a), 0, Math.cos(a), r); return d < r - 0.1 ? d : 0; };
  const front = (E, f) => { // (across a lot, straight ahead; else the nearest wall any way round)
    if (E.found || wallAt(f, 70)) return true;
    let b = 0, bd = 60; for (let k = 1; k < 24; k++) { const a = f + k * Math.PI / 12, d = wallAt(a, 45); if (d && d < bd) { bd = d; b = a; } }
    if (!b) return false; E.h = b + Math.PI; return true; };
  addEntry({ id: `shop${Math.round(s.x)}_${Math.round(s.z)}`, x: s.x, z: s.z, h: s.face + Math.PI, wall: 70, on: (e) => front(e, s.face), w: 2.1, pair: 1.05, one: true, dh: 2.25, dz: 0.05, kind: 'swing', front: t ? 0x2a2233 : 0xe9e4d8, lobby: 1, tint: t ? 0x7a3a8a : 0x8fc4d8, col: t ? 0x17181b : 0x8a1f24, leaf: { col: t ? 0x17181b : 0x8a1f24 }, mat: 0x2a2c30,
    onFound: (e) => { if (scene) sign(scene, [s.name], 3.1, 0.7, e.x + Math.sin(e.h) * 0.2, W.groundHeight(e.x + Math.sin(e.h) * 0.6, e.z + Math.cos(e.h) * 0.6) + 2.86, e.z + Math.cos(e.h) * 0.2, e.h, t ? { bg: '#17131f', fg: '#d9a8ff' } : { bg: '#8a1f24', fg: '#fff3dc' });
      s.x = e.x + Math.sin(e.h) * 1.5; s.z = e.z + Math.cos(e.h) * 1.5; s.face = e.h + Math.PI; if (s.ring) s.ring.position.set(s.x, W.groundHeight(s.x, s.z) + 0.12, s.z); } });
}
function markStores(list) {
  // a soft glowing ring on the sidewalk for the walk-up counters (pharmacy, body shop); walk-in stores are buildings (interiors.js)
  const ringGeo = new THREE.RingGeometry(0.7, 0.9, 28).rotateX(-Math.PI / 2);
  const COL = { body: 0x4aa3ff, meds: 0xffffff, guns: 0xe5484d, clothes: 0xd45aa0, bar: 0xffa040, mart: 0x5ad06a, barber: 0x6fd3ff, tattoo: 0xb07cff };
  for (const s of list) if (!s.w && !s.hall && !s.ring) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COL[s.kind], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(s.x, W.groundHeight(s.x, s.z) + 0.12, s.z); scene.add(m); s.ring = m;
  }
}
// A region store with a room (walkin.js): one record, made by whichever comes first (planning or the model's hall); x, z
// = the sidewalk at its door, for the map, the cops and coming out. robbable: the gun and clothes shops too (Geneseo).
export function hallStore(s) {
  if (s.rec) return s.rec;
  const D = doorOf(s.room);
  s.rec = { name: s.name, kind: s.kind, x: D.x + D.nx * 1.6, z: D.z + D.nz * 1.6, face: Math.atan2(-D.nx, -D.nz), hall: true, robbable: true, cooldown: 0, progress: 0 };
  stores.push(s.rec);
  return s.rec;
}
export function storeNear(x, z, r = 3.2) {
  let best = null, bd = r;
  for (const s of stores) { if (s.w || s.hall) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } // walk-in stores have a real door instead
  return best;
}

// ---------- cash pickups ----------
const pickups = [];
const cashGeo = new THREE.BoxGeometry(0.35, 0.12, 0.2);
const cashMat = new THREE.MeshStandardMaterial({ color: 0x59c96a, emissive: 0x1d5a25, roughness: 0.5 });
export function dropCash(x, z, amount) {
  const m = new THREE.Mesh(cashGeo, cashMat);
  const px = x + (Math.random() - 0.5), pz = z + (Math.random() - 0.5);
  m.position.set(px, W.groundHeight(px, pz) + 0.1, pz);
  scene.add(m);
  pickups.push({ m, amount, t: 60 });
}

// Per frame: collect cash pickups, tick store cooldowns.
export function updateEconomy(dt, me, time) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.t -= dt; p.m.rotation.y += dt * 3;
    if (!me.dead && !me.veh && Math.hypot(me.x - p.m.position.x, me.z - p.m.position.z) < 1.3) {
      addCash(p.amount); hooks.sound('cash'); hooks.pick?.(); p.t = 0;
    }
    if (p.t <= 0) { scene.remove(p.m); pickups.splice(i, 1); }
  }
  for (const s of stores) {
    if (s.cooldown > 0) s.cooldown -= dt;
    if (s.tag) s.tag.material.opacity = s.cooldown > 0 ? 0.2 : 0.9;
  }
}
