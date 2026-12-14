// Side job "Pizza Run" (Dain, 2026-12-14: friends who text you side missions between the main ones). Tae runs it
// (Dain, 2026-12-14 evening: "have Tae also be in charge of the Danny Boy's thing"; it was Eric's): he's picked up shifts
// at Danny Boy's on W Main and the driver no-showed. Pick up three pizzas and get each one to its door before it goes
// cold. Any car; stop at each customer. Dialogue is a placeholder for Dain. (Saves knew it as 'eric': index.js moves that
// answer over to 'pizza'.)
import * as W from '../../world.js';
import { marker, timer, answer, spot, person, face, pose, shout, free, live } from '../../events/kit.js';
import * as cut from '../cutscene.js';

const SHOP = { name: "Danny Boy's", x: 34118, z: 8440 }; // 830 W Main St
const LEG = 80, PAY = 45, TIP = 45; // seconds a pizza stays hot; per delivery, and the tip if none went cold

export default {
  id: 'pizza',
  title: 'Pizza Run',
  side: true,
  offer: { from: 'Tae', after: 'm1',
    msg: "bro i picked up shifts at danny boy's and our driver no-showed 😩 3 deliveries sitting here. run em? ill split the tips",
    yes: ['ya i got u', "ur the goat. pizzas r on the counter at danny boy's, w main"], no: ['cant rn', 'all good 😔 guess im walking'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    const q = W.nearestEdge(SHOP.x, SHOP.z, 60); run.shop = q ? { x: q.x, z: q.z } : { ...SHOP };
    run.st = 'shop'; run.n = 0;
    run.mark = marker(run, run.shop.x, run.shop.z, 0xffd23f, 4, 3);
    run.wp = { ...run.shop }; ctx.waypoint(run.wp.x, run.wp.z);
    run.line("Pick up the pizzas at *Danny Boy's* on W Main. Bring a *car*.");
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), v = me.veh, P = v || me;
    const stopped = v && !v.T.bike && Math.abs(v.speed || 0) < 2.5;
    if (run.st === 'shop') {
      if (Math.hypot(P.x - run.shop.x, P.z - run.shop.z) < 9 && stopped) { cut.sub('Flynn', 'Three pizzas. Let\'s go.', 2.2); leg(run); }
      return;
    }
    if (run.st === 'leg') {
      const D = run.dest;
      if (!D.w && Math.hypot(P.x - D.x, P.z - D.z) < 140) D.w = person(run, 'walk', D.x + D.s.nx * 1.5, D.z + D.s.nz * 1.5, D.s.h);
      if (D.w && live(D.w)) { face(D.w, P.x, P.z, dt); pose(D.w, { wave: Math.hypot(P.x - D.x, P.z - D.z) < 40 }, 0); }
      run.left -= dt; timer(run, run.left);
      if (run.left <= 0 && !run.cold) { run.cold = true; cut.sub('Flynn', "Ugh. That one's going to be cold.", 2.5); }
      if (Math.hypot(P.x - D.x, P.z - D.z) < 10 && stopped) {
        run.n++; timer(run, null);
        if (D.w) { shout(D.w, run.left > 0 ? 'Still hot, nice!' : "It's cold, man...", 2.5); const w = D.w; setTimeout(() => free(w, w.x + 20, w.z), 2500); }
        if (run.left <= 0) run.anyCold = true;
        if (run.n >= 3) {
          const cash = PAY * 3 + (run.anyCold ? 0 : TIP);
          ctx.addCash(cash, 'Pizza Run for Tae');
          answer('Tae', run.anyCold ? 'ok one was cold but ur still a legend. sent u ur cut' : 'ALL HOT?? sheeesh 🔥 sent u ur cut + the tips');
          run.pass('Pizza Run');
          return;
        }
        leg(run);
      }
      if (v && v.hp <= 0) run.fail('The pizza car was wrecked');
    }
  },
  blips(run) {
    const t = run.st === 'shop' ? run.shop : run.dest;
    return t ? [{ x: t.x, z: t.z, type: null, color: '#ffd23f', size: 6, label: '', name: run.st === 'shop' ? "Danny Boy's" : 'Delivery' }] : [];
  },
};
// the next door: a sidewalk 250-650 m on, with the customer waiting outside
function leg(run) {
  const { ctx } = run, me = ctx.me(), from = run.dest || run.shop;
  const s = spot(250, 650, { x: from.x, z: from.z }) || spot(150, 400, { x: me.x, z: me.z });
  if (!s) { run.fail("Couldn't find the address"); return; }
  if (run.mark) run.drop(run.mark);
  if (run.wp) ctx.clearWaypoint(run.wp.x, run.wp.z);
  run.dest = { x: s.x, z: s.z, s, w: null }; // (the customer comes out once he's close: far-off ground isn't loaded)
  run.mark = marker(run, s.x, s.z, 0xffd23f, 4, 3);
  run.wp = { x: s.x, z: s.z }; ctx.waypoint(s.x, s.z);
  run.st = 'leg'; run.left = LEG; run.cold = false;
  run.line(`Deliver pizza *${run.n + 1} of 3* before it gets cold.`);
}
