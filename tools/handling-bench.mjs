// Handling bench (node, no browser): drives every wheeled vehicle type through the same tests on flat, endless tarmac
// with src/handling.js driveCore, the exact function vehicles.js stepVehicle runs for anything on wheels (the world
// part of stepVehicle, ground height, walls and the body's lean, is left out). Use it after changing TYPES or
// handling.js, and compare against the targets in docs/handling.md.
//   node tools/handling-bench.mjs [--dt=1/60] [--brakes=0-4] [--engine=0-4] [--json] [type names or indexes, comma separated]
// Columns: 0-60 / 0-100 km/h (s), top speed (km/h, 40 s), braking distance from 100 km/h (or top speed) to a stop,
// turning radius at 15 km/h on full lock (m), the most sideways g at 80 km/h (or 80% of top) on full lock and 60% throttle
// over 2 s and the speed kept after it, a 1 s handbrake turn from 60 km/h (degrees turned, km/h left), reverse top
// speed, and the class band checks from TARGETS below (! = outside its band).
import { readFileSync } from 'fs';
import { driveCore, spec } from '../src/handling.js';

const src = readFileSync(new URL('../src/vehicles.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export const TYPES = ['), src.indexOf('];', src.indexOf('export const TYPES = [')) + 2).replace('export const TYPES =', 'return');
const TYPES = new Function(body)();
const args = process.argv.slice(2), opt = {};
const names = [];
for (const a of args) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) opt[m[1]] = m[2] ?? true; else names.push(...a.split(',')); }
const DT = opt.dt ? Function('return ' + opt.dt)() : 1 / 60;
const lv = (k) => +(opt[k] || 0);
// stock tuneOf() (vehicles.js), with optional mod-shop levels
const TN = { acc: 1 + 0.1 * lv('engine'), max: 1 + 0.05 * lv('engine'), brake: 1 + 0.1 * lv('brakes'), grip: 1, stiff: 1, turbo: false, armor: 1 };
const E = { tn: TN, skyGrip: 1, alive: true, grounded: true, upset: false, boosting: false };
const mk = (T, sp = 0) => ({ T, x: 0, z: 0, h: 0, vx: 0, vz: sp, w: 0, speed: sp, hp: 100, sinkT: 0 });
const step = (v, inp) => driveCore(v, inp, DT, E);

// class bands (docs/handling.md): 0-100 s, stop from 100 km/h m, lateral g at 80 km/h, turning radius m
export const CLASS = (T) => T.ebike || T.farm || T.name === 'ATV' || T.name === 'Go-kart' || T.name === 'Golf cart' || T.name === 'Mini truck' ? 'toy' : T.bike ? 'bike' : T.name === 'Supercar' || T.name === 'Grand tourer' ? 'super'
  : T.name === 'Sports car' || T.name === 'Interceptor' || T.name === 'Sport bike' || T.convertible && T.max >= 38 || T.name === 'Rally car' || T.name === 'Hot hatch' || T.name === 'Electric sedan' || T.name === 'Coupe' || T.name === 'Drift coupe' ? 'sports'
  : T.muscle ? 'muscle' : T.bus || T.cabbed === 'garbage' || T.cabbed === 'fire' ? 'bus'
  : T.monster || T.name === 'Mudcat LTV' ? 'suv' : T.truck || T.cabbed || T.mass >= 2.6 ? 'truck' : T.van || T.limo || T.hearse ? 'van'
  : T.suv || T.pickup || T.monster || T.minivan || T.offroad === true ? 'suv' : T.open || T.max < 25 ? 'toy' : 'car';
export const TARGETS = {
  super:  { z100: [2.0, 3.2], stop: [24, 30], lat: [2.40, 3.63], R: [3.4, 6] },
  sports: { z100: [2.2, 5.0], stop: [25, 33], lat: [2.10, 3.30], R: [3.4, 6] },
  muscle: { z100: [2.4, 5.0], stop: [26, 35], lat: [1.80, 2.80], R: [3.7, 6.5] },
  car:    { z100: [3.6, 9.5], stop: [28, 38], lat: [1.65, 2.64], R: [2.9, 6] },
  suv:    { z100: [3.6, 9.0], stop: [29, 40], lat: [1.50, 2.47], R: [3.7, 7.5] },
  van:    { z100: [5.2, 11.0], stop: [30, 42], lat: [1.35, 2.23], R: [4.0, 9] },
  truck:  { z100: [5.6, 40.0], stop: [34, 55], lat: [1.05, 1.90], R: [4.8, 12] },
  bus:    { z100: [7.2, 60.0], stop: [34, 55], lat: [0.90, 1.65], R: [6.4, 13] },
  bike:   { z100: [1.9, 9.0], stop: [26, 38], lat: [1.80, 3.30], R: [1.2, 4] },
  toy:    { z100: [0.0, 99.0], stop: [0, 99], lat: [0.90, 3.30], R: [1.2, 6] },
};

function run(T) {
  const R = { t: T.name, cls: CLASS(T) };
  let v = mk(T), t = 0, t100 = 0, t60 = 0, top = 0;
  for (let i = 0; i < 40 / DT; i++) { step(v, { throttle: 1 }); t += DT; top = Math.max(top, v.speed); if (!t60 && v.speed >= 16.67) t60 = t; if (!t100 && v.speed >= 27.78) t100 = t; }
  Object.assign(R, { t60: +t60.toFixed(2), t100: +t100.toFixed(2), top: Math.round(top * 3.6) });
  const s0 = Math.min(27.78, top); v = mk(T, s0); let n = 0, z0 = v.z;
  while (v.speed > 0.05 && n < 30 / DT) { step(v, { brake: 1 }); n++; }
  R.stopFrom = Math.round(s0 * 3.6); R.stop = +(v.z - z0).toFixed(1);
  // turning circle at ~15 km/h, full lock
  v = mk(T); for (let i = 0; i < 8 / DT; i++) step(v, { throttle: v.speed < 4.17 ? 1 : 0, steer: 1 });
  R.turnR = +(Math.abs(v.speed) / Math.max(1e-3, Math.abs(v.w))).toFixed(1);
  // cornering at 80 km/h (or 80% of top), full lock, 60% throttle for 2 s
  const s1 = Math.min(22.22, top * 0.8); v = mk(T, s1); let maxA = 0;
  for (let i = 0; i < 2 / DT; i++) { step(v, { throttle: 0.6, steer: 1 }); maxA = Math.max(maxA, Math.abs(v.speed * v.w)); }
  R.latG = +(maxA / 9.8).toFixed(2); R.kept = Math.round(100 * Math.hypot(v.vx, v.vz) / s1);
  // handbrake turn from 60 km/h
  v = mk(T, 16.67); const h0 = v.h;
  for (let i = 0; i < 1 / DT; i++) step(v, { steer: 1, handbrake: true });
  R.hbTurn = Math.round((v.h - h0) * 57.3); R.hbKmh = Math.round(Math.hypot(v.vx, v.vz) * 3.6);
  // reverse
  v = mk(T); let rmin = 0; for (let i = 0; i < 10 / DT; i++) { step(v, { brake: 1 }); rmin = Math.min(rmin, v.speed); }
  R.rev = Math.round(rmin * 3.6);
  // band checks (0-100 only for things that reach 100 km/h)
  const B = TARGETS[R.cls], out = [];
  const chk = (k, x) => { if (x && (x < B[k][0] || x > B[k][1])) out.push(k); };
  if (R.t100) chk('z100', R.t100); if (R.stopFrom >= 100) chk('stop', R.stop); chk('lat', R.latG); chk('R', R.turnR);
  R.off = out.join(',');
  return R;
}

const wheeled = TYPES.map((T, i) => [T, i]).filter(([T]) => !T.boat && !T.heli && !T.plane && !T.tank);
const rows = [];
for (const [T, i] of wheeled) {
  if (names.length && !names.includes(String(i)) && !names.includes(T.name)) continue;
  rows.push({ i, ...run(T), gears: spec(T).gears });
}
if (opt.json) console.log(JSON.stringify(rows));
else {
  const pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n);
  console.log(pad('#', 3) + pad('type', 17) + pad('class', 7) + lp('0-60', 6) + lp('0-100', 7) + lp('top', 5) + lp('stop', 12) + lp('turnR', 7) + lp('latG', 6) + lp('kept', 6) + lp('hb°', 5) + lp('hbKmh', 6) + lp('rev', 5) + '  off-band');
  for (const r of rows) console.log(pad(r.i, 3) + pad(r.t, 17) + pad(r.cls, 7) + lp(r.t60, 6) + lp(r.t100 || '-', 7) + lp(r.top, 5) + lp(r.stop + 'm/' + r.stopFrom, 12) + lp(r.turnR, 7) + lp(r.latG, 6) + lp(r.kept + '%', 6) + lp(r.hbTurn, 5) + lp(r.hbKmh, 6) + lp(r.rev, 5) + '  ' + (r.off ? '! ' + r.off : ''));
}
