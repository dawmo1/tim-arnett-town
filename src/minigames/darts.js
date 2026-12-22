// Darts at the board on the wall, against one of the regulars: 301, 501 or cricket, three darts each. The aim drifts with
// your arm; hold to draw back and steady (the ring closes, and opens again if you hang on too long), let go to throw.
// opts: { board: { x, y (the floor), z, h (the way the board faces) }, list, ladder }
import * as THREE from 'three';
import * as st from './stage.js';
import * as sport from '../fitsport.js';
import { el, money, sfx, gauss, clamp, sleep } from './core.js';
import { scoreAt, checkout, npcAim01, npcAimCricket, hitCricket, wonCricket, CRICKET } from './dartsrules.js';
import { rows, beat, rung, BAR } from './rivals.js';
import { stakeResult, best, record } from '../activities/prize.js';
import { drunk } from '../drunk.js';

export default function darts(ctx) {
  const o = ctx.opts, B = o.board, list = o.list || BAR.darts, c = Math.cos(B.h), s = Math.sin(B.h), Y = sport.BOARD_Y, Z = sport.BOARD_Z;
  const W = (x, y, z) => [B.x + x * c + z * s, B.y + y, B.z - x * s + z * c], OCHE = Z + sport.THROW, H = B.h + Math.PI; // (the board's frame: x to its right as it faces you, z out of the wall)
  const g = new THREE.Group(); g.position.set(B.x, B.y, B.z); g.rotation.y = B.h; st.add(g); const mk = (col) => Array.from({ length: 3 }, () => { const d = sport.dart(col); d.visible = false; g.add(d); return d; }), mine = mk(0x2f7fff), theirs = mk(0xe0393e), ln = st.strokes(g);
  const chalk = el('div', 'mg-chalkb'); ctx.body.append(chalk);
  let phase = 'setup', turn = 0, gen = 0, stake = 0, rv = null, idx = 0, w = null, mode = '501', dbl = true, P = [], start = 0, thrown = [], ax = 0, ay = -60, tw = 0, holdT = 0, fly = null, card = null, tossK = -1, first = 1, best3 = 0;
  const pos = (z, x = 0) => { const q = W(x, 0, z); return [q[0], q[2]]; };
  const sd = B.side || 1;
  const mePlay = () => { st.placeMe(...pos(OCHE + 0.2, 0.16), H); }, meWait = () => { st.placeMe(...pos(OCHE + 1.15, -0.75 * sd), H + 0.3 * sd); st.pose(null); };
  const hisPlay = () => st.rivalAt(w, ...pos(OCHE + 0.22, 0.16), H), hisWait = () => { st.rivalAt(w, ...pos(OCHE + 0.75, 1.1 * sd), H - 0.35 * sd); st.rivalPose(w, null); };
  const eye = (rate = 6) => st.view(W(ax * 0.00025, Y + 0.02, OCHE - 0.55), W(ax * 0.0005, Y - ay * 0.0004, 0), 22, rate), wide = (rate = 3) => st.view(W(0.95 * sd, 1.72, OCHE + 1.0), W(-0.15 * sd, 1.5, 0.5), 44, rate);
  st.placeMe(...pos(OCHE + 0.5), H); st.view(W(0.8 * sd, 1.7, OCHE + 1.4), W(0, 1.6, 0), 40); menu();

  function menu() {
    phase = 'setup'; clear(); ln.begin().end(); chalk.hidden = true; ctx.keys(''); st.hideMe(false); const Q = rows('darts', list, o.ladder);
    Q.rows.splice(1, 0, { id: 'mode', label: 'Game', i: 0, opts: [{ t: '301', v: '301', sub: 'Any finish: the quick one' }, { t: '501', v: '501', sub: 'Finish on a double' }, { t: 'Cricket', v: 'cricket', sub: 'Close 15 to 20 and the bull' }] });
    card = st.setup(ctx, o.ladder ? 'League night · Darts' : 'Darts', Q.rows, { go: 'Throw', change: (rs, q) => { const f = [rs[0], rs[2]]; Q.change(f, q); }, note: () => (o.ladder ? `Beaten ${rung('darts')} of ${list.length} on the darts ladder` : `Best three darts: ${best('darts3') ?? '-'}`) }); card.p.then((v) => { card = null; begin(v); });
  }
  function begin(v) {
    if (v.stake && !ctx.charge(v.stake)) return menu(); stake = v.stake; ctx.stake(stake * 2); idx = v.who; const same = rv === list[idx]; rv = list[idx]; mode = v.mode; dbl = mode === '501'; gen++; best3 = 0;
    if (!same) { st.dropRival(w); w = st.rival(rv.look(), ...(([a, b]) => [a, B.y, b])(pos(OCHE + 0.75, 1.1 * sd)), H); }
    P = [0, 1].map(() => (mode === 'cricket' ? { s: 0, m: {} } : { s: +mode })); first = 1 - first; turn = first; chalk.hidden = false; sfx.chip(); st.rivalSay(w, rv.line); ctx.say(stake ? `${rv.n} puts up ${money(stake)} too` : `Friendly game with ${rv.n}`, '', 2600); next(true);
  }
  function clear() { for (const d of [...mine, ...theirs]) d.visible = false; thrown = []; }
  function next(now) {
    clear(); start = P[turn].s; board(); const my = gen; if (turn === 0) { phase = 'aim'; hisWait(); mePlay(); st.hideMe(true); ax = gauss() * 30; ay = -60 + gauss() * 30; eye(now ? 0 : 5); ctx.keys('<kbd>Mouse</kbd> <kbd>Arrows</kbd> Aim <kbd>Hold click</kbd> / <kbd>Space</kbd> Draw back, let go when the ring is small <kbd>Right-click</kbd> Lower it'); }
    else { phase = 'npc'; st.hideMe(false); meWait(); hisPlay(); wide(now ? 0 : 4); ctx.keys('<kbd>Esc</kbd> Leave'); theirTurn(my); }
  }
  const NAME = (i) => (i ? rv.n : 'You');
  function board() {
    const cr = mode === 'cricket', M = ['', '/', 'X', '&#8855;'], hint = !cr && turn === 0 && phase !== 'over' ? checkout(P[0].s, 3 - thrown.length, dbl) : null;
    chalk.innerHTML = `<div class="h">${[0, 1].map((i) => `<div class="${i === turn && phase !== 'over' ? 'on' : ''}"><span></span><b>${P[i]?.s ?? ''}</b></div>`).join('')}</div>${cr ? `<table>${CRICKET.map((n) => `<tr><td>${M[P[0].m[n] || 0]}</td><td>${n === 25 ? 'BULL' : n}</td><td>${M[P[1].m[n] || 0]}</td></tr>`).join('')}</table>` : ''}<div class="d">${thrown.map((d) => `<span>${d.label}</span>`).join('')}</div>${cr ? '' : `<div class="o">${hint ? 'Out: ' + hint.join(' · ') : ''}</div>`}`; chalk.querySelectorAll('.h span').forEach((q, i) => { q.textContent = NAME(i); });
  }
  // where the hand really points: the aim plus the arm's drift. r = how big the ring is (mm)
  const drift = () => { const a = 7 + drunk.lvl * 26; return [a * (Math.sin(tw * 1.7) + 0.5 * Math.sin(tw * 4.1 + 1.3)) / 1.5, a * (Math.cos(tw * 1.3 + 0.4) + 0.5 * Math.sin(tw * 3.3)) / 1.5]; };
  const spread = () => { if (phase !== 'load') return 26 + drunk.lvl * 20; const t = holdT; return (t < 0.75 ? 26 - 20.5 * (t / 0.75) : t < 1.35 ? 5.5 : 5.5 + (t - 1.35) * 16) * (1 + drunk.lvl * 0.7); };
  const aimNow = () => { const [a, b] = drift(), k = phase === 'load' ? clamp(1 - holdT * 0.7, 0.42, 1) : 1; return [ax + a * k, ay + b * k]; };
  function toss(i, x, y, from) { const set = i ? theirs : mine, d = set[thrown.length]; d.visible = true; fly = { d, x, y, i, t: 0, from, roll: Math.random() * 6, tl: gauss() * 0.05, tp: 0.07 + Math.random() * 0.09 }; sfx.card(); }
  function flyStep(dt) {
    fly.t += dt; const u = Math.min(1, fly.t / 0.2), f = fly, e = [f.x / 1000, Y - f.y / 1000, Z - 0.004]; f.d.position.set(f.from[0] + (e[0] - f.from[0]) * u, f.from[1] + (e[1] - f.from[1]) * u + Math.sin(u * Math.PI) * 0.05, f.from[2] + (e[2] - f.from[2]) * u); f.d.rotation.set(-0.16 + 0.16 * u - f.tp * u + 0.02, f.tl * u, f.roll); // (nose a little up out of the hand, tail up in the board)
    if (u >= 1) { fly = null; landed(f); }
  }
  async function landed(f) {
    let h = scoreAt(f.x, f.y); const my = gen, off = Math.hypot(f.x, f.y) > 227, near = thrown.find((q) => Math.hypot(q.x - f.x, q.y - f.y) < 1.4); if (off) { f.d.visible = false; sfx.thud(); } else if (near) { h = { pts: 0, label: 'OUT', n: 0, m: 0 }; f.d.visible = false; sfx.tick(); } else h.pts ? sfx.dart() : sfx.dart();
    thrown.push({ ...h, x: f.x, y: f.y }); const me = P[f.i], th = P[1 - f.i]; let end = false, bust = false;
    if (mode === 'cricket') { const r = hitCricket(me, th, h); if (r.pts) ctx.say(`${NAME(f.i)}: ${h.label}, <b>${r.pts}</b> points`, '', 1200); end = wonCricket(me, th); if (end) { board(); return over(f.i); } }
    else { const r = me.s - h.pts; if (r === 0 && (!dbl || h.m === 2)) { me.s = 0; board(); return over(f.i); } if (r < (dbl ? 2 : 1)) { bust = true; me.s = start; st.shout(ctx, 'BUST', `${f.i ? rv.n + ' stays' : 'You stay'} on ${start}`, f.i ? '' : 'bad'); sfx.lose(); } else me.s = r; }
    board(); if (!bust && thrown.length < 3) return;
    phase = 'between'; const sum = thrown.reduce((a, d) => a + d.pts, 0); if (!bust && mode !== 'cricket') { if (f.i === 0 && record('darts3', sum)) best3 = sum; if (sum >= 100) { st.shout(ctx, String(sum), sum === 180 ? 'ONE HUNDRED AND EIGHTY!' : f.i ? rv.n : '', 'good'); sum === 180 && sfx.jackpot(); } else ctx.say(`${NAME(f.i)}: <b>${sum}</b>`, '', 1500); }
    await sleep(1350); if (ctx.closed || my !== gen) return; turn = 1 - turn; next();
  }
  async function theirTurn(my) {
    const ok = async (ms) => { await sleep(ms); return !ctx.closed && my === gen && phase === 'npc'; }, m = 1 - rv.sk, sg = 4.6 + m * 21; let k = 0; if (!(await ok(900))) return;
    for (let i = 0; i < 3; i++) {
      const [tx, ty] = mode === 'cricket' ? npcAimCricket(P[1], P[0]) : npcAim01(P[1].s, 3 - thrown.length, dbl); tossK = 0; for (k = 0; k < 14; k++) { if (!(await ok(42))) return; tossK = k / 14 * 0.5; } tossK = 0.52; if (!(await ok(60))) return; toss(1, tx + gauss() * sg, ty + gauss() * sg, [0.12, 1.7, OCHE - 0.25]); tossK = 0.62; if (!(await ok(620))) return; tossK = 0;
    }
  }
  function over(i) {
    phase = 'over'; gen++; const won = i === 0, up = won && o.ladder && beat('darts', idx); ctx.result(won); board(); st.hideMe(false); if (stake) { if (won) ctx.pay(stake * 2, 'Darts'); stakeResult('darts', won ? stake : -stake); }
    st.shout(ctx, won ? 'GAME SHOT!' : 'YOU LOSE', won ? `You beat ${rv.n}` : `${rv.n} is out`, won ? 'good' : 'bad'); ctx.say(won ? `${stake ? `You take <b class="mg-money">${money(stake * 2)}</b>.` : '<b>Good darts.</b>'}${up ? (list[idx + 1] ? ` ${list[idx + 1].n} wants a game.` : ' You top the darts ladder!') : ''}` : stake ? `You lose ${money(stake)}.` : 'Rematch?', won ? 'good' : 'bad'); won ? sfx.win() : sfx.lose(); st.rivalSay(w, won ? 'Good arrows.' : 'Good game. Same again?'); stake = 0; ctx.stake(0); setTimeout(() => { if (!ctx.closed && phase === 'over') { meWait(); hisWait(); wide(2); } }, 1500); ctx.keys('<kbd>Space</kbd> Again <kbd>Esc</kbd> Leave');
  }
  const ctl = st.controls(ctx, {
    edgeY: true,
    move(mx, my, fine) { if (phase !== 'aim' && phase !== 'load') return; const k = (fine ? 0.12 : 0.42) * (phase === 'load' ? 0.45 : 1); ax = clamp(ax + mx * k, -235, 235); ay = clamp(ay + my * k, -235, 235); },
    down() { if (phase !== 'aim' || fly || thrown.length >= 3) return false; phase = 'load'; holdT = 0; },
    up() { if (phase !== 'load') return; const [x, y] = aimNow(), r = spread(); phase = 'aim'; if (holdT < 0.12) return; const q = r * 0.62, a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * q; toss(0, x + Math.cos(a) * d, y + Math.sin(a) * d, [0.1, Y - 0.1, OCHE - 0.5]); },
    cancel() { if (phase === 'load') phase = 'aim'; },
  });
  return {
    get dbg() { return { phase, P, thrown, turn, stake, aim: (x, y) => { ax = x; ay = y; } }; },
    frame(dt) {
      tw += dt * (phase === 'load' ? 0.7 : 1); ctl.frame(dt); if (w?.dead && stake && phase !== 'over') { ctx.pay(stake, 'Darts stake back'); stake = 0; ctx.stake(0); } if (fly) flyStep(dt);
      if (phase === 'load') holdT += dt; if (phase === 'aim' || phase === 'load') { eye(); st.pose('dartThrow', phase === 'load' ? Math.min(0.5, holdT * 0.6) : fly ? 0.62 : 0); if (!fly && thrown.length < 3) { const [x, y] = aimNow(), r = spread(), good = phase === 'load' && r < 7; reticle(x, y, r, good ? 0x7dff8a : 0xffffff); } else ln.begin().end(); } else ln.begin().end();
      if (phase === 'npc' && w) st.rivalPose(w, 'dartThrow', tossK < 0 ? 0 : tossK, 1, fly ? null : 'dart'); else if (phase === 'between' && turn === 1) st.rivalPose(w, null);
    },
    key(e) { if (card) return card.key(e); if (phase === 'over' && (e.code === 'Space' || e.key === 'Enter')) { menu(); return true; } return ctl.key(e); },
    keyup(e) { ctl.keyup(e); },
    esc() { if (phase === 'load') { phase = 'aim'; return true; } return false; },
    close(forced) { gen++; ctl.off(); if (stake) { if (forced) ctx.pay(stake, 'Darts stake back'); else { ctx.result(false); stakeResult('darts', -stake); } } },
  };
  function reticle(x, y, r, col) { const X = x / 1000, V = Y - y / 1000, z = Z + 0.012, q = r / 1000, lw = 0.0016; ln.begin(); ring3(X, V, z, q, lw, col); ring3(X, V, z, 0.002, 0.0016, col); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bar(X + a * (q + 0.003), V + b * (q + 0.003), X + a * (q + 0.012), V + b * (q + 0.012), z, lw, col); ln.end(); }
  function ring3(x, y, z, r, lw, col) { for (let i = 0; i < 26; i++) { const p = i / 26 * 6.2832, q = (i + 1) / 26 * 6.2832; bar(x + Math.cos(p) * r, y + Math.sin(p) * r, x + Math.cos(q) * r, y + Math.sin(q) * r, z, lw, col); } }
  function bar(x0, y0, x1, y1, z, lw, col) { ln.up(x0, y0, x1, y1, z, lw, col); }
}
