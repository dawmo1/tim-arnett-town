// Ten-pin bowling on a real lane of the alley you're in (Highland Park Bowl, High Five Lanes). Slide along the approach,
// line up on the arrows, put some hook on it, then hold to swing and let go in the green. The lane is oiled for the first
// 40 feet, so a hook skids and then bites; the pins are rigid bodies (pins.js). Alone or against a bowler, 10, 5 or 3
// frames. opts: { lane: { x, y, z, a, n, show(bool), wait: [x, z, h] }, place, screen(players, cur), done(score, frames) }
import * as THREE from 'three';
import * as st from './stage.js';
import * as P from './pins.js';
import * as sport from '../fitsport.js';
import { el, sfx, clamp, gauss, money, rumble } from './core.js';
import { ALLEY, rows } from './rivals.js';
import { drunk } from '../drunk.js';
import { stakeResult, best } from '../activities/prize.js';

// rolls = pins per ball; N frames, the last with its bonus balls. Running totals per frame (null = not known yet)
export function scoreFrames(rolls, N = 10) {
  const out = []; let r = 0, tot = 0;
  for (let f = 0; f < N; f++) {
    const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2]; if (a === undefined) break;
    const last = f === N - 1, three = a === 10 || a + (b ?? 0) === 10;
    if ((three ? c : b) === undefined) { out.push(null); break; }
    tot += a + b + (three ? c : 0); out.push(tot); r += !last && a === 10 ? 1 : 2;
  }
  return out;
}
export function where(rolls, N = 10) { // the frame and ball that's next (f = N: finished)
  let r = 0; for (let f = 0; f < N - 1; f++) { if (rolls[r] === undefined) return { f, b: 0 }; if (rolls[r] === 10) { r++; continue; } if (rolls[r + 1] === undefined) return { f, b: 1 }; r += 2; }
  const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2]; if (a === undefined) return { f: N - 1, b: 0 }; if (b === undefined) return { f: N - 1, b: 1 }; if ((a === 10 || a + b === 10) && c === undefined) return { f: N - 1, b: 2 }; return { f: N, b: 0 };
}
export function marks(rolls, N = 10) { // what's written in each frame's boxes
  const out = []; let r = 0; const m = (v) => (v ? String(v) : '-');
  for (let f = 0; f < N; f++) { const a = rolls[r], b = rolls[r + 1], c = rolls[r + 2], q = []; if (a === undefined) { out.push(q); continue; }
    if (f < N - 1) { if (a === 10) { q.push('X'); r++; } else { q.push(m(a)); if (b !== undefined) q.push(a + b === 10 ? '/' : m(b)); r += 2; } }
    else { q.push(a === 10 ? 'X' : m(a)); if (b !== undefined) q.push(a === 10 ? (b === 10 ? 'X' : m(b)) : a + b === 10 ? '/' : m(b)); if (c !== undefined) q.push(a === 10 && b !== 10 ? (b + c === 10 ? '/' : m(c)) : c === 10 ? 'X' : m(c)); } out.push(q); }
  return out;
}
const isSplit = (up) => { if (up.includes(0) || up.length < 2) return false; const s = up.map((i) => P.SPOTS[i]), seen = new Set([0]); for (let ch = true; ch;) { ch = false; s.forEach((q, i) => { if (!seen.has(i) && [...seen].some((j) => Math.hypot(q.x - s[j].x, q.z - s[j].z) < 0.42)) { seen.add(i); ch = true; } }); } return seen.size < s.length; };

export const SPEED = (p) => 5 + 4.2 * p, GOOD = [0.7, 0.86]; // m/s off the meter; the part of it that comes off the hand clean
// how a rival plays a shot: the line that brings the ball to a point at the pins, then their hand's error
export function rivalShot(sk, up, id = 0) {
  const hook = -(0.35 + 0.45 * sk), v = 6.6 + sk + gauss() * 0.15, x = 0.12; let aim = 0.068;
  if (up.length < 10) { const q = up.map((i) => P.SPOTS[i]).sort((a, b) => a.z - b.z)[0], more = up.map((i) => P.SPOTS[i].x).filter((w) => Math.abs(w - q.x) < 0.4); aim = q.x + (more.reduce((a, b) => a + b, 0) / more.length - q.x) * 0.4; }
  aim += gauss() * (0.012 + (1 - sk) * 0.15); let lo = -0.08, hi = 0.12; for (let i = 0; i < 24; i++) { const a = (lo + hi) / 2, b = P.trace({ x, ang: a, v, hook }); b.gut > 0 || (!b.gut && b.x > aim) ? (hi = a) : (lo = a); }
  return { x, ang: (lo + hi) / 2 + gauss() * (0.0006 + (1 - sk) * 0.002), v, hook };
}

export default function bowling(ctx) {
  const o = ctx.opts, L = o.lane, dx = Math.sin(L.a), dz = Math.cos(L.a), W = (x, y, d) => [L.x - dz * x + dx * d, L.y + y, L.z + dx * x + dz * d];
  const g = new THREE.Group(); g.position.set(L.x, L.y, L.z); g.rotation.y = L.a + Math.PI; st.add(g); // (its own +x = the bowler's right, -z = down the lane)
  const pinM = P.SPOTS.map(() => { const m = new THREE.Mesh(sport.pinGeo(true), sport.sportMat); m.userData.shared = true; m.castShadow = true; g.add(m); return m; });
  const mine = sport.bowlBall(o.ball ?? 0), theirs = sport.bowlBall(2); for (const b of [mine, theirs]) { b.visible = false; st.add(b); }
  const sweep = new THREE.Mesh(sport.tint(new THREE.BoxGeometry(1.5, 0.17, 0.05), 0x2a2838), sport.sportMat); sweep.position.set(0, 0.7, -P.LANE + 0.5); sweep.visible = false; g.add(sweep);
  const LN = 46, lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LN * 6), 3)); lineG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LN * 8), 4)); { const I = []; for (let i = 0; i < LN - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); lineG.setIndex(I); }
  const line = new THREE.Mesh(lineG, st.lineMat); line.frustumCulled = false; line.renderOrder = 3; line.visible = false; g.add(line);
  const sheet = el('div', 'mg-sheet'), hookEl = el('div', 'mg-hook', 'Hook <i></i><b></b>'), met = st.meter(ctx, 'Swing', GOOD); hookEl.hidden = true; ctx.body.append(sheet, hookEl);
  let N = 10, players = [], cur = 0, phase = 'setup', deck = null, ball = null, x0 = 0.12, ang = 0, hook = -0.35, holdT = 0, walkT = 0, shot = null, t = 0, stake = 0, rv = null, w = null, roll = null, fast = false, before = [], after = [], hitT = 0, card = null, oil = 1, gen = 0;
  const pinPose = (m, x, y, z, q) => { m.position.set(x, y, -z); if (q) m.quaternion.set(-q.x, -q.y, q.z, q.w); else m.quaternion.identity(); };
  const showPins = (up, y = 0) => pinM.forEach((m, i) => { m.visible = up.includes(i); if (m.visible) pinPose(m, P.SPOTS[i].x, y, P.SPOTS[i].z); });
  const ALL = P.SPOTS.map((_, i) => i);
  L.show?.(false); showPins(ALL); ctx.keys('');
  const bodyX = () => x0 - 0.24;
  st.placeMe(...(([a, , c]) => [a, c])(W(bodyX(), 0, -4.05)), L.a); st.view(W(0.9, 1.75, -7.4), W(0.1, 0.4, 6), 46);

  menu();
  function menu() {
    phase = 'setup'; line.visible = false; hookEl.hidden = true;
    const R = rows('bowl', ALLEY, false, { t: 'On your own', v: -1, sub: `Best game ${best('bowl') ?? '-'}` });
    R.rows.push({ id: 'n', label: 'Frames', i: 0, opts: [{ t: '10 frames', v: 10, sub: 'The full game' }, { t: '5 frames', v: 5, sub: 'Half a game' }, { t: '3 frames', v: 3, sub: 'A quick one' }] });
    card = st.setup(ctx, `${L.n ? 'Lane ' + L.n : 'Bowling'}`, R.rows, { go: 'Bowl', change: R.change, note: (v) => (v.n === 10 ? 'House prizes for a full game: 120 and up' : 'House prizes are for full games only') });
    card.p.then((v) => { card = null; begin(v); });
  }
  async function begin(v) {
    if (v.stake && !ctx.charge(v.stake)) return menu();
    stake = v.stake || 0; N = v.n; ctx.stake(stake * 2); const my = ++gen;
    players = [{ n: 'You', rolls: [] }]; rv = v.who >= 0 ? ALLEY[v.who] : null; if (rv) players.push({ n: rv.n, rolls: [], npc: true });
    if (w && w.rv !== rv) { st.dropRival(w); w = null; }
    if (rv && !w) { const [a, b, h] = L.wait || [...(([p, , q]) => [p, q])(W(1.6, 0, -5.6)), L.a]; w = st.rival(rv.look(), a, L.y - (o.drop ?? 0), b, h); if (w) { w.rv = rv; w.home = [a, b, h]; st.rivalSay(w, rv.line); } }
    phase = 'wait'; ctx.say('Setting them up…');
    try { await P.loadPhysics(); } catch { ctx.say('The pinsetter is jammed. Try again in a moment.', 'bad'); if (stake) { ctx.pay(stake, 'Bowling stake back'); stake = 0; } return; }
    if (ctx.closed || my !== gen) return; deck ||= new P.Deck(); oil = 0.88 + Math.random() * 0.24; cur = 0; after = ALL; turn();
  }
  function turn() {
    const p = players[cur], q = where(p.rolls, N); draw();
    if (q.f >= N) { if (players.length > 1 && cur === 0 && where(players[1].rolls, N).f < N) { cur = 1; after = ALL; return turn(); } return over(); }
    before = after.length && after.length < 10 ? after : ALL; showPins(before); deck.rack(before); mine.visible = theirs.visible = false; t = 0;
    if (p.npc) { phase = 'npc'; const [a, , b] = W(-0.12, 0, -4.05); st.rivalAt(w, a, b, L.a); st.rivalPose(w, 'bowl', 0); const [mx, , mz] = W(-1.5, 0, -6.2); st.placeMe(mx, mz, L.a); st.pose(null); st.view(W(-1.7, 1.55, -6.6), W(0.25, 0.75, 0), 50); theirs.visible = true; line.visible = false; hookEl.hidden = true; ctx.keys('<kbd>Space</kbd> Hurry it along <kbd>Esc</kbd> Leave'); ctx.say(`<b>${p.n}</b> to bowl`, '', 1600); }
    else { phase = 'aim'; if (w) { st.rivalAt(w, ...w.home); st.rivalPose(w, null); } mine.visible = true; hookEl.hidden = false; aimCam(); st.pose('bowl', 0); ctx.keys('<kbd>Mouse</kbd> <kbd>←</kbd><kbd>→</kbd> Aim <kbd>A</kbd><kbd>D</kbd> Step across <kbd>Wheel</kbd> <kbd>↑</kbd><kbd>↓</kbd> Hook <kbd>Hold click</kbd> / <kbd>Space</kbd> Swing, let go in the green'); if (q.f === 0 && q.b === 0) ctx.say('Line up on the arrows. A hook bites once it is off the oil.', '', 5000); }
  }
  const aimCam = () => { const [a, , b] = W(bodyX(), 0, -4.05); st.placeMe(a, b, L.a); st.view(W(x0 + 0.62, 1.72, -6.5), W(x0 * 0.4 + 0.12, -0.25, 9), 42, 9); };
  const ctl = st.controls(ctx, {
    move(mx, my, fine, src) { if (phase !== 'aim') return; const k = fine ? 0.25 : 1; if (src === 'keys') { ang = clamp(ang + mx * 0.00009 * k, -0.075, 0.075); hook = clamp(hook - my * 0.0022, -1, 1); } else ang = clamp(ang + mx * 0.00008 * k, -0.075, 0.075); },
    stick(rx, ry, dt) { if (phase === 'aim') x0 = clamp(x0 + rx * dt * 0.7, -0.42, 0.42); },
    wheel(d) { if (phase === 'aim') hook = clamp(hook + d * 0.05, -1, 1); },
    down() { if (phase === 'npc' || phase === 'roll' || phase === 'pins' || phase === 'sweep') { if (players[cur].npc) fast = true; return false; } if (phase !== 'aim') return false; phase = 'load'; holdT = 0; met.set(0); return true; },
    up() { if (phase !== 'load') return; const p = st.meterAt(holdT, 1.05); met.set(null); if (holdT < 0.12) { phase = 'aim'; return; } const off = Math.max(0, GOOD[0] - p, p - GOOD[1]); shot = { x: x0, v: SPEED(p), ang: ang + gauss() * (0.0011 + off * 0.03 + drunk.lvl * 0.008), hook: clamp(hook * (1 + gauss() * (0.03 + off * 0.25)), -1.2, 1.2) }; if (off) ctx.say(p < GOOD[0] ? 'Let go early' : 'Held on too long', 'bad', 1400); else ctx.say('Clean release', 'good', 1200); phase = 'walk'; walkT = 0; line.visible = false; hookEl.hidden = true; },
    cancel() { if (phase === 'load') { phase = 'aim'; met.set(null); } },
  });
  function drawLine() {
    const b = P.launch({ x: x0, ang, v: SPEED(0.78), hook }), A = lineG.attributes.position.array, C = lineG.attributes.color.array; let i = 0, nd = 0.05; const end = 13.4;
    while (i < LN && b.z < end + 1) { P.rollStep(b, 1 / 120); if (b.z >= nd) { nd += end / LN; const f = 1 - i / LN, q = 0.022; for (const s of [0, 1]) { A[(i * 2 + s) * 3] = b.x + (s ? q : -q); A[(i * 2 + s) * 3 + 1] = b.gut ? 0.012 : 0.012; A[(i * 2 + s) * 3 + 2] = -b.z; const c = (i * 2 + s) * 4; C[c] = b.gut ? 1 : 1; C[c + 1] = b.gut ? 0.25 : 0.86; C[c + 2] = b.gut ? 0.2 : 0.35; C[c + 3] = Math.min(1, f * 1.5); } i++; } }
    lineG.setDrawRange(0, Math.max(0, i - 1) * 6); lineG.attributes.position.needsUpdate = lineG.attributes.color.needsUpdate = true; line.visible = true; hookEl.querySelector('b').style.left = 50 + hook * 50 + '%';
  }
  const hv = new THREE.Vector3();
  const inHand = (ch, m) => { const h = ch.bones?.handR; if (!h) return; ch.g.updateMatrixWorld(true); h.getWorldPosition(hv); m.position.set(hv.x, hv.y - 0.12, hv.z); };
  function release(s, m) {
    ball = P.launch({ ...s, hook: s.hook * oil }); m.visible = true; phase = 'roll'; t = 0; sfx.thud(); roll = rumble();
  }
  const setBall = (m, x, y, z) => m.position.set(...W(x, y, z));
  function stepRoll(dt, m) {
    const n = Math.max(1, Math.ceil(dt * 120)), wasGut = ball.gut; for (let i = 0; i < n; i++) P.rollStep(ball, dt / n);
    if (ball.gut && !wasGut) sfx.crash(); roll?.set(0.1 + Math.abs(ball.vz) * 0.028, 90 + Math.abs(ball.vz) * 32 + (ball.gut ? 180 : 0));
    setBall(m, ball.x, ball.y, ball.z); m.rotation.set(0, L.a, 0); m.rotateX(ball.roll);
    const d = Math.min(ball.z - 2.7, P.LANE - 4.6), late = clamp((ball.z - 9) / 6, 0, 1); st.view(W(ball.x * 0.35 * (1 - late) + 0.5 * late, 0.95 + late * 0.35, d), W(ball.x * 0.5 * (1 - late), 0.12, Math.min(ball.z + 5, P.LANE + 0.4)), 48 - 10 * late, 7);
    if (!ball.gut && ball.z > P.LANE - P.BALL_R - 0.3) { deck.throwBall({ ...ball, hook: ball.hook }); phase = 'pins'; t = 0; } else if (ball.z > P.DECK_END + 0.35) { sfx.crash(); m.visible = false; phase = 'pins'; t = 1.6; }
  }
  function stepPins(dt, m) {
    t += dt; let left = dt; while (left > 0) { deck.step(Math.min(0.05, left)); left -= 0.05; }
    hitT -= dt; for (const h of deck.hits) if (hitT <= 0 && h.v > 0.7) { sfx.pin(Math.min(1, h.v / 5)); hitT = 0.013; }
    if (deck.ball) { const p = deck.ball.translation(), q = deck.ball.rotation(); setBall(m, p.x, p.y, p.z); g.updateMatrixWorld(); m.quaternion.copy(g.quaternion).multiply(new THREE.Quaternion(-q.x, -q.y, q.z, q.w)); if (p.z > P.DECK_END + 0.3 && m.visible) { m.visible = false; sfx.crash(); roll?.stop(); roll = null; } if (m.visible) roll?.set(0.14, 220); }
    for (const p of deck.pins) { const a = p.b.translation(); pinPose(pinM[p.i], a.x, a.y, a.z, p.b.rotation()); pinM[p.i].visible = a.y > -0.3; }
    if ((t > 1.7 && deck.still()) || t > 6) scored(m);
  }
  function scored(m) {
    roll?.stop(); roll = null; m.visible = false; deck.clearBall(); const pl = players[cur], q = where(pl.rolls, N), up = deck.up(), n = before.length - up.length; pl.rolls.push(n);
    const all = up.length === 0, first = before.length === 10; after = up; phase = 'sweep'; t = 0; draw();
    const run = all && first ? (() => { let k = 0; for (let i = pl.rolls.length - 1; i >= 0 && pl.rolls[i] === 10; i--) k++; return k; })() : 0;
    if (all && first) { st.shout(ctx, run >= 3 ? (run === 3 ? 'TURKEY!' : `${run} IN A ROW!`) : run === 2 ? 'DOUBLE!' : 'STRIKE!', '', 'good'); sfx.win(); } else if (all) { st.shout(ctx, 'SPARE!', '', 'good'); sfx.coin(); } else if (!n && ball?.gut) { st.shout(ctx, 'GUTTER', '', 'bad'); } else st.shout(ctx, String(n), first && isSplit(up) ? 'Split' : n === 1 ? 'pin' : 'pins');
    if (pl.npc ? all : false) st.rivalSay(w, all && first ? 'Right in the pocket!' : 'Picked it up.'); else if (!pl.npc && all && first && w) st.rivalSay(w, ['Nice ball.', 'Show-off.', 'Lucky pocket.'][Math.floor(Math.random() * 3)]);
    if (all) after = ALL; const nx = where(pl.rolls, N); if (nx.f !== q.f) { after = ALL; pl.end = true; } else pl.end = false;
  }
  // the machine: the pins still up are lifted, the bar sweeps the rest into the pit, a new set (or the ones left) comes down
  function stepSweep(dt) {
    t += dt; const up = deck.up(), pl = players[cur], keep = pl.end ? [] : up; const a = clamp((t - 0.5) / 0.35, 0, 1), b = clamp((t - 0.85) / 0.55, 0, 1), c = clamp((t - 1.4) / 0.35, 0, 1), d = clamp((t - 1.75) / 0.6, 0, 1);
    sweep.visible = t > 0.5 && t < 2.3; sweep.position.set(0, 0.7 - 0.6 * a + 0.6 * d, -(P.LANE - 0.5) - 1.75 * (b - c));
    for (const p of deck.pins) { const m = pinM[p.i], s = keep.includes(p.i); if (s && d < 1) m.position.y = 0.62 * a * (1 - d) + 0.001; else if (!s && b > 0) { const lim = P.LANE - 0.44 + 1.75 * b; if (-m.position.z < lim) m.position.z = -lim; if (b >= 1) m.visible = false; } }
    if (d > 0 && after.length === 10) showPins(ALL, 0.62 * (1 - d)); else if (d > 0) showPins(after, 0.62 * (1 - d));
    if (t > 2.45) { sweep.visible = false; if (pl.end && players.length > 1) { const o2 = 1 - cur; if (where(players[o2].rolls, N).f < N || cur === 0) cur = o2; } fast = false; turn(); }
  }
  function draw() {
    sheet.innerHTML = players.map((p, i) => { const f = scoreFrames(p.rolls, N), m = marks(p.rolls, N), q = where(p.rolls, N); return `<div class="r${i === cur && phase !== 'over' ? ' on' : ''}"><span class="nm">${p.n}</span>${m.map((k, j) => `<span class="f${j === N - 1 ? ' last' : ''}${i === cur && j === q.f ? ' now' : ''}"><i>${k.join('')}</i><b>${f[j] ?? ''}</b></span>`).join('')}<span class="tot">${total(p)}</span></div>`; }).join('');
    o.screen?.(players.map((p) => ({ n: p.n, m: marks(p.rolls, N), f: scoreFrames(p.rolls, N), t: total(p) })), cur, N);
  }
  const total = (p) => { const f = scoreFrames(p.rolls, N).filter((v) => v != null); return f.length ? f[f.length - 1] : 0; };
  function over() {
    phase = 'over'; const s = total(players[0]), r = players[1] && total(players[1]); draw(); mine.visible = theirs.visible = line.visible = false; hookEl.hidden = true; ctx.keys('<kbd>Space</kbd> Another game <kbd>Esc</kbd> Leave');
    const got = o.done?.(s, N) || {}; if (got.pay) ctx.paid(got.pay); let msg = `<b>${s}</b>${got.rec ? ' · your best yet' : ''}${got.pay ? ` · house prize <b class="mg-money">${money(got.pay)}</b>` : ''}`;
    if (players[1]) { const won = s > r, tie = s === r; if (!tie) ctx.result(won); st.shout(ctx, tie ? 'ALL SQUARE' : won ? 'YOU WIN' : `${players[1].n} WINS`.toUpperCase(), `${s} to ${r}`, won ? 'good' : tie ? '' : 'bad'); if (stake) { if (won) ctx.pay(stake * 2, 'Bowling'); else if (tie) ctx.pay(stake, 'Bowling stake back'); stakeResult('bowl', tie ? 0 : won ? stake : -stake); msg += won ? ` · you take <b class="mg-money">${money(stake * 2)}</b>` : tie ? ' · stakes back' : ` · you lose ${money(stake)}`; } st.rivalSay(w, won ? 'Good game. Shoes back at the desk.' : 'Better luck next time.'); won ? sfx.jackpot() : tie || sfx.lose(); }
    else { st.shout(ctx, String(s), s >= 200 ? 'What a game' : s >= 120 ? 'Good game' : 'Game over', s >= 120 ? 'good' : ''); s >= 120 && sfx.win(); }
    stake = 0; ctx.stake(0); ctx.say(msg, got.pay || (players[1] && s > r) ? 'good' : ''); st.pose(null); st.view(W(1.5, 1.7, -7.6), W(-0.3, 1.1, -3), 48, 3); const [a, , b] = W(-0.3, 0, -4.05); st.placeMe(a, b, L.a + Math.PI);
  }
  return {
    // (for the checks) what's going on
    get dbg() { return { phase, players, N, after, x0, ang, hook, shot, set: (v) => { ({ x0 = x0, ang = ang, hook = hook } = v); } }; },
    frame(dt) {
      ctl.frame(dt); if (w?.dead && stake) { ctx.pay(stake, 'Bowling stake back'); stake = 0; ctx.stake(0); }
      if (phase === 'aim' || phase === 'load') { if (ctl.down('KeyA') || ctl.down('KeyD')) x0 = clamp(x0 + (ctl.down('KeyD') ? 1 : -1) * dt * 0.45, -0.42, 0.42); aimCam(); drawLine(); inHand(st.me().ch, mine); if (phase === 'load') { holdT += dt; met.set(st.meterAt(holdT, 1.05)); st.pose('bowl', Math.min(0.16, holdT * 0.2)); } else st.pose('bowl', 0); }
      else if (phase === 'walk') { walkT += dt; const k = Math.min(1, walkT / 1.25), [a, , b] = W(bodyX() - 0.05 * k, 0, -4.05 + 3.85 * Math.min(1, k / 0.8)); st.placeMe(a, b, L.a); st.pose('bowl', 0.16 + 0.84 * k * 0.86); st.view(W(x0 + 0.62, 1.55, -6.3 + 3 * k), W(x0 * 0.4, 0, 8), 44, 6); inHand(st.me().ch, mine); if (k >= 0.86) { release(shot, mine); st.pose('bowl', 0.9); } }
      else if (phase === 'npc') { const f = fast ? 4 : 1; t += dt * f; const k = clamp((t - 1.0) / 1.25, 0, 1), [a, , b] = W(-0.12 - 0.05 * k, 0, -4.05 + 3.85 * Math.min(1, k / 0.8)); st.rivalAt(w, a, b, L.a); st.rivalPose(w, 'bowl', k * 0.88); if (w) inHand(w.ch, theirs); if (k >= 0.86) { const s = rivalShot(rv.sk, before); release({ ...s, hook: s.hook / oil }, theirs); st.rivalPose(w, 'bowl', 0.9); } }
      else if (phase === 'roll') { t += dt; const m = players[cur].npc ? theirs : mine; for (let i = 0; i < (fast ? 4 : 1) && phase === 'roll'; i++) stepRoll(dt, m); if (players[cur].npc) st.rivalPose(w, 'bowl', Math.min(1, 0.88 + t * 0.3)); else st.pose('bowl', Math.min(1, 0.9 + t * 0.3)); }
      else if (phase === 'pins') stepPins(dt * (fast ? 2.5 : 1), players[cur].npc ? theirs : mine);
      else if (phase === 'sweep') stepSweep(dt * (fast ? 2.5 : 1));
    },
    key(e) { if (card) return card.key(e); if (phase === 'over' && (e.code === 'Space' || e.key === 'Enter')) { menu(); return true; } if (phase === 'aim' && (e.key === '[' || e.key === ']')) { x0 = clamp(x0 + (e.key === ']' ? 0.04 : -0.04), -0.42, 0.42); return true; } return ctl.key(e); },
    keyup(e) { ctl.keyup(e); },
    esc() { if (phase === 'load') { phase = 'aim'; met.set(null); return true; } return false; },
    close(forced) { gen++; ctl.off(); roll?.stop(); deck?.free(); deck = null; L.show?.(true); o.screen?.(null); if (stake) { if (forced) ctx.pay(stake, 'Bowling stake back'); else { ctx.result(false); stakeResult('bowl', -stake); } } },
  };
}
