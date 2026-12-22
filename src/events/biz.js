// Business jobs (biz.js starts them with forceEvent; weight 0, so they never come up on their own):
// - bizsell: the stock is loaded in a van by the business door. Drive it to a buyer across town before the time runs
//   out. Sometimes someone tips off the cops (2 stars as you set off), sometimes rivals are waiting at the drop
//   (deal with them, then park up). A wrecked or abandoned van loses the whole load.
// - bizsupply: a supply truck is parked somewhere across town (sometimes with a couple of guards). Steal it and bring it
//   to the business door.
// - bizseize: another player's loaded van or supply truck that you took (main.js sees v.cargo on the car you got into):
//   drive it to a fence across town for cash. The owner's job fails as soon as you drive off with it.
// - bizcourier: a phone business's errand (phonebiz.js): pick something up and drop it off, or deliver a car.
// Every leg says what to do on the mission line (it stays up until the next one), puts a blip on what you're after
// (the vehicle while you're not in it, then the drop-off) and sets the GPS waypoint there. The job vehicle is kept
// (v.keep, v.mission) until the job is over; it only fails if it's wrecked, or if you get out and leave it for good.
// biz.js hands the job over in bizJob.next: { kind, name, product, door: {x, z, name}, value, secure, done(ok) }.
import * as W from '../world.js';
import * as anim from '../anim.js';
import { V } from '../vehicles.js';
import { crime } from '../wanted.js';
import { provoke } from '../npc.js';
import { K, pick, rnd, chance, dP, lane, person, pose, live, beaten, car, carGone, mission, timer, fail, timeLeft, clearMission, shout, marker, dropMarker } from './kit.js';

export const bizJob = { next: null, active: null, ev: null, cancel: false };
const vDist = (v, p) => Math.hypot(v.x - p.x, v.z - p.z);
const wrecked = (v) => v.exploded || v.hp <= 0;
// no job drive is longer than 4 miles by road (Dain, 2026-12-15)
export const MAX_RUN = 6437;
// the drive from a to b in metres by road (straight line x 1.4 when the streets there aren't loaded yet)
export function roadLen(ax, az, bx, bz) {
  const r = W.route(ax, az, bx, bz);
  if (!r || r.length < 2) return Math.hypot(bx - ax, bz - az) * 1.4;
  let n = 0; for (let i = 1; i < r.length; i++) n += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
  return n;
}
// a sidewalk drop point r1..r2 m from (x, z), with a name to show (never more than MAX_RUN away by road)
// ok(s): an extra test for the spot (heist.js: same side of the river); maxRun: the longest drive by road
export function dropNear(x, z, r1, r2, ok = null, maxRun = MAX_RUN) {
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(r1, r2), s = W.sidewalkSpot({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, r: 80 });
    const d = s && Math.hypot(s.x - x, s.z - z);
    if (s && d > r1 * 0.7 && d < r2 * 1.4 && W.isLand(s.x, s.z) && !W.offMap(s.x, s.z) && !W.noGo(s.x, s.z) && (!ok || ok(s)) && roadLen(x, z, s.x, s.z) <= maxRun) { const [area, street] = W.areaAt(s.x, s.z); return { x: s.x, z: s.z, name: street ? `${street}, ${area}` : area }; }
  }
  return null;
}
// ---------- the objective: line, blip, waypoint ----------
const line = (ev, text) => { ev.line = text; mission(ev, text, 0); }; // (stays up until the next one)
// what you're after now: a vehicle (followed live) or a place (with a checkpoint)
function aim(ev, target, name, isVeh) {
  for (const m of [...ev.marks]) dropMarker(ev, m);
  ev.aim = { t: target, name, veh: isVeh };
  if (!isVeh) ev.mark = marker(ev, target.x, target.z, 0xffd23f, 3, 3);
  setWp(ev, target.x, target.z);
}
function setWp(ev, x, z) { ev.wp = { x, z }; K.ctx.waypoint?.(x, z); }
function clearWp(ev) { if (ev.wp) K.ctx.clearWaypoint?.(ev.wp.x, ev.wp.z); ev.wp = null; }
const blip = (ev) => (ev.aim && !ev.done ? [{ x: ev.aim.t.x, z: ev.aim.t.z, type: ev.aim.veh ? 'mveh' : 'mdrop', name: ev.aim.name }] : []);
// what's going on, for the Business site
export const jobInfo = () => { const ev = bizJob.ev; return ev && !ev.done ? { title: ev.label, line: (ev.line || '').replace(/[*#@]/g, ''), x: ev.aim?.t.x, z: ev.aim?.t.z } : null; };
// a job vehicle: kept until the job's over (no parked-car tidy-up, no abandoned-car sweep)
function jobCar(ev, ti, x, z, h, color) { const v = car(ev, ti, x, z, h, color); v.mission = true; return v; }

function finish(ev, ok, text) {
  const J = ev.J;
  clearWp(ev); ev.aim = null;
  for (const v of ev.cars) v.mission = false;
  if (ok) { ev.done = true; ev.ok = true; clearMission(ev); for (const v of [ev.truck, ev.van]) if (v && v.cargo) K.ctx.cargoOff?.(v); }
  else fail(ev, text);
  if (bizJob.ev === ev) bizJob.ev = null;
  if (!ev.paid) { ev.paid = true; J.done(ok); }
}
// the vehicle must stay in one piece; once you've had it, you can get out, but not leave it behind
// (back in: the objective comes back). Called each frame; false = the job's over.
function guard(ev, v, dt, what, goal) {
  if (bizJob.cancel) { bizJob.cancel = false; finish(ev, false, 'Job called off.'); return false; }
  if (K.P.dead) { finish(ev, false, 'You died. Job failed.'); return false; }
  if (carGone(v) || wrecked(v)) { finish(ev, false, `The ${what} was wrecked. ${ev.J.kind === 'sell' ? 'The whole load is gone.' : 'Job failed.'}`); return false; }
  const me = K.ctx.uid?.(); // another player drove off with it (they can sell it to a fence: bizseize)
  if (me && v.driver && v.driver !== me && K.P.veh !== v) { finish(ev, false, `Another player took the ${what}.`); return false; }
  if (!ev.got) return true;
  if (K.P.veh === v) {
    if (ev.out) { ev.out = false; ev.offT = 0; goal(); }
    return true;
  }
  if (!ev.out) { ev.out = true; line(ev, `Get back in the *${what}*`); aim(ev, v, `The ${what}`, true); }
  ev.offT = vDist(v, K.P) > 50 ? (ev.offT || 0) + dt : 0;
  if (ev.offT > 60 || vDist(v, K.P) > 500) { finish(ev, false, `You left the ${what} behind.`); return false; }
  return true;
}
// stopped (in it) near a drop-off. A door set back from the street (a strip-mall unit, a building in its own lot) counts
// from the road out front: the reach is the door's distance to the nearest road plus a margin (worked out once a place)
const reachOf = (p, r) => {
  if (p.reach === undefined) { const q = W.nearestEdge(p.x, p.z, 120); p.reach = q ? Math.min(60, Math.hypot(q.x - p.x, q.z - p.z) + 12) : 0; }
  return Math.max(r, p.reach);
};
const parked = (v, p, r = 12) => K.P.veh === v && vDist(v, p) < reachOf(p, r) && Math.abs(v.speed || 0) < 3;
const fill = (s, J, p, d) => s.replace('{pick}', p?.name || '').replace('{drop}', d?.name || '').replace('{name}', J.name);

// (cleanup calls end(): a job that ended any other way still reports back, so the next one can start)
function end(ev) {
  clearWp(ev);
  for (const v of ev.cars) v.mission = false;
  if (bizJob.ev === ev) bizJob.ev = null;
  if (ev.J && !ev.paid) { ev.paid = true; ev.J.done(false); }
}
const base = (ev, J, label) => { ev.J = J; ev.seen = true; ev.seenT = 0; ev.label = label; ev.keepAlive = true; ev.blip = () => blip(ev); bizJob.ev = ev; bizJob.cancel = false; };

export default [
  {
    id: 'bizsell', theme: 'biz', name: 'Sell run', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'sell') return false;
      const l = lane(4, 90, J.door) || lane(4, 180, J.door), drop = dropNear(J.door.x, J.door.z, 1200, 2600) || dropNear(J.door.x, J.door.z, 600, 1600);
      if (!l || !drop) return false;
      base(ev, J, 'Sell run'); ev.drop = drop; ev.x = l.kx; ev.z = l.kz;
      ev.what = J.what || 'van'; // (a crew business's job can bring its own vehicle and risk: crewbiz.js)
      ev.van = jobCar(ev, J.ti ?? V.VAN, l.kx, l.kz, l.h, 0x1c1d20);
      // what goes wrong (security makes both less likely)
      const r = Math.random(), k = J.secure ? 0.5 : 1;
      ev.risk = J.risk ?? (r < 0.22 * k ? 'cops' : r < 0.22 * k + 0.25 * k ? 'rivals' : '');
      line(ev, `Get in the *${ev.what}* outside the *${J.name}*`); aim(ev, ev.van, `The sell ${ev.what}`, true);
      ev.leg = () => { line(ev, `Deliver the *${J.product}* to the buyer on *${drop.name}*`); aim(ev, drop, `Buyer: ${drop.name}`, false); };
      return true;
    },
    update(ev, dt) {
      const v = ev.van;
      if (!guard(ev, v, dt, ev.what, ev.leg)) return;
      if (!ev.got) {
        if (K.P.veh !== v) return;
        ev.got = true; ev.legT = ev.t; ev.limit = ev.J.limit || 420;
        ev.leg();
        K.ctx.cargoOn?.(v, 'van', ev.J.product, Math.round(ev.J.value * 0.5));
        if (ev.risk === 'cops') { crime('tipoff', v.x, v.y || 0, v.z); setTimeout(() => { if (!ev.done) mission(ev, 'The police were tipped off. Lose them or reach the buyer.', 6); setTimeout(() => { if (!ev.done && !ev.out) mission(ev, ev.line, 0); }, 6500); }, 2500); }
        return;
      }
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Out of time. The buyer left.'); return; }
      const d = vDist(v, ev.drop);
      // rivals: they show up at the drop as you get close, and open up once you're there
      if (ev.risk === 'rivals' && !ev.rivals && d < 150) {
        ev.rivals = [];
        for (let i = 0; i < 3; i++) { const a = i * 2.1, w = person(ev, 'crook', ev.drop.x + Math.cos(a) * 6, ev.drop.z + Math.sin(a) * 6, a, null, chance(0.5) ? 1 : 0); w.temper = 'gunman'; pose(w, { smoke: chance(0.5) }); ev.rivals.push(w); }
      }
      if (ev.rivals && !ev.fight && d < 40) { ev.fight = true; for (const w of ev.rivals) { shout(w, ["That's our corner!", 'Nobody sells here but us!', 'Get him!']); provoke(w); } line(ev, '#Rivals# were waiting at the drop. Take them out, then park at the *buyer*.'); }
      if (ev.fight && ev.rivals.some((w) => !beaten(w))) return;
      if (parked(v, ev.drop)) finish(ev, true);
    },
  },
  {
    id: 'bizsupply', theme: 'biz', name: 'Supply run', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'supply') return false;
      // somewhere 700-1500 m from the door, the nearest of a few picks to you (a run asked for from across town)
      let l = null;
      const near = (c) => c && roadLen(c.kx, c.kz, J.door.x, J.door.z) <= MAX_RUN ? c : null;
      for (let i = 0; i < 6; i++) { const c = near(lane(700, 1500, J.door)); if (c && (!l || dP(c.kx, c.kz) < dP(l.kx, l.kz))) l = c; }
      l = l || near(lane(400, 1800, J.door)) || lane(250, 900, J.door);
      if (!l) return false;
      base(ev, J, 'Supply run'); ev.x = l.kx; ev.z = l.kz;
      ev.truck = jobCar(ev, pick([V.TRUCK, V.VAN, V.PICKUP]), l.kx, l.kz, l.h, 0xf2f2f0);
      if (chance(J.secure ? 0.25 : 0.5)) { // a couple of guards having a smoke by it
        ev.guards = [];
        for (const side of [1, -1]) { const w = person(ev, 'crook', l.kx - Math.cos(l.h) * 3 * side, l.kz + Math.sin(l.h) * 3 * side, l.h + Math.PI / 2, null); w.temper = 'gunman'; pose(w, { smoke: true }); ev.guards.push(w); }
      }
      const [area, street] = W.areaAt(l.kx, l.kz);
      line(ev, `Steal the *supply truck* parked on *${street ? `${street}, ${area}` : area}*`); aim(ev, ev.truck, 'The supply truck', true);
      ev.leg = () => { line(ev, `Deliver the supplies to the *${J.name}*`); aim(ev, J.door, J.name, false); };
      return true;
    },
    update(ev, dt) {
      const v = ev.truck;
      if (!guard(ev, v, dt, 'truck', ev.leg)) return;
      if (ev.guards && !ev.fight && dP(v.x, v.z) < 14) { ev.fight = true; for (const w of ev.guards) if (live(w)) { shout(w, ['Hey! Get away from the truck!', 'Wrong truck, buddy!']); provoke(w); } }
      if (!ev.got) {
        if (K.P.veh !== v) return;
        ev.got = true; ev.legT = ev.t; ev.limit = 480;
        crime('steal', v.x, v.y || 0, v.z); // (a witness or a cop might see it)
        ev.leg();
        K.ctx.cargoOn?.(v, 'truck', 'supplies', ev.J.fence || 1500);
        return;
      }
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Out of time. The supplies spoiled.'); return; }
      if (parked(v, ev.J.door, 16)) finish(ev, true);
    },
  },
  {
    // J: { kind: 'seize', v, what: 'van' | 'truck', load, owner, pay, done(ok) }
    id: 'bizseize', theme: 'biz', name: 'Stolen load', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'seize') return false;
      const v = J.v; if (carGone(v) || wrecked(v)) return false;
      const drop = dropNear(v.x, v.z, 900, 1800) || dropNear(v.x, v.z, 500, 1500);
      if (!drop) return false;
      base(ev, J, 'Stolen load'); ev.drop = drop; ev.x = v.x; ev.z = v.z; ev.truck = v; v.mission = true; v.keep = true;
      ev.got = true; ev.legT = ev.t; ev.limit = 480;
      ev.leg = () => { line(ev, `Take ${J.owner}'s *${J.load}* to the fence on *${drop.name}*`); aim(ev, drop, `Fence: ${drop.name}`, false); };
      ev.leg();
      return true;
    },
    update(ev, dt) {
      const v = ev.truck;
      if (!guard(ev, v, dt, ev.J.what, ev.leg)) return;
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Out of time. The fence left.'); return; }
      if (parked(v, ev.drop, 14)) { v.mission = false; finish(ev, true); }
    },
  },
  {
    // J: { kind: 'courier', name, title, what, pick (pick something up first), car (deliver a car), lines: [pick line, drop line], pay, done(ok) }
    // starter jobs (events/starter.js) also use: ti (the car to deliver), veh (a job vehicle you drive for the whole job,
    // e.g. a courier scooter) with vline (its line), tow (a broken-down car to hook with the job tow truck and tow to the
    // drop), dist: [min, max] m to the drop, limit (s from when you set off)
    id: 'bizcourier', theme: 'biz', name: 'Errand', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'courier') return false;
      const P = { x: K.P.x, z: K.P.z }, [r1, r2] = J.dist || [700, 1600];
      let from = null, jv = null;
      if (J.car || J.veh) { const l = lane(J.veh ? 10 : 60, J.veh ? 120 : 250, P) || lane(20, 400, P); if (!l) return false; jv = { x: l.kx, z: l.kz, h: l.h }; }
      if (J.car) from = jv;
      else if (J.tow) { // the broken-down car: in a lane a few hundred metres off, hazards on
        for (let i = 0; i < 6 && !from; i++) { const l = lane(300, 900, P); if (l && roadLen(P.x, P.z, l.kx, l.kz) <= MAX_RUN) { const [area, street] = W.areaAt(l.kx, l.kz); from = { x: l.kx, z: l.kz, h: l.h, name: street ? `${street}, ${area}` : area }; } }
        if (!from) return false;
      } else if (J.pick) { from = dropNear(P.x, P.z, 250, 800); if (!from) return false; }
      const drop = dropNear(from ? from.x : P.x, from ? from.z : P.z, r1, r2);
      if (!drop) return false;
      base(ev, J, J.title); ev.drop = drop; ev.from = from; ev.x = (from || P).x; ev.z = (from || P).z;
      ev.lim = J.limit || 420; ev.what = J.what || 'car';
      ev.leg = () => { line(ev, fill(J.lines[1], J, from, drop)); aim(ev, drop, drop.name, false); };
      if (J.tow) {
        ev.bc = car(ev, pick([V.SEDAN, V.HATCH, V.SUV, V.MINIVAN, V.PICKUP]), from.x, from.z, from.h); ev.bc.mission = true; ev.bc.alarmUntil = performance.now() / 1000 + 900; // (hazards on)
        ev.hookLeg = () => { line(ev, fill(J.lines[0], J, from, drop)); aim(ev, ev.bc, 'The broken-down car', true); };
      }
      if (J.car || J.veh) {
        ev.v = jobCar(ev, J.ti ?? J.veh ?? pick([V.SEDAN, V.MUSCLE, V.CLASSIC, V.SUV, V.PICKUP, V.COUPE]), jv.x, jv.z, jv.h);
        if (J.car) { line(ev, fill(J.lines[0], J, from, drop)); aim(ev, ev.v, 'The car to deliver', true); }
        else { line(ev, J.vline || `Get in the *${ev.what}*`); aim(ev, ev.v, `The ${ev.what}`, true); }
        // what comes after getting in: the drop (a car to deliver), the pick-up, or the car to tow
        ev.stage = () => (J.car || ev.picked ? ev.leg() : J.tow ? (ev.hooked ? ev.leg() : ev.hookLeg()) : J.pick ? (line(ev, fill(J.lines[0], J, from, drop)), aim(ev, from, `Pick up: ${from.name}`, false)) : ev.leg());
        if (J.veh && !J.pick && !J.tow) ev.picked = true;
      } else if (J.pick) { line(ev, fill(J.lines[0], J, from, drop)); aim(ev, from, `Pick up: ${from.name}`, false); }
      else { ev.got = true; ev.legT = 0; ev.limit = ev.lim; ev.leg(); }
      return true;
    },
    update(ev, dt) {
      const J = ev.J;
      if (ev.v) {
        if (!guard(ev, ev.v, dt, ev.what, () => ev.stage())) return;
        if (!ev.got) { if (K.P.veh === ev.v) { ev.got = true; ev.legT = ev.t; ev.limit = ev.lim; ev.stage(); } return; }
        if (J.tow) {
          if (carGone(ev.bc) || wrecked(ev.bc)) { finish(ev, false, 'The car you were towing was wrecked. Job failed.'); return; }
          const on = ev.v.load === ev.bc;
          if (on !== !!ev.hooked) { ev.hooked = on; if (K.P.veh === ev.v) { if (on) K.ctx.feed?.('Car hooked'); ev.stage(); } }
        } else if (J.veh && !ev.picked) {
          if (dP(ev.from.x, ev.from.z) < 7 && Math.abs(ev.v.speed || 0) < 3) { ev.picked = true; K.ctx.feed?.(`Picked up the ${J.pickWhat || 'parcel'}`); ev.stage(); }
        }
      } else {
        if (bizJob.cancel) { bizJob.cancel = false; finish(ev, false, 'Job called off.'); return; }
        if (K.P.dead) { finish(ev, false, 'You died. Job failed.'); return; }
        if (!ev.got) {
          if (dP(ev.from.x, ev.from.z) < 6 && (!K.P.veh || Math.abs(K.P.veh.speed || 0) < 3)) {
            ev.got = true; if (K.P.foot) anim.gest('pick'); ev.legT = ev.t; ev.limit = ev.lim;
            K.ctx.feed?.(`Picked up the ${J.what}`);
            ev.leg();
          }
          return;
        }
      }
      timer(ev, timeLeft(ev));
      if (timeLeft(ev) <= 0) { finish(ev, false, 'Out of time. The buyer left.'); return; }
      if (ev.v && ((J.tow && !ev.hooked) || (J.veh && !J.tow && !ev.picked))) return;
      const near = ev.v ? parked(ev.v, ev.drop, 12) : dP(ev.drop.x, ev.drop.z) < 7 && (!K.P.veh || Math.abs(K.P.veh.speed || 0) < 3);
      if (near) { if (!ev.v && K.P.foot) anim.gest('put'); finish(ev, true); }
    },
  },
];
