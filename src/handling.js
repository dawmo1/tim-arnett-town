// How cars and bikes drive (2026-12-08 vehicles overhaul). Pure maths, no three.js and no world queries, so it also
// runs in node (tools/handling-bench.mjs). vehicles.js stepVehicle calls driveStep() for anything on wheels that's on
// the ground; the airborne, tipping, boat, helicopter, plane and tank code stays in vehicles.js / planes.js.
//
// The model: a "bicycle" car (one front and one rear axle) with real tyre forces. Each axle's sideways grip comes from
// its slip angle (how far the tyre's heading is off the way it's actually moving) up to a peak, then falls away to a
// sliding grip, so a car can be pushed past its limit and caught again. Weight moves forward under braking and back
// under power (more grip at that end). The driven axle shares its grip between pushing and turning (a traction
// circle): too much throttle spins the wheels, which in a rear-drive car swings the tail out (power oversteer) and in a
// front-drive car washes the nose wide (understeer). The handbrake locks the rear wheels (their grip just drags against
// the way they slide), which kicks the tail out for a handbrake turn or a drift. An automatic gearbox works the rpm
// up through the gears (it drops a gear to pull harder, holds the shift for a moment, and the engine pulls hardest in
// the middle of the rev range), so every vehicle has its own launch, pull and top end.
// Fixed substeps (at most 1/120 s each) keep it the same at 20 fps and 144 fps. Only the driver's computer runs it;
// everyone else dead-reckons the car from its record (position, velocity, heading rate), exactly as before.
//
// ---- Tuning fields a vehicle type (vehicles.js TYPES) may set; anything left out comes from its other numbers ----
//   drive    'rwd' | 'fwd' | 'awd'      which wheels push. Default: sporty / big rear-drive, everyday cars front, SUVs,
//                                      pickups and monster trucks all four. Bikes are rwd.
//   eng      engine sound class (sound.js ENG): 'car' small 4-cyl, 'sports', 'muscle' loud V8, 'v8' lazy V8 (cruisers,
//            limos, pickups), 'diesel' trucks, 'bus', 'tractor', 'bike', 'scooter', 'electric' (a whine, no loops),
//            'boat' (small inboard), 'outboard' (speedboat; the default for boats), 'heli', 'plane', 'jet'.
//   gears    forward gears (1 = no shifts: scooters' CVT, e-bikes, electric). Default 5 (6 sports / heavy, 4 muscle).
//   shift    seconds a gear change takes (power is cut meanwhile). Default 0.25, sports 0.12, heavy 0.45.
//   launch   pull in first gear, m/s² (before the tyres' limit). Default from acc.
//   mu       tyre grip in g. Default from grip (sedan ~1.35, sports car ~1.5, truck ~1.05).
//   front    share of the weight on the front wheels (0..1). Default 0.6 front-drive, 0.5 rear, 0.38 bus.
//   cg       centre of gravity height, m (weight transfer, body roll, how easily it rolls over). Default 0.36 × hgt.
//   wb       wheelbase, m. Default 0.6 × len (0.65 on bikes).
//   steer    steering lock at a standstill, radians. Default 0.6 (0.5 bikes); it shrinks with speed to stay usable.
//   brakeMul braking power (also used by the dealer sites' stat bars).
//   offroad  0..1: how little grass, dirt and sand slow it down and loosen it (0 road car, 1 tractor / ATV).
//   wheelie  true / false: can lift the front wheel (default: motorbikes yes, scooters a little, the rest no).
//   tc       traction control (true: the wheels barely spin; default on for everything but sports, muscle, monster trucks
//            and motorbikes)
//   assist   0..1 stability help for the player (AI drivers always get lots). Default 0.3; buses / trucks more.

const G = 9.8;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// The handling numbers for a type, worked out once and cached on it.
export function spec(T) {
  if (T._hs) return T._hs;
  const bike = !!T.bike, scooter = bike && (T.scooter || T.name === 'Scooter'), heavy = !!(T.truck || T.bus || T.cabbed || T.mass >= 3.5);
  const sporty = T.name === 'Sports car' || T.name === 'Supercar' || T.convertible || T.super;
  const farm = T.tractor || T.farm; // (the newer types say farm: tractor, combine)
  const drive = T.drive || (bike ? 'rwd' : T.suv || T.pickup || T.monster || T.atv || farm || T.offroad === true ? 'awd'
    : sporty || T.muscle || T.police || T.limo || T.van || heavy ? 'rwd' : 'fwd');
  // T.snd: the older engine-sound field the newer types use (truck there means a diesel)
  const eng = T.eng || (T.name === 'Golf cart' ? 'electric' : farm ? 'tractor' : T.snd ? (T.snd === 'truck' ? 'diesel' : T.snd) : T.ebike ? 'electric' : scooter ? 'scooter' : bike ? 'bike' : T.muscle || T.monster ? 'muscle' : sporty ? 'sports'
    : T.bus ? 'bus' : T.tractor ? 'tractor' : heavy ? 'diesel' : T.police || T.limo || T.pickup ? 'v8' : 'car');
  const gears = T.gears || (T.ebike || scooter || eng === 'electric' ? 1 : bike || sporty || heavy ? 6 : T.muscle ? 4 : 5);
  const shift = T.shift || (sporty ? 0.12 : bike ? 0.1 : heavy ? 0.45 : T.muscle ? 0.22 : 0.25);
  const front = T.front || (bike ? 0.47 : T.bus ? 0.38 : drive === 'fwd' ? 0.6 : T.muscle ? 0.55 : heavy ? 0.42 : 0.5);
  const wb = T.wb || T.len * (bike ? 0.65 : 0.6);
  const mu = T.mu || (0.5 + (T.grip || 7) * 0.12) * (T.mass >= 2.5 ? 0.88 : 1) * (bike ? 0.92 : 1);
  const vmax = T.max || 30;
  // gearing: first gear tops out at f1 × top speed, the rest spaced evenly (ratio r) up to just over the top speed
  const f1 = gears === 1 ? 1 : heavy ? 0.2 : bike ? 0.3 : sporty ? 0.3 : 0.28;
  const r = gears === 1 ? 1 : Math.pow(f1, 1 / (gears - 1));
  const vg = []; for (let i = 0; i < gears; i++) vg.push(vmax * 1.06 * Math.pow(r, gears - 1 - i));
  const launch = T.launch || (T.acc || 10) * (bike ? 0.85 : heavy ? 1.1 : 1.05);
  // drag: at top speed in top gear the engine still has 45% to spare, so the limiter (not the drag) sets the top speed
  const topPull = launch * (vg[0] / vg[gears - 1]) * torque(vmax / vg[gears - 1]);
  const drag = (0.4 * topPull) / (vmax * vmax);
  const S = T._hs = {
    drive, eng, gears, shift, front, wb, mu, vg, launch, drag, vmax,
    a: wb * (1 - front), b: wb * front, // CG to the front / rear axle
    cg: T.cg || (bike ? 0.62 : T.hgt * 0.36),
    yawK: ((T.len * T.len + T.wid * T.wid) / 12) * 0.9,
    steer: T.steer || (bike ? 0.5 : 0.6) * clamp((T.turn || 1.9) / 1.9, 0.85, 1.15),
    brake: (T.brakeMul || 1) * mu * G * (heavy ? 0.9 : 1.08),
    offroad: T.offroad === true ? 1 : T.offroad ?? (T.monster || T.tank || T.atv || farm ? 1 : T.suv || T.pickup ? 0.5 : bike && !scooter ? 0.3 : 0),
    wheelie: T.wheelie ?? (bike && !T.ebike ? (scooter ? 0.35 : 1) : 0),
    assist: T.assist ?? (bike ? 0.8 : heavy ? 0.75 : sporty || T.muscle ? 0.3 : 0.45),
    peak: bike ? 0.2 : heavy ? 0.16 : 0.13, // slip angle (rad) of the tyres' peak grip
    slide: bike ? 0.8 : 0.72, // grip left once fully sliding, as a share of the peak
    bike, heavy,
    tc: T.tc ?? !(sporty || T.muscle || T.monster || (bike && !scooter && !T.ebike)), // traction control: only a little wheelspin
  };
  return S;
}
// engine pull across the rev range q (0 = just into the gear, 1 = redline): strongest in the middle
function torque(q) { q = clamp(q, 0, 1.05); return (0.7 + 0.72 * q - 0.48 * q * q) / 0.97; }
// tyre force (share of its limit) at slip angle a: rises to the peak, then falls away to the sliding grip
function tyre(a, peak, slide) {
  const x = Math.abs(a) / peak;
  const f = x <= 1 ? 1.5 * x - 0.5 * x * x * x : Math.max(slide, 1 - (1 - slide) * Math.min(1, (x - 1) / 2.5));
  return a < 0 ? -f : f;
}

// One frame of driving on the ground. v: the vehicle ({ x, z, h, vx, vz, w } plus the handling state this keeps:
// gearN, rpm, shiftT, steerSm, ax, ay, spin, drift, wh, whV). inp: { throttle, brake, steer (+ left), handbrake, nitro,
// lean (bikes: lean back for a wheelie) }.
// env: { mu (surface × weather grip), rough (on grass / dirt), alive, acc / max / brake / grip (Arnett Auto tune
// multipliers), boost (nitro on), spool (turbo 0..1), cap (top speed allowed now), assist, burnout }.
// Moves the car (x, z, h) itself. Returns the forward acceleration (for the body's pitch).
export function driveStep(v, inp, dt, env) {
  const S = spec(v.T);
  const n = Math.min(8, Math.max(1, Math.ceil(dt * 120 - 1e-6))), h = dt / n;
  const v0f = v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h);
  let ay = 0, spinSum = 0, driftSum = 0;
  for (let i = 0; i < n; i++) { const r = sub(v, inp, h, env, S); ay += r.ay; spinSum += r.spin; driftSum += r.drift; }
  v.ay = ay / n; v.spin = spinSum / n; v.drift = driftSum / n;
  const vf = v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h);
  const aLon = (vf - v0f) / Math.max(dt, 1e-3);
  v.ax = (v.ax || 0) + (aLon - (v.ax || 0)) * Math.min(1, dt * 12);
  wheelie(v, inp, dt, env, S, aLon);
  return aLon;
}

function sub(v, inp, dt, env, S) {
  const sh = Math.sin(v.h), ch = Math.cos(v.h);
  // car-local velocity: forward and to the LEFT (+ yaw turns left; the left of heading h is (cos h, -sin h))
  let vf = v.vx * sh + v.vz * ch, vl = v.vx * ch - v.vz * sh, w = v.w || 0;
  const sp = Math.hypot(vf, vl), alive = env.alive;
  const thr = alive ? clamp(inp.throttle || 0, 0, 1) : 0, brk = alive ? clamp(inp.brake || 0, 0, 1) : 0;
  const hb = alive && !!inp.handbrake && !S.bike, rearBrake = alive && !!inp.handbrake && S.bike;
  v.hbT = hb ? 1.2 : Math.max(0, (v.hbT || 0) - dt * (inp.throttle ? 0.5 : 1)); // a drift you started stays loose while you hold it on the throttle
  // ---- steering: eased in and out (keyboard steering is all or nothing), with less lock the faster you go ----
  const want = alive ? clamp(inp.steer || 0, -1, 1) : 0, s0 = v.steerSm || 0;
  const rate = Math.abs(want) > Math.abs(s0) && Math.sign(want || 1) === Math.sign(s0 || want || 1) ? 3.2 - Math.min(1.6, sp * 0.05) : 7;
  const steerIn = s0 + clamp(want - s0, -rate * dt, rate * dt);
  v.steerSm = steerIn;
  const mu = S.mu * env.mu * env.grip;
  // lock limited so that full lock asks a bit more than the tyres can give (it understeers a little, never wildly)
  const lockGrip = (S.wb * mu * G * 1.3) / Math.max(1, vf * vf);
  const lock = Math.min(S.steer, Math.max(0.05, lockGrip)) * (hb ? 1.25 : 1);
  const delta = steerIn * lock;
  // ---- gearbox and engine ----
  gearbox(v, S, dt, vf, thr, brk, env);
  const g = v.gearN, vg = S.vg[Math.max(0, g - 1)] * (env.max || 1);
  let drive = 0;
  if (g === -1) drive = thr ? 0 : brk ? -S.launch * 0.55 * env.acc : 0; // reverse: S backs it up
  else if (g > 0 && thr && v.shiftT <= 0) {
    const q = Math.max(0, vf) / vg;
    drive = thr * S.launch * env.acc * (S.vg[0] / S.vg[g - 1]) * torque(q) * (1 + 0.15 * (env.spool || 0)) * (env.boost ? 1.6 : 1);
    if (q > 1.01 && g === S.gears) drive = 0; // limiter in top gear
    if (vf > env.cap) drive = Math.min(drive, 0);
  }
  if (env.burnout) drive = S.launch * 1.2; // held on the brakes: the driven wheels just spin
  // braking (ABS: never locks): asked of both axles, 65 / 35
  let brakeF = 0;
  if (g !== -1 && brk && vf > 0.3) brakeF = S.brake * env.brake * brk;
  else if (g === -1 && thr && vf < -0.3) brakeF = S.brake * env.brake * thr; // W while reversing brakes
  // ---- weight transfer (from last step's acceleration) ----
  const axPrev = clamp(v.ax || 0, -14, 14);
  let Nf = G * S.front - (axPrev * S.cg) / S.wb, Nr = G * (1 - S.front) + (axPrev * S.cg) / S.wb;
  Nf = Math.max(G * 0.08, Nf); Nr = Math.max(G * 0.08, Nr);
  const Ff = mu * Nf, Fr = mu * Nr * 1.12; // each axle's grip limit, as acceleration of the whole car (a little extra at the back: cars are built to push wide before they spin)
  // ---- longitudinal forces per axle ----
  const dirF = S.drive === 'rwd' ? 0 : S.drive === 'fwd' ? 1 : 0.4;
  if (S.tc && drive > 0 && !env.burnout) { // leaves the grip the corner is using (last step's) for turning
    const use = Math.min(1, dirF === 1 ? v.latF || 0 : dirF === 0 ? v.latR || 0 : Math.max(v.latF || 0, v.latR || 0));
    const cap = mu * (dirF === 1 ? Nf : dirF === 0 ? Nr * 1.12 : Nf + Nr) * 0.95 * Math.sqrt(Math.max(0.1, 1 - use * use));
    drive = Math.min(drive, cap);
  }
  let lonF = drive * dirF, lonR = drive * (1 - dirF);
  const bs = Math.sign(vf) || 1;
  lonF -= bs * brakeF * 0.65; lonR -= bs * brakeF * 0.35;
  // rolling resistance, engine braking off the throttle, air drag (all as an axle-free pull on the body)
  let resist = 0.18 + (thr ? 0 : g > 0 ? 0.55 : 0.2) + S.drag * vf * vf;
  if (env.rough) resist += (0.25 + 0.05 * sp) * (1 - 0.7 * S.offroad);
  // ---- tyres ----
  const a = S.a, b = S.b;
  // front contact velocity in the wheel's frame (steered by delta)
  const cd = Math.cos(delta), sd = Math.sin(delta);
  const vlfA = vl + w * a; // front axle sideways (left)
  const vfw = vf * cd + vlfA * sd, vlw = -vf * sd + vlfA * cd;
  const eps = 1.5;
  const af = Math.atan2(vlw, Math.abs(vfw) + eps);
  // traction circle: what the long force uses leaves less for cornering
  let spin = 0;
  const circle = (lon, lim) => {
    if (Math.abs(lon) <= lim * 0.98) return [lon, Math.sqrt(Math.max(0, lim * lim - lon * lon * 0.85))];
    spin = Math.max(spin, Math.min(1, (Math.abs(lon) - lim) / lim + 0.25)); // wheels spinning (or locked)
    return [Math.sign(lon) * lim * 0.85, lim * 0.32];
  };
  const [lf, latCapF] = circle(lonF, Ff);
  let fyF = -tyre(af, S.peak, S.slide) * latCapF; // along the wheel's lateral axis
  // rear: locked by the handbrake its grip just drags against the way the tyres slide
  const vlr = vl - w * b;
  let fxR, fyR;
  if (rearBrake && Math.abs(vf) > 0.3) lonR -= bs * S.brake * env.brake * 0.45; // a bike's "handbrake" is the back brake: it skids, it doesn't spin
  if (hb && Math.abs(vf) > 1) {
    const slideSp = Math.hypot(vf, vlr) || 1, k = Fr * 0.75;
    fxR = (-vf / slideSp) * k + lonR * 0.2; fyR = (-vlr / slideSp) * k; spin = Math.max(spin, 0.6);
  } else {
    const ar = Math.atan2(vlr, Math.abs(vf) + eps);
    const [lr, latCapR] = circle(lonR, Fr);
    fxR = lr; fyR = -tyre(ar, S.peak, S.slide) * latCapR;
  }
  // never push an axle's sideways speed past zero in one step (keeps it steady at low speed and low frame rates)
  const kF = 1 + (a * a) / S.yawK, kR = 1 + (b * b) / S.yawK;
  fyF = clamp(fyF, -Math.abs(vlw) / (dt * kF) - 0.01, Math.abs(vlw) / (dt * kF) + 0.01);
  if (!hb) fyR = clamp(fyR, -Math.abs(vlr) / (dt * kR) - 0.01, Math.abs(vlr) / (dt * kR) + 0.01);
  // how much of each axle's grip the corner is using (sliding counts as all of it): traction control leaves that alone
  v.latF = Math.max(Math.abs(fyF) / Math.max(0.1, Ff), Math.abs(af) / S.peak); v.latR = hb ? 1 : Math.max(Math.abs(fyR) / Math.max(0.1, Fr), Math.abs(Math.atan2(vlr, Math.abs(vf) + eps)) / S.peak);
  // forces into the car's frame (the front ones turn with the wheels)
  const fxF = lf * cd - fyF * sd, fyFc = lf * sd + fyF * cd;
  let axL = fxF + fxR, ayL = fyFc + fyR;
  // resistances oppose motion (and can't reverse it)
  const res = Math.min(Math.abs(vf) / dt, resist);
  axL -= Math.sign(vf) * res;
  let yawAcc = (a * fyFc - b * fyR) / S.yawK;
  // ---- stability help: pull the turn rate toward what the steering asks (lots for AI, a little for the player) ----
  const wk = clamp((vf * Math.tan(delta)) / S.wb, -(mu * G * 1.1) / Math.max(2, Math.abs(vf)), (mu * G * 1.1) / Math.max(2, Math.abs(vf)));
  const assist = hb ? 0 : env.assist * (thr && spin > 0.3 && S.drive !== 'fwd' ? 0.4 : 1);
  yawAcc += assist * (wk - w) * 7;
  // and catch a tail that's stepping out (the car's own sideways slide), unless you're drifting it on purpose
  const beta = Math.atan2(vl, Math.abs(vf) + 2);
  if (!hb && Math.abs(vf) > 4) yawAcc += assist * beta * 9 * (v.hbT > 0 ? 0.25 : 1);
  // bikes: the rider balances it, so it goes where the bars point (a back-brake skid just squirms a little)
  if (S.bike) { yawAcc = (wk * (rearBrake ? 1.15 : 1) - w) * 12; ayL += (-vl * 6 - ayL) * 0.5; }
  // ---- integrate ----
  vf += axL * dt; vl += ayL * dt; w += yawAcc * dt;
  // stopping: brakes or resistance can't drive it backwards
  if (Math.sign(vf) !== bs && Math.abs(vf) < 0.6 && !drive) vf = 0;
  // crawling: below walking pace the tyres just roll where they point
  const crawl = clamp(1 - (Math.abs(vf) - 0.5) / 2.5, 0, 1);
  if (crawl > 0) { vl *= 1 - crawl * Math.min(1, dt * 20); w += ((vf * Math.tan(delta)) / S.wb - w) * crawl * Math.min(1, dt * 20); }
  if (env.burnout) { // pivot on the front wheels (donuts), creeping, smoke pouring off the rears
    vf *= Math.exp(-6 * dt); vl *= Math.exp(-4 * dt);
    w += (want * (S.drive === 'fwd' ? 0.4 : 1.7) - w) * Math.min(1, dt * 4); spin = 1;
  }
  // (forces act along the car as it pointed during this step; the heading then turns on its own: the tyres have to
  // bend the path round, which is what makes it slide when they can't)
  v.vx = sh * vf + ch * vl; v.vz = ch * vf - sh * vl;
  v.h += w * dt; v.w = w;
  v.x += v.vx * dt; v.z += v.vz * dt;
  v.speed = v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h);
  const rearSlide = Math.abs(Math.atan2(vlr, Math.abs(vf) + 2));
  return { ay: ayL, spin: (S.drive === 'fwd' ? spin * 0.8 : spin), drift: rearSlide };
}

// Automatic gearbox: up at the top of the revs, down when it slows (or kicks down for more pull), reverse from a stop.
function gearbox(v, S, dt, vf, thr, brk, env) {
  if (v.gearN === undefined || v.gearN === null) v.gearN = 1;
  v.shiftT = Math.max(0, (v.shiftT || 0) - dt);
  const maxK = env.max || 1;
  if (v.gearN === -1) { if (thr && vf > -0.5) v.gearN = 1; }
  else if (brk && !thr && vf < 0.5) v.gearN = -1; // stopped and still on S: reverse
  else if (v.gearN === 0) v.gearN = 1;
  let g = v.gearN;
  if (g > 0) {
    const q = Math.max(0, vf) / (S.vg[g - 1] * maxK);
    if (g < S.gears && q > (thr ? 0.97 : 0.7) && v.shiftT <= 0) { v.gearN = g + 1; v.shiftT = S.shift * (env.shiftK || 1); v.shifted = (v.shifted || 0) + 1; }
    else if (g > 1 && Math.max(0, vf) / (S.vg[g - 2] * maxK) < (thr ? 0.78 : 0.45) && v.shiftT <= 0) { v.gearN = g - 1; v.shiftT = S.shift * 0.5 * (env.shiftK || 1); }
    g = v.gearN;
    const span = S.vg[g - 1] * maxK, lo = g > 1 ? S.vg[g - 2] * maxK * 0.55 : 0;
    const q2 = clamp((Math.max(0, vf) - lo) / Math.max(1, span - lo), 0, 1.05);
    const target = env.burnout ? 0.92 + Math.random() * 0.06 : clamp(Math.max(q2, thr ? 0.12 + 0.3 * (g === 1 ? 1 - q2 : 0) * (v.spin || 0) : 0), 0, 1.04);
    v.rpm = (v.rpm || 0) + (target - (v.rpm || 0)) * Math.min(1, dt * (v.shiftT > 0 ? 9 : 14));
  } else v.rpm = (v.rpm || 0) + (clamp(Math.abs(vf) / (S.vg[0] * 0.6), 0, 1) - (v.rpm || 0)) * Math.min(1, dt * 10);
}

// Bikes: a wheelie when you lean back (Shift) and open the throttle in a low gear, or a big launch; a stoppie under
// hard braking. v.wh is the pitch (+ front up), v.whV its rate. Too far over the back and you're off (v.looped).
function wheelie(v, inp, dt, env, S, aLon) {
  if (!S.bike) { v.wh = 0; return; }
  let p = v.wh || 0, pv = v.whV || 0;
  const lean = inp.nitro || inp.lean ? 1 : 0, sp = v.speed || 0;
  // torque lifting the front: hard acceleration (and leaning back), against gravity bringing it down
  const lift = S.wheelie && sp > 1 && lean ? (inp.throttle ? 6 + Math.max(0, aLon - 2) * 0.8 : 1.5) * S.wheelie * Math.max(0, 1 - p / 1.3) : 0;
  const stoppie = inp.brake && sp > 9 && !inp.throttle ? Math.min(1, (sp - 9) / 12) * 2.6 : 0;
  const balance = p > 0 ? -7.5 * Math.cos(p) + Math.max(0, p - 1.2) * 8 : 0; // gravity: the further up the less it pulls back; past ~70° it goes over
  let acc = lift - stoppie + balance - pv * 2.2;
  if (p < 0) acc += -p * 40 - pv * 6; // the front fork springs a stoppie back
  pv += acc * dt; p += pv * dt;
  if (p < 0 && !stoppie) { if (pv < 0) pv *= -0.2; p = Math.max(p, -0.02); }
  p = clamp(p, -0.32, 1.45);
  if (p > 1.35 && pv > 0) v.looped = true; // over the back
  if (p <= 0 && !stoppie) p = Math.max(0, p);
  v.wh = p; v.whV = pv;
}

// What the bench and the sound / effects want to know about one vehicle's tyres this frame.
export const tyreState = (v) => ({ spin: v.spin || 0, drift: v.drift || 0, gear: v.gearN || 1, rpm: v.rpm || 0 });
