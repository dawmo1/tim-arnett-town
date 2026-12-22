// Things that happen in the street (Phase 11.g), made out of the traffic and people already there: buses that pull in at a
// bus stop, let people on and off and drive on; a bump between two cars and their drivers arguing at the kerb; a car
// that quits with steam coming out of the hood; a patrol car pulling someone over. Only whoever runs the crowd here does
// this (you alone, or your group's host): the stopped cars and the people reach the other players like any others.
import { traffic } from './traffic.js';
import { groupsList, putScene, dropScene, board, getOff } from './npc.js';
import { puff } from './vehfx.js';
import * as W from './world.js';
import * as fx from './sound.js';

const jobs = []; // { kind, cars, g, t, ... }
let nextT = 60 + Math.random() * 90, busT = 0, steamT = 0;
const calm = (v) => v.mode === 'traffic' && v.ag && v.ag.phase === 'edge' && !(v.ag.holdT > 0) && !(v.ag.panicT > 0) && !v.jackHold && !v.robKeep && !v.sirenOn && v.ag.stopAt === undefined;
const kerb = (e) => e.cls !== 'motor' && e.cls !== 'trunk' && !e.bridge && !e.tunnel;
const along = (v) => (v.ag.dir > 0 ? v.ag.s : v.ag.e.len - v.ag.s); // (its place along the street, a to b)
const sideOf = (v) => (v.ag.dir > 0 ? 1 : -1);
const roomy = (v, m = 22) => v.ag.s > m && v.ag.e.len - v.ag.s > m + 8;
const hold = (v, t, hazard = true) => { v.ag.holdT = t; v.ag.hazard = hazard; };
export const streetJobs = () => jobs;

const START = {
  bender(f) {
    const near = traffic.filter((v) => calm(v) && !v.patrol && !v.T.bus && !v.T.bike && kerb(v.ag.e) && roomy(v) && v.ag.lane === (v.ag.dir > 0 ? v.ag.e.lf : v.ag.e.lb) - 1 && Math.hypot(v.x - f.x, v.z - f.z) < 170);
    for (const a of near) for (const b of near) {
      const d = b.ag.s - a.ag.s; if (a === b || a.ag.e !== b.ag.e || a.ag.dir !== b.ag.dir || a.ag.lane !== b.ag.lane || d < 3 || d > (a.T.len + b.T.len) / 2 + 7) continue;
      const g = putScene('bender', b.ag.e, along(b) - sideOf(b) * (b.T.len / 2 + 0.3), sideOf(b)); if (!g) continue;
      hold(b, 75); a.ag.stopAt = Math.max(a.ag.s, b.ag.s - (a.T.len + b.T.len) / 2 - 0.4); hold(a, 78); fx.soundCrunch(0.45, 0, b.x, b.z); fx.soundHorn(0, a.x, a.z); return { cars: [a, b], g, t: 74 };
    }
    return null;
  },
  stranded(f) {
    const v = traffic.find((o) => calm(o) && !o.patrol && !o.T.bus && !o.T.bike && !o.T.farm && kerb(o.ag.e) && roomy(o) && Math.hypot(o.x - f.x, o.z - f.z) < 200 && Math.hypot(o.x - f.x, o.z - f.z) > 40); if (!v) return null;
    const g = putScene('stranded', v.ag.e, along(v) + sideOf(v) * v.T.len * 0.3, sideOf(v)); if (!g) return null; hold(v, 110); return { cars: [v], g, t: 108, steam: v };
  },
  pulled(f) {
    const cop = traffic.find((o) => calm(o) && o.patrol && kerb(o.ag.e) && Math.hypot(o.x - f.x, o.z - f.z) < 240); if (!cop) return null;
    const v = traffic.find((o) => calm(o) && !o.patrol && !o.T.bus && !o.T.bike && o.ag.e === cop.ag.e && o.ag.dir === cop.ag.dir && o.ag.s - cop.ag.s > 8 && o.ag.s - cop.ag.s < 70 && roomy(o)); if (!v) return null;
    hold(v, 85, true); cop.ag.stopAt = v.ag.s - (v.T.len + cop.T.len) / 2 - 3.5; cop.lightsOnly = true; return { cars: [v, cop], g: null, t: 82, wait: true };
  },
};
const alive = (v) => v.mode === 'traffic' && !!v.ag;
function end(j) {
  dropScene(j.g); for (const v of j.cars) { if (v.lightsOnly) v.lightsOnly = false; if (alive(v)) { v.ag.holdT = Math.min(v.ag.holdT, 0.5 + Math.random() * 1.5); if (!(v.ag.holdT > 0)) v.ag.hazard = false; v.ag.stopAt = undefined; } }
}
// every 0.2 s from npc.js, round each player the crowd is run for. unseen(x, z): nobody's looking there
export function tickStreet(f, dt, unseen) {
  for (let i = jobs.length - 1; i >= 0; i--) {
    const j = jobs[i]; j.t -= dt; const lead = j.cars[0];
    if (j.steam && alive(j.steam) && (steamT -= dt) <= 0) { steamT = 0.25; const v = j.steam, s = Math.sin(v.h), c = Math.cos(v.h), l = v.T.len * 0.36; puff('steam', v.x + s * l, (v.y || 0) + v.T.hgt * 0.62, v.z + c * l, 0, 0.5, 0, 0.5); }
    if (j.wait && alive(j.cars[1]) && j.cars[1].speed < 0.3 && lead.speed < 0.3) { j.wait = false; j.cars[1].ag.holdT = j.t; j.g = putScene('pulled', lead.ag.e, along(lead) + sideOf(lead) * 0.3, sideOf(lead)); }
    // (hit, taken or shot at: the scene's people react by themselves; the cars are ordinary cars again)
    if (j.t <= 0 || j.cars.some((v) => !alive(v) || v.ag.panicT > 0) || (Math.hypot(lead.x - f.x, lead.z - f.z) > 420 && unseen(lead.x, lead.z))) { const spooked = j.t > 0; if (spooked && j.g && !unseen(j.g.x, j.g.z)) { j.g = null; } end(j); jobs.splice(i, 1); }
  }
  if ((nextT -= dt) <= 0) {
    nextT = 8; if (!jobs.length) { const r = Math.random(), k = r < 0.4 ? 'bender' : r < 0.7 ? 'stranded' : 'pulled', j = START[k](f); if (j) { jobs.push({ kind: k, ...j }); nextT = 150 + Math.random() * 240; } }
  }
  buses(dt);
}
function buses(dt) {
  if ((busT -= dt) > 0) return; busT = 0.4;
  for (const v of traffic) {
    if (!v.T.bus || !v.ag) continue; const ag = v.ag;
    if (ag.busG) { // at the stop: the doors sigh, people get on one at a time, a couple get off
      const B = ag.busG; if (ag.phase !== 'edge' || (!(ag.holdT > 0) && ag.stopAt === undefined)) { ag.busG = null; continue; }
      if (!B.at && ag.speed < 0.2 && ag.stopAt - ag.s < 1.2) { B.at = true; ag.holdT = 7.5; ag.hazard = false; fx.soundBus?.(v.x, v.z, true); }
      if (B.at) { if ((B.n = (B.n || 0) + 1) % 3 === 0) { if (!board(B.g)) B.empty = true; } if (B.n === 5 || B.n === 11) { const s = along(v) + sideOf(v) * (B.n === 5 ? 1.5 : -1.5); getOff(ag.e, Math.max(3, Math.min(ag.e.len - 3, s)), sideOf(v)); } if (ag.holdT < 0.6 && !B.off) { B.off = true; fx.soundBus?.(v.x, v.z, false); } }
      continue;
    }
    if (!calm(v)) continue;
    const g = groupsList().find((o) => !o.net && !o.served && o.desc?.role === 'busstop' && o.desc.eid === ag.e.id && o.desc.side === sideOf(v)); if (!g) continue;
    const at = (ag.dir > 0 ? g.desc.s : ag.e.len - g.desc.s) - v.T.len * 0.3, d = at - ag.s; if (d < 18 || d > 90) continue;
    ag.lane = Math.max(0, (ag.dir > 0 ? ag.e.lf : ag.e.lb) - 1); ag.stopAt = at; ag.busG = { g }; g.served = true;
  }
}
