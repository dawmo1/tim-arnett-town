// The player's melee extras (Phase 10, ANI-04), on top of combat.js's combos:
//   - dodge: Space with a direction in a fist fight (a melee weapon out and someone squaring up within 4 m) slips
//     sideways or back 1.4 m; a punch that lands in the first 0.3 s of it misses (npc.js brawl asks dodging()).
//   - counter: attack in the last 0.45 s before a townsperson's punch lands knocks it aside (they reel and lose their
//     turn) and puts a hard right straight back into them.
//   - takedown: crouched, right behind someone who hasn't noticed you (a calm walker, within 1.6 m, their back to you),
//     attack grabs them round the neck and puts them down for a long count (not a kill). On another player it goes through
//     the normal melee `hit` event (capped by hitCap on their side, like any blow) with a knockdown: no instant kill.
// The poses are held actions (anim.js: dodgeL / dodgeR / dodgeB / counter / takedown, people/pose.js actPose), so they
// lock the feet while they play and other players see them through s[21] / s[22] like any action.
let C = null; // main.js context
export function initBrawl(ctx) { C = ctx; }

let D = null; // the move playing: { n, t, dur, vx, vz, f?, w?, r?, landed }
export const active = () => !!D;
export const dodging = () => !!D && D.n.startsWith('dodge') && D.t < 0.3;

// Space pressed: a dodge instead of a jump? fwd / side: the move keys (camera-relative vectors given in world space)
export function tryDodge(mx, mz) {
  if (D || !C.canFight()) return false;
  const foe = C.foeNear(4);
  if (!foe) return false;
  const me = C.me(), fx = Math.sin(me.h), fz = Math.cos(me.h), lx = Math.cos(me.h), lz = -Math.sin(me.h);
  let ml = Math.hypot(mx, mz), n = 'dodgeB', dx = -fx, dz = -fz;
  if (ml > 0.1) {
    mx /= ml; mz /= ml;
    const side = mx * lx + mz * lz, fwd = mx * fx + mz * fz;
    if (Math.abs(side) > 0.45) { n = side > 0 ? 'dodgeL' : 'dodgeR'; dx = lx * Math.sign(side); dz = lz * Math.sign(side); }
    else if (fwd > 0.45) return false; // (forward is a jump at them, not a dodge)
  }
  D = { n, t: 0, dur: 0.38, vx: dx * 1.4 / 0.38, vz: dz * 1.4 / 0.38 };
  C.play(n, D.dur);
  return true;
}
// Attack pressed: a counter or a takedown first; false = a normal combo press
export function tryAttack() {
  if (D || !C.canFight()) return false;
  const me = C.me();
  // the counter: a punch about to land on us
  const inc = C.incoming();
  if (inc && inc.left < 0.45 && inc.left > -0.05 && Math.hypot(inc.f.x - me.x, inc.f.z - me.z) < 2.8) {
    C.counterHit(inc.f);
    me.h = Math.atan2(inc.f.x - me.x, inc.f.z - me.z);
    D = { n: 'counter', t: 0, dur: 0.55, vx: 0, vz: 0, f: inc.f };
    C.play('counter', D.dur);
    return true;
  }
  // the takedown: crouched, behind someone unaware
  if (!me.crouch) return false;
  const t = C.behindTarget(1.6);
  if (!t) return false;
  const th = t.h; // their heading: we end up right behind them, facing the same way
  if (t.walker && !C.grab(t.walker, th)) return false;
  D = { n: 'takedown', t: 0, dur: 1.1, vx: 0, vz: 0, w: t.walker, r: t.remote, h: th, x0: me.x, z0: me.z, tx: t.x - Math.sin(th) * 0.55, tz: t.z - Math.cos(th) * 0.55 };
  me.crouch = false;
  C.play('takedown', D.dur);
  return true;
}
// each frame (before the feet move): carries the dodge, holds a takedown's grip and lands the blows on their frame
export function tickBrawl(dt) {
  if (!D) return;
  const me = C.me();
  D.t += dt;
  if (C.down()) { if (D.w && D.w.mode === 'grabbed') { D.w.mode = 'daze'; D.w.modeT = 0.8; } D = null; return; } // (knocked off it)
  if (D.n.startsWith('dodge')) {
    const e = Math.max(0, 1 - D.t / D.dur) * 1.6;
    C.stepMe(D.vx * e * dt, D.vz * e * dt);
  } else if (D.n === 'counter') {
    if (!D.landed && D.t > D.dur * 0.55) { D.landed = true; C.counterLand(D.f); }
  } else if (D.n === 'takedown') {
    const k = Math.min(1, D.t / 0.3); // step in behind them
    C.placeMe(D.x0 + (D.tx - D.x0) * k, D.z0 + (D.tz - D.z0) * k, D.h);
    if (!D.landed && D.t > D.dur * 0.62) { D.landed = true; C.takedownLand(D); }
  }
  if (D.t >= D.dur) D = null;
}
export function cancelBrawl() { if (D?.w && D.w.mode === 'grabbed') { D.w.mode = 'daze'; D.w.modeT = 0.8; } D = null; }
