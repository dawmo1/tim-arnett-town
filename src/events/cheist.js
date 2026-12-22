// The casino heist's setups (cheist.js starts them through biz.js startHeistJob; weight 0, never on their own). Each
// is run by whoever starts it, then written into the crew's plan:
// - cheistcard: the casino's floor manager smokes by his limo 1.2-2.5 km from the casino with a bodyguard. Get close
//   (or start trouble) and he runs for the limo and floors it. His keycard drops when he's beaten, or it's in the limo
//   once it's stopped or wrecked and you get to it. Lose the police and the card's cloned.
// - cheistboat: a speedboat moored off a riverbank with two armed men on the bank. Take it, lose the police, and moor it
//   at the casino's dock (stop close to the marker on the river south of the casino).
// - cheistscout: walk the casino floor and photograph (hold E, looking at it) the two cameras on the north wall, the
//   staff door, a floor guard; then the dock on the river out back. A gun out or trouble inside blows it.
import * as W from '../world.js';
import * as anim from '../anim.js';
import { V } from '../vehicles.js';
import { crime } from '../wanted.js';
import { provoke, dropScripted } from '../npc.js';
import { K, dP, lane, person, pose, live, beaten, car, carGone, drive, mission, dropMarker, goTo, shout, fx, headArrow, dropArrow } from './kit.js';
import { bizJob } from './biz.js';
import { line, aim, clearWp, stars, wrecked, named, finish, end, base, alive, wakeGuards, blown, photos, photoHint } from './heistsetup.js';
import * as H from '../heistcasino.js';
const { DROPS, dockSpot } = H;

const HUE = 0x3fd08a;
// lose the police, then it counts (a line once, the job's own line back after)
function noStars(ev) {
  if (stars() === 0) return true;
  if (!ev.toldStars) { ev.toldStars = true; mission(ev, 'Lose the *police* first.', 5); setTimeout(() => { if (!ev.done) mission(ev, ev.line, 0); ev.toldStars = false; }, 5200); }
  return false;
}
// a kerb 1.2-2.5 km from the casino (not on Arsenal Island: lane() skips W.noGo ground)
function farLane() {
  for (let i = 0; i < 8; i++) { const l = lane(1200, 2500, H.CASINO); if (l) return l; }
  return lane(600, 1500, H.CASINO);
}
// a riverbank spot with the water beside it: the land point and a mooring a few metres out
function bank(i) {
  const d = DROPS[i % DROPS.length], wet = (x, z) => W.terrainHeight(x, z) <= W.WATER_Y + 0.05;
  let best = null;
  for (let a = 0; a < 16 && !best; a++) { const h = (a / 16) * Math.PI * 2; for (let r = 4; r < 40; r += 2) { const x = d.x + Math.sin(h) * r, z = d.z + Math.cos(h) * r; if (wet(x, z) && wet(x + Math.sin(h) * 6, z + Math.cos(h) * 6)) { best = { x: x + Math.sin(h) * 6, z: z + Math.cos(h) * 6, h }; break; } } }
  return { land: { x: d.x, z: d.z }, boat: best || { x: d.x, z: d.z + 20, h: 0 }, name: d.n };
}

export default [
  {
    id: 'cheistcard', theme: 'heist', name: 'Casino setup: the keycard', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hccard') return false;
      const l = farLane(); if (!l) return false;
      base(ev, J, 'The keycard', HUE); ev.x = l.kx; ev.z = l.kz;
      ev.v = car(ev, V.LIMO, l.kx, l.kz, l.h, 0x0c0d0f); ev.v.mission = true;
      const sx = Math.cos(l.h), sz = -Math.sin(l.h); // (the kerb side)
      ev.boss = person(ev, 'suit', l.kx + sx * 2.2, l.kz + sz * 2.2, l.h + Math.PI / 2); ev.boss.name = 'Floor manager'; ev.boss.hp0 = ev.boss.hp; pose(ev.boss, { smoke: true });
      ev.guard = person(ev, 'crook', l.kx + sx * 2.4 + Math.sin(l.h) * 2.2, l.kz + sz * 2.4 + Math.cos(l.h) * 2.2, l.h - Math.PI / 2); ev.guard.temper = 'gunman'; ev.guard.hp0 = ev.guard.hp; pose(ev.guard, {});
      ev.arrow = headArrow(ev, ev.boss, HUE, 1.2);
      line(ev, `Find the Lucky Arnett's *floor manager* by his limo on *${named(l.kx, l.kz)}* and take his keycard. He has a bodyguard.`); aim(ev, ev.boss, 'Floor manager', false, false);
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      const b = ev.boss, v = ev.v;
      // the card: off him once he's down, or in the limo once it's stopped / wrecked and you reach it
      if (!ev.card) {
        if (!ev.run && (dP(b.x, b.z) < 20 || beaten(ev.guard) || ev.guard.hp < ev.guard.hp0 || b.hp < b.hp0)) {
          ev.run = true; if (live(ev.guard)) { shout(ev.guard, ['Back off!', 'Mr. Pell, get in the car!', 'Not another step!']); provoke(ev.guard); }
          shout(b, ['Oh no. No no no.', 'Not today!', 'Drive! DRIVE!']);
        }
        if (ev.run && !ev.inCar && live(b) && !beaten(b)) { if (goTo(b, v.x, v.z, 6.0, dt, 1.6) < 1.7 && !wrecked(v)) { dropScripted(b); ev.inCar = true; dropArrow(ev.arrow); ev.arrow = null; if (!drive(v, 400)) ev.stuck = true; line(ev, 'He\'s getting away in the *limo*! Stop it: run it off the road, or wreck it.'); aim(ev, v, 'Limo', true); } }
        if (!ev.inCar && beaten(b)) { ev.drop = { x: b.x, z: b.z }; }
        if (ev.inCar && (wrecked(v) || carGone(v) || Math.abs(v.speed || 0) < 1 && ev.t > 3 && dP(v.x, v.z) < 12)) { if (!ev.drop) ev.drop = { x: v.x, z: v.z }; }
        if (ev.drop && !ev.dropShown) { ev.dropShown = true; line(ev, 'Grab the *keycard*.'); aim(ev, ev.drop, 'Keycard', false); }
        if (ev.drop && K.P.foot && dP(ev.drop.x, ev.drop.z) < 2.4) { ev.card = true; anim.gest('pick'); fx.soundClick?.(); crime('assault', ev.drop.x, 0, ev.drop.z); line(ev, 'You have the keycard. *Lose the police* and it\'s cloned.'); for (const m of [...ev.marks]) dropMarker(ev, m); ev.aim = null; clearWp(ev); }
        if (ev.inCar && !ev.drop && dP(v.x, v.z) > 700) { finish(ev, false, 'The floor manager got away. Setup failed.'); return; }
        return;
      }
      if (noStars(ev)) finish(ev, true);
    },
  },
  {
    id: 'cheistboat', theme: 'heist', name: 'Casino setup: getaway boat', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hcboat') return false;
      const s = bank(Math.floor(Math.random() * DROPS.length));
      base(ev, J, 'Getaway boat', HUE); ev.x = s.land.x; ev.z = s.land.z; ev.site = s;
      ev.v = car(ev, V.BOAT, s.boat.x, s.boat.z, s.boat.h, 0x0e3326); ev.v.y = W.WATER_Y - 0.35; ev.v.mission = true; // (afloat: a boat placed by its ground height sits on the riverbed)
      ev.guards = [];
      for (let i = 0; i < 2; i++) { const w = person(ev, 'crook', s.land.x + (i ? 2.2 : -2.2), s.land.z + (i ? 1 : -1), s.boat.h + Math.PI); w.temper = 'gunman'; w.hp0 = w.hp; pose(w, { smoke: i === 0 }); ev.guards.push(w); }
      ev.dock = dockSpot();
      line(ev, `Steal the *speedboat* moored off *${s.name}*. It's watched.`); aim(ev, ev.v, 'Speedboat', true);
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      const v = ev.v;
      if (carGone(v) || wrecked(v)) { finish(ev, false, 'The speedboat was wrecked. Setup failed.'); return; }
      wakeGuards(ev, ev.x, ev.z, 14, ['Hey! Off the boat!', "That ain't yours!", 'Get him!']);
      if (K.P.veh === v) {
        if (!ev.got) { ev.got = true; crime('steal', v.x, 0, v.z); }
        if (ev.aim?.veh) { line(ev, 'Take the boat to *The Lucky Arnett\'s dock* on the river and moor it there.'); aim(ev, ev.dock, 'Casino dock', false); }
        if (Math.hypot(v.x - ev.dock.x, v.z - ev.dock.z) < 14 && Math.abs(v.speed || 0) < 3 && noStars(ev)) finish(ev, true);
        return;
      }
      if (ev.got && !ev.aim?.veh) { line(ev, 'Get back in the *speedboat*.'); aim(ev, v, 'Speedboat', true); }
      if (ev.got) { ev.offT = dP(v.x, v.z) > 80 ? (ev.offT || 0) + dt : 0; if (ev.offT > 60) finish(ev, false, 'You left the boat behind.'); }
    },
  },
  {
    id: 'cheistscout', theme: 'heist', name: 'Casino setup: case the casino', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hcscout') return false;
      base(ev, J, 'Case the casino', HUE); ev.x = H.CASINO.x; ev.z = H.CASINO.z;
      ev.shots = new Set(); ev.dock = dockSpot();
      line(ev, 'Go to *The Lucky Arnett* in Bettendorf and look around like a gambler. Keep your gun away.'); aim(ev, H.DOOR, 'The Lucky Arnett', false);
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      const hy = H.hallY(), P = K.P, inside = P.foot && H.inHall(P.x, P.z) && Math.abs((P.y ?? hy) - hy) < 3.5;
      const near = dP(H.CASINO.x, H.CASINO.z) < 160;
      if (near && !ev.guard && H.floorBuilt()) { const g = person(ev, 'police', 5852.5, 2, Math.PI); g.name = 'Casino security'; g.floorY = hy; g.y = hy; g.hp0 = g.hp; pose(g, {}, 0); ev.guard = g; }
      if (ev.guard && inside && (K.ctx.armed?.() || beaten(ev.guard) || ev.guard.hp < ev.guard.hp0)) {
        blown(ev, H.CASINO.x, hy, H.CASINO.z, "You blew your cover. The casino's on alert."); return;
      }
      if (ev.guard && live(ev.guard) && ev.guard.mode === 'script') { const b = H.onBeat(H.FLOOR_GUARDS[1], (K.ctx.now?.() ?? Date.now()) / 1000, 7); ev.guard.x = b.x; ev.guard.z = b.z; ev.guard.h = b.h; ev.guard.script.speed = b.walking ? 1.6 : 0; }
      if (!near && !ev.shots.size) return;
      const T = [
        { k: 'cam1', x: H.FLOOR_CAMS[0][0], z: H.FLOOR_CAMS[0][1], y: hy + H.FLOOR_CAMS[0][3], name: 'corner camera', long: 'the camera in the north-west corner', inside: true },
        { k: 'cam2', x: H.FLOOR_CAMS[1][0], z: H.FLOOR_CAMS[1][1], y: hy + H.FLOOR_CAMS[1][3], name: 'north wall camera', long: 'the camera on the north wall', inside: true },
        { k: 'door', x: H.STAFF.x, z: H.HALL.z0 + 0.05, y: hy + 1.3, name: 'staff door', long: 'the staff door and its keycard reader', inside: true },
        { k: 'guard', x: ev.guard?.x ?? 5852.5, z: ev.guard?.z ?? 2, y: hy + 1.4, name: 'floor guard', long: 'a floor guard', inside: true },
        { k: 'dock', x: ev.dock.x, z: ev.dock.z, y: W.WATER_Y + 0.5, name: 'dock (the river out back)', long: 'the dock on the river', inside: false },
      ];
      photos(ev, T, dt, inside, { reach: (t) => (t.inside ? 18 : 45), hide: (t) => t.inside && !near, guide(todo, left) {
        const anyIn = todo.some((t) => t.inside);
        line(ev, anyIn ? `Walk the casino floor. Photograph (hold *E*, look at the green arrows): *${left}*.` : `Photograph (hold *E*, look at the green arrow): *${left}*.`);
        aim(ev, anyIn ? H.DOOR : { x: ev.dock.x, z: ev.dock.shore - 6 }, anyIn ? 'The Lucky Arnett' : 'The dock', false, !anyIn || !inside);
      } });
    },
  },
];
export const cscoutHint = () => photoHint('cheistscout'); // the help box while scouting (main.js)
