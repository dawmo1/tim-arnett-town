// The casino heist: The Lucky Arnett (the Isle Casino in Bettendorf; Dain, 2026-12-19). Online only, crews of 2-4.
// The place is src/heistcasino.js, the setups src/events/cheist.js; planning in the Crew app's Heists tab (next to the
// bank job, src/heist.js). Everything the two share is src/heistcore.js; this file is the casino's own part: its numbers,
// texts, the staff door, the hack, the lasers, the readers and charges, the loot and what to do next.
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
import { makeHeist, fmt, num, obj, isLoud, delivered } from './heistcore.js';
import { net } from './net.js';
import * as K from './heistcasino.js';
import * as interior from './interiors.js';
import { V, makeVehicle } from './vehicles.js';
import { person, pose, live, beaten, say } from './events/kit.js';
import { knock, provoke, dropScripted } from './npc.js';
import * as W from './world.js';

// (tools/rules-cheist.mjs reads COOLDOWN, RETRY, MAX_TREASURY, THERMAL_SECS and the loot's values from here)
export const COOLDOWN = 4 * 3600000, RETRY = 30 * 60000, MAX_TIME = 50 * 60000, MAX_TREASURY = 50;
export const CART = { q: 55000, l: 45000 }, COUNT = { q: 30000, l: 25000 }, GOLD = { q: 110000, l: 95000 }, STATUE = { q: 250000, l: 200000 };
export const MAX_TAKE = 8 * CART.q + 2 * COUNT.q + 4 * GOLD.q + STATUE.q, MIN_TAKE = 8 * CART.l + 2 * COUNT.l + 4 * GOLD.l + STATUE.l;
export const HOSTAGE_FINE = 8000, BAG_CAP = 450000, SYNC_MS = 2500, THERMAL_SECS = 40, BREACH_SECS = 5;
// LIE_LOW: with loot still in the vault, the job only ends once the whole crew has kept 300 m+ off for this long
// (so a pair can go back for what their bags couldn't hold)
const LIE_LOW = 150;
const HACK_HITS = 3, HACK_STRIKES = 3;
export { MIN_CREW, MAX_CREW, TREASURY, READY_TTL, MIN_JOB, hm } from './heistcore.js';
export const TITLE = 'The Lucky Arnett', PLACE = 'The Lucky Arnett casino';
export const SETUPS = [
  { k: 'card', name: 'The keycard', what: "Shake down the casino's floor manager at his limo and take his keycard to clone." },
  { k: 'boat', name: 'Getaway boat', what: "Steal a speedboat from a guarded riverbank and moor it at the casino's dock." },
  { k: 'scout', name: 'Case the casino', what: 'Walk the casino floor and photograph the cameras, the staff door and a guard, then the dock out back.' },
];
export const TROLLEY = { q: MAX_TAKE / 15, l: MIN_TAKE / 15 }; // (the app's "about ... on a full take" lines use MAX_TAKE)

let ctx = null, L = null; // (L: the job on this game, heistcore.js newLocal; plus laserT, hack, op)
export let avail = null;
// main.js: the same context the bank heist gets (heist.js initHeist)
export function initCheist(c) { ctx = c; H.init(c); }

const VAULT_LOOT = K.LOOT.filter(([k]) => k[0] !== 'n');
const allTaken = (taken) => K.LOOT.every(([k]) => taken.has(k));
const vaultEmpty = (taken) => VAULT_LOOT.every(([k]) => taken.has(k));
const H = makeHeist({
  db: 'cheist', id: 'c', log: 'cheist', jobPrefix: 'c', stamps: { probe: 'cq', share: 'cz' }, store: { seen: 'tat-cheist-seen', in: 'tat-cheist-in' },
  bind: { L: (v) => { L = v; }, avail: (v) => { avail = v; } },
  COOLDOWN, RETRY, MAX_TIME, MAX_TREASURY, MAX_TAKE, HOSTAGE_FINE, SETUPS, BAG_CAP, LIE_LOW,
  GRACE: 8000, // the first seconds of a job: someone who launched it standing by the staff door isn't caught at once
  HOLD: { card: 2, breach: 1.5, thermal: 2, c: 4, n: 3, g: 6, s: 7 },
  color: '#3fd08a', tint: '#3fd08a', strap: 0x1f8a55,
  text: { title: 'CASINO HEIST', place: TITLE, noun: 'casino', other: 'bank', cut: 'Casino heist cut', share: 'Casino heist share', setupDone: 'Casino heist setup done', goLoud: 'Loud: storm The Lucky Arnett', goQuiet: 'Quiet: walk in like a gambler',
    vaultOpen: 'Grab everything you can carry', guard: 'Casino security', guardBlip: 'Security', spotted: 'Security spotted you', hostage: 'gambler', hostages: 'Gamblers', loot: 'take', allLost: 'All the loot was lost' },
  // the place
  at: K.CASINO, door: K.DOOR, exit: K.INSIDE, hostages: K.HOSTAGES,
  hall: { id: 'f', y: K.hallY, inside: K.inHall, built: K.floorBuilt, sees: K.seesFloor, guards: K.FLOOR_GUARDS, cams: K.FLOOR_CAMS, lines: ['Sir? That area is staff only.', 'Hey, you lost?', 'Hold it right there.'] },
  under: { id: 'b', room: K.backRoom, local: K.blocal, world: K.bworld, sees: K.seesBack, guards: K.BACK_GUARDS, cams: K.BACK_CAMS, camOff: 3, lines: ['...Hm?', "Who's there?", 'Hey!'],
    enter: K.enterBack, leave: K.leaveBack, openNow: K.backOpenNow, landing: K.LANDING },
  stairsUp: { x: K.STAFF.x, z: K.STAFF.z + 0.5, h: 0 }, bounceUp: { x: K.STAFF.x, z: K.STAFF.z + 0.4, h: 0 },
  onBeat: K.onBeat, inCone: K.inCone, camHeading: K.camHeading, CAM_RANGE: K.CAM_RANGE, CAM_HALF: K.CAM_HALF,
  seenNear: 70, shotNear: 50, dropReach: { foot: 8, veh: 16, speed: 5 }, // (a boat noses in close)
  swat: { near: 110, far: 170, hall: (j) => ({ x: K.INSIDE.x - 0.6, z: K.INSIDE.z + (j ? 1.2 : -1.2), h: -Math.PI / 2 }), under: (j) => [j ? 0.7 : -0.7, K.LANDING.z + 0.4] },
  ride: { near: 260, id: 'hb', name: 'Getaway boat', make: (id) => { const d = K.dockSpot(), v = makeVehicle(id, V.BOAT, 0x0e3326, { x: d.x, z: d.z, h: 0 }); v.y = W.WATER_Y - 0.35; return v; } },
  dropOff: (sd) => K.DROPS[sd % K.DROPS.length],
  takenSet: (f) => new Set(Object.keys(obj(f.tk) || {})), allTaken, vaultEmpty,
  canPay: () => true, // (the counting room's cash is outside the vault)
  // hooks
  get local() { return { laserT: 0, hack: null, op: null }; },
  drop() { if (L.op) dropScripted(L.op); },
  always: () => K.floorTick(ctx.scene, ctx.me()), // the staff door and cameras: always near the casino
  // no job of ours on: the door shut, the cameras sweeping (the same for everyone)
  idle: (dt) => K.floorState(net.now() / 1000, dt, { power: false, door: 0, charge: -1, cones: false }),
  scene(f, dt, { t, loud, taken }) {
    K.floorState(t, dt, { power: !!f.hk || loud, door: f.dg ? (f.bc ? 2 : 1) : 0, charge: breachAt(f), cones: !f.hk && !loud && !!obj(rec().s)?.scout });
    const th = [0, 1].map((i) => (obj(f.th)?.[i] ? (thermalAt(f) ? 1 : 0) : -1));
    const sw = [0, 1].map((i) => { const s = obj(obj(f.sw)?.[i]); return !!s && net.now() - num(s.t) < SYNC_MS + 1500; });
    K.backState(t, dt, { power: !!f.hk || loud, cones: !f.hk && !loud, open: !!f.vo, swiped: sw, thermal: th, taken, hacking: L.hack ? 1 : 0 });
  },
  told(f, { t }) {
    if (f.hk && !L.told.hk) { L.told.hk = 1; if (t > 3) ctx.announce?.('SYSTEM HACKED', 'Cameras and lasers are down', '#3fd08a'); }
    if (f.dg && !L.told.dg) { L.told.dg = 1; if (t > 3 && !f.bc) ctx.feed?.('The staff door is open'); }
  },
  steps, guardState,
  // on the floor they (guards and cameras) only mind people by the staff door, a gun out or a bag
  minds: (f, { me, mine }) => (me.x < 5842 && me.z < 1.5) || !!ctx.armed?.() || mine > 0 || !!f.dg && Math.hypot(me.x - K.STAFF.x, me.z - K.STAFF.z) < 4,
  camsOff: (f) => !!f.hk,
  watch: operator, traps, tick: hackTick,
  spotAt, held, tapped, objective, hudRows, hudLate,
});
export const { S, setListener, online, ready, rec, fin, running, inJob, busy, setupDone, allSetups, approach, cooldownLeft, retryLeft, setApproach, treasury, setTreasury, readyList, isReady, setReady,
  cutsFor, setCut, launchBlock, launch, abortBlock, abort, setupBlock, startSetup, myBag, heavy, update, use, onMyDeath, onBusted, blips, hint, gpsBank } = H;
const { P, TS, up, once, tx, alarm, behind, ownAll, row, bar, dropLine, coverLine } = H;

const valueOf = (key, loud) => { const k = loud ? 'l' : 'q'; return key[0] === 'c' ? CART[k] : key[0] === 'n' ? COUNT[k] : key[0] === 'g' ? GOLD[k] : STATUE[k]; };
// the breaching charge on the staff door: 0-1 while it's counting down, else -1
const breachAt = (f) => (num(f.bc) && !f.dg ? Math.min(1, (net.now() - num(f.bc)) / 1000 / BREACH_SECS) : -1);
// the swipes: both readers by two different players within SYNC_MS (server time)
function swipesOk(f) { const s0 = obj(obj(f.sw)?.[0]), s1 = obj(obj(f.sw)?.[1]); return !!s0 && !!s1 && s0.u !== s1.u && Math.abs(num(s0.t) - num(s1.t)) <= SYNC_MS; }
const thermalAt = (f) => { const a = num(obj(f.th)?.[0]), b = num(obj(f.th)?.[1]); return a && b ? Math.max(a, b) + THERMAL_SECS * 1000 : 0; };
// timed things that open doors. The closer writes them; anyone else 3 s later, if it hasn't.
function steps(f, { me, hy, closer, down }) {
  // ---- the breaching charge goes off ----
  if (breachAt(f) >= 1 && !f.dg && (closer || net.now() > num(f.bc) + BREACH_SECS * 1000 + 3000)) { once('dg', { [P('f/dg')]: TS(), ...(f.al || f.a === 'l' ? {} : { [P('f/al')]: TS() }) }); if (!L.told.boom) { L.told.boom = 1; if (Math.hypot(me.x - K.STAFF.x, me.z - K.STAFF.z) < 40 && !down) ctx.boom?.(K.STAFF.x, hy + 1, K.STAFF.z - 0.6); } }
  // ---- the thermal charges burn through ----
  const tAt = thermalAt(f);
  if (tAt && !f.vo && net.now() >= tAt + (closer ? 0 : 3000)) once('vo', { [P('f/vo')]: TS() });
  // ---- the readers: both swiped together opens it ----
  if (!f.vo && swipesOk(f) && (closer || net.now() > Math.max(num(obj(obj(f.sw)[0])?.t), num(obj(obj(f.sw)[1])?.t)) + 3000)) once('vo', { [P('f/vo')]: TS() });
  else if (!f.vo && !swipesOk(f) && obj(f.sw) && !L.told['sw' + JSON.stringify(f.sw)]) { L.told['sw' + JSON.stringify(f.sw)] = 1; const s0 = obj(f.sw[0]), s1 = obj(f.sw[1]); if (s0 && s1 && s0.u !== s1.u) ctx.feed?.('Out of sync: swipe both readers at the same time'); else if (s0 && s1) ctx.feed?.('Each reader needs a different crewmate'); else if ((s0 || s1) && down) ctx.feed?.(`Reader ${s0 ? 1 : 2} swiped: the other one, now!`); }
}

// a guard is down when he's really hurt, knocked over, held up or dead; a guard who only panicked with the crowd (the
// alarm makes everyone near flee) isn't, and one the crowd code took away without killing him is put back
const guardDown = (w) => !!w.dead || !!w.ch?.rag || w.hp < 25 || !!w.held;
function guardState(w, map, id, loud) {
  if (!w.dead && !live(w)) { map.delete(id); return 'gone'; }
  if (guardDown(w)) return 'down';
  if (w.mode === 'flee' || w.mode === 'cower' || w.mode === 'surrender') { if (loud) { w.angry = true; provoke(w); } else w.mode = 'script'; }
  return '';
}
// the security operator: at his monitors, facing east, glancing back at the door every 16 s for 3
export const opHeading = (t) => ((t % 16) > 13 ? -Math.PI / 2 : Math.PI / 2);
function operator(f, { t, me, down, loud }, gd, see) {
  const R = K.backRoom();
  if (!down || !R) { if (L.op) { dropScripted(L.op); L.op = null; } return; }
  if (!L.op && !gd.op) {
    const p = K.bworld(K.OPERATOR.x, K.OPERATOR.z);
    const w = person(L.ev, 'office', p.x, p.z, K.OPERATOR.h); w.floorY = R.y; w.y = R.y; w.name = 'Security operator'; w.heistId = 'op'; w.temper = loud ? 'gunman' : 'coward';
    pose(w, {}, 0); L.op = w; if (loud) provoke(w);
  }
  const w = L.op; if (!w) return;
  if (gd.op) { if (live(w) && !w.ch.rag) knock(w, { x: 0, y: 0.3, z: 0 }, true); return; }
  if (beaten(w) || w.dead) { once('gdop', { [P('f/gd/op')]: 1 }); return; }
  if (loud || w.mode !== 'script') return;
  w.h = opHeading(t);
  if (me.dead || me.veh) return;
  const ml = K.blocal(me.x, me.z), c = K.inCone(K.OPERATOR.x, K.OPERATOR.z, w.h, ml.x, ml.z, 9, 0.9);
  if (c > 0 && K.seesBack(K.OPERATOR.x, K.OPERATOR.z, ml.x, ml.z, !!me.crouch)) { see(c * 1.4); if (L.susp > 0.5 && !w.said) { w.said = 1; say(w, 'What the- who are you?!', 2); } }
}
// the laser curtain (until the hack): in its slab while a beam is lower than your head (crouch under it)
function traps(f, dt, { me, t, loud, down }) {
  if (loud || f.hk || !down || me.dead) { L.laserT = 0; return; }
  const ml = K.blocal(me.x, me.z), head = me.crouch ? 1.15 : 1.85;
  if (K.inCurtain(ml.x, ml.z) && K.laserY(t) < head) { L.laserT += dt; if (L.laserT > 0.08) alarm(f, 'You tripped the laser curtain'); } else L.laserT = 0;
}

// ---------- what I can do here: hold E spots, quick E for the stairs, takedowns, swipes and the hack ----------
function spotAt(f, { me, loud, up: onFloor, down, taken, mine }) {
  if (onFloor && Math.hypot(me.x - K.STAFF.x, me.z - K.STAFF.z) < 1.6) {
    if (f.dg) return { k: 'down', text: 'go down to the back of house', tap: true };
    if (loud) return num(f.bc) ? null : { k: 'breach', text: 'plant the breaching charge' };
    return { k: 'card', text: 'swipe the cloned keycard' };
  }
  if (down) {
    const ml = K.blocal(me.x, me.z);
    if (Math.hypot(ml.x - K.UPSTAIRS.x, ml.z - K.UPSTAIRS.z) < 1.5) return { k: 'up', text: 'go back up to the casino', tap: true };
    if (!f.hk && Math.hypot(ml.x - K.CONSOLE.x, ml.z - K.CONSOLE.z) < 1.3) return L.hack ? { k: 'hacktap', text: 'lock in', tap: true } : { k: 'hack', text: 'hack the security console', tap: true };
    if (!f.vo && !loud) for (let i = 0; i < 2; i++) { const r = K.READERS[i]; if (Math.hypot(ml.x - r.x, ml.z - r.z) < 1.2) return { k: 'swipe', i, text: `swipe reader ${i + 1} (together with a crewmate)`, tap: true }; }
    if (!f.vo && loud) for (let i = 0; i < 2; i++) { const r = K.THERMAL[i]; if (!obj(f.th)?.[i] && Math.hypot(ml.x - r.x, ml.z - r.z) < 1.1) return { k: 'thermal', i, text: 'plant a thermal charge' }; }
    for (const [key, x, z, reach] of K.LOOT) {
      if (taken.has(key) || (key[0] !== 'n' && !f.vo) || Math.hypot(ml.x - x, ml.z - z) > reach) continue;
      const v = valueOf(key, loud);
      if (mine + v > BAG_CAP) return { k: 'full', text: `Your bag's full (${fmt(BAG_CAP)}): get it out first`, info: true };
      const what = key[0] === 'c' ? 'bag the cash' : key[0] === 'n' ? 'bag the counted cash' : key[0] === 'g' ? 'load the gold' : 'lift the Lucky Arnett';
      return { k: key[0], key, text: `${what} (${fmt(v)})` };
    }
    const w = !loud && behind([...L.vg.values(), L.op].filter(Boolean), me, (w) => (w === L.op ? 'take the operator down quietly' : ''));
    if (w) return w;
  }
  return onFloor && !loud ? behind(L.hg.values(), me) : null;
}
function held(f, s) {
  if (s.k === 'card') { once('dg', { [P('f/dg')]: TS() }); ctx.sfx?.(); }
  else if (s.k === 'breach') { tx(P('f/bc'), (cur) => (cur ? undefined : Math.round(net.now()))); ctx.feed?.(`Breaching charge set: ${BREACH_SECS} seconds. Stand back!`); ctx.sfx?.(); }
  else if (s.k === 'thermal') { tx(P('f/th/' + s.i), (cur) => (cur ? undefined : Math.round(net.now()))); ctx.feed?.(obj(fin()?.th)?.[1 - s.i] ? `Both charges set: burning through (${THERMAL_SECS}s). Hold them off!` : 'Thermal charge set. Now the other one'); ctx.sfx?.(); }
  else if ('cngs'.includes(s.k)) grab(f, s.key);
}
function tapped(f, s) {
  if (s.k === 'hack') startHack(f);
  else if (s.k === 'hacktap') hackTap(f);
  else if (s.k === 'swipe') { up({ [P('f/sw/' + s.i)]: { u: net.uid, t: TS() } }).catch((e) => console.warn('cheist swipe', e)); ctx.sfx?.(); }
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
function hackTick(f, dt, { me, down }) {
  const h = L.hack; if (!h) return;
  if (f.hk || !down || me.dead) { L.hack = null; return; }
  const ml = K.blocal(me.x, me.z);
  if (Math.hypot(ml.x - K.CONSOLE.x, ml.z - K.CONSOLE.z) > 1.6) { L.hack = null; ctx.feed?.('Hack cancelled'); return; }
  h.t += dt; h.flash = h.flash > 0 ? Math.max(0, h.flash - dt) : Math.min(0, h.flash + dt);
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

// ---------- what to do now: [the mission line, the goal] ----------
const backTo = (lx, lz, name) => ({ ...K.bworld(lx, lz), name });
function objective(f, { me, loud, up: onFloor, down, taken, mine }, st, drop) {
  const toBack = onFloor ? { ...K.STAFF, name: 'Staff door' } : { ...K.DOOR, name: 'The Lucky Arnett' };
  const full = mine >= BAG_CAP - CART.l, counted = taken.has('n0') && taken.has('n1');
  if (mine > 0 && (full || !down || vaultEmpty(taken) && counted)) {
    if (down) return [full ? `Your bag's full (*${fmt(mine)}*). Get it out: back up the *stairs*.` : `You have *${fmt(mine)}*. Back up the *stairs*.`, backTo(K.UPSTAIRS.x, K.UPSTAIRS.z, 'Stairs up')];
    if (onFloor) return [obj(f.gv) ? 'Get out with the *cash*: the front door, or the *boat* at the dock out back.' : 'Get out of the casino with the *cash*.', { ...K.INSIDE, name: 'Front door' }];
    if (st > 0) return [L.car && me.veh === L.car ? 'Lose the *police* on the river, then take the bag to the drop-off.' : 'Lose the *police*, then take the bag to the drop-off (the *boat* on the river shakes them).', L.car && me.veh !== L.car && !L.car.exploded ? { x: L.car.x, z: L.car.z, name: 'Getaway boat' } : null];
    return [`Take the *${fmt(mine)}* to the drop-off: *${f.hd?.n || 'the riverbank'}*.`, f.hd ? { x: f.hd.x, z: f.hd.z, name: 'Drop-off' } : null];
  }
  if (drop) return drop.deep && !down ? [`Go back *down* for ${drop.who} *dropped bag* (${fmt(drop.b.a)}, ${drop.left}s).`, toBack] : dropLine(drop);
  if (!f.dg) {
    if (loud) return [num(f.bc) ? '*Stand back*: the breaching charge is about to blow.' : 'Storm *The Lucky Arnett* and blow the *staff door* in the north-west corner.', toBack];
    return [onFloor ? 'Act natural. Get to the *staff door* in the north-west corner unseen and swipe the card. Keep your gun away.' : 'Walk into *The Lucky Arnett* like a gambler. Keep your gun away.', toBack];
  }
  if (!f.vo) {
    if (!down) return ['Go *down* through the staff door.', toBack];
    const gd = obj(f.gd) || {}, sws = obj(f.sw) || {};
    let text, g;
    if (loud) { const n = [0, 1].filter((i) => obj(f.th)?.[i]).length, tAt = thermalAt(f); text = tAt ? `Thermal charges burning: *${Math.max(0, Math.ceil((tAt - net.now()) / 1000))}s*. Hold them off.` : `Plant the *thermal charges* on the vault door (${n} / 2).`; g = backTo(0, 5.3, 'Vault door'); }
    else if (!f.hk && !gd.op) { text = 'Take out the *security operator* (from behind: he looks back at the door now and then), then hack his console. Or sneak on: *crouch* under the lasers, dodge the cameras.'; g = backTo(K.OPERATOR.x - 1.5, K.OPERATOR.z, 'Operator'); }
    else if (!f.hk) { text = L.hack ? `Hacking: tap *E* in the green (${L.hack.hits} / ${HACK_HITS}).` : 'Hack the *security console* (the desk\'s north end): cameras and lasers go dark.'; g = backTo(K.CONSOLE.x, K.CONSOLE.z, 'Console'); }
    else { text = `Swipe both *vault readers* at the same moment: one crewmate each${sws[0] || sws[1] ? '. One is in: *now!*' : '.'}`; g = backTo(0, 4.6, 'Vault readers'); }
    return [counted ? text : text + ' The *count room* has cash too.', g];
  }
  if (!vaultEmpty(taken) || !counted) {
    if (down) return [`Grab the *loot*: carts, gold, the *Lucky Arnett*${!loud && !f.hk && !taken.has('s') ? ' (its case is wired: lifting it unhacked goes loud)' : ''}. Your bag holds ${fmt(BAG_CAP)}.`, null];
    if (!(delivered(f) > 0)) return ['The vault is open. Go *down* and grab the loot.', toBack];
    const left = K.LOOT.reduce((s, [k]) => s + (taken.has(k) ? 0 : valueOf(k, loud)), 0);
    return [`*${fmt(left)}* is still down there: go back for it, or *lie low* away from the casino to end the job.`, toBack];
  }
  return coverLine(f);
}

// ---------- the casino's rows in the heist box ----------
const grabbed = (f) => { const taken = new Set(Object.keys(obj(f.tk) || {})); return K.LOOT.filter(([k]) => taken.has(k)).length; };
function hudRows(f, taken, mine) {
  const rows = [], tAt = thermalAt(f);
  if (mine > 0) rows.push(bar(Math.min(1, mine / BAG_CAP), `BAG ${fmt(mine)} / ${fmt(BAG_CAP)}`));
  if (f.vo) rows.push(row('Loot', `${grabbed(f)} / ${K.LOOT.length}`));
  if (tAt && !f.vo) { const p = 1 - Math.max(0, tAt - net.now()) / (THERMAL_SECS * 1000); rows.push(bar(p, `THERMAL ${Math.floor(p * 100)}%`)); }
  if (L.hack) { const h = L.hack, n = needle(h); rows.push(`<div class="hbHack ${h.flash > 0 ? 'hit' : h.flash < 0 ? 'miss' : ''}"><em style="left:${(h.w0 * 100).toFixed(1)}%;width:${(h.w * 100).toFixed(1)}%"></em><i style="left:${(n * 100).toFixed(1)}%"></i><span>HACK ${h.hits} / ${HACK_HITS} · ${HACK_STRIKES - h.strikes} left</span></div>`); }
  return rows;
}
function hudLate(f, loud) {
  const me = ctx.me(), R = K.backRoom();
  if (loud || f.hk || !R || interior.room !== R) return [];
  const ml = K.blocal(me.x, me.z);
  return Math.abs(ml.z - K.LASER_Z) < 4 && Math.abs(ml.x) < 2 ? [row('Lasers', K.laserY((net.now() - num(f.t)) / 1000) > (me.crouch ? 1.15 : 1.85) ? 'GO' : 'WAIT', ' low')] : [];
}
export function status() {
  const f = fin(); if (!running(f)) return '';
  if (!f.dg) return isLoud(f) ? 'Storming the casino' : 'Heading onto the casino floor';
  if (!f.vo) return thermalAt(f) ? 'Burning through the vault door' : f.hk ? 'System hacked: at the vault readers' : 'In the back of house';
  return `Vault open: ${grabbed(f)} of ${K.LOOT.length} grabbed, ${fmt(delivered(f))} delivered`;
}
