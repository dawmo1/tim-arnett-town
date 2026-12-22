// The arcade cabinets' own video games (src/activities/cabgames.js) on a big screen in a cabinet's bezel.
import { canvas, sfx, tone, hiss } from './core.js';
import * as stage from '../activities/stage.js';
import { rounds } from './world.js';
import { Plow, Rat, title, SW, SH } from '../activities/cabgames.js';

const SND = { plow: () => hiss(0.1, 0.06, 700, 300), splat: () => hiss(0.16, 0.12, 1200, 300), wash: () => hiss(0.5, 0.07, 3000, 1800), pick: () => tone([780, 0, 1170], 0.14, 'square', 0.04), jump: () => tone([300, 0, 620], 0.14, 'square', 0.035), crash: () => { hiss(0.35, 0.18, 400, 100); tone(90, 0.3, 'sawtooth', 0.06); }, honk: () => tone([420, 0, 300], 0.22, 'sawtooth', 0.05), splash: () => hiss(0.4, 0.16, 900, 200), over: () => sfx.lose() };
export default function cabinet(ctx) {
  const o = ctx.opts, k = o.m.k, G = k === 'plow' ? new Plow() : new Rat(), cv = canvas(960, 720, 'mg-cv cab-scr'), g = cv.getContext('2d'); ctx.body.append(cv); ctx.root.classList.add('mg-cab'); const keys = new Set(); let press = false, t = 0, touch = 0, tx = 0;
  const R = rounds(ctx, { price: o.price, intro: k === 'plow' ? 'The mayflies have hatched. Clear the bridge before it gets slick: plow the drifts, miss the stalled cars.' : 'Jump the geese and the gaps, duck the anchors and gulls, eat every cheese curd on the levee.', keys: G.help, start() { G.reset(); press = false; ctx.say(''); sfx.coin(); } });
  const hit = () => { if (!R.on) { if (R.over) R.begin(); return; } press = true; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); touch = 1; mv(e); hit(); }); cv.addEventListener('pointerup', () => { touch = 0; }); const mv = (e) => { const r = cv.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width) * SW; cv.mouse = performance.now(); }; cv.addEventListener('pointermove', mv);
  const s = o.stand, fr = o.fr;
  return {
    key(e) { if (/^(Arrow(Left|Right|Up|Down)|Key[ASDW])$/.test(e.code)) { keys.add(e.code); cv.mouse = 0; if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat && R.on && k === 'rat') press = true; return true; } if (e.code === 'Space' || e.code === 'Enter') { keys.add('Space'); hit(); return true; } return false; }, keyup(e) { keys.delete(e.code); if (e.code === 'Enter') keys.delete('Space'); },
    frame(dt) {
      t += dt; stage.stand(s.x, s.z, s.h, s.y); stage.pose('joystick', 0); stage.camTo(fr.pt(1.15, 1.62, 1.5), fr.pt(0.0, 1.22, 0.3), dt);
      const p = stage.pad(), h = (...a) => a.some((q) => keys.has(q)); let x = (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), y = h('ArrowDown', 'KeyS') ? 1 : 0; if (p) { if (Math.abs(p.lx) > 0.15) x = p.lx; if (p.ly > 0.45) y = 1; } if (k === 'plow' && !x && cv.mouse && performance.now() - cv.mouse < 4000) { const d = tx - G.x; x = Math.abs(d) < 4 ? 0 : Math.max(-1, Math.min(1, d / 26)); }
      if (R.on) { G.step(dt, { x, y, a: press, held: h('Space', 'ArrowUp', 'KeyW') || !!touch }); press = false; for (const n of G.ev) SND[n]?.(); if (G.over) { const n = k === 'plow' ? Math.min(90, Math.round(G.score / 190)) : Math.min(90, Math.round(G.score / 95)); R.end(G.score, Math.max(2, n), `<b>${G.score.toLocaleString('en-US')}</b> points.`); } }
      else if (!R.shown || t < 0.1) { /* the last picture stays up */ }
      g.setTransform(cv.width / SW, 0, 0, cv.height / SH, 0, 0); G.draw(g); if (!R.on) title(g, G.over ? 'GAME OVER' : G.name, G.over ? `${G.score} · PRESS TO PLAY` : 'PRESS TO PLAY', t); g.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < SH; i += 2) g.fillRect(0, i, SW, 0.8);
    },
    close() { if (R.on && G.score > 0) o.done(G.score, Math.min(90, Math.round(G.score / (k === 'plow' ? 190 : 95)))); stage.off('joystick'); },
  };
}
