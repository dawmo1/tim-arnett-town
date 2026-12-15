// Tim's drops (Dain, 2026-12-14: "Flynn can also text tim and ask for more drops and tim lets him know this at some
// point so he can go around and do random drops for cash"). After Mission 5 Tim texts that he's always got product
// moving; from then on Tim's thread in Messages has a "Got a drop for me?" reply whenever there's no job on (index.js
// `drops`). A drop: the bag from the Christmas box in the garage at 931 Robin Ct, to a buyer somewhere in the Quad
// Cities (a random town, a random block), cash on delivery. Now and then the cops get a tip and you have to lose them
// before the buyer will show. It's a side job that can be done again and again (`repeat`): a fail just ends it.
import * as W from '../../world.js';
import { marker, person, pose, live, answer } from '../../events/kit.js';
import { dropScripted } from '../../npc.js';
import * as cut from '../cutscene.js';

const GARAGE = { x: 36314.13, z: 6335.35 }; // (m3.js: the Christmas boxes in the back of the garage)
const TOWNS = ['Davenport', 'Bettendorf', 'Rock Island', 'Moline', 'East Moline', 'Silvis', 'Milan', 'Colona', 'Coal Valley', 'Le Claire', 'Port Byron', 'Geneseo'];
const BUYERS = [
  ['Buyer', "You Tim's kid? ...Yeah, you look like him. Hand it over."],
  ['Buyer', 'Took you long enough. Bag. Now.'],
  ['Buyer', "Don't look around like that. Just act normal. Normal, man."],
  ['Buyer', "Tell your dad the last batch was clean. We'll be back."],
  ['Buyer', 'Is that a gym bag? Bro. Okay. Whatever works.'],
];
const ROLES = ['crook', 'worker', 'walk', 'crook']; // ('gang:A' was no crew: one drop in four broke as the buyer was made)
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;

// where to: a block or two off the middle of a random town (never the one he's in)
function choose(me) {
  const towns = (W.places.towns || []).filter((t) => TOWNS.includes(t.name) && Math.hypot(t.x - me.x, t.z - me.z) > 900);
  const t = towns.length ? pick(towns) : { name: 'Davenport', x: 0, z: 0, r: 2000 };
  const r = Math.min(500, Math.max(120, (t.r || 600) * 0.3)), a = Math.random() * Math.PI * 2, d = r * (0.3 + Math.random() * 0.7);
  return { town: t.name, x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d, snapped: false };
}
// once its streets are loaded: the sidewalk by the nearest ordinary road
function snap(D, wide = false) {
  const q = W.nearestEdge(D.x, D.z, wide ? 400 : 120, (e) => e.cls !== 'motor' && e.cls !== 'service' && !e.bridge);
  if (!q) { if (wide) { D.snapped = true; D.h = 0; } return false; } // (no street at all: the spot as it is)
  let ox = Math.cos(q.h), oz = -Math.sin(q.h); if (ox * (D.x - q.x) + oz * (D.z - q.z) < 0) { ox = -ox; oz = -oz; }
  const off = (q.e.width || 8) / 2 + 1.6;
  D.x = q.x + ox * off; D.z = q.z + oz * off; D.h = Math.atan2(-ox, -oz); D.snapped = true;
  return true;
}

export default {
  id: 'drop',
  title: "Tim's Drop",
  side: true,
  repeat: true,
  begin(run, cp, data) {
    const { ctx } = run, me = ctx.me();
    run.D = data?.D || choose(me);
    run.heat = data?.heat ?? Math.random() < 0.35;
    run.pay = data?.pay || Math.round((200 + Math.min(800, Math.hypot(run.D.x - GARAGE.x, run.D.z - GARAGE.z) * 0.022) + (run.heat ? 150 : 0)) / 25) * 25; // ($200-$1,150: farther pays more, and a tip-off adds hazard pay)
    if (cp === 'go') return go(run);
    run.checkpoint(null, { D: run.D, heat: run.heat, pay: run.pay });
    run.st = 'pick';
    run.mark = marker(run, GARAGE.x, GARAGE.z, 0xffd23f, 1.2, 2);
    run.line("Get the bag from the *Christmas box* in the garage at home.");
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    if (run.st === 'pick') {
      if (!me.veh && near(me, GARAGE, 1.3)) {
        run.drop(run.mark); run.mark = null;
        ctx.carry('duffel', true);
        cut.sub('Flynn', pick(['(Same box. Same smell of fertilizer.)', '(Bag. Okay. Buyer next.)', '(Merry Christmas to somebody.)']), 2.4);
        run.checkpoint('go', { D: run.D, heat: run.heat, pay: run.pay });
        go(run);
      }
      return;
    }
    if (run.st === 'go') {
      const D = run.D, d = Math.hypot(P.x - D.x, P.z - D.z);
      run.t2 = (run.t2 || 0) + dt;
      if (!!me.veh !== run.inV) { run.inV = !!me.veh; ctx.carry('duffel', !me.veh); } // (the bag's in his hand on foot only: it used to hang off the wheel as he drove)
      // the tip-off: a while after he sets off
      if (run.heat && !run.tipped && run.t2 > 35) { run.tipped = true; ctx.callCops(); cut.sub('Tim', 'Somebody tipped off the cops. Lose them before the drop. NOT at the buyer.', 3.2); }
      if (!D.snapped && d < 500) { run.snapT = (run.snapT || 0) + dt; snap(D, run.snapT > 6); if (D.snapped && run.mark) { run.drop(run.mark); run.mark = null; } }
      if (D.snapped && !run.mark) run.mark = marker(run, D.x, D.z, 0x40c4ff, 1.4, 2.2);
      if (D.snapped && !run.buyer && d < 140) {
        const b = run.buyer = person(run, pick(ROLES), D.x, D.z, D.h ?? 0);
        pose(b, { phone: true });
      }
      if (run.buyer && !live(run.buyer)) { run.fail('The buyer got hurt'); return; }
      const hot = (ctx.stars?.() || 0) > 0;
      if (hot !== run.hotShown) { run.hotShown = hot; run.line(hot ? 'Lose the *cops* before the drop.' : `Take the bag to the *buyer* in ${D.town}.`); }
      if (run.buyer && !hot && d < (me.veh ? 5 : 2.4) && Math.abs(me.veh?.speed || 0) < 2) deliver(run);
    }
  },
  blips(run) {
    if (run.st === 'pick') return [{ x: GARAGE.x, z: GARAGE.z, type: null, color: '#ffd23f', size: 5, label: '', name: 'The bag' }];
    if (run.st === 'go' && run.D) return [{ x: run.D.x, z: run.D.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: `Buyer (${run.D.town})` }];
    return [];
  },
  end(run) {
    run.ctx.carry('duffel', false);
    if (run.buyer) { dropScripted(run.buyer); run.buyer = null; }
  },
};
function go(run) {
  const { ctx } = run;
  run.st = 'go'; run.hotShown = null;
  ctx.carry('duffel', !ctx.me().veh);
  run.line(`Take the bag to the *buyer* in ${run.D.town}.`);
}
function deliver(run) {
  const { ctx } = run, me = ctx.me(), b = run.buyer;
  run.st = 'busy';
  const car = me.veh;
  if (car) ctx.eject?.(); // (out at once: the scene used to start with him still climbing out)
  b.script.pose = 'stand';
  const [who, msg] = pick(BUYERS), y = W.groundHeight(b.x, b.z);
  // Flynn 2.2 m from the buyer, the two facing each other: on the line he came in on, or the nearest line round the
  // buyer that's clear of the car he got out of (he used to be put on its hood); both cameras on one side of them
  const clear = (x, z, r) => !car || Math.hypot(x - car.x, z - car.z) > (car.T?.len || 4.5) / 2 + r;
  const a0 = Math.atan2(me.x - b.x, me.z - b.z);
  let ux = Math.sin(a0), uz = Math.cos(a0), ok = false;
  for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
    const x = b.x + Math.sin(a0 + da) * 2.2, z = b.z + Math.cos(a0 + da) * 2.2;
    if (W.canStand(x, z, y) && clear(x, z, 0.9)) { ux = Math.sin(a0 + da); uz = Math.cos(a0 + da); ok = true; break; }
  }
  const fx = b.x + ux * 2.2, fz = b.z + uz * 2.2;
  if (ok) ctx.place(fx, W.groundHeight(fx, fz), fz, Math.atan2(-ux, -uz)); else me.h = Math.atan2(b.x - me.x, b.z - me.z);
  b.h = Math.atan2(me.x - b.x, me.z - b.z);
  const mx = (me.x + b.x) / 2, mz = (me.z + b.z) / 2;
  let px = -uz, pz = ux; if (!clear(mx + px * 3, mz + pz * 3, 0.5) && clear(mx - px * 3, mz - pz * 3, 0.5)) { px = -px; pz = -pz; } // (the side camera on the side away from the car)
  run.cut([
    // over Flynn's shoulder at the buyer
    { dur: 3.0, fov: 38, cam: [me.x + ux * 1.0 + px * 0.75, y + 1.68, me.z + uz * 1.0 + pz * 0.75], look: [b.x, y + 1.5, b.z], line: [who, msg] },
    // the hand-over, side-on
    { dur: 2.4, fov: 40, cam: [mx + px * 3.0, y + 1.35, mz + pz * 3.0], look: [mx, y + 1.1, mz],
      at: () => { ctx.carry('duffel', false); pose(b, { reach: true }); }, line: ['Flynn', pick(["Pleasure doing business.", "Tim says hi. Or doesn't. I don't know.", 'Count it later. Please.'])] },
  ], () => {
    ctx.addCash(run.pay, "Tim's drop");
    const b2 = run.buyer; run.buyer = null; run.people = run.people.filter((w) => w !== b2); // (he walks off on his own)
    if (b2) { const h = b2.h + Math.PI; let t = 0; const walk = () => { if (!live(b2) || t > 6) { dropScripted(b2); return; } t += 0.05; b2.x += Math.sin(h) * 1.4 * 0.05; b2.z += Math.cos(h) * 1.4 * 0.05; b2.h = h; b2.script.speed = 2; setTimeout(walk, 50); }; walk(); }
    answer('Tim', pick(['money landed. good work.', 'got it. hit me up when you want another one.', "clean. that's how it's done."]));
    run.pass(`+$${run.pay.toLocaleString()}`);
  });
}
