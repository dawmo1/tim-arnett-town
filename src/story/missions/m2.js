// Mission 2, Possum Problems (docs/story.md):
//  1. Gavin texts; a fade takes Flynn and his white Escape to Gavin's house, 525 H K Robinson Dr, Geneseo.
//  2. He finds the possum in the backyard and puts it down (a gun or his fists), and picks it up by the tail.
//  3. Lisa, his boss at GBC, pulls up: the warm possum, Dylon's shift, "Fuck off, Lisa", fired.
//  4. He drives home to 931 Robin Ct and walks in. Tim asks about his day; Flynn says Tae, Midwestern Iron.
//  5. Tim puts the news footage on (the pickup, the cops, the Segways) and goes off about the truck and the cans.
//  6. Flynn goes up to his room and plays "James Roodhouse Town 5" (screens.js) for a minute.
//  7. Tim comes in: he runs the coke out of United Cities High School, and wants Flynn as his Cocaine Cowboy.
// Dialogue is a placeholder for Dain to rewrite.
import * as THREE from 'three';
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { pointOnEdge } from '../../city/data.js';
import { floorAt } from '../../modelfloors.js';
import { car, marker, carGone, person, critter, stepCritter, text, textReply, drive, dropScripted, shout } from '../../events/kit.js';
import { HOME, DRIVEWAY, TIM_LOOK, LISA_LOOK, GAVIN_HOUSE, ESCAPE_COLOR, LISA_CAR } from '../cast.js';
import { tvFootage, roodhouse, screenMesh } from '../screens.js';
import * as cut from '../cutscene.js';
import { place as ownCar } from '../escape.js'; // (Flynn's own Escape: moved where the story needs it, never a new one)
import { BREEZE } from './m1.js';

const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;
const gy = (p) => p.y ?? W.groundHeight(p.x, p.z);
function onFace(p, dist = 2.6, side = 0.5, up = 1.6) {
  const [fx, fz] = fwd(p.h, dist), [sx, sz] = fwd(p.h + Math.PI / 2, side), y = gy(p) + up;
  return { cam: [p.x + fx + sx, y, p.z + fz + sz], look: [p.x, y - 0.05, p.z] };
}
function overShoulder(a, b, side = 0.55) {
  const h = Math.atan2(b.x - a.x, b.z - a.z), [bx, bz] = fwd(h, -1.4), [sx, sz] = fwd(h + Math.PI / 2, side);
  return { cam: [a.x + bx + sx, gy(a) + 1.75, a.z + bz + sz], look: [b.x, gy(b) + 1.55, b.z] };
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// A two-person talk (Dain, 2026-12-14: "it put the camera and the people in a bunch of different areas"): stage() stands
// Flynn a set distance from the other person (who stays put) on the line he came from, the two facing each other, and
// every line is shot over the listener's shoulder from the same side of the pair (the 180-degree rule), so the camera
// never lands inside or behind someone and doesn't flip sides between lines.
function stage(run, o, dist, from, yAt) {
  const me = run.ctx.me();
  let dx = from.x - o.x, dz = from.z - o.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const x = o.x + dx * dist, z = o.z + dz * dist;
  run.ctx.place(x, yAt(x, z), z, Math.atan2(o.x - x, o.z - z));
  o.h = Math.atan2(x - o.x, z - o.z);
  return { px: -dz, pz: dx }; // (the side of the pair every camera keeps to)
}
function ots(listener, speaker, P, side = 0.6, back = 0.95) {
  let ux = speaker.x - listener.x, uz = speaker.z - listener.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  return { cam: [listener.x - ux * back + P.px * side, gy(listener) + 1.68, listener.z - uz * back + P.pz * side], look: [speaker.x, gy(speaker) + 1.5, speaker.z] };
}
// 931 Robin Ct inside (assets/src/regions/geneseo/robin-ct.py, rebuilt 2026-12-14: ground floor 0.5 m up, upstairs 3.5 m up).
// Tim waits in the open living room (south of the foyer, his wall TV on the south wall behind him).
const LIVING = { x: 36316.62, z: 6349.15 }, HALL_UP = 3.5;
// Flynn's room is the blue-bed room upstairs at the front. His TV hangs on the north wall (the gaming chair faces it);
// the door is in the back (west) wall, where Tim comes in, a good 4 m from Flynn so the close-ups fit between them.
const ROOM = { x: 36316.52, z: 6344.45 }, TIM_UP = { x: 36314.52, z: 6348.35 };
const BASE = () => W.groundHeight(36322, 6344);
// each TV finds what's behind it (from `from`, along `dir`) and hangs just in front: the living room's sits on the cabinet
const LIV_TV = { from: [36316.61, 1.85, 6353.15], dir: [0, 1], fall: 6354.28, w: 1.6, ht: 0.9 };
const ROOM_TV = { from: [36316.52, HALL_UP + 1.55, 6343.95], dir: [0, -1], fall: 6342.34, w: 1.6, ht: 0.9 };
const inside = (p) => p.x > 36314.5 && p.x < 36318.85 && p.z > 6342.35 && p.z < 6354.15; // (living room + foyer)
// the house's floor under (x, z) near height up (scripted people stand on the map's ground unless told: npc.js floorY)
const floorY = (x, z, up) => { const g = W.groundHeight(x, z), f = floorAt(x, z, g + up + 0.3, 0.6); return f > g - 1 ? f : g + up; };
const OUTSIDE_GENESEO = (p) => p.x < 30000;

export default {
  id: 'm2',
  title: 'Possum Problems',
  // where the last mission left him (Breeze Market's lot); once he's out in Geneseo, by Gavin's house
  // (index.js gives every mission _me)
  get start() { const p = this._me?.(); return p && !OUTSIDE_GENESEO(p) ? { x: GAVIN_HOUSE.x + 6, z: GAVIN_HOUSE.z + 11 } : { x: BREEZE.x + 6, z: BREEZE.z + 9 }; },
  begin(run, cp) {
    const { ctx } = run, me = ctx.me();
    run.st = 'busy';
    if (cp === 'home' || cp === 'house') return resume(run, cp);
    if (!cp) textReply('Gavin', "possum's out RIGHT NOW. it's staring at me through the back door. hurry", [["omw. don't open the door", 'bro i wasnt gonna 😭'], ["it's a possum gavin. it's scared of you", "it hissed at me flynn. HISSED"]]);
    const curb = curbSpot();
    const go = async () => {
      if (Math.hypot(me.x - curb.x, me.z - curb.z) > 300) {
        ctx.fade(true);
        await new Promise((r) => setTimeout(r, 700));
        await ctx.teleport(curb.sx, curb.sz, curb.h + Math.PI / 2);
      }
      if (run.done) return;
      run.escape = ownCar(curb.x, curb.z, curb.h);
      run.possum = critter(run, 'possum', GAVIN_HOUSE.yard.x, GAVIN_HOUSE.yard.z); run.possum.hp = 1; run.ph = 0; run.home0 = { ...GAVIN_HOUSE.yard };
      ctx.fade(false);
      if (cp === 'possum') { ctx.camBehind(ctx.me().h); run.st = 'find'; run.line('Kill the #possum# in Gavin\'s backyard.'); return; }
      const g = W.groundHeight(GAVIN_HOUSE.x, GAVIN_HOUSE.z + 8);
      run.cut([
        { dur: 4.4, title: 'Possum Problems', cam: [GAVIN_HOUSE.x - 14, g + 5, GAVIN_HOUSE.z + 20], to: { cam: [GAVIN_HOUSE.x - 8, g + 3.5, GAVIN_HOUSE.z + 15] }, look: [GAVIN_HOUSE.x, g + 3, GAVIN_HOUSE.z + 6] },
        () => ({ dur: 3.6, ...onFace(ctx.me(), 2.6, 0.5), line: ['Flynn', "Gavin's place. Somewhere back there's a possum with a death wish."] }),
        { dur: 3.2, cam: [GAVIN_HOUSE.yard.x + 4, g + 1.2, GAVIN_HOUSE.yard.z + 4], look: [GAVIN_HOUSE.yard.x, W.groundHeight(GAVIN_HOUSE.yard.x, GAVIN_HOUSE.yard.z) + 0.2, GAVIN_HOUSE.yard.z], line: ['Flynn', 'Come here, you little trash cat.'] },
      ], () => { ctx.camBehind(ctx.me().h); run.checkpoint('possum'); run.st = 'find'; run.line('Kill the #possum# in Gavin\'s backyard.'); });
    };
    return go();
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), E = run.escape;
    if (run.possum) stepPossum(run, dt);
    if (run.st === 'busy') return;
    if (E && (carGone(E) || E.hp <= 0)) { run.fail('Your Escape was wrecked'); return; }
    switch (run.st) {
      case 'find':
        if (run.possum.dead) { run.st = 'pick'; run.line('Pick up the *possum*.'); }
        return;
      case 'pick':
        if (!me.veh && near(me, run.possum.x, run.possum.z, 1.4)) { carry(run, true); run.st = 'hold'; run.holdT = 0; }
        return;
      case 'hold':
        if ((run.holdT += dt) > 1.6) lisa(run);
        return;
      case 'drive':
        if (me.veh === E && run.out) { run.out = false; goHome(run); }
        else if (me.veh !== E && !run.out) { run.out = true; run.line('Get back in your *Escape*.'); }
        if (near(me.veh || me, DRIVEWAY.x, DRIVEWAY.z, 14) && (!me.veh || Math.abs(me.veh.speed) < 2)) {
          run.checkpoint('house');
          run.st = 'walkin'; if (run.dest) { run.drop(run.dest); run.dest = null; }
          run.door = marker(run, HOME.door.x + 0.9, HOME.door.z, 0xffd23f, 0.9, 2.2);
          run.line('Go inside.');
          spawnTim(run);
        }
        return;
      case 'walkin':
        if (!me.veh && inside(me)) { if (run.door) { run.drop(run.door); run.door = null; } talkTim(run); }
        return;
    }
  },
  // a bullet or a swing at the possum (index.js hooks, from main.js's fire() and meleeLand())
  shot(run, o, d, t) {
    const P = run.possum; if (!P || P.dead || run.st !== 'find') return false;
    const py = W.groundHeight(P.x, P.z) + 0.22, px = P.x - o.x, pyy = py - o.y, pz = P.z - o.z, k = px * d.x + pyy * d.y + pz * d.z;
    if (k < 0 || k > t + 0.3) return false;
    if (Math.hypot(px - d.x * k, pyy - d.y * k, pz - d.z * k) > 0.38) return false;
    killPossum(run); return true;
  },
  melee(run, x, z, fx, fz, r) {
    const P = run.possum; if (!P || P.dead || run.st !== 'find') return false;
    const dx = P.x - x, dz = P.z - z, dd = Math.hypot(dx, dz);
    if (dd > r + 0.5 || (dx * fx + dz * fz) / (dd || 1) < 0.2) return false;
    killPossum(run); return true;
  },
  end(run) { if (run.carried) carry(run, false); },
  blips(run) {
    const me = run.ctx.me(), E = run.escape, out = [], Y = '#ffd23f';
    if ((run.st === 'find') && run.possum) out.push({ x: run.possum.x, z: run.possum.z, type: null, color: '#e5484d', size: 4.5, label: '', name: 'Possum' });
    else if (run.st === 'pick' && run.possum) out.push({ x: run.possum.x, z: run.possum.z, type: null, color: Y, size: 4.5, label: '', name: 'Possum' });
    else if (run.st === 'drive' && E && me.veh !== E) out.push({ x: E.x, z: E.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: 'Your Escape' });
    else if (run.st === 'drive' || run.st === 'walkin') out.push({ x: HOME.door.x, z: HOME.door.z, type: null, color: Y, size: 6, label: '', name: HOME.name });
    return out;
  },
};

// starting again from a checkpoint (index.js, after a fail), behind the fade
async function resume(run, cp) {
  const { ctx } = run;
  if (cp === 'home') { // in the Escape at Gavin's kerb, heading home
    const c = curbSpot();
    await ctx.teleport(c.x, c.z, c.h); if (run.done) return;
    run.escape = ownCar(c.x, c.z, c.h);
    ctx.seat(run.escape);
    run.st = 'drive'; run.out = false; goHome(run);
    return;
  }
  // 'house': parked in the driveway, at the front door
  await ctx.teleport(HOME.door.x + 2.6, HOME.door.z, -Math.PI / 2); if (run.done) return;
  run.escape = ownCar(DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h);
  run.door = marker(run, HOME.door.x + 0.9, HOME.door.z, 0xffd23f, 0.9, 2.2);
  spawnTim(run);
  run.st = 'walkin'; run.line('Go inside.');
}

// the street in front of Gavin's house: where the Escape is parked, where Flynn stands, where Lisa pulls up
function curbSpot() {
  const q = W.nearestEdge(GAVIN_HOUSE.x, GAVIN_HOUSE.z + 9, 40);
  if (!q) return { x: GAVIN_HOUSE.x - 6, z: GAVIN_HOUSE.z + 14, h: Math.PI / 2, sx: GAVIN_HOUSE.x, sz: GAVIN_HOUSE.z + 9, q: null };
  // kerbside: 3 m off the centre line, on the house's side
  const side = Math.sign((GAVIN_HOUSE.x - q.x) * Math.cos(q.h) - (GAVIN_HOUSE.z - q.z) * Math.sin(q.h)) || 1, ox = Math.cos(q.h) * side, oz = -Math.sin(q.h) * side;
  const h = side > 0 ? q.h : q.h + Math.PI; // (parked the way the traffic on that side drives)
  return { x: q.x + ox * 3 - Math.sin(q.h) * 6, z: q.z + oz * 3 - Math.cos(q.h) * 6, h, sx: q.x + ox * 6.5, sz: q.z + oz * 6.5, q, side, ox, oz };
}

// the possum: noses round the yard, and scurries off when Flynn gets close
function stepPossum(run, dt) {
  const P = run.possum;
  if (P.dead) {
    if (run.carried) { hangFromHand(run); return; }
    if (run.flying) return; // (thrown at Lisa: the cut-scene moves it)
    { P.g.position.set(P.x, W.groundHeight(P.x, P.z) + 0.12, P.z); P.g.rotation.set(0, P.h, Math.PI / 2); }
    return;
  }
  const me = run.ctx.me(), d = Math.hypot(me.x - P.x, me.z - P.z), H = run.home0;
  let sp = 0.35;
  if (d < 5 && run.st === 'find') { sp = 2.6; run.ph = Math.atan2(P.x - me.x, P.z - me.z) + Math.sin(run.t * 2) * 0.6; }
  else if (Math.hypot(P.x - H.x, P.z - H.z) > 7) run.ph = Math.atan2(H.x - P.x, H.z - P.z);
  else if (Math.random() < dt * 0.4) run.ph += (Math.random() - 0.5) * 2;
  run.ph = stepCritter(P, run.ph, sp, dt);
  if (d < 6 && run.st === 'find' && (run.hissT = (run.hissT || 0) - dt) <= 0) { run.hissT = 3 + Math.random() * 2; run.ctx.feed?.('*hissssss*'); }
}
function killPossum(run) {
  const P = run.possum; P.dead = true;
  run.ctx.feed?.('The possum is down');
}
// by the tail, in his left hand (follows the hand's world position each frame: stepPossum)
function carry(run, on) {
  const me = run.ctx.me(), P = run.possum;
  if (!P) return;
  if (on) run.carried = true;
  else if (run.carried) { run.carried = false; P.x = me.x + Math.sin(me.h + 1.2) * 0.9; P.z = me.z + Math.cos(me.h + 1.2) * 0.9; }
}
const _v = new THREE.Vector3();
function hangFromHand(run) {
  const me = run.ctx.me(), P = run.possum, hand = me.ch?.bones?.handL;
  if (!hand) return;
  hand.getWorldPosition(_v);
  P.g.rotation.set(Math.PI / 2, me.h, 0, 'YXZ'); // nose down, tail up
  P.g.position.set(_v.x - Math.sin(me.h) * 0.22, _v.y - 0.66, _v.z - Math.cos(me.h) * 0.22); // (the tail's tip in his fist)
}

// Lisa pulls up along the street
function lisa(run) {
  const { ctx } = run, me = ctx.me(), c = curbSpot(), q = c.q;
  run.st = 'busy';
  let path = null;
  if (q) { const s0 = Math.max(0, q.s - 45 * (c.side > 0 ? 1 : -1)), s1 = q.s + 4 * (c.side > 0 ? 1 : -1); path = { e: q.e, s0, s1 }; }
  const at = (k) => { // a point k (0..1) along her approach, kerbside
    if (!path) return { x: c.x + 9, z: c.z, h: c.h };
    const p = pointOnEdge(path.e, path.s0 + (path.s1 - path.s0) * k);
    return { x: p.x + c.ox * 2.6, z: p.z + c.oz * 2.6, h: path.s1 > path.s0 ? p.h : p.h + Math.PI };
  };
  const a0 = at(0);
  run.lcar = car(run, V.CROSSOVER, a0.x, a0.z, a0.h, LISA_CAR); run.lcar.name = "Lisa's Equinox";
  const L = run.lcar, ease = (k) => 1 - (1 - k) * (1 - k);
  const g = W.groundHeight(me.x, me.z);
  // Flynn walks round to the front lawn with the possum while she pulls up
  const lawn = { x: c.sx, z: c.sz };
  // the arrival, from up on the lawn past where she stops, looking back down the street: Flynn and the possum on the
  // grass, the Equinox coming in to the kerb beyond him (the old camera sat at his knees, his legs across the frame)
  const a1 = at(1), ox = c.ox ?? 0, oz = c.oz ?? -1;
  let tx = a1.x - a0.x, tz = a1.z - a0.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const mid = [(lawn.x + a1.x) / 2, g + 1.1, (lawn.z + a1.z) / 2];
  run.cut([
    { dur: 4.6, fov: 44, cam: [a1.x + tx * 8 + ox * 8, g + 2.1, a1.z + tz * 8 + oz * 8], to: { cam: [a1.x + tx * 6.5 + ox * 6.5, g + 1.7, a1.z + tz * 6.5 + oz * 6.5] }, look: mid, each: (k) => {
      const p = at(ease(k)); L.x = p.x; L.z = p.z; L.h = p.h; L.speed = 0;
      const m = ctx.me(); if (Math.hypot(lawn.x - m.x, lawn.z - m.z) > 0.5) ctx.place(m.x + (lawn.x - m.x) * 0.08, W.groundHeight(m.x, m.z), m.z + (lawn.z - m.z) * 0.08, Math.atan2(L.x - m.x, L.z - m.z));
    }, at: () => { ctx.holster(); ctx.place(lawn.x, W.groundHeight(lawn.x, lawn.z), lawn.z, Math.atan2(L.x - lawn.x, L.z - lawn.z)); } },
    () => {
      const side = { x: L.x + Math.cos(L.h) * 1.6, z: L.z - Math.sin(L.h) * 1.6 };
      run.lisa = person(run, 'worker', side.x, side.z, Math.atan2(me.x - side.x, me.z - side.z), LISA_LOOK.slice());
      run.P = stage(run, run.lisa, 2.3, lawn, (x, z) => W.groundHeight(x, z)); // (Flynn on the lawn, 2.3 m from her)
      return { dur: 3.4, ...ots(ctx.me(), run.lisa, run.P), line: ['Lisa', 'Flynn? Is that... why are you holding a possum?'] };
    },
    () => ({ dur: 3.0, ...ots(run.lisa, me, run.P), line: ['Flynn', "It's Gavin's. Was Gavin's."] }),
    () => ({ dur: 3.2, ...ots(me, run.lisa, run.P, 0.5, 0.8), line: ['Lisa', "Is it... warm? It's still warm, isn't it."] }),
    () => ({ dur: 3.4, ...ots(me, run.lisa, run.P), line: ['Lisa', "You know what, never mind. I don't want to know."] }),
    () => ({ dur: 4.0, ...ots(me, run.lisa, run.P, 0.7, 1.1), line: ['Lisa', "Listen, I need you to cover Dylon's shift tonight. Dish pit, five to close."] }),
    () => ({ dur: 4.4, ...ots(run.lisa, me, run.P), line: ['Flynn', 'Dylon? Dylon is forty, Lisa. Why does he even work at GBC? Get a real job, man.'] }),
    () => ({ dur: 3.6, ...ots(me, run.lisa, run.P, 0.5, 0.8), line: ['Lisa', 'Stop complaining and help your coworkers for once.'] }),
    () => ({ dur: 2.4, ...ots(run.lisa, me, run.P, 0.5, 0.8), line: ['Flynn', 'Fuck off, Lisa.'] }),
    () => ({ dur: 2.8, ...ots(me, run.lisa, run.P), line: ['Lisa', "...You're fired. Don't come in tonight. Or ever."] }),
    () => ({ dur: 2.4, ...ots(run.lisa, me, run.P), line: ['Flynn', 'Sick.'] }),
    // and the possum goes at Lisa (Dain, 2026-12-13): wind-up, an arc across the lawn, square in the chest
    () => {
      const m = ctx.me(), Ls = run.lisa, h = Math.atan2(Ls.x - m.x, Ls.z - m.z), gy = W.groundHeight(m.x, m.z);
      const mx = (m.x + Ls.x) / 2, mz = (m.z + Ls.z) / 2, sx = Math.cos(h) * 4.2, sz = -Math.sin(h) * 4.2;
      return { dur: 2.2, cam: [mx + sx, gy + 1.5, mz + sz], to: { cam: [mx + sx * 0.85, gy + 1.4, mz + sz * 0.85] }, look: [mx, gy + 1.2, mz], line: ['Flynn', 'Hey, Lisa. Catch.'],
        at: () => ctx.throwAt(h),
        each: (k) => {
          const P = run.possum; if (!P) return;
          if (k < 0.3) return; // (the wind-up: still in his hand)
          if (run.carried) { run.carried = false; run.flying = true; run.from = { x: P.g.position.x, y: P.g.position.y + 0.5, z: P.g.position.z }; }
          const f = Math.min(1, (k - 0.3) / 0.45), F = run.from, ty = (Ls.y ?? gy) + 1.25;
          P.g.position.set(F.x + (Ls.x - F.x) * f, F.y + (ty - F.y) * f + Math.sin(f * Math.PI) * 1.4, F.z + (Ls.z - F.z) * f);
          P.g.rotation.set(f * 9, h, f * 6); // (tumbling)
          if (f >= 1 && !run.hitLisa) { run.hitLisa = true; shout(Ls, 'AAAAAH! FLYNN!', 2.6); }
        } };
    },
    () => ({ dur: 2.8, ...ots(me, run.lisa, run.P, 0.7, 1.1), at: () => { const P = run.possum; if (P) { P.x = run.lisa.x + 0.6; P.z = run.lisa.z + 0.4; run.flying = false; } }, line: ['Lisa', 'You just THREW A POSSUM AT ME?!'] }),
    () => ({ dur: 2.6, ...ots(run.lisa, me, run.P), line: ['Flynn', "Consider it my two weeks' notice."] }),
  ], () => {
    run.flying = false;
    carry(run, false);
    ctx.camBehind(ctx.me().h);
    run.checkpoint('home');
    run.st = 'drive'; run.out = true;
    run.line('Get in your *Escape*.');
    setTimeout(() => { // she gets back in and goes
      if (run.done) return;
      const w = run.lisa, i = run.people.indexOf(w);
      if (w && i >= 0) { run.people.splice(i, 1); if (w.mode === 'script') dropScripted(w); }
      run.lisa = null; drive(L, 25); // (off in a hurry, possum or no possum)
    }, 1200);
  });
}
function goHome(run) {
  const { ctx } = run;
  run.wp = { x: DRIVEWAY.x, z: DRIVEWAY.z }; ctx.waypoint(DRIVEWAY.x, DRIVEWAY.z);
  if (!run.dest) run.dest = marker(run, DRIVEWAY.x, DRIVEWAY.z, 0xffd23f, 3.5, 3);
  run.line('Drive home to *931 Robin Ct*.');
}
function tvs(run) { // the two screens the footage and the mock game play on
  if (run.tvs) return;
  const rc = new THREE.Raycaster(), b = BASE();
  rc.camera = run.ctx.camera || new THREE.PerspectiveCamera(); // (sprites in the scene need one to be hit-tested)
  run.tvs = [LIV_TV, ROOM_TV].map((t) => {
    const [fx, fy, fz] = t.from, [dx, dz] = t.dir;
    rc.set(new THREE.Vector3(fx, b + fy, fz), new THREE.Vector3(dx, 0, dz)); rc.far = 4;
    let hit = null;
    try { hit = rc.intersectObjects(run.ctx.scene.children, true).find((h) => h.object.isMesh && !h.object.isSkinnedMesh && !h.object.userData.tv); } catch (e) { console.warn('story tv', e); }
    const d = hit ? hit.distance - 0.035 : Math.abs(dx ? t.fall - fx : t.fall - fz) - 0.035;
    const m = screenMesh(t.w, t.ht); m.traverse((o) => { o.userData.tv = true; });
    m.position.set(fx + dx * d, b + fy, fz + dz * d); m.rotation.y = Math.atan2(-dx, -dz); // (the screen faces back along the ray)
    t.at = [m.position.x, m.position.y, m.position.z];
    run.ctx.scene.add(m); run.props.push(m); return m;
  });
}
function spawnTim(run) {
  tvs(run);
  if (run.tim) return;
  run.tim = person(run, 'dad', LIVING.x, LIVING.z, Math.atan2(HOME.door.x - LIVING.x, HOME.door.z - LIVING.z), TIM_LOOK.slice()); // (facing the front door)
  run.tim.floorY = floorY(LIVING.x, LIVING.z, 0.45);
}

// home: Tim, the footage, Flynn's room, the mock game, the talk
function talkTim(run) {
  const { ctx } = run, me = ctx.me(), T = run.tim;
  run.st = 'busy';
  const P = stage(run, T, 2.3, HOME.door, (x, z) => floorY(x, z, 0.45)); // (Flynn just in from the front door, 2.3 m from Tim)
  let stopTv = null;
  tvs(run);
  const tvOn = () => { stopTv = tvFootage({ world: true }); }, tvOff = () => { stopTv?.(); stopTv = null; };
  const [tx, ty, tz] = LIV_TV.at, [ux, uz] = LIV_TV.dir; // (dx: out from the screen, dz: to the side)
  const tv = (dx, dz, up, k) => { const ox = -ux * dx - uz * dz, oz = -uz * dx + ux * dz; return { cam: [tx + ox, ty + up, tz + oz], look: [tx, ty - 0.02, tz], to: { cam: [tx + ox * k, ty + up * k, tz + oz * k] }, raw: true }; };
  run.cut([
    () => ({ dur: 3.0, ...ots(me, T, P), at: () => ctx.holster(), line: ['Tim', "Hey, bud. What'd you get up to today?"] }),
    () => ({ dur: 3.4, ...ots(T, me, P), line: ['Flynn', 'Nothing. Hung out with Tae at Midwestern Iron.'] }),
    () => ({ dur: 3.2, ...ots(me, T, P, 0.5, 0.8), line: ['Tim', 'Midwestern Iron. Huh.'] }),
    () => ({ dur: 3.6, ...ots(me, T, P), at: tvOn, line: ['Tim', 'Funny. Because Quad 7 had a different idea.'] }),
    () => ({ dur: 4.4, ...tv(2.1, -0.5, 0.15, 0.62), line: ['Tim', "That's MY truck, Flynn. Outrunning half the Moline police."] }),
    () => ({ dur: 4.0, ...tv(1.25, 0.25, 0.05, 0.85), line: ['Tim', 'And SEGWAYS! You got chased by mall cops on Segways!'] }),
    () => ({ dur: 3.0, ...ots(T, me, P), line: ['Flynn', '...That could be anybody\'s truck.'] }),
    () => ({ dur: 3.4, ...tv(1.0, -0.15, 0.0, 0.8), line: ['Tim', "It's got my bumper sticker on it, Flynn!"] }),
    () => ({ dur: 4.2, ...ots(me, T, P, 0.5, 0.8), at: tvOff, line: ['Tim', "And don't think I didn't find the energy drink cans under your bed. And the Zyn. The ZYN, Flynn!"] }),
    () => ({ dur: 3.0, ...ots(T, me, P), line: ['Flynn', "Whatever. I'm going to my room."] }),
  ], () => {
    tvOff();
    ctx.fade(true);
    setTimeout(async () => {
      if (run.done) return;
      const y = BASE() + HALL_UP, [sx, sy, sz] = ROOM_TV.at;
      ctx.place(ROOM.x, y, ROOM.z, Math.PI); // (facing the TV over the dresser)
      ctx.fade(false);
      const over = [ROOM.x + 0.5, y + 1.85, ROOM.z + 0.8], scr = [sx, sy - 0.03, sz];
      run.cut([
        { dur: 2.4, cam: [ROOM.x + 1.6, y + 1.5, ROOM.z - 0.3], look: [ROOM.x - 0.2, y + 1.25, ROOM.z - 0.5], to: { cam: [ROOM.x + 1.3, y + 1.55, ROOM.z + 0.1] }, raw: true, line: ['Flynn', 'James Roodhouse Town 5. Finally.'] },
        { dur: 1.6, cam: [ROOM.x + 1.0, y + 1.8, ROOM.z + 1.1], look: scr, to: { cam: over }, raw: true },
      ], async () => {
        ctx.lock();
        // (Dain, 2026-12-14: Flynn holds a controller and reacts to the game, and the camera sits far enough back to show him)
        const pad = { lean: 0, react: null, rt: 0 }; ctx.gamePad?.(pad);
        const back = [ROOM.x + 0.62, y + 1.98, ROOM.z + 1.35]; // (just over the gaming chair's back)
        cut.hold(back, scr); // (Flynn's shoulders and hands in the corner, the TV filling the rest)
        run.line('Play *James Roodhouse Town 5*.', 2);
        const tick = setInterval(() => { pad.rt = Math.max(0, pad.rt - 0.05); if (pad.rt <= 0) pad.react = null; }, 50);
        run.score = await roodhouse(60, { world: true, steer: (x) => { pad.lean += (x - pad.lean) * 0.25; },
          react: (r) => { pad.react = r; pad.rt = r === 'fail' ? 1.4 : 0.8; if (r === 'fail') cut.sub('Flynn', pick(['NO! Come on!', 'Are you kidding me?!', 'That is SO cheap!']), 1.8); else if (r === 'cash' && Math.random() < 0.4) cut.sub('Flynn', pick(["Let's GO!", 'Easy money.', 'Too easy.']), 1.4); } });
        clearInterval(tick); ctx.gamePad?.(null);
        cut.hold(null);
        if (run.done) return;
        reveal(run, y);
      });
    }, 800);
  });
}
function reveal(run, y) {
  const { ctx } = run, me = ctx.me();
  // Tim in the doorway behind him
  const T = run.tim;
  if (T) { T.x = TIM_UP.x; T.z = TIM_UP.z; T.y = T.floorY = me.y; T.h = Math.atan2(me.x - T.x, me.z - T.z); } // (Tim on Flynn's floor: a floor search there can land on the bed)
  me.h = T ? Math.atan2(T.x - me.x, T.z - me.z) : me.h;
  // (the same side of the pair for every line: ots / the 180-degree rule)
  const P = T ? (() => { let dx = T.x - me.x, dz = T.z - me.z; const d = Math.hypot(dx, dz) || 1; return { px: -dz / d, pz: dx / d }; })() : null;
  // (they stand 4.4 m apart: a longer lens brings each of them up to a size you can read, the listener's shoulder at the edge)
  const say = (who, line, dur, cam) => () => ({ dur, fov: 38, ...(cam ? cam() : !T ? onFace(me, 2.0, -0.4) : who === 'Tim' ? ots(me, T, P, 0.4, 1.05) : ots(T, me, P, 0.4, 1.05)), line: [who, line] });
  run.cut([
    say('Tim', 'Put the controller down. We need to talk.', 3.2),
    say('Flynn', "I'm literally about to beat my high score.", 3.0),
    say('Tim', "That cologne job. The truck. The mall cops. Stupid. But you got away with it.", 4.2),
    say('Tim', "Truth is, I'm not just a guy with a truck. I run the coke out of United Cities High School.", 4.8),
    say('Flynn', 'You WHAT?', 2.2),
    say('Tim', 'Every brick that moves through the Quad Cities goes through that school. And I need someone on the road.', 4.8),
    say('Tim', "So. How'd you like to be my Cocaine Cowboy?", 3.6),
    say('Flynn', '...Do I get to keep the truck?', 2.8),
    say('Tim', 'You get to keep your Escape. Keep your phone on. I\'ll text you.', 3.6),
  ], () => { ctx.camBehind(me.h); run.st = 'busy'; run.pass('Possum Problems'); });
}

// ---------- freeplay: James Roodhouse Town 5 again (Dain, 2026-12-14: "let people go back to Flynn's TV and play it") ----------
// Once Mission 2 is done: stand in front of the TV in Flynn's room (where the mission put him) and press E. The same
// game, two minutes, Flynn in the gaming chair with the controller; Esc quits. Story index.js asks hint() / use().
let free = null; // { tv, stop }
const atTv = (me) => !me.veh && Math.hypot(me.x - ROOM.x, me.z - ROOM.z) < 1.1 && Math.abs(me.y - (BASE() + HALL_UP)) < 1.2;
export function tvHint(me) { return !free && atTv(me) ? 'Press <kbd>E</kbd> to play James Roodhouse Town 5' : ''; }
export function tvPlay(ctx) {
  const me = ctx.me();
  if (free || !atTv(me)) return false;
  const run = { ctx, props: [] };
  tvs(run);
  free = run;
  const y = BASE() + HALL_UP, [sx, sy, sz] = ROOM_TV.at, scr = [sx, sy - 0.03, sz];
  ctx.place(ROOM.x, y, ROOM.z, Math.PI);
  ctx.holster?.(); ctx.lock();
  const pad = { lean: 0, react: null, rt: 0 }; ctx.gamePad?.(pad);
  cut.hold([ROOM.x + 0.62, y + 1.98, ROOM.z + 1.35], scr);
  const tick = setInterval(() => { pad.rt = Math.max(0, pad.rt - 0.05); if (pad.rt <= 0) pad.react = null; }, 50);
  roodhouse(120, { world: true, steer: (x) => { pad.lean += (x - pad.lean) * 0.25; },
    react: (r) => { pad.react = r; pad.rt = r === 'fail' ? 1.4 : 0.8; if (r === 'fail' && Math.random() < 0.6) cut.sub('Flynn', pick(['NO! Come on!', 'Are you kidding me?!', 'That is SO cheap!', 'This game is RIGGED.']), 1.8); else if (r === 'cash' && Math.random() < 0.3) cut.sub('Flynn', pick(["Let's GO!", 'Easy money.', 'Too easy.']), 1.4); } })
    .then((cash) => { if (cash > 0) ctx.feed?.(`James Roodhouse Town 5: $${cash.toLocaleString()} (fake money)`); })
    .finally(() => {
      clearInterval(tick); ctx.gamePad?.(null); cut.hold(null);
      for (const m of run.props) { m.parent?.remove(m); m.traverse?.((o) => { o.geometry?.dispose?.(); }); }
      ctx.camBehind?.(Math.PI);
      free = null;
    });
  return true;
}
export const tvBusy = () => !!free;
// (Mission 4 and later scenes in the house use the same spots and the same two-person staging)
export { LIVING, ROOM, BASE, HALL_UP, LIV_TV, stage, ots, floorY, onFace };
