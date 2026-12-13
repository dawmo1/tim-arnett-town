// Mission 1, Cologne Run (docs/story.md): the opening. Flynn takes Tim's black pickup from the driveway at 931 Robin Ct
// and drives to SouthPark Mall in Moline. The robbery at Eau Bro, the Segway guards and the drop with Gavin follow in the
// next stages; for now arriving at the mall passes it.
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, marker, carGone } from '../../events/kit.js';
import { HOME, DRIVEWAY } from '../cast.js';

export const MALL = { name: 'SouthPark Mall', x: 6290, z: 6080, look: [6199, 9, 6239] }; // the lot by the mall's north-east doors

const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
// a camera just in front of someone, looking at their face
function onFace(me, dist = 2.6, side = 0.5) {
  const [fx, fz] = fwd(me.h, dist), [sx, sz] = fwd(me.h + Math.PI / 2, side), y = me.y + 1.6;
  return { cam: [me.x + fx + sx, y, me.z + fz + sz], look: [me.x, y - 0.05, me.z] };
}

export default {
  id: 'm1a',
  title: 'Cologne Run',
  start: { x: HOME.door.x + 1.2, z: HOME.door.z }, // (on the front step)
  begin(run) {
    const { ctx } = run;
    run.truck = car(run, V.PICKUP, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h, 0x141414);
    run.truck.mission = true;
    const g = W.groundHeight(HOME.x, HOME.z), me = ctx.me(), T = run.truck;
    run.st = 'intro';
    run.cut([
      { dur: 4.2, title: 'Cologne Run', cam: [HOME.x + 24, g + 6, HOME.z + 13], to: { cam: [HOME.x + 15, g + 3.4, HOME.z + 7] }, look: [HOME.door.x, g + 2.4, HOME.door.z],
        at: () => ctx.place(HOME.x + 1, g, HOME.z, Math.PI / 2) },
      () => ({ dur: 3.2, ...onFace(me), line: ['Flynn', "Tim's at work till six."] }),
      { dur: 3.6, cam: [T.x + 6, g + 2.2, T.z + 5.5], to: { cam: [T.x + 5, g + 1.8, T.z + 3.5] }, look: [T.x, g + 1, T.z], line: ['Flynn', "And his truck's just sitting there. Keys on the hook."] },
      () => ({ dur: 4.2, ...onFace(me, 3.4, -0.9), line: ['Flynn', 'Eau Bro at SouthPark. A whole wall of cologne and one kid at the register.'] }),
      () => ({ dur: 3.2, ...onFace(me, 2.2, 0.3), line: ['Flynn', "In and out. He'll never even know it was gone."] }),
    ], () => { ctx.camBehind(me.h); run.st = 'truck'; run.line("Get in *Tim's truck*."); });
  },
  step(run) {
    const { ctx } = run, me = ctx.me(), T = run.truck;
    if (run.st === 'intro' || run.st === 'arrive') return;
    if (carGone(T) || T.hp <= 0) { run.fail("Tim's truck was wrecked"); return; }
    const inTruck = me.veh === T;
    if (run.st === 'truck' && inTruck) {
      run.st = 'drive'; run.wp = { x: MALL.x, z: MALL.z }; ctx.waypoint(MALL.x, MALL.z);
      run.dest = marker(run, MALL.x, MALL.z, 0xffd23f, 4, 3);
      run.line('Drive to *SouthPark Mall* in Moline.'); run.out = false;
      return;
    }
    if (run.st !== 'drive') return;
    if (!inTruck && !run.out) { run.out = true; run.line("Get back in *Tim's truck*."); }
    else if (inTruck && run.out) { run.out = false; ctx.waypoint(MALL.x, MALL.z); run.line('Drive to *SouthPark Mall* in Moline.'); }
    if (inTruck && Math.hypot(T.x - MALL.x, T.z - MALL.z) < 7 && Math.abs(T.speed) < 3) {
      run.st = 'arrive'; T.speed = 0;
      const g = W.groundHeight(MALL.x, MALL.z);
      run.cut([
        { dur: 4.5, cam: [T.x + 9, g + 3, T.z - 8], to: { cam: [T.x + 6, g + 4.5, T.z - 3] }, look: MALL.look, line: ['Flynn', "SouthPark. Eau Bro's right inside."] },
      ], () => { ctx.camBehind(T.h); run.pass('Cologne Run: the opening'); });
    }
  },
  blips(run) {
    const me = run.ctx.me(), T = run.truck;
    if (run.st === 'drive' && me.veh === T) return [{ x: MALL.x, z: MALL.z, type: null, color: '#ffd23f', size: 6, label: '', name: MALL.name }];
    return T ? [{ x: T.x, z: T.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: "Tim's truck" }] : [];
  },
};
