// Alley Roll (skee-ball) on the arcade's own alleys: nine balls up the lane and over the hump into the rings. Point left
// and right, hold for power and let go; the ball rolls by src/activities/rolling.js.
import * as THREE from 'three';
import { sfx } from './core.js';
import { input, hud, wave, rounds, stage, hiss, tone } from './world.js';
import { SK, skBall, skStep } from '../activities/rolling.js';
import { surf } from '../matlib.js';

const BALLS = 9;
export default function skee(ctx) {
  const o = ctx.opts, fr = o.fr, g = new THREE.Group(); g.position.copy(new THREE.Vector3(fr.x, fr.y, fr.z)); g.rotation.y = fr.ry; stage.scene().add(g);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(SK.R, 20, 14), surf('wood', { color: 0xe0b070, object: true })), line = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.75, depthWrite: false })); g.add(ball, line); ball.visible = line.visible = false;
  const led = document.createElement('canvas'); led.width = 256; led.height = 40; const lt = new THREE.CanvasTexture(led); lt.colorSpace = THREE.SRGBColorSpace; const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.115), new THREE.MeshBasicMaterial({ map: lt })); lm.position.set(0, 2.31, -0.978); g.add(lm);
  let left = 0, score = 0, st = 'idle', ph = 0, pw = 0, b = null, shake = 0, last = '', run = 0;
  const show = () => { const t = `SCORE ${String(score).padStart(3, '0')}  BALL ${left}`; if (t === last) return; last = t; const c = led.getContext('2d'); c.fillStyle = '#0a0406'; c.fillRect(0, 0, 256, 40); c.font = '900 27px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff5a2a'; c.fillText(t, 128, 22, 250); lt.needsUpdate = true; };
  const H = hud(ctx, [['s', 'Score'], ['b', 'Balls'], ['t', 'Best']]); H.set('t', o.best ?? 0); show();
  const I = input(ctx, { nudge: 0.8, onPress() { if (!R.on) { if (R.over) R.begin(); return; } if (st === 'aim') { st = 'charge'; ph = 0; } }, onRelease() { if (st === 'charge') { st = 'swing'; ph = 0.45; } } });
  const R = rounds(ctx, { price: o.price, intro: 'Nine balls. The 100s are the two small rings in the top corners.', keys: 'Aim <kbd>◀</kbd><kbd>▶</kbd> or the mouse &nbsp; hold <kbd>Space</kbd> or the button, let go to roll', start() { left = BALLS; score = 0; run = 0; next(); } });
  function next() { if (!left) { st = 'idle'; const n = Math.round(score / 11) + (score >= 400 ? 40 : score >= 300 ? 15 : 0); score >= 300 ? sfx.jackpot() : sfx.win(); H.big(`${score}`, 'good', 1800); R.end(score, n, `You scored <b>${score}</b>.`); return; } st = 'aim'; ctx.say(''); show(); }
  const s = o.stand;
  return {
    key: I.key, keyup: I.keyup,
    frame(dt) {
      I.tick(dt); stage.stand(s.x, s.z, s.h, s.y); shake = Math.max(0, shake - dt * 3);
      const ax = I.x, bx = -0.04; stage.camTo(fr.pt(0.44 - ax * 0.03, 1.92, 2.34), fr.pt(-0.02 + ax * 0.03, 0.98 + shake * 0.01, -1.3), dt);
      if (st === 'charge') pw = wave(I.t, 1.05); H.power(st === 'charge' ? pw : null, [0.52, 0.9]);
      line.visible = st === 'aim' || st === 'charge'; if (line.visible) { line.position.set(bx, SK.laneY + 0.006, 1.15); line.scale.z = 1.7; line.rotation.y = -Math.atan2(ax * 0.62, 4.6); }
      let k = 0; if (st === 'charge') k = 0.45 * Math.min(1, I.t * 3); else if (st === 'swing') { ph += dt * 1.5; k = ph; if (ph >= 0.66) { b = skBall(Math.max(0.02, Math.min(1, pw + (Math.random() - 0.5) * 0.03)), ax + (Math.random() - 0.5) * 0.03, bx); st = 'roll'; left--; hiss(0.25, 0.05, 900, 300); } } else if (st === 'roll') { ph += dt * 1.5; k = Math.min(1, ph); }
      stage.pose('skee', k >= 1 ? 0 : k);
      if (st === 'aim' || st === 'charge' || st === 'swing') { ball.visible = true; const h = stage.hand(); if (h) { const l = fr.local(h[0], h[2]); ball.position.set(l[0], h[1] - fr.y - 0.05, l[1]); } }
      if (st === 'roll' && b) {
        skStep(b, dt); ball.position.set(b.x, b.y, b.z); ball.rotation.x -= Math.abs(b.vz) * dt / SK.R; for (const [n, v] of b.hits) { if (n === 'hop') hiss(0.12, 0.08, 500, 200); else if (n === 'pot') sfx.pocket(); else if (n === 'thud') sfx.thud(); else sfx.ball(0.25 * v); } if (b.m === 'lane') { run -= dt; if (run <= 0) { run = 0.07; hiss(0.09, 0.02, 420, 90); } }
        if (b.pts !== null) { ball.visible = false; score += b.pts; const p = b.pts; if (p === 100) { sfx.jackpot(); shake = 1; } else if (p >= 40) sfx.win(); else if (p > 10) tone([660, 0, 0, 990], 0.12, 'square', 0.03); else tone(220, 0.15, 'square', 0.03); H.big(b.back ? 'Too soft!' : p === 100 ? '100!' : `+${p}`, p >= 40 ? 'good' : '', 800); st = 'wait'; ph = 0; show(); }
      } else if (st === 'wait') { ph += dt; if (ph > 0.55) next(); }
      H.set('s', score); H.set('b', left);
    },
    close() { if (R.on && score > 0) o.done(score, Math.round(score / 11)); stage.off('skee'); stage.scene().remove(g); for (const m of [ball, line, lm]) m.geometry.dispose(); line.material.dispose(); lm.material.dispose(); lt.dispose(); },
  };
}
