// The activities (Phase 10, ACT-21 / ACT-22): fishing on the Mississippi, three holes at Duck Creek Golf Course, ten-pin
// at Highland Park Bowl, the drive-in, tractor pulls at the Mississippi Valley Fairgrounds, trap shooting at Bi-State
// Sportsman's Club in Colona, and BASE jumps off the Davenport Bank tower and the I-74 bridge's arch with landing rings.
// main.js feeds this hub a small ctx (initActivities) and calls tick / hint / use / blips; each activity's scenery is a
// near-only zone (kit.js: built within 500 m, dropped past 700 m, merged by material). Prizes go through prize.js (a
// daily cap per activity, smaller after the first few). Online only: in story mode nothing here is built or shown.
import * as W from '../world.js';
import { sky as daySky } from '../daynight.js';
import { STORY, skey } from '../story/mode.js';
import { addDoor } from '../city/doors.js';
import { warmMats as sportMats } from '../fitsport.js';
import { initKit, zone, tickZones, ring, box, cyl, sign, groundPatch, ribbon, circle, solid, warmMats as kitMats, mat } from './kit.js';
import { prize, record, best } from './prize.js';
import * as bowl from './bowling.js';
import * as drivein from './drivein.js';
import * as pull from './pull.js';
import * as cages from './cages.js';
import * as hi from './highfive.js';
import * as hall from './poolhall.js';
import * as tbk from './tbk.js'; // the TBK's fieldhouse: basketball, soccer, volleyball
import * as fun from './fun.js'; // the arcades, mini golf, axe throwing

let C = null; // main.js's ctx
const fmtLb = (lb) => { const p = Math.floor(lb), oz = Math.round((lb - p) * 16); return p ? `${p} lb${oz ? ` ${oz} oz` : ''}` : `${oz} oz`; };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------- the places (map metres: x east, z south) ----------
// fishing spots: the guard walls at Lock & Dam 14, riverfront parks, marinas and a boat ramp (from the map's POIs). The
// spot is anywhere within 30 m of the point where you stand on land facing the water; in a boat (stopped), J fishes.
export const FISH = [ // (the spot on the bank nearest each POI: the POIs themselves sit out on the piers and in the water)
  { n: 'Lock & Dam 14', x: 14838, z: -5705, spot: 'dam' },
  { n: 'Leach Park', x: 5124, z: 44, spot: 'bank' },
  { n: 'Credit Island', x: -3241, z: 2895, spot: 'bank' },
  { n: 'LeClaire Park', x: -44, z: 553, spot: 'bank' },
  { n: 'Sunset Marina', x: -2327, z: 4197, spot: 'marina' },
  { n: 'Safe Harbour Marina', x: 13957, z: -4083, spot: 'marina' },
  { n: 'LeClaire boat ramp', x: 19585, z: -8382, spot: 'bank' },
];
// Duck Creek Golf Course (2898 E Locust St, Davenport; the real course is an 18-hole par 70): three holes laid on its
// open ground west of Kimberly Rd, clear of the clubhouse and the maintenance sheds
export const GOLF = {
  n: 'Duck Creek Golf Course', x: 4300, z: -2104, // the first tee (the start ring)
  holes: [
    { n: 1, par: 4, tee: [4300, -2110], mid: [4400, -2200], green: [4460, -2330] },
    { n: 2, par: 3, tee: [4440, -2385], green: [4325, -2440] },
    { n: 3, par: 4, tee: [4290, -2470], mid: [4240, -2350], green: [4205, -2205] },
  ],
};
// Bi-State Sportsman's Club, 571 Cleveland Rd, Colona: a quarter mile west of I-80 exit 7, on the open ground north of
// Cleveland Rd (the houses along the road stay as they are); three trap fields facing north
export const TRAP = { n: "Bi-State Sportsman's Club", x: 19600, z: 4275, face: Math.PI }; // the start ring by the clubhouse
// BASE jumps: the door (you climb up), where you go off and the landing ring
export const JUMPS = [ // (the bank tower's collision box runs x 124-156, z 142-186, its roof at 90 m)
  { id: 'bank', n: 'Davenport Bank tower', door: { x: 141, z: 192 }, top: { x: 141, z: 186 }, land: { x: 126, z: 284 } }, // (the open lot south of 2nd St, west of Main: about 320 ft out from a 250 ft roof; a canopy glides 2 ft for each foot it drops)
  // the I-74 arches' crown over the main span; the ring floats on the river towards the Bettendorf bank (a water landing)
  { id: 'i74', n: 'I-74 Bridge arch', door: null, top: { x: 5501, z: 455 }, land: { x: 5501, z: 300 } },
];

// ---------- prizes ----------
function payOut(id, amount, why) {
  const pay = prize(id, amount);
  if (pay > 0) { C.addCash(pay, why); C.feed(`${why} (+${money(pay)})`); }
  return pay;
}
const tier = (v, steps) => { for (const [min, cash] of steps) if (v >= min) return cash; return 0; };

// ---------- state ----------
let near = null; // { kind, ... } what E / J would start right now
let pullRun = null, jump = null;
const minigame = (kind, opts) => C.start(kind, opts).catch((e) => console.warn('activity', kind, e));

export function initActivities(ctx) {
  C = ctx;
  if (STORY) return;
  initKit(ctx.scene);
  for (const j of JUMPS) { if (j.door) addDoor(j.door.x, j.door.z, 2.5); addDoor(j.land.x, j.land.z, 9); } // (no parked car or lamp in the landing ring)
  addDoor(TRAP.x, TRAP.z, 3); addDoor(GOLF.x, GOLF.z, 3);
  bowl.init(ctx); drivein.init(ctx); pull.init(ctx); cages.init(ctx); cages.onDone(batDone); hi.init(ctx, bowlDone); hall.init(ctx); fun.init(ctx); tbk.init(ctx, payOut);
  buildGolf(); buildTrap(); buildJumps();
}

// ---------- the scenery ----------
function buildGolf() {
  zone({ id: 'golf', x: 4330, z: -2300, near: 520, far: 720, build(g) {
    const boxes = [];
    for (const h of GOLF.holes) {
      const pts = [h.tee, ...(h.mid ? [h.mid] : []), h.green];
      groundPatch(g, ribbon(pts, 34), 0x5aa33a, 0.05, 4); // fairway
      groundPatch(g, circle(h.green[0], h.green[1], 14, 22), 0x6cc04a, 0.09, 2); // green
      const [tx, tz] = h.tee; groundPatch(g, circle(tx, tz, 5, 12), 0x4c9a33, 0.08, 1.5); // tee box
      for (const s of [-1.6, 1.6]) { const a = Math.atan2(pts[1][0] - tx, pts[1][1] - tz), x = tx + Math.cos(a) * s, z = tz - Math.sin(a) * s; box(g, 0.25, 0.25, 0.25, x, W.groundHeight(x, z), z, 0xc62828); }
      const [gx, gz] = h.green, gy = W.groundHeight(gx, gz);
      cyl(g, 0.03, 2.3, gx, gy, gz, 0xffffff, 6); box(g, 0.02, 0.45, 0.6, gx, gy + 1.8, gz + 0.3, 0xffd23f); // pin + flag
      sign(g, [`HOLE ${h.n}`, `PAR ${h.par}`], 1.2, 0.8, tx + 3, W.groundHeight(tx + 3, tz) + 1.1, tz, 0, { bg: '#1b5e20', fg: '#ffffff', sub: '#ffd23f' });
    }
    const [sx, sz] = [GOLF.x - 4, GOLF.z], sy = W.groundHeight(sx, sz);
    sign(g, ['DUCK CREEK', 'GOLF COURSE · 1ST TEE'], 3.2, 1.3, sx, sy + 1.8, sz, Math.PI / 2, { bg: '#1b5e20', fg: '#ffffff', sub: '#ffd23f' });
    cyl(g, 0.06, 1.2, sx, sy, sz - 1.4, 0x2b2b2b, 6); cyl(g, 0.06, 1.2, sx, sy, sz + 1.4, 0x2b2b2b, 6);
    ring(g, GOLF.x, GOLF.z, 0x7cf29a, 1.4);
    return boxes;
  } });
}
function buildTrap() {
  zone({ id: 'trap', x: TRAP.x, z: TRAP.z - 80, build(g) {
    const boxes = [], cx = TRAP.x, cz = TRAP.z, y = W.groundHeight(cx, cz);
    // the clubhouse: a low wooden building with a porch, by Cleveland Rd
    box(g, 16, 3.4, 8, cx, y - 0.4, cz + 9, 0x6d4a2e); box(g, 17, 0.3, 9.4, cx, y + 3, cz + 9, 0x3b2a1c);
    box(g, 16, 0.2, 3, cx, y - 0.1, cz + 3.6, 0x8a6a48); for (const lx of [-7.5, -2.5, 2.5, 7.5]) cyl(g, 0.1, 3, cx + lx, y, cz + 2.4, 0x5a3a22, 6);
    box(g, 17, 0.2, 3.4, cx, y + 3, cz + 3.6, 0x3b2a1c);
    boxes.push(solid(cx, cz + 9, 8, 4, y - 1, 5));
    sign(g, ["BI-STATE SPORTSMAN'S", 'CLUB · TRAP · SKEET'], 6, 1.4, cx, y + 4.1, cz + 4.6, Math.PI, { bg: '#3b2a1c', fg: '#ffd23f', sub: '#ffffff' });
    // three trap fields: a concrete walk of five stations each, the low trap house 15 m out and the safety fan
    for (const fx of [-36, 0, 36]) {
      const x0 = cx + fx, z0 = cz - 20;
      for (let s = -2; s <= 2; s++) { const sx = x0 + s * 2.7, sz = z0 + Math.abs(s) * 0.9; groundPatch(g, circle(sx, sz, 0.9, 10), 0x9e9e98, 0.04, 0.6); }
      const hz = z0 - 15, hy = W.groundHeight(x0, hz);
      box(g, 3.2, 1.0, 3.2, x0, hy - 0.4, hz, 0x2e7d32); box(g, 3.4, 0.12, 3.4, x0, hy + 0.6, hz, 0x1b5e20);
      boxes.push(solid(x0, hz, 1.7, 1.7, hy - 1, 2));
      for (const k of [-1, 1]) { const px = x0 + k * 26, pz = z0 - 34; cyl(g, 0.08, 2.2, px, W.groundHeight(px, pz), pz, 0xc62828, 6); }
    }
    ring(g, cx, cz, 0xffd23f, 1.4);
    return boxes;
  } });
}
function buildJumps() {
  for (const j of JUMPS) {
    if (!j.door) continue;
    zone({ id: 'jump-' + j.id, x: j.door.x, z: j.door.z, near: 420, far: 620, build(g) {
      ring(g, j.door.x, j.door.z, 0xff9f1a, 1.1);
      return [];
    } });
  }
  for (const j of JUMPS) zone({ id: 'land-' + j.id, x: j.land.x, z: j.land.z, near: 900, far: 1100, build(g) {
    for (const [r, c] of [[3, 0xffd23f], [8, 0xff9f1a], [15, 0xff5a3a]]) ring(g, j.land.x, j.land.z, c, r);
    return [];
  } });
}

// ---------- each frame ----------
export function tick(dt) {
  if (!C || STORY) return;
  const me = C.me(), px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  tickZones(px, pz);
  bowl.tick(dt, me); hi.tick(dt, me); hall.tick(dt, me); drivein.tick(dt, me); pullRun = pull.tick(dt, me); fun.tick(dt, me); tbk.tick(dt, me);
  if (jump) jumpTick(me);
  near = C.busy() ? null : findNear(me);
}
function findNear(me) {
  if (me.dead || me.sky) return null;
  if (C.room()) return bowl.near(me) || hi.near(me) || hall.near(me) || fun.near(me) || tbk.near(me);
  if (me.veh) {
    const v = me.veh;
    if (v.T.boat && !me.seat && Math.abs(v.speed || 0) < 1.2) return { kind: 'boat' };
    if (Math.abs(v.speed || 0) < 1.5 && !me.seat) { const p = pull.near(me); if (p) return p; const d = drivein.near(me); if (d) return d; }
    return null;
  }
  const x = me.x, z = me.z;
  if (Math.hypot(x - GOLF.x, z - GOLF.z) < 3) return { kind: 'golf' };
  if (Math.hypot(x - TRAP.x, z - TRAP.z) < 3) return { kind: 'trap' };
  for (const j of JUMPS) if (j.door && Math.hypot(x - j.door.x, z - j.door.z) < 2.6) return { kind: 'jump', j };
  { const b = bowl.near(me) || hall.near(me) || cages.near(me) || fun.near(me); if (b) return b; }
  { const j = JUMPS[1], dx = x - j.top.x, dz = z - j.top.z; if (Math.hypot(dx, dz) < 70 && me.y > W.WATER_Y + 12 && !W.isLand(x, z)) return { kind: 'jump', j }; } // (on the I-74 deck, between the arches' feet)
  for (const f of FISH) if (Math.hypot(x - f.x, z - f.z) < 30 && facingWater(me)) return { kind: 'fish', f };
  return null;
}
function facingWater(me) {
  if (me.swim || !W.isLand(me.x, me.z)) return false;
  for (const d of [3, 5, 8]) { const x = me.x + Math.sin(me.h) * d, z = me.z + Math.cos(me.h) * d; if (!W.isLand(x, z)) return true; }
  return false;
}

export function hint() {
  if (!near) return '';
  switch (near.kind) {
    case 'fish': return 'Press <kbd>E</kbd> to fish';
    case 'boat': return 'Press <kbd>J</kbd> to fish';
    case 'golf': return 'Press <kbd>E</kbd> to play golf: three holes';
    case 'trap': return 'Press <kbd>E</kbd> to shoot trap: 25 clays';
    case 'jump': return `Press <kbd>E</kbd> to BASE jump off the ${near.j.n}`;
    default: return near.hint || '';
  }
}
// key presses: 'E' or 'J'. True when it was ours.
export function use(code) {
  if (!near || !C) return false;
  const k = near.kind, me = C.me();
  if (code === 'J') { if (k !== 'boat') return false; fish({ n: 'the river', spot: 'boat' }); return true; }
  if (code !== 'E') return false;
  if (k === 'fish') { fish(near.f); return true; }
  if (k === 'golf') { golf(); return true; }
  if (k === 'trap') { trap(); return true; }
  if (k === 'jump') { startJump(near.j, me); return true; }
  if (near.use) { near.use(); return true; }
  return false;
}
export const busy = () => !!(pullRun || jump || bowl.busy() || hall.busy() || fun.busy() || tbk.playing());
export const hands = () => tbk.hands(); // (a ball in your hands or at your feet: a click plays it, not a punch)
export const ballEvent = (e) => tbk.onEvent(e);

// ---------- fishing ----------
function fish(f) {
  minigame('fishing', { sub: `Upper Mississippi · ${f.n}`, spot: f.spot, night: (daySky.night || 0) > 0.5, done(fish) {
    const rec = record('fish:' + fish.name, fish.lb);
    if (rec && fish.lb > 5) C.feed(`🎣 New record ${fish.name.toLowerCase()}: ${fmtLb(fish.lb)}`);
    if (!fish.sell) return { pay: 0, rec };
    return { pay: payOut('fish', fish.lb * fish.price, `Sold a ${fish.name.toLowerCase()}`), rec };
  } });
}
// ---------- golf ----------
function golf() {
  minigame('golf', { holes: GOLF.holes, done(total, par) {
    const d = total - par, rec = record('golf', total, true);
    return { pay: payOut('golf', d <= -2 ? 400 : d === -1 ? 300 : d === 0 ? 200 : d <= 2 ? 100 : d <= 4 ? 40 : 0, `Golf: ${total} at Duck Creek`), rec };
  } });
}
// ---------- trap ----------
function trap() {
  minigame('trap', { done(hits) {
    const rec = record('trap', hits);
    return { pay: payOut('trap', tier(hits, [[25, 500], [22, 250], [18, 120], [14, 50]]), `Trap: ${hits} / 25`), rec };
  } });
}
export function bowlDone(score, frames = 10) { // (house prizes and the best game are for full games)
  if (frames !== 10) return {};
  const rec = record('bowl', score);
  return { pay: payOut('bowl', tier(score, [[300, 1000], [250, 600], [200, 300], [150, 150], [120, 60]]), `Bowling: ${score}`), rec };
}
export function batDone(score, n) { // (the round's average: feet a pitch, homers and fast pitches count for more; prizes from 10 pitches)
  const rec = record('bat', score);
  return { pay: payOut('bat', Math.round(tier(score, [[380, 400], [300, 250], [220, 120], [150, 50]]) * (n / 10) ** 0.5), `Batting cage: ${score}`), rec };
}
export function pullDone(feet, full) {
  const rec = record('pull', feet);
  const pay = payOut('pull', full ? 400 : tier(feet, [[250, 200], [200, 100], [150, 40]]), full ? `Tractor pull: FULL PULL` : `Tractor pull: ${feet} ft`);
  C.announce(full ? 'FULL PULL' : `${feet} FT`, `${rec ? 'New best · ' : ''}${pay ? '+' + money(pay) : 'Tractor pull'}`, '#ffd23f');
}

// ---------- BASE jumps ----------
function jumpTop(j) {
  const h = Math.atan2(j.land.x - j.top.x, j.land.z - j.top.z);
  if (j.id === 'i74') return { x: j.top.x, y: W.WATER_Y + 18 + 49, z: j.top.z, h }; // (the crown: about 160 ft over the deck)
  const roof = W.solidTopAt(j.top.x, j.top.z - 4);
  return { x: j.top.x, y: (Number.isFinite(roof) ? roof : W.groundHeight(j.top.x, j.top.z) + 80) + 1, z: j.top.z, h };
}
function startJump(j, me) {
  if (me.veh) return;
  C.fade(() => {
    const t = jumpTop(j);
    // off the edge on the landing ring's side, a step out from the wall
    const out = j.id === 'bank' ? 3 : 0, x = t.x + Math.sin(t.h) * out, z = t.z + Math.cos(t.h) * out;
    C.place(x, t.y, z, t.h);
    C.skydive(Math.sin(t.h) * 4, 0, Math.cos(t.h) * 4);
    jump = { j, t0: performance.now() };
    C.waypoint(j.land.x, j.land.z);
    C.announce('BASE JUMP', `${j.n} · land on the ring`, '#ff9f1a');
  });
}
function jumpTick(me) {
  if (me.dead || performance.now() - jump.t0 > 120000) { jump = null; return; }
}
// main.js: a skydive ended (soft = landed on your feet under the canopy)
export function landed(x, z, soft) {
  if (!jump || !C) return;
  const j = jump.j, d = Math.hypot(x - j.land.x, z - j.land.z); jump = null;
  C.clearWaypoint(j.land.x, j.land.z);
  if (!soft) { C.feed('Rough landing'); return; }
  const cash = d < 3 ? 300 : d < 8 ? 150 : d < 15 ? 60 : 0;
  const rec = d < 15 && record('jump:' + j.id, Math.round(d * 10) / 10, true);
  if (!cash) { C.feed(`Landed ${Math.round(d * 3.28)} ft from the ring`); return; }
  const pay = payOut('jump', cash, `BASE jump: ${Math.round(d * 3.28)} ft from the ring`);
  C.announce(d < 3 ? 'BULLSEYE' : 'ON TARGET', `${Math.round(d * 3.28)} ft from the middle${rec ? ' · new best' : ''}${pay ? ' · +' + money(pay) : ''}`, '#7cf29a');
}

// ---------- map blips ----------
export function blips() {
  if (!C || STORY) return [];
  const out = [];
  for (const f of FISH) out.push({ x: f.x, z: f.z, type: 'fish', name: `Fishing: ${f.n}` });
  out.push({ x: GOLF.x, z: GOLF.z, type: 'golf', name: GOLF.n });
  out.push({ x: TRAP.x, z: TRAP.z, type: 'trap', name: `Trap shooting: ${TRAP.n}` });
  for (const j of JUMPS) out.push({ x: j.door ? j.door.x : j.top.x, z: j.door ? j.door.z : j.top.z, type: 'jump', name: `BASE jump: ${j.n}` });
  out.push(...bowl.blips(), ...drivein.blips(), ...pull.blips(), ...hi.blips(), ...hall.blips(), ...cages.blips(), ...fun.blips(), ...tbk.blips());
  if (jump) out.push({ x: jump.j.land.x, z: jump.j.land.z, type: 'jump', name: 'Landing ring' });
  return out;
}
// the materials the scenery uses (main.js prewarmShaders)
export function warmMats() { return [...kitMats(), ...drivein.warmMats(), ...sportMats(), ...cages.warmMats(), ...tbk.warmMats()]; }
export { best, mat };

// ---------- the parachute item (bought at a gun counter; one jump, kept in the browser like the daily prizes) ----------
const CHUTE_KEY = () => skey('tat-chute');
export function chuteBought(on) { try { if (on) localStorage.setItem(CHUTE_KEY(), '1'); else localStorage.removeItem(CHUTE_KEY()); } catch (e) {} }
export function chuteOwned() { if (STORY) return false; try { return localStorage.getItem(CHUTE_KEY()) === '1'; } catch (e) { return false; } }
