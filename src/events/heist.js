// The bank heist's setups (heist.js starts them through biz.js startHeistJob; weight 0, never on their own). Each is
// run by whoever starts it, then written into the crew's plan:
// - heistcar: a black GT parked in a lot 1.2-2.5 km from the bank with three armed minders. Steal it, lose any
//   police, and park it at the lockup a few blocks from the bank.
// - heistdrill: a construction site with four armed security men; the drill's in its crate by the site trailer. Take
//   it (they open fire, someone calls it in: 2 stars), lose the police, bring it to the lockup on foot or in anything.
// - heistscout: walk into the Davenport Bank while it's open and photograph (hold E, looking at it) the two cameras,
//   the guard, the staff door and the power box outside. Draw a gun or start trouble in there and the cover's blown.
// The mission line says what to do, a blip and the GPS point the way (as events/biz.js does for business jobs).
import * as W from '../world.js';
import { V } from '../vehicles.js';
import { crime } from '../wanted.js';
import { provoke } from '../npc.js';
import { K, dP, lane, person, pose, live, beaten, car, carGone, mission, fail, clearMission, marker, dropMarker, prop, PROPS, shout, fx, headArrow, dropArrow } from './kit.js';
import { bizJob, roadLen, MAX_RUN } from './biz.js';
import * as B from '../heistbank.js';

const line = (ev, text) => { ev.line = text; mission(ev, text, 0); };
function aim(ev, target, name, isVeh) {
  for (const m of [...ev.marks]) dropMarker(ev, m);
  ev.aim = { t: target, name, veh: isVeh };
  if (!isVeh && !target.noMark) ev.mark = marker(ev, target.x, target.z, 0xffd23f, 3, 3);
  setWp(ev, target.x, target.z);
}
function setWp(ev, x, z) { if (ev.wp) K.ctx.clearWaypoint?.(ev.wp.x, ev.wp.z); ev.wp = { x, z }; K.ctx.waypoint?.(x, z); }
function clearWp(ev) { if (ev.wp) K.ctx.clearWaypoint?.(ev.wp.x, ev.wp.z); ev.wp = null; }
const blip = (ev) => (ev.aim && !ev.done ? [{ x: ev.aim.t.x, z: ev.aim.t.z, type: ev.aim.veh ? 'mveh' : 'mdrop', name: ev.aim.name }] : []);
const stars = () => K.ctx.stars?.() || 0;
const wrecked = (v) => v.exploded || v.hp <= 0;
const named = (x, z) => { const [area, street] = W.areaAt(x, z); return street ? `${street}, ${area}` : area; };
function finish(ev, ok, text) {
  clearWp(ev); ev.aim = null;
  for (const v of ev.cars) v.mission = false;
  if (ok) { ev.done = true; ev.ok = true; clearMission(ev); } else fail(ev, text);
  if (bizJob.ev === ev) bizJob.ev = null;
  if (!ev.paid) { ev.paid = true; ev.J.done(ok); }
}
function end(ev) { clearWp(ev); for (const v of ev.cars) v.mission = false; if (bizJob.ev === ev) bizJob.ev = null; if (ev.J && !ev.paid) { ev.paid = true; ev.J.done(false); } }
function base(ev, J, label) { ev.J = J; ev.seen = true; ev.seenT = 0; ev.label = label; ev.keepAlive = true; ev.blip = () => blip(ev); bizJob.ev = ev; bizJob.cancel = false; }
// the lockup: a kerb a few blocks from the bank (somewhere the crew keeps things for the job)
function lockup() {
  for (let i = 0; i < 6; i++) { const l = lane(350, 800, B.BANK); if (l) return { x: l.kx, z: l.kz, name: `the lockup on ${named(l.kx, l.kz)}` }; }
  return { x: 360, z: 420, name: 'the lockup' };
}
// a spot 1.2-2.5 km from the bank (and from you, at most MAX_RUN by road to the lockup)
function farSpot(lk) {
  let best = null;
  for (let i = 0; i < 8; i++) {
    const c = lane(1200, 2500, B.BANK);
    if (!c || roadLen(c.kx, c.kz, lk.x, lk.z) > MAX_RUN) continue;
    if (!best || dP(c.kx, c.kz) < dP(best.kx, best.kz)) best = c;
  }
  return best || lane(700, 1600, B.BANK);
}
// common checks each frame; false = over
function alive(ev) {
  if (bizJob.cancel) { bizJob.cancel = false; finish(ev, false, 'Setup called off.'); return false; }
  if (K.P.dead) { finish(ev, false, 'You died. Setup failed.'); return false; }
  return true;
}
// at the lockup with no police on you
function atLockup(ev, x, z, r) {
  if (Math.hypot(x - ev.lock.x, z - ev.lock.z) > r) { ev.toldStars = false; return false; }
  if (stars() > 0) { if (!ev.toldStars) { ev.toldStars = true; mission(ev, 'Lose the *police* first: nobody follows you to the lockup.', 5); setTimeout(() => { if (!ev.done) mission(ev, ev.line, 0); }, 5200); } return false; }
  return true;
}

export default [
  {
    id: 'heistcar', theme: 'heist', name: 'Heist setup: getaway car', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hcar') return false;
      const lk = lockup(), l = farSpot(lk); if (!l) return false;
      base(ev, J, 'Getaway car'); ev.lock = lk; ev.x = l.kx; ev.z = l.kz;
      ev.v = car(ev, V.GT, l.kx, l.kz, l.h, 0x111316); ev.v.mission = true;
      ev.guards = [];
      for (let i = 0; i < 3; i++) {
        const a = l.h + Math.PI / 2 + (i - 1) * 0.9, r = 3.2 + i * 0.6;
        const w = person(ev, 'crook', l.kx + Math.sin(a) * r, l.kz + Math.cos(a) * r, a + Math.PI, null, i === 1 ? 1 : 0);
        w.temper = 'gunman'; w.hp0 = w.hp; pose(w, { smoke: i !== 1 }); ev.guards.push(w);
      }
      line(ev, `Steal the *getaway car* from the lot on *${named(l.kx, l.kz)}*. It's watched.`); aim(ev, ev.v, 'Getaway car', true);
      ev.leg = () => { line(ev, `Bring the car to *${lk.name}*. Keep it in one piece.`); aim(ev, lk, 'Lockup', false); };
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      const v = ev.v;
      if (carGone(v) || wrecked(v)) { finish(ev, false, 'The getaway car was wrecked. Setup failed.'); return; }
      if (!ev.fight && (dP(v.x, v.z) < 13 || ev.guards.some((w) => w.hp < w.hp0 || beaten(w)))) { ev.fight = true; for (const w of ev.guards) if (live(w)) { shout(w, ['Hey! Step away from the car!', "That ain't yours!", 'Get him!']); provoke(w); } }
      if (K.P.veh === v) {
        if (!ev.got) { ev.got = true; crime('steal', v.x, v.y || 0, v.z); }
        if (ev.out) ev.out = false;
        if (ev.line?.indexOf('lockup') < 0 || ev.aim?.veh) ev.leg();
        if (atLockup(ev, v.x, v.z, 10) && Math.abs(v.speed || 0) < 3) finish(ev, true);
        return;
      }
      if (ev.got && !ev.out) { ev.out = true; line(ev, 'Get back in the *getaway car*.'); aim(ev, v, 'Getaway car', true); }
      if (ev.got) { ev.offT = dP(v.x, v.z) > 60 ? (ev.offT || 0) + dt : 0; if (ev.offT > 60 || dP(v.x, v.z) > 500) finish(ev, false, 'You left the getaway car behind.'); }
    },
  },
  {
    id: 'heistdrill', theme: 'heist', name: 'Heist setup: the drill', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hdrill') return false;
      const lk = lockup(), l = farSpot(lk); if (!l) return false;
      base(ev, J, 'The drill'); ev.lock = lk;
      // the site: off the kerb, a work truck, a dumpster, the crate by it, cones; security round it
      const ox = Math.cos(l.h), oz = -Math.sin(l.h), sx = l.kx + ox * 6, sz = l.kz + oz * 6; // (beside the road, away from traffic)
      ev.x = sx; ev.z = sz;
      const truck = car(ev, V.STAKE, l.kx, l.kz, l.h, 0xf2b31b); truck.mission = true;
      const crate = { x: sx + Math.sin(l.h) * 2, z: sz + Math.cos(l.h) * 2 };
      ev.crate = crate;
      prop(ev, PROPS.dumpster, sx - Math.sin(l.h) * 3, sz - Math.cos(l.h) * 3, l.h);
      ev.box = prop(ev, [[0x37474f, 1.2, 0.7, 0.7, 0, 0.35, 0], [0xffb300, 1.22, 0.08, 0.72, 0, 0.6, 0], [0xd32f2f, 0.5, 0.3, 0.3, 0, 0.85, 0]], crate.x, crate.z, l.h); // (the drill's crate)
      ev.guards = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + l.h, r = 6;
        const w = person(ev, i % 2 ? 'hivis' : 'crook', sx + Math.sin(a) * r, sz + Math.cos(a) * r, a + Math.PI);
        w.temper = 'gunman'; w.hp0 = w.hp; pose(w, { smoke: i === 2 }); ev.guards.push(w);
      }
      line(ev, `Take the *vault drill* from the construction site on *${named(sx, sz)}*. Security's armed.`); aim(ev, { ...crate, noMark: true }, 'The drill', false);
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      const c = ev.crate;
      if (!ev.fight && (dP(c.x, c.z) < 14 || ev.guards.some((w) => w.hp < w.hp0 || beaten(w)))) { ev.fight = true; for (const w of ev.guards) if (live(w)) { shout(w, ['Site\'s closed, pal!', 'Hey! Out!', 'Grab him!']); provoke(w); } }
      if (!ev.got) {
        if (K.P.foot && dP(c.x, c.z) < 1.9) {
          ev.got = true; ev.box?.parent?.remove(ev.box);
          crime('tipoff', c.x, 0, c.z); fx.soundClick?.();
          line(ev, `You have the drill. Lose the *police* and bring it to *${ev.lock.name}*.`); aim(ev, ev.lock, 'Lockup', false);
        }
        return;
      }
      const P = K.P;
      if (atLockup(ev, P.x, P.z, 9) && (!P.veh || P.speed < 3)) finish(ev, true);
    },
  },
  {
    id: 'heistscout', theme: 'heist', name: 'Heist setup: scout the bank', weight: 0, variants: [{}], life: 1e9, end,
    start(ev) {
      const J = bizJob.active; if (!J || J.kind !== 'hscout') return false;
      base(ev, J, 'Scout the bank'); ev.x = B.BANK.x; ev.z = B.BANK.z;
      ev.shots = new Set();
      line(ev, 'Go to the *Davenport Bank* on 3rd St and look around. Keep your gun away.'); aim(ev, B.DOOR, 'Davenport Bank', false);
      return true;
    },
    update(ev, dt) {
      if (!alive(ev)) return;
      K.ctx.heistNeed?.();
      const hy = B.hallY(), P = K.P, inside = P.foot && B.inHall(P.x, P.z);
      const near = dP(B.BANK.x, B.BANK.z) < 120;
      // the bank open for business: a guard by the door, two tellers, a customer
      if (near && !ev.staff && B.hallBuilt()) {
        ev.staff = [];
        const g = person(ev, 'police', 147.2, 146.6, Math.PI * 0.85); g.name = 'Bank guard'; ev.guard = g; ev.staff.push(g);
        for (const [x, z, h, r] of [[129.2, 153.5, Math.PI / 2, 'cashier'], [129.2, 158.6, Math.PI / 2, 'cashier'], [132.6, 158.4, -Math.PI / 2, 'suit']]) ev.staff.push(person(ev, r, x, z, h));
        for (const w of ev.staff) { w.floorY = hy; w.y = hy; w.hp0 = w.hp; pose(w, {}, 0); }
      }
      // blown: a gun out, or anyone hurt in there
      if (ev.staff && (inside || dP(B.BANK.x, B.BANK.z) < 20) && (K.ctx.armed?.() || ev.staff.some((w) => beaten(w) || w.hp < w.hp0))) {
        if (live(ev.guard)) { ev.guard.temper = 'gunman'; provoke(ev.guard); shout(ev.guard, ['Drop it!', 'Gun! GUN!']); }
        crime('tipoff', B.BANK.x, hy, B.BANK.z);
        finish(ev, false, 'You blew your cover. The bank\'s on alert.'); return;
      }
      if (!near) return;
      // what's left to photograph
      let T = [
        { k: 'cam1', x: B.HALL_CAMS[0][0], z: B.HALL_CAMS[0][1], y: hy + B.HALL_CAMS[0][3], name: 'door camera', long: 'the security camera by the door', inside: true },
        { k: 'cam2', x: B.HALL_CAMS[1][0], z: B.HALL_CAMS[1][1], y: hy + B.HALL_CAMS[1][3], name: 'back camera', long: 'the security camera at the back', inside: true },
        { k: 'guard', x: ev.guard?.x ?? 147, z: ev.guard?.z ?? 146.6, y: hy + 1.4, name: 'guard', long: 'the guard', inside: true },
        { k: 'door', x: B.STAIRS.x, z: B.HALL.z1 - 0.1, y: hy + 1.3, name: 'staff door', long: 'the staff door', inside: true },
        { k: 'power', x: B.POWER.x + 0.3, z: B.POWER.z, y: W.groundHeight(B.POWER_AT.x, B.POWER_AT.z) + 1.1, name: 'power box (Main St wall)', long: 'the power box on the Main St wall', inside: false },
      ];
      // a yellow arrow over each thing still to photograph (the cameras and the staff door are easy to miss)
      ev.arrows ||= {};
      for (const t of T) {
        const m = ev.arrows[t.k], done = ev.shots.has(t.k);
        if (done) { if (m) { dropArrow(m); ev.arrows[t.k] = null; } continue; }
        const o = t.k === 'guard' && live(ev.guard) ? ev.guard : { x: t.x, z: t.z, y: t.y - 2.25 + 0.7 };
        if (!m) ev.arrows[t.k] = headArrow(ev, o, 0xffd23f, t.k === 'guard' ? 1.3 : 2.2);
        else if (o === ev.guard || m.userData.w === ev.guard) m.userData.w = o; else Object.assign(m.userData.w, o);
      }
      T = T.filter((t) => !ev.shots.has(t.k));
      if (!T.length) { finish(ev, true); return; }
      const left = T.map((t) => t.name).join(', ');
      if (ev.left !== left) { ev.left = left; line(ev, T.some((t) => t.inside) ? `Walk in the front door. Photograph (hold *E*, look at the yellow arrows): *${left}*.` : `Photograph (hold *E*, look at the yellow arrow): *${left}*.`); aim(ev, inside || T.some((t) => t.inside) ? B.DOOR : B.POWER_AT, inside ? 'Davenport Bank' : T[0].inside ? 'Davenport Bank' : 'Power box', false); }
      // looking at one, close enough
      const cam = K.cam; let at = null;
      if (cam && P.foot) for (const t of T) {
        if (t.inside !== inside) continue;
        const d = Math.hypot(t.x - P.x, t.z - P.z); if (d > 16 || d < 1) continue;
        const dx = t.x - cam.x, dz = t.z - cam.z, L = Math.hypot(dx, dz) || 1;
        if ((dx * cam.fx + dz * cam.fz) / L > 0.95) { at = t; break; }
      }
      ev.at = at;
      const eDown = !!K.ctx.key?.('KeyE');
      if (!eDown) ev.needUp = false; // (one photo per press: let go of E for the next)
      ev.hold = at && eDown && !ev.needUp ? (ev.hold || 0) + dt : 0;
      if (at && ev.hold > 1.0) { ev.hold = 0; ev.needUp = true; ev.shots.add(at.k); fx.soundClick?.(); K.ctx.flash?.(); K.ctx.feed?.(`Photo taken: ${at.long}`); }
    },
  },
];
// the help box while scouting (main.js)
export function scoutHint() {
  const ev = bizJob.ev; if (!ev || ev.id !== 'heistscout' || ev.done || !ev.at) return '';
  return ev.needUp ? '' : ev.hold > 0 ? `Taking the photo... ${Math.min(100, Math.round(ev.hold * 100))}%` : `Hold <kbd>E</kbd> to photograph ${ev.at.long}`;
}

