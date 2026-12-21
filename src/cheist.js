// The casino heist: The Lucky Arnett (the Isle Casino in Bettendorf; Dain, 2026-12-19). Online only, crews of 2-4.
// The place is src/heistcasino.js, the setups src/events/cheist.js; planning in the Crew app's Heists tab (next to the
// bank job, src/heist.js, which this is built from: every fix the bank job needed is in here from the start).
// - Setups, any crewmate, any order: clone the floor manager's keycard, steal a getaway speedboat and moor it at the
//   casino's dock, scout the casino floor and the dock.
// - Quiet: walk onto the casino floor like a gambler, get to the staff door in the north-west corner unseen (the floor
//   guards and cameras only care about people by that door, a gun out or a bag), swipe the cloned card, go down. Take
//   out the security operator (he glances back at the door now and then) and hack his console (a timing lock: three hits
//   in the green): every camera and laser goes dark. No hack: time the laser curtain (crouch under the beams) and keep
//   out of the cameras. Two of the crew swipe the two readers at the vault door within 2.5 s of each other and it opens.
//   Grab the cash carts, the counting room's tables, the gold and the Lucky Arnett (a solid gold horseshoe: lifting it
//   without the hack trips its lasers), out through the casino or down to the getaway boat on the river.
// - Loud (or blown): a breaching charge on the staff door, thermal charges on the vault door (40 s burn), gamblers on
//   the floor kneel (one runs whenever nobody from the crew is up there: the take drops), SWAT waves, 4 stars.
// - Bags: each carries up to $450k (BAG_CAP); a bag drops where you die (the crew has 2 minutes), a busted player's is
//   gone. Bags go to a drop-off on the riverbank 2-3 km off (by boat or on foot), once the police are lost.
// - Money: cash carts $55k ($45k loud) x 8, counting tables $30k ($25k) x 2, gold pallets $110k ($95k) x 4, the Lucky
//   Arnett $250k ($200k): $1.19M quiet at most. -$8k per gambler who gets away. Treasury share and cuts as for the bank.
// - Fails: everyone down at once, all the cash lost, 50 minutes up, everyone gone, an officer calls it off. Setups
//   kept, another try after 30 minutes; a finished job: every 4 hours, new setups each time.
// Shared state (rooms/WORLD/cheist/{cid}, rules written by tools/rules-cheist.mjs, cases in tools/rules-test.mjs):
//   { s: { card|boat|scout: { t, n } }, a, tr, c, r, cd, ff, pd, f: the job }
//   f = { t, by, a, sd, p, c, tr, hd: { x, z, n }, al (alarm), dg (staff door open), bc (breach planted), hk (hacked),
//         sw: { 0|1: { u, t } } swipes, th: { 0|1: t } thermal charges, vo (vault open), gd: { id: 1 } guards down,
//         k: { id: 1 } SWAT down, tk: { key: uid } loot taken, b: bags, dl, ls, hs, gv: { u, id } boat, x: the end }
import * as stats from './stats.js'; // lifetime stats (the menu Profile)
import * as THREE from 'three';
import { net, fbDb } from './net.js';
import { STORY } from './story/mode.js';
import { addBank } from './economy.js';
import * as C from './crews.js';
import * as H from './heistcasino.js';
import * as interior from './interiors.js';
import { V, makeVehicle } from './vehicles.js';
import { K as EK, person, pose, mission, clearMission, dropMarker, live, beaten, say } from './events/kit.js';
import { knock, provoke, dropScripted } from './npc.js';
import * as W from './world.js';

export const COOLDOWN = 4 * 3600000, RETRY = 30 * 60000, MAX_TIME = 50 * 60000, READY_TTL = 10 * 60000;
export const MIN_CREW = 2, MAX_CREW = 4, TREASURY = 20, MAX_TREASURY = 50;
export const CART = { q: 55000, l: 45000 }, COUNT = { q: 30000, l: 25000 }, GOLD = { q: 110000, l: 95000 }, STATUE = { q: 250000, l: 200000 };
export const MAX_TAKE = 8 * CART.q + 2 * COUNT.q + 4 * GOLD.q + STATUE.q, MIN_TAKE = 8 * CART.l + 2 * COUNT.l + 4 * GOLD.l + STATUE.l;
export const HOSTAGE_FINE = 8000, BAG_CAP = 450000, SYNC_MS = 2500, THERMAL_SECS = 40, BREACH_SECS = 5;
// LIE_LOW: with loot still in the vault, the job only ends once the whole crew has kept 300 m+ off for this long
// (so a pair can go back for what their bags couldn't hold)
const LIE_LOW = 150;
const DROP_TTL = 120000, OFF_TTL = 60000, HOSTAGE_GAP = 20, SWAT_AT = 45, SWAT_GAP = 30, HACK_HITS = 3, HACK_STRIKES = 3;
export const TITLE = 'The Lucky Arnett', PLACE = 'The Lucky Arnett casino';
export const SETUPS = [
  { k: 'card', name: 'The keycard', what: "Shake down the casino's floor manager at his limo and take his keycard to clone." },
  { k: 'boat', name: 'Getaway boat', what: "Steal a speedboat from a guarded riverbank and moor it at the casino's dock." },
  { k: 'scout', name: 'Case the casino', what: 'Walk the casino floor and photograph the cameras, the staff door and a guard, then the dock out back.' },
];
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const obj = (v) => (v && typeof v === 'object' ? v : null);
const W0 = C.db.W, TS = () => C.db.TS(), up = (o) => C.db.up(o);
const DROPS = H.DROPS;

let ctx = null, listener = null;
export const S = { rec: null, loaded: false };
export let avail = null;
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* page gone */ } C.poke?.(); };
// main.js: the same context the bank heist gets (heist.js initHeist)
export function initCheist(c) { ctx = c; C.hooks.disband.push((id, o) => { if (avail === true && S.rec && onCid === id) o[`${W0}cheist/${id}`] = null; }); }
export const online = () => !STORY && !!fbDb() && !!net.uid;
export const ready = () => online() && C.ready() && S.loaded;
const P = (f = '') => `${W0}cheist/${C.myId()}${f ? '/' + f : ''}`;
export const rec = () => S.rec || {};
export const fin = () => obj(rec().f);
export const running = (f = fin()) => !!f && !obj(f.x);
export const inJob = (f = fin()) => running(f) && !!obj(f.p)?.[net.uid];
export const busy = () => inJob() && !!L;
export const setupDone = (k) => !!obj(rec().s)?.[k];
export const allSetups = () => SETUPS.every((s) => setupDone(s.k));
export const approach = () => (rec().a === 'l' ? 'l' : 'q');
export const cooldownLeft = () => Math.max(0, num(rec().cd) + COOLDOWN - net.now());
export const retryLeft = () => Math.max(0, num(rec().ff) + RETRY - net.now());
export const TROLLEY = { q: MAX_TAKE / 15, l: MIN_TAKE / 15 }; // (the app's "about ... on a full take" lines use MAX_TAKE)

// ---------- listening ----------
let off = null, onCid = '';
function listen() {
  const d = fbDb(), id = C.myId();
  if (!d || !net.uid || !id) { if (off) { off(); off = null; } onCid = ''; if (S.rec) { S.rec = null; changed(); } S.loaded = !!d && C.ready(); return; }
  if (onCid === id && off) return;
  off?.(); onCid = id; S.loaded = false;
  off = d.M.onValue(d.M.ref(d.db, `${W0}cheist/${id}`), (s) => { const was = S.rec; S.rec = obj(s.val()); S.loaded = true; news(was, S.rec); changed(); }, () => { S.loaded = true; changed(); });
}
let probeAt = 0;
async function probe() {
  if (avail === true || Date.now() - probeAt < (avail === false ? 600000 : 15000)) return;
  probeAt = Date.now();
  const d = fbDb(); if (!d) return;
  try { await d.M.set(d.M.ref(d.db, `rl/${net.uid}/cq`), { t: TS(), i: 'cq' }); avail = true; } catch (e) { if (C.db.denied(e)) avail = false; }
  changed();
}
const seenKey = 'tat-cheist-seen';
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; } };
const markSeen = (k) => { try { localStorage.setItem(seenKey, JSON.stringify([...seen().filter((x) => x !== k)].slice(-20).concat(k))); } catch { /* full */ } };
// took part: this game was at the casino, in the back of house, near the drop-off or carried a bag during job t
const inKey = 'tat-cheist-in';
const wasIn = (t) => { try { return JSON.parse(localStorage.getItem(inKey) || '[]').includes(t); } catch { return false; } };
const markIn = (t) => { if (wasIn(t)) return; try { localStorage.setItem(inKey, JSON.stringify(JSON.parse(localStorage.getItem(inKey) || '[]').slice(-10).concat(t))); } catch { /* full */ } };
const READY_NEAR = 1000; // (ready-up only counts within half a mile of the casino)
function news(was, now) {
  if (!ctx || !C.ready()) return;
  const a = obj(was?.f), b = obj(now?.f);
  for (const s of SETUPS) if (!obj(was?.s)?.[s.k] && obj(now?.s)?.[s.k] && was) ctx.feed?.(`Casino heist setup done: ${s.name} (${String(now.s[s.k].n || 'a crewmate').slice(0, 16)})`);
  if (b && !obj(b.x) && (!a || a.t !== b.t) && was) {
    const mine = !!obj(b.p)?.[net.uid];
    ctx.announce?.('CASINO HEIST', mine ? `You're in. ${b.a === 'l' ? 'Loud: storm The Lucky Arnett' : 'Quiet: walk in like a gambler'}` : 'Your crew is hitting The Lucky Arnett', '#3fd08a');
    ctx.sound?.();
  }
  if (b && obj(b.x) && !ending) settle(b);
}
// a finished job: our cut once the server took our paid mark (pd/{uid}), never from our own unconfirmed end write
let settling = false, settleAt = 0;
async function settle(f) {
  const x = f.x, id = 'c' + f.t;
  if (settling || performance.now() < settleAt || seen().includes(id)) return;
  const mine = !!obj(f.p)?.[net.uid];
  let cut = 0;
  const tot = num(x.tot), tr = Math.floor(tot * num(x.tr) / 100);
  if (x.k === 'ok' && mine) cut = Math.floor(tot * num(obj(f.c)?.[net.uid]) / 100);
  const sat = x.k === 'ok' && mine && cut > 0 && !wasIn(f.t);
  if (sat) cut = 0;
  if (cut > 0) {
    if (obj(rec().pd)?.[net.uid] === f.t) { markSeen(id); return; }
    settling = true;
    let got = null;
    try { got = await tx(P('pd/' + net.uid), (cur) => (cur === f.t ? undefined : f.t)); } catch { got = null; } finally { settling = false; }
    if (!got) { if (obj(rec().pd)?.[net.uid] === f.t) markSeen(id); else settleAt = performance.now() + 15000; return; }
  }
  markSeen(id);
  if (x.k === 'ok') {
    if (cut > 0) { addBank(cut, 'Casino heist cut'); stats.add('hs'); stats.add('ht', cut); import('./ladder.js').then((m) => m.mark('heist')).catch(() => {}); import('./boards.js').then((m) => m.bump('heists')).catch(() => {}); ctx.save?.(); } // (the goals ladder)
    if (sat) ctx.announce?.('HEIST COMPLETE', 'Your crew pulled it off, but you sat it out: no cut', '#e0b84a');
    else ctx.announce?.('HEIST COMPLETE', mine ? `${fmt(cut)} to your bank · ${fmt(tr)} to the crew treasury` : `Your crew took ${fmt(tot)} from The Lucky Arnett`, '#7cf29a');
    ctx.sound?.();
  } else if (net.now() - num(x.t) < 3600000) ctx.announce?.('HEIST FAILED', String(x.why || '').slice(0, 80), '#e53935');
}

// ---------- planning ----------
let actBusy = false;
async function act(fn) {
  if (!online()) return 'Heists only work online';
  if (avail === false || C.avail === false) return 'Heists are unavailable right now';
  if (avail !== true || !ready()) return 'One moment...';
  if (actBusy) return 'One moment...';
  actBusy = true;
  try { return await fn(); } catch (e) { console.warn('cheist', e); return C.db.denied(e) ? "That didn't go through. Try again in a few seconds" : "Couldn't reach the server. Try again"; } finally { actBusy = false; changed(); }
}
const myName = () => String(ctx?.name?.() || 'Player').slice(0, 16) || 'Player';
export const setApproach = (a) => act(async () => {
  if (C.myRank() < 1) return 'The leader and officers plan the job';
  if (running()) return 'Not while the job is on';
  await up({ [P('a')]: a === 'l' ? 'l' : 'q' }); return '';
});
export const treasury = () => { const v = rec().tr; return typeof v === 'number' ? Math.max(0, Math.min(MAX_TREASURY, v)) : TREASURY; };
export const setTreasury = (n) => act(async () => {
  if (C.myRank() !== 2) return 'Only the leader sets the cuts';
  await up({ [P('tr')]: Math.max(0, Math.min(MAX_TREASURY, Math.round(n))) }); return '';
});
export function readyList() {
  const r = obj(rec().r) || {}, c = C.mine(); if (!c) return [];
  const near = (u) => { const me = ctx?.me?.(), s = u === net.uid ? (me && [me.veh ? me.veh.x : me.x, 0, me.veh ? me.veh.z : me.z]) : net.players[u]?.s; return Array.isArray(s) && Math.hypot(s[0] - H.CASINO.x, s[2] - H.CASINO.z) < READY_NEAR; };
  return Object.entries(r).filter(([u, t]) => c.m?.[u] && typeof t === 'number' && net.now() - t < READY_TTL && (u === net.uid ? !!ctx?.playing?.() : Array.isArray(net.players[u]?.s)) && near(u))
    .sort((a, b) => a[1] - b[1]).slice(0, MAX_CREW).map(([u]) => ({ uid: u, n: String(c.m[u].n || 'Player').slice(0, 16) }));
}
export const isReady = () => readyList().some((p) => p.uid === net.uid);
export const setReady = (on) => act(async () => {
  if (!C.mine()) return 'Join a crew first';
  if (running()) return 'The job is already on';
  await up({ [P('r/' + net.uid)]: on ? TS() : null }); return '';
});
export function cutsFor(list = readyList(), tr = treasury()) {
  const c = obj(rec().c) || {}, left = 100 - tr, out = {};
  const has = (u) => typeof c[u] === 'number' && c[u] > 0;
  const even = list.length ? left / list.length : 0;
  const sum = list.reduce((s, p) => s + (has(p.uid) ? c[p.uid] : even), 0);
  for (const p of list) out[p.uid] = sum > 0 ? Math.floor(((has(p.uid) ? c[p.uid] : even) / sum) * left) : 0;
  return out;
}
export const setCut = (uid, n) => act(async () => {
  if (C.myRank() !== 2) return 'Only the leader sets the cuts';
  await up({ [P('c/' + uid)]: Math.max(0, Math.min(100, Math.round(n))) }); return '';
});
export const hm = (ms) => { const h = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); return h ? `${h} h ${m} min` : `${m} min`; };
export function launchBlock() {
  if (!C.mine()) return 'Join a crew first';
  if (C.myRank() < 1) return 'The leader or an officer launches it';
  if (running()) return 'The job is on';
  if (ctx?.otherJob?.()) return 'Your crew is on the bank job';
  if (!allSetups()) return 'Finish the setups first';
  if (cooldownLeft() > 0) return `The casino's on alert: ${hm(cooldownLeft())}`;
  if (retryLeft() > 0) return `Lie low for ${hm(retryLeft())} after the last try`;
  const list = readyList();
  if (!list.some((p) => p.uid === net.uid)) return obj(rec().r)?.[net.uid] ? 'Get within half a mile of the casino' : 'Ready up first';
  if (list.length < MIN_CREW) return `Needs ${MIN_CREW} to ${MAX_CREW} crewmates ready, playing and within half a mile of the casino`;
  if (ctx?.busyJob?.()) return 'Finish the job you are on first';
  return '';
}
export const launch = () => act(async () => {
  const bad = launchBlock(); if (bad) return bad;
  const list = readyList(), tr = treasury(), cuts = cutsFor(list, tr), sd = Math.floor(Math.random() * 1e9), p = {};
  for (const q of list) p[q.uid] = q.n;
  const hd = DROPS[sd % DROPS.length];
  if (running()) return 'The job is on';
  await up({ [P('f')]: { t: TS(), by: net.uid, a: approach(), sd, p, c: cuts, tr, hd }, [P('r')]: null });
  return '';
});
export const abortBlock = () => (!running() ? 'No job on' : C.myRank() < 1 ? 'The leader or an officer can call it off' : '');
export const abort = () => act(async () => {
  const bad = abortBlock(); if (bad) return bad;
  await end(false, `Called off by ${myName()}`); return '';
});
export function setupBlock(k) {
  if (!C.mine()) return 'Join a crew first';
  if (setupDone(k)) return 'Done';
  if (running()) return 'Not while the job is on';
  if (ctx?.busyJob?.()) return 'Finish the job you are on first';
  if (ctx?.dead?.()) return 'Not now';
  return '';
}
export const startSetup = (k) => act(async () => {
  const bad = setupBlock(k); if (bad) return bad;
  const id = C.myId();
  const why = ctx.startJob?.('c' + k, async (ok) => {
    if (!ok) return;
    try { await up({ [`${W0}cheist/${id}/s/${k}`]: { t: TS(), n: myName() } }); ctx.announce?.('SETUP COMPLETE', SETUPS.find((s) => s.k === k).name, '#3fd08a'); ctx.sound?.(); } catch (e) { console.warn('cheist setup', e); ctx.feed?.(obj(rec().s)?.[k] ? 'Your crew already has that one' : "The setup didn't make it into the plan. Try it again"); }
  });
  return why || '';
});

// ---------- the finale on this game ----------
let L = null;
const wp = { x: 0, z: 0, on: false };
function setWp(x, z) { if (wp.on && Math.hypot(wp.x - x, wp.z - z) < 25) return; if (wp.on) ctx.clearWaypoint?.(wp.x, wp.z); wp.x = x; wp.z = z; wp.on = true; ctx.waypoint?.(x, z); }
function clearWp() { if (wp.on) { ctx.clearWaypoint?.(wp.x, wp.z); wp.on = false; } }
const isLoud = (f) => f.a === 'l' || !!f.al;
const bags = (f) => Object.entries(obj(f.b) || {}).filter(([, b]) => obj(b) && num(b.a) > 0);
const r1 = (v) => Math.round(v * 10) / 10;
const takenSet = (f) => new Set(Object.keys(obj(f.tk) || {}));
const delivered = (f) => Object.values(obj(f.dl) || {}).reduce((s, v) => s + num(v), 0);
const escaped = (f) => Object.keys(obj(f.hs) || {}).length;
export const myBag = (f = fin()) => { const b = f && obj(obj(f.b)?.[net.uid]); return b && !b.d ? num(b.a) : 0; };
const ownAll = (f) => num(obj(obj(f?.b)?.[net.uid])?.a);
export const heavy = () => inJob() && myBag() > 0;
const valueOf = (key, loud) => { const k = loud ? 'l' : 'q'; return key[0] === 'c' ? CART[k] : key[0] === 'n' ? COUNT[k] : key[0] === 'g' ? GOLD[k] : STATUE[k]; };
const VAULT_LOOT = H.LOOT.filter(([k]) => k[0] !== 'n');
const allTaken = (taken) => H.LOOT.every(([k]) => taken.has(k));
const vaultEmpty = (taken) => VAULT_LOOT.every(([k]) => taken.has(k));
function onlineCrew(f) { const m = obj(C.mine()?.m) || {}; return Object.keys(obj(f.p) || {}).filter((u) => m[u] && (u === net.uid ? !!ctx.playing?.() && !document.hidden : Array.isArray(net.players[u]?.s) && net.players[u].s[23] !== 1)).sort(); }
function others() { return ctx.others?.() || []; }
function crewPos(f) { const me = ctx.me(), P0 = obj(f.p) || {}; return [{ uid: net.uid, x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead || !!ctx.busted?.() }, ...others().filter((o) => P0[o.uid])]; }
const deep = (y) => y < W.groundHeight(H.CASINO.x, H.CASINO.z) - 200;
const onFloor = (p, hy) => H.inHall(p.x, p.z) && Math.abs(p.y - hy) < 3.5;
// the swipes: both readers by two different players within SYNC_MS (server time)
function swipesOk(f) { const s0 = obj(obj(f.sw)?.[0]), s1 = obj(obj(f.sw)?.[1]); return !!s0 && !!s1 && s0.u !== s1.u && Math.abs(num(s0.t) - num(s1.t)) <= SYNC_MS; }
const thermalAt = (f) => { const a = num(obj(f.th)?.[0]), b = num(obj(f.th)?.[1]); return a && b ? Math.max(a, b) + THERMAL_SECS * 1000 : 0; };

function newLocal(f) {
  return { id: f.t, ev: { people: [], cars: [], marks: [], done: false }, fg: new Map(), bg: new Map(), hos: new Map(), swat: new Map(), susp: 0, camT: 0, laserT: 0, hold: null, holdT: 0,
    starHeld: false, shot: ctx.shots?.() ?? 0, hostT: 0, deadT: 0, awayT: 0, line: '', told: {}, carTry: 0, lastSeen: {}, lastPos: {}, bagOn: false, bagMeshes: new Map(), seenOut: false, writing: {},
    hack: null, op: null };
}
function dropLocal() {
  if (!L) return;
  for (const w of [...L.fg.values(), ...L.bg.values(), ...L.hos.values(), ...L.swat.values()]) dropScripted(w);
  if (L.op) dropScripted(L.op);
  for (const v of L.ev.cars) { v.keep = false; v.mission = false; }
  for (const m of [...L.ev.marks]) dropMarker(L.ev, m);
  for (const m of L.bagMeshes.values()) m.parent?.remove(m);
  if (L.starHeld && ctx.holdLevel?.() === 4) ctx.holdStars?.(0);
  if (L.bagOn) ctx.carry?.(false);
  for (const u of Object.keys(L.remoteBag || {})) ctx.remoteBag?.(u, false);
  clearMission(L.ev); clearWp();
  if (interior.room && interior.room === H.backRoom()) { H.leaveBack(); ctx.place?.(H.STAFF.x, H.hallY(), H.STAFF.z + 0.4, 0); ctx.camBehind?.(0); }
  else H.leaveBack();
  hud(null);
  L = null;
}
async function once(key, o) {
  if (!L || L.writing[key]) return false;
  L.writing[key] = 1;
  try { await up(o); return true; } catch (e) { if (!C.db.denied(e)) console.warn('cheist', key, e); return false; } finally { if (L) setTimeout(() => { if (L) L.writing[key] = 0; }, 1500); }
}
async function tx(path, fn) { const d = fbDb(); if (!d) return null; try { const r = await d.M.runTransaction(d.M.ref(d.db, path), fn); return r.committed ? { v: r.snapshot.val() } : null; } catch (e) { console.warn('cheist tx', path, e); return null; } }

let ending = false;
export const MIN_JOB = 185000;
async function end(ok, why) {
  const f = fin(), id = C.myId(); if (!f || !id || obj(f.x) || ending) return;
  ending = true;
  try { await endWrite(f, id, ok, why); } finally { ending = false; const g = fin(); if (g && obj(g.x)) settle(g); }
}
async function endWrite(f, id, ok, why) {
  if (!ok) { await up({ [P('f/x')]: { k: 'fail', t: TS(), why: String(why).slice(0, 80) }, [P('ff')]: TS() }); return; }
  const tot = Math.max(0, Math.min(MAX_TAKE, delivered(f) - HOSTAGE_FINE * escaped(f))), tr = Math.max(0, Math.min(100, num(f.tr))), trAmt = Math.floor(tot * tr / 100);
  const o = { [P('f/x')]: { k: 'ok', t: TS(), tot, tr }, [P('cd')]: TS(), [P('s')]: null };
  let bk = num(C.mine()?.bk);
  if (trAmt > 0) { try { const d = fbDb(); bk = num((await d.M.get(d.M.ref(d.db, `${W0}crews/${id}/bk`))).val()); } catch { /* keep what we have */ } }
  if (trAmt > 0) Object.assign(o, { [`${W0}crews/${id}/bk`]: bk + trAmt, [`rl/${net.uid}/cz`]: { t: TS(), i: id } });
  await up(o);
}

// ---------- each frame (main.js) ----------
let slowT = 0;
export function update(dt) {
  if (!ctx) return;
  const me = ctx.me();
  try { H.floorTick(ctx.scene, me); } catch (e) { console.warn('casino door', e); } // (the staff door and cameras: always near the casino)
  if (STORY) return;
  const now = performance.now();
  if (now - slowT > 1000) { slowT = now; if (online()) { listen(); probe(); } staleCheck(); const g = fin(); if (g && obj(g.x) && !ending && C.ready() && S.loaded) settle(g); }
  const f = fin();
  if (!online() || !inJob(f) || !ctx.playing?.()) { if (L) dropLocal(); idleFloor(dt); return; }
  if (!L || L.id !== f.t) { if (L) dropLocal(); L = newLocal(f); }
  try { run(f, dt); } catch (e) { console.warn('cheist run', e); }
}
// no job of ours on: the door shut, the cameras sweeping (the same for everyone)
function idleFloor(dt) { H.floorState(net.now() / 1000, dt, { power: false, door: 0, charge: -1, cones: false }); }
let staleSince = 0;
function staleCheck() {
  const f = fin();
  if (!online() || !running(f) || inJob(f) || !C.mine()) { staleSince = 0; return; }
  if (onlineCrew(f).length) { staleSince = 0; return; }
  const ons = Object.keys(C.mine().m || {}).filter((u) => u === net.uid || Array.isArray(net.players[u]?.s)).sort();
  if (ons[0] !== net.uid) return;
  if (!staleSince) staleSince = Date.now();
  if (Date.now() - staleSince > 180000 || net.now() - num(f.t) > MAX_TIME) { staleSince = Date.now() + 600000; end(false, 'Everyone left the job').catch(() => {}); }
}

function run(f, dt) {
  const me = ctx.me(), t = (net.now() - num(f.t)) / 1000, loud = isLoud(f), hy = H.hallY();
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z, dCas = Math.hypot(mx - H.CASINO.x, mz - H.CASINO.z);
  const ons = onlineCrew(f), closer = ons[0] === net.uid, crew = crewPos(f); L.closer = closer;
  const inBack = !!H.backRoom() && interior.room === H.backRoom();
  const onFloorNow = !me.veh && !inBack && onFloor(me, hy);
  const taken = takenSet(f), mine = myBag(f), K = ctx.key || (() => false);
  if (!me.dead && (inBack || mine > 0 || dCas < 300 || (obj(f.hd) && Math.hypot(mx - f.hd.x, mz - f.hd.z) < 300))) markIn(num(f.t));
  if (!inBack && H.backRoom() && interior.room !== H.backRoom()) H.leaveBack(); // (respawned or pushed out of the room)
  const breach = num(f.bc) && !f.dg ? Math.min(1, (net.now() - num(f.bc)) / 1000 / BREACH_SECS) : -1;
  H.floorState(t, dt, { power: !!f.hk || loud, door: f.dg ? (f.bc ? 2 : 1) : 0, charge: breach, cones: !f.hk && !loud && !!obj(rec().s)?.scout });
  const th = [0, 1].map((i) => (obj(f.th)?.[i] ? (thermalAt(f) ? 1 : 0) : -1));
  const sw = [0, 1].map((i) => { const s = obj(obj(f.sw)?.[i]); return !!s && net.now() - num(s.t) < SYNC_MS + 1500; });
  H.backState(t, dt, { power: !!f.hk || loud, cones: !f.hk && !loud, open: !!f.vo, swiped: sw, thermal: th, taken, hacking: L.hack ? 1 : 0 });
  // ---- news as it moves on ----
  if (f.al && !L.told.al) { L.told.al = 1; if (f.a !== 'l') { ctx.announce?.('ALARM', 'The casino went loud. The police are on their way', '#e53935'); ctx.sound?.(); } }
  if (f.hk && !L.told.hk) { L.told.hk = 1; if (t > 3) ctx.announce?.('SYSTEM HACKED', 'Cameras and lasers are down', '#3fd08a'); }
  if (f.dg && !L.told.dg) { L.told.dg = 1; if (t > 3 && !f.bc) ctx.feed?.('The staff door is open'); }
  if (f.vo && !L.told.vo) { L.told.vo = 1; if (t > 3) { ctx.announce?.('VAULT OPEN', 'Grab everything you can carry', '#e0b84a'); ctx.sound?.(); } }
  // ---- police: 4 stars held round the casino once it's loud; quiet, a tip-off when you walk out with a bag ----
  if (loud && dCas < 220 && !L.starHeld && !me.dead) { L.starHeld = true; ctx.holdStars?.(4); ctx.crime?.('heist', H.CASINO.x, hy, H.CASINO.z); }
  if (L.starHeld && (dCas > 260 || me.dead || ctx.busted?.())) { L.starHeld = false; if (ctx.holdLevel?.() === 4) ctx.holdStars?.(0); }
  if (!loud && mine > 0 && !onFloorNow && !inBack && !me.dead && !L.seenOut && dCas < 70) { L.seenOut = true; ctx.crime?.('tipoff', mx, me.y, mz); ctx.feed?.('Someone saw you leave the casino with a bag'); }
  const sh = ctx.shots?.() ?? 0;
  if (sh !== L.shot) { L.shot = sh; if (!loud && (onFloorNow || inBack || dCas < 50)) alarm(f, 'Shots fired in the casino'); }
  // ---- the breaching charge goes off ----
  if (breach >= 1 && !f.dg && (closer || net.now() > num(f.bc) + BREACH_SECS * 1000 + 3000)) { once('dg', { [P('f/dg')]: TS(), ...(f.al || f.a === 'l' ? {} : { [P('f/al')]: TS() }) }); if (!L.told.boom) { L.told.boom = 1; if (Math.hypot(me.x - H.STAFF.x, me.z - H.STAFF.z) < 40 && !inBack) ctx.boom?.(H.STAFF.x, hy + 1, H.STAFF.z - 0.6); } }
  // ---- the thermal charges burn through ----
  const tAt = thermalAt(f);
  if (tAt && !f.vo && net.now() >= tAt + (closer ? 0 : 3000)) once('vo', { [P('f/vo')]: TS() });
  // ---- the readers: both swiped together opens it ----
  if (!f.vo && swipesOk(f) && (closer || net.now() > Math.max(num(obj(obj(f.sw)[0])?.t), num(obj(obj(f.sw)[1])?.t)) + 3000)) once('vo', { [P('f/vo')]: TS() });
  else if (!f.vo && !swipesOk(f) && obj(f.sw) && !L.told['sw' + JSON.stringify(f.sw)]) { L.told['sw' + JSON.stringify(f.sw)] = 1; const s0 = obj(f.sw[0]), s1 = obj(f.sw[1]); if (s0 && s1 && s0.u !== s1.u) ctx.feed?.('Out of sync: swipe both readers at the same time'); else if (s0 && s1) ctx.feed?.('Each reader needs a different crewmate'); else if ((s0 || s1) && inBack) ctx.feed?.(`Reader ${s0 ? 1 : 2} swiped: the other one, now!`); }
  // ---- people ----
  guards(f, t, dt, me, hy, onFloorNow, inBack, loud);
  hostages(f, dt, me, hy, closer, crew);
  swat(f, t, me, hy, inBack, loud, dCas);
  getaway(f, dCas);
  bagsTick(f, me, closer, ons);
  interact(f, dt, me, hy, onFloorNow, inBack, taken, mine, K);
  hackTick(f, dt, me, inBack);
  // ---- delivering (a boat noses in close: 16 m; on foot 8 m) ----
  const hd = obj(f.hd);
  if (mine > 0 && hd && ctx.stars?.() === 0 && !me.dead && Math.hypot(mx - hd.x, mz - hd.z) < (me.veh ? 16 : 8) && (!me.veh || Math.abs(me.veh.speed || 0) < 5)) {
    once('dl', { [P('f/dl/' + net.uid)]: num(obj(f.dl)?.[net.uid]) + mine, [P('f/b/' + net.uid)]: null }).then((ok) => { if (ok) { ctx.announce?.('DELIVERED', `${fmt(mine)} at the drop-off`, '#7cf29a'); ctx.sound?.(); } });
  }
  if (closer || net.now() - num(f.t) > MAX_TIME + 60000) closerTick(f, dt, crew, taken);
  objective(f, me, hy, onFloorNow, inBack, taken, mine);
  hud(f);
}
const GRACE = 8000; // the first seconds of a job: someone who launched it standing by the staff door isn't caught at once
function alarm(f, why) { if (f.al || f.a === 'l' || !L || L.told.alarmSent || net.now() - num(f.t) < GRACE) return; L.told.alarmSent = 1; ctx.feed?.(why); once('al', { [P('f/al')]: TS() }); }

// a guard is down when he's really hurt, knocked over, held up or dead; a guard who only panicked with the crowd (the
// alarm makes everyone near flee) isn't, and one the crowd code took away without killing him is put back
const guardDown = (w) => !!w.dead || !!w.ch?.rag || w.hp < 25 || !!w.held;
function guardKeep(w, map, id, loud) {
  if (!w.dead && !live(w)) { map.delete(id); return false; }
  if (!guardDown(w) && (w.mode === 'flee' || w.mode === 'cower' || w.mode === 'surrender')) { if (loud) { w.angry = true; provoke(w); } else w.mode = 'script'; }
  return true;
}
// guards: on the floor they only mind people by the staff door, a gun out or a bag; in the back they mind anyone
function trespass(me, f, mine) { return (me.x < 5842 && me.z < 1.5) || !!ctx.armed?.() || mine > 0 || !!f.dg && Math.hypot(me.x - H.STAFF.x, me.z - H.STAFF.z) < 4; }
function guards(f, t, dt, me, hy, onFloorNow, inBack, loud) {
  const gd = obj(f.gd) || {}, near = Math.hypot(me.x - H.CASINO.x, me.z - H.CASINO.z) < 120 && H.floorBuilt() && !deep(me.y);
  const R = H.backRoom(), by = R?.y;
  const sets = [[L.fg, H.FLOOR_GUARDS, 'f', near, (b) => ({ x: b.x, z: b.z }), hy], [L.bg, H.BACK_GUARDS, 'b', inBack, (b) => H.bworld(b.x, b.z), by]];
  let worst = 0;
  const mine = myBag(f), restricted = onFloorNow && trespass(me, f, mine);
  for (const [map, beats, pre, want, at, fy] of sets) {
    beats.forEach((beat, i) => {
      const id = pre + i;
      let w = map.get(id);
      if (!want) { if (w) { dropScripted(w); map.delete(id); } return; }
      if (!w && !gd[id]) {
        const b = H.onBeat(beat, t, i * 7), p = at(b);
        w = person(L.ev, 'police', p.x, p.z, b.h); w.floorY = fy; w.y = fy; w.temper = 'gunman'; w.name = 'Casino security'; w.heistId = id;
        pose(w, {}, 0); map.set(id, w);
        if (loud) { w.angry = true; provoke(w); }
      }
      if (!w) return;
      if (gd[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); return; }
      if (!guardKeep(w, map, id, loud)) return;
      if (guardDown(w)) { once('gd' + id, { [P('f/gd/' + id)]: 1 }); if (!loud) alarmIfSeen(f, w); return; }
      if (loud) { if (!w.angry) { w.angry = true; provoke(w); } return; }
      if (w.mode !== 'script') return;
      const b = H.onBeat(beat, t, i * 7), p = at(b);
      w.x = p.x; w.z = p.z; w.h = b.h; w.script.speed = b.walking ? 1.6 : 0;
      if (me.dead || me.veh) return;
      if (pre === 'f' && !restricted) return;
      if (pre === 'b' && !inBack) return;
      const ml = pre === 'b' ? H.blocal(me.x, me.z) : me, gl = pre === 'b' ? H.blocal(w.x, w.z) : w;
      const c = H.inCone(gl.x, gl.z, w.h, ml.x, ml.z, me.crouch ? 6.5 : 13, 0.8);
      if (c > 0 && (pre === 'b' ? H.seesBack(gl.x, gl.z, ml.x, ml.z, !!me.crouch) : H.seesFloor(gl.x, gl.z, ml.x, ml.z, !!me.crouch))) {
        worst = Math.max(worst, c);
        if (L.susp > 0.45 && !w.said) { w.said = 1; say(w, pre === 'f' ? ['Sir? That area is staff only.', 'Hey, you lost?', 'Hold it right there.'][i % 3] : ['...Hm?', "Who's there?", 'Hey!'][i % 3], 2); }
      }
    });
  }
  // the security operator: at his monitors, facing east, glancing back at the door every 16 s for 3
  operator(f, t, me, inBack, loud, gd, (c) => { worst = Math.max(worst, c); });
  // cameras (until the hack): the floor's watch the staff door corner, the back's watch everything
  if (!loud && !f.hk && !me.dead && !me.veh && (restricted || inBack)) {
    const cams = inBack ? H.BACK_CAMS : H.FLOOR_CAMS, ml = inBack ? H.blocal(me.x, me.z) : me;
    let seenCam = false;
    cams.forEach((c, i) => { const h = H.camHeading(c, t, inBack ? i + 3 : i); if (H.inCone(c[0], c[1], h, ml.x, ml.z, H.CAM_RANGE, H.CAM_HALF) > 0 && (inBack ? H.seesBack(c[0], c[1], ml.x, ml.z, false) : H.seesFloor(c[0], c[1], ml.x, ml.z, false))) seenCam = true; });
    L.camT = seenCam ? L.camT + dt : Math.max(0, L.camT - dt * 0.5);
    if (L.camT > 1.2) alarm(f, 'A security camera picked you up');
  } else L.camT = 0;
  // the laser curtain (until the hack): in its slab while a beam is lower than your head (crouch under it)
  if (!loud && !f.hk && inBack && !me.dead) {
    const ml = H.blocal(me.x, me.z), head = me.crouch ? 1.15 : 1.85, by_ = H.laserY(t);
    if (H.inCurtain(ml.x, ml.z) && by_ < head) { L.laserT += dt; if (L.laserT > 0.08) alarm(f, 'You tripped the laser curtain'); } else L.laserT = 0;
  } else L.laserT = 0;
  if (!loud) {
    L.susp = worst > 0 ? Math.min(1, L.susp + dt * worst * 0.9) : Math.max(0, L.susp - dt * 0.3);
    if (L.susp >= 1) alarm(f, 'Security spotted you');
    if (L.susp < 0.2) for (const w of [...L.fg.values(), ...L.bg.values()]) w.said = 0;
  } else L.susp = 0;
}
export const opHeading = (t) => ((t % 16) > 13 ? -Math.PI / 2 : Math.PI / 2);
function operator(f, t, me, inBack, loud, gd, see) {
  const R = H.backRoom();
  if (!inBack || !R) { if (L.op) { dropScripted(L.op); L.op = null; } return; }
  if (!L.op && !gd.op) {
    const p = H.bworld(H.OPERATOR.x, H.OPERATOR.z);
    const w = person(L.ev, 'office', p.x, p.z, H.OPERATOR.h); w.floorY = R.y; w.y = R.y; w.name = 'Security operator'; w.heistId = 'op'; w.temper = loud ? 'gunman' : 'coward';
    pose(w, {}, 0); L.op = w; if (loud) provoke(w);
  }
  const w = L.op; if (!w) return;
  if (gd.op) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); return; }
  if (beaten(w) || w.dead) { once('gdop', { [P('f/gd/op')]: 1 }); return; }
  if (loud || w.mode !== 'script') return;
  w.h = opHeading(t);
  if (me.dead || me.veh) return;
  const ml = H.blocal(me.x, me.z), c = H.inCone(H.OPERATOR.x, H.OPERATOR.z, w.h, ml.x, ml.z, 9, 0.9);
  if (c > 0 && H.seesBack(H.OPERATOR.x, H.OPERATOR.z, ml.x, ml.z, !!me.crouch)) { see(c * 1.4); if (L.susp > 0.5 && !w.said) { w.said = 1; say(w, 'What the- who are you?!', 2); } }
}
function alarmIfSeen(f, down) {
  for (const w of [...L.fg.values(), ...L.bg.values()]) {
    if (w === down || !live(w) || w.dead || w.mode !== 'script') continue;
    const back = w.heistId?.[0] === 'b';
    if ((back ? 'b' : 'f') !== down.heistId?.[0]) continue;
    const a = back ? H.blocal(w.x, w.z) : w, b = back ? H.blocal(down.x, down.z) : down;
    if (H.inCone(a.x, a.z, w.h, b.x, b.z, 12, 0.8) > 0 && (back ? H.seesBack(a.x, a.z, b.x, b.z, false) : H.seesFloor(a.x, a.z, b.x, b.z, false))) { alarm(f, 'A guard saw his partner go down'); return; }
  }
}
// loud: gamblers on the floor kneel; one runs for the door whenever nobody from the crew is up there
function hostages(f, dt, me, hy, closer, crew) {
  const want = f.a === 'l' && Math.hypot(me.x - H.CASINO.x, me.z - H.CASINO.z) < 120 && !deep(me.y) && H.floorBuilt(), hs = obj(f.hs) || {};
  H.HOSTAGES.forEach(([x, z, h, role], i) => {
    let w = L.hos.get(i);
    if (!want) { if (w) { dropScripted(w); L.hos.delete(i); } return; }
    if (!w && !hs[i]) { w = person(L.ev, role, x, z, h); w.floorY = hy; w.y = hy; w.hostage = true; pose(w, { handsUp: true }, 0); L.hos.set(i, w); }
    if (!w) return;
    if (hs[i] && w.mode === 'script' && !w.gone) {
      const d = Math.hypot(w.x - H.INSIDE.x, w.z - H.INSIDE.z);
      if (d < 1.2) { w.gone = true; dropScripted(w); L.hos.delete(i); return; }
      const hh = Math.atan2(H.INSIDE.x - w.x, H.INSIDE.z - w.z); w.x += Math.sin(hh) * 4 * dt; w.z += Math.cos(hh) * 4 * dt; w.h = hh; w.script.speed = 5; pose(w, {}, 5);
    }
  });
  if (L.hsJob !== f.t) { L.hsJob = f.t; L.hsSeen = escaped(f); }
  const e = escaped(f); if (e > L.hsSeen) ctx.feed?.(`A gambler got away: -${fmt(HOSTAGE_FINE)} from the take`); L.hsSeen = e;
  if (!closer || f.a !== 'l' || f.x) return;
  const anyUp = crew.some((p) => !p.dead && onFloor(p, hy)), anyNear = crew.some((p) => !p.dead && Math.hypot(p.x - H.CASINO.x, p.z - H.CASINO.z) < 60);
  const left = H.HOSTAGES.map((_, i) => i).filter((i) => !hs[i]);
  if (anyUp || !anyNear || !left.length || f.vo && vaultEmpty(takenSet(f))) { L.hostT = 0; return; }
  L.hostT += dt;
  // (a small crew can't keep someone upstairs and work the vault too: a pair gets 60 s between runners, 3 get 40, 4 get 20)
  const gap = HOSTAGE_GAP * Math.max(1, 5 - Object.keys(obj(f.p) || {}).length);
  if (L.hostT > gap) { L.hostT = 0; const i = left[0]; once('hs' + i, { [P('f/hs/' + i)]: TS() }); }
}
// SWAT: loud, in waves through the front door (and down the staff stairs once the vault's open); every game runs the
// same units (same ids, same times), a kill anywhere takes one out everywhere
function swat(f, t, me, hy, inBack, loud, dCas) {
  const k = obj(f.k) || {};
  for (const [id, w] of L.swat) {
    if (k[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); continue; }
    if (w.dead || beaten(w)) once('k' + id, { [P('f/k/' + id)]: 1 });
  }
  if (!loud) return;
  const al = f.a === 'l' ? 0 : (num(f.al) - num(f.t)) / 1000, since = t - al;
  const want = (id) => !L.swat.has(id) && !k[id];
  const alive = (pre) => [...L.swat.entries()].filter(([id, w]) => id[0] === pre && live(w) && !w.dead && !beaten(w)).length;
  if (!inBack && dCas < 110 && !deep(me.y) && H.floorBuilt()) {
    const waves = Math.floor((since - SWAT_AT) / SWAT_GAP) + 1;
    for (let n = 0; n < waves && n < 12; n++) for (const j of [0, 1]) {
      const id = `s${n}_${j}`;
      if (!want(id) || alive('s') >= 6) continue;
      const w = person(L.ev, 'swat', H.INSIDE.x - 0.6, H.INSIDE.z + (j ? 1.2 : -1.2), -Math.PI / 2);
      w.floorY = hy; w.y = hy; w.temper = 'gunman'; w.name = 'SWAT'; L.swat.set(id, w); provoke(w);
    }
  }
  if (inBack && f.vo) {
    const vsince = (net.now() - num(f.vo)) / 1000, R = H.backRoom();
    const waves = Math.floor((vsince - 40) / 40) + 1;
    for (let n = 0; n < waves && n < 8; n++) for (const j of [0, 1]) {
      const id = `d${n}_${j}`;
      if (!want(id) || alive('d') >= 4 || !R) continue;
      const p = H.bworld(j ? 0.7 : -0.7, H.LANDING.z + 0.4);
      const w = person(L.ev, 'swat', p.x, p.z, 0); w.floorY = R.y; w.y = R.y; w.temper = 'gunman'; w.name = 'SWAT'; L.swat.set(id, w); provoke(w);
    }
  }
  for (const [id, w] of L.swat) if ((id[0] === 's' && (inBack || dCas > 170)) || (id[0] === 'd' && !inBack)) { dropScripted(w); L.swat.delete(id); }
}
const dockSpot = H.dockSpot;
async function getaway(f, dCas) {
  if (dCas > 260 || L.carTry > performance.now()) return;
  const gv = obj(f.gv);
  if (gv) {
    if (!L.car && gv.id) { const v = ctx.vehicles?.().find((x) => x.id === gv.id); if (v) { L.car = v; v.keep = true; } }
    return;
  }
  L.carTry = performance.now() + 5000;
  const id = 'hb' + String(C.myId()).slice(1, 9) + (f.t % 100000);
  const won = await tx(P('f/gv'), (cur) => (cur ? undefined : { u: net.uid, id }));
  if (won?.v?.u !== net.uid || !L || ctx.vehicles?.().some((x) => x.id === id)) return;
  const d = dockSpot();
  const v = makeVehicle(id, V.BOAT, 0x0e3326, { x: d.x, z: d.z, h: 0 }); v.y = W.WATER_Y - 0.35; v.keep = true; v.mission = true; EK.ctx?.add(v); L.ev.cars.push(v); L.car = v;
}
// bags: mine on my back (put back every frame), the crew's on theirs, dropped ones bobbing where they fell
function bagsTick(f, me, closer, ons) {
  const all = obj(f.b) || {}, mine = myBag(f);
  L.bagOn = mine > 0 && !me.dead; ctx.carry?.(L.bagOn);
  L.remoteBag = L.remoteBag || {};
  for (const u of Object.keys(obj(f.p) || {})) {
    if (u === net.uid) continue;
    const on = !!obj(all[u]) && !all[u].d && num(all[u].a) > 0;
    L.remoteBag[u] = on; ctx.remoteBag?.(u, on);
  }
  for (const p of crewPos(f)) if (p.uid !== net.uid && Number.isFinite(p.x) && Number.isFinite(p.z)) L.lastPos[p.uid] = { x: p.x, y: p.y, z: p.z };
  for (const [u, b] of Object.entries(all)) {
    if (!obj(b) || !b.d) { const m = L.bagMeshes.get(u); if (m) { m.parent?.remove(m); L.bagMeshes.delete(u); } continue; }
    let m = L.bagMeshes.get(u);
    if (!m) { m = bagMesh(); ctx.scene.add(m); L.bagMeshes.set(u, m); }
    const k = performance.now() / 1000;
    m.position.set(num(b.x), num(b.y) + 0.3 + Math.sin(k * 2.4) * 0.08, num(b.z)); m.rotation.y = k * 1.4;
    const v = me.veh, px = v ? v.x : me.x, pz = v ? v.z : me.z, py = v ? (v.y ?? me.y) : me.y;
    const reach = v ? 3.6 : 1.9, slow = !v || Math.abs(v.speed || 0) < 6;
    if (!me.dead && slow && Math.hypot(px - num(b.x), pz - num(b.z)) < reach && Math.abs(py - num(b.y)) < (deep(num(b.y)) ? 2.5 : 4)) pickUp(u);
  }
  if (!closer) return;
  for (const [u, b] of Object.entries(all)) {
    if (!obj(b) || !(num(b.a) > 0)) continue;
    const on = ons.includes(u);
    if (on) L.lastSeen[u] = Date.now(); else if (!L.lastSeen[u]) L.lastSeen[u] = Date.now();
    if (b.d) { if (net.now() - num(b.t) > DROP_TTL) once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) }); continue; }
    if (on || Date.now() - L.lastSeen[u] < OFF_TTL) continue;
    const lp = L.lastPos[u];
    if (lp) once('ls' + u, { [P('f/b/' + u)]: { a: num(b.a), d: 1, x: r1(lp.x), y: r1(lp.y), z: r1(lp.z), t: TS() } });
    else once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) });
  }
}
async function pickUp(u) {
  if (L.writing['pk' + u]) return;
  { const f = fin(), b = obj(obj(f?.b)?.[u]); if (u !== net.uid && b && ownAll(f) + num(b.a) > BAG_CAP) { if (!L.told.fullPk || performance.now() - L.told.fullPk > 4000) { L.told.fullPk = performance.now(); ctx.feed?.(`That won't fit in your bag (${fmt(BAG_CAP)}): get yours out first`); } return; } }
  L.writing['pk' + u] = 1;
  let amt = 0, spot = null;
  const got = await tx(P('f/b/' + u), (cur) => { if (cur && cur.d && cur.a > 0) { amt = num(cur.a); spot = cur; return null; } return undefined; });
  if (got && L && amt > 0) {
    let ok = false;
    for (let i = 0; i < 3 && !ok && L; i++) {
      const f = fin(), mineNow = obj(obj(f?.b)?.[net.uid]), add = u === net.uid || !mineNow ? 0 : num(mineNow.a);
      try { await up({ [P('f/b/' + net.uid)]: { a: Math.min(MAX_TAKE, add + amt) } }); ok = true; } catch (e) { console.warn('cheist pick', e); await new Promise((r) => setTimeout(r, 600)); }
    }
    if (ok) { ctx.feed?.(`Picked up a bag: ${fmt(amt)}`); ctx.sound?.(); }
    else if (L) up({ [P('f/b/' + u)]: { a: amt, d: 1, x: num(spot.x), y: num(spot.y), z: num(spot.z), t: TS() } }).catch(() => {});
  }
  setTimeout(() => { if (L) L.writing['pk' + u] = 0; }, 1500);
}
let bagParts = null;
function bagMesh() {
  bagParts = bagParts || { g: new THREE.BoxGeometry(0.7, 0.36, 0.36), sg: new THREE.BoxGeometry(0.72, 0.05, 0.38), m: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 }), sm: new THREE.MeshStandardMaterial({ color: 0x1f8a55 }) };
  const m = new THREE.Mesh(bagParts.g, bagParts.m);
  const strap = new THREE.Mesh(bagParts.sg, bagParts.sm); strap.position.y = 0.1; m.add(strap);
  return m;
}

// ---------- what I can do here: hold E spots, quick E for the stairs, takedowns, swipes and the hack ----------
const HOLD = { card: 2, breach: 1.5, thermal: 2, c: 4, n: 3, g: 6, s: 7 };
function spotAt(f, me, hy, onFloorNow, inBack, taken, mine) {
  if (me.dead || me.veh) return null;
  const loud = isLoud(f);
  if (onFloorNow && Math.hypot(me.x - H.STAFF.x, me.z - H.STAFF.z) < 1.6) {
    if (f.dg) return { k: 'down', text: 'go down to the back of house', tap: true };
    if (loud) return num(f.bc) ? null : { k: 'breach', text: 'plant the breaching charge' };
    return { k: 'card', text: 'swipe the cloned keycard' };
  }
  if (inBack) {
    const ml = H.blocal(me.x, me.z);
    if (Math.hypot(ml.x - H.UPSTAIRS.x, ml.z - H.UPSTAIRS.z) < 1.5) return { k: 'up', text: 'go back up to the casino', tap: true };
    if (!f.hk && Math.hypot(ml.x - H.CONSOLE.x, ml.z - H.CONSOLE.z) < 1.3) return L.hack ? { k: 'hacktap', text: 'lock in', tap: true } : { k: 'hack', text: 'hack the security console', tap: true };
    if (!f.vo && !loud) for (let i = 0; i < 2; i++) { const r = H.READERS[i]; if (Math.hypot(ml.x - r.x, ml.z - r.z) < 1.2) return { k: 'swipe', i, text: `swipe reader ${i + 1} (together with a crewmate)`, tap: true }; }
    if (!f.vo && loud) for (let i = 0; i < 2; i++) { const r = H.THERMAL[i]; if (!obj(f.th)?.[i] && Math.hypot(ml.x - r.x, ml.z - r.z) < 1.1) return { k: 'thermal', i, text: 'plant a thermal charge' }; }
    for (const [key, x, z, reach] of H.LOOT) {
      if (taken.has(key) || (key[0] !== 'n' && !f.vo) || Math.hypot(ml.x - x, ml.z - z) > reach) continue;
      const v = valueOf(key, loud);
      if (mine + v > BAG_CAP) return { k: 'full', text: `Your bag's full (${fmt(BAG_CAP)}): get it out first`, info: true };
      const what = key[0] === 'c' ? 'bag the cash' : key[0] === 'n' ? 'bag the counted cash' : key[0] === 'g' ? 'load the gold' : 'lift the Lucky Arnett';
      return { k: key[0], key, text: `${what} (${fmt(v)})` };
    }
    if (!loud) for (const w of [...L.bg.values(), L.op].filter(Boolean)) {
      if (!live(w) || w.dead || w.mode !== 'script') continue;
      const d = Math.hypot(w.x - me.x, w.z - me.z); if (d > 1.6) continue;
      let a = Math.atan2(me.x - w.x, me.z - w.z) - w.h; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > 1.9) return { k: 'takedown', w, text: w === L.op ? 'take the operator down quietly' : 'take the guard down quietly', tap: true };
    }
  }
  if (onFloorNow && !loud) for (const w of L.fg.values()) {
    if (!live(w) || w.dead || w.mode !== 'script') continue;
    const d = Math.hypot(w.x - me.x, w.z - me.z); if (d > 1.6) continue;
    let a = Math.atan2(me.x - w.x, me.z - w.z) - w.h; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) > 1.9) return { k: 'takedown', w, text: 'take the guard down quietly', tap: true };
  }
  return null;
}
function interact(f, dt, me, hy, onFloorNow, inBack, taken, mine, K) {
  const s = spotAt(f, me, hy, onFloorNow, inBack, taken, mine);
  L.spot = s;
  if (!s || s.tap || s.info) { L.hold = null; L.holdT = 0; return; }
  if (!K('KeyE')) { L.needUp = false; L.holdT = Math.max(0, L.holdT - dt * 2); return; }
  if (L.needUp) return;
  if (!L.hold || L.hold.k !== s.k || L.hold.i !== s.i || L.hold.key !== s.key) { L.hold = s; L.holdT = 0; }
  L.holdT += dt;
  if (L.holdT < HOLD[s.k]) return;
  L.holdT = 0; L.hold = null; L.needUp = true;
  if (s.k === 'card') { once('dg', { [P('f/dg')]: TS() }); ctx.sfx?.(); }
  else if (s.k === 'breach') { tx(P('f/bc'), (cur) => (cur ? undefined : Math.round(net.now()))); ctx.feed?.(`Breaching charge set: ${BREACH_SECS} seconds. Stand back!`); ctx.sfx?.(); }
  else if (s.k === 'thermal') { tx(P('f/th/' + s.i), (cur) => (cur ? undefined : Math.round(net.now()))); ctx.feed?.(obj(fin()?.th)?.[1 - s.i] ? `Both charges set: burning through (${THERMAL_SECS}s). Hold them off!` : 'Thermal charge set. Now the other one'); ctx.sfx?.(); }
  else if ('cngs'.includes(s.k)) grab(f, s.key);
}
export function use() {
  if (!L || !inJob()) return false;
  const f = fin(), s = L.spot; if (!s) return false;
  if (s.k === 'down') { stairs(true); return true; }
  if (s.k === 'up') { stairs(false); return true; }
  if (s.k === 'takedown') {
    const w = s.w; knock(w, { x: Math.sin(ctx.me().h) * 1.5, y: 0.5, z: Math.cos(ctx.me().h) * 1.5 }, true); ctx.swing?.();
    once('gd' + w.heistId, { [P('f/gd/' + w.heistId)]: 1 }); alarmIfSeen(f, w);
    return true;
  }
  if (s.k === 'hack') { startHack(f); return true; }
  if (s.k === 'hacktap') { hackTap(f); return true; }
  if (s.k === 'swipe') { up({ [P('f/sw/' + s.i)]: { u: net.uid, t: TS() } }).catch((e) => console.warn('cheist swipe', e)); ctx.sfx?.(); return true; }
  return true;
}
// the hack: a needle sweeps a bar; tap E with it in the green window three times. A miss is a strike (the window
// moves); three strikes and the system trips the alarm. Walking away cancels it. The operator must be out of the way
// in the quiet, or he raises it himself.
function startHack(f) {
  if (L.hack) return;
  const gd = obj(f.gd) || {};
  if (!isLoud(f) && !gd.op && L.op && live(L.op) && !L.op.dead) { ctx.feed?.('The operator is right there: take him down first'); return; }
  L.hack = { hits: 0, strikes: 0, t: 0, w0: 0.55, w: 0.16, flash: 0 };
  ctx.feed?.('Hacking: press E when the needle is in the green');
}
const needle = (h) => 0.5 + Math.sin(h.t * (2.4 + h.hits * 0.7)) * 0.5;
function hackTap(f) {
  const h = L.hack; if (!h) return;
  const n = needle(h);
  if (n >= h.w0 && n <= h.w0 + h.w) { h.hits++; h.flash = 0.3; ctx.sfx?.(); h.w = Math.max(0.08, h.w - 0.035); }
  else { h.strikes++; h.flash = -0.3; if (h.strikes >= HACK_STRIKES) { L.hack = null; alarm(f, 'The console locked you out and tripped the alarm'); return; } ctx.feed?.(`Missed: ${HACK_STRIKES - h.strikes} ${HACK_STRIKES - h.strikes === 1 ? 'try' : 'tries'} left`); }
  h.w0 = 0.08 + Math.random() * (0.84 - h.w);
  if (h.hits >= HACK_HITS) { L.hack = null; once('hk', { [P('f/hk')]: TS() }); }
}
function hackTick(f, dt, me, inBack) {
  const h = L.hack; if (!h) return;
  if (f.hk || !inBack || me.dead) { L.hack = null; return; }
  const ml = H.blocal(me.x, me.z);
  if (Math.hypot(ml.x - H.CONSOLE.x, ml.z - H.CONSOLE.z) > 1.6) { L.hack = null; ctx.feed?.('Hack cancelled'); return; }
  h.t += dt; h.flash = h.flash > 0 ? Math.max(0, h.flash - dt) : Math.min(0, h.flash + dt);
}
let stairBusy = false;
async function stairs(down) {
  if (stairBusy) return; stairBusy = true;
  try {
    ctx.fade?.(true);
    await new Promise((r) => setTimeout(r, 450));
    if (!L || !inJob()) return;
    if (down) { const R = H.enterBack(ctx.scene); const p = H.bworld(H.LANDING.x, H.LANDING.z); ctx.place?.(p.x, R.y, p.z, 0); ctx.camBehind?.(0); if (fin()?.vo) H.backOpenNow(); }
    else { H.leaveBack(); ctx.place?.(H.STAFF.x, H.hallY(), H.STAFF.z + 0.5, 0); ctx.camBehind?.(0); }
    await new Promise((r) => setTimeout(r, 250));
  } finally { ctx.fade?.(false); stairBusy = false; }
}
async function grab(f, key) {
  const loud = isLoud(f), v = valueOf(key, loud);
  if (obj(obj(f.b)?.[net.uid])?.d) { ctx.feed?.('Pick your dropped bag up first'); return; }
  if (ownAll(f) + v > BAG_CAP) { ctx.feed?.(`Your bag's full (${fmt(BAG_CAP)}): get it out first`); return; }
  if (key === 's' && !loud && !f.hk) alarm(f, 'The case lasers tripped when you lifted it');
  const got = await tx(P('f/tk/' + key), (cur) => (cur ? undefined : net.uid));
  if (got?.v !== net.uid || !L) { if (L) ctx.feed?.('Someone else grabbed that'); return; }
  try { await up({ [P('f/b/' + net.uid)]: { a: Math.min(MAX_TAKE, ownAll(fin()) + v) } }); ctx.feed?.(`+${fmt(v)} in your bag`); ctx.sound?.(); if (key === 's') ctx.announce?.('THE LUCKY ARNETT', 'You have the golden horseshoe', '#e0b84a'); } catch (e) { console.warn('cheist grab', e); }
}
export function onMyDeath(p) {
  const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
  const me = ctx.me(), at = p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) ? p : { x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z };
  L.bagOn = false; ctx.carry?.(false);
  const o = { [P('f/b/' + net.uid)]: { a, d: 1, x: r1(at.x), y: r1(at.y), z: r1(at.z), t: TS() } };
  up(o).catch(() => setTimeout(() => { if (L) up(o).catch(() => {}); }, 1500));
  ctx.feed?.('You dropped your bag. Your crew has 2 minutes to pick it up');
}
export function onBusted() {
  const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
  up({ [P('f/b/' + net.uid)]: null, [P('f/ls')]: num(f.ls) + a }).catch(() => {});
  ctx.feed?.(`The police took your bag: ${fmt(a)} gone`);
}
function closeWith(ok, why) {
  if (L.writing.end || performance.now() < (L.endRetry || 0)) return;
  L.writing.end = 1;
  end(ok, why).catch((e) => { console.warn('cheist end', e); if (L) L.endRetry = performance.now() + 10000; }).finally(() => { if (L) L.writing.end = 0; });
}
const failOr = (f, why) => (delivered(f) > 0 && net.now() - num(f.t) > MIN_JOB ? closeWith(true) : closeWith(false, why));
function closerTick(f, dt, crew, taken) {
  if (net.now() - num(f.t) > MAX_TIME) { failOr(f, 'Out of time: the job went cold'); return; }
  const alive = crew.filter((p) => !p.dead);
  L.deadT = alive.length ? 0 : L.deadT + dt;
  if (L.deadT > 2.5) { failOr(f, 'Your whole crew went down'); return; }
  const inPlay = bags(f).length, got = delivered(f);
  const away = crew.every((p) => Math.hypot(p.x - H.CASINO.x, p.z - H.CASINO.z) > 300);
  L.awayT = away ? L.awayT + dt : 0;
  if (!inPlay && got > 0 && (allTaken(taken) || L.awayT > LIE_LOW)) { if (net.now() - num(f.t) > MIN_JOB) closeWith(true); return; }
  if (!inPlay && got === 0 && allTaken(taken)) closeWith(false, 'All the loot was lost');
}

// ---------- what to do now: the mission line, the blip, the GPS ----------
let goal = null;
const backTo = (lx, lz, name) => ({ ...H.bworld(lx, lz), name });
function objective(f, me, hy, onFloorNow, inBack, taken, mine) {
  const loud = isLoud(f), st = ctx.stars?.() || 0, all = obj(f.b) || {};
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
  const dropped = Object.entries(all).filter(([, b]) => obj(b) && b.d).sort((p, q) => Math.hypot(num(p[1].x) - mx, num(p[1].z) - mz) - Math.hypot(num(q[1].x) - mx, num(q[1].z) - mz))[0];
  const outside = !onFloorNow && !inBack, door = { ...H.DOOR, name: 'The Lucky Arnett' }, staff = { ...H.STAFF, name: 'Staff door' };
  const toBack = onFloorNow ? staff : door;
  let text = '', g = null;
  const full = mine >= BAG_CAP - CART.l;
  if (me.dead) text = '';
  else if (mine > 0 && (full || !inBack || vaultEmpty(taken) && taken.has('n0') && taken.has('n1'))) {
    if (inBack) { text = full ? `Your bag's full (*${fmt(mine)}*). Get it out: back up the *stairs*.` : `You have *${fmt(mine)}*. Back up the *stairs*.`; g = backTo(H.UPSTAIRS.x, H.UPSTAIRS.z, 'Stairs up'); }
    else if (onFloorNow) { text = obj(f.gv) ? 'Get out with the *cash*: the front door, or the *boat* at the dock out back.' : 'Get out of the casino with the *cash*.'; g = { ...H.INSIDE, name: 'Front door' }; }
    else if (st > 0) { text = L.car && me.veh === L.car ? 'Lose the *police* on the river, then take the bag to the drop-off.' : 'Lose the *police*, then take the bag to the drop-off (the *boat* on the river shakes them).'; g = L.car && me.veh !== L.car && !L.car.exploded ? { x: L.car.x, z: L.car.z, name: 'Getaway boat' } : null; }
    else { text = `Take the *${fmt(mine)}* to the drop-off: *${f.hd?.n || 'the riverbank'}*.`; g = f.hd ? { x: f.hd.x, z: f.hd.z, name: 'Drop-off' } : null; }
  } else if (dropped) {
    const db = dropped[1], left = Math.max(0, Math.ceil((DROP_TTL - (net.now() - num(db.t))) / 1000)), who = dropped[0] === net.uid ? 'your' : `${obj(f.p)?.[dropped[0]] || 'a crewmate'}'s`;
    if (deep(num(db.y)) && !inBack) { text = `Go back *down* for ${who} *dropped bag* (${fmt(db.a)}, ${left}s).`; g = toBack; }
    else { text = `Pick up ${who} *dropped bag* (${fmt(db.a)}) before it's gone: ${left}s.`; g = { x: num(db.x), z: num(db.z), name: 'Dropped bag' }; }
  } else if (!f.dg) {
    if (loud) { text = num(f.bc) ? '*Stand back*: the breaching charge is about to blow.' : 'Storm *The Lucky Arnett* and blow the *staff door* in the north-west corner.'; g = toBack; }
    else { text = onFloorNow ? 'Act natural. Get to the *staff door* in the north-west corner unseen and swipe the card. Keep your gun away.' : 'Walk into *The Lucky Arnett* like a gambler. Keep your gun away.'; g = toBack; }
  } else if (!inBack && !f.vo) { text = 'Go *down* through the staff door.'; g = toBack; }
  else if (!f.vo && inBack) {
    const gd = obj(f.gd) || {}, sws = obj(f.sw) || {};
    if (loud) { const n = [0, 1].filter((i) => obj(f.th)?.[i]).length, tAt = thermalAt(f); text = tAt ? `Thermal charges burning: *${Math.max(0, Math.ceil((tAt - net.now()) / 1000))}s*. Hold them off.` : `Plant the *thermal charges* on the vault door (${n} / 2).`; g = backTo(0, 5.3, 'Vault door'); }
    else if (!f.hk && !gd.op) { text = 'Take out the *security operator* (from behind: he looks back at the door now and then), then hack his console. Or sneak on: *crouch* under the lasers, dodge the cameras.'; g = backTo(H.OPERATOR.x - 1.5, H.OPERATOR.z, 'Operator'); }
    else if (!f.hk) { text = L.hack ? `Hacking: tap *E* in the green (${L.hack.hits} / ${HACK_HITS}).` : 'Hack the *security console* (the desk\'s north end): cameras and lasers go dark.'; g = backTo(H.CONSOLE.x, H.CONSOLE.z, 'Console'); }
    else { text = `Swipe both *vault readers* at the same moment: one crewmate each${sws[0] || sws[1] ? '. One is in: *now!*' : '.'}`; g = backTo(0, 4.6, 'Vault readers'); }
    if (!taken.has('n0') || !taken.has('n1')) text += ' The *count room* has cash too.';
  } else if (!f.vo) { text = 'Go back *down* to the vault.'; g = toBack; }
  else if (!vaultEmpty(taken) || !taken.has('n0') || !taken.has('n1')) {
    if (inBack) { text = `Grab the *loot*: carts, gold, the *Lucky Arnett*${!loud && !f.hk && !taken.has('s') ? ' (its case is wired: lifting it unhacked goes loud)' : ''}. Your bag holds ${fmt(BAG_CAP)}.`; g = null; }
    else if (delivered(f) > 0) {
      const left = H.LOOT.reduce((s, [k]) => s + (taken.has(k) ? 0 : valueOf(k, loud)), 0);
      text = `*${fmt(left)}* is still down there: go back for it, or *lie low* away from the casino to end the job.`; g = toBack;
    } else { text = 'The vault is open. Go *down* and grab the loot.'; g = toBack; }
  } else {
    const carriers = Object.entries(all).filter(([u, b]) => obj(b) && !b.d && u !== net.uid).map(([u]) => obj(f.p)?.[u]).filter(Boolean);
    text = carriers.length ? `Cover *${carriers.join(', ')}* to the drop-off.` : delivered(f) > 0 ? "The take is in. *Lie low* while it's counted." : 'Waiting for the crew...';
  }
  if (text !== L.line) { L.line = text; if (text) mission(L.ev, text, 0); else clearMission(L.ev); }
  goal = g;
  if (g && outside) setWp(g.x, g.z); else clearWp();
}
export function blips() {
  const f = fin(); if (!L || !inJob(f)) return [];
  const out = [];
  if (goal) out.push({ x: goal.x, z: goal.z, type: 'event', tint: '#3fd08a', name: goal.name });
  if (L.car && !L.car.exploded && L.car.hp > 0 && ctx.me().veh !== L.car) out.push({ x: L.car.x, z: L.car.z, type: 'mveh', name: 'Getaway boat' });
  for (const b of Object.values(obj(f.b) || {})) if (obj(b) && b.d) out.push({ x: num(b.x), z: num(b.z), type: 'mdrop', name: 'Dropped bag' });
  if (obj(rec().s)?.scout && !isLoud(f)) for (const w of L.fg.values()) if (live(w) && !w.dead && w.mode === 'script') out.push({ x: w.x, z: w.z, type: 'rival', name: 'Security' });
  return out;
}
export function hint() {
  if (!L || !L.spot || !inJob()) return '';
  const s = L.spot;
  if (s.info) return s.text;
  if (s.tap) return `Press <kbd>E</kbd> to ${s.text}`;
  const need = HOLD[s.k];
  return L.hold && L.hold.k === s.k && L.holdT > 0 ? `${s.text[0].toUpperCase() + s.text.slice(1)}... ${Math.min(100, Math.round((L.holdT / need) * 100))}%` : `Hold <kbd>E</kbd> to ${s.text}`;
}

// ---------- the heist box (top right; the same box as the bank job's) ----------
let box = null;
function dom() {
  if (box) return box;
  box = document.getElementById('heistBox'); if (box) return box;
  box = document.createElement('div'); box.id = 'heistBox'; box.hidden = true;
  (document.getElementById('hud') || document.body).append(box);
  return box;
}
let lastHtml = '', shown = false;
function hud(f) {
  const el = dom();
  if (!f || !L) { if (shown) { el.hidden = true; lastHtml = ''; shown = false; } return; }
  const taken = takenSet(f), loud = isLoud(f), mine = myBag(f);
  const inBags = bags(f).reduce((s, [, b]) => s + num(b.a), 0), got = delivered(f), fine = escaped(f) * HOSTAGE_FINE;
  const rows = [];
  rows.push(`<div class="hbHead"><b>CASINO HEIST</b><span class="${loud ? 'hbLoud' : 'hbQuiet'}">${loud ? 'LOUD' : 'QUIET'}</span></div>`);
  rows.push(`<div class="hbRow"><span>Take</span><b>${fmt(Math.max(0, got + inBags - fine))}</b></div>`);
  if (mine > 0) rows.push(`<div class="hbBar"><i style="width:${Math.round(Math.min(1, mine / BAG_CAP) * 100)}%"></i><span>BAG ${fmt(mine)} / ${fmt(BAG_CAP)}</span></div>`);
  if (f.vo) rows.push(`<div class="hbRow"><span>Loot</span><b>${H.LOOT.filter(([k]) => taken.has(k)).length} / ${H.LOOT.length}</b></div>`);
  const tAt = thermalAt(f);
  if (tAt && !f.vo) { const p = 1 - Math.max(0, tAt - net.now()) / (THERMAL_SECS * 1000); rows.push(`<div class="hbBar"><i style="width:${Math.round(p * 100)}%"></i><span>THERMAL ${Math.floor(p * 100)}%</span></div>`); }
  if (L.hack) { const h = L.hack, n = needle(h); rows.push(`<div class="hbHack ${h.flash > 0 ? 'hit' : h.flash < 0 ? 'miss' : ''}"><em style="left:${(h.w0 * 100).toFixed(1)}%;width:${(h.w * 100).toFixed(1)}%"></em><i style="left:${(n * 100).toFixed(1)}%"></i><span>HACK ${h.hits} / ${HACK_HITS} · ${HACK_STRIKES - h.strikes} left</span></div>`); }
  if (!loud && L.susp > 0.02) rows.push(`<div class="hbBar det"><i style="width:${Math.round(L.susp * 100)}%"></i><span>DETECTION</span></div>`);
  if (!loud && L.camT > 0.05) rows.push(`<div class="hbBar det"><i style="width:${Math.round(Math.min(1, L.camT / 1.2) * 100)}%"></i><span>CAMERA</span></div>`);
  if (!loud && !f.hk && interior.room && interior.room === H.backRoom()) { const ml = H.blocal(ctx.me().x, ctx.me().z); if (Math.abs(ml.z - H.LASER_Z) < 4 && Math.abs(ml.x) < 2) rows.push(`<div class="hbRow low"><span>Lasers</span><b>${H.laserY((net.now() - num(f.t)) / 1000) > (ctx.me().crouch ? 1.15 : 1.85) ? 'GO' : 'WAIT'}</b></div>`); }
  if (f.a === 'l') rows.push(`<div class="hbRow"><span>Gamblers</span><b>${H.HOSTAGES.length - escaped(f)} / ${H.HOSTAGES.length}</b></div>`);
  const left = MAX_TIME - (net.now() - num(f.t));
  if (left < 10 * 60000) rows.push(`<div class="hbRow low"><span>Time</span><b>${Math.max(0, Math.floor(left / 60000))}:${String(Math.max(0, Math.floor(left / 1000) % 60)).padStart(2, '0')}</b></div>`);
  const crew = Object.entries(obj(f.p) || {}).map(([u, n]) => { const b = obj(obj(f.b)?.[u]); const on = u === net.uid || Array.isArray(net.players[u]?.s); return `<span class="${on ? '' : 'off'}">${String(n).replace(/[&<>]/g, '')}${b && num(b.a) > 0 ? (b.d ? ' ⚠' : ' 💰') : ''}</span>`; });
  rows.push(`<div class="hbCrew">${crew.join('')}</div>`);
  const html = rows.join('');
  if (html !== lastHtml) { el.innerHTML = html; lastHtml = html; }
  el.hidden = false; shown = true;
}
export function status() {
  const f = fin(); if (!running(f)) return '';
  const taken = takenSet(f);
  if (!f.dg) return isLoud(f) ? 'Storming the casino' : 'Heading onto the casino floor';
  if (!f.vo) return thermalAt(f) ? 'Burning through the vault door' : f.hk ? 'System hacked: at the vault readers' : 'In the back of house';
  return `Vault open: ${H.LOOT.filter(([k]) => taken.has(k)).length} of ${H.LOOT.length} grabbed, ${fmt(delivered(f))} delivered`;
}
export const gpsBank = () => ctx?.waypoint?.(H.DOOR.x, H.DOOR.z);
