// Trap shooting at Bi-State Sportsman's Club in Colona (Phase 10, ACT-21). A round of 25 clays: five from each of the
// five posts round the trap house. Space calls "Pull!", the clay flies out at an angle you don't know in advance;
// the mouse (or the arrow keys) swings the shotgun, click (or F) fires, two shells a clay. The pattern opens up with
// distance, so shoot it early. opts: { done(hits) -> { pay, rec } }
import { canvas, el, sfx, clamp, rand, PD, BC } from './core.js';

const W = 640, H = 400;
export default function trap(ctx) {
  const o = ctx.opts, [cv, g] = canvas(W, H, 'mg-trap');
  const side = el('div', 'mg-side mg-chalk', '<div class="mg-trapcard"></div>');
  ctx.body.append(cv, side);
  const cardEl = side.querySelector('.mg-trapcard');
  ctx.keys('<kbd>Space</kbd> Pull! <kbd>Mouse</kbd>/<kbd>Arrows</kbd> Swing <kbd>Click</kbd>/<kbd>F</kbd> Fire <kbd>Esc</kbd> Leave');
  let n = 0, hits = [], clay = null, shells = 0, aim = { x: W / 2, y: H * 0.55 }, keysDown = new Set(), phase = 'ready', flashT = 0, bits = [], recoil = 0, t = 0;
  const post = () => Math.floor(n / 5); // 0..4, left to right
  const show = () => {
    cardEl.innerHTML = `<div class="mg-chalk-row"><span>Bi-State Sportsman's</span><b>Trap</b></div>` +
      [0, 1, 2, 3, 4].map((p) => `<div class="mg-chalk-row${p === post() && phase !== 'over' ? ' on' : ''}"><span>Post ${p + 1}</span><b>${hits.slice(p * 5, p * 5 + 5).map((h) => (h ? 'X' : 'O')).join(' ') || '-'}</b></div>`).join('') +
      `<div class="mg-chalk-row"><span>Score</span><b>${hits.filter(Boolean).length} / ${hits.length}</b></div>`;
  };
  show(); ctx.say('Call for it with <kbd>Space</kbd>.');
  cv.addEventListener('mousemove', (e) => { const b = cv.getBoundingClientRect(), k = W / b.width; aim.x = (e.clientX - b.left) * k; aim.y = (e.clientY - b.top) * k; });
  cv.addEventListener('mousedown', (e) => { if (e.button === 0) fire(); });
  function pull() {
    if (phase !== 'ready' || n >= 25) return;
    // out from the trap house (bottom middle, a little ahead of you) at a random angle, rising then dropping
    const ang = rand(-0.6, 0.6) + (post() - 2) * -0.08;
    clay = { x: W / 2 + (post() - 2) * -40, y: H * 0.72, z: 1, vx: Math.sin(ang) * 210, vy: -rand(150, 190), vz: 0.55, t: 0, hit: false };
    shells = 2; phase = 'fly'; sfx.thud(); ctx.say('<b>Pull!</b>');
  }
  function fire() {
    if (phase !== 'fly' || shells <= 0) return;
    shells--; flashT = 0.08; recoil = 1; sfx.thud(); sfx.clack(1);
    if (clay && !clay.hit) {
      const spread = 10 + clay.t * 26; // the pattern opens out with range (pixels on screen)
      if (Math.hypot(clay.x - aim.x, clay.y - aim.y) < spread) {
        clay.hit = true; sfx.clack(0.8);
        for (let i = 0; i < 14; i++) bits.push({ x: clay.x, y: clay.y, vx: rand(-90, 90), vy: rand(-90, 40), t: 0 });
        return score(true);
      }
    }
    if (shells === 0) setTimeout(() => { if (phase === 'fly' && clay && !clay.hit) score(false); }, 250);
  }
  function score(hit) {
    if (phase !== 'fly') return;
    hits.push(hit); n++; phase = 'ready'; if (!hit) clay = null; show();
    ctx.say(hit ? '<b>Dead bird!</b>' : 'Lost it.', hit ? 'good' : 'bad', 1200);
    if (n >= 25) {
      phase = 'over'; const k = hits.filter(Boolean).length, r = o.done ? o.done(k) : { pay: 0 }; ctx.paid(r.pay);
      setTimeout(() => { if (ctx.closed) return; ctx.say(`Round over: <b>${k} / 25</b>.${r.pay ? ` Prize <b>$${r.pay}</b>.` : ''}${r.rec ? ' Personal best!' : ''} <kbd>Space</kbd> for another round.`, r.pay ? 'good' : ''); if (r.pay) sfx.coin(); }, 900);
    } else if (n % 5 === 0) setTimeout(() => !ctx.closed && ctx.say(`On to post ${post() + 1}. <kbd>Space</kbd> when ready.`), 1000);
  }
  const key = (e) => {
    if (e.code === 'Space') { if (phase === 'over') { n = 0; hits = []; phase = 'ready'; show(); ctx.say('New round. <kbd>Space</kbd> to call for it.'); } else pull(); return true; }
    if (e.code === 'KeyF') { fire(); return true; }
    if (e.key.startsWith('Arrow')) { keysDown.add(e.key); return true; }
    return false;
  };
  const keyup = (e) => keysDown.delete(e.key);
  function frame(dt) {
    t += dt;
    const sp = 420 * dt;
    if (keysDown.has('ArrowLeft')) aim.x -= sp; if (keysDown.has('ArrowRight')) aim.x += sp; if (keysDown.has('ArrowUp')) aim.y -= sp; if (keysDown.has('ArrowDown')) aim.y += sp;
    aim.x = clamp(aim.x, 0, W); aim.y = clamp(aim.y, 0, H);
    if (clay && !clay.hit) {
      clay.t += dt; clay.x += clay.vx * dt * clay.z; clay.y += clay.vy * dt * clay.z; clay.vy += 120 * dt; clay.z = Math.max(0.25, clay.z - clay.vz * dt);
      if (clay.y > H * 0.74 || clay.t > 3.2) { const c = clay; clay = null; if (phase === 'fly' && !c.hit) score(false); }
    }
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 200 * dt; if (b.t > 1.2) bits.splice(i, 1); }
    flashT = Math.max(0, flashT - dt); recoil = Math.max(0, recoil - dt * 5);
    draw();
  }
  function draw() {
    const sk = g.createLinearGradient(0, 0, 0, H * 0.74); sk.addColorStop(0, '#6fa4d8'); sk.addColorStop(1, '#d8e7f0');
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    g.fillStyle = '#4c6b34'; g.beginPath(); g.moveTo(0, H * 0.74); for (let x = 0; x <= W; x += 40) g.lineTo(x, H * 0.7 - 8 * Math.sin(x * 0.02) - 12 * Math.sin(x * 0.007 + 1)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    g.fillStyle = '#2f4a22'; for (let x = 10; x < W; x += 26) { const y = H * 0.7 - 10 * Math.sin(x * 0.02 + 2); g.beginPath(); g.arc(x, y, 10 + (x % 7), 0, 7); g.fill(); }
    g.fillStyle = '#7b8a5a'; g.fillRect(0, H * 0.76, W, H * 0.24);
    // the trap house: a low concrete box in front, flush with the ground, with its opening
    g.fillStyle = '#9e9e98'; g.fillRect(W / 2 - 70, H * 0.73, 140, 22); g.fillStyle = '#3b3b38'; g.fillRect(W / 2 - 46, H * 0.73 + 4, 92, 7);
    if (clay && !clay.hit) { const r = 7 * clay.z + 2; g.fillStyle = '#ff6d1f'; g.beginPath(); g.ellipse(clay.x, clay.y, r, r * 0.45, 0, 0, 7); g.fill(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(clay.x, clay.y + r * 0.1, r * 0.55, r * 0.2, 0, 0, 7); g.fill(); }
    g.fillStyle = '#ff6d1f'; for (const b of bits) g.fillRect(b.x, b.y, 3, 2);
    // the gun's barrel from below and the bead (the aim)
    const ax = aim.x, ay = aim.y + recoil * 14;
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 18; g.beginPath(); g.moveTo(W / 2 + 120, H + 30); g.lineTo(ax, ay + 18); g.stroke();
    g.strokeStyle = '#3a3a3a'; g.lineWidth = 6; g.beginPath(); g.moveTo(W / 2 + 120, H + 30); g.lineTo(ax, ay + 14); g.stroke();
    g.fillStyle = '#f5f5f5'; g.beginPath(); g.arc(ax, ay, 2.6, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(ax, ay, 10 + (clay ? clay.t * 26 : 0), 0, 7); g.stroke();
    if (flashT > 0) { g.fillStyle = 'rgba(255,220,120,.6)'; g.beginPath(); g.arc(ax, ay + 10, 22, 0, 7); g.fill(); }
    g.fillStyle = '#ffd23f'; g.font = `24px ${PD}`; g.textAlign = 'left'; g.fillText(`POST ${Math.min(5, post() + 1)}`, 14, 32);
    g.fillStyle = '#fff'; g.font = `600 15px ${BC}`; g.fillText(`Shells ${phase === 'fly' ? shells : 2}`, 14, 54);
    g.textAlign = 'right'; g.font = `24px ${PD}`; g.fillStyle = '#ffd23f'; g.fillText(`${hits.filter(Boolean).length} / 25`, W - 14, 32);
  }
  return { key, keyup, frame, close() {} };
}
