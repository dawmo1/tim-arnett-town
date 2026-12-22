// Crew businesses (Dain, 2026-12-17: "make it so leaders can start a crewwide business that are bigger businesses that
// cost a bit more money with more risk but in return drive even bigger profits"). Online only, run from the Crew app's
// Business tab (src/web/sites/crews.js). A crew can own one of each kind, each in a real building (SPOTS) it picks:
// - the leader buys it from the crew treasury; it makes stock from supplies while someone in the crew is online
//   (KINDS: a unit every `secs` seconds), and every sale's money goes back into the treasury
// - supplies: a supply run (any member: steal a truck and bring it to the door) or bought from the treasury (officers)
// - upkeep: a day's running cost from the treasury (paid automatically when it's due, if the treasury has it; up to
//   3 days ahead by hand). Unpaid, production stops
// - sell mission (officers start it): the stock goes into up to 4 vans; each crew member drives one to a buyer across
//   town (events/biz.js bizsell, the cops are always told). A van that's lost loses its share
// - heat: making and selling stock builds it. High heat brings a police raid: 3 minutes' warning, and unless someone
//   from the crew is at the door when it lands, half the stock is seized
// - rival crews at war with you can raid it: stand at the door for RAID_SECS with nobody from the owning crew close and
//   they steal RAID_CUT of the stock, fenced at half price into their own treasury (once every RAID_GAP per business)
// - whoever does a job for it (supply run, a van delivered, defending a raid) gets a small bonus into their own bank,
//   paid by their own game (BONUS: it never touches the treasury), and is listed as a helper
//
// Database (rooms/WORLD, rules in database.rules.json, abuse cases in tools/rules-test.mjs):
//   cbiz/{cid}/{kind} = { b: spot id, t: bought, u: upkeep paid until, sp: supplies, s: stock, pt: produced up to,
//                         h: heat 0-100, pr?: police raid start, rx?: last rival raid, ot?: sale start,
//                         o?: units still on the road, sl?: { 0-3: { n: units, u?: driver, c?: when they took it } },
//                         hp?: { uid: { n, c: jobs done, t } } }
// Treasury moves the rules tie to these: buying (bn stamp: the price), upkeep (bu: u moves on a day), supplies bought
// (bs: sp to full, cost per unit), a van delivered (bd, i = kind + share: n x unit, the share gone, o down by n, taken
// 60 s+ before), a rival raid (bx, i = cid/kind: half the stolen units' value). Production is bounded by time (a unit
// per secs since pt) and supplies; the stamps are rl/{uid}/bp (probe) bn bu bs br (supply run) bd bx.
import { net, fbDb, probeRules } from './net.js';
import { STORY } from './story/mode.js';
import { addBank } from './economy.js';
import * as C from './crews.js';
import { V } from './vehicles.js';
import { startCrewJob, busy as bizBusy } from './biz.js';
import { SPOTS } from './city/crewspots.js';
import * as THREE from 'three';
import * as Wd from './world.js';
import { textTexture } from './util.js';

// price / upkeep (a day) from the treasury; cap: units of stock (and of supplies); unit: what a unit sells for;
// secs: a unit every secs while someone's online; supc: a unit of supplies bought; run: supplies a supply run brings;
// heat: how fast it draws the police
export const KINDS = {
  print: { name: 'Counterfeit print shop', short: 'Print shop', product: 'fake bills', price: 150000, upkeep: 2000, cap: 60, unit: 1000, secs: 90, supc: 250, run: 30, heat: 0.8, ti: V.VAN, what: 'van', sell: 'Wash run', color: '#43a047' },
  lab: { name: 'Drug lab', short: 'Drug lab', product: 'product', price: 250000, upkeep: 3500, cap: 80, unit: 1400, secs: 90, supc: 350, run: 40, heat: 1, ti: V.VAN, what: 'van', sell: 'Sell mission', color: '#8e24aa' },
  dock: { name: 'Smuggling dock', short: 'Smuggling dock', product: 'smuggled cargo', price: 400000, upkeep: 5000, cap: 100, unit: 2000, secs: 108, supc: 500, run: 50, heat: 1.2, ti: V.TRUCK, what: 'truck', sell: 'Cargo run', color: '#1e88e5' },
};
export const ORDER = ['print', 'lab', 'dock'];
export { SPOTS };
export const spotById = (id) => SPOTS.find((s) => s.id === id);
export const DAY = 86400000, PREPAY = 3; // upkeep is paid a day at a time, at most 3 days ahead
export const MIN_SELL = 10, SHARE = 25, MAX_SHARES = 4; // a sale needs 10 units; a van carries up to 25 (at most 4 vans)
export const SALE_TTL = 45 * 60000, MIN_DRIVE = 60000; // vans not delivered in 45 min are lost; a van takes 60 s+
export const RAID_WARN = 180000, DEFEND_R = 70, SEIZE = 0.5; // police raid: 3 min warning; a member this close holds it
export const HEAT_UNIT = 0.5, HEAT_SALE = 20, HEAT_RUN = 4, HEAT_DECAY = 6, HEAT_RAID = 50; // per unit, per sale, per run, an hour, raids from
export const RAID_SECS = 45, RAID_R = 25, RAID_CUT = 0.25, RAID_GAP = 2 * 3600000; // rival raid
export const BONUS = { supply: 1500, sell: 0.04, defend: 2500, raid: 0.1 }; // helpers' own pay: $, share of value, $, share of the take
const OFFLINE_CUT = 15 * 60000; // production only counts while someone's on: a gap longer than this is skipped

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const W = C.db.W, TS = () => C.db.TS(), up = (o) => C.db.up(o);
let ctx = null, timer = 0, uidOn = '';
export const S = { all: {}, loaded: false };
export let avail = null; // the crew business rules: null not known, true published, false refused
let listener = null;
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* page gone */ } C.poke?.(); };

// main.js: { name(), pos(), playing(), dead(), inside(), others() -> [{ uid, x, z, dead }], feed, announce, text, sound,
//   save, waypoint(x, z), crime(type, x, z) }
export function initCrewBiz(c) {
  ctx = c;
  if (STORY) return;
  clearInterval(timer); timer = setInterval(tick, 1000);
  C.hooks.disband.push((id, o) => { if (avail === true && S.all[id]) o[`${W}cbiz/${id}`] = null; });
}
export const online = () => !STORY && !!fbDb() && !!net.uid;
export const ready = () => online() && S.loaded && C.ready();
// my crew's business of a kind, or null
export const mineOf = (k, cid = C.myId()) => { const r = cid && S.all[cid]?.[k]; return r && typeof r === 'object' && KINDS[k] ? r : null; };
export const owned = (cid = C.myId()) => ORDER.filter((k) => mineOf(k, cid));
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
export const upkeepLeft = (r) => num(r.u) - net.now();
export const value = (k, n) => Math.floor(n) * KINDS[k].unit;
// units a share of n units, for a sale of total
export function shares(total) {
  const n = Math.min(MAX_SHARES, Math.max(1, Math.ceil(total / SHARE))), out = [];
  for (let i = 0; i < n; i++) out.push(Math.floor(total / n) + (i < total % n ? 1 : 0));
  return out;
}
export const saleOn = (r) => !!r && (typeof r.o === 'number' || !!r.sl);
export const raidOn = (r) => !!r && typeof r.pr === 'number';
export const helpers = (r) => Object.entries(r?.hp || {}).map(([uid, h]) => ({ uid, n: String(h?.n || 'Player').slice(0, 16), c: num(h?.c) })).sort((a, b) => b.c - a.c);

// ---------- listening ----------
// Only our own crew's businesses and, during a war, the rival's (for raids and blips): never the whole cbiz tree, so a
// crew's 20 s bookkeeping isn't sent to every player online.
const subs = new Map(); // cid -> unsubscribe
let gotMine = '';
function listen() {
  const d = fbDb(); if (!d || !net.uid) return;
  if (uidOn !== net.uid) { for (const f of subs.values()) f(); subs.clear(); S.all = {}; S.loaded = false; gotMine = ''; uidOn = net.uid; }
  if (!C.ready()) return;
  const mine = C.myId() || '', w = C.myWar(), want = new Set();
  if (mine) want.add(mine);
  if (w?.active && w.o) want.add(w.o);
  for (const [cid, f] of subs) if (!want.has(cid)) { f(); subs.delete(cid); delete S.all[cid]; }
  if (!mine) { S.loaded = true; gotMine = ''; }
  else if (gotMine !== mine) S.loaded = subs.has(mine) && S.loaded;
  for (const cid of want) {
    if (subs.has(cid)) continue;
    let first = true;
    subs.set(cid, d.M.onValue(d.M.ref(d.db, W + 'cbiz/' + cid), (s) => {
      const v = s.val(), was = S.all;
      S.all = { ...S.all, [cid]: v && typeof v === 'object' ? v : undefined };
      if (!S.all[cid]) delete S.all[cid];
      if (first) { first = false; if (cid === C.myId()) { S.loaded = true; gotMine = cid; mineAtLoad(); } } else news(was, S.all);
      changed();
    }, () => { avail = false; S.loaded = true; changed(); }));
  }
}
// a share we took before a reload (the job went with the page): hand it back
function mineAtLoad() {
  const id = C.myId(); if (!id) return;
  for (const k of owned(id)) for (const [i, sh] of Object.entries(mineOf(k)?.sl || {})) if (sh?.u === net.uid && !(job && job.k === k && job.i === +i)) up({ [`${W}cbiz/${id}/${k}/sl/${i}/u`]: null, [`${W}cbiz/${id}/${k}/sl/${i}/c`]: null }).catch(() => {});
}
function news(was, now) {
  const id = C.myId(); if (!id || !C.ready()) return;
  const a = was[id] || {}, b = now[id] || {};
  for (const k of ORDER) {
    const p = a[k], q = b[k], K = KINDS[k];
    if (!q || typeof q !== 'object') { if (p) ctx.feed?.(`Your crew's ${K.short.toLowerCase()} was shut down`); continue; }
    if (!p) { ctx.announce?.('CREW BUSINESS', `${K.name}: ${spotById(q.b)?.name || ''}`, K.color); continue; }
    if (raidOn(q) && !raidOn(p)) {
      ctx.announce?.('POLICE RAID', `Your ${K.short.toLowerCase()} is about to be raided. Get there to defend it`, '#e53935');
      ctx.text?.('Crew', `The cops are about to raid your crew's ${K.name} at ${spotById(q.b)?.name}. Get there in 3 minutes or they take half the stock.`);
      ctx.sound?.();
    }
    if (raidOn(p) && !raidOn(q)) {
      const lost = num(p.s) - num(q.s);
      if (lost > 0) ctx.announce?.('STOCK SEIZED', `The police took ${lost} units from your ${K.short.toLowerCase()}`, '#e53935');
      else {
        ctx.announce?.('RAID HELD OFF', `Your crew kept the police out of the ${K.short.toLowerCase()}`, '#43a047');
        const sp = spotById(q.b), me = ctx.pos?.();
        if (sp && me && !ctx.dead?.() && Math.hypot(me.x - sp.x, me.z - sp.z) < DEFEND_R + 10) { reward(k, BONUS.defend, 'Defended the crew business'); helped(k); }
      }
    }
    if (typeof q.rx === 'number' && !(typeof p.rx === 'number' && Math.abs(q.rx - p.rx) < 60000)) { // (server time lands a moment after our guess)
      ctx.announce?.('BUSINESS RAIDED', `A rival crew stole ${Math.max(0, num(p.s) - num(q.s))} units from your ${K.short.toLowerCase()}`, '#e53935');
    }
    if (q.ot && !p.ot) {
      const n = Object.keys(q.sl || {}).length;
      ctx.announce?.(K.sell.toUpperCase(), `${n} ${K.what}${n === 1 ? '' : 's'} of ${K.product} to deliver. Open the Crew app to drive one`, K.color);
    }
    const ps = Object.keys(p.sl || {}).length, qs = Object.keys(q.sl || {}).length;
    if (p.ot && q.ot && qs < ps) ctx.feed?.(qs ? `${K.sell}: ${qs} ${K.what}${qs === 1 ? '' : 's'} still out` : `${K.sell} over`);
  }
}

// ---------- the probe ----------
let probeAt = 0;
async function probe() {
  if (avail === true || Date.now() - probeAt < (avail === false ? 600000 : 15000)) return;
  probeAt = Date.now();
  const d = fbDb(); if (!d) return;
  if ((await probeRules()) === false) { avail = false; changed(); return; }
  try { await d.M.set(d.M.ref(d.db, `rl/${net.uid}/bp`), { t: TS(), i: 'bp' }); avail = true; } catch (e) { if (C.db.denied(e)) avail = false; }
  changed();
}

// ---------- actions (each returns '' when done, else why not) ----------
let busy = false;
async function act(fn) {
  if (!online()) return 'Crew businesses only work online';
  if (avail === false || C.avail === false) return 'Crew businesses are unavailable right now';
  if (avail !== true || !ready()) return 'One moment...';
  if (busy) return 'One moment...';
  busy = true;
  try { return await fn(); } catch (e) { console.warn('crew biz', e); return C.db.denied(e) ? "That didn't go through. Try again in a few seconds" : "Couldn't reach the server. Try again"; } finally { busy = false; changed(); }
}
const P = (k, f = '') => `${W}cbiz/${C.myId()}/${k}${f ? '/' + f : ''}`;
const stamp = (k, i) => ({ [`rl/${net.uid}/${k}`]: { t: TS(), i } });
const bank = () => num(C.mine()?.bk);
// the treasury as the server has it right now (a write right after another one used to go out with a stale copy and be
// refused: the rules want the exact amount taken off: Dain 2026-12-18 "people aren't able to own multiple crew businesses")
async function liveBank(id = C.myId()) { const d = fbDb(); return num((await d.M.get(d.M.ref(d.db, `${W}crews/${id}/bk`))).val()); }
let boughtAt = 0; // (the rules allow one purchase a minute)
const myName = () => String(ctx?.name?.() || 'Player').slice(0, 16) || 'Player';
function reward(k, a, why) { a = Math.round(a); if (a < 1) return; addBank(a, why); ctx.feed?.(`${why}: +${fmt(a)} to your bank`); ctx.save?.(); }
// count a job done for the business (the helpers list)
function helped(k) {
  const r = mineOf(k); if (!r) return;
  const h = r.hp?.[net.uid];
  up({ [P(k, 'hp/' + net.uid)]: { n: myName(), c: Math.min(100000, num(h?.c) + 1), t: TS() } }).catch(() => {});
}

export function buyBlock(k, spot) {
  const K = KINDS[k], sp = spotById(spot);
  if (!C.mine()) return 'Join a crew first';
  if (C.myRank() !== 2) return 'Only the leader can start a crew business';
  if (!K || !sp || sp.k !== k) return 'Pick a building';
  if (mineOf(k)) return `Your crew already runs a ${K.short.toLowerCase()}`;
  if (Date.now() - boughtAt < 62000) return `You just started one. Wait ${Math.ceil((62000 - (Date.now() - boughtAt)) / 1000)} s for the next`;
  if (bank() < K.price) return `It costs ${fmt(K.price)} from the treasury (it has ${fmt(bank())})`;
  return '';
}
export const buy = (k, spot) => act(async () => {
  const bad = buyBlock(k, spot); if (bad) return bad;
  const id = C.myId(), K = KINDS[k], bk = await liveBank(id);
  if (bk < K.price) return `It costs ${fmt(K.price)} from the treasury (it has ${fmt(bk)})`;
  await up({
    [P(k)]: { b: spot, t: TS(), u: Math.round(net.now()) - 30000 + DAY, sp: 0, s: 0, pt: TS(), h: 0 }, // (u: the rules give 2 min of slack)
    [`${W}crews/${id}/bk`]: bk - K.price, ...stamp('bn', k),
  });
  boughtAt = Date.now(); C.logBk(`Bought the ${K.name}`, -K.price, id);
  return '';
});
// the leader shuts it down (nothing back)
export const close = (k) => act(async () => {
  if (C.myRank() !== 2) return 'Only the leader can do that';
  if (!mineOf(k)) return 'Nothing to shut down';
  await up({ [P(k)]: null });
  return '';
});
export const upkeepBlock = (k) => {
  const r = mineOf(k), K = KINDS[k];
  if (!r) return 'No business';
  if (C.myRank() < 1) return 'The leader and officers pay the upkeep';
  if (upkeepLeft(r) > (PREPAY - 1) * DAY) return `Paid ${PREPAY} days ahead already`;
  if (bank() < K.upkeep) return `The treasury needs ${fmt(K.upkeep)}`;
  return '';
};
// a day on from when it runs out; one that ran out starts again from now (the rules give a lapsed one 2 minutes of
// slack, since a client can't write the server's now + a day exactly)
export const payUpkeep = (k) => act(async () => {
  const bad = upkeepBlock(k); if (bad) return bad;
  const r = mineOf(k), K = KINDS[k], now = net.now();
  const u = num(r.u) > now + 5000 ? num(r.u) + DAY : num(r.u) < now - 5000 ? Math.round(now) - 30000 + DAY : null;
  if (u === null) return 'Try again in a few seconds';
  { const bk = await liveBank(); if (bk < K.upkeep) return `The treasury needs ${fmt(K.upkeep)}`; await up({ [P(k, 'u')]: u, [`${W}crews/${C.myId()}/bk`]: bk - K.upkeep, ...stamp('bu', k) }); C.logBk(`Upkeep: ${K.name}`, -K.upkeep); }
  return '';
});
export const suppliesCost = (k) => { const r = mineOf(k); return r ? (KINDS[k].cap - num(r.sp)) * KINDS[k].supc : 0; };
export function suppliesBlock(k) {
  const r = mineOf(k), K = KINDS[k];
  if (!r) return 'No business';
  if (C.myRank() < 1) return 'The leader and officers buy supplies';
  if (num(r.sp) >= K.cap) return 'Supplies are full';
  if (bank() < suppliesCost(k)) return `The treasury needs ${fmt(suppliesCost(k))}`;
  return '';
}
export const buySupplies = (k) => act(async () => {
  const bad = suppliesBlock(k); if (bad) return bad;
  const id = C.myId(), K = KINDS[k];
  { const bk = await liveBank(id), c = suppliesCost(k); if (bk < c) return `The treasury needs ${fmt(c)}`; await up({ [P(k, 'sp')]: K.cap, [`${W}crews/${id}/bk`]: bk - c, ...stamp('bs', k) }); C.logBk(`Supplies: ${K.name}`, -c, id); }
  return '';
});

// ---------- jobs (one at a time, on this player's game) ----------
let job = null; // { k, i (share) | -1 (supply run) }
export const myJob = () => job;
export function runBlock(k) {
  const r = mineOf(k), K = KINDS[k];
  if (!r) return 'No business';
  if (job || bizBusy()) return 'Finish the job you are on first';
  if (ctx.dead?.()) return 'Not now';
  if (num(r.sp) + K.run > K.cap) return 'Supplies are nearly full';
  if (runAt[k] && Date.now() - runAt[k] < 240000) return 'Another supply run in a few minutes';
  return '';
}
const runAt = {};
export const supplyRun = (k) => act(async () => {
  const bad = runBlock(k); if (bad) return bad;
  const K = KINDS[k], sp = spotById(mineOf(k).b), id = C.myId();
  job = { k, i: -1 };
  const why = startCrewJob('supply', { name: sp.name, door: { x: sp.x, z: sp.z, name: sp.name }, secure: false, fence: 1500, done: async (ok) => {
    job = null;
    if (!ok) { ctx.feed?.('Supply run failed'); return; }
    runAt[k] = Date.now();
    const r = mineOf(k, id); if (!r) return;
    const add = Math.min(K.run, K.cap - num(r.sp));
    try {
      await up({ [`${W}cbiz/${id}/${k}/sp`]: num(r.sp) + add, [`${W}cbiz/${id}/${k}/h`]: Math.min(100, num(r.h) + HEAT_RUN * K.heat), ...stamp('br', `${id}/${k}`) });
      ctx.announce?.('SUPPLIES DELIVERED', `${K.short}: +${add} supplies`, '#7cf29a'); ctx.sound?.();
      reward(k, BONUS.supply, 'Crew supply run'); helped(k);
    } catch (e) { console.warn('crew supplies', e); ctx.feed?.("The supplies didn't make it into the books. Try another run in a few minutes"); }
  } }, sp, () => { job = null; ctx.feed?.(`No supply truck near the ${sp.name} right now. Try again in a minute.`); });
  if (why) { job = null; return why; }
  return '';
});
export function saleBlock(k) {
  const r = mineOf(k);
  if (!r) return 'No business';
  if (C.myRank() < 1) return 'The leader and officers start sales';
  if (saleOn(r)) return 'A sale is already on the road';
  if (raidOn(r)) return 'Not during a raid';
  if (num(r.s) < MIN_SELL) return `Needs ${MIN_SELL} units of stock`;
  return '';
}
export const startSale = (k) => act(async () => {
  const bad = saleBlock(k); if (bad) return bad;
  const r = mineOf(k), K = KINDS[k], total = Math.floor(num(r.s)), sl = {};
  shares(total).forEach((n, i) => { sl[i] = { n }; });
  await up({ [P(k, 's')]: 0, [P(k, 'o')]: total, [P(k, 'ot')]: TS(), [P(k, 'sl')]: sl, [P(k, 'h')]: Math.min(100, num(r.h) + HEAT_SALE * K.heat) });
  return '';
});
export function claimBlock(k, i) {
  const r = mineOf(k), sh = r?.sl?.[i];
  if (!sh) return 'That one is gone';
  if (sh.u) return sh.u === net.uid ? 'You are driving it' : 'Someone is driving it';
  if (job || bizBusy()) return 'Finish the job you are on first';
  if (ctx.dead?.()) return 'Not now';
  return '';
}
// take a van of a sale and drive it to a buyer
export const claim = (k, i) => act(async () => {
  const bad = claimBlock(k, i); if (bad) return bad;
  const id = C.myId(), K = KINDS[k], sp = spotById(mineOf(k).b), n = num(mineOf(k).sl[i].n);
  await up({ [P(k, `sl/${i}/u`)]: net.uid, [P(k, `sl/${i}/c`)]: TS() });
  job = { k, i };
  const back = () => { job = null; up({ [`${W}cbiz/${id}/${k}/sl/${i}/u`]: null, [`${W}cbiz/${id}/${k}/sl/${i}/c`]: null }).catch(() => {}); };
  const why = startCrewJob('sell', { name: sp.name, product: K.product, door: { x: sp.x, z: sp.z, name: sp.name }, value: value(k, n), secure: false, risk: 'cops', ti: K.ti, what: K.what, limit: 540, done: (ok) => { job = null; finishShare(id, k, i, n, ok); } },
    sp, () => { back(); ctx.feed?.(`No ${K.what} free at the ${sp.name} right now. Try again in a minute.`); });
  if (why) { back(); return why; }
  return '';
});
// a van delivered (money into the treasury) or lost; retried while other vans land at the same moment
async function finishShare(id, k, i, n, ok, tries = 6) {
  const K = KINDS[k], r = mineOf(k, id), crewNow = C.crew(id);
  if (!r?.sl?.[i] || !crewNow) return;
  const o = { [`${W}cbiz/${id}/${k}/sl/${i}`]: null, [`${W}cbiz/${id}/${k}/o`]: Math.max(0, num(r.o) - n) };
  if (ok) Object.assign(o, { [`${W}crews/${id}/bk`]: num(crewNow.bk) + value(k, n), ...stamp('bd', k + i) });
  try {
    await up(o);
    if (ok) {
      C.logBk(`Sold ${K.product}`, value(k, n), id);
      ctx.announce?.('DELIVERED', `${fmt(value(k, n))} of ${K.product} into the crew treasury`, '#7cf29a'); ctx.sound?.();
      reward(k, value(k, n) * BONUS.sell, 'Crew delivery'); helped(k);
    } else ctx.feed?.(`That ${K.what} of ${K.product} is lost`);
  } catch (e) {
    if (tries > 0) setTimeout(() => finishShare(id, k, i, n, ok, tries - 1), 1500 + Math.random() * 1500);
    else console.warn('crew delivery', e);
  }
}

// ---------- the loop ----------
let last = 0, slow = 0;
const onCrew = (id) => { const c = C.crew(id); return Object.keys(c?.m || {}).filter((u) => u === net.uid || net.players[u]).sort(); };
// one game in the crew does the bookkeeping: the online member with the lowest uid
const runner = (id) => onCrew(id)[0] === net.uid;
function tick() {
  if (online()) listenHq();
  try { doorMarks(); } catch (e) { console.warn('crew doors', e); }
  if (!ctx || !online()) return;
  listen(); probe();
  const now = performance.now(), dt = last ? Math.min(3, (now - last) / 1000) : 1; last = now;
  if (!ready() || avail !== true) { raidHud = null; return; }
  const id = C.myId();
  rivalRaid(dt);
  if (!id) { policeHud = null; return; }
  policeWatch();
  if (now - slow < 20000) return;
  slow = now;
  if (runner(id)) for (const k of owned(id)) keepBooks(id, k).catch((e) => console.warn('crew biz books', e));
  alertAttack(id);
}
// production, upkeep, heat, police raids, stale sales (the runner's game)
async function keepBooks(id, k) {
  const r = mineOf(k, id), K = KINDS[k], now = net.now(), P2 = (f) => `${W}cbiz/${id}/${k}/${f}`;
  if (!r) return;
  // upkeep: paid when it's about to run out, if the treasury has it
  if (upkeepLeft(r) < 10 * 60000 && upkeepLeft(r) > 5000 && bank() >= K.upkeep) {
    const bk = await liveBank(id).catch(() => -1);
    if (bk >= K.upkeep) await up({ [P2('u')]: num(r.u) + DAY, [`${W}crews/${id}/bk`]: bk - K.upkeep, ...stamp('bu', k) }).then(() => C.logBk(`Upkeep: ${K.name}`, -K.upkeep, id), () => {});
    return;
  }
  if (upkeepLeft(r) <= 0 && !warned[k + 'u']) { warned[k + 'u'] = 1; ctx.text?.('Crew', `The upkeep on your crew's ${K.name} wasn't paid. Production has stopped until it is (Crew app, Business).`); }
  if (upkeepLeft(r) > 0) warned[k + 'u'] = 0;
  const o = {};
  // stale sale: vans not delivered in time are lost
  if (r.ot && now - num(r.ot) > SALE_TTL) Object.assign(o, { [P2('sl')]: null, [P2('o')]: null, [P2('ot')]: null });
  else if (typeof r.o === 'number' && !r.sl) Object.assign(o, { [P2('o')]: null, [P2('ot')]: null });
  // police raid: lands after RAID_WARN; held if someone from the crew is at the door
  if (raidOn(r)) {
    if (now - num(r.pr) >= RAID_WARN) {
      const sp = spotById(r.b), me = ctx.pos?.(), near = (x, z) => sp && Math.hypot(x - sp.x, z - sp.z) < DEFEND_R;
      const held = (me && !ctx.dead?.() && near(me.x, me.z)) || (ctx.others?.() || []).some((p) => !p.dead && C.crewIdOf(p.uid) === id && near(p.x, p.z));
      Object.assign(o, held ? { [P2('pr')]: null, [P2('h')]: 20 } : { [P2('pr')]: null, [P2('s')]: Math.floor(num(r.s) * (1 - SEIZE)), [P2('h')]: 10 });
    }
  } else if (num(r.h) >= HEAT_RAID && num(r.s) >= 5 && Math.random() < ((num(r.h) - 40) / 1500) * K.heat * (1 / 3)) o[P2('pr')] = TS(); // (a check every 20 s)
  // production while the upkeep's paid
  const lim = Math.min(num(r.u), now - 3000), msU = K.secs * 1000;
  let h = num(r.h);
  if (lim > num(r.pt)) {
    const gap = lim - num(r.pt);
    let units = Math.floor(gap / msU);
    units = Math.max(0, Math.min(units, num(r.sp), K.cap - num(r.s)));
    if (gap > OFFLINE_CUT) { if (num(r.u) > now + 2000) o[P2('pt')] = TS(); } // (nobody was on: start the clock again)
    else if (units >= 1) { o[P2('s')] = num(r.s) + units; o[P2('sp')] = num(r.sp) - units; o[P2('pt')] = num(r.pt) + units * msU; h += units * HEAT_UNIT * K.heat; }
    else if (num(r.sp) < 1 || num(r.s) >= K.cap) { if (gap > 120000 && num(r.u) > now + 2000) o[P2('pt')] = TS(); } // idle: don't bank time
  }
  // heat cools off slowly
  if (!decayAt[k]) decayAt[k] = Date.now();
  else if (Date.now() - decayAt[k] > 600000) { decayAt[k] = Date.now(); h -= HEAT_DECAY / 6; } // (an hour's worth in six steps)
  if (o[P2('h')] === undefined) { h = Math.max(0, Math.min(100, Math.round(h * 10) / 10)); if (h !== num(r.h)) o[P2('h')] = h; }
  if (num(r.sp) <= 2 && !warned[k + 's'] && !saleOn(r)) { warned[k + 's'] = 1; ctx.text?.('Crew', `Your crew's ${K.name} is out of supplies. Do a supply run or buy some (Crew app, Business).`); }
  if (num(r.sp) > 10) warned[k + 's'] = 0;
  if (num(r.s) >= K.cap && !warned[k + 'f']) { warned[k + 'f'] = 1; ctx.text?.('Crew', `Your crew's ${K.name} is full: ${fmt(value(k, r.s))} of ${K.product} ready to sell.`); }
  if (num(r.s) < K.cap) warned[k + 'f'] = 0;
  if (Object.keys(o).length) await up(o);
}
const warned = {}, decayAt = {};
// a police raid on one of ours: whoever turns up gets the cops (3 stars), and the HUD counts down
let policeHud = null, starred = {};
function policeWatch() {
  const id = C.myId(); policeHud = null;
  for (const k of owned(id)) {
    const r = mineOf(k); if (!raidOn(r)) continue;
    const left = Math.max(0, RAID_WARN - (net.now() - num(r.pr))), sp = spotById(r.b), me = ctx.pos?.();
    policeHud = { line: `POLICE RAID: ${KINDS[k].short} ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` };
    if (sp && me && Math.hypot(me.x - sp.x, me.z - sp.z) < 120 && starred[k] !== r.pr) { starred[k] = r.pr; ctx.crime?.('raid', sp.x, sp.z); }
  }
}
// rivals at war near one of our businesses: tell the crew (once a minute each)
const attackAt = {};
function alertAttack(id) {
  const w = C.myWar(); if (!w?.active) return;
  for (const k of owned(id)) {
    const sp = spotById(mineOf(k).b); if (!sp || (attackAt[k] || 0) > Date.now()) continue;
    if ((ctx.others?.() || []).some((p) => !p.dead && C.crewIdOf(p.uid) === w.o && Math.hypot(p.x - sp.x, p.z - sp.z) < 80)) {
      attackAt[k] = Date.now() + 60000;
      ctx.announce?.('BUSINESS UNDER ATTACK', `${C.crew(w.o)?.n || 'A rival crew'} at your ${KINDS[k].short.toLowerCase()}`, '#e53935');
    }
  }
}
// raiding a rival's business (we're at war): stand at its door with none of theirs close
let raidHud = null, raidK = '', raidPct = 0, raidTry = 0;
function rivalRaid(dt) {
  raidHud = null;
  const w = C.myWar(), me = ctx.pos?.();
  if (!w?.active || !me || ctx.dead?.() || ctx.inside?.() || !ctx.playing?.()) { raidK = ''; raidPct = 0; return; }
  const them = w.o;
  for (const k of owned(them)) {
    const r = mineOf(k, them), sp = spotById(r.b);
    if (!sp || Math.hypot(me.x - sp.x, me.z - sp.z) > RAID_R) continue;
    const key = them + k;
    if (raidK !== key) { raidK = key; raidPct = 0; }
    const cool = typeof r.rx === 'number' && net.now() - r.rx < RAID_GAP, empty = num(r.s) < 4;
    if (cool || empty) { raidHud = { line: `${C.crew(them)?.k ? `[${C.crew(them).k}] ` : ''}${KINDS[k].short}: ${empty ? 'nothing worth taking' : 'raided not long ago'}` }; return; }
    const guarded = (ctx.others?.() || []).some((p) => !p.dead && C.crewIdOf(p.uid) === them && Math.hypot(p.x - sp.x, p.z - sp.z) < DEFEND_R);
    if (!guarded) raidPct = Math.min(1, raidPct + dt / RAID_SECS);
    raidHud = { cap: { name: `RAIDING ${KINDS[k].short}`, pct: raidPct, contested: guarded, war: true, raid: true } };
    if (raidPct >= 1 && Date.now() - raidTry > 8000) { raidTry = Date.now(); steal(them, k); }
    return;
  }
  raidK = ''; raidPct = 0;
}
async function steal(them, k) {
  const id = C.myId(), r = mineOf(k, them), K = KINDS[k];
  if (!id || !r || avail !== true) return;
  const x = Math.max(1, Math.floor(num(r.s) * RAID_CUT)), take = Math.floor(x * K.unit / 2);
  try {
    await up({ [`${W}cbiz/${them}/${k}/s`]: num(r.s) - x, [`${W}cbiz/${them}/${k}/rx`]: TS(), [`${W}crews/${id}/bk`]: (await liveBank(id)) + take, ...stamp('bx', `${them}/${k}`) });
    raidPct = 0; C.logBk('Raided a rival business', take, id);
    ctx.announce?.('RAID COMPLETE', `${x} units of ${K.product}: ${fmt(take)} into your crew's treasury`, '#43a047'); ctx.sound?.();
    reward(k, take * BONUS.raid, 'Raided a rival business');
  } catch (e) { console.warn('crew raid', e); }
}

// ---------- for the HUD and the map ----------
// adds the raid bar / police raid line to crews.hudState()
export function hud(h) {
  if (!h) return h;
  if (raidHud?.cap) return { ...h, cap: raidHud.cap };
  if (raidHud?.line && !h.cap) return { ...h, line: raidHud.line };
  if (policeHud && !h.cap) return { ...h, line: policeHud.line };
  return h;
}
// blips: my crew's businesses (its colour), rivals' at war (red), and for the leader the buildings still free
export function blips(all) {
  if (!ready() || avail !== true) return [];
  const id = C.myId(), out = [];
  if (!id) return out;
  const tint = C.mine()?.c;
  for (const k of owned(id)) { const r = mineOf(k), sp = spotById(r.b); if (sp) out.push({ x: sp.x, z: sp.z, type: 'cbiz', tint, name: `Crew ${KINDS[k].short.toLowerCase()}${raidOn(r) ? ' (POLICE RAID)' : ''}` }); }
  const w = C.myWar();
  if (w?.active) for (const k of owned(w.o)) { const sp = spotById(mineOf(k, w.o).b); if (sp) out.push({ x: sp.x, z: sp.z, type: 'cbizr', name: `${C.crew(w.o)?.n || 'Rival'}: ${KINDS[k].short.toLowerCase()}` }); }
  { const sp = hq && spotById(hq.b); if (sp) out.push({ x: sp.x, z: sp.z, type: 'cbiz', tint, name: 'Crew hangout' }); }
  if (all && C.myRank() === 2) for (const sp of SPOTS) if (KINDS[sp.k] && !mineOf(sp.k)) out.push({ x: sp.x, z: sp.z, type: 'cbizsale', name: `${KINDS[sp.k].name}: ${sp.name} (${fmt(KINDS[sp.k].price)})` });
  return out;
}
export const gps = (x, z) => ctx?.waypoint?.(x, z);

// ---------- walking in (Dain 2026-12-18: "you can't enter your crew businesses") and the crew hangout ----------
// Every crew business door and the crew's hangout let its members walk in: a room built under the door (biz.js
// crewRoomStore, like a player's own business). The hangout: one per crew, the leader buys it (HQ_PRICE from their own
// bank), at one of the k 'hq' SPOTS; rooms/WORLD/crewHq/{cid} = { b: spot id, t, by } (rules: the leader writes).
export const HQ_PRICE = 150000;
// off until the crewHq rules (tools/rules-hq.mjs) are published: then true (Dain, 2026-12-18: push only what needs no Firebase change)
export const HQ_ON = true;
const ROOM = { print: 'cash', lab: 'weed', dock: 'storage', hq: 'hq' };
export const hqSpots = () => SPOTS.filter((s) => s.k === 'hq');
let hq = null, hqSub = null, hqFor = '';
function listenHq() {
  if (!HQ_ON) return;
  const d = fbDb(), id = (C.ready() && C.myId()) || '';
  if (id === hqFor) return;
  hqSub?.(); hqSub = null; hq = null; hqFor = id;
  if (!d || !id) return;
  hqSub = d.M.onValue(d.M.ref(d.db, `${W}crewHq/${id}`), (s) => { const v = s.val(); hq = v && typeof v === 'object' && spotById(v.b) ? v : null; changed(); }, () => { hq = null; });
}
export const myHq = () => hq;
// Hangout upgrades (Phase 5, 2026-12-20: big things for a rich crew to buy; no upkeep, ever). The leader buys each once from
// their own bank; crewHq/{cid}/u is the bits owned (rules: a whole number 0-15, tools/rules-hq.mjs). They show in the room
// (biz.js hangout) and stay when the hangout moves.
export const HQ_UPS = [
  { b: 1, k: 'trophy', name: 'Trophy wall', price: 100000, d: 'Lit shelves of gold cups and plaques under the crew\'s banner' },
  { b: 2, k: 'lounge', name: 'VIP lounge', price: 175000, d: 'Leather sofas round a gold table, champagne on ice, a velvet rope' },
  { b: 4, k: 'armory', name: 'Armoury', price: 300000, d: 'A steel cage of rifle racks, pistols, ammo crates and body armour' },
  { b: 8, k: 'garage', name: 'Garage floor', price: 500000, d: 'An epoxy bay with two show cars in the crew\'s colour on lit pads' },
];
export const hqUps = () => (hq && Number.isInteger(hq.u) ? hq.u & 15 : 0);
export function hqUpBlock(k) {
  const U = HQ_UPS.find((x) => x.k === k); if (!U) return 'Pick an upgrade';
  if (!HQ_ON || !online()) return 'Crew hangouts only work online';
  if (!hq) return 'Buy the hangout first';
  if (hqUps() & U.b) return 'Already in the hangout';
  if (C.myRank() !== 2) return 'Only the leader can buy upgrades';
  if ((ctx.bank?.() || 0) < U.price) return `It costs ${fmt(U.price)} from your bank`;
  return '';
}
export async function buyHqUp(k) {
  const bad = hqUpBlock(k); if (bad) return bad;
  const U = HQ_UPS.find((x) => x.k === k);
  if (!ctx.payBank?.(U.price, `Crew hangout: ${U.name}`)) return `It costs ${fmt(U.price)} from your bank`;
  try { await up({ [`${W}crewHq/${C.myId()}/u`]: hqUps() | U.b }); }
  catch (e) { addBank(U.price, `${U.name} refunded`); return C.db.denied(e) ? 'Hangout upgrades are unavailable right now. Nothing was charged' : "Couldn't reach the server. Nothing was charged"; }
  ctx.save?.(); ctx.announce?.('HANGOUT UPGRADE', U.name); ctx.sound?.('goal'); changed();
  return '';
}
export function hqBlock(spot) {
  if (!HQ_ON) return 'Crew hangouts are coming soon';
  if (!online()) return 'Crew hangouts only work online';
  if (!C.mine()) return 'Join a crew first';
  if (C.myRank() !== 2) return 'Only the leader can buy the hangout';
  const sp = spotById(spot); if (!sp || sp.k !== 'hq') return 'Pick a building';
  if (hq?.b === spot) return 'This is your hangout';
  if ((ctx.bank?.() || 0) < HQ_PRICE) return `It costs ${fmt(HQ_PRICE)} from your bank`;
  return '';
}
export async function buyHq(spot) {
  const bad = hqBlock(spot); if (bad) return bad;
  if (!ctx.payBank?.(HQ_PRICE, 'Crew hangout')) return `It costs ${fmt(HQ_PRICE)} from your bank`;
  const keep = hqUps(); // (upgrades move with the hangout)
  try { await up({ [`${W}crewHq/${C.myId()}`]: { b: spot, t: TS(), by: net.uid, ...(keep ? { u: keep } : {}) } }); }
  catch (e) { addBank(HQ_PRICE, 'Crew hangout refunded'); return C.db.denied(e) ? 'Crew hangouts are unavailable right now. Nothing was charged' : "Couldn't reach the server. Nothing was charged"; }
  ctx.save?.(); ctx.announce?.('CREW HANGOUT', spotById(spot).name); ctx.sound?.('goal'); changed();
  return '';
}
export async function sellHq() {
  if (C.myRank() !== 2 || !hq) return 'Only the leader can do that';
  try { await up({ [`${W}crewHq/${C.myId()}`]: null }); } catch { return "That didn't go through"; }
  changed(); return '';
}
// the crew building door you're standing at (yours, or another crew's)
function crewDoor(me) {
  if (!me || me.veh || me.dead) return null;
  return SPOTS.find((q) => Math.abs(q.x - me.x) < 2.4 && Math.abs(q.z - me.z) < 2.4 && Math.hypot(q.x - me.x, q.z - me.z) < 2.2) || null;
}
const isMine = (sp) => !!sp && (sp.k === 'hq' ? hq?.b === sp.id : mineOf(sp.k)?.b === sp.id);
export function doorHint(me) {
  if (!online()) return '';
  const sp = crewDoor(me); if (!sp) return '';
  return isMine(sp) ? `Press <kbd>E</kbd> to go into ${sp.k === 'hq' ? 'the crew hangout' : `the ${KINDS[sp.k].short.toLowerCase()}`}` : '';
}
export function useDoor(me) {
  if (!online()) return false;
  const sp = crewDoor(me); if (!sp || !isMine(sp)) return false;
  const c = C.mine(), name = sp.k === 'hq' ? `${c?.n || 'Crew'} hangout` : `${c?.k ? '[' + c.k + '] ' : ''}${KINDS[sp.k].short}`;
  ctx.enterRoom?.({ id: sp.id, type: ROOM[sp.k], name, color: sp.k === 'hq' ? (c?.c || '#e0b84a') : KINDS[sp.k].color, x: sp.x, z: sp.z, h: sp.h, hqU: sp.k === 'hq' ? hqUps() : 0, tag: c?.k || '' });
  return true;
}

// the doors of the crew's own buildings: a green ring on the ground and a sign with the crew's tag, within 140 m
const marks = new Map(); // spot id -> { g, key }
const ringGeo = new THREE.RingGeometry(0.7, 0.9, 28).rotateX(-Math.PI / 2), signGeo = new THREE.PlaneGeometry(1.8, 0.9);
function dropMark(id) {
  const m = marks.get(id); if (!m) return; marks.delete(id); m.g.parent?.remove(m.g);
  m.g.traverse((o) => { if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
}
function doorMarks() {
  const sc = ctx?.scene, p = ctx?.pos?.(), c = online() && C.ready() ? C.mine() : null;
  for (const sp of SPOTS) {
    const mine = !!c && isMine(sp), near = mine && p && Math.hypot(sp.x - p.x, sp.z - p.z) < 140;
    const key = near ? `${c.k}|${c.c}|${sp.k}` : '', m = marks.get(sp.id);
    if (m && m.key === key) continue;
    dropMark(sp.id);
    if (!key || !sc) continue;
    const g = new THREE.Group(), y = Wd.groundHeight(sp.x, sp.z), col = sp.k === 'hq' ? (c.c || '#e0b84a') : KINDS[sp.k].color;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7cf29a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.set(sp.x, y + 0.12, sp.z); g.add(ring);
    const tex = textTexture([c.k ? `[${c.k}]` : 'CREW', sp.k === 'hq' ? 'HANGOUT' : KINDS[sp.k].short.toUpperCase()], { w: 512, h: 256, bg: '#111111', fg: col, size: 84, border: col });
    const sign = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: tex }));
    const fx = Math.sin(sp.h), fz = Math.cos(sp.h); // h faces into the building: the sign hangs on the wall over the door
    sign.position.set(sp.x + fx * 0.55, y + 3.1, sp.z + fz * 0.55); sign.rotation.y = sp.h + Math.PI; g.add(sign);
    sc.add(g); marks.set(sp.id, { g, key });
  }
}
