// Handling bench (node, no browser): drives every wheeled vehicle type through the same tests on a flat, endless
// road with src/handling.js and prints the numbers. Use it after changing TYPES or handling.js.
//   node tools/handling-bench.mjs [dt] [type names or indexes, comma separated]
// 0-60 / 0-100 km/h (s), top speed, gear count, braking distance from 100 km/h (or 90% of top), full-lock turn
// (lateral g, % of speed kept), a handbrake drift (peak slip angle, did it spin, slip after letting go), a launch
// (wheelspin), and the same 0-100 at 20 fps to show it doesn't depend on the frame rate.
import { readFileSync } from 'fs';
import { driveStep, spec } from '../src/handling.js';

const src = readFileSync(new URL('../src/vehicles.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export const TYPES = ['), src.indexOf('];', src.indexOf('export const TYPES = [')) + 2).replace('export const TYPES =', 'return');
const TYPES = new Function(body)();
const [dtArg, only] = process.argv.slice(2);
const DT = dtArg ? +dtArg : 1 / 60;
const env = (o = {}) => ({ mu: 1, grip: 1, acc: 1, max: 1, brake: 1, alive: true, cap: 1e9, assist: 0.3, ...o });
const mk = (T, sp = 0) => ({ T, x: 0, z: 0, h: Math.PI / 2, vx: sp, vz: 0, w: 0, speed: sp });
const slipOf = (v) => Math.abs(Math.atan2(v.vx * Math.cos(v.h) - v.vz * Math.sin(v.h), v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h)));
function run(T, dt) {
  const R = { t: T.name }, S = spec(T);
  let v = mk(T), t = 0, t60 = 0, t100 = 0, top = 0, spinMax = 0;
  const E = env({ cap: T.max * 1.0 });
  for (let i = 0; i < 40 / dt; i++) {
    driveStep(v, { throttle: 1 }, dt, E); t += dt; top = Math.max(top, v.speed);
    if (t < 1.5) spinMax = Math.max(spinMax, v.spin || 0);
    if (!t60 && v.speed >= 16.67) t60 = t; if (!t100 && v.speed >= 27.78) t100 = t;
  }
  Object.assign(R, { drive: S.drive, t60: +t60.toFixed(2), t100: +t100.toFixed(2), top: Math.round(top * 3.6), gears: S.gears, launchSpin: +spinMax.toFixed(2) });
  const s0 = Math.min(27.78, top * 0.9); v = mk(T, s0); let n = 0;
  while (v.speed > 0.3 && n < 20 / dt) { driveStep(v, { brake: 1 }, dt, env()); n++; }
  R.brake = Math.round(s0 * 3.6) + 'km/h ' + v.x.toFixed(1) + 'm';
  const s1 = Math.min(20, T.max * 0.8); v = mk(T, s1); let maxG = 0;
  for (let i = 0; i < 3 / dt; i++) { driveStep(v, { throttle: 0.5, steer: 1 }, dt, env()); maxG = Math.max(maxG, Math.abs(v.ay || 0) / 9.8); }
  R.turnG = +maxG.toFixed(2); R.keep = Math.round((Math.hypot(v.vx, v.vz) / s1) * 100) + '%'; R.turnSlip = Math.round(slipOf(v) * 57.3);
  v = mk(T, s1); let maxSlip = 0, spun = false; const h0 = v.h;
  for (let i = 0; i < 4 / dt; i++) {
    const tt = i * dt, inp = tt < 0.7 ? { steer: 1, handbrake: true, throttle: 0.3 } : tt < 1.6 ? { steer: -0.6, throttle: 0.7 } : { steer: 0, throttle: 0.6 };
    driveStep(v, inp, dt, env());
    if (Math.hypot(v.vx, v.vz) > 3) { const a = slipOf(v); maxSlip = Math.max(maxSlip, a); if (a > 2.2) spun = true; }
  }
  Object.assign(R, { drift: Math.round(maxSlip * 57.3), spun, endSlip: Math.round(slipOf(v) * 57.3), turned: Math.round(((v.h - h0) * 180) / Math.PI) });
  // power oversteer: full throttle + full lock from 8 m/s
  v = mk(T, 8); let po = 0;
  for (let i = 0; i < 2.5 / dt; i++) { driveStep(v, { throttle: 1, steer: 1 }, dt, env()); po = Math.max(po, slipOf(v)); }
  R.powerSlide = Math.round(po * 57.3);
  if (T.bike) R.wheelieMax = +(Math.max(0, ...(() => { const out = []; const b = mk(T, 4); for (let i = 0; i < 2 / dt; i++) { driveStep(b, { throttle: 1, nitro: true }, dt, env()); out.push(b.wh || 0); } return out; })())).toFixed(2);
  return R;
}
const wheeled = TYPES.map((T, i) => [T, i]).filter(([T]) => !T.boat && !T.heli && !T.plane && !T.tank);
const pick = only ? only.split(',') : null;
for (const [T, i] of wheeled) {
  if (pick && !pick.includes(String(i)) && !pick.includes(T.name)) continue;
  const R = run(T, DT), slow = run(T, 1 / 20);
  R.t100at20fps = slow.t100; R.brake20 = slow.brake.split(' ')[1];
  console.log(JSON.stringify(R));
}
