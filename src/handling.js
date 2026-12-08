// How cars and bikes drive (2026-12-08 vehicles overhaul). Pure maths, no three.js and no world queries, so it also
// runs in node (tools/handling-bench.mjs). vehicles.js stepVehicle calls driveStep() for anything on wheels that's on
// the ground; the airborne, tipping, boat, helicopter, plane and tank code stays in vehicles.js / planes.js.
//
// The model (2026-12-08, after Dain's "cars slide super weird"): GTA-style arcade grip, the same as before the overhaul.
// The tyres kill sideways motion up to a generous limit, so the car goes where it points; the turn rate eases toward
// what the steering asks (less with speed) and the nose is pulled back toward where the car is going, so a slide
// straightens out on its own instead of fishtailing. The handbrake drops the sideways grip and the tail comes round;
// let go and it grips again. (The first overhaul used a slip-angle tyre model with weight transfer and a traction
// circle: real, but at full lock on the throttle the rear-drive cars spun out, and the everyday ones wallowed.)
// What the overhaul added and still runs here: the automatic gearbox (the rpm works up through the gears, it drops a
// gear to pull harder, holds the shift for a moment, and the engine pulls hardest in the middle of the rev range), so
// every vehicle has its own launch, pull and top end; launch wheelspin; bike wheelies.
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
//   mu       tyre grip in g for pulling away (launch wheelspin). Default from grip (sedan ~1.35, sports ~1.5, truck ~1.05).
//   (turn and grip, the older fields every type has, set the turning rate and the sideways grip)
//   front    share of the weight on the front wheels (0..1). Default 0.6 front-drive, 0.5 rear, 0.38 bus.
//   cg       centre of gravity height, m (weight transfer, body roll, how easily it rolls over). Default 0.36 × hgt.
//   wb       wheelbase, m. Default 0.6 × len (0.65 on bikes).
//   brakeMul braking power (also used by the dealer sites' stat bars).
//   offroad  0..1: how little grass, dirt and sand slow it down and loosen it (0 road car, 1 tractor / ATV).
//   wheelie  true / false: can lift the front wheel (default: motorbikes yes, scooters a little, the rest no).
//   tc       traction control (true: the wheels barely spin; default on for everything but sports, muscle, monster trucks
//            and motorbikes)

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
    cg: T.cg || (bike ? 0.62 : T.hgt * 0.36),
    // brakes: strong, GTA style (100 km/h to a stop in about 17 m for a car), weaker for heavy things
    brake: (T.brakeMul || 1) * Math.min(23, (T.acc || 10) * 2.2) * (heavy ? 0.8 : 1),
    // the arcade sideways grip and turning (as before the overhaul): latGrip m/s² of sideways grip, turn the yaw rate
    // the steering asks, yawGrip how quickly the yaw rate follows (heavy vehicles answer slower: massK)
    turn: T.turn || 1.9, latGrip: (T.grip || 7) * 5.5 * feelGrip(T), yawGrip: (T.grip || 7) * 1.4,
    massK: Math.sqrt(clamp(1.3 / (T.mass || 1.3), 0.35, 1.2)), loose: T.muscle ? 0.7 : T.name === 'Sports car' || T.convertible ? 1 : T.monster ? 0.85 : 0.9,
    offroad: T.offroad === true ? 1 : T.offroad ?? (T.monster || T.tank || T.atv || farm ? 1 : T.suv || T.pickup ? 0.5 : bike && !scooter ? 0.3 : 0),
    wheelie: T.wheelie ?? (bike && !T.ebike ? (scooter ? 0.35 : 1) : 0),
    bike, heavy,
    tc: T.tc ?? !(sporty || T.muscle || T.monster || (bike && !scooter && !T.ebike)), // traction control: only a little wheelspin
  };
  return S;
}
const feelGrip = (T) => (T.muscle ? 0.95 : T.name === 'Sports car' || T.convertible ? 1.12 : T.bike ? 1.25 : 1);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// engine pull across the rev range q (0 = just into the gear, 1 = redline): strongest in the middle
function torque(q) { q = clamp(q, 0, 1.05); return (0.7 + 0.72 * q - 0.48 * q * q) / 0.97; }
// One frame of driving on the ground. v: the vehicle ({ x, z, h, vx, vz, w } plus the handling state this keeps:
// gearN, rpm, shiftT, steerSm, ax, ay, spin, drift, wh, whV). inp: { throttle, brake, steer (+ left), handbrake, nitro,
// lean (bikes: lean back for a wheelie) }.
// env: { mu (surface × weather grip), rough (on grass / dirt), alive, acc / max / brake / grip (Arnett Auto tune
// multipliers), boost (nitro on), spool (turbo 0..1), cap (top speed allowed now), burnout, pull (a flat tyre's tug, yaw rad/s) }.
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
  // car-local velocity: forward and to the RIGHT (+ yaw turns left; the right of heading h is (-cos h, sin h))
  let vf = v.vx * sh + v.vz * ch, vr = -v.vx * ch + v.vz * sh, w = v.w || 0;
  const sp = Math.abs(vf), alive = env.alive;
  const thr = alive ? clamp(inp.throttle || 0, 0, 1) : 0, brk = alive ? clamp(inp.brake || 0, 0, 1) : 0;
  const hb = alive && !!inp.handbrake && !S.bike, rearBrake = alive && !!inp.handbrake && S.bike;
  v.hbT = hb ? 1.2 : Math.max(0, (v.hbT || 0) - dt);
  const want = alive ? clamp(inp.steer || 0, -1, 1) : 0;
  // (the front wheels on screen turn smoothly; the car itself answers the keys at once, through the yaw easing below)
  v.steerSm = (v.steerSm || 0) + clamp(want - (v.steerSm || 0), -8 * dt, 8 * dt);
  // ---- gearbox and engine ----
  gearbox(v, S, dt, vf, thr, brk, env);
  const g = v.gearN, vg = S.vg[Math.max(0, g - 1)] * (env.max || 1);
  let drive = 0;
  if (g === -1) drive = thr ? 0 : brk && vf > -S.vmax * 0.35 ? -S.launch * 0.55 * env.acc : 0; // reverse: S backs it up
  else if (g > 0 && thr && v.shiftT <= 0) {
    const q = Math.max(0, vf) / vg;
    drive = thr * S.launch * env.acc * (S.vg[0] / S.vg[g - 1]) * torque(q) * (1 + 0.15 * (env.spool || 0)) * (env.boost ? 1.6 : 1);
    if (q > 1.01 && g === S.gears) drive = 0; // limiter in top gear
    if (vf > env.cap) drive = Math.min(drive, 0);
  }
  // wheelspin: more pull than the driven tyres can put down (weight shifts back under power) spins them; it only
  // shows (sound, smoke, marks) as a short chirp pulling away in first, fading out by about 25 mph
  let spin = 0;
  if (drive > 0 && !env.burnout) {
    const mu = S.mu * env.mu * env.grip, back = (clamp(v.ax || 0, -14, 14) * S.cg) / S.wb;
    const nF = Math.max(0.08, S.front - back / G), nR = Math.max(0.08, 1 - S.front + back / G);
    const lim = mu * G * (S.drive === 'fwd' ? nF : S.drive === 'rwd' ? nR : 1) * 1.1;
    if (drive > lim) {
      if (g === 1) spin = clamp(((drive - lim) / lim) * 0.6, 0, 1) * (S.tc ? 0.3 : 1) * clamp(1 - vf / 11, 0, 1);
      drive = lim * (S.tc ? 1 : 0.92);
    }
  }
  if (env.burnout) { drive = 0; spin = 1; }
  // braking (ABS: never locks)
  let brakeF = 0;
  if (g !== -1 && brk && vf > 0.3) brakeF = S.brake * env.brake * brk;
  else if (g === -1 && thr && vf < -0.3) brakeF = S.brake * env.brake * thr; // W while reversing brakes
  if (rearBrake && Math.abs(vf) > 0.3) brakeF += S.brake * env.brake * 0.45; // a bike's "handbrake" is the back brake
  const bs = Math.sign(vf) || 1;
  // rolling resistance, engine braking off the throttle (cars slow down briskly when you let go), air drag
  let resist = 0.18 + (thr ? 0 : g !== 0 ? 0.4 + 0.2 * sp : 0.2) + S.drag * vf * vf;
  if (env.rough) resist += (0.25 + 0.05 * sp) * (1 - 0.7 * S.offroad);
  vf += (drive - bs * Math.min(sp / dt, brakeF + resist)) * dt;
  if (Math.sign(vf) !== bs && Math.abs(vf) < 0.6 && !drive) vf = 0; // brakes and drag can't drive it backwards
  if (hb) vf -= vf * 1.4 * dt; // rear wheels locked
  // ---- sideways: the arcade grip model from before the overhaul (GTA style). The tyres kill sideways motion up to a
  // generous limit, so the car goes where it points; the handbrake drops the limit and the tail comes round ----
  const slipA = Math.atan2(vr, Math.abs(vf) + 0.5); // + = sliding to the car's right
  let cap = S.latGrip * env.mu * env.grip * (1 - 0.3 * smooth(0.1, 0.45, Math.abs(slipA)));
  if (hb) cap *= 0.15;
  else if (thr && Math.abs(slipA) > 0.12) cap *= S.loose; // power keeps a slide going
  const cut = Math.min(Math.abs(vr), cap * dt);
  vr -= Math.sign(vr) * cut;
  vf -= Math.sign(vf) * cut * 0.12; // scrubbing sideways costs speed
  // ---- turning: the yaw rate eases toward what the steering asks (calmer with speed), and the nose is pulled back
  // toward where the car is going, so a slide straightens itself out without fishtailing ----
  let yaw;
  if (env.burnout) yaw = want * (S.drive === 'fwd' ? 0.5 : 1.6); // pivot on the front wheels (donuts)
  else {
    yaw = want * S.turn * clamp(vf / 5, -1, 1) * (1 - 0.45 * Math.min(1, sp / S.vmax)) * (hb ? 1.6 : 1);
    if (vf > 3) yaw -= slipA * (hb ? 0.3 : 1.8);
    if (env.pull && sp > 1.5) yaw += env.pull * clamp(vf / 10, -1, 1.4);
  }
  const k = (hb ? 2.5 : S.yawGrip * env.mu) * S.massK;
  w += (yaw - w) * Math.min(1, k * dt);
  if (env.burnout) { vf *= Math.exp(-6 * dt); vr *= Math.exp(-4 * dt); }
  // (velocity is written back along the heading it had during this step; the heading then turns, and next step's
  // sideways grip bends the path round to follow it)
  v.vx = sh * vf - ch * vr; v.vz = ch * vf + sh * vr;
  v.h += w * dt; v.w = w;
  v.x += v.vx * dt; v.z += v.vz * dt;
  v.speed = vf;
  if (hb && sp > 4) spin = Math.max(spin, 0.5);
  return { ay: w * vf, spin, drift: Math.abs(slipA) };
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
