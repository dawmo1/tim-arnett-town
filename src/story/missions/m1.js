// Mission 1, Cologne Run (docs/story.md):
//  1. Flynn takes Tim's black pickup from the driveway at 931 Robin Ct and drives to SouthPark Mall in Moline.
//  2. He robs Eau Bro, the mall's cologne shop, into his Midwestern Iron duffle (a hold-up: point a gun at the clerk).
//  3. Mall security on Segways chase him out; once he's lost them, a fade takes the truck to Breeze Market in Davenport.
//  4. He hands the cologne to Gavin, who tells him about the possum under his deck.
//  5. He buys a vape inside: the rage meter starts (rage.js).
import { keep } from '../mode.js';
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, marker, carGone, person, move, shout, live, headArrow, dropArrow } from '../../events/kit.js';
import * as cut from '../cutscene.js';
import { HOME, DRIVEWAY, GAVIN_LOOK, GUARD_LOOK, EAU_BRO, MALL_LOT } from '../cast.js';
import { mount, dismount } from '../segway.js';
import { eauBroFront } from '../props.js';
import * as rage from '../rage.js';

// Breeze Market (economy.js names the corner store on this spot in story mode): its door, facing south onto the lot
const BREEZE = { x: 1556, z: -1632, out: 0 };
// Dain (2026-12-13): no long drive from Geneseo. Once Flynn's in the truck a short scene backs it out of the driveway,
// then it's stopped at the light on 41st Avenue Drive at 38th Street in Moline (~1.5 km east of SouthPark), heading west
const LIGHT = { x: 7758, z: 5878.5, h: Math.atan2(-68, 3) };
const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;
// a camera just in front of someone, looking at their face
function onFace(p, dist = 2.6, side = 0.5) {
  const [fx, fz] = fwd(p.h, dist), [sx, sz] = fwd(p.h + Math.PI / 2, side), y = (p.y ?? W.groundHeight(p.x, p.z)) + 1.6;
  return { cam: [p.x + fx + sx, y, p.z + fz + sz], look: [p.x, y - 0.05, p.z] };
}
// over one shoulder (a) at the other's face (b)
function overShoulder(a, b, side = 0.55) {
  const h = Math.atan2(b.x - a.x, b.z - a.z), [bx, bz] = fwd(h, -1.4), [sx, sz] = fwd(h + Math.PI / 2, side), ya = (a.y ?? W.groundHeight(a.x, a.z)) + 1.75, yb = (b.y ?? W.groundHeight(b.x, b.z)) + 1.55;
  return { cam: [a.x + bx + sx, ya, a.z + bz + sz], look: [b.x, yb, b.z] };
}
// a two-person talk, shot over the listener's shoulder from one side of the pair (Mission 2's staging): the speaker is
// clear of the listener's head, and the camera never crosses the line between them
function ots(listener, speaker, P, side = 0.75, back = 1.0) {
  let ux = speaker.x - listener.x, uz = speaker.z - listener.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const yl = listener.y ?? W.groundHeight(listener.x, listener.z), ys = speaker.y ?? W.groundHeight(speaker.x, speaker.z);
  return { cam: [listener.x - ux * back + P.px * side, yl + 1.68, listener.z - uz * back + P.pz * side], look: [speaker.x, ys + 1.5, speaker.z], fov: 38 };
}
const GUARD_SHOUTS = ['Stop! Mall security!', 'Drop the bag!', 'Freeze, cologne thief!', "You can't outrun a Segway!", 'Somebody grab that kid!', 'I am the law in this mall!'];

export default {
  id: 'm1',
  title: 'Cologne Run',
  auto: true, // (story mode opens on this cut-scene: index.js autoNext)
  start: { x: HOME.door.x + 1.2, z: HOME.door.z }, // (on the front step)
  begin(run, cp) {
    const { ctx } = run;
    run.props.push(eauBroFront(ctx.scene, EAU_BRO.x, 6210.88, Math.PI)); // (the shopfront on the mall's north wall)
    if (cp) return resume(run, cp);
    run.truck = car(run, V.PICKUP, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h, 0x141414);
    run.truck.mission = true;
    const g = W.groundHeight(HOME.x, HOME.z), me = ctx.me(), T = run.truck;
    run.st = 'intro';
    // (Dain, 2026-12-14 evening: "I want those parts of the mission to be cinematic especially the intro"): the story's
    // first picture. Down out of the sky onto Robin Ct, Flynn on the porch from the steps, the truck like an advert,
    // a long lens on his face while he talks himself into it, the title over the wide.
    const fx = HOME.x + 1, fz = HOME.z;
    run.cut([
      { dur: 6.0, fade: 'in', slow: true, shake: 0, fov: 55, to: { fov: 44, cam: [HOME.x + 22, g + 6, HOME.z - 13] }, cam: [HOME.x + 50, g + 30, HOME.z - 34], look: [HOME.x - 1, g + 2.2, HOME.z - 4],
        at: () => ctx.place(fx, g, fz, Math.PI / 2) },
      { dur: 3.6, fov: 36, cam: [fx + 2.6, g + 0.55, fz - 1.0], to: { cam: [fx + 2.3, g + 0.6, fz - 0.6], fov: 33 }, look: [fx, g + 1.62, fz], line: ['Flynn', "Tim's at work till six."] },
      // (from the north side: Flynn's Escape is parked on the south)
      { dur: 4.2, fov: 30, slow: true, cam: [T.x + 8.5, g + 0.5, T.z - 4.0], to: { cam: [T.x + 6.0, g + 0.6, T.z - 3.0], fov: 27 }, look: [T.x + 0.5, g + 0.95, T.z], line: ['Flynn', "And his truck's just sitting there. Keys on the hook."] },
      () => ({ dur: 4.4, ...onFace(me, 2.9, -0.6), fov: 26, roll: -0.03, to: { fov: 23 }, slow: true, line: ['Flynn', 'Eau Bro at SouthPark. A whole wall of cologne and one kid at the register.'] }),
      { dur: 4.4, title: 'Cologne Run', fov: 42, cam: [fx + 12, g + 1.0, (fz + T.z) / 2 + 9], to: { cam: [fx + 10, g + 1.3, (fz + T.z) / 2 + 6.5] }, look: [(fx + T.x) / 2, g + 1.2, (fz + T.z) / 2], line: ['Flynn', "In and out. He'll never even know it was gone."] },
    ], () => { ctx.camBehind(me.h); run.checkpoint('truck'); run.st = 'truck'; run.line("Sneak into *Tim's truck*."); });
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), T = run.truck, inTruck = me.veh === T, room = ctx.room();
    if (run.guards) stepGuards(run, dt);
    // the Midwestern Iron duffel in his hand from the mall until it goes to Gavin (out of sight while he drives)
    const bag = !!run.bag && !me.veh && !me.dead; if (bag !== !!run.bagOn) { run.bagOn = bag; ctx.carry?.('duffel', bag); }
    if (run.st === 'busy') return;
    if (carGone(T) || T.hp <= 0) { run.fail("Tim's truck was wrecked"); return; }
    switch (run.st) {
      case 'truck':
        if (inTruck) backOut(run);
        return;
      case 'drive':
        if (!inTruck && !run.out) { run.out = true; run.line("Get back in *Tim's truck*."); }
        else if (inTruck && run.out) { run.out = false; goDrive(run); }
        if (inTruck && near(T, MALL_LOT.x, MALL_LOT.z, 9) && Math.abs(T.speed) < 3) {
          run.st = 'busy'; T.speed = 0; for (const m of [...run.marks]) run.drop(m);
          const g = W.groundHeight(EAU_BRO.x, EAU_BRO.z);
          run.cut([
            { dur: 4.2, cam: [T.x - 9, g + 2.6, T.z - 9], to: { cam: [T.x - 7, g + 3.4, T.z - 6] }, look: [EAU_BRO.x, g + 3, EAU_BRO.z], line: ['Flynn', "SouthPark. Eau Bro's right inside these doors."] },
            { dur: 3.2, cam: [T.x + 2.5, g + 1.5, T.z - 3.5], look: [T.x, g + 1.2, T.z], line: ['Flynn', 'Midwestern Iron bag. Time to fill it.'] },
          ], () => { ctx.camBehind(T.h); atMall(run); });
        }
        return;
      case 'door':
        if (!me.veh && !room && near(me, EAU_BRO.x, EAU_BRO.z - 0.7, 1.3)) { run.st = 'inside'; run.told = false; ctx.enterRoom(EAU_BRO); }
        return;
      case 'inside':
        if (room && room.store === EAU_BRO) {
          if (!run.told) { run.told = true; run.line('Hold up the @clerk@: point your gun at him.'); }
          if (EAU_BRO.robbed) { run.st = 'robbed'; run.line('Get out with the cologne.'); }
        } else if (!room && run.told) { run.st = 'door'; run.line('Go into *Eau Bro*.'); } // (walked out without it)
        return;
      case 'robbed':
        if (room && ctx.nearExit()) ctx.leaveRoom();
        if (!room) { run.st = 'busy'; setTimeout(() => guardsArrive(run), 500); }
        return;
      case 'chase': {
        // the Segway cops chase him to the truck; once he drives off they radio it in and it's a real police chase
        // (2 stars): lose the cops and the mall cops (Dain, 2026-12-13: not just driving out of an area)
        const P = me.veh || me, alive = run.guards.filter((w) => live(w));
        run.grabT = !me.veh && alive.some((w) => near(w, me.x, me.z, 1.4)) ? (run.grabT || 0) + dt : 0; // (a guard right on you for a second and a half)
        if (run.grabT > 1.5) { run.fail('Mall security caught you'); return; }
        if (!run.called && inTruck && (run.callT = (run.callT || 0) + dt) > 1.2) {
          run.called = true; run.calledT = run.t;
          cut.sub('Guard', "Dispatch! Black pickup leaving SouthPark, the kid's got a whole bag of cologne!", 4);
          setTimeout(() => { if (run.done) return; ctx.callCops(); cut.sub('Flynn', 'Real cops?! Over COLOGNE?!', 3); run.line('Lose the #cops#.'); }, 2600);
        }
        if (!run.called && !inTruck && !alive.length && !run.toldTruck) { run.toldTruck = true; run.line("Get back to *Tim's truck*."); } // (every guard down: nobody left to lose)
        const far = alive.every((w) => !near(w, P.x, P.z, 130)), calm = run.called && run.t - run.calledT > 4 && !(ctx.stars() > 0); // (the stars land 2.6 s after the call)
        run.farT = far && calm ? (run.farT || 0) + dt : 0;
        if (run.farT > 2) {
          run.st = 'lost'; ctx.feed('You lost the cops');
          cut.sub('Flynn', "Lost 'em. Gavin's waiting at Breeze Market.", 3.5);
          if (!inTruck) run.line("Get back in *Tim's truck*.");
        }
        return;
      }
      case 'lost':
        if (inTruck) travel(run);
        return;
      case 'meet': {
        const G = run.gavin;
        if (!live(G) || G.hp < run.gavinHp) { run.fail('You hurt Gavin'); return; }
        if (!me.veh && near(me, G.x, G.z, 2.6)) talk(run);
        return;
      }
      case 'vape':
        if (live(run.gavin) && (run.leaveT += dt) < 14) { run.leaveH = move(run.gavin, run.leaveH, 1.4, dt); } // (Gavin heads off up the street)
        if (run.bought && !room) vapeIntro(run);
        else if (run.bought && !run.toldOut) { run.toldOut = true; run.line('Head back outside.'); }
        return;
      case 'practice': // the meter's been run low: one hit of the vape (V) fills it again
        if (rage.level() > 0.95) { run.st = 'busy'; cut.sub('Flynn', 'Better. Way better.', 3); setTimeout(() => { if (!run.done) run.pass('Cologne Run'); }, 1800); }
        return;
    }
  },
  // the corner store counter (main.js): the vape, while this mission waits for it
  vapeBought(run) { if (run.st === 'vape') run.bought = true; },
  end(run) {
    card(null); logo(false); ctx_(run).theme?.(false); // (quit during the opening credits)
    if (run.bagOn) { run.bagOn = false; ctx_(run).carry?.('duffel', false); }
    ctx_(run).removeStore(EAU_BRO);
    for (const w of run.guards || []) dismount(w);
  },
  blips(run) {
    const me = run.ctx.me(), T = run.truck, out = [], inTruck = me.veh === T, Y = '#ffd23f';
    const tb = () => T && out.push({ x: T.x, z: T.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: keep("Tim's truck") });
    if (run.st === 'truck' || ((run.st === 'drive' || run.st === 'lost') && !inTruck)) tb();
    else if (run.st === 'drive') out.push({ x: MALL_LOT.x, z: MALL_LOT.z, type: null, color: Y, size: 6, label: '', name: MALL_LOT.name });
    else if (run.st === 'door' || run.st === 'inside') out.push({ x: EAU_BRO.x, z: EAU_BRO.z, type: null, color: Y, size: 6, label: '', name: 'Eau Bro' });
    else if (run.st === 'chase') { for (const w of run.guards) if (live(w)) out.push({ x: w.x, z: w.z, gps: false, type: null, color: '#e5484d', size: 4.5, label: '', name: 'Mall security' }); if (!inTruck) tb(); } // (the way out is the truck)
    else if (run.st === 'meet' && run.gavin) out.push({ x: run.gavin.x, z: run.gavin.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: 'Gavin' });
    else if (run.st === 'vape') out.push({ x: BREEZE.x, z: BREEZE.z, type: null, color: Y, size: 6, label: '', name: 'Breeze Market' });
    return out;
  },
};
const ctx_ = (run) => run.ctx;

// at the mall's door: the shop is open for the hold-up
function atMall(run) {
  const { ctx } = run;
  run.checkpoint('door');
  run.st = 'door'; run.bag = true;
  Object.assign(EAU_BRO, { cooldown: 0, progress: 0, robbed: false, alarm: false, alarmed: false }); ctx.addStore(EAU_BRO);
  run.doorMark = marker(run, EAU_BRO.x, EAU_BRO.z - 0.7, 0xffd23f, 1.1, 2.2);
  run.line('Go into *Eau Bro*.');
}
// starting again from a checkpoint (index.js, after a fail): set the stage up behind the fade, no cut-scene
async function resume(run, cp) {
  const { ctx } = run;
  run.st = 'busy';
  const truckAt = (x, z, h) => { const T = run.truck = car(run, V.PICKUP, x, z, h, 0x141414); T.mission = true; return T; };
  const [ox, oz] = fwd(BREEZE.out, 16), lot = { x: BREEZE.x + ox + 4, z: BREEZE.z + oz, h: BREEZE.out + Math.PI / 2 };
  switch (cp) {
    case 'truck':
      await ctx.teleport(HOME.x + 1, HOME.z, Math.PI / 2); // (on the walk, as the opening leaves him: on the porch the camera sat in a column) if (run.done) return;
      truckAt(DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h);
      run.st = 'truck'; run.line("Sneak into *Tim's truck*.");
      return;
    case 'mall':
      await ctx.teleport(LIGHT.x, LIGHT.z, LIGHT.h); if (run.done) return;
      ctx.seat(truckAt(LIGHT.x, LIGHT.z, LIGHT.h));
      run.st = 'drive'; goDrive(run);
      return;
    case 'door': case 'chase':
      await ctx.teleport(EAU_BRO.x, EAU_BRO.z - 4, 0); if (run.done) return;
      truckAt(MALL_LOT.x, MALL_LOT.z, 0);
      if (cp === 'door') atMall(run); else { run.bag = true; guardsArrive(run); }
      return;
    case 'meet':
      await ctx.teleport(lot.x, lot.z, lot.h); if (run.done) return;
      ctx.seat(truckAt(lot.x, lot.z, lot.h));
      meetGavin(run);
      return;
    case 'vape': case 'practice':
      await ctx.teleport(BREEZE.x, BREEZE.z + 5, Math.PI); if (run.done) return;
      truckAt(lot.x, lot.z, lot.h);
      run.leaveT = 99; // (Gavin's long gone)
      if (cp === 'vape') { run.st = 'vape'; run.line('Buy a *vape* inside Breeze Market.'); return; }
      if (!rage.on()) rage.introduce();
      if (!rage.hits()) rage.giveVape();
      rage.setLevel(0.25); run.st = 'practice';
      run.line('Your *rage bar* is under the map. When it runs out, Flynn snaps. Press *V* for a hit of the vape.', 0);
      return;
  }
}

// the truck reverses down the driveway (moved by hand, the camera out by the street), a fade, and it's at the light
function backOut(run) {
  const { ctx } = run, T = run.truck, g = W.groundHeight(DRIVEWAY.x, DRIVEWAY.z);
  run.st = 'busy';
  const [bx, bz] = fwd(DRIVEWAY.h, -1), [sx, sz] = fwd(DRIVEWAY.h + Math.PI / 2, 1), x0 = DRIVEWAY.x, z0 = DRIVEWAY.z, D = 13;
  const hold = (k) => { const e = k * k * (3 - 2 * k), x = x0 + bx * D * e, z = z0 + bz * D * e; T.x = x; T.z = z; T.y = W.groundHeight(x, z); T.h = DRIVEWAY.h + e * 0.5; T.speed = 0; T.vx = T.vz = 0; };
  run.cut([
    { dur: 4.2, cam: [x0 + bx * 15 + sx * 7, g + 1.9, z0 + bz * 15 + sz * 7], to: { cam: [x0 + bx * 16 + sx * 6, g + 1.7, z0 + bz * 16 + sz * 6] }, look: [x0 + bx * 7, g + 0.9, z0 + bz * 7], each: (k) => hold(k), line: ['Flynn', "Easy... Don't hit the mailbox."] },
  ], () => { hold(1); credits(run, () => toLight(run)); });
}
// a fade, and the truck is stopped at the light on 41st Ave Dr, SouthPark up the road
async function toLight(run) {
  const { ctx } = run, T = run.truck;
  ctx.fade(true); await new Promise((r) => setTimeout(r, 600));
  await ctx.teleport(LIGHT.x, LIGHT.z, LIGHT.h);
  ctx.fade(false); ctx.theme?.(false); ctx.clearWanted();
  if (run.done) return;
  T.h = LIGHT.h; T.speed = 0; T.vx = T.vz = 0;
  const gl = W.groundHeight(LIGHT.x, LIGHT.z), [fx, fz] = fwd(LIGHT.h, 1);
  run.cut([
    // (from behind and to the kerb side, looking past the truck at the light it's stopped at, 22 m on)
    { dur: 3.2, cam: [LIGHT.x - fx * 10 - fz * 4.5, gl + 2.4, LIGHT.z - fz * 10 + fx * 4.5], to: { cam: [LIGHT.x - fx * 7 - fz * 3.5, gl + 1.9, LIGHT.z - fz * 7 + fx * 3.5] }, look: [LIGHT.x + fx * 20, gl + 2.2, LIGHT.z + fz * 20], line: ['Flynn', 'Almost there. SouthPark is just up the road.'] },
  ], () => { ctx.camBehind(LIGHT.h); run.checkpoint('mall'); run.st = 'drive'; goDrive(run); });
}

// ---------- the opening credits (Dain, 2026-12-15): Flynn drives Tim's truck out through Geneseo to the main theme,
// name cards in the corners, then the TATV logo. The truck is moved along a road line by hand (no traffic in its way).
const GBC_ST = { x: 35165, z: 7826 }; // (through downtown, past GBC on State St)
const CARDS = [ // [role, name, corner, white]
  ['', 'Tim Arnett Studios', 'bl', 0, 'presents'],
  ['starring', 'Flynn Arnett', 'tr'],
  ['with', 'Tim Arnett', 'bl', 1],
  ['and', 'Gavin  ·  Tae  ·  Lisa  ·  Crisp', 'tr', 1],
  ['music by', 'Tim Arnett Studios', 'br'],
  ['the Quad Cities by', 'OpenStreetMap contributors', 'tl', 1],
  ['written and directed by', 'Tim Arnett Studios', 'bl'],
];
function card(c) {
  let el = document.getElementById('credCard');
  if (!el) { el = document.createElement('div'); el.id = 'credCard'; document.body.append(el); }
  if (!c) { el.classList.remove('on'); return; }
  const [role, name, at, white, after] = c;
  el.className = at + (white ? ' white' : '');
  el.innerHTML = (role ? `<div class="cr1">${role}</div>` : '') + `<div class="cr2">${keep(name)}</div>` + (after ? `<div class="cr1" style="margin:8px 0 0">${after}</div>` : '');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
}
function logo(on) {
  let el = document.getElementById('credLogo');
  if (on === 'out') { el?.classList.add('out'); setTimeout(() => el?.remove(), 1300); return; }
  if (!on) { el?.remove(); document.getElementById('credFlash')?.remove(); return; }
  el = document.createElement('div'); el.id = 'credLogo';
  const src = document.querySelector('.mmLogo.tatLogo, .tatLogo:not(.inLogo)');
  el.innerHTML = `<div class="tatLogo">${src ? src.innerHTML : ''}</div>`; document.body.append(el);
  const f = document.createElement('div'); f.id = 'credFlash'; document.body.append(f);
  requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('on'); f.classList.add('go'); }));
}
function laneLine(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], h = Math.atan2(b[0] - a[0], b[1] - a[1]);
    out.push([pts[i][0] - Math.cos(h) * 1.8, pts[i][1] + Math.sin(h) * 1.8]); // (keep right)
  }
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1);
}
function along(P, s) {
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (s <= L || i === P.length - 2) { const k = Math.max(0, Math.min(1, s / (L || 1))); return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, h: Math.atan2(bx - ax, bz - az) }; }
    s -= L;
  }
  return { x: P[0][0], z: P[0][1], h: 0 };
}
const angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function credits(run, done) {
  const { ctx } = run, T = run.truck;
  let r = null; try { r = W.route(T.x, T.z, GBC_ST.x, GBC_ST.z); } catch { r = null; }
  if (!r || r.length < 3) { done(); return; } // (no road line: straight on to the light)
  const P = laneLine([[T.x, T.z], ...r.map((p) => [p[0] ?? p.x, p[1] ?? p.z])]);
  const D = { s: 0, spd: 4, h: T.h };
  // the truck: along the line at an easy town speed, slowing for the corners
  const drive = (dt) => {
    const here = along(P, D.s), ahead = along(P, D.s + 12), turn = Math.abs(angD(here.h, ahead.h));
    const want = 12 * (turn > 0.6 ? 0.5 : turn > 0.3 ? 0.72 : 1);
    D.spd += Math.max(-6, Math.min(3, want - D.spd)) * dt; D.s += D.spd * dt;
    const p = along(P, D.s), p2 = along(P, D.s + 3.5), h = Math.atan2(p2.x - p.x, p2.z - p.z);
    D.h += angD(D.h, h) * Math.min(1, dt * 5);
    T.x = p.x; T.z = p.z; T.h = D.h; T.y = W.groundHeight(p.x, p.z); T.speed = D.spd; T.vx = Math.sin(D.h) * D.spd; T.vz = Math.cos(D.h) * D.spd;
    if (T.mesh) { T.mesh.position.set(T.x, T.y, T.z); T.mesh.rotation.y = T.h; }
  };
  // a point relative to the truck: f metres ahead, sd to its left (the driver's side), y up
  const rel = (f, sd, y) => { const h = D.h; return [T.x + Math.sin(h) * f + Math.cos(h) * sd, T.y + y, T.z + Math.cos(h) * f - Math.sin(h) * sd]; };
  let fixed = null;
  const shot = (dur, cardI, fov, fn) => ({ raw: true, dur, fov, inCar: true, cam: rel(-8, 0, 2), look: rel(0, 0, 1),
    at: () => { card(cardI === null ? null : CARDS[cardI]); ctx.clearWanted(); }, // (no cops joining the credits: the truck is moved by hand)
    each: function (k, dt) { drive(dt); fn.call(this, k); if (k > 0.82) card(null); } });
  ctx.theme?.(true);
  run.cut([
    // low in the road ahead, the truck coming at the lens
    shot(5.2, 0, 34, function (k) { this.cam = rel(16 - k * 5, 2.6, 0.55); this.look = rel(0, 0, 1.0); }),
    // alongside at the driver's window: Flynn at the wheel
    shot(5.2, 1, 40, function (k) { this.cam = rel(1.2 + k * 0.8, 4.2, 1.5); this.look = rel(0.4, 0, 1.45); }),
    // up high and behind, the town going by
    shot(5.4, 2, 52, function (k) { this.cam = rel(-24 + k * 4, -6, 22 - k * 4); this.look = rel(14, 0, 0); }),
    // a camera at the kerb: the truck comes past and away
    shot(4.6, 3, 46, function (k) {
      if (!fixed || k < 0.02) { const a = along(P, D.s + 30); fixed = [a.x + Math.cos(a.h) * 7.5, W.groundHeight(a.x, a.z) + 2.6, a.z - Math.sin(a.h) * 7.5]; }
      this.cam = fixed; this.look = rel(0, 0, 1.1);
    }),
    // low behind, the chase car
    shot(5.0, 4, 50, function (k) { this.cam = rel(-6.2, 0.4 * Math.sin(k * 3), 2.5); this.look = rel(10, 0, 1.2); }),
    // a long lens on the windshield from up the road
    shot(5.0, 5, 22, function (k) { this.cam = rel(24 - k * 4, -2.2, 1.7); this.look = rel(0.8, 0.3, 1.5); }),
    // crane up as it pulls away down the street
    shot(5.0, 6, 48, function (k) { if (!this.base || k < 0.02) this.base = rel(-6, 0, 1.4); const b = this.base; this.cam = [b[0], b[1] + k * k * 16, b[2]]; this.look = rel(4, 0, 1.0); }),
    // the logo
    { raw: true, dur: 4.6, fov: 48, inCar: true, cam: rel(-6, 0, 18), look: rel(30, 0, 0),
      at: () => { card(null); logo(true); ctx.sfx?.('Boom', 30); ctx.shakeCam?.(0.6); },
      each: function (k, dt) { drive(dt); if (k > 0.7 && !this.out) { this.out = true; logo('out'); } } },
  ], () => { card(null); logo(false); done(); });
}

function goDrive(run) {
  const { ctx } = run;
  run.wp = { x: MALL_LOT.x, z: MALL_LOT.z }; ctx.waypoint(MALL_LOT.x, MALL_LOT.z);
  if (!run.dest) run.dest = marker(run, MALL_LOT.x, MALL_LOT.z, 0xffd23f, 4, 3);
  run.line('Drive to *SouthPark Mall* in Moline.');
}

// out of the shop: three mall cops on Segways come at him from along the mall front
function guardsArrive(run) {
  if (run.done) return;
  const { ctx } = run, me = ctx.me(), x = EAU_BRO.x, z = EAU_BRO.z;
  if (run.doorMark) { run.drop(run.doorMark); run.doorMark = null; }
  run.checkpoint('chase');
  run.guards = [[x - 38, z - 3], [x + 40, z - 3], [x + 8, z - 46]].map(([gx, gz]) => {
    const w = person(run, 'police', gx, gz, Math.atan2(me.x - gx, me.z - gz), GUARD_LOOK.slice());
    mount(w); w.hp = 120; return w;
  });
  run.st = 'exit';
  const g = W.groundHeight(x, z);
  run.cut([
    // a long lens on the first guard gliding in along the mall front (he was a dot 40 m off in a shot from Flynn's side)
    () => { const w = run.guards[0], h = Math.atan2(me.x - w.x, me.z - w.z);
      return { dur: 2.6, fov: 30, raw: true, cam: [w.x + Math.sin(h) * 7 + Math.cos(h) * 1.6, g + 1.25, w.z + Math.cos(h) * 7 - Math.sin(h) * 1.6], look: [w.x, g + 1.35, w.z], line: ['Guard', 'HEY! Mall security! Stop right there!'],
        each: function () { this.look = [w.x, g + 1.35, w.z]; } }; },
    () => ({ dur: 2.4, ...onFace(me, 3.4, 1.1), raw: true, fov: 40, line: ['Flynn', 'Oh, come on. Segways?'] }), // (raw: the door bollards pulled this one in onto his nose)
  ], () => { ctx.camBehind(me.h + Math.PI); run.st = 'chase'; run.line('Lose the #mall cops#.'); });
}
function stepGuards(run, dt) {
  const me = run.ctx.me(), P = me.veh || me;
  for (const w of run.guards) {
    if (!live(w)) { if (w.segway) dismount(w); continue; }
    if (run.st === 'lost' || run.st === 'meet' || run.st === 'vape' || run.st === 'busy') { w.script.speed = 0; continue; }
    const d = Math.hypot(P.x - w.x, P.z - w.z), sp = run.st === 'exit' ? 2.2 : me.veh ? 12 : 5.6;
    if (d > 1.0) move(w, Math.atan2(P.x - w.x, P.z - w.z), sp, dt);
    w.script.speed = 0; w.script.pose = 'stand'; // (gliding: the legs stay still on the deck)
    if (Math.random() < dt * 0.25 && d < 40) shout(w, GUARD_SHOUTS);
  }
}

// lost them: a fade, and the truck is outside Breeze Market in Davenport
async function travel(run) {
  const { ctx } = run;
  run.st = 'busy'; ctx.clearWanted();
  const [ox, oz] = fwd(BREEZE.out, 16);
  await ctx.teleport(BREEZE.x + ox + 4, BREEZE.z + oz, BREEZE.out + Math.PI / 2);
  if (run.done) return;
  meetGavin(run);
}
function meetGavin(run) {
  const { ctx } = run;
  ctx.clearWanted(); run.checkpoint('meet');
  const [gx, gz] = fwd(BREEZE.out, 4);
  run.gavin = person(run, 'teen', BREEZE.x + gx - 2, BREEZE.z + gz, BREEZE.out, GAVIN_LOOK.slice());
  run.gavinHp = run.gavin.hp;
  run.gavinMark = headArrow(run, run.gavin, 0x40c4ff); // (who to talk to: the arrow over his head)
  run.st = 'meet'; run.bag = true; run.line('Give the cologne to @Gavin@.');
}
function talk(run) {
  const { ctx } = run, me = ctx.me(), G = run.gavin;
  run.st = 'busy'; dropArrow(run.gavinMark); run.gavinMark = null;
  // Flynn 2.3 m from Gavin on the line he walked up on, the two facing each other; every camera on one side of the pair
  let dx = me.x - G.x, dz = me.z - G.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const fx = G.x + dx * 2.3, fz = G.z + dz * 2.3;
  ctx.place(fx, W.groundHeight(fx, fz), fz, Math.atan2(-dx, -dz)); G.h = Math.atan2(dx, dz); ctx.holster?.();
  const P = { px: -dz, pz: dx };
  const pay = () => { if (run.paid) return; run.paid = true; run.bag = false; ctx.addCash(750, 'Gavin paid for the cologne'); };
  run.cut([
    () => ({ dur: 2.8, ...ots(me, G, P), line: ['Gavin', 'Flynn! Tell me you got it.'] }),
    () => ({ dur: 3.4, ...ots(G, me, P), line: ['Flynn', 'Every bottle. Eau Bro is cleaned out.'] }),
    () => ({ dur: 3.0, ...ots(me, G, P), line: ['Gavin', "Legend. Here's your cut."], at: pay }),
    () => ({ dur: 4.0, ...ots(me, G, P, 0.5, 0.75), fov: 32, line: ['Gavin', "Hey, while I've got you. There's a possum living in my backyard."] }),
    () => ({ dur: 3.8, ...ots(me, G, P, 0.45, 0.55), fov: 28, line: ['Gavin', 'It hisses at me every night. Can you come get rid of it?'] }),
    () => ({ dur: 3.0, ...ots(G, me, P), line: ['Flynn', 'A possum. Sure. Whatever.'] }),
    () => ({ dur: 2.6, ...ots(me, G, P), line: ['Gavin', "I'll text you. Don't flake."] }),
  ], () => {
    pay(); // (the scene skipped before he paid: the money and the bag still change hands)
    ctx.camBehind(me.h);
    run.leaveH = G.h + Math.PI * 0.7; run.leaveT = 0;
    run.checkpoint('vape');
    run.st = 'vape'; run.line('Buy a *vape* inside Breeze Market.');
  });
}
// outside with the vape: the first hit, what it's for, then the meter run low so he learns V tops it up
function vapeIntro(run) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy';
  run.cut([
    () => ({ dur: 3.2, ...onFace(me, 2.4, 0.5), at: () => rage.hit(), line: ['Flynn', "Ahh. That's the stuff."] }),
    () => ({ dur: 4.0, ...onFace(me, 2.0, -0.6), line: ['Flynn', "Doc says I've got anger issues. This is the only thing that keeps me level."] }),
    () => ({ dur: 4.0, ...onFace(me, 3.2, 0.9), line: ['Flynn', 'Go too long without it and things get broken. People get broken.'] }),
  ], () => {
    ctx.camBehind(me.h);
    rage.setLevel(0.25);
    run.checkpoint('practice');
    run.st = 'practice';
    run.line('Your *rage bar* is under the map. When it runs out, Flynn snaps. Press *V* for a hit of the vape.', 0);
  });
}
export { BREEZE, rage };
