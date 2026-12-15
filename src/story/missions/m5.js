// Mission 5, Spin Cycle (Dain's outline, 2026-12-14):
//  1. Tim texts: the supplies are ready. They load them into the back of Tim's Tacoma; everything Flynn needs is in his
//     Midwestern Iron bag. Tim drives him to 313 East Pearl St and explains the plan on the way: strap the bag on, sneak
//     in, plant it; it goes off 60 s after he arms it; Tim picks him up. Flynn gets out, Tim drives off.
//  2. A guard out front: Flynn sneaks round the back without being seen (seen = fail). C to crouch (a tip until he does).
//  3. At an open window he overhears his old bosses, Glenn Richardson and Meese: they just let Colten Mooney go and are
//     worried he'll talk; Crisp is in the recovery room at the other safehouse after an interception; Glenn's furious.
//  4. He picks the back door's lock (hold E), slips past the guards inside to the shipping table by the garage and the
//     water heater, plants the bomb (hold E), and, on a held camera, arms it (E): he texts Tim, presses the button, the
//     text didn't go: a jammer. 60 s on the clock, get out and stay close for Tim; nobody cares if he's seen now.
//  5. Outside, Glenn and Meese yell at him: a shootout. Meese sees the bomb and goes to defuse it, Glenn yells at him not
//     to, it blows. Glenn gets clear (we don't see him again). Flynn's blown off his feet and blacks out.
//  6. He wakes to the burnt-out house; Tim calls: the whole Henry County Sheriff's department and WaterTwerks scouts are
//     coming, get to the rendezvous. Four blinking stars until he's there.
//  7. Just before, WaterTwerks trucks pull up shooting: cover and a shootout, more trucks... then Tim's Tacoma comes
//     through a wooden fence, drifts by, "GET IN". Down Chicago St with a rifle: three WaterTwerks trucks, then the
//     sheriff's cars, then a helicopter (Tim hands him the RPG). Home.
//  8. Tim's furious: they know it was them now, and he only knew about that one safehouse. Flynn remembers Colten and
//     his loose lips; Tim gets an idea. He'll let him know.
// Dialogue is a placeholder for Dain to rewrite, like every mission's.
import * as THREE from 'three';
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, person, pose, live, timer } from '../../events/kit.js';
import { dropScripted, provoke } from '../../npc.js';
import { HOME, DRIVEWAY, TIM_LOOK } from '../cast.js';
import * as cut from '../cutscene.js';
import { keep } from '../mode.js';
import { wtLivery } from '../props.js';
import * as SH from '../safehouse.js';
import * as phone from '../../phone.js';
import * as prep from '../prep.js';
import { ots } from './m2.js';

const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const gy = (x, z) => W.groundHeight(x, z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const WT_LOOK = [2, 7, 0, 0, 7, 2, 2, 5, 0, 0, 4, 2, 13, 1, 0, 2, 2, 0, 0, 0]; // the WaterTwerks polo and cap (Mission 4's)
const GLENN_LOOK = [2, 0, 3, 0, 2, 12, 2, 5, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0]; // grey hair, glasses, stubble, the manager's polo
const MEESE_LOOK = [2, 1, 6, 2, 1, 1, 2, 5, 0, 0, 4, 2, 13, 0, 0, 0, 2, 0, 0, 0];
const H = SH.HOUSE;
// Pearl St, east of the house: where Tim drops him (westbound, his door on the north kerb)
const DROP = { x: 35534, z: 8213.3, h: -Math.PI / 2 };
const PACE = [35464.5, 35481.5], PACE_Z = 8198.4; // the front guard walks the front of the house
const WINDOW = { x: 35478.4, z: 8186.2 };        // the open window in the east wall (listen from just outside it)
const BACKDOOR = { x: 35471.9, z: 8174.75 }, FRONTDOOR = { x: 35469.0, z: 8195.4 }; // outside each door
// the rendezvous: a yard off S Chicago St behind a board fence (the Tacoma comes through it)
const REND = { x: 36123, z: 7993 };
const FENCE = { x: 36138.2, z0: 7984, z1: 8003 };
const TIM_TEXT = 'bombs in. arming it now. 60 sec';

export default {
  id: 'm5',
  title: 'Spin Cycle',
  // Tim's checklist (prep.js): once it's all ticked, 15 s, then it starts by itself wherever Flynn is (Dain 2026-12-15)
  ready: (p) => prep.done(p) && (p.prepDoneAt ??= p.free || 0, (p.free || 0) - p.prepDoneAt >= prep.GO),
  autoGo: true,
  get start() { return { x: DRIVEWAY.x + 3.2, z: DRIVEWAY.z + 3.6 }; },
  begin(run, cp, data) {
    run.st = 'busy';
    run.ctx.setHour?.(22.2);
    if (cp) return resume(run, cp, data);
    const me = run.ctx.me(), S = { x: DRIVEWAY.x + 3.2, z: DRIVEWAY.z + 3.6 };
    if (me.veh || run.ctx.room() || Math.hypot(me.x - S.x, me.z - S.z) > 25) return goHome(run);
    load(run);
  },
  step(run, dt) { keepNight(run, dt); step(run, dt); },
  blips(run) { return blips(run); },
  hint(run, me) { return hint(run, me); },
  use(run) { return !!hint(run, run.ctx.me()) && run.st !== 'sneak'; },
  end(run) {
    const { ctx } = run;
    timer(run, null); cut.hold(null);
    for (const c of run.chunks || []) if (c.fire) ctx.unfire?.(c.fire);
    ctx.carry?.('duffelBack', false); ctx.carry?.('duffel', false); ctx.phone?.(false); phone.shut();
    ctx.holdStars?.(0);
    for (const v of [run.truck, ...(run.chasers || [])]) if (v) { v.storyRide = false; v.noExit = false; }
    if (SH.room()) SH.leave();
    for (const f of run.fires || []) ctx.unfire?.(f);
    if (run.passed || run.ruined) ctx.modelState?.('313-e-pearl-st', 'destroyed');
  },
};

// One night: the clock runs a game minute a second after dark, so ten minutes of play is the whole night and the chase
// used to end in broad daylight. Each stage has its own hour; the clock is wound back (a quarter of an hour at a time:
// nothing to see) whenever it gets more than half an hour ahead of it.
const NIGHT = { load: 22.2, sneak: 22.5, inside: 22.9, wake: 23.4, escape: 23.5, pickup: 23.9, home: 0.3 };
function keepNight(run, dt) {
  if ((run.nightT = (run.nightT || 0) - dt) > 0) return;
  run.nightT = 5;
  const ctx = run.ctx; if (!ctx.hour || !ctx.setHour) return;
  const base = NIGHT[run.cp || 'load'] ?? 22.2, ahead = ((ctx.hour() - base + 36) % 24) - 12; // (hours past the stage's own, -12..12)
  if (ahead > 0.5 || ahead < -1) (ctx.nearHour || ctx.setHour)((base + 0.25) % 24);
}
// started from wherever he was (autoGo): black, out of any car or room, home to the driveway, then the loading
async function goHome(run) {
  const { ctx } = run;
  ctx.fade(true); ctx.eject();
  if (ctx.room()) ctx.leaveRoom();
  await wait(500); if (run.done) return;
  await ctx.teleport(DRIVEWAY.x + 3.2, DRIVEWAY.z + 3.6, Math.PI); if (run.done) return;
  await wait(900); if (run.done) return;
  load(run); ctx.fade(false); // (the opening shot fades in on its own)
}

// ------------------------------------------------------------------------------------------------------------------
// checkpoints: load (the top), sneak (dropped on Pearl St), inside (through the back door), wake (after the blast),
// pickup (in the Tacoma), home (the last talk)
async function resume(run, cp) {
  const { ctx } = run;
  ctx.fade(true);
  if (cp === 'sneak' || cp === 'inside') {
    await ctx.teleport(DROP.x, DROP.z - 4, -Math.PI / 2); if (run.done) return;
    await wait(1200); if (run.done) return;
    if (cp === 'sneak') { dropOff(run, true); return; }
    sneakSetup(run); run.listened = true;
    return goInside(run);
  }
  if (cp === 'wake' || cp === 'escape') {
    await ctx.teleport(H.x + 14, H.z + 26, Math.PI); if (run.done) return;
    await wait(1200); if (run.done) return;
    return wake(run, true);
  }
  if (cp === 'pickup') {
    await ctx.teleport(REND.x - 6, REND.z, Math.PI / 2); if (run.done) return;
    await wait(1200); if (run.done) return;
    return pickup(run, true);
  }
  if (cp === 'home') {
    await ctx.teleport(DRIVEWAY.x + 4, DRIVEWAY.z + 3, -Math.PI / 2); if (run.done) return;
    await wait(1200); if (run.done) return;
    return home(run);
  }
  await ctx.teleport(DRIVEWAY.x + 4, DRIVEWAY.z + 4, -Math.PI / 2); if (run.done) return;
  await wait(900); if (run.done) return;
  load(run);
}

function timTruck(run, x, z, h) {
  if (run.truck && !run.truck.exploded) return run.truck;
  const v = run.truck = car(run, V.PICKUP, x, z, h, 0x141414); v.mission = true; v.noJack = true;
  v.npcDriver = true; v.crew = { n: 1, role: null, seed: 0.31, looks: [TIM_LOOK.slice()] };
  return v;
}
function spawnTim(run, x, z, h) {
  if (run.tim) dropScripted(run.tim);
  const T = run.tim = person(run, 'dad', x, z, h, TIM_LOOK.slice());
  return T;
}
const put = (v, x, z, h, sp = 0) => { v.x = x; v.z = z; v.h = h; v.y = gy(x, z); v.speed = sp; v.vx = Math.sin(h) * sp; v.vz = Math.cos(h) * sp; if (v.mesh) { v.mesh.position.set(x, v.y, z); v.mesh.rotation.y = h; } };
// a box in the truck bed (the "supplies"): rides on the truck's mesh
function bedBox(v, lx, lz, s, col) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
  b.position.set(lx, 1.02 + s[1] / 2, lz); b.castShadow = true; v.mesh.add(b); return b;
}

// ---------- 1. load up at home, the drive over ----------
function load(run) {
  const { ctx } = run, me = ctx.me();
  run.checkpoint(null);
  ctx.holster();
  const v = timTruck(run, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h);
  put(v, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h);
  v.crew.n = 0; // (Tim's out of it for the loading)
  const back = fwd(v.h, -1), side = fwd(v.h + Math.PI / 2, 1); // (unit vectors: toward the street, across the truck)
  const tail = { x: v.x + back[0] * 3.4, z: v.z + back[1] * 3.4 }, g = gy(tail.x, tail.z);
  // the two of them behind the tailgate, facing each other across it; every camera keeps to the street side
  const tp = { x: tail.x + back[0] * 0.9 + side[0] * 1.15, z: tail.z + back[1] * 0.9 + side[1] * 1.15 }, fp = { x: tail.x + back[0] * 0.9 - side[0] * 1.15, z: tail.z + back[1] * 0.9 - side[1] * 1.15 };
  const T = spawnTim(run, tp.x, tp.z, Math.atan2(fp.x - tp.x, fp.z - tp.z));
  ctx.place(fp.x, gy(fp.x, fp.z), fp.z, Math.atan2(tp.x - fp.x, tp.z - fp.z));
  ctx.carry('duffel', true);
  const P = { px: back[0], pz: back[1] };
  const boxes = [];
  run.cut([
    // night on Robin Ct: the garage light, the Tacoma's tailgate, a slow crane down from over the street to the two of them
    { dur: 5.4, title: 'Spin Cycle', fade: 'in', fov: 42, cam: [tail.x + back[0] * 18 + side[0] * 8, g + 11, tail.z + back[1] * 18 + side[1] * 8], look: [tail.x, g + 1, tail.z], to: { fov: 34, cam: [tail.x + back[0] * 6.5 + side[0] * 2.5, g + 2.2, tail.z + back[1] * 6.5 + side[1] * 2.5], look: [tail.x, g + 1.1, tail.z] }, slow: true,
      at: () => { T.script.pose = { reach: true }; } },
    // Tim slides a case into the bed; another; the bed fills
    () => ({ dur: 3.6, fov: 38, cam: [tail.x + back[0] * 2.2 + side[0] * 2.6, g + 2.0, tail.z + back[1] * 2.2 + side[1] * 2.6], look: [v.x + back[0] * 1.6, g + 1.1, v.z + back[1] * 1.6], line: ['Tim', "Two cases, the vests, and a lot of fertilizer that is NOT for the lawn."],
      at: () => { boxes.push(bedBox(v, 0.35, -0.9, [0.8, 0.35, 0.55], 0x2b2b2b)); },
      each: (k) => { if (k > 0.55 && boxes.length < 2) boxes.push(bedBox(v, -0.4, -1.3, [0.7, 0.4, 0.5], 0x4e5b31)); } }),
    () => ({ dur: 3.4, ...ots(T, me, P, 0.55, 1.0), line: ['Flynn', "Where's the actual bomb?"], at: () => { T.script.pose = 'stand'; } }),
    () => ({ dur: 4.4, ...ots(me, T, P, 0.55, 1.0), line: ['Tim', 'In your gym bag. Midwestern Iron. Detonator, charge, tape, a lock pick set, gloves.'], at: () => { T.script.pose = { point: true }; } }),
    // Flynn looks down at the bag in his hand
    () => ({ dur: 3.4, fov: 30, cam: [fp.x + back[0] * 2.0 + side[0] * 0.5, g + 1.35, fp.z + back[1] * 2.0 + side[1] * 0.5], look: [fp.x, g + 1.0, fp.z], to: { fov: 27 }, slow: true, line: ['Flynn', "You put a bomb in my gym bag."], at: () => { T.script.pose = 'stand'; } }),
    () => ({ dur: 3.2, ...ots(me, T, P, 0.55, 1.0), line: ['Tim', 'Nobody looks twice at a kid with a gym bag. Get in.'] }),
    // into the truck: a wide from the end of the driveway as the doors shut
    () => ({ dur: 2.6, fov: 44, cam: [DRIVEWAY.x + 12, g + 1.6, DRIVEWAY.z + 5], look: [v.x, g + 1, v.z], fade: 'out',
      at: () => { ctx.sfx?.('Door', v.x, v.z); }, each: (k) => { if (k > 0.5 && !run.inTruck) { run.inTruck = true; dropScripted(T); run.tim = null; v.crew.n = 1; ctx.carry('duffel', false); ctx.ride(v, 1); } } }),
  ], () => drive(run));
}

// the ride over: a fade-cut drive through Geneseo with the plan, ending on Pearl St
async function drive(run) {
  const { ctx } = run, v = run.truck;
  if (!run.inTruck) { run.inTruck = true; if (run.tim) { dropScripted(run.tim); run.tim = null; } v.crew.n = 1; ctx.carry('duffel', false); ctx.ride(v, 1); }
  ctx.fade(true);
  // the last stretch: west along Pearl St to the drop
  const from = { x: DROP.x + 150, z: DROP.z };
  await ctx.teleport(from.x, from.z - 6, -Math.PI / 2); if (run.done) return;
  put(v, from.x, from.z, DROP.h); ctx.ride(v, 1);
  await wait(900); if (run.done) return;
  ctx.fade(false);
  const g = gy(DROP.x, DROP.z);
  let s = 0;
  const roll = (k, dt, sp) => { s = Math.min(150, s + sp * dt); put(v, from.x - s, from.z, DROP.h, sp); };
  const cab = (dur, who, line, sp) => { const S = { raw: true, inCar: true, shake: 0.03, dur, fov: who === 'tim' ? 30 : 34, cam: [0, 0, 0], look: [0, 0, 0], line, each: (k, dt) => { roll(k, dt, sp); cabShot(v, who, S); } }; return () => { cabShot(v, who, S); return S; }; };
  run_fill = ctx.fill || null;
  run.cut([
    // the cab at night: the dash glow, Tim driving, Flynn with the bag on his knees
    cab(4.6, 'tim', ['Tim', "Guard out front, always. You don't go near the front. Around the side, in the back."], 9),
    cab(4.4, 'flynn', ['Tim', "Water heater's in the garage. Bag goes on it, you arm it, it goes off sixty seconds later."], 9),
    cab(3.6, 'flynn', ['Flynn', 'And you?'], 8),
    cab(4.6, 'tim', ['Tim', "I'm circling the block. Text me when it's planted. I'll be out front before it blows."], 7),
    // the street from low ahead: the truck rolls up and stops; the house down the block, one porch light on
    { raw: true, at: () => { run_fill = null; ctx.fill?.(null); }, dur: 4.2, fov: 34, cam: [DROP.x - 22, g + 0.7, DROP.z - 3.5], look: [DROP.x + 10, g + 1, DROP.z], to: { look: [DROP.x, g + 1.1, DROP.z] },
      each: (k, dt) => { const left = 150 - s; roll(k, dt, Math.max(0, Math.min(7, left * 1.4))); } },
    () => ({ raw: true, dur: 3.2, fov: 32, cam: [H.x + 18, g + 1.6, PACE_Z + 12], look: [H.x, g + 2.2, H.z + 2], to: { fov: 26 }, slow: true, line: ['Tim', "That's it. 313. Go."],
      each: () => put(v, DROP.x, DROP.z, DROP.h) }),
  ], () => { run_fill = null; ctx.fill?.(null); dropOff(run); });
}
// a camera inside the truck's cab: on Tim from Flynn's side, or on Flynn from Tim's
function cabShot(v, who, S) { // (tracking alongside: through the windshield on Tim, through the passenger window on Flynn)
  const c = Math.cos(v.h), s = Math.sin(v.h), at = (lx, ly, lz) => [v.x + lx * c + lz * s, v.y + ly, v.z - lx * s + lz * c];
  // Tim from off the driver's front corner, level with the headlights (from straight ahead their glare filled the frame)
  if (who === 'tim') { S.cam = at(2.5, 1.5, 2.3); S.look = at(0.35, 1.25, 0.1); } // (Tim drives on the left: +x)
  else { S.cam = at(-2.5, 1.5, 2.3); S.look = at(-0.35, 1.25, 0.1); }
  const L = at(0, 1.3, 0.95); run_fill?.(L[0], L[1], L[2], 3, 0xcfe0ff); // (the dash glow: the cab was black at night)
}
let run_fill = null;

// ---------- 2. dropped off: strap the bag on, sneak round the back ----------
function dropOff(run, restarted = false) {
  const { ctx } = run, me = ctx.me();
  const v = timTruck(run, DROP.x, DROP.z, DROP.h);
  put(v, DROP.x, DROP.z, DROP.h);
  if (me.veh) ctx.eject();
  const out = { x: DROP.x - 0.6, z: DROP.z - 2.6 };
  ctx.place(out.x, gy(out.x, out.z), out.z, Math.PI);
  ctx.camBehind(Math.atan2(H.x - out.x, H.z - out.z));
  ctx.carry('duffelBack', true);
  sneakSetup(run);
  run.checkpoint('sneak');
  if (restarted) { ctx.fade(false); v.storyRide = false; driveAway(run); begin2(run); return; }
  const g = gy(out.x, out.z);
  run.cut([
    { raw: true, dur: 3.0, fov: 40, cam: [out.x - 3.4, g + 1.4, out.z - 2.2], look: [out.x, g + 1.2, out.z], line: ['Flynn', 'Okay. Okay okay okay.'],
      at: () => { me.h = Math.PI / 2; } },
    () => ({ raw: true, dur: 3.2, fov: 34, cam: [out.x - 1.8, g + 1.5, out.z + 1.3], look: [out.x, g + 1.3, out.z], line: ['Tim', 'Breathe. Text me. Sixty seconds and I\'m out front.'],
      at: () => { v.storyRide = false; } }),
    // the Tacoma pulls away into the dark; Flynn alone on the kerb, the bag on his back
    () => ({ raw: true, dur: 4.0, fov: 36, cam: [out.x - 10, g + 2.2, out.z - 4], look: [out.x, g + 1.1, out.z], to: { cam: [out.x - 6, g + 1.6, out.z - 1.5] }, slow: true,
      each: (k, dt) => { const sp = Math.min(14, k * 18), d = 0.5 * 18 * k * k * 4.0 * 0.5; put(v, DROP.x - d, DROP.z, DROP.h, sp); } }),
  ], () => { driveAway(run); begin2(run); });
}
function driveAway(run) { const v = run.truck; if (v) { run.truckGone = true; put(v, DROP.x - 400, DROP.z, DROP.h); v.mesh.visible = false; } }
function begin2(run) {
  const { ctx } = run;
  ctx.fade(false);
  run.st = 'sneak'; run.crouchTip = 0;
  run.line('Sneak round to the *back door*. Don\'t let the *guard* out front see you.');
}

// the guard out front (and his colleague's flashlight sweep): made once per run
function sneakSetup(run) {
  if (run.g0 && live(run.g0)) return;
  const g0 = run.g0 = person(run, 'crook', PACE[0], PACE_Z, Math.PI / 2, WT_LOOK.slice());
  g0.name = 'Guard'; g0.pace = 0; g0.paceDir = 1; g0.pause = 2; g0.susp = 0;
  pose(g0, { smoke: true }, 0);
}

// someone watching: how much of you they see this frame (0 = nothing), from a cone and a line of sight
function seen(w, me, range, half, los) {
  const dx = me.x - w.x, dz = me.z - w.z, d = Math.hypot(dx, dz);
  const r = me.crouch ? range * 0.5 : range;
  if (d > r) return 0;
  const off = Math.abs(angD(w.h, Math.atan2(dx, dz)));
  if (d > 1.6 && off > half) return 0;
  if (!los(w, me)) return 0;
  return (1.6 - d / r) * (me.crouch ? 0.8 : 1.4) * (me.moveSpeed > 4 ? 1.5 : 1);
}
function stepFrontGuard(run, dt, watching = true) {
  const { ctx } = run, me = ctx.me(), w = run.g0; if (!live(w)) return;
  // walk the front of the house, stop at each end and look up and down the street for a while
  if (w.pause > 0) {
    w.pause -= dt;
    const look = (w.paceDir > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.sin(run.t * 0.7) * 0.9; // (sweeping the street and the side yard)
    w.h += angD(w.h, look) * Math.min(1, dt * 2.5); w.script.speed = 0;
    if (w.pause <= 0) w.paceDir = -w.paceDir;
  } else {
    const tx = w.paceDir > 0 ? PACE[1] : PACE[0], dx = tx - w.x;
    if (Math.abs(dx) < 0.25) { w.pause = 3.2 + Math.random() * 2; w.script.speed = 0; }
    else { w.x += Math.sign(dx) * 1.1 * dt; w.z += (PACE_Z - w.z) * Math.min(1, dt * 2); w.h += angD(w.h, dx > 0 ? Math.PI / 2 : -Math.PI / 2) * Math.min(1, dt * 6); w.script.speed = 1.6; }
  }
  if (!watching || me.veh) return;
  const a = seen(w, me, 15, 0.95, (g, p) => SH.seesOutside(g.x, g.z, p.x, p.z, gy(g.x, g.z)));
  susp(run, w, a, dt, 'Guard', ["Hm? ...Somebody there?", "Who's that?", "...Hello?"], 'The guard out front spotted you');
}
// suspicion: fills while they see you, drains when they don't; a word from them at a third, caught when it's full
function susp(run, w, a, dt, who, lines, why) {
  w.susp = Math.max(0, Math.min(1.05, (w.susp || 0) + (a > 0 ? a * 0.75 : -0.35) * dt));
  if (a > 0 && w.susp > 0.33 && !w.said) { w.said = true; cut.sub(who, lines[Math.floor(Math.random() * lines.length)], 2.4); }
  if (w.susp < 0.12) w.said = false;
  if (w.susp > 0.33) { const me = run.ctx.me(); w.h += angD(w.h, Math.atan2(me.x - w.x, me.z - w.z)) * Math.min(1, dt * 1.5); } // (he turns to look)
  if (w.susp >= 1 && !run.caught) {
    run.caught = true;
    cut.sub(who, "HEY! Who the hell are you?!", 2.5);
    w.temper = 'gunman'; provoke(w);
    setTimeout(() => { if (!run.done) run.fail(why); }, 1300);
  }
}

// ---------- the eavesdrop at the window, the lock ----------
function listen(run) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy'; run.listened = true;
  const g = gy(WINDOW.x, WINDOW.z);
  ctx.place(WINDOW.x + 0.2, g, WINDOW.z, -Math.PI / 2); me.crouch = true;
  const win = { x: H.x + H.hw + 0.05, y: g + 1.55, z: WINDOW.z };
  run.cut([
    // tight on Flynn under the sill, the warm light from the window over him
    { raw: true, dur: 3.4, fov: 30, cam: [WINDOW.x + 2.2, g + 1.0, WINDOW.z + 1.4], look: [WINDOW.x, g + 1.0, WINDOW.z], to: { cam: [WINDOW.x + 1.7, g + 1.05, WINDOW.z + 1.0] }, slow: true,
      line: ['Glenn', "...and I'm telling you Colten Mooney is a liability. I don't care how long he worked for us."] },
    { raw: true, dur: 3.6, fov: 26, cam: [win.x + 3.2, win.y + 0.2, win.z - 2.4], look: [win.x, win.y, win.z], line: ['Meese', "You fired him, Glenn. On a Tuesday. In front of the whole wash bay."] },
    { raw: true, dur: 3.8, fov: 28, cam: [WINDOW.x + 1.5, g + 0.9, WINDOW.z - 0.9], look: [WINDOW.x, g + 1.05, WINDOW.z + 0.3], line: ['Glenn', "And now he knows where the trucks go, where the money goes, and he's got nothing to lose."] },
    { raw: true, dur: 3.4, fov: 26, cam: [win.x + 3.0, win.y + 0.15, win.z + 2.2], look: [win.x, win.y, win.z], line: ['Meese', "So what, we pay him? Scare him? I'm not doing anything worse than scare him."] },
    { raw: true, dur: 3.2, fov: 30, cam: [WINDOW.x + 2.0, g + 1.1, WINDOW.z + 0.6], look: [WINDOW.x, g + 1.0, WINDOW.z], line: ['Glenn', "We'll handle Colten. What else."] },
    { raw: true, dur: 4.2, fov: 26, cam: [win.x + 3.2, win.y + 0.2, win.z - 2.0], look: [win.x, win.y, win.z], line: ['Meese', "...Crisp's in the recovery room at the other house. That interception the other night. He's pretty banged up."] },
    { raw: true, dur: 3.0, fov: 24, cam: [WINDOW.x + 1.2, g + 1.0, WINDOW.z - 0.4], look: [WINDOW.x, g + 1.05, WINDOW.z], line: ['Flynn', '(Crisp...)'] },
    { raw: true, dur: 3.8, fov: 30, cam: [win.x + 3.6, win.y + 0.3, win.z], look: [win.x, win.y, win.z], shake: 0.03, line: ['Glenn', "BANGED UP? A kid in a Tacoma put my best guy in a recovery room? Find out who. TONIGHT."] },
    { raw: true, dur: 2.6, fov: 34, cam: [WINDOW.x + 2.4, g + 1.3, WINDOW.z + 2.0], look: [WINDOW.x, g + 0.9, WINDOW.z - 1], line: ['Flynn', '(...Yeah. About that.)'] },
  ], () => { run.st = 'sneak2'; run.line('Get to the *back door*.'); });
}

// ---------- 3. inside: past the guards to the water heater ----------
async function goInside(run) {
  const { ctx } = run;
  run.st = 'busy';
  ctx.fade(true);
  await wait(500); if (run.done) return;
  const R = SH.enter(ctx.scene);
  run.checkpoint('inside');
  const at = SH.world(SH.BACK.x, SH.BACK.z);
  ctx.place(at.x, R.y, at.z, 0); ctx.camBehind(0);
  ctx.me().crouch = true;
  ctx.carry('duffelBack', true);
  // two guards: one walks the kitchen and looks into the garage, one watches the game in the living room
  const add = (lx, lz, h) => { const p = SH.world(lx, lz), w = person(run, 'crook', p.x, p.z, h, WT_LOOK.slice()); w.floorY = R.y; w.y = R.y; w.susp = 0; return w; };
  run.g1 = add(-4.6, -5.0, -Math.PI / 2); run.g1.route = 0; run.g1.wait = 3;
  run.g2 = add(-2.3, 2.3, -Math.PI / 2); run.g2.turnT = 7;
  pose(run.g1, {}, 0); pose(run.g2, { phone: true }, 0);
  await wait(300); if (run.done) return;
  ctx.fade(false);
  run.st = 'inside';
  run.line('Find the *water heater* in the garage. Stay out of sight.');
  cut.sub('Flynn', '(Garage is down the east side. Quiet, quiet...)', 3);
}
// the kitchen guard's beat (local coordinates): across the kitchen, a look into the garage, back
const BEAT = [{ x: -4.6, z: -5.0, wait: 3, look: -Math.PI / 2 }, { x: 3.3, z: -5.0 }, { x: 3.3, z: -3.6, wait: 3.5, look: 0 }, { x: 3.3, z: -5.0 }, { x: -1.0, z: -5.0, wait: 2.5, look: Math.PI }];
function stepInside(run, dt, watching = true) {
  const { ctx } = run, me = ctx.me(), R = SH.room(); if (!R) return;
  const ml = SH.local(me.x, me.z), los = (g, p) => { const a = SH.local(g.x, g.z); return SH.sees(a.x, a.z, ml.x, ml.z, !!p.crouch); };
  const g1 = run.g1;
  if (live(g1) && g1.mode === 'script') {
    const b = BEAT[g1.route], p = SH.world(b.x, b.z), d = Math.hypot(p.x - g1.x, p.z - g1.z);
    if (d > 0.15) { const h = Math.atan2(p.x - g1.x, p.z - g1.z), sp = Math.min(d / dt, 1.15); g1.x += Math.sin(h) * sp * dt; g1.z += Math.cos(h) * sp * dt; g1.h += angD(g1.h, h) * Math.min(1, dt * 6); g1.script.speed = 1.6; }
    else { g1.script.speed = 0; if (b.look !== undefined) g1.h += angD(g1.h, b.look + Math.sin(run.t * 0.9) * 0.5) * Math.min(1, dt * 3); g1.wait -= dt; if (g1.wait <= 0) { g1.route = (g1.route + 1) % BEAT.length; g1.wait = BEAT[g1.route].wait || 0; } }
    if (watching) susp(run, g1, seen(g1, me, 9, 0.85, los), dt, 'Guard', ['...Hm?', 'Who left the back door...', 'Hello?'], 'A guard caught you inside');
  }
  const g2 = run.g2;
  if (live(g2) && g2.mode === 'script') { // on his phone in front of the game; now and then he turns round to the kitchen door
    g2.turnT -= dt;
    const back = g2.turnT < 0, want = back ? Math.PI * 0.85 : -Math.PI / 2;
    g2.h += angD(g2.h, want) * Math.min(1, dt * 2.5);
    if (g2.turnT < -2.8) g2.turnT = 6 + Math.random() * 4;
    if (watching) susp(run, g2, back ? seen(g2, me, 8, 0.8, los) : 0, dt, 'Guard', ["Bathroom's upstairs, man.", '...Yo?'], 'A guard caught you inside');
  }
}

// ---------- the bomb ----------
function bombMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x3b4a2a, roughness: 0.8 })); g.add(body);
  for (const y of [-0.06, 0.06]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.11), new THREE.MeshStandardMaterial({ color: 0x9e9e9e, roughness: 0.6 })); t.position.y = y; g.add(t); } // tape
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), new THREE.MeshStandardMaterial({ color: 0x111111 })); box.position.set(0, 0.02, 0.07); g.add(box);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0x330000 })); led.position.set(0.04, 0.04, 0.092); g.add(led); g.userData.led = led;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.03), new THREE.MeshBasicMaterial({ color: 0x0a1a0a })); scr.position.set(-0.02, 0.02, 0.0905); g.add(scr); g.userData.scr = scr;
  for (const [c, x] of [[0xd32f2f, -0.05], [0x1565c0, 0.0], [0xfbc02d, 0.05]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 5), new THREE.MeshStandardMaterial({ color: c })); w.position.set(x, -0.1, 0.06); w.rotation.x = 0.5; g.add(w); }
  return g;
}
function plant(run) {
  const { ctx } = run, me = ctx.me(), R = SH.room();
  run.st = 'arm';
  ctx.carry('duffelBack', false);
  const b = run.bomb = bombMesh(); b.position.set(SH.HEATER.x - 0.34, 0.95, SH.HEATER.z); b.rotation.y = -Math.PI / 2; R.group.add(b);
  const p = SH.world(SH.PLANT.x, SH.PLANT.z);
  ctx.place(p.x, R.y, p.z, Math.PI / 2); me.crouch = false;
  ctx.sfx?.('Latch');
  // the held camera: Flynn and the bomb in one frame until he arms it
  const c = SH.world(4.4, 5.9), l = SH.world(5.0, 7.8);
  cut.hold([c.x, R.y + 1.7, c.z], [l.x, R.y + 1.0, l.z]);
  run.line('Arm the bomb.');
}
function arm(run) {
  const { ctx } = run, me = ctx.me(), R = SH.room(), b = run.bomb;
  run.st = 'busy'; cut.hold(null);
  const P = SH.world(SH.PLANT.x, SH.PLANT.z), HT = SH.world(SH.HEATER.x - 0.34, SH.HEATER.z), y = R.y;
  const m = { msg: null };
  run.cut([
    // over his shoulder: he thumbs a text to Tim
    { raw: true, dur: 2.8, fov: 34, cam: [P.x - 0.9, y + 1.85, P.z - 0.75], look: [P.x + 0.2, y + 1.25, P.z + 0.1], line: ['Flynn', '(Text Tim first. "Bomb\'s in.")'],
      at: () => { ctx.phone(true); m.msg = phone.showSent(keep('Tim'), keep(TIM_TEXT), false, true); } },
    // the bomb close up: a thumb on the button, the light goes red, the clock starts
    { raw: true, dur: 2.4, fov: 22, cam: [HT.x - 0.75, y + 1.15, HT.z + 0.35], look: [HT.x, y + 0.97, HT.z], to: { fov: 18 }, slow: true,
      at: () => { phone.shut(); ctx.phone(false); },
      each: (k) => { if (k > 0.45 && !run.armed) { run.armed = true; run.bombT = 60; ctx.sfx?.('Lock'); b.userData.led.material.color.setHex(0xff1a1a); b.userData.scr.material.color.setHex(0x40ff60); } } },
    // he looks at his phone: Not Delivered
    { raw: true, dur: 3.2, fov: 30, cam: [P.x + 0.9, y + 1.6, P.z + 0.8], look: [P.x, y + 1.45, P.z], line: ['Flynn', "...Not delivered? No bars. Zero bars."],
      at: () => { ctx.phone(true); if (m.msg) { m.msg.sending = false; m.msg.fail = true; } phone.reopen(keep('Tim')); phone.refresh(); } },
    { raw: true, dur: 2.6, fov: 36, cam: [P.x + 1.6, y + 1.7, P.z - 1.0], look: [P.x, y + 1.3, P.z], shake: 0.02, line: ['Flynn', "They've got a jammer. Tim doesn't know. MOVE."],
      at: () => { phone.shut(); ctx.phone(false); } },
  ], () => {
    // (a skipped scene still arms it: the clock used to never start, and the house never blew)
    if (!run.armed) { run.armed = true; run.bombT = 60; b.userData.led.material.color.setHex(0xff1a1a); b.userData.scr.material.color.setHex(0x40ff60); }
    if (!m.msg) m.msg = phone.showSent(keep('Tim'), keep(TIM_TEXT), false, true);
    m.msg.sending = false; m.msg.fail = true; phone.shut(); ctx.phone(false);
    run.st = 'out';
    run.line('*Get out of the house!* Stay close so Tim can find you.');
    // they can see him now and it doesn't matter: whoever does goes for him
  });
}

// ---------- 4. out the door: Glenn and Meese, the shootout, the blast ----------
async function exitHouse(run, viaFront) {
  const { ctx } = run;
  run.st = 'busy';
  ctx.fade(true);
  await wait(350); if (run.done) return;
  for (const w of [run.g1, run.g2]) if (w) dropScripted(w);
  run.g1 = run.g2 = null;
  SH.leave();
  const D = viaFront ? FRONTDOOR : BACKDOOR, out = viaFront ? 1 : -1;
  const at = { x: D.x, z: D.z + out * 1.2 };
  ctx.place(at.x, gy(at.x, at.z), at.z, viaFront ? 0 : Math.PI);
  await wait(250); if (run.done) return;
  ctx.fade(false);
  confront(run, at, out);
}
function confront(run, at, out) {
  const { ctx } = run, me = ctx.me();
  // Glenn and Meese come round from the drive, 9 m off; the front guard with them
  const gx = at.x + 3.5, gz = at.z + out * 9;
  const G = run.glenn = person(run, 'crook', gx, gz, Math.atan2(at.x - gx, at.z - gz), GLENN_LOOK.slice());
  const M = run.meese = person(run, 'crook', gx - 3, gz - out * 1.0, Math.atan2(at.x - gx + 3, at.z - gz + out), MEESE_LOOK.slice());
  G.name = 'Glenn'; M.name = 'Meese';
  pose(G, { aim: true, weapon: 'gun' }, 0); pose(M, { aim: true, weapon: 'gun' }, 0);
  if (live(run.g0)) { run.g0.x = gx + 2.5; run.g0.z = gz; pose(run.g0, { aim: true, weapon: 'gun' }, 0); }
  me.h = Math.atan2(gx - at.x, gz - at.z);
  const g = gy(at.x, at.z), mid = { x: (at.x + gx) / 2, z: (at.z + gz) / 2 };
  run.cut([
    { raw: true, dur: 2.4, fov: 40, cam: [at.x - 1.2 * out, g + 1.7, at.z - 1.6 * out], look: [gx, g + 1.4, gz], shake: 0.03, line: ['Glenn', "FLYNN?! Flynn from the wash bay?!"] },
    { raw: true, dur: 2.4, fov: 30, cam: [gx - 1.8, g + 1.6, gz - out * 2.2], look: [at.x, g + 1.4, at.z], line: ['Flynn', "...Hey, Glenn. Hey, Meese. Love the new place."] },
    { raw: true, dur: 2.8, fov: 34, cam: [mid.x + 5, g + 1.3, mid.z], look: [mid.x, g + 1.3, mid.z], shake: 0.04, line: ['Meese', "It's HIM. The Tacoma kid! Glenn, it's the kid!"] },
    { raw: true, dur: 2.2, fov: 26, cam: [gx + 1.1, g + 1.65, gz + out * 1.6], look: [gx, g + 1.55, gz], shake: 0.05, line: ['Glenn', "DROP HIM!"] },
  ], () => {
    run.st = 'shoot'; run.shootT = 0;
    run.line('Shoot it out. *Stay close* to the house for Tim.');
    for (const w of [G, M, run.g0]) if (live(w)) { w.hp = w === run.g0 ? 140 : 900; w.temper = 'gunman'; provoke(w); }
  });
}
function blast(run) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy';
  const G = run.glenn, M = run.meese;
  // they're scripted again for the last scene
  for (const w of [G, M]) if (w && walkers().includes(w) && !w.dead) { w.mode = 'script'; w.script = { speed: 0, pose: 'stand' }; }
  const door = FRONTDOOR, g = gy(door.x, door.z);
  if (M && !M.dead) { M.x = door.x + 4; M.z = door.z + 6; }
  if (G && !G.dead) { G.x = door.x + 7; G.z = door.z + 9; }
  // Flynn well off the front lawn, by the road (the blast throws him, it doesn't kill him)
  const F = { x: H.x - 8, z: PACE_Z + 15 };
  if (Math.hypot(me.x - H.x, me.z - H.z) < 16) ctx.place(F.x, gy(F.x, F.z), F.z, Math.atan2(H.x - F.x, H.z - F.z));
  ctx.holster();
  run.cut([
    { raw: true, dur: 2.4, fov: 30, cam: [door.x + 7, g + 1.5, door.z + 9.5], look: [door.x + 4, g + 1.5, door.z + 6], line: ['Meese', "...Glenn. Do you hear beeping?"],
      at: () => { if (live(M)) M.h = Math.atan2(door.x - M.x, door.z - M.z); } },
    { raw: true, dur: 2.6, fov: 28, cam: [door.x + 1, g + 1.4, door.z + 3.8], look: [door.x + 4, g + 1.5, door.z + 6], line: ['Meese', "The water heater. He put something on the water heater! I can pull the wires—"],
      each: (k, dt) => { if (live(M)) { M.x += (door.x - M.x) * Math.min(1, dt * 0.9); M.z += (door.z + 0.8 - M.z) * Math.min(1, dt * 0.9); M.script.speed = 5; } } },
    { raw: true, dur: 2.2, fov: 34, cam: [door.x + 9, g + 1.4, door.z + 12], look: [door.x + 7, g + 1.6, door.z + 9], shake: 0.06, line: ['Glenn', "MEESE! LEAVE IT! LEAVE IT, MEESE!"],
      each: (k, dt) => { if (live(G)) { G.h = Math.atan2(G.x - H.x, G.z - H.z); G.x += Math.sin(G.h) * 5 * dt; G.z += Math.cos(G.h) * 5 * dt; G.script.speed = 6; } if (live(M)) { M.x = door.x; M.z = door.z + 0.3; M.script.speed = 0; M.ch.g.visible = false; } } },
    // the beat before: over Flynn's shoulder, the house quiet, a slow push in; then, from the same place, it goes
    { raw: true, dur: 1.5, fov: 38, cam: [me.x, g + 1.6, me.z - 2.4], look: [H.x, g + 3, H.z],
      each: function (k) { shoulder(this, me, 2.6 - k * 0.6); } },
    // the house goes: a white flash, the shockwave rolling at the camera, the fireballs, the street to slow motion
    { raw: true, dur: 1.1, fov: 44, cam: [me.x, g + 1.6, me.z - 2.4], look: [H.x, g + 4, H.z], shake: 0.55, roll: 0.06,
      at: () => {
        run.ruined = true;
        ctx.fxBoom(H.x, g + 2, H.z, 4); ctx.fxBoom(H.x + 2, g + 4, H.z - 4, 2.5); ctx.fxBoom(H.x - 2, g + 1, H.z + 5, 2);
        ctx.modelState?.('313-e-pearl-st', 'destroyed');
        flash(ctx); ctx.deafen?.(7); ctx.shakeCam?.(4); run.glow = 1;
        shockwave(run, H.x, g + 0.4, H.z); houseDebris(run, H.x, g, H.z);
        if (M) dropScripted(M); run.meese = null;
        ctx.slowmo?.(0.3);
      },
      each: function (k, dt) { shoulder(this, me, 2.0 + k * 1.2); this.look = [H.x, g + 4 + k * 4, H.z]; stepBlast(run, dt); chain(run, k * 0.3, g); } },
    // the blast reaches Flynn: thrown off his feet, the camera riding along beside him, debris coming down around him
    { raw: true, dur: 2.1, fov: 60, cam: [me.x + 3, g + 1.2, me.z + 3], look: [me.x, g + 0.6, me.z], shake: 0.16, roll: -0.08, fade: 'out',
      at: () => {
        ctx.slowmo?.(0.25); ctx.grade?.('contrast(1.1) saturate(0.8) blur(0.5px)');
        const a = Math.atan2(me.x - H.x, me.z - H.z); ctx.knock(Math.sin(a) * 11, 7, Math.cos(a) * 11, 6);
      },
      each: function (k, dt) { const a = Math.atan2(me.x - H.x, me.z - H.z) + 1.3; const b = run.ctx.bodyPos?.() || { x: me.x, y: me.y + 0.5, z: me.z }; this.cam = [b.x + Math.sin(a) * 3.6, Math.max(g + 1.2, b.y + 0.7), b.z + Math.cos(a) * 3.6]; this.look = [b.x, b.y, b.z]; stepBlast(run, dt); chain(run, 0.3 + k * 0.6, g); } },
  ], () => { ctx.slowmo?.(1); ctx.grade?.(''); blackout(run); });
}
function flash(ctx) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:1;pointer-events:none;z-index:30;transition:opacity 1.4s ease-out';
  document.body.append(el); requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '0'; })); setTimeout(() => el.remove(), 1600);
}
// a camera over Flynn's right shoulder, `back` metres behind him, looking at the house
function shoulder(shot, me, back) {
  const a = Math.atan2(H.x - me.x, H.z - me.z);
  shot.cam = [me.x - Math.sin(a) * back + Math.cos(a) * 0.75, me.y + 1.6, me.z - Math.cos(a) * back - Math.sin(a) * 0.75];
}
// the gas line going up after the first blast: three more, spread over the shot
function chain(run, k, g) {
  const ctx = run.ctx; run.chainN = run.chainN || 0;
  const at = [0.12, 0.3, 0.55, 0.85];
  while (run.chainN < at.length && k >= at[run.chainN]) {
    const i = run.chainN++, a = i * 2.1;
    ctx.fxBoom(H.x + Math.sin(a) * 4, g + 2 + i * 1.5, H.z + Math.cos(a) * 4, 2.6 - i * 0.4); ctx.shakeCam?.(1.5);
  }
}
// a ring of air and dust racing out along the ground from the house
function shockwave(run, x, y, z) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(x, y, z); run.ctx.scene.add(m); run.props.push(m);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  dome.position.set(x, y, z); run.ctx.scene.add(dome); run.props.push(dome);
  run.wave = { m, dome, t: 0 };
}
// the house in pieces: siding, shingles and framing thrown out and up, some of it on fire, landing in the street
const DEBRIS_COL = [0xe8e4da, 0xdcd6c8, 0x3b3b3b, 0x2c2c2c, 0x8a6a4a, 0x6b4f35];
function houseDebris(run, x, g, z) {
  run.chunks = [];
  for (let i = 0; i < 46; i++) {
    const s = 0.25 + Math.random() ** 2 * 1.4, a = Math.random() * Math.PI * 2, sp = 7 + Math.random() * 20;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s * (0.6 + Math.random()), s * 0.15, s * (0.5 + Math.random() * 0.8)), new THREE.MeshStandardMaterial({ color: DEBRIS_COL[i % DEBRIS_COL.length], roughness: 0.95 }));
    m.position.set(x + Math.sin(a) * 2, g + 2 + Math.random() * 4, z + Math.cos(a) * 2); m.castShadow = true;
    run.ctx.scene.add(m); run.props.push(m);
    const c = { m, vx: Math.sin(a) * sp, vy: 6 + Math.random() * 16, vz: Math.cos(a) * sp, wx: (Math.random() - 0.5) * 12, wz: (Math.random() - 0.5) * 12, rest: false };
    if (i % 9 === 0) c.fire = run.ctx.fire(m);
    run.chunks.push(c);
  }
}
function stepBlast(run, dt) {
  if (run.glow > 0) {
    run.glow = Math.max(0, run.glow - dt * 0.9); const k = run.glow;
    run.ctx.grade?.(k > 0 ? `sepia(${(0.55 * k).toFixed(2)}) saturate(${(1 + 1.4 * k).toFixed(2)}) brightness(${(1 + 0.9 * k).toFixed(2)}) contrast(${(1 + 0.2 * k).toFixed(2)})` : 'contrast(1.1) saturate(0.8)');
  }
  const w = run.wave;
  if (w) {
    w.t += dt; const r = 3 + w.t * 70;
    w.m.scale.setScalar(r); w.m.material.opacity = Math.max(0, 0.75 * (1 - w.t / 0.9));
    w.dome.scale.set(r * 0.8, r * 0.45, r * 0.8); w.dome.material.opacity = Math.max(0, 0.35 * (1 - w.t / 0.5));
    if (w.t > 1) { w.m.visible = w.dome.visible = false; run.wave = null; }
  }
  for (const c of run.chunks || []) {
    if (c.rest) continue;
    c.vy -= 9.8 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
    c.m.rotation.x += c.wx * dt; c.m.rotation.z += c.wz * dt;
    const gh = gy(c.m.position.x, c.m.position.z) + 0.06;
    if (c.m.position.y < gh) { c.m.position.y = gh; if (Math.abs(c.vy) < 3) { c.rest = true; c.m.rotation.x = 0; c.m.rotation.z = 0; } else { c.vy *= -0.3; c.vx *= 0.5; c.vz *= 0.5; c.wx *= 0.5; c.wz *= 0.5; } }
  }
}
let walkersRef = null; // (npc.js walkers, for "is this person still there")
const walkers = () => walkersRef || [];
import('../../npc.js').then((m) => { walkersRef = m.walkers; });

// ---------- 5. black, then the burnt-out house and Tim's call ----------
async function blackout(run) {
  const { ctx } = run;
  ctx.fade(true);
  if (run.glenn) { dropScripted(run.glenn); run.glenn = null; }
  if (run.g0) { dropScripted(run.g0); run.g0 = null; }
  await wait(2600); if (run.done) return;
  wake(run);
}
async function wake(run, restarted = false) {
  const { ctx } = run, me = ctx.me();
  run.ruined = true; ctx.modelState?.('313-e-pearl-st', 'destroyed');
  run.checkpoint('wake');
  ctx.heal?.();
  ctx.carry('duffelBack', false);
  // the ruin burns: fires in the shell, smoke
  if (!run.fires) {
    run.fires = [];
    for (const [dx, dz] of [[-2, -3], [2.5, 1], [-1, 5], [3, -6], [0, 0]]) { const o = new THREE.Object3D(); o.position.set(H.x + dx, gy(H.x + dx, H.z + dz) + 0.2, H.z + dz); o.scale.setScalar(2.2); ctx.scene.add(o); run.props.push(o); run.fires.push(ctx.fire(o)); }
  }
  const F = { x: H.x - 7, z: PACE_Z + 15 }, g = gy(F.x, F.z);
  ctx.place(F.x, g, F.z, Math.atan2(H.x - F.x, H.z - F.z));
  await wait(restarted ? 200 : 600); if (run.done) return;
  ctx.knock(0, 0.5, 0, 3.4); // (on the ground; he gets up as we come in)
  ctx.fade(false);
  run.cut([
    { raw: true, dur: 4.4, fov: 46, cam: [F.x - 1.2, g + 0.35, F.z + 1.6], look: [H.x, g + 3, H.z], to: { look: [F.x, g + 0.4, F.z] }, slow: true, title: '' },
    { raw: true, dur: 3.6, fov: 38, cam: [H.x + 5, g + 30, H.z + 20], look: [H.x, g + 1, H.z], to: { cam: [H.x + 3, g + 22, H.z + 13] }, slow: true, line: ['Flynn', "...Oh. Oh, that's... that's the whole house."] },
    { raw: true, dur: 2.8, fov: 34, cam: [F.x + 1.8, g + 1.7, F.z + 1.2], look: [F.x, g + 1.5, F.z], line: ['Flynn', '(Phone. Phone\'s ringing.)'], at: () => { ctx.phone(true); ctx.sfx?.('Doorbell'); } },
    { raw: true, dur: 3.2, fov: 30, cam: [F.x - 1.4, g + 1.65, F.z + 1.3], look: [F.x, g + 1.6, F.z], line: ['Tim', "Flynn?! What the hell was that? I'm three blocks off and the sky's orange!"], at: () => ctx.call?.(true) },
    { raw: true, dur: 3.0, fov: 30, cam: [F.x + 1.4, g + 1.65, F.z - 1.1], look: [F.x, g + 1.6, F.z], line: ['Flynn', "They had a jammer, my text didn't— Glenn was there, and Meese went for the—"] },
    { raw: true, dur: 4.6, fov: 28, cam: [F.x - 1.2, g + 1.62, F.z + 1.0], look: [F.x, g + 1.58, F.z], shake: 0.02, line: ['Tim', "Stop. Listen. Every Henry County deputy is rolling and WaterTwerks has scouts out looking for survivors."] },
    { raw: true, dur: 4.4, fov: 30, cam: [F.x + 1.3, g + 1.62, F.z + 1.2], look: [F.x, g + 1.58, F.z], line: ['Tim', "Chicago Street, the yard behind the board fence. Get there on foot. Don't stop for anything."] },
    { raw: true, dur: 2.2, fov: 40, cam: [F.x + 3, g + 2.0, F.z + 3], look: [F.x, g + 1.3, F.z], line: ['Flynn', 'On foot. Great. Love that.'], at: () => { ctx.call?.(false); ctx.phone(false); } },
  ], () => { ctx.call?.(false); ctx.phone(false); escapeRun(run); });
}
function escapeRun(run) {
  const { ctx } = run;
  run.st = 'run'; run.checkpoint('escape');
  ctx.holdStars(4);
  run.line('Get to the *rendezvous* on Chicago St. The whole county is hunting you.');
  cut.sub('Flynn', 'Okay. Run. Running. Go.', 2);
}

// ---------- 6. the ambush at the rendezvous, the Tacoma through the fence ----------
function ambush(run) {
  const { ctx } = run;
  run.st = 'ambush'; run.ambT = 0; run.wave = 1;
  ctx.holdStars(0); ctx.clearWanted();
  buildFence(run);
  run.gunmen = [];
  const v = wtVan(run, FENCE.x + 6, FENCE.z0 - 40, 0);
  run.wtv = [v];
  run.vanIn = { v, from: [FENCE.x + 6, FENCE.z0 - 40, 0], to: [FENCE.x + 5.5, REND.z - 10, 0], t: 0, out: false };
  cut.sub('Flynn', "...Tim? That's not Tim. That's a WaterTwerks truck.", 3);
  run.line('*Take cover!* Hold them off until Tim gets there.');
}
function wtVan(run, x, z, h) {
  const v = car(run, V.WORKVAN, x, z, h, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks'; v.noJack = true;
  v.npcDriver = true; v.crew = { n: 2, role: null, seed: Math.random(), looks: [WT_LOOK.slice(), WT_LOOK.slice()] };
  wtLivery(v); return v;
}
function gunmenOut(run, v, n) {
  const [sx, sz] = fwd(v.h - Math.PI / 2, 1.8);
  for (let i = 0; i < n; i++) {
    const [ax, az] = fwd(v.h, (i - (n - 1) / 2) * 2.2);
    const w = person(run, 'crook', v.x + sx + ax, v.z + sz + az, v.h - Math.PI / 2, WT_LOOK.slice());
    w.temper = 'gunman'; w.hp = 70; provoke(w); run.gunmen.push(w);
  }
}
function buildFence(run) {
  if (run.fence) return;
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }), post = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.95 });
  const y0 = gy(FENCE.x, (FENCE.z0 + FENCE.z1) / 2);
  g.position.set(FENCE.x, y0, 0);
  const n = Math.round((FENCE.z1 - FENCE.z0) / 0.16);
  for (let i = 0; i < n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.8, 0.14), wood); b.position.set(0, 0.9, FENCE.z0 + i * 0.16 + 0.08); b.castShadow = true; g.add(b); }
  for (let z = FENCE.z0; z <= FENCE.z1; z += 2.4) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.95, 0.1), post); p.position.set(-0.06, 0.97, z); g.add(p); }
  for (const yy of [0.35, 1.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, FENCE.z1 - FENCE.z0), post); r.position.set(-0.06, yy, (FENCE.z0 + FENCE.z1) / 2); g.add(r); }
  ctx0(run).scene.add(g); run.props.push(g); run.fence = g;
}
const ctx0 = (run) => run.ctx;
// the boards the truck hits fly off into the yard
function smashFence(run, z) {
  const g = run.fence; if (!g) return;
  run.flying = [];
  for (const b of g.children) { const dz = b.position.z - z; if (Math.abs(dz) < 2.8) run.flying.push({ b, vx: -(6 + Math.random() * 6), vy: 3 + Math.random() * 4, vz: dz * 2 + (Math.random() - 0.5) * 3, r: (Math.random() - 0.5) * 12 }); }
  run.ctx.sfx?.('Crunch', 1, 0.9, FENCE.x, z);
}
function stepFlying(run, dt) {
  for (const f of run.flying || []) { if (f.b.position.y < 0.05 && f.vy < 0) continue; f.vy -= 14 * dt; f.b.position.x += f.vx * dt; f.b.position.y = Math.max(0.03, f.b.position.y + f.vy * dt); f.b.position.z += f.vz * dt; f.b.rotation.x += f.r * dt; f.b.rotation.z += f.r * 0.6 * dt; if (f.b.position.y <= 0.03) { f.vx *= 0.6; f.vz *= 0.6; f.r *= 0.5; } }
}
function stepAmbush(run, dt) {
  const { ctx } = run, me = ctx.me();
  run.ambT += dt;
  const I = run.vanIn;
  if (I && !I.out) { // the first truck pulls up hard on the street side of the fence
    I.t += dt; const k = sm(I.t / 2.6);
    put(I.v, lerp(I.from[0], I.to[0], k), lerp(I.from[1], I.to[1], k), I.from[2], I.t < 2.6 ? 12 * (1 - k) : 0);
    if (I.t > 2.7) { I.out = true; gunmenOut(run, I.v, 2); }
  }
  for (const w of run.gunmen) if (live(w) && w.mode === 'hostile') w.modeT = Math.max(w.modeT, 10); // (they don't give up)
  // more trucks: a second wave once he's held the first a while
  if (run.wave === 1 && (run.ambT > 14 || (I?.out && run.gunmen.every((w) => !live(w))))) {
    run.wave = 2;
    cut.sub('Flynn', 'More of them. Oh, that is a LOT more of them.', 2.6);
    for (const [i, dz] of [[0, 14], [1, 22]]) { const v = wtVan(run, FENCE.x + 5.5, REND.z + dz + 20, Math.PI); run.wtv.push(v); run['in' + i] = { v, t: 0, z0: REND.z + dz + 20, z1: REND.z + dz }; }
  }
  for (const i of [0, 1]) { const J = run['in' + i]; if (!J || J.out) continue; J.t += dt; const k = sm(J.t / 2.2); put(J.v, FENCE.x + 5.5 - i * 1.5, lerp(J.z0, J.z1, k), Math.PI, J.t < 2.2 ? 11 * (1 - k) : 0); if (J.t > 2.3) { J.out = true; gunmenOut(run, J.v, 2); } }
  // then the Tacoma: through the fence
  if (run.wave === 2 && !run.tacoma && (run.ambT > 26 || run.gunmen.filter(live).length <= 1)) { run.tacoma = true; tacomaIn(run); }
}
function tacomaIn(run) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy';
  const v = run.truck = timTruck(run, FENCE.x + 9, FENCE.z0 - 30, 0); v.mesh.visible = true; v.storyRide = false; v.crew.n = 1;
  const g = gy(REND.x, REND.z), hitZ = REND.z + 1;
  // the run in: down Chicago St, a hard right through the boards, sideways across the yard, stops by Flynn
  const A = [FENCE.x + 6.5, FENCE.z0 - 34], B = [FENCE.x + 6.2, hitZ - 9], C = [FENCE.x + 1, hitZ], D = [me.x + 3.2, me.z + 1.2];
  let smashed = false;
  for (const w of run.gunmen) if (live(w)) { w.mode = 'script'; w.script = { speed: 0, pose: { aim: true, weapon: 'gun' } }; }
  run.cut([
    { raw: true, dur: 1.4, fov: 34, cam: [me.x - 3, g + 1.5, me.z - 2], look: [FENCE.x, g + 1.2, hitZ], shake: 0.02, line: ['Flynn', '...What is that?'],
      each: (k) => put(v, lerp(A[0], B[0], k * 0.6), lerp(A[1], B[1], k * 0.6), 0, 26) },
    { raw: true, dur: 1.5, fov: 30, cam: [REND.x - 6, g + 0.6, hitZ + 2], look: [FENCE.x, g + 1, hitZ], shake: 0.06,
      each: (k) => { const kk = Math.min(1, k * 1.2); const x = kk < 0.5 ? lerp(B[0], C[0], kk * 2) : lerp(C[0], D[0], (kk - 0.5) * 2), z = kk < 0.5 ? lerp(B[1], C[1], kk * 2) : lerp(C[1], D[1], (kk - 0.5) * 2);
        const h = kk < 0.5 ? lerp(0, -Math.PI / 2, kk * 2) : lerp(-Math.PI / 2, -Math.PI * 0.95, (kk - 0.5) * 2);
        put(v, x, z, h, 18 * (1 - kk * 0.6)); if (!smashed && x < FENCE.x + 2.5) { smashed = true; smashFence(run, hitZ); } } },
    // the drift: low and wide as it slides past him, dirt and boards
    { raw: true, dur: 2.0, fov: 44, cam: [me.x - 4, g + 0.5, me.z - 4.5], look: [D[0], g + 0.9, D[1]], shake: 0.08, slow: true,
      each: (k, dt) => { put(v, D[0] + (1 - sm(k)) * 2.5, D[1] + (1 - sm(k)) * 2.5, -Math.PI * 0.95 - (1 - sm(k)) * 0.5, 6 * (1 - k)); if (Math.random() < 0.5) ctx.smoke(v.x, v.y + 0.3, v.z, 0.7); } },
    // over Flynn's shoulder at the cab, its dome light on (the old camera sat in the dark against the truck's side)
    { raw: true, dur: 2.0, fov: 36, cam: [me.x - 0.9, g + 1.65, me.z + 0.8], look: [D[0], g + 1.35, D[1]], shake: 0.03, at: () => ctx.fill?.(D[0], g + 1.45, D[1], 1.6, 0xfff0dc), line: ['Tim', 'GET IN THE TRUCK!'] },
  ], () => { ctx.fill?.(null); pickup(run); });
}
// ---------- 7. the chase ----------
async function pickup(run, restarted = false) {
  const { ctx } = run, me = ctx.me();
  run.st = 'busy';
  for (const w of run.gunmen || []) dropScripted(w);
  run.gunmen = [];
  const v = timTruck(run, REND.x + 3.2, REND.z + 1.2, -Math.PI * 0.95); v.mesh.visible = true; v.crew.n = 1;
  if (restarted) { buildFence(run); ctx.fade(false); }
  run.checkpoint('pickup');
  ctx.holdStars(0); ctx.clearWanted();
  ctx.ride(v, 1); v.noExit = true;
  ctx.giveGun('Rifle', 400);
  run.path = chasePath(v);
  run.s = 0; run.spd = 0; run.chase = 'vans'; run.chaseT = 0; run.chasers = [];
  run.st = 'chase';
  // three WaterTwerks trucks come after them out of the yard
  spawnChasers(run, 'van');
  cut.sub('Tim', "Rifle's on the floor. Take out those trucks!", 3);
  run.line('Take out the *WaterTwerks trucks*.');
}
// a road line: out of the yard, through the gap, north up Chicago St, then the roads home (and on, if it's not over)
function chasePath(v) {
  const pts = [[v.x, v.z], [FENCE.x - 2, REND.z + 1], [FENCE.x + 6, REND.z - 2], [36145.5, 7960], [36145.6, 7850], [36145.8, 7700], [36146.6, 7560]];
  extendTo(pts, HOME.x + 30, HOME.z - 60);
  return lanes(pts);
}
const LOOP = [[35470, 7100], [34700, 7600], [35200, 8400], [36150, 8000], [36300, 6900]];
function extendTo(pts, x, z) {
  const [ex, ez] = pts[pts.length - 1];
  let r = null; try { r = W.route(ex, ez, x, z); } catch { r = null; }
  if (r && r.length > 1) for (const p of r) pts.push([p[0] ?? p.x, p[1] ?? p.z]);
  else pts.push([x, z]);
}
// keep right: shift the line 1.8 m to the right of the way it goes (the yard part stays put)
function lanes(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], h = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const o = i < 3 ? 0 : 1.8; out.push([pts[i][0] - Math.cos(h) * o, pts[i][1] + Math.sin(h) * o]);
  }
  // drop points closer than 1 m (the route can double back on itself at an edge's end)
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1);
}
function pathLen(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }
function at(P, s) {
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (s <= L || i === P.length - 2) { const k = Math.max(0, Math.min(1, s / (L || 1))); return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, h: Math.atan2(bx - ax, bz - az) }; }
    s -= L;
  }
  return { x: P[0][0], z: P[0][1], h: 0 };
}
// the chase's cars: they keep their own distance along the same line, weaving a little
function spawnChasers(run, kind) {
  const n = 3, list = [];
  for (let i = 0; i < n; i++) {
    const back = 34 + i * 14, p = at(run.path, Math.max(0, run.s - back));
    let v;
    if (kind === 'van') v = wtVan(run, p.x, p.z, p.h);
    else { v = car(run, V.SHERIFF, p.x, p.z, p.h); v.mission = true; v.sirenOn = true; v.npcDriver = true; v.crew = { n: 1, role: 'police', seed: Math.random() }; }
    v.chaseS = run.s - back; v.chaseGap = 14 + i * 7; v.lat = (i - 1) * 1.6; v.fireT = 1 + i; v.downAt = 0;
    list.push(v);
  }
  run.chasers = list; run.kind = kind;
}
function stepChase(run, dt) {
  const { ctx } = run, me = ctx.me(), v = run.truck;
  if (!v) return;
  if (me.veh !== v) ctx.ride(v, 1);
  run.chaseT += dt;
  // Tim: flat out, easing for the corners
  const L = pathLen(run.path);
  if (L - run.s < 260 && run.chase !== 'done') { const [lx, lz] = run.path[run.path.length - 1], nx = LOOP[run.loopI = ((run.loopI ?? -1) + 1) % LOOP.length]; const ext = [[lx, lz]]; extendTo(ext, nx[0], nx[1]); run.path.push(...lanes(ext).slice(1)); }
  const ahead = at(run.path, run.s + 14), here = at(run.path, run.s), turn = Math.abs(angD(here.h, ahead.h));
  const want = (run.chase === 'heli' ? 15 : 19) * (turn > 0.6 ? 0.55 : turn > 0.3 ? 0.75 : 1);
  run.spd += Math.max(-9, Math.min(5, want - run.spd)) * dt;
  run.s += run.spd * dt;
  const p = at(run.path, run.s), p2 = at(run.path, run.s + 4), h = Math.atan2(p2.x - p.x, p2.z - p.z);
  run.h = run.h === undefined ? h : run.h + angD(run.h, h) * Math.min(1, dt * 5);
  put(v, p.x, p.z, run.h, run.spd);
  // the chasers
  let alive = 0;
  for (const c of run.chasers) {
    if (c.exploded || c.dead) { if (!c.downAt) c.downAt = run.chaseT; c.speed = 0; continue; }
    const down = c.T.heli ? c.hp < c.T.hp * 0.55 : c.hp < c.T.hp * 0.2;
    if (down) { c.dead = true; c.downAt = run.chaseT; if (c.T.heli) { c.fall = 0; } else { ctx.explodeCar(c, 1); cut.sub('Tim', pick(['GOT HIM!', "That's one!", 'Nice shot!', 'Yeah! Keep going!']), 1.8); } continue; }
    alive++;
    if (c.T.heli) { stepHeli(run, c, dt); continue; }
    const target = run.s - c.chaseGap, gap = target - c.chaseS;
    c.cs = (c.cs ?? run.spd) + Math.max(-8, Math.min(6, run.spd + gap * 0.6 - (c.cs ?? run.spd))) * dt;
    c.chaseS += c.cs * dt;
    const q = at(run.path, c.chaseS), q2 = at(run.path, c.chaseS + 4), ch = Math.atan2(q2.x - q.x, q2.z - q.z), lat = c.lat + Math.sin(run.chaseT * 0.8 + c.fireT) * 0.9;
    c.hh = c.hh === undefined ? ch : c.hh + angD(c.hh, ch) * Math.min(1, dt * 5);
    put(c, q.x + Math.cos(ch) * lat, q.z - Math.sin(ch) * lat, c.hh, c.cs);
    // they shoot at the truck: tracers, a dent now and then, a hit on Flynn now and then
    c.fireT -= dt;
    const d = Math.hypot(c.x - v.x, c.z - v.z);
    if (c.fireT <= 0 && d < 60) {
      c.fireT = 0.35 + Math.random() * 0.5;
      const from = { x: c.x + Math.sin(c.h) * 1.2, y: c.y + 1.5, z: c.z + Math.cos(c.h) * 1.2 }, to = { x: v.x + (Math.random() - 0.5) * 3, y: v.y + 1 + Math.random(), z: v.z + (Math.random() - 0.5) * 3 };
      ctx.shotFx(from, to, run.kind === 'van' ? 'smg' : 'pistol');
      if (Math.random() < 0.12) ctx.hurtMe(run.kind === 'van' ? 9 : 7, from);
    }
  }
  // the stages
  const allDown = alive === 0 && run.chasers.every((c) => run.chaseT - c.downAt > 1.5);
  if (run.chase === 'vans' && allDown) {
    run.chase = 'cops'; cut.sub('Tim', "That's all three. ...Oh, come ON. Sheriff!", 3);
    setTimeout(() => { if (run.done || run.chase !== 'cops') return; for (const c of run.chasers) if (c.exploded) c.keep = false; spawnChasers(run, 'cop'); run.line('Take out the *sheriff\'s cars*.'); ctx.sfx?.('Wanted'); }, 2500);
    run.chasers = [];
  } else if (run.chase === 'cops' && run.chasers.length && allDown) {
    run.chase = 'heli'; run.chasers = [];
    cut.sub('Flynn', "Okay, that's the cops. We're clear, we're clea— is that a helicopter?", 3);
    setTimeout(() => { if (run.done) return; spawnHeli(run); }, 2500);
  } else if (run.chase === 'heli' && run.chasers.length && allDown) {
    run.chase = 'done'; cut.sub('Tim', "YES! Hold on, we're going home the long way.", 3);
    setTimeout(() => { if (!run.done) toHome(run); }, 3200);
  }
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function spawnHeli(run) {
  const { ctx } = run, v = run.truck;
  const p = at(run.path, Math.max(0, run.s - 80));
  const c = car(run, V.HELI, p.x, p.z, p.h, 0x1d2733); c.mission = true; c.npcDriver = true; c.crew = { n: 1, role: 'police', seed: 0.7 }; c.sirenOn = true;
  c.y = gy(p.x, p.z) + 40; c.alt = 40; c.chaseS = run.s - 80; c.fireT = 2; c.downAt = 0; c.name = 'Sheriff helicopter';
  run.chasers = [c];
  ctx.giveGun('RPG', 6);
  cut.sub('Tim', 'Sheriff chopper! RPG behind your seat. TAKE IT DOWN!', 3.5);
  run.line('Shoot down the *helicopter* with the *RPG*.');
}
function stepHeli(run, c, dt) {
  const { ctx } = run, v = run.truck;
  // it hangs back and off to the side, low enough to hit, and puts rounds into the bed
  const p = at(run.path, Math.max(0, run.s - 34)), side = Math.sin(run.chaseT * 0.25) * 18;
  const tx = p.x + Math.cos(p.h) * side, tz = p.z - Math.sin(p.h) * side, ty = gy(tx, tz) + 24 + Math.sin(run.chaseT * 0.6) * 3;
  c.x += (tx - c.x) * Math.min(1, dt * 1.2); c.z += (tz - c.z) * Math.min(1, dt * 1.2); c.y += (ty - c.y) * Math.min(1, dt * 1.0);
  c.h += angD(c.h, Math.atan2(v.x - c.x, v.z - c.z)) * Math.min(1, dt * 2); c.alt = c.y - gy(c.x, c.z); c.vx = c.vz = 0;
  if (c.mesh) { c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.y = c.h; }
  c.fireT -= dt;
  if (c.fireT <= 0) { c.fireT = 0.18; const from = { x: c.x, y: c.y - 0.6, z: c.z }, to = { x: v.x + (Math.random() - 0.5) * 4, y: v.y + 0.5, z: v.z + (Math.random() - 0.5) * 4 }; ctx.shotFx(from, to, 'rifle'); if (Math.random() < 0.05) ctx.hurtMe(8, from); }
}
function stepHeliFall(run, dt) {
  const { ctx } = run;
  for (const c of run.chasers) {
    if (!c.T?.heli || !c.dead || c.exploded) continue;
    c.fall += dt; c.h += dt * 4; c.y -= (4 + c.fall * 9) * dt; c.x += Math.sin(c.h) * 3 * dt; c.z += Math.cos(c.h) * 3 * dt;
    if (c.mesh) { c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.set(0.3, c.h, 0.2); }
    if (Math.random() < 0.6) ctx.smoke(c.x, c.y + 1, c.z, 1.2);
    if (c.fall < 0.1) cut.sub('Tim', 'GOT IT! IT\'S GOING DOWN!', 2.5);
    if (c.y <= gy(c.x, c.z) + 0.5) { c.y = gy(c.x, c.z); ctx.explodeCar(c, 2.5); }
  }
}

// ---------- 8. home ----------
async function toHome(run) {
  const { ctx } = run;
  run.st = 'busy';
  ctx.fade(true);
  await wait(800); if (run.done) return;
  for (const c of run.chasers) { c.keep = false; }
  run.chasers = [];
  return home(run);
}
async function home(run) {
  const { ctx } = run;
  run.checkpoint('home');
  ctx.fade(true);
  const v = timTruck(run, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h); v.noExit = false; v.storyRide = false; v.mesh.visible = true;
  if (ctx.me().veh) ctx.eject();
  await ctx.teleport(DRIVEWAY.x + 3, DRIVEWAY.z + 3, DRIVEWAY.h); if (run.done) return;
  put(v, DRIVEWAY.x, DRIVEWAY.z, DRIVEWAY.h);
  v.crew.n = 0;
  ctx.holster();
  await wait(700); if (run.done) return;
  // the two of them by the shot-up truck in the driveway
  // behind the tailgate again, like when they loaded up (the Escape may be parked alongside)
  const back = fwd(v.h, -1), side = fwd(v.h + Math.PI / 2, 1);
  const tail = { x: v.x + back[0] * 3.4, z: v.z + back[1] * 3.4 };
  const tp = { x: tail.x + back[0] * 0.9 + side[0] * 1.15, z: tail.z + back[1] * 0.9 + side[1] * 1.15 }, fp = { x: tail.x + back[0] * 0.9 - side[0] * 1.15, z: tail.z + back[1] * 0.9 - side[1] * 1.15 };
  const T = spawnTim(run, tp.x, tp.z, Math.atan2(fp.x - tp.x, fp.z - tp.z));
  ctx.place(fp.x, gy(fp.x, fp.z), fp.z, Math.atan2(tp.x - fp.x, tp.z - fp.z));
  const g = gy(T.x, T.z), P = { px: back[0], pz: back[1] };
  const me = ctx.me();
  ctx.hurtCar(v, 40);
  ctx.fade(false);
  const say = (who, text, dur, more = {}) => () => ({ dur, ...(who === 'Tim' ? ots(me, T, P, 0.55, 0.95) : ots(T, me, P, 0.55, 0.95)), line: [who, text], ...more });
  run.cut([
    // a two-shot from the lawn side, the shot-up truck behind them
    () => { const mx = (T.x + me.x) / 2, mz = (T.z + me.z) / 2, y = gy(mx, mz);
      return { dur: 3.6, fade: 'in', fov: 38, cam: [mx + back[0] * 8, y + 2.6, mz + back[1] * 8], look: [mx, y + 1.2, mz], to: { cam: [mx + back[0] * 4.8, y + 1.8, mz + back[1] * 4.8] }, slow: true,
        line: ['Tim', 'Sneaky. In and out. That was the whole plan, Flynn.'], at: () => { T.script.pose = { point: true }; } }; },
    say('Flynn', "They had a JAMMER! What was I supposed to do, yell 'Tim' really loud?", 3.8, { at: () => { T.script.pose = 'stand'; } }),
    say('Tim', "Glenn saw your face. Meese is gone. Now they KNOW it was us.", 3.8, { shake: 0.02 }),
    say('Tim', "And that was the only safehouse I knew about. The rest of them? No idea. We just told them we're coming.", 5.0, { at: () => { T.script.pose = { chat: true }; } }),
    say('Flynn', "...Wait. Before. At the window. Glenn said they just fired somebody. Colten Mooney.", 4.2, { at: () => { T.script.pose = 'stand'; } }),
    say('Flynn', "They're scared he'll talk. Said he's got loose lips and nothing to lose.", 3.8),
    () => ({ dur: 3.6, fov: 30, ...ots(me, T, P, 0.35, 0.7), line: ['Tim', '...A fired WaterTwerks guy with a grudge and a big mouth.'], slow: true }),
    say('Tim', "Let me work on something. Lay low. I'll let you know when I've got more.", 4.0),
    { dur: 4.0, fov: 42, cam: [v.x + 8, g + 2.2, v.z - 7], look: [v.x, g + 1.2, v.z], to: { cam: [v.x + 14, g + 6, v.z - 12] }, slow: true, fade: 'out' },
  ], () => { run.passed = true; ctx.addCash(2500, 'Spin Cycle'); ctx.fade(false); run.pass('Spin Cycle'); });
}

// ------------------------------------------------------------------------------------------------------------------
function step(run, dt) {
  const { ctx } = run, me = ctx.me();
  stepFlying(run, dt);
  if (run.fires && Math.random() < dt * 3) ctx.smoke(H.x + (Math.random() - 0.5) * 8, gy(H.x, H.z) + 2 + Math.random() * 3, H.z + (Math.random() - 0.5) * 12, 1.6);
  // the bomb's clock (it runs through the cut-scenes too)
  if (run.armed && run.bombT > 0 && !run.ruined) {
    run.bombT -= dt;
    timer(run, run.bombT);
    if (run.bomb) run.bomb.userData.led.visible = (run.bombT % 1) > 0.5;
    if (run.st === 'shoot' && run.bombT < 9) blast(run);
    else if (run.st === 'out' && run.bombT <= 0) { run.fail('You were still inside when it went off'); return; }
  } else if (run.ruined) timer(run, null);
  switch (run.st) {
    case 'sneak': case 'sneak2': {
      stepFrontGuard(run, dt);
      if (!me.crouch && run.crouchTip < 8) run.crouchTip += dt;
      if (!run.listened && Math.hypot(me.x - WINDOW.x, me.z - WINDOW.z) < 1.8 && !me.veh) listen(run);
      if (run.st === 'sneak2' || run.listened) {
        const d = Math.hypot(me.x - BACKDOOR.x, me.z - BACKDOOR.z);
        run.pick = d < 1.6 && !me.veh && ctx.key?.('KeyE') ? (run.pick || 0) + dt : 0;
        if (run.pick >= 3) { run.pick = 0; ctx.sfx?.('Unlock'); goInside(run); }
      }
      return;
    }
    case 'inside': {
      stepInside(run, dt);
      const ml = SH.local(me.x, me.z);
      run.plantHold = Math.hypot(ml.x - SH.PLANT.x, ml.z - SH.PLANT.z) < 1.3 && ctx.key?.('KeyE') ? (run.plantHold || 0) + dt : 0;
      if (run.plantHold >= 2.5) { run.plantHold = 0; plant(run); }
      return;
    }
    case 'arm': {
      stepInside(run, dt, false);
      const p = SH.world(SH.PLANT.x, SH.PLANT.z); me.x = p.x; me.z = p.z; me.h = Math.PI / 2; me.moveSpeed = 0;
      if (ctx.key?.('KeyE') && run.eUp) arm(run);
      if (!ctx.key?.('KeyE')) run.eUp = true;
      return;
    }
    case 'out': {
      stepInside(run, dt, false);
      // anyone who sees him now goes for him
      const ml = SH.local(me.x, me.z);
      for (const w of [run.g1, run.g2]) if (live(w) && w.mode === 'script') { const a = SH.local(w.x, w.z); if (Math.hypot(a.x - ml.x, a.z - ml.z) < 9 && SH.sees(a.x, a.z, ml.x, ml.z, false)) { w.temper = 'gunman'; w.hp = 60; provoke(w); cut.sub('Guard', 'HEY! Stop him!', 2); } }
      for (const w of [run.g1, run.g2]) if (live(w) && w.mode === 'hostile') { w.y = SH.room()?.y ?? w.y; w.modeT = Math.max(w.modeT, 6); }
      if (Math.hypot(ml.x - SH.BACK.x, ml.z - SH.BACK.z) < 0.9) exitHouse(run, false);
      else if (Math.hypot(ml.x - SH.FRONT.x, ml.z - SH.FRONT.z) < 0.9) exitHouse(run, true);
      return;
    }
    case 'shoot': {
      run.shootT += dt;
      for (const w of [run.glenn, run.meese, run.g0]) if (live(w) && w.mode === 'hostile') w.modeT = Math.max(w.modeT, 8);
      if (Math.hypot(me.x - H.x, me.z - H.z) > 95) { run.fail("You left Tim's pickup zone"); return; }
      return;
    }
    case 'run': {
      if (Math.hypot(me.x - REND.x, me.z - REND.z) < 55) ambush(run);
      return;
    }
    case 'ambush': stepAmbush(run, dt); return;
    case 'chase': stepChase(run, dt); stepHeliFall(run, dt); return;
  }
}
function hint(run, me) {
  if (run.st === 'sneak' && !me.crouch && run.crouchTip < 8) return 'Press <kbd>C</kbd> to crouch';
  if ((run.st === 'sneak2' || (run.st === 'sneak' && run.listened)) && !me.veh && Math.hypot(me.x - BACKDOOR.x, me.z - BACKDOOR.z) < 1.6) return run.pick > 0 ? `Picking the lock... ${Math.min(100, Math.round((run.pick / 3) * 100))}%` : 'Hold <kbd>E</kbd> to pick the lock';
  if (run.st === 'inside') { const ml = SH.local(me.x, me.z); if (Math.hypot(ml.x - SH.PLANT.x, ml.z - SH.PLANT.z) < 1.3) return run.plantHold > 0 ? `Planting the bomb... ${Math.min(100, Math.round((run.plantHold / 2.5) * 100))}%` : 'Hold <kbd>E</kbd> to plant the bomb on the water heater'; }
  if (run.st === 'arm') return 'Press <kbd>E</kbd> to arm the bomb';
  return '';
}
function blips(run) {
  const me = run.ctx.me();
  switch (run.st) {
    case 'sneak': return [{ x: run.listened ? BACKDOOR.x : WINDOW.x, z: run.listened ? BACKDOOR.z : WINDOW.z, type: null, color: '#ffd23f', size: 5, label: '', name: run.listened ? 'Back door' : 'Side of the house' }, ...(live(run.g0) ? [{ x: run.g0.x, z: run.g0.z, type: null, color: '#e5484d', size: 4, label: '', name: 'Guard', gps: false }] : [])];
    case 'sneak2': return [{ x: BACKDOOR.x, z: BACKDOOR.z, type: null, color: '#ffd23f', size: 5, label: '', name: 'Back door' }];
    case 'inside': case 'arm': { const p = SH.world(SH.HEATER.x, SH.HEATER.z); return [{ x: p.x, z: p.z, type: null, color: '#ffd23f', size: 4, label: '', name: 'Water heater', gps: false }]; }
    case 'run': case 'ambush': return [{ x: REND.x, z: REND.z, type: null, color: '#ffd23f', size: 6, label: '', name: 'Rendezvous' }];
    case 'chase': return (run.chasers || []).filter((c) => !c.dead && !c.exploded).map((c) => ({ x: c.x, z: c.z, type: null, color: '#e5484d', size: 4, label: '', name: c.name || 'Target', gps: false }));
  }
  return [];
}
