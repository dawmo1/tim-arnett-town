// Career shifts (Phase 10, ACT-23) that had no side job of their own: the tow truck (hook up a broken-down car, haul it to
// the yard) and the delivery van (parcels to doors around town). Started like the other side jobs with J in the vehicle
// or by clocking in at a depot (src/careers.js); the taxi and paramedic careers use jobs.js's 'taxi' and 'ambulance'.
import { V } from '../vehicles.js';
import { K, pick, rnd, dP, money, lane, destination, car, hazards, marker, dropMarker, mission, timer, win, fail, goal, timeLeft, text, W } from './kit.js';
import { yardOf } from '../careers.js';

const inA = (c, f) => !!c.veh && f(c.veh.T, c.veh);
const STALLS = [V.SEDAN, V.HATCH, V.SUV, V.PICKUP, V.COUPE, V.SEDAN, V.VAN].filter((t) => t != null);
const PARCELS = ['a box of auto parts', 'a mattress in a box', 'three cases of seed corn', 'a mystery package', 'a crate of vinyl records', 'a new grill', 'office paper, a pallet of it', 'a guitar amp', 'twelve pounds of jerky'];

export default [
  {
    id: 'towcall', theme: 'job', name: 'Tow call', job: 'Tow job', trigger: (c) => inA(c, (T) => T.cabbed === 'tow'),
    variants: [{ why: 'Dead battery', cash: 140 }, { why: 'Flat tire on the shoulder', cash: 150 }, { why: 'Blown engine', cash: 180 }, { why: 'Out of gas, again', cash: 130 }, { why: 'Parked in a fire lane', cash: 160 }],
    start(ev) {
      const p = lane(120, 380); if (!p) return false;
      const ti = pick(STALLS);
      ev.car = car(ev, ti, p.kx, p.kz, p.h); ev.car.hp = Math.min(ev.car.hp, ev.car.T.hp * 0.5); hazards(ev.car, 900);
      ev.car.needsHotwire = false; ev.car.stalled = true;
      ev.yard = yardOf(p.x, p.z);
      ev.mk = marker(ev, p.x, p.z, 0xff9f1a, 3, 3);
      ev.x = p.x; ev.z = p.z; ev.goal = `${ev.V.why}. Back up to the *broken-down ${ev.car.T.name.toLowerCase()}* and hook it.`;
      ev.limit = 240; ev.legT = 0;
      return true;
    },
    update(ev, dt) {
      const v = ev.car, me = K.P.veh;
      if (!v || v.exploded || !K.ctx.vehicles().includes(v)) return fail(ev, 'The car is gone.');
      if (!ev.hooked) {
        timer(ev, timeLeft(ev));
        if (me && me.load === v) { ev.hooked = true; dropMarker(ev, ev.mk); goal(ev, ev.yard, `Haul it to *${ev.yard.name}*.`, dP(ev.yard.x, ev.yard.z) * 1.4 / 12 + 45); }
        else if (timeLeft(ev) < 0) return fail(ev, 'Another truck got the call.');
        return;
      }
      timer(ev, timeLeft(ev));
      if (!me || me.load !== v) { ev.offT = (ev.offT || 0) + dt; if (ev.offT > 15) return fail(ev, 'You dropped the tow.'); return; }
      ev.offT = 0;
      if (Math.hypot(me.x - ev.yard.x, me.z - ev.yard.z) < 18 && Math.abs(me.speed || 0) < 2) {
        K.ctx.dropLoad?.(me);
        setTimeout(() => K.ctx.remove?.(v), 1500);
        const late = timeLeft(ev) < 0;
        return win(ev, late ? ev.V.cash * 0.6 : ev.V.cash + Math.max(0, Math.round(timeLeft(ev) * 0.5)), late ? `${v.T.name} towed in, late` : `${v.T.name} towed to the yard`, 'TOWED');
      }
    },
  },
  {
    id: 'vandrop', theme: 'job', name: 'Delivery', job: 'Delivery job', trigger: (c) => inA(c, (T, v) => !!T.van || v.ti === V.PARCEL),
    variants: PARCELS.map((what, i) => ({ what, cash: 55 + (i % 4) * 10 })),
    start(ev) {
      ev.to = destination(300, 1100); if (!ev.to) return false;
      ev.job = true;
      goal(ev, ev.to, `Deliver *${ev.V.what}* to ${ev.to.name}.`, dP(ev.to.x, ev.to.z) * 1.35 / 12 + 25);
      ev.x = ev.to.x; ev.z = ev.to.z; ev.goal = `Deliver *${ev.V.what}* to ${ev.to.name}.`;
      return true;
    },
    update(ev, dt) {
      const P = K.P;
      timer(ev, timeLeft(ev));
      if (dP(ev.to.x, ev.to.z) < 10 && P.speed < 2.5 && P.veh) {
        const t = timeLeft(ev), bonus = Math.max(0, Math.round(t * 0.6));
        if (Math.random() < 0.15) text('Parcel Pilot dispatch', t > 0 ? 'Right on time. The customer left you five stars.' : 'Late again. The customer noticed.');
        return win(ev, ev.V.cash + bonus, t > 0 ? `Parcel delivered, $${bonus} on-time bonus` : 'Parcel delivered late', 'DELIVERED');
      }
      if (timeLeft(ev) < -40) return fail(ev, 'The customer cancelled.');
      if (!P.veh || !(P.veh.T.van || P.veh.ti === V.PARCEL)) { ev.offT = (ev.offT || 0) + dt; if (ev.offT > 12) fail(ev, 'You left the van.'); } else ev.offT = 0;
    },
  },
];
void rnd; void money; void W; void mission;
