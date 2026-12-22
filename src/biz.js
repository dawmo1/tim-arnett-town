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
import { buildCarMesh, needType } from './carmodel.js';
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
  pawn: { floor: ['walnut', 0xd8c8b8, 2.4, 0.55], wall: [0x7a3a30, 'plaster', 2], low: [0x5a3a26, 'wood', 1.2, 1.0], ceil: [0xc8c2b6, 'drop', 1.2] },
  tow: { floor: ['concrete', 0xb8b4ac, 4, 0.7], wall: [0xb4bcc4, 'slat', 1.6], ceil: [0x80848a, 'concrete', 4] },
  docs: { floor: ['carpet', 0x6a7488, 1.2, 1], wall: [0xdcd6c8, 'plaster', 2], ceil: [0xdcdad4, 'drop', 1.2] },
  still: { floor: ['walnut', 0xc8b4a0, 2.4, 0.7], wall: [0x9a7a5a, 'oak', 2.4], ceil: [0x5a4634, 'wood', 2] },
  weed: { floor: ['epoxy', 0xf0f2f0, 2.5, 0.4], wall: [0xffffff, 'mylar', 1.5], ceil: [0xe8ece8, 'ceil', 2] },
  chop: { floor: ['concrete', 0x9c9a96, 4, 0.6], wall: [0xc4c6c8, 'plaster', 2], low: [0xffffff, 'diamond', 0.5, 1.1], ceil: [0x74787e, 'concrete', 4] },
  cash: { floor: ['epoxy', 0xb6c4b8, 2.5, 0.45], wall: [0xa8aaa6, 'concrete', 3], ceil: [0x6c706e, 'concrete', 4] },
  club: { floor: ['rubber', 0x6a6070, 1.5, 0.5], wall: [0x2a2234, 'plaster', 2], ceil: [0x141018, 'ceil', 2] },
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
function fitRoom(s, t) {
  const b = owned.get(s.id) || { u: s.u || 0 }, { w, d } = t, W2 = w / 2, D2 = d / 2, eq = b.u & 1, CH = t.CH || 4.2;
  const dg = new THREE.Group(); t.g.add(dg);
  const K = D.kit(dg), solid = (x, z, hx, hz, h) => t.cb(x, z, 0, 1, hz, hx, h + 0.3);
  const box = (sx, sy, sz, x, y, z, m, sol = false) => { const o = K.box(sx, sy, sz, x, y, z, m); if (sol) solid(x, z, sx / 2, sz / 2, y + sy / 2); return o; };
  const sk = SKIN[s.type] || SKIN.storage;
  // the skin: floor, walls (a lower band on some), ceiling, over the plain shell (just inside it)
  { const [fk, fc, ft, fr] = sk.floor; const f = K.add(D.uvPlane(w - 0.3, d - 0.3, ft), S(fc, fr, 0, fk), 0, 0.01, 0); f.rotation.x = -Math.PI / 2; }
  { const [cc, ck, ct] = sk.ceil; const c = K.add(D.uvPlane(w - 0.3, d - 0.3, ct), B(cc, ck), 0, CH - 0.115, 0); c.rotation.x = Math.PI / 2; }
  const walls = [[0, D2 - 0.16, Math.PI, w - 0.3], [0, -D2 + 0.16, 0, w - 0.3], [W2 - 0.16, 0, -Math.PI / 2, d - 0.3], [-W2 + 0.16, 0, Math.PI / 2, d - 0.3]];
  const [wc, wk, wt] = sk.wall;
  for (const [x, z, ry, l] of walls) {
    const p = K.add(D.uvPlane(l, CH - 0.1, wt), S(wc, 0.9, 0, wk), x, (CH - 0.1) / 2, z); p.rotation.y = ry;
    if (sk.low) { const [lc, lk, lt, lh] = sk.low, q = K.add(D.uvPlane(l, lh, lt), S(lc, 0.5, 0, lk), x + Math.sin(ry) * 0.01, lh / 2, z + Math.cos(ry) * 0.01); q.rotation.y = ry; }
    const sk2 = K.box(ry % Math.PI ? 0.03 : l, 0.1, ry % Math.PI ? l : 0.03, x + Math.sin(ry) * 0.02, 0.05, z + Math.cos(ry) * 0.02, S(0x2a2a2a, 0.6)); void sk2; // skirting
  }
  // the office corner: a desk with the laptop (its screen glows), a chair, a filing cabinet, a lamp and a CCTV screen
  const lx = W2 - 2.2, lz = D2 - 1.4, dark = S(0x3b2a20, 0.5, 0, 'wood');
  K.tbox(1.8, 0.05, 0.85, lx, 0.735, lz, dark, 1); box(0.45, 0.7, 0.78, lx + 0.62, 0.36, lz, D.cabMat(0x3b2a20)); box(0.05, 0.7, 0.78, lx - 0.86, 0.36, lz, dark); box(1.3, 0.45, 0.03, lx - 0.15, 0.5, lz + 0.38, dark);
  solid(lx, lz, 0.9, 0.425, 0.76);
  box(0.36, 0.02, 0.25, lx, 0.77, lz - 0.08, S(0x2b2f33, 0.3, 0.6)); const lid = K.box(0.36, 0.24, 0.015, lx, 0.89, lz + 0.05, S(0x2b2f33, 0.3, 0.6)); lid.rotation.x = -0.25;
  const scr = K.plane(0.33, 0.21, lx, 0.89, lz + 0.038, Math.PI, D.screenMat('chart')); scr.rotation.x = 0.25; scr.rotation.order = 'YXZ';
  K.cyl(0.07, 0.02, lx - 0.65, 0.77, lz + 0.15, S(0x1a1a1a, 0.4)); K.cyl(0.012, 0.36, lx - 0.65, 0.95, lz + 0.15, S(0x1a1a1a, 0.4)); { const sh = K.add(D.G.cone, B(0xfff0c8), lx - 0.65, 1.15, lz + 0.1); sh.scale.set(0.22, 0.14, 0.22); K.pool(0.5, lx - 0.65, 0.765, lz, 0xffe2a8, 0.25, 'up'); }
  box(0.3, 0.04, 0.22, lx + 0.45, 0.78, lz - 0.05, S(0xf4f1ea, 0.9)); K.cyl(0.04, 0.09, lx + 0.25, 0.8, lz + 0.18, S(0xe8e2d6, 0.4));
  K.cyl(0.24, 0.07, lx, 0.48, lz - 0.75, S(0x1d1d1d, 0.6)); box(0.46, 0.5, 0.06, lx, 0.8, lz - 0.98, S(0x1d1d1d, 0.6)); K.cyl(0.025, 0.42, lx, 0.24, lz - 0.75, S(0x9aa0a6, 0.3, 0.8)); box(0.6, 0.03, 0.06, lx, 0.04, lz - 0.75, S(0x1d1d1d, 0.5)); box(0.06, 0.03, 0.6, lx, 0.04, lz - 0.75, S(0x1d1d1d, 0.5)); // the office chair
  K.tbox(0.6, 1.3, 0.6, W2 - 0.5, 0.65, D2 - 2.8, D.cabMat(0x6f7a84), 0.45); solid(W2 - 0.5, D2 - 2.8, 0.3, 0.3, 1.3);
  K.plane(0.6, 0.38, W2 - 0.17, 2.1, D2 - 2.8, -Math.PI / 2, D.screenMat('cctv')); box(0.04, 0.42, 0.66, W2 - 0.19, 2.1, D2 - 2.8, S(0x111111, 0.4));
  D.framed(K, 0.5, 0.36, lx, 1.65, D2 - 0.18, Math.PI, 4, 0x3b2a20);
  s.laptop = { x: t.wx(lx, lz - 1.1), z: t.wz(lx, lz - 1.1) };
  t.sign(t.g, s.name.toUpperCase(), Math.min(w - 4, 8), 0.9, 0, 3.3, D2 - 0.2, Math.PI, s.T.color, '#ffffff');
  K.pool(Math.min(w - 4, 8) * 0.6, 0, 3.3, D2 - 0.17, parseInt(s.T.color.slice(1), 16), 0.12, Math.PI); // the sign's glow on the wall
  // the lights: rows of strip lights (most), or the type's own
  const strips = (c = 0xeef4ff, nx = 3, nz = 2) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) K.strip(2.4, -W2 + ((i + 0.5) * w) / nx, CH - 0.12, -D2 + ((j + 0.5) * d) / nz, false, c); };
  const rows = eq ? [-3, 0, 3] : [-2, 1.5];
  const goods = (cols, minH = 0.15, maxH = 0.35) => (o, y, len, dd) => { let x = -len / 2 + 0.06; let k = 0; while (x < len / 2 - 0.12) { const bw = 0.12 + ((k * 37) % 10) / 40, bh = minH + ((k * 53) % 10) / 10 * (maxH - minH); if (x + bw > len / 2 - 0.04) break; K.box(bw - 0.02, bh, dd * 0.7, x + bw / 2, y + bh / 2, 0, S(cols[k % cols.length], 0.6), o); x += bw; k++; } };
  const poster = (key, lines, bg, fg, x, y, z, ry, pw = 1.2, ph = 0.8, font) => K.plane(pw, ph, x, y, z, ry, D.signMat(key, lines, bg, fg, 256, Math.round(256 * ph / pw), false, font));
  const wetSign = (x, z, ry) => { const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = ry; dg.add(o); for (const sz of [-1, 1]) { const p = K.box(0.32, 0.62, 0.02, 0, 0.3, sz * 0.1, B(0xf2c21b), o); p.rotation.x = sz * 0.3; } K.plane(0.24, 0.2, 0, 0.36, -0.2, Math.PI, D.signMat('wetfloor', ['CAUTION', 'WET FLOOR'], '#f2c21b', '#111', 128, 106, false), o).rotation.x = -0.3; };
  // a car shape (lift, tarp): body, cabin, wheels
  const carShape = (x, y, z, ry, bodyM, cabM, wheels = true) => { const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = ry; dg.add(o); K.box(1.85, 0.62, 4.3, 0, 0.62, 0, bodyM, o); const c = K.box(1.6, 0.52, 2.1, 0, 1.18, -0.25, cabM, o); void c; if (wheels) for (const sx of [-0.86, 0.86]) for (const sz of [-1.35, 1.4]) { const wh = K.add(D.G.tyre, S(0x141414, 0.9), sx, 0.36, sz, o); wh.rotation.z = Math.PI / 2; wh.scale.setScalar(1.05); K.cyl(0.2, 0.22, sx, 0.36, sz, S(0xb8bcc0, 0.3, 0.8), o).rotation.z = Math.PI / 2; } return o; };
  const out = {};
  switch (s.type) {
    case 'wash': { // the back room: soap and wax drums, pressure washers, hose reels, towels, a mop bucket
      strips();
      for (const z of rows) { for (let i = 0; i < 4; i++) K.drum(-W2 + 1 + i * 0.8, z, [0x1565c0, 0x1565c0, 0xf2c21b, 0xc62828][i]); solid(-W2 + 2.2, z, 1.6, 0.35, 0.9);
        const pw = new THREE.Group(); pw.position.set(-1, 0, z); dg.add(pw); K.box(1.2, 0.7, 0.7, 0, 0.55, 0, S(0xffd23f, 0.4, 0.2), pw); K.box(0.9, 0.25, 0.5, 0, 1.0, 0, S(0x2b2b2b, 0.5), pw); for (const sx of [-0.5, 0.5]) K.cyl(0.18, 0.08, sx, 0.18, 0.38, S(0x161616, 0.9), pw).rotation.x = Math.PI / 2; K.add(D.G.tyre, S(0x1a1a1a, 0.7), 0.25, 1.18, 0, pw).scale.set(0.7, 0.7, 0.7); K.box(0.04, 0.7, 0.04, -0.55, 1.2, -0.3, S(0x9aa0a6, 0.3, 0.8), pw); K.box(0.04, 0.7, 0.04, -0.55, 1.2, 0.3, S(0x9aa0a6, 0.3, 0.8), pw);
        solid(-1, z, 0.7, 0.45, 1.2); }
      for (let i = 0; i < 3; i++) { const r = K.add(D.G.tyre, S(0x2a5fa8, 0.5, 0.2), -W2 + 0.3, 1.6, -D2 + 2 + i * 1.6); r.rotation.z = Math.PI / 2; r.scale.set(1.3, 1.3, 1.3); K.cyl(0.12, 0.2, -W2 + 0.3, 1.6, -D2 + 2 + i * 1.6, S(0x9aa0a6, 0.3, 0.8)).rotation.z = Math.PI / 2; } // hose reels on the wall
      K.shelving(3.2, 0.5, 2.0, -W2 + 2.4, D2 - 0.45, Math.PI, [0.12, 0.8, 1.5], goods([0xffffff, 0x4fc3f7, 0x1e88e5, 0xffffff, 0xff7043, 0x81c784], 0.12, 0.3)); solid(-W2 + 2.4, D2 - 0.45, 1.6, 0.25, 2);
      K.cyl(0.22, 0.4, 1.4, 0.2, -D2 + 1.2, S(0xf2c21b, 0.4)); K.cyl(0.02, 1.1, 1.5, 0.75, -D2 + 1.25, S(0x8d6e63, 0.6)); wetSign(-1.6, -D2 + 2.2, 0.5);
      const pd = K.add(D.G.disc, S(0x445566, 0.05, 0.4), -0.2, 0.015, -0.6); pd.scale.set(2.2, 1, 1.4); // a puddle
      poster('squeaky', ['SQUEAKY CLEAN', 'TRIPLE FOAM · HOT WAX'], '#0d47a1', '#ffeb3b', 3.2, 2.2, -D2 + 0.17, 0, 2.2, 1.1, '900 40px Impact, Arial');
      break;
    }
    case 'laundry': { // front loaders (round glass doors), a folding table with folded piles, carts, a change machine
      strips(0xf4f8ff);
      for (const z of rows) for (let i = 0; i < 5; i++) {
        const xx = -W2 + 1 + i * 0.9; box(0.8, 1.0, 0.75, xx, 0.5, z, S(0xf2f4f6, 0.35, 0.1), true); box(0.8, 0.16, 0.05, xx, 0.92, z - 0.39, S(0x37474f, 0.4));
        K.cyl(0.25, 0.04, xx, 0.5, z - 0.38, S(0xc0c4c8, 0.2, 0.9)).rotation.x = Math.PI / 2; K.cyl(0.2, 0.02, xx, 0.5, z - 0.4, S(0x22303c, 0.08, 0.3)).rotation.x = Math.PI / 2;
        K.ball(0.025, xx + 0.28, 0.92, z - 0.42, B(i % 2 ? 0x76ff03 : 0xff5252));
      }
      K.tbox(2.4, 0.06, 1.0, 2, 0.9, 0, S(0xd8d4cc, 0.3, 0, 'marble'), 1); box(2.3, 0.86, 0.9, 2, 0.43, 0, S(0x8d6e63, 0.5, 0, 'wood'), true);
      for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) box(0.3, 0.05, 0.24, 1.2 + k * 0.32, 0.955 + j * 0.05, -0.2 + (k % 2) * 0.35, S([0xe57373, 0x64b5f6, 0xffffff, 0x81c784, 0xffd54f, 0x9575cd][(k + j) % 6], 0.9, 0, 'fabric'));
      for (const [cx, cz] of [[3.8, -2], [0.2, 2.6]]) { box(0.7, 0.5, 0.5, cx, 0.6, cz, S(0x9aa0a6, 0.3, 0.7)); box(0.66, 0.25, 0.46, cx, 0.8, cz, S(0x90caf9, 0.9, 0, 'fabric')); for (const sx of [-0.3, 0.3]) for (const sz of [-0.2, 0.2]) K.cyl(0.04, 0.3, cx + sx, 0.2, cz + sz, S(0x5b6066, 0.4, 0.6)); solid(cx, cz, 0.35, 0.25, 0.9); }
      box(0.6, 1.6, 0.45, W2 - 0.45, 0.8, -D2 + 2.2, S(0x2e7d32, 0.4, 0.3), true); K.plane(0.4, 0.5, W2 - 0.69, 1.2, -D2 + 2.2, -Math.PI / 2, D.signMat('change', ['CHANGE', '$1 $5 $10 $20'], '#1b5e20', '#ffffff', 128, 160));
      box(0.7, 1.8, 0.6, W2 - 0.45, 0.9, -D2 + 3.1, S(0x1565c0, 0.4, 0.2), true); K.plane(0.5, 0.9, W2 - 0.76, 1.2, -D2 + 3.1, -Math.PI / 2, D.signMat('soap', ['SOAP', 'BLEACH · SOFTENER'], '#e3f2fd', '#0d47a1', 128, 230));
      for (let k = 0; k < 4; k++) { box(0.45, 0.06, 0.45, -W2 + 1 + k * 0.55, 0.45, -D2 + 0.6, S(0xff7043, 0.5)); box(0.45, 0.4, 0.05, -W2 + 1 + k * 0.55, 0.7, -D2 + 0.4, S(0xff7043, 0.5)); for (const sx of [-0.18, 0.18]) box(0.03, 0.45, 0.03, -W2 + 1 + k * 0.55 + sx, 0.22, -D2 + 0.6, S(0x5b6066, 0.4, 0.6)); } solid(-W2 + 1.8, -D2 + 0.55, 1.1, 0.25, 0.9);
      poster('spin', ['SPIN CYCLE', 'OPEN 24 HOURS'], '#00897b', '#ffffff', -3.4, 2.6, D2 - 0.17, Math.PI, 2, 0.8);
      break;
    }
    case 'pawn': { // a glass counter of jewellery and watches, shelves of everything, guitars on the wall, the safe, neon
      strips(0xfff4e0);
      box(6, 0.9, 0.8, -1, 0.45, 1, S(0x3b2418, 0.5, 0, 'walnut'), true); box(6.02, 0.04, 0.82, -1, 0.92, 1, S(0x2a1a10, 0.4));
      K.box(5.9, 0.3, 0.72, -1, 1.09, 1, glassM()); solid(-1, 1, 3, 0.4, 1.24);
      for (let k = 0; k < 18; k++) { const gx = -3.7 + k * 0.31; if (k % 3 === 0) K.cyl(0.06, 0.02, gx, 0.95, 1 + ((k * 7) % 5) / 20 - 0.1, S(0xd4af37, 0.25, 0.9)); else K.box(0.12, 0.02, 0.08, gx, 0.95, 1 + ((k * 3) % 5) / 20 - 0.1, S(k % 2 ? 0xc0c4c8 : 0xd4af37, 0.2, 0.9)); }
      K.strip(5.6, -1, 1.23, 1, false, 0xfff1d0);
      for (let i = 0; i < 5; i++) { const sx = -W2 + 1 + i * 1.4; K.shelving(1.2, 0.5, 2.2, sx, D2 - 0.4, Math.PI, [0.1, 0.75, 1.4, 2.0], goods([[0xffd54f, 0x212121, 0xb0bec5, 0x8d6e63, 0xc62828, 0x37474f], [0x212121, 0x546e7a, 0xe0e0e0, 0x1565c0]][i % 2], 0.15, 0.45), 0x3b2418); solid(sx, D2 - 0.4, 0.6, 0.25, 2.2); }
      for (let i = 0; i < 4; i++) { const gx = -W2 + 0.22, gz = -D2 + 1.6 + i * 0.9, col = [0xc0392b, 0x1b1b1b, 0xd4a017, 0x6d4c41][i]; const bd = K.add(D.G.sphere, S(col, 0.25, 0.1), gx, 1.45, gz); bd.scale.set(0.08, 0.5, 0.36); K.box(0.04, 0.6, 0.06, gx, 1.95, gz, S(0x3b2418, 0.4)); K.box(0.05, 0.12, 0.08, gx, 2.3, gz, S(0x111111, 0.4)); } // guitars on the wall
      box(1, 1.4, 1, -W2 + 1, 0.7, -1.2, S(0x37474f, 0.35, 0.6), true); K.cyl(0.12, 0.04, -W2 + 1.5, 0.85, -1.2, S(0xc0c4c8, 0.2, 0.9)).rotation.z = Math.PI / 2; K.box(0.04, 0.3, 0.04, -W2 + 1.52, 0.6, -1.0, S(0xc0c4c8, 0.2, 0.9)); // the safe
      for (let i = 0; i < 3; i++) { box(0.9, 0.55, 0.08, W2 - 0.2, 1.4 + (i % 2) * 0.6, -D2 + 1.5 + i * 1.0, S(0x111111, 0.3)); K.plane(0.82, 0.47, W2 - 0.25, 1.4 + (i % 2) * 0.6, -D2 + 1.5 + i * 1.0, -Math.PI / 2, D.screenMat(['news', 'game', 'cctv'][i])); }
      K.plane(2.2, 0.55, -2, 2.6, D2 - 0.17, Math.PI, D.neonMat('We Buy Gold', '#ffd23f'));
      K.plane(1.6, 0.4, -W2 + 0.18, 2.8, 0.4, Math.PI / 2, D.neonMat('PAWN', '#ff4081', '900 80px Arial'));
      break;
    }
    case 'tow': { // impounded cars under tarps, tyre stacks, chains, a key board, drums, a tow dolly
      strips();
      for (const z of rows) for (let i = 0; i < 3; i++) K.tyres(-W2 + 1 + i * 0.9, z, 3 + (i % 2)); for (const z of rows) solid(-W2 + 1.9, z, 1.3, 0.45, 1);
      const tarp = S(0x2a5fa8, 0.9, 0, 'fabric'); carShape(0.4, 0, 0, Math.PI / 2, tarp, tarp); solid(0.4, 0, 2.15, 0.95, 1.5);
      if (eq) { const t2 = S(0x6b6b5a, 0.9, 0, 'fabric'); carShape(0.4, 0, 3.3, Math.PI / 2, t2, t2); solid(0.4, 3.3, 2.15, 0.95, 1.5); }
      for (let k = 0; k < 3; k++) K.drum(W2 - 0.5, -D2 + 1.2 + k * 0.62, [0x37474f, 0xc62828, 0x37474f][k]); solid(W2 - 0.5, -D2 + 1.8, 0.3, 0.95, 0.9);
      for (let k = 0; k < 5; k++) { K.box(0.025, 0.9 + (k % 2) * 0.2, 0.025, -W2 + 0.2, 1.8 - (k % 2) * 0.1, -2.2 + k * 0.18, S(0x9aa0a6, 0.3, 0.9)); K.box(0.06, 0.1, 0.06, -W2 + 0.2, 1.3 - (k % 2) * 0.2, -2.2 + k * 0.18, S(0x5b6066, 0.3, 0.9)); } // chains on hooks
      K.plane(1.2, 0.9, 2.2, 1.7, -D2 + 0.17, 0, D.pic('keyboard', 128, 96, (g, W3, H3) => { g.fillStyle = '#5d4037'; g.fillRect(0, 0, W3, H3); g.fillStyle = '#d7ccc8'; g.fillRect(4, 4, W3 - 8, H3 - 8); for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { g.fillStyle = '#5a5a5a'; g.fillRect(12 + c * 14, 12 + r * 20, 2, 4); g.fillStyle = ['#c62828', '#1565c0', '#f9a825', '#2e7d32'][(r + c) % 4]; g.fillRect(10 + c * 14, 17 + r * 20, 6, 6); } }, true));
      poster('impound', ['IMPOUND', 'NO RELEASE WITHOUT PAYMENT'], '#e65100', '#ffffff', -2.4, 2.4, D2 - 0.17, Math.PI, 2.2, 0.8);
      box(2.2, 0.15, 1.1, 4.2, 0.3, -3.6, S(0xe8833a, 0.5, 0.3)); for (const sx of [-0.9, 0.9]) K.add(D.G.tyre, S(0x141414, 0.9), 4.2 + sx, 0.3, -3.6).rotation.z = Math.PI / 2; solid(4.2, -3.6, 1.1, 0.55, 0.5); // a tow dolly
      break;
    }
    case 'docs': { // desks with screens, an ID card printer, a photo backdrop with a camera, a corkboard
      strips(0xf4f8ff, 3, 2);
      for (const z of rows) for (let i = 0; i < 3; i++) {
        const dx = -W2 + 1.5 + i * 2; K.tbox(1.4, 0.04, 0.8, dx, 0.74, z, S(0xd8cfc0, 0.6, 0, 'wood'), 1); for (const sx of [-0.65, 0.65]) box(0.04, 0.72, 0.74, dx + sx, 0.36, z, S(0x5b6066, 0.4, 0.6)); solid(dx, z, 0.7, 0.4, 0.76);
        box(0.5, 0.32, 0.03, dx, 1.04, z + 0.22, S(0x111111, 0.3)); K.plane(0.46, 0.28, dx, 1.04, z + 0.203, Math.PI, D.screenMat(i % 2 ? 'code' : 'chart')); box(0.04, 0.16, 0.04, dx, 0.84, z + 0.24, S(0x111111, 0.3));
        box(0.4, 0.02, 0.14, dx, 0.77, z - 0.05, S(0x2a2a2a, 0.5)); box(0.24, 0.02, 0.3, dx + 0.45, 0.77, z, S(0xf4f1ea, 0.9));
        K.cyl(0.22, 0.06, dx, 0.46, z - 0.62, S(0x263238, 0.7)); box(0.42, 0.45, 0.05, dx, 0.75, z - 0.84, S(0x263238, 0.7)); K.cyl(0.02, 0.42, dx, 0.22, z - 0.62, S(0x9aa0a6, 0.3, 0.8));
      }
      box(1.2, 1.1, 0.8, 2, 0.55, -2, S(0xbfc4c8, 0.4, 0.3), true); box(0.5, 0.04, 0.02, 2, 0.85, -2.41, B(0x40c4ff)); box(0.5, 0.12, 0.3, 2, 1.16, -2, S(0x37474f, 0.4)); // the card printer
      box(0.7, 0.3, 0.5, 2, 0.15, -3.4, S(0x37474f, 0.5)); box(0.6, 0.25, 0.4, 2, 0.43, -3.4, S(0xe8e8e8, 0.5)); // a laminator on a stand
      K.plane(1.6, 2.2, 0.6, 1.3, D2 - 0.18, Math.PI, B(0x5b8fd6)); K.cyl(0.03, 1.4, 0.6, 0.7, D2 - 2, S(0x1a1a1a, 0.4)); box(0.18, 0.12, 0.12, 0.6, 1.44, D2 - 2, S(0x1a1a1a, 0.3)); K.cyl(0.04, 0.1, 0.6, 1.44, D2 - 1.92, S(0x111111, 0.2)).rotation.x = Math.PI / 2; K.cyl(0.18, 0.5, 0.6, 0.25, D2 - 0.8, S(0x3e2723, 0.6)); // backdrop, camera, stool
      K.plane(1.6, 1.0, -W2 + 0.17, 1.7, 0.6, Math.PI / 2, D.pic('cork', 128, 80, (g, W3, H3) => { g.fillStyle = '#b5835a'; g.fillRect(0, 0, W3, H3); for (let k = 0; k < 9; k++) { g.fillStyle = ['#fff', '#fff59d', '#f8bbd0', '#e0f7fa'][k % 4]; g.fillRect(6 + (k % 5) * 24, 6 + Math.floor(k / 5) * 36, 20, 26); g.fillStyle = '#c62828'; g.fillRect(14 + (k % 5) * 24, 6 + Math.floor(k / 5) * 36, 3, 3); } g.strokeStyle = '#c62828'; g.beginPath(); g.moveTo(16, 10); g.lineTo(64, 46); g.lineTo(110, 12); g.stroke(); }, true));
      K.tbox(0.5, 1.3, 0.6, -W2 + 0.45, 0.65, -D2 + 1.2, D.cabMat(0x6f7a84), 0.45); solid(-W2 + 0.45, -D2 + 1.2, 0.25, 0.3, 1.3);
      break;
    }
    case 'still': { // copper pot stills on fires, oak barrels, shelves of mason jars, hay, string lights
      for (let i = 0; i < 6; i++) { const ax = -W2 + 1.5 + i * 2.6; for (let k = 0; k < 8; k++) K.ball(0.05, ax + k * 0.33, CH - 0.5 - 0.25 * Math.sin((k / 7) * Math.PI), -0.5 + (i % 2) * 2, B(0xffd98a)); }
      for (const z of [-1, 2]) K.pool(4, 0, CH - 0.13, z, 0xffcf80, 0.12);
      const copper = S(0xb87333, 0.3, 0.85), oak = S(0x7a5230, 0.7, 0, 'wood'), hoop = S(0x2a2a2a, 0.4, 0.6);
      for (const z of rows) {
        K.cyl(0.6, 1.2, -3, 0.75, z, copper); const dm = K.add(D.G.sphere, copper, -3, 1.35, z); dm.scale.set(1.2, 0.8, 1.2); K.cyl(0.08, 0.5, -3, 1.9, z, copper);
        const pp = K.cyl(0.05, 1.6, -2.2, 2.05, z, copper); pp.rotation.z = Math.PI / 2 - 0.3; K.cyl(0.35, 0.9, -1.3, 0.45, z, oak); for (const y of [0.15, 0.75]) K.cyl(0.36, 0.04, -1.3, y, z, hoop);
        box(1.3, 0.15, 1.3, -3, 0.075, z, S(0x5a5048, 0.9, 0, 'stone')); K.pool(0.7, -3, 0.17, z, 0xff7a2a, 0.35, 'up'); K.ball(0.12, -3, 0.2, z, B(0xff8a3a));
        solid(-3, z, 0.65, 0.65, 2); solid(-1.3, z, 0.36, 0.36, 0.9);
        for (let i = 0; i < 3; i++) { const bz = z - 0.8 + i * 0.8, br = K.cyl(0.33, 0.85, -W2 + 0.8, 0.42, bz, oak); void br; for (const y of [0.12, 0.72]) K.cyl(0.34, 0.04, -W2 + 0.8, y, bz, hoop); } solid(-W2 + 0.8, z, 0.35, 1.15, 0.9);
      }
      const jar = (o, y, len) => { for (let k = 0; k < Math.floor(len / 0.13); k++) { K.cyl(0.05, 0.16, -len / 2 + 0.08 + k * 0.13, y + 0.08, 0, S(0xd8ece0, 0.08, 0.1), o); K.cyl(0.052, 0.02, -len / 2 + 0.08 + k * 0.13, y + 0.17, 0, S(0xc0c4c8, 0.3, 0.8), o); } };
      K.shelving(3, 0.4, 1.8, 1.8, D2 - 0.4, Math.PI, [0.1, 0.7, 1.3], jar, 0x5a3a26); solid(1.8, D2 - 0.4, 1.5, 0.2, 1.8);
      box(2, 0.6, 1, 2, 0.3, 2, S(0xd4b26a, 0.95, 0, 'fabric'), true); box(1.0, 0.5, 0.9, 2.4, 0.85, 2, S(0xc8a65e, 0.95, 0, 'fabric'));
      for (let k = 0; k < 3; k++) K.carton(3.6, 0, -2.6 + k * 0.7, 0.5, 0.4, 0.5);
      poster('shine', ['QC SHINE', 'SMALL BATCH · 100 PROOF'], '#3e2723', '#ffcc80', -3, 2.4, D2 - 0.17, Math.PI, 2, 0.8);
      break;
    }
    case 'weed': { // grow tables under the lamps (purple and gold glow), ducting and fans, drying lines, a trim table
      const pot = S(0x1a1a1a, 0.8), leaf = [S(0x2e7d32, 0.85), S(0x388e3c, 0.85), S(0x1b5e20, 0.85)];
      for (const z of rows) {
        K.tbox(8, 0.12, 1.3, -1.5, 0.66, z, S(0xe8e8e8, 0.5), 2); for (const sx of [-5.3, 2.3]) for (const sz of [-0.55, 0.55]) box(0.05, 0.6, 0.05, sx, 0.3, z + sz, S(0x9aa0a6, 0.4, 0.7)); solid(-1.5, z, 4, 0.65, 0.72);
        for (let i = 0; i < 7; i++) { const px = -5 + i * 1.15; K.cyl(0.18, 0.3, px, 0.87, z, pot); for (let j = 0; j < 4; j++) { const lf = K.add(D.G.blob, leaf[(i + j) % 3], px + Math.cos(j * 1.7) * 0.14, 1.15 + j * 0.14, z + Math.sin(j * 1.7) * 0.14); lf.scale.set(0.5 - j * 0.06, 0.42, 0.5 - j * 0.06); } }
        const lc = z > 0 ? 0xff7ae0 : 0xfff1c4; box(8, 0.05, 0.5, -1.5, 2.6, z, B(lc)); box(8.1, 0.12, 0.6, -1.5, 2.68, z, S(0x2a2a2a, 0.4, 0.6)); for (const sx of [-5, 2]) K.cyl(0.006, CH - 2.7, sx, (CH + 2.7) / 2, z, S(0x111111, 0.4));
        K.pool(2.2, -3.5, 0.735, z, lc, 0.22, 'up'); K.pool(2.2, 0.5, 0.735, z, lc, 0.22, 'up'); const bm = K.add(D.G.plane, D.beamMat(lc, 0.07), -1.5, 2.05, z + 0.3); bm.scale.set(8, 1.1, 1); bm.rotation.y = Math.PI;
      }
      K.cyl(0.25, w - 2, 0, CH - 0.45, -D2 + 0.6, S(0xc0c4c8, 0.35, 0.85, 'metal')).rotation.z = Math.PI / 2; K.cyl(0.32, 0.5, 2, CH - 0.45, -D2 + 0.6, S(0x2a2a2a, 0.5, 0.4)).rotation.z = Math.PI / 2;
      for (const fz of [-D2 + 2, 0.4]) { K.cyl(0.32, 0.12, W2 - 0.3, 2.4, fz, S(0x1a1a1a, 0.5)).rotation.z = Math.PI / 2; K.cyl(0.26, 0.02, W2 - 0.37, 2.4, fz, S(0x666a70, 0.4, 0.6)).rotation.z = Math.PI / 2; }
      K.cyl(0.13, 1.2, W2 - 0.5, 0.6, -D2 + 3.4, S(0x2e5e9a, 0.4, 0.5)); // a CO2 tank
      for (let k = 0; k < 12; k++) { K.cyl(0.004, 0.3, -W2 + 0.5 + k * 0.35, 2.05, D2 - 0.4, S(0x7a6a4a, 0.8)); const bd = K.add(D.G.blob, S(0x6b8e3a, 0.9), -W2 + 0.5 + k * 0.35, 1.85, D2 - 0.4); bd.scale.set(0.16, 0.28, 0.16); } K.box(4.4, 0.01, 0.01, -W2 + 2.4, 2.2, D2 - 0.4, S(0x111111, 0.5));
      K.tbox(1.6, 0.05, 0.8, 4.2, 0.85, -3.2, S(0xf4f4f4, 0.4), 1); box(1.5, 0.82, 0.7, 4.2, 0.41, -3.2, S(0xd0d0d0, 0.5), true); for (let k = 0; k < 4; k++) K.cyl(0.06, 0.14, 3.7 + k * 0.3, 0.95, -3.0, S(0xd8ece0, 0.08, 0.1)); K.ball(0.18, 4.6, 0.98, -3.3, S(0x4caf50, 0.9));
      break;
    }
    case 'chop': { // a car up on a two-post lift, racks of doors and wheels, an engine on a stand, a welding cart, oil stains
      strips(0xf2f6ff, 3, 2);
      for (const pz of [-1, 2]) { box(0.3, 2.4, 0.3, -2.5, 1.2, pz, S(0x2e5e9a, 0.4, 0.5), true); box(0.32, 0.6, 0.32, -2.5, 0.3, pz, S(0xffffff, 0.6, 0, 'hazard')); }
      for (const pz of [-1, 2]) { box(1.6, 0.08, 0.12, -1.7, 1.18, pz, S(0x37474f, 0.4, 0.6)); }
      carShape(-1, 1.22, 0.5, 0, S(0xc62828, 0.25, 0.5), S(0x8a1c1c, 0.25, 0.5)); solid(-1, 0.5, 0.95, 2.2, 2.3);
      const rack = (sx) => K.shelving(1.2, 0.5, 2.2, sx, D2 - 0.4, Math.PI, [0.1, 1.1, 2.0], (o, y, len) => { K.add(D.G.tyre, S(0x141414, 0.9), -0.3, y + 0.32, 0, o).rotation.x = 0; for (let k = 0; k < 2; k++) K.box(0.08, 0.7, 0.42, 0.15 + k * 0.18, y + 0.36, 0, S([0x1565c0, 0xc62828, 0x9e9e9e][(k + Math.round(y)) % 3], 0.35, 0.5), o); }, 0x37474f);
      for (let i = 0; i < (eq ? 5 : 3); i++) { rack(-W2 + 1 + i * 1.4); solid(-W2 + 1 + i * 1.4, D2 - 0.4, 0.6, 0.25, 2.2); }
      box(0.6, 0.45, 0.5, 2.4, 0.95, -2.4, S(0x4a4f55, 0.4, 0.7)); K.cyl(0.1, 0.5, 2.4, 1.3, -2.4, S(0x6a6f75, 0.4, 0.7)); box(0.05, 0.7, 0.05, 2.4, 0.38, -2.4, S(0xc62828, 0.4, 0.5)); box(0.6, 0.05, 0.05, 2.4, 0.05, -2.4, S(0xc62828, 0.4, 0.5)); solid(2.4, -2.4, 0.35, 0.35, 1.2); // the engine stand
      box(0.6, 0.8, 0.4, 3.6, 0.5, -3.6, S(0x263238, 0.5)); for (const [gx, gc] of [[3.45, 0x2e7d32], [3.75, 0x9e9e9e]]) K.cyl(0.11, 1.1, gx, 0.85, -3.75, S(gc, 0.4, 0.4)); solid(3.6, -3.6, 0.3, 0.3, 1.3); // the welding cart
      box(0.1, 1.1, 1.3, W2 - 0.3, 0.6, -0.6, S(0x1565c0, 0.3, 0.5)).rotation.z = 0.12; box(1.5, 0.08, 1.2, W2 - 0.4, 0.75, 1.4, S(0x9e9e9e, 0.35, 0.5)).rotation.z = -1.2; // a door and a hood against the wall
      K.tyres(W2 - 0.6, -D2 + 1.2, 4); K.tyres(W2 - 1.4, -D2 + 1.0, 3); solid(W2 - 1, -D2 + 1.1, 0.8, 0.5, 1);
      const stain = D.pic('stain', 64, 64, (g, W3) => { const gr = g.createRadialGradient(W3 / 2, W3 / 2, 0, W3 / 2, W3 / 2, W3 / 2); gr.addColorStop(0, 'rgba(10,10,12,.55)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, W3, W3); });
      stain.transparent = true; stain.depthWrite = false; for (const [sx2, sz2, r2] of [[-1, 0.4, 2.2], [1.6, -1.8, 1.2], [-4, -3, 1.5]]) { const st = K.flat(r2, r2 * 0.8, sx2, 0.016, sz2, stain); st.renderOrder = 1; }
      poster('chopper', ['NO QUESTIONS', 'CASH FOR PARTS'], '#b71c1c', '#ffffff', 3.4, 2.4, D2 - 0.17, Math.PI, 2, 0.8);
      break;
    }
    case 'cash': { // printing presses, a guillotine, racks of drying sheets, a counting table under UV light, pallets of paper
      strips(0xc9a8ff, 3, 2);
      const bill = D.pic('bills', 128, 64, (g, W3, H3) => { g.fillStyle = '#c8d8b0'; g.fillRect(0, 0, W3, H3); for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { g.fillStyle = '#7fa66a'; g.fillRect(4 + c * 62, 3 + r * 15, 58, 13); g.fillStyle = '#e8f0d8'; g.beginPath(); g.arc(33 + c * 62, 9.5 + r * 15, 4, 0, 7); g.fill(); g.fillStyle = '#2e5a2a'; g.font = '700 8px Arial'; g.fillText('100', 8 + c * 62, 12 + r * 15); } }, true);
      for (const z of rows) {
        box(2.4, 1.3, 1.2, -3, 0.65, z, S(0x6f7a84, 0.45, 0.4), true); for (let k = 0; k < 3; k++) K.cyl(0.1, 1.3, -3.9 + k * 0.9, 1.38, z, S(0x2a2a2a, 0.3, 0.8)).rotation.x = Math.PI / 2;
        box(0.5, 0.3, 0.05, -2.2, 1.1, z - 0.62, B(0x40c4ff)); box(0.9, 0.04, 1.0, -1.4, 0.95, z, S(0xf4f4ea, 0.8)); K.flat(0.86, 0.96, -1.4, 0.975, z, bill);
        K.tbox(1.4, 0.15, 1, 0, 0.6, z, S(0x8d6e63, 0.7, 0, 'wood'), 1); for (let i = 0; i < 6; i++) { box(0.42, 0.14 + (i % 3) * 0.04, 0.22, -0.4 + (i % 3) * 0.45, 0.74 + (i % 3) * 0.02, z - 0.2 + Math.floor(i / 3) * 0.42, S(0x5d8a4a, 0.7)); box(0.06, 0.15 + (i % 3) * 0.04, 0.23, -0.4 + (i % 3) * 0.45, 0.745, z - 0.2 + Math.floor(i / 3) * 0.42, S(0xf4f1ea, 0.8)); } solid(0, z, 0.7, 0.5, 0.9);
      }
      for (let k = 0; k < 2; k++) { const rx = 2.5 + k * 1.4; for (const sx of [-0.6, 0.6]) box(0.04, 2, 0.04, rx + sx, 1, 2.4, S(0x9aa0a6, 0.4, 0.6)); for (let j = 0; j < 4; j++) K.plane(1.1, 0.5, rx, 0.6 + j * 0.42, 2.4, 0, bill); solid(rx, 2.4, 0.62, 0.1, 2); } // drying racks
      box(1.2, 0.9, 0.8, 4.2, 0.45, -2.6, S(0x37474f, 0.5, 0.3), true); box(0.08, 0.5, 0.82, 4.2, 1.15, -2.6, S(0xc0c4c8, 0.2, 0.9)); // the guillotine
      K.pallet(-W2 + 1, -D2 + 1.5, S(0xf4f4ea, 0.85), 1.0); K.pallet(-W2 + 2.4, -D2 + 1.5, S(0xf4f4ea, 0.85), 0.7); solid(-W2 + 1.7, -D2 + 1.5, 1.35, 0.5, 1.1);
      for (let i = -1; i <= 1; i++) K.pool(2.4, i * w * 0.3, CH - 0.14, 0, 0xb388ff, 0.14);
      break;
    }
    case 'vape': { // the shop: a glass counter, lit shelves of flavours, a wall of product, a lounge, neon
      strips(0xe8e0ff, 3, 2);
      box(6, 0.95, 0.8, -1, 0.475, 1, S(0x1d1d22, 0.35, 0.3), true); K.strip(5.8, -1, 0.98, 0.62, false, 0xb388ff); const vg = K.box(5.9, 0.28, 0.72, -1, 1.09, 1, glassM()); void vg; solid(-1, 1, 3, 0.4, 1.24);
      for (let k = 0; k < 16; k++) K.box(0.06, 0.12, 0.04, -3.6 + k * 0.33, 1.02, 1, S([0xff4081, 0x7c4dff, 0x18ffff, 0xb2ff59][k % 4], 0.3, 0.3));
      box(0.3, 0.2, 0.25, 1.4, 1.05, 1, S(0x111111, 0.3)); K.plane(0.26, 0.15, 1.4, 1.08, 0.87, Math.PI, D.screenMat('chart')); // the till
      for (let i = 0; i < 4; i++) { const sx = -W2 + 1 + i * 1.5, col = [0xff4081, 0x7c4dff, 0x18ffff, 0xb2ff59][i];
        K.shelving(1.3, 0.4, 2.2, sx, D2 - 0.4, Math.PI, [0.4, 1.0, 1.6], goods([col, 0xffffff, D.shadeHex(col, 0.6)], 0.1, 0.22), 0x1d1d22); solid(sx, D2 - 0.4, 0.65, 0.2, 2.2);
        for (const y of [0.4, 1.0, 1.6]) K.box(1.2, 0.02, 0.04, sx, y + 0.3, D2 - 0.22, B(col)); K.pool(0.9, sx, 1.3, D2 - 0.18, col, 0.18, Math.PI); }
      for (const z0 of rows) { const z = Math.max(z0 - 3, -D2 + 1); for (let i = 0; i < 4; i++) K.carton(-W2 + 1 + i * 0.7, 0, z, 0.6, 0.6, 0.6); solid(-W2 + 2, z, 1.3, 0.3, 0.6); }
      K.plane(3.2, 1.6, W2 - 0.17, 1.6, -2.2, -Math.PI / 2, D.pic('vapewall', 256, 128, (g, W3, H3) => { g.fillStyle = '#1d1d22'; g.fillRect(0, 0, W3, H3); for (let r = 0; r < 6; r++) for (let c = 0; c < 14; c++) { g.fillStyle = ['#ff4081', '#7c4dff', '#18ffff', '#b2ff59', '#ffd740', '#ff6e40'][(r * 3 + c) % 6]; g.fillRect(6 + c * 17.5, 8 + r * 20, 12, 16); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(8 + c * 17.5, 10 + r * 20, 3, 6); } }, true));
      const lng = new THREE.Group(); lng.position.set(W2 - 1.0, 0, -D2 + 1.6); lng.rotation.y = -Math.PI / 2; dg.add(lng); K.box(2.2, 0.42, 0.85, 0, 0.21, 0, S(0x5a2a6e, 0.8, 0, 'fabric'), lng); K.box(2.2, 0.55, 0.2, 0, 0.62, -0.33, S(0x5a2a6e, 0.8, 0, 'fabric'), lng); solid(W2 - 1.0, -D2 + 1.6, 0.42, 1.1, 0.8);
      K.plane(2.6, 0.65, -2.2, 2.75, D2 - 0.17, Math.PI, D.neonMat('Cloud Nine', '#e040fb'));
      K.plane(1.6, 0.42, -W2 + 0.18, 2.6, -1, Math.PI / 2, D.neonMat('VAPE', '#18ffff', '900 80px Arial'));
      break;
    }
    case 'loan': { // teller windows behind glass, safes, the collectors' desks, a waiting row, posters
      strips(0xf4f8ff, 3, 2);
      for (let i = 0; i < 3; i++) { const tx = -4 + i * 2.4; box(1.6, 1.1, 0.7, tx, 0.55, 0, S(0x5d4037, 0.5, 0, 'walnut'), true); box(1.62, 0.04, 0.74, tx, 1.12, 0, S(0xd8d4cc, 0.3, 0, 'marble')); const gp = K.box(1.5, 1.2, 0.03, tx, 1.75, 0.2, glassM()); void gp; box(0.04, 1.3, 0.06, tx - 0.79, 1.75, 0.2, S(0xc8a24a, 0.3, 0.8)); K.plane(0.5, 0.32, tx, 2.6, 0.14, Math.PI, D.signMat(`teller${i + 1}`, [String(i + 1)], '#0f8b8d', '#ffffff', 96, 64)); }
      box(7.4, 1.7, 0.08, -1.6, 3.25, 0.2, S(0xe6dcc4, 0.9)); // the partition over the windows
      for (const [sx, sz] of [[-W2 + 1, D2 - 1.5], [-W2 + 2.3, D2 - 1.5]]) { box(1.1, 1.6, 1, sx, 0.8, sz, S(0x37474f, 0.35, 0.6), true); K.cyl(0.13, 0.05, sx, 1.0, sz - 0.52, S(0xc0c4c8, 0.2, 0.9)).rotation.x = Math.PI / 2; box(0.05, 0.35, 0.05, sx + 0.3, 0.8, sz - 0.53, S(0xc0c4c8, 0.2, 0.9)); }
      for (const z of rows) { box(2, 0.05, 0.8, 3, 0.75, z - 2, S(0x795548, 0.5, 0, 'wood')); box(1.9, 0.72, 0.06, 3, 0.37, z - 1.66, S(0x5d4037, 0.6)); solid(3, z - 2, 1, 0.4, 0.78); box(0.45, 0.3, 0.03, 3, 1.0, z - 1.8, S(0x111111, 0.3)); K.plane(0.42, 0.26, 3, 1.0, z - 1.818, Math.PI, D.screenMat('chart')); K.cyl(0.22, 0.06, 3, 0.46, z - 2.6, S(0x263238, 0.7)); box(0.42, 0.45, 0.05, 3, 0.75, z - 2.82, S(0x263238, 0.7)); }
      for (let k = 0; k < 4; k++) { box(0.45, 0.06, 0.45, -W2 + 0.5, 0.45, -D2 + 1.2 + k * 0.55, S(0x2e7d32, 0.5)); box(0.05, 0.4, 0.45, -W2 + 0.3, 0.7, -D2 + 1.2 + k * 0.55, S(0x2e7d32, 0.5)); } solid(-W2 + 0.45, -D2 + 2, 0.3, 1.1, 0.9);
      for (const px of [-5.2, -2.8]) { K.cyl(0.03, 0.95, px, 0.48, -1.4, S(0xc8a24a, 0.3, 0.8)); K.cyl(0.14, 0.03, px, 0.015, -1.4, S(0xc8a24a, 0.3, 0.8)); } K.box(2.4, 0.04, 0.04, -4, 0.85, -1.4, S(0x8e1b2b, 0.6)); // the queue rope
      K.cyl(0.16, 1.1, W2 - 0.5, 0.55, -D2 + 0.6, S(0xe8e8e8, 0.4)); K.cyl(0.14, 0.4, W2 - 0.5, 1.3, -D2 + 0.6, S(0x90caf9, 0.1, 0.1)); // a water cooler
      poster('fastcash', ['FAST CASH', 'NO CREDIT? NO PROBLEM'], '#0f8b8d', '#ffeb3b', 3.2, 2.5, -D2 + 0.17, 0, 2.2, 0.9, '900 46px Impact, Arial');
      poster('rates', ['LOW RATES*', '*NOT REALLY'], '#ffffff', '#0f8b8d', -W2 + 0.17, 2.2, 1.6, Math.PI / 2, 1.2, 0.8);
      K.tallPlant(W2 - 0.5, -D2 + 1.6); solid(W2 - 0.5, -D2 + 1.6, 0.22, 0.22, 1);
      break;
    }
    case 'storage': { // pallet racking (orange uprights, blue beams) full of crates, a forklift, lanes on the floor, high-bay lights
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const hx = -W2 + ((i + 0.5) * w) / 3, hz = -D2 + ((j + 0.5) * d) / 2; K.cyl(0.3, 0.3, hx, CH - 0.25, hz, S(0x3a3f44, 0.5, 0.6), dg, D.G.cone); K.add(D.G.disc, B(0xf4f8ff), hx, CH - 0.41, hz).scale.set(0.5, 1, 0.5); K.pool(3.2, hx, CH - 0.13, hz, 0xeef4ff, 0.14); }
      const ups = S(0xe8833a, 0.5, 0.3), beam = S(0x1f5fa8, 0.5, 0.3), wrap = S(0xdfe4e8, 0.3, 0.1);
      for (const z of rows) {
        const x0 = -W2 + 0.8, len = 8.8; for (let k = 0; k <= 4; k++) for (const sz of [-0.55, 0.55]) box(0.08, 3.4, 0.08, x0 + k * 2.2, 1.7, z + sz, ups);
        for (const yy of [0.15, 1.6, 3.0]) for (const sz of [-0.55, 0.55]) box(len, 0.1, 0.08, x0 + len / 2, yy, z + sz, beam);
        for (let k = 0; k < 4; k++) { const cx = x0 + 1.1 + k * 2.2; K.box(1.6, 1.4, 1.2, cx, 0.9, z, S(0x8d6e63, 0.85, 0, 'wood')); K.box(1.4, 0.9, 1.0, cx, 2.1, z, k % 2 ? wrap : S(0x6d4c41, 0.85, 0, 'wood')); K.carton(cx - 0.3, 3.05, z, 0.6, 0.4, 0.5); K.carton(cx + 0.35, 3.05, z, 0.5, 0.3, 0.5); }
        solid(x0 + len / 2, z, len / 2, 0.62, 3.4);
      }
      const fk = new THREE.Group(); fk.position.set(3.5, 0, -3); dg.add(fk); // the forklift
      K.box(1.1, 0.7, 1.9, 0, 0.6, 0, S(0xffb300, 0.4, 0.2), fk); K.box(1.0, 0.5, 0.5, 0, 0.6, 1.0, S(0x2a2a2a, 0.5), fk); K.box(0.5, 0.08, 0.5, 0, 1.0, 0.2, S(0x1a1a1a, 0.6), fk); K.box(0.5, 0.5, 0.08, 0, 1.25, 0.45, S(0x1a1a1a, 0.6), fk);
      for (const sx of [-0.5, 0.5]) { K.box(0.06, 2.1, 0.06, sx, 1.95, 0.6, S(0x1a1a1a, 0.5), fk); K.box(0.06, 2.1, 0.06, sx, 1.95, -0.6, S(0x1a1a1a, 0.5), fk); K.box(0.12, 2.6, 0.12, sx * 0.7, 1.3, -1.05, S(0x2a2a2a, 0.4, 0.5), fk); K.box(0.1, 0.05, 1.1, sx * 0.6, 0.12, -1.6, S(0x2a2a2a, 0.4, 0.5), fk); }
      K.box(1.1, 0.06, 1.3, 0, 3.0, 0, S(0x1a1a1a, 0.5), fk); for (const [wx2, wz2] of [[-0.55, 0.6], [0.55, 0.6], [-0.55, -0.6], [0.55, -0.6]]) { const wh = K.add(D.G.tyre, S(0x141414, 0.9), wx2, 0.3, wz2, fk); wh.rotation.z = Math.PI / 2; wh.scale.setScalar(0.95); }
      solid(3.5, -3, 0.6, 1.4, 1.2);
      for (const lz of [-D2 + 2.2, 2.0]) box(w - 2, 0.01, 0.12, 0, 0.016, lz, S(0xf2c21b, 0.6)); for (let k = 0; k < 5; k++) box(0.12, 0.01, 1.2, -W2 + 2 + k * 4, 0.016, -D2 + 1.6, S(0xf2c21b, 0.6));
      K.pallet(6.5, 0.2, wrap, 1.2); K.pallet(6.5, 1.6, wrap, 0.9); solid(6.5, 0.9, 0.6, 1.2, 1.3);
      break;
    }
    case 'hq': { // the crew hangout (crewbiz.js): a club of the crew's own, and the upgrades it bought (s.hqU, HQ_UPS bits)
      hangout(s, t, { K, dg, box, solid, W2, D2, CH, w, d, walls }, out);
      break;
    }
    case 'club': { // the dance floor, the bar and its back bar, the DJ booth with an LED wall and speaker stacks, VIP booths, beams
      const cols = [0xff4081, 0x40c4ff, 0xffeb3b, 0x69f0ae];
      box(6.3, 0.12, 6.3, -2.25, 0.06, 0.25, S(0x111111, 0.3, 0.5));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { K.box(1.45, 0.04, 1.45, -4.5 + i * 1.5, 0.14, -2 + j * 1.5, B(cols[(i + j) % 4])); } K.pool(4.5, -2.25, 0.17, 0.25, 0xff80c0, 0.12, 'up');
      // the bar down the left wall: counter (with an LED edge), back bar shelves of lit bottles, stools
      box(0.8, 1.05, 7, -W2 + 1.6, 0.52, 2, S(0x1d1d22, 0.3, 0.4), true); box(1.0, 0.05, 7.1, -W2 + 1.6, 1.07, 2, S(0x3e2418, 0.3, 0, 'walnut')); box(0.02, 0.06, 7, -W2 + 2.01, 0.98, 2, B(0xd45aa0));
      for (const y of [1.2, 1.6, 2.0]) { box(0.3, 0.03, 6, -W2 + 0.3, y, 2, S(0x2a2a2a, 0.3, 0.5)); for (let k = 0; k < 20; k++) K.cyl(0.04, 0.26, -W2 + 0.3, y + 0.145, -0.85 + k * 0.3, S([0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300][(k + Math.round(y * 5)) % 6], 0.1, 0.1)); K.box(0.02, 0.02, 6, -W2 + 0.4, y + 0.02, 2, B(0xffc0e8)); }
      K.pool(3.4, -W2 + 0.2, 1.6, 2, 0xff7ae0, 0.15, Math.PI / 2); for (let k = 0; k < 5; k++) { K.cyl(0.2, 0.06, -W2 + 2.4, 0.76, -0.6 + k * 1.3, S(0xd45aa0, 0.5)); K.cyl(0.025, 0.74, -W2 + 2.4, 0.37, -0.6 + k * 1.3, S(0xc0c4c8, 0.2, 0.9)); }
      // the DJ booth
      box(2.4, 1.1, 1, -2.25, 0.55, D2 - 1.5, S(0x111111, 0.4, 0.3), true); box(2.4, 0.05, 1, -2.25, 1.13, D2 - 1.5, B(0x7c4dff));
      for (const sx of [-0.6, 0.6]) K.cyl(0.18, 0.03, -2.25 + sx, 1.17, D2 - 1.5, S(0x2a2a2a, 0.3, 0.6)); box(0.4, 0.04, 0.3, -2.25, 1.17, D2 - 1.5, S(0x37474f, 0.4));
      K.plane(4.6, 1.8, -2.25, 1.8, D2 - 0.18, Math.PI, D.screenMat('eq')); K.pool(3.2, -2.25, 1.8, D2 - 0.16, 0xb388ff, 0.16, Math.PI);
      for (const sx of [-4.4, -0.1]) { box(0.9, 2.2, 0.8, sx, 1.1, D2 - 1.2, S(0x161616, 0.6), true); for (const sy of [0.5, 1.15, 1.8]) { K.cyl(0.28, 0.03, sx, sy, D2 - 1.61, S(0x2a2a2a, 0.5)).rotation.x = Math.PI / 2; K.cyl(0.1, 0.02, sx, sy, D2 - 1.63, S(0x0a0a0a, 0.4)).rotation.x = Math.PI / 2; } }
      // VIP booths down the right wall, a rope line
      for (const bz of [-3.5, 0.5]) {
        const o = new THREE.Group(); o.position.set(W2 - 1.4, 0, bz); dg.add(o); const lea = S(0x3b0a28, 0.5, 0, 'fabric');
        K.box(0.7, 0.45, 2.8, 0.6, 0.22, 0, lea, o); K.box(0.2, 0.7, 2.8, 0.95, 0.75, 0, lea, o); for (const sz of [-1, 1]) { K.box(1.6, 0.45, 0.6, -0.1, 0.22, sz * 1.1, lea, o); K.box(1.6, 0.7, 0.18, -0.1, 0.75, sz * 1.42, lea, o); }
        K.cyl(0.45, 0.04, -0.3, 0.55, 0, S(0x111111, 0.15, 0.6), o); K.cyl(0.05, 0.53, -0.3, 0.27, 0, S(0xc0c4c8, 0.2, 0.9), o); K.cyl(0.08, 0.3, -0.3, 0.72, 0.1, S(0x1b5e20, 0.15), o); K.ball(0.07, -0.25, 0.65, -0.15, B(0xffd54f), o);
        K.box(0.03, 0.03, 2.8, 1.07, 1.12, 0, B(0xd45aa0), o); solid(W2 - 1.0, bz, 0.95, 1.5, 0.8);
      }
      for (const pz of [-1.4, 2.4]) { K.cyl(0.04, 0.95, W2 - 3.4, 0.48, pz, S(0xd4af37, 0.25, 0.9)); K.ball(0.06, W2 - 3.4, 0.98, pz, S(0xd4af37, 0.25, 0.9)); } K.cyl(0.025, 3.8, W2 - 3.4, 0.8, 0.5, S(0x8e1b2b, 0.5)).rotation.x = Math.PI / 2;
      // light beams from the rig over the floor, a mirror ball, neon strips round the walls
      box(7, 0.12, 0.12, -2.25, CH - 0.6, 0.25, S(0x1a1a1a, 0.5, 0.6)); for (const s2 of [-1, 1]) K.cyl(0.006, 0.6, -2.25 + s2 * 3.4, CH - 0.3, 0.25, S(0x111111, 0.5));
      for (let k = 0; k < 6; k++) { const bxk = -5.25 + k * 1.2, c = [0xff4081, 0x40c4ff, 0xb388ff, 0x69f0ae, 0xffeb3b, 0xff4081][k]; K.cyl(0.08, 0.2, bxk, CH - 0.75, 0.25, S(0x1a1a1a, 0.4, 0.6)); const bm = K.add(D.G.cone, D.beamMat(c, 0.12), bxk + Math.sin(k * 1.9) * 0.6, (CH - 0.85) / 2, 0.25 + Math.cos(k * 1.3) * 0.6); bm.scale.set(1.4, CH - 0.85, 1.4); bm.rotation.set(Math.sin(k * 2.3) * 0.25, 0, Math.cos(k * 1.7) * 0.25); }
      K.ball(0.3, -2.25, CH - 1.2, 0.25, S(0xe0e4e8, 0.1, 1)); K.cyl(0.006, 0.9, -2.25, CH - 0.6, 0.25, S(0x111111, 0.5));
      for (const [x, z, ry, l] of walls) { if (Math.abs(z) > 0.1 && z < 0) continue; const nn = K.plane(l - 0.6, 0.05, x + Math.sin(ry) * 0.02, CH - 0.5, z + Math.cos(ry) * 0.02, ry, B(z > 0 ? 0x7c4dff : 0xd45aa0)); void nn; }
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
const HQ_GOLD = 0xd4af37;
function hangout(s, t, R, out) {
  const { K, dg, box, solid, W2, D2, CH } = R, U = s.hqU | 0, col = parseInt((s.T.color || '#e0b84a').slice(1), 16) || 0xe0b84a;
  const gold = S(HQ_GOLD, 0.25, 0.95), lea = S(0x1a1416, 0.45, 0, 'fabric'), walnut = S(0x3e2418, 0.35, 0, 'walnut');
  // ---- always: the bar, the dance floor and the DJ booth, light rigs ----
  box(0.8, 1.05, 7, -W2 + 1.6, 0.52, 5, S(0x1d1d22, 0.3, 0.4), true); box(1.0, 0.05, 7.1, -W2 + 1.6, 1.07, 5, walnut); box(0.02, 0.06, 7, -W2 + 2.01, 0.98, 5, B(col));
  for (const y of [1.2, 1.6, 2.0]) { box(0.3, 0.03, 6, -W2 + 0.3, y, 5, S(0x2a2a2a, 0.3, 0.5)); for (let k = 0; k < 20; k++) K.cyl(0.04, 0.26, -W2 + 0.3, y + 0.145, 2.15 + k * 0.3, S([0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300][(k + Math.round(y * 5)) % 6], 0.1, 0.1)); }
  K.pool(3.4, -W2 + 0.2, 1.6, 5, col, 0.15, Math.PI / 2);
  for (let k = 0; k < 5; k++) { K.cyl(0.2, 0.06, -W2 + 2.4, 0.76, 2.4 + k * 1.3, S(col, 0.5)); K.cyl(0.025, 0.74, -W2 + 2.4, 0.37, 2.4 + k * 1.3, S(0xc0c4c8, 0.2, 0.9)); }
  const cols = [col, 0x40c4ff, 0xffffff, 0xb388ff];
  box(5.3, 0.12, 5.3, -4.5, 0.06, 4.6, S(0x111111, 0.3, 0.5));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K.box(1.2, 0.04, 1.2, -6.3 + i * 1.25, 0.14, 2.8 + j * 1.25, B(cols[(i + j) % 4])); K.pool(3.8, -4.5, 0.17, 4.6, col, 0.12, 'up');
  box(2.4, 1.1, 1, -4.5, 0.55, D2 - 1.5, S(0x111111, 0.4, 0.3), true); box(2.4, 0.05, 1, -4.5, 1.13, D2 - 1.5, B(col));
  for (const sx of [-0.6, 0.6]) K.cyl(0.18, 0.03, -4.5 + sx, 1.17, D2 - 1.5, S(0x2a2a2a, 0.3, 0.6));
  K.plane(4.2, 1.6, -4.5, 1.7, D2 - 0.18, Math.PI, D.screenMat('bars')); K.pool(3, -4.5, 1.7, D2 - 0.16, 0xb388ff, 0.16, Math.PI);
  for (const sx of [-7.2, -1.8]) box(0.9, 2.0, 0.8, sx, 1.0, D2 - 1.2, S(0x161616, 0.6), true);
  K.ball(0.3, -4.5, CH - 1.2, 4.6, S(0xe0e4e8, 0.1, 1)); K.cyl(0.006, 0.9, -4.5, CH - 0.6, 4.6, S(0x111111, 0.5));
  for (let k = 0; k < 5; k++) { const c = cols[k % 4], bm = K.add(D.G.cone, D.beamMat(c, 0.1), -6.5 + k, (CH - 0.85) / 2, 4.6 + Math.sin(k * 1.7) * 0.8); bm.scale.set(1.1, CH - 0.85, 1.1); }
  for (const [x, z] of [[4, -5], [4, 3], [-8, -5], [9, -5]]) K.strip(3, x, CH - 0.12, z, false, 0xfff1dc);
  // the crew's tag in neon over the bar
  K.plane(3.2, 0.8, -W2 + 0.17, 2.75, 5, Math.PI / 2, D.neonMat(s.tag ? `[${s.tag}]` : 'Crew', s.T.color || '#e0b84a'));
  // ---- 1: the trophy wall (east wall, middle): shelves of gold cups and plaques, the crew banner lit in its colour ----
  if (U & 1) {
    const x = W2 - 0.22;
    box(0.06, 2.9, 6.6, x + 0.1, 1.75, 1.5, walnut);
    for (const y of [0.9, 1.7, 2.5]) { box(0.36, 0.05, 6.2, x - 0.12, y, 1.5, walnut); K.strip(6, x - 0.05, y - 0.03, 1.5, true, 0xfff1d0); }
    for (let k = 0; k < 18; k++) { const y = [0.9, 1.7, 2.5][k % 3], zz = -1.3 + Math.floor(k / 3) * 1.1 + (k % 3) * 0.18, cup = k % 4;
      if (cup === 3) { const pl = K.box(0.03, 0.34, 0.26, x - 0.06, y + 0.2, zz, S(0x3b2418, 0.4)); void pl; K.box(0.032, 0.2, 0.18, x - 0.07, y + 0.21, zz, gold); continue; } // a plaque
      const hgt = 0.22 + cup * 0.08; K.cyl(0.07, 0.05, x - 0.12, y + 0.05, zz, S(0x161616, 0.3)); K.cyl(0.025, hgt * 0.5, x - 0.12, y + 0.05 + hgt * 0.25, zz, gold);
      const c = K.add(D.G.cone, gold, x - 0.12, y + 0.08 + hgt * 0.72, zz); c.scale.set(0.2, -hgt * 0.45, 0.2); K.ball(0.06, x - 0.12, y + 0.1 + hgt * 0.9, zz, gold); }
    K.plane(2.4, 0.9, x - 0.02, 3.55, 1.5, -Math.PI / 2, D.signMat('hqban' + (s.tag || ''), [s.tag ? `[${s.tag}]` : 'CREW', 'HALL OF FAME'], '#111111', s.T.color || '#e0b84a', 256, 96, true));
    K.pool(3.2, x - 0.02, 2.0, 1.5, col, 0.12, -Math.PI / 2);
    solid(W2 - 0.3, 1.5, 0.3, 3.3, 2.9);
  } else { K.plane(2.4, 0.5, W2 - 0.18, 2.2, 1.5, -Math.PI / 2, D.signMat('hqsoon1', ['TROPHY WALL'], '#1a1a1a', '#555555', 256, 54, false)); }
  // ---- 2: the VIP lounge (the middle right): two leather sofas, a gold table, champagne, a velvet rope ----
  if (U & 2) {
    const cx = 5.2, cz = 1.4;
    K.flat(5.2, 3.6, cx, 0.015, cz, D.rugMat(2, 0x2a1a12));
    for (const sz of [-1, 1]) { const o = new THREE.Group(); o.position.set(cx, 0, cz + sz * 1.3); o.rotation.y = sz > 0 ? Math.PI : 0; dg.add(o);
      K.box(3.2, 0.42, 0.85, 0, 0.21, -0.2, lea, o); K.box(3.2, 0.62, 0.2, 0, 0.72, -0.55, lea, o); for (const sx of [-1, 1]) K.box(0.2, 0.62, 0.85, sx * 1.7, 0.31, -0.2, lea, o);
      for (let k = 0; k < 6; k++) K.ball(0.025, -1.4 + k * 0.56, 0.9, -0.44, gold, o); // the buttons
      solid(cx, cz + sz * 1.5, 1.8, 0.5, 0.9); }
    K.cyl(0.55, 0.05, cx, 0.45, cz, S(0x111111, 0.12, 0.3)); K.cyl(0.58, 0.04, cx, 0.42, cz, gold); K.cyl(0.08, 0.4, cx, 0.2, cz, gold); solid(cx, cz, 0.55, 0.55, 0.5);
    K.cyl(0.11, 0.26, cx + 0.2, 0.6, cz, S(0xd8dadc, 0.2, 0.9)); for (let k = 0; k < 2; k++) K.cyl(0.035, 0.32, cx + 0.16 + k * 0.08, 0.76, cz, S(0x1b5e20, 0.15));
    for (let k = 0; k < 3; k++) K.cyl(0.03, 0.14, cx - 0.3 + k * 0.1, 0.55, cz + 0.15, S(0xdfe8ea, 0.1, 0.3));
    for (const pz of [cz - 2.1, cz + 2.1]) { K.cyl(0.04, 0.95, cx - 2.6, 0.48, pz, gold); K.ball(0.06, cx - 2.6, 0.98, pz, gold); }
    K.cyl(0.025, 4.2, cx - 2.6, 0.8, cz, S(0x8e1b2b, 0.5)).rotation.x = Math.PI / 2;
    K.add(D.G.cone, D.beamMat(0xffe3b0, 0.08), cx, (CH - 0.3) / 2, cz).scale.set(3.2, CH - 0.3, 3.2);
  }
  // ---- 4: the armoury (a cage in the front right corner): rifles and pistols on racks, ammo crates, armour on stands ----
  if (U & 4) {
    const x0 = W2 - 3.4, z0 = -D2 + 0.6, z1 = -D2 + 6.2, bar = S(0x2b2f33, 0.4, 0.7);
    for (let z = z0; z <= z1 + 0.01; z += 0.25) box(0.04, CH - 0.4, 0.04, x0, (CH - 0.4) / 2, z, bar);
    for (let x = x0; x <= W2 - 0.2; x += 0.25) box(0.04, CH - 0.4, 0.04, x, (CH - 0.4) / 2, z1, bar);
    for (const y of [0.1, 1.2, 2.4, CH - 0.45]) { box(0.06, 0.06, z1 - z0, x0, y, (z0 + z1) / 2, bar); box(W2 - 0.2 - x0, 0.06, 0.06, (x0 + W2 - 0.2) / 2, y, z1, bar); }
    solid(x0, (z0 + z1) / 2 + 0.6, 0.1, (z1 - z0) / 2 - 0.6, CH); solid((x0 + W2) / 2, z1, (W2 - x0) / 2, 0.1, CH); // (a gap at the cage's front end to walk in)
    // the rack on the east wall: a pegboard, rifles standing, pistols hung
    box(0.05, 2.2, 4.8, W2 - 0.2, 1.4, (z0 + z1) / 2, S(0x1b1d20, 0.6));
    const gunM = S(0x1a1a1a, 0.4, 0.6), wd = S(0x5a3a22, 0.6, 0, 'wood');
    for (let k = 0; k < 8; k++) { const zz = z0 + 0.5 + k * 0.6; box(0.07, 0.9, 0.06, W2 - 0.32, 1.05, zz, gunM); box(0.07, 0.32, 0.11, W2 - 0.32, 0.62, zz + 0.03, k % 3 ? gunM : wd); box(0.07, 0.16, 0.05, W2 - 0.32, 1.2, zz + 0.07, gunM); box(0.05, 0.4, 0.03, W2 - 0.32, 1.68, zz, gunM); }
    for (let k = 0; k < 6; k++) { const zz = z0 + 0.7 + k * 0.8; box(0.05, 0.12, 0.2, W2 - 0.28, 2.15, zz, gunM); box(0.05, 0.14, 0.05, W2 - 0.28, 2.06, zz - 0.06, gunM); }
    for (let k = 0; k < 3; k++) { const zz = z0 + 0.8 + k * 1.4; K.box(0.9, 0.45, 0.6, x0 + 1.3, 0.23, zz, S(0x4a5530, 0.7)); K.box(0.92, 0.04, 0.62, x0 + 1.3, 0.47, zz, S(0x2e3520, 0.7)); }
    solid(x0 + 1.3, z0 + 2.2, 0.46, 1.9, 0.5);
    for (const zz of [z1 - 0.9, z1 - 1.8]) { K.cyl(0.03, 1.2, x0 + 0.6, 0.6, zz, bar); K.box(0.42, 0.55, 0.26, x0 + 0.6, 1.4, zz, S(0x2a2d24, 0.8, 0, 'fabric')); K.box(0.36, 0.2, 0.28, x0 + 0.6, 1.25, zz, S(0x3a3f30, 0.8)); }
    K.plane(2.2, 0.55, x0 - 0.04, CH - 0.8, (z0 + z1) / 2, -Math.PI / 2, D.signMat('hqarm', ['ARMOURY'], '#111111', '#d32f2f', 256, 64, true));
    K.strip(4, x0 + 1.6, CH - 0.12, (z0 + z1) / 2, true, 0xf2f6ff);
  }
  // ---- 8: the garage floor (the front left): an epoxy bay, two show cars in the crew's colour on lit pads, a tool chest ----
  if (U & 8) {
    const cx = -7.6, cz = -D2 + 4.2;
    K.flat(10, 7.2, cx, 0.012, cz, S(0x9aa0a6, 0.3, 0.1, 'epoxy'));
    for (const x of [cx - 5, cx + 5]) box(0.08, 0.02, 7.2, x, 0.02, cz, B(0xf2c21b));
    box(10, 0.02, 0.08, cx, 0.02, cz + 3.6, B(0xf2c21b));
    out.cars = [];
    [[cx - 2.4, VT.SUPERCAR, 0.25], [cx + 2.4, VT.MUSCLE70, -0.25]].forEach(([x, ti, ry]) => {
      K.cyl(1.9, 0.08, x, 0.04, cz, S(0x222428, 0.2, 0.6)); const ring = K.add(new THREE.TorusGeometry(1.92, 0.04, 6, 40), B(col), x, 0.09, cz); ring.rotation.x = Math.PI / 2;
      K.pool(2.4, x, 0.1, cz, col, 0.14, 'up'); K.pool(1.8, x, CH - 0.04, cz, 0xffffff, 0.2, 'down');
      solid(x, cz, 1.2, 2.5, 1.4);
      needType(ti).then(() => { let o = t.g; while (o.parent) o = o.parent; if (!o.isScene) return; const car = buildCarMesh(ti, col); if (car) { car.position.set(x, 0.09, cz); car.rotation.y = ry; t.g.add(car); out.cars.push(car); } }).catch((e) => console.warn('hangout car', e)); // (left by then: nothing to do)
    });
    K.box(1.4, 1.0, 0.55, -W2 + 0.4, 0.5, cz + 2.4, S(0xb71c1c, 0.4, 0.4)); for (let k = 0; k < 5; k++) K.box(1.36, 0.01, 0.01, -W2 + 0.4, 0.2 + k * 0.17, cz + 2.67, S(0xc0c4c8, 0.2, 0.9)); solid(-W2 + 0.4, cz + 2.4, 0.7, 0.3, 1);
    K.tyres(-W2 + 0.5, cz - 2.6, 4);
    box(0.06, 3.0, 4.6, -W2 + 0.18, 1.5, cz, S(0x8a9096, 0.4, 0.5, 'slat')); // a roll-up door on the west wall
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
