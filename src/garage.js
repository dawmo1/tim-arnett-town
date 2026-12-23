// Arnett Auto mod shop (Los Santos Customs style: drive in, the camera circles the car, browse with live
// preview, buy with Enter) and the personal garage: the cars you own (saved in the profile's gar), delivered by
// Arnett Auto, sold back, insured (Mostly Mutual) and stored in property garages (property agent: where / storeCar).
import { skey } from './story/mode.js';
import { TYPES, V } from './vehicles.js';
import { applyMods, modsOf, newMods, horn, plateOk, cleanPlate, FINISHES, RIMS, TINTS, HORNS, PALETTE, NEONS, SMOKES, XENONS, spoilerNames, spoilerOk, LIVERY } from './carmods.js';
import { eco, spend, addCash } from './economy.js';
import { priceOf, deliveryOf, sellValue, streetValue, trackerPrice, repairPrice, claimFee, STREET_COOLDOWN } from './carshop.js';
import { hangarSpot } from './planes.js';
import { censor, hateName } from './chatfilter.js';
import { DESIGNS, SLOTS, decalsOk, getDecal, setDecal, cleanDec, priceOf as decalPrice, IMAGE_PRICE, importImage, pruneImages, imageIds, slotOk } from './decals.js';
import { takesNitro } from './nitro.js';
import * as W from './world.js';
import * as fx from './fx.js';
import * as ui from './ui.js';

// main.js fills this: { spawn(ti, color, label) -> v, spawnAt(ti, color, spot, label) -> v, remove(v), scrap(v), vehicles(), myVeh(),
//   player(), repair(v), writeVeh(v), waypoint(x, z), close(), saved() }
let ctx = null;
export function initGarage(c) { ctx = c; }
// a personalised plate (Phase 5 economy, 2026-12-20: a money sink; it was $100). Not counted in the car's sale value (ms)
export const PLATE_PRICE = 50000;
let texter = null; // phone.text (phone.js sets it, so this module doesn't import the phone)
export function setTexter(f) { texter = f; }
const textMe = (from, msg) => (texter ? texter(from, msg) : ui.addFeed(msg));

// ---------- personal garage ----------
// store.cars[i] = { ti, color, name, mods, where?, dead?, ms? }: where = the property garage it lives in (none = Arnett Auto's
// lot), dead = destroyed (Mostly Mutual replaces it for a fee), ms = dollars spent on its mods (half comes back when sold).
// by / bn = the player (uid / name) who destroyed it: they pay the deductible (paytx.js). Kept in this browser only (the
// profile's gar rules don't take them; data() leaves them out and setData() keeps them).
// store.sa = when you last sold Arnett Auto a street car. Room: 12 cars, plus whatever property garages add (up to 40).
const KEY = skey('tat-garage'), BASE = 12, MAX = 40;
let store = { cars: [], sel: 0 }, extra = 0;
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.cars)) store = s; } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ } ctx?.saved?.(); };
export const cap = () => Math.min(MAX, BASE + extra);
// property garages add room (agent B calls this with the total slots of the garages you own)
export function setExtraSlots(n) { extra = Math.max(0, Math.min(MAX - BASE, n | 0)); }
export const full = () => store.cars.length >= cap();
// the saved profile carries the garage too (main.js); the server drops nulls, modsOf() fills them back in.
// New fields only go in when they're used, so a garage without them still passes the older database rules.
export function data() {
  const d = clone(store);
  for (const c of d.cars) {
    const m = c.mods || {};
    if (!m.trans) delete m.trans;
    if (!m.spoiler) delete m.spoiler;
    if (m.dec) m.dec = cleanDec(m.dec);
    if (!m.dec) delete m.dec;
    if (m.paint && (m.paint.p === null || m.paint.p === undefined)) delete m.paint.p;
    if (!c.dead) delete c.dead;
    if (!c.ms) delete c.ms;
    if (!c.where) delete c.where;
    if (!c.dead || !c.by) { delete c.by; delete c.bn; } // (who destroyed it rides in the save: their claim is free)
  }
  if (!d.sa) delete d.sa;
  return d;
}
export function setData(s) {
  if (!s || !Array.isArray(s.cars)) return;
  const cars = s.cars.filter((c) => c && TYPES[c.ti]).slice(0, MAX);
  cars.forEach((c, i) => { const o = store.cars[i]; if (c.dead && !c.by && o && o.dead && o.ti === c.ti && o.by) { c.by = o.by; c.bn = o.bn; } }); // (a save from before the rules took it: this browser's copy)
  // decals this browser has that the loaded save lacks (saved while the database rules didn't take them yet)
  cars.forEach((c, i) => { const o = store.cars[i]; if (c.mods && !c.mods.dec && o && o.ti === c.ti && o.mods?.dec) c.mods.dec = o.mods.dec; });
  store = { cars, sel: Math.max(0, Math.min(cars.length - 1, s.sel | 0)) };
  if (Number.isFinite(s.sa)) store.sa = s.sa;
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ }
}
const clone = (o) => JSON.parse(JSON.stringify(o));
let live = null; // the delivered (or saved-in-the-shop) personal car out in the world
let stale = null; // a personal car you were sitting in when another one of yours came out: put away once you're out of it
let pending = null; // an aircraft or boat waiting at the airport / a marina: { i, x, z, h, kind } (put there once you're close)
const alive = (v) => v && !v.exploded && (v.show || ctx.vehicles().includes(v)); // (show: a car standing in your garage room, property.js)
export const isOut = (i) => alive(live) && live.personal === i;
// the network id of your personal car out in the world (main.js drops any other record of yours: a stale copy)
export const liveId = () => (live && !live.exploded ? live.id : '');
// only one of your cars is ever out (the duplicate-car reports, 2026-12-17): whenever another one becomes the live one,
// the old one goes everywhere (its record too, even streamed out far away), or, if you're sitting in it, as soon as
// you're out of it. Before this a car registered at a shop or driven into a garage left the one that was out behind,
// still yours, so delivering that one again made a second copy of it.
function retire(nu) {
  if (!live || live === nu) return;
  if (live === ctx.myVeh()) stale = live; else ctx.forget(live.id);
}
// main.js: your live car was streamed out far away and its record just built it again (a new object, without
// v.personal): it's still that car of yours, not a stranger's to store or register as another garage car
export function relink(v) {
  if (!live || live === v || live.exploded || !v || v.id !== live.id || ctx.vehicles().includes(live)) return;
  const c = store.cars[live.personal]; if (!c) return;
  v.personal = live.personal; v.keep = true; v.stolenOnce = true; v.mods = clone(c.mods); applyMods(v);
  live = v;
}

// where a car is, for the phone and the websites
let placeName = (id) => id; // property agent: setPlaceNamer((id) => 'Apartment 4, 320 W Kimberly Rd')
export function setPlaceNamer(f) { placeName = f; }
let hangarAt = () => null; // property.js: (id) => the apron spot { x, z, h } of a hangar you own, else null
export function setHangars(f) { hangarAt = f; }
export const inHangar = (c) => !!(c && c.where && hangarAt(c.where));
// the Rock Island Arsenal depot (by the museum on Rodman Ave): where a bought tank waits when it isn't in a hangar
const DEPOT = { x: 3030, z: 662, h: Math.atan2(3857 - 3034, 599 - 622) + Math.PI / 2 };
const pendingText = (P) => (P.hangar ? `outside your hangar at ${placeName(P.hangar)}` : P.kind === 'air' ? 'at Quad City International' : P.kind === 'depot' ? 'at the Rock Island Arsenal depot on Rodman Avenue' : 'at the marina');
function whereText(c, i) {
  if (c.dead) return 'Destroyed · claim it on Mostly Mutual';
  if (isOut(i)) return live === ctx?.myVeh?.() ? "Out · you're driving it" : 'Out on the street · on your map';
  if (pending && pending.i === i) return `Waiting ${pendingText(pending)}`;
  if (inHangar(c)) return `In your hangar at ${placeName(c.where) || 'the airport'}`;
  if (c.where) return `Stored · ${placeName(c.where) || 'your garage'}`;
  const k = deliveryOf(c.ti);
  return k === 'air' ? 'Airport · Quad City International' : k === 'boat' ? 'Marina · ready to launch' : k === 'depot' ? 'Depot · Rock Island Arsenal' : 'Arnett Auto lot · call for delivery';
}
// what the phone says once vehicle i has been sent for (garage.deliver)
export function waitNote(i) {
  const c = store.cars[i]; if (!c) return '';
  return pending && pending.i === i ? `Your ${c.name} is waiting ${pendingText(pending)}. Follow the GPS.` : `Your ${c.name} is on the way. Follow the GPS.`;
}
// your own name for a car (Dain 2026-12-23): it takes the place of the model's name in the record, which the save already
// has room for; the car market and trades go by the model again. '' = back to the model's name. Returns why not, or ''.
export const NAME_MAX = 20;
const custom = (c) => !!(c && c.name && TYPES[c.ti] && c.name !== TYPES[c.ti].name);
export function rename(i, text) {
  const c = store.cars[i]; if (!c) return "That car isn't in your garage";
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length > NAME_MAX) return `${NAME_MAX} characters at most`;
  if (/[^A-Za-z0-9 '.!?#-]/.test(t)) return 'Letters, numbers and simple punctuation only';
  if (t && (censor(t) !== t || hateName(t))) return "That name isn't allowed";
  c.name = t || TYPES[c.ti].name;
  if (live && live.personal === i) live.nick = custom(c) ? c.name : '';
  save(); return '';
}
export const cars = () => store.cars.map((c, i) => ({ i, name: c.name, ti: c.ti, color: c.color, selected: i === store.sel, where: c.where || '', dead: !!c.dead, out: isOut(i), driving: isOut(i) && live === ctx?.myVeh?.(), place: (custom(c) ? TYPES[c.ti].name + ' · ' : '') + whereText(c, i), named: custom(c), value: sellValue(c), fee: claimFee(c.ti), by: (c.dead && c.by) || '', byName: (c.dead && c.bn) || '', kind: deliveryOf(c.ti), hangar: inHangar(c), mods: c.mods }));
// add a vehicle to the garage (dealership websites): TYPES index, 'Sports car' or 'SPORTS'. Returns its slot, or -1 when full.
export function addCar(type, color = 0xc62828, opt = {}) {
  const ti = typeof type === 'number' ? type : V[String(type).toUpperCase()] ?? TYPES.findIndex((t) => t.name.toLowerCase() === String(type).toLowerCase());
  if (!TYPES[ti] || full()) return -1;
  const rec = { ti, color, name: TYPES[ti].name, mods: newMods({ color }) };
  if (opt.finish) rec.mods.paint.f = opt.finish; // (the surplus dealer's trucks and helicopter come in matte)
  if (opt.where) rec.where = String(opt.where).slice(0, 24);
  store.sel = store.cars.push(rec) - 1;
  save();
  return store.sel;
}
// bring a saved vehicle round (one out at a time): road vehicles to the nearest street, aircraft to the airport apron,
// boats to the nearest marina. Returns the vehicle, 'waiting' for an aircraft / boat, or null.
export function deliver(i = store.sel) {
  const c = store.cars[i]; if (!c || !ctx) { ui.addFeed('No personal vehicle yet: buy one online or get a tracker at Arnett Auto'); return null; }
  if (c.dead) { ui.addFeed(`Your ${c.name} was destroyed: claim it on Mostly Mutual first`); return null; }
  store.sel = i; save();
  if (alive(live) && live.personal === i && live === ctx.myVeh()) return live;
  const mv = ctx.myVeh(); // (you're sitting in this very car, an older live one: it's the one out again, not a second copy)
  if (mv && mv.personal === i && !mv.exploded) { if (stale === mv) stale = null; pending = null; return setup(mv, i); }
  if (alive(live) && live !== ctx.myVeh() && !live.driver) { ctx.remove(live); live = null; }
  const kind = deliveryOf(c.ti), hg = inHangar(c) ? hangarAt(c.where) : null;
  if (kind !== 'road' || hg) {
    // kept in a hangar of yours: it rolls out onto the apron there; otherwise aircraft wait at the airport, the tank at
    // the Arsenal depot, boats at the nearest marina
    const sp = hg || (kind === 'air' ? hangarSpot(0, TYPES[c.ti]) : kind === 'depot' ? DEPOT : dockSpot());
    if (!sp) { ui.addFeed('Nowhere to drop it off yet'); return null; }
    pending = { i, kind, ...sp, hangar: hg ? c.where : '' };
    ctx.waypoint(sp.x, sp.z);
    ui.addFeed(`Your ${c.name} is waiting ${pendingText(pending)} (follow the GPS)`);
    return 'waiting';
  }
  pending = null;
  return setup(ctx.spawn(c.ti, c.color, `personal ${c.name}`), i);
}
function setup(v, i) {
  const c = store.cars[i];
  // only one of your cars is ever out: the old one goes everywhere, even when it's streamed out far away (left in the
  // room's records, it came back as a street car you could fit a tracker to or sell again: the dupe Dain found)
  retire(v);
  if (stale === v) stale = null;
  v.mods = clone(c.mods); v.nick = custom(c) ? c.name : ''; v.personal = i; v.keep = true; v.stolenOnce = true;
  applyMods(v); ctx.writeVeh(v); // (its record again, now with the mods: everyone sees your custom car)
  return (live = v);
}
// property agent: put a stored car out at an exact spot ({ x, z, h, y? }, e.g. its own garage). Returns the vehicle or null.
export function spawnAt(i, sp) {
  const c = store.cars[i]; if (!c || c.dead || !ctx) return null;
  if (isOut(i)) return live;
  if (alive(live) && live !== ctx.myVeh() && !live.driver) ctx.remove(live);
  pending = null; store.sel = i; save();
  return setup(ctx.spawnAt(c.ti, c.color, sp, `personal ${c.name}`), i);
}
// the marinas bought boats are tied up at (Davenport's riverfront, Bettendorf): the nearest one
const MARINAS = [[-60, 470], [2605, -561]];
function dockSpot() {
  const p = ctx.player ? ctx.player() : { x: 0, z: 0 }, d = (m) => Math.hypot(m[0] - p.x, m[1] - p.z);
  const [x, z] = MARINAS.reduce((a, b) => (d(b) < d(a) ? b : a));
  return { x, z, h: Math.PI / 2 };
}
// open water just off a marina (its ground is loaded by then): the first water from the dock, then a little further out
function waterNear(x, z) {
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let d = 0; d < 400; d += 4) {
    if (W.isLand(x + dx * d, z + dz * d)) continue;
    for (const [a, b] of [[12, 12], [12, 20], [-12, 20], [0, 28]]) { const px = x + dx * (d + b) + dz * a, pz = z + dz * (d + b) + dx * a; if (!W.isLand(px, pz)) return { x: px, z: pz }; }
    break;
  }
  return null;
}
// every 0.1 s from main.js: a waiting aircraft / boat appears once you're close; a destroyed personal car is marked
export function tick(px, pz) {
  if (!ctx) return;
  if (stale && stale !== ctx.myVeh()) { const o = stale; stale = null; if (o !== live) ctx.forget(o.id); } // (out of the old one now)
  if (live && live.exploded && live.personal !== undefined) {
    const c = store.cars[live.personal];
    if (c && !c.dead) {
      const by = ctx.destroyer?.(live); // another player who wrecked it: they pay the deductible
      c.dead = 1; if (by) { c.by = by.uid; c.bn = by.name; } save();
      textMe('Mostly Mutual', by ? `Your ${c.name} was destroyed by ${by.name}, so they pay the deductible. File a claim at mostlymutual.com: it's free.` : `Your ${c.name} was destroyed. File a claim at mostlymutual.com to replace it for a fee.`);
    }
    live = null;
  }
  if (!pending || Math.hypot(pending.x - px, pending.z - pz) > 420 || !W.tiles.has(`${Math.floor(pending.x / 200)}_${Math.floor(pending.z / 200)}`)) return;
  const P = pending, c = store.cars[P.i]; pending = null;
  if (!c || c.dead) return;
  let sp = { x: P.x, z: P.z, h: P.h };
  if (P.kind === 'boat') { const w = waterNear(P.x, P.z); if (!w) { ui.addFeed("No space at the marina. Try again later"); return; } sp = { ...w, h: P.h, y: W.WATER_Y - 0.35 }; }
  const v = setup(ctx.spawnAt(c.ti, c.color, sp, `personal ${c.name}`), P.i);
  ctx.waypoint(v.x, v.z);
}
// make the car you're in one of yours (tracker at Arnett Auto; a property garage stores it); keeps its mods
function remember(v, where) {
  const old = v.personal !== undefined ? store.cars[v.personal] : null;
  const rec = { ...(old || {}), ti: v.ti, color: v.color, name: old && custom(old) ? old.name : v.T.name, mods: clone(modsOf(v)) };
  if (!old && v.modSpent) rec.ms = Math.round(v.modSpent);
  if (!old) rec.sc = 1; // (off the street, not bought: sells for the street price, carshop.js sellValue)
  if (where !== undefined) { if (where) rec.where = String(where).slice(0, 24); else delete rec.where; }
  if (old) store.cars[v.personal] = rec;
  else if (!full()) v.personal = store.cars.push(rec) - 1;
  else return false;
  retire(v); if (stale === v) stale = null;
  store.sel = v.personal; v.stolenOnce = true; v.keep = true; live = v; save();
  ctx.writeVeh?.(v); // (its record now says it's ours at once, not only once it next moves)
  return true;
}
// property agent: park the car you drove in into a property's garage (it leaves the street). Returns its slot or -1.
export function storeCar(v, where) {
  if (!v || !TYPES[v.ti] || v.T.police || (v.T.mil && v.personal === undefined)) return -1; // (your own jet or tank may go in a hangar)
  if (!remember(v, where || '')) return -1;
  const i = v.personal; live = null; ctx.scrap(v);
  return i;
}
// the cars kept in one property's garage (to draw them there)
export const carsAt = (where) => store.cars.map((c, i) => ({ ...c, i })).filter((c) => c.where === where && !c.dead && !isOut(c.i));
// property agent: a sold place's cars go back to Arnett Auto's lot. Returns how many moved.
export function evict(where) { let n = 0; for (const c of store.cars) if (where && c.where === where) { delete c.where; n++; } if (n) save(); return n; }
// sell car i (the phone's Arnett Auto page, the mod shop): 40% of the list price plus 40% of its mods (a car off the street: the street price plus 40% of its mods). Returns the money, 0 if none.
export function sellCar(i, pay = (n, why) => addCash(n, why)) {
  if (store.cars[i]?.dead) return 0; // (a wreck: claim it first, review ECO-17)
  const c = takeCar(i); if (!c) return 0;
  const val = sellValue(c);
  if (val) pay(val, `sold your ${c.name}`);
  return val;
}
// take car i out of the garage for good (sold, or put up on the player car market: carmkt.js). Returns its record.
export function takeCar(i) {
  const c = store.cars[i]; if (!c) return null;
  if (isOut(i)) { const v = live; live = null; if (v === ctx.myVeh()) ctx.scrap(v); else if (!v.driver) ctx.remove(v); else ctx.forget(v.id); }
  else if (live && live.personal === i) { ctx.forget(live.id); live = null; } // (out but streamed away: its record goes too)
  else if (live && live.personal > i && !ctx.vehicles().includes(live)) live.personal--;
  if (pending && pending.i === i) pending = null; else if (pending && pending.i > i) pending.i--;
  store.cars.splice(i, 1);
  for (const v of ctx.vehicles()) if (v.personal !== undefined && v.personal >= i) v.personal = v.personal === i ? undefined : v.personal - 1;
  store.sel = Math.max(0, Math.min(store.cars.length - 1, store.sel > i ? store.sel - 1 : store.sel));
  save();
  return c;
}
// the player car market (carmkt.js): the record of car i as it is now (to find it again after a wait: slotOf), and a
// bought or returned car into the garage (already checked for room: it may go over the property slots, never over 40)
export const recAt = (i) => store.cars[i] || null;
export const slotOf = (rec) => store.cars.indexOf(rec);
export const isWaiting = (i) => !!(pending && pending.i === i);
export function putCar(rec) {
  if (!rec || !TYPES[rec.ti] || store.cars.length >= MAX) return -1;
  store.sel = store.cars.push(clone(rec)) - 1;
  save();
  return store.sel;
}
// Mostly Mutual: a destroyed car comes back (the caller takes the fee). True when there was something to claim.
// the mod shop in your own garage (property.js) customises the stored car itself
export function setMods(i, mods) { const c = store.cars[i]; if (!c || !mods) return; c.mods = clone(mods); if (mods.paint?.c1 != null) c.color = mods.paint.c1; save(); }
export function claim(i) { const c = store.cars[i]; if (!c || !c.dead) return false; delete c.dead; delete c.by; delete c.bn; store.sel = i; save(); return true; }
// each shop buys one street car every 15 minutes: ms until this one will again
// when each shop last bought a street car from you (by shop name, this browser; store.sa is the last sale anywhere, saved)
const SOLD_KEY = skey('tat-shopsold');
let soldAt = {}; try { soldAt = JSON.parse(localStorage.getItem(SOLD_KEY) || '{}') || {}; } catch { /* private mode */ }
export const streetReadyIn = (shop = 'Arnett Auto') => Math.max(0, (+soldAt[shop] || 0) + STREET_COOLDOWN - Date.now());
function soldHere(shop) { soldAt[shop] = Date.now(); for (const k in soldAt) if (Date.now() - soldAt[k] > STREET_COOLDOWN) delete soldAt[k]; soldAt[shop] = Date.now(); try { localStorage.setItem(SOLD_KEY, JSON.stringify(soldAt)); } catch { /* ignore */ } }
// map / minimap: your personal car while it's out and you aren't in it, and where a bought aircraft / boat waits
export function blips() {
  const b = alive(live) && live !== ctx.myVeh() ? [{ x: live.x, z: live.z, type: 'car', name: live.nick || `Personal ${live.T.name}` }] : [];
  if (pending) b.push({ x: pending.x, z: pending.z, type: 'car', name: `Your ${store.cars[pending.i]?.name || 'vehicle'}` });
  return b;
}

// ---------- the mod shop menu ----------
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const put = (o, p, val) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = val; };
// one option: sets mods[path] = val; installed when it already is
const opt = (label, path, val, price, extra = {}) => ({ label, path, val, price, ...extra });
const levels = (path, names, prices, info) => names.map((n, i) => opt(n, path, i, prices[i], { info }));
const swatch = (c) => `<i class="sw" style="background:#${c.toString(16).padStart(6, '0')}"></i>`;
// a street car that isn't yours yet (Dain, 2026-12-14): register it or sell it, no mods until it's registered
// (every car that isn't yours or another player's: types with no registration price can only be sold)
// (and never another player's: their record's owner, or a car that came out of their garage, its id made from their uid;
// Dain 2026-12-14, "make it so people can't sell other people's cars")
// (v.show: a car standing in your own garage or hangar, property.js: yours, though it isn't out on the street)
export const street = (v) => !mine(v) && !v.owned && !v.show && !v.owner && !ctx?.othersCar?.(v); // (v.owned: Flynn's Escape in story mode)
// the mods a vehicle can take (Dain, 2026-12-17: "add it so people can mod semis, tanks, and jets"): military hardware
// has no wheels, glass, plate or lamps to change, so it gets a livery (its factory paint or a custom one), the engine and
// armor; a jet doesn't honk. Big hardware costs more to work on (k: the price multiplier).
function menu(v) {
  if (street(v)) return ownRows(v);
  const T = v.T, bike = T.bike, mil = !!T.mil, jet = !!T.jet, glass = !!v.mesh?.userData?.parts?.glass;
  const k = mil ? 6 : T.len > 6.5 && T.truck ? 2 : 1, px = (n) => Math.round((n * k) / 10) * 10;
  const lv = mil ? [[LIVERY, 1]] : null; // (a colour bought for the jet or tank also switches it to a custom livery)
  const paintRow = (label, path, val, price) => opt(label, path, val, price, lv ? { also: lv } : {});
  const cats = [
    { label: v.repairMul ? `Repair (${Math.round((1 - v.repairMul) * 100)}% off)` : 'Repair', price: Math.max(10, Math.round(repairPrice(v) * (v.repairMul || 1) / 10) * 10), info: v.repairMul ? "Fix the body, engine, tires and glass: Tim's friend knocks some off" : 'Fix the body, engine, tires and glass (the price goes by the damage)', no: 'Nothing to repair', ok: () => v.hp < v.T.hp || v.flat || v.dz.f + v.dz.b + v.dz.l + v.dz.r > 0, act: () => ctx.repair(v) },
    { label: 'Respray', view: 'orbit', items: [
      mil && { label: 'Livery', items: [opt('Factory livery', LIVERY, 0, 0, { info: 'The paint it left the factory in' }), opt('Custom paint', LIVERY, 1, px(100), { info: 'The colours chosen below' })] },
      { label: 'Primary colour', items: PALETTE.map(([n, c]) => paintRow(swatch(c) + n, 'paint.c1', c, px(100))) },
      { label: 'Secondary colour', items: [paintRow('Factory', 'paint.c2', null, 0), ...PALETTE.map(([n, c]) => paintRow(swatch(c) + n, 'paint.c2', c, px(80)))], info: mil ? 'The darker panels' : 'Stripes, roof and trim on cars that have them' },
      { label: 'Finish', items: FINISHES.map((n, i) => paintRow(n, 'paint.f', i, px([0, 150, 250, 400, 1500][i]))) },
      { label: 'Pearlescent', items: [paintRow('None', 'paint.p', null, 0), ...PALETTE.map(([n, c]) => paintRow(swatch(c) + n, 'paint.p', c, px(200)))], info: 'A shimmer of a second colour over gloss, metallic and pearl paint' },
    ].filter(Boolean) },
    !mil && { label: 'Wheels', view: 'side', items: [
      { label: 'Rim style', items: RIMS.map((n, i) => opt(n, 'rims.s', i, [0, 300, 350, 450, 500, 550, 400, 600, 150, 700, 650, 500][i])) },
      { label: 'Rim colour', items: [opt('Chrome', 'rims.c', null, 0), ...PALETTE.map(([n, c]) => opt(swatch(c) + n, 'rims.c', c, 120))] },
      opt('Bulletproof tires', 'bp', 1, 500, { info: 'Resist gunfire and spike strips' }),
    ] },
    !bike && glass && !mil && { label: 'Windows', items: TINTS.map((n, i) => opt(n, 'tint', i, [0, 100, 200, 350, 250, 250, 250, 500][i])) },
    !bike && !mil && { label: 'Neon kits', view: 'low', items: [opt('None', 'neon', null, 0), ...NEONS.map(([n, c]) => opt(swatch(c) + n, 'neon', c, 500))] },
    !v.T.boat && !mil && { label: 'Tyre smoke', view: 'side', items: [opt('Stock (white)', 'smoke', null, 0), ...SMOKES.map(([n, c]) => opt(swatch(c) + n, 'smoke', c, 350))], info: 'The colour of the smoke off a burnout or a slide' },
    !v.T.boat && !mil && { label: 'Headlights', view: 'front', items: [opt('Stock', 'xenon', null, 0), ...XENONS.map(([n, c]) => opt(swatch(c) + n, 'xenon', c, 400))], info: 'Headlight colour' },
    decalsOk(v.T) && [...'whrtd'].some((s) => slotOk(v, s)) && { label: 'Decals', view: 'orbit', items: decalMenu(v), info: 'Vinyl stickers and liveries, or a picture of your own' },
    spoilerOk(v.T) && v.mesh.userData.parts?.model && { label: 'Spoilers', view: 'rear', items: spoilerNames(v.T).map((n, i) => opt(n, 'spoiler', i, [0, 400, 1100, 1600][i], { info: 'Slightly more cornering grip' })) },
    !jet && { label: 'Horns', items: HORNS.map((n, i) => opt(n, 'horn', i, [0, 150, 250, 300, 400, 500][i], { horn: i, info: 'H to honk while driving' })) },
    !mil && { label: 'Plate', view: 'rear', items: [{ label: 'Personalised plate', plate: true, price: PLATE_PRICE, info: 'Your own text on the plate, up to 8 letters, numbers and spaces. Everyone sees it' }, opt('Standard (TIM 2026)', 'plate', '', 0)] },
    { label: 'Engine', items: levels('engine', jet ? ['Stock', 'Engine tune, Level 1', 'Engine tune, Level 2', 'Engine tune, Level 3', 'Engine tune, Level 4'] : ['Stock', 'EMS Upgrade, Level 1', 'EMS Upgrade, Level 2', 'EMS Upgrade, Level 3', 'EMS Upgrade, Level 4'], [0, 500, 1200, 2500, 4500].map(px), jet ? 'More thrust: quicker off the runway, a higher top speed' : 'Acceleration and top speed') },
    !mil && { label: 'Brakes', items: levels('brakes', ['Stock', 'Street brakes', 'Sport brakes', 'Race brakes'], [0, 300, 700, 1400].map(px), 'Stop shorter') },
    !mil && { label: 'Transmission', items: levels('trans', ['Stock', 'Street transmission', 'Sport transmission', 'Race transmission'], [0, 600, 1300, 2600].map(px), 'Faster acceleration') },
    !mil && { label: 'Suspension', view: 'side', items: levels('suspension', ['Stock', 'Lowered', 'Street', 'Sport'], [0, 250, 600, 1100].map(px), 'Lower ride, more grip, less body roll') },
    !mil && { label: 'Turbo', items: [opt('None', 'turbo', 0, 0), opt('Turbo tuning', 'turbo', 1, px(2000), { info: 'Much harder acceleration' })] },
    takesNitro(T) && { label: 'Nitro', items: [opt('None', 'nitro', 0, 0), opt('Nitro kit', 'nitro', 2, px(1500), { info: 'Hold Shift for about 3 seconds of push. The tank refills by itself' }), opt('Big nitro tank', 'nitro', 1, px(2800), { info: 'The same kit with a tank that lasts twice as long' })] },
    { label: 'Armor', items: levels('armor', ['None', 'Armor upgrade 20%', 'Armor upgrade 40%', 'Armor upgrade 60%', 'Armor upgrade 80%', 'Armor upgrade 100%'], [0, 500, 1000, 1800, 2800, 4000].map(px), 'Takes less damage (100% = half)') },
    ...(v.show ? [] : ownRows(v)), // (a car standing in your garage: sold from the phone, not from here)
  ];
  return cats.filter((c) => c && (!T.liner || /^(Repair|Engine|Armor|Register|Sell|Give)/.test(c.label)));
}
// Decals (decals.js): a list per place on the car, then a colour where the design takes one; Custom image picks a file
const DECAL_VIEW = { w: 'orbit', h: 'front', r: 'top', t: 'rear', d: 'side' };
function decalMenu(v) {
  const slots = Object.entries(SLOTS).filter(([s]) => slotOk(v, s));
  const rows = slots.map(([s, label]) => ({ label, view: DECAL_VIEW[s], items: [
    { label: 'None', dec: [s, ''], price: 0 },
    ...DESIGNS.filter((d) => d.slots.includes(s)).map((d) => {
      const price = decalPrice(d, s);
      return d.colour ? { label: d.name, info: `$${price.toLocaleString('en-US')}`, items: PALETTE.map(([n, c], i) => ({ label: swatch(c) + n, dec: [s, d.id + i.toString(16)], price })) } : { label: d.name, dec: [s, d.id + '0'], price };
    }),
  ] }));
  const note = 'Other players see your picture too (a smaller copy is kept online)';
  rows.push({ label: 'Custom image', info: note, items: slots.map(([s, label]) => {
    const apply = { label: 'Apply this image', dec: [s, null], price: IMAGE_PRICE[s], ok: () => !!apply.dec[1], no: 'Choose an image file first', info: note };
    return { label, view: DECAL_VIEW[s], info: note, items: [
      { label: 'Choose an image file…', pick: { s, apply }, info: (s === 'w' ? 'PNG, JPEG, WebP or GIF up to 10 MB, cut to fit both sides and the top. ' : 'PNG, JPEG, WebP or GIF up to 10 MB (transparent PNGs work as stickers). ') + note },
      apply,
      { label: 'Remove', dec: [s, ''], price: 0 },
    ] };
  }) });
  return rows;
}
// the file picker (a click or Enter in the menu opens it); the picture is previewed on the car before you pay
let filePick = null;
// before every upload: the player agrees to the image rules (I agree opens the file picker, Cancel doesn't)
const CONSENT = 'Only upload images you have the right to use. No offensive, sexual, hateful or otherwise inappropriate pictures. Other players will see it on your car, and admins can remove it.';
function consent(ok) {
  const box = document.createElement('div'); box.id = 'lscConsent';
  box.innerHTML = `<div class="shopCard"><div class="shopSub"><span>Custom image</span></div><p></p><div class="row"><button data-k="ok">I agree</button><button data-k="no">Cancel</button></div></div>`;
  box.querySelector('p').textContent = CONSENT;
  const done = (yes) => { box.remove(); if (S) S.consent = null; if (yes && S) ok(); };
  box.addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k) done(k === 'ok'); });
  root.append(box);
  S.consent = done;
}
function pickImage(it) { consent(() => openPicker(it)); }
function openPicker(it) {
  if (!filePick) { filePick = document.createElement('input'); filePick.type = 'file'; filePick.accept = 'image/png,image/jpeg,image/webp,image/gif'; filePick.hidden = true; document.body.append(filePick); }
  filePick.value = '';
  filePick.onchange = async () => {
    const f = filePick.files && filePick.files[0]; if (!f || !S) return;
    try {
      const id = await importImage(f, it.pick.s === 'w');
      if (!S) return;
      it.pick.apply.dec[1] = 'U' + id;
      const T = top(), i = T.items.indexOf(it.pick.apply);
      if (i >= 0) T.sel = i;
      preview(); render();
    } catch (e) { ui.flashPrompt(e.message || "That image couldn't be used"); }
  };
  filePick.click();
}

// the last rows: sell your own car, or for a street car a tracker (it becomes yours) or a no-questions sale
const mine = (v) => v.personal !== undefined && !!store.cars[v.personal];
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
function ownRows(v) {
  if (mine(v)) {
    const val = sellValue(store.cars[v.personal]);
    return [{ label: 'Sell vehicle', info: store.cars[v.personal].sc ? `It came off the street, so Arnett Auto pays the street price plus 40% of what its mods cost: $${val.toLocaleString('en-US')}` : `Arnett Auto pays 40% of the list price plus 40% of what its mods cost: $${val.toLocaleString('en-US')}`, items: [
      { label: 'Confirm sale', gain: val, info: 'Removes it from your garage', act: () => sellHere(v, () => sellCar(v.personal)) },
    ] }];
  }
  const tp = trackerPrice(v.ti), sv = streetValue(v.ti);
  if (v.owner || ctx?.othersCar?.(v)) return []; // another player's own car: Arnett Auto won't buy it or put it in your name
  if (!tp || !sv || v.T.police || v.T.mil || v.T.plane || v.T.siren) return [{ label: 'No work on this one', info: "This shop won't register, buy or mod this vehicle", ok: () => false, no: "This shop won't touch it", act: () => {} }];
  const shop = S?.o?.name || 'Arnett Auto', wait = streetReadyIn(shop);
  return [
    { label: 'Register vehicle', price: tp, info: `Puts this ${v.T.name.toLowerCase()} in your name: tracker and insurance by Mostly Mutual (priced by the kind of vehicle), it joins your garage, and the mod shop opens up for it`, no: `Your garage is full (${cap()} cars)`, ok: () => !full(), act: () => { remember(v); ui.flashPrompt('Registered: it\'s in your garage, mods are open'); } },
    { label: 'Sell vehicle', info: wait ? `${shop} has bought a car already: come back in ${mmss(wait)}` : `${shop} buys one street car every 15 minutes: $${sv.toLocaleString('en-US')}`, items: [
      { label: 'Confirm sale', gain: sv, info: `${shop} buys it for cash`, no: 'Come back later', ok: () => !streetReadyIn(shop), act: () => sellHere(v, () => { store.sa = Date.now(); soldHere(shop); save(); addCash(sv, `sold a ${v.T.name}`); return sv; }) },
    ] },
  ];
}
// a sale in the shop: out of the menu, out of the car, the car's gone
function sellHere(v, sell) {
  closeModShop();
  const n = sell();
  if (!n) return;
  if (alive(v)) ctx.scrap(v);
  fx.soundCash(); ui.setCash(eco.cash);
  ui.announce('VEHICLE SOLD', `+$${n.toLocaleString('en-US')}`, '#7cf29a');
}

let S = null; // { v, saved mods, stack: [{ title, items, sel, view }], yaw, el }
let root = null;
function dom() {
  if (root) return root;
  const css = document.createElement('style');
  css.textContent = `#lsc{position:absolute;inset:0;z-index:3;pointer-events:auto;padding:8vh 3vw;background:linear-gradient(90deg,rgba(0,0,0,.4),rgba(0,0,0,0) 50%)}
#lsc h2{background:linear-gradient(125deg,#1d5c9e,#0b2240 70%)}
#lscItems{list-style:none;margin:0;padding:0;display:grid;max-height:52vh;overflow:auto;font:500 19px/1.2 var(--hud)}
#lscItems li{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:8px 14px;background:var(--box);color:#fff;cursor:pointer}
#lscItems li.sel{background:#fff;color:#000}#lscItems li.off{color:rgba(255,255,255,.4)}#lscItems li.sel.off{color:rgba(0,0,0,.45)}
#lscItems .price{font-weight:600;color:#72c472;font-variant-numeric:tabular-nums}#lscItems li.sel .price{color:#1f7a2a}
#lscItems .sw{display:inline-block;width:13px;height:13px;margin-right:9px;vertical-align:-1px;border:1px solid rgba(255,255,255,.7)}
#lscItems input{font:inherit;width:100%;border:0;background:transparent;color:inherit;text-transform:uppercase;outline:none}
#lscInfo{padding:7px 14px;background:rgba(0,0,0,.85);border-top:2px solid rgba(255,255,255,.15);font:500 16px/1.3 var(--hud);color:rgba(255,255,255,.8);min-height:1.3em}
#lscConsent{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);z-index:2}
#lscConsent .shopCard{width:min(460px,90vw);background:rgba(0,0,0,.92);border-top:3px solid #fff}
#lscConsent p{margin:0;padding:14px 16px;font:500 18px/1.35 var(--hud);color:#fff}
#lscConsent .row{display:flex;gap:8px;padding:0 16px 14px}
#lscConsent button{flex:1;padding:9px 0;border:0;font:600 18px var(--hud);cursor:pointer;background:var(--box);color:#fff}
#lscConsent button[data-k=ok]{background:#fff;color:#000}
body.lscOn #crosshair,body.lscOn #weaponBox,body.lscOn #bottomleft{visibility:hidden}
#lscKeys{padding:5px 14px;font:500 14px var(--hud);color:rgba(255,255,255,.6);text-shadow:0 1px 2px #000}`;
  document.head.append(css);
  root = document.createElement('div'); root.id = 'lsc'; root.hidden = true;
  root.innerHTML = '<div class="shopCard"><h2>Arnett Auto</h2><div class="shopSub"><span id="lscCat"></span><b id="lscCount"></b></div><ul id="lscItems"></ul><div id="lscInfo"></div><div id="lscKeys">↑↓ Browse · Enter Buy · Backspace Back · Esc Leave</div></div>';
  (document.getElementById('shop')?.parentNode || document.body).append(root);
  root.querySelector('#lscItems').addEventListener('pointerover', (e) => { const li = e.target.closest('li'); if (li && S) move(+li.dataset.i - top().sel); });
  root.querySelector('#lscItems').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && S && !e.target.matches('input')) { move(+li.dataset.i - top().sel); choose(); } });
  return root;
}
const top = () => S.stack[S.stack.length - 1];
const same = (path, val) => JSON.stringify(get(S.saved, path) ?? null) === JSON.stringify(val ?? null);
// it.also: more [path, value] pairs the option sets with its own (a jet's or tank's colour also makes its livery custom)
const installed = (it) => (it.items && it.items[0]?.dec ? it.items.some(installed) : it.dec ? it.dec[1] !== null && getDecal(S.saved.dec, it.dec[0]) === it.dec[1] : it.path && same(it.path, it.val) && (!it.also || it.also.every(([p, x]) => same(p, x))));
const setOpt = (m, it) => { put(m, it.path, it.val); for (const [p, x] of it.also || []) put(m, p, x); };
function render() {
  const T = top(), ul = root.querySelector('#lscItems');
  root.querySelector('#lscCat').textContent = T.title;
  root.querySelector('#lscCount').textContent = `${T.sel + 1} / ${T.items.length}`;
  ul.innerHTML = '';
  T.items.forEach((it, i) => {
    const li = document.createElement('li'); li.dataset.i = i;
    if (i === T.sel) li.className = 'sel';
    if ((it.price !== undefined || it.gain) && !installed(it) && (eco.cash < (it.price || 0) || (it.ok && !it.ok()))) li.classList.add('off');
    const right = it.items ? '›' : it.gain ? `+$${it.gain.toLocaleString('en-US')}` : installed(it) ? '✔' : it.price ? `$${it.price.toLocaleString('en-US')}` : it.act ? '' : 'Free';
    li.innerHTML = `<span>${it.label}</span><span class="price">${right}</span>`;
    ul.append(li);
  });
  ul.children[T.sel]?.scrollIntoView({ block: 'nearest' });
  const it = T.items[T.sel], short = it && it.price > eco.cash && !installed(it) ? ` · need $${(it.price - eco.cash).toLocaleString('en-US')} more` : '';
  root.querySelector('#lscInfo').textContent = ((it && it.info) || T.info || '') + short;
}
// live preview: whatever row is highlighted is shown on the car until you back out
function preview() {
  const it = top().items[top().sel], m = clone(S.saved);
  if (it && it.path) setOpt(m, it);
  if (it && it.dec && it.dec[1] !== null) m.dec = setDecal(m.dec, it.dec[0], it.dec[1]);
  S.v.mods = m; applyMods(S.v);
  if (it && it.horn !== undefined) horn(S.v, 0, it.horn);
}
function move(d) { const T = top(); if (!d) return; T.sel = (T.sel + d + T.items.length) % T.items.length; preview(); render(); }
function buy(it, after) {
  if (it.ok && !it.ok()) { if (it.no) ui.flashPrompt(it.no); return; }
  if (it.price && !spend(it.price)) { ui.flashPrompt(`Not enough cash (need $${(it.price - eco.cash).toLocaleString('en-US')} more)`); return; }
  if (it.price) { fx.soundCash(); ui.setCash(eco.cash); if (it.path || it.dec) S.v.modSpent = (S.v.modSpent || 0) + it.price; }
  if (it.price && (it.path || it.dec) && mine(S.v)) store.cars[S.v.personal].ms = (store.cars[S.v.personal].ms || 0) + it.price;
  after();
  if (!S) return; // (sold: the shop is closed)
  S.o?.bought?.(it);
  if (it.price) S.stack[0].items = menu(S.v); // (the sale price counts what you just spent)
  S.saved = clone(modsOf(S.v));
  if (S.v.personal !== undefined && S.v === live) remember(S.v); // your personal car keeps its mods
  ctx.writeVeh(S.v);
  render();
}
function choose() {
  const T = top(), it = T.items[T.sel]; if (!it) return;
  if (it.items) { S.stack.push({ title: it.label.replace(/<[^>]+>/g, ''), items: it.items, sel: Math.max(0, it.items.findIndex(installed)), view: it.view || T.view, info: it.info }); preview(); render(); return; }
  if (it.act) { const v = S.v; buy(it, it.act); if (S) { S.stack = [{ ...S.stack[0], items: menu(v) }]; render(); } return; }
  if (it.plate) { plateInput(it); return; }
  if (it.pick) { pickImage(it); return; }
  if (installed(it)) return;
  if (it.dec) { buy(it, () => { const m = modsOf(S.v); m.dec = setDecal(m.dec, it.dec[0], it.dec[1]); applyMods(S.v); }); return; }
  buy(it, () => { setOpt(modsOf(S.v), it); applyMods(S.v); });
}
function plateInput(it) {
  const li = root.querySelector('#lscItems').children[top().sel];
  li.firstChild.innerHTML = '<input maxlength="8" placeholder="TYPE YOUR PLATE">';
  const inp = li.querySelector('input'); inp.value = S.saved.plate || ''; inp.focus();
  const show = () => { S.v.mods = clone(S.saved); S.v.mods.plate = cleanPlate(inp.value); applyMods(S.v); };
  inp.addEventListener('input', show);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation(); // keep typing out of the game's own key handler
    if (e.key === 'Enter') { const t = S.v.mods.plate; e.preventDefault(); if (t && t !== S.saved.plate && !plateOk(t)) { ui.flashPrompt('The DMV turned that plate down. Try something else'); return; } if (t && t !== S.saved.plate) buy(it, () => { modsOf(S.v).plate = t; applyMods(S.v); }); else { preview(); render(); } }
    else if (e.key === 'Escape') { e.preventDefault(); preview(); render(); }
  });
}
function back() {
  if (S.stack.length > 1) { S.stack.pop(); preview(); render(); } else closeModShop();
}
function onKey(e) {
  if (!S || e.target.matches?.('#lsc input')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (S.consent) { if (e.code === 'Enter' || e.code === 'NumpadEnter') S.consent(true); else if (e.code === 'Escape' || e.code === 'Backspace') S.consent(false); return; } // (the upload agreement is up)
  if (e.repeat && !/Arrow|KeyW|KeyS/.test(e.code)) return;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') move(-1);
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') move(1);
  else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') choose();
  else if (e.code === 'Backspace' || e.code === 'ArrowLeft' || e.code === 'KeyA') back();
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') { if (top().items[top().sel]?.items) choose(); }
  else if (e.code === 'Escape' || e.code === 'KeyE') closeModShop();
}
// o (modshop.js, the drive-in shops): { name: the shop's sign, bought(it): after each purchase, closed(): after leaving }
export function openModShop(v, o = {}) {
  dom();
  v.vx = v.vz = v.speed = 0;
  const m = modsOf(v);
  S = { v, saved: clone(m), stack: [{ title: v.T.name, items: menu(v), sel: 0 }], yaw: 0.9, o };
  root.querySelector('h2').textContent = o.name || 'Arnett Auto';
  root.hidden = false; document.body.classList.add('lscOn');
  addEventListener('keydown', onKey, true);
  render();
}
export function closeModShop() {
  if (!S) return;
  S.v.mods = clone(S.saved); applyMods(S.v);
  const o = S.o;
  S = null; root.hidden = true; document.body.classList.remove('lscOn'); root.querySelector('#lscConsent')?.remove();
  // uploaded pictures nobody's car wears any more (tried and not bought, or replaced) leave this browser's storage
  pruneImages(new Set([...store.cars.map((c) => c.mods?.dec), ...ctx.vehicles().map((v) => v.mods?.dec)].flatMap(imageIds)));
  removeEventListener('keydown', onKey, true);
  ctx.close();
  o?.closed?.();
}
// camera: a slow orbit around the car; wheels and suspension from the side, the plate from behind, neon from low
const VIEWS = { orbit: null, side: [Math.PI / 2, 0.7, 0.85], rear: [Math.PI, 1.0, 0.8], low: [2.4, 0.35, 1.05], front: [0.35, 2.1, 0.8], top: [2.6, 2.8, 0.7] };
export function shopCam(camera, dt) {
  if (!S) return false;
  const v = S.v;
  if (!alive(v) || v.hp <= -v.T.hp * 0.4) { closeModShop(); return false; }
  const view = VIEWS[top().view] || null, B = S.o?.bounds; // bounds: a small room (your garage): keep the camera inside its walls
  const want = (v.T.len * 0.55 + 3) * (view ? view[2] : 1);
  // how far out the camera can go at yaw y before it meets a wall
  const room = (yw) => { let d = want; if (B) { const a = v.h + yw; while (d > 1.6 && (Math.abs(v.x + Math.sin(a) * d - B.x) > B.hx - 0.4 || Math.abs(v.z + Math.cos(a) * d - B.z) > B.hz - 0.4)) d *= 0.92; } return d; };
  if (view) {
    // in a small room a side or corner view looks from whichever side has more space (a car parked by the wall)
    const yw = B && room(-view[0]) > room(view[0]) + 0.3 ? -view[0] : view[0];
    S.yaw += (((yw - S.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3);
  } else if (B) { // in your garage (parked nose-out, its back to a wall): swing to and fro round the front, where the room is
    if (S.side === undefined) S.side = room(-1) > room(1) ? -1 : 1; // (the open side, away from a wall beside it)
    S.t = (S.t || 0) + dt; const yw = S.side * 0.6 + Math.sin(S.t * 0.28) * 0.75;
    S.yaw += (((yw - S.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 2);
  } else S.yaw += dt * 0.3;
  S.yaw %= Math.PI * 2;
  // a tall one (a semi, the jet, the tank) is looked at higher up, from higher up; never above the room's ceiling
  const tall = Math.max(0, v.T.hgt - 1.6), ceil = B?.top ? B.top - 0.3 : Infinity;
  const a = v.h + S.yaw, d = room(S.yaw);
  // a wall too close to stand back from it (the camera would be inside the car): look down on it from over its roof
  const reach = Math.abs(Math.cos(S.yaw)) * v.T.len / 2 + Math.abs(Math.sin(S.yaw)) * v.T.wid / 2 + 0.5, over = d < reach ? Math.min(1, (reach - d) / 1.2) * (v.T.hgt + 0.7) : 0;
  const y = Math.min(ceil - v.y - 0.4, Math.max(over, (view ? view[1] : 1.3) + (want - d) * 0.25 + tall * 0.45)); // (pushed in close: look from a bit higher)
  camera.position.set(v.x + Math.sin(a) * d, v.y + y + 0.4, v.z + Math.cos(a) * d);
  camera.lookAt(v.x, v.y + 0.6 + tall * 0.35, v.z);
  return true;
}
