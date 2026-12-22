// Work out of Quad Cities International (src/careers.js depots, src/airport): air freight to Davenport Municipal and back in
// a light plane, charter passengers in a business jet, and bags between the terminal and the gates on a tug. Clocked into
// at the airport, or started with J in the right aircraft like any other side job.
import { K, pick, dP, goal, timer, win, fail, timeLeft, text } from './kit.js';
import { STANDS } from '../airport/layout.js';

const inA = (c, f) => !!c.veh && f(c.veh.T);
const MLI = { x: 5838, z: 8882, name: 'the south ramp at Quad City International' }, DVN = { x: -548, z: -9868, name: 'the ramp at Davenport Municipal' };
const near = () => (dP(MLI.x, MLI.z) < dP(DVN.x, DVN.z) ? MLI : DVN);
const down = (v) => !(v.air > 0) && Math.abs(v.speed || 0) < 2;
const LOADS = ['pontoon boat parts', 'a pallet of pizza dough', 'somebody’s wedding cake', 'overnight mail', 'four crates of live crickets', 'a tractor gearbox', 'blood for the hospital', 'hockey equipment that smells like it'];
const FARES = ['a corn futures trader', 'two tractor executives', 'a minor league coach', 'a wedding band, late already', 'a lawyer who bills by the minute', 'a retired riverboat captain'];

function flight(ev, T) { // T: { load, where, late, done }
  const at = near(), to = at === MLI ? DVN : MLI; ev.to = to; ev.hp0 = K.P.veh?.hp; ev.job = true; ev.keepAlive = true; ev.x = K.P.x; ev.z = K.P.z;
  if (dP(at.x, at.z) > 130) { ev.leg = 0; ev.at = at; goal(ev, at, `Park on *${at.name}* to ${T.load}.`, 0); } else { ev.leg = 1; ev.at = at; ev.hold = 0; goal(ev, at, `Hold still on the ramp: ${T.load}.`, 0); }
  return true;
}
function fly(ev, dt, ok, T) {
  const v = K.P.veh; if (!v || !ok(v.T)) { ev.offT = (ev.offT || 0) + dt; if (ev.offT > 40) fail(ev, 'You left the aircraft.'); return; } ev.offT = 0; ev.x = K.P.x; ev.z = K.P.z;
  if (ev.leg === 0) { if (dP(ev.at.x, ev.at.z) < 70 && down(v)) { ev.leg = 1; ev.hold = 0; } return; }
  if (ev.leg === 1) {
    if (dP(ev.at.x, ev.at.z) > 160) return fail(ev, 'You left without them.'); if (down(v)) ev.hold += dt; else ev.hold = 0;
    if (ev.hold > 4) { ev.leg = 2; ev.hp0 = v.hp; ev.worst = 0; goal(ev, ev.to, T.go(ev), 520); } return;
  }
  timer(ev, timeLeft(ev)); if (v.landed > 0) ev.worst = Math.max(ev.worst, v.landed);
  if (dP(ev.to.x, ev.to.z) < 90 && down(v)) return T.done(ev, v, timeLeft(ev)); if (timeLeft(ev) < -120) fail(ev, 'Far too late.');
}
const BAGS = { x: 5917, z: 7893 }; // the bag room's doors on the ramp

export default [
  {
    id: 'aircargo', theme: 'job', name: 'Air freight', job: 'Air freight job', trigger: (c) => inA(c, (T) => T.plane && !T.liner && !T.jet),
    variants: LOADS.map((what, i) => ({ what, cash: 420 + (i % 4) * 30 })),
    start(ev) { return flight(ev, { load: `load ${ev.V.what}` }); },
    update(ev, dt) { fly(ev, dt, (T) => T.plane && !T.jet, { go: (e) => `Fly *${e.V.what}* to ${e.to.name}.`, done: (e, v, t) => { const b = Math.max(0, Math.round(t * 0.5)), cut = v.hp < e.hp0 * 0.7 ? 0.6 : 1; if (Math.random() < 0.15) text('Parcel Pilot dispatch', cut < 1 ? 'It arrived. In more pieces than we sent.' : 'Freight received. Nothing leaked. Nice.'); win(e, (e.V.cash + b) * cut, cut < 1 ? 'Freight delivered, damaged' : `Freight delivered, $${b} on-time bonus`, 'DELIVERED'); } }); },
  },
  {
    id: 'charter', theme: 'job', name: 'Charter', job: 'Charter pilot job', trigger: (c) => inA(c, (T) => !!T.liner),
    variants: FARES.map((who, i) => ({ who, cash: 520 + (i % 3) * 50 })),
    start(ev) { return flight(ev, { load: `pick up ${ev.V.who}` }); },
    update(ev, dt) { fly(ev, dt, (T) => !!T.liner, { go: (e) => `Fly *${e.V.who}* to ${e.to.name}. Land gently for a tip.`, done: (e, v, t) => { const soft = e.worst < 2.2 ? 150 : e.worst < 4 ? 60 : 0, b = Math.max(0, Math.round(t * 0.4)); win(e, e.V.cash + soft + b, soft > 100 ? 'Smooth as butter: $150 tip' : soft ? 'Fair landing: $60 tip' : 'They walked off holding the rail', 'ARRIVED'); } }); },
  },
  {
    id: 'ramp', theme: 'job', name: 'Ramp work', job: 'Ramp job', trigger: (c) => inA(c, (T) => !!T.tug),
    variants: [{ cash: 95 }, { cash: 105 }, { cash: 115 }],
    start(ev) { ev.job = true; ev.keepAlive = true; ev.leg = 0; ev.hold = 0; ev.x = K.P.x; ev.z = K.P.z; const L = STANDS.filter((s) => s.bx), s = pick(L), c = Math.cos(s.h), n = Math.sin(s.h), b = s.k === 'n' ? 9 : 6, a = s.k === 'n' ? 24 : 19; ev.gate = { x: s.x - n * a - c * b, z: s.z - c * a + n * b, name: `gate ${s.id}` }; goal(ev, BAGS, 'Load up at the *bag room* doors.', 0); return true; },
    update(ev, dt) {
      const v = K.P.veh; ev.x = K.P.x; ev.z = K.P.z; if (!v || !v.T.tug) { ev.offT = (ev.offT || 0) + dt; if (ev.offT > 15) fail(ev, 'You left the tug.'); return; } ev.offT = 0;
      const to = ev.leg ? ev.gate : BAGS; if (ev.leg) timer(ev, timeLeft(ev)); if (dP(to.x, to.z) < 7 && Math.abs(v.speed || 0) < 1) ev.hold += dt; else ev.hold = 0;
      if (!ev.leg && ev.hold > 2.5) { ev.leg = 1; ev.hold = 0; v.carts = 2; goal(ev, ev.gate, `Take the bags to *${ev.gate.name}*. Mind the wings.`, dP(ev.gate.x, ev.gate.z) / 6 + 30); }
      else if (ev.leg && ev.hold > 2.5) { v.carts = 0; const t = timeLeft(ev), b = Math.max(0, Math.round(t * 1.2)); win(ev, t > 0 ? ev.V.cash + b : ev.V.cash * 0.6, t > 0 ? `Bags aboard, $${b} bonus` : 'Bags aboard, late', 'LOADED'); }
      else if (ev.leg && timeLeft(ev) < -45) { v.carts = 0; fail(ev, 'The plane left without its bags.'); }
    },
  },
];
