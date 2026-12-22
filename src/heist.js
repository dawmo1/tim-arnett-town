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
// Everything it shares with the casino job (listening, planning, bags, the closer, pay, the box...) is src/heistcore.js;
// this file is the bank's own part: its numbers, texts, the power box, the drill, the trolleys and what to do next.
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
import { makeHeist, fmt, num, obj, isLoud, delivered } from './heistcore.js';
import { net } from './net.js';
import * as B from './heistbank.js';
import { V, makeVehicle } from './vehicles.js';
import { beaten } from './events/kit.js';
import { walkers } from './npc.js';
import { dropNear } from './events/biz.js';
import * as W from './world.js';

// (tools/rules-heist.mjs reads COOLDOWN, RETRY, MAX_TREASURY and TROLLEY from here)
export const COOLDOWN = 4 * 3600000, RETRY = 30 * 60000, MAX_TIME = 45 * 60000, MAX_TREASURY = 50;
export const TROLLEY = { q: 70000, l: 60000 }, HOSTAGE_FINE = 8000, MAX_TAKE = 8 * TROLLEY.q;
export const DRILL_SECS = { q: 90, l: 120 }, GRAB_SECS = 4.5;
export { MIN_CREW, MAX_CREW, TREASURY, READY_TTL, MIN_JOB, hm } from './heistcore.js';
export const SETUPS = [
  { k: 'car', name: 'Getaway car', what: 'Steal a fast car from a guarded lot and bring it to the lockup.' },
  { k: 'drill', name: 'The drill', what: 'Take the vault drill from a construction site and bring it to the lockup.' },
  { k: 'scout', name: 'Scout the bank', what: 'Walk into the Davenport Bank and photograph the cameras, the guard, the staff door and the power box.' },
];

let ctx = null, L = null; // (L: the job on this game, heistcore.js newLocal)
export let avail = null; // null: not known yet, true: the rules answer, false: refused (the tab says heists are unavailable)
// main.js: { scene, me(), name(), playing(), key(code), others() -> [{ uid, x, y, z, dead }], feed, announce(t, sub, c),
//   text(from, msg), sound(), place(x, y, z, h), fade(on), camBehind(h), crime(type, x, y, z), holdStars(n), holdLevel(),
//   stars(), waypoint(x, z), clearWaypoint(x, z), carry(on), remoteBag(uid, on), shots(), save(), busted() }
export function initHeist(c) { ctx = c; B.setWalkers(() => walkers); H.init(c); }

const isEmpty = (taken) => taken.size >= B.TROLLEYS.length;
const H = makeHeist({
  db: 'heist', id: 'h', log: 'heist', jobPrefix: '', stamps: { probe: 'hq', share: 'hz' }, store: { seen: 'tat-heist-seen', in: 'tat-heist-in' },
  bind: { L: (v) => { L = v; }, avail: (v) => { avail = v; } },
  COOLDOWN, RETRY, MAX_TIME, MAX_TREASURY, MAX_TAKE, HOSTAGE_FINE, SETUPS, BAG_CAP: 0, GRACE: 0,
  LIE_LOW: 20, // with cash still on the trolleys, the job ends once the whole crew has kept 300 m+ off for this long
  HOLD: { power: 4, door: 4, drill: 2, jam: 1.5, grab: GRAB_SECS },
  color: '#e0b84a', tint: '#ffd23f', strap: 0x8e6b2a,
  text: { title: 'BANK HEIST', place: 'the Davenport Bank', noun: 'bank', other: 'casino', cut: 'Bank heist cut', share: 'Bank heist share', setupDone: 'Heist setup done', goLoud: 'Loud: storm the Davenport Bank', goQuiet: 'Quiet: cut the power behind the Davenport Bank',
    vaultOpen: 'Bag the cash', guard: 'Bank guard', guardBlip: 'Guard', spotted: 'A guard spotted you', hostage: 'hostage', hostages: 'Hostages', loot: 'cash', allLost: 'All the cash was lost' },
  // the place
  at: B.BANK, door: B.DOOR, exit: B.DOOR, hostages: B.HOSTAGES,
  hall: { id: 'h', y: B.hallY, inside: B.inHall, built: B.hallBuilt, sees: B.seesHall, guards: B.HALL_GUARDS, cams: B.HALL_CAMS, lines: ['...Hm?', "Hello? Who's there?", 'Hey!'] },
  under: { id: 'v', room: B.vaultRoom, local: B.vlocal, world: B.vworld, sees: B.seesVault, guards: B.VAULT_GUARDS, cams: B.VAULT_CAMS, camOff: 5, lines: ['...Hm?', "Hello? Who's there?", 'Hey!'],
    enter: B.enterVault, leave: B.leaveVault, openNow: B.vaultOpenNow, landing: B.LANDING },
  stairsUp: { x: B.STAIRS.x, z: B.STAIRS.z - 0.9, h: Math.PI }, bounceUp: { x: B.STAIRS.x, z: B.STAIRS.z - 0.8, h: Math.PI },
  onBeat: B.onBeat, inCone: B.inCone, camHeading: B.camHeading, CAM_RANGE: B.CAM_RANGE, CAM_HALF: B.CAM_HALF,
  seenNear: 60, shotNear: 45, dropReach: { foot: 7, veh: 7, speed: 4 }, dropSoundAlways: true, hallKeepsWp: true,
  swat: { near: 100, far: 160, hall: (j) => ({ x: B.INSIDE.x + (j ? 1.2 : -1.2), z: B.INSIDE.z + 0.6, h: Math.PI }), under: (j) => [j ? 0.8 : -0.8, B.LANDING.z + 0.3] },
  ride: { near: 250, id: 'hz', name: 'Getaway car', make: getawayCar },
  dropOff: hideout,
  takenSet: (f) => new Set(Object.keys(obj(f.tk) || {}).map(Number)), allTaken: isEmpty, vaultEmpty: isEmpty,
  canPay: (f) => !!f.vo, // (no cash outside the vault: nothing to end over before it's open)
  // hooks
  always: (dt, others) => B.frontTick(ctx.scene, ctx.me(), dt, others()), // the bank's front doors
  idle: () => propsFor(null),
  scene(f, dt, { t, loud, taken }) {
    propsFor(f);
    B.hallState(t, { dt, power: !!f.pw || loud, door: !!f.dg, cones: !f.pw && !loud && !!obj(rec().s)?.scout });
    B.vaultState(t, dt, { power: !!f.pw || loud, open: !!f.vo, drill: obj(f.dr) && !f.vo ? { jam: !!f.dr.j } : null, taken, cones: !f.pw && !loud });
  },
  told(f, { t }) { if (f.pw && !L.told.pw) { L.told.pw = 1; if (t > 3) ctx.feed?.('Power cut: the bank cameras are down'); } },
  guardState: (w) => (beaten(w) || w.dead ? 'down' : ''),
  minds: () => true, // (the bank's shut: anyone in the hall is trespassing)
  camsOff: (f) => !!f.pw,
  tick: drillTick,
  spotAt, held, objective, hudRows,
});
export const { S, setListener, online, ready, rec, fin, running, inJob, busy, setupDone, allSetups, approach, cooldownLeft, retryLeft, setApproach, treasury, setTreasury, readyList, isReady, setReady,
  cutsFor, setCut, launchBlock, launch, abortBlock, abort, setupBlock, startSetup, myBag, heavy, update, use, onMyDeath, onBusted, blips, hint, gpsBank } = H;
const { P, TS, up, once, tx, behind, deep, ownAll, row, bar, dropLine, coverLine } = H;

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
// (Main St, beside the bank)
function getawayCar(id) {
  const q = W.nearestEdge(B.CAR.x, B.CAR.z, 30);
  const h = q ? q.h : Math.PI, x = q ? q.x - Math.cos(h) * (q.e.width / 4) * 0.8 : B.CAR.x, z = q ? q.z + Math.sin(h) * (q.e.width / 4) * 0.8 : B.CAR.z;
  return makeVehicle(id, V.GT, 0x111316, { x, z, h });
}
// the hall's props stand while we need them (a job, or scouting it: events/heist.js asks with need())
let scoutNeed = 0;
export function need() { scoutNeed = performance.now(); }
function propsFor(f) {
  const me = ctx.me(), near = Math.hypot(me.x - B.BANK.x, me.z - B.BANK.z) < B.NEAR || deep(me.y);
  if (near && (f || performance.now() - scoutNeed < 3000)) B.buildHall(ctx.scene); else if (B.hallBuilt()) B.dropHall();
}

// ---------- what I can do here (the power box, the staff door, the drill, a trolley) ----------
function spotAt(f, { me, loud, up: inHall, down, taken }) {
  if (!f.pw && !loud && !deep(me.y) && Math.hypot(me.x - B.POWER_AT.x, me.z - B.POWER_AT.z) < 1.6) return { k: 'power', text: 'cut the power' };
  if (inHall && Math.hypot(me.x - B.STAIRS.x, me.z - B.STAIRS.z) < 1.7) return f.dg ? { k: 'down', text: 'go down to the vault', tap: true } : { k: 'door', text: 'crack the staff door' };
  if (down) {
    const ml = B.vlocal(me.x, me.z);
    if (Math.hypot(ml.x - B.UPSTAIRS.x, ml.z - B.UPSTAIRS.z) < 1.5) return { k: 'up', text: 'go back up', tap: true };
    if (!f.vo && Math.hypot(ml.x - B.DRILL.x, ml.z - B.DRILL.z) < 1.8) { if (!obj(f.dr)) return { k: 'drill', text: 'set up the drill' }; if (f.dr.j) return { k: 'jam', text: 'restart the drill' }; }
    if (f.vo) for (let i = 0; i < B.TROLLEYS.length; i++) { const [x, z] = B.TROLLEYS[i]; if (!taken.has(i) && Math.hypot(ml.x - x, ml.z - z) < 1.35) return { k: 'grab', i, text: 'bag the cash' }; }
  }
  return !loud && (inHall || down) ? behind([...L.hg.values(), ...L.vg.values()], me) : null;
}
function held(f, s) {
  if (s.k === 'power') { once('pw', { [P('f/pw')]: TS() }); ctx.sfx?.('Unlock'); ctx.announce?.('POWER CUT', 'The cameras are down', '#e0b84a'); }
  else if (s.k === 'door') { once('dg', { [P('f/dg')]: TS() }); ctx.sfx?.('Unlock'); }
  else if (s.k === 'drill') { const d = DRILL_SECS[isLoud(f) ? 'l' : 'q']; tx(P('f/dr'), (cur) => (cur ? undefined : { t: Math.round(net.now()), p: 0, j: 0, n: 0, d })); ctx.sfx?.('Latch'); } // (never restarts a drill already running)
  else if (s.k === 'jam') clearJam(f);
  else if (s.k === 'grab') grab(f, s.i);
}
const jamsOf = (sd) => [0.28 + ((sd % 997) / 997) * 0.14, 0.62 + ((Math.floor(sd / 997) % 991) / 991) * 0.14];
export const drillProg = (dr, now = net.now()) => { if (!obj(dr)) return 0; return dr.j ? num(dr.p) : Math.min(1, num(dr.p) + (now - num(dr.t)) / 1000 / (num(dr.d) || 90)); };
async function clearJam(f) {
  const n = num(f.dr?.n);
  await tx(P('f/dr'), (cur) => (cur && cur.j && num(cur.n) === n ? { t: Math.round(net.now()), p: num(cur.p), j: 0, n: n + 1, d: num(cur.d) || 90 } : undefined));
  ctx.sfx?.('Latch');
}
function drillTick(f) {
  const dr = obj(f.dr); if (!dr || f.vo) return;
  const p = drillProg(dr), jams = jamsOf(num(f.sd)), n = num(dr.n);
  if (!dr.j && n < 2 && p >= jams[n]) { // (jams at the same point whoever's down there: the first game to see it writes it)
    if (!L.writing.jam) { L.writing.jam = 1; tx(P('f/dr'), (cur) => (cur && !cur.j && num(cur.n) === n ? { ...cur, t: Math.round(net.now()), p: jams[n], j: 1 } : undefined)).finally(() => { setTimeout(() => { if (L) L.writing.jam = 0; }, 1500); }); }
  }
  if (dr.j && !L.told['jam' + n]) { L.told['jam' + n] = 1; ctx.feed?.('The drill jammed. Restart it'); }
  if (p >= 1 && !dr.j && n >= Math.min(2, jams.length) && L.closer) once('vo', { [P('f/vo')]: TS() }); // (the closer: a game that's running, never a tabbed-out one)
}
async function grab(f, i) {
  if (obj(obj(f.b)?.[net.uid])?.d) { ctx.feed?.('Pick your dropped bag up first'); return; }
  const v = TROLLEY[isLoud(f) ? 'l' : 'q'];
  const got = await tx(P('f/tk/' + i), (cur) => (cur ? undefined : net.uid));
  if (got?.v !== net.uid || !L) { if (L) ctx.feed?.('Someone else bagged that one'); return; }
  try { await up({ [P('f/b/' + net.uid)]: { a: ownAll(fin()) + v } }); ctx.feed?.(`+${fmt(v)} in your bag`); ctx.sound?.(); } catch (e) { console.warn('heist grab', e); }
}

// ---------- what to do now: [the mission line, the goal] ----------
function objective(f, { loud, up: inHall, down, taken, mine }, st, drop) {
  const stairsDown = inHall ? { ...B.STAIRS, name: 'Stairs down' } : { ...B.DOOR, name: 'Davenport Bank' };
  if (mine > 0) {
    if (down) return [`You have *${fmt(mine)}*. Get out: back up the *stairs*.`, { ...B.vworld(B.UPSTAIRS.x, B.UPSTAIRS.z), name: 'Stairs up' }];
    if (inHall) return ['Get out of the bank with the *cash*.', { ...B.DOOR, name: 'Front door' }];
    if (st > 0) return ['Lose the *police*, then take the bag to the drop-off.', null];
    return [`Take the *${fmt(mine)}* to the drop-off: *${f.hd?.n || 'the drop-off'}*.`, f.hd ? { x: f.hd.x, z: f.hd.z, name: 'Drop-off' } : null];
  }
  if (drop) return drop.deep && !down ? [`Go back *down to the vault* for ${drop.who} *dropped bag* (${fmt(drop.b.a)}, ${drop.left}s).`, stairsDown] : dropLine(drop);
  if (!f.pw && !loud && !f.dg) return ['Cut the *power box* on the back of the bank (Main St side). Stay out of sight.', { ...B.POWER_AT, name: 'Power box' }];
  if (!f.dg) return [loud ? 'Storm the *Davenport Bank* and crack the *staff door* at the back of the hall.' : 'Get into the bank and crack the *staff door* at the back of the hall. Keep out of the guards\' sight.', inHall ? { ...B.STAIRS, name: 'Staff door' } : { ...B.DOOR, name: 'Davenport Bank' }];
  if (!f.vo) {
    const dr = obj(f.dr), at = (name) => ({ ...B.vworld(B.DRILL.x, B.DRILL.z), name });
    if (!down) return [dr ? 'The drill is running. Go *down to the vault* and keep it going.' : 'Go *down to the vault* and set up the drill.', stairsDown];
    if (!dr) return ['Set up the *drill* on the vault door.', at('Vault door')];
    if (dr.j) return ['*The drill jammed!* Restart it.', at('Drill')];
    return [`Drilling the vault: *${Math.floor(drillProg(dr) * 100)}%*. ${loud ? 'Hold them off.' : 'Stay quiet.'}`, null];
  }
  if (!isEmpty(taken)) return down ? ['Bag the *cash* from the trolleys.', null] : ['The vault is open. Go *down* and bag the cash.', stairsDown];
  return coverLine(f);
}
function hudRows(f, taken, mine) {
  const rows = [], dr = obj(f.dr);
  if (mine > 0) rows.push(row('Your bag', fmt(mine)));
  if (f.vo) rows.push(row('Trolleys', `${taken.size} / ${B.TROLLEYS.length}`));
  if (dr && !f.vo) { const p = drillProg(dr); rows.push(bar(p, dr.j ? 'DRILL JAMMED' : 'DRILL ' + Math.floor(p * 100) + '%', dr.j ? 'jam' : '')); }
  return rows;
}
// for the app: a line on how the job's going
export function status() {
  const f = fin(); if (!running(f)) return '';
  if (!f.dg) return isLoud(f) ? 'Storming the bank' : f.pw ? 'Power cut: getting inside' : 'Heading to the bank';
  if (!f.vo) return obj(f.dr) ? `Drilling the vault (${Math.floor(drillProg(f.dr) * 100)}%)` : 'At the vault';
  return `Vault open: ${Object.keys(obj(f.tk) || {}).length} of ${B.TROLLEYS.length} trolleys bagged, ${fmt(delivered(f))} delivered`;
}
