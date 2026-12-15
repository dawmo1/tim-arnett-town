// Mission 3, The First Drop (docs/story.md):
//  1. About 6-7 minutes of freeplay after Mission 2, Tim texts the drop. Start at the garage at 931 Robin Ct.
//  2. Flynn loads the bricks into his white Escape and drives to Soobway on S Oakwood Ave.
//  3. Connor (from school) buys: he's tweaking, angry Flynn's in it, warns him he won't get out. Flynn takes the money.
//  4. On the way back the WaterTwerks company truck tails him, then PITs him. Blackout.
//  5. He comes to with Crisp, his old boss, going through the back of the Escape: "wrong car, Flynn's a loser",
//     the GBC dishwasher dig. Flynn's rage goes off (rage.js): he beats Crisp, who cries and drives off.
//  6. Flynn calls Tim: "you have a lot to learn about WaterTwerks".
// Dialogue is a placeholder for Dain to rewrite.
import * as THREE from 'three';
import { keep } from '../mode.js';
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, marker, carGone, person, live, drive, prop, goTo, shout } from '../../events/kit.js';
import { provoke, dropScripted } from '../../npc.js';
import { setProp } from '../../character.js';
import { HOME, DRIVEWAY, ESCAPE_COLOR } from '../cast.js';
import * as rage from '../rage.js';
import * as cut from '../cutscene.js';
import { brickBox, brickMesh, wtLivery } from '../props.js';
import { place as ownCar } from '../escape.js'; // (Flynn's own Escape: moved where the story needs it, never a new one)

// Soobway (the sandwich shop's parody), 1325 S Oakwood Ave, Geneseo: the shop and a spot in front of it
const SOOBWAY = { name: 'Soobway', x: 34917, z: 9860 };
const CONNOR_LOOK = [2, 2, 10, 1, 3, 1, 5, 2, 0, 4, 21, 0, 1, 0, 0, 0, 0, 0, 0, 7]; // skinny teen, buzz cut, grey hoodie, black sweats
const CRISP_LOOK = [2, 0, 10, 2, 4, 2, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 2, 0, 0, 7]; // Dain's photo (2026-12-15): young, messy dark-brown curls, olive skin, a big grin, a thin goatee, a white polo, jeans, sneakers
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
// a two-person talk, as in Missions 1 and 2: every camera stays on one side of the line between them (P), over the
// listener's shoulder, so it never ends up inside the other person or the car
function ots(listener, speaker, P, side = 0.75, back = 1.0) {
  let ux = speaker.x - listener.x, uz = speaker.z - listener.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  return { cam: [listener.x - ux * back + P.px * side, gy(listener) + 1.68, listener.z - uz * back + P.pz * side], look: [speaker.x, gy(speaker) + 1.5, speaker.z], fov: 38 };
}
// the Crisp talk's marks: both stand along the open side of the Escape (whichever side has room), Crisp by the back
// corner, Flynn by his door, facing each other; P points away from the car
function crispMarks(E) {
  const fx = Math.sin(E.h), fz = Math.cos(E.h), off = E.T.wid / 2 + 1.5, back = E.T.len / 2 + 0.4;
  const at = (s) => { const rx = Math.cos(E.h) * s, rz = -Math.sin(E.h) * s;
    return { P: { px: rx, pz: rz }, f: { x: E.x + rx * off + fx * 0.1, z: E.z + rz * off + fz * 0.1 }, k: { x: E.x + rx * off - fx * back, z: E.z + rz * off - fz * back } }; };
  const ok = (m) => { const y = gy(E); return W.canStand(m.f.x, m.f.z, y) && W.canStand(m.k.x, m.k.z, y) && W.canStand(m.f.x + m.P.px * 1.2, m.f.z + m.P.pz * 1.2, y); };
  const a = at(-1), b = at(1);
  return ok(a) || !ok(b) ? a : b;
}
function stageCrisp(run) {
  const { ctx } = run, E = run.escape, K = run.crisp, M = run.marks3 || (run.marks3 = crispMarks(E));
  if (ctx.me().veh) ctx.eject();
  ctx.place(M.f.x, W.groundHeight(M.f.x, M.f.z), M.f.z, Math.atan2(M.k.x - M.f.x, M.k.z - M.f.z));
  if (K && K.script) { K.x = M.k.x; K.z = M.k.z; K.y = W.groundHeight(K.x, K.z); K.h = Math.atan2(M.f.x - K.x, M.f.z - K.z); K.script.pose = 'stand'; K.g?.position.set(K.x, K.y, K.z); }
  return M;
}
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
    // the bricks: in a box marked XMAS LIGHTS on the garage floor in the back corner (Dain, 2026-12-14 evening: "make the
    // bricks look way better", and the parts of the mission cinematic)
    const bx = new THREE.Vector3(GARAGE.x - 0.9, g, GARAGE.z - 0.7);
    const crate = brickBox(6); crate.position.copy(bx); crate.rotation.y = 0.25; ctx.scene.add(crate); run.props.push(crate);
    run.st = 'busy';
    const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.6), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.6) };
    const top = [bx.x, g + 0.32, bx.z];
    let held = null;
    run.cut([
      // night, the garage door, a slow crane down onto it
      { dur: 4.6, title: 'The First Drop', fade: 'in', fov: 42, to: { fov: 38, cam: [GARAGE.x + 9, g + 1.8, GARAGE.z - 0.2] }, cam: [GARAGE.x + 13, g + 5.5, GARAGE.z + 1.5], look: [GARAGE.x - 1, g + 1.1, GARAGE.z], slow: true,
        at: () => ctx.place(GARAGE.x + 0.6, g, GARAGE.z - 0.4, -Math.PI / 2 - 0.3) },
      // low behind the boxes: Flynn steps in
      () => ({ dur: 3.2, fov: 50, cam: [bx.x - 0.15, g + 0.35, bx.z - 0.35], look: [ctx.me().x, g + 1.3, ctx.me().z], to: { look: [bx.x + 1.3, g + 1.2, bx.z + 0.2] }, raw: true, shake: 0.006,
        each: (k) => { const me = ctx.me(); me.x = GARAGE.x + 0.9 - k * 0.6; me.z = GARAGE.z - 0.5 - k * 0.1; me.h = -Math.PI / 2 - 0.25; me.moveSpeed = 1.4 * (1 - k); }, line: ['Flynn', 'Behind the Christmas stuff. Classic Tim.'] }),
      // the macro: down into the box, the stamp in the middle of the frame
      { dur: 3.8, fov: 30, to: { fov: 22, cam: [top[0] + 0.25, top[1] + 0.45, top[2] + 0.35] }, cam: [top[0] + 0.55, top[1] + 0.75, top[2] + 0.75], look: [top[0], top[1] - 0.02, top[2]], raw: true, shake: 0.004, slow: true,
        line: ['Flynn', '...Oh. Those are bricks. Like, BRICK bricks.'] },
      // over his shoulder as he picks one up and turns it in the light
      () => { const me = ctx.me(), h = me.h, [fx, fz] = fwd(h, 1), [sx, sz] = fwd(h + Math.PI / 2, 1), hy = (me.y ?? g) + 1.12;
        const hand = { x: me.x + fx * 0.38, z: me.z + fz * 0.38 }; // (held up in front of his chest, turning it in the light)
        return { dur: 3.4, fov: 34, cam: [me.x + fx * 1.55 + sx * 0.7, hy + 0.32, me.z + fz * 1.55 + sz * 0.7], look: [hand.x, hy + 0.18, hand.z], raw: true, shake: 0.008,
        at: () => { held = brickMesh(); held.position.set(hand.x, hy - 0.3, hand.z); held.rotation.set(0.5, h, 0.15); ctx.scene.add(held); run.props.push(held); },
        each: (k) => { if (held) { held.position.y = hy - 0.3 + Math.min(1, k * 3) * 0.3; held.rotation.set(0.5 - Math.min(1, k * 3) * 0.35, h + 0.3 + k * 1.2, 0.15); } },
        line: ['Flynn', 'Tim stamped them. With a cowboy hat. Of course he did.'] }; },
      // the duffel goes on his shoulder; at the back of the Escape
      { dur: 3.6, fov: 44, cam: [rear.x + Math.cos(E.h) * 3.4 - Math.sin(E.h) * 1.4, g + 1.7, rear.z - Math.sin(E.h) * 3.4 - Math.cos(E.h) * 1.4], to: { cam: [rear.x + Math.cos(E.h) * 2.8 - Math.sin(E.h) * 1.0, g + 1.45, rear.z - Math.sin(E.h) * 2.8 - Math.cos(E.h) * 1.0] }, look: [rear.x, g + 1.0, rear.z], line: ['Flynn', 'Six bricks. Under the spare. Nobody looks under the spare.'],
        at: () => { crate.parent?.remove(crate); held?.parent?.remove(held); ctx.carry?.('duffel', true); ctx.place(rear.x, g, rear.z, E.h); ctx.sound?.('thud'); } },
      // close on him: the line, a long lens
      () => ({ dur: 3.4, ...onFace(ctx.me(), 2.6, 0.45), fov: 32, at: () => ctx.carry?.('duffel', false), line: ['Flynn', "Soobway. Don't speed. Don't be weird."] }),
    ], () => { crate.parent?.remove(crate); held?.parent?.remove(held); ctx.carry?.('duffel', false); // (a skipped scene leaves none of its props behind)
      ctx.camBehind(ctx.me().h); run.checkpoint('garage'); run.st = 'toEscape'; run.line('Get in your *Escape*.'); });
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
  const toShop = Math.atan2(SOOBWAY.x - side.x, SOOBWAY.z - side.z), from = { x: side.x + Math.sin(toShop) * 7, z: side.z + Math.cos(toShop) * 7 }; // (out of the shop's side)
  const C = run.connor = person(run, 'teen', from.x, from.z, Math.atan2(side.x - from.x, side.z - from.z), CONNOR_LOOK.slice());
  const win = () => ({ x: E.x + Math.cos(E.h) * 0.3 + Math.sin(E.h) * 0.2, y: gy(E) + 1.25, z: E.z - Math.sin(E.h) * 0.3 + Math.cos(E.h) * 0.2 }); // (Flynn at the wheel)
  // Connor's close-ups from along the car's side (in front of him is the car itself), a little out from the door
  const atC = (dist, s) => { const out = E.h - Math.PI / 2, [fx, fz] = fwd(E.h + (s < 0 ? Math.PI : 0), dist + 0.4), [ox, oz] = fwd(out, -0.7), y = gy(C) + 1.6; return { cam: [C.x + fx + ox, y, C.z + fz + oz], look: [C.x, y - 0.05, C.z] }; };
  const atF = (s) => { const w = win(), [ox, oz] = fwd(E.h + Math.PI / 2, -2.2), [fx, fz] = fwd(E.h, 0.9 + s); return { cam: [w.x - ox * 0.0 + Math.cos(E.h) * 2.1 + fx, w.y + 0.1, w.z - Math.sin(E.h) * 2.1 + fz], look: [w.x, w.y, w.z] }; };
  // (Dain, 2026-12-14 evening: "make the interaction between Connor and Flynn better ... cinematic"): Connor comes
  // out of the shop scanning the lot, a tracking shot as he crosses to the window, long-lens close-ups that get
  // tighter and shakier as he loses it, a dutch tilt on the warning, the envelope through the window in close-up.
  const rx = Math.cos(E.h), rz = -Math.sin(E.h); // (to the car's right: the driver's side here)
  const gC = () => gy(C) + 1.58;
  // Connor faces the car, so his face is seen from along its side: toward the front (s > 0) or the back, a little in
  const P = (dist, s, up, fov, extra = {}) => { const k = s < 0 ? -1 : 1, fx = Math.sin(E.h) * dist * k, fz = Math.cos(E.h) * dist * k, inn = 0.35 + Math.abs(s) * 0.4; return { cam: [C.x + fx - rx * inn, gC() + up, C.z + fz - rz * inn], look: [C.x, gC() - 0.04, C.z], fov, raw: true, ...extra }; };
  // Flynn through the windscreen, a touch to his side (Connor's at the door window)
  const F = (fov, side = 0.25, extra = {}) => { const w = win(); return { cam: [w.x + Math.sin(E.h) * 2.7 + rx * (0.3 + side), w.y + 0.22, w.z + Math.cos(E.h) * 2.7 + rz * (0.3 + side)], look: [w.x, w.y + 0.02, w.z], fov, raw: true, ...extra }; };
  const pose_ = (p) => { if (live(C)) C.script.pose = p; };
  // (Dain 2026-12-15: "improve the connor cutscene way more"): Flynn's view of him coming across the lot from inside the
  // car, the knock, over-the-shoulder reverses through the open window, a cruiser rolling past that freezes Connor
  // mid-panic, the envelope, and a WaterTwerks van parked across the street the whole time (the tail that comes later)
  const road = W.nearestEdge(E.x, E.z, 70, (e) => e.cls !== 'motor' && !e.bridge);
  const rd = road ? { x: road.x, z: road.z, h: road.h, w: road.e?.width || 8 } : { x: E.x + rx * 18, z: E.z + rz * 18, h: E.h, w: 8 };
  const along = (d, lane) => ({ x: rd.x + Math.sin(rd.h) * d + Math.cos(rd.h) * lane, z: rd.z + Math.cos(rd.h) * d - Math.sin(rd.h) * lane });
  // the van: across the road from the car, 20 m down it, nose toward us
  const vSide = (Math.cos(rd.h) * (E.x - rd.x) - Math.sin(rd.h) * (E.z - rd.z)) > 0 ? -1 : 1; // (the far side of the road from the Escape)
  const vp = along(20, vSide * (rd.w / 2 + 1.6));
  const van = run.watchVan = car(run, V.WORKVAN, vp.x, vp.z, rd.h + Math.PI, 0xf4f4f4); van.mission = true; van.npcDriver = true; van.name = 'WaterTwerks';
  van.crew = { n: 1, role: null, seed: 0.77, looks: [CRISP_LOOK.slice()] }; wtLivery(van);
  // the cruiser: rolls past slow in the near lane
  let cop = null;
  const copAt = (k) => { if (!cop) return; const p = along(-22 + k * 30, -vSide * rd.w / 4); cop.x = p.x; cop.z = p.z; cop.h = rd.h; cop.y = W.groundHeight(p.x, p.z); cop.speed = 7.5; cop.vx = Math.sin(rd.h) * 7.5; cop.vz = Math.cos(rd.h) * 7.5; };
  const sideOf = (o, d) => [o.x + rx * d, o.z + rz * d];
  run.cut([
    // high and wide over the lot: the Escape idling under the sign, Connor coming out of the door
    { dur: 4.2, fade: 'in', fov: 46, cam: [E.x + rx * 14 + Math.sin(E.h) * 9, gy(E) + 4.5, E.z + rz * 14 + Math.cos(E.h) * 9], to: { cam: [E.x + rx * 9 + Math.sin(E.h) * 6, gy(E) + 3.2, E.z + rz * 9 + Math.cos(E.h) * 6], fov: 40 }, look: [side.x, gy(E) + 1.1, side.z], slow: true,
      each: (k, dt) => { goTo(C, side.x, side.z, 1.25, dt, 0.3); pose_({ look: Math.sin(k * 9) * 0.8 }); }, line: ['Flynn', 'Soobway. Right on time.'] },
    // from the passenger seat: Flynn's shoulder in the foreground, Connor crossing to the driver's window, glancing round
    { dur: 3.4, fov: 50, inCar: true, raw: true, shake: 0.008, cam: [0, 0, 0], look: [0, 0, 0],
      at() { this.each(0, 0); },
      each(k, dt) { if (dt) goTo(C, side.x, side.z, 1.15, dt, 0.3); pose_({ look: Math.sin(k * 10) * 0.9 }); const [px, pz] = sideOf(E, -0.7); this.cam = [px - Math.sin(E.h) * 0.45, gy(E) + 1.12, pz - Math.cos(E.h) * 0.45]; this.look = [C.x, gy(C) + 1.45, C.z]; } },
    // the knock: low off the front fender, along the door; two raps on the glass and the window comes down
    () => { C.x = side.x; C.z = side.z; C.h = Math.atan2(E.x - C.x, E.z - C.z); C.script.speed = 0; pose_({ reach: true });
      const [ox, oz] = sideOf(E, E.T.wid / 2 + 0.35), [fx, fz] = fwd(E.h, 2.3), w = win();
      return { dur: 1.9, fov: 30, raw: true, inCar: true, shake: 0.004, cam: [ox + fx, gy(E) + 1.05, oz + fz], look: [w.x + rx * 0.7, w.y + 0.05, w.z + rz * 0.7],
        at: () => { ctx.sfx?.('Thud', 0.35, C.x, C.z); setTimeout(() => ctx.sfx?.('Thud', 0.35, C.x, C.z), 260); } }; },
    () => { pose_({ lean: true }); return { ...P(2.5, 0.45, 0.05, 34), dur: 3.2, line: ['Connor', 'Flynn? Flynn ARNETT? From school?'] }; },
    // Flynn, over Connor's shoulder through the open window
    () => { const w = win(), [bx, bz] = fwd(C.h, -0.55), [sx, sz] = fwd(C.h + Math.PI / 2, 0.32);
      return { dur: 3.0, fov: 34, raw: true, inCar: true, cam: [C.x + bx + sx, gy(C) + 1.62, C.z + bz + sz], look: [w.x, w.y + 0.02, w.z], line: ['Flynn', 'Connor? You buy from my dad?'] }; },
    // he backs off the door, hands up, losing it
    () => ({ ...P(2.6, -0.3, 0.02, 34, { shake: 0.035 }), dur: 3.4, at: () => { pose_({ chat: true, scared: true }); shout(C, 'No no no no...'); },
      line: ['Connor', "Your DAD sent YOU? Oh no. No no no. You're in it now? You're IN it?"] }),
    // a cruiser rolls by: he freezes, hands down, all smiles, watching it go; long lens over the Escape's roof
    () => { cop = car(run, V.POLICE, rd.x, rd.z, rd.h); cop.mission = true; cop.npcDriver = true; copAt(0);
      // from in front of him, the road behind him: the cruiser slides through the background
      const ax = C.x - rd.x, az = C.z - rd.z, al = Math.hypot(ax, az) || 1, cx = C.x + (ax / al) * 6.5, cz = C.z + (az / al) * 6.5;
      return { dur: 4.0, fov: 30, raw: true, inCar: true, shake: 0.006, cam: [cx, gy(C) + 1.55, cz], look: [C.x - (ax / al) * 4, gy(C) + 1.25, C.z - (az / al) * 4], to: { fov: 26 },
        at: () => pose_({ look: 0 }), each: (k) => { copAt(k); if (live(C) && cop) { const a = Math.atan2(cop.x - C.x, cop.z - C.z); pose_({ look: Math.max(-1.2, Math.min(1.2, ((a - C.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) }); } },
        line: ['Connor', '...Be cool. Be cool. Be COOL.'] }; },
    // the warning: tight, tilted, the handheld shaking
    () => { if (cop) { cop.x += 4000; cop.speed = 0; } C.x = side.x; C.z = side.z; return { ...P(2.0, 0.25, 0.0, 30, { shake: 0.045, roll: 0.06, to: { roll: 0.11, fov: 25 } }), dur: 4.6, slow: true, at: () => pose_({ point: true }), line: ['Connor', "You have no idea what you're getting into, man. You don't get out of this. Nobody gets out."] }; },
    // Flynn doesn't blink: tight through the window over the other shoulder
    () => { const w = win(), [bx, bz] = fwd(C.h, -0.6), [sx, sz] = fwd(C.h + Math.PI / 2, -0.4);
      return { dur: 2.6, fov: 26, raw: true, inCar: true, cam: [C.x + bx + sx, gy(C) + 1.68, C.z + bz + sz], look: [w.x, w.y + 0.04, w.z], to: { fov: 22 }, line: ['Flynn', 'Cool story. Money?'] }; },
    // the hand-off (Dain 2026-12-15: "the money doesn't even look like money and they don't even hand it off"): from
    // off the front fender, Connor's stack of hundreds in his hand, his arm out to the window; Flynn reaches out of it
    // and takes it, and the stack goes from one hand to the other
    () => { const w = win(), [fx, fz] = fwd(E.h, 1.9);
      let swapped = false;
      return { dur: 3.2, fov: 34, inCar: true, raw: true, shake: 0.004,
        cam: [w.x + fx + rx * 1.35, w.y + 0.08, w.z + fz + rz * 1.35], look: [w.x + rx * 0.55, w.y - 0.12, w.z + rz * 0.55], to: { fov: 30 },
        at: () => { pose_({ chat: true }); if (live(C)) { const [bx, bz] = fwd(C.h, -0.15); C.x += bx; C.z += bz; setProp(C.ch, 'bills', true); } }, // (a step back: arms out, his hands stop at the window)
        each: (k) => {
          if (k > 0.12 && k < 0.2) { pose_({ reach: true }); ctx.act?.('carTake', 2.4); }
          if (k > 0.52 && !swapped) { swapped = true; if (live(C)) setProp(C.ch, 'bills', false); ctx.carry?.('billsL', true); }
          if (k > 0.62) pose_({ chat: true });
        } }; },
    // backing off toward the shop, two fingers at his eyes, then at Flynn
    () => ({ ...P(3.0, -0.4, 0.05, 36), at: () => { if (live(C)) setProp(C.ch, 'bills', false); ctx.carry?.('billsL', true); pose_({ point: true }); }, dur: 3.4,
      each: (k, dt) => { const [bx, bz] = fwd(C.h, -1); C.x += bx * dt * 0.7; C.z += bz * dt * 0.7; }, line: ['Connor', "...Here. Just don't say I didn't warn you."] }),
    // the last look: from behind the Escape, a slow push past it onto the white van parked across the street, idling
    () => { const [bx, bz] = fwd(E.h, -6.5), [sx, sz] = sideOf(E, -1.2);
      return { dur: 3.6, fov: 40, raw: true, cam: [sx + bx, gy(E) + 1.6, sz + bz], look: [van.x, gy(van) + 1.3, van.z], to: { fov: 22, cam: [sx + bx * 0.75, gy(E) + 1.55, sz + bz * 0.75] }, slow: true, shake: 0.004,
        at: () => { pose_({ look: 0 }); C.script.speed = 0; } }; },
  ], () => {
    ctx.camBehind(E.h);
    ctx.carry?.('billsL', false); if (live(C)) setProp(C.ch, 'bills', false); pose_({ look: 0 }); // (skipped mid-scene: no cash left in the air)
    if (run.watchVan) { run.watchVan.x += 4000; run.watchVan.speed = 0; } // (gone while the camera's away: the van that tails him is its own)
    if (cop) { cop.x += 4000; cop.speed = 0; }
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
  const v = car(run, V.WORKVAN, E.x - Math.sin(E.h) * (E.T.len / 2 + 5), E.z - Math.cos(E.h) * (E.T.len / 2 + 5), E.h, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks'; wtLivery(v); // (the company decals, as in M4 / M5)
  run.tail = { v, t: 0, gap: 30, close: true, trail: [] };
  const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.7), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.7) };
  const K = run.crisp = person(run, 'worker', rear.x, rear.z, E.h, CRISP_LOOK.slice());
  stageCrisp(run);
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
  const v = car(run, V.WORKVAN, x, z, E.h, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks'; wtLivery(v); // (the company decals, as in M4 / M5)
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
  // contact (Dain 2026-12-15): the truck reaching the Escape, or Flynn if he's out of it (thrown through the windscreen
  // by a hit, or got out), goes straight to the blackout and Crisp; the PIT spin only plays with him at the wheel. It
  // used to wait for him to be in the car, so the truck chased an empty Escape for ever.
  const me = run.ctx.me(), inE = me.veh === E, md = Math.hypot(me.x - v.x, me.z - v.z);
  if (T.t > 2 && (d < (T.close ? 4.6 : 5.4) || (!inE && md < 4))) { if (inE && !me.rag) pit(run); else { run.pitted = true; run.st = 'busy'; run.ctx.crunch?.(E); blackout(run); } }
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
    // he comes to at the wheel whatever happened on the way (thrown out, got out): back in the seat, the car fit to drive
    if (ctx.me().veh !== E || ctx.me().rag) ctx.seat(E);
    E.hp = Math.max(E.hp, E.T.hp * 0.45); if (E.burnAt) { E.burnAt = 0; if (E.fire) { ctx.unfire?.(E.fire); E.fire = null; } } // (a fire from the hit goes out)
    E.speed = 0; E.vx = E.vz = 0;
    v.h = E.h; v.x = E.x - Math.sin(E.h) * (E.T.len / 2 + v.T.len / 2 + 2.5); v.z = E.z - Math.cos(E.h) * (E.T.len / 2 + v.T.len / 2 + 2.5); v.speed = 0; v.vx = v.vz = 0;
    v.y = W.groundHeight(v.x, v.z);
    const rear = { x: E.x - Math.sin(E.h) * (E.T.len / 2 + 0.7), z: E.z - Math.cos(E.h) * (E.T.len / 2 + 0.7) };
    const K = run.crisp = person(run, 'worker', rear.x, rear.z, E.h, CRISP_LOOK.slice());
    K.script.pose = { point: true };
    const M = run.marks3 = crispMarks(E), g = gy(E), fx = Math.sin(E.h), fz = Math.cos(E.h), P = M.P, me = ctx.me();
    // coming to: low by the front wheel on the open side, down the length of the car to Crisp at the back (the old
    // view from the driver's seat was the back of a headrest)
    const wake = { dur: 4.2, inCar: true, raw: true, fov: 46, to: { fov: 40 }, cam: [E.x + fx * (E.T.len / 2 + 1.6) + P.px * (E.T.wid / 2 + 1.5), g + 0.7, E.z + fz * (E.T.len / 2 + 1.6) + P.pz * (E.T.wid / 2 + 1.5)], look: [rear.x + P.px * 0.3, g + 1.0, rear.z + P.pz * 0.3], slow: true,
      line: ['Crisp', "I can't find the bricks. This is the car doing the drop, right? White Escape?"], at: () => ctx.fade(false) };
    const say = (who, l, sp, text, dur, side) => ({ dur, raw: true, ...ots(l, sp, P, side), line: [who, text] });
    run.cut([
      wake,
      () => { stageCrisp(run); return say('Flynn', K, me, 'What the hell are you doing in my car, Crisp?', 3.2); },
      () => say('Crisp', me, K, "Flynn? ...Oh. We got the wrong car. No way you're doing the drop. You're a loser.", 3.6),
      () => say('Crisp', me, K, "So how's dishwashing at GBC going, buddy?", 3.2, 0.55),
      () => say('Flynn', K, me, "It's going good, actually.", 2.6),
      () => say('Crisp', me, K, "Going good? Lisa canned you, man! Fired from washing DISHES! That's gotta be a record!", 4.2),
      () => ({ ...say('Flynn', K, me, '...', 2.4, 0.45), fov: 30 }),
    ], () => { ctx.fade(false); if (ctx.me().veh || K.script?.pose !== 'stand') stageCrisp(run); fight(run); }); // (skipped: out of the car and on his mark all the same)
  }, 2200);
}
function stepFight(run, dt) {
  const K = run.crisp, me = run.ctx.me();
  if (!K || K.dead) { run.fail('You killed Crisp'); return; }
  if (K.hp < run.crispHp - 1) { run.hits++; run.crispHp = K.hp; if (run.hits < 5) shout(K, CRISP_TAUNTS); }
  if (me.veh) { run.line('Get out and beat up #Crisp#.'); }
  if (run.hits >= 5 || K.hp < 400) crispCries(run);
}
// which side of the line a -> b is the one away from car E
function sideOf(a, b, E) {
  let ux = b.x - a.x, uz = b.z - a.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const s = ((a.x - E.x) * -uz + (a.z - E.z) * ux) >= 0 ? 1 : -1;
  return { px: -uz * s, pz: ux * s };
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
      // side-on to the two of them, from the side away from the cars (a camera in front of Crisp sat inside Flynn)
      () => { const P = sideOf(K, me, run.escape); return { dur: 3.4, ...ots(me, K, P, 0.9, 1.2), look: [K.x, gy(K) + 0.8, K.z], line: ['Crisp', "(crying) OW! Okay! OKAY! You psycho! You broke my shades!"] }; },
      () => { K.script.pose = 'stand'; const P = sideOf(K, me, run.escape); return { dur: 3.0, ...ots(me, K, P, 0.7, 1.0), line: ['Crisp', 'Go fuck yourself, Flynn!'] }; },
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
      () => ({ dur: 3.4, ...onFace(me, 2.0, 0.5), at: () => ctx.call?.(true), line: ['Flynn', 'Dad. WaterTwerks just PIT\'d me on the way back.'] }),
      () => ({ dur: 3.0, ...onFace(me, 2.2, -0.5), line: ['Tim', 'They WHAT? Did they get the money? The bricks?'] }),
      () => ({ dur: 4.4, ...onFace(me, 2.0, 0.5), line: ['Flynn', 'No. Crisp looked right at me and said I was too much of a loser to be doing a drop.'] }),
      () => ({ dur: 3.0, ...onFace(me, 2.4, -0.4), line: ['Tim', '...Crisp. Of course it was Crisp.'] }),
      () => ({ dur: 3.6, ...onFace(me, 1.9, 0.3), line: ['Tim', 'Get home. You have a LOT to learn about WaterTwerks.'] }),
    ], () => { ctx.call?.(false); ctx.camBehind(me.h); ctx.addCash(1000, keep("Tim's cut for the drop")); run.pass('The First Drop'); });
  }, 1500);
}
