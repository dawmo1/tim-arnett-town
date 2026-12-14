// Side job between Missions 2 and 3, "Payback" (Dain, 2026-12-14: something to do in the freeplay, "like you get a text
// from Tae to respond to"). Tae heard Lisa fired Flynn and says her car is parked out front of GBC (Geneseo Brewing
// Company, 102 S State St). Answer his text and it starts (index.js): trash her car, lose the cops, Tae loses it.
// Dialogue is a placeholder for Dain to rewrite.
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, carGone, textReply } from '../../events/kit.js';
import * as cut from '../cutscene.js';
import { LISA_CAR } from '../cast.js';

const GBC = { name: 'GBC', x: 35165, z: 7826 }; // the brewery's front on State St (Four Seasons, 110 S State, is just south)

// the State St kerb in front of the brewery, on its side of the road
function kerb() {
  const q = W.nearestEdge(GBC.x - 6, GBC.z, 40);
  if (!q) return { x: GBC.x - 9, z: GBC.z, h: Math.PI };
  const side = Math.sign((GBC.x - q.x) * Math.cos(q.h) - (GBC.z - q.z) * Math.sin(q.h)) || 1;
  return { x: q.x + Math.cos(q.h) * side * 3, z: q.z - Math.sin(q.h) * side * 3, h: side > 0 ? q.h : q.h + Math.PI };
}

export default {
  id: 'tae',
  title: 'Payback',
  side: true, // (not one of the story's missions: index.js SIDES)
  offer: { from: 'Tae', after: 'm2', before: 'm3', first: 30, // (half a minute into the freeplay after Mission 2)
    msg: "yo is it true lisa FIRED you?? 😭 her car's parked right out front of GBC rn. just saying 👀",
    yes: ['lmaooo say less. on my way', 'bet 👀 make it count'], no: ["nah i'm good", 'ur loss bro 😭'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    run.st = 'go';
    run.wp = { x: GBC.x, z: GBC.z }; ctx.waypoint(GBC.x, GBC.z);
    run.line("Go to *GBC* on State St and trash #Lisa's car#.");
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    const d = Math.hypot(P.x - GBC.x, P.z - GBC.z);
    // her car: made once he's close enough for the street to be there (far-off ground isn't loaded)
    if (!run.lcar && d < 250) { const k = kerb(); run.lcar = car(run, V.CROSSOVER, k.x, k.z, k.h, LISA_CAR); run.lcar.name = "Lisa's Equinox"; run.hp0 = run.lcar.hp; }
    const L = run.lcar;
    switch (run.st) {
      case 'go':
        if (L && d < 30) { run.st = 'smash'; cut.sub('Flynn', "There it is. Lisa's precious Equinox.", 3.5); }
        return;
      case 'smash': {
        const gone = !L || carGone(L) || L.sunk;
        if (gone || L.hp <= run.hp0 * 0.4) {
          run.st = 'lose';
          cut.sub('Flynn', "Consider that my exit interview, Lisa.", 3.5);
          setTimeout(() => { if (run.done) return; if (!(ctx.stars() > 0)) ctx.callCops(); run.line('Lose the #cops#.'); }, 1200);
          run.loseT = 0;
        }
        return;
      }
      case 'lose':
        run.calmT = ctx.stars() > 0 ? 0 : (run.calmT || 0) + dt;
        if ((run.loseT += dt) > 4 && run.calmT > 2) {
          run.st = 'busy';
          textReply('Tae', "LMAOOO lisa just posted her car on facebook 💀💀 'whoever did this god sees you' bro you're a LEGEND", [["she had it coming", 'FACTS. free flynn 🙏'], ["don't tell anybody it was me", 'my lips are sealed bro 🤐']]);
          setTimeout(() => { if (!run.done) run.pass('Payback'); }, 2500);
        }
        return;
    }
  },
  end(run) { if (run.lcar) run.lcar.keep = false; },
  blips(run) {
    const L = run.lcar, out = [];
    if (run.st === 'go' || run.st === 'smash') out.push(L && !carGone(L) ? { x: L.x, z: L.z, type: null, color: '#e5484d', size: 5, label: '', name: "Lisa's car" } : { x: GBC.x, z: GBC.z, type: null, color: '#ffd23f', size: 6, label: '', name: 'GBC' });
    return out;
  },
};
