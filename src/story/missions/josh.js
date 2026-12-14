// Side job "The Bet" (Dain, 2026-12-14: friends who text you side missions between the main ones). Josh bets Flynn
// $200 he can't drive from Geneseo High School down State St to Richmond Hill Park in two minutes. Start at the
// school in any vehicle; the clock runs from there through the checkpoints. Dialogue is a placeholder for Dain.
import * as W from '../../world.js';
import { marker, timer, answer } from '../../events/kit.js';
import * as cut from '../cutscene.js';

const LIMIT = 120;
// the school on N State St, then down State St (GBC, City Park) to H K Robinson Dr by Richmond Hill Park
const ROUTE = [[35160, 6660], [35158, 7300], [35160, 7826], [35152, 8300], [35150, 8900], [35140, 9470]];
const snap = ([x, z]) => { const q = W.nearestEdge(x, z, 60); return q ? { x: q.x, z: q.z } : { x, z }; };

// the marker and GPS move on to the next checkpoint
function next(run) {
  run.i++; const p = run.pts[run.i], last = run.i === run.pts.length - 1;
  if (run.mark) run.drop(run.mark);
  run.mark = marker(run, p.x, p.z, last ? 0xffd23f : 0x40c4ff, 4, 3);
  if (run.wp) run.ctx.clearWaypoint(run.wp.x, run.wp.z);
  run.wp = { ...p }; run.ctx.waypoint(p.x, p.z);
  run.line(last ? 'Finish at *Richmond Hill Park*.' : 'Hit the *checkpoints* down State St.');
}

export default {
  id: 'josh',
  title: 'The Bet',
  side: true,
  offer: { from: 'Josh', after: 'm1',
    msg: "bro i bet u $200 u cant get from the high school to richmond hill park in under 2 min 😂",
    yes: ['bet. watch me', 'LMAO ok. pull up to the school, clock starts when u leave'], no: ['not today josh', 'knew it 🐔'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    run.pts = ROUTE.map(snap);
    run.st = 'go'; run.i = 0;
    run.mark = marker(run, run.pts[0].x, run.pts[0].z, 0xffd23f, 4, 3);
    run.wp = { ...run.pts[0] }; ctx.waypoint(run.wp.x, run.wp.z);
    run.line('Get a ride and pull up at *Geneseo High School*.');
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    const p = run.pts[run.i], d = Math.hypot(P.x - p.x, P.z - p.z);
    if (run.st === 'go') {
      if (d < 7 && me.veh) {
        run.st = 'race'; run.left = LIMIT; next(run);
        cut.sub('Flynn', 'Two minutes. Easy money.', 2.5);
      } else if (d < 7 && !me.veh && !run.told) { run.told = true; run.line('You need a *vehicle* for this.'); }
      return;
    }
    run.left -= dt; timer(run, run.left);
    if (run.left <= 0) { answer('Josh', 'TIMES UP 😂😂 pay up'); run.fail("Josh wins the bet"); return; }
    if (d < 13) {
      if (run.i === run.pts.length - 1) {
        timer(run, null);
        ctx.addCash(200, 'Won the bet with Josh');
        answer('Josh', `no way u did that in ${Math.round(LIMIT - run.left)} sec 💀 fine. sending it`);
        run.pass('The Bet');
        return;
      }
      next(run);
    }
  },
  blips(run) {
    const p = run.pts?.[run.i];
    return p ? [{ x: p.x, z: p.z, type: null, color: run.i === run.pts.length - 1 || run.st === 'go' ? '#ffd23f' : '#40c4ff', size: 6, label: '', name: run.st === 'go' ? 'Geneseo High School' : 'Checkpoint' }] : [];
  },
};
