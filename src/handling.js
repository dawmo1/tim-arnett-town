// How cars and bikes drive. Pure maths, no three.js and no world queries, so it also runs in node
// (tools/handling-bench.mjs runs this exact code; docs/handling.md has the per-class targets and the measured numbers).
// vehicles.js stepVehicle calls driveCore() for anything on wheels; the ground height, walls, the body's lean and
// tipping, and the boat, helicopter, plane and tank code stay in vehicles.js / planes.js.
//
// The model: GTA-style arcade grip (Dain, 2026-12-08: "make it similar to what it was originally"). Under the limit the
// car goes where it points: the tyres kill sideways motion and the turn rate eases toward what the steering asks. What
// the 2026-12-20 tuning pass (review DRV-01/04/05/09) added on top:
//   - acceleration is T.acc x ACC_K and tapers toward the top speed, so 0-100 km/h runs from ~2.8 s (supercar) to
//     ~6 s (sedan) and 10 s+ (vans, trucks) instead of 1.2-3.4 s for everything;
//   - braking is its own number (brakeOf: tyres and weight, never the engine), about 1-1.35 g;
//   - the turn is held to what the tyres can carry sideways (latGOf, about 0.85 g bus to 1.9 g supercar), so at the
//     limit the nose runs gently wide (understeer) instead of turning harder; weight moves forward under braking
//     (more front grip: brake into a corner and it turns in better) and back on the throttle; rear-drive cars without
//     traction control can step the tail out on the power, and the countersteer assist catches it;
//   - a hard turn scrubs speed (no more gaining speed mid-corner);
//   - at low speed the turn is set by the wheelbase (TAN_LOCK), so a sedan turns round in about 5 m and a bus in 11 m.
// The handbrake keeps the old numbers (it ignores the sideways limit: the tail comes round). Only the driver's
// computer runs this; everyone else dead-reckons the car from its record, exactly as before.
//
// ---- The main tuning values (change these, then run node tools/handling-bench.mjs) ----
export const ACC_K = 0.58;    // share of a type's T.acc used as the launch acceleration (m/s²) on the road
export const TAPER = 0.5;     // acceleration at top speed = (1 - TAPER) x launch
export const BRAKE_G = 1.0;   // braking scale (1 = the brakeOf numbers below)
export const LAT_K = 1.6;      // sideways grip scale (1 = the latGOf numbers below). 1.05 until 2026-12-22: "any turn past 30 mph is very hard"; above ~30 mph this is what holds the turn, not the steering
export const SPEED_K = 1.12;  // top speed, x each type's T.max (cars, trucks and motorbikes; topOf)
export const TAN_LOCK = 0.74; // tan of full steering lock: turning radius = wheelbase / TAN_LOCK at walking pace (0.57 felt slow: Dain 2026-12-21)
export const BIKE_LOCK = 1.05; // the same for bikes and mopeds (they swing round tighter)
export const TURN_K = 1.45;   // how much turn the wheel asks for, x each type's own T.turn
export const STEER_GRIP = 1.12; // the soft cornering limit, x the tyres' sideways grip (under the 1.6 slide-killing force, so the car still goes where it points)
export const CORNER_DRAG = 0.045; // speed lost at the sideways limit, as a share of the sideways acceleration
export const CIRCLE = 0.5;    // share of the engine's pull the tyres lose when they're at the sideways limit
export const COP_ACC = 1.2;   // police cars (police.js runs them through this too) get this much more pull
export const COP_GRIP = 1.15; // and this much more sideways grip (they still brake for corners: cornerSpeed)
//
// ---- Tuning fields a vehicle type (vehicles.js TYPES) may set; anything left out comes from its other numbers ----
//   acc      engine pull (launch = acc x ACC_K m/s²; boats, helicopters, planes and the tank read acc themselves)
//   max      top speed, m/s        turn   the highest turn rate the steering asks for, rad/s
//   grip     tyre grip (sideways limit and braking)   mass   tonnes (heavier: slower to turn in, longer stops)
//   brake    braking, m/s² (overrides brakeOf)        brakeMul  x braking (dealer stat bars read brakeOf too)
//   latG     sideways grip in g (overrides latGOf)    wb     wheelbase, m (default 0.6 x len, 0.65 on bikes)
//   drive    'rwd' | 'fwd' | 'awd'      which wheels push. Default: sporty / big rear-drive, everyday cars front, SUVs,
//                                      pickups and monster trucks all four. Bikes are rwd.
//   eng      engine sound class (sound.js ENG): 'car' small 4-cyl, 'sports', 'muscle' loud V8, 'v8' lazy V8 (cruisers,
//            limos, pickups), 'diesel' trucks, 'bus', 'tractor', 'bike', 'scooter', 'electric' (a whine, no loops),
//            'boat' (small inboard), 'outboard' (speedboat; the default for boats), 'heli', 'plane', 'jet'.
//   gears    forward gears for the sound and the HUD (1 = no shifts). Default 5 (6 sports / heavy, 4 muscle).
//   shift    seconds a gear change shows for. Default 0.25, sports 0.12, heavy 0.45.
//   offroad  true / 0..1: grass, dirt and sand barely slow it down
//   tc       traction control (false: a rear-drive car can step out on the power; default off for sports, muscle,
//            monster trucks and motorbikes)

const G = 9.8;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// The gearbox / sound numbers for a type, worked out once and cached on it.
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
  const vmax = topOf(T);
  // gearing: first gear tops out at f1 × top speed, the rest spaced evenly (ratio r) up to just over the top speed
  const f1 = gears === 1 ? 1 : heavy ? 0.2 : bike ? 0.3 : sporty ? 0.3 : 0.28;
  const r = gears === 1 ? 1 : Math.pow(f1, 1 / (gears - 1));
  const vg = []; for (let i = 0; i < gears; i++) vg.push(vmax * 1.06 * Math.pow(r, gears - 1 - i));
  return (T._hs = {
    drive, eng, gears, shift, vg, vmax, bike, heavy,
    wb: T.wb || T.len * (bike ? 0.65 : 0.6),
    tc: T.tc ?? !(sporty || T.muscle || T.monster || (bike && !scooter && !T.ebike)),
  });
}
// heavier things stop and corner a little less hard
const heavyK = (T) => clamp(1.1 - 0.07 * (T.mass || 1.3), 0.7, 1);
// braking on dry tarmac, m/s² (stock brakes): from the tyres and the weight, not the engine
export function brakeOf(T) {
  return (T.brake || (4.2 + (T.grip || 7)) * heavyK(T) * (T.bike ? 0.88 : 1)) * (T.brakeMul || 1) * BRAKE_G;
}
// sideways grip in g on dry tarmac (stock suspension)
export function latGOf(T) {
  if (T.latG) return T.latG * LAT_K;
  const F = feel(T);
  return Math.max(0.45, (0.26 * (T.grip || 7) - 0.52) * (T.bike ? 0.85 : F.grip) * heavyK(T) * (T.suv || T.pickup ? 0.92 : 1)) * LAT_K;
}
// top speed, m/s (stock engine); e-bikes, farm machines and little electric carts keep their own
export const topOf = (T) => (T.max || 30) * (T.ebike || T.farm || T.max < 16 ? 1 : SPEED_K);
// launch acceleration, m/s² (stock engine)
export const accOf = (T) => (T.acc || 10) * ACC_K;
// per-type character: loose = rear grip left under power in a slide, grip = cornering grip, roll = body lean
export function feel(T) {
  return T._feel || (T._feel = T.muscle ? { loose: 0.7, grip: 0.95, roll: 1.15 } : T.name === 'Sports car' || T.convertible ? { loose: 1, grip: 1.12, roll: 0.6 }
    : T.monster ? { loose: 0.85, grip: 1, roll: 1.3 } : T.bike ? { loose: 0.9, grip: 1.25, roll: 0 } : { loose: 0.9, grip: 1, roll: 1 });
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// One frame of driving for anything on wheels (vehicles.js stepVehicle calls it; tools/handling-bench.mjs too).
// E: { tn (tuneOf), skyGrip, alive, grounded, upset, boosting, cop }; v.rough must already be set for this spot.
// Moves the car (x, z, h, vx, vz, w, speed). Returns { vf0, vf, vr, yaw, slipA, thr, brk }.
export function driveCore(v, inp, dt, E) {
  const T = v.T, S = spec(T), tn = E.tn, F = feel(T), alive = E.alive, upset = E.upset, grounded = E.grounded, boosting = E.boosting;
  const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = -Math.cos(v.h), rz = Math.sin(v.h);
  let vf = v.vx * fx + v.vz * fz, vr = v.vx * rx + v.vz * rz;
  const vf0 = vf;
  const thr = alive ? inp.throttle || 0 : 0, brk = alive ? inp.brake || 0 : 0;
  // spun out (a police PIT, chase.js; a tornado's gust, storms.js): for v.spinT s the tyres hardly hold, the steering
  // does nothing and the car turns on through the spin it was given, then grip comes back
  const spun = v.spinT > 0;
  if (spun) v.spinT -= dt;
  const hb = !!inp.handbrake || spun;
  // burnout: throttle and brake together at a standstill spin the rear wheels on the spot
  v.burnout = grounded && thr > 0 && brk > 0 && Math.abs(vf) < 3;
  v.spool = tn.turbo ? clamp((v.spool || 0) + (thr && grounded ? dt * 1.4 : -dt * 3), 0, 1) : 0;
  const rig = v.trailer ? 0.6 : 1; // a semi pulling its trailer (trailer.js): slower to get going and to stop
  const vmax = topOf(T) * tn.max * (v.trailer ? 0.88 : 1);
  if (v.burnout) vf *= Math.exp(-6 * dt);
  else if (grounded) {
    if (thr > 0) {
      // launch pull, tapering toward the top speed (a reversing car pushed forward gets the full launch, x2.5 as before);
      // tyres already working at the sideways limit have little left to push with (CIRCLE)
      const q = clamp(vf / vmax, 0, 1), u = Math.min(1, Math.abs((v.w || 0) * vf) / (latGOf(T) * G * E.skyGrip));
      vf += accOf(T) * rig * (E.cop ? COP_ACC : 1) * tn.acc * (1 + 0.15 * v.spool) * thr * dt * (vf < 0 ? 2.5 : 1 - TAPER * q * q) * (1 - CIRCLE * u * u) * (boosting ? 1.6 : 1);
    }
    // reverse tops out at 35% of top speed, never over 9 m/s (32 km/h); braking to a stop holds there 0.25 s
    // before reverse takes over, so holding S to stop doesn't roll straight on backwards
    if (brk > 0) {
      if (vf > 0.5) { vf = Math.max(0, vf - brakeOf(T) * (v.trailer ? 0.75 : 1) * tn.brake * brk * dt); v.revHold = 0.25; }
      else if (!thr) {
        if (v.revHold > 0) { v.revHold -= dt; vf = 0; }
        else vf = Math.max(-Math.min(T.max * 0.35, 9), vf - T.acc * 0.7 * dt);
      }
    } else v.revHold = 0;
  }
  // flat tyres: spikes burst all four (v.flat alone); shot ones are v.flats bits FL 1, FR 2, RL 4, RR 8 (carjack.js)
  const nFlat = v.flats ? ((v.flats & 1) + ((v.flats >> 1) & 1) + ((v.flats >> 2) & 1) + ((v.flats >> 3) & 1)) : v.flat ? 4 : 0;
  if (nFlat) { vf = Math.min(vf, topOf(T) * (1 - 0.14 * nFlat)); vr *= 1 + dt * 0.2 * nFlat; }
  const slipA = Math.atan2(vr, Math.abs(vf) + 0.5); // + = sliding to the car's right
  // the sideways limit (m/s²) here and now: weather, the suspension mod, grass
  const lat = latGOf(T) * G * E.skyGrip * tn.grip * (E.cop ? COP_GRIP : 1) * (v.rough && !T.offroad ? 0.8 : 1) * (nFlat ? 1 - 0.12 * nFlat : 1);
  // weight transfer (last step's forward acceleration): braking loads the fronts (turns in better), power unloads them
  const shift = clamp(1 - 0.03 * (v.aLon || 0), 0.85, 1.2);
  // power oversteer: a rear-drive car without traction control on the throttle can turn past the limit (the tail steps out)
  const loose = S.drive === 'rwd' && !S.tc && !T.bike && thr > 0.5 ? thr : 0;
  if (grounded) {
    vf -= vf * ((thr || brk) ? 0.05 : 0.7) * dt; // rolling and air drag; off the throttle the engine brakes it briskly
    if (hb) vf -= vf * 0.5 * dt; // locked rears swing the tail round; the car keeps sliding on
    if (v.rough) vf -= vf * (T.offroad ? 0.25 : 0.9) * dt; // (off-road types: tractors, quads, 4x4s barely notice)
    // sideways tyre force: what kills a slide (a margin over the turning limit, so under it the car goes where it
    // points); it fades a little once the tyres are past the limit, so grip lets go gradually. The handbrake keeps
    // its old absolute number.
    const fade = 1 - 0.3 * smooth(0.1, 0.45, Math.abs(slipA));
    let cap = lat * 1.6 * fade;
    if (hb) cap = T.grip * E.skyGrip * tn.grip * F.grip * 5.5 * 0.15 * fade * (v.rough && !T.offroad ? 0.8 : 1); // rear wheels locked
    else if (thr && Math.abs(slipA) > 0.12) cap *= loose ? F.loose * 0.75 : F.loose; // power keeps a slide going
    const cut = Math.min(Math.abs(vr), cap * dt);
    vr -= Math.sign(vr) * cut;
    vf -= Math.sign(vf) * cut * 0.12; // scrubbing sideways costs speed
  } else if (upset && !(v.air > 0)) { vf *= Math.exp(-1.6 * dt); vr *= Math.exp(-1.6 * dt); } // grinding along on a side or the roof
  // (an e-bike's assist cuts out at T.max, but it still freewheels faster down a hill)
  const cap = vmax * (boosting ? 1.25 : 1) * (v.rough ? (T.offroad ? 0.9 : 0.5) : 1) * (T.ebike && !thr ? 1.6 : 1);
  if (vf > cap) vf = cap + (vf - cap) * Math.exp(-6 * dt);
  const sp = Math.abs(vf);
  let yaw = 0;
  if (alive && v.burnout) yaw = (inp.steer || 0) * 1.6; // pivot on the front wheels
  else if (alive && grounded) {
    const st = inp.steer || 0, dir = clamp(vf / 1.5, -1, 1);
    // what the steering asks: calmer with speed, and at walking pace no tighter than the wheelbase allows
    let ask = spun ? 0 : Math.abs(st) * T.turn * TURN_K * (1 - 0.12 * Math.min(1, sp / T.max)) * (hb ? 1.6 : 1);
    ask = Math.min(ask, (sp * (T.bike ? BIKE_LOCK : TAN_LOCK)) / S.wb * (hb ? 2.2 : 1));
    // what the tyres can carry: past it the nose runs wide (gently, a soft limit), unless the handbrake's on
    if (!hb && sp > 1) {
      const lim = (lat * STEER_GRIP * shift * (1 + 0.12 * loose)) / sp;
      ask = lim * Math.tanh(ask / lim);
    }
    yaw = Math.sign(st) * ask * dir;
    // countersteer assist pulls the nose back toward where the car is going
    if (vf > 3 && !spun) yaw -= slipA * (hb ? 0.3 : loose ? 1.2 : 1.8);
    // a flat on one side drags the car toward it (+ yaw turns left; the fronts tug harder)
    if (v.flats && Math.abs(vf) > 1.5) { const f = v.flats, pull = ((f & 1) - ((f >> 1) & 1)) * 0.22 + (((f >> 2) & 1) - ((f >> 3) & 1)) * 0.12; yaw += pull * clamp(vf / 10, -1, 1.4); }
  }
  // spin: tires pull the turn rate toward what the steering asks for (heavy vehicles answer slower); a crash can overpower that
  if (grounded || v.burnout) {
    const gripK = spun ? 0.6 : (hb ? 2.5 : T.grip * 2.5 * E.skyGrip) * Math.sqrt(clamp(1.3 / T.mass, 0.35, 1.2));
    v.w = (v.w || 0) + (yaw - (v.w || 0)) * Math.min(1, gripK * dt);
  } else v.w = (v.w || 0) * Math.exp(-(upset ? 2 : 0.6) * dt); // airborne: the spin just dies down
  // a hard turn costs speed: the tyres' cornering drag grows with how close to the limit they work
  if (grounded && !hb && sp > 2) {
    const ay = Math.abs(v.w * vf), u = Math.min(1.5, ay / (lat * STEER_GRIP));
    vf -= Math.sign(vf) * Math.min(sp, CORNER_DRAG * ay * u * u * dt);
  }
  v.aLon = (vf - vf0) / Math.max(dt, 1e-3);
  v.h += v.w * dt;
  v.vx = fx * vf + rx * vr; v.vz = fz * vf + rz * vr;
  v.x += v.vx * dt; v.z += v.vz * dt;
  v.speed = vf;
  v.slip = v.burnout ? 12 : Math.abs(vr) + Math.abs(v.w - yaw) * 2;
  return { vf0, vf, vr, yaw, slipA, thr, brk };
}

// For computer drivers following a street route (police.js, emergency.js): the fastest speed they can carry now and
// still make the turns ahead, from the sideways and braking limits above. path: [[x, z], ...], pi: the point being
// driven at. Returns m/s (Infinity on a straight).
export function cornerSpeed(v, path, pi) {
  const T = v.T;
  if (!path || T.bike) return Infinity;
  const lat = latGOf(T) * G * (v.mode === 'cop' ? COP_GRIP : 1) * 0.9, b = brakeOf(T) * 0.75;
  let want = Infinity, d = 0, px = v.x, pz = v.z;
  for (let j = Math.max(0, pi); j < path.length - 1 && d < 170; j++) {
    d += Math.hypot(path[j][0] - px, path[j][1] - pz); px = path[j][0]; pz = path[j][1];
    let turn = Math.atan2(path[j + 1][0] - px, path[j + 1][1] - pz) - v.h;
    turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (turn < 0.3) continue;
    const vc = Math.sqrt(lat * clamp((16 * Math.PI) / 2 / turn, 9, 120));
    want = Math.min(want, Math.sqrt(vc * vc + 2 * b * Math.max(0, d - 6)));
  }
  return want;
}
