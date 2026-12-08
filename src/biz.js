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
import * as THREE from 'three';
import * as W from './world.js';
import * as ECO from './economy.js';
import { regionSpots } from './spots.js';
import { randomLook } from './character.js';
import { textTexture } from './util.js';
import { forceEvent } from './events.js';
import { bizJob, jobInfo } from './events/biz.js';
import * as PB from './phonebiz.js';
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
const SAFE_KEY = 'tat-biz-safe';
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
  const s = spotById(id);
  if (!s || owned.has(id)) return 'You already own it';
  if (!room()) return `You can run ${MAX_OWN} businesses at most. Close a phone one first`;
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
export const orderLeft = (id) => { const b = owned.get(id); return b && b.order ? Math.ceil(b.order.left) : 0; };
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
  const items = () => [
    { label: `${s.name}`, sub: `${s.T.name} · ${where(s)} · makes about ${fmt(hourly(s.T))} an hour${s.T.front ? ` plus ${fmt(s.T.front)} an hour front income` : ''}`, tag: '', ok: () => false },
    { label: 'Buy this business', sub: 'Paid from your bank first, then cash', tag: fmt(s.T.price), act: () => { const e = buy(s.id); if (e) ctx.prompt(e); else ctx.closeShop(); } },
  ];
  ctx.openShop('For Sale · Lien Street', items(), items);
  return true;
}

// ---------- inside: a room of its own, built out of sight under the street (interiors.js, like the casino) ----------
const SIZE = { club: [20, 16], storage: [20, 14] };
function roomStore(s) {
  return { name: s.name, kind: 'biz', biz: s.id, x: s.x, z: s.z, face: s.h, size: SIZE[s.type] || [16, 12], cooldown: 0, progress: 0, fit: (t) => fitRoom(s, t) };
}
const BOXY = (t, c, sx, sy, sz, x, y, z, solid = true) => { t.box(t.g, c, sx, sy, sz, x, y, z); if (solid) t.cb(x, z, 0, 1, sz / 2, sx / 2, sy + 0.3); };
const glow = (t, c, sx, sy, sz, x, y, z) => t.box(t.g, c, sx, sy, sz, x, y, z, t.basic(c));
// Each type's furniture (room coordinates: the door is on the -z wall, x across); every room has the office desk and
// laptop in the back right corner. Upgrades show: equipment doubles the kit, staff adds workers, security a guard.
function fitRoom(s, t) {
  const b = owned.get(s.id) || { u: 0 }, { w, d } = t, W2 = w / 2, D2 = d / 2, eq = b.u & 1;
  // office corner: desk, laptop (its screen glows), chair, a filing cabinet
  const lx = W2 - 2.2, lz = D2 - 1.4;
  BOXY(t, 0x4e342e, 1.8, 0.76, 0.85, lx, 0.38, lz); glow(t, 0x1e88e5, 0.42, 0.28, 0.03, lx, 0.92, lz + 0.12); t.box(t.g, 0x263238, 0.44, 0.03, 0.3, lx, 0.78, lz - 0.02);
  t.box(t.g, 0x212121, 0.5, 0.5, 0.5, lx, 0.25, lz - 0.9); BOXY(t, 0x78909c, 0.6, 1.3, 0.6, W2 - 0.5, 0.65, D2 - 2.8);
  s.laptop = { x: t.wx(lx, lz - 1.1), z: t.wz(lx, lz - 1.1) };
  t.sign(t.g, s.name.toUpperCase(), Math.min(w - 4, 8), 0.9, 0, 3.3, D2 - 0.2, Math.PI, s.T.color, '#ffffff');
  const rows = eq ? [-3, 0, 3] : [-2, 1.5];
  switch (s.type) {
    case 'wash': for (const z of rows) { for (let i = 0; i < 4; i++) BOXY(t, 0x1565c0, 0.6, 0.9, 0.6, -W2 + 1 + i * 0.8, 0.45, z); BOXY(t, 0xffd23f, 1.4, 1, 0.8, -1, 0.5, z); } break; // barrels of soap and wax, pressure washers
    case 'laundry': for (const z of rows) for (let i = 0; i < 5; i++) { BOXY(t, 0xf5f5f5, 0.8, 1, 0.75, -W2 + 1 + i * 0.9, 0.5, z); t.box(t.g, 0x37474f, 0.45, 0.45, 0.02, -W2 + 1 + i * 0.9, 0.55, z - 0.39); } BOXY(t, 0x8d6e63, 2.4, 0.9, 1, 2, 0.45, 0); break;
    case 'pawn': BOXY(t, 0x6d4c41, 6, 1, 0.8, -1, 0.5, 1); for (let i = 0; i < 5; i++) { BOXY(t, 0x5d4037, 1.2, 2.2, 0.5, -W2 + 1 + i * 1.4, 1.1, D2 - 0.4); t.box(t.g, [0xffd54f, 0x212121, 0xb0bec5, 0x8d6e63, 0xc62828][i], 0.6, 0.4, 0.3, -W2 + 1 + i * 1.4, 1.5, D2 - 0.5); } BOXY(t, 0x424242, 1, 1.4, 1, -W2 + 1, 0.7, -1); break; // counter, shelves of junk, the safe
    case 'tow': for (const z of rows) for (let i = 0; i < 3; i++) BOXY(t, 0x212121, 0.7, 0.9, 0.7, -W2 + 1 + i * 0.9, 0.45, z); BOXY(t, 0x546e7a, 4.2, 1.3, 1.9, 0, 0.65, 0); BOXY(t, 0x8d6e63, 2.5, 0.08, 1.2, 0, 1.4, 0, false); break; // tyre stacks, an impounded car under a tarp
    case 'docs': for (const z of rows) for (let i = 0; i < 3; i++) { BOXY(t, 0x8d6e63, 1.4, 0.76, 0.8, -W2 + 1.5 + i * 2, 0.38, z); glow(t, 0xb3e5fc, 0.5, 0.35, 0.03, -W2 + 1.5 + i * 2, 1, z + 0.2); } BOXY(t, 0x9e9e9e, 1.2, 1.1, 0.8, 2, 0.55, -2); break; // desks with screens, the big printer
    case 'still': for (const z of rows) { BOXY(t, 0xb87333, 1.2, 1.8, 1.2, -3, 0.9, z); t.box(t.g, 0xb87333, 0.15, 0.15, 2, -3, 1.9, z + 0.6); for (let i = 0; i < 3; i++) BOXY(t, 0x6d4c41, 0.7, 1, 0.7, -W2 + 0.8, 0.5, z - 0.8 + i * 0.8); } BOXY(t, 0xd4b26a, 2, 0.6, 1, 2, 0.3, 2); break; // copper stills, barrels, hay
    case 'weed': for (const z of rows) { BOXY(t, 0x5d4037, 8, 0.5, 1.2, -1.5, 0.25, z); for (let i = 0; i < 7; i++) t.box(t.g, 0x2e7d32, 0.7, 0.8, 0.7, -5 + i * 1.15, 0.9, z); glow(t, 0xfff3c4, 8, 0.05, 0.3, -1.5, 3, z); } break; // grow tables under the lamps
    case 'chop': BOXY(t, 0x616161, 0.3, 2.2, 0.3, -2.5, 1.1, -1); BOXY(t, 0x616161, 0.3, 2.2, 0.3, -2.5, 1.1, 2); BOXY(t, 0xc62828, 1.9, 1.2, 4.3, -1, 1.5, 0.5); for (let i = 0; i < (eq ? 5 : 3); i++) BOXY(t, 0x37474f, 1.2, 2.2, 0.5, -W2 + 1 + i * 1.4, 1.1, D2 - 0.4); break; // a car up on the lift, parts racks
    case 'cash': for (const z of rows) { BOXY(t, 0x78909c, 2.4, 1.5, 1.2, -3, 0.75, z); BOXY(t, 0x8d6e63, 1.4, 0.15, 1, 0, 0.6, z, false); for (let i = 0; i < 4; i++) t.box(t.g, 0x4caf50, 0.5, 0.25, 0.3, -0.4 + (i % 2) * 0.6, 0.8 + Math.floor(i / 2) * 0.26, z); } break; // presses, pallets of bills
    case 'vape': BOXY(t, 0x263238, 6, 1, 0.8, -1, 0.5, 1); for (let i = 0; i < 4; i++) { BOXY(t, 0x37474f, 1.3, 2.2, 0.4, -W2 + 1 + i * 1.5, 1.1, D2 - 0.4); glow(t, [0xff4081, 0x7c4dff, 0x18ffff, 0xb2ff59][i], 1.1, 0.05, 0.3, -W2 + 1 + i * 1.5, 1.6, D2 - 0.6); } for (const z of rows) for (let i = 0; i < 4; i++) BOXY(t, 0x8d6e63, 0.6, 0.6, 0.6, -W2 + 1 + i * 0.7, 0.3, z - 3); break; // the counter, lit shelves of flavours, boxes of carts
    case 'loan': for (let i = 0; i < 3; i++) { BOXY(t, 0x5d4037, 1.6, 1.1, 0.7, -4 + i * 2.4, 0.55, 0); glow(t, 0xa5d6a7, 1.4, 0.6, 0.02, -4 + i * 2.4, 1.5, 0.36); } BOXY(t, 0x424242, 1.1, 1.6, 1, -W2 + 1, 0.8, D2 - 1.5); BOXY(t, 0x424242, 1.1, 1.6, 1, -W2 + 2.3, 0.8, D2 - 1.5); for (const z of rows) BOXY(t, 0x795548, 2, 0.75, 0.8, 3, 0.38, z - 2); break; // teller windows, two safes, the collectors' desks
    case 'storage': for (const z of rows) for (let i = 0; i < 4; i++) { BOXY(t, 0x8d6e63, 1.6, 1.4, 1.2, -W2 + 1.5 + i * 2.2, 0.7, z); BOXY(t, 0x6d4c41, 1.4, 0.9, 1, -W2 + 1.5 + i * 2.2, 1.85, z); } BOXY(t, 0xffb300, 1.2, 1.2, 2.4, 3.5, 0.6, -3); break; // crates on crates, a forklift
    case 'club': { // dance floor, bar, DJ booth
      const cols = [0xff4081, 0x40c4ff, 0xffeb3b, 0x69f0ae];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) glow(t, cols[(i + j) % 4], 1.4, 0.04, 1.4, -4.5 + i * 1.5, 0.03, -2 + j * 1.5);
      BOXY(t, 0x3e2418, 0.8, 1.05, 7, -W2 + 1.6, 0.52, 2); BOXY(t, 0x212121, 2.4, 1.1, 1, -2.25, 0.55, D2 - 1.5); glow(t, 0x7c4dff, 2.4, 0.05, 1, -2.25, 1.13, D2 - 1.5);
      break;
    }
  }
  // people working there (more with staff), a guard by the door with security
  const n = 1 + (b.u & 2 ? 2 : 0) + (s.type === 'club' ? 4 : 0);
  for (let i = 0; i < n; i++) t.person(randomLook(), -W2 + 2 + ((i * 2.3) % (w - 5)), -D2 + 4 + ((i * 1.7) % (d - 6)), Math.random() * 6.28, s.type === 'club' ? 'chat' : 'stand');
  if (b.u & 4) t.person([0x8d5524, 0x111111, 0x111111, 0x111111, 8 | 64], W2 - 1.5, -D2 + 1.5, 0, 'stand');
  return {};
}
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
