// Starter jobs (review ECO-08, Dain 2026-12-20): low-risk paid work for anyone, offered by someone in the street like any
// other street event (the orange !: walk up and press E). A courier run on the company scooter, a delivery in a van, or a
// tow job with the company tow truck: $400-$900 for 3-5 minutes. Accepting hands the job to biz.js's errand runner
// (events/biz.js 'bizcourier': mission line, blip, GPS, the 4-mile cap, never on Rock Island Arsenal). Paid in cash on
// delivery; each one counts towards the goals ladder (ladder.js). One job at a time (a business job or heist setup on
// means the offer is turned down).
import { V } from '../vehicles.js';
import { eco } from '../economy.js';
import { K, pick, money, spot, person, pose, face, shout, live, fail, clearMission, fx } from './kit.js';
import { STORY } from '../story/mode.js';

// pay: [min, max]; ttl / limit in seconds
const JOBS = {
  stcourier: { name: 'Quad City Couriers', title: 'Courier run', what: 'courier scooter', pickWhat: 'parcel', pick: true, veh: V.SCOOTER, dist: [600, 1300], limit: 330, pay: [450, 650],
    vline: 'Get on the *courier scooter*', lines: ['Pick up the *parcel* at *{pick}*', 'Deliver the *parcel* to *{drop}*'],
    pitch: ['Hey! You free? I need a parcel run, cash on delivery.', 'Got a rush delivery and no driver. Want it?', 'Quick courier job, scooter is right there.'] },
  stdeliver: { name: 'Mississippi Freight', title: 'Delivery run', what: 'delivery van', car: true, ti: V.VAN, dist: [700, 1500], limit: 360, pay: [500, 700],
    lines: ['Get in the *delivery van*', 'Deliver the *boxes* to *{drop}*'],
    pitch: ['My driver called in sick. Take the van across town?', 'You got a license? I have boxes that need to move.', 'Need this van dropped off. I pay cash.'] },
  sttow: { name: 'Big River Towing', title: 'Tow job', what: 'tow truck', tow: true, veh: V.TOW, dist: [500, 1200], limit: 420, pay: [700, 900],
    vline: 'Get in the *tow truck*', lines: ['Back the *tow truck* into the broken-down car on *{pick}* to hook it', 'Tow the *car* to the garage on *{drop}*'],
    pitch: ['Got a breakdown call and nobody to send. Can you tow?', 'Tow truck is right there. Customer is waiting.', 'Easy money: hook the car, bring it to the garage.'] },
};
// more of them while you're short of money (they're the first rung), fewer once you're doing well
const need = () => { if (STORY) return 0; const w = eco.cash + Math.max(0, eco.bank); return w < 15000 ? 1.8 : w < 100000 ? 0.9 : 0.35; };
const ROLE = { stcourier: 'office', stdeliver: 'worker', sttow: 'worker' };

const type = (id, label) => ({
  id, theme: 'starter', name: label, weight: 1, when: (c) => (c.hour >= 6 && c.hour < 23 ? need() : need() * 0.3), variants: [{}],
  start(ev) {
    const p = spot(40, 120); if (!p) return false;
    ev.giver = person(ev, ROLE[id] || 'walk', p.x, p.z, p.h + Math.PI / 2);
    ev.x = p.x; ev.z = p.z;
    return true;
  },
  waiting(ev, dt) { const w = ev.giver; if (!live(w)) return; pose(w, { phone: (ev.t % 12) < 7 }); if (Math.hypot(K.P.x - w.x, K.P.z - w.z) < 14) { face(w, K.P.x, K.P.z, dt); pose(w, { wave: true }); } },
  update(ev) {
    if (ev.handed) return;
    ev.handed = true;
    const T = JOBS[id], pay = money(T.pay[0], T.pay[1]), w = ev.giver;
    if (live(w)) shout(w, pick(T.pitch), 3);
    import('../biz.js').then((B) => {
      const J = { ...T, pay, done: (ok) => {
        if (!ok) return;
        K.ctx.reward(pay, T.title, 'JOB DONE');
        import('../ladder.js').then((L) => L.mark('job')).catch(() => {});
      } };
      delete J.pitch;
      const e = B.startErrand(J);
      if (e) { fail(ev, e); return; }
      ev.done = true; ev.ok = true; clearMission(ev); // (the giver walks off; the job runs on its own from here)
      if (live(w)) pose(w, { wave: true }, 0);
      fx.soundUi?.('confirm');
    }).catch(() => fail(ev, ''));
  },
});

export default [type('stcourier', 'Courier job'), type('stdeliver', 'Delivery job'), type('sttow', 'Tow job')];
