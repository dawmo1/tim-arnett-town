// Mission 3, The First Drop (docs/story.md):
//  1. About 6-7 minutes of freeplay after Mission 2, Tim texts the drop. Start at the garage at 931 Robin Ct.
//  2. Flynn loads the bricks into his white Escape and drives to Soobway on S Oakwood Ave.
//  3. Connor (from school) buys: he's tweaking, angry Flynn's in it, warns him he won't get out. Flynn takes the money.
//  4. On the way back the WaterTwerks company truck tails him, then PITs him. Blackout.
//  5. He comes to with Crisp, his old boss, going through the back of the Escape: "wrong car, Flynn's a loser",
//     the GBC dishwasher dig. Flynn's rage goes off (rage.js): he beats Crisp, who cries and drives off.
//  6. Flynn calls Tim: "you have a lot to learn about WaterTwerks".
// Dialogue is a placeholder for Dain to rewrite.
import { keep } from '../mode.js';
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, marker, carGone, person, live, drive, prop, goTo, shout } from '../../events/kit.js';
import { provoke, dropScripted } from '../../npc.js';
import { HOME, DRIVEWAY, ESCAPE_COLOR } from '../cast.js';
import * as rage from '../rage.js';
import * as cut from '../cutscene.js';
import { place as ownCar } from '../escape.js'; // (Flynn's own Escape: moved where the story needs it, never a new one)

// Soobway (the sandwich shop's parody), 1325 S Oakwood Ave, Geneseo: the shop and a spot in front of it
const SOOBWAY = { name: 'Soobway', x: 34917, z: 9860 };
const CONNOR_LOOK = [2, 2, 10, 1, 3, 1, 5, 2, 0, 4, 21, 0, 1, 0, 0, 0, 0, 0, 0, 7]; // skinny teen, buzz cut, grey hoodie, black sweats
const CRISP_LOOK = [2, 7, 0, 0, 7, 2, 2, 5, 0, 0, 4, 2, 13, 1, 5, 2, 2, 0, 0, 0]; // WaterTwerks polo (blue), jeans, boots, cap, shades, goatee
const GARAGE = { x: 36314.13, z: 6335.35 }; // in the garage (north bay), by the Christmas boxes in the back corner
const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;
const gy = (p) => p.y ?? W.groundHeight(p.x, p.z);
function onFace(p, dist = 2.6, side = 0.5, up = 1.6) {
  const [fx, fz] = fwd(p.h, dist), [sx, sz] = fwd(p.h + Math.PI / 2, side), y = gy(p) + up;
  return { cam: [p.x + fx + sx, y, p.z + fz + sz], look: [p.x, y - 0.05, p.z] };
}
function overShoulder(a, b, side = 0.55) {
  const h = Math.atan2(b.x - a.x, b.z - a.z), [bx, bz] = fwd(h, -1.4), [sx, sz] = fwd(h + Math.PI / 2, side);
  return { cam: [a.x + bx + sx, gy(a) + 1.75, a.z + bz + sz], look: [b.x, gy(b) + 1.55, b.z] };
}
const BRICK = [[0xf4f1ea, 0.34, 0.12, 0.22, 0, 0.06, 0], [0xc9a45c, 0.35, 0.02, 0.05, 0, 0.12, 0]]; // a taped brick
const CRISP_TAUNTS = ['Ow! OW!', 'Okay! OKAY!', "What is WRONG with you?!", 'My shades!', 'Stop! Stop!'];

export default {
  id: 'm3',
  title: 'The First Drop',
  wait: 300, // seconds of freeplay after the mission before it (index.js; 1 minute after a side job passes)
  text: ['Tim', 'drop tonight. soobway on oakwood. bricks are in the garage behind the xmas stuff. take YOUR car. dont speed'],
  replies: [['on it 👍', 'good. dont make me regret this'], ['wait tonight?? i just started', 'u said u wanted in. this is in. go']],
  start: GARAGE,
  begin(run, cp, data) {
    const { ctx } = run, me = ctx.me();
    if (cp) return resume(run, cp, data);
    run.escape = ownCar(DRIVEWAY.x + 0.5, DRIVEWAY.z, DRIVEWAY.h + Math.PI); // (backed up to the garage)
    const E = run.escape, g = W.groundHeight(GARAGE.x, GARAGE.z);
    // the bricks on the garage floor by the Christmas boxes, and the ones already in the back
    const stack = [];
    for (let i = 0; i < 6; i++) stack.push(prop(run, BRICK, GARAGE.x - 1.1 + (i % 3) * 0.36, GARAGE.z - 0.8 + Math.floor(i / 3) * 0.24, 0));
    run.st = 'busy';
    const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.6), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.6) };
    run.cut([
      { dur: 4.2, title: 'The First Drop', cam: [GARAGE.x + 11, g + 2.4, GARAGE.z - 0.2], to: { cam: [GARAGE.x + 8, g + 1.9, GARAGE.z - 0.1] }, look: [GARAGE.x - 1, g + 1, GARAGE.z],
        at: () => ctx.place(GARAGE.x - 0.4, g, GARAGE.z - 1.2, -Math.PI / 2) },
      { dur: 3.4, cam: [GARAGE.x + 0.9, g + 1.4, GARAGE.z + 0.7], look: [GARAGE.x - 0.7, g + 0.15, GARAGE.z - 0.7], line: ['Flynn', 'Behind the Christmas stuff. Classic Tim.'] },
      { dur: 3.6, cam: [rear.x + 2.4, g + 1.7, rear.z - 2], look: [rear.x, g + 0.9, rear.z], line: ['Flynn', 'Six bricks. Under the spare. Nobody looks under the spare.'],
        at: () => { for (const s of stack) s.parent?.remove(s); ctx.place(rear.x, g, rear.z, E.h); } },
      () => ({ dur: 3.4, ...onFace(ctx.me(), 2.4, 0.5), line: ['Flynn', "Soobway. Don't speed. Don't be weird."] }),
    ], () => { ctx.camBehind(ctx.me().h); run.checkpoint('garage'); run.st = 'toEscape'; run.line('Get in your *Escape*.'); });
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), E = run.escape, inE = me.veh === E;
    if (run.tail) stepTail(run, dt);
    if (run.crisp && run.st === 'fight') stepFight(run, dt);
    if (run.st === 'busy') return;
    if (carGone(E) || (E.hp <= 0 && !run.pitted)) { run.fail('Your Escape was wrecked'); return; }
    switch (run.st) {
      case 'toEscape':
        if (inE) { run.st = 'drive'; toSoobway(run); }
        return;
      case 'drive':
        if (!inE && !run.out) { run.out = true; run.line('Get back in your *Escape*.'); }
        else if (inE && run.out) { run.out = false; toSoobway(run); }
        if (inE && near(E, run.lot.x, run.lot.z, 8) && Math.abs(E.speed) < 3) connor(run);
        return;
      case 'back':
        if (!inE && !run.out) { run.out = true; run.line('Get back in your *Escape*.'); }
        else if (inE && run.out) { run.out = false; goBack(run); }
        if (inE) {
          run.backT += dt;
          if (!run.tail && run.backT > 20 && !near(E, run.lot.x, run.lot.z, 250)) startTail(run);
        }
        if (inE && near(E, DRIVEWAY.x, DRIVEWAY.z, 40) && !run.pitted) { // (made it home without the PIT: it happens on the drive in)
          if (!run.tail) startTail(run); run.tail.close = true;
        }
        return;
    }
  },
  end(run) {
    if (rage.busy()) rage.stop();
    if (run.crisp) { dropScripted(run.crisp); run.crisp = null; }
  },
  blips(run) {
    const me = run.ctx.me(), E = run.escape, out = [], Y = '#ffd23f', inE = me.veh === E;
    if (run.st === 'toEscape' || ((run.st === 'drive' || run.st === 'back') && !inE)) out.push({ x: E.x, z: E.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: 'Your Escape' });
    else if (run.st === 'drive') out.push({ x: run.lot.x, z: run.lot.z, type: null, color: Y, size: 6, label: '', name: SOOBWAY.name });
    else if (run.st === 'back') out.push({ x: DRIVEWAY.x, z: DRIVEWAY.z, type: null, color: Y, size: 6, label: '', name: HOME.name });
    if (run.tail && run.tail.v && !run.pitted) out.push({ x: run.tail.v.x, z: run.tail.v.z, type: null, color: '#e5484d', size: 4.5, label: '', name: 'WaterTwerks truck' });
    if (run.st === 'fight' && run.crisp && live(run.crisp)) out.push({ x: run.crisp.x, z: run.crisp.z, type: null, color: '#e5484d', size: 4.5, label: '', name: 'Crisp' });
    return out;
  },
};

// the lot in front of Soobway: the road edge nearest the shop, a little toward it
function lotSpot() {
  const q = W.nearestEdge(SOOBWAY.x, SOOBWAY.z, 80, (e) => e.cls !== 'motor');
  if (!q) return { x: SOOBWAY.x, z: SOOBWAY.z + 12 };
  const dx = SOOBWAY.x - q.x, dz = SOOBWAY.z - q.z, d = Math.hypot(dx, dz) || 1, k = Math.min(0.55, 12 / d);
  return { x: q.x + dx * k, z: q.z + dz * k };
}
function toSoobway(run) {
  const { ctx } = run;
  run.lot = run.lot || lotSpot();
  run.wp = { x: run.lot.x, z: run.lot.z }; ctx.waypoint(run.lot.x, run.lot.z);
  if (!run.dest) run.dest = marker(run, run.lot.x, run.lot.z, 0xffd23f, 3.5, 3);
  run.line('Drive to *Soobway* on S Oakwood Ave.');
}
function goBack(run) {
  const { ctx } = run;
  run.wp = { x: DRIVEWAY.x, z: DRIVEWAY.z }; ctx.waypoint(DRIVEWAY.x, DRIVEWAY.z);
  run.line('Drive back home.');
}

// Connor
function connor(run) {
  const { ctx } = run, me = ctx.me(), E = run.escape;
  run.st = 'busy'; E.speed = 0; ctx.holster();
  if (run.dest) { run.drop(run.dest); run.dest = null; }
  // he walks up to the driver's window
  const side = { x: E.x + Math.cos(E.h) * (E.T.wid / 2 + 0.8), z: E.z - Math.sin(E.h) * (E.T.wid / 2 + 0.8) };
  const from = { x: side.x + Math.sin(E.h) * 7, z: side.z + Math.cos(E.h) * 7 };
  const C = run.connor = person(run, 'teen', from.x, from.z, Math.atan2(side.x - from.x, side.z - from.z), CONNOR_LOOK.slice());
  const win = () => ({ x: E.x + Math.cos(E.h) * 0.3 + Math.sin(E.h) * 0.2, y: gy(E) + 1.25, z: E.z - Math.sin(E.h) * 0.3 + Math.cos(E.h) * 0.2 }); // (Flynn at the wheel)
  // Connor's close-ups from along the car's side (in front of him is the car itself), a little out from the door
  const atC = (dist, s) => { const out = E.h - Math.PI / 2, [fx, fz] = fwd(E.h + (s < 0 ? Math.PI : 0), dist + 0.4), [ox, oz] = fwd(out, -0.7), y = gy(C) + 1.6; return { cam: [C.x + fx + ox, y, C.z + fz + oz], look: [C.x, y - 0.05, C.z] }; };
  const atF = (s) => { const w = win(), [ox, oz] = fwd(E.h + Math.PI / 2, -2.2), [fx, fz] = fwd(E.h, 0.9 + s); return { cam: [w.x - ox * 0.0 + Math.cos(E.h) * 2.1 + fx, w.y + 0.1, w.z - Math.sin(E.h) * 2.1 + fz], look: [w.x, w.y, w.z] }; };
  run.cut([
    { dur: 3.6, cam: [E.x + Math.cos(E.h) * 6 + Math.sin(E.h) * 4, gy(E) + 2.2, E.z - Math.sin(E.h) * 6 + Math.cos(E.h) * 4], look: [side.x, gy(E) + 1.2, side.z],
      each: (k, dt) => { goTo(C, side.x, side.z, 1.4, dt, 0.3); }, line: ['Flynn', 'Soobway. Right on time.'] },
    () => { C.x = side.x; C.z = side.z; C.h = Math.atan2(E.x - C.x, E.z - C.z); C.script.speed = 0; return { dur: 3.2, ...atC(1.6, 0.4), line: ['Connor', "Flynn? Flynn ARNETT? From school?"] }; },
    () => ({ dur: 3.0, ...atF(0), line: ['Flynn', 'Connor? You buy from my dad?'] }),
    () => ({ dur: 3.6, ...atC(1.4, -0.3), at: () => shout(C, 'No no no no...'), line: ['Connor', "Your DAD sent YOU? Oh no. No no no. You're in it now? You're IN it?"] }),
    () => ({ dur: 4.4, ...atC(1.2, 0.3), line: ['Connor', "You have no idea what you're getting into, man. You don't get out of this. Nobody gets out."] }),
    () => ({ dur: 2.6, ...atF(0.3), line: ['Flynn', 'Cool story. Money?'] }),
    () => ({ dur: 3.6, ...atC(1.6, -0.4), line: ['Connor', "...Here. Just don't say I didn't warn you."] }),
  ], () => {
    ctx.camBehind(E.h);
    ctx.feed?.(keep('Flynn took the money for Tim'));
    C.script.speed = 0; run.connorGo = true;
    // Connor walks off into the shop
    const leave = () => { if (run.done || !live(C) || !run.connorGo) return; goTo(C, SOOBWAY.x, SOOBWAY.z, 1.6, 0.1); if (Math.hypot(C.x - SOOBWAY.x, C.z - SOOBWAY.z) > 1.5) setTimeout(leave, 100); else { dropScripted(C); } };
    leave();
    run.checkpoint('back');
    run.st = 'back'; run.backT = 0; run.out = false; goBack(run);
  });
}
// starting again from a checkpoint (index.js, after a fail), behind the fade
async function resume(run, cp, data) {
  const { ctx } = run;
  run.st = 'busy';
  const escAt = (x, z, h) => (run.escape = ownCar(x, z, h));
  if (cp === 'garage') {
    await ctx.teleport(GARAGE.x + 1, GARAGE.z, Math.PI / 2); if (run.done) return;
    escAt(DRIVEWAY.x + 0.5, DRIVEWAY.z, DRIVEWAY.h + Math.PI);
    run.st = 'toEscape'; run.line('Get in your *Escape*.');
    return;
  }
  if (cp === 'back') { // the money's in: in the Escape at Soobway, the drive home (and the WaterTwerks truck) again
    run.lot = lotSpot();
    const h = Math.atan2(DRIVEWAY.x - run.lot.x, DRIVEWAY.z - run.lot.z);
    await ctx.teleport(run.lot.x, run.lot.z, h); if (run.done) return;
    ctx.seat(escAt(run.lot.x, run.lot.z, h));
    run.st = 'back'; run.backT = 0; run.out = false; goBack(run);
    return;
  }
  // 'crisp': the Escape where it spun out, the truck behind it, Crisp at the back: straight into the fight
  const d = data || { x: DRIVEWAY.x - 60, z: DRIVEWAY.z, h: DRIVEWAY.h };
  await ctx.teleport(d.x, d.z, d.h); if (run.done) return;
  const E = escAt(d.x, d.z, d.h); run.pitted = true;
  const v = car(run, V.WORKVAN, E.x - Math.sin(E.h) * (E.T.len / 2 + 5), E.z - Math.cos(E.h) * (E.T.len / 2 + 5), E.h, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks';
  run.tail = { v, t: 0, gap: 30, close: true, trail: [] };
  const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.7), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.7) };
  const K = run.crisp = person(run, 'worker', rear.x, rear.z, E.h, CRISP_LOOK.slice());
  const side = { x: E.x + Math.cos(E.h) * (E.T.wid / 2 + 1.2), z: E.z - Math.sin(E.h) * (E.T.wid / 2 + 1.2) };
  ctx.place(side.x, W.groundHeight(side.x, side.z), side.z, Math.atan2(K.x - side.x, K.z - side.z));
  K.h = Math.atan2(side.x - K.x, side.z - K.z);
  fight(run);
}
// Flynn's rage goes off at Crisp (rage.js): he has to be beaten, not killed
function fight(run) {
  const { ctx } = run, K = run.crisp;
  run.checkpoint('crisp', { x: run.escape.x, z: run.escape.z, h: run.escape.h });
  ctx.camBehind(ctx.me().h); ctx.holster(); // (fists)
  // he hasn't hit his vape: the meter drops out from under him
  rage.start({ wreck: false, secs: 30, onEnd: () => { run.rageOver = true; } });
  K.temper = 'brawler'; K.hp = 4000; run.crispHp = K.hp; run.hits = 0; provoke(K);
  run.st = 'fight'; run.line('Beat up #Crisp#.');
}

// the WaterTwerks truck: it comes up behind on the road he just drove (a trail of his own positions), sits behind him for
// a while, then noses into his back quarter and turns him round (a PIT), and everything goes black
function startTail(run) {
  const { ctx } = run, E = run.escape;
  run.trail = run.trail || [];
  const back = E.h + Math.PI, x = E.x + Math.sin(back) * 45, z = E.z + Math.cos(back) * 45;
  const v = car(run, V.WORKVAN, x, z, E.h, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks';
  run.tail = { v, t: 0, gap: 30, close: false, trail: [{ x: E.x, z: E.z }] };
  run.subT = 0;
}
function stepTail(run, dt) {
  const { ctx } = run, T = run.tail, v = T.v, E = run.escape;
  if (run.pitted || carGone(v)) return;
  T.t += dt;
  // breadcrumbs of where the Escape went
  const last = T.trail[T.trail.length - 1];
  if (Math.hypot(E.x - last.x, E.z - last.z) > 3) T.trail.push({ x: E.x, z: E.z });
  if (T.t > 6 && !T.said) { T.said = true; cut.sub('Flynn', "Is that the WaterTwerks truck? Huh. Weird."); }
  if (T.t > 18) T.close = true;
  const want = T.close ? 3.2 : T.gap, d = Math.hypot(E.x - v.x, E.z - v.z);
  // follow the trail: head for the oldest breadcrumb still ahead of the truck
  while (T.trail.length > 1 && Math.hypot(T.trail[0].x - v.x, T.trail[0].z - v.z) < 4) T.trail.shift();
  const tgt = d < 12 || T.trail.length < 2 ? { x: E.x, z: E.z } : T.trail[0];
  const sp = Math.max(4, Math.abs(E.speed) + (d - want) * 0.6), h = Math.atan2(tgt.x - v.x, tgt.z - v.z);
  if (d > 70) { // fell far behind (a jump, a shortcut): it catches up out of sight
    const back = E.h + Math.PI; v.x = E.x + Math.sin(back) * 40; v.z = E.z + Math.cos(back) * 40; v.h = E.h; T.trail = [{ x: E.x, z: E.z }];
  } else {
    v.h += Math.atan2(Math.sin(h - v.h), Math.cos(h - v.h)) * Math.min(1, dt * 4);
    v.x += Math.sin(v.h) * sp * dt; v.z += Math.cos(v.h) * sp * dt; v.speed = sp; v.vx = Math.sin(v.h) * sp; v.vz = Math.cos(v.h) * sp;
  }
  v.y = W.groundHeight(v.x, v.z);
  if (T.close && d < 4.6 && run.ctx.me().veh === E) pit(run);
}
function pit(run) {
  const { ctx } = run, E = run.escape, v = run.tail.v;
  run.pitted = true; run.st = 'busy';
  ctx.crunch?.(E);
  // the Escape spins out
  let t = 0, spin = (Math.random() < 0.5 ? -1 : 1) * 5.5;
  const sx = Math.cos(E.h) * spin * 0.6, sz = -Math.sin(E.h) * spin * 0.6;
  const go = () => {
    if (run.done) return;
    t += 0.033; const k = Math.max(0, 1 - t / 1.3);
    E.h += spin * 0.033 * k; E.x += sx * 0.033 * k; E.z += sz * 0.033 * k; E.speed *= 0.86; E.vx = (E.vx || 0) * 0.86; E.vz = (E.vz || 0) * 0.86;
    v.speed *= 0.9;
    if (t < 1.3) setTimeout(go, 33);
    else blackout(run);
  };
  go();
}
// black: the truck parks behind him; he comes to with Crisp going through the back of the Escape
function blackout(run) {
  const { ctx } = run, E = run.escape, v = run.tail.v;
  ctx.fade(true); E.speed = 0;
  setTimeout(() => {
    if (run.done) return;
    E.speed = 0; E.vx = E.vz = 0;
    v.h = E.h; v.x = E.x - Math.sin(E.h) * (E.T.len / 2 + v.T.len / 2 + 2.5); v.z = E.z - Math.cos(E.h) * (E.T.len / 2 + v.T.len / 2 + 2.5); v.speed = 0; v.vx = v.vz = 0;
    v.y = W.groundHeight(v.x, v.z);
    const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.7), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.7) };
    const K = run.crisp = person(run, 'worker', rear.x, rear.z, E.h, CRISP_LOOK.slice());
    K.script.pose = { point: true };
    const win = { x: E.x + Math.cos(E.h) * 0.3, y: gy(E) + 1.25, z: E.z - Math.sin(E.h) * 0.3 };
    const wake = { dur: 4.2, cam: [win.x + Math.sin(E.h) * 0.2, win.y + 0.05, win.z + Math.cos(E.h) * 0.2], look: [rear.x, gy(E) + 1.1, rear.z], line: ['Crisp', "I can't find the bricks. This is the car doing the drop, right? White Escape?"],
      at: () => ctx.fade(false) };
    run.cut([
      wake,
      () => { ctx.exitCar(); const m = ctx.me(); m.h = Math.atan2(K.x - m.x, K.z - m.z); K.h = Math.atan2(m.x - K.x, m.z - K.z); K.script.pose = 'stand'; return { dur: 3.2, ...overShoulder(K, m), line: ['Flynn', 'What the hell are you doing in my car, Crisp?'] }; },
      () => ({ dur: 3.6, ...onFace(K, 2.2, 0.4), line: ['Crisp', "Flynn? ...Oh. We got the wrong car. No way you're doing the drop. You're a loser."] }),
      () => ({ dur: 3.2, ...onFace(K, 2.0, -0.4), line: ['Crisp', "So how's dishwashing at GBC going, buddy?"] }),
      () => ({ dur: 2.6, ...onFace(ctx.me(), 2.0, 0.4), line: ['Flynn', "It's going good, actually."] }),
      () => ({ dur: 4.2, ...onFace(K, 2.0, 0.4), line: ['Crisp', "Going good? Lisa canned you, man! Fired from washing DISHES! That's gotta be a record!"] }),
      () => ({ dur: 2.4, ...onFace(ctx.me(), 1.6, 0), line: ['Flynn', '...'] }),
    ], () => fight(run));
  }, 2200);
}
function stepFight(run, dt) {
  const K = run.crisp, me = run.ctx.me();
  if (!K || K.dead) { run.fail('You killed Crisp'); return; }
  if (K.hp < run.crispHp - 1) { run.hits++; run.crispHp = K.hp; if (run.hits < 5) shout(K, CRISP_TAUNTS); }
  if (me.veh) { run.line('Get out and beat up #Crisp#.'); }
  if (run.hits >= 5 || K.hp < 400) crispCries(run);
}
// down and crying: a new, scripted Crisp where the old one lay; he runs to the truck and goes
function crispCries(run) {
  const { ctx } = run, me = ctx.me(), old = run.crisp, v = run.tail.v;
  run.st = 'busy';
  const at = { x: old.x, z: old.z };
  dropScripted(old);
  const K = run.crisp = person(run, 'worker', at.x, at.z, Math.atan2(me.x - at.x, me.z - at.z), CRISP_LOOK.slice());
  K.script.pose = { cower: true };
  setTimeout(() => {
    if (run.done) return;
    if (rage.busy()) rage.stop();
    run.cut([
      () => ({ dur: 3.4, ...onFace(K, 2.0, 0.4, 1.2), line: ['Crisp', "(crying) OW! Okay! OKAY! You psycho! You broke my shades!"] }),
      () => { K.script.pose = 'stand'; return { dur: 3.0, ...onFace(K, 2.4, -0.5), line: ['Crisp', 'Go fuck yourself, Flynn!'] }; },
      () => ({ dur: 3.2, cam: [v.x + Math.cos(v.h) * 6, gy(v) + 2.2, v.z - Math.sin(v.h) * 6], look: [v.x, gy(v) + 1, v.z],
        each: (k, dt) => { if (k < 0.7) goTo(K, v.x + Math.cos(v.h) * 1.4, v.z - Math.sin(v.h) * 1.4, 4, dt, 0.4); else if (run.crisp) { dropScripted(K); run.crisp = null; } } }),
    ], () => {
      if (run.crisp) { dropScripted(run.crisp); run.crisp = null; }
      drive(v, 30);
      ctx.camBehind(ctx.me().h);
      call(run);
    });
  }, 1200);
}
function call(run) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy';
  setTimeout(() => {
    if (run.done) return;
    run.cut([
      () => ({ dur: 3.4, ...onFace(me, 2.0, 0.5), at: () => ctx.phone?.(true), line: ['Flynn', 'Dad. WaterTwerks just PIT\'d me on the way back.'] }),
      () => ({ dur: 3.0, ...onFace(me, 2.2, -0.5), line: ['Tim', 'They WHAT? Did they get the money? The bricks?'] }),
      () => ({ dur: 4.4, ...onFace(me, 2.0, 0.5), line: ['Flynn', 'No. Crisp looked right at me and said I was too much of a loser to be doing a drop.'] }),
      () => ({ dur: 3.0, ...onFace(me, 2.4, -0.4), line: ['Tim', '...Crisp. Of course it was Crisp.'] }),
      () => ({ dur: 3.6, ...onFace(me, 1.9, 0.3), line: ['Tim', 'Get home. You have a LOT to learn about WaterTwerks.'] }),
    ], () => { ctx.phone?.(false); ctx.camBehind(me.h); ctx.addCash(1000, keep("Tim's cut for the drop")); run.pass('The First Drop'); });
  }, 1500);
}
