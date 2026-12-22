// Levee Hoops: 45 seconds of set shots. Point left and right, hold for power and let go. The rim slides from side to side
// once the clock is under 25; the last ten seconds count three. Balls fly by src/activities/rolling.js.
import * as THREE from 'three';
import { sfx, hiss, tone } from './core.js';
import { input, hud, wave, rounds, stage } from './world.js';
import { HP, hpBall, hpStep } from '../activities/rolling.js';
import { Batch } from '../matlib.js';

export default function hoops(ctx) {
  const o = ctx.opts, fr = o.fr, g = new THREE.Group(); g.position.set(fr.x, fr.y, fr.z); g.rotation.y = fr.ry; stage.scene().add(g);
  const mk = () => { const b = new Batch(); b.ball(0, 0, 0, HP.R, 'leather', 0xd8682a, { seg: 20, seg2: 14 }); for (const q of [{ rx: Math.PI / 2 }, {}, { ry: Math.PI / 2 }]) b.add(new THREE.TorusGeometry(HP.R * 0.996, HP.R * 0.02, 5, 28), 0, 0, 0, 'rubber', 0x1b120c, q); const m = b.mesh({ object: true }); m.visible = false; g.add(m); return m; };
  const pool = [0, 1, 2, 3, 4].map(() => ({ m: mk(), b: null, scored: false })), hold = mk(), rim = o.live.rims[o.m.i], rim0 = rim?.position.x || 0;
  let T = 0, score = 0, made = 0, shots = 0, st = 'idle', pw = 0, ph = 0, rx = 0, row = 0, warned = 0, net = 0;
  const H = hud(ctx, [['s', 'Score'], ['t', 'Time'], ['r', 'In a row'], ['b', 'Best']]); H.set('b', o.best ?? 0);
  const I = input(ctx, { nudge: 0.9, onPress() { if (!R.on) { if (R.over) R.begin(); return; } if (st === 'aim') { st = 'charge'; ph = 0; } }, onRelease() { if (st === 'charge') { st = 'shoot'; ph = 0.42; } } });
  const R = rounds(ctx, { price: o.price, intro: '45 seconds. Two points a basket, three in the last ten seconds.', keys: 'Aim <kbd>◀</kbd><kbd>▶</kbd> or the mouse &nbsp; hold <kbd>Space</kbd> or the button, let go to shoot', start() { T = 45; score = made = shots = row = 0; warned = 0; st = 'aim'; ctx.say(''); H.big('GO!', 'good', 700); sfx.spin(); } });
  const s = o.stand;
  return {
    key: I.key, keyup: I.keyup,
    frame(dt, t) {
      I.tick(dt); stage.stand(s.x, s.z, s.h, s.y); const ax = I.x * 0.8;
      stage.camTo(fr.pt(0.62, 2.22, 2.35), fr.pt(-0.08, 1.98, -1.5), dt);
      if (R.on && T > 0) { T -= dt; if (T < 10 && !warned) { warned = 1; H.big('3 POINTS', 'good', 900); tone([880, 0, 1100], 0.3, 'square', 0.04); } if (T <= 0) { T = 0; st = 'idle'; } }
      rx += ((R.on && T > 0 && T < 25 ? Math.sin((25 - T) * 1.5) * 0.17 : 0) - rx) * Math.min(1, dt * 8); net = Math.max(0, net - dt * 4); if (rim) { rim.position.x = rim0 + rx * Math.cos(fr.ry); rim.position.z = o.m.z - rx * Math.sin(fr.ry); rim.scale.y = 1; }
      if (st === 'charge') pw = wave(I.t, 0.85); H.power(st === 'charge' ? pw : null, [0.5, 0.62]);
      if (st === 'aim' || st === 'charge') { const n = new THREE.Vector3(ax * 0.42 + 0.0, HP.y + 0.28, HP.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), fr.ry).add(g.position).project(o.camera); H.aim(n.x, -n.y); } else H.aim(null);
      let k = 0; if (st === 'charge') k = 0.42 * Math.min(1, I.t * 3.5); else if (st === 'shoot' || st === 'back') { ph += dt * 1.9; k = Math.min(1, ph); if (st === 'shoot' && ph >= 0.6) { const f = pool.find((p) => !p.b); if (f) { f.b = hpBall(pw + (Math.random() - 0.5) * 0.02, ax + (Math.random() - 0.5) * 0.02); f.scored = false; shots++; hiss(0.12, 0.05, 1400, 700); } st = 'back'; } if (ph >= 1) st = R.on && T > 0 ? 'aim' : 'idle'; }
      stage.pose('hoop', k >= 1 ? 0 : k); hold.visible = st === 'aim' || st === 'charge' || st === 'shoot'; if (hold.visible) { const h = stage.hand(true); if (h) { const l = fr.local(h[0], h[2]); hold.position.set(l[0], h[1] - fr.y + 0.05, l[1] - 0.03); } }
      for (const p of pool) { const b = p.b; p.m.visible = !!b; if (!b) continue; hpStep(b, dt, rx); p.m.position.set(b.x, b.y, b.z); p.m.rotation.x -= dt * 7; for (const [n, v] of b.hits) { if (n === 'rim') { tone(320 + v * 80, 0.1, 'triangle', 0.05 * v); } else if (n === 'board') sfx.thud(); else if (n === 'floor') sfx.ball(0.4 * v); }
        if (b.in && !p.scored) { p.scored = true; const w = T < 10 && R.on ? 3 : 2; score += w; made++; row++; hiss(0.2, 0.09, 3000, 1500); tone([700, 0, 1050], 0.16, 'square', 0.035); H.big(b.rim ? `+${w}` : `SWISH +${w}`, 'good', 700); if (row === 5) H.big('ON FIRE!', 'good', 1000); }
        if (b.done) { if (!p.scored) row = 0; p.b = null; } }
      if (R.on && T <= 0 && !pool.some((p) => p.b)) { const n = Math.round(score * 0.9) + (score >= 40 ? 25 : 0); score >= 24 ? sfx.jackpot() : sfx.win(); H.big(`${score} POINTS`, 'good', 1800); R.end(score, n, `<b>${made}</b> of ${shots} for <b>${score}</b> points.`); }
      H.set('s', score); H.set('t', Math.ceil(T)); H.set('r', row);
    },
    close() { if (R.on && score > 0) o.done(score, Math.round(score * 0.9)); if (rim) { rim.position.x = rim0; rim.position.z = o.m.z; } stage.off('hoop'); stage.scene().remove(g); g.traverse((m) => m.geometry?.dispose()); },
  };
}
