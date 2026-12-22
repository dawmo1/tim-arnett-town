// Businesses you buy and run for cash, GTA Online style. The spots are real buildings in the region modules (`biz`:
// { id, type, name, x, z (the sidewalk at the door), h (facing into the building), addr }). Buy one on the Lien Street
// website (src/web/sites/lienstreet.js) or at its For Sale sign (E at the door). Once it's yours:
// - supplies (0-100 %) turn into stock while you play (TYPES: a unit every `secs` seconds, `life` minutes from full to
//   empty), up to the type's cap; legit fronts also pay a little front income into the bank every few minutes
// - away from the game it carries on at a quarter speed for up to 8 hours (each save keeps a timestamp)
// - buy supplies (half the price of what they make) or steal them on a supply run; sell the stock on a sell run to a
//   buyer across town (events/biz.js: a van, sometimes the cops or rivals). The money goes into the bank
// - upgrades: equipment (x1.5 output), staff (x1.3), security (fewer raids and ambushes)
// - E at the door walks you into its own room (built out of sight like the casino's), with a laptop to run it
// - Rook (phone contact) texts you when supplies run low or the stock is full, and runs everything from the phone
// Saved as the profile's biz: [{ i: id, s: supplies, k: stock, u: upgrade bits, t: ms timestamp }].
import { skey, STORY } from './story/mode.js';
import * as THREE from 'three';
import * as W from './world.js';
import * as ECO from './economy.js';
import { regionSpots } from './spots.js';
import { randomLook } from './character.js';
import { textTexture } from './util.js';
import { forceEvent } from './events.js';
import { bizJob, jobInfo } from './events/biz.js';
import * as PB from './phonebiz.js';
import * as D from './decor.js';
import * as FT from './fitshop.js';
import * as FB from './fitbiz.js';
import { seed } from './fit.js';
import { buildCarMesh } from './carmodel.js';
import { V as VT } from './vehicles.js';
export { PB };

// price ($), unit (what a unit of stock sells for), secs (a unit every secs at base), cap (units), life (minutes of
// production from full supplies), front ($ an hour of front income, legit fronts only), product (what the stock is)
export const TYPES = {
  wash: { name: 'Car wash', product: 'clean cash', price: 12000, unit: 40, secs: 75, cap: 40, life: 50, front: 300, color: '#2f9be0' },
  laundry: { name: 'Laundromat', product: 'washed money', price: 18000, unit: 60, secs: 75, cap: 40, life: 50, front: 400, color: '#4fb3a9' },
  pawn: { name: 'Pawn shop', product: 'fenced goods', price: 25000, unit: 85, secs: 75, cap: 40, life: 50, front: 500, color: '#c9a227' },
  tow: { name: 'Tow yard', product: 'impound cars', price: 30000, unit: 105, secs: 75, cap: 36, life: 50, front: 600, color: '#e8833a' },
  docs: { name: 'Document forgery', product: 'fake IDs', price: 35000, unit: 130, secs: 75, cap: 36, life: 45, front: 0, color: '#7c6bd0' },
  still: { name: 'Moonshine still', product: 'moonshine', price: 28000, unit: 100, secs: 75, cap: 40, life: 45, front: 0, color: '#b5803b' },
  weed: { name: 'Weed farm', product: 'weed', price: 45000, unit: 170, secs: 75, cap: 40, life: 45, front: 0, color: '#3fae4a' },
  chop: { name: 'Chop shop', product: 'car parts', price: 60000, unit: 225, secs: 75, cap: 36, life: 45, front: 0, color: '#d23c30' },
  cash: { name: 'Counterfeit cash factory', product: 'fake bills', price: 75000, unit: 280, secs: 75, cap: 36, life: 45, front: 0, color: '#2e7d32' },
  club: { name: 'Nightclub', product: 'club takings', price: 95000, unit: 330, secs: 75, cap: 40, life: 50, front: 2000, color: '#d45aa0' },
  vape: { name: 'Vape shop', product: 'bootleg carts', price: 22000, unit: 75, secs: 75, cap: 40, life: 50, front: 350, color: '#8e5bd6' },
  loan: { name: 'Payday loan store', product: 'loan-shark collections', price: 40000, unit: 150, secs: 75, cap: 36, life: 45, front: 700, color: '#0f8b8d' },
  storage: { name: 'Warehouse', product: 'special cargo', price: 55000, unit: 210, secs: 75, cap: 36, life: 45, front: 0, color: '#8d6e63' },
};
export const MAX_OWN = 16; // the save holds 16 businesses (buildings and phone ones together)
export const UPGRADES = [
  { bit: 1, name: 'Equipment', sub: 'Makes stock 50% faster', cost: 0.45 },
  { bit: 2, name: 'Staff', sub: 'Makes stock 30% faster', cost: 0.25 },
  { bit: 4, name: 'Security', sub: 'Fewer raids and ambushes', cost: 0.2 },
];
const OFFLINE_RATE = 0.25, OFFLINE_MAX = 8 * 3600; // away: quarter speed, up to 8 hours
const ASSOC = 'Rook';
export const supplyCost = (T, s = 0) => Math.round(((T.unit * T.life * 60) / T.secs) * 0.5 * (100 - s) / 100 / 10) * 10; // half what a full load makes
export const rate = (b) => (b.u & 1 ? 1.5 : 1) * (b.u & 2 ? 1.3 : 1); // output multiplier from upgrades
export const hourly = (T, b) => Math.round((3600 / T.secs) * T.unit * (b ? rate(b) : 1));

let ctx = null, scene = null;
export let spots = []; // every business on the map (with .T)
const owned = new Map(); // id -> { i, s, k, u, t }
let dirty = false;
const paidTo = new Map(); // id -> the save time offline income was last paid up to (a profile can be applied twice)
export const takeDirty = () => { const d = dirty; dirty = false; return d; };
export const isOwned = (id) => owned.has(id);
export const ownedCount = () => owned.size + PB.count();
const room = () => ownedCount() < MAX_OWN;
export const ownedList = () => spots.filter((s) => owned.has(s.id)).map((s) => ({ ...s, b: owned.get(s.id) }));
export const spotById = (id) => spots.find((s) => s.id === id);

export function initBiz(c) {
  ctx = c; scene = c.scene;
  PB.initPhoneBiz({ text: (from, msg) => import('./phone.js').then((p) => p.text?.(from, msg)).catch(() => {}), feed: (t) => ctx.feed(t), announce: (t, sub, col) => ctx.announce(t, sub, col), sound: (k) => ctx.sound(k), job: (J) => startCourier(J), room });
  loadSafe();
  regionSpots('biz').then((L) => { spots = L.filter((s) => TYPES[s.type] && s.id).map((s) => ({ ...s, T: TYPES[s.type] })); if (pendingData) { setData(pendingData); pendingData = null; } });
}
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pay = (n) => ECO.payFromBank(n, 'Business'); // bank first, then cash
const toBank = (n, why) => ECO.addBank(n, why);
const text = (msg) => import('./phone.js').then((p) => p.text?.(ASSOC, msg)).catch(() => {});

// ---------- save ----------
export function data() {
  const t = Date.now();
  return [...owned.values()].map((b) => ({ i: b.i, s: Math.min(100, Math.round((b.s + (b.order ? b.order.amt : 0)) * 10) / 10), k: Math.round(b.k * 10) / 10, u: b.u | 0, t, ...(safe.get(b.i) >= 1 ? { c: Math.min(10000000, Math.floor(safe.get(b.i))) } : {}) })) // (supplies on the way count as delivered)
    .concat(PB.data(t)).slice(0, MAX_OWN);
}
// The safe: front income piles up in each business's safe until you collect it (the app, the laptop, Rook); it holds
// 4 hours' worth. Saved in the profile as the biz entry's `c` (whole dollars), with a copy in this browser.
const SAFE_KEY = skey('tat-biz-safe');
const safe = new Map(); // id -> $
function loadSafe() { try { const o = JSON.parse(localStorage.getItem(SAFE_KEY) || '{}'); for (const [k, v] of Object.entries(o)) if (isFinite(v) && v > 0) safe.set(k, +v); } catch { /* no storage */ } }
let safeT = 0;
function keepSafe() { try { localStorage.setItem(SAFE_KEY, JSON.stringify(Object.fromEntries(safe))); } catch { /* no storage */ } }
const safeCap = (T) => T.front * 4;
function toSafe(s, n) { if (!s.T.front || n <= 0) return; safe.set(s.id, Math.min(safeCap(s.T), (safe.get(s.id) || 0) + n)); }
export const safeOf = (id) => Math.floor(safe.get(id) || 0);
export function collect(id) {
  const s = spotById(id), n = safeOf(id);
  if (!s || !owned.has(id)) return 'Not yours';
  if (n < 1) return 'The safe is empty';
  safe.set(id, (safe.get(id) || 0) - n); keepSafe();
  toBank(n, `${s.name} takings`); ctx.sound('cash');
  return null;
}
let pendingData = null;
// from the profile: what you own, plus what it made while you were away (quarter speed, 8 hours at most)
export function setData(list) {
  if (!Array.isArray(list)) return;
  if (!spots.length) { pendingData = list; return; } // (the region data is still loading)
  PB.setData(list.filter((e) => e && PB.isPhone(e.i)));
  list = list.filter((e) => e && !PB.isPhone(e.i));
  owned.clear();
  let made = 0, front = 0;
  for (const e of list) {
    const s = e && spotById(e.i);
    if (!s) continue;
    const b = { i: s.id, s: Math.max(0, Math.min(100, +e.s || 0)), k: Math.max(0, Math.min(s.T.cap, +e.k || 0)), u: (+e.u || 0) & 7, t: +e.t || Date.now() };
    owned.set(s.id, b);
    if (isFinite(+e.c) && +e.c >= 0 && e.c !== undefined) safe.set(s.id, Math.min(safeCap(s.T), +e.c));
    const from = Math.max(b.t, paidTo.get(s.id) || 0), secs = Math.max(0, Math.min(OFFLINE_MAX, (Date.now() - from) / 1000));
    paidTo.set(s.id, Date.now());
    if (secs < 60) continue;
    const k0 = b.k; produce(b, s.T, secs * OFFLINE_RATE); made += b.k - k0;
    const f = (s.T.front * secs * OFFLINE_RATE) / 3600; toSafe(s, f); front += f;
  }
  if (front >= 1) { keepSafe(); setTimeout(() => ctx?.feed(`Your fronts took ${fmt(front)} while you were away. Collect it from their safes in the Business app`), 4500); }
  if (made >= 1) setTimeout(() => ctx?.feed(`Your businesses made ${Math.floor(made)} stock while you were away`), 4000);
}

// ---------- running ----------
// make stock for secs seconds of game time: limited by the cap and the supplies
function produce(b, T, secs) {
  if (b.s <= 0 || b.k >= T.cap) return;
  const perUnit = (100 * T.secs) / (T.life * 60); // supplies (%) a unit takes
  const units = Math.min((secs * rate(b)) / T.secs, T.cap - b.k, b.s / perUnit);
  b.k += units; b.s = Math.max(0, b.s - units * perUnit);
}
let raidT = 30;
export function updateBiz(dt, me, stars) {
  if (!ctx) return;
  updateDoors(me);
  PB.update(dt);
  if (PB.takeDirty()) dirty = true;
  if (!owned.size) return;
  if ((safeT -= dt) <= 0) { safeT = 20; keepSafe(); }
  for (const [id, b] of owned) {
    const s = spotById(id); if (!s) continue;
    produce(b, s.T, dt);
    toSafe(s, (s.T.front * dt) / 3600);
    if (b.order && (b.order.left -= dt) <= 0) { b.s = Math.min(100, b.s + b.order.amt); b.order = null; dirty = true; text(`Supplies delivered to the ${s.name}.`); ctx.feed(`Supplies delivered to the ${s.name}`); }
    // Rook keeps you posted (once each time it happens)
    if (b.s < 15 && !b.lowSaid && b.s > 0) { b.lowSaid = true; text(`Supplies are low at the ${s.name}. Order more or steal a supply truck.`); }
    if (b.s >= 30) b.lowSaid = false;
    if (b.s <= 0 && !b.outSaid) { b.outSaid = true; text(`The ${s.name} is out of supplies and has stopped making stock.`); }
    if (b.s > 0) b.outSaid = false;
    if (b.k >= s.T.cap && !b.fullSaid) { b.fullSaid = true; text(`The ${s.name} is full: ${fmt(b.k * s.T.unit)} of ${s.T.product}. Sell it to keep making more.`); }
    if (b.k < s.T.cap * 0.9) b.fullSaid = false;
  }
  // raids: lots of heat near one of your places, and the cops might take a look inside
  if ((raidT -= dt) <= 0) {
    raidT = 30;
    if (stars >= 3) for (const [id, b] of owned) {
      const s = spotById(id);
      if (!s || b.k < 2 || Math.hypot(s.x - me.x, s.z - me.z) > 250 || Math.random() > (b.u & 4 ? 0.03 : 0.08)) continue;
      const lost = Math.floor(b.k * 0.4); b.k -= lost; dirty = true;
      text(`Police raided the ${s.name} and seized ${lost} stock.`); ctx.feed(`Police raid at the ${s.name}: ${lost} stock seized`);
    }
  }
}

// ---------- doing things (the website, the phone, the laptop and the sign all call these; payFn: how to pay) ----------
export function buy(id, payFn = pay) {
  if (STORY) return 'You have to be 18 to buy a business';
  const s = spotById(id);
  if (!s || owned.has(id)) return 'You already own it';
  if (!room()) return `You can run ${MAX_OWN} businesses at most. Sell one in the Business app first`;
  if (!payFn(s.T.price)) return 'Not enough money';
  owned.set(id, { i: id, s: 50, k: 0, u: 0, t: Date.now() }); dirty = true;
  paidTo.set(id, Date.now());
  ctx.sound('cash');
  ctx.announce('BUSINESS ACQUIRED', s.name);
  text(`The ${s.name} is yours. Supplies start at 50%. Run it from the Business app or the laptop inside.`);
  return null;
}
// ordered supplies turn up a little later (ORDER_SECS); a save counts them as delivered
export const ORDER_SECS = 75;
export function buySupplies(id, payFn = pay) {
  const s = spotById(id), b = owned.get(id);
  if (!b) return 'Not yours';
  if (b.order) return `Supplies are on the way (${Math.ceil(b.order.left)} s)`;
  const c = supplyCost(s.T, b.s);
  if (c <= 0 || b.s >= 99.5) return 'Supplies are already full';
  if (!payFn(c)) return 'Not enough money';
  b.order = { left: ORDER_SECS, amt: 100 - b.s }; dirty = true; ctx.sound('cash');
  text(`Supplies ordered for the ${s.name}. Delivery in about a minute.`);
  return null;
}
export function upgrade(id, bit, payFn = pay) {
  const s = spotById(id), b = owned.get(id), U = UPGRADES.find((u) => u.bit === bit);
  if (!b || !U) return 'Not yours';
  if (b.u & bit) return 'Already done';
  if (!payFn(Math.round(s.T.price * U.cost))) return 'Not enough money';
  b.u |= bit; dirty = true; ctx.sound('cash');
  return null;
}
// selling a building back: half what it and its upgrades cost, half its stock's worth, and the safe in full
export function saleValue(id) {
  const s = spotById(id), b = owned.get(id);
  if (!s || !b) return 0;
  const ups = UPGRADES.reduce((n, U) => n + (b.u & U.bit ? Math.round(s.T.price * U.cost) : 0), 0);
  return Math.round((s.T.price + ups) * 0.5 + Math.floor(b.k) * s.T.unit * 0.5) + safeOf(id);
}
export function sell(id) {
  const s = spotById(id);
  if (!s || !owned.has(id)) return 'Not yours';
  if (jobOn()) return 'Finish the job you are on first';
  const n = saleValue(id);
  owned.delete(id); safe.delete(id); paidTo.delete(id); keepSafe(); dirty = true;
  if (n > 0) toBank(n, `Sold ${s.name}`);
  ctx.sound('cash');
  ctx.announce('BUSINESS SOLD', `${s.name} · ${fmt(n)} to your bank`, '#7cf29a');
  return null;
}
// a sell run: the stock goes in a van at the door, and you drive it to a buyer across town
export function startSell(id) {
  const s = spotById(id), b = owned.get(id);
  if (!b) return 'Not yours';
  if (jobOn()) return 'Finish the job you are on first';
  if (b.k < 3) return 'Not enough stock to sell yet';
  if (ctx.me().dead) return 'Not now';
  const units = Math.floor(b.k), value = units * s.T.unit;
  bizJob.next = {
    kind: 'sell', name: s.name, product: s.T.product, door: { x: s.x, z: s.z, name: s.name }, value, secure: !!(b.u & 4),
    done: (ok) => {
      bizJob.active = null;
      if (ok) { toBank(value, `Sold ${s.T.product}`); ctx.announce('SALE COMPLETE', `${s.name} · ${fmt(value)} to your bank`, '#7cf29a'); ctx.sound('cash'); }
      else text(`The load from the ${s.name} was lost.`);
    },
  };
  b.k -= units; dirty = true;
  bizJob.next.undo = () => { b.k += units; dirty = true; };
  startJob('bizsell', s, () => text(`No van available for the ${s.name} right now. Try again in a minute.`));
  return null;
}
// a supply run: lift a supply truck somewhere out in town and bring it to the door (fills the supplies for free)
export function startSupply(id) {
  const s = spotById(id), b = owned.get(id);
  if (!b) return 'Not yours';
  if (jobOn()) return 'Finish the job you are on first';
  if (b.s >= 90 || b.order) return b.order ? 'Supplies are already on the way' : 'Supplies are nearly full';
  if (ctx.me().dead) return 'Not now';
  bizJob.next = {
    kind: 'supply', name: s.name, door: { x: s.x, z: s.z, name: s.name }, secure: !!(b.u & 4), fence: Math.max(800, Math.round(supplyCost(s.T, 0) * 0.6 / 10) * 10),
    done: (ok) => { bizJob.active = null; if (ok) { const bb = owned.get(id); if (bb) { bb.s = 100; dirty = true; } ctx.announce('SUPPLIES DELIVERED', s.name, '#7cf29a'); ctx.sound('cash'); } },
  };
  startJob('bizsupply', s, () => text(`No supply truck available near the ${s.name} right now. Try again in a minute.`));
  return null;
}
// another player's loaded van or supply truck that you got into (main.js): sell it to a fence for cash.
// c = { k: 'van' | 'truck', load, n: owner's name, val: what the fence pays }; after(ok, pay) tells main.js how it went
export function startSeize(v, c, after) {
  if (jobOn()) return 'Finish your own job first to sell this load';
  if (ctx.me().dead) return 'Not now';
  bizJob.next = {
    kind: 'seize', v, what: c.k === 'van' ? 'van' : 'truck', load: c.load || 'supplies', owner: c.n || 'someone', name: 'Fence', value: c.val,
    done: (ok) => {
      bizJob.active = null; v.mission = false;
      if (ok) { ECO.addCash(c.val, 'Sold a stolen load'); ctx.announce('LOAD SOLD', `The fence paid ${fmt(c.val)}`, '#7cf29a'); ctx.sound('cash'); }
      after?.(ok, c.val);
    },
  };
  startJob('bizseize', v, () => ctx.feed('No fence is buying right now. Try again in a minute.'));
  return null;
}
// The streets round the job (and the drop-off) are loaded first: a job asked for from the phone can be across the map.
// The job then starts (its mission line, blip and waypoint say what to do); if it can't: why(), and the job is off.
let starting = false;
function startJob(id, at, why) {
  const J = bizJob.next; bizJob.next = null; starting = true;
  const R = 2800, x = at ? at.x : ctx.me().x, z = at ? at.z : ctx.me().z;
  let went = false;
  const go = () => {
    if (went) return; went = true; starting = false;
    if (bizJob.active) return;
    bizJob.active = J;
    const ok = forceEvent(id);
    if (!ok) { bizJob.active = null; J.undo?.(); why(); }
  };
  Promise.race([W.ensureRoads(x - R, z - R, x + R, z + R), new Promise((r) => setTimeout(r, 8000))]).then(go, go);
}
const jobOn = () => !!bizJob.active || starting;
export const busy = jobOn;
// a crew business's job (crewbiz.js): kind 'sell' (J: name, product, door, value, risk, ti, what, limit) or 'supply'
// (J: name, door, fence); done(ok) when it's over, why() if it couldn't start. '' or why not.
// a bank heist setup (heist.js): kind 'car' | 'drill' | 'scout'; done(ok) when it's over, why() if it couldn't
// start. '' or why not. The streets round the bank are loaded (every setup ends up near it).
const HEIST_EV = { car: 'heistcar', drill: 'heistdrill', scout: 'heistscout', ccard: 'cheistcard', cboat: 'cheistboat', cscout: 'cheistscout' }; // (c...: the casino heist's, events/cheist.js)
export function startHeistJob(kind, done, why, at) {
  if (jobOn()) return 'Finish the job you are on first';
  if (ctx.me().dead) return 'Not now';
  if (!HEIST_EV[kind]) return 'Unknown setup';
  bizJob.next = { kind: 'h' + kind, name: 'Heist setup', done: (ok) => { bizJob.active = null; done(ok); } };
  startJob(HEIST_EV[kind], at, why);
  return '';
}
export function startCrewJob(kind, J, at, why) {
  if (jobOn()) return 'Finish the job you are on first';
  if (ctx.me().dead) return 'Not now';
  const done = J.done;
  bizJob.next = { ...J, kind, done: (ok) => { bizJob.active = null; done(ok); } };
  startJob(kind === 'sell' ? 'bizsell' : 'bizsupply', at, why);
  return '';
}
export { jobInfo };
export function cancelJob() { if (!bizJob.ev) return 'No job on right now'; bizJob.cancel = true; return null; }
// a phone business's errand (phonebiz.js job()): J = { name, title, what, pick, car, lines, pay, done(ok) }
function startCourier(J) {
  if (jobOn()) return 'Finish the job you are on first';
  if (ctx.me().dead) return 'Not now';
  const done = J.done;
  bizJob.next = { kind: 'courier', ...J, door: null, done: (ok) => { bizJob.active = null; done(ok); } };
  startJob('bizcourier', null, () => ctx.feed(`${J.name}: no job available. Try again in a minute.`));
  return null;
}
export const startErrand = startCourier; // (a starter job from a street giver: events/starter.js)
export function gps(id) { const s = spotById(id); if (s) ctx.waypoint(s.x, s.z); }
export const gpsTo = (x, z) => ctx.waypoint(x, z);
// one line about a business you own
export function status(id) {
  const s = spotById(id), b = owned.get(id);
  if (!s || !b) return null;
  return { stock: Math.floor(b.k), cap: s.T.cap, value: Math.floor(b.k) * s.T.unit, supplies: Math.round(b.s), hourly: hourly(s.T, b), front: s.T.front, u: b.u, supplyCost: supplyCost(s.T, b.s), order: b.order ? Math.ceil(b.order.left) : 0, safe: safeOf(id), safeCap: safeCap(s.T) };
}
export const where = (s) => { const [area, street] = W.areaAt(s.x, s.z); return s.addr ? `${s.addr}, ${area}` : street ? `${street}, ${area}` : area; };

// ---------- in the world: the door ----------
const NEAR = 120;
const signGeo = new THREE.PlaneGeometry(1.6, 1.1), postGeo = new THREE.BoxGeometry(0.08, 1.6, 0.08), postMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
const ringGeo = new THREE.RingGeometry(0.7, 0.9, 28).rotateX(-Math.PI / 2);
function doorProps(s) {
  const g = new THREE.Group(), mine = owned.has(s.id);
  const y = W.groundHeight(s.x, s.z), sx = Math.cos(s.h), sz = -Math.sin(s.h); // along the facade
  if (!mine) { // a For Sale sign by the door, facing the street
    const tex = textTexture(['FOR SALE', `Lien Street · ${fmt(s.T.price)}`], { w: 512, h: 352, bg: '#ffffff', fg: '#b71c1c', size: 92, border: '#b71c1c' });
    const m = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(s.x + sx * 2, y + 1.9, s.z + sz * 2); m.rotation.y = s.h + Math.PI; g.add(m);
    const p = new THREE.Mesh(postGeo, postMat); p.position.set(s.x + sx * 2, y + 0.8, s.z + sz * 2); g.add(p);
  }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: mine ? 0x7cf29a : 0xffffff, transparent: true, opacity: mine ? 0.6 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.position.set(s.x, y + 0.12, s.z); g.add(ring);
  scene.add(g);
  return { g, mine };
}
function dropProps(s) {
  const P = s.props; s.props = null; scene.remove(P.g);
  P.g.traverse((m) => { if (m.material && m.material !== postMat) { m.material.map?.dispose(); m.material.dispose(); } });
}
let doorI = 0;
function updateDoors(me) {
  if (!spots.length) return;
  const s = spots[(doorI = (doorI + 1) % spots.length)], px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z; // one a frame
  const d = Math.hypot(s.x - px, s.z - pz), mine = owned.has(s.id);
  if (s.props && (d > NEAR + 40 || s.props.mine !== mine)) dropProps(s);
  if (!s.props && d < NEAR && W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`)) s.props = doorProps(s);
}
// E at a business door: yours = walk in; for sale = the sale menu. true = handled.
const doorAt = (me) => (me.veh || me.dead || !spots.length ? null : spots.find((q) => Math.hypot(q.x - me.x, q.z - me.z) < 2.2));
// the top-left help line at a business door or its laptop (main.js propertyHint; the only key hints Dain allows)
export function doorHint(me, R) {
  if (R) { const s = R.store && R.store.biz && spotById(R.store.biz); return s && s.laptop && !me.dead && Math.hypot(s.laptop.x - me.x, s.laptop.z - me.z) < 1.8 ? 'Press <kbd>E</kbd> to use the laptop' : ''; }
  const s = doorAt(me);
  return !s ? '' : owned.has(s.id) ? `Press <kbd>E</kbd> to go into the ${s.name}` : 'Press <kbd>E</kbd> to see the listing';
}
export function useDoor(me) {
  const s = doorAt(me);
  if (!s) return false;
  if (owned.has(s.id)) { ctx.enterRoom(roomStore(s)); return true; }
  if (STORY) { ctx.prompt('For sale. You have to be 18 to buy a business'); return true; } // (Flynn is 17, Dain 2026-12-15)
  const items = () => [
    { label: `${s.name}`, sub: `${s.T.name} · ${where(s)} · makes about ${fmt(hourly(s.T))} an hour${s.T.front ? ` plus ${fmt(s.T.front)} an hour front income` : ''}`, tag: '', ok: () => false },
    { label: 'Buy this business', sub: 'Paid from your bank first, then cash', tag: fmt(s.T.price), act: () => { const e = buy(s.id); if (e) ctx.prompt(e); else ctx.closeShop(); } },
  ];
  const pin = (q) => ({ id: q.id, x: q.x, z: q.z, name: q.name, sub: `${q.T.name} · ${where(q)}`, price: q.T.price, owned: owned.has(q.id), icon: 'biz' });
  ctx.openShop('For Sale · Lien Street', items(), items, { map: { sel: s.id, items: spots.filter((q) => q === s || Math.hypot(q.x - s.x, q.z - s.z) < 2500).map(pin) } }); // (the map beside it: listmap.js)
  return true;
}

// ---------- inside: a room of its own, built out of sight under the street (interiors.js, like the casino) ----------
const SIZE = { club: [20, 16], storage: [20, 14], hq: [26, 20] };
function roomStore(s) {
  return { name: s.name, kind: 'biz', biz: s.id, x: s.x, z: s.z, face: s.h, size: SIZE[s.type] || [16, 12], cooldown: 0, progress: 0, fit: (t) => fitRoom(s, t) };
}
// a crew building's room (crewbiz.js: a crew business or the crew hangout), dressed like one of these types, fully kitted
// out (u: every upgrade). o: { id, type, name, color, x, z, h }
// The crew hangout (type 'hq') also gets o.hqU: the upgrades the crew bought (crewbiz.js HQ_UPS bits) and o.tag.
export function crewRoomStore(o) {
  const s = { id: 'crew:' + o.id, type: o.type, name: o.name, T: { color: o.color || '#e0b84a' }, x: o.x, z: o.z, h: o.h, u: 7, hqU: o.hqU | 0, tag: o.tag || '' };
  return { name: o.name, kind: 'biz', crew: o.id, x: o.x, z: o.z, face: o.h, size: SIZE[o.type] || [16, 12], cooldown: 0, progress: 0, fit: (t) => fitRoom(s, t) };
}
// Each type's room, dressed like the real thing (2026-12-09: decor.js surfaces and props; room coordinates: the door is
// on the -z wall at x = 0, x across). Every room has the office corner (desk, laptop, filing cabinet) at the back right.
// Upgrades show: equipment doubles the kit, staff adds workers, security a guard. The props go in their own group, baked
// into a few meshes; the walls, floor and ceiling get a skin over interiors.js's plain shell.
const S = D.std, B = D.basic;
// floor [texture, tint, tile, roughness], walls [tint, texture, tile], an optional lower wall band [tint, texture, tile, height], ceiling [tint, texture, tile]
const SKIN = {
  wash: { floor: ['tile', 0xaebdc8, 1.2, 0.3], wall: [0x8fbce0, 'plaster', 2], low: [0xffffff, 'subway', 0.6, 1.5], ceil: [0xd8d8d4, 'drop', 1.2] },
  laundry: { floor: ['checker', 0xffffff, 1.6, 0.4], wall: [0xbfe3dc, 'plaster', 2], low: [0xffffff, 'subway', 0.6, 1.2], ceil: [0xdcdcd8, 'drop', 1.2] },
  pawn: { floor: ['walnut', 0x8a6848, 2.4, 0.55], wall: [0x7a3a30, 'plaster', 2], low: [0x5a3a26, 'wood', 1.2, 1.0], ceil: [0xc8c2b6, 'drop', 1.2] },
  tow: { floor: ['concrete', 0xb8b4ac, 4, 0.7], wall: [0xb4bcc4, 'slat', 1.6], ceil: [0x80848a, 'concrete', 4] },
  docs: { floor: ['carpet', 0x6a7488, 1.2, 1], wall: [0xdcd6c8, 'plaster', 2], ceil: [0xdcdad4, 'drop', 1.2] },
  still: { floor: ['walnut', 0x7c5e42, 2.4, 0.7], wall: [0x9a7a5a, 'oak', 2.4], ceil: [0x5a4634, 'wood', 2] },
  weed: { floor: ['epoxy', 0xb8bcba, 2.5, 0.4], wall: [0xffffff, 'mylar', 1.5], ceil: [0xe8ece8, 'ceil', 2] },
  chop: { floor: ['concrete', 0x9c9a96, 4, 0.6], wall: [0xc4c6c8, 'plaster', 2], low: [0xffffff, 'diamond', 0.5, 1.1], ceil: [0x74787e, 'concrete', 4] },
  cash: { floor: ['epoxy', 0xb6c4b8, 2.5, 0.45], wall: [0xa8aaa6, 'concrete', 3], ceil: [0x6c706e, 'concrete', 4] },
  club: { floor: ['rubber', 0x3a333e, 1.5, 0.5], wall: [0x2a2234, 'plaster', 2], ceil: [0x141018, 'ceil', 2] },
  hq: { floor: ['walnut', 0x8a7a6e, 2.4, 0.4], wall: [0x26212c, 'brick', 1.4], low: [0x3b2418, 'wood', 1.2, 1.1], ceil: [0x141018, 'concrete', 4] },
  vape: { floor: ['greywood', 0xb8b0a8, 2.4, 0.5], wall: [0x3a3048, 'plaster', 2], ceil: [0x3a3440, 'drop', 1.2] },
  loan: { floor: ['carpet', 0x6e7a5e, 1.2, 1], wall: [0xe6dcc4, 'plaster', 2], low: [0xffffff, 'wainscot', 0.8, 1.0], ceil: [0xdcdad4, 'drop', 1.2] },
  storage: { floor: ['concrete', 0xb4b2ac, 4, 0.65], wall: [0xc0c6cc, 'slat', 1.8], ceil: [0x7a7e84, 'concrete', 4] },
};
// where the workers stand (x, z as fractions of the half-width / half-depth, facing, pose): clear of the kit
const STAFF = {
  wash: [[-0.2, -0.05, 1.6], [0.35, 0.35, 3.6], [-0.75, 0.62, 0]], laundry: [[0.1, 0.3, 1.7], [0.48, 0.2, 4.4], [-0.2, -0.55, 0.2]],
  pawn: [[-0.15, 0.55, 3.14], [0.3, -0.3, 0.6], [-0.7, -0.4, 2.2]], tow: [[0.55, -0.1, 4.2], [-0.45, 0.25, 1.4], [0.45, 0.75, 3.6]],
  docs: [[-0.55, -0.22, 0], [0.1, 0.62, 3.1], [0.45, -0.3, 5]], still: [[-0.12, -0.2, 4.6], [0.3, -0.2, 2.6], [-0.6, 0.65, 3.4]],
  weed: [[0.55, -0.32, 4.5], [0.2, 0.78, 3.1], [0.55, 0.3, 4.9]], chop: [[0.15, -0.35, 4.8], [0.35, 0.3, 4.4], [-0.75, 0.25, 1.6]],
  cash: [[0.18, -0.42, 4.5], [0.3, 0.32, 4.7], [-0.25, 0.68, 3]], vape: [[-0.15, 0.48, 3.14], [0.4, -0.4, 5.2], [-0.6, -0.45, 1]],
  loan: [[-0.5, 0.25, 3.14], [-0.2, 0.25, 3.14], [0.35, -0.6, 0.3]], storage: [[0.25, -0.35, 4.5], [0.45, 0.45, 3.3], [-0.2, 0.9, 3.1]],
  hq: [[-0.93, 0.5, 1.57], [-0.42, 0.42, 0.5], [-0.25, 0.6, 2.6], [-0.5, 0.68, 3.9], [-0.3, 0.3, 5.3], [0.1, 0.1, 4.7], [0.05, -0.3, 0.2]],
  club: [[-0.9, 0.25, 1.57], [-0.2, -0.3, 0.5], [-0.35, -0.05, 2.6], [0.1, -0.15, 3.9], [-0.05, 0.15, 5.3], [0.62, 0.05, 4.7], [0.66, 0.42, 4.2]],
};
// a jeweller's glass case (1.05 high): velvet trays of rings, chains and watches
export function jewelCase(F, L, rnd) {
  F.box(0, 0.05, 0, L - 0.06, 0.1, 0.7, 'powder', 0x1b1b1b, { bevel: 0 }).box(0, 0.4, 0, L, 0.6, 0.8, 'wood', 0x4a2a1a, { bevel: 0.008 }).box(0, 0.715, 0, L - 0.04, 0.03, 0.76, 'fabric', 0x1c2a4a, { bevel: 0 }); const n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) for (const q of [-1, 1]) F.box(-L / 2 + ((i + 0.5) * L) / n, 0.4, q * 0.404, L / n - 0.12, 0.44, 0.016, 'wood', 0x6a4028, { bevel: 0.006 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * (L / 2 - 0.014), 0.89, b * 0.386, 0.028, 0.32, 0.028, 'steel', 0xc9a45a, { bevel: 0.003 }); for (const b of [-1, 1]) F.box(0, 1.036, b * 0.386, L, 0.028, 0.028, 'steel', 0xc9a45a, { bevel: 0.003 }); F.glassBox(0, 0.89, 0, L - 0.03, 0.31, 0.77);
  F.nb = true; const m = Math.floor(L / 0.32); for (let i = 0; i < m; i++) for (const z of [-0.2, 0.14]) { const x = -L / 2 + ((i + 0.5) * L) / m, k = Math.floor(rnd() * 3); F.box(x, 0.742, z, 0.27, 0.022, 0.27, 'fabric', k === 1 ? 0xe8e2d4 : 0x7a1420, { bevel: 0.006 }); const G = rnd() < 0.7 ? 0xe8b840 : 0xdfe4e8; if (k === 0) for (let q = 0; q < 6; q++) { const X = x - 0.08 + (q % 3) * 0.08, Z = z - 0.05 + Math.floor(q / 3) * 0.1; F.geo(new THREE.TorusGeometry(0.014, 0.0035, 5, 14), X, 0.766, Z, 'steel', G).ball(X, 0.783, Z, 0.006, 'steel', [0xffffff, 0xff5a7a, 0x6ab8ff][q % 3], { seg: 6, seg2: 5 }); } else if (k === 1) for (let q = 0; q < 2; q++) F.geo(new THREE.TorusGeometry(0.055 - q * 0.018, 0.004, 5, 22), x, 0.757, z + 0.01, 'steel', G, { rx: Math.PI / 2 }); else for (let q = 0; q < 2; q++) F.cyl(x - 0.06 + q * 0.12, 0.76, z, 0.024, 0.012, 'steel', G, { seg: 16 }).cyl(x - 0.06 + q * 0.12, 0.767, z, 0.018, 0.003, 'powder', q ? 0x14233a : 0xf4f4f0, { seg: 14 }).box(x - 0.06 + q * 0.12, 0.756, z, 0.02, 0.006, 0.17, 'leather', q ? 0x2a1a12 : 0x17181a, { bevel: 0 }); }
  F.nb = false; F.lit(0, 1.02, 0.36, L - 0.1, 0.014, 'white', 0xfff4dc); F.lamp(0, 1.0, 0, 0xfff0d0, 0.45, 1.1); return F.block(0, 0, L / 2, 0.4, 1.05);
}
// a guitar hung on a wall by its head (y: the middle of the body); el: an electric
export function guitar(F, y, col, el = false) {
  const sh = new THREE.Shape(); const k = el ? 0.85 : 1; sh.moveTo(0, -0.24 * k); sh.bezierCurveTo(0.22 * k, -0.25 * k, 0.24 * k, -0.02 * k, 0.12 * k, 0.04 * k); if (el) { sh.lineTo(0.17, 0.2); sh.quadraticCurveTo(0.08, 0.16, 0.05, 0.1); sh.lineTo(-0.05, 0.1); sh.quadraticCurveTo(-0.1, 0.18, -0.19, 0.24); } else sh.bezierCurveTo(0.2, 0.1, 0.17, 0.25, 0, 0.24); if (!el) sh.bezierCurveTo(-0.17, 0.25, -0.2, 0.1, -0.12, 0.04); else sh.lineTo(-0.12 * k, 0.04 * k); sh.bezierCurveTo(-0.24 * k, -0.02 * k, -0.22 * k, -0.25 * k, 0, -0.24 * k);
  const g = new THREE.ExtrudeGeometry(sh, { depth: el ? 0.035 : 0.085, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 }); g.deleteAttribute('uv'); F.geo(g, 0, y, 0.05, el ? 'powder' : 'wood', col); const z = el ? 0.1 : 0.147;
  if (!el) F.cyl(0, y + 0.07, z - 0.0015, 0.05, 0.004, 'powder', 0x120c08, { rx: Math.PI / 2, seg: 20 }).geo(new THREE.TorusGeometry(0.056, 0.004, 5, 24), 0, y + 0.07, z, 'wood', 0xe8d8b0).box(0, y - 0.1, z + 0.003, 0.13, 0.025, 0.012, 'wood', 0x2a1a10); else for (const q of [-0.06, 0.03]) F.box(0, y + q, z, 0.08, 0.03, 0.014, 'steel', 0x2a2c30, { bevel: 0.004 });
  F.box(0, y + 0.44, z - 0.004, 0.05, 0.5, 0.022, 'wood', 0x3a2416, { bevel: 0.006 }).box(0, y + 0.76, z - 0.012, 0.075, 0.16, 0.02, 'wood', el ? 0xd8b07a : 0x3a2416, { bevel: 0.006 }); for (let i = 0; i < 6; i++) F.cyl((i % 2 ? 1 : -1) * 0.045, y + 0.71 + Math.floor(i / 2) * 0.045, z - 0.012, 0.007, 0.016, 'steel', null, { rz: Math.PI / 2, seg: 8 }); for (let i = 0; i < 3; i++) F.rod([-0.012 + i * 0.012, y - 0.1, z + 0.01], [-0.012 + i * 0.012, y + 0.7, z + 0.009], 0.0012, 'steel', 0xe8d8a0, 3);
  F.box(0, y + 0.86, 0.012, 0.09, 0.12, 0.024, 'wood', 0x5a3a24).rod([-0.035, y + 0.7, z - 0.01], [-0.035, y + 0.86, 0.02], 0.008, 'rubber', 0x1b1b1c, 6).rod([0.035, y + 0.7, z - 0.01], [0.035, y + 0.86, 0.02], 0.008, 'rubber', 0x1b1b1c, 6);
}
// a pallet of banded notes
function FTpile(F, rnd) { FT.pallet(F); for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) FB.billStack(F, -0.5 + i * 0.167, 0.146, -0.36 + j * 0.09, 5 + Math.floor(rnd() * 4), rnd); }
const light = (c) => { const n = parseInt(c.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) > 150; };
function fitRoom(s, t) {
  const b = owned.get(s.id) || { u: s.u || 0 }, { w, d } = t, W2 = w / 2, D2 = d / 2, eq = b.u & 1, CH = t.CH || 4.2;
  const dg = new THREE.Group(); t.g.add(dg);
  const K = D.kit(dg), solid = (x, z, hx, hz, h) => t.cb(x, z, 0, 1, hz, hx, h + 0.3);
  const box = (sx, sy, sz, x, y, z, m, sol = false) => { const o = K.box(sx, sy, sz, x, y, z, m); if (sol) solid(x, z, sx / 2, sz / 2, y + sy / 2); return o; };
  const sk = SKIN[s.type] || SKIN.storage;
  // the skin: floor, walls (a lower band on some), ceiling, over the plain shell (just inside it)
  const F = K.F, RX = W2 - 0.15, RZ = D2 - 0.15, RH = CH - 0.115, sf = (k, c, r = 0.8) => D.surfOf(c, r, 0, k); F.room = { W: RX, D: RZ, h: RH, y: 0, cx: 0, cz: 0 };
  { const f = sf(sk.floor[0], sk.floor[1], sk.floor[3]), c = sf(sk.ceil[1], sk.ceil[0]), wl = sf(sk.wall[1], sk.wall[0]), lw = sk.low && sf(sk.low[1], sk.low[0]), y1 = sk.low ? sk.low[3] : 0;
    F.sheet([-RX, 0.012, RZ], [2 * RX, 0, 0], [0, 0, -2 * RZ], f[0], f[1], 0.36, f[2]); F.sheet([-RX, RH, -RZ], [2 * RX, 0, 0], [0, 0, 2 * RZ], c[0], c[1], 0.45, c[2]);
    for (const [ry, L, at] of [[0, RX, RZ], [Math.PI, RX, RZ], [Math.PI / 2, RZ, RX], [-Math.PI / 2, RZ, RX]]) F.at(-Math.sin(ry) * at, -Math.cos(ry) * at, ry, () => {
      F.sheet([-L, y1, 0], [2 * L, 0, 0], [0, RH - y1, 0], wl[0], wl[1], 0.45, wl[2]);
      if (lw) { F.sheet([-L, 0, 0.012], [2 * L, 0, 0], [0, y1, 0], lw[0], lw[1], 0.45, lw[2]); F.box(0, y1, 0.02, 2 * L, 0.05, 0.036, sk.trim ? 'steel' : 'wood', sk.trim ?? 0x2f2620, { bevel: 0.008 }); }
      F.box(0, 0.06, 0.02, 2 * L, 0.12, 0.03, 'wood', 0x2a2a2a, { bevel: 0.006 }).box(0, RH - 0.05, 0.02, 2 * L, 0.1, 0.03, 'wood', 0x2f2d2c, { bevel: 0.006 });
    }); }
  // the office corner: a desk with the laptop (its screen glows), a chair, a filing cabinet, a lamp and a CCTV screen
  const lx = W2 - 2.2, lz = D2 - 1.4;
  K.fit(lx, lz, Math.PI, (F2) => FT.officeDesk(F2)); solid(lx, lz, 0.9, 0.425, 0.76); K.fit(lx, lz - 0.8, 0.15, (F2) => FT.officeChair(F2));
  K.fit(W2 - 0.46, D2 - 2.8, -Math.PI / 2, (F2) => FT.fileCabinet(F2)); solid(W2 - 0.5, D2 - 2.8, 0.3, 0.3, 1.3);
  K.plane(0.6, 0.38, W2 - 0.17, 2.1, D2 - 2.8, -Math.PI / 2, D.screenMat('cctv')); box(0.04, 0.42, 0.66, W2 - 0.19, 2.1, D2 - 2.8, S(0x111111, 0.4));
  D.framed(K, 0.5, 0.36, lx, 1.65, RZ, Math.PI, 4, 0x3b2a20);
  s.laptop = { x: t.wx(lx, lz - 1.1), z: t.wz(lx, lz - 1.1) };
  t.sign(t.g, s.name.toUpperCase(), Math.min(w - 4, 8), 0.9, 0, 3.3, D2 - 0.2, Math.PI, s.T.color, light(s.T.color) ? '#16181c' : '#ffffff');
  K.fit(0, RZ, Math.PI, (F2) => F2.box(0, 3.3, 0.021, Math.min(w - 4, 8) + 0.12, 1.02, 0.045, 'powder', 0x1d1f23, { bevel: 0.01 }));
  K.pool(Math.min(w - 4, 8) * 0.6, 0, 3.3, D2 - 0.17, parseInt(s.T.color.slice(1), 16), 0.12, Math.PI); // the sign's glow on the wall
  // the lights: rows of strip lights (most), or the type's own
  const strips = (c = 0xeef4ff, nx = 3, nz = 2) => { if (sk.ceil[1] === 'drop') { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) F.troffer(-W2 + ((i + 0.5) * w) / 4, RH, -D2 + ((j + 0.5) * d) / 3, 1.2, 0.6, c, 0.9); return; } for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) K.strip(2.4, -W2 + ((i + 0.5) * w) / nx, CH - 0.12, -D2 + ((j + 0.5) * d) / nz, false, c); };
  const rows = eq ? [-3, 0, 3] : [-2, 1.5];
  const poster = (key, lines, bg, fg, x, y, z, ry, pw = 1.2, ph = 0.8, font) => K.plane(pw, ph, x, y, z, ry, D.signMat(key, lines, bg, fg, 256, Math.round(256 * ph / pw), false, font));
  const wetSign = (x, z, ry) => { const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = ry; dg.add(o); for (const sz of [-1, 1]) { const p = K.box(0.32, 0.62, 0.02, 0, 0.3, sz * 0.1, B(0xf2c21b), o); p.rotation.x = sz * 0.3; } K.plane(0.24, 0.2, 0, 0.36, -0.2, Math.PI, D.signMat('wetfloor', ['CAUTION', 'WET FLOOR'], '#f2c21b', '#111', 128, 106, false), o).rotation.x = -0.3; };
  const out = {}, rnd = seed(41 + s.type.length * 13 + s.type.charCodeAt(0));
  const N = (x, fn) => K.fit(x, -RZ, 0, fn), S_ = (x, fn) => K.fit(x, RZ, Math.PI, fn), W_ = (z, fn) => K.fit(-RX, z, Math.PI / 2, fn), E_ = (z, fn) => K.fit(RX, z, -Math.PI / 2, fn); // on a wall, facing the room
  const carIn = (ti, c, x, y, z, ry) => { try { const car = buildCarMesh(ti, c, { dirt: 2 }); if (car) { car.userData.look = 'ok'; // (a car model, looked over with the models)
    car.position.set(x, y, z); car.rotation.y = ry; t.g.add(car); (out.cars ||= []).push(car); } } catch (e) { console.warn('business car', e); } }; // (freed by interiors.js)
  switch (s.type) {
    case 'wash': { // the back room: soap and wax drums, pressure washers, hose reels, towels, a mop bucket
      strips();
      for (const z of rows) {
        for (let i = 0; i < 4; i++) K.drum(-W2 + 1 + i * 0.8, z, [0x1565c0, 0x1565c0, 0xf2c21b, 0xc62828][i]); solid(-W2 + 2.2, z, 1.6, 0.35, 0.9);
        K.fit(-1, z, 0.4, (F2) => FB.pressureWasher(F2, z > 0 ? 0xf2b81b : 0xd8432e)); solid(-1, z, 0.55, 0.5, 1.2);
      }
      for (let i = 0; i < 3; i++) W_(-D2 + 2 + i * 1.6, (F2) => FB.hoseReel(F2, 1.75, [0x2a5fa8, 0x2e7d32, 0x26282b][i]));
      S_(-W2 + 2.4, (F2) => FT.wallShelf(F2, 3.2, rnd, [[0.12, 'auto'], [0.6, ['house', 'auto']], [1.08, 'house'], [1.56, ['water', 'milk']]], { d: 0.45, h: 2.05, col: 0x5a6168, name: 'powder', back: 0x8d979f })); solid(-W2 + 2.4, D2 - 0.45, 1.6, 0.25, 2);
      S_(0.6, (F2) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) FT.pile(F2, -0.75 + i * 0.5, 0.9 + j * 0.5, 0.2, 7, [0x4fc3f7, 0xffffff, 0xf2b81b, 0x1e88e5][(i + j) % 4], 0.36, 0.28); for (let j = 0; j < 3; j++) F2.box(0, 0.885 + j * 0.5, 0.18, 2.1, 0.03, 0.36, 'steel', 0x8d979f); for (const q of [-1, 1]) F2.box(q * 1.05, 1.1, 0.18, 0.04, 2.2, 0.36, 'steel', 0x5a6168); });
      K.fit(1.4, -D2 + 1.2, 0.3, (F2) => { F2.lathe([[0.001, 0.05], [0.17, 0.05], [0.21, 0.36], [0.22, 0.37], [0.2, 0.36], [0.17, 0.1]], 0, 0, 0, 'powder', 0xf2c21b, 22).cyl(0, 0.24, 0, 0.18, 0.01, 'powder', 0x8aa4a8, { seg: 20 }).rod([0.1, 0.15, 0], [0.32, 1.35, -0.1], 0.013, 'wood', 0xb88848).box(-0.06, 0.4, 0, 0.24, 0.1, 0.16, 'powder', 0xd8a010); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.7; F2.ball(Math.cos(a) * 0.15, 0.028, Math.sin(a) * 0.15, 0.026, 'rubber', 0x1b1b1c, { seg: 8, seg2: 6 }); } }); wetSign(-1.6, -D2 + 2.2, 0.5);
      K.fit(3.4, 0.6, 0, (F2) => { FT.compressor(F2, 0, 0, 0.3); FT.floorJack(F2, 1.1, -0.2, 0.9); }); solid(3.4, 0.6, 0.45, 0.35, 0.8);
      poster('squeaky', ['SQUEAKY CLEAN', 'TRIPLE FOAM · HOT WAX'], '#0d47a1', '#ffeb3b', 3.2, 2.2, -D2 + 0.17, 0, 2.2, 1.1, '900 40px Impact, Arial');
      break;
    }
    case 'laundry': { // front loaders (round glass doors), a folding table with folded piles, carts, a change machine
      strips(0xf4f8ff);
      for (const z of rows) { for (let i = 0; i < 5; i++) { const xx = -W2 + 1 + i * 0.9; K.fit(xx, z, Math.PI, (F2) => FB.washer(F2, (i + z) % 2 < 1)); solid(xx, z, 0.4, 0.375, 1); } K.fit(-W2 + 2.8, z + 0.36, 0, (F2) => { F2.box(0, 1.1, 0.02, 4.5, 0.18, 0.08, 'powder', 0x2b6f80).rod([-2.2, 1.24, 0.02], [2.2, 1.24, 0.02], 0.02, 'steel', 0xd07a3e); for (let i = 0; i < 5; i++) F2.box(-1.8 + i * 0.9, 1.1, 0.066, 0.09, 0.12, 0.012, 'powder', 0xf2f0ea); }); }
      K.fit(2, 0, 0, (F2) => { F2.box(0, 0.9, 0, 2.4, 0.05, 1.0, 'marble', 0xe8e4da, { bevel: 0.012 }).box(0, 0.5, 0, 2.2, 0.72, 0.8, 'wood', 0x9a6a44).box(0, 0.08, 0, 2.1, 0.12, 0.7, 'powder', 0x1b1b1c); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) F2.box(-0.72 + i * 0.72, 0.5, q * 0.405, 0.68, 0.66, 0.016, 'wood', 0xb07c50, { bevel: 0.006 }); for (let k = 0; k < 6; k++) FT.pile(F2, -0.95 + k * 0.36, 0.926, (k % 2) * 0.36 - 0.2, 4 + ((k * 5) % 4), [0xe57373, 0x64b5f6, 0xf6f4ee, 0x81c784, 0xffd54f, 0x9575cd][k], 0.3, 0.25); }); solid(2, 0, 1.2, 0.5, 0.93);
      for (const [cx, cz] of [[3.8, -2], [0.2, 2.6]]) { K.fit(cx, cz, 0.5, (F2) => { for (const a of [-1, 1]) for (const b2 of [-1, 1]) F2.rod([a * 0.32, 0.08, b2 * 0.22], [a * 0.34, 0.92, b2 * 0.24], 0.014, 'steel', null).ball(a * 0.32, 0.045, b2 * 0.22, 0.042, 'rubber', 0x1b1b1c, { seg: 10, seg2: 8 }); for (const y of [0.42, 0.55, 0.68, 0.81]) { for (const b2 of [-1, 1]) F2.rod([-0.33, y, b2 * 0.23], [0.33, y, b2 * 0.23], 0.006, 'steel', null, 5).rod([b2 * 0.33, y, -0.23], [b2 * 0.33, y, 0.23], 0.006, 'steel', null, 5); } for (let i = -5; i <= 5; i++) for (const b2 of [-1, 1]) F2.rod([i * 0.06, 0.4, b2 * 0.225], [i * 0.062, 0.83, b2 * 0.235], 0.004, 'steel', null, 4); F2.box(0, 0.4, 0, 0.64, 0.02, 0.44, 'steel', null).rod([-0.35, 1.5, 0], [0.35, 1.5, 0], 0.012, 'steel', null); for (const b2 of [-1, 1]) F2.rod([-0.34, 0.91, b2 * 0.24], [0.34, 0.91, b2 * 0.24], 0.012, 'steel', null).rod([b2 * 0.34, 0.91, -0.24], [b2 * 0.34, 0.91, 0.24], 0.012, 'steel', null); for (const a of [-1, 1]) F2.rod([a * 0.34, 0.9, 0], [a * 0.34, 1.5, 0], 0.012, 'steel', null); for (let i = 0; i < 9; i++) F2.ball(-0.2 + (i % 3) * 0.2, 0.52 + (i % 4) * 0.08, -0.1 + Math.floor(i / 3) * 0.1, 0.13, 'fabric', [0x90caf9, 0xf4f1ea, 0xef9a9a][i % 3], { seg: 12, seg2: 8, sy: 0.7 }); }); solid(cx, cz, 0.38, 0.3, 0.9); }
      E_(-D2 + 2.2, (F2) => { F2.box(0, 0.85, 0.24, 0.64, 1.7, 0.46, 'powder', 0x2e7d32, { bevel: 0.02 }).box(0, 0.62, 0.475, 0.3, 0.16, 0.03, 'steel', null).box(0.18, 1.02, 0.475, 0.05, 0.12, 0.02, 'steel', null); }); solid(W2 - 0.45, -D2 + 2.2, 0.3, 0.3, 1.6); K.plane(0.4, 0.5, W2 - 0.625, 1.36, -D2 + 2.2, -Math.PI / 2, D.signMat('change', ['CHANGE', '$1 $5 $10 $20'], '#1b5e20', '#ffffff', 128, 160));
      E_(-D2 + 3.1, (F2) => { F2.box(0, 0.94, 0.27, 0.86, 1.88, 0.52, 'powder', 0x1565c0, { bevel: 0.02 }).box(0, 1.1, 0.535, 0.7, 1.24, 0.02, 'powder', 0x0f1a24); F2.lit(0, 1.1, 0.546, 0.64, 1.18, 'white', 0x9cc4de); for (let j = 0; j < 4; j++) FT.row(F2, -0.3, 0.3, 0.53 + j * 0.3, 0.64, 'house', rnd, { clear: 0.26, k: 0.8 }); F2.box(0, 0.3, 0.54, 0.6, 0.18, 0.03, 'steel', null); }); solid(W2 - 0.45, -D2 + 3.1, 0.3, 0.45, 1.8);
      N(-W2 + 2, (F2) => F2.at(0, 0.45, 0, () => FB.waitChairs(F2, 4, 0xe8663c))); solid(-W2 + 2, -D2 + 0.5, 1.15, 0.3, 0.9); N(-W2 + 5.6, (F2) => FT.poster(F2, 0, 1.7, 0, 'po:safety', 0.8, 0.8, 0)); E_(0.4, (F2) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) F2.at(-0.9 + i * 0.9, 0.4, 0, () => FB.washer(F2, (i + j) % 2 === 0, true), j * 1.01); }); solid(W2 - 0.55, 0.4, 0.42, 1.35, 2);
      poster('spin', ['SPIN CYCLE', 'OPEN 24 HOURS'], '#00897b', '#ffffff', -5.9, 2.6, D2 - 0.17, Math.PI, 2, 0.8);
      break;
    }
    case 'pawn': { // a glass counter of jewellery and watches, shelves of everything, guitars on the wall, the safe, neon
      strips(0xfff4e0);
      for (const [i, cx] of [-3, -1, 1].entries()) K.fit(cx, 1, Math.PI, (F2) => (i === 1 ? FT.gunCase(F2, 1.98, { off: 2 }) : jewelCase(F2, 1.98, rnd))); solid(-1, 1, 3, 0.4, 1.24); K.fit(1.6, 1, Math.PI, (F2) => FT.till(F2, 0.35, 1.06, 0));
      for (let i = 0; i < 4; i++) S_(-W2 + 1.15 + i * 1.75, (F2) => { FT.wallShelf(F2, 1.7, rnd, [[0.12, 'shoes'], [0.62, i % 2 ? 'gungear' : 'auto'], [1.12, ['liquor', 'shoes']], [1.6, 'shoes']], { d: 0.42, h: 2.15 }); if (i % 2) F2.box(-0.35, 0.82, 0.24, 0.5, 0.36, 0.3, 'powder', 0x2a2c30, { bevel: 0.02 }).lit(-0.38, 0.83, 0.392, 0.32, 0.24, 'tv:news'); else F2.box(-0.4, 1.28, 0.22, 0.4, 0.26, 0.26, 'wood', 0x7a4a2c, { bevel: 0.02 }).cyl(-0.48, 1.28, 0.352, 0.08, 0.01, 'fabric', 0xc9b48a, { rx: Math.PI / 2, seg: 20 }); }); solid(-W2 + 3.7, D2 - 0.4, 3.6, 0.25, 2.2);
      for (let i = 0; i < 5; i++) W_(-D2 + 1.6 + i * 0.75, (F2) => guitar(F2, 1.95, [0xc0392b, 0x1b1b1b, 0xd4a017, 0x6d4c41, 0x2a5fa8][i], i % 2 === 0));
      K.fit(-W2 + 0.75, -1.4, Math.PI / 2, (F2) => FB.floorSafe(F2)); solid(-W2 + 0.8, -1.4, 0.5, 0.55, 1.4);
      for (let i = 0; i < 3; i++) E_(-D2 + 1.6 + i * 1.25, (F2) => { F2.box(0, 1.7, 0.03, 1.08, 0.64, 0.05, 'powder', 0x0d0d0e, { bevel: 0.01 }).lit(0, 1.7, 0.0565, 1.02, 0.575, ['tv:news', 'tv:game', 'tv:menu'][i]); F2.box(0.35, 1.28, 0.035, 0.22, 0.12, 0.01, 'powder', 0xf2c21b); });
      K.fit(4.4, -2.0, -0.5, (F2) => { F2.box(0, 0.4, 0, 1.6, 0.05, 0.7, 'wood', 0x6b4326); for (const a of [-1, 1]) for (const b2 of [-1, 1]) F2.box(a * 0.74, 0.19, b2 * 0.3, 0.06, 0.38, 0.06, 'wood', 0x4a2e1a); F2.box(-0.45, 0.62, 0, 0.42, 0.4, 0.36, 'leather', 0x6b3a1e, { bevel: 0.03 }).box(0.1, 0.5, 0.05, 0.4, 0.15, 0.3, 'steel', 0x8d9399, { bevel: 0.02 }).lathe([[0.001, 0], [0.12, 0], [0.13, 0.03], [0.03, 0.08], [0.02, 0.2], [0.09, 0.34], [0.2, 0.44], [0.19, 0.45], [0.02, 0.3]], 0.55, 0.425, 0, 'steel', 0xd9a93f, 22); }); solid(4.4, -2.0, 0.85, 0.65, 0.9);
      K.plane(2.2, 0.55, -2, 2.6, D2 - 0.17, Math.PI, D.neonMat('We Buy Gold', '#ffd23f'));
      K.plane(1.6, 0.4, -W2 + 0.18, 2.9, -0.4, Math.PI / 2, D.neonMat('PAWN', '#ff4081', '900 80px Arial'));
      break;
    }
    case 'tow': { // impounded cars under tarps, tyre stacks, chains, a key board, drums, a tow dolly
      strips();
      for (const z of rows) for (let i = 0; i < 3; i++) K.tyres(-W2 + 1 + i * 0.9, z, 3 + (i % 2)); for (const z of rows) solid(-W2 + 1.9, z, 1.3, 0.45, 1);
      carIn(VT.SEDAN, 0x2a5fa8, 0.4, 0.012, 0, Math.PI / 2); solid(0.4, 0, 2.3, 0.95, 1.5);
      if (eq) { carIn(VT.PICKUP, 0x8a3a2a, 0.4, 0.012, 3.3, Math.PI / 2); solid(0.4, 3.3, 2.5, 1.0, 1.7); }
      for (let k = 0; k < 3; k++) K.drum(W2 - 0.5, -D2 + 1.2 + k * 0.62, [0x37474f, 0xc62828, 0x37474f][k]); solid(W2 - 0.5, -D2 + 1.8, 0.3, 0.95, 0.9);
      W_(-1.8, (F2) => { F2.box(0, 2.3, 0.02, 1.4, 0.12, 0.04, 'steel', 0x5a6168); for (let k = 0; k < 6; k++) { const L = 14 + ((k * 5) % 6), x = -0.58 + k * 0.23; F2.rod([x, 2.3, 0.04], [x, 2.28, 0.1], 0.012, 'steel', null, 6); for (let i = 0; i < L; i++) F2.geo(new THREE.TorusGeometry(0.026, 0.0075, 5, 10), x, 2.25 - i * 0.05, 0.1, 'steel', [0xb8bec4, 0xc9a45a][k % 2], { sy: 1.35, ry: i % 2 ? Math.PI / 2 : 0 }); F2.geo(new THREE.TorusGeometry(0.05, 0.014, 6, 14, 4.6), x, 2.25 - L * 0.05 - 0.02, 0.1, 'steel', 0xb3261e, { rz: 2.4 }); } });
      N(-1.6, (F2) => FT.workbench(F2, 2.4, 0x44525e)); solid(-1.6, -D2 + 0.5, 1.2, 0.35, 0.95); N(-1.6, (F2) => FT.toolBoard(F2, 2.4, 1.2, 1.75, rnd)); N(-4.4, (F2) => FT.oilShelf(F2, 1.6, 1.6, rnd));
      N(-4.4, (F2) => FT.oilShelf(F2, 1.6, 2.15, rnd)); E_(0.4, (F2) => F2.at(0, 0.3, 0, () => FT.toolChest(F2, 0.9, 0xb3261e))); solid(W2 - 0.45, 0.4, 0.3, 0.45, 1.4); K.fit(4.6, 2.2, 2.6, (F2) => FT.floorJack(F2, 0, 0));
      N(2.3, (F2) => { F2.box(0, 1.7, 0.02, 1.5, 0.95, 0.04, 'wood', 0x6b4326).box(0, 1.7, 0.036, 1.38, 0.83, 0.02, 'wood', 0xc8a878, { bevel: 0 }); for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) { const x = -0.6 + c * 0.15, y = 2.04 - r * 0.21; F2.rod([x, y, 0.045], [x, y + 0.005, 0.075], 0.004, 'steel', null, 5); if ((r * 5 + c * 3) % 7) F2.box(x, y - 0.045, 0.062, 0.035, 0.05, 0.008, 'powder', [0xc62828, 0x1565c0, 0xf9a825, 0x2e7d32][(r + c) % 4], { bevel: 0.003 }).box(x + 0.006, y - 0.095, 0.062, 0.012, 0.055, 0.004, 'steel', null, { bevel: 0 }); } });
      poster('impound', ['IMPOUND', 'NO RELEASE WITHOUT PAYMENT'], '#e65100', '#ffffff', -5.6, 2.4, D2 - 0.17, Math.PI, 2.2, 0.8);
      K.fit(4.2, -3.6, 0.2, (F2) => { F2.box(0, 0.3, 0, 2.0, 0.09, 0.14, 'powder', 0xe8833a).box(0, 0.3, 0.42, 2.1, 0.06, 0.24, 'plate', null, { natural: true }).box(0, 0.3, -0.42, 2.1, 0.06, 0.24, 'plate', null, { natural: true }); for (const q of [-1, 1]) { F2.box(q * 0.72, 0.3, 0, 0.09, 0.09, 1.0, 'powder', 0xe8833a); FT.tyre(F2, q * 1.05, 0.24, 0, { r: 0.24, w: 0.16, stand: true }); } F2.rod([0, 0.3, 0.4], [0, 0.36, 1.3], 0.04, 'powder', 0xe8833a); }); solid(4.2, -3.6, 1.2, 0.6, 0.5);
      break;
    }
    case 'docs': { // desks with screens, an ID card printer, a photo backdrop with a camera, a corkboard
      strips(0xf4f8ff, 3, 2);
      for (const z of rows) for (let i = 0; i < 3; i++) { const dx = -W2 + 1.5 + i * 2; K.fit(dx, z, 0, (F2) => FB.workDesk(F2, i % 2 ? 'pc' : 'cctv', 1.5)); solid(dx, z, 0.75, 0.4, 0.76); K.fit(dx + (i % 2) * 0.1, z - 0.72, (i - 1) * 0.3, (F2) => FT.officeChair(F2, 0x2a3440)); }
      K.fit(2, -2, Math.PI, (F2) => FB.copier(F2)); solid(2, -2, 0.7, 0.4, 1.1); K.fit(2, -3.5, Math.PI, (F2) => { F2.box(0, 0.36, 0, 0.8, 0.7, 0.5, 'powder', 0x4a545d, { bevel: 0.01 }).box(0, 0.78, 0, 0.62, 0.14, 0.32, 'powder', 0xe4e7e9, { bevel: 0.02 }).box(0, 0.8, 0.165, 0.5, 0.02, 0.02, 'powder', 0x17181a); for (let i = 0; i < 4; i++) F2.box(-0.2 + i * 0.13, 0.72 + i * 0.002, 0.21, 0.09, 0.003, 0.055, 'powder', [0xf4f1ea, 0xa9c8e8, 0xf0d8a0, 0xd8b0c0][i], { bevel: 0, ry: i }); }); solid(2, -3.5, 0.42, 0.28, 0.8);
      S_(-0.6, (F2) => { F2.box(0, 2.55, 0.12, 2.0, 0.07, 0.07, 'steel', null); F2.quadTo(F2.pr, [-0.9, 0.35, 0.1], [0.9, 0.35, 0.1], [0.9, 2.52, 0.1], [-0.9, 2.52, 0.1], [0, 0, 1], 'white', 0x5b8fd6).quadTo(F2.pr, [-0.9, 0.022, 0.9], [0.9, 0.022, 0.9], [0.9, 0.35, 0.1], [-0.9, 0.35, 0.1], [0, 0.8, 0.5], 'white', 0x4f80c4); FT.stool(F2, 0, 0.62, 0x3e2723, 0.5); }); K.fit(-0.6, D2 - 2.3, 0, (F2) => FB.camera(F2)); FB.softbox(F, -1.9, D2 - 1.6, 0.8); FB.softbox(F, 0.7, D2 - 1.6, -0.8);
      K.plane(1.6, 1.0, -W2 + 0.17, 1.7, 0.6, Math.PI / 2, D.pic('cork', 256, 160, (g, W3, H3) => { g.fillStyle = '#b5835a'; g.fillRect(0, 0, W3, H3); for (let k = 0; k < 1500; k++) { g.fillStyle = k % 2 ? 'rgba(70,40,20,.25)' : 'rgba(255,220,180,.2)'; g.fillRect((k * 71) % W3, (k * 113) % H3, 2, 2); } for (let k = 0; k < 10; k++) { const x = 10 + (k % 5) * 49, y = 12 + Math.floor(k / 5) * 74; g.save(); g.translate(x + 18, y + 24); g.rotate((k % 3 - 1) * 0.07); g.fillStyle = ['#fff', '#fff59d', '#f8bbd0', '#e0f7fa'][k % 4]; g.fillRect(-18, -24, 38, 52); g.fillStyle = 'rgba(30,30,40,.6)'; if (k % 2) { g.fillRect(-13, -18, 12, 14); for (let q = 0; q < 4; q++) g.fillRect(-13, 2 + q * 6, 28, 2); } else for (let q = 0; q < 7; q++) g.fillRect(-13, -17 + q * 6, 20 + (q * 7) % 9, 2); g.restore(); g.fillStyle = '#c62828'; g.beginPath(); g.arc(x + 18, y + 3, 3, 0, 7); g.fill(); } g.strokeStyle = '#c62828'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(28, 15); g.lineTo(126, 89); g.lineTo(224, 15); g.stroke(); }, true));
      for (let i = 0; i < 2; i++) K.fit(-W2 + 0.46, -D2 + 1.2 + i * 0.64, Math.PI / 2, (F2) => FT.fileCabinet(F2)); solid(-W2 + 0.45, -D2 + 1.5, 0.3, 0.65, 1.3); K.tallPlant(W2 - 0.6, -D2 + 0.7); solid(W2 - 0.6, -D2 + 0.7, 0.2, 0.2, 1); E_(-1.4, (F2) => { FT.wallShelf(F2, 2.4, rnd, [[0.12, 'mags'], [0.62, 'mags'], [1.12, 'mags'], [1.6, 'cigs']], { d: 0.36, h: 2.0 }); }); solid(W2 - 0.35, -1.4, 0.2, 1.2, 2); N(3.6, (F2) => { FT.wallClock(F2, 0, 2.3, 0); });
      break;
    }
    case 'still': { // copper pot stills on fires, oak barrels, shelves of mason jars, hay, string lights
      F.nb = false; for (let i = 0; i < 6; i++) { const ax = -W2 + 1.5 + i * 2.6, z = -0.5 + (i % 2) * 2, P = []; for (let k = 0; k < 8; k++) P.push([ax + k * 0.33, CH - 0.45 - 0.25 * Math.sin((k / 7) * Math.PI), z]); if (ax + 2.31 > RX) continue; F.tube([[ax - 0.05, RH, z], ...P, [ax + 2.36, RH, z]], 0.007, 'rubber', 0x1b1b1c, 24, 5); for (const q of P) { F.cyl(q[0], q[1] - 0.03, q[2], 0.016, 0.045, 'powder', 0x1b1b1c, { seg: 8 }); F.glowBall(q[0], q[1] - 0.08, q[2], 0.036, 0xffd98a, 9); } F.lamp(ax + 1.1, CH - 0.8, z, 0xffcf80, 0.9, 3.2); }
      for (let i = 0; i < 5; i++) F.box(-RX + 1.4 + i * 3.25, RH - 0.1, 0, 0.18, 0.2, 2 * RZ, 'wood', 0x3e2a1a);
      for (const z of rows) { K.fit(-3, z, 0, (F2) => FB.potStill(F2)); solid(-3, z, 0.7, 0.7, 2); solid(-1.3, z, 0.42, 0.42, 1); for (let i = 0; i < 3; i++) FB.barrel(F, -W2 + 0.8, z - 0.8 + i * 0.8); solid(-W2 + 0.8, z, 0.36, 1.15, 0.9); }
      S_(1.8, (F2) => { FT.wallShelf(F2, 3.4, rnd, [], { d: 0.36, h: 2.1, name: 'planks', col: 0x8a6238, back: 0x6a4a2a }); for (const [i, y] of [0.12, 0.6, 1.08, 1.56].entries()) { F2.box(0, y, 0.19, 3.3, 0.03, 0.33, 'planks', 0x8a6238); FB.jars(F2, -1.62, 1.62, y + 0.017, 0.25, [0xe2ece4, 0xe8c070, 0xe2ece4, 0xd08a5a][i]); } }); solid(1.8, D2 - 0.4, 1.7, 0.2, 2);
      FB.hay(F, 1.6, 0, 2, 0.05); FB.hay(F, 2.5, 0, 2.05, 1.5); FB.hay(F, 2.0, 0.45, 2, 0.2); solid(2, 2, 1, 0.5, 0.6); for (let k = 0; k < 4; k++) K.fit(3.7, -2.8 + k * 0.62, 0.05 * (k - 1), (F2) => { F2.box(0, 0.2, 0, 0.6, 0.38, 0.44, 'planks', 0xa07848, { bevel: 0.006 }); for (const q of [-1, 1]) F2.box(q * 0.26, 0.2, 0, 0.06, 0.39, 0.455, 'planks', 0x7a5830); FB.jars(F2, -0.26, 0.26, 0.392, 0, 0xe2ece4); }); solid(3.7, -1.9, 0.32, 1.2, 0.6);
      E_(0.2, (F2) => { for (let i = 0; i < 3; i++) FB.barrel(F2, -0.75 + i * 0.75, 0.42); for (let i = 0; i < 2; i++) FB.barrel(F2, -0.38 + i * 0.75, 0.42, 0.88, 0.3, 0.88); }); solid(W2 - 0.55, 0.2, 0.38, 1.15, 1.7);
      K.plane(2, 0.8, -3, 2.4, D2 - 0.17, Math.PI, D.signMat('shine', ['QC SHINE', 'SMALL BATCH · 100 PROOF'], '#3e2723', '#ffcc80', 512, 204, false));
      break;
    }
    case 'weed': { // grow tables under the lamps (purple and gold glow), ducting and fans, drying lines, a trim table
      for (const z of rows) { const lc = z > 0 ? 0xff9ae8 : 0xfff1d4; K.fit(-1.5, z, 0, (F2) => FB.growTable(F2, 8, 13, RH, lc)); solid(-1.5, z, 4, 0.65, 0.72); const bm = K.add(D.G.plane, D.beamMat(lc, 0.05), -1.5, 1.75, z + 0.3); bm.scale.set(7.6, 1.2, 1); bm.rotation.y = Math.PI; }
      K.fit(0, 0, 0, (F2) => { const y = RH - 0.42, z = -D2 + 0.7, m = Math.round((w - 1) / 0.5); F2.rod([-RX + 0.05, y, z], [RX - 0.05, y, z], 0.2, 'steel', 0xc9cfd4, 18); for (let i = 0; i <= m; i++) F2.geo(new THREE.TorusGeometry(0.205, 0.012, 6, 22), -RX + 0.4 + (i * (2 * RX - 0.8)) / m, y, z, 'steel', 0xaab0b6, { ry: Math.PI / 2 }); for (const x of [-5, 0, 5]) F2.rod([x, y + 0.2, z], [x, RH, z], 0.008, 'steel', null, 5); F2.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 24), 2, y, z, 'powder', 0x2a2c30, { rz: Math.PI / 2 }); });
      for (const fz of [-D2 + 2, 0.4]) E_(fz, (F2) => FB.wallFan(F2, 2.35)); K.fit(W2 - 0.5, -D2 + 3.4, 0, (F2) => { FB.gasTank(F2, 0, 0, 0x2e5e9a); FB.gasTank(F2, 0, 0.3, 0x2e5e9a); });
      K.fit(-W2 + 2.7, D2 - 0.42, Math.PI, (F2) => { F2.rod([-2.3, 2.2, 0], [2.3, 2.2, 0], 0.006, 'fabric', 0xc8b888, 5); for (const q of [-1, 1]) F2.box(q * 2.3, 1.1, 0, 0.05, 2.24, 0.05, 'wood', 0x8a6a44); for (let k = 0; k < 13; k++) { const x = -2.1 + k * 0.35; F2.rod([x, 2.2, 0], [x, 2.05, 0], 0.004, 'fabric', 0x8a7a4a, 4); for (let j = 0; j < 4; j++) F2.ball(x + (j % 2 ? 0.02 : -0.02), 2.0 - j * 0.085, 0, 0.06 - j * 0.007, 'carpetDeep', j % 2 ? 0x7f9a42 : 0x6a8a3a, { seg: 8, seg2: 6, sy: 1.3 }); } });
      K.fit(4.2, -3.2, Math.PI, (F2) => { F2.box(0, 0.88, 0, 1.6, 0.04, 0.8, 'steel', null, { bevel: 0.008 }).box(0, 0.3, 0, 1.5, 0.03, 0.7, 'steel', null); for (const a of [-1, 1]) for (const b2 of [-1, 1]) F2.box(a * 0.74, 0.44, b2 * 0.34, 0.045, 0.86, 0.045, 'steel', null); FB.jars(F2, -0.7, 0.1, 0.902, -0.22, 0x8aa85a); F2.box(0.42, 0.93, -0.1, 0.32, 0.06, 0.26, 'powder', 0x26282b, { bevel: 0.012 }).box(0.42, 0.97, -0.1, 0.24, 0.012, 0.2, 'steel', null).lit(0.42, 0.93, 0.0345, 0.12, 0.035, 'white', 0x8aff9a); for (let i = 0; i < 8; i++) F2.ball(-0.5 + i * 0.09, 0.925, 0.14 + (i % 3) * 0.06, 0.035, 'carpetDeep', 0x7f9a42, { seg: 8, seg2: 6 }); for (let i = 0; i < 3; i++) F2.box(-0.4 + i * 0.45, 0.42, 0, 0.36, 0.2, 0.5, 'powder', [0x2a5fa8, 0x26282b, 0x2a5fa8][i], { bevel: 0.02 }); }); solid(4.2, -3.2, 0.8, 0.42, 0.95);
      for (let k = 0; k < 4; k++) K.fit(W2 - 0.6, 2.0 - k * 0.0, 0, (F2) => F2.box(0, 0.08 + k * 0.155, 0, 0.75 - k * 0.02, 0.15, 0.48, 'fabric', k % 2 ? 0x3a6a3a : 0x5a4a3a, { bevel: 0.05, ry: (k % 3 - 1) * 0.08 })); solid(W2 - 0.6, 2.0, 0.38, 0.25, 0.6);
      break;
    }
    case 'chop': { // a car up on a two-post lift, racks of doors and wheels, an engine on a stand, a welding cart, oil stains
      strips(0xf2f6ff, 3, 2);
      K.fit(-1, 0.5, 0, (F2) => FB.carLift(F2, 0.95, 1.42, 1.0)); solid(-2.35, 0.5, 0.2, 0.2, 3); solid(0.35, 0.5, 0.2, 0.2, 3); carIn(VT.MUSCLE, 0xc62828, -1, 1.2, 0.5, 0); solid(-1, 0.5, 0.95, 2.2, 2.3);
      for (let i = 0; i < (eq ? 5 : 3); i++) { S_(-W2 + 1 + i * 1.4, (F2) => { for (const a of [-1, 1]) for (const q of [0.04, 0.5]) F2.box(a * 0.62, 1.12, q, 0.05, 2.24, 0.05, 'powder', 0x37474f); for (const y of [0.12, 1.14, 2.16]) F2.box(0, y, 0.27, 1.28, 0.04, 0.5, 'steel', 0x8d9399); for (const [j, y] of [0.14, 1.16].entries()) { FT.tyre(F2, -0.42, y + 0.33, 0.27, { r: 0.32, stand: true }); for (let k = 0; k < 2; k++) F2.at(0.1 + k * 0.26, 0.29, Math.PI / 2, () => F2.box(0, y + 0.31, 0, 0.44, 0.6, 0.06, 'steel', [0x1565c0, 0xc62828, 0x9e9e9e, 0xe0b416][(k + j + i) % 4], { bevel: 0.026 })); } FT.tyre(F2, -0.28, 2.28, 0.27); FT.tyre(F2, 0.32, 2.28, 0.27); }); solid(-W2 + 1 + i * 1.4, D2 - 0.4, 0.66, 0.28, 2.2); }
      K.fit(2.4, -2.4, 0.5, (F2) => FB.engineStand(F2)); solid(2.4, -2.4, 0.4, 0.45, 1.2); K.fit(3.6, -3.7, 0.2, (F2) => FB.welder(F2)); solid(3.6, -3.7, 0.3, 0.45, 1.3);
      E_(-0.6, (F2) => { FB.carDoor(F2, 0, 0x1565c0); FB.carDoor(F2, -1.4, 0xb8bcc0); }); E_(1.4, (F2) => F2.box(0, 0.66, 0.2, 1.3, 1.15, 0.05, 'steel', 0xc8963a, { rx: -0.2, bevel: 0.02 })); solid(W2 - 0.4, 0.2, 0.25, 1.8, 1.2);
      K.tyres(W2 - 0.6, -D2 + 1.2, 4); K.tyres(W2 - 1.4, -D2 + 1.0, 3); solid(W2 - 1, -D2 + 1.1, 0.8, 0.5, 1); W_(-1.8, (F2) => { F2.at(0, 0.32, 0, () => FT.workbench(F2, 2.4, 0x7a1f1a)); FT.toolBoard(F2, 2.4, 1.3, 1.8, rnd); }); solid(-W2 + 0.5, -1.8, 0.35, 1.2, 0.95); N(-3.2, (F2) => F2.at(0, 0.32, 0, () => FT.toolChest(F2, 1.1, 0xb3261e))); solid(-3.2, -D2 + 0.5, 0.55, 0.3, 1.4); N(4.6, (F2) => FT.poster(F2, 1.4, 1.9, 0, 'po:oilchart', 0.8, 0.8)); K.fit(1.6, 1.7, 0.7, (F2) => FT.floorJack(F2, 0, 0)); N(-5.6, (F2) => FT.poster(F2, 0, 1.9, 0, 'po:speed', 0.9, 0.9));
      const stain = D.pic('stain', 64, 64, (g, W3) => { const gr = g.createRadialGradient(W3 / 2, W3 / 2, 0, W3 / 2, W3 / 2, W3 / 2); gr.addColorStop(0, 'rgba(10,10,12,.55)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, W3, W3); });
      stain.transparent = true; stain.depthWrite = false; for (const [sx2, sz2, r2] of [[-1, 0.4, 2.2], [1.6, -1.8, 1.2], [-4, -3, 1.5]]) { const st = K.flat(r2, r2 * 0.8, sx2, 0.022, sz2, stain); st.renderOrder = 1; }
      poster('chopper', ['NO QUESTIONS', 'CASH FOR PARTS'], '#b71c1c', '#ffffff', 3.4, 2.4, D2 - 0.17, Math.PI, 2, 0.8);
      break;
    }
    case 'cash': { // printing presses, a guillotine, racks of drying sheets, a counting table under UV light, pallets of paper
      strips(0xdcc8ff, 3, 2);
      for (const z of rows) { K.fit(-3, z, 0, (F2) => FB.press(F2)); solid(-3, z, 1.2, 0.6, 1.3); K.fit(0.1, z, 0, (F2) => { FT.tableTop(F2, 1.5, 1.0, 0.76, 'wood', 0x9a7450, ['steel', 0x5a6168]); for (let i = 0; i < 9; i++) FB.billStack(F2, -0.58 + (i % 5) * 0.24, 0.784, -0.3 + Math.floor(i / 5) * 0.2, 2 + ((i * 5) % 6), rnd); F2.box(0.4, 0.86, 0.22, 0.3, 0.16, 0.24, 'powder', 0x2b2f33, { bevel: 0.02 }).lit(0.4, 0.88, 0.3435, 0.16, 0.05, 'white', 0x8aff9a); F2.flat(F2.pr, 0.4, 0.944, 0.2, 0.15, 0.064, 'cash', 0xffffff); }); solid(0.1, z, 0.75, 0.5, 0.9); }
      for (let k = 0; k < 2; k++) K.fit(2.5 + k * 1.4, 2.4, 0, (F2) => FB.dryRack(F2)); solid(3.2, 2.4, 1.4, 0.34, 2);
      K.fit(4.2, -2.6, Math.PI, (F2) => FB.guillotine(F2)); solid(4.2, -2.6, 0.65, 0.5, 1.5);
      const ream = S(0xf4f4ea, 0.85); K.pallet(-W2 + 1, -D2 + 1.5, ream, 1.0); K.pallet(-W2 + 2.4, -D2 + 1.5, ream, 0.7); solid(-W2 + 1.7, -D2 + 1.5, 1.35, 0.5, 1.1);
      K.fit(-3.6, D2 - 0.7, Math.PI, (F2) => { FTpile(F2, rnd); }); solid(-3.6, D2 - 0.7, 0.7, 0.55, 1); for (let i = 0; i < 4; i++) S_(-0.4 + i * 0.42, (F2) => F2.cyl(0, 0.17, 0.25, 0.17, 0.34, 'powder', [0x3f7a4a, 0x1b1b1d, 0x3f7a4a, 0x8a5a2a][i], { seg: 20 }).cyl(0, 0.35, 0.25, 0.178, 0.02, 'steel', null, { seg: 20 })); solid(0.2, D2 - 0.4, 0.85, 0.25, 0.4);
      E_(-0.6, (F2) => { FT.wallShelf(F2, 2.4, rnd, [[0.12, 'house'], [0.62, 'auto'], [1.12, 'mags'], [1.6, 'auto']], { d: 0.4, h: 2.0, name: 'powder', col: 0x5a6168, back: 0x8d979f }); }); solid(W2 - 0.4, -0.6, 0.24, 1.2, 2);
      W_(0.2, (F2) => { F2.rod([-2.4, 2.5, 0.16], [2.4, 2.5, 0.16], 0.006, 'fabric', 0xe8e0cc, 5); for (let i = 0; i < 16; i++) { const x = -2.2 + i * 0.29; F2.at(x, 0.16, 0, () => { F2.quadTo(F2.pr, [-0.12, 2.36, 0.004], [0.12, 2.36, 0.004], [0.12, 2.48, 0.004], [-0.12, 2.48, 0.004], [0, 0, 1], 'cash', 0xffffff); F2.box(0, 2.42, 0, 0.245, 0.124, 0.003, 'powder', 0xb9cba8, { bevel: 0 }).box(-0.08, 2.49, 0.003, 0.014, 0.05, 0.016, 'wood', 0xc9a478, { bevel: 0 }); }); } for (const q of [-1, 1]) F2.rod([q * 2.4, 2.5, 0], [q * 2.4, 2.5, 0.17], 0.012, 'steel', null, 6); });
      break;
    }
    case 'vape': { // the shop: a glass counter, lit shelves of flavours, a wall of product, a lounge, neon
      strips(0xe8e0ff, 3, 2); const VC = [0xff4081, 0x7c4dff, 0x18ffff, 0xb2ff59];
      K.fit(-1, 1, Math.PI, (F2) => { F2.box(0, 0.05, 0, 5.9, 0.1, 0.7, 'powder', 0x0d0d10).box(0, 0.38, 0, 6, 0.58, 0.8, 'powder', 0x1d1d24, { bevel: 0.01 }).box(0, 0.69, 0, 5.96, 0.03, 0.76, 'fabric', 0x26222e, { bevel: 0 }); for (let i = 0; i < 6; i++) F2.box(-2.5 + i, 0.38, 0.404, 0.94, 0.46, 0.016, 'powder', 0x2a2834, { bevel: 0.006 }).lit(-2.5 + i, 0.12, 0.4025, 0.94, 0.02, 'white', VC[i % 4]); F2.glassBox(0, 0.9, 0, 5.96, 0.38, 0.77); for (const a of [-1, 1]) for (const b2 of [-1, 1]) F2.box(a * 2.985, 0.9, b2 * 0.385, 0.026, 0.42, 0.026, 'steel', null); for (const b2 of [-1, 1]) F2.box(0, 1.1, b2 * 0.385, 6, 0.025, 0.026, 'steel', null); F2.nb = true; for (let i = 0; i < 38; i++) { const x = -2.85 + i * 0.154, c = VC[Math.floor(i / 4) % 4]; F2.box(x, 0.775, 0.12, 0.04, 0.13, 0.026, 'powder', c, { bevel: 0.008 }).cyl(x, 0.855, 0.12, 0.012, 0.03, 'powder', 0x17171a, { seg: 8 }); if (i % 2) F2.can(x, 0.707, -0.14, 0.03, 0.1, 'white', c, { cap: 0x17171a, seg: 8 }); } F2.nb = false; F2.lamp(-1.5, 1.05, 0, 0xc8a8ff, 0.4, 1.4).lamp(1.5, 1.05, 0, 0xc8a8ff, 0.4, 1.4); F2.block(0, 0, 3, 0.4, 1.1); }); solid(-1, 1, 3, 0.4, 1.24); K.fit(1.4, 1, Math.PI, (F2) => FT.till(F2, 0, 1.115, 0));
      for (let i = 0; i < 4; i++) { const sx = -W2 + 1 + i * 1.5; S_(sx, (F2) => { F2.box(0, 1.15, 0.015, 1.4, 2.3, 0.03, 'powder', 0x17171c); for (const q of [-1, 1]) F2.box(q * 0.7, 1.15, 0.18, 0.05, 2.3, 0.36, 'powder', 0x17171c); for (let j = 0; j < 5; j++) { const y = 0.3 + j * 0.42; F2.box(0, y, 0.18, 1.36, 0.03, 0.34, 'powder', 0x24242c).lit(0, y, 0.3525, 1.34, 0.022, 'white', VC[i]); F2.nb = true; for (let k = 0; k < 12; k++) { const c = VC[(i + (k >> 2) + j) % 4]; if (j % 2) F2.can(-0.6 + k * 0.109, y + 0.016, 0.25, 0.036, 0.16, 'white', c, { cap: 0xf4f4f4, seg: 8 }); else F2.pack(-0.6 + k * 0.109, y + 0.016 + 0.1, 0.24, 0.085, 0.2, 0.07, 'white', c, c); } F2.nb = false; F2.lamp(0, y + 0.2, 0.5, VC[i], 0.22, 1); } }); solid(sx, D2 - 0.4, 0.7, 0.2, 2.2); }
      for (const z0 of rows) { const z = Math.max(z0 - 3, -D2 + 1); for (let i = 0; i < 4; i++) K.carton(-W2 + 1 + i * 0.7, 0, z, 0.6, 0.6, 0.6); solid(-W2 + 2, z, 1.3, 0.3, 0.6); }
      E_(-1.3, (F2) => { FT.pegs(F2, 3.2, rnd, 'gungear', 0.7, 1.7); }); E_(-D2 + 1.6, (F2) => F2.at(0, 0.55, 0, () => FT.sofa(F2, 2.2, 0x5a2a6e, false, 0xff4081))); solid(W2 - 0.7, -D2 + 1.6, 0.46, 1.1, 0.8); K.fit(W2 - 2.1, -D2 + 1.6, 0, (F2) => FT.lowTable(F2, 0.6, 1.0, 0.4, 'marbleDark', null)); solid(W2 - 2.1, -D2 + 1.6, 0.3, 0.5, 0.4);
      N(3.2, (F2) => FT.tv(F2, 0, 2.0, 0.03, 0, 1.3, 'tv:game'));
      K.plane(2.6, 0.65, -2.2, 2.75, D2 - 0.17, Math.PI, D.neonMat('Cloud Nine', '#e040fb'));
      K.plane(1.6, 0.42, -W2 + 0.18, 2.6, -1, Math.PI / 2, D.neonMat('VAPE', '#18ffff', '900 80px Arial'));
      break;
    }
    case 'loan': { // teller windows behind glass, safes, the collectors' desks, a waiting row, posters
      strips(0xf4f8ff, 3, 2);
      for (let i = 0; i < 4; i++) { const tx = -4.4 + i * 1.9; K.fit(tx, 0, Math.PI, (F2) => FB.teller(F2, i)); solid(tx, 0, 0.95, 0.38, 1.1); }
      K.fit(-1.55, -0.06, Math.PI, (F2) => { F2.box(0, 3.42, 0, 7.6, 1.24, 0.12, 'wood', 0x4a2e20, { bevel: 0.01 }).box(0, 2.84, 0, 7.7, 0.1, 0.2, 'wood', 0x5e3c2a); for (let i = 0; i < 6; i++) F2.box(-3.15 + i * 1.26, 3.45, 0.064, 1.1, 0.8, 0.018, 'wood', 0x5e3c2a, { bevel: 0.008 }); });
      for (const sx of [-W2 + 1, -W2 + 2.3]) { K.fit(sx, D2 - 0.75, Math.PI, (F2) => FB.floorSafe(F2, 1.1, 1.65, 1.0, 0x37474f)); solid(sx, D2 - 0.75, 0.55, 0.5, 1.6); }
      for (const z of rows) { K.fit(3.9, z - 1.8, 0, (F2) => FB.workDesk(F2, 'pc', 1.9)); solid(3.9, z - 1.8, 0.95, 0.4, 0.78); K.fit(3.9, z - 2.55, 0.2, (F2) => FT.officeChair(F2)); }
      W_(-D2 + 2.1, (F2) => F2.at(0, 0.4, 0, () => FB.waitChairs(F2, 4))); solid(-W2 + 0.55, -D2 + 2.1, 0.3, 1.1, 0.9);
      FB.ropeLine(F, -5.2, -1.4, -1.6, 0x8e1b2b, 3); K.fit(W2 - 0.5, -D2 + 0.6, 0, (F2) => FB.waterCooler(F2)); solid(W2 - 0.5, -D2 + 0.6, 0.18, 0.18, 1.4);
      poster('fastcash', ['FAST CASH', 'NO CREDIT? NO PROBLEM'], '#0f8b8d', '#ffeb3b', 3.2, 2.5, -D2 + 0.17, 0, 2.2, 0.9, '900 46px Impact, Arial');
      poster('rates', ['LOW RATES*', '*NOT REALLY'], '#ffffff', '#0f8b8d', -W2 + 0.17, 2.2, 1.6, Math.PI / 2, 1.2, 0.8);
      K.tallPlant(W2 - 0.5, -D2 + 1.6); solid(W2 - 0.5, -D2 + 1.6, 0.22, 0.22, 1); K.tallPlant(-W2 + 0.6, -D2 + 0.6);
      break;
    }
    case 'storage': { // pallet racking (orange uprights, blue beams) full of crates, a forklift, lanes on the floor, high-bay lights
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const hx = -W2 + ((i + 0.5) * w) / 3, hz = -D2 + ((j + 0.5) * d) / 2; F.rod([hx, RH, hz], [hx, RH - 0.14, hz], 0.012, 'steel', null, 6).lathe([[0.05, 0.3], [0.09, 0.28], [0.13, 0.2], [0.3, 0.03], [0.31, 0], [0.3, 0], [0.12, 0.18]], hx, RH - 0.44, hz, 'steel', 0xb8bec4, 24); F.disc(hx, RH - 0.42, hz, 0.27, 0xf4f8ff, 20); F.lamp(hx, RH - 0.55, hz, 0xf4f8ff, 1.3, 4.2); }
      const wrap = S(0xdfe4e8, 0.3, 0.1);
      for (const z of rows) { K.fit(-W2 + 5.2, z, 0, (F2) => FB.racking(F2, 4, rnd)); solid(-W2 + 5.2, z, 4.4, 0.62, 3.4); }
      K.fit(3.5, -3, 0, (F2) => FB.forklift(F2)); solid(3.5, -3, 0.6, 1.4, 1.2);
      for (const lz of [-D2 + 2.2, 2.0]) box(w - 2, 0.008, 0.12, 0, 0.018, lz, S(0xf2c21b, 0.6)); for (let k = 0; k < 5; k++) box(0.12, 0.008, 1.2, -W2 + 2 + k * 4, 0.018, -D2 + 1.6, S(0xf2c21b, 0.6));
      K.pallet(6.5, 0.2, wrap, 1.2); K.pallet(6.5, 1.6, wrap, 0.9); solid(6.5, 0.9, 0.6, 1.2, 1.3); E_(-3.4, (F2) => { F2.at(0, 0.32, 0, () => FT.workbench(F2, 2.4, 0x3c4a5a)); FT.toolBoard(F2, 2.4, 1.2, 1.75, rnd); }); solid(W2 - 0.5, -3.4, 0.35, 1.2, 0.95); E_(1.0, (F2) => FT.poster(F2, 0, 2.0, 0, 'po:safety', 0.9, 0.9)); N(4.2, (F2) => FT.extinguisher(F2, 0, 1.0, 0));
      K.fit(0, 0, 0, (F2) => FT.pipe(F2, -RX + 0.1, RX - 0.1, RH - 0.3, D2 - 0.9, RH, 0xb3261e, 0.05, false, true));
      break;
    }
    case 'hq': { // the crew hangout (crewbiz.js): a club of the crew's own, and the upgrades it bought (s.hqU, HQ_UPS bits)
      hangout(s, t, { K, dg, box, solid, W2, D2, CH, w, d, }, out);
      break;
    }
    case 'club': { // the dance floor, the bar and its back bar, the DJ booth with an LED wall and speaker stacks, VIP booths, beams
      const cols = [0xff4081, 0x40c4ff, 0xffeb3b, 0x69f0ae];
      K.fit(-2.25, 0.25, 0, (F2) => FB.danceFloor(F2, 8, 0.75, cols));
      K.fit(-W2 + 1.6, 2, Math.PI / 2, (F2) => { FT.barCounter(F2, 7, { h: 1.07, wood: 0x2a2030, top: 0x17131c, taps: 6 }); F2.lit(0, 0.95, 0.425, 6.9, 0.03, 'white', 0xff5ab8); for (let i = 0; i < 4; i++) F2.lamp(-2.6 + i * 1.75, 0.8, 0.8, 0xff5ab8, 0.5, 1.4); }); solid(-W2 + 1.6, 2, 0.45, 3.5, 1.05);
      W_(2, (F2) => FT.backBar(F2, 6.4, rnd, { wood: 0x241a2a })); solid(-W2 + 0.45, 2, 0.3, 3.2, 1); for (let k = 0; k < 5; k++) FT.barStool(F, -W2 + 2.45, -0.6 + k * 1.3, 0xb8407f);
      K.fit(-2.25, D2 - 1.5, Math.PI, (F2) => FB.djBooth(F2, 0x9a6aff)); solid(-2.25, D2 - 1.5, 1.3, 0.5, 1.1);
      K.plane(4.6, 1.8, -2.25, 2.1, D2 - 0.18, Math.PI, D.screenMat('eq')); K.pool(3.2, -2.25, 2.1, D2 - 0.16, 0xb388ff, 0.16, Math.PI);
      for (const sx of [-4.6, 0.1]) { K.fit(sx, D2 - 1.2, Math.PI, (F2) => FB.speaker(F2)); solid(sx, D2 - 1.2, 0.45, 0.4, 2.2); }
      for (const bz of [-3.5, 0.5]) { K.fit(W2 - 1.4, bz, 0, (F2) => FB.vipBooth(F2, 0x6a1238, 0xff7ac0)); solid(W2 - 1.0, bz, 0.95, 1.5, 0.8); }
      K.fit(W2 - 3.4, 0.5, Math.PI / 2, (F2) => FB.ropeLine(F2, -1.9, 1.9, 0));
      K.fit(-2.25, 0.25, 0, (F2) => { FB.truss(F2, 7, RH - 0.5, 0, RH); for (let k = 0; k < 6; k++) FB.movingHead(F2, -3 + k * 1.2, RH - 0.62, 0, [0xff4081, 0x40c4ff, 0xb388ff, 0x69f0ae, 0xffeb3b, 0xff4081][k], Math.sin(k * 2.3) * 0.3); FB.mirrorBall(F2, 0, RH - 1.15, 0, 0.3, RH - 0.5); });
      for (let k = 0; k < 6; k++) { const bxk = -5.25 + k * 1.2, c = [0xff4081, 0x40c4ff, 0xb388ff, 0x69f0ae, 0xffeb3b, 0xff4081][k], bm = K.add(D.G.cone, D.beamMat(c, 0.12), bxk + Math.sin(k * 1.9) * 0.4, (CH - 1.1) / 2 + 0.1, 0.25 + Math.cos(k * 1.3) * 0.4); bm.scale.set(1.4, CH - 1.2, 1.4); bm.rotation.set(Math.sin(k * 2.3) * 0.2, 0, Math.cos(k * 1.7) * 0.2); }
      for (const [x, z, ry, l] of [[0, RZ, Math.PI, 2 * RX], [RX, 0, -Math.PI / 2, 2 * RZ], [-RX, 0, Math.PI / 2, 2 * RZ]]) { if (Math.abs(z) > 0.1 && z < 0) continue; const nn = K.plane(l - 0.6, 0.05, x + Math.sin(ry) * 0.02, CH - 0.5, z + Math.cos(ry) * 0.02, ry, B(z > 0 ? 0x7c4dff : 0xd45aa0)); void nn; }
      K.plane(3, 0.75, 6.3, 2.9, D2 - 0.17, Math.PI, D.neonMat('Dance', '#40c4ff'));
      break;
    }
  }
  D.bake(dg);
  // people working there (more with staff), a guard by the door with security
  const n = 1 + (b.u & 2 ? 2 : 0) + (s.type === 'club' || s.type === 'hq' ? 4 : 0), spotsS = STAFF[s.type] || [];
  for (let i = 0; i < n; i++) {
    const q = spotsS[i];
    if (q) t.person(randomLook(), q[0] * W2, q[1] * D2, q[2], s.type === 'club' || s.type === 'hq' ? 'chat' : 'stand');
    else t.person(randomLook(), -W2 + 2 + ((i * 2.3) % (w - 5)), -D2 + 4 + ((i * 1.7) % (d - 6)), Math.random() * 6.28, s.type === 'club' || s.type === 'hq' ? 'chat' : 'stand');
  }
  if (b.u & 4 && s.type !== 'hq') t.person([0x8d5524, 0x111111, 0x111111, 0x111111, 8 | 64], W2 - 1.5, -D2 + 1.5, 0, 'stand');
  if (s.type === 'hq') t.person([0x8d5524, 0x111111, 0x111111, 0x111111, 8 | 64], 2.4, -D2 + 1.3, 0, 'stand'); // (the doorman)
  return out;
}
// The crew hangout (Phase 5, 2026-12-20: hangout upgrades as something for a rich crew to buy). 26 x 20 m, the door in the
// middle of the -z wall, the office corner at the back right (the shared code above). Always: the bar down the west wall,
// the dance floor and DJ booth at the back left. Each upgrade has its own corner, empty floor until it's bought:
// 1 trophy wall (east wall, middle), 2 VIP lounge (the middle right), 4 armoury (a cage in the front right corner),
// 8 garage floor (the front left: two show cars on lit pads; out.cars, freed by interiors.js when the room goes).
function hangout(s, t, R, out) {
  const { K, solid, W2, D2, CH } = R, F = K.F, RX = W2 - 0.15, RZ = D2 - 0.15, RH = CH - 0.115, U = s.hqU | 0, col = parseInt((s.T.color || '#e0b84a').slice(1), 16) || 0xe0b84a, rnd = seed(77), GOLD = 0xe0b04a;
  const hung = (x, z, L) => K.fit(x, z, 0, (F2) => FT.linearPendant(F2, 0, 2.9, 0, RH, L, 0x2a2420));
  for (let i = 0; i < 6; i++) F.box(-RX + 2.2 + i * 4.3, RH - 0.13, 0, 0.2, 0.26, 2 * RZ, 'wood', 0x2a1c14, { bevel: 0.01 }); // beams
  // ---- always: the bar, the dance floor and the DJ booth, light rigs ----
  K.fit(-W2 + 1.6, 5, Math.PI / 2, (F2) => { FT.barCounter(F2, 7, { h: 1.07, wood: 0x3a2216, top: 0x1b1412, taps: 6 }); F2.lit(0, 0.95, 0.425, 6.9, 0.03, 'white', col); for (let i = 0; i < 4; i++) F2.lamp(-2.6 + i * 1.75, 0.8, 0.8, col, 0.5, 1.5); }); solid(-W2 + 1.6, 5, 0.4, 3.5, 1.05);
  K.fit(-RX, 5, Math.PI / 2, (F2) => FT.backBar(F2, 6, rnd, { wood: 0x3a2216 })); for (let k = 0; k < 5; k++) FT.barStool(F, -W2 + 2.45, 2.4 + k * 1.3, 0x7a1f24);
  for (let k = 0; k < 3; k++) K.fit(-W2 + 1.6, 3 + k * 2, 0, (F2) => F2.pendant(0, RH, 0, 2.5));
  const cols = [col, 0x40c4ff, 0xffffff, 0xb388ff];
  K.fit(-4.5, 4.6, 0, (F2) => FB.danceFloor(F2, 7, 0.75, cols));
  K.fit(-4.5, D2 - 1.5, Math.PI, (F2) => FB.djBooth(F2, col)); solid(-4.5, D2 - 1.5, 1.2, 0.5, 1.1);
  K.plane(4.2, 1.6, -4.5, 2.1, D2 - 0.18, Math.PI, D.screenMat('bars')); K.pool(3, -4.5, 1.7, D2 - 0.16, 0xb388ff, 0.16, Math.PI);
  for (const sx of [-7.2, -1.8]) { K.fit(sx, D2 - 1.2, Math.PI, (F2) => FB.speaker(F2)); solid(sx, D2 - 1.2, 0.45, 0.4, 2); }
  K.fit(-4.5, 4.6, 0, (F2) => { FB.truss(F2, 6, RH - 0.55, 0, RH); for (let k = 0; k < 5; k++) FB.movingHead(F2, -2.4 + k * 1.2, RH - 0.67, 0, cols[k % 4], Math.sin(k * 2.3) * 0.3); FB.mirrorBall(F2, 0, RH - 1.2, 0, 0.3, RH - 0.55); });
  for (let k = 0; k < 5; k++) { const c = cols[k % 4], bm = K.add(D.G.cone, D.beamMat(c, 0.1), -6.9 + k * 1.2, (CH - 0.85) / 2, 4.6 + Math.sin(k * 1.7) * 0.8); bm.scale.set(1.1, CH - 0.85, 1.1); }
  for (const [x, z] of [[4, -5], [4, 4.6], [0.5, -5], [9, 5.5]]) hung(x, z, 2.4);
  // the middle of the floor: a pool table under its lamp, a round table with chairs, art and plants
  K.fit(1.6, -4.8, 0.0, (F2) => FT.poolTable(F2, 0, 0, Math.PI / 2)); solid(1.6, -4.8, 1.35, 0.75, 0.9);
  D.framed(K, 1.5, 1.0, 1.6, 1.9, -RZ, 0, 5, 0x1b1b1b); D.framed(K, 1.0, 1.0, 4.2, 1.9, -RZ, 0, 9, 0x1b1b1b); K.tallPlant(-0.6, -RZ + 0.5); K.tallPlant(0.2, RZ - 0.5); K.fit(2.6, RZ, Math.PI, (F2) => FT.jukebox(F2, 0, 0.32, 0)); solid(2.6, RZ - 0.35, 0.5, 0.35, 1.5);
  // the crew's tag in neon over the bar
  K.plane(3.2, 0.8, -W2 + 0.17, 2.75, 5, Math.PI / 2, D.neonMat(s.tag ? `[${s.tag}]` : 'Crew', s.T.color || '#e0b84a'));
  // ---- 1: the trophy wall (east wall, middle): shelves of gold cups and plaques, the crew banner lit in its colour ----
  if (U & 1) {
    K.fit(RX, 1.5, -Math.PI / 2, (F2) => {
      F2.box(0, 1.75, 0.03, 6.6, 3.1, 0.06, 'wood', 0x3a2216, { bevel: 0.01 }); for (const q of [-1, 0, 1]) F2.box(q * 2.1, 1.75, 0.065, 2.0, 2.8, 0.02, 'wood', 0x4a2c1c, { bevel: 0.008 }); for (const q of [-1, 1]) F2.box(q * 3.3, 1.65, 0.22, 0.12, 3.3, 0.44, 'wood', 0x2a1810, { bevel: 0.012 }); F2.box(0, 3.34, 0.24, 6.84, 0.12, 0.5, 'wood', 0x2a1810, { bevel: 0.02 }).box(0, 0.3, 0.24, 6.48, 0.6, 0.44, 'wood', 0x3a2216, { bevel: 0.01 });
      for (let i = 0; i < 4; i++) F2.box(-2.4 + i * 1.6, 0.3, 0.465, 1.5, 0.46, 0.016, 'wood', 0x4a2c1c, { bevel: 0.006 }).ball(-2.4 + i * 1.6, 0.42, 0.49, 0.02, 'steel', GOLD, { seg: 10, seg2: 8 });
      for (const y of [0.9, 1.7, 2.5]) { F2.box(0, y, 0.24, 6.47, 0.045, 0.36, 'wood', 0x5a3824, { bevel: 0.008 }).lit(0, y - 0.0, 0.4215, 6.4, 0.016, 'white', 0xffe0a8); for (let i = 0; i < 4; i++) F2.lamp(-2.4 + i * 1.6, y + 0.5, 0.4, 0xffdfa8, 0.4, 1); }
      for (let k = 0; k < 18; k++) { const y = [0.9, 1.7, 2.5][k % 3] + 0.0225, x = -2.85 + Math.floor(k / 3) * 1.1 + (k % 3) * 0.12, cup = k % 4; if (cup === 3) F2.box(x, y + 0.17, 0.2, 0.26, 0.34, 0.03, 'wood', 0x2a1810, { rx: -0.12, bevel: 0.008 }).box(x, y + 0.18, 0.217, 0.18, 0.22, 0.01, 'steel', GOLD, { rx: -0.12, bevel: 0.003 }); else FB.trophy(F2, x, y, 0.24, cup, 0.85 + cup * 0.12); }
    });
    K.plane(2.4, 0.42, RX - 0.3, 3.62, 1.5, -Math.PI / 2, D.signMat('hqban' + (s.tag || ''), [`${s.tag ? `[${s.tag}]` : 'CREW'} HALL OF FAME`], '#111111', s.T.color || '#e0b84a', 256, 45, true)); K.fit(RX, 1.5, -Math.PI / 2, (F2) => F2.box(0, 3.61, 0.26, 2.5, 0.42, 0.06, 'powder', 0x111111));
    solid(W2 - 0.3, 1.5, 0.3, 3.3, 2.9);
  } else { K.plane(2.4, 0.5, W2 - 0.18, 2.2, 1.5, -Math.PI / 2, D.signMat('hqsoon1', ['TROPHY WALL'], '#1a1a1a', '#555555', 256, 54, false)); }
  // ---- 2: the VIP lounge (the middle right): two leather sofas, a gold table, champagne, a velvet rope ----
  if (U & 2) {
    const cx = 5.2, cz = 1.4;
    K.flat(5.2, 3.6, cx, 0.022, cz, D.rugMat(2, 0x5a1a22));
    for (const sz of [-1, 1]) { K.fit(cx, cz + sz * 1.45, sz > 0 ? Math.PI : 0, (F2) => FT.sofa(F2, 3.4, 0x5e1a20, false, GOLD)); solid(cx, cz + sz * 1.5, 1.8, 0.5, 0.9); }
    K.fit(cx, cz, 0, (F2) => { F2.lathe([[0.001, 0], [0.34, 0], [0.34, 0.03], [0.08, 0.07], [0.06, 0.34], [0.16, 0.4], [0.001, 0.41]], 0, 0.02, 0, 'steel', GOLD, 28).cyl(0, 0.44, 0, 0.58, 0.04, 'marbleDark', null, { seg: 40, natural: true }).geo(new THREE.TorusGeometry(0.58, 0.018, 8, 44), 0, 0.44, 0, 'steel', GOLD, { rx: Math.PI / 2 });
      F2.lathe([[0.001, 0.01], [0.08, 0], [0.12, 0.24], [0.13, 0.25], [0.11, 0.24], [0.08, 0.1]], 0.2, 0.461, 0, 'steel', 0xe4e7ea, 24); for (let k = 0; k < 2; k++) F2.lathe([[0.001, 0], [0.04, 0], [0.042, 0.18], [0.015, 0.25], [0.014, 0.32], [0.001, 0.325]], 0.17 + k * 0.07, 0.53, (k - 0.5) * 0.06, 'marble', 0x1f4a26, 14, { rz: k ? -0.25 : 0.2 }); for (let k = 0; k < 4; k++) F2.lathe([[0.001, 0], [0.03, 0], [0.005, 0.01], [0.005, 0.09], [0.025, 0.12], [0.022, 0.2], [0.001, 0.19]], -0.34 + (k % 2) * 0.12, 0.461, -0.1 + Math.floor(k / 2) * 0.2, 'marble', 0xe8d8a8, 12); F2.lamp(0, 0.9, 0, 0xffc890, 0.5, 2); }); solid(cx, cz, 0.55, 0.55, 0.5);
    K.fit(cx - 2.9, cz, Math.PI / 2, (F2) => FB.ropeLine(F2, -2.1, 2.1, 0, 0x8e1b2b, 3)); K.fit(cx, cz, 0, (F2) => FT.chandelier(F2, 0, 2.75, 0, RH, 0.5));
    K.add(D.G.cone, D.beamMat(0xffe3b0, 0.06), cx, (CH - 0.3) / 2, cz).scale.set(3.2, CH - 0.3, 3.2);
  }
  // ---- 4: the armoury (a cage in the front right corner): rifles and pistols on racks, ammo crates, armour on stands ----
  if (U & 4) {
    const x0 = W2 - 3.4, z0 = -D2 + 0.6, z1 = -D2 + 6.2, bar = 0x2b2f33, H = CH - 0.4, zm = (z0 + z1) / 2, xm = (x0 + RX) / 2;
    F.nb = true; for (let z = z0; z <= z1 + 0.01; z += 0.2) if (z > z0 + 1.2) F.box(x0, H / 2, z, 0.022, H, 0.022, 'powder', bar); for (let x = x0 + 0.2; x <= RX - 0.05; x += 0.2) F.box(x, H / 2, z1, 0.022, H, 0.022, 'powder', bar); F.nb = false;
    for (const y of [0.1, 1.2, 2.4, H]) { F.box(x0, y, (z0 + 1.2 + z1) / 2, 0.05, 0.06, z1 - z0 - 1.2, 'powder', bar).box(xm, y, z1, RX - x0, 0.058, 0.048, 'powder', bar); } for (const [x, z] of [[x0, z0 + 1.2], [x0, z1], [x0, -RZ + 0.04]]) F.box(x, H / 2 + 0.03, z, 0.08, H + 0.06, 0.08, 'powder', 0xc9a01e); F.box(x0, H, -RZ + 0.9, 0.05, 0.07, 1.7, 'powder', bar);
    solid(x0, zm + 0.6, 0.1, (z1 - z0) / 2 - 0.6, CH); solid((x0 + W2) / 2, z1, (W2 - x0) / 2, 0.1, CH); // (a gap at the cage's front end to walk in)
    K.fit(RX, zm, -Math.PI / 2, (F2) => { F2.box(0, 1.5, 0.012, 5.0, 2.4, 0.024, 'powder', 0x1b1d20); F2.at(0, 0.02, 0, () => FT.gunWall(F2, 4.8, { y0: 0.75, H: 2.0, rows: 4 })); for (let i = 0; i < 3; i++) F2.lamp(-1.6 + i * 1.6, 2.6, 0.8, 0xf2f6ff, 0.7, 1.9); });
    for (let k = 0; k < 3; k++) K.fit(x0 + 1.3, z0 + 0.8 + k * 1.4, Math.PI / 2 + (k - 1) * 0.06, (F2) => { FB.ammoCrate(F2, 0, 0, 0); if (k === 1) FB.ammoCrate(F2, 0.02, 0, 0.05, 0.4); }); solid(x0 + 1.3, z0 + 2.2, 0.46, 1.9, 0.5);
    for (const zz of [z1 - 0.9, z1 - 1.8]) K.fit(x0 + 0.6, zz, Math.PI / 2, (F2) => FB.vestStand(F2, 0, 0));
    K.plane(2.2, 0.5, x0 - 0.045, CH - 0.8, zm + 0.3, -Math.PI / 2, D.signMat('hqarm', ['ARMOURY'], '#111111', '#ff5a4a', 256, 58, true)); F.box(x0, CH - 0.8, zm + 0.3, 0.08, 0.56, 2.26, 'powder', 0x111111);
    K.strip(4, x0 + 1.6, CH - 0.12, zm, true, 0xf2f6ff);
  }
  // ---- 8: the garage floor (the front left): an epoxy bay, two show cars in the crew's colour on lit pads, a tool chest ----
  if (U & 8) {
    const cx = -7.6, cz = -D2 + 4.2; out.cars = [];
    F.sheet([cx - 5, 0.02, cz + 3.6], [10, 0, 0], [0, 0, -7.2], 'concrete', 0xc4c8cc, 0.36); for (const x of [cx - 4.96, cx + 4.96]) F.box(x, 0.016, cz, 0.08, 0.02, 7.2, 'powder', 0xf2c21b, { bevel: 0 }); F.box(cx, 0.017, cz + 3.56, 9.84, 0.02, 0.08, 'powder', 0xf2c21b, { bevel: 0 });
    [[cx - 2.4, VT.SUPERCAR, 0.25], [cx + 2.4, VT.MUSCLE70, -0.25]].forEach(([x, ti, ry]) => {
      F.cyl(x, 0.05, cz, 2.5, 0.06, 'powder', 0x1d1f23, { seg: 56 }).geo(new THREE.TorusGeometry(2.5, 0.022, 8, 64), x, 0.078, cz, 'steel', 0xc9cfd4, { rx: Math.PI / 2 }); for (let i = 0; i < 64; i++) { const a = i / 64 * 6.2832; F.at(x + Math.sin(a) * 2.42, cz + Math.cos(a) * 2.42, a, () => F.flat(F.gl, 0, 0.0855, 0, 0.21, 0.04, 'white', col)); } F.lamp(x - 1.5, 0.3, cz + 2.2, col, 0.6, 2.2).lamp(x + 1.5, 0.3, cz + 2.2, col, 0.6, 2.2);
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, px = x + Math.sin(a) * 1.7, pz = cz + Math.cos(a) * 1.7; F.cyl(px, RH - 0.06, pz, 0.11, 0.12, 'powder', 0x1b1b1c, { seg: 18 }).disc(px, RH - 0.123, pz, 0.085, 0xfff6e4, 16).lamp(px, RH - 0.8, pz, 0xfff2dc, 0.8, 2.6); }
      solid(x, cz, 1.2, 2.5, 1.4);
      try { const car = buildCarMesh(ti, col); if (car) { car.userData.look = 'ok'; car.position.set(x, 0.082, cz); car.rotation.y = ry; t.g.add(car); out.cars.push(car); } } catch (e) { console.warn('hangout car', e); }
    });
    K.fit(-RX, cz + 2.75, Math.PI / 2, (F2) => FT.toolChest(F2, 1.3, 0xb71c1c)); solid(-W2 + 0.4, cz + 2.4, 0.7, 0.3, 1); K.tyres(-W2 + 0.55, cz - 3.0, 4);
    K.fit(-RX, cz - 0.1, Math.PI / 2, (F2) => { for (let i = 0; i < 8; i++) F2.box(0, 0.2 + i * 0.375, 0.05, 4.3, 0.37, 0.05, 'powder', 0xb4bac0, { bevel: 0.012 }); for (const q of [-1, 1]) F2.box(q * 2.2, 1.55, 0.06, 0.1, 3.1, 0.12, 'steel', 0x5a5f65); F2.box(0, 3.12, 0.06, 4.5, 0.12, 0.12, 'steel', 0x5a5f65); for (const q of [-0.9, 0.9]) F2.box(q, 0.42, 0.085, 0.2, 0.04, 0.04, 'steel', 0x2a2d31); }); // a sectional door on the west wall
    K.plane(3.0, 0.75, cx, CH - 0.9, -D2 + 0.18, 0, D.neonMat('Garage', s.T.color || '#e0b84a'));
  } else { K.plane(2.6, 0.5, -7.6, 2.4, -D2 + 0.18, 0, D.signMat('hqsoon8', ['GARAGE FLOOR'], '#1a1a1a', '#555555', 256, 50, false)); }
}
// see-through glass for counters and partitions (shared)
let GLASS_M = null;
const glassM = () => (GLASS_M ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.3, depthWrite: false }), { userData: { keep: true } }));
// E inside: at the laptop, the management menu. true = handled.
export function useRoom(me, R) {
  const s = R && R.store && R.store.biz && spotById(R.store.biz);
  if (!s || !s.laptop || Math.hypot(s.laptop.x - me.x, s.laptop.z - me.z) > 1.8) return false;
  ctx.openShop(s.name, manageItems(s.id), () => manageItems(s.id));
  return true;
}
// the laptop's menu (openShop rows: act / tag rows don't take cash themselves)
function manageItems(id) {
  const s = spotById(id), st = status(id);
  if (!st) return [];
  const done = (e) => { if (e) ctx.prompt(e); };
  const out = [
    { label: `Stock ${st.stock} / ${st.cap} · worth ${fmt(st.value)}`, sub: `Supplies ${st.supplies}% · makes about ${fmt(st.hourly)} an hour${st.front ? ` · front income ${fmt(st.front)} an hour` : ''}`, tag: '', ok: () => false },
    { label: 'Order supplies', sub: st.order ? `On the way: here in ${st.order} s` : `Dropped off here in about a minute (bank first, then cash)`, tag: st.order ? 'Ordered' : st.supplies >= 99 ? 'Full' : fmt(st.supplyCost), ok: () => st.supplies < 99 && !st.order, act: () => done(buySupplies(id)) },
    { label: 'Steal supplies', sub: 'A supply truck goes on your GPS. Bring it back here', tag: 'Free', ok: () => st.supplies < 90 && !st.order && !jobOn(), act: () => { const e = startSupply(id); if (e) done(e); else { ctx.closeShop(); ctx.leaveRoom(); } } },
    { label: `Sell ${s.T.product}`, sub: 'Drive the van out front to a buyer. Paid into your bank', tag: fmt(st.value), ok: () => st.stock >= 3 && !jobOn(), act: () => { const e = startSell(id); if (e) done(e); else { ctx.closeShop(); ctx.leaveRoom(); } } },
  ];
  if (st.front) out.push({ label: 'Empty the safe', sub: `Front income waiting (holds up to ${fmt(st.safeCap)}). Goes into your bank`, tag: fmt(st.safe), ok: () => st.safe >= 1, act: () => done(collect(id)) });
  if (!STORY) out.push({ label: 'Make beats', sub: 'Cornfield Loops on the big screen: make a beat, post it to Spudify', tag: '', ok: () => true, act: () => { ctx.closeShop(); import('./web/browser.js').then((w) => w.openWeb('cornloops', null, 'laptop')); } });
  for (const U of UPGRADES) out.push({ label: `${U.name} upgrade`, sub: U.sub, tag: st.u & U.bit ? 'Owned' : fmt(s.T.price * U.cost), ok: () => !(st.u & U.bit), act: () => done(upgrade(id, U.bit)) });
  return out;
}

// ---------- the phone: Rook (Contacts) ----------
// push(fn) opens a phone screen, render() redraws the one showing; fn() => { title, color, rows: [{ label, sub, right, act, dim }] }; note(text) flashes a line
export function phoneMenu(push, note, render = () => {}) {
  const said = (e, ok) => { note(e || ok); render(); };
  const one = (id) => () => {
    const s = spotById(id), st = status(id);
    if (!st) return { title: s.name, color: '#37474f', rows: [{ label: 'Not yours any more' }] };
    return { title: s.name, color: s.T.color, rows: [
      { label: `Stock ${st.stock} / ${st.cap}`, sub: `Worth ${fmt(st.value)}`, wrap: true },
      { label: `Supplies ${st.supplies}%`, sub: `About ${fmt(st.hourly)} an hour`, wrap: true },
      { label: 'Order supplies', sub: st.order ? `Here in ${st.order} s` : 'Dropped off in about a minute', right: st.order ? '' : st.supplies >= 99 ? 'Full' : fmt(st.supplyCost), dim: st.supplies >= 99 || !!st.order, act: () => said(buySupplies(id), 'Supplies ordered') },
      { label: 'Steal supplies', sub: 'A supply run: the truck goes on your GPS', dim: st.supplies >= 90 || jobOn(), act: () => said(startSupply(id), 'Supply truck marked on your GPS') },
      { label: `Sell ${s.T.product}`, sub: 'A van at the door: it goes on your GPS', right: fmt(st.value), dim: st.stock < 3 || jobOn(), act: () => said(startSell(id), 'Van marked on your GPS') },
      ...(st.front ? [{ label: 'Empty the safe', right: fmt(st.safe), dim: st.safe < 1, act: () => said(collect(id), 'Into your bank') }] : []),
      { label: 'GPS to it', act: () => { gps(id); said(null, 'Waypoint set'); } },
    ] };
  };
  push(() => {
    const L = ownedList();
    if (!L.length) return { title: ASSOC, color: '#37474f', rows: [{ label: "You don't own a business yet.", sub: 'Buy one in the Business app or at a For Sale sign', wrap: true }] };
    return { title: ASSOC, color: '#37474f', rows: L.map((s) => { const st = status(s.id); return { label: s.name, sub: `Stock ${st.stock}/${st.cap} · supplies ${st.supplies}%`, right: fmt(st.value), act: () => push(one(s.id)) }; }) };
  });
}

// ---------- map ----------
export function bizBlips(all, x, z) {
  const out = [];
  for (const s of spots) {
    if (owned.has(s.id)) out.push({ x: s.x, z: s.z, type: 'biz', name: s.name });
    else if (all || Math.hypot(s.x - x, s.z - z) < 150) out.push({ x: s.x, z: s.z, type: 'bizsale', name: `For sale: ${s.name} (${fmt(s.T.price)})` });
  }
  return out;
}
