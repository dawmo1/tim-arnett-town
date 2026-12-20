// Contracts (bounties) between players: pay to put a price on another online player's head; everyone sees it (a red
// blip, the amount on their name tag and in the player list); whoever kills them collects it.
// - rooms/WORLD/bounties/{targetUid} = { a: total, n: target's name, by: { placerUid: dollars }, t: last added (ms) }.
//   Placing runs a transaction that adds to the total (several players can chip in, up to CAP); the money leaves your
//   account only once it's committed, so a refused write (the rules not published yet) costs nothing.
// - Collecting: the VICTIM's game confirms it. Its own death knows who landed the last blow (the 'hit' event's from,
//   which the rules make the sender's real uid). It takes the bounty away in a transaction (so it can only ever be
//   paid once: a second delete finds nothing) and writes the killer a payout (payouts.js): w 'hit' for what others put
//   up, w 'refund' (b 'self') for any part the killer put up themselves (you can't collect your own contract). Payouts
//   still owed are kept in localStorage until they're written, so a dropped connection retries them.
// - Expiry: TTL after the last money went in, any game may take an expired bounty away (again a transaction, so only
//   one does) and refund every placer through payouts.
import { eco, payFromBank, payUpTo, addBank } from './economy.js';
import { onPayout, writePayout, newPayoutId } from './payouts.js';

export const MIN = 1000, MAX = 100000, CAP = 250000; // dollars: per placement, and the most on one head
export const TTL = 48 * 3600000; // real hours a contract stays up after the last money went in
// Survive it (Dain, 2026-12-13): stay alive for 15 minutes of play with a contract on you and the money is yours. Only
// time online and alive counts (the target's own game keeps it, in localStorage, per contract); then it takes the
// contract away itself (the rules let a target delete their own) and banks the whole of it.
export const SURVIVE = 15 * 60000;
const SURV = 'tat-bounty-surv';
let surv = { since: 0, ms: 0 }, survAt = 0, claiming = false;
try { surv = { since: 0, ms: 0, ...(JSON.parse(localStorage.getItem(SURV) || 'null') || {}) }; } catch { /* private mode */ }
const keepSurv = () => { try { localStorage.setItem(SURV, JSON.stringify(surv)); } catch { /* private mode */ } };
const PER_MIN = 3; // placements a minute
const OWED = 'tat-bounty-owed';
export const SITE = 'Loose Ends'; // the phone's contracts board (src/web/sites/looseends.js)

// main.js: { db() -> { M, room } | null, uid(), players() -> { uid: { n, s } }, online(), now() (server time), myName(),
//   feed(text), text(from, msg), kill(text) (a kill-feed line for everyone else), sound(), save(), pos() -> { x, z },
//   posOf(uid) -> { x, z } | null }
let ctx = null, ref = null, off = null, uidOn = '', timer = 0, loaded = false, avail = null, expT = 0;
export const list = {}; // targetUid -> { a, n, by, t }, as the database has it
const recent = [];
let listener = null;
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* the page went away */ } };
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const short = (n) => (n >= 1000 ? '$' + (Math.round(n / 100) / 10).toString().replace(/\.0$/, '') + 'K' : fmt(n));
const whole = (n) => Math.floor(+n || 0);
const nameOf = (uid) => String(ctx?.players()?.[uid]?.n || list[uid]?.n || 'Someone').slice(0, 16);
const isOn = (uid) => !!(uid && ctx?.players()?.[uid]);
let owed = [];
try { owed = JSON.parse(localStorage.getItem(OWED) || '[]') || []; } catch { owed = []; }
const keepOwed = () => { try { localStorage.setItem(OWED, JSON.stringify(owed)); } catch { /* private mode */ } };

export function initBounty(c) {
  ctx = c;
  clearInterval(timer); timer = setInterval(tick, 3000);
  onPayout('hit', (r) => {
    addBank(r.a, `Contract: ${r.n}`.slice(0, 24));
    ctx.text(SITE, `You collected the ${fmt(r.a)} contract on ${r.n || 'your target'}. It's in your bank.`);
    ctx.sound?.();
  });
  onPayout('refund', (r) => {
    addBank(r.a, 'Contract refund');
    ctx.text(SITE, r.b === 'self' ? `You took out ${r.n || 'your target'} yourself, so the ${fmt(r.a)} you put on them came back to your bank.`
      : `Nobody collected your contract on ${r.n || 'your target'} in time. Your ${fmt(r.a)} is back in your bank.`);
  });
  tick();
}
// the bounty on uid in dollars (0 = none)
export const amount = (uid) => whole(list[uid]?.a);
export const on = (uid) => amount(uid) > 0;
export const online = () => !!ctx?.online();
// false once the database refused a contract (its rules aren't published yet): the site says so
export const available = () => avail !== false && !!ctx?.db?.();
export const ready = () => loaded;

function tick() {
  if (!ctx) return;
  const d = ctx.db?.(), uid = ctx.uid?.();
  if (!d || !uid) return;
  if (!ref || uidOn !== uid) {
    off?.(); uidOn = uid;
    ref = d.M.child(d.room, 'bounties');
    off = d.M.onValue(ref, (s) => took(s.val() || {}), () => { avail = false; changed(); });
  }
  if (owed.length) flushOwed(false);
  if (loaded && Date.now() > expT) { expT = Date.now() + 10 * 60000; expireOld(); }
  if (loaded) survive(uid);
}
// the clock on our own head: 3 s ticks while we're online and alive, gaps (offline, a frozen tab) don't count
function survive(me) {
  const b = list[me], now = Date.now(), step = Math.min(10000, now - (survAt || now)); survAt = now;
  if (!b) { if (surv.since) { surv = { since: 0, ms: 0 }; keepSurv(); } return; }
  if (surv.since !== b.first) surv = { since: b.first, ms: 0 }; // (a new contract: from zero; a top-up keeps the clock)
  if (!ctx.online() || ctx.alive?.() === false || ctx.hiding?.()) { keepSurv(); return; } // (inside a place of your own: the clock waits; Dain 2026-12-14, no hiding in the garage)
  surv.ms += step; keepSurv();
  if (surv.ms >= SURVIVE && !claiming) claimSurvived(me);
}
export const survivedLeft = () => Math.max(0, SURVIVE - surv.ms); // (for the site: how long until our own contract pays us)
async function claimSurvived(me) {
  const d = ctx.db(); if (!d) return;
  claiming = true;
  let gone = null;
  try {
    const res = await d.M.runTransaction(d.M.child(d.room, 'bounties/' + me), (cur) => { gone = cur; return null; }, { applyLocally: false });
    if (!res?.committed || !gone || typeof gone !== 'object') return;
  } catch (err) { console.warn('contract survive', err); return; } finally { claiming = false; }
  const a = Math.min(CAP, whole(gone.a));
  surv = { since: 0, ms: 0 }; keepSurv();
  delete list[me]; changed();
  if (!(a > 0)) return;
  addBank(a, 'Survived a contract');
  try { ctx.save?.(); } catch { /* ignore */ }
  ctx.text(SITE, `You stayed alive for ${SURVIVE / 60000} minutes with a contract on you. The ${fmt(a)} is yours, in your bank.`);
  ctx.sound?.();
  const text = `${String(ctx.myName() || 'Someone').slice(0, 16)} survived the ${fmt(a)} contract on them`;
  ctx.feed(text); ctx.kill(text);
}
// a new copy of every bounty: feed lines for what went up, then the page
function took(all) {
  const me = ctx.uid();
  for (const k of Object.keys(list)) if (!all[k]) delete list[k];
  for (const [k, b] of Object.entries(all)) {
    if (!b || typeof b !== 'object' || !(whole(b.a) > 0)) { delete list[k]; continue; }
    const was = whole(list[k]?.a), now = whole(b.a);
    list[k] = { a: now, n: String(b.n || 'Someone').slice(0, 16), by: b.by && typeof b.by === 'object' ? b.by : {}, t: +b.t || 0, first: list[k]?.first || (k === me && surv.since && was === 0 ? surv.since : +b.t || 1) };
    if (!loaded) { if (k === me) { ctx.feed(`There's a ${fmt(now)} contract on your head`); ctx.alert?.(now, now); } continue; }
    if (now > was && k === me) ctx.alert?.(now, now - was); // the big on-screen warning (main.js)
    if (now > was) ctx.feed(k === me ? `Someone put ${fmt(now - was)} on your head` : `${was ? 'The contract' : 'A contract'} on ${list[k].n} is now ${fmt(now)}`);
  }
  if (!loaded) { loaded = true; expT = Date.now() + 5000 + Math.random() * 20000; } // (spread out: everyone joining at once mustn't all race for the refunds)
  changed();
}

// open contracts: [{ uid, n, a, on (online), mine (what you put in), dist (m, or null), left (ms until it runs out) }], biggest first
export function contracts() {
  const me = ctx?.uid(), p = ctx?.pos?.(), now = ctx?.now?.() ?? Date.now();
  return Object.entries(list).map(([uid, b]) => {
    const q = uid === me ? p : ctx?.posOf?.(uid);
    return { uid, n: isOn(uid) ? nameOf(uid) : b.n, a: b.a, on: isOn(uid), me: uid === me, mine: whole(b.by?.[me]), dist: q && p ? Math.hypot(q.x - p.x, q.z - p.z) : null, left: Math.max(0, b.t + TTL - now) };
  }).sort((x, y) => y.a - x.a);
}
// online players you can put a contract on: [{ uid, name, a (already on them) }], by name
export function people() {
  if (!ctx?.online()) return [];
  const me = ctx.uid();
  return Object.entries(ctx.players() || {}).filter(([u, p]) => u !== me && p).map(([uid, p]) => ({ uid, name: String(p.n || 'Player').slice(0, 16), a: amount(uid) })).sort((a, b) => a.name.localeCompare(b.name));
}
export function waitMs() {
  const now = Date.now(); while (recent.length && now - recent[0] > 60000) recent.shift();
  return recent.length < PER_MIN ? 0 : 60000 - (now - recent[0]);
}
const funds = () => Math.max(0, eco.bank) + eco.cash;
function check(to, a) {
  if (!ctx?.online()) return 'Contracts only work when you play online';
  if (!available()) return 'Contracts are unavailable right now';
  if (to === ctx.uid()) return "You can't put a contract on yourself";
  if (ctx.noContract?.(to)) return ctx.noContract(to); // a crewmate or an ally, and the crew doesn't allow it (src/crews.js)
  if (!isOn(to)) return "They aren't online right now";
  if (!(a >= MIN)) return `${fmt(MIN)} at least`;
  if (a > MAX) return `${fmt(MAX)} at most per contract`;
  if (amount(to) + a > CAP) return amount(to) >= CAP ? `${nameOf(to)} already has the most a head can carry (${fmt(CAP)})` : `${fmt(CAP - amount(to))} at most more on ${nameOf(to)} (${fmt(CAP)} a head)`;
  if (funds() < a) return "You don't have that much";
  const w = waitMs(); if (w) return `Too many contracts. Try again in ${Math.ceil(w / 1000)} s`;
  return '';
}
// put a dollars on to's head: resolves '' when it's up (and paid for), else why not
export async function place(to, a) {
  a = whole(a);
  const e = check(to, a); if (e) return e;
  const d = ctx.db(), me = ctx.uid(), n = nameOf(to), why = `Contract: ${n}`.slice(0, 24);
  // (review ECO-12: paid before it goes up, bank first, then cash; refunded if it doesn't go up)
  if (!payFromBank(a, why)) return `You need ${fmt(a)}`;
  try { ctx.save?.(); } catch { /* ignore */ }
  const refund = () => { addBank(a, why + ' (refund)'); try { ctx.save?.(); } catch { /* ignore */ } };
  recent.push(Date.now());
  let res;
  try { res = await putUp(d, to, a, me, n); } catch (err) {
    console.warn('contract', err); refund();
    if (PERM(err)) { avail = false; changed(); return 'Contracts are unavailable right now'; }
    return "The contract didn't go through. Try again";
  }
  if (res !== 'ok') { refund(); return `${n} already has the most a head can carry (${fmt(CAP)})`; }
  changed();
  return '';
}

const PERM = (e) => /permission/i.test(String(e?.code || e?.message || e));
// A new contract is written whole (only if there's none yet); adding to one writes just the total, the time and your own
// share (the rules check the two go up by the same amount and that nobody else's share or the name changes). Someone
// adding at the same moment makes ours fail the check: read it again and retry.
async function putUp(d, to, a, me, n) {
  const r = d.M.child(d.room, 'bounties/' + to);
  const v2 = (await ctx.rulesP2?.()) === true; // (t0: when it was put up, for the 15-minute rule; older rules refuse the field)
  for (let i = 0; ; i++) {
    const cur = (await d.M.get(r)).val();
    const was = cur && typeof cur === 'object' && whole(cur.a) > 0 ? cur : null;
    if ((was ? +was.a : 0) + a > CAP) return 'cap';
    try {
      if (!was) {
        const res = await d.M.runTransaction(r, (c) => (c ? undefined : { a, n, by: { [me]: a }, t: Math.round(ctx.now()), ...(v2 ? { t0: Math.round(ctx.now()) } : {}) }), { applyLocally: false });
        if (res?.committed) return 'ok';
        continue; // (someone put one up first: add to theirs)
      }
      await d.M.update(r, { a: +was.a + a, t: Math.round(ctx.now()), ['by/' + me]: (+was.by?.[me] || 0) + a });
      return 'ok';
    } catch (err) { if (!PERM(err) || i >= 3) throw err; }
  }
}
// The 2026-12-15 rules: the contract goes and its payouts appear in one update, which the rules check against the
// contract as it was (the killer named once in bdone/{target}, the amounts, ids from the target and the contract's time,
// so each can only be written once). Another player adding at the same moment fails the check: read it again.
// payouts(B) -> { path: record } for the contract B. Resolves B (what was taken away), or null.
async function takeAway(d, uid, payouts, still = () => true) {
  const r = d.M.child(d.room, 'bounties/' + uid);
  for (let i = 0; i < 4; i++) {
    const B = (await d.M.get(r)).val();
    if (!B || typeof B !== 'object' || !still(B)) return null;
    try { await d.M.update(d.room, { ['bounties/' + uid]: null, ...payouts(B) }); return B; }
    catch (err) { if (!PERM(err)) { console.warn('contract', err); return null; } }
  }
  return null;
}
const payRec = (d, B, uid, a, w, n, b) => ({ a, w, n, t: d.M.serverTimestamp(), g: uid, bt: B.t, ...(b ? { b } : {}) });

// Our own death (main.js die()). killer: the uid of the player whose blow finished us ('' = nobody / the police /
// ourselves), killerName: how the game names them. Resolves the amount paid out (0 = none).
export async function onMyDeath(killer, killerName) {
  if (!ctx || !killer || killer === 'police' || !ctx.online()) return 0;
  const d = ctx.db(), me = ctx.uid();
  if (!d || killer === me || !on(me)) return 0;
  let gone = null, prize = 0;
  const n = String(ctx.myName() || list[me]?.n || 'Someone').slice(0, 16);
  if ((await ctx.rules?.()) === true) {
    gone = await takeAway(d, me, (B) => {
      const own = +B.by?.[killer] || 0, win = (+B.a || 0) - own, out = { ['bdone/' + me]: { k: killer, t: d.M.serverTimestamp() } };
      if (win > 0) out[`payouts/${killer}/h${me}${B.t}`] = payRec(d, B, me, win, 'hit', n);
      if (own > 0) out[`payouts/${killer}/s${me}${B.t}`] = payRec(d, B, me, own, 'refund', n, 'self');
      return out;
    });
    if (!gone) return 0;
    prize = (+gone.a || 0) - (+gone.by?.[killer] || 0);
  } else {
    try {
      // (null whatever is there: the value we were handed on the run that commits is what we took away)
      const res = await d.M.runTransaction(d.M.child(d.room, 'bounties/' + me), (cur) => { gone = cur; return null; }, { applyLocally: false });
      if (!res?.committed) return 0;
    } catch (err) { console.warn('contract collect', err); return 0; }
    if (!gone || typeof gone !== 'object') return 0; // (nothing there after all: someone already collected it)
    const total = Math.min(CAP, whole(gone.a)), own = Math.min(total, whole(gone.by?.[killer])), t = Math.round(ctx.now());
    prize = total - own;
    if (prize > 0) owed.push({ to: killer, id: newPayoutId('h'), r: { a: prize, w: 'hit', n, t } });
    if (own > 0) owed.push({ to: killer, id: newPayoutId('r'), r: { a: own, w: 'refund', n, b: 'self', t } });
    keepOwed(); flushOwed();
  }
  if (prize > 0) {
    const text = `${String(killerName || nameOf(killer)).slice(0, 16)} collected the ${fmt(prize)} contract on ${n}`;
    ctx.feed(text); ctx.kill(text);
  }
  delete list[me]; changed();
  return prize;
}
let flushing = false, flushAt = 0;
async function flushOwed(force = true) {
  if (flushing || !ctx?.db?.() || (!force && Date.now() < flushAt)) return;
  flushing = true;
  try {
    for (const o of owed.slice()) {
      if (await writePayout(o.to, o.r, o.id)) { owed = owed.filter((x) => x.id !== o.id); keepOwed(); } // (same id again: a retry overwrites nothing new)
      else flushAt = Date.now() + 30000; // (refused: tried again in 30 s)
    }
  } finally { flushing = false; }
}

// contracts nobody collected in time: take each away (only one game manages it) and give every placer their money back
export async function expireOld() {
  const d = ctx?.db?.(); if (!d) return 0;
  const lim = ctx.now() - TTL;
  let n = 0;
  for (const [uid, b] of Object.entries(list)) {
    if (!(b.t > 0 && b.t < lim)) continue;
    if ((await ctx.rules?.()) === true) {
      const name = String(b.n || 'Someone').slice(0, 16);
      const B = await takeAway(d, uid, (B) => {
        const out = {};
        for (const [p, a] of Object.entries(B.by || {})) if (+a > 0) out[`payouts/${p}/x${uid}${B.t}`] = payRec(d, B, uid, +a, 'refund', name);
        return out;
      }, (B) => +B.t < lim);
      if (B) n++;
      continue;
    }
    let gone = null;
    try {
      const res = await d.M.runTransaction(d.M.child(d.room, 'bounties/' + uid), (cur) => {
        gone = null;
        if (!cur || typeof cur !== 'object' || !(+cur.t < lim)) return; // (gone already, or topped up since: leave it)
        gone = cur; return null;
      }, { applyLocally: false });
      if (!res?.committed || !gone) continue;
    } catch (err) { console.warn('contract expiry', err); continue; }
    const name = String(gone.n || 'Someone').slice(0, 16), t = Math.round(ctx.now());
    for (const [p, a] of Object.entries(gone.by || {})) if (whole(a) > 0) owed.push({ to: p, id: newPayoutId('x'), r: { a: Math.min(CAP, whole(a)), w: 'refund', n: name, t } });
    keepOwed(); n++;
  }
  if (n) flushOwed();
  return n;
}
// tests
export const _took = took;
export const _owed = () => owed;
export const _reset = () => { for (const k of Object.keys(list)) delete list[k]; loaded = false; avail = null; owed = []; recent.length = 0; ref = null; off = null; uidOn = ''; };
