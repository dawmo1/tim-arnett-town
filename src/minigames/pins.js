// Bowling's physics: the ball's run down an oiled lane (how much it hooks, the gutters) and what it does to the ten pins,
// which are real rigid bodies (the ragdolls' engine, vendor/rapier.js) with a pin's own shape, weight and balance. Nothing
// here draws or knows the game: minigames/bowling.js shows it, selftest-style checks run it under node.
// Lane coordinates (m): x across (0 = the middle board, + to the bowler's right), y up from the lane's top, z down the
// lane (0 = the foul line, LANE = the head pin).
export const LANE = 18.29, HALF = 0.527, BALL_R = 0.1085, GUT_W = 0.235, GUT_D = 0.075, DECK_END = 19.4;
const OIL = 12.2, MU_OIL = 0.012, MU_DRY = 0.125, G = 9.81; // (the oil stops about 40 ft down: that's where a ball bites)
export const PIN_H = 0.381, PIN_PROFILE = [[0.001, 0], [0.0255, 0], [0.0286, 0.004], [0.0305, 0.02], [0.039, 0.05], [0.0535, 0.086], [0.0605, 0.114], [0.058, 0.145], [0.047, 0.185], [0.0325, 0.222], [0.0243, 0.252], [0.0228, 0.274], [0.0262, 0.305], [0.0318, 0.337], [0.0305, 0.36], [0.019, 0.377], [0.001, 0.381]];
export const SPOTS = (() => { const out = [], d = 0.3048; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) out.push({ x: (i - row / 2) * d, z: LANE + row * d * 0.866 }); return out; })();

// The ball on the lane. shot: { x (where it's laid down), ang (radians, + right), v (m/s), hook (-1..1, + curls right) }
export function launch(shot) { return { x: shot.x, z: 0, y: BALL_R, vx: Math.sin(shot.ang) * shot.v, vz: Math.cos(shot.ang) * shot.v, hook: shot.hook, gut: 0, roll: 0, v0: shot.v }; }
export function rollStep(b, dt) {
  if (!b.gut) {
    const mu = b.z < OIL ? MU_OIL : MU_DRY, a = b.hook * mu * G * 0.8;
    b.vx += a * dt; b.vz -= (b.z < OIL ? 0.12 : 0.55) * dt;
    if (Math.abs(b.x) > HALF) { b.gut = Math.sign(b.x); b.vx *= 0.15; b.vz *= 0.82; b.dropT = 0; }
  } else { // down in the gutter: settles into its middle and rolls on to the pit
    const gx = b.gut * (HALF + GUT_W / 2); b.vx += (gx - b.x) * 90 * dt - b.vx * 9 * dt; b.y += (BALL_R - GUT_D - b.y) * Math.min(1, dt * 14);
  }
  b.x += b.vx * dt; b.z += b.vz * dt; b.roll += (b.vz / BALL_R) * dt;
  return b;
}
// where a shot would cross the pins (for a rival's aim, and the check)
export function trace(shot) { const b = launch(shot); let n = 0; while (b.z < LANE - BALL_R - 0.05 && !b.gut && n++ < 2000) rollStep(b, 1 / 120); return b; }

let RAPIER = null, loading = null;
// opt.rapier / opt.bytes: a ready engine (the node check)
export function loadPhysics(opt = {}) {
  if (RAPIER) return Promise.resolve(RAPIER);
  return (loading ||= (async () => { const m = opt.mod || (await import('../ragdoll.js')).rapier; const R = opt.mod ? m : await m(); if (!R) { loading = null; throw new Error('no physics'); } return (RAPIER = R); })());
}
// The pin deck: its own small world, so nothing in the street's physics is touched.
export class Deck {
  constructor() {
    const R = RAPIER; this.w = new R.World({ x: 0, y: -G, z: 0 }); this.w.timestep = 1 / 240; this.pins = []; this.ball = null; this.hits = []; this.t = 0; this.acc = 0;
    const F = (hx, hy, hz, x, y, z, f = 0.35, e = 0.3) => this.w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(f).setRestitution(e));
    F(HALF, 0.1, 1.75, 0, -0.1, DECK_END - 1.75, 0.28, 0.1); // the deck
    for (const s of [-1, 1]) { F(GUT_W / 2, 0.05, 2.2, s * (HALF + GUT_W / 2), -GUT_D - 0.05, DECK_END - 1.6); F(0.05, 0.6, 2.2, s * (HALF + GUT_W + 0.05), 0.4, DECK_END - 1.6, 0.3, 0.62); } // the gutters, the kickbacks (lively: pins come back off them)
    F(1.2, 0.05, 0.8, 0, -0.35, DECK_END + 0.8, 0.9, 0); F(1.2, 0.9, 0.06, 0, 0.5, DECK_END + 0.95, 0.9, 0.02); // the pit, its curtain
    F(1.2, 0.05, 2.2, 0, 1.25, DECK_END - 1.2, 0.5, 0.1);
  }
  // put pins up: which = the numbers (0-9) to stand
  rack(which = SPOTS.map((_, i) => i)) {
    const R = RAPIER; for (const p of this.pins) this.w.removeRigidBody(p.b); this.pins = [];
    for (const i of which) {
      const s = SPOTS[i], b = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(s.x + (Math.random() - 0.5) * 0.006, 0.0006, s.z + (Math.random() - 0.5) * 0.006).setLinearDamping(0.05).setAngularDamping(0.25).setCcdEnabled(true));
      const add = (c, m) => this.w.createCollider(c.setMass(m).setFriction(0.32).setRestitution(0.5), b);
      add(R.ColliderDesc.cylinder(0.03, 0.0285).setTranslation(0, 0.03, 0), 0.34); add(R.ColliderDesc.cylinder(0.018, 0.047).setTranslation(0, 0.076, 0), 0.22); add(R.ColliderDesc.ball(0.0603).setTranslation(0, 0.117, 0), 0.62); add(R.ColliderDesc.cylinder(0.05, 0.029).setTranslation(0, 0.215, 0), 0.2); add(R.ColliderDesc.capsule(0.03, 0.0315).setTranslation(0, 0.318, 0), 0.15);
      this.pins.push({ i, b, down: false });
    }
  }
  throwBall(b) { // hand the rolling ball over
    const R = RAPIER; if (this.ball) this.w.removeRigidBody(this.ball); const s = b.spin ?? 1;
    this.ball = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(b.x, b.y, b.z).setLinvel(b.vx, 0, b.vz).setAngvel({ x: (b.vz / BALL_R) * s, y: b.hook * 9, z: -b.vx / BALL_R - b.hook * 5 }).setCcdEnabled(true));
    this.w.createCollider(R.ColliderDesc.ball(BALL_R).setMass(6.8).setFriction(0.12).setRestitution(0.35), this.ball); this.t = 0;
  }
  clearBall() { if (this.ball) this.w.removeRigidBody(this.ball); this.ball = null; }
  // advance; hits = [{ x, v }] knocks this step, for the sound
  step(dt) {
    this.hits.length = 0; this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= 1 / 240) {
      this.acc -= 1 / 240; this.t += 1 / 240; for (const p of this.pins) { const v = p.b.linvel(); p.vx = v.x; p.vy = v.y; p.vz = v.z; }
      this.w.step();
      for (const p of this.pins) { const v = p.b.linvel(), d = Math.hypot(v.x - p.vx, v.y - p.vy, v.z - p.vz); if (d > 0.45) this.hits.push({ x: p.b.translation().x, v: d }); }
    }
  }
  // how a pin stands: up.y of its axis, and whether it still counts as standing on the deck
  standing(p) { const q = p.b.rotation(), t = p.b.translation(), uy = 1 - 2 * (q.x * q.x + q.z * q.z); return uy > 0.94 && t.y > -0.04 && t.y < 0.08 && Math.abs(t.x) < HALF + 0.02 && t.z < DECK_END + 0.02; }
  still() { for (const p of this.pins) { const v = p.b.linvel(), a = p.b.angvel(), t = p.b.translation(); if (t.y < -0.2 || t.z > DECK_END) continue; if (Math.hypot(v.x, v.y, v.z) > 0.05 || Math.hypot(a.x, a.y, a.z) > 0.35) return false; } return true; }
  up() { return this.pins.filter((p) => this.standing(p)).map((p) => p.i); }
  free() { this.w.free(); this.w = null; this.pins = []; this.ball = null; }
}
// play a whole ball at once (a rival's turn that's skipped, the check): the pins left standing
export function bowlNow(deck, shot) {
  const b = trace(shot); if (!b.gut) { deck.throwBall(b); let n = 0; while (n++ < 60 * 7) { deck.step(1 / 60); if (n > 90 && deck.still()) break; } deck.clearBall(); } return deck.up();
}
