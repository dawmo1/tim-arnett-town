// Player meme coins (Dain, 2026-12-17: "make it so people can make their own meme coins, just like making real coins"):
// the phone's Moonbarge launchpad (src/web/sites/moonbarge.js), a pump.fun parody. Anyone online mints a coin (name,
// ticker, logo, colour, description, total supply), pays a launch fee and can buy the first bag themselves. From then
// on the price is a bonding curve shared by everyone: buys pump it, sells dump it, so early buyers (the creator first)
// profit off whoever comes after, and the creator can dump their bag like anyone else (the rug pull is part of the joke).
//
// The curve is a constant product with virtual reserves (like pump.fun): virtual dollars x, virtual tokens y, x * y = K,
// K = X0 * Y0 with X0 = $50,000 and Y0 = 1.25 x supply. Only y is stored; x = K / y, the price is x / y = K / y^2.
//   buy:  pay d dollars into the curve, get y - K / (x + d) tokens     sell: put t tokens back, get x - K / (y + t)
// The curve holds K / y - X0 real dollars (everything paid in, minus everything paid out). y never goes over Y0, so that
// reserve never goes negative, and never under supply / 4 (sold out: 100% of the supply is in players' bags).
// Balances are on the ledger itself, like a real token: coins/{tk}/hd/{uid}. The rules (database.rules.json) only let a
// player change their own balance by exactly what y moves the other way, in one update with a fresh rate stamp
// (rl/{uid}/ct), so tokens can't be made from nothing, a stale quote is refused (that's the compare-and-swap: we re-read
// and quote again), and nobody touches anyone else's bag. The dollars side trusts the game, like the rest of the economy.
// Database:
//   rooms/WORLD/coins/{TK} = { n, d, e (emoji logo), c (#rrggbb), s (supply), by, bn (creator), t, y, hd: { uid: tokens },
//     la (last trade, server time), v (dollar volume), nt (number of trades), sl (the creator's slot '0'-'2') }
//   rooms/WORLD/coinTx/{TK}/{id} = { u, n, b (true = buy), a (tokens), d (dollars), y (after), t }: the trade log / chart
//   rooms/WORLD/coinSlot/{uid}/{0-2} = TK: three live coins each; a slot is free again once its coin has died or been
//     handed on (closeCoin: the owner sells out and the biggest holder takes the coin, or it's deleted if nobody holds any)
// A coin with no trade for 3 days dies: any game deletes it and its log (bags in it are worth nothing, like a dead coin).
// With the rules unpublished every write is refused: the site says the launchpad is closed and nothing moves.
import { net, ROOM, fbDb } from './net.js';
import { eco, addBank, payFromBank, payUpTo } from './economy.js';
import { byTk as OFFICIAL } from './market.js';
import { censor } from './chatfilter.js';

export const SUPPLIES = [1e6, 1e7, 1e8, 1e9];
export const X0 = 50000, LAUNCH_FEE = 2500, FEE = 0.01, GAS = 5, GRAD = 100000, DEV_MAX = 0.2, SLOTS = 3;
export const DEAD = 2 * 86400000, TRADE_GAP = 1600;
export const EMOJI = ['🐸', '🐕', '🦝', '🐊', '🚀', '🌽', '💎', '🦅', '🐟', '🍕', '🤡', '🔥', '👽', '🧀', '🐻', '🦆'];
export const COLORS = ['#ff4fa3', '#ffb020', '#3fd47a', '#2fb5ff', '#9b6bff', '#ff5a3c', '#f2e14c', '#20d3c2'];
const RESERVED = new Set(['USD', 'USDT', 'BTC', 'ETH']);
const W = `rooms/${ROOM}/`;
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');

// main.js: { name(), ready() (the profile is loaded), save(), sound() }
let ctx = null;
export function initCoins(c) { ctx = c; }
export const state = { closed: false };
let coins = new Map(), listener = null, unsub = null, users = 0, stopT = 0, lastTrade = 0, busy = false;
const swept = new Set();
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };
const denied = (e) => /permission/i.test(String(e?.code || e?.message || e));
const close = () => { if (!state.closed) { state.closed = true; changed(); } };
const saveSoon = () => { try { ctx?.save?.(); } catch (e) { console.warn('save', e); } };
const me = () => net.uid;
export const myUid = me;
const myName = () => String(ctx?.name?.() || 'Player').replace(/[<>]/g, '').slice(0, 16) || 'Player';
export const online = () => !!fbDb();

// ---------- the curve ----------
const Y0 = (c) => c.s * 1.25;
const K = (c) => X0 * Y0(c);
export const priceOf = (c, y = c.y) => K(c) / (y * y);
export const mcap = (c, y = c.y) => priceOf(c, y) * c.s;
export const reserve = (c, y = c.y) => Math.max(0, K(c) / y - X0);
export const sold = (c, y = c.y) => (Y0(c) - y) / c.s; // share of the supply in bags (0-1)
export const graduated = (c) => reserve(c) >= GRAD;
export const holders = (c) => Object.keys(c.hd || {}).length;
export const bag = (c, uid = me()) => c?.hd?.[uid] || 0;
// a coin only goes once nobody has held any of it for 2 days (Dain, 2026-12-22; it used to be 3 days without a trade,
// whoever held it, and people lost their bags). The last sale stamps `la`, so that's when the 2 days start.
export const dead = (c) => !holders(c) && net.now() - c.la > DEAD;
// spend `dollars` in all (fee and gas included): { tokens, cost (into the curve), fee, total, y } or null
export function quoteBuy(c, dollars, y = c.y) {
  const net$ = (dollars - GAS) / (1 + FEE);
  if (!(net$ > 0)) return null;
  let tokens = Math.floor(y - K(c) / (K(c) / y + net$));
  tokens = Math.min(tokens, Math.floor(y - c.s / 4));
  const at = (n) => { const y2 = y - n, cost = K(c) / y2 - K(c) / y, fee = Math.ceil(cost * FEE); return { tokens: n, cost, fee, total: Math.ceil(cost) + fee + GAS, y: y2 }; };
  let q = tokens >= 1 ? at(tokens) : null;
  for (let i = 0; q && q.total > dollars && i < 40; i++) { tokens -= Math.max(1, Math.ceil(tokens * 1e-5)); q = tokens >= 1 ? at(tokens) : null; } // (rounding: never over what you asked to spend)
  return q;
}
// put `tokens` back: { tokens, got (from the curve), fee, out (to your bank), y } or null
export function quoteSell(c, tokens, y = c.y) {
  tokens = Math.floor(tokens);
  if (tokens < 1 || y + tokens > Y0(c)) return null;
  const y2 = y + tokens, got = K(c) / y - K(c) / y2, fee = Math.floor(got * FEE), out = Math.floor(got - fee - GAS);
  return out >= 1 ? { tokens, got, fee, out, y: y2 } : null;
}
// what it'd cost to launch with a dev buy of `dev` dollars (0 = none)
export function quoteLaunch(s, dev) {
  const c = { s, y: s * 1.25 };
  const q = dev > 0 ? quoteBuy(c, dev) : null;
  if (q && q.tokens > s * DEV_MAX) return { over: true };
  return { q, total: LAUNCH_FEE + (q ? q.total : 0) };
}
export const devMax = (s) => { const c = { s, y: s * 1.25 }, y2 = c.y - s * DEV_MAX, cost = K(c) / y2 - K(c) / c.y; return Math.floor(cost * (1 + FEE)) + GAS; };

// ---------- reading ----------
const num = (v) => typeof v === 'number' && Number.isFinite(v);
function parse(tk, v) {
  if (!v || !num(v.y) || !SUPPLIES.includes(v.s) || typeof v.by !== 'string') return null;
  const hd = {};
  for (const [u, n] of Object.entries(v.hd || {})) if (num(n) && n >= 1) hd[u] = Math.floor(n);
  return {
    tk, n: censor(String(v.n || tk).slice(0, 24)), d: censor(String(v.d || '').slice(0, 140)), e: String(v.e || '🪙').slice(0, 8),
    c: /^#[0-9a-f]{6}$/i.test(v.c) ? v.c : '#ff4fa3', s: v.s, by: v.by, bn: censor(String(v.bn || 'Player').slice(0, 16)),
    t: num(v.t) ? v.t : 0, y: v.y, hd, la: num(v.la) ? v.la : 0, v: num(v.v) ? v.v : 0, nt: num(v.nt) ? v.nt : 0, sl: String(v.sl || '0'),
  };
}
// are the launchpad's rules published? Writing a bare trade stamp (rl/{uid}/ct) is refused by older rules. Asked once
// a session (again after a refusal, in case it was only the 1.5 s wait between trades)
let probed = null;
async function probe() {
  if (probed !== null) return probed;
  const f = fbDb(); if (!f) return null;
  for (let i = 0; i < 2; i++) {
    try { await f.M.set(f.M.ref(f.db, `rl/${me()}/ct`), { t: f.M.serverTimestamp(), i: 'probe' }); lastTrade = Date.now(); return (probed = true); }
    catch (e) { if (!denied(e)) return null; await wait(TRADE_GAP + 200); }
  }
  return (probed = false);
}
// the site watches every coin while it's open (one listener, kept a few seconds after it closes)
export function watch() {
  const f = fbDb(); if (!f) return () => {};
  users++; clearTimeout(stopT);
  if (!unsub) {
    const { M, db } = f;
    probe().then((v) => { if (v === false) close(); });
    unsub = M.onValue(M.ref(db, W + 'coins'), (s) => {
      const next = new Map();
      s.forEach((ch) => { const c = parse(ch.key, ch.val()); if (c) next.set(c.tk, c); });
      coins = next; changed(); sweep();
    }, () => { close(); unsub = null; });
  }
  let done = false;
  return () => {
    if (done) return; done = true;
    if (--users <= 0) { users = 0; stopT = setTimeout(() => { if (!users && unsub) { unsub(); unsub = null; } }, 5000); }
  };
}
// coins nobody has held for 2 days: delete them and their logs (the rules allow anyone)
function sweep() {
  const { M, db } = fbDb() || {}; if (!M) return;
  for (const c of coins.values()) {
    if (!dead(c) || net.now() - c.la < DEAD + 60000 || swept.has(c.tk)) continue;
    swept.add(c.tk);
    M.update(M.ref(db), { [W + 'coins/' + c.tk]: null, [W + 'coinTx/' + c.tk]: null }).catch(() => {});
  }
}
export const all = () => [...coins.values()].filter((c) => !dead(c));
export const get = (tk) => coins.get(tk) || null;
// newest first, or by market cap; the king of the hill is the biggest coin that hasn't graduated
export const newest = () => all().sort((a, b) => b.t - a.t);
export const biggest = () => all().sort((a, b) => mcap(b) - mcap(a));
export const king = () => biggest().find((c) => !graduated(c) && c.nt > 1) || null;
export const mine = () => all().filter((c) => c.by === me());
export function bags() {
  return all().filter((c) => bag(c)).map((c) => { const n = bag(c), q = quoteSell(c, n); return { c, n, value: q ? q.out : 0 }; }).sort((a, b) => b.value - a.value);
}
// the last trades of a coin (oldest first): cb(list of { id, u, n, b, a, d, y, t }); returns the unsubscribe
export function watchTx(tk, cb) {
  const f = fbDb(); if (!f) return () => {};
  const { M, db } = f;
  return M.onValue(M.query(M.ref(db, W + 'coinTx/' + tk), M.limitToLast(80)), (s) => {
    const out = [];
    s.forEach((ch) => { const v = ch.val(); if (v && num(v.y) && num(v.a)) out.push({ id: ch.key, u: String(v.u), n: censor(String(v.n || '?').slice(0, 16)), b: !!v.b, a: v.a, d: +v.d || 0, y: v.y, t: +v.t || 0 }); });
    cb(out.sort((a, b) => a.t - b.t));
  }, () => cb([]));
}

// ---------- launching and trading ----------
const newId = () => (me() || 'x').slice(0, 6).replace(/[^A-Za-z0-9]/g, 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const canPay = (n) => Math.max(0, eco.bank) + eco.cash >= n;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export function checkTicker(tk) {
  tk = String(tk || '').toUpperCase();
  if (!/^[A-Z]{3,6}$/.test(tk)) return 'Tickers are 3 to 6 letters';
  if (OFFICIAL[tk] || RESERVED.has(tk)) return `${tk} is already listed on BargeX`;
  if (censor(tk) !== tk) return 'Pick another ticker';
  if (coins.has(tk) && !dead(coins.get(tk))) return `$${tk} is taken`;
  return '';
}
// launch a coin: o = { n, tk, e, c, d, s, dev (dollars for the first bag) }. Resolves '' when it's live, else why not
export async function launch(o) {
  if (!online()) return 'Moonbarge only works when you play online';
  if (state.closed) return 'The launchpad is closed right now';
  if (busy) return 'One moment...';
  const tk = String(o.tk || '').toUpperCase().trim(), n = String(o.n || '').replace(/\s+/g, ' ').trim(), d = String(o.d || '').replace(/[<>]/g, '').trim().slice(0, 140);
  const bad = checkTicker(tk); if (bad) return bad;
  if (n.length < 2 || n.length > 24) return 'Names are 2 to 24 characters';
  if (/[<>]/.test(n) || censor(n) !== n) return 'Pick another name';
  if (censor(d) !== d) return 'Keep the description clean';
  if (!SUPPLIES.includes(o.s)) return 'Pick a total supply';
  const e = EMOJI.includes(o.e) ? o.e : EMOJI[0], c = COLORS.includes(o.c) ? o.c : COLORS[0];
  const dev = Math.max(0, Math.floor(+o.dev || 0));
  const lq = quoteLaunch(o.s, dev);
  if (lq.over) return `The dev buy can be ${Math.round(DEV_MAX * 100)}% of the supply at most (${fmt(devMax(o.s))})`;
  if (dev > 0 && !lq.q) return `A dev buy has to be over ${fmt(GAS)}`;
  if (!canPay(lq.total)) return `You need ${fmt(lq.total - Math.max(0, eco.bank) - eco.cash)} more`;
  const { M, db } = fbDb();
  busy = true;
  let paid = false;
  try {
    // a free slot: one never used, or one whose coin has died (it goes in the same update)
    const slots = (await M.get(M.ref(db, W + 'coinSlot/' + me()))).val() || {};
    if ((await M.get(M.ref(db, W + 'coins/' + tk))).exists()) { busy = false; return `$${tk} is taken`; }
    let sl = -1, gone = null;
    for (let i = 0; i < SLOTS && sl < 0; i++) {
      const old = slots[i];
      if (!old) { sl = i; break; }
      const v = (await M.get(M.ref(db, W + 'coins/' + old))).val();
      if (!v || v.by !== me()) sl = i; // gone, or handed on to another holder
      else if (!Object.keys(v.hd || {}).length && net.now() - (+v.la || 0) > DEAD + 60000) { sl = i; gone = old; }
    }
    if (sl < 0) { busy = false; return `You can have ${SLOTS} live coins at once. Close one first (on its page)`; }
    const q = lq.q, y = q ? q.y : o.s * 1.25, TS = M.serverTimestamp();
    const rec = { n, d, e, c, s: o.s, by: me(), bn: myName(), t: TS, y, la: TS, v: q ? Math.round(q.cost) : 0, nt: q ? 1 : 0, sl: String(sl) };
    if (q) rec.hd = { [me()]: q.tokens };
    const upd = { [W + 'coins/' + tk]: rec, [W + 'coinSlot/' + me() + '/' + sl]: tk, [`rl/${me()}/cl`]: { t: TS, i: tk } };
    if (q) upd[W + 'coinTx/' + tk + '/' + newId()] = { u: me(), n: myName(), b: true, a: q.tokens, d: Math.round(q.cost), y, t: TS };
    if (gone) { upd[W + 'coins/' + gone] = null; upd[W + 'coinTx/' + gone] = null; }
    if (!payFromBank(lq.total, `Launched $${tk}`.slice(0, 24))) { busy = false; return `You need ${fmt(lq.total)}`; } // (review ECO-12: paid first)
    paid = true; saveSoon();
    await M.update(M.ref(db), upd);
  } catch (e) {
    busy = false;
    if (paid) { addBank(lq.total, `Launch refund $${tk}`.slice(0, 24)); saveSoon(); }
    if (denied(e)) {
      if ((await probe()) === false) { close(); return 'The launchpad is closed right now'; }
      return 'You can launch one coin every 10 minutes. Try again soon';
    }
    return "Couldn't launch it. Try again";
  }
  busy = false;
  ctx?.sound?.(); saveSoon(); changed();
  return '';
}
// buy with `amount` dollars (buy = true) or sell `amount` tokens. Resolves { err } or { tokens, dollars }
export async function trade(tk, buy, amount) {
  if (!online()) return { err: 'Moonbarge only works when you play online' };
  if (state.closed) return { err: 'The launchpad is closed right now' };
  if (busy) return { err: 'One moment...' };
  const { M, db } = fbDb();
  busy = true;
  const gap = TRADE_GAP - (Date.now() - lastTrade);
  if (gap > 0) await wait(gap);
  try {
    for (let tries = 0; tries < 4; tries++) {
      const v = (await M.get(M.ref(db, W + 'coins/' + tk))).val(), c = parse(tk, v);
      if (!c || dead(c)) return { err: 'That coin is dead' };
      const mine = bag(c);
      let q;
      if (buy) {
        q = quoteBuy(c, amount);
        if (!q) return { err: c.y - 1 < c.s / 4 ? 'Sold out: every token is in someone\'s bag' : `Spend more than ${fmt(GAS)} (gas)` };
        if (!canPay(q.total)) return { err: `You need ${fmt(q.total - Math.max(0, eco.bank) - eco.cash)} more` };
      } else {
        if (amount > mine) return { err: mine ? `You hold ${mine.toLocaleString('en-US')} $${tk}` : `You don't hold any $${tk}` };
        q = quoteSell(c, amount);
        if (!q) return { err: 'Too small to sell (gas is $5)' };
      }
      const id = newId(), TS = M.serverTimestamp(), left = buy ? mine + q.tokens : mine - q.tokens;
      const dollars = Math.round(buy ? q.cost : q.got), why = `Bought $${tk}`.slice(0, 24);
      if (buy && !payFromBank(q.total, why)) return { err: `You need ${fmt(q.total)}` }; // (review ECO-12: paid first, refunded if refused)
      const refund = () => { if (buy) addBank(q.total, `Refund $${tk}`.slice(0, 24)); };
      try {
        await M.update(M.ref(db), {
          [W + `coins/${tk}/y`]: q.y, [W + `coins/${tk}/hd/${me()}`]: left > 0 ? left : null, [W + `coins/${tk}/la`]: TS,
          [W + `coins/${tk}/nt`]: c.nt + 1, [W + `coins/${tk}/v`]: Math.round(c.v + dollars),
          [W + `coinTx/${tk}/${id}`]: { u: me(), n: myName(), b: !!buy, a: q.tokens, d: dollars, y: q.y, t: TS },
          [`rl/${me()}/ct`]: { t: TS, i: id },
        });
      } catch (e) {
        refund();
        if (!denied(e)) return { err: "Couldn't trade. Try again" };
        // refused: someone traded first (the curve moved: quote again), or the rules aren't published
        const now = (await M.get(M.ref(db, W + `coins/${tk}/y`))).val();
        if (now !== c.y) continue;
        if ((await probe()) === false) { close(); return { err: 'The launchpad is closed right now' }; }
        await wait(TRADE_GAP); continue;
      }
      lastTrade = Date.now();
      if (!buy) addBank(q.out, `Sold $${tk}`.slice(0, 24));
      ctx?.sound?.(); saveSoon(); changed();
      return { tokens: q.tokens, dollars: buy ? q.total : q.out };
    }
    return { err: 'The price keeps moving. Try again' };
  } finally { busy = false; }
}
// the owner closes their coin (Dain, 2026-12-18): their whole bag is sold back into the curve (a bag too small to clear
// the gas goes back for nothing), then the coin is handed to the biggest other holder (by / bn change; their name from
// the online list or the trade log), or, with nobody else holding any, deleted with its log. The owner's launch slot is
// freed either way. Resolves { err } or { out (dollars from the sale), to (new owner's name) | closed: true }
export async function closeCoin(tk) {
  if (!online()) return { err: 'Moonbarge only works when you play online' };
  if (state.closed) return { err: 'The launchpad is closed right now' };
  if (busy) return { err: 'One moment...' };
  const { M, db } = fbDb();
  busy = true;
  let out = 0;
  try {
    for (let tries = 0; tries < 6; tries++) {
      const v = (await M.get(M.ref(db, W + 'coins/' + tk))).val(), c = parse(tk, v);
      if (!c) return { err: 'That coin is already gone' };
      if (c.by !== me()) return { err: 'Only the owner can close it' };
      const mine = bag(c);
      if (mine > 0) {
        const gap = TRADE_GAP - (Date.now() - lastTrade);
        if (gap > 0) await wait(gap);
        const q = quoteSell(c, mine) || { tokens: mine, got: 0, out: 0, y: c.y + mine };
        const id = newId(), TS = M.serverTimestamp();
        try {
          await M.update(M.ref(db), {
            [W + `coins/${tk}/y`]: q.y, [W + `coins/${tk}/hd/${me()}`]: null, [W + `coins/${tk}/la`]: TS,
            [W + `coins/${tk}/nt`]: c.nt + 1, [W + `coins/${tk}/v`]: Math.round(c.v + q.got),
            [W + `coinTx/${tk}/${id}`]: { u: me(), n: myName(), b: false, a: q.tokens, d: Math.round(q.got), y: q.y, t: TS },
            [`rl/${me()}/ct`]: { t: TS, i: id },
          });
        } catch (e) {
          if (!denied(e)) return { err: "Couldn't sell your bag. Try again" };
          if ((await probe()) === false) { close(); return { err: 'The launchpad is closed right now' }; }
          await wait(TRADE_GAP); continue; // someone traded first: quote again
        }
        lastTrade = Date.now();
        if (q.out > 0) { out += q.out; addBank(q.out, `Sold $${tk}`.slice(0, 24)); }
        saveSoon(); continue; // read it again before handing it on
      }
      const slot = (await M.get(M.ref(db, W + `coinSlot/${me()}/${c.sl}`))).val();
      const upd = slot === tk ? { [W + `coinSlot/${me()}/${c.sl}`]: null } : {};
      const next = Object.entries(c.hd).filter(([u]) => u !== me()).sort((a, b) => b[1] - a[1])[0];
      let to = '';
      if (next) {
        to = await holderNameOf(tk, next[0]);
        upd[W + `coins/${tk}/by`] = next[0]; upd[W + `coins/${tk}/bn`] = to;
      } else { upd[W + 'coins/' + tk] = null; upd[W + 'coinTx/' + tk] = null; }
      try { await M.update(M.ref(db), upd); } catch (e) {
        if (!denied(e)) return { err: "Couldn't close it. Try again" };
        if ((await probe()) === false) { close(); return { err: 'The launchpad is closed right now' }; }
        await wait(600); continue; // someone bought in meanwhile: hand it to them instead
      }
      ctx?.sound?.(); changed();
      return next ? { out, to } : { out, closed: true };
    }
    return { err: 'The price keeps moving. Try again' };
  } finally { busy = false; }
}
// a holder's name: online now, else their latest trade on this coin
async function holderNameOf(tk, uid) {
  const clean = (n) => String(n || '').replace(/[<>]/g, '').trim().slice(0, 16);
  const p = net.players?.[uid];
  if (p && clean(p.rn || p.n)) return clean(p.rn || p.n);
  try {
    const { M, db } = fbDb();
    const s = (await M.get(M.query(M.ref(db, W + 'coinTx/' + tk), M.limitToLast(300)))).val() || {};
    const t = Object.values(s).filter((x) => x && x.u === uid).sort((a, b) => (+b.t || 0) - (+a.t || 0))[0];
    if (t && clean(t.n)) return clean(t.n);
  } catch { /* fall through */ }
  return 'Holder';
}
// the creator rewrites the description / logo
export async function edit(tk, d, e) {
  const c = coins.get(tk), f = fbDb();
  if (!c || !f || c.by !== me()) return 'Only the creator can edit it';
  d = String(d || '').replace(/[<>]/g, '').trim().slice(0, 140);
  if (censor(d) !== d) return 'Keep the description clean';
  try { await f.M.update(f.M.ref(f.db), { [W + `coins/${tk}/d`]: d, ...(EMOJI.includes(e) ? { [W + `coins/${tk}/e`]: e } : {}) }); return ''; } catch { return "Couldn't save it"; }
}
// tests
export const _set = (list) => { coins = new Map(list.map((c) => [c.tk, c])); changed(); };
