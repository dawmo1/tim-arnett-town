// Crew heists (Dain, 2026-12-18; blueprint in docs/heists.md). Online only, crews only: the Davenport Bank vault.
// - Three setups, any crewmate, any order (events/heist.js): a getaway car, the vault drill, scouting the bank.
// - Planning in the Crew app's Heists tab: the leader or an officer picks quiet or loud, the leader sets the cuts and the
//   treasury's share, crewmates ready up, an officer launches with 2-4 of them online.
// - The finale (here; the place is src/heistbank.js): quiet: cut the power box outside (cameras off), get past the
//   guards, open the staff door, go down, drill the vault (jams now and then), bag the cash, leave: 2 stars. Spotted,
//   seen on camera or a shot fired, and it goes loud: 4 stars, held round the bank, the guards fight, SWAT come in
//   waves. Loud from the start: hostages in the hall (one gets away whenever nobody from the crew is up there: the take
//   drops), SWAT from 45 s. Everyone carries their own cash bag (slower, no sprint); a bag on a dead player drops
//   (anyone in the crew picks it up within 2 min), a busted player's bag is gone. Bags go to a drop-off 2-3 km away
//   once your stars are gone.
// - Money: $70k a trolley quiet, $60k once it's loud, 8 trolleys; -$8k a hostage that got away. At the end the treasury
//   gets its share and everyone their cut into their own bank (paid by their own game, once).
// - Fails: everyone down at once, all the cash lost, 45 minutes up, everyone gone, or an officer calls it off. The
//   setups are kept; another try after 30 minutes. A finished job: every 4 hours, new setups each time.
// Shared state (rooms/WORLD/heist/{cid}, rules in database.rules.json, abuse cases in tools/rules-test.mjs):
//   { s: { car|drill|scout: { t, n } }, a: 'q'|'l', tr: treasury %, c: { uid: % }, r: { uid: ready at }, cd: last
//     finished, ff: last failed, f: the finale }
//   f = { t, by, a, sd (seed), p: { uid: name }, c: { uid: % } (the cuts as launched), tr, hd: { x, z, n } (drop-off),
//         pw (power cut), al (alarm: loud), dg (staff door open), dr: { t, p, j, n, d } (drill), vo (vault open),
//         gd: { id: 1 } guards down, k: { id: 1 } SWAT down, tk: { i: uid } trolleys, b: { uid: { a, d?, x?, y?, z?, t? } }
//         bags, dl: { uid: $ } delivered, ls ($ lost), hs: { i: t } hostages gone, gv: { u, id } getaway car,
//         x: { k: 'ok'|'fail', t, tot?, tr?, why? } }
// Moving things (guards, cameras, the drill) are worked out from f.t and the server clock on every game; whoever sees a
// change writes it (first one wins). One game, the "closer" (the online crew in the job with the lowest uid), ends it.
import * as stats from './stats.js'; // lifetime stats (the menu Profile)
import * as THREE from 'three';
import { net, fbDb } from './net.js';
import { STORY } from './story/mode.js';
import { addBank } from './economy.js';
import * as C from './crews.js';
import * as B from './heistbank.js';
import * as interior from './interiors.js';
import { V, makeVehicle } from './vehicles.js';
import { K as EK, person, pose, mission, clearMission, marker, dropMarker, moveMarker, live, beaten, say } from './events/kit.js';
import { knock, provoke, dropScripted, walkers } from './npc.js';
import { dropNear } from './events/biz.js';
import * as W from './world.js';

export const COOLDOWN = 4 * 3600000, RETRY = 30 * 60000, MAX_TIME = 45 * 60000, READY_TTL = 10 * 60000;
export const MIN_CREW = 2, MAX_CREW = 4, TREASURY = 20, MAX_TREASURY = 50;
export const TROLLEY = { q: 70000, l: 60000 }, HOSTAGE_FINE = 8000, MAX_TAKE = 8 * TROLLEY.q;
export const DRILL_SECS = { q: 90, l: 120 }, GRAB_SECS = 4.5;
const DROP_TTL = 120000, OFF_TTL = 60000, HOSTAGE_GAP = 20, SWAT_AT = 45, SWAT_GAP = 30;
export const SETUPS = [
  { k: 'car', name: 'Getaway car', what: 'Steal a fast car from a guarded lot and bring it to the lockup.' },
  { k: 'drill', name: 'The drill', what: 'Take the vault drill from a construction site and bring it to the lockup.' },
  { k: 'scout', name: 'Scout the bank', what: 'Walk into the Davenport Bank and photograph the cameras, the guard, the staff door and the power box.' },
];
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const obj = (v) => (v && typeof v === 'object' ? v : null);
const W0 = C.db.W, TS = () => C.db.TS(), up = (o) => C.db.up(o);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

let ctx = null, listener = null;
export const S = { rec: null, loaded: false };
export let avail = null; // null: not known yet, true: the rules answer, false: refused (the tab says heists are unavailable)
export function setListener(f) { listener = f; }
const changed = () => { try { listener?.(); } catch { /* page gone */ } C.poke?.(); };
// main.js: { scene, me(), name(), playing(), key(code), others() -> [{ uid, x, y, z, dead }], feed, announce(t, sub, c),
//   text(from, msg), sound(), place(x, y, z, h), fade(on), camBehind(h), crime(type, x, y, z), holdStars(n), holdLevel(),
//   stars(), waypoint(x, z), clearWaypoint(x, z), carry(on), remoteBag(uid, on), shots(), save(), busted() }
export function initHeist(c) { ctx = c; B.setWalkers(() => walkers); C.hooks.disband.push((id, o) => { if (avail === true && S.rec && onCid === id) o[`${W0}heist/${id}`] = null; }); }
export const online = () => !STORY && !!fbDb() && !!net.uid;
export const ready = () => online() && C.ready() && S.loaded;
const P = (f = '') => `${W0}heist/${C.myId()}${f ? '/' + f : ''}`;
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

// ---------- listening ----------
let off = null, onCid = '';
function listen() {
  const d = fbDb(), id = C.myId();
  if (!d || !net.uid || !id) { if (off) { off(); off = null; } onCid = ''; if (S.rec) { S.rec = null; changed(); } S.loaded = !!d && C.ready(); return; }
  if (onCid === id && off) return;
  off?.(); onCid = id; S.loaded = false;
  off = d.M.onValue(d.M.ref(d.db, `${W0}heist/${id}`), (s) => { const was = S.rec; S.rec = obj(s.val()); S.loaded = true; news(was, S.rec); changed(); }, () => { S.loaded = true; changed(); });
}
let probeAt = 0;
async function probe() {
  if (avail === true || Date.now() - probeAt < (avail === false ? 600000 : 15000)) return;
  probeAt = Date.now();
  const d = fbDb(); if (!d) return;
  try { await d.M.set(d.M.ref(d.db, `rl/${net.uid}/hq`), { t: TS(), i: 'hq' }); avail = true; } catch (e) { if (C.db.denied(e)) avail = false; }
  changed();
}
// what changed, for everyone in the crew (the job's own crew hear more from their own games)
const seenKey = 'tat-heist-seen';
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; } };
const markSeen = (k) => { try { localStorage.setItem(seenKey, JSON.stringify([...seen().filter((x) => x !== k)].slice(-20).concat(k))); } catch { /* full */ } };
// took part: this game was at the bank, in the vault, near the drop-off or carried a bag during job t (a cut is only
// paid to someone who did; a crewmate who readied up and went AFK gets nothing)
const inKey = 'tat-heist-in';
const wasIn = (t) => { try { return JSON.parse(localStorage.getItem(inKey) || '[]').includes(t); } catch { return false; } };
const markIn = (t) => { if (wasIn(t)) return; try { localStorage.setItem(inKey, JSON.stringify(JSON.parse(localStorage.getItem(inKey) || '[]').slice(-10).concat(t))); } catch { /* full */ } };
const READY_NEAR = 1000; // (ready-up only counts within half a mile of the bank)
function news(was, now) {
  if (!ctx || !C.ready()) return;
  const a = obj(was?.f), b = obj(now?.f);
  for (const s of SETUPS) if (!obj(was?.s)?.[s.k] && obj(now?.s)?.[s.k] && was) ctx.feed?.(`Heist setup done: ${s.name} (${String(now.s[s.k].n || 'a crewmate').slice(0, 16)})`);
  if (b && !obj(b.x) && (!a || a.t !== b.t) && was) {
    const mine = !!obj(b.p)?.[net.uid];
    ctx.announce?.('BANK HEIST', mine ? `You're in. ${b.a === 'l' ? 'Loud: storm the Davenport Bank' : 'Quiet: cut the power behind the Davenport Bank'}` : 'Your crew is hitting the Davenport Bank', '#e0b84a');
    ctx.sound?.();
  }
  if (b && obj(b.x) && !ending) settle(b); // (not our own end write before the server took it: a refused one would pay out)
}
// a finished job: our cut (once per job, even if we were offline when it ended), the news once
// The cut is paid only once the server took our "paid" mark (f/pd/{uid}): the same account on a second device, or
// after clearing the browser, finds it marked and gets nothing again.
let settling = false, settleAt = 0;
async function settle(f) {
  const x = f.x, id = 'h' + f.t;
  if (settling || performance.now() < settleAt || seen().includes(id)) return;
  const mine = !!obj(f.p)?.[net.uid];
  let cut = 0;
  const tot = num(x.tot), tr = Math.floor(tot * num(x.tr) / 100);
  if (x.k === 'ok' && mine) cut = Math.floor(tot * num(obj(f.c)?.[net.uid]) / 100);
  const sat = x.k === 'ok' && mine && cut > 0 && !wasIn(f.t);
  if (sat) cut = 0;
  if (cut > 0) {
    if (obj(rec().pd)?.[net.uid] === f.t) { markSeen(id); return; } // (already taken on another device)
    settling = true;
    let got = null;
    try { got = await tx(P('pd/' + net.uid), (cur) => (cur === f.t ? undefined : f.t)); } catch { got = null; } finally { settling = false; }
    if (!got) { if (obj(rec().pd)?.[net.uid] === f.t) markSeen(id); else settleAt = performance.now() + 15000; return; } // (not marked: try again on the next tick, unless it was ours already)
  }
  markSeen(id);
  if (x.k === 'ok') {
    if (cut > 0) { addBank(cut, 'Bank heist cut'); stats.add('hs'); stats.add('ht', cut); import('./ladder.js').then((m) => m.mark('heist')).catch(() => {}); import('./boards.js').then((m) => m.bump('heists')).catch(() => {}); ctx.save?.(); } // (the goals ladder)
    if (sat) ctx.announce?.('HEIST COMPLETE', 'Your crew pulled it off, but you sat it out: no cut', '#e0b84a');
    else ctx.announce?.('HEIST COMPLETE', mine ? `${fmt(cut)} to your bank · ${fmt(tr)} to the crew treasury` : `Your crew took ${fmt(tot)} from the Davenport Bank`, '#7cf29a');
    ctx.sound?.();
  } else if (net.now() - num(x.t) < 3600000) ctx.announce?.('HEIST FAILED', String(x.why || '').slice(0, 80), '#e53935');
}

// ---------- planning (each returns '' when done, else why not) ----------
let actBusy = false;
async function act(fn) {
  if (!online()) return 'Heists only work online';
  if (avail === false || C.avail === false) return 'Heists are unavailable right now';
  if (avail !== true || !ready()) return 'One moment...';
  if (actBusy) return 'One moment...';
  actBusy = true;
  try { return await fn(); } catch (e) { console.warn('heist', e); return C.db.denied(e) ? "That didn't go through. Try again in a few seconds" : "Couldn't reach the server. Try again"; } finally { actBusy = false; changed(); }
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
// ready crewmates who are online and playing (by when they readied), the first MAX_CREW
export function readyList() {
  const r = obj(rec().r) || {}, c = C.mine(); if (!c) return [];
  const near = (u) => { const me = ctx?.me?.(), s = u === net.uid ? (me && [me.veh ? me.veh.x : me.x, 0, me.veh ? me.veh.z : me.z]) : net.players[u]?.s; return Array.isArray(s) && Math.hypot(s[0] - B.BANK.x, s[2] - B.BANK.z) < READY_NEAR; };
  return Object.entries(r).filter(([u, t]) => c.m?.[u] && typeof t === 'number' && net.now() - t < READY_TTL && (u === net.uid ? !!ctx?.playing?.() : Array.isArray(net.players[u]?.s)) && near(u))
    .sort((a, b) => a[1] - b[1]).slice(0, MAX_CREW).map(([u]) => ({ uid: u, n: String(c.m[u].n || 'Player').slice(0, 16) }));
}
export const isReady = () => readyList().some((p) => p.uid === net.uid);
export const setReady = (on) => act(async () => {
  if (!C.mine()) return 'Join a crew first';
  if (running()) return 'The job is already on';
  await up({ [P('r/' + net.uid)]: on ? TS() : null }); return '';
});
// the cuts as they'd be launched now: { uid: % } for the crew in it (the leader's numbers, scaled to fill what the
// treasury leaves; anyone without one gets an even share)
export function cutsFor(list = readyList(), tr = treasury()) {
  const c = obj(rec().c) || {}, left = 100 - tr, out = {};
  const set = list.filter((p) => typeof c[p.uid] === 'number' && c[p.uid] > 0), none = list.filter((p) => !(typeof c[p.uid] === 'number' && c[p.uid] > 0));
  let sum = set.reduce((s, p) => s + c[p.uid], 0);
  const even = list.length ? left / list.length : 0;
  sum += none.length * even;
  for (const p of list) out[p.uid] = sum > 0 ? Math.floor(((typeof c[p.uid] === 'number' && c[p.uid] > 0 ? c[p.uid] : even) / sum) * left) : 0;
  return out;
}
export const setCut = (uid, n) => act(async () => {
  if (C.myRank() !== 2) return 'Only the leader sets the cuts';
  await up({ [P('c/' + uid)]: Math.max(0, Math.min(100, Math.round(n))) }); return '';
});
export function launchBlock() {
  if (!C.mine()) return 'Join a crew first';
  if (C.myRank() < 1) return 'The leader or an officer launches it';
  if (running()) return 'The job is on';
  if (ctx?.otherJob?.()) return 'Your crew is on the casino job';
  if (!allSetups()) return 'Finish the setups first';
  if (cooldownLeft() > 0) return `The bank's on alert: ${hm(cooldownLeft())}`;
  if (retryLeft() > 0) return `Lie low for ${hm(retryLeft())} after the last try`;
  const list = readyList();
  if (!list.some((p) => p.uid === net.uid)) return obj(rec().r)?.[net.uid] ? 'Get within half a mile of the bank' : 'Ready up first';
  if (list.length < MIN_CREW) return `Needs ${MIN_CREW} to ${MAX_CREW} crewmates ready, playing and within half a mile of the bank`;
  if (ctx?.busyJob?.()) return 'Finish the job you are on first';
  return '';
}
export const hm = (ms) => { const h = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); return h ? `${h} h ${m} min` : `${m} min`; };
// a drop-off 2-3 km from the bank by road (the streets there are loaded first; a fixed one if that fails)
const HIDEOUTS = [{ x: -1910, z: 1060, n: 'the rail yard, West Davenport' }, { x: 2210, z: -880, n: 'the lot off Eastern Ave' }, { x: 640, z: -2380, n: 'behind the strip mall, Central Davenport' }];
async function hideout(seed) {
  const R = 3200, bx = B.BANK.x, bz = B.BANK.z;
  await Promise.race([W.ensureRoads(bx - R, bz - R, bx + R, bz + R), new Promise((r) => setTimeout(r, 6000))]).catch(() => {});
  // on the bank's own side of the river (no water on the straight line there) and at most 3.5 km by road
  const dry = (s) => { const n = Math.ceil(Math.hypot(s.x - bx, s.z - bz) / 20); for (let i = 1; i < n; i++) if (!W.isLand(bx + (s.x - bx) * i / n, bz + (s.z - bz) * i / n)) return false; return true; };
  const d = dropNear(bx, bz, 2000, 3000, dry, 3500);
  return d ? { x: Math.round(d.x * 10) / 10, z: Math.round(d.z * 10) / 10, n: String(d.name).slice(0, 60) } : HIDEOUTS[seed % HIDEOUTS.length];
}
export const launch = () => act(async () => {
  const bad = launchBlock(); if (bad) return bad;
  const list = readyList(), tr = treasury(), cuts = cutsFor(list, tr), sd = Math.floor(Math.random() * 1e9), p = {};
  for (const q of list) p[q.uid] = q.n;
  const hd = await hideout(sd);
  if (running()) return 'The job is on';
  await up({ [P('f')]: { t: TS(), by: net.uid, a: approach(), sd, p, c: cuts, tr, hd }, [P('r')]: null });
  return '';
});
export const abortBlock = () => (!running() ? 'No job on' : C.myRank() < 1 ? 'The leader or an officer can call it off' : '');
export const abort = () => act(async () => {
  const bad = abortBlock(); if (bad) return bad;
  await end(false, `Called off by ${myName()}`); return '';
});
// a setup: run by whoever starts it (events/heist.js through biz.js startHeistJob)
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
  const why = ctx.startJob?.(k, async (ok) => {
    if (!ok) return;
    try { await up({ [`${W0}heist/${id}/s/${k}`]: { t: TS(), n: myName() } }); ctx.announce?.('SETUP COMPLETE', SETUPS.find((s) => s.k === k).name, '#e0b84a'); ctx.sound?.(); } catch (e) { console.warn('heist setup', e); ctx.feed?.(obj(rec().s)?.[k] ? 'Your crew already has that one' : "The setup didn't make it into the plan. Try it again"); }
  });
  return why || '';
});

// ---------- the finale on this game ----------
let L = null;
const wp = { x: 0, z: 0, on: false };
function setWp(x, z) { if (wp.on && Math.hypot(wp.x - x, wp.z - z) < 25) return; if (wp.on) ctx.clearWaypoint?.(wp.x, wp.z); wp.x = x; wp.z = z; wp.on = true; ctx.waypoint?.(x, z); }
function clearWp() { if (wp.on) { ctx.clearWaypoint?.(wp.x, wp.z); wp.on = false; } }
const jamsOf = (sd) => [0.28 + ((sd % 997) / 997) * 0.14, 0.62 + ((Math.floor(sd / 997) % 991) / 991) * 0.14];
export const drillProg = (dr, now = net.now()) => { if (!obj(dr)) return 0; return dr.j ? num(dr.p) : Math.min(1, num(dr.p) + (now - num(dr.t)) / 1000 / (num(dr.d) || 90)); };
const isLoud = (f) => f.a === 'l' || !!f.al;
const bags = (f) => Object.entries(obj(f.b) || {}).filter(([, b]) => obj(b) && num(b.a) > 0);
const r1 = (v) => Math.round(v * 10) / 10;
const takenSet = (f) => new Set(Object.keys(obj(f.tk) || {}).map(Number));
const delivered = (f) => Object.values(obj(f.dl) || {}).reduce((s, v) => s + num(v), 0);
const escaped = (f) => Object.keys(obj(f.hs) || {}).length;
export const myBag = (f = fin()) => { const b = f && obj(obj(f.b)?.[net.uid]); return b && !b.d ? num(b.a) : 0; };
const ownAll = (f) => num(obj(obj(f?.b)?.[net.uid])?.a); // (even a dropped one of mine: picking up or grabbing adds to it)
export const heavy = () => inJob() && myBag() > 0;
// the crew in the job who are online and playing (sorted: the first is the closer)
// (a tabbed-out game isn't running the job, and someone who left the crew can't write to it: neither can close)
function onlineCrew(f) { const m = obj(C.mine()?.m) || {}; return Object.keys(obj(f.p) || {}).filter((u) => m[u] && (u === net.uid ? !!ctx.playing?.() && !document.hidden : Array.isArray(net.players[u]?.s) && net.players[u].s[23] !== 1)).sort(); }
function others() { return ctx.others?.() || []; }
// where everyone in the job is (me included): [{ uid, x, y, z, dead }]
function crewPos(f) { const me = ctx.me(), P0 = obj(f.p) || {}; return [{ uid: net.uid, x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead || !!ctx.busted?.() }, ...others().filter((o) => P0[o.uid])]; }
const deep = (y) => y < W.groundHeight(B.BANK.x, B.BANK.z) - 200;
const hallNear = (p, hy) => B.inHall(p.x, p.z) && Math.abs(p.y - hy) < 3.5;

function newLocal(f) {
  return { id: f.t, ev: { people: [], cars: [], marks: [], done: false }, hg: new Map(), vg: new Map(), hos: new Map(), swat: new Map(), susp: 0, camT: 0, hold: null, holdT: 0,
    starHeld: false, shot: ctx.shots?.() ?? 0, hostT: 0, deadT: 0, awayT: 0, line: '', told: {}, carTry: 0, lastSeen: {}, lastPos: {}, bagOn: false, bagMeshes: new Map(), seenOut: false, lostLocal: false, writing: {} };
}
function dropLocal() {
  if (!L) return;
  for (const w of [...L.hg.values(), ...L.vg.values(), ...L.hos.values(), ...L.swat.values()]) dropScripted(w);
  for (const v of L.ev.cars) { v.keep = false; v.mission = false; }
  for (const m of [...L.ev.marks]) dropMarker(L.ev, m);
  for (const m of L.bagMeshes.values()) m.parent?.remove(m);
  if (L.starHeld && ctx.holdLevel?.() === 4) ctx.holdStars?.(0);
  if (L.bagOn) ctx.carry?.(false);
  for (const u of Object.keys(L.remoteBag || {})) ctx.remoteBag?.(u, false);
  clearMission(L.ev); clearWp();
  if (interior.room && interior.room === B.vaultRoom()) { // the job ended under the bank: back up into the hall
    const hy = B.hallY(); B.leaveVault(); ctx.place?.(B.STAIRS.x, hy, B.STAIRS.z - 0.8, Math.PI); ctx.camBehind?.(Math.PI);
  } else B.leaveVault();
  hud(null);
  L = null;
}
// write once per key while it's in flight (several frames see the same change)
async function once(key, o) {
  if (!L || L.writing[key]) return false;
  L.writing[key] = 1;
  // (refused: another game wrote it first). true = it went through
  try { await up(o); return true; } catch (e) { if (!C.db.denied(e)) console.warn('heist', key, e); return false; } finally { if (L) setTimeout(() => { if (L) L.writing[key] = 0; }, 1500); }
}
// a transaction: { v: what it holds now } when ours went through, null when it didn't (or failed)
async function tx(path, fn) { const d = fbDb(); if (!d) return null; try { const r = await d.M.runTransaction(d.M.ref(d.db, path), fn); return r.committed ? { v: r.snapshot.val() } : null; } catch (e) { console.warn('heist tx', path, e); return null; } }

// the end (the closer's game, or an officer calling it off). Our own write shows in the listener before the server
// answers (and goes again if it's refused), so the cut is paid from what the server took, once it has.
let ending = false;
export const MIN_JOB = 185000; // (the rules want a finished job 3 minutes old)
async function end(ok, why) {
  const f = fin(), id = C.myId(); if (!f || !id || obj(f.x) || ending) return;
  ending = true;
  try { await endWrite(f, id, ok, why); } finally { ending = false; const g = fin(); if (g && obj(g.x)) settle(g); } // (also when ours lost to another game's end)
}
async function endWrite(f, id, ok, why) {
  if (!ok) { await up({ [P('f/x')]: { k: 'fail', t: TS(), why: String(why).slice(0, 80) }, [P('ff')]: TS() }); return; }
  const tot = Math.max(0, Math.min(MAX_TAKE, delivered(f) - HOSTAGE_FINE * escaped(f))), tr = Math.max(0, Math.min(100, num(f.tr))), trAmt = Math.floor(tot * tr / 100);
  const o = { [P('f/x')]: { k: 'ok', t: TS(), tot, tr }, [P('cd')]: TS(), [P('s')]: null };
  let bk = num(C.mine()?.bk);
  if (trAmt > 0) { try { const d = fbDb(); bk = num((await d.M.get(d.M.ref(d.db, `${W0}crews/${id}/bk`))).val()); } catch { /* keep what we have */ } } // (fresh: turf income may have landed since)
  if (trAmt > 0) Object.assign(o, { [`${W0}crews/${id}/bk`]: bk + trAmt, [`rl/${net.uid}/hz`]: { t: TS(), i: id } });
  await up(o);
}

// ---------- each frame (main.js) ----------
let lastT = 0, slowT = 0;
export function update(dt) {
  if (!ctx) return;
  try { const me = ctx.me(); B.frontTick(ctx.scene, me, dt, others()); } catch (e) { console.warn('bank door', e); } // (the bank's front doors: always, story too)
  if (STORY) return;
  const now = performance.now();
  if (now - slowT > 1000) { slowT = now; if (online()) { listen(); probe(); } staleCheck(); const g = fin(); if (g && obj(g.x) && !ending && C.ready() && S.loaded) settle(g); } // (a finished job we haven't settled: offline when it ended, crews not loaded yet, a refused mark)
  const f = fin();
  if (!online() || !inJob(f) || !ctx.playing?.()) { if (L) dropLocal(); propsFor(null); return; }
  if (!L || L.id !== f.t) { if (L) dropLocal(); L = newLocal(f); }
  try { run(f, dt); } catch (e) { console.warn('heist run', e); }
  lastT = now;
}
// the hall's props stand while we need them (a job, or scouting it: events/heist.js asks with need())
let scoutNeed = 0;
export function need() { scoutNeed = performance.now(); }
function propsFor(f) {
  const me = ctx.me(), near = Math.hypot(me.x - B.BANK.x, me.z - B.BANK.z) < B.NEAR || deep(me.y);
  if (near && (f || performance.now() - scoutNeed < 3000)) B.buildHall(ctx.scene); else if (B.hallBuilt()) B.dropHall();
}
// a job with nobody from it online any more: the first online crewmate's game calls it after 3 minutes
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
  const me = ctx.me(), t = (net.now() - num(f.t)) / 1000, loud = isLoud(f), hy = B.hallY();
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z, dBank = Math.hypot(mx - B.BANK.x, mz - B.BANK.z);
  const ons = onlineCrew(f), closer = ons[0] === net.uid, crew = crewPos(f); L.closer = closer;
  const inVault = !!B.vaultRoom() && interior.room === B.vaultRoom();
  const inHallNow = !me.veh && !inVault && hallNear(me, hy);
  const taken = takenSet(f), mine = myBag(f), K = ctx.key || (() => false);
  if (!me.dead && (inVault || inHallNow || mine > 0 || dBank < 300 || (obj(f.hd) && Math.hypot(mx - f.hd.x, mz - f.hd.z) < 300))) markIn(num(f.t));
  propsFor(f);
  if (!inVault && B.vaultRoom() && interior.room !== B.vaultRoom()) B.leaveVault(); // (respawned or pushed out of the room)
  B.hallState(t, { dt, power: !!f.pw || loud, door: !!f.dg, cones: !f.pw && !loud && !!obj(rec().s)?.scout });
  B.vaultState(t, dt, { power: !!f.pw || loud, open: !!f.vo, drill: obj(f.dr) && !f.vo ? { jam: !!f.dr.j } : null, taken, cones: !f.pw && !loud });
  // ---- announcements as the job moves on ----
  if (f.al && !L.told.al) { L.told.al = 1; if (f.a !== 'l') { ctx.announce?.('ALARM', 'The bank went loud. The police are on their way', '#e53935'); ctx.sound?.(); } }
  if (f.pw && !L.told.pw) { L.told.pw = 1; if (t > 3) ctx.feed?.('Power cut: the bank cameras are down'); }
  if (f.vo && !L.told.vo) { L.told.vo = 1; if (t > 3) { ctx.announce?.('VAULT OPEN', 'Bag the cash', '#e0b84a'); ctx.sound?.(); } }
  // ---- the police: 4 stars held round the bank once it's loud; quiet, 2 stars when you walk out with a bag ----
  if (loud && dBank < 220 && !L.starHeld && !me.dead) { L.starHeld = true; ctx.holdStars?.(4); ctx.crime?.('heist', B.BANK.x, hy, B.BANK.z); }
  if (L.starHeld && (dBank > 260 || me.dead || ctx.busted?.())) { L.starHeld = false; if (ctx.holdLevel?.() === 4) ctx.holdStars?.(0); }
  if (!loud && mine > 0 && !inHallNow && !inVault && !me.dead && !L.seenOut && dBank < 60) { L.seenOut = true; ctx.crime?.('tipoff', mx, me.y, mz); ctx.feed?.('Someone saw you leave the bank with a bag'); }
  // ---- a shot fired in the quiet: alarm ----
  const sh = ctx.shots?.() ?? 0;
  if (sh !== L.shot) { L.shot = sh; if (!loud && (inHallNow || inVault || dBank < 45)) alarm(f, 'Shots fired in the bank'); }
  // ---- people ----
  guards(f, t, dt, me, hy, inHallNow, inVault, loud);
  hostages(f, t, dt, me, hy, closer, crew);
  swat(f, t, me, hy, inVault, loud, dBank);
  // ---- the getaway car (whoever gets near first puts it on Main St) ----
  getaway(f, dBank);
  // ---- bags: on my back, on others', dropped ones ----
  bagsTick(f, me, closer, ons);
  // ---- what I'm doing (hold E) ----
  interact(f, dt, me, hy, inHallNow, inVault, taken, mine, K);
  // ---- the drill ----
  drillTick(f, inVault);
  // ---- delivering ----
  if (mine > 0 && obj(f.hd) && ctx.stars?.() === 0 && !me.dead && Math.hypot(mx - f.hd.x, mz - f.hd.z) < 7 && (!me.veh || Math.abs(me.veh.speed || 0) < 4)) {
    once('dl', { [P('f/dl/' + net.uid)]: num(obj(f.dl)?.[net.uid]) + mine, [P('f/b/' + net.uid)]: null }).then((ok) => { if (ok) ctx.announce?.('DELIVERED', `${fmt(mine)} at the drop-off`, '#7cf29a'); ctx.sound?.(); });
  }
  // ---- the closer: ends it ----
  if (closer || net.now() - num(f.t) > MAX_TIME + 60000) closerTick(f, dt, crew, taken); // (past time with no closer at work: anyone in it ends it)
  objective(f, me, hy, inHallNow, inVault, taken, mine, dBank);
  hud(f);
}
function alarm(f, why) { if (f.al || f.a === 'l' || !L || L.told.alarmSent) return; L.told.alarmSent = 1; ctx.feed?.(why); once('al', { [P('f/al')]: TS() }); }

// guards: walk their beats in the quiet (shared clock), fight once it's loud; down = gd/{id}
function guards(f, t, dt, me, hy, inHallNow, inVault, loud) {
  const gd = obj(f.gd) || {}, near = Math.hypot(me.x - B.BANK.x, me.z - B.BANK.z) < 120 && B.hallBuilt();
  const sets = [[L.hg, B.HALL_GUARDS, 'h', near && !deep(me.y), (b) => ({ x: b.x, z: b.z }), hy], [L.vg, B.VAULT_GUARDS, 'v', inVault, (b) => B.vworld(b.x, b.z), B.vaultRoom()?.y]];
  let worst = 0;
  for (const [map, beats, pre, want, at, fy] of sets) {
    beats.forEach((beat, i) => {
      const id = pre + i;
      let w = map.get(id);
      if (!want) { if (w) { dropScripted(w); map.delete(id); } return; }
      if (!w && !gd[id]) {
        const b = onBeat(beat, t, i * 7), p = at(b);
        w = person(L.ev, 'police', p.x, p.z, b.h); w.floorY = fy; w.y = fy; w.temper = 'gunman'; w.name = 'Bank guard'; w.heistId = id;
        pose(w, {}, 0); map.set(id, w);
        if (loud) { w.angry = true; provoke(w); }
      }
      if (!w) return;
      if (gd[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); return; }
      if (beaten(w) || w.dead) { once('gd' + id, { [P('f/gd/' + id)]: 1 }); if (!loud) alarmIfSeen(f, w, me, hy); return; }
      if (loud) { if (!w.angry) { w.angry = true; provoke(w); } return; }
      if (w.mode !== 'script') return; // (scared off, held up: they're on their own now)
      const b = onBeat(beat, t, i * 7), p = at(b);
      w.x = p.x; w.z = p.z; w.h = b.h; w.script.speed = b.walking ? 1.6 : 0;
      // can they see me?
      if (me.dead || me.veh) return;
      const ml = inVault ? B.vlocal(me.x, me.z) : me, gl = inVault ? B.vlocal(w.x, w.z) : w;
      if ((pre === 'h' && !inHallNow) || (pre === 'v' && !inVault)) return;
      const c = B.inCone(gl.x, gl.z, w.h, ml.x, ml.z, me.crouch ? 6.5 : 13, 0.8);
      if (c > 0 && (pre === 'h' ? B.seesHall(gl.x, gl.z, ml.x, ml.z, !!me.crouch) : B.seesVault(gl.x, gl.z, ml.x, ml.z, !!me.crouch))) {
        worst = Math.max(worst, c);
        if (L.susp > 0.45 && !w.said) { w.said = 1; say(w, ['...Hm?', 'Hello? Who\'s there?', 'Hey!'][i % 3], 2); }
      }
    });
  }
  // cameras (until the power's cut)
  if (!loud && !f.pw && !me.dead && !me.veh && (inHallNow || inVault)) {
    const cams = inVault ? B.VAULT_CAMS : B.HALL_CAMS, ml = inVault ? B.vlocal(me.x, me.z) : me;
    let seenCam = false;
    cams.forEach((c, i) => { const h = B.camHeading(c, t, inVault ? i + 5 : i); if (B.inCone(c[0], c[1], h, ml.x, ml.z, B.CAM_RANGE, B.CAM_HALF) > 0 && (inVault ? B.seesVault(c[0], c[1], ml.x, ml.z, false) : B.seesHall(c[0], c[1], ml.x, ml.z, false))) seenCam = true; });
    L.camT = seenCam ? L.camT + dt : Math.max(0, L.camT - dt * 0.5);
    if (L.camT > 1.2) alarm(f, 'A security camera picked you up');
  } else L.camT = 0;
  if (!loud) {
    L.susp = worst > 0 ? Math.min(1, L.susp + dt * worst * 0.9) : Math.max(0, L.susp - dt * 0.3);
    if (L.susp >= 1) alarm(f, 'A guard spotted you');
    if (L.susp < 0.2) for (const w of [...L.hg.values(), ...L.vg.values()]) w.said = 0;
  } else L.susp = 0;
}
// a guard went down where another guard could see it: alarm
function alarmIfSeen(f, down) {
  for (const w of [...L.hg.values(), ...L.vg.values()]) {
    if (w === down || !live(w) || w.dead || w.mode !== 'script') continue;
    const vault = L.vg.has(w.heistId) || w.heistId?.[0] === 'v';
    if ((vault ? 'v' : 'h') !== down.heistId?.[0]) continue;
    const a = vault ? B.vlocal(w.x, w.z) : w, b = vault ? B.vlocal(down.x, down.z) : down;
    if (B.inCone(a.x, a.z, w.h, b.x, b.z, 12, 0.8) > 0 && (vault ? B.seesVault(a.x, a.z, b.x, b.z, false) : B.seesHall(a.x, a.z, b.x, b.z, false))) { alarm(f, 'A guard saw his partner go down'); return; }
  }
}
const onBeat = (beat, t, off) => B.onBeat(beat, t, off);
// loud: the people in the hall kneel with their hands up; one runs out whenever nobody from the crew is up there
function hostages(f, t, dt, me, hy, closer, crew) {
  const want = f.a === 'l' && Math.hypot(me.x - B.BANK.x, me.z - B.BANK.z) < 120 && !deep(me.y) && B.hallBuilt(), hs = obj(f.hs) || {};
  B.HOSTAGES.forEach(([x, z, h, role], i) => {
    let w = L.hos.get(i);
    if (!want) { if (w) { dropScripted(w); L.hos.delete(i); } return; }
    if (!w && !hs[i]) { w = person(L.ev, role, x, z, h); w.floorY = hy; w.y = hy; w.hostage = true; pose(w, { handsUp: true }, 0); L.hos.set(i, w); }
    if (!w) return;
    if (hs[i] && w.mode === 'script' && !w.gone) { // running for the door
      const d = Math.hypot(w.x - B.DOOR.x, w.z - B.DOOR.z);
      if (d < 1.2) { w.gone = true; dropScripted(w); L.hos.delete(i); return; }
      const hh = Math.atan2(B.DOOR.x - w.x, B.DOOR.z - w.z); w.x += Math.sin(hh) * 4 * dt; w.z += Math.cos(hh) * 4 * dt; w.h = hh; w.script.speed = 5; pose(w, {}, 5);
    }
  });
  if (!closer || f.a !== 'l' || f.x) return;
  const anyUp = crew.some((p) => !p.dead && hallNear(p, hy)), anyNear = crew.some((p) => !p.dead && Math.hypot(p.x - B.BANK.x, p.z - B.BANK.z) < 60);
  const left = B.HOSTAGES.map((_, i) => i).filter((i) => !hs[i]);
  if (anyUp || !anyNear || !left.length || f.vo && takenSet(f).size >= B.TROLLEYS.length) { L.hostT = 0; return; }
  L.hostT += dt;
  // (a small crew can't keep someone upstairs and work the vault too: a pair gets 60 s between runners, 3 get 40, 4 get 20)
  const gap = HOSTAGE_GAP * Math.max(1, 5 - Object.keys(obj(f.p) || {}).length);
  if (L.hostT > gap) { L.hostT = 0; const i = left[0]; once('hs' + i, { [P('f/hs/' + i)]: TS() }); }
}
// tell everyone in the job about a hostage getting away (each game sees hs grow)
let hsSeen = -1;
// SWAT: loud, in waves through the front door (and down the stairs once the vault's open); each game runs its own
// copies of the same units (same ids, same times), a kill anywhere takes it out everywhere
function swat(f, t, me, hy, inVault, loud, dBank) {
  const k = obj(f.k) || {};
  if (L.hsJob !== f.t) { L.hsJob = f.t; hsSeen = escaped(f); }
  const e = escaped(f); if (hsSeen >= 0 && e > hsSeen) { ctx.feed?.(`A hostage got away: -${fmt(HOSTAGE_FINE)} from the take`); } hsSeen = e;
  for (const [id, w] of L.swat) {
    if (k[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); continue; }
    if (w.dead || beaten(w)) once('k' + id, { [P('f/k/' + id)]: 1 });
  }
  if (!loud) return;
  const al = f.a === 'l' ? 0 : (num(f.al) - num(f.t)) / 1000, since = t - al;
  const want = (id) => !L.swat.has(id) && !k[id];
  const alive = (pre) => [...L.swat.entries()].filter(([id, w]) => id[0] === pre && live(w) && !w.dead && !beaten(w)).length;
  if (!inVault && dBank < 100 && !deep(me.y) && B.hallBuilt()) {
    const waves = Math.floor((since - SWAT_AT) / SWAT_GAP) + 1;
    for (let n = 0; n < waves && n < 12; n++) for (const j of [0, 1]) {
      const id = `s${n}_${j}`;
      if (!want(id) || alive('s') >= 6) continue;
      const w = person(L.ev, 'swat', B.INSIDE.x + (j ? 1.2 : -1.2), B.INSIDE.z + 0.6, Math.PI);
      w.floorY = hy; w.y = hy; w.temper = 'gunman'; w.name = 'SWAT'; L.swat.set(id, w); provoke(w);
    }
  }
  if (inVault && f.vo) {
    const vsince = (net.now() - num(f.vo)) / 1000, R = B.vaultRoom();
    const waves = Math.floor((vsince - 40) / 40) + 1;
    for (let n = 0; n < waves && n < 8; n++) for (const j of [0, 1]) {
      const id = `d${n}_${j}`;
      if (!want(id) || alive('d') >= 4 || !R) continue;
      const p = B.vworld(j ? 0.8 : -0.8, B.LANDING.z + 0.3);
      const w = person(L.ev, 'swat', p.x, p.z, 0); w.floorY = R.y; w.y = R.y; w.temper = 'gunman'; w.name = 'SWAT'; L.swat.set(id, w); provoke(w);
    }
  }
  // leaving the area: drop the copies (a kill already written stays down)
  for (const [id, w] of L.swat) if ((id[0] === 's' && (inVault || dBank > 160)) || (id[0] === 'd' && !inVault)) { dropScripted(w); L.swat.delete(id); }
}
async function getaway(f, dBank) {
  if (dBank > 250 || L.carTry > performance.now()) return;
  const gv = obj(f.gv);
  if (gv) {
    if (!L.car && gv.id) { const v = ctx.vehicles?.().find((x) => x.id === gv.id); if (v) { L.car = v; v.keep = true; } }
    return;
  }
  L.carTry = performance.now() + 5000;
  const id = 'hz' + String(C.myId()).slice(1, 9) + (f.t % 100000);
  const won = await tx(P('f/gv'), (cur) => (cur ? undefined : { u: net.uid, id }));
  if (won?.v?.u !== net.uid || !L || ctx.vehicles?.().some((x) => x.id === id)) return;
  const q = W.nearestEdge(B.CAR.x, B.CAR.z, 30);
  const h = q ? q.h : Math.PI, x = q ? q.x - Math.cos(h) * (q.e.width / 4) * 0.8 : B.CAR.x, z = q ? q.z + Math.sin(h) * (q.e.width / 4) * 0.8 : B.CAR.z;
  const v = makeVehicle(id, V.GT, 0x111316, { x, z, h }); v.keep = true; v.mission = true; EK.ctx?.add(v); L.ev.cars.push(v); L.car = v;
}
// bags: my own on my back, the crew's on theirs, dropped ones on the floor (picked up by walking over them)
function bagsTick(f, me, closer, ons) {
  const all = obj(f.b) || {}, mine = myBag(f);
  // (set every frame: a character rebuilt by a look change, a respawn or a player streaming back in had lost the bag)
  L.bagOn = mine > 0 && !me.dead; ctx.carry?.(L.bagOn);
  L.remoteBag = L.remoteBag || {};
  for (const u of Object.keys(obj(f.p) || {})) {
    if (u === net.uid) continue;
    const on = !!obj(all[u]) && !all[u].d && num(all[u].a) > 0;
    L.remoteBag[u] = on; ctx.remoteBag?.(u, on);
  }
  // where everyone in the job was last seen (a bag on someone who drops out is left there for the crew)
  for (const p of crewPos(f)) if (p.uid !== net.uid && Number.isFinite(p.x) && Number.isFinite(p.z)) L.lastPos[p.uid] = { x: p.x, y: p.y, z: p.z };
  // dropped bags: a mesh where each lies, picked up by walking over it
  for (const [u, b] of Object.entries(all)) {
    if (!obj(b) || !b.d) { const m = L.bagMeshes.get(u); if (m) { m.parent?.remove(m); L.bagMeshes.delete(u); } continue; }
    let m = L.bagMeshes.get(u);
    if (!m) { m = bagMesh(); ctx.scene.add(m); L.bagMeshes.set(u, m); }
    const k = performance.now() / 1000;
    m.position.set(num(b.x), num(b.y) + 0.3 + Math.sin(k * 2.4) * 0.08, num(b.z)); m.rotation.y = k * 1.4;
    // walking over it, or rolling up slowly in a car (the getaway: no need to get out under fire)
    const v = me.veh, px = v ? v.x : me.x, pz = v ? v.z : me.z, py = v ? (v.y ?? me.y) : me.y;
    const reach = v ? 3.6 : 1.9, slow = !v || Math.abs(v.speed || 0) < 6;
    if (!me.dead && slow && Math.hypot(px - num(b.x), pz - num(b.z)) < reach && Math.abs(py - num(b.y)) < (deep(num(b.y)) ? 2.5 : 4)) pickUp(u, b);
  }
  // the closer: a dropped bag left too long, a bag on someone who's gone
  if (!closer) return;
  for (const [u, b] of Object.entries(all)) {
    if (!obj(b) || !(num(b.a) > 0)) continue;
    const online = ons.includes(u);
    if (online) L.lastSeen[u] = Date.now(); else if (!L.lastSeen[u]) L.lastSeen[u] = Date.now();
    if (b.d) { if (net.now() - num(b.t) > DROP_TTL) once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) }); continue; }
    if (online || Date.now() - L.lastSeen[u] < OFF_TTL) continue;
    // someone with a bag dropped out (closed the game, lost the connection): it lies where they were last seen and the
    // crew has the usual 2 minutes for it (it used to be lost at once)
    const lp = L.lastPos[u];
    if (lp) once('ls' + u, { [P('f/b/' + u)]: { a: num(b.a), d: 1, x: r1(lp.x), y: r1(lp.y), z: r1(lp.z), t: TS() } });
    else once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) });
  }
}
async function pickUp(u, b) {
  if (L.writing['pk' + u]) return;
  L.writing['pk' + u] = 1;
  let amt = 0, spot = null;
  const got = await tx(P('f/b/' + u), (cur) => { if (cur && cur.d && cur.a > 0) { amt = num(cur.a); spot = cur; return null; } return undefined; });
  if (got && L && amt > 0) { // (committed: the bag's ours now; the amount is the server's, not this frame's copy)
    let ok = false;
    for (let i = 0; i < 3 && !ok && L; i++) {
      const f = fin(), mineNow = obj(obj(f?.b)?.[net.uid]), add = u === net.uid || !mineNow ? 0 : num(mineNow.a);
      try { await up({ [P('f/b/' + net.uid)]: { a: Math.min(560000, add + amt) } }); ok = true; } catch (e) { console.warn('heist pick', e); await new Promise((r) => setTimeout(r, 600)); }
    }
    if (ok) { ctx.feed?.(`Picked up a bag: ${fmt(amt)}`); ctx.sound?.(); }
    else if (L) up({ [P('f/b/' + u)]: { a: amt, d: 1, x: num(spot.x), y: num(spot.y), z: num(spot.z), t: TS() } }).catch(() => {}); // (put it back down rather than lose it)
  }
  void b;
  setTimeout(() => { if (L) L.writing['pk' + u] = 0; }, 1500);
}
let bagParts = null; // (shared by every dropped bag: nothing to free when one goes)
function bagMesh() {
  bagParts = bagParts || { g: new THREE.BoxGeometry(0.7, 0.36, 0.36), sg: new THREE.BoxGeometry(0.72, 0.05, 0.38), m: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 }), sm: new THREE.MeshStandardMaterial({ color: 0x8e6b2a }) };
  const m = new THREE.Mesh(bagParts.g, bagParts.m);
  const strap = new THREE.Mesh(bagParts.sg, bagParts.sm); strap.position.y = 0.1; m.add(strap);
  return m;
}
// hold E at a spot (the power box, the staff door, the drill, a trolley); a quick E for the stairs and takedowns
const SPOTS_HOLD = { power: 4, door: 4, drill: 2, jam: 1.5, grab: GRAB_SECS };
function spotAt(f, me, hy, inHallNow, inVault, taken) {
  if (me.dead || me.veh) return null;
  const loud = isLoud(f);
  if (!f.pw && !loud && !deep(me.y) && Math.hypot(me.x - B.POWER_AT.x, me.z - B.POWER_AT.z) < 1.6) return { k: 'power', text: 'cut the power' };
  if (inHallNow && Math.hypot(me.x - B.STAIRS.x, me.z - B.STAIRS.z) < 1.7) return f.dg ? { k: 'down', text: 'go down to the vault', tap: true } : { k: 'door', text: 'crack the staff door' };
  if (inVault) {
    const ml = B.vlocal(me.x, me.z);
    if (Math.hypot(ml.x - B.UPSTAIRS.x, ml.z - B.UPSTAIRS.z) < 1.5) return { k: 'up', text: 'go back up', tap: true };
    if (!f.vo && Math.hypot(ml.x - B.DRILL.x, ml.z - B.DRILL.z) < 1.8) { if (!obj(f.dr)) return { k: 'drill', text: 'set up the drill' }; if (f.dr.j) return { k: 'jam', text: 'restart the drill' }; }
    if (f.vo) for (let i = 0; i < B.TROLLEYS.length; i++) { const [x, z] = B.TROLLEYS[i]; if (!taken.has(i) && Math.hypot(ml.x - x, ml.z - z) < 1.35) return { k: 'grab', i, text: 'bag the cash' }; }
  }
  // a guard from behind who hasn't seen you: a silent takedown
  if (!loud && (inHallNow || inVault)) for (const w of [...L.hg.values(), ...L.vg.values()]) {
    if (!live(w) || w.dead || w.mode !== 'script') continue;
    const d = Math.hypot(w.x - me.x, w.z - me.z); if (d > 1.6) continue;
    let a = Math.atan2(me.x - w.x, me.z - w.z) - w.h; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) > 1.9) return { k: 'takedown', w, text: 'take the guard down quietly', tap: true };
  }
  return null;
}
function interact(f, dt, me, hy, inHallNow, inVault, taken, mine, K) {
  const s = spotAt(f, me, hy, inHallNow, inVault, taken);
  L.spot = s;
  if (!s || s.tap) { L.hold = null; L.holdT = 0; return; }
  if (!K('KeyE')) { L.needUp = false; L.holdT = Math.max(0, L.holdT - dt * 2); return; }
  if (L.needUp) return; // (one action per press: let go of E for the next)
  if (!L.hold || L.hold.k !== s.k || L.hold.i !== s.i) { L.hold = s; L.holdT = 0; }
  L.holdT += dt;
  const need = SPOTS_HOLD[s.k];
  if (L.holdT < need) return;
  L.holdT = 0; L.hold = null; L.needUp = true;
  if (s.k === 'power') { once('pw', { [P('f/pw')]: TS() }); ctx.sfx?.('Unlock'); ctx.announce?.('POWER CUT', 'The cameras are down', '#e0b84a'); }
  else if (s.k === 'door') { once('dg', { [P('f/dg')]: TS() }); ctx.sfx?.('Unlock'); }
  else if (s.k === 'drill') { const d = DRILL_SECS[isLoud(f) ? 'l' : 'q']; tx(P('f/dr'), (cur) => (cur ? undefined : { t: Math.round(net.now()), p: 0, j: 0, n: 0, d })); ctx.sfx?.('Latch'); } // (never restarts a drill already running)
  else if (s.k === 'jam') clearJam(f);
  else if (s.k === 'grab') grab(f, s.i);
}
// E pressed (main.js): the stairs and takedowns; true = handled (no car door, no shop counter)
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
  return true; // (a hold spot: E belongs to it)
}
let stairBusy = false;
async function stairs(down) {
  if (stairBusy) return; stairBusy = true;
  try {
    ctx.fade?.(true);
    await new Promise((r) => setTimeout(r, 450));
    if (!L || !inJob()) return;
    if (down) { const R = B.enterVault(ctx.scene); const p = B.vworld(B.LANDING.x, B.LANDING.z); ctx.place?.(p.x, R.y, p.z, 0); ctx.camBehind?.(0); if (fin()?.vo) B.vaultOpenNow(); }
    else { B.leaveVault(); const hy = B.hallY(); ctx.place?.(B.STAIRS.x, hy, B.STAIRS.z - 0.9, Math.PI); ctx.camBehind?.(Math.PI); }
    await new Promise((r) => setTimeout(r, 250));
  } finally { ctx.fade?.(false); stairBusy = false; }
}
async function clearJam(f) {
  const n = num(f.dr?.n);
  await tx(P('f/dr'), (cur) => (cur && cur.j && num(cur.n) === n ? { t: Math.round(net.now()), p: num(cur.p), j: 0, n: n + 1, d: num(cur.d) || 90 } : undefined));
  ctx.sfx?.('Latch');
}
function drillTick(f, inVault) {
  const dr = obj(f.dr); if (!dr || f.vo) return;
  const p = drillProg(dr), jams = jamsOf(num(f.sd)), n = num(dr.n);
  if (!dr.j && n < 2 && p >= jams[n]) { // (jams at the same point whoever's down there: the first game to see it writes it)
    if (!L.writing.jam) { L.writing.jam = 1; tx(P('f/dr'), (cur) => (cur && !cur.j && num(cur.n) === n ? { ...cur, t: Math.round(net.now()), p: jams[n], j: 1 } : undefined)).finally(() => { setTimeout(() => { if (L) L.writing.jam = 0; }, 1500); }); }
  }
  if (dr.j && !L.told['jam' + n]) { L.told['jam' + n] = 1; ctx.feed?.('The drill jammed. Restart it'); }
  if (p >= 1 && !dr.j && n >= Math.min(2, jams.length) && L.closer) once('vo', { [P('f/vo')]: TS() }); // (the closer: a game that's running, never a tabbed-out one)
  void inVault;
}
async function grab(f, i) {
  if (obj(obj(f.b)?.[net.uid])?.d) { ctx.feed?.('Pick your dropped bag up first'); return; }
  const v = TROLLEY[isLoud(f) ? 'l' : 'q'];
  const got = await tx(P('f/tk/' + i), (cur) => (cur ? undefined : net.uid));
  if (got?.v !== net.uid || !L) { if (L) ctx.feed?.('Someone else bagged that one'); return; }
  try { await up({ [P('f/b/' + net.uid)]: { a: ownAll(fin()) + v } }); ctx.feed?.(`+${fmt(v)} in your bag`); ctx.sound?.(); } catch (e) { console.warn('heist grab', e); }
}
// main.js: when I die (my bag drops where I fell) or get busted (the police take it)
// p: where it lands (main.js: under you, out of the car or plane you died in; on the water if you died in the river)
export function onMyDeath(p) {
  const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
  const me = ctx.me(), at = p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) ? p : { x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z };
  L.bagOn = false; ctx.carry?.(false);
  const o = { [P('f/b/' + net.uid)]: { a, d: 1, x: r1(at.x), y: r1(at.y), z: r1(at.z), t: TS() } };
  up(o).catch(() => setTimeout(() => { if (L) up(o).catch(() => {}); }, 1500)); // (one more try: a refused drop left the cash on a dead player)
  ctx.feed?.('You dropped your bag. Your crew has 2 minutes to pick it up');
}
export function onBusted() {
  const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
  up({ [P('f/b/' + net.uid)]: null, [P('f/ls')]: num(f.ls) + a }).catch(() => {});
  ctx.feed?.(`The police took your bag: ${fmt(a)} gone`);
}
// one end write at a time; a refused one is tried again 10 s later (never every frame)
function closeWith(ok, why) {
  if (L.writing.end || performance.now() < (L.endRetry || 0)) return;
  L.writing.end = 1;
  end(ok, why).catch((e) => { console.warn('heist end', e); if (L) L.endRetry = performance.now() + 10000; }).finally(() => { if (L) L.writing.end = 0; });
}
// (cash already at the drop-off is kept whatever happens after: the job ends ok with what got there)
const failOr = (f, why) => (f.vo && delivered(f) > 0 && net.now() - num(f.t) > MIN_JOB ? closeWith(true) : closeWith(false, why));
function closerTick(f, dt, crew, taken) {
  if (net.now() - num(f.t) > MAX_TIME) { failOr(f, 'Out of time: the job went cold'); return; }
  const alive = crew.filter((p) => !p.dead);
  L.deadT = alive.length ? 0 : L.deadT + dt;
  if (L.deadT > 2.5) { failOr(f, 'Your whole crew went down'); return; }
  if (!f.vo) return;
  const inPlay = bags(f).length, got = delivered(f);
  const away = crew.every((p) => Math.hypot(p.x - B.BANK.x, p.z - B.BANK.z) > 300);
  L.awayT = away ? L.awayT + dt : 0;
  if (!inPlay && got > 0 && (taken.size >= B.TROLLEYS.length || L.awayT > 20)) { if (net.now() - num(f.t) > MIN_JOB) closeWith(true); return; }
  if (!inPlay && got === 0 && taken.size >= B.TROLLEYS.length) closeWith(false, 'All the cash was lost');
}

// ---------- what to do now: the mission line, the blip, the GPS ----------
let goal = null; // { x, z, name } for blips()
function objective(f, me, hy, inHallNow, inVault, taken, mine, dBank) {
  const loud = isLoud(f), st = ctx.stars?.() || 0, all = obj(f.b) || {};
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
  const dropped = Object.entries(all).filter(([, b]) => obj(b) && b.d).sort((p, q) => Math.hypot(num(p[1].x) - mx, num(p[1].z) - mz) - Math.hypot(num(q[1].x) - mx, num(q[1].z) - mz))[0];
  let text = '', g = null;
  if (me.dead) text = '';
  else if (mine > 0) {
    if (inVault) { text = `You have *${fmt(mine)}*. Get out: back up the *stairs*.`; g = { ...B.vworld(B.UPSTAIRS.x, B.UPSTAIRS.z), name: 'Stairs up' }; }
    else if (inHallNow) { text = `Get out of the bank with the *cash*.`; g = { ...B.DOOR, name: 'Front door' }; }
    else if (st > 0) { text = `Lose the *police*, then take the bag to the drop-off.`; g = null; }
    else { text = `Take the *${fmt(mine)}* to the drop-off: *${f.hd?.n || 'the drop-off'}*.`; g = f.hd ? { x: f.hd.x, z: f.hd.z, name: 'Drop-off' } : null; }
  } else if (dropped) {
    const db = dropped[1], left = Math.max(0, Math.ceil((DROP_TTL - (net.now() - num(db.t))) / 1000)), who = dropped[0] === net.uid ? 'your' : `${obj(f.p)?.[dropped[0]] || 'a crewmate'}'s`;
    if (deep(num(db.y)) && !inVault) { text = `Go back *down to the vault* for ${who} *dropped bag* (${fmt(db.a)}, ${left}s).`; g = inHallNow ? { ...B.STAIRS, name: 'Stairs down' } : { ...B.DOOR, name: 'Davenport Bank' }; }
    else { text = `Pick up ${who} *dropped bag* (${fmt(db.a)}) before it's gone: ${left}s.`; g = { x: num(db.x), z: num(db.z), name: 'Dropped bag' }; }
  }
  else if (!f.pw && !loud && !f.dg) { text = 'Cut the *power box* on the back of the bank (Main St side). Stay out of sight.'; g = { ...B.POWER_AT, name: 'Power box' }; }
  else if (!f.dg) { text = loud ? 'Storm the *Davenport Bank* and crack the *staff door* at the back of the hall.' : 'Get into the bank and crack the *staff door* at the back of the hall. Keep out of the guards\' sight.'; g = inHallNow ? { ...B.STAIRS, name: 'Staff door' } : { ...B.DOOR, name: 'Davenport Bank' }; }
  else if (!f.vo) {
    const dr = obj(f.dr);
    if (!inVault) { text = dr ? 'The drill is running. Go *down to the vault* and keep it going.' : 'Go *down to the vault* and set up the drill.'; g = inHallNow ? { ...B.STAIRS, name: 'Stairs down' } : { ...B.DOOR, name: 'Davenport Bank' }; }
    else if (!dr) { text = 'Set up the *drill* on the vault door.'; g = { ...B.vworld(B.DRILL.x, B.DRILL.z), name: 'Vault door' }; }
    else if (dr.j) { text = '*The drill jammed!* Restart it.'; g = { ...B.vworld(B.DRILL.x, B.DRILL.z), name: 'Drill' }; }
    else text = `Drilling the vault: *${Math.floor(drillProg(dr) * 100)}%*. ${loud ? 'Hold them off.' : 'Stay quiet.'}`;
  } else if (taken.size < B.TROLLEYS.length) {
    if (inVault) { text = 'Bag the *cash* from the trolleys.'; g = null; }
    else { text = 'The vault is open. Go *down* and bag the cash.'; g = inHallNow ? { ...B.STAIRS, name: 'Stairs down' } : { ...B.DOOR, name: 'Davenport Bank' }; }
  } else {
    const carriers = Object.entries(all).filter(([u, b]) => obj(b) && !b.d && u !== net.uid).map(([u]) => obj(f.p)?.[u]).filter(Boolean);
    text = carriers.length ? `Cover *${carriers.join(', ')}* to the drop-off.` : delivered(f) > 0 ? 'The cash is in. *Lie low* while it\'s counted.' : 'Waiting for the crew...';
    g = null;
  }
  if (text !== L.line) { L.line = text; if (text) mission(L.ev, text, 0); else clearMission(L.ev); }
  goal = g;
  if (g && !inVault && !inHallNow) setWp(g.x, g.z); else if (!g || inVault) clearWp();
  void dBank; void hy;
}
// map blips: the goal, the getaway car, the crew's bags, guards and cameras once the bank was scouted
export function blips() {
  const f = fin(); if (!L || !inJob(f)) return [];
  const out = [];
  if (goal) out.push({ x: goal.x, z: goal.z, type: 'event', tint: '#ffd23f', name: goal.name });
  if (L.car && !L.car.exploded && L.car.hp > 0 && ctx.me().veh !== L.car) out.push({ x: L.car.x, z: L.car.z, type: 'mveh', name: 'Getaway car' });
  for (const [u, b] of Object.entries(obj(f.b) || {})) if (obj(b) && b.d) out.push({ x: num(b.x), z: num(b.z), type: 'mdrop', name: 'Dropped bag' });
  if (obj(rec().s)?.scout && !isLoud(f)) for (const w of L.hg.values()) if (live(w) && !w.dead && w.mode === 'script') out.push({ x: w.x, z: w.z, type: 'rival', name: 'Guard' });
  return out;
}
// the help box (main.js propertyHint)
export function hint() {
  if (!L || !L.spot || !inJob()) return '';
  const s = L.spot;
  if (s.tap) return `Press <kbd>E</kbd> to ${s.text}`;
  const need = SPOTS_HOLD[s.k];
  return L.hold && L.hold.k === s.k && L.holdT > 0 ? `${s.text[0].toUpperCase() + s.text.slice(1)}... ${Math.min(100, Math.round((L.holdT / need) * 100))}%` : `Hold <kbd>E</kbd> to ${s.text}`;
}

// ---------- the heist box (top right) ----------
let box = null;
function dom() {
  if (box) return box;
  box = document.getElementById('heistBox'); if (box) return box;
  box = document.createElement('div'); box.id = 'heistBox'; box.hidden = true;
  (document.getElementById('hud') || document.body).append(box);
  return box;
}
let lastHtml = '';
function hud(f) {
  const el = dom();
  if (!f || !L) { el.hidden = true; lastHtml = ''; return; }
  const taken = takenSet(f), loud = isLoud(f), dr = obj(f.dr), mine = myBag(f);
  const inBags = bags(f).reduce((s, [, b]) => s + num(b.a), 0), got = delivered(f), fine = escaped(f) * HOSTAGE_FINE;
  const rows = [];
  rows.push(`<div class="hbHead"><b>BANK HEIST</b><span class="${loud ? 'hbLoud' : 'hbQuiet'}">${loud ? 'LOUD' : 'QUIET'}</span></div>`);
  rows.push(`<div class="hbRow"><span>Take</span><b>${fmt(Math.max(0, got + inBags - fine))}</b></div>`);
  if (mine > 0) rows.push(`<div class="hbRow"><span>Your bag</span><b>${fmt(mine)}</b></div>`);
  if (f.vo) rows.push(`<div class="hbRow"><span>Trolleys</span><b>${taken.size} / ${B.TROLLEYS.length}</b></div>`);
  if (dr && !f.vo) { const p = drillProg(dr); rows.push(`<div class="hbBar ${dr.j ? 'jam' : ''}"><i style="width:${Math.round(p * 100)}%"></i><span>${dr.j ? 'DRILL JAMMED' : 'DRILL ' + Math.floor(p * 100) + '%'}</span></div>`); }
  if (!loud && L.susp > 0.02) rows.push(`<div class="hbBar det"><i style="width:${Math.round(L.susp * 100)}%"></i><span>DETECTION</span></div>`);
  if (!loud && L.camT > 0.05) rows.push(`<div class="hbBar det"><i style="width:${Math.round(Math.min(1, L.camT / 1.2) * 100)}%"></i><span>CAMERA</span></div>`);
  if (f.a === 'l') rows.push(`<div class="hbRow"><span>Hostages</span><b>${B.HOSTAGES.length - escaped(f)} / ${B.HOSTAGES.length}</b></div>`);
  const left = MAX_TIME - (net.now() - num(f.t));
  if (left < 10 * 60000) rows.push(`<div class="hbRow low"><span>Time</span><b>${Math.max(0, Math.floor(left / 60000))}:${String(Math.max(0, Math.floor(left / 1000) % 60)).padStart(2, '0')}</b></div>`);
  const crew = Object.entries(obj(f.p) || {}).map(([u, n]) => { const b = obj(obj(f.b)?.[u]); const on = u === net.uid || Array.isArray(net.players[u]?.s); return `<span class="${on ? '' : 'off'}">${String(n).replace(/[&<>]/g, '')}${b && num(b.a) > 0 ? (b.d ? ' ⚠' : ' 💰') : ''}</span>`; });
  rows.push(`<div class="hbCrew">${crew.join('')}</div>`);
  const html = rows.join('');
  if (html !== lastHtml) { el.innerHTML = html; lastHtml = html; }
  el.hidden = false;
}
// for the app: a line on how the job's going
export function status() {
  const f = fin(); if (!running(f)) return '';
  const taken = takenSet(f);
  if (!f.dg) return isLoud(f) ? 'Storming the bank' : f.pw ? 'Power cut: getting inside' : 'Heading to the bank';
  if (!f.vo) return obj(f.dr) ? `Drilling the vault (${Math.floor(drillProg(f.dr) * 100)}%)` : 'At the vault';
  return `Vault open: ${taken.size} of ${B.TROLLEYS.length} trolleys bagged, ${fmt(delivered(f))} delivered`;
}
export const gpsBank = () => ctx?.waypoint?.(B.DOOR.x, B.DOOR.z);
