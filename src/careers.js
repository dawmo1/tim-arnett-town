// Careers you clock into (Phase 10, ACT-23): taxi, tow truck, delivery van and paramedic shifts. A depot (a ring on the
// sidewalk, a blip on the map) hands you the vehicle and starts the shift; J in the right vehicle starts or ends one too
// (events.js toggleJob, the old side-job switch). The jobs themselves are street-event side jobs: 'taxi' and
// 'ambulance' (events/jobs.js), 'towcall' and 'vandrop' (events/careers.js). On a career shift each job pays more the
// longer you stay on: +8% for every job in a row (a failed one halves the streak) and +10% for every 10 minutes on the
// clock, up to x2.5 (kit.js win -> K.payMul). Online only (main.js skips it in story mode; J side jobs still run there).
import * as W from './world.js';
import { V } from './vehicles.js';
import { K } from './events/kit.js';
import { toggleJob, shiftJob } from './events.js';
import { pass } from './airport/security.js';

const JOBS = { taxi: 'Taxi driver', towcall: 'Tow truck driver', vandrop: 'Delivery driver', ambulance: 'Paramedic', aircargo: 'Freight pilot', charter: 'Charter pilot', ramp: 'Ramp agent' };
// depots: a rough spot (snapped to the nearest sidewalk once its streets load), the job and the vehicle
export const DEPOTS = [
  { id: 'cab-dav', job: 'taxi', n: 'River Cab Co.', x: 420, z: 240, ti: V.TAXI },
  { id: 'cab-mol', job: 'taxi', n: 'River Cab Co. (Moline)', x: 5120, z: 1720, ti: V.TAXI },
  { id: 'tow-dav', job: 'towcall', n: 'Hook & Haul Towing', x: 1180, z: -520, ti: V.TOW, yard: true },
  { id: 'tow-ri', job: 'towcall', n: 'Hook & Haul Towing (Rock Island)', x: -300, z: 2620, ti: V.TOW, yard: true },
  { id: 'parcel-bett', job: 'vandrop', n: 'Parcel Pilot depot', x: 4300, z: -3600, ti: V.PARCEL },
  { id: 'parcel-ri', job: 'vandrop', n: 'Parcel Pilot depot (Milan)', x: -2300, z: 5600, ti: V.PARCEL },
  { id: 'ems-gen', job: 'ambulance', n: 'Genesis Davenport ambulance bay', x: 1859, z: -2130, ti: V.AMBULANCE },
  { id: 'ems-tri', job: 'ambulance', n: 'Trinity Bettendorf ambulance bay', x: 4825, z: -4657, ti: V.AMBULANCE },
  // Quad Cities International: a fixed ring, and where the aircraft or the tug stands (vx, vz, vh)
  { id: 'air-cargo', job: 'aircargo', n: 'Gravy Boat Freight', x: 5806, z: 8926, ti: V.PLANE, fix: true, vx: 5838, vz: 8886, vh: Math.PI, air: true },
  { id: 'air-charter', job: 'charter', n: 'Elevated Aviation', x: 5852, z: 8926, ti: V.BIZJET, fix: true, vx: 5862, vz: 8884, vh: Math.PI, air: true },
  { id: 'air-ramp', job: 'ramp', n: 'QC Ramp Services', x: 6180, z: 7876.5, ti: V.BAGTUG, fix: true, vx: 6196, vz: 7898, vh: -0.9, air: true },
  { id: 'ems-ri', job: 'ambulance', n: 'UnityPoint Trinity ambulance bay', x: 636, z: 4549, ti: V.AMBULANCE },
];
let C = null, career = null, near = null;
const seeded = (k) => { let s = 0; for (const ch of k) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
// the depot's ring: the nearest sidewalk to its rough spot, worked out once its streets are in
function spot(d) {
  if (d.spot) return d.spot;
  if (d.fix) return W.roadsReady(d.x, d.z, 120) ? (d.spot = { x: d.x, z: d.z, h: d.vh }) : null;
  if (!W.roadsReady(d.x, d.z, 120) || !W.nearestEdge(d.x, d.z, 120)) return null;
  const s = W.sidewalkSpot({ x: d.x, z: d.z, r: 40 }, seeded(d.id));
  if (W.noGo(s.x, s.z)) return null;
  d.spot = s; return s;
}
// the tow yard nearest (x, z) (where a towed car goes)
export function yardOf(x, z) {
  let b = null, bd = Infinity;
  for (const d of DEPOTS) { if (!d.yard) continue; const p = d.spot || d, dd = Math.hypot(p.x - x, p.z - z); if (dd < bd) { bd = dd; b = { x: p.x, z: p.z, name: d.n }; } }
  return b;
}

export function initCareers(ctx) {
  C = ctx;
  K.payMul = payMul; K.onJobFail = onFail;
}
function payMul(ev) {
  if (!career || ev.T?.id !== career.job) return 1;
  career.streak++; career.n++;
  const mins = (performance.now() - career.t0) / 60000;
  const m = Math.min(2.5, 1 + 0.08 * (career.streak - 1) + 0.1 * Math.floor(mins / 10));
  if (m > 1.001) setTimeout(() => C.feed(`${JOBS[career?.job] || 'Shift'}: ${career?.streak || 0} in a row · pay x${m.toFixed(2)}`), 1200);
  return m;
}
function onFail(ev) { if (career && ev.T?.id === career.job) career.streak = Math.floor(career.streak / 2); }

export function tick() {
  if (!C) return;
  const j = shiftJob(); pass.job = j === 'aircargo' || j === 'charter' || j === 'ramp';
  if (j && JOBS[j]) { if (!career || career.job !== j) career = { job: j, t0: performance.now(), streak: 0, n: 0 }; }
  else career = null;
  const me = C.me();
  near = null;
  if (me.veh || me.dead || C.room()) return;
  for (const d of DEPOTS) {
    if (Math.abs(d.x - me.x) > 700 || Math.abs(d.z - me.z) > 700) continue;
    const p = spot(d); if (!p) continue;
    if (Math.hypot(p.x - me.x, p.z - me.z) < 2.6) { near = d; break; }
  }
}
export function hint() {
  if (!near) return '';
  return career?.job === near.job ? `Press <kbd>E</kbd> to clock out (${JOBS[near.job]})` : `Press <kbd>E</kbd> to clock in: ${JOBS[near.job]}`;
}
export function use() {
  if (!near) return false;
  const d = near;
  if (career) { toggleJob(); return true; } // (clocking out ends whatever shift was on)
  // the vehicle on the road beside the depot, facing along it
  const q = W.nearestEdge(d.spot.x, d.spot.z, 40);
  const h = q ? q.h : d.spot.h, x = q ? q.x : d.spot.x, z = q ? q.z : d.spot.z;
  if (d.air) pass.until = C.now?.() + 60000 || 0; // (let through the airport's gates)
  const v = d.fix ? C.spawnVeh(d.ti, d.vx, d.vz, d.vh) : C.spawnVeh(d.ti, x, z, h);
  if (!v) { C.flash('No room for the vehicle here'); return true; }
  C.seat(v);
  setTimeout(() => { if (!shiftJob()) toggleJob(); C.announce('CLOCKED IN', `${JOBS[d.job]} · pay grows the longer you stay on`, '#7cf29a'); }, 200);
  return true;
}
export function blips() {
  return DEPOTS.map((d) => ({ x: (d.spot || d).x, z: (d.spot || d).z, type: 'career', name: `${JOBS[d.job]}: ${d.n}` }));
}
