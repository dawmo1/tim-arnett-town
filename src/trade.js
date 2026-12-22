// Trades between two players standing together (review ECO-IDEA-5): cash and one car each, held in the middle until both
// sides are in, so nobody can walk off with half of it. The phone's Trade site draws it (web/sites/trade.js).
//   trades/{id} = { a, b: the two uids, an, bn: names, t: opened, v: version of the offers,
//     oa, ob: { c: dollars, k?: a car (JSON of carmkt.js cleanCar) }, ya, yb: the version each agreed to,
//     ia, ib: true once that side has put its things in, st: 'ok' | 'no' (once, for good), ca, cb: that side has collected }
// The rules hold it together: a changed offer drops both yeses; nobody pays in before both agreed to the same version;
// cash in counts on the payer's daily meter (paytx.js); it's 'ok' only with both in, 'no' only without; each side
// collects once. Who gets what follows from st: 'ok' = the other's things, 'no' = your own back.
// Our own side is written down in localStorage (tat-trade) before each step, so a closed tab carries on where it was.
import { net, fbDb, sendEvent } from './net.js';
import { eco, addBank, payFromBank } from './economy.js';
import * as pay from './paytx.js';
import * as garage from './garage.js';
import { cleanCar, sellable } from './carmkt.js';
import { sellValue } from './carshop.js';

const KEY = 'tat-trade', NEAR = 9, WAIT = 20000, OPEN_MAX = 10 * 60000;
export const CASH_MAX = 1000000;
// main.js: { name(), ready(), others() -> [{ uid, name, d }], text(from, msg, replies), open(), sound(), save(), busy() }
let ctx = null, id = '', rec = null, off = null, listener = null, working = false, inAt = 0, tries = 0;
let J = null; // our side of a trade we've put something into: { id, me: 'a' | 'b', gave: { c, k }, p: 'in' | 'claim', get?: { c, k } }
try { J = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode */ }
const note = (j) => { J = j; try { if (j) localStorage.setItem(KEY, JSON.stringify(j)); else localStorage.removeItem(KEY); } catch { /* ignore */ } };
export const setListener = (f) => { listener = f; };
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const txt = (m, r) => ctx?.text?.('Trade', m, r);
const P = (x = '') => `trades/${id}${x && '/' + x}`;
const up = (o) => { const f = fbDb(); return f.M.update(f.M.ref(f.db), o); };
const side = () => (rec?.a === net.uid ? 'a' : 'b'), other = () => (side() === 'a' ? 'b' : 'a');
const carOf = (o) => { try { return o?.k ? cleanCar(JSON.parse(o.k)) : null; } catch { return null; } };
const cash = (o) => Math.max(0, Math.min(CASH_MAX, Math.floor(+o?.c || 0)));

export const available = () => !!fbDb() && pay.wire === true;
export const near = () => (ctx?.others() || []).filter((p) => p.d <= NEAR);
// what the page shows: null, or { with, mine: { c, car }, theirs: { c, car }, yes, theirYes, paying, st }
export function current() {
  if (!rec) return null;
  const s = side(), o = other(), v = rec.v;
  return { id, with: String(rec[o + 'n'] || 'Player'), mine: { c: cash(rec['o' + s]), car: carOf(rec['o' + s]) }, theirs: { c: cash(rec['o' + o]), car: carOf(rec['o' + o]) },
    yes: rec['y' + s] === v, theirYes: rec['y' + o] === v, paying: !!(rec.ia || rec.ib || J), st: rec.st || '', empty: !rec.oa && !rec.ob };
}
export const cars = () => sellable();

export function initTrade(c) { ctx = c; setInterval(tick, 1000); }
function follow(tid) {
  off?.(); id = tid; rec = null; inAt = 0; tries = 0;
  const f = fbDb();
  let gone = false;
  const un = f.M.onValue(f.M.ref(f.db, P()), (s) => { if (gone) return; const was = rec; rec = s.val(); if (!rec && was && !J) { if (!was.st) ctx.flash?.('The trade was called off'); drop(); } changed(); step(); }, () => { if (!gone && !J) drop(); });
  off = () => { gone = true; un(); };
}
function drop() { off?.(); off = null; id = ''; rec = null; inAt = 0; changed(); }

// ---------- setting it up ----------
export async function start(uid) {
  if (!available()) return "Trades aren't open right now";
  if (id || J) return 'Finish the trade you have open first';
  const p = near().find((x) => x.uid === uid);
  if (!p) return 'Stand next to them first';
  const f = fbDb(), tid = 't' + net.uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const nm = (s) => String(s || 'Player').slice(0, 24) || 'Player';
  try { await f.M.set(f.M.ref(f.db, 'trades/' + tid), { a: net.uid, b: uid, an: nm(ctx.name()), bn: nm(p.name), t: f.M.serverTimestamp(), v: 1 }); } catch { return "Couldn't open a trade. Try again"; }
  follow(tid);
  sendEvent('trade', { to: uid, id: tid, n: nm(ctx.name()) });
  return '';
}
// main.js: a 'trade' event from another player
export function invited(e) {
  if (!available() || typeof e.id !== 'string' || !/^[A-Za-z0-9_-]{6,40}$/.test(e.id) || id || J || ctx.busy()) return;
  const p = near().find((x) => x.uid === e.from);
  if (!p) return; // (only from someone standing here)
  txt(`${p.name} wants to trade with you.`, [{ label: 'Open the trade', act: () => { if (id || J) { ctx.open(); return; } follow(e.id); ctx.open(); } }, { label: 'No thanks', act: () => { const f = fbDb(); f?.M.remove(f.M.ref(f.db, 'trades/' + e.id)).catch(() => {}); } }]);
}
// what we put on the table: c dollars and garage car i (-1 = none)
export async function offer(c, i) {
  if (!rec || rec.ia || rec.ib || rec.st || J) return 'Too late to change it';
  c = Math.floor(+c || 0);
  if (c < 0 || c > CASH_MAX) return `Up to ${fmt(CASH_MAX)} in one trade`;
  const o = { c };
  if (i >= 0) { const row = sellable().find((x) => x.i === i); if (!row) return 'Pick a car'; if (row.ok) return row.ok; o.k = JSON.stringify(cleanCar(garage.recAt(i))); if (o.k.length > 2000) return "That car can't be traded"; }
  const why = afford(o); if (why) return why;
  const s = side(), v = rec.v + 1;
  try { await up({ [P('o' + s)]: o, [P('v')]: v, [P('ya')]: null, [P('yb')]: null }); return ''; } catch { return 'They just changed something. Try again'; }
}
function afford(o) {
  const c = cash(o);
  if (Math.max(0, eco.bank) + eco.cash < c) return `You don't have ${fmt(c)}`;
  if (c && pay.sentToday() + c > pay.DAY_MAX) return `You can send ${fmt(pay.DAY_MAX)} a day to other players: ${fmt(Math.max(0, pay.DAY_MAX - pay.sentToday()))} left today`;
  return '';
}
export async function agree() {
  if (!rec || rec.st || J) return '';
  const s = side(), mine = rec['o' + s], theirs = rec['o' + other()];
  if (!cash(mine) && !mine?.k && !cash(theirs) && !theirs?.k) return "There's nothing on the table yet";
  if (theirs?.k && !carOf(theirs)) return "Their car can't be read";
  if (theirs?.k && !mine?.k && garage.full()) return `Your garage is full (${garage.cap()} vehicles)`;
  const why = afford(mine); if (why) return why;
  if (mine?.k && carSlot(mine.k) < 0) return "That car isn't in your garage any more";
  try { await up({ [P('y' + s)]: rec.v }); return ''; } catch { return 'They just changed something. Look again'; }
}
export async function cancel() {
  if (!rec) { drop(); return ''; }
  if (rec.ia || rec.ib || J) { if (!rec.st) await up({ [P('st')]: 'no' }).catch(() => {}); return ''; } // (both in already: refused, and it goes through)
  try { await up({ [P()]: null }); } catch { /* someone just paid in: step() takes it from there */ return ''; }
  drop(); return '';
}
const carSlot = (k) => { const c = garage.cars().find((x) => !x.dead && !x.out && !garage.isWaiting(x.i) && JSON.stringify(cleanCar(garage.recAt(x.i))) === k); return c ? c.i : -1; };

// ---------- carrying it out: called on every change and once a second ----------
async function step() {
  if (working || !rec || !fbDb() || !net.connected) return;
  working = true;
  try { await steps(); } catch (e) { console.warn('trade', e?.message || e); } finally { working = false; }
}
async function steps() {
  const s = side(), o = other(), v = rec.v;
  // both agreed to what's on the table: put ours in
  if (!rec.st && !rec['i' + s] && !J && rec.ya === v && rec.yb === v) {
    const mine = rec['o' + s] || { c: 0 }, c = cash(mine), slot = mine.k ? carSlot(mine.k) : -1;
    if (c && pay.meterWait() > 0) return; // (3 s between payments: tick() comes back)
    if ((mine.k && slot < 0) || afford(mine)) { await cancel(); return; }
    if (c && !payFromBank(c, `Trade: ${rec[o + 'n']}`.slice(0, 24))) { await cancel(); return; }
    note({ id, me: s, gave: { c, k: mine.k || '' }, p: 'in' });
    if (slot >= 0) garage.takeCar(slot);
    ctx.save();
    try { await up({ [P('i' + s)]: true, ...(c ? pay.meterUp(c, 'trade/' + id) : {}) }); }
    catch { giveBack('The trade fell through'); if (rec && !rec.st) await cancel(); return; }
    inAt = performance.now(); changed();
    return;
  }
  if (!J) return;
  // ours is in: wait for theirs, then finish; if theirs never comes, call it off
  if (!rec.st) {
    if (!inAt) inAt = performance.now();
    if (rec.ia && rec.ib) await up({ [P('st')]: 'ok' }).catch(() => {});
    else if (rec['i' + s] && performance.now() - inAt > WAIT) await up({ [P('st')]: 'no' }).catch(() => {});
    return;
  }
  await collect(s, o);
}
async function collect(s, o) {
  if (J.p !== 'claim') {
    const g = rec.st === 'ok' ? rec['o' + o] : null;
    note({ ...J, p: 'claim', ok: rec.st === 'ok', who: String(rec[o + 'n']).slice(0, 24), get: g ? { c: cash(g), k: g.k || '' } : J.gave });
  }
  if (!rec['c' + s]) try { await up({ [P('c' + s)]: true }); } catch (e) { if (++tries > 5) console.warn('trade: could not collect', e?.message); return; }
  grant();
  // whoever is last tidies up (refused until both have collected)
  const f = fbDb(); f.M.remove(f.M.ref(f.db, P())).catch(() => {});
  drop();
}
function grant() {
  const { get, ok, who } = J, car = carOf(get);
  note(null);
  if (get.c) addBank(get.c, ok ? `Trade: ${who}`.slice(0, 24) : 'Trade called off');
  let lost = false;
  if (car && garage.putCar(car) < 0) { lost = true; addBank(Math.round(sellValue(car)), 'Trade: car sold'); } // (40 cars already: its sale price instead)
  ctx.sound(); ctx.save();
  const what = [get.c ? fmt(get.c) : '', car ? (lost ? `the sale price of the ${car.name} (your garage is full)` : `the ${car.name}`) : ''].filter(Boolean).join(' and ');
  txt(ok ? `Trade with ${who} done${what ? `: you got ${what}` : ''}.` : `The trade with ${who || 'them'} fell through${what ? `: you have ${what} back` : ''}.`);
}
function giveBack(why) {
  if (!J) return;
  J.get = J.gave; J.ok = false; J.who = ''; const g = J.gave, car = carOf(g);
  note(null);
  if (g.c) addBank(g.c, 'Trade called off');
  if (car) garage.putCar(car);
  ctx.save();
  if (why && (g.c || car)) txt(`${why}: you have ${[g.c ? fmt(g.c) : '', car ? `the ${car.name}` : ''].filter(Boolean).join(' and ')} back.`);
}
let resuming = false;
async function resume() { // a trade a closed tab left behind
  resuming = true;
  try {
    const f = fbDb(); id = J.id;
    let r; try { r = (await f.M.get(f.M.ref(f.db, P()))).val(); } catch { r = null; } // (refused = it's gone)
    if (!net.connected) { id = ''; return; }
    if (!r) { if (J.p === 'claim') grant(); else giveBack('The trade fell through'); id = ''; return; } // (only deleted once we'd collected, or before we were in)
    if (!r['i' + J.me] && !r.st) { giveBack('The trade fell through'); await up({ [P()]: null }).catch(() => {}); id = ''; return; }
    if (!r['i' + J.me]) { giveBack('The trade fell through'); id = ''; return; }
    if (r['c' + J.me]) { if (J.p === 'claim') grant(); else note(null); id = ''; return; }
    follow(J.id);
  } finally { resuming = false; }
}
function tick() {
  if (!ctx || !fbDb() || !net.connected || !ctx.ready()) return;
  if (J && !id && !resuming && pay.wire === true) { resume(); return; }
  if (!id || !rec) return;
  // walked off, or left it lying: only while nothing is in
  if (!rec.ia && !rec.ib && !J && !rec.st) {
    const p = (ctx.others() || []).find((x) => x.uid === rec[other()]);
    if (!p || p.d > NEAR * 3 || net.now() - rec.t > OPEN_MAX) { cancel(); return; }
  }
  step();
}
