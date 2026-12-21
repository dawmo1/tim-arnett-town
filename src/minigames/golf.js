// Golf at Duck Creek (Phase 10, ACT-21): the holes are laid out on the real course's ground (src/activities/golf.js
// passes each hole's tee, bend and green in map metres, so the yardages are the real distances on the map). Top-down
// view, tee at the bottom. ← / → aim, Space starts the swing meter: press again to set the power, a third time on the
// line for a straight shot (early = hook, late = slice). Clubs are picked by the distance left; on the green it's
// the putter (one press for power, the green's slope breaks it). Wind changes each hole.
// opts: { holes: [{ n, par, tee: [x, z], mid?: [x, z], green: [x, z] }], done(strokes, par) -> { pay, rec } }
import { canvas, el, sfx, clamp, rand, gauss, PD, BC } from './core.js';

const W = 420, H = 600, YD = 1.0936; // metres -> yards
const CLUBS = [['Driver', 230], ['3 wood', 205], ['5 iron', 170], ['7 iron', 145], ['9 iron', 120], ['Wedge', 90], ['Chip', 40]];
export default function golf(ctx) {
  const o = ctx.opts, holes = o.holes || [];
  const [cv, g] = canvas(W, H, 'mg-golf');
  const side = el('div', 'mg-side mg-chalk', '<div class="mg-golfcard"></div>');
  ctx.body.append(cv, side);
  const card = side.querySelector('.mg-golfcard');
  ctx.keys('<kbd>←</kbd><kbd>→</kbd> Aim <kbd>↑</kbd><kbd>↓</kbd> Club <kbd>Space</kbd> Swing (3 presses) / putt (2) <kbd>Esc</kbd> Leave');
  let hi = 0, H0 = null, ball = null, aim = 0, club = 0, phase = 'aim', meter = 0, mdir = 1, power = 0, strokes = [], cur = 0, fly = null, wind = { a: 0, s: 0 }, slope = { x: 0, y: 0 };
  // hole frame: y up the hole (yards from the tee), x across; the bend (mid) gives a dogleg
  function setup(i) {
    const h = holes[i]; if (!h) return;
    const P = (p) => ({ x: p[0], z: p[1] });
    const tee = P(h.tee), gr = P(h.green), mid = h.mid ? P(h.mid) : { x: (tee.x + gr.x) / 2, z: (tee.z + gr.z) / 2 };
    const dir = Math.atan2(gr.x - tee.x, gr.z - tee.z), L = Math.hypot(gr.x - tee.x, gr.z - tee.z) * YD;
    const toLocal = (p) => { const dx = p.x - tee.x, dz = p.z - tee.z; return { x: (dx * Math.cos(dir) - dz * Math.sin(dir)) * YD, y: (dx * Math.sin(dir) + dz * Math.cos(dir)) * YD }; };
    H0 = { ...h, L, mid: toLocal(mid), green: { x: 0, y: L }, trees: [] };
    let seed = h.n * 977; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 40; k++) { const y = r() * (L + 20), cx = fairX(y); H0.trees.push({ x: cx + (r() < 0.5 ? -1 : 1) * (28 + r() * 40), y, r: 5 + r() * 5 }); }
    if (h.par > 3) H0.bunker = { x: fairX(L - 14) + 14, y: L - 16, rx: 7, ry: 5 };
    H0.pond = h.water ? { x: fairX(L * 0.55) - 6, y: L * 0.55, rx: 18, ry: 10 } : null;
    ball = { x: 0, y: 0, lie: 'tee' }; cur = 0; aim = 0; phase = 'aim';
    wind = { a: rand(0, Math.PI * 2), s: Math.round(rand(0, 12)) };
    slope = { x: rand(-1, 1), y: rand(-0.6, 0.6) };
    pickClub(); show();
    ctx.say(`Hole ${h.n} · Par ${h.par} · ${Math.round(L)} yards. Wind ${wind.s} mph.`);
  }
  function fairX(y) { // the fairway's middle at y yards up the hole (straight to the bend, then to the green)
    const m = H0.mid; if (y <= m.y) return (m.x * y) / Math.max(1, m.y);
    return m.x + (0 - m.x) * (y - m.y) / Math.max(1, H0.L - m.y);
  }
  const toGreen = () => Math.hypot(ball.x - H0.green.x, ball.y - H0.green.y);
  const onGreen = () => toGreen() < 14;
  function pickClub() { const d = toGreen(); if (onGreen()) { club = -1; aim = Math.atan2(H0.green.x - ball.x, H0.green.y - ball.y); return; } club = CLUBS.findIndex((c, i) => c[1] <= d * 1.05 || i === CLUBS.length - 1); if (ball.lie === 'tee' && d > 200) club = 0; aim = Math.atan2(H0.green.x - ball.x, H0.green.y - ball.y); }
  function lieAt(x, y) {
    if (Math.hypot(x - H0.green.x, y - H0.green.y) < 14) return 'green';
    if (H0.pond && ((x - H0.pond.x) / H0.pond.rx) ** 2 + ((y - H0.pond.y) / H0.pond.ry) ** 2 < 1) return 'water';
    if (H0.bunker && ((x - H0.bunker.x) / H0.bunker.rx) ** 2 + ((y - H0.bunker.y) / H0.bunker.ry) ** 2 < 1) return 'sand';
    if (H0.trees.some((t) => Math.hypot(t.x - x, t.y - y) < t.r * 0.8)) return 'trees';
    return Math.abs(x - fairX(y)) < 17 ? 'fairway' : 'rough';
  }
  function show() {
    const par = holes.slice(0, strokes.length).reduce((a, h) => a + h.par, 0), tot = strokes.reduce((a, b) => a + b, 0);
    card.innerHTML = `<div class="mg-chalk-row"><span>Duck Creek</span><b>${holes.length} holes</b></div>` + holes.map((h, i) => `<div class="mg-chalk-row${i === hi ? ' on' : ''}"><span>Hole ${h.n} · par ${h.par}</span><b>${strokes[i] ?? (i === hi ? cur : '-')}</b></div>`).join('') +
      `<div class="mg-chalk-row"><span>Total</span><b>${tot ? `${tot} (${tot - par > 0 ? '+' : ''}${tot - par || 'E'})` : '-'}</b></div>`;
  }
  function swing(acc) {
    cur++; show();
    const putt = club < 0, max = putt ? Math.max(4, toGreen() * 1.9 + 3) : CLUBS[club][1] * (ball.lie === 'rough' ? 0.82 : ball.lie === 'sand' ? 0.6 : ball.lie === 'trees' ? 0.5 : 1);
    const dist = max * power * (putt ? 1 : 1 + gauss() * 0.03), curve = putt ? 0 : acc * 0.35 + gauss() * 0.02;
    const wx = putt ? 0 : Math.sin(wind.a) * wind.s * 0.012 * dist / 10, wy = putt ? 0 : Math.cos(wind.a) * wind.s * 0.012 * dist / 10;
    fly = { x0: ball.x, y0: ball.y, a: aim + curve * 0.4, curve, dist, wx, wy, t: 0, dur: putt ? 0.6 + dist / 25 : 1.2 + dist / 160, putt };
    phase = 'fly'; putt ? sfx.clack(0.4) : sfx.cue(power);
  }
  function settle() {
    const f = fly; fly = null;
    let x = f.x0 + Math.sin(f.a + f.curve * 0.6) * f.dist + f.wx, y = f.y0 + Math.cos(f.a + f.curve * 0.6) * f.dist + f.wy;
    if (f.putt) { // the green breaks it; in if it rolls over the cup slowly enough
      x += slope.x * f.dist * 0.04; y += slope.y * f.dist * 0.04;
      const pass = segDist(f.x0, f.y0, x, y, H0.green.x, H0.green.y);
      if (pass < 0.55 && f.dist < toGreen() + 3.5) return holed();
    } else if (Math.hypot(x - H0.green.x, y - H0.green.y) < 0.6) return holed(); // (a hole in one off the flag)
    const lie = lieAt(x, y);
    if (lie === 'water') { cur++; ctx.say('In the water: one stroke penalty, drop by the bank.', 'bad', 2500); sfx.lose(); x = f.x0 + (x - f.x0) * 0.6; y = f.y0 + (y - f.y0) * 0.6; ball = { x, y, lie: 'rough' }; }
    else ball = { x, y, lie };
    if (y > H0.L + 40 || Math.abs(x - fairX(y)) > 90) { cur++; ctx.say('Out of bounds: stroke and distance.', 'bad', 2500); ball = { x: f.x0, y: f.y0, lie: 'rough' }; }
    phase = 'aim'; pickClub(); show();
    if (lie !== 'water') ctx.say(`${ball.lie === 'green' ? 'On the green' : `In the ${ball.lie}`} · ${Math.round(toGreen())} yards to go${club >= 0 ? ` · ${CLUBS[club][0]}` : ''}.`);
    if (cur >= H0.par + 5) { ctx.say('Pick it up: max strokes for the hole.', 'bad', 2500); holed(true); }
  }
  function segDist(ax, ay, bx, by, px, py) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1); return Math.hypot(ax + dx * t - px, ay + dy * t - py); }
  function holed(picked = false) {
    strokes[hi] = cur; show(); phase = 'between';
    const d = cur - H0.par, name = picked ? 'Picked up' : cur === 1 ? 'HOLE IN ONE!' : ['Albatross', 'Eagle', 'Birdie', 'Par', 'Bogey', 'Double bogey'][d + 3] || `+${d}`;
    if (!picked) d <= -1 ? sfx.win() : sfx.pocket();
    ctx.say(`<b>${name}</b> on hole ${H0.n}.`, d < 0 ? 'good' : '');
    setTimeout(() => {
      if (ctx.closed) return;
      if (hi + 1 < holes.length) { hi++; setup(hi); return; }
      phase = 'over';
      const tot = strokes.reduce((a, b) => a + b, 0), par = holes.reduce((a, h) => a + h.par, 0), r = o.done ? o.done(tot, par) : { pay: 0 }; ctx.paid(r.pay);
      ctx.say(`Round over: <b>${tot}</b> (${tot - par > 0 ? '+' : ''}${tot - par || 'even'}).${r.pay ? ` Prize <b>$${r.pay}</b>.` : ''}${r.rec ? ' New best round!' : ''} <kbd>Space</kbd> to play again.`, r.pay ? 'good' : '');
      if (r.pay) sfx.coin();
    }, 1800);
  }
  const key = (e) => {
    if (phase === 'aim' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { aim += (e.key === 'ArrowLeft' ? -1 : 1) * 0.02; return true; }
    if (phase === 'aim' && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && club >= 0) { club = clamp(club + (e.key === 'ArrowUp' ? -1 : 1), 0, CLUBS.length - 1); return true; }
    if (e.code !== 'Space') return e.key === 'ArrowUp' || e.key === 'ArrowDown';
    if (phase === 'over') { hi = 0; strokes = []; setup(0); return true; }
    if (phase === 'aim') { phase = 'power'; meter = 0; mdir = 1; return true; }
    if (phase === 'power') { power = clamp(meter, 0.05, 1); if (club < 0) swing(0); else { phase = 'acc'; mdir = -1; } return true; }
    if (phase === 'acc') { swing(meter); return true; } // meter here runs from power down past 0 to -0.25: 0 = straight
    return true;
  };
  cv.addEventListener('mousedown', () => key({ code: 'Space' }));
  function frame(dt) {
    if (phase === 'power') { meter += mdir * dt * (club < 0 ? 0.7 : 1.1); if (meter >= 1) { meter = 1; mdir = -1; } if (meter < 0 && mdir < 0) { meter = 0; mdir = 1; } }
    if (phase === 'acc') { meter -= dt * 1.4; if (meter < -0.3) swing(-0.3); }
    if (fly) { fly.t += dt; if (fly.t >= fly.dur) settle(); }
    draw();
  }
  function draw() {
    if (!H0) return;
    // view: the ball near the bottom, looking up the hole; zoom so ball and green both fit
    const span = Math.max(60, Math.min(H0.L + 30, toGreen() + 40)), k = (H - 80) / span, cy = ball.y + span / 2 - 10;
    const sx = (x) => W / 2 + (x - ball.x * 0.6) * k, sy = (y) => H / 2 - (y - cy) * k;
    g.fillStyle = '#3f7d2c'; g.fillRect(0, 0, W, H); // rough
    g.fillStyle = '#5aa33a'; g.beginPath();
    for (let y = -10; y <= H0.L + 12; y += 6) g.lineTo(sx(fairX(y) - 17), sy(y));
    for (let y = H0.L + 12; y >= -10; y -= 6) g.lineTo(sx(fairX(y) + 17), sy(y));
    g.fill();
    g.fillStyle = '#6cc04a'; g.beginPath(); g.ellipse(sx(0), sy(H0.L), 14 * k, 12 * k, 0, 0, 7); g.fill();
    g.fillStyle = '#4c9a33'; g.fillRect(sx(-3), sy(2), 6 * k, 4 * k); // the tee box
    if (H0.bunker) { g.fillStyle = '#e8d9a0'; g.beginPath(); g.ellipse(sx(H0.bunker.x), sy(H0.bunker.y), H0.bunker.rx * k, H0.bunker.ry * k, 0.3, 0, 7); g.fill(); }
    if (H0.pond) { g.fillStyle = '#3a78a8'; g.beginPath(); g.ellipse(sx(H0.pond.x), sy(H0.pond.y), H0.pond.rx * k, H0.pond.ry * k, 0, 0, 7); g.fill(); }
    for (const t of H0.trees) { g.fillStyle = '#24561e'; g.beginPath(); g.arc(sx(t.x), sy(t.y), t.r * k, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(sx(t.x) - t.r * k * 0.3, sy(t.y) - t.r * k * 0.3, t.r * k * 0.5, 0, 7); g.fill(); }
    // the flag
    g.fillStyle = '#111'; g.beginPath(); g.arc(sx(0), sy(H0.L), Math.max(2, 0.5 * k), 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(0), sy(H0.L)); g.lineTo(sx(0), sy(H0.L) - 26); g.stroke();
    g.fillStyle = '#e53935'; g.beginPath(); g.moveTo(sx(0), sy(H0.L) - 26); g.lineTo(sx(0) + 14, sy(H0.L) - 21); g.lineTo(sx(0), sy(H0.L) - 16); g.fill();
    // aim line, then the ball (in the air: higher = bigger + its shadow apart)
    let bx = ball.x, by = ball.y, hgt = 0;
    if (fly) { const u = fly.t / fly.dur, e = fly.putt ? 1 - (1 - u) * (1 - u) : u, c = fly.curve * 0.6 * e; bx = fly.x0 + Math.sin(fly.a + c) * fly.dist * e + fly.wx * e; by = fly.y0 + Math.cos(fly.a + c) * fly.dist * e + fly.wy * e; hgt = fly.putt ? 0 : Math.sin(u * Math.PI) * fly.dist * 0.18; }
    if (phase === 'aim' || phase === 'power' || phase === 'acc') {
      const d = club < 0 ? Math.min(toGreen() + 3, 30) : CLUBS[club][1] * 0.85;
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([5, 6]); g.beginPath(); g.moveTo(sx(ball.x), sy(ball.y)); g.lineTo(sx(ball.x + Math.sin(aim) * d), sy(ball.y + Math.cos(aim) * d)); g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(sx(bx), sy(by), 3, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(sx(bx), sy(by) - hgt * k * 0.5, 3 + hgt * 0.05, 0, 7); g.fill();
    // HUD: club, distance, wind arrow, the swing meter
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(8, 8, 170, 62);
    g.fillStyle = '#fff'; g.font = `600 15px ${BC}`; g.textAlign = 'left';
    g.fillText(`${club < 0 ? 'Putter' : CLUBS[club][0]} · ${Math.round(toGreen())} yd to pin`, 16, 28);
    g.fillText(`Stroke ${cur + 1} · Par ${H0.par}`, 16, 48);
    g.fillText(`Wind ${wind.s} mph`, 16, 64);
    g.save(); g.translate(150, 58); g.rotate(-wind.a); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(0, -9); g.lineTo(5, 6); g.lineTo(-5, 6); g.fill(); g.restore();
    if (phase === 'power' || phase === 'acc') {
      const mx = 40, mw = W - 80, my = H - 40, z0 = mx + mw * 0.2; // 0 at 20% in: the left 20% is the hook / slice zone
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(mx - 3, my - 3, mw + 6, 22);
      g.fillStyle = '#4caf50'; g.fillRect(z0, my, (mx + mw - z0) * (phase === 'acc' ? power : meter), 16);
      g.fillStyle = '#ffd23f'; g.fillRect(z0 - 2, my - 3, 4, 22);
      const nx = z0 + (mx + mw - z0) * meter; g.fillStyle = '#fff'; g.fillRect(nx - 1.5, my - 6, 3, 28);
    }
    g.fillStyle = '#ffd23f'; g.font = `24px ${PD}`; g.textAlign = 'right'; g.fillText(`HOLE ${H0.n}`, W - 12, 32);
  }
  setup(0);
  return { key, frame, close() {} };
}
