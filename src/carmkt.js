// The player car market (the phone's Craig's Lot site, src/web/sites/craigslot.js): list a car from your garage with an
// asking price, other players buy it, the car goes to their garage and the money to your bank, even if you're offline.
// Database (rules in database.rules.json):
//   rooms/WORLD/carmkt/{id} = { s: seller uid, n: seller name, p: price, c: the car (JSON of a garage record), t: server time }
//     Only the seller creates or cancels it. Listing takes the car out of your garage (it's held by the market) only once
//     the write went through; cancelling or expiry (3 days) brings it back. Not wiped by the daily world refresh.
//   payouts/{sellerUid}/{id} = { a: price, w: 'car', n: car name, b: buyer uid, bn: buyer name, t }
//     A sale is one multi-path update: the listing goes and the payout appears, or neither (the rules tie the two
//     together, check the price and refuse a second buyer). Only the seller reads and deletes their payouts: their game
//     banks each one (minus the fee) once, remembers its id in localStorage, then deletes it.
// If the rules aren't published the first write or read is refused: the site says the market is closed, nothing moves.
import { net, ROOM, fbDb, stamped, rulesV2 } from './net.js';
import { eco, addBank, payFromBank, payUpTo } from './economy.js';
import { TYPES } from './vehicles.js';
import { FINISHES, TINTS } from './carmods.js';
import * as garage from './garage.js';

export const MIN = 100, MAX = 5000000, FEE = 0.05, PER = 5, TTL = 3 * 86400000;
const KEY = 'tat-carmkt', SITE = "Craig's Lot";
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');

// main.js: { name(), ready() (the profile is loaded), text(from, msg), sound(), save() }
let ctx = null, started = false, timer = 0, lastOwn = 0;
let st = { seen: [], pend: null }; // seen: payout ids already banked; pend: a listing being written { id, sig }
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = { seen: Array.isArray(s.seen) ? s.seen : [], pend: s.pend || null }; } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } };
export const state = { closed: false, why: '' }; // closed: the database refused us (rules not published)
const told = new Set(); // expired listings we already texted about (garage full)
let all = new Map(); // id -> listing, while the site watches (and our own from the last check)
let listener = null;
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };
const denied = (e) => /permission/i.test((e && (e.code || e.message)) || '');
const closed = (e) => { if (!denied(e)) return false; if (!state.closed) { state.closed = true; changed(); } return true; };
const saveSoon = () => { try { ctx?.save?.(); } catch (e) { console.warn('save', e); } };
const text = (m) => ctx?.text?.(SITE, m);
const mktPath = () => `rooms/${ROOM}/carmkt`;

// ---------- the car record a listing carries: only what the profile's gar rules accept ----------
const NUMS = ['engine', 'brakes', 'suspension', 'turbo', 'armor', 'bp', 'nitro', 'tint', 'neon', 'horn', 'trans', 'spoiler', 'smoke', 'xenon'];
const num = (v) => typeof v === 'number' && Number.isFinite(v);
export function cleanCar(o) {
  if (!o || !num(o.ti) || o.ti < 0 || o.ti >= 200 || !TYPES[o.ti]) return null;
  const c = { ti: o.ti, color: num(o.color) ? o.color : 0xc62828, name: TYPES[o.ti].name.slice(0, 32) };
  if (num(o.ms) && o.ms > 0) c.ms = Math.min(1e7, Math.round(o.ms));
  if (o.sc === 1) c.sc = 1; // (a car off the street stays one when it changes hands)
  const m = o.mods || {}, mods = {};
  for (const k of NUMS) if (num(m[k])) mods[k] = m[k];
  if (typeof m.plate === 'string') mods.plate = m.plate.slice(0, 8);
  if (typeof m.dec === 'string' && m.dec.length <= 40 && /^[a-zA-Z0-9]*$/.test(m.dec) && m.dec) mods.dec = m.dec;
  if (m.paint) { const p = {}; for (const k of ['c1', 'c2', 'f', 'p']) if (num(m.paint[k])) p[k] = m.paint[k]; mods.paint = p; }
  if (m.rims) { const r = {}; for (const k of ['s', 'c']) if (num(m.rims[k])) r[k] = m.rims[k]; mods.rims = r; }
  c.mods = mods;
  return c;
}
const sig = (o) => JSON.stringify(cleanCar(o));
function parse(id, v) {
  if (!v || typeof v.s !== 'string' || !num(v.p) || typeof v.c !== 'string') return null;
  let c = null; try { c = cleanCar(JSON.parse(v.c)); } catch { /* broken */ }
  if (!c) return null;
  return { id, s: v.s, n: String(v.n || 'Player').slice(0, 16), p: Math.round(v.p), c, t: num(v.t) ? v.t : 0 };
}
export const expired = (l) => net.now() - l.t > TTL - 60000; // (a minute early: the rules refuse a sale after 3 days)
// a line about what's done to it: "Engine 3 · Turbo · Armor 60% · Matte paint · Neon"
export function modsText(c) {
  const m = c.mods || {}, out = [];
  if (m.engine) out.push(`Engine ${m.engine}`);
  if (m.trans) out.push(`Transmission ${m.trans}`);
  if (m.brakes) out.push(`Brakes ${m.brakes}`);
  if (m.suspension) out.push(`Suspension ${m.suspension}`);
  if (m.turbo) out.push('Turbo');
  if (m.armor) out.push(`Armor ${m.armor * 20}%`);
  if (m.bp) out.push('Bulletproof tires');
  if (m.nitro) out.push(m.nitro === 1 ? 'Big nitro tank' : 'Nitro');
  if (m.paint?.f) out.push(`${FINISHES[m.paint.f] || 'Custom'} paint`);
  if (m.rims?.s) out.push('Custom rims');
  if (m.tint) out.push(`${TINTS[m.tint] || 'Tinted'} windows`);
  if (num(m.neon)) out.push('Neon');
  if (m.spoiler) out.push('Spoiler');
  if (m.dec) out.push('Decals');
  if (m.plate) out.push(`Plate "${m.plate}"`);
  return out.length ? out.join(' · ') : 'Stock';
}

// ---------- start-up: payouts, a listing that was half-written, our own expired listings ----------
export function initCarMkt(c) { ctx = c; if (!timer) timer = setInterval(tick, 3000); }
function tick() {
  if (!ctx || !fbDb() || !ctx.ready?.()) return;
  if (!started) { started = true; start(); }
  if (Date.now() - lastOwn > 10 * 60000) checkOwn();
}
function start() {
  const { M, db } = fbDb();
  M.onChildAdded(M.ref(db, 'payouts/' + net.uid), (s) => onPayout(s.key, s.val()), (e) => closed(e));
  if (st.pend) reconcile();
}
function onPayout(id, v) {
  const { M, db } = fbDb() || {};
  const a = Math.round(+v?.a || 0);
  if (!st.seen.includes(id) && v && v.w === 'car' && a >= 1 && a <= MAX) {
    st.seen.push(id); if (st.seen.length > 200) st.seen.splice(0, st.seen.length - 200); keep();
    const fee = Math.floor(a * FEE), car = String(v.n || 'car').slice(0, 32), who = String(v.bn || 'another player').slice(0, 16);
    addBank(a - fee, `Sold: ${car}`.slice(0, 24));
    all.delete(id);
    text(`Your ${car} sold to ${who} for ${fmt(a)}. After the ${Math.round(FEE * 100)}% fee, ${fmt(a - fee)} is in your bank.`);
    ctx?.sound?.(); saveSoon(); changed();
  }
  if (M) M.remove(M.ref(db, `payouts/${net.uid}/${id}`)).catch(() => {});
}
// the game closed between a listing going up and the car leaving the garage: take the car out now
async function reconcile() {
  const { M, db } = fbDb(), p = st.pend;
  try {
    const v = (await M.get(M.ref(db, `${mktPath()}/${p.id}`))).val();
    if (v && v.s === net.uid) {
      const i = garage.cars().findIndex((c) => sig(garage.recAt(c.i)) === p.sig);
      if (i >= 0) garage.takeCar(i);
      saveSoon();
    }
    st.pend = null; keep();
  } catch (e) { closed(e); }
}
// our own listings: kept for My listings, and the ones over 3 days old come back to the garage
async function checkOwn() {
  lastOwn = Date.now();
  const { M, db } = fbDb();
  try {
    const s = await M.get(M.query(M.ref(db, mktPath()), M.orderByChild('s'), M.equalTo(net.uid)));
    for (const [id, l] of all) if (l.s === net.uid) all.delete(id);
    s.forEach((c) => { const l = parse(c.key, c.val()); if (l) all.set(l.id, l); });
    state.closed = false;
    for (const l of mine()) if (expired(l)) await cancel(l.id, true);
    changed();
  } catch (e) { closed(e); }
}

// ---------- the site watches the whole market while it's open ----------
// (the page is redrawn often: one listener stays on while it's open, and a few seconds after it closes)
let unsub = null, users = 0, stopT = 0;
export function watch() {
  const f = fbDb(); if (!f) return () => {};
  users++; clearTimeout(stopT);
  if (!unsub) {
    const { M, db } = f;
    if (started) checkOwn();
    unsub = M.onValue(M.ref(db, mktPath()), (s) => {
      const next = new Map();
      s.forEach((c) => { const l = parse(c.key, c.val()); if (l) next.set(l.id, l); });
      all = next; state.closed = false; changed();
    }, (e) => { closed(e); unsub = null; });
  }
  let done = false;
  return () => {
    if (done) return; done = true;
    if (--users <= 0) { users = 0; stopT = setTimeout(() => { if (!users && unsub) { unsub(); unsub = null; } }, 5000); }
  };
}
export const online = () => !!fbDb();
export const mine = () => [...all.values()].filter((l) => l.s === net.uid).sort((a, b) => b.t - a.t);
export const browse = () => [...all.values()].filter((l) => l.s !== net.uid && !expired(l)).sort((a, b) => b.t - a.t);
// garage cars you could list: { i, name, ti, color, mods, ok: '' or why not }
export function sellable() {
  return garage.cars().map((c) => ({ ...c, ok: c.dead ? 'Destroyed: claim it first' : c.driving ? "You're driving it" : c.out ? 'Out on the street: put it away first' : garage.isWaiting(c.i) ? 'Waiting for pickup' : !TYPES[c.ti] ? 'Not for sale' : '' }));
}
const newId = () => (net.uid || 'x').slice(0, 6).replace(/[^A-Za-z0-9]/g, 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let busy = false;
// a refused write: was the listing already gone (sold)? Then it's dropped here too
async function gone(id) {
  const { M, db } = fbDb();
  try { if ((await M.get(M.ref(db, `${mktPath()}/${id}`))).exists()) return false; } catch { return false; }
  all.delete(id); changed();
  return true;
}

// put garage car i up for price: '' when it's listed, else why not
export async function list(i, price) {
  price = Math.floor(+price || 0);
  if (!online()) return 'The market only works when you play online';
  if (state.closed) return 'The market is closed right now';
  if (busy) return 'One moment...';
  if (!(price >= MIN)) return `The lowest price is ${fmt(MIN)}`;
  if (price > MAX) return `The highest price is ${fmt(MAX)}`;
  if (mine().length >= PER) return `You can have ${PER} cars listed at once`;
  const row = sellable().find((c) => c.i === i);
  if (!row) return 'Pick a car';
  if (row.ok) return row.ok;
  const rec = garage.recAt(i), car = cleanCar(rec);
  if (!car) return "That one can't be sold here";
  const { M, db } = fbDb(), id = newId();
  busy = true;
  st.pend = { id, sig: sig(rec) }; keep();
  try {
    await stamped(`${mktPath()}/${id}`, { s: net.uid, n: String(ctx?.name?.() || 'Player').slice(0, 16), p: price, c: JSON.stringify(car), t: M.serverTimestamp() }, 'mkt', id);
  } catch (e) {
    busy = false; st.pend = null; keep();
    if (rulesV2 === true && /permission/i.test(String(e?.code || e?.message))) return 'Wait a few seconds between listings'; // (the rate stamp)
    if (closed(e)) return 'The market is closed right now';
    return "Couldn't list it. Try again";
  }
  // the listing is up: only now does the car leave the garage (find it again: the list may have changed meanwhile)
  const k = garage.slotOf(rec);
  if (k >= 0) garage.takeCar(k);
  st.pend = null; keep(); busy = false;
  all.set(id, { id, s: net.uid, n: String(ctx?.name?.() || 'Player'), p: price, c: car, t: net.now() });
  saveSoon(); changed();
  return '';
}
// take a listing down: the car comes back to the garage. quiet: an expired one going back on its own
// (one take-down per listing at a time: the expiry check from the timer and the one when the site opens could both be
// waiting on the same delete, and each put the car back: two of it; 2026-12-17)
const cancelling = new Set();
export async function cancel(id, quiet = false) {
  if (cancelling.has(id)) return 'One moment...';
  cancelling.add(id);
  try { return await cancelOne(id, quiet); } finally { cancelling.delete(id); }
}
async function cancelOne(id, quiet) {
  const l = all.get(id);
  if (!l || l.s !== net.uid) return 'That listing is gone';
  if (!online()) return 'The market only works when you play online';
  if (garage.cars().length >= 40) { if (quiet && !told.has(id)) { told.add(id); text(`Your ${l.c.name} listing ran out, but your garage is full. Make room and it comes back.`); } return 'Your garage is full: sell a car first'; }
  const { M, db } = fbDb();
  try { await M.remove(M.ref(db, `${mktPath()}/${id}`)); } catch (e) {
    if (denied(e) && await gone(id)) return 'It just sold: the money is on its way to your bank';
    if (closed(e)) return 'The market is closed right now';
    return "Couldn't take it down. Try again";
  }
  all.delete(id);
  garage.putCar(l.c);
  if (quiet) text(`Nobody bought your ${l.c.name} in 3 days, so it's back in your garage.`);
  saveSoon(); changed();
  return '';
}
// buy a listing: '' when the car is yours
export async function buy(id) {
  const l = all.get(id);
  if (!online()) return 'The market only works when you play online';
  if (state.closed) return 'The market is closed right now';
  if (!l || expired(l)) return 'That car is no longer for sale';
  if (l.s === net.uid) return "That's your own listing";
  if (busy) return 'One moment...';
  if (garage.full()) return `Your garage is full (${garage.cap()} vehicles). Sell one first`;
  if (Math.max(0, eco.bank) + eco.cash < l.p) return `You need ${fmt(l.p - Math.max(0, eco.bank) - eco.cash)} more`;
  const { M, db } = fbDb(), why = `Bought: ${l.c.name}`.slice(0, 24);
  // (review ECO-12: charged before the sale is written and saved at once, so a page that dies in between can't
  // keep the money; a refused sale refunds it)
  if (!payFromBank(l.p, why)) return `You need ${fmt(l.p)}`;
  saveSoon();
  const refund = () => { addBank(l.p, why + ' (refund)'); saveSoon(); };
  busy = true;
  try {
    await M.update(M.ref(db), {
      [`${mktPath()}/${id}`]: null,
      [`payouts/${l.s}/${id}`]: { a: l.p, w: 'car', n: l.c.name, b: net.uid, bn: String(ctx?.name?.() || 'Player').slice(0, 16), t: M.serverTimestamp() },
    });
  } catch (e) {
    busy = false;
    refund();
    if (denied(e) && await gone(id)) return 'Someone else just bought it'; // (refused: they got there first)
    if (closed(e)) return 'The market is closed right now';
    return "Couldn't buy it. Try again";
  }
  busy = false;
  all.delete(id);
  garage.putCar(l.c);
  text(`You bought ${l.n}'s ${l.c.name} for ${fmt(l.p)}. It's in your garage: Arnett Auto can deliver it.`);
  ctx?.sound?.(); saveSoon(); changed();
  return '';
}
