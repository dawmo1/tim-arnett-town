// Mission 4, Wash, Rinse, Repeat (Dain's outline, 2026-12-14):
//  1. Flynn comes home and Tim talks to him: Flynn used to work at WaterTwerks (a car wash, Crisp was his shift lead).
//  2. Tim: WaterTwerks is a front for the Mormon Mexican Cartel, his direct rival pushing coke to Utah and Texas.
//  3. Flynn asks how he knows. The flashback: Tim's drop in Davenport, three WaterTwerks trucks roll out of the storage
//     units by him (StorageMart off Grand Ave) and shoot the Tacoma up; he gets away.
//  4. He dug into them: the owner, Adam Snooder, goes by The Morman. Flynn is angry they get away with it.
//  5. Tim has been planning: in the garage he rips the posters off a planning board for the WaterTwerks safehouse at
//     313 East Pearl St. When Flynn's ready, they blow it up and send the MMC a message. Flynn is pumped.
// It's all cut-scenes (Dain: "I want all cutscenes to be super cinematic"). Dialogue is a placeholder for Dain to rewrite.
import * as W from '../../world.js';
import { V } from '../../vehicles.js';
import { car, person } from '../../events/kit.js';
import { dropScripted } from '../../npc.js';
import { HOME, TIM_LOOK } from '../cast.js';
import * as cut from '../cutscene.js';
import { wtLivery, planBoard } from '../props.js';
import { LIVING, BASE, stage, ots, floorY } from './m2.js';

const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const WT_LOOK = [2, 7, 0, 0, 7, 2, 2, 5, 0, 0, 4, 2, 13, 1, 0, 2, 2, 0, 0, 0]; // a WaterTwerks polo, jeans, a cap (Crisp's crew)
// out on the porch: where the mission starts (the front door faces east onto Robin Ct)
const PORCH = { x: HOME.door.x + 2.6, z: HOME.door.z };
// the garage (931 Robin Ct model, robin-ct.py): the board hangs on the house's wall in the south bay, 1.45 m up, facing
// north into the garage; Tim stands in front of it, Flynn comes in from the mudroom side
const BOARD = { x: 36316.52, z: 6340.48, h: Math.PI }; // (its front faces world -z)
const GFLOOR = () => BASE() + 0.05;
// the flashback: StorageMart, north Davenport: the lane between two rows of units (z -5519) out to Grand Ave (x 1031)
const LOT = { x: 988, z: -5519 }, GRAND = { x: 1031, z: -5519 };
// Every car in the flashback drives a path round the units (Dain 2026-12-15: a van went through a storage building). The
// buildings (OSM / Microsoft footprints): the row north of the lane x 953-1014, z -5548..-5528; the next row z -5595..-5570
// (an aisle between them at z -5559); StorageMart's office block west of x 931 and south of z -5512 (east to x 1017);
// Grand Ave runs north-south at x 1031.
const VANS = [
  [[938, -5519], [956, -5519], [977, -5519]], // up the lane behind him
  [[1029.5, -5572], [1029.5, -5546], [1025, -5529], [1016, -5523], [1007, -5522.4]], // down Grand, across the end of the lane
  [[994, -5559], [968, -5559.5], [949, -5558], [945.5, -5548], [945.5, -5533], [951, -5525], [961, -5522.8], [968.5, -5523.2]], // round the west end
];
const IN = [[953, -5519], [968, -5519], [988, -5519]]; // the Tacoma up the lane
// the Tacoma's way out: squeezing past the van at the end of the lane, a slide out onto Grand, south flat out
const OUT = [[988, -5519], [997, -5518.6], [1006, -5518.4], [1014, -5518], [1022, -5516.5], [1027.2, -5511], [1029, -5502], [1029, -5470], [1029, -5390]];

// a path a car can drive: smoothed through its points (Catmull-Rom), measured, a point and heading any distance along it
function road(pts) {
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < 10; j++) {
      const t = j / 10, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      P.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  P.push(pts[pts.length - 1]);
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (s) => {
    s = Math.max(0, Math.min(S[S.length - 1] - 1e-3, s));
    let i = 1; while (i < S.length - 1 && S[i] < s) i++;
    const k = (s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]), [ax, az] = P[i - 1], [bx, bz] = P[i];
    return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, h: Math.atan2(bx - ax, bz - az) };
  };
  return { at, L: S[S.length - 1] };
}
// A car on a road, driven like a driver would: the speed eases toward what's asked (quick off the line, harder on the
// brakes) and runs out right at the end; the heading follows the road plus a slide in a fast turn (the back steps out and
// the front wheels counter-steer), skid marks and tyre smoke while it slides or spins up off the line.
function driver(v, pts, o = {}) {
  const R = road(pts), D = { v, R, s: 0, sp: 0, h: null, slip: 0, want: 0, acc: o.acc ?? 6, brake: o.brake ?? 9, drift: o.drift ?? 0, spin: 0, ctx: o.ctx };
  D.step = (dt) => {
    if (!dt) return;
    const left = R.L - D.s, stopSp = Math.sqrt(Math.max(0, 2 * D.brake * 0.8 * (left - 0.3)));
    const want = Math.min(D.want, stopSp), d = want - D.sp;
    D.sp = Math.max(0, D.sp + Math.max(-D.brake * dt, Math.min(D.acc * dt, d)));
    D.s = Math.min(R.L, D.s + D.sp * dt);
    const p = R.at(D.s), ph = D.h ?? p.h, rate = (((p.h - ph + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / dt;
    D.h = p.h;
    const slipTo = D.drift ? Math.max(-0.55, Math.min(0.55, rate * D.sp * D.drift)) : 0;
    D.slip += (slipTo - D.slip) * Math.min(1, dt * (Math.abs(slipTo) > Math.abs(D.slip) ? 5 : 2.2));
    const h = p.h + D.slip;
    v.x = p.x; v.z = p.z; v.h = h; v.y = W.groundHeight(p.x, p.z);
    v.speed = D.sp + D.spin; v.vx = Math.sin(p.h) * D.sp; v.vz = Math.cos(p.h) * D.sp; v.w = 0;
    v.steerIn = Math.abs(D.slip) > 0.12 ? Math.max(-1, Math.min(1, -D.slip * 2.2)) : null;
    const brk = d < -2.5 && D.sp > 4, sliding = Math.abs(D.slip) > 0.1 || D.spin > 3 || brk;
    if (sliding) {
      const [bx, bz] = fwd(h, -v.T.len * 0.32), [sx, sz] = fwd(h + Math.PI / 2, v.T.wid * 0.4);
      for (const sg of [-1, 1]) {
        const x = v.x + bx + sx * sg, z = v.z + bz + sz * sg;
        D.ctx?.skid?.(x, z, h);
        if ((D.spin > 3 || Math.abs(D.slip) > 0.18) && Math.random() < dt * 2.2) D.ctx?.tyreSmoke?.(x, v.y + 0.2, z, 0.16 + Math.random() * 0.12);
      }
      D.sq = (D.sq || 0) - dt; if (D.sq <= 0) { D.sq = 0.45; D.ctx?.sfx?.('Squeal', 0); }
    }
    return D;
  };
  D.to = (sp) => { D.want = sp; return D; };
  D.done = () => D.s >= R.L - 0.05;
  D.end = () => { const p = R.at(R.L); D.s = R.L; D.sp = 0; v.x = p.x; v.z = p.z; v.h = p.h; v.y = W.groundHeight(p.x, p.z); v.speed = 0; v.vx = v.vz = 0; v.steerIn = null; };
  D.at = (s) => { D.s = s; const p = R.at(s); D.h = p.h; v.x = p.x; v.z = p.z; v.h = p.h; v.y = W.groundHeight(p.x, p.z); v.vx = v.vz = 0; };
  D.at(0);
  return D;
}

export default {
  id: 'm4',
  title: 'Wash, Rinse, Repeat',
  wait: 20, // (Tim said "get home" at the end of Mission 3: a moment of freeplay, then his text)
  text: ['Tim', 'home. now. we need to talk about watertwerks'],
  replies: [['omw', 'good. come in the front'], ['is this about crisp', 'its about a lot more than crisp. come home']],
  start: PORCH,
  begin(run, cp) {
    run.st = 'busy';
    if (cp) return resume(run, cp);
    const { ctx } = run, g = W.groundHeight(PORCH.x, PORCH.z);
    ctx.holster();
    run.cut([
      // dusk on Robin Ct: a slow crane down the front of the house, the title
      { dur: 5.2, title: 'Wash, Rinse, Repeat', fade: 'in', fov: 40, cam: [PORCH.x + 26, g + 14, PORCH.z - 20], look: [HOME.door.x, g + 3, HOME.door.z], to: { fov: 34, cam: [PORCH.x + 14, g + 4, PORCH.z - 9], look: [HOME.door.x, g + 2, HOME.door.z] }, slow: true,
        at: () => ctx.place(PORCH.x + 4, g, PORCH.z - 1, -Math.PI / 2) },
      // Flynn up the steps to the door, from low on the walk
      () => ({ dur: 3.2, fov: 46, cam: [PORCH.x + 6.5, g + 0.5, PORCH.z + 2.2], look: [PORCH.x, g + 1.4, PORCH.z], to: { look: [HOME.door.x, g + 1.7, HOME.door.z] }, fade: 'out',
        each: (k) => { const me = ctx.me(); me.x = lerp(PORCH.x + 4, HOME.door.x + 0.9, k); me.z = lerp(PORCH.z - 1, HOME.door.z, k); me.h = -Math.PI / 2; me.moveSpeed = 1.5; } }),
    ], () => talk(run));
  },
  step() {},
  blips() { return []; },
  end(run) { run.ctx.grade?.(''); run.ctx.hideMe?.(false); },
};

async function resume(run, cp) {
  const { ctx } = run;
  if (cp === 'flash') return flashback(run); // (testing: straight to the flashback)
  await ctx.teleport(PORCH.x, PORCH.z, -Math.PI / 2); if (run.done) return;
  await new Promise((r) => setTimeout(r, 900)); // (the house model's floors)
  if (run.done) return;
  if (cp === 'garage') garage(run); else talk(run);
}

// keeps the two of them on their marks for a whole scene (after a teleport something can nudge Flynn toward the door)
function pinned(shots, ...who) {
  const at = who.map((p) => ({ p, x: p.x, z: p.z, h: p.h }));
  const fix = () => { for (const a of at) { a.p.x = a.x; a.p.z = a.z; if (a.p.vx !== undefined) a.p.vx = a.p.vz = 0; } };
  return shots.map((s) => () => { fix(); const o = typeof s === 'function' ? s() : s, e = o.each; return { ...o, each: (k, dt) => { fix(); e?.(k, dt); } }; });
}
function spawnTim(run, x, z, y) {
  if (run.tim) dropScripted(run.tim);
  const T = run.tim = person(run, 'dad', x, z, 0, TIM_LOOK.slice());
  T.floorY = y; T.y = y;
  return T;
}

// the living room: what WaterTwerks really is
function talk(run) {
  const { ctx } = run;
  run.checkpoint('talk');
  const y0 = floorY(LIVING.x, LIVING.z, 0.45);
  const T = spawnTim(run, LIVING.x, LIVING.z, y0);
  T.h = Math.atan2(HOME.door.x - T.x, HOME.door.z - T.z);
  ctx.place(HOME.door.x - 0.8, y0, HOME.door.z, -Math.PI / 2);
  const me = ctx.me(), P = stage(run, T, 2.4, HOME.door, (x, z) => floorY(x, z, 0.45));
  const say = (who, line, dur, more = {}) => () => ({ dur, ...(who === 'Tim' ? ots(me, T, P, 0.55, 0.85) : ots(T, me, P, 0.55, 0.95)), line: [who, line], ...more });
  const face = (p, d, up = 1.58, fov = 32) => () => { const [fx, fz] = fwd(p.h, d), [sx, sz] = fwd(p.h + Math.PI / 2, P.px * 0.3), y = (p.y ?? y0) + up; return { cam: [p.x + fx + sx, y, p.z + fz + sz], look: [p.x, y - 0.04, p.z], fov }; };
  run.cut(pinned([
    { ...ots(me, T, P, 0.9, 1.6), dur: 3.4, fade: 'in', fov: 44, to: { ...ots(me, T, P, 0.6, 1.0), fov: 40 }, line: ['Tim', "Sit down. ...Actually, stand. You're gonna want to be standing for this."], at: () => { T.script.pose = { lean: true }; } },
    say('Flynn', "Is this about Crisp? Because he started it. Kind of.", 3.0),
    say('Tim', "It's about WaterTwerks. You washed cars there for two summers. What'd you think it was?", 4.2, { at: () => { T.script.pose = 'stand'; } }),
    say('Flynn', 'A car wash? Crisp was my shift lead. Nine bucks an hour and those stupid blue polos.', 4.4),
    say('Tim', 'Fourteen locations. Armored trucks. Every bay empty by noon. That is not a car wash, Flynn.', 4.6, { at: () => { T.script.pose = { chat: true }; } }),
    say('Flynn', '...They do wash cars, though.', 2.6),
    () => ({ ...face(T, 1.45, 1.6, 30)(), dur: 3.6, shake: 0, to: { ...face(T, 1.15, 1.6, 26)() }, slow: true, line: ['Tim', 'WaterTwerks is a front. For the Mormon Mexican Cartel.'], at: () => { T.script.pose = 'stand'; } }),
    () => ({ ...face(me, 1.3, 1.55, 34)(), dur: 2.2, shake: 0.02, line: ['Flynn', 'The WHAT?'] }),
    say('Tim', 'The MMC. My competition. They push coke into Utah and Texas, same lanes as me, and they want mine.', 5.0, { at: () => { T.script.pose = { point: true }; } }),
    say('Flynn', 'Hold on. How do you even KNOW that?', 2.8, { at: () => { T.script.pose = 'stand'; } }),
    () => ({ ...face(T, 1.4, 1.6, 30)(), dur: 4.0, roll: 0, to: { ...face(T, 1.2, 1.62, 27)(), roll: 0.03 }, fade: 'out', line: ['Tim', 'Three months ago. I was running a drop to Davenport.'] }),
  ], me, T), () => flashback(run));
}

// the flashback: StorageMart off Grand Ave, the Tacoma, three trucks out of the units
async function flashback(run) {
  const { ctx } = run;
  ctx.fade(true);
  if (run.tim) { dropScripted(run.tim); run.tim = null; }
  ctx.hideMe(true);
  await ctx.teleport(LOT.x - 30, LOT.z - 30, Math.PI / 2); if (run.done) return;
  ctx.hideMe(true); ctx.fade(true);
  const gy = (x, z) => W.groundHeight(x, z);
  const truck = run.truck = car(run, V.PICKUP, IN[0][0], IN[0][1], Math.PI / 2, 0x141414); truck.mission = true;
  truck.npcDriver = true; truck.crew = { n: 1, role: null, seed: 0.31, looks: [TIM_LOOK.slice()] };
  const vans = run.vans = VANS.map((pts, i) => {
    const v = car(run, V.WORKVAN, pts[0][0], pts[0][1], 0, 0xf4f4f4); v.mission = true; v.name = 'WaterTwerks';
    v.npcDriver = true; v.crew = { n: 2, role: null, seed: 0.5 + i * 0.1, looks: [WT_LOOK.slice(), WT_LOOK.slice()] };
    wtLivery(v); return v;
  });
  const vd = vans.map((v, i) => driver(v, VANS[i], { ctx, acc: 7, brake: 9 }));
  let td = driver(truck, IN, { ctx, acc: 3, brake: 4.2 }).to(11); td.sp = 11;
  const vanGo = (i, sp) => { if (!vd[i].want) vd[i].to(sp); };
  const vansStep = (dt) => { for (const d of vd) d.step(dt); };
  await new Promise((r) => setTimeout(r, 700)); if (run.done) return;
  // the past in a soft, warm, lower-key look (Dain 2026-12-15: "lights are pretty bright, tone it down a smidge")
  ctx.grade('sepia(0.45) saturate(0.72) contrast(1.06) brightness(0.8)');
  ctx.fade(false);
  const g = gy(LOT.x, LOT.z);
  // gunfire from a van's driver window at the truck (rounds that land put glass out of the cab)
  const fire = (i, spread = 1.2) => {
    const v = vans[i], [sx, sz] = fwd(v.h + Math.PI / 2, (i === 1 ? -1 : 1) * (v.T.wid / 2 + 0.2)), [fx, fz] = fwd(v.h, 0.6);
    const from = { x: v.x + sx + fx, y: v.y + 1.45, z: v.z + sz + fz }, to = { x: truck.x + (Math.random() - 0.5) * spread * 2, y: truck.y + 0.8 + Math.random() * 0.9, z: truck.z + (Math.random() - 0.5) * spread * 2 };
    ctx.shotFx(from, to, Math.random() < 0.5 ? 'rifle' : 'smg');
    if (to.y > truck.y + 1.15 && Math.random() < 0.35) { ctx.glassFx?.(to.x, to.y, to.z, 6); if (Math.random() < 0.4) ctx.sfx?.('Glass', 6, 0.4); }
  };
  let fireT = 0, dentT = 0;
  const volley = (dt, rate, ...who) => { fireT -= dt; if (fireT <= 0) { fireT = 1 / rate; fire(who[Math.floor(Math.random() * who.length)]); } dentT -= dt; if (dentT <= 0) { dentT = 0.7; ctx.hurtCar(truck, 4); } };
  // the camera riding with the Tacoma: `side` metres off its right, `ahead` in front, `up`; it looks `lead` metres ahead
  const ride = (side, ahead, up, lead = 0, lag = 0) => function (k, dt) {
    const h = truck.h, [rx, rz] = fwd(h - Math.PI / 2, side), [ax, az] = fwd(h, ahead), [lx, lz] = fwd(h, lead);
    const want = [truck.x + rx + ax, truck.y + up, truck.z + rz + az];
    this.cam = !this.cam || !lag ? want : this.cam.map((c, i) => c + (want[i] - c) * Math.min(1, dt * lag));
    this.look = [truck.x + lx, truck.y + 0.9, truck.z + lz];
  };
  let scraped = false;
  const escape = (dt) => {
    td.step(dt);
    // past the van at the end of the lane: the bed clips its back corner (sparks, the crunch, a shove)
    if (!scraped && truck.x > 1005.5) { scraped = true; ctx.crunch?.(truck); ctx.shakeCam?.(0.5); td.sp *= 0.8; }
    if (scraped && truck.x < 1012) { const [sx, sz] = fwd(truck.h - Math.PI / 2, -truck.T.wid / 2); ctx.sparksFx?.(truck.x + sx, truck.y + 0.7, truck.z + sz, 5); }
    td.spin = Math.max(0, td.spin - dt * 14);
  };
  run.cut([
    // the lot from above: the black truck rolls up the lane between the units and stops
    { raw: true, dur: 4.6, title: 'Three months ago', fov: 44, cam: [928, g + 22, -5506], look: [960, g, -5519], to: { cam: [948, g + 11, -5511], look: [LOT.x, g + 0.5, LOT.z] }, slow: true, line: ['Tim', 'Normal run. A storage unit off Grand Avenue. In and out.'],
      each: (k, dt) => { td.step(dt); } },
    // low off the truck's front corner: it settles; up the lane behind it, the first van noses out
    { raw: true, dur: 3.8, fov: 34, cam: [LOT.x + 5.5, g + 0.6, LOT.z + 3.9], look: [LOT.x - 16, g + 1.2, LOT.z + 0.4], to: { cam: [LOT.x + 5, g + 0.7, LOT.z + 3.5] }, line: ['Tim', "I'm sitting there waiting on my guy. And then I hear engines."],
      at: () => td.end(), each: (k, dt) => { if (k > 0.15) vanGo(0, 6); vanGo(1, 14); vanGo(2, 13); vansStep(dt); } },
    // from the corner of the units by Grand: one comes down Grand and swings across the end of the lane, one round the back
    { raw: true, dur: 4.4, fov: 36, cam: [1012, g + 1.4, -5514], look: [1028, g + 1.2, -5542], to: { cam: [1013, g + 1.35, -5513.5], look: [1000, g + 1.2, -5522] }, line: ['Tim', 'Three WaterTwerks trucks. Out of the units, like they were waiting for me.'],
      each: (k, dt) => { vanGo(0, 6); vanGo(1, 14); vanGo(2, 13); vansStep(dt); } },
    // the windows come down: the van across the lane, long lens
    { raw: true, dur: 2.8, fov: 24, cam: [LOT.x + 3.5, g + 1.5, LOT.z + 1.2], look: [VANS[1][VANS[1].length - 1][0], g + 1.55, VANS[1][VANS[1].length - 1][1]], to: { fov: 19 }, shake: 0, slow: true, line: ['Tim', "Windows come down. And I'm thinking... oh no."],
      at: () => vd.forEach((d) => d.end()) },
    // they open up: by the cab, shaking, rounds coming in from both ends
    { raw: true, dur: 3.4, fov: 52, cam: [LOT.x + 1.2, g + 1.5, LOT.z + 2.6], look: [LOT.x - 7, g + 1.2, LOT.z - 1.5], shake: 0.06, roll: 0.04, to: { roll: -0.03, look: [LOT.x + 12, g + 1.2, LOT.z - 2] }, line: ['Tim', 'They lit up the Tacoma. Every window.'],
      each: (k, dt) => volley(dt, 14, 0, 1, 2) },
    // he floors it: down at the back wheel, the tyres light up and smoke pours off them
    { raw: true, dur: 1.7, fov: 30, cam: [LOT.x - 7.5, g + 0.42, LOT.z + 4.2], look: [LOT.x - 1.6, g + 0.5, LOT.z + 0.9], shake: 0.03, line: ['Tim', 'I floored it.'],
      at: () => { td = driver(truck, OUT, { ctx, acc: 7, brake: 7, drift: 0.05 }).to(4); td.spin = 16; ctx.sfx?.('Backfire', 0, truck.x, truck.z); },
      each: (k, dt) => { if (k < 0.55) { td.spin = 16; td.to(k < 0.3 ? 0.6 : 5); } else td.to(14); escape(dt); volley(dt, 10, 0, 1, 2); } },
    // riding along its right side as it squeezes past the van and clips it
    { raw: true, dur: 2.4, fov: 50, shake: 0.04, cam: [0, 0, 0], look: [0, 0, 0],
      at() { this.rideF = ride(6.2, -0.6, 1.1, 1.2, 4); this.cam = null; this.rideF(0, 0); }, each(k, dt) { td.to(15); escape(dt); volley(dt, 8, 0, 1, 2); this.rideF(k, dt); } },
    // down Grand on a long lens: it slides out of the lane onto the avenue, rounds still chasing it
    { raw: true, dur: 2.8, fov: 26, cam: [1026.5, g + 1.3, -5440], look: [1024, g + 1.0, -5514], to: { fov: 22, look: [1029, g + 1.0, -5490] }, shake: 0.015, line: ['Tim', 'Rounds coming through the back glass the whole way out.'],
      each: (k, dt) => { td.to(k < 0.35 ? 12 : 24); escape(dt); if (k < 0.7) volley(dt, 7, 0, 1); } },
    // the chase cam: low behind the bed, pulling away south on Grand
    { raw: true, dur: 2.6, fov: 58, shake: 0.03, fade: 'out', cam: [0, 0, 0], look: [0, 0, 0], line: ['Tim', "Didn't stop till Bettendorf."],
      at() { this.rideF = ride(0.8, -8.5, 2.2, 14, 3.2); this.cam = null; this.rideF(0, 0); }, each(k, dt) { td.to(28); escape(dt); this.rideF(k, dt); } },
  ], () => afterFlashback(run));
}

async function afterFlashback(run) {
  const { ctx } = run;
  ctx.fade(true); ctx.grade('');
  for (const v of [run.truck, ...(run.vans || [])]) if (v) { v.x += 4000; }
  await ctx.teleport(PORCH.x, PORCH.z, -Math.PI / 2); if (run.done) return;
  ctx.fade(true);
  await new Promise((r) => setTimeout(r, 900)); if (run.done) return;
  ctx.hideMe(false);
  const y0 = floorY(LIVING.x, LIVING.z, 0.45);
  const T = spawnTim(run, LIVING.x, LIVING.z, y0);
  ctx.place(HOME.door.x - 0.8, y0, HOME.door.z, -Math.PI / 2);
  const me = ctx.me(), P = stage(run, T, 2.4, HOME.door, (x, z) => floorY(x, z, 0.45));
  const say = (who, line, dur, more = {}) => () => ({ dur, ...(who === 'Tim' ? ots(me, T, P, 0.55, 0.85) : ots(T, me, P, 0.55, 0.95)), line: [who, line], ...more });
  const close = (p, d, fov, side = 0.3) => { const [fx, fz] = fwd(p.h, d), [sx, sz] = fwd(p.h + Math.PI / 2, side), y = (p.y ?? y0) + 1.58; return { cam: [p.x + fx + sx, y, p.z + fz + sz], look: [p.x, y - 0.04, p.z], fov }; };
  setTimeout(() => ctx.fade(false), 300);
  run.cut(pinned([
    () => ({ ...close(T, 1.5, 32), dur: 4.2, fade: 'in', to: close(T, 1.3, 30), line: ['Tim', 'After that I dug in. Business filings. Plates. Who signs the checks.'] }),
    say('Tim', 'Every WaterTwerks in the Quad Cities belongs to one man. Adam Snooder.', 4.2, { at: () => { T.script.pose = { chat: true }; } }),
    () => ({ ...close(T, 1.2, 26, -0.25), dur: 3.8, shake: 0, slow: true, line: ['Tim', 'Except nobody calls him that. On the street, he\'s The Morman.'], at: () => { T.script.pose = 'stand'; } }),
    say('Flynn', "They PIT'd me. They shot up your truck. Crisp went through my car like it was his!", 4.4, { shake: 0.02 }),
    () => ({ ...close(me, 1.35, 34, -0.3), dur: 3.4, shake: 0.025, roll: -0.03, line: ['Flynn', 'And they just get to walk around like nothing happened?'] }),
    say('Tim', "No. They don't.", 2.4),
    say('Tim', "I've been planning something for a long time. Come on. Garage.", 3.6, { fade: 'out', at: () => { T.script.pose = { point: true }; } }),
  ], me, T), () => { ctx.fade(true); setTimeout(() => { if (!run.done) garage(run); }, 700); });
}

// the garage: the posters come down, the board, the plan
function garage(run) {
  const { ctx } = run;
  run.checkpoint('garage');
  const g = GFLOOR(), bx = BOARD.x, bz = BOARD.z, by = g + 1.45;
  const board = planBoard(); board.position.set(bx, by, bz); board.rotation.y = BOARD.h; ctx.scene.add(board); run.props.push(board);
  const posters = board.userData.posters;
  // Tim in front of the board (a step out from it), Flynn back toward the garage doors, 2.6 m off
  const tx = bx + 0.35, tz = bz - 0.75;
  const T = spawnTim(run, tx, tz, g); T.h = Math.PI; // (his back to the board, facing Flynn)
  ctx.place(bx - 0.4, g, bz - 3.6, 0);
  const me = ctx.me(); me.h = Math.atan2(T.x - me.x, T.z - me.z);
  T.h = Math.atan2(me.x - T.x, me.z - T.z);
  let dx = T.x - me.x, dz = T.z - me.z; const dd = Math.hypot(dx, dz) || 1; dx /= dd; dz /= dd;
  const P = { px: -dz, pz: dx };
  setTimeout(() => ctx.fade(false), 200); // (the black from the living room lifts under the cut-scene's own fade-in)
  // a poster comes off: torn from the top, it swings down and drops to the floor
  const rip = (i) => { const p = posters[i]; p.userData.ripT = 0.001; p.userData.x0 = p.position.x; p.userData.y0 = p.position.y; p.userData.r0 = p.rotation.z; ctx.sound?.('click'); };
  const fall = (dt) => { for (const p of posters) { const u = p.userData; if (!u.ripT) continue; u.ripT += dt; const k = Math.min(1, u.ripT / 0.9); p.position.y = u.y0 - k * k * 1.0; p.position.z = 0.04 + k * 0.45; p.rotation.x = -k * 1.35; p.rotation.z = u.r0 + k * 0.6 * (u.x0 > 0 ? 1 : -1); p.position.x = u.x0 + k * 0.25 * Math.sign(u.x0 || 1); if (k >= 1) p.visible = false; } };
  // the board's own frame: (u, v) on its face (u to the viewer's right, v up), d out from it
  const onBoard = (u, v, d) => [bx - u, by + v, bz - d];
  const turnTo = (w, x, z) => { w.h = Math.atan2(x - w.x, z - w.z); };
  run.cut([
    // the garage from by the doors, the fluorescent hum: Tim walks to the wall
    { dur: 4.0, fade: 'in', fov: 44, cam: [bx - 3.2, g + 2.1, bz - 6.2], look: [bx, g + 1.3, bz], to: { cam: [bx - 2.5, g + 1.8, bz - 5.0] }, line: ['Tim', "Everybody thinks this is my Hawkeyes shrine. It is not a Hawkeyes shrine."],
      at: () => { turnTo(T, bx, bz + 1); T.script.pose = 'stand'; } },
    // he grabs the first poster's corner and rips it down
    { raw: true, dur: 2.4, fov: 40, cam: onBoard(-1.3, 0.15, 2.6), look: onBoard(-0.55, 0.05, 0), shake: 0.02, at: () => { T.script.pose = { reach: true }; setTimeout(() => rip(0), 500); }, each: (k, dt) => fall(dt) },
    { raw: true, dur: 1.6, fov: 42, cam: onBoard(1.4, -0.05, 2.5), look: onBoard(0.2, 0, 0), shake: 0.025, at: () => setTimeout(() => rip(1), 300), each: (k, dt) => fall(dt) },
    { raw: true, dur: 1.8, fov: 44, cam: onBoard(-0.3, 0.25, 2.9), look: onBoard(0.6, 0, 0), shake: 0.03, at: () => setTimeout(() => rip(2), 250), each: (k, dt) => fall(dt) },
    // the reveal: pull back from the board, Flynn's shoulder in the foreground
    () => ({ dur: 4.2, fov: 40, cam: [me.x + 0.45, g + 1.75, me.z - 0.6], look: onBoard(0, 0, 0), to: { cam: [me.x + 0.35, g + 1.7, me.z + 0.2] }, slow: true, shake: 0.008, line: ['Flynn', '...Whoa.'], each: (k, dt) => fall(dt),
      at: () => { T.script.pose = 'stand'; T.h = Math.atan2(me.x - T.x, me.z - T.z) + 0.6; } }),
    // the macro dolly across it: the map, the house, the van
    { raw: true, dur: 4.4, fov: 34, cam: onBoard(-1.0, 0.3, 1.35), look: onBoard(-0.87, 0.27, 0), to: { cam: onBoard(-0.25, 0.25, 1.25), look: onBoard(-0.2, 0.21, 0) }, at: () => { T.x = bx + 2.0; T.z = bz - 0.65; T.h = Math.atan2(me.x - T.x, me.z - T.z); }, /* (he steps aside for the close-ups, by the board's end) */ slow: true, shake: 0.004, line: ['Tim', "313 East Pearl. Right here in Geneseo. A WaterTwerks safehouse."] },
    { raw: true, dur: 3.6, fov: 34, cam: onBoard(-0.75, -0.2, 1.3), look: onBoard(-0.7, -0.24, 0), to: { cam: onBoard(0.15, -0.2, 1.25), look: onBoard(0.1, -0.24, 0) }, slow: true, shake: 0.004, line: ['Tim', "A guard out front, all day. A water heater by the garage. Cash and product under one roof."] },
    // The Morman's photo, the question mark
    { raw: true, dur: 3.6, fov: 30, cam: onBoard(0.85, 0.2, 1.4), look: onBoard(0.96, 0.18, 0), to: { fov: 22 }, shake: 0, slow: true, line: ['Tim', "Snooder doesn't know I know. Not yet."] },
    // over Flynn's shoulder: the plan
    () => ({ dur: 4.4, ...ots(me, T, P, 0.55, 0.9), at: () => { T.h = Math.atan2(me.x - T.x, me.z - T.z); T.script.pose = { chat: true }; }, line: ['Tim', "When you're ready, we take it off its foundation. Blow it sky high."] }),
    () => ({ dur: 4.2, ...ots(me, T, P, 0.5, 0.75), line: ['Tim', "Send the MMC a message. We are not messing around."] }),
    // Flynn, low and close: pumped
    () => { const [fx, fz] = fwd(me.h, 1.25), [sx, sz] = fwd(me.h + Math.PI / 2, -0.35); return { dur: 3.2, fov: 36, cam: [me.x + fx + sx, g + 1.15, me.z + fz + sz], look: [me.x, g + 1.55, me.z], to: { fov: 32 }, shake: 0.02, roll: 0.05, at: () => { T.script.pose = 'stand'; }, line: ['Flynn', "Hell yeah. Let's blow it UP."] }; },
    () => ({ dur: 4.0, ...ots(me, T, P, 0.55, 0.9), line: ['Tim', "Not tonight, cowboy. Fix that Escape up. Get yourself a real gun. Then I'll call you."] }),
    // out through the garage door: the two of them small under the lights, the board between them
    { raw: true, dur: 4.6, fov: 44, cam: [36321, g + 1.7, 6337.6], look: [bx, g + 1.3, bz - 1.2], to: { cam: [36328, g + 3.2, 6336.2] }, slow: true, fade: 'out' },
  ], () => {
    ctx.fade(true);
    setTimeout(() => {
      if (run.done) return;
      for (const p of run.props) p.parent?.remove(p); // (the board goes back under its posters, as far as anyone else knows)
      run.props.length = 0;
      if (run.tim) { dropScripted(run.tim); run.tim = null; }
      ctx.place(bx - 0.4, g, bz - 4.5, Math.PI);
      ctx.camBehind(Math.PI);
      ctx.fade(false);
      run.pass('Wash, Rinse, Repeat');
    }, 700);
  });
}
