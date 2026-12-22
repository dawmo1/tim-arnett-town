// What every crew heist shares (review QA-03): the bank job (src/heist.js) and the casino job (src/cheist.js) are each
// one makeHeist(cfg) plus their own spots, gadgets and texts. A fix made here reaches both.
// In here: listening to rooms/WORLD/<db>/{cid}, the plan (approach, cuts, ready-up, launch, call-off, setups), the job on
// this game (L: what this game keeps about it), the police, guards, cameras, hostages, SWAT, bags (carry, drop, pick up,
// deliver), the closer (the online crew in the job with the lowest uid ends it), the end write and its retry, the cut
// (paid once, from what the server took), hold-E spots, the stairs, the heist box, blips and the GPS.
// The state in the database is written down at the top of each heist's own file.
//
// cfg, by group:
// - db: 'heist' | 'cheist' (the path); stamps: { probe, share } (rl/{uid} keys); store: { seen, in } (localStorage);
//   id: the prefix of a settled job's id; log: the word in console warnings; bind: { L(v), avail(v) } (the heist file
//   keeps its own copies of both)
// - COOLDOWN, RETRY, MAX_TIME, MAX_TREASURY, MAX_TAKE, HOSTAGE_FINE, SETUPS, HOLD (secs per hold-E spot); BAG_CAP: the
//   most a bag may hold when picking one up (0: no limit)
// - the place: at (its middle, { x, z }), hall { y(), inside(x, z), built(), sees, guards, cams, id }, under { room(), local,
//   world, sees, guards, cams, camOff, id, enter(scene), leave(), openNow(), landing } (the rooms below), door, exit
//   (where hostages run), hostages, stairsUp / bounceUp (where you stand once back up: { x, z, h })
// - text: the words that differ; color / tint: announcements / the goal's blip
// - hooks: see the calls below (cfg.xxx?.() ones are optional)
import * as stats from './stats.js'; // lifetime stats (the menu Profile)
import * as THREE from 'three';
import { net, fbDb } from './net.js';
import { STORY } from './story/mode.js';
import { addBank } from './economy.js';
import * as C from './crews.js';
import * as interior from './interiors.js';
import { K as EK, person, pose, mission, clearMission, dropMarker, live, beaten, say } from './events/kit.js';
import { knock, provoke, dropScripted } from './npc.js';
import * as W from './world.js';

export const READY_TTL = 10 * 60000, MIN_CREW = 2, MAX_CREW = 4, TREASURY = 20;
export const MIN_JOB = 185000; // (the rules want a finished job 3 minutes old)
export const DROP_TTL = 120000;
const OFF_TTL = 60000, HOSTAGE_GAP = 20, SWAT_AT = 45, SWAT_GAP = 30;
const READY_NEAR = 1000; // (ready-up only counts within half a mile of the place)

export const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
export const obj = (v) => (v && typeof v === 'object' ? v : null);
export const hm = (ms) => { const h = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); return h ? `${h} h ${m} min` : `${m} min`; };
const r1 = (v) => Math.round(v * 10) / 10;
export const isLoud = (f) => f.a === 'l' || !!f.al;
export const delivered = (f) => Object.values(obj(f.dl) || {}).reduce((s, v) => s + num(v), 0);
const escaped = (f) => Object.keys(obj(f.hs) || {}).length;
const bags = (f) => Object.entries(obj(f.b) || {}).filter(([, b]) => obj(b) && num(b.a) > 0);

// the heist box (top right): one box, whichever job is on
let box = null;
function dom() {
  if (box) return box;
  box = document.getElementById('heistBox'); if (box) return box;
  box = document.createElement('div'); box.id = 'heistBox'; box.hidden = true;
  (document.getElementById('hud') || document.body).append(box);
  return box;
}

const GRACE = 8000; // the first seconds of a job never raise the alarm: whoever launched it standing by the door isn't caught at once
// a guard is down when he's really hurt, knocked over, held up or dead; a guard who only panicked with the crowd (the
// alarm makes everyone near flee) isn't, and one the crowd code took away without killing him is put back
const guardDown = (w) => !!w.dead || !!w.ch?.rag || w.hp < 25 || !!w.held;
function guardState(w, map, id, loud) {
  if (!w.dead && !live(w)) { map.delete(id); return 'gone'; }
  if (guardDown(w)) return 'down';
  if (w.mode === 'flee' || w.mode === 'cower' || w.mode === 'surrender') { if (loud) { w.angry = true; provoke(w); } else w.mode = 'script'; }
  return '';
}
export function makeHeist(cfg) {
  const { SETUPS, MAX_TIME, MAX_TREASURY, MAX_TAKE, HOSTAGE_FINE, HOLD, hall, under, text: T, at } = cfg;
  const W0 = C.db.W, TS = () => C.db.TS(), up = (o) => C.db.up(o), warn = (what, ...a) => console.warn(cfg.log + (what ? ' ' + what : ''), ...a);
  let ctx = null, listener = null, L = null;
  const S = { rec: null, loaded: false };
  let avail = null; // null: not known yet, true: the rules answer, false: refused (the tab says heists are unavailable)
  const setAvail = (v) => { avail = v; cfg.bind.avail(v); }, setL = (v) => { L = v; cfg.bind.L(v); };
  const setListener = (f) => { listener = f; };
  const changed = () => { try { listener?.(); } catch { /* page gone */ } C.poke?.(); };
  function init(c) { ctx = c; C.hooks.disband.push((id, o) => { if (avail === true && S.rec && onCid === id) o[`${W0}${cfg.db}/${id}`] = null; }); }
  const online = () => !STORY && !!fbDb() && !!net.uid;
  const ready = () => online() && C.ready() && S.loaded;
  const P = (f = '') => `${W0}${cfg.db}/${C.myId()}${f ? '/' + f : ''}`;
  const rec = () => S.rec || {};
  const fin = () => obj(rec().f);
  const running = (f = fin()) => !!f && !obj(f.x);
  const inJob = (f = fin()) => running(f) && !!obj(f.p)?.[net.uid];
  const busy = () => inJob() && !!L;
  const setupDone = (k) => !!obj(rec().s)?.[k];
  const allSetups = () => SETUPS.every((s) => setupDone(s.k));
  const approach = () => (rec().a === 'l' ? 'l' : 'q');
  const cooldownLeft = () => Math.max(0, num(rec().cd) + cfg.COOLDOWN - net.now());
  const retryLeft = () => Math.max(0, num(rec().ff) + cfg.RETRY - net.now());

  // ---------- listening ----------
  let off = null, onCid = '';
  function listen() {
    const d = fbDb(), id = C.myId();
    if (!d || !net.uid || !id) { if (off) { off(); off = null; } onCid = ''; if (S.rec) { S.rec = null; changed(); } S.loaded = !!d && C.ready(); return; }
    if (onCid === id && off) return;
    off?.(); onCid = id; S.loaded = false;
    off = d.M.onValue(d.M.ref(d.db, `${W0}${cfg.db}/${id}`), (s) => { const was = S.rec; S.rec = obj(s.val()); S.loaded = true; news(was, S.rec); changed(); }, () => { S.loaded = true; changed(); });
  }
  let probeAt = 0;
  async function probe() {
    if (avail === true || Date.now() - probeAt < (avail === false ? 600000 : 15000)) return;
    probeAt = Date.now();
    const d = fbDb(); if (!d) return;
    try { await d.M.set(d.M.ref(d.db, `rl/${net.uid}/${cfg.stamps.probe}`), { t: TS(), i: cfg.stamps.probe }); setAvail(true); } catch (e) { if (C.db.denied(e)) setAvail(false); }
    changed();
  }
  // what changed, for everyone in the crew (the job's own crew hear more from their own games)
  const stored = (key) => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const seen = () => stored(cfg.store.seen);
  const markSeen = (k) => { try { localStorage.setItem(cfg.store.seen, JSON.stringify([...seen().filter((x) => x !== k)].slice(-20).concat(k))); } catch { /* full */ } };
  // took part: this game was at the place, in the rooms under it, near the drop-off or carried a bag during job t (a cut
  // is only paid to someone who did; a crewmate who readied up and went AFK gets nothing)
  const wasIn = (t) => { try { return stored(cfg.store.in).includes(t); } catch { return false; } };
  const markIn = (t) => { if (wasIn(t)) return; try { localStorage.setItem(cfg.store.in, JSON.stringify(JSON.parse(localStorage.getItem(cfg.store.in) || '[]').slice(-10).concat(t))); } catch { /* full */ } };
  function news(was, now) {
    if (!ctx || !C.ready()) return;
    const a = obj(was?.f), b = obj(now?.f);
    for (const s of SETUPS) if (!obj(was?.s)?.[s.k] && obj(now?.s)?.[s.k] && was) ctx.feed?.(`${T.setupDone}: ${s.name} (${String(now.s[s.k].n || 'a crewmate').slice(0, 16)})`);
    if (b && !obj(b.x) && (!a || a.t !== b.t) && was) {
      const mine = !!obj(b.p)?.[net.uid];
      ctx.announce?.(T.title, mine ? `You're in. ${b.a === 'l' ? T.goLoud : T.goQuiet}` : `Your crew is hitting ${T.place}`, cfg.color);
      ctx.sound?.();
    }
    if (b && obj(b.x) && !ending) settle(b); // (not our own end write before the server took it: a refused one would pay out)
  }
  // a finished job: our cut (once per job, even if we were offline when it ended), the news once
  // The cut is paid only once the server took our "paid" mark (pd/{uid}): the same account on a second device, or
  // after clearing the browser, finds it marked and gets nothing again.
  let settling = false, settleAt = 0;
  async function settle(f) {
    const x = f.x, id = cfg.id + f.t;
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
      if (cut > 0) { addBank(cut, T.cut); stats.add('hs'); stats.add('ht', cut); import('./ladder.js').then((m) => m.mark('heist')).catch(() => {}); import('./boards.js').then((m) => m.bump('heists')).catch(() => {}); ctx.save?.(); } // (the goals ladder)
      if (sat) ctx.announce?.('HEIST COMPLETE', 'Your crew pulled it off, but you sat it out: no cut', '#e0b84a');
      else ctx.announce?.('HEIST COMPLETE', mine ? `${fmt(cut)} to your bank · ${fmt(tr)} to the crew treasury` : `Your crew took ${fmt(tot)} from ${T.place}`, '#7cf29a');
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
    try { return await fn(); } catch (e) { warn('', e); return C.db.denied(e) ? "That didn't go through. Try again in a few seconds" : "Couldn't reach the server. Try again"; } finally { actBusy = false; changed(); }
  }
  const myName = () => String(ctx?.name?.() || 'Player').slice(0, 16) || 'Player';
  const setApproach = (a) => act(async () => {
    if (C.myRank() < 1) return 'The leader and officers plan the job';
    if (running()) return 'Not while the job is on';
    await up({ [P('a')]: a === 'l' ? 'l' : 'q' }); return '';
  });
  const treasury = () => { const v = rec().tr; return typeof v === 'number' ? Math.max(0, Math.min(MAX_TREASURY, v)) : TREASURY; };
  const setTreasury = (n) => act(async () => {
    if (C.myRank() !== 2) return 'Only the leader sets the cuts';
    await up({ [P('tr')]: Math.max(0, Math.min(MAX_TREASURY, Math.round(n))) }); return '';
  });
  // ready crewmates who are online and playing (by when they readied), the first MAX_CREW
  function readyList() {
    const r = obj(rec().r) || {}, c = C.mine(); if (!c) return [];
    const near = (u) => { const me = ctx?.me?.(), s = u === net.uid ? (me && [me.veh ? me.veh.x : me.x, 0, me.veh ? me.veh.z : me.z]) : net.players[u]?.s; return Array.isArray(s) && Math.hypot(s[0] - at.x, s[2] - at.z) < READY_NEAR; };
    return Object.entries(r).filter(([u, t]) => c.m?.[u] && typeof t === 'number' && net.now() - t < READY_TTL && (u === net.uid ? !!ctx?.playing?.() : Array.isArray(net.players[u]?.s)) && near(u))
      .sort((a, b) => a[1] - b[1]).slice(0, MAX_CREW).map(([u]) => ({ uid: u, n: String(c.m[u].n || 'Player').slice(0, 16) }));
  }
  const isReady = () => readyList().some((p) => p.uid === net.uid);
  const setReady = (on) => act(async () => {
    if (!C.mine()) return 'Join a crew first';
    if (running()) return 'The job is already on';
    await up({ [P('r/' + net.uid)]: on ? TS() : null }); return '';
  });
  // the cuts as they'd be launched now: { uid: % } for the crew in it (the leader's numbers, scaled to fill what the
  // treasury leaves; anyone without one gets an even share)
  function cutsFor(list = readyList(), tr = treasury()) {
    const c = obj(rec().c) || {}, left = 100 - tr, out = {};
    const has = (u) => typeof c[u] === 'number' && c[u] > 0;
    const even = list.length ? left / list.length : 0;
    const sum = list.reduce((s, p) => s + (has(p.uid) ? c[p.uid] : even), 0);
    for (const p of list) out[p.uid] = sum > 0 ? Math.floor(((has(p.uid) ? c[p.uid] : even) / sum) * left) : 0;
    return out;
  }
  const setCut = (uid, n) => act(async () => {
    if (C.myRank() !== 2) return 'Only the leader sets the cuts';
    await up({ [P('c/' + uid)]: Math.max(0, Math.min(100, Math.round(n))) }); return '';
  });
  function launchBlock() {
    if (!C.mine()) return 'Join a crew first';
    if (C.myRank() < 1) return 'The leader or an officer launches it';
    if (running()) return 'The job is on';
    if (ctx?.otherJob?.()) return `Your crew is on the ${T.other} job`;
    if (!allSetups()) return 'Finish the setups first';
    if (cooldownLeft() > 0) return `The ${T.noun}'s on alert: ${hm(cooldownLeft())}`;
    if (retryLeft() > 0) return `Lie low for ${hm(retryLeft())} after the last try`;
    const list = readyList();
    if (!list.some((p) => p.uid === net.uid)) return obj(rec().r)?.[net.uid] ? `Get within half a mile of the ${T.noun}` : 'Ready up first';
    if (list.length < MIN_CREW) return `Needs ${MIN_CREW} to ${MAX_CREW} crewmates ready, playing and within half a mile of the ${T.noun}`;
    if (ctx?.busyJob?.()) return 'Finish the job you are on first';
    return '';
  }
  const launch = () => act(async () => {
    const bad = launchBlock(); if (bad) return bad;
    const list = readyList(), tr = treasury(), cuts = cutsFor(list, tr), sd = Math.floor(Math.random() * 1e9), p = {};
    for (const q of list) p[q.uid] = q.n;
    const hd = await cfg.dropOff(sd); // { x, z, n }
    if (running()) return 'The job is on';
    await up({ [P('f')]: { t: TS(), by: net.uid, a: approach(), sd, p, c: cuts, tr, hd }, [P('r')]: null });
    return '';
  });
  const abortBlock = () => (!running() ? 'No job on' : C.myRank() < 1 ? 'The leader or an officer can call it off' : '');
  const abort = () => act(async () => {
    const bad = abortBlock(); if (bad) return bad;
    await end(false, `Called off by ${myName()}`); return '';
  });
  // a setup: run by whoever starts it (src/events/<db>.js through biz.js startHeistJob)
  function setupBlock(k) {
    if (!C.mine()) return 'Join a crew first';
    if (setupDone(k)) return 'Done';
    if (running()) return 'Not while the job is on';
    if (ctx?.busyJob?.()) return 'Finish the job you are on first';
    if (ctx?.dead?.()) return 'Not now';
    return '';
  }
  const startSetup = (k) => act(async () => {
    const bad = setupBlock(k); if (bad) return bad;
    const id = C.myId();
    const why = ctx.startJob?.(cfg.jobPrefix + k, async (ok) => {
      if (!ok) return;
      try { await up({ [`${W0}${cfg.db}/${id}/s/${k}`]: { t: TS(), n: myName() } }); ctx.announce?.('SETUP COMPLETE', SETUPS.find((s) => s.k === k).name, cfg.color); ctx.sound?.(); } catch (e) { warn('setup', e); ctx.feed?.(obj(rec().s)?.[k] ? 'Your crew already has that one' : "The setup didn't make it into the plan. Try it again"); }
    });
    return why || '';
  });

  // ---------- the job on this game ----------
  const wp = { x: 0, z: 0, on: false };
  function setWp(x, z) { if (wp.on && Math.hypot(wp.x - x, wp.z - z) < 25) return; if (wp.on) ctx.clearWaypoint?.(wp.x, wp.z); wp.x = x; wp.z = z; wp.on = true; ctx.waypoint?.(x, z); }
  function clearWp() { if (wp.on) { ctx.clearWaypoint?.(wp.x, wp.z); wp.on = false; } }
  const myBag = (f = fin()) => { const b = f && obj(obj(f.b)?.[net.uid]); return b && !b.d ? num(b.a) : 0; };
  const ownAll = (f) => num(obj(obj(f?.b)?.[net.uid])?.a); // (even a dropped one of mine: picking up or grabbing adds to it)
  const heavy = () => inJob() && myBag() > 0;
  // the crew in the job who are online and playing (sorted: the first is the closer)
  // (a tabbed-out game isn't running the job, and someone who left the crew can't write to it: neither can close)
  function onlineCrew(f) { const m = obj(C.mine()?.m) || {}; return Object.keys(obj(f.p) || {}).filter((u) => m[u] && (u === net.uid ? !!ctx.playing?.() && !document.hidden : Array.isArray(net.players[u]?.s) && net.players[u].s[23] !== 1)).sort(); }
  const others = () => ctx.others?.() || [];
  // where everyone in the job is (me included): [{ uid, x, y, z, dead }]
  function crewPos(f) { const me = ctx.me(), P0 = obj(f.p) || {}; return [{ uid: net.uid, x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead || !!ctx.busted?.() }, ...others().filter((o) => P0[o.uid])]; }
  const deep = (y) => y < W.groundHeight(at.x, at.z) - 200;
  const inHallAt = (p, hy) => hall.inside(p.x, p.z) && Math.abs(p.y - hy) < 3.5;
  const inUnder = () => !!under.room() && interior.room === under.room();

  // hg / vg: the guards upstairs / in the rooms below (id -> person)
  const newLocal = (f) => ({ id: f.t, ev: { people: [], cars: [], marks: [], done: false }, hg: new Map(), vg: new Map(), hos: new Map(), swat: new Map(), susp: 0, camT: 0, hold: null, holdT: 0,
    starHeld: false, shot: ctx.shots?.() ?? 0, hostT: 0, hsSeen: escaped(f), deadT: 0, awayT: 0, line: '', told: {}, carTry: 0, lastSeen: {}, lastPos: {}, bagOn: false, remoteBag: {}, bagMeshes: new Map(), seenOut: false, writing: {}, ...cfg.local });
  function dropLocal() {
    if (!L) return;
    for (const w of [...L.hg.values(), ...L.vg.values(), ...L.hos.values(), ...L.swat.values()]) dropScripted(w);
    cfg.drop?.();
    for (const v of L.ev.cars) { v.keep = false; v.mission = false; }
    for (const m of [...L.ev.marks]) dropMarker(L.ev, m);
    for (const m of L.bagMeshes.values()) m.parent?.remove(m);
    if (L.starHeld && ctx.holdLevel?.() === 4) ctx.holdStars?.(0);
    if (L.bagOn) ctx.carry?.(false);
    for (const u of Object.keys(L.remoteBag)) ctx.remoteBag?.(u, false);
    clearMission(L.ev); clearWp();
    if (inUnder()) goUp(cfg.bounceUp); else under.leave(); // (the job ended down there: back up into the hall)
    hud(null);
    setL(null);
  }
  function goUp(q) { const hy = hall.y(); under.leave(); ctx.place?.(q.x, hy, q.z, q.h); ctx.camBehind?.(q.h); }
  // write once per key while it's in flight (several frames see the same change); true = it went through
  async function once(key, o) {
    if (!L || L.writing[key]) return false;
    L.writing[key] = 1;
    // (refused: another game wrote it first)
    try { await up(o); return true; } catch (e) { if (!C.db.denied(e)) warn('', key, e); return false; } finally { if (L) setTimeout(() => { if (L) L.writing[key] = 0; }, 1500); }
  }
  // a transaction: { v: what it holds now } when ours went through, null when it didn't (or failed)
  async function tx(path, fn) { const d = fbDb(); if (!d) return null; try { const r = await d.M.runTransaction(d.M.ref(d.db, path), fn); return r.committed ? { v: r.snapshot.val() } : null; } catch (e) { warn('tx', path, e); return null; } }

  // the end (the closer's game, or an officer calling it off). Our own write shows in the listener before the server
  // answers (and goes again if it's refused), so the cut is paid from what the server took, once it has.
  let ending = false;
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
    if (trAmt > 0) Object.assign(o, { [`${W0}crews/${id}/bk`]: bk + trAmt, [`rl/${net.uid}/${cfg.stamps.share}`]: { t: TS(), i: id } });
    await up(o);
    if (trAmt > 0) C.logBk(T.share, trAmt, id); // (the treasury statement: once, by the game whose end the server took)
  }

  // ---------- each frame (main.js) ----------
  let slowT = 0;
  function update(dt) {
    if (!ctx) return;
    try { cfg.always(dt, others); } catch (e) { warn('door', e); } // (what stands whether there's a job or not: story too)
    if (STORY) return;
    const now = performance.now();
    if (now - slowT > 1000) { slowT = now; if (online()) { listen(); probe(); } staleCheck(); const g = fin(); if (g && obj(g.x) && !ending && C.ready() && S.loaded) settle(g); } // (a finished job we haven't settled: offline when it ended, crews not loaded yet, a refused mark)
    const f = fin();
    if (!online() || !inJob(f) || !ctx.playing?.()) { if (L) dropLocal(); cfg.idle(dt); return; }
    if (!L || L.id !== f.t) { if (L) dropLocal(); setL(newLocal(f)); }
    try { run(f, dt); } catch (e) { warn('run', e); }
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

  // s, handed to every hook: me, mx / mz (me or my vehicle), d (from the place's middle), hy (hall floor), t (secs into the
  // job), loud, down (in the rooms below), up (on foot in the hall), taken (loot keys), mine (my bag, $), crew, ons, closer
  function run(f, dt) {
    const me = ctx.me(), hy = hall.y(), mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z, ons = onlineCrew(f), down = inUnder();
    const s = { me, mx, mz, hy, ons, down, t: (net.now() - num(f.t)) / 1000, loud: isLoud(f), d: Math.hypot(mx - at.x, mz - at.z), closer: ons[0] === net.uid, crew: crewPos(f),
      up: !me.veh && !down && inHallAt(me, hy), taken: cfg.takenSet(f), mine: myBag(f) };
    L.closer = s.closer;
    if (!me.dead && (down || s.up || s.mine > 0 || s.d < 300 || (obj(f.hd) && Math.hypot(mx - f.hd.x, mz - f.hd.z) < 300))) markIn(num(f.t));
    if (!down && under.room()) under.leave(); // (respawned or pushed out of the room)
    cfg.scene(f, dt, s); // the doors, cameras, lights and loot as they are now
    // ---- announcements as the job moves on ----
    if (f.al && !L.told.al) { L.told.al = 1; if (f.a !== 'l') { ctx.announce?.('ALARM', `The ${T.noun} went loud. The police are on their way`, '#e53935'); ctx.sound?.(); } }
    cfg.told(f, s);
    if (f.vo && !L.told.vo) { L.told.vo = 1; if (s.t > 3) { ctx.announce?.('VAULT OPEN', T.vaultOpen, '#e0b84a'); ctx.sound?.(); } }
    // ---- the police: 4 stars held round the place once it's loud; quiet, a tip-off when you walk out with a bag ----
    if (s.loud && s.d < 220 && !L.starHeld && !me.dead) { L.starHeld = true; ctx.holdStars?.(4); ctx.crime?.('heist', at.x, hy, at.z); }
    if (L.starHeld && (s.d > 260 || me.dead || ctx.busted?.())) { L.starHeld = false; if (ctx.holdLevel?.() === 4) ctx.holdStars?.(0); }
    if (!s.loud && s.mine > 0 && !s.up && !down && !me.dead && !L.seenOut && s.d < cfg.seenNear) { L.seenOut = true; ctx.crime?.('tipoff', mx, me.y, mz); ctx.feed?.(`Someone saw you leave the ${T.noun} with a bag`); }
    // ---- a shot fired in the quiet: alarm ----
    const sh = ctx.shots?.() ?? 0;
    if (sh !== L.shot) { L.shot = sh; if (!s.loud && (s.up || down || s.d < cfg.shotNear)) alarm(f, `Shots fired in the ${T.noun}`); }
    cfg.steps?.(f, s); // timed things that open doors (charges, swipes)
    guards(f, dt, s);
    hostages(f, dt, s);
    swat(f, s);
    getaway(f, s.d); // (whoever gets near first puts it there)
    bagsTick(f, s);
    interact(f, dt, s); // what I'm doing (hold E)
    cfg.tick(f, dt, s); // the drill / the hack
    // ---- delivering ----
    const hd = obj(f.hd);
    if (s.mine > 0 && hd && ctx.stars?.() === 0 && !me.dead && Math.hypot(mx - hd.x, mz - hd.z) < (me.veh ? cfg.dropReach.veh : cfg.dropReach.foot) && (!me.veh || Math.abs(me.veh.speed || 0) < cfg.dropReach.speed)) {
      once('dl', { [P('f/dl/' + net.uid)]: num(obj(f.dl)?.[net.uid]) + s.mine, [P('f/b/' + net.uid)]: null }).then((ok) => { if (ok) ctx.announce?.('DELIVERED', `${fmt(s.mine)} at the drop-off`, '#7cf29a'); if (ok) ctx.sound?.(); });
    }
    // ---- the closer: ends it ----
    if (s.closer || net.now() - num(f.t) > MAX_TIME + 60000) closerTick(f, dt, s); // (past time with no closer at work: anyone in it ends it)
    objective(f, s);
    hud(f);
  }
  function alarm(f, why) { if (f.al || f.a === 'l' || !L || L.told.alarmSent || net.now() - num(f.t) < GRACE) return; L.told.alarmSent = 1; ctx.feed?.(why); once('al', { [P('f/al')]: TS() }); }

  // guards: walk their beats in the quiet (shared clock), fight once it's loud; down = gd/{id}
  function guards(f, dt, s) {
    const { me, loud, t, down } = s, gd = obj(f.gd) || {}, near = Math.hypot(me.x - at.x, me.z - at.z) < 120 && hall.built() && !deep(me.y);
    let worst = 0;
    for (const [map, Q, want, there, fy] of [[L.hg, hall, near, s.up, s.hy], [L.vg, under, down, down, under.room()?.y]]) {
      const below = Q === under;
      Q.guards.forEach((beat, i) => {
        const id = Q.id + i;
        let w = map.get(id);
        if (!want) { if (w) { dropScripted(w); map.delete(id); } return; }
        const b = cfg.onBeat(beat, t, i * 7), p = below ? under.world(b.x, b.z) : b;
        if (!w && !gd[id]) {
          w = person(L.ev, 'police', p.x, p.z, b.h); w.floorY = fy; w.y = fy; w.temper = 'gunman'; w.name = T.guard; w.heistId = id;
          pose(w, {}, 0); map.set(id, w);
          if (loud) { w.angry = true; provoke(w); }
        }
        if (!w) return;
        if (gd[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); return; }
        const st = guardState(w, map, id, loud); // 'down' | 'gone' (put back next frame) | ''
        if (st === 'gone') return;
        if (st === 'down') { once('gd' + id, { [P('f/gd/' + id)]: 1 }); if (!loud) alarmIfSeen(f, w); return; }
        if (loud) { if (!w.angry) { w.angry = true; provoke(w); } return; }
        if (w.mode !== 'script') return; // (scared off, held up: they're on their own now)
        w.x = p.x; w.z = p.z; w.h = b.h; w.script.speed = b.walking ? 1.6 : 0;
        // can they see me (and do they mind)?
        if (me.dead || me.veh || !there || (!below && !cfg.minds(f, s))) return;
        const ml = below ? under.local(me.x, me.z) : me, gl = below ? under.local(w.x, w.z) : w;
        const c = cfg.inCone(gl.x, gl.z, w.h, ml.x, ml.z, me.crouch ? 6.5 : 13, 0.8);
        if (c > 0 && Q.sees(gl.x, gl.z, ml.x, ml.z, !!me.crouch)) {
          worst = Math.max(worst, c);
          if (L.susp > 0.45 && !w.said) { w.said = 1; say(w, Q.lines[i % 3], 2); }
        }
      });
    }
    cfg.watch?.(f, s, gd, (c) => { worst = Math.max(worst, c); }); // (anyone else who might notice)
    // cameras (until they're cut)
    if (!loud && !cfg.camsOff(f) && !me.dead && !me.veh && (down || (s.up && cfg.minds(f, s)))) {
      const Q = down ? under : hall, ml = down ? under.local(me.x, me.z) : me;
      let seenCam = false;
      Q.cams.forEach((c, i) => { const h = cfg.camHeading(c, t, down ? i + under.camOff : i); if (cfg.inCone(c[0], c[1], h, ml.x, ml.z, cfg.CAM_RANGE, cfg.CAM_HALF) > 0 && Q.sees(c[0], c[1], ml.x, ml.z, false)) seenCam = true; });
      L.camT = seenCam ? L.camT + dt : Math.max(0, L.camT - dt * 0.5);
      if (L.camT > 1.2) alarm(f, 'A security camera picked you up');
    } else L.camT = 0;
    cfg.traps?.(f, dt, s);
    if (!loud) {
      L.susp = worst > 0 ? Math.min(1, L.susp + dt * worst * 0.9) : Math.max(0, L.susp - dt * 0.3);
      if (L.susp >= 1) alarm(f, T.spotted);
      if (L.susp < 0.2) for (const w of [...L.hg.values(), ...L.vg.values()]) w.said = 0;
    } else L.susp = 0;
  }
  // a guard went down where another guard could see it: alarm
  function alarmIfSeen(f, down) {
    for (const w of [...L.hg.values(), ...L.vg.values()]) {
      if (w === down || !live(w) || w.dead || w.mode !== 'script') continue;
      const below = w.heistId?.[0] === under.id;
      if ((below ? under.id : hall.id) !== down.heistId?.[0]) continue;
      const a = below ? under.local(w.x, w.z) : w, b = below ? under.local(down.x, down.z) : down;
      if (cfg.inCone(a.x, a.z, w.h, b.x, b.z, 12, 0.8) > 0 && (below ? under : hall).sees(a.x, a.z, b.x, b.z, false)) { alarm(f, 'A guard saw his partner go down'); return; }
    }
  }
  // loud: the people in the hall kneel with their hands up; one runs out whenever nobody from the crew is up there
  function hostages(f, dt, { me, hy, closer, crew }) {
    const want = f.a === 'l' && Math.hypot(me.x - at.x, me.z - at.z) < 120 && !deep(me.y) && hall.built(), hs = obj(f.hs) || {}, X = cfg.exit;
    cfg.hostages.forEach(([x, z, h, role], i) => {
      let w = L.hos.get(i);
      if (!want) { if (w) { dropScripted(w); L.hos.delete(i); } return; }
      if (!w && !hs[i]) { w = person(L.ev, role, x, z, h); w.floorY = hy; w.y = hy; w.hostage = true; pose(w, { handsUp: true }, 0); L.hos.set(i, w); }
      if (!w) return;
      if (hs[i] && w.mode === 'script' && !w.gone) { // running for the door
        const d = Math.hypot(w.x - X.x, w.z - X.z);
        if (d < 1.2) { w.gone = true; dropScripted(w); L.hos.delete(i); return; }
        const hh = Math.atan2(X.x - w.x, X.z - w.z); w.x += Math.sin(hh) * 4 * dt; w.z += Math.cos(hh) * 4 * dt; w.h = hh; w.script.speed = 5; pose(w, {}, 5);
      }
    });
    // (tell everyone in the job about one getting away: each game sees hs grow)
    const e = escaped(f); if (e > L.hsSeen) ctx.feed?.(`A ${T.hostage} got away: -${fmt(HOSTAGE_FINE)} from the take`); L.hsSeen = e;
    if (!closer || f.a !== 'l' || f.x) return;
    const anyUp = crew.some((p) => !p.dead && inHallAt(p, hy)), anyNear = crew.some((p) => !p.dead && Math.hypot(p.x - at.x, p.z - at.z) < 60);
    const left = cfg.hostages.map((_, i) => i).filter((i) => !hs[i]);
    if (anyUp || !anyNear || !left.length || f.vo && cfg.vaultEmpty(cfg.takenSet(f))) { L.hostT = 0; return; }
    L.hostT += dt;
    // (a small crew can't keep someone upstairs and work the vault too: a pair gets 60 s between runners, 3 get 40, 4 get 20)
    const gap = HOSTAGE_GAP * Math.max(1, 5 - Object.keys(obj(f.p) || {}).length);
    if (L.hostT > gap) { L.hostT = 0; const i = left[0]; once('hs' + i, { [P('f/hs/' + i)]: TS() }); }
  }
  // SWAT: loud, in waves through the front door (and down the stairs once the vault's open); each game runs its own
  // copies of the same units (same ids, same times), a kill anywhere takes it out everywhere
  function swat(f, { me, hy, down, loud, d, t }) {
    const k = obj(f.k) || {};
    for (const [id, w] of L.swat) {
      if (k[id]) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); continue; }
      if (w.dead || beaten(w)) once('k' + id, { [P('f/k/' + id)]: 1 });
    }
    if (!loud) return;
    const since = t - (f.a === 'l' ? 0 : (num(f.al) - num(f.t)) / 1000), vsince = (net.now() - num(f.vo)) / 1000;
    const alive = (pre) => [...L.swat.entries()].filter(([id, w]) => id[0] === pre && live(w) && !w.dead && !beaten(w)).length;
    // waves so far, the most waves, the most of them up at once, where unit j comes in ({ x, z, h })
    const send = (pre, waves, most, cap, spot, fy) => {
      for (let n = 0; n < waves && n < most; n++) for (const j of [0, 1]) {
        const id = `${pre}${n}_${j}`;
        if (L.swat.has(id) || k[id] || alive(pre) >= cap) continue;
        const p = spot(j), w = person(L.ev, 'swat', p.x, p.z, p.h);
        w.floorY = fy; w.y = fy; w.temper = 'gunman'; w.name = 'SWAT'; L.swat.set(id, w); provoke(w);
      }
    };
    if (!down && d < cfg.swat.near && !deep(me.y) && hall.built()) send('s', Math.floor((since - SWAT_AT) / SWAT_GAP) + 1, 12, 6, cfg.swat.hall, hy);
    if (down && f.vo && under.room()) send('d', Math.floor((vsince - 40) / 40) + 1, 8, 4, (j) => { const [x, z] = cfg.swat.under(j); return { ...under.world(x, z), h: 0 }; }, under.room().y);
    // leaving the area: drop the copies (a kill already written stays down)
    for (const [id, w] of L.swat) if ((id[0] === 's' && (down || d > cfg.swat.far)) || (id[0] === 'd' && !down)) { dropScripted(w); L.swat.delete(id); }
  }
  // cfg.ride: { near, id (its prefix), name, make(id) -> the vehicle }
  async function getaway(f, d) {
    if (d > cfg.ride.near || L.carTry > performance.now()) return;
    const gv = obj(f.gv);
    if (gv) {
      if (!L.car && gv.id) { const v = ctx.vehicles?.().find((x) => x.id === gv.id); if (v) { L.car = v; v.keep = true; } }
      return;
    }
    L.carTry = performance.now() + 5000;
    const id = cfg.ride.id + String(C.myId()).slice(1, 9) + (f.t % 100000);
    const won = await tx(P('f/gv'), (cur) => (cur ? undefined : { u: net.uid, id }));
    if (won?.v?.u !== net.uid || !L || ctx.vehicles?.().some((x) => x.id === id)) return;
    const v = cfg.ride.make(id); v.keep = true; v.mission = true; EK.ctx?.add(v); L.ev.cars.push(v); L.car = v;
  }

  // ---------- bags: my own on my back, the crew's on theirs, dropped ones on the floor (picked up by walking over them) ----------
  function bagsTick(f, { me, closer, ons, mine }) {
    const all = obj(f.b) || {};
    // (set every frame: a character rebuilt by a look change, a respawn or a player streaming back in had lost the bag)
    L.bagOn = mine > 0 && !me.dead; ctx.carry?.(L.bagOn);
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
      if (!me.dead && slow && Math.hypot(px - num(b.x), pz - num(b.z)) < reach && Math.abs(py - num(b.y)) < (deep(num(b.y)) ? 2.5 : 4)) pickUp(u);
    }
    // the closer: a dropped bag left too long, a bag on someone who's gone
    if (!closer) return;
    for (const [u, b] of Object.entries(all)) {
      if (!obj(b) || !(num(b.a) > 0)) continue;
      const on = ons.includes(u);
      if (on || !L.lastSeen[u]) L.lastSeen[u] = Date.now();
      if (b.d) { if (net.now() - num(b.t) > DROP_TTL) once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) }); continue; }
      if (on || Date.now() - L.lastSeen[u] < OFF_TTL) continue;
      // someone with a bag dropped out (closed the game, lost the connection): it lies where they were last seen and the
      // crew has the usual 2 minutes for it (it used to be lost at once)
      const lp = L.lastPos[u];
      if (lp) once('ls' + u, { [P('f/b/' + u)]: { a: num(b.a), d: 1, x: r1(lp.x), y: r1(lp.y), z: r1(lp.z), t: TS() } });
      else once('ls' + u, { [P('f/b/' + u)]: null, [P('f/ls')]: num(f.ls) + num(b.a) });
    }
  }
  async function pickUp(u) {
    if (L.writing['pk' + u]) return;
    if (cfg.BAG_CAP && u !== net.uid) {
      const f = fin(), b = obj(obj(f?.b)?.[u]);
      if (b && ownAll(f) + num(b.a) > cfg.BAG_CAP) { if (!L.told.fullPk || performance.now() - L.told.fullPk > 4000) { L.told.fullPk = performance.now(); ctx.feed?.(`That won't fit in your bag (${fmt(cfg.BAG_CAP)}): get yours out first`); } return; }
    }
    L.writing['pk' + u] = 1;
    let amt = 0, spot = null;
    const got = await tx(P('f/b/' + u), (cur) => { if (cur && cur.d && cur.a > 0) { amt = num(cur.a); spot = cur; return null; } return undefined; });
    if (got && L && amt > 0) { // (committed: the bag's ours now; the amount is the server's, not this frame's copy)
      let ok = false;
      for (let i = 0; i < 3 && !ok && L; i++) {
        const f = fin(), mineNow = obj(obj(f?.b)?.[net.uid]), add = u === net.uid || !mineNow ? 0 : num(mineNow.a);
        try { await up({ [P('f/b/' + net.uid)]: { a: Math.min(MAX_TAKE, add + amt) } }); ok = true; } catch (e) { warn('pick', e); await new Promise((r) => setTimeout(r, 600)); }
      }
      if (ok) { ctx.feed?.(`Picked up a bag: ${fmt(amt)}`); ctx.sound?.(); }
      else if (L) up({ [P('f/b/' + u)]: { a: amt, d: 1, x: num(spot.x), y: num(spot.y), z: num(spot.z), t: TS() } }).catch(() => {}); // (put it back down rather than lose it)
    }
    setTimeout(() => { if (L) L.writing['pk' + u] = 0; }, 1500);
  }
  let bagParts = null; // (shared by every dropped bag: nothing to free when one goes)
  function bagMesh() {
    bagParts = bagParts || { g: new THREE.BoxGeometry(0.7, 0.36, 0.36), sg: new THREE.BoxGeometry(0.72, 0.05, 0.38), m: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 }), sm: new THREE.MeshStandardMaterial({ color: cfg.strap }) };
    const m = new THREE.Mesh(bagParts.g, bagParts.m);
    const strap = new THREE.Mesh(bagParts.sg, bagParts.sm); strap.position.y = 0.1; m.add(strap);
    return m;
  }
  // main.js: when I die (my bag drops where I fell) or get busted (the police take it)
  // p: where it lands (main.js: under you, out of the car or plane you died in; on the water if you died in the river)
  function onMyDeath(p) {
    const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
    const me = ctx.me(), q = p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) ? p : { x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z };
    L.bagOn = false; ctx.carry?.(false);
    const o = { [P('f/b/' + net.uid)]: { a, d: 1, x: r1(q.x), y: r1(q.y), z: r1(q.z), t: TS() } };
    up(o).catch(() => setTimeout(() => { if (L) up(o).catch(() => {}); }, 1500)); // (one more try: a refused drop left the cash on a dead player)
    ctx.feed?.('You dropped your bag. Your crew has 2 minutes to pick it up');
  }
  function onBusted() {
    const f = fin(), a = myBag(f); if (!L || !inJob(f) || !(a > 0)) return;
    up({ [P('f/b/' + net.uid)]: null, [P('f/ls')]: num(f.ls) + a }).catch(() => {});
    ctx.feed?.(`The police took your bag: ${fmt(a)} gone`);
  }

  // ---------- hold E at a spot (cfg.spotAt -> { k, text, i? / key?, tap?, info? }); a quick E for the tap ones ----------
  // a guard from behind who hasn't seen you: a silent takedown
  function behind(people, me, textFor) {
    for (const w of people) {
      if (!live(w) || w.dead || w.mode !== 'script') continue;
      if (Math.hypot(w.x - me.x, w.z - me.z) > 1.6) continue;
      let a = Math.atan2(me.x - w.x, me.z - w.z) - w.h; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > 1.9) return { k: 'takedown', w, text: textFor?.(w) || 'take the guard down quietly', tap: true };
    }
    return null;
  }
  function interact(f, dt, s) {
    const p = s.me.dead || s.me.veh ? null : cfg.spotAt(f, s);
    L.spot = p;
    if (!p || p.tap || p.info) { L.hold = null; L.holdT = 0; return; }
    if (!ctx.key?.('KeyE')) { L.needUp = false; L.holdT = Math.max(0, L.holdT - dt * 2); return; }
    if (L.needUp) return; // (one action per press: let go of E for the next)
    if (!L.hold || L.hold.k !== p.k || L.hold.i !== p.i || L.hold.key !== p.key) { L.hold = p; L.holdT = 0; }
    L.holdT += dt;
    if (L.holdT < HOLD[p.k]) return;
    L.holdT = 0; L.hold = null; L.needUp = true;
    cfg.held(f, p);
  }
  // what the hands are at on a hold spot (main.js handJob, people/gest.js)
  const HANDS = { power: 'pry', door: 'pry', drill: 'drill', jam: 'drill', grab: 'scoop', c: 'scoop', n: 'scoop', g: 'scoop', s: 'scoop', breach: 'plant', thermal: 'plant', card: 'type' };
  const doing = () => (L?.hold && L.holdT > 0 && inJob() && !ctx.me().dead ? HANDS[L.hold.k] || 'type' : L?.hack ? 'type' : '');
  // E pressed (main.js): the stairs and takedowns; true = handled (no car door, no shop counter)
  function use() {
    if (!L || !inJob()) return false;
    const f = fin(), s = L.spot; if (!s) return false;
    if (s.k === 'down') stairs(true);
    else if (s.k === 'up') stairs(false);
    else if (s.k === 'takedown') {
      const w = s.w; knock(w, { x: Math.sin(ctx.me().h) * 1.5, y: 0.5, z: Math.cos(ctx.me().h) * 1.5 }, true); ctx.swing?.();
      once('gd' + w.heistId, { [P('f/gd/' + w.heistId)]: 1 }); alarmIfSeen(f, w);
    } else cfg.tapped?.(f, s);
    return true; // (a hold spot too: E belongs to it)
  }
  let stairBusy = false;
  async function stairs(down) {
    if (stairBusy) return; stairBusy = true;
    try {
      ctx.fade?.(true);
      await new Promise((r) => setTimeout(r, 450));
      if (!L || !inJob()) return;
      if (down) { const R = under.enter(ctx.scene), p = under.world(under.landing.x, under.landing.z); ctx.place?.(p.x, R.y, p.z, 0); ctx.camBehind?.(0); if (fin()?.vo) under.openNow(); }
      else goUp(cfg.stairsUp);
      await new Promise((r) => setTimeout(r, 250));
    } finally { ctx.fade?.(false); stairBusy = false; }
  }
  // the help box (main.js propertyHint)
  function hint() {
    if (!L || !L.spot || !inJob()) return '';
    const s = L.spot;
    if (s.info) return s.text;
    if (s.tap) return `Press <kbd>E</kbd> to ${s.text}`;
    return L.hold && L.hold.k === s.k && L.holdT > 0 ? `${s.text[0].toUpperCase() + s.text.slice(1)}... ${Math.min(100, Math.round((L.holdT / HOLD[s.k]) * 100))}%` : `Hold <kbd>E</kbd> to ${s.text}`;
  }

  // ---------- ending it ----------
  // one end write at a time; a refused one is tried again 10 s later (never every frame)
  function closeWith(ok, why) {
    if (L.writing.end || performance.now() < (L.endRetry || 0)) return;
    L.writing.end = 1;
    end(ok, why).catch((e) => { warn('end', e); if (L) L.endRetry = performance.now() + 10000; }).finally(() => { if (L) L.writing.end = 0; });
  }
  // (cash already at the drop-off is kept whatever happens after: the job ends ok with what got there)
  const failOr = (f, why) => (cfg.canPay(f) && delivered(f) > 0 && net.now() - num(f.t) > MIN_JOB ? closeWith(true) : closeWith(false, why));
  function closerTick(f, dt, { crew, taken }) {
    if (net.now() - num(f.t) > MAX_TIME) { failOr(f, 'Out of time: the job went cold'); return; }
    L.deadT = crew.some((p) => !p.dead) ? 0 : L.deadT + dt;
    if (L.deadT > 2.5) { failOr(f, 'Your whole crew went down'); return; }
    if (!cfg.canPay(f)) return;
    const inPlay = bags(f).length, got = delivered(f), all = cfg.allTaken(taken);
    L.awayT = crew.every((p) => Math.hypot(p.x - at.x, p.z - at.z) > 300) ? L.awayT + dt : 0;
    if (!inPlay && got > 0 && (all || L.awayT > cfg.LIE_LOW)) { if (net.now() - num(f.t) > MIN_JOB) closeWith(true); return; }
    if (!inPlay && got === 0 && all) closeWith(false, T.allLost);
  }

  // ---------- what to do now: the mission line, the blip, the GPS ----------
  let goal = null; // { x, z, name } for blips()
  function objective(f, s) {
    const all = obj(f.b) || {}, { me, mx, mz } = s;
    let text = '', g = null;
    if (!me.dead) {
      // the nearest dropped bag: { b, left (secs), who }
      const d0 = Object.entries(all).filter(([, b]) => obj(b) && b.d).sort((p, q) => Math.hypot(num(p[1].x) - mx, num(p[1].z) - mz) - Math.hypot(num(q[1].x) - mx, num(q[1].z) - mz))[0];
      const drop = d0 && { b: d0[1], deep: deep(num(d0[1].y)), left: Math.max(0, Math.ceil((DROP_TTL - (net.now() - num(d0[1].t))) / 1000)), who: d0[0] === net.uid ? 'your' : `${obj(f.p)?.[d0[0]] || 'a crewmate'}'s` };
      [text, g] = cfg.objective(f, s, ctx.stars?.() || 0, drop);
    }
    if (text !== L.line) { L.line = text; if (text) mission(L.ev, text, 0); else clearMission(L.ev); }
    goal = g;
    if (g && !s.down && !s.up) setWp(g.x, g.z); else if (!(g && s.up && cfg.hallKeepsWp)) clearWp();
  }
  // shared lines for cfg.objective
  const dropLine = ({ b, left, who }) => [`Pick up ${who} *dropped bag* (${fmt(b.a)}) before it's gone: ${left}s.`, { x: num(b.x), z: num(b.z), name: 'Dropped bag' }];
  function coverLine(f) { // everything's taken and none of it is on me
    const carriers = Object.entries(obj(f.b) || {}).filter(([u, b]) => obj(b) && !b.d && u !== net.uid).map(([u]) => obj(f.p)?.[u]).filter(Boolean);
    return [carriers.length ? `Cover *${carriers.join(', ')}* to the drop-off.` : delivered(f) > 0 ? `The ${T.loot} is in. *Lie low* while it's counted.` : 'Waiting for the crew...', null];
  }
  // map blips: the goal, the getaway ride, the crew's bags, the guards upstairs once the place was scouted
  function blips() {
    const f = fin(); if (!L || !inJob(f)) return [];
    const out = [];
    if (goal) out.push({ x: goal.x, z: goal.z, type: 'event', tint: cfg.tint, name: goal.name });
    if (L.car && !L.car.exploded && L.car.hp > 0 && ctx.me().veh !== L.car) out.push({ x: L.car.x, z: L.car.z, type: 'mveh', name: cfg.ride.name });
    for (const b of Object.values(obj(f.b) || {})) if (obj(b) && b.d) out.push({ x: num(b.x), z: num(b.z), type: 'mdrop', name: 'Dropped bag' });
    if (obj(rec().s)?.scout && !isLoud(f)) for (const w of L.hg.values()) if (live(w) && !w.dead && w.mode === 'script') out.push({ x: w.x, z: w.z, type: 'rival', name: T.guardBlip });
    return out;
  }

  // ---------- the heist box (top right) ----------
  let lastHtml = '', shown = false;
  const row = (name, v, cls = '') => `<div class="hbRow${cls}"><span>${name}</span><b>${v}</b></div>`;
  const bar = (p, label, cls = '') => `<div class="hbBar ${cls}"><i style="width:${Math.round(p * 100)}%"></i><span>${label}</span></div>`;
  function hud(f) {
    const el = dom();
    if (!f || !L) { if (shown) { el.hidden = true; lastHtml = ''; shown = false; } return; }
    const loud = isLoud(f), inBags = bags(f).reduce((s, [, b]) => s + num(b.a), 0);
    const rows = [`<div class="hbHead"><b>${T.title}</b><span class="${loud ? 'hbLoud' : 'hbQuiet'}">${loud ? 'LOUD' : 'QUIET'}</span></div>`,
      row('Take', fmt(Math.max(0, delivered(f) + inBags - escaped(f) * HOSTAGE_FINE))), ...cfg.hudRows(f, cfg.takenSet(f), myBag(f))];
    if (!loud && L.susp > 0.02) rows.push(bar(L.susp, 'DETECTION', 'det'));
    if (!loud && L.camT > 0.05) rows.push(bar(Math.min(1, L.camT / 1.2), 'CAMERA', 'det'));
    if (cfg.hudLate) rows.push(...cfg.hudLate(f, loud));
    if (f.a === 'l') rows.push(row(T.hostages, `${cfg.hostages.length - escaped(f)} / ${cfg.hostages.length}`));
    const left = MAX_TIME - (net.now() - num(f.t));
    if (left < 10 * 60000) rows.push(row('Time', `${Math.max(0, Math.floor(left / 60000))}:${String(Math.max(0, Math.floor(left / 1000) % 60)).padStart(2, '0')}`, ' low'));
    const crew = Object.entries(obj(f.p) || {}).map(([u, n]) => { const b = obj(obj(f.b)?.[u]); const on = u === net.uid || Array.isArray(net.players[u]?.s); return `<span class="${on ? '' : 'off'}">${String(n).replace(/[&<>]/g, '')}${b && num(b.a) > 0 ? (b.d ? ' ⚠' : ' 💰') : ''}</span>`; });
    rows.push(`<div class="hbCrew">${crew.join('')}</div>`);
    const html = rows.join('');
    if (html !== lastHtml) { el.innerHTML = html; lastHtml = html; }
    el.hidden = false; shown = true;
  }
  const gpsBank = () => ctx?.waypoint?.(cfg.door.x, cfg.door.z);

  return { S, setListener, init, online, ready, rec, fin, running, inJob, busy, setupDone, allSetups, approach, cooldownLeft, retryLeft, setApproach, treasury, setTreasury, readyList, isReady, setReady,
    cutsFor, setCut, launchBlock, launch, abortBlock, abort, setupBlock, startSetup, myBag, heavy, update, use, onMyDeath, onBusted, blips, hint, gpsBank, doing,
    // for the heist's own file only
    P, TS, up, once, tx, alarm, behind, deep, ownAll, row, bar, dropLine, coverLine };
}
