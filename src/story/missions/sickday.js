// Side job "Sick Day" (Dain, 2026-12-14 evening): Eric called out sick and his manager doesn't believe him: come in or
// you're fired. If the restaurant has no water it has to close, so nobody works tonight. Eric cooks at Leamen's Bar &
// Grill, 209 N State St, Geneseo. The water shut-off is out back: walk round the building, keep clear of the manager
// on his smoke break (seen near the valve and the job's blown), hold E at the valve, then walk off before anyone
// connects the dots. Dialogue is a placeholder for Dain.
import * as W from '../../world.js';
import { person, pose, face, shout, free, live, prop, textReply } from '../../events/kit.js';
import * as cut from '../cutscene.js';

const SHOP = { name: "Leamen's Bar & Grill", x: 35136, z: 7610 }; // the door on State St (the building runs back west)
const HOLD = 3, PAY = 150;

// the back wall: west of the door until the footprint ends, then a step out into the alley
function backSpot() {
  let inside = false;
  for (let d = 2; d < 45; d += 0.5) {
    const x = SHOP.x - d, w = W.walledAt(x, SHOP.z) > -Infinity;
    if (w) inside = true;
    else if (inside) return { x: x - 0.8, z: SHOP.z, wx: x + 0.5 }; // (wx: the wall line)
  }
  return { x: SHOP.x - 20, z: SHOP.z, wx: SHOP.x - 19 };
}

export default {
  id: 'sickday',
  title: 'Sick Day',
  side: true,
  offer: { from: 'Eric', after: 'm1',
    msg: "bro i called in sick and my manager said he doesnt believe me 💀 says come in or im fired. if leamen's has no water they gotta close... just saying",
    yes: ["say less. where's the shut-off", 'out back by the grease bin. ur a legend if u pull this off'], no: ['just go to work eric', 'traitor 😔'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    run.back = backSpot();
    run.st = 'go';
    run.line("Go to *Leamen's Bar & Grill* on N State St.");
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    // the back wall is found once the block is loaded (taken from across town the walls weren't there to measure, and
    // the shut-off came out 20 m west of the door whatever the building)
    if (!run.valve && Math.hypot(P.x - SHOP.x, P.z - SHOP.z) < 160) run.back = backSpot();
    const B = run.back, d = Math.hypot(P.x - B.x, P.z - B.z);
    // the valve and the manager: made once the street's in (far-off ground isn't loaded)
    if (!run.valve && d < 160) {
      const y = 0;
      run.valve = prop(run, [[0x4b4f55, 0.5, 0.9, 0.35, 0, 0.45, 0], [0xc62828, 0.42, 0.06, 0.06, 0, 0.95, -0.12], [0x2e7d32, 0.1, 0.1, 0.1, 0, 1.0, 0]], B.x + 0.4, B.z + 1.6, -Math.PI / 2);
      run.boss = person(run, 'walk', B.x - 2.5, B.z - 18, 0);
      run.boss.name = 'Manager';
      run.pace = 0;
    }
    const M = run.boss;
    if (M && live(M) && run.st !== 'done') { // pacing the alley on his phone, glancing about
      run.pace += dt;
      const tz = B.z - 18 + Math.sin(run.pace * 0.35) * 5; // (13-23 m down the alley)
      M.x += (B.x - 2.5 - M.x) * Math.min(1, dt); M.z += (tz - M.z) * Math.min(1, dt * 0.6);
      pose(M, { phone: true }, 0);
      const look = Math.sin(run.pace * 0.5) > 0.4; // (now and then he turns and looks up the alley, at the shut-off: wait him out)
      if (look) face(M, B.x, B.z + 1.6, dt); else face(M, B.x - 2.5, tz + Math.sign(Math.cos(run.pace * 0.35)) * 3, dt);
      const dm = Math.hypot(me.x - M.x, me.z - M.z), toMe = Math.atan2(me.x - M.x, me.z - M.z), off = Math.abs(((toMe - M.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const near = Math.hypot(me.x - B.x, me.z - B.z) < 6;
      if (run.st === 'valve' && near && !me.veh && dm < 26 && off < 0.6 && W.lineOfSight?.(M.x, (M.y || 0) + 1.6, M.z, me.x, me.y + 1.4, me.z) !== false) {
        shout(M, 'Hey! What are you doing back there?!', 3);
        run.fail('The manager saw you at the shut-off');
        return;
      }
    }
    switch (run.st) {
      case 'go':
        if (d < 60) { run.st = 'valve'; cut.sub('Flynn', 'Shut-off is round back. And so is the manager. Great.', 3.2); run.line('Sneak round back and shut off the #water#. Don\'t let the manager see you.'); }
        return;
      case 'valve': {
        const at = !me.veh && Math.hypot(me.x - (B.x + 0.4), me.z - (B.z + 1.6)) < 2.3;
        run.hold = at && ctx.key?.('KeyE') ? (run.hold || 0) + dt : 0;
        if (run.hold >= HOLD) {
          run.st = 'leave';
          ctx.feed?.('*CLUNK* The water to Leamen\'s is off');
          run.line('Walk away. #Act natural.#');
          setTimeout(() => { if (run.done || !live(M)) return; shout(M, 'WHO TURNED OFF THE WATER?!', 3); }, 3500);
        }
        return;
      }
      case 'leave':
        if (Math.hypot(me.x - B.x, me.z - B.z) > 70) {
          run.st = 'done';
          if (M) free(M, M.x - 30, M.z);
          textReply('Eric', "BRO. they closed the kitchen 😭😭 manager texted the group chat 'no water, nobody come in.' ur a legend. sent u $150", [["anything for the sick king", 'cough cough 🤒'], ['you owe me a burger', 'when they got water again 💀']]);
          ctx.addCash(PAY, 'Sick Day for Eric');
          setTimeout(() => { if (!run.done) run.pass('Sick Day'); }, 2500);
        }
    }
  },
  hint(run, me) {
    const B = run.back;
    if (run.st !== 'valve' || !B || me.veh || Math.hypot(me.x - (B.x + 0.4), me.z - (B.z + 1.6)) >= 2.3) return '';
    return run.hold > 0 ? `Shutting off the water... ${Math.min(100, Math.round((run.hold / HOLD) * 100))}%` : 'Hold <kbd>E</kbd> to shut off the water';
  },
  use(run) { return run.st === 'valve' && !!this.hint(run, run.ctx.me()); }, // (E taken: no car door, no store)
  end(run) { if (run.boss && live(run.boss) && run.st !== 'done') free(run.boss, run.boss.x - 20, run.boss.z); },
  blips(run) {
    const B = run.back; if (!B) return [];
    if (run.st === 'go') return [{ x: SHOP.x, z: SHOP.z, type: null, color: '#ffd23f', size: 6, label: '', name: "Leamen's" }];
    if (run.st === 'valve') return [{ x: B.x + 0.4, z: B.z + 1.6, type: null, color: '#ffd23f', size: 5, label: '', name: 'Water shut-off' }];
    return [];
  },
};
