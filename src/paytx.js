// Money between players: the phone's Cash Tapp app (send money, request money) and Mostly Mutual deductibles billed to
// whoever destroyed your car. Everything travels as room events (net.js sendEvent), which only reach players online
// right now and are gone after 8 s, so each one carries an id, is applied once (ids remembered in localStorage) and is
// acknowledged; the sender repeats it until the ack comes back.
// - Send: the money leaves your account at once (bank first, then cash) and is held as pending; the receiver banks it
//   and acks. No ack within 45 s (they left, the connection dropped): it comes back to you.
// - Request: they get a request (a text and the app) to Pay or Decline; paying is an ordinary send.
// - Deductible: whoever destroys another player's insured car is charged its deductible by their own game, at once
//   (selfCharge; the bank can go into the red); the owner's claim is free.
import { eco, addBank, payFromBank, chargeDebt } from './economy.js';

export const MAX = 10000; // dollars per transfer or request
const PER_MIN = 4; // sends + requests a minute
const SEND_TTL = 45000, RESEND = 5000, REQ_TTL = 10 * 60000;
const KEY = 'tat-pay';

// main.js: { send(type, data), uid(), players() -> { uid: { n } }, online(), text(from, msg), sound(), save() }
let ctx = null;
let st = { out: [], seen: [] }; // out: sends waiting for an ack; seen: ids applied (and cars already billed)
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = { out: s.out || [], seen: s.seen || [] }; } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } };
export const incoming = []; // requests to you: { id, from, n, a, t }
export const asked = []; // your requests: { id, to, n, a, t, s: 'wait' | 'paid' | 'no' }
const recent = []; // when you last sent or requested (rate limit)
const RX_HOUR = 60000; // most a single sender can pay you in an hour
let rxLog = []; // money received: { f: sender, a, t }
let listener = null;
export function setListener(f) { listener = f; }
const saveSoon = () => { try { ctx?.save?.(); } catch (e) { console.warn('save', e); } };
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };

export function initPay(c) { ctx = c; setInterval(tick, 1000); }
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const nameOf = (uid) => ctx?.players()?.[uid]?.n || 'Someone';
const isOn = (uid) => !!(uid && ctx?.players()?.[uid]);
const newId = () => (ctx?.uid() || 'x').slice(0, 6) + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const whole = (n) => Math.floor(+n || 0);
const saw = (id) => st.seen.includes(id);
function remember(id) { st.seen.push(id); if (st.seen.length > 200) st.seen.splice(0, st.seen.length - 200); keep(); }

// online players you can pay: [{ uid, name }], by name
export function people() {
  if (!ctx?.online()) return [];
  const me = ctx.uid();
  return Object.entries(ctx.players() || {}).filter(([u, p]) => u !== me && p).map(([uid, p]) => ({ uid, name: p.n || 'Player' })).sort((a, b) => a.name.localeCompare(b.name));
}
export const online = () => !!ctx?.online();
export const pending = () => st.out.slice();
// ms until another send / request is allowed (0 = now)
export function waitMs() {
  const now = Date.now(); while (recent.length && now - recent[0] > 60000) recent.shift();
  return recent.length < PER_MIN ? 0 : 60000 - (now - recent[0]);
}
function check(to, a) {
  if (!ctx?.online()) return 'Cash Tapp only works online';
  if (!isOn(to) || to === ctx.uid()) return "They aren't online right now";
  if (!(a >= 1)) return 'Enter an amount';
  if (a > MAX) return `${fmt(MAX)} at most per transfer`;
  const w = waitMs(); if (w) return `Too many transfers. Try again in ${Math.ceil(w / 1000)} s`;
  return '';
}
// send a to a player: '' when it went out, else why not. rq: the request it pays.
export function send(to, a, rq) {
  a = whole(a);
  const e = check(to, a); if (e) return e;
  const n = nameOf(to);
  if (!payFromBank(a, `Cash Tapp: ${n}`.slice(0, 24))) return "You don't have that much";
  recent.push(Date.now());
  const o = { id: newId(), to, n, a, t: Date.now(), last: Date.now() };
  if (rq) o.rq = rq;
  st.out.push(o); keep(); saveSoon();
  ctx.send('payTx', msgOf(o));
  if (rq) { const i = incoming.findIndex((r) => r.id === rq); if (i >= 0) incoming.splice(i, 1); }
  changed();
  return '';
}
const msgOf = (o) => (o.rq ? { to: o.to, id: o.id, a: o.a, rq: o.rq } : { to: o.to, id: o.id, a: o.a });
export function request(to, a) {
  a = whole(a);
  const e = check(to, a); if (e) return e;
  recent.push(Date.now());
  const r = { id: newId(), to, n: nameOf(to), a, t: Date.now(), s: 'wait' };
  asked.unshift(r); if (asked.length > 12) asked.length = 12;
  ctx.send('payReq', { to, id: r.id, a });
  changed();
  return '';
}
export function decline(id) {
  const i = incoming.findIndex((r) => r.id === id); if (i < 0) return;
  const [r] = incoming.splice(i, 1);
  ctx?.send('payNo', { to: r.from, id });
  changed();
}

// Mostly Mutual (Dain 2026-12-09): you destroyed another player's insured car, so your own game charges you its
// deductible at once (their claim is free): the bank, then cash, and the rest puts your bank in the red. key: the car
// and when it burned, so a car is only ever billed once. The owner gets a text if they're on.
export function selfCharge(owner, ownerName, a, car, key) {
  a = whole(a); if (!owner || !(a > 0) || saw(key)) return;
  remember(key);
  const who = String(ownerName || 'another player').slice(0, 32), what = String(car || 'car').slice(0, 32);
  const over = chargeDebt(Math.min(a, 1e7), `Deductible: ${who}`.slice(0, 24));
  saveSoon(); ctx?.sound?.();
  ctx?.text('Mostly Mutual', over > 0 ? `You destroyed ${who}'s ${what}. The ${fmt(a)} deductible for it was charged to you. You were ${fmt(over)} short, so your bank is overdrawn until you pay it off.`
    : `You destroyed ${who}'s ${what}. The ${fmt(a)} deductible for it was charged to you.`);
  if (ctx?.online()) ctx.send('deductPaid', { to: owner, a, car: what });
}

function tick() {
  if (!ctx) return;
  const now = Date.now(), on = ctx.online();
  let dirty = false;
  for (let i = st.out.length - 1; i >= 0; i--) {
    const o = st.out[i];
    if (now - o.t > SEND_TTL) { // never acknowledged: it didn't arrive, so it comes back
      st.out.splice(i, 1); dirty = true;
      addBank(o.a, `Cash Tapp refund: ${o.n}`.slice(0, 24));
      ctx.text('Cash Tapp', `Your ${fmt(o.a)} to ${o.n} didn't go through (they went offline). It's back in your bank.`);
    } else if (on && now - o.last > RESEND && isOn(o.to)) { o.last = now; ctx.send('payTx', msgOf(o)); }
  }
  for (let i = incoming.length - 1; i >= 0; i--) if (now - incoming[i].t > REQ_TTL) { incoming.splice(i, 1); dirty = true; }
  if (dirty) { keep(); changed(); }
}

// main.js net.handlers.event: true when it was one of ours
export function onEvent(e) {
  if (!ctx || !e || typeof e.type !== 'string') return false;
  const T = e.type;
  if (T !== 'payTx' && T !== 'payAck' && T !== 'payReq' && T !== 'payNo' && T !== 'deductPaid') return false;
  if (e.to !== ctx.uid() || !e.from || typeof e.id !== 'string') return true;
  const who = nameOf(e.from);
  switch (T) {
    case 'payTx': { // money for us
      const a = whole(e.a);
      // (review SEC-13: a script could drop $10,000 a time into anyone's bank. Only from a player who is online, at most
      // PER_MIN a minute and RX_HOUR dollars an hour from any one sender: what the sender's own game allows.)
      const tnow = Date.now();
      rxLog = rxLog.filter((x) => tnow - x.t < 3600000);
      const mine = rxLog.filter((x) => x.f === e.from);
      const ok = isOn(e.from) && mine.filter((x) => tnow - x.t < 60000).length < PER_MIN && mine.reduce((m, x) => m + x.a, 0) + a <= RX_HOUR;
      if (!saw(e.id) && a >= 1 && a <= MAX && ok) {
        remember(e.id); rxLog.push({ f: e.from, a, t: tnow });
        addBank(a, `Cash Tapp: ${who}`.slice(0, 24));
        ctx.text('Cash Tapp', `${who} sent you ${fmt(a)}. It's in your bank.`);
        ctx.sound?.(); saveSoon();
        if (e.rq) { const r = asked.find((q) => q.id === e.rq); if (r) r.s = 'paid'; }
        changed();
      }
      if (saw(e.id)) ctx.send('payAck', { to: e.from, id: e.id }); // (not acked when refused: the sender's game gives it back after 45 s)
      break;
    }
    case 'payAck': {
      const i = st.out.findIndex((o) => o.id === e.id); if (i < 0) break;
      const [o] = st.out.splice(i, 1); keep();
      ctx.text('Cash Tapp', `${o.n} received your ${fmt(o.a)}.`);
      changed();
      break;
    }
    case 'payReq': {
      const a = whole(e.a);
      if (saw(e.id) || !(a >= 1 && a <= MAX) || incoming.some((r) => r.id === e.id)) break;
      remember(e.id);
      if (incoming.filter((r) => r.from === e.from).length >= 2 || incoming.length >= 8) break; // (no flood of requests)
      incoming.unshift({ id: e.id, from: e.from, n: who, a, t: Date.now() });
      ctx.text('Cash Tapp', `${who} requested ${fmt(a)}. Pay or decline in Cash Tapp.`);
      changed();
      break;
    }
    case 'payNo': {
      const r = asked.find((q) => q.id === e.id);
      if (r && r.s === 'wait') { r.s = 'no'; ctx.text('Cash Tapp', `${r.n} declined your request for ${fmt(r.a)}.`); changed(); }
      break;
    }
    case 'deductPaid': { // the player who destroyed our car was charged its deductible (their game did it)
      ctx.text('Mostly Mutual', `${who} was charged the ${fmt(whole(e.a))} deductible for destroying your ${String(e.car || 'car').slice(0, 32)}. Your claim is free.`);
      break;
    }
  }
  return true;
}
