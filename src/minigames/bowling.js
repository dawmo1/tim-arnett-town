// Ten-pin bowling (Phase 10, ACT-21) at Highland Park Bowl's lanes (src/activities/bowling.js builds the alley).
// ← / → slide where you stand on the approach, Space starts the aim needle (press to lock the line), then the hook
// needle (press to lock the spin). The ball rolls down a regulation lane (60 ft to the head pin, 41.5 in wide) and
// curls with its spin; the pins are physics-lite discs that knock each other over. Ten frames, standard scoring
// (strikes, spares, the 10th frame's bonus balls). opts: { done(score) -> { pay, rec } }
import { canvas, el, sfx, clamp, gauss, PD, BC } from './core.js';

const LANE_W = 1.054, LANE_L = 18.29, PIN_R = 0.06, BALL_R = 0.109, GUT = 0.24; // metres
const PINS = (() => { const out = [], d = 0.3048; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) out.push({ x: (i - row / 2) * d, y: LANE_L + row * d * 0.866 }); return out; })();
export function scoreFrames(rolls) { // rolls: pins per ball -> running totals per frame (null = not known yet)
  const out = []; let r = 0, tot = 0;
  for (let f = 0; f < 10; f++) {
    if (rolls[r] === undefined) break;
    if (f < 9 && rolls[r] === 10) { if (rolls[r + 2] === undefined) { out.push(null); break; } tot += 10 + rolls[r + 1] + rolls[r + 2]; r += 1; }
    else if (f < 9) { if (rolls[r + 1] === undefined) { out.push(null); break; } if (rolls[r] + rolls[r + 1] === 10) { if (rolls[r + 2] === undefined) { out.push(null); break; } tot += 10 + rolls[r + 2]; } else tot += rolls[r] + rolls[r + 1]; r += 2; }
    else { const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2]; const need = a === 10 || a + (b ?? 0) === 10 ? 3 : 2; if ((need === 3 ? c : b) === undefined) { out.push(null); break; } tot += a + b + (need === 3 ? c : 0); }
    out.push(tot);
  }
  return out;
}
// which frame / ball we're on, and whether the game is over
function where(rolls) {
  let r = 0;
  for (let f = 0; f < 9; f++) { if (rolls[r] === undefined) return { f, b: 0 }; if (rolls[r] === 10) { r++; continue; } if (rolls[r + 1] === undefined) return { f, b: 1 }; r += 2; }
  const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2];
  if (a === undefined) return { f: 9, b: 0 }; if (b === undefined) return { f: 9, b: 1 };
  if ((a === 10 || a + b === 10) && c === undefined) return { f: 9, b: 2 };
  return { f: 10, b: 0 };
}

const W = 420, H = 600;
export default function bowling(ctx) {
  const o = ctx.opts, [cv, g] = canvas(W, H, 'mg-bowl');
  const side = el('div', 'mg-side mg-chalk', '<div class="mg-bowlcard"></div>');
  ctx.body.append(cv, side);
  const cardEl = side.querySelector('.mg-bowlcard');
  ctx.keys('<kbd>←</kbd><kbd>→</kbd> Move <kbd>Space</kbd> Aim, then spin <kbd>Esc</kbd> Leave');
  let rolls = [], pins = [], ball = null, stand = 0, phase = 'stand', needle = 0, nd = 1, aimA = 0, spin = 0, t = 0, standing = 10, waitT = 0;
  const rack = () => { pins = PINS.map((p) => ({ ...p, vx: 0, vy: 0, down: false, gone: false, tilt: 0 })); };
  rack();
  ctx.say('Line up with <kbd>←</kbd> <kbd>→</kbd>, then <kbd>Space</kbd>.');
  showCard();

  function showCard() {
    const fr = scoreFrames(rolls), marks = [];
    let r = 0;
    for (let f = 0; f < 10; f++) {
      const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2], m = [];
      if (f < 9) { if (a === 10) { m.push('X'); r++; } else { if (a !== undefined) m.push(a || '-'); if (b !== undefined) m.push(a + b === 10 ? '/' : b || '-'); r += 2; } }
      else for (const [i, v] of [a, b, c].entries()) { if (v === undefined) break; const prev = i ? [a, b][i - 1] : null; m.push(v === 10 && (i === 0 || prev === 10 || (i === 2 && a + b === 10)) ? 'X' : i > 0 && prev !== 10 && prev + v === 10 && !(i === 2 && a + b === 10 && a !== 10) ? '/' : v || '-'); }
      marks.push(`<div class="mg-chalk-row"><span>${f + 1}: ${m.join(' ')}</span><b>${fr[f] ?? ''}</b></div>`);
    }
    cardEl.innerHTML = `<div class="mg-chalk-row"><span>Highland Park Bowl</span><b>${o.lane ? 'Lane ' + o.lane : ''}</b></div>` + marks.join('');
  }
  function roll() {
    const sp = 7.5 + gauss() * 0.25;
    ball = { x: stand, y: 0, vx: Math.sin(aimA) * sp, vy: Math.cos(aimA) * sp, hook: spin * 1.6, gut: false };
    phase = 'roll'; t = 0; sfx.thud();
  }
  const key = (e) => {
    if (phase === 'over' && e.code === 'Space') { rolls = []; rack(); phase = 'stand'; showCard(); ctx.say('New game. Line up and press <kbd>Space</kbd>.'); return true; }
    if (phase === 'stand' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { stand = clamp(stand + (e.key === 'ArrowLeft' ? -0.04 : 0.04), -LANE_W / 2 + BALL_R, LANE_W / 2 - BALL_R); return true; }
    if (e.code !== 'Space') return e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (phase === 'stand') { phase = 'aim'; needle = 0; nd = 1; return true; }
    if (phase === 'aim') { aimA = needle * 0.05; phase = 'spin'; needle = 0; nd = 1; return true; }
    if (phase === 'spin') { spin = needle; roll(); return true; }
    return true;
  };
  cv.addEventListener('mousedown', () => key({ code: 'Space' }));
  function step(dt) {
    const b = ball;
    if (!b.gut) {
      b.vx += b.hook * dt * clamp((b.y - 6) / 6, 0, 1); // the oil runs out about two thirds down: then it hooks
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.abs(b.x) > LANE_W / 2) { b.gut = true; b.x = Math.sign(b.x) * (LANE_W / 2 + GUT / 2); b.vx = 0; sfx.rail(0.6); }
    } else b.y += b.vy * dt;
    // ball and pins, pins and pins
    for (const p of pins) {
      if (p.gone) continue;
      if (!b.gut) hit(b, p, BALL_R, 7.2, 1.5);
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 1.6; p.vy *= 1 - dt * 1.6;
      if (Math.hypot(p.vx, p.vy) > 0.35) p.down = true;
      if (p.down) p.tilt = Math.min(1, p.tilt + dt * 4);
      if (Math.abs(p.x) > LANE_W / 2 + 0.1 || p.y > LANE_L + 1.4) p.gone = true;
    }
    for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) if (!pins[i].gone && !pins[j].gone) hit(pins[i], pins[j], PIN_R, 1.5, 1.5);
  }
  function hit(a, p, ra, ma, mp) {
    const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), min = ra + PIN_R;
    if (d >= min || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, rel = (a.vx - p.vx) * nx + (a.vy - p.vy) * ny;
    const push = (min - d) / 2; a.x -= nx * push; a.y -= ny * push; p.x += nx * push; p.y += ny * push;
    if (rel <= 0) return;
    const j = (2 * rel) / (1 / ma + 1 / mp);
    a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny; p.vx += (j / mp) * nx; p.vy += (j / mp) * ny;
    if (j > 0.5) { p.down = true; if (a.down !== undefined) a.down = true; sfx.clack(clamp(j / 10, 0.2, 1)); }
  }
  function endBall() {
    const fallen = pins.filter((p) => (p.down || p.gone) && !p.counted);
    for (const p of fallen) p.counted = true;
    const n = fallen.length; rolls.push(n);
    const w = where(rolls); showCard();
    const left = pins.filter((p) => !p.counted).length;
    ctx.say(left === 0 && n === 10 ? '<b>STRIKE!</b>' : left === 0 ? '<b>Spare!</b>' : n === 0 ? 'Gutter ball.' : `${n} ${n === 1 ? 'pin' : 'pins'}.`, left === 0 ? 'good' : '');
    if (left === 0) sfx.win();
    if (w.f >= 10) return gameOver();
    // a new rack after a frame ends or the 10th frame's strike / spare
    const newRack = w.b === 0 || left === 0;
    if (newRack) rack(); else pins = pins.filter((p) => !p.counted);
    ball = null; phase = 'stand'; stand = 0;
  }
  function gameOver() {
    const fr = scoreFrames(rolls), score = fr[9] ?? 0, r = o.done ? o.done(score) : { pay: 0 }; ctx.paid(r.pay);
    phase = 'over'; ball = null;
    ctx.say(`Final score <b>${score}</b>.${r.pay ? ` Prize <b>$${r.pay}</b>.` : ''}${r.rec ? ' New high score!' : ''} <kbd>Space</kbd> for another game.`, r.pay ? 'good' : '');
    if (r.pay) sfx.coin();
  }
  function frame(dt) {
    if (phase === 'aim' || phase === 'spin') { needle += nd * dt * 1.8; if (needle > 1) { needle = 1; nd = -1; } if (needle < -1) { needle = -1; nd = 1; } }
    if (phase === 'roll') {
      for (let k = 0; k < 4; k++) step(dt / 4);
      t += dt;
      if (ball.y > LANE_L + 2.2 && pins.every((p) => p.gone || Math.hypot(p.vx, p.vy) < 0.05)) { phase = 'settle'; waitT = 0.6; }
      if (t > 8) { phase = 'settle'; waitT = 0.1; }
    }
    if (phase === 'settle' && (waitT -= dt) <= 0) endBall();
    draw();
  }
  // a perspective view down the lane from behind the foul line
  const P = (x, y) => { const s = 1 / (1 + y / 5.2), cx = W / 2, top = 70, bot = H - 30; return [cx + x * 300 * s, top + (bot - top) * s * s * 0.0 + (bot - top) * (s - 0.22) / 0.78, s]; };
  function draw() {
    g.fillStyle = '#120f1d'; g.fillRect(0, 0, W, H);
    // gutters + lane boards
    const quad = (x0, x1, col) => { const a = P(x0, 0), b = P(x1, 0), c = P(x1, LANE_L + 1.2), d = P(x0, LANE_L + 1.2); g.fillStyle = col; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.fill(); };
    quad(-LANE_W / 2 - GUT, LANE_W / 2 + GUT, '#3b3d44');
    quad(-LANE_W / 2, LANE_W / 2, '#d9a865');
    g.strokeStyle = 'rgba(120,70,30,.25)'; g.lineWidth = 1;
    for (let k = 1; k < 39; k++) { const x = -LANE_W / 2 + (k / 39) * LANE_W, a = P(x, 0), c = P(x, LANE_L + 1.2); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke(); }
    // arrows at 15 ft
    g.fillStyle = '#5a3a1c';
    for (let k = -3; k <= 3; k++) { const x = k * 5 * (LANE_W / 39), [px, py, s] = P(x, 4.6 + Math.abs(k) * 0.12); g.beginPath(); g.moveTo(px, py - 9 * s); g.lineTo(px + 4 * s, py + 4 * s); g.lineTo(px - 4 * s, py + 4 * s); g.fill(); }
    g.fillStyle = '#1a1a22'; const [, pitY] = P(0, LANE_L + 1.2); g.fillRect(0, 0, W, pitY);
    // pins (far first)
    for (const p of [...pins].sort((a, b) => b.y - a.y)) {
      if (p.gone) continue;
      const [px, py, s] = P(p.x, p.y), h = 120 * s * (1 - p.tilt * 0.75), w = 28 * s;
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.ellipse(px, py - h * 0.35, w * 0.5, h * 0.4, p.tilt * Math.sign(p.vx || 1) * 1.2, 0, 7); g.fill();
      g.fillStyle = '#c62828'; g.fillRect(px - w * 0.35, py - h * 0.72, w * 0.7, Math.max(1, h * 0.06));
    }
    if (ball || phase === 'stand' || phase === 'aim' || phase === 'spin') {
      const bx = ball ? ball.x : stand, by = ball ? ball.y : 0, [px, py, s] = P(bx, by);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(px, py + 2, 40 * s, 10 * s, 0, 0, 7); g.fill();
      const gr = g.createRadialGradient(px - 10 * s, py - 40 * s, 2, px, py - 30 * s, 34 * s); gr.addColorStop(0, '#6aa8ff'); gr.addColorStop(1, '#14306e');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py - 30 * s, 34 * s, 0, 7); g.fill();
    }
    if (phase === 'aim' || phase === 'spin') {
      const [px, py] = P(stand, 0), len = 260, a = phase === 'aim' ? needle * 0.05 : aimA;
      const [ex, ey] = P(stand + Math.sin(a) * len / 20, Math.cos(a) * 14);
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(px, py - 30); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      const mx = 60, mw = W - 120, my = H - 26;
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(mx - 3, my - 3, mw + 6, 18); g.fillStyle = '#ffd23f'; g.fillRect(mx + mw / 2 - 1, my - 3, 2, 18);
      g.fillStyle = '#fff'; g.fillRect(mx + mw / 2 + needle * mw / 2 - 2, my - 5, 4, 22);
      g.font = `600 13px ${BC}`; g.textAlign = 'center'; g.fillText(phase === 'aim' ? 'LINE' : 'HOOK', mx + mw / 2, my - 8);
    }
    g.fillStyle = '#ffd23f'; g.font = `24px ${PD}`; g.textAlign = 'left';
    const w = where(rolls); g.fillText(phase === 'over' ? 'GAME OVER' : `FRAME ${Math.min(10, w.f + 1)}`, 14, 34);
    const fr = scoreFrames(rolls).filter((v) => v != null); g.textAlign = 'right'; g.fillText(String(fr[fr.length - 1] ?? 0), W - 14, 34);
  }
  return { key, frame, close() {} };
}
