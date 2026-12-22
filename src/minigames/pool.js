// 8-ball on the table you walked up to (a bar's, or one of Leisure Time's), against one of the regulars. You stand behind
// the cue ball: turn the shot with the mouse, the arrows or a stick, hold to draw the cue back and let go to play; the
// white ball in the corner sets follow, draw and side. The physics and the shot finding are poolphys.js, the opponents
// rivals.js. opts: { table: { x, y, z, ry, idle: [meshes] }, list, ladder }
import * as THREE from 'three';
import * as st from './stage.js';
import * as sport from '../fitsport.js';
import { el, money, sfx, gauss, clamp, sleep } from './core.js';
import { L, H, R, MAXV, BREAK, simulate, rack, typeOf, bestShot, placeOk } from './poolphys.js';
import { rows, beat, rung, BAR } from './rivals.js';
import { stakeResult } from '../activities/prize.js';
import { drunk } from '../drunk.js';

const PU = sport.PU, BED = sport.BED, HEX = ['#f4f1e8', '#f0b918', '#1a49b0', '#cf2027', '#52247f', '#ef6f14', '#0e6f35', '#7a1719', '#101012'];
export default function pool(ctx) {
  const o = ctx.opts, T = o.table, list = o.list || BAR.pool, c0 = Math.cos(T.ry), s0 = Math.sin(T.ry);
  const loc = (x, y) => sport.poolXZ(x, y), W = (lx, y, lz) => [T.x + lx * c0 + lz * s0, T.y + y, T.z - lx * s0 + lz * c0], head = (a) => a + T.ry; // (a shot's angle: cos along the table, sin across it)
  const g = new THREE.Group(); g.position.set(T.x, T.y, T.z); g.rotation.y = T.ry; st.add(g); for (const m of T.idle || []) m.visible = false;
  const meshes = Array.from({ length: 16 }, (_, n) => { const m = sport.poolBall(n); m.quaternion.random(); g.add(m); return m; });
  const cueM = sport.cue(); cueM.rotation.order = 'YXZ'; cueM.visible = false; g.add(cueM); const stood = [0, 1].map((i) => { const m = sport.cue(i ? 0x1b3f8f : 0x5a1a14); m.rotation.set(Math.PI / 2 + 0.06, 0, 0); m.visible = false; g.add(m); return m; }); // (and the two stood on their butts while somebody waits)
  const ln = st.strokes(g);
  const tray = el('div', 'mg-tray'), spinEl = el('div', 'mg-spin', '<b></b><small>Spin</small>'), met = st.meter(ctx, 'Power'); ctx.body.append(tray, spinEl); spinEl.hidden = true;
  let balls = rack(), phase = 'setup', turn = 0, breaker = 0, groups = [null, null], isBreak = true, stake = 0, gen = 0, rollT = 0, ang = 0, power = 0, firstHit = null, potted = [], ai = null, tt = 0, lastSnd = 0, holdT = 0;
  let rv = null, idx = 0, w = null, high = false, tilt = 0.42, sx = 0, sy = 0, hand = [L * 0.2, H / 2], card = null, strike = -1, sinking = [], lastAng = 0;
  const cue = () => balls[0], left = (gr) => balls.filter((b) => !b.in && typeOf(b.n) === gr).length, who = (t) => (t ? rv.n : 'You');
  const legalFor = (p) => (b) => !b.in && b.n !== 0 && (!groups[p] ? b.n !== 8 : left(groups[p]) ? typeOf(b.n) === groups[p] : b.n === 8);
  // where somebody stands for a shot from (x, y) along a: back along the cue, clear of the table
  function stand(x, y, a) { const [bx, bz] = loc(x, y), dx = Math.sin(a), dz = Math.cos(a); let t = 0.72; for (; t < 3; t += 0.05) { const px = bx - dx * t, pz = bz - dz * t; if (Math.abs(px) > 0.76 + 0.3 || Math.abs(pz) > 1.315 + 0.3) break; } return [bx - dx * t, bz - dz * t, t]; }
  const WAIT = [[1.35, 1.75], [-1.35, 1.75], [1.35, -1.75], [-1.35, -1.75]].filter(([x, z]) => !o.clear || o.clear(...(([a, , b]) => [a, b])(W(x, 0, z))));
  const SD = o.side ?? 1; WAIT.sort((a, b) => Math.sign(a[0] * SD) - Math.sign(b[0] * SD)); // (across from the wide camera first)
  const waitAt = (isMe) => WAIT[isMe ? 1 : 0] || (WAIT[0] ? [WAIT[0][0] * 0.45, WAIT[0][1] * 1.12] : [isMe ? 1.35 : -1.35, 1.75]); // (never both on one spot)
  function rest(isMe) { const [x, z] = waitAt(isMe), [a, , b] = W(x, 0, z), h = Math.atan2(T.x - a, T.z - b); const m = stood[isMe ? 0 : 1], lh = h - T.ry, sx2 = x + Math.sin(lh) * 0.36 - Math.cos(lh) * 0.14, sz2 = z + Math.cos(lh) * 0.36 + Math.sin(lh) * 0.14, at = (y) => { const q = W(sx2, y, sz2); return { x: q[0], y: q[1], z: q[2] }; }, ik = { R: at(1.2), L: at(1.02) }; m.position.set(sx2, 1.462, sz2 - 0.09); m.visible = isMe || !!w;
    if (isMe) { st.placeMe(a, b, h); st.pose('cueStand', 0, 1, 'none', ik); } else if (w) { st.rivalAt(w, a, b, h); st.rivalPose(w, 'cueStand', 0, 1, null, ik); } }
  function wide(rate = 2.5) { const s = o.side ?? 1; st.view(W(1.62 * s, 1.94, 0), W(-0.1 * s, BED - 0.1, 0), 62, rate); }
  function takeAim(isMe, k) { // the body down on the shot, its hands on the cue
    const [x, z, t] = stand(cue().x, cue().y, ang), [a, , b] = W(x, 0, z), h = head(ang), [bx, bz] = loc(cue().x, cue().y), dx = Math.sin(ang), dz = Math.cos(ang), pull = pullOf(), P = (d, y) => { const q = W(bx - dx * d, y, bz - dz * d); return { x: q[0], y: q[1], z: q[2] }; };
    const back = clamp(t - 0.12, 0.62, 1.3) + pull, ik = { L: P(Math.max(0.24, Math.min(0.42, t - 0.4)), BED + 0.05), R: P(back, BED + 0.06 + back * 0.09) }; // (the bridge hand on the cloth or the rail)
    stood[isMe ? 0 : 1].visible = false; if (isMe) { st.placeMe(a, b, h); st.pose('cueAim', k, 1, 'none', ik); } else { st.rivalAt(w, a, b, h); st.rivalPose(w, 'cueAim', k, 1, null, ik); }
  }
  const pullOf = () => (strike >= 0 ? 0.02 + 0.24 * power * (1 - strike) - 0.1 * strike : 0.02 + 0.24 * power);
  function setCue(on) { cueM.visible = on; if (!on) return; const [bx, bz] = loc(cue().x, cue().y), d = R * PU + 0.004 + pullOf(), dx = Math.sin(ang), dz = Math.cos(ang), ox = -dz * sx * R * PU * 0.5, oz = dx * sx * R * PU * 0.5; cueM.position.set(bx - dx * d + ox, BED + R * PU * (1 + sy * 0.5) + d * 0.09, bz - dz * d + oz); cueM.rotation.set(-0.09, ang + Math.PI, 0); }
  function aimView(rate = 10) { if (high) { wide(5); st.hideMe(false); return; } const [bx, bz] = loc(cue().x, cue().y), dx = Math.sin(ang), dz = Math.cos(ang), d = 0.62 + tilt * 0.75; st.hideMe(true); st.view(W(bx - dx * d, BED + 0.14 + tilt * 0.75, bz - dz * d), W(bx + dx * 0.75, BED - 0.02, bz + dz * 0.75), 48, rate); }

  rest(true); wide(0); syncBalls(0); menu();
  function menu() {
    phase = 'setup'; setCue(false); ln.begin().end(); spinEl.hidden = true; tray.innerHTML = ''; ctx.keys(''); const Q = rows('pool', list, o.ladder);
    card = st.setup(ctx, o.ladder ? 'League night · 8-ball' : '8-ball', Q.rows, { go: 'Rack them up', change: Q.change, note: (v) => (o.ladder ? `Beaten ${rung('pool')} of ${list.length} on the pool ladder` : 'Pot your seven, then the 8. Fouls give ball in hand.') }); card.p.then((v) => { card = null; begin(v); });
  }
  function begin(v) {
    if (v.stake && !ctx.charge(v.stake)) return menu(); stake = v.stake; ctx.stake(stake * 2); idx = v.who; const same = rv === list[idx]; rv = list[idx]; gen++;
    if (!same) { st.dropRival(w); const [x, z] = waitAt(), [a, , b] = W(x, 0, z); w = st.rival(rv.look(), a, T.y, b, 0); }
    balls = rack(); groups = [null, null]; isBreak = true; turn = breaker; breaker = 1 - breaker; sfx.chip(); sinking = []; syncBalls(0); st.rivalSay(w, rv.line);
    ctx.say(stake ? `${rv.n} matches your ${money(stake)}` : `Friendly game with ${rv.n}`, '', 2500); beginTurn(true);
  }
  function show() {
    const ico = (n) => `<i class="${n > 8 ? 's' : 'f'}" style="--c:${HEX[n > 8 ? n - 8 : n]}"></i>`;
    tray.innerHTML = [0, 1].map((t) => { const gr = groups[t], own = gr ? balls.filter((b) => !b.in && typeOf(b.n) === gr).map((b) => b.n).sort((a, b) => a - b) : []; return `<div class="r${turn === t ? ' on' : ''}"><span class="nm">${who(t)}</span><span class="g">${gr ? (gr === 'solid' ? 'Solids' : 'Stripes') : 'Open'}</span>${gr ? (own.length ? own.map(ico).join('') : ico(8)) : ''}</div>`; }).join('');
  }
  const KEYS = '<kbd>Mouse</kbd> <kbd>←</kbd><kbd>→</kbd> Aim <kbd>Shift</kbd> Fine <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Spin <kbd>Hold click</kbd> / <kbd>Space</kbd> Power <kbd>R</kbd> High view';
  function beginTurn(inHand) {
    sx = sy = 0; power = 0; strike = -1; show(); showSpin();
    if (turn === 0) { rest(false); if (inHand) { phase = 'place'; cue().in = true; hand = [isBreak ? L * 0.2 : L * 0.25, H / 2]; st.hideMe(false); rest(true); wide(4); ctx.keys('<kbd>Mouse</kbd> <kbd>Arrows</kbd> Move the cue ball <kbd>Click</kbd> / <kbd>Space</kbd> Put it down'); ctx.say(isBreak ? 'Your break: put the cue ball behind the line' : 'Ball in hand: put it anywhere'); } else toAim(); }
    else { phase = 'ai'; st.hideMe(false); spinEl.hidden = true; rest(true); wide(3); ctx.keys('<kbd>Esc</kbd> Leave'); aiTurn(inHand, gen); if (!isBreak) ctx.say(`<b>${rv.n}</b> is at the table`, '', 1800); }
  }
  function toAim() { phase = 'aim'; const l = balls.filter(legalFor(0)).sort((a, b) => Math.hypot(a.x - cue().x, a.y - cue().y) - Math.hypot(b.x - cue().x, b.y - cue().y))[0]; ang = isBreak || !l ? Math.atan2(H / 2 - cue().y, L * 0.72 - cue().x) : Math.atan2(l.y - cue().y, l.x - cue().x); spinEl.hidden = false; ctx.keys(KEYS); aimView(5); const gr = groups[0]; ctx.say(isBreak ? 'Hit them hard' : gr ? (left(gr) ? `You're on <b>${gr}s</b>, ${left(gr)} left` : 'On the <b>8</b>: pot it to win') : 'Open table: pot either kind', '', 3200); }
  function shoot(a, v) {
    Object.assign(cue(), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: { f: sy * 0.95, s: sx } }); firstHit = null; potted = []; rollT = 0; phase = 'roll'; ctx.busy = true; lastAng = a; sfx.cue(clamp(v / MAXV, 0.2, 1)); spinEl.hidden = true; ln.begin().end();
  }
  const ev = {
    hit(a, b, rel) { if (firstHit == null && (a.n === 0 || b.n === 0)) firstHit = a.n || b.n; const now = performance.now(); if (now - lastSnd > 25) { lastSnd = now; sfx.clack(Math.min(1, rel / 70)); } },
    rail(v) { if (v > 4) sfx.rail(Math.min(1, v / 70)); },
    pot(b) { potted.push(b.n); sfx.pocket(); sinking.push({ n: b.n, t: 0 }); },
  };
  function settle() {
    ctx.busy = false; const me = turn, them = 1 - turn, objs = potted.filter((n) => n > 0), scratch = potted.includes(0), grp = groups[me], onEight = !!grp && left(grp) + objs.filter((n) => typeOf(n) === grp).length === 0;
    let foul = scratch || firstHit == null, why = scratch ? 'Cue ball down' : firstHit == null ? 'Nothing hit' : '';
    if (!foul && !isBreak) { const ok = grp ? (onEight ? firstHit === 8 : typeOf(firstHit) === grp) : firstHit !== 8; if (!ok) { foul = true; why = `Hit the ${firstHit === 8 ? '8' : typeOf(firstHit) + 's'} first`; } }
    if (objs.includes(8)) { if (isBreak) respot8(); else return over(onEight && !foul ? me : them, onEight && !foul ? 'The 8 is down' : foul ? 'Fouled on the 8' : 'The 8 went down early'); }
    if (!grp && !foul && !isBreak) { const f = objs.find((n) => n !== 8); if (f) { groups[me] = typeOf(f); groups[them] = groups[me] === 'solid' ? 'stripe' : 'solid'; st.shout(ctx, groups[me] === 'solid' ? 'SOLIDS' : 'STRIPES', me ? rv.n : 'are yours'); } }
    const potOwn = objs.some((n) => n !== 8 && (!groups[me] || typeOf(n) === groups[me])); isBreak = false;
    if (foul) { turn = them; st.shout(ctx, 'FOUL', why, me ? 'good' : 'bad'); if (scratch) cue().in = true; return beginTurn(true); }
    if (!potOwn) turn = them; else if (me && objs.length > 1) st.rivalSay(w, 'Two for one.'); beginTurn(false);
  }
  function respot8() { const b = balls.find((q) => q.n === 8); let x = L * 0.72; while (balls.some((p) => p !== b && !p.in && Math.hypot(p.x - x, p.y - H / 2) < 2 * R + 0.05)) x += 0.5; Object.assign(b, { in: false, x, y: H / 2, vx: 0, vy: 0 }); }
  function over(win, why) {
    phase = 'over'; gen++; const won = win === 0, up = won && o.ladder && beat('pool', idx); ctx.result(won); show(); st.hideMe(false); setCue(false); rest(true); rest(false); wide(2);
    st.shout(ctx, won ? 'YOU WIN' : 'YOU LOSE', why, won ? 'good' : 'bad'); if (stake) { if (won) ctx.pay(stake * 2, 'Pool'); stakeResult('pool', won ? stake : -stake); }
    ctx.say(won ? `<b>${why}.</b>${stake ? ` You take <b class="mg-money">${money(stake * 2)}</b>.` : ''}${up ? (list[idx + 1] ? ` ${list[idx + 1].n} wants a game.` : ' You top the pool ladder!') : ''}` : `<b>${why}.</b>${stake ? ` You lose ${money(stake)}.` : ` ${rv.n} wins.`}`, won ? 'good' : 'bad'); won ? sfx.win() : sfx.lose(); st.rivalSay(w, won ? 'Good shooting.' : 'Rack em again?'); stake = 0; ctx.stake(0); ctx.keys('<kbd>Space</kbd> Another rack <kbd>Esc</kbd> Leave');
  }
  // ---------- the other player ----------
  async function aiTurn(inHand, my) {
    const legal = legalFor(1), ok = async (ms) => { await sleep(ms); return !ctx.closed && my === gen; }; if (inHand) cue().in = true; if (!(await ok(800))) return; let shot = null;
    if (inHand) {
      let bp = null; for (let i = 0; i < 60; i++) { const x = isBreak ? 10 + Math.random() * 14 : R + Math.random() * (L - 2 * R), y = R + Math.random() * (H - 2 * R); if (!placeOk(balls, x, y, isBreak)) continue; const s = isBreak ? { score: 0 } : bestShot(balls, x, y, legal); if (s && (!bp || s.score > bp.s.score)) bp = { x, y, s }; }
      const p = bp || { x: L * 0.25, y: H / 2 }; if (!placeOk(balls, p.x, p.y)) { p.x = L * 0.2; p.y = H / 2; } Object.assign(cue(), { x: p.x, y: p.y, vx: 0, vy: 0, in: false }); sfx.clack(0.3); shot = isBreak ? null : bp?.s; if (!(await ok(500))) return;
    }
    if (isBreak) shot = { ang: Math.atan2(H / 2 - cue().y, L * 0.72 - cue().x), v: MAXV * BREAK * 0.96 }; shot ||= bestShot(balls, cue().x, cue().y, legal);
    if (!shot) { const t = balls.filter(legal).sort((a, b) => Math.hypot(a.x - cue().x, a.y - cue().y) - Math.hypot(b.x - cue().x, b.y - cue().y))[0]; shot = { ang: t ? Math.atan2(t.y - cue().y, t.x - cue().x) : Math.random() * 7, v: MAXV * 0.45 }; }
    const m = 1 - rv.sk; ai = { from: shot.ang + (Math.random() < 0.5 ? -1 : 1) * 0.25, to: shot.ang + gauss() * (0.0022 + m * m * 0.034), v: Math.min(shot.v * (1 + gauss() * (0.03 + m * 0.12)), MAXV * BREAK), t: 0, think: 1.0 + Math.random() * 0.7 }; ang = ai.from;
  }
  // ---------- hands ----------
  const ctl = st.controls(ctx, {
    edgeY: true,
    move(mx, my, fine) { if (phase === 'aim' || phase === 'load') { ang -= mx * (fine ? 0.00025 : 0.0019) * (phase === 'load' ? 0.15 : 1); if (!high) tilt = clamp(tilt + my * 0.0016, 0.05, 1.3); } else if (phase === 'place') { const q = o.side ?? 1; hand[0] = clamp(hand[0] - mx * 0.11 * q, R, isBreak ? L * 0.25 : L - R); hand[1] = clamp(hand[1] + my * 0.11 * q, R, H - R); } },
    stick(rx, ry, dt) { if (phase === 'aim' && (rx || ry)) { sx = clamp(sx + rx * dt * 1.6, -1, 1); sy = clamp(sy - ry * dt * 1.6, -1, 1); showSpin(); } },
    wheel(d) { if (phase === 'aim') { sy = clamp(sy - d * 0.12, -1, 1); showSpin(); } },
    down() { if (phase === 'place') { if (placeOk(balls, hand[0], hand[1], isBreak)) { Object.assign(cue(), { x: hand[0], y: hand[1], vx: 0, vy: 0, in: false }); sfx.clack(0.3); toAim(); } else sfx.click(); return false; } if (phase !== 'aim') return false; phase = 'load'; holdT = 0; met.set(0); },
    up() { if (phase !== 'load') return; met.set(null); if (power < 0.03) { phase = 'aim'; power = 0; return; } phase = 'strike'; strike = 0; },
    cancel() { if (phase === 'load') { phase = 'aim'; power = 0; met.set(null); } },
  });
  spinEl.addEventListener('mousedown', (e) => { e.stopPropagation(); if (phase !== 'aim') return; const b = spinEl.getBoundingClientRect(); sx = ((e.clientX - b.left) / b.width) * 2 - 1; sy = 1 - ((e.clientY - b.top) / b.height) * 2; showSpin(); });
  function showSpin() { const d = Math.hypot(sx, sy); if (d > 1) { sx /= d; sy /= d; } const b = spinEl.querySelector('b'); b.style.left = 50 + sx * 34 + '%'; b.style.top = 50 - sy * 34 + '%'; }
  // ---------- drawing ----------
  const ax = new THREE.Vector3(), qq = new THREE.Quaternion();
  function syncBalls() { for (const b of balls) { const m = meshes[b.n], sink = b.in && sinking.find((q) => q.n === b.n), [x, z] = loc(b.x, b.y); if (sink) { m.visible = sink.t < 0.35; m.position.set(x, BED + R * PU - sink.t * sink.t * 2.4, z); continue; } m.visible = !b.in; if (b.in) continue; const dx = x - m.position.x, dz = z - m.position.z, d = Math.hypot(dx, dz); if (d > 1e-5 && d < 0.3) m.quaternion.premultiply(qq.setFromAxisAngle(ax.set(dz / d, 0, -dx / d), d / (R * PU))); m.position.set(x, BED + R * PU, z); } }
  function guide() {
    const c = cue(), dx = Math.cos(ang), dy = Math.sin(ang); let s = Infinity, hit = null; ln.begin();
    for (const b of balls) { if (b.in || !b.n) continue; const mx = c.x - b.x, my = c.y - b.y, bb = mx * dx + my * dy, q = bb * bb - (mx * mx + my * my - 4 * R * R); if (q > 0) { const t = -bb - Math.sqrt(q); if (t > 0 && t < s) { s = t; hit = b; } } }
    for (const t of [dx > 0 ? (L - R - c.x) / dx : (R - c.x) / dx, dy > 0 ? (H - R - c.y) / dy : (R - c.y) / dy]) if (t > 0 && t < s) { s = t; hit = null; }
    const gx = c.x + dx * s, gy = c.y + dy * s, A = loc(c.x + dx * R, c.y + dy * R), B = loc(gx - dx * R, gy - dy * R), Q = loc(gx, gy), y = BED + 0.006, bad = hit && !legalFor(0)(hit); ln.dash(...A, ...B, y, 0.006, 0xffffff, 0.8, tt * 0.12).ring(...Q, R * PU, y, 0.0045, bad ? 0xff6a5a : 0xffffff, 0.9);
    if (hit) { const nx = (hit.x - gx) / (2 * R), ny = (hit.y - gy) / (2 * R), P0 = loc(hit.x + nx * R, hit.y + ny * R), cut = dx * nx + dy * ny, P1 = loc(hit.x + nx * (R + 13 * cut), hit.y + ny * (R + 13 * cut)); ln.seg(...P0, ...P1, y, 0.007, bad ? 0xff6a5a : 0xffd24a, 1, 0.1); const tx = dx - nx * cut, ty = dy - ny * cut; ln.seg(...Q, ...loc(gx + tx * 9, gy + ty * 9), y, 0.0045, 0x9fd0ff, 0.8, 0); }
    ln.end();
  }
  return {
    get dbg() { return { phase, balls, ang, turn, groups, stake, aim: (a) => { ang = a; }, best: () => bestShot(balls, cue().x, cue().y, legalFor(0)) }; },
    frame(dt) {
      tt += dt; ctl.frame(dt); for (const q of sinking) q.t += dt; if (w?.dead && stake && phase !== 'over') { ctx.pay(stake, 'Pool stake back'); stake = 0; ctx.stake(0); }
      if (phase === 'aim' || phase === 'load') { const d = (a, b) => (ctl.down(b) ? 1 : 0) - (ctl.down(a) ? 1 : 0), ux = d('KeyA', 'KeyD'), uy = d('KeyS', 'KeyW'); if (phase === 'aim' && (ux || uy)) { sx = clamp(sx + ux * dt * 1.5, -1, 1); sy = clamp(sy + uy * dt * 1.5, -1, 1); showSpin(); } if (phase === 'load') { holdT += dt; power = st.meterAt(holdT, 1.35); met.set(power); } takeAim(true, 0.5 + power * 0.5); setCue(true); guide(); aimView(); }
      else if (phase === 'strike') { strike = Math.min(1, strike + dt * 11); takeAim(true, 0.5 + power * 0.5 * (1 - strike) - strike * 0.4); setCue(true); if (strike >= 1) { const p = power, v = Math.max(4, Math.pow(p, 1.35) * MAXV * (isBreak ? BREAK : 1)); shoot(ang + gauss() * (0.0006 + 0.011 * drunk.lvl), v); } }
      else if (phase === 'ai' && ai) { ai.t += dt; const k = clamp(ai.t / ai.think, 0, 1); ang = ai.from + (ai.to - ai.from) * (1 - (1 - k) ** 3); const q = clamp((ai.t - ai.think) / 0.7, 0, 1); power = q * Math.pow(Math.min(1, ai.v / MAXV), 0.74); if (ai.t > ai.think + 0.85) strike = Math.min(1, Math.max(0, strike) + dt * 11); takeAim(false, 0.5 + power * 0.5); setCue(true); if (strike >= 1) { const a = ai; ai = null; ang = a.to; shoot(a.to, a.v); } }
      else if (phase === 'place') { const [x, z] = loc(...hand), ok = placeOk(balls, hand[0], hand[1], isBreak); meshes[0].visible = true; ln.begin().ring(x, z, R * PU * 1.7, BED + 0.006, 0.006, ok ? 0xffffff : 0xff5a4a, 1); if (isBreak) ln.dash(...loc(L * 0.25, 0.5), ...loc(L * 0.25, H - 0.5), BED + 0.006, 0.005, 0xffffff, 0.6); ln.end(); }
      if (phase === 'roll') {
        rollT += dt; if (rollT > 25) for (const b of balls) b.vx = b.vy = 0; const mv = simulate(balls, dt, ev);
        if (rollT > 0.28) setCue(false); if (turn === 0 && rollT > 0.45) { if (rollT - dt <= 0.45) { st.hideMe(false); rest(true); } if (high) wide(4); else { const c = loc(cue().in ? L / 2 : cue().x, cue().in ? H / 2 : cue().y), dx = Math.sin(lastAng), dz = Math.cos(lastAng); st.view(W(clamp(c[0] - dx * 1.5, -1.6, 1.6), 1.9, clamp(c[1] - dz * 1.5, -2.1, 2.1)), W(c[0] * 0.4 + dx * 0.4, BED - 0.1, c[1] * 0.4 + dz * 0.4), 58, 2.4); } } else if (turn === 1 && rollT > 0.6 && rollT - dt <= 0.6) rest(false);
        syncBalls(); if (!mv && rollT > 0.5) settle(); }
      else { syncBalls(); if (phase === 'place') { const [x, z] = loc(...hand); meshes[0].visible = true; meshes[0].position.set(x, BED + R * PU + 0.012, z); } }
    },
    key(e) { if (card) return card.key(e); if (phase === 'over' && (e.code === 'Space' || e.key === 'Enter')) { menu(); return true; } if (e.code === 'KeyR' || e.code === 'KeyV') { high = !high; return true; } if ((e.key === '[' || e.key === ']') && phase === 'aim') { sx = clamp(sx + (e.key === ']' ? 0.2 : -0.2), -1, 1); showSpin(); return true; } return ctl.key(e); },
    keyup(e) { ctl.keyup(e); },
    esc() { if (phase === 'load') { phase = 'aim'; power = 0; met.set(null); return true; } return false; },
    close(forced) { gen++; ctl.off(); for (const m of T.idle || []) m.visible = true; if (stake) { if (forced) ctx.pay(stake, 'Pool stake back'); else { ctx.result(false); stakeResult('pool', -stake); } } },
  };
}
