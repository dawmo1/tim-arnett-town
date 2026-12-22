// Games played on the real thing in the world (skee-ball, hoops, the claw, Whack-A-Carp, mini golf, axe throwing): no
// panel over the picture, just a title strip, tiles and a power bar, with the camera held on the machine (stage.js).
// input(ctx): one way to aim and to press for the mouse, a trackpad, the keyboard and a controller:
//   I.x, I.y = -1..1 where you point (the pointer, or moved by the arrows / WASD / left stick), I.down = held right now,
//   onPress() / onRelease(secs held). Space, Enter, a click and the controller's A all press.
import { el, tone as beep, hiss as noise } from './core.js';
import * as stage from '../activities/stage.js';

export { stage };
// the machines' own sounds: tone(hz or [from, .., to], secs, wave, volume), hiss(secs, volume, hz from, hz to)
export const tone = (f, dur, type = 'sine', vol = 0.1) => { const a = Array.isArray(f) ? f[0] : f, b = Array.isArray(f) ? f[f.length - 1] : f; beep(a, dur, { type, vol, slide: b - a }); };
export const hiss = (dur, vol = 0.1, a = 1000, b = a) => noise(dur, { vol: vol * 1.6, freq: (a + b) / 2, q: 0.8 });
export function input(ctx, { onPress, onRelease, nudge = 1.1, digital = false } = {}) {
  ctx.root.classList.add('mg-w'); const I = { x: 0, y: 0, down: false, t: 0, keys: new Set(), kx: 0, ky: 0, mouse: false, moved: 0 };
  const box = ctx.body, set = (e) => { if (e.type === 'pointermove' && !e.movementX && !e.movementY) return; const r = ctx.root.getBoundingClientRect(); I.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)); I.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)); I.mouse = true; I.moved = performance.now(); I.px = e.clientX - r.left; I.py = e.clientY - r.top; };
  const press = () => { if (I.down || ctx.closed) return; I.down = true; I.t = 0; onPress?.(); }, lift = () => { if (!I.down) return; I.down = false; if (!ctx.closed) onRelease?.(I.t); };
  ctx.root.addEventListener('pointermove', set); box.addEventListener('pointerdown', (e) => { if (e.button) return; set(e); try { box.setPointerCapture(e.pointerId); } catch { /* */ } press(); }); box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift);
  const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  I.key = (e) => { if (DIR[e.code]) { I.keys.add(e.code); I.mouse = false; return true; } if (e.code === 'Space' || e.code === 'Enter') { if (!e.repeat) { I.keyed = true; press(); } return true; } return false; };
  I.keyup = (e) => { if (DIR[e.code]) I.keys.delete(e.code); else if (e.code === 'Space' || e.code === 'Enter') lift(); };
  I.tick = (dt) => { // the arrows and the stick move the aim (or, digital: are read as I.kx / I.ky by the game itself)
    if (I.down) I.t += dt; let x = 0, y = 0; for (const k of I.keys) { x += DIR[k][0]; y += DIR[k][1]; } const p = stage.pad(); if (p) { if (Math.abs(p.lx) > 0.12) { x += p.lx; I.mouse = false; } if (Math.abs(p.ly) > 0.12) { y += p.ly; I.mouse = false; } }
    I.kx = Math.max(-1, Math.min(1, x)); I.ky = Math.max(-1, Math.min(1, y)); if (!digital) { I.held = I.kx || I.ky ? (I.held || 0) + dt : 0; const v = nudge * Math.min(1, 0.35 + (I.held || 0) * 1.5) * dt; I.x = Math.max(-1, Math.min(1, I.x + I.kx * v)); I.y = Math.max(-1, Math.min(1, I.y + I.ky * v)); }
  };
  return I;
}
// tiles at the top right, a power bar at the bottom, big words in the middle
export function hud(ctx, tiles) {
  const h = el('div', 'wg-tiles', tiles.map(([k, label]) => `<div><small>${label}</small><b data-k="${k}">0</b></div>`).join('')), bar = el('div', 'wg-bar', '<i></i><u></u>'), big = el('div', 'wg-big'), aim = el('div', 'wg-aim'); ctx.body.append(h, bar, aim, big); bar.hidden = aim.hidden = true;
  const last = {}; let bt = 0; const fill = bar.querySelector('i'), mark = bar.querySelector('u');
  return {
    set(k, v) { if (last[k] !== v) { last[k] = v; const b = h.querySelector(`[data-k="${k}"]`); if (b) b.textContent = v; } },
    power(p, sweet) { bar.hidden = p === null; if (p === null) return; fill.style.width = `${p * 100}%`; mark.hidden = !sweet; if (sweet) { mark.style.left = `${sweet[0] * 100}%`; mark.style.width = `${(sweet[1] - sweet[0]) * 100}%`; } },
    aim(x, y) { aim.hidden = x === null; if (x !== null) { aim.style.left = `${(x + 1) * 50}%`; aim.style.top = `${(y + 1) * 50}%`; } },
    big(t, tone = '', ms = 900) { big.innerHTML = t; big.className = 'wg-big on ' + tone; clearTimeout(bt); if (ms) bt = setTimeout(() => { big.className = 'wg-big'; }, ms); },
  };
}
export const wave = (t, s) => { const k = (t / s) % 2; return k < 1 ? k : 2 - k; }; // a power bar going up and down
// the front of a machine game: pay to start, what it paid out at the end, again?
export function rounds(ctx, { price, start, intro, keys }) {
  const o = ctx.opts, S = { on: false, over: true, t: 0 };
  S.idle = (msg) => { S.on = false; S.over = true; ctx.busy = false; ctx.say(msg || intro); ctx.keys(`<kbd>Space</kbd> or click: play for $${price}`); };
  S.begin = () => { if (S.on) return; if (!ctx.charge(price)) return; S.on = true; S.over = false; S.t = performance.now(); ctx.keys(keys); start(); };
  S.end = (score, n, line) => { const r = o.done(score, n); ctx.result(n > 0); S.on = false; setTimeout(() => { if (ctx.closed) return; S.over = true; }, 700); ctx.say(`${line} &nbsp; ${n > 0 ? `<b>+${n} 🎟</b> tickets` : 'No tickets this time'} &nbsp; <small>${r.rec ? 'New best score!' : `Best ${(r.best ?? 0).toLocaleString('en-US')}`} · You have ${r.tickets.toLocaleString('en-US')} 🎟</small>`, n > 0 ? 'good' : ''); ctx.keys(`<kbd>Space</kbd> or click: play again for $${price}`); return r; };
  S.idle(); return S;
}
