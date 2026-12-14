// Side job "Hot Wheels" (Dain, 2026-12-14: friends who text you side missions between the main ones). Somebody took
// Gavin W's red dirt bike out of his driveway and was seen heading for City Park. Find it, stop the thief, and ride the
// bike back to Gavin W's in one piece. Dialogue is a placeholder for Dain.
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { marker, answer, car, drive, carGone, carStopped, lane, person, runFrom, free } from '../../events/kit.js';
import * as cut from '../cutscene.js';

const PARK = { x: 35090, z: 8079 }; // Geneseo City Park, State St
const HOUSE = { x: 35720, z: 6420 }; // Gavin W's, on the east side
const RED = 0xb02a2a;

export default {
  id: 'gavinw',
  title: 'Hot Wheels',
  side: true,
  offer: { from: 'Gavin W', after: 'm2',
    msg: 'BRO someone just stole my dirt bike out of my driveway 😡 saw him heading towards city park',
    yes: ["on it. what's it look like", 'red dirt bike. bring it back to my place pls 🙏'], no: ["can't help rn", 'bruh 😭'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    const q = W.nearestEdge(HOUSE.x, HOUSE.z, 80); run.house = q ? { x: q.x, z: q.z } : { ...HOUSE };
    run.st = 'find';
    run.wp = { ...PARK }; ctx.waypoint(PARK.x, PARK.z);
    run.line('Find Gavin W\'s *red dirt bike* near *City Park*.');
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    const B = run.bike;
    if (run.st === 'find') {
      // the bike: made once he's close enough for the streets to be there, then it takes off
      if (!B && Math.hypot(P.x - PARK.x, P.z - PARK.z) < 260) {
        const l = lane(30, 90, PARK) || lane(30, 120, { x: P.x, z: P.z });
        if (!l) return;
        run.bike = car(run, V.DIRTBIKE, l.x, l.z, l.h, RED); run.bike.name = "Gavin W's dirt bike";
        drive(run.bike, 900);
        ctx.clearWaypoint(run.wp.x, run.wp.z); run.wp = null;
        run.line('Stop the *thief*.');
        run.st = 'chase';
      }
      return;
    }
    if (B && (carGone(B) || B.exploded || B.hp <= 0)) { answer('Gavin W', 'nooo my bike 😭😭'); run.fail("Gavin W's bike was wrecked"); return; }
    if (run.st === 'chase') {
      if (me.veh === B || carStopped(run, B, dt)) {
        if (me.veh !== B) { // he bails and legs it
          const t = person(run, 'teen', B.x + Math.cos(B.h) * 1.4, B.z - Math.sin(B.h) * 1.4, B.h);
          run.thief = t; run.thiefT = 6;
          cut.sub('Thief', 'Okay okay, take it!', 2);
        }
        run.st = 'ride';
        run.mark = marker(run, run.house.x, run.house.z, 0xffd23f, 4, 3);
        run.wp = { ...run.house }; ctx.waypoint(run.house.x, run.house.z);
        run.line('Ride the bike back to *Gavin W\'s*.');
      }
      return;
    }
    if (run.st === 'ride') {
      if (run.thief && (run.thiefT -= dt) > 0) runFrom(run.thief, me.x, me.z, 5.5, dt);
      else if (run.thief) { free(run.thief, run.thief.x + 30, run.thief.z); run.thief = null; }
      if (me.veh === B && Math.hypot(B.x - run.house.x, B.z - run.house.z) < 8 && Math.abs(B.speed || 0) < 2) {
        ctx.addCash(300, "Got Gavin W's bike back");
        answer('Gavin W', 'YOOO u actually got it back 🙏🙏 i owe u fr. sent u $300');
        run.pass('Hot Wheels');
      } else if (me.veh !== B && !run.told) { run.told = true; run.line('Get on the *bike*.'); }
      else if (me.veh === B && run.told) { run.told = false; run.line('Ride the bike back to *Gavin W\'s*.'); }
    }
  },
  end(run) { if (run.bike) run.bike.keep = false; },
  blips(run) {
    if (run.st === 'find') return [{ x: PARK.x, z: PARK.z, type: null, color: '#ffd23f', size: 6, label: '', name: 'City Park' }];
    const out = [];
    const B = run.bike, me = run.ctx.me();
    if (B && !carGone(B) && me.veh !== B) out.push({ x: B.x, z: B.z, type: null, color: '#e5484d', size: 5, label: '', name: "Gavin W's bike" });
    if (run.st === 'ride') out.push({ x: run.house.x, z: run.house.z, type: null, color: '#ffd23f', size: 6, label: '', name: "Gavin W's" });
    return out;
  },
};
