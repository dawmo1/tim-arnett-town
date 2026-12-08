// Business jobs (biz.js starts them with forceEvent; weight 0, so they never come up on their own):
// - bizsell: the stock is loaded in a van by the business door. Drive it to a buyer across town before the time runs
//   out. Sometimes someone tips off the cops (2 stars as you set off), sometimes rivals are waiting at the drop
//   (deal with them, then park up). A wrecked or abandoned van loses the whole load.
// - bizsupply: a supply truck is parked somewhere across town (sometimes with a couple of guards). Steal it and bring it
//   to the business door.
// biz.js hands the job over in bizJob.next: { kind, name, product, door: {x, z, name}, value, secure, done(ok) }.
import * as W from '../world.js';
import { V } from '../vehicles.js';
import { crime } from '../wanted.js';
import { provoke } from '../npc.js';
import { K, pick, rnd, chance, dP, lane, person, pose, live, beaten, car, carGone, mission, timer, fail, goal, timeLeft, clearMission, shout } from './kit.js';

export const bizJob = { next: null, active: null };
const vDist = (v, p) => Math.hypot(v.x - p.x, v.z - p.z);
const wrecked = (v) => carGone(v) || v.exploded || v.hp <= 0;
// a sidewalk drop point r1..r2 m from (x, z), with a name to show
function dropNear(x, z, r1, r2) {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(r1, r2), s = W.sidewalkSpot({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, r: 80 });
    if (s && Math.hypot(s.x - x, s.z - z) > r1 * 0.7 && W.isLand(s.x, s.z)) { const [area, street] = W.areaAt(s.x, s.z); return { x: s.x, z: s.z, name: street ? `${street}, ${area}` : area }; }
  }
  return null;
}
function finish(ev, ok, text) {
  const J = ev.J;
  if (ok) { ev.done = true; ev.ok = true; clearMission(ev); }
  else fail(ev, text);
  if (!ev.paid) { ev.paid = true; J.done(ok); }
}
// the van / truck must stay in one piece, and you can't wander off from it for long
function guard(ev, v, dt, what) {
  if (wrecked(v)) { finish(ev, false, `The ${what} was wrecked. ${ev.J.kind === 'sell' ? 'The whole load is gone.' : 'No supplies this time.'}`); return false; }
  ev.offT = K.P.veh !== v && vDist(v, K.P) > 60 ? (ev.offT || 0) + dt : 0;
  if (ev.offT > 45 || (ev.got && vDist(v, K.P) > 400)) { finish(ev, false, `You left the ${what} behind.`); return false; }
  if (K.P.dead) { finish(ev, false, ''); return false; }
  return true;
}
const parked = (v, p, r = 12) => K.P.veh === v && vDist(v, p) < r && Math.abs(v.speed || 0) < 3;

// (cleanup calls end(): a job that ended any other way still reports back, so the next one can start)
function end(ev) { if (ev.J && !ev.paid) { ev.paid = true; ev.J.done(false); } }

export default [
  {
    id: 'bizsell', theme: 'biz', name: 'Sell run', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'sell') return false;
      const l = lane(4, 90, J.door) || lane(4, 180, J.door), drop = dropNear(J.door.x, J.door.z, 1200, 2600);
      if (!l || !drop) return false;
      ev.J = J; ev.drop = drop; ev.seen = true; ev.seenT = 0; ev.x = l.kx; ev.z = l.kz; ev.label = 'Sell run';
      ev.van = car(ev, V.VAN, l.kx, l.kz, l.h, 0x1c1d20);
      // what goes wrong (security makes both less likely)
      const r = Math.random(), k = J.secure ? 0.5 : 1;
      ev.risk = r < 0.22 * k ? 'cops' : r < 0.22 * k + 0.25 * k ? 'rivals' : '';
      goal(ev, { x: l.kx, z: l.kz, name: 'the van' }, `Get in the *van* outside the *${J.name}*`);
      return true;
    },
    update(ev, dt) {
      const v = ev.van;
      if (!guard(ev, v, dt, 'van')) return;
      if (!ev.got) {
        if (K.P.veh !== v) return;
        ev.got = true;
        goal(ev, ev.drop, `Deliver the *${ev.J.product}* to the buyer on *${ev.drop.name}*`, 420);
        if (ev.risk === 'cops') { crime('tipoff', v.x, v.y || 0, v.z); setTimeout(() => mission(ev, 'Someone tipped off the cops. Lose them or just get there.', 6), 2500); }
        return;
      }
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Too slow. The buyer walked.'); return; }
      const d = vDist(v, ev.drop);
      // rivals: they show up at the drop as you get close, and open up once you're there
      if (ev.risk === 'rivals' && !ev.rivals && d < 150) {
        ev.rivals = [];
        for (let i = 0; i < 3; i++) { const a = i * 2.1, w = person(ev, 'crook', ev.drop.x + Math.cos(a) * 6, ev.drop.z + Math.sin(a) * 6, a, null, chance(0.5) ? 1 : 0); w.temper = 'gunman'; pose(w, { smoke: chance(0.5) }); ev.rivals.push(w); }
      }
      if (ev.rivals && !ev.fight && d < 40) { ev.fight = true; for (const w of ev.rivals) { shout(w, ["That's our corner!", 'Nobody sells here but us!', 'Get him!']); provoke(w); } mission(ev, '#Rivals# were waiting at the drop. Take them out, then park up.', 8); }
      if (ev.fight && ev.rivals.some((w) => !beaten(w))) return;
      if (parked(v, ev.drop)) finish(ev, true);
    },
  },
  {
    id: 'bizsupply', theme: 'biz', name: 'Supply run', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'supply') return false;
      const l = lane(700, 1500, J.door) || lane(400, 1800, J.door);
      if (!l) return false;
      ev.J = J; ev.seen = true; ev.seenT = 0; ev.x = l.kx; ev.z = l.kz; ev.label = 'Supply run';
      ev.truck = car(ev, pick([V.TRUCK, V.VAN, V.PICKUP]), l.kx, l.kz, l.h, 0xf2f2f0);
      if (chance(J.secure ? 0.25 : 0.5)) { // a couple of guards having a smoke by it
        ev.guards = [];
        for (const side of [1, -1]) { const w = person(ev, 'crook', l.kx - Math.cos(l.h) * 3 * side, l.kz + Math.sin(l.h) * 3 * side, l.h + Math.PI / 2, null); w.temper = 'gunman'; pose(w, { smoke: true }); ev.guards.push(w); }
      }
      goal(ev, { x: l.kx, z: l.kz, name: 'the supply truck' }, `Steal the *supply truck* for the *${J.name}*`);
      return true;
    },
    update(ev, dt) {
      const v = ev.truck;
      if (!guard(ev, v, dt, 'truck')) return;
      if (ev.guards && !ev.fight && dP(v.x, v.z) < 14) { ev.fight = true; for (const w of ev.guards) if (live(w)) { shout(w, ['Hey! Get away from the truck!', 'Wrong truck, buddy!']); provoke(w); } }
      if (!ev.got) {
        if (K.P.veh !== v) return;
        ev.got = true;
        crime('steal', v.x, v.y || 0, v.z); // (a witness or a cop might see it)
        goal(ev, ev.J.door, `Bring the supplies to the *${ev.J.name}*`, 480);
        return;
      }
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Too slow. The supplies went bad.'); return; }
      if (parked(v, ev.J.door, 16)) finish(ev, true);
    },
  },
];
