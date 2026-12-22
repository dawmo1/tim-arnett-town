// Street events: little stories happening around you, local to each player. A registry of event
// types lives in src/events/*.js (crime, chaos, help, races and side jobs); each one is
//   { id, theme, name, weight, when(c) -> weight factor (time / weather / area), trigger(c) (vehicle side jobs:
//     you're in the right vehicle; job = its name, ready?(c) / wait = extra condition and its line),
//     variants: [...], start(ev) -> bool, update(ev, dt), end?(ev), seeR?, life? }
// This file picks what happens next (weighted, never the same type twice within RECENT events, and the
// same variant rarely twice), spawns it out of sight 60-150 m away, shows its goal once you're close,
// and tidies everything up once nobody's watching. Tools for the packs are in src/events/kit.js.
import { sky } from './daynight.js';
import * as W from './world.js';
import { walkers, dropScripted } from './npc.js';
import { K, unseen, dP, mission, clearMission, tickMission, pulseMarkers, dropMarker, move, fail, carGone, dropOff } from './events/kit.js';
import { eventGps } from './events/gps.js';
import crime from './events/crime.js';
import chaos from './events/chaos.js';
import help from './events/help.js';
import jobs from './events/jobs.js';
import heist from './events/heist.js'; // bank heist setups (heist.js starts them through biz.js)
import cheist from './events/cheist.js'; // casino heist setups (cheist.js)
import biz, { bizJob } from './events/biz.js'; // business sell / supply runs (biz.js starts them)
import starter from './events/starter.js'; // starter jobs: courier, delivery, tow (a giver in the street; events/biz.js runs the job)
import airwork from './events/airport.js'; // air freight, charters and ramp work out of the airport
import careers from './events/careers.js'; // career shifts with no side job of their own: tow calls, van deliveries (src/careers.js)
import * as jobnet from './jobnet.js'; // co-op: other players join a job you started (Phase 8)
import * as races from './races.js'; // player races (the Jobs site)
import * as dailies from './dailies.js'; // daily objectives and weekly crew goals
import './boards.js'; // leaderboards (counts what finishes)
import './jobsmenu.js'; // the I menu's Jobs section

const TYPES = [...crime, ...chaos, ...help, ...jobs, ...careers, ...airwork, ...starter, ...biz, ...heist, ...cheist];
const RECENT = 12; // a type can't come back until this many others have played
const events = [];
let nextT = 25, clock = 0, jobCool = 0, trigT = 0;
let shift = null; // the side job switched on with J: { T, earned, offT, n }
const recent = [], lastV = new Map();
export function initEvents(c) { K.ctx = c; K.coopShare = jobnet.hostShare; jobnet.initJobNet({ remote: (u) => c.remote?.(u) }); }

const conditions = () => ({ hour: sky.hour ?? 12, night: sky.night > 0.5, rain: sky.rain > 0.2 || sky.snowing > 0.2, district: W.district(K.P.x, K.P.z), foot: K.P.foot, veh: K.P.veh });
// a variant this type hasn't shown lately
function pickVariant(T) {
  const n = T.variants.length, used = lastV.get(T.id) || [];
  let opts = [...Array(n).keys()].filter((i) => !used.includes(i)); if (!opts.length) opts = [...Array(n).keys()];
  const vi = opts[Math.floor(Math.random() * opts.length)];
  used.push(vi); while (used.length > n - 1) used.shift(); lastV.set(T.id, used);
  return vi;
}
function launch(T) {
  const vi = pickVariant(T);
  const ev = { T, V: T.variants[vi], vi, id: T.id, theme: T.theme, label: T.name, t: 0, st: -1, x: K.P.x, z: K.P.z, people: [], cars: [], props: [], marks: [], done: false, doneT: 0, seen: false, job: !!T.trigger, goal: '' };
  let ok = false;
  try { ok = T.start(ev); } catch (e) { console.warn('street event', T.id, e); }
  // (nothing on Rock Island Arsenal, Dain 2026-12-18: a person, car or marker that landed there throws the event away)
  if (ok && [[ev.x, ev.z], ...ev.people.map((w) => [w.x, w.z]), ...ev.cars.map((v) => [v.x, v.z]), ...ev.marks.map((m) => [m.position.x, m.position.z])].some(([x, z]) => W.noGo(x, z))) ok = false;
  if (!ok) { cleanup(ev); return false; }
  events.push(ev);
  recent.push(T.id); if (recent.length > RECENT) recent.shift();
  if (ev.job) { ev.seen = true; ev.seenT = 0; const first = shift?.T === T && !shift.n++; if (ev.goal) mission(ev, first ? `${T.job}: ${ev.goal}` : ev.goal, 8); }
  return true;
}
function spawnAmbient(c) {
  const pool = [];
  let sum = 0;
  for (const T of TYPES) {
    if (T.trigger || recent.includes(T.id) || events.some((e) => e.id === T.id)) continue;
    const w = (T.weight ?? 1) * (T.when ? T.when(c) : 1);
    if (w > 0) { pool.push([T, w]); sum += w; }
  }
  for (let tries = 0; tries < 3 && pool.length; tries++) {
    let x = Math.random() * sum, i = 0;
    while (i < pool.length - 1 && (x -= pool[i][1]) > 0) i++;
    const [T, w] = pool.splice(i, 1)[0]; sum -= w;
    if (launch(T)) return true;
  }
  return false;
}

export function updateEvents(dt, focus, cam, quiet) {
  if (!focus || !K.ctx) return;
  const m = K.ctx.me ? K.ctx.me() : null, veh = m ? m.veh : null, P = K.P;
  P.x = focus.x; P.z = focus.z; P.veh = veh; P.dead = !!(m && m.dead); P.foot = !veh && !P.dead; P.speed = veh ? Math.abs(veh.speed || 0) : (m && m.moveSpeed) || 0;
  K.cam = cam; clock += dt;
  quiet = quiet || jobnet.busy() || races.busy(); // (helping someone with their job, or racing: nothing new of our own)
  tickMission(); pulseMarkers(clock);
  const jobOn = events.some((e) => e.job && !e.done);
  // something new now and then: one at a time at first, up to two later; a little busier as the session goes on
  nextT -= dt;
  if (nextT <= 0 && !quiet && !jobOn && !shift && !P.dead && events.filter((e) => !e.done && !e.job).length < (clock > 300 ? 2 : 1)) {
    nextT = (35 + Math.random() * 40) * Math.max(0.6, 1 - clock / 9000);
    if (!spawnAmbient(conditions())) nextT = 8;
  }
  // the side job you switched on (J): the next fare / patient / fire / suspect / delivery once the last one's over.
  // Out of the vehicle for 12 s (or dead) ends it.
  if (shift) {
    const c = { veh };
    shift.offT = veh && shift.T.trigger(c) ? 0 : shift.offT + dt;
    if (shift.offT > 12 || P.dead) endShift();
    else if ((trigT -= dt) <= 0) {
      trigT = 1;
      if (!shift.offT && !quiet && !jobOn && clock > jobCool) {
        if (shift.T.ready && !shift.T.ready(c)) { if (!shift.told) { shift.told = true; mission(shift, `${shift.T.job}: ${shift.T.wait}`, 8); } } // e.g. back to a restaurant for the next order
        else if (launch(shift.T)) shift.told = false;
        else jobCool = clock + 5;
      }
    }
  }
  for (const ev of [...events]) step(ev, dt);
  eventGps(dt, P.dead || jobnet.inJob() || races.busy() ? null : current() || waitAt());
  try { jobnet.tick(dt, events); races.tick(dt); dailies.tick(dt); } catch (e) { console.warn('co-op', e); }
}

// Street events wait to be started (Dain, 2026-12-08: driving past one used to start it): each one stands still,
// marked on the map, until you walk up to one of its people (or stop next to it in a car) and press E.
const OFFER_LIFE = 300; // s an untouched one stays up
function offerAt(x, z, inVeh) {
  let best = null, bd = Infinity;
  for (const ev of events) {
    if (ev.done || ev.seen || ev.job) continue;
    const r = inVeh ? 7 : 3.2;
    const pts = [...ev.people.filter((w) => !w.dead).map((w) => [w.x, w.z]), ...ev.cars.map((v) => [v.x, v.z]), [ev.x, ev.z]];
    for (const [px, pz] of pts) { const d = Math.hypot(px - x, pz - z); if (d < r && d < bd) { bd = d; best = ev; } }
  }
  return best;
}
// the "Press E" line next to one (main.js propertyHint)
export function offerHint(x, z, veh) { if (veh && Math.abs(veh.speed || 0) > 2) return ''; const co = races.hint(x, z) || (!veh || Math.abs(veh.speed || 0) < 1 ? jobnet.joinHint(x, z) : ''); if (co) return co; const ev = offerAt(x, z, !!veh); return ev ? `Press <kbd>E</kbd> to start: ${ev.label}` : ''; }
// E next to one: it starts (true = E used)
export function acceptOffer(x, z, veh) {
  if (veh && Math.abs(veh.speed || 0) > 2) return false;
  if (races.useHere(x, z) || jobnet.joinHere(x, z)) return true;
  const ev = offerAt(x, z, !!veh); if (!ev) return false;
  ev.seen = true; ev.seenT = ev.t; if (ev.goal) mission(ev, ev.goal);
  return true;
}
function step(ev, dt) {
  ev.t += dt;
  if (!ev.done) {
    const d = dP(ev.x, ev.z);
    ev.st = ev.seen ? ev.t - ev.seenT : -1;
    if (!ev.seen && !ev.job) { // waiting for you: nothing happens yet
      if (ev.t > Math.max(OFFER_LIFE, ev.T.life || 0) || (d > 600 && ev.t > 20)) fail(ev, '');
      else if (ev.T.waiting) ev.T.waiting(ev, dt); // (keeps the scene as it was: a burning car doesn't go up before you get there)
      if (ev.done) return;
      if ((ev.theme === 'chaos' || ev.theme === 'help') && ev.people.length && ev.people.every((w) => w.mode !== 'script' && w.mode !== 'hostile' && !w.held)) fail(ev, '');
      return;
    }
    // missed it: checked before the event's own update, so walking off from a fight is never counted as winning it
    if (!ev.job && ((!ev.seen && ev.t > (ev.T.life || 100)) || (d > 320 && ev.t > 20 && !ev.dest && !ev.ride && !ev.keepAlive))) { fail(ev, ''); }
    else { try { ev.T.update(ev, dt); } catch (e) { console.warn('street event', ev.id, e); fail(ev, ''); } }
    for (const w of ev.people) if (w.leaveNow) walkOff(ev, w, dt);
    if (!ev.done) {
      if (ev.job && P_dead()) fail(ev, '');
      else if ((ev.theme === 'chaos' || ev.theme === 'help') && !ev.ride && ev.people.length && ev.people.every((w) => w.mode !== 'script' && w.mode !== 'hostile' && !w.held)) fail(ev, ''); // everyone scattered (gunfire...)
    }
    if (ev.done) {
      try { dailies.evDone(ev); } catch (e) { /* */ }
      ev.blip = null;
      for (const mk of [...ev.marks]) dropMarker(ev, mk);
      ev.dest = null;
      if (ev.job) { jobCool = clock + (ev.ok ? 5 : 10); if (ev.ok && shift?.T === ev.T) shift.earned += ev.cash || 0; }
    }
    return;
  }
  // done: our people walk off and vanish once nobody can see them; then the cars and props go
  ev.doneT += dt;
  for (let i = ev.people.length - 1; i >= 0; i--) {
    const w = ev.people[i];
    if (!walkers.includes(w) || w.mode !== 'script') { w.evOwned = false; ev.people.splice(i, 1); continue; } // freed: an ordinary person now (the crowd tidies them up)
    if (ev.doneT > 3) walkOff(ev, w, dt);
    if (unseen(w.x, w.z, 60) || ev.doneT > 150) { dropScripted(w); ev.people.splice(i, 1); }
  }
  if ((!ev.people.length && unseen(ev.x, ev.z, 60)) || ev.doneT > 150) { cleanup(ev); events.splice(events.indexOf(ev), 1); }
}
const P_dead = () => K.P.dead;
function walkOff(ev, w, dt) {
  if (w.mode !== 'script' || w.held || w.dead || (w.ch && w.ch.rag)) return;
  if (w.offH === undefined) w.offH = Math.atan2(w.x - ev.x, w.z - ev.z) + (Math.random() - 0.5) * 0.8;
  w.script.pose = {};
  w.offH = move(w, w.offH, 1.35, dt);
}
function cleanup(ev) {
  try { ev.T.end?.(ev); } catch (e) { console.warn('street event', ev.id, e); }
  for (const w of ev.people) { if (w.mode === 'script') dropScripted(w); else if (w) w.evOwned = false; }
  ev.people.length = 0;
  for (const v of ev.cars) {
    if (carGone(v)) continue;
    v.keep = false;
    if (v === K.P.veh || v.driver) continue;
    if (v.mode === 'race') { v.mode = 'parked'; v.npcDriver = false; }
    if (v.mode !== 'traffic' && unseen(v.x, v.z, 60)) K.ctx.remove?.(v); // else the usual parked-car tidy-up takes it later
  }
  for (const g of ev.props) g.parent && g.parent.remove(g);
  for (const mk of [...ev.marks]) dropMarker(ev, mk);
  clearMission(ev);
}

// J: start the side job of the vehicle you're in (taxi, ambulance, fire truck, police car, scooter), or quit it
export function toggleJob() {
  if (shift) { endShift(); return true; }
  const m = K.ctx?.me?.(), veh = m ? m.veh : K.P.veh, c = { veh }, T = veh && !K.P.dead && TYPES.find((t) => t.trigger && t.trigger(c));
  if (!T) return false;
  shift = { T, earned: 0, offT: 0, n: 0, told: false }; jobCool = 0; trigT = 0;
  mission(shift, `${T.job} started.`, 4); // replaced by the first fare / call as soon as it's set up
  return true;
}
// the side job on right now (its type id), or null (src/careers.js)
export const shiftJob = () => shift?.T.id || null;
function endShift() {
  const s = shift; shift = null;
  for (const ev of events) {
    if (ev.T !== s.T || ev.done) continue;
    if (ev.ride) dropOff(ev); // the passenger gets out
    fail(ev, '');
    for (const mk of [...ev.marks]) dropMarker(ev, mk);
    ev.dest = null;
  }
  mission(s, `${s.T.job} ended · $${s.earned.toLocaleString('en-US')} earned`, 5);
}
// the event or side job you're on (the last one you took on), or null
const current = () => { let b = null; for (const e of events) if (!e.done && (e.seen || e.job) && (!b || e.t - (e.seenT || 0) < b.t - (b.seenT || 0))) b = e; return b; };
// a shift waiting on you to be somewhere before its next job (the pizza job: a restaurant): there
let waitP = null, waitAtT = 0;
function waitAt() {
  if (!shift?.T.seek || !shift.told || !K.P.veh) return (waitP = null);
  if (!waitP || clock > waitAtT) { waitAtT = clock + 5; const p = shift.T.seek(K.P); if (!waitP || !p || p.x !== waitP.x || p.z !== waitP.z) waitP = p && { x: p.x, z: p.z }; }
  return waitP;
}
// what you're on, for the phone's Mission page: { title, line, x, z, quit() } or null. Quitting costs nothing.
export function currentMission() {
  const ev = current(), clean = (t) => String(t || '').replace(/[*#@]/g, '');
  if (ev) {
    const own = shift && ev.T === shift.T, at = ev.dest || ev;
    return { title: own ? shift.T.job : ev.label, line: clean(ev._ln || ev.goal), x: at.x, z: at.z, quit: () => {
      if (ev.done) return;
      if (ev.wp || ev.J) bizJob.cancel = true; // (business jobs and heist setups end themselves on their next tick)
      else if (own) endShift();
      else { if (ev.ride) dropOff(ev); fail(ev, 'You quit the mission.'); }
    } };
  }
  return shift ? { title: shift.T.job, line: 'Waiting for the next one.', quit: endShift } : null;
}
// map blips: the event itself (orange !), or where you're headed (yellow) during a ride, a delivery or a race
export function eventBlips() {
  const out = [...jobnet.blips(), ...races.blips()];
  for (const e of events) {
    if (e.done) continue;
    if (e.blip) { out.push(...e.blip()); continue; } // (business jobs: their own blips, events/biz.js)
    if (e.dest) out.push({ x: e.dest.x, z: e.dest.z, type: null, color: '#ffd23f', size: 6, label: '', name: e.dest.name || e.label });
    else if (e.label) out.push({ x: e.x, z: e.z, color: '#ff9100', size: 5, label: '!', name: e.seen ? e.label : `${e.label} (walk up and press E)` });
  }
  return out;
}
// what's going on right now (for the phone)
export function list() { return events.filter((e) => !e.done).map((e) => ({ id: e.id, theme: e.theme, name: e.label, x: e.x, z: e.z, job: e.job })); }
// debug / testing: start a type by id right now (ignores the history and the timers)
export function forceEvent(id) { const T = TYPES.find((t) => t.id === id); return !!T && launch(T); }
