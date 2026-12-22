// The Lucky Wheel: one free spin a day by the casino doors (a new day starts at midnight Central). 20 equal segments
// of cash; the day of the last spin is kept in this browser.
import { canvas, el, money, sfx, PD } from './core.js';
import { claimWheel } from '../net.js';
import { wheelPick } from '../econ.js'; // (weights: src/econ.js DEF_WH, even by default; admins can change them)

// the segments clockwise from the top (each 1 in 20): about $2,075 a spin on average
export const PRIZES = [25000, 100, 500, 250, 1000, 100, 2500, 250, 500, 100, 5000, 250, 1000, 100, 500, 250, 2500, 100, 1000, 500];
const COLS = { 100: '#3b6fb8', 250: '#2e8b57', 500: '#7a3fb0', 1000: '#c46a1b', 2500: '#b8141c', 5000: '#1b8a8a', 25000: '#d4af37' };
const KEY = 'tat-wheel-day';
// today's date in the Quad Cities (Central, UTC-6, as the daily world refresh counts it)
export const today = (t = Date.now()) => new Date(t - 6 * 3600e3).toISOString().slice(0, 10);
const lastDay = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const markDay = () => { try { localStorage.setItem(KEY, today()); } catch { /* private window: no memory of it */ } };
export const canSpin = () => lastDay() !== today();
function untilTomorrow() {
  const n = Date.now() - 6 * 3600e3, left = 86400e3 - (n % 86400e3), h = Math.floor(left / 3600e3), m = Math.floor((left % 3600e3) / 60e3);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

const S = 440, C = S / 2, N = PRIZES.length, STEP = (Math.PI * 2) / N, R = 200;
const short = (n) => (n >= 1000 ? `$${n / 1000}K` : `$${n}`);
function drawFace() {
  const [c, g] = canvas(S, S);
  for (let i = 0; i < N; i++) {
    const a0 = -Math.PI / 2 + (i - 0.5) * STEP, p = PRIZES[i];
    g.fillStyle = COLS[p]; g.beginPath(); g.moveTo(C, C); g.arc(C, C, R, a0, a0 + STEP); g.closePath(); g.fill();
    g.strokeStyle = '#f5e6b0'; g.lineWidth = 2; g.stroke();
    g.save(); g.translate(C, C); g.rotate(i * STEP);
    g.font = `${p >= 25000 ? 30 : 26}px ${PD}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeText(short(p), 0, -R + 46); g.fillStyle = '#fff'; g.fillText(short(p), 0, -R + 46);
    g.restore();
  }
  g.lineWidth = 12; g.strokeStyle = '#d4af37'; g.beginPath(); g.arc(C, C, R + 4, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + (i - 0.5) * STEP; g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(C + Math.cos(a) * (R + 4), C + Math.sin(a) * (R + 4), 4, 0, 7); g.fill(); }
  const gr = g.createRadialGradient(C - 8, C - 8, 4, C, C, 46); gr.addColorStop(0, '#fff3c0'); gr.addColorStop(1, '#a77b1d');
  g.fillStyle = gr; g.beginPath(); g.arc(C, C, 44, 0, Math.PI * 2); g.fill();
  g.font = `26px ${PD}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3a2400'; g.fillText('LUCKY', C, C + 2);
  return c;
}

export default function wheel(ctx) {
  const [cv, g] = canvas(S, S + 24, 'mg-wheel');
  const face = drawFace();
  const side = el('div', 'mg-side mg-paytable');
  side.innerHTML = '<h3>Prizes</h3>';
  for (const p of [...new Set(PRIZES)].sort((a, b) => b - a)) {
    const n = PRIZES.filter((x) => x === p).length;
    side.append(el('div', 'mg-pay-row', `<span class="mg-wl-sw" style="background:${COLS[p]}"></span><span class="mg-pay-name">${n} of ${N} segments</span><b class="mg-money">${money(p)}</b>`));
  }
  side.append(el('div', 'mg-pay-fine', 'One free spin a day. A new day starts at midnight.'));
  const spinB = el('button', 'mg-btn mg-big', 'Spin <kbd>Space</kbd>'); spinB.type = 'button'; spinB.addEventListener('click', spin); side.append(spinB);
  ctx.body.append(cv, side);
  ctx.keys('<kbd>Space</kbd> Spin');

  let a = 0, from = 0, to = 0, t = 0, dur = 0, spinning = false, won = -1, glow = 0, lastSeg = 0;
  const seg = (ang) => ((Math.round(-ang / STEP) % N) + N) % N; // the segment under the pointer at the top
  function ready() {
    spinB.disabled = spinning || !canSpin();
    if (!spinning && !canSpin() && won < 0) ctx.say(`You've had today's spin. Next one in ${untilTomorrow()}.`);
  }
  let asking = false;
  async function spin() {
    if (spinning || asking || ctx.closed || !canSpin()) return;
    // (review ECO-5: online, the day's spin is claimed on the account first, so another browser can't spin it again)
    asking = true; spinB.disabled = true; ctx.act('pull');
    const ok = await claimWheel(today()).catch(() => true);
    asking = false;
    markDay(); // (the spin is used the moment the wheel goes)
    if (!ok) { ctx.say(`This account had today's spin. Next one in ${untilTomorrow()}.`); ready(); return; }
    if (ctx.closed) return;
    const pick = wheelPick(PRIZES);
    from = a; to = a - (((a + pick * STEP) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI * 2 * (4 + Math.floor(Math.random() * 2)) + (Math.random() - 0.5) * STEP * 0.7;
    t = 0; dur = 6 + Math.random(); spinning = true; ctx.busy = true; won = -1; glow = 0; sfx.wheel(); ctx.say('Round it goes…');
    ready();
  }
  // easeOutQuart: a hard pull, then a long slow tick down to the prize
  const ease = (u) => 1 - Math.pow(1 - u, 4);
  function frame(dt) {
    glow += dt;
    if (spinning) {
      t += dt; const u = Math.min(1, t / dur);
      a = from + (to - from) * ease(u);
      const s = seg(a); if (s !== lastSeg) { lastSeg = s; sfx.tick(); }
      if (u >= 1) {
        spinning = false; ctx.busy = false; won = seg(a);
        const p = PRIZES[won];
        ctx.pay(p, 'Lucky Wheel'); ctx.result(true);
        ctx.say(`${p >= 25000 ? 'TOP PRIZE! ' : ''}You win <b class="mg-money">${money(p)}</b>. Come back tomorrow for another spin.`, 'good');
        p >= 5000 ? sfx.jackpot() : sfx.win(); for (let i = 0; i < Math.min(8, Math.round(p / 300)); i++) sfx.coin(0.3 + i * 0.08);
        ready();
      }
    }
    g.clearRect(0, 0, S, S + 24);
    g.save(); g.translate(C, C + 24); g.rotate(a); g.drawImage(face, -C, -C, S, S); g.restore();
    if (won >= 0 && Math.floor(glow * 4) % 2 === 0) { // the winning segment flashes
      g.save(); g.translate(C, C + 24); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - STEP / 2, -Math.PI / 2 + STEP / 2); g.closePath(); g.fill(); g.restore();
    }
    // the pointer at the top
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(C - 16, 4); g.lineTo(C + 16, 4); g.lineTo(C, 44); g.closePath(); g.fill(); g.stroke();
  }
  ready();
  if (canSpin()) ctx.say('Your free spin for today. Press Space.');
  return {
    frame,
    key(e) { if (e.code === 'Space' || e.key === 'Enter') { spin(); return true; } return false; },
    close() { if (spinning) { const p = PRIZES[seg(to)]; ctx.pay(p, 'Lucky Wheel'); } }, // dragged away mid-spin: the prize it was going to land on
  };
}
