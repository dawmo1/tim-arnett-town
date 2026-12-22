// Craps: a full table to click on (pass and don't pass with odds, come and don't come with theirs, place bets, the field,
// the hardways, any craps, yo), and two dice really thrown down it (dice.js). The rules and what everything pays are in
// rules2.js. A pass line bet with a point on, and a come bet on its number, can't be taken back: that's what makes them
// fair. If the player is dragged away (killed, arrested) the dice go on without them and what comes back is paid.
import { el, money, sfx, PD } from './core.js';
import { felt, cloth, frameBox, word, nav, chipKey, button, cheer, gain } from './felt.js';
import { throwPath, drawDie, flat } from './dice.js';
import { NUMS, HARD, ODDS_X, LAY_X, CRAPS_MAX, CRAPS_RTP, roll, nextPoint, after, sumOf, locked, throwDice, rollOut, pays, want, done } from './rules2.js';
import { capped, short } from '../econ.js';

const NAME = { pass: 'Pass line', passO: 'Pass odds', dont: "Don't pass", dontO: "Don't pass odds", come: 'Come', dcome: "Don't come", field: 'Field', crap: 'Any craps', yo: 'Yo (11)' };
const nameOf = (k) => NAME[k] || { p: 'Place ', h: 'Hard ', c: 'Come ', o: 'Come odds ', d: "Don't come ", l: "Don't come odds " }[k[0]] + k.slice(1);
const CALL = { 2: 'Snake eyes', 3: 'Ace deuce', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Yo-leven', 12: 'Boxcars' };
const WORDS = { 6: 'SIX', 9: 'NINE' }, G1 = '#1b7a48', G2 = '#073a1f', Y = '#ffe08a', RD = '#ff8d80';

// the printed layout, for a wide screen and for a phone
function layout(tall) {
  const w = tall ? 420 : 960, h = tall ? 560 : 420, cells = {}, at = {}, nx = tall ? 8 : 128, nw = tall ? 67.3 : 90, ny = tall ? 70 : 72, nh = tall ? 122 : 112;
  NUMS.forEach((n, i) => {
    const x = nx + i * nw; cells['l' + n] = [x, ny, nw, 27, `Lay odds against the ${n} (don't come)`]; cells['p' + n] = [x, ny + 27, nw, nh - 56, `Place the ${n}`]; cells['o' + n] = [x, ny + nh - 29, nw, 29, `Odds on your come bet on the ${n}`];
    at['d' + n] = { k: 'l' + n, x: 0.27, y: 0.55 }; at['l' + n] = { k: 'l' + n, x: 0.74, y: 0.55 }; at['c' + n] = { k: 'o' + n, x: 0.27, y: 0.55 }; at['o' + n] = { k: 'o' + n, x: 0.74, y: 0.55 }; at['p' + n] = { k: 'p' + n, x: 0.5, y: 0.74 };
  });
  const A = (k, x, y, W, H, t) => { cells[k] = [x, y, W, H, t || nameOf(k)]; };
  if (tall) {
    A('dcome', 8, 196, 130, 44); A('come', 142, 196, 270, 44); A('field', 8, 244, 404, 50); A('dont', 8, 298, 268, 40); A('dontO', 280, 298, 132, 40); A('pass', 8, 342, 268, 50); A('passO', 280, 342, 132, 50);
    ['h4', 'h6', 'h8', 'h10'].forEach((k, i) => A(k, 8 + i * 101, 400, 101, 72)); A('crap', 8, 476, 202, 50); A('yo', 210, 476, 202, 50);
  } else {
    A('dcome', 18, 72, 106, 112); A('come', 18, 188, 650, 54); A('field', 18, 246, 650, 50); A('dont', 18, 300, 460, 44); A('dontO', 482, 300, 186, 44); A('pass', 18, 348, 460, 54); A('passO', 482, 348, 186, 54);
    A('h4', 682, 72, 130, 84); A('h10', 812, 72, 130, 84); A('h6', 682, 156, 130, 84); A('h8', 812, 156, 130, 84); A('crap', 682, 246, 260, 74); A('yo', 682, 326, 260, 76);
  }
  for (const k of ['come', 'field', 'dont', 'pass']) at[k] = { k, x: tall ? 0.86 : 0.9, y: 0.55 }; at.dcome = { k: 'dcome', x: tall ? 0.85 : 0.5, y: tall ? 0.55 : 0.78 }; for (const k of ['dontO', 'passO']) at[k] = { k, x: tall ? 0.82 : 0.84, y: 0.55 }; for (const k of ['h4', 'h6', 'h8', 'h10']) at[k] = { k, x: 0.8, y: 0.72 }; for (const k of ['crap', 'yo']) at[k] = { k, x: 0.88, y: 0.55 };
  return { w, h, cells, at, chip: tall ? 13 : 15, tall, roll: tall ? { x0: 10, x1: 412, y0: 62, y1: 548 } : { x0: 16, x1: 946, y0: 62, y1: 408 }, art };
}
function art(g, L) {
  const T = L.tall, C = L.cells; cloth(g, L.w, L.h, G1, G2, 3);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, L.w, 58); g.fillStyle = '#8a5a2a'; g.fillRect(0, 58, L.w, 3);
  // the rubber pyramids on the far wall
  for (let i = 0; i < (T ? 0 : 34); i++) { const y = 62 + i * 10.6; g.fillStyle = i % 2 ? '#173d6b' : '#0d2747'; g.beginPath(); g.moveTo(0, y); g.lineTo(11, y + 5); g.lineTo(0, y + 10.6); g.fill(); }
  for (const n of NUMS) {
    const l = C['l' + n], p = C['p' + n], o = C['o' + n]; frameBox(g, l[0], l[1], l[2], p[3] + l[3] + o[3]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(l[0], p[1]); g.lineTo(l[0] + l[2], p[1]); g.moveTo(o[0], o[1]); g.lineTo(o[0] + o[2], o[1]); g.stroke();
    word(g, "DON'T", l[0] + l[2] / 2, l[1] + l[3] / 2 + 1, T ? 12 : 14, { col: 'rgba(255,255,255,.4)', sp: 1 }); word(g, 'COME', o[0] + o[2] / 2, o[1] + o[3] / 2 + 1, T ? 12 : 14, { col: 'rgba(255,255,255,.4)', sp: 1 });
    word(g, WORDS[n] || n, p[0] + p[2] / 2, p[1] + p[3] * 0.38, WORDS[n] ? (T ? 30 : 38) : (T ? 40 : 48), { col: Y, font: PD }); word(g, { 4: '9 TO 5', 5: '7 TO 5', 6: '7 TO 6' }[n > 7 ? 14 - n : n], p[0] + p[2] / 2, p[1] + p[3] - 8, T ? 11 : 13, { col: 'rgba(255,255,255,.6)' });
  }
  const B = (k, t, size, o = {}) => { const [x, y, w, h] = C[k]; frameBox(g, x, y, w, h, { fill: o.fill, line: o.line }); if (t) word(g, t, x + (o.x ?? 0.5) * w, y + h * (o.y ?? 0.52), size, { font: PD, col: '#fff', ...o }); };
  if (T) { B('dcome', "DON'T COME", 17, { x: 0.4, y: 0.36, col: RD, max: 96 }); word(g, 'BAR 12', 58, 229, 12, { col: 'rgba(255,255,255,.7)' }); } else { B('dcome', "DON'T", 27, { y: 0.2, col: RD }); word(g, 'COME', 71, 122, 27, { font: PD, col: RD }); word(g, 'BAR 12', 71, 144, 14, { col: 'rgba(255,255,255,.7)' }); }
  B('come', 'COME', T ? 32 : 42, { col: RD, sp: T ? 6 : 14, x: 0.46 });
  B('field', '', 0); { const [x, y, w, h] = C.field; word(g, 'FIELD', x + w * (T ? 0.13 : 0.12), y + h * 0.52, T ? 25 : 32, { font: PD, col: Y }); const F = [2, 3, 4, 9, 10, 11, 12], fw = w * (T ? 0.085 : 0.085); F.forEach((n, i) => { const fx = x + w * (T ? 0.285 : 0.275) + i * fw; if (n === 2 || n === 12) { g.strokeStyle = Y; g.lineWidth = 2; g.beginPath(); g.arc(fx, y + h * 0.42, T ? 14 : 16, 0, 7); g.stroke(); word(g, n === 2 ? 'DOUBLE' : 'TRIPLE', fx, y + h - 6, T ? 8 : 10, { col: Y }); } word(g, n, fx, y + h * (n === 2 || n === 12 ? 0.44 : 0.52), T ? 19 : 25, { font: PD }); }); }
  B('dont', "DON'T PASS BAR", T ? 19 : 26, { x: T ? 0.36 : 0.38, sp: 2, max: 190 }); { const [x, y, w, h] = C.dont; for (const i of [0, 1]) { g.save(); g.translate(x + w * (T ? 0.655 : 0.635) + i * (T ? 21 : 27), y + h / 2); g.rotate(i ? 0.12 : -0.1); const s = T ? 8 : 10; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-s, -s, s * 2, s * 2, 3); g.fill(); g.fillStyle = '#111'; for (const a of [-1, 1]) for (const b of [-1, 0, 1]) { g.beginPath(); g.arc(a * s * 0.45, b * s * 0.58, s * 0.17, 0, 7); g.fill(); } g.restore(); } }
  B('dontO', 'LAY ODDS', T ? 17 : 22, { x: 0.4, col: 'rgba(255,255,255,.75)', line: 'rgba(255,255,255,.4)' }); B('pass', 'PASS LINE', T ? 31 : 40, { x: 0.42, sp: T ? 3 : 8, fill: 'rgba(0,0,0,.14)' }); B('passO', 'ODDS', T ? 20 : 27, { x: 0.36, y: 0.4, col: Y, line: 'rgba(255,224,138,.6)' }); { const [x, y, w, h] = C.passO; word(g, 'TRUE ODDS 3-4-5X', x + w * 0.36, y + h * 0.82, T ? 10 : 12, { col: 'rgba(255,255,255,.65)' }); }
  // the props: dice drawn flat, what they pay
  const die = (v, x, y, s) => drawDie(g, [x, y, s], flat(v).q, flat(v).pips, s);
  for (const n of [4, 6, 8, 10]) { const [x, y, w, h] = C['h' + n]; frameBox(g, x, y, w, h, { fill: 'rgba(0,0,0,.22)' }); const s = T ? 10 : 13; die(n / 2, x + s * 1.6, y + h * 0.42, s); die(n / 2, x + s * 4, y + h * 0.42, s); word(g, `HARD ${n}`, x + 8, y + h - 10, T ? 13 : 15, { align: 'left' }); }
  for (const [k, t] of [['crap', 'ANY CRAPS'], ['yo', 'YO-LEVEN']]) { const [x, y, w, h] = C[k]; frameBox(g, x, y, w, h, { fill: 'rgba(0,0,0,.22)' }); word(g, t, x + w * 0.42, y + h * 0.4, T ? 22 : 30, { font: PD, col: RD }); word(g, k === 'yo' ? '6 AND 5' : '2, 3 OR 12', x + w * 0.42, y + h * 0.78, T ? 12 : 14, { col: 'rgba(255,255,255,.65)' }); }
}

export default function craps(ctx) {
  let bets = {}, last = null, point = 0, m = pays(), rolling = null, tray = [], trayT = 1, hist = [], settling = 0, rolls = 0;
  const W = layout(false), T = layout(true);
  // what a prop pays is written on top (it follows an admin's payout change), with the puck and the tray in the strip
  const live = (g, L) => {
    const t = L.tall, C = L.cells, pay = (k, x) => { const c = C[k]; word(g, `${short(x * m)} TO 1`, c[0] + c[2] - 6, c[1] + 12, t ? 12 : 15, { col: Y, align: 'right' }); };
    for (const n of [4, 6, 8, 10]) pay('h' + n, HARD[n]); pay('crap', 7); pay('yo', 15);
    const puck = (x, y, on, s) => { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(x + 2, y + 3, s, 0, 7); g.fill(); g.fillStyle = on ? '#fff' : '#15151a'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.strokeStyle = on ? '#111' : '#eee'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, s - 3, 0, 7); g.stroke(); word(g, on ? 'ON' : 'OFF', x, y + 1, s * 0.78, { col: on ? '#111' : '#fff' }); };
    if (point) { const c = C['p' + point]; puck(c[0] + c[2] - (t ? 11 : 15), c[1] + (t ? 11 : 14), true, t ? 12 : 15); } else puck(t ? 26 : 34, 29, false, 18);
    word(g, point ? `THE POINT IS ${point}` : 'COME-OUT ROLL', t ? (point ? 12 : 52) : (point ? 20 : 64), 31, t ? 21 : 27, { font: PD, align: 'left', col: point ? Y : '#fff', max: t ? 170 : 300 });
    const x0 = t ? 232 : 420; hist.slice(0, t ? 5 : 11).forEach((h, i) => { g.globalAlpha = 1 - i * 0.07; frameBox(g, x0 + i * 27, 18, 24, 24, { fill: h.t === 7 ? '#a3141c' : h.pt ? '#1c6a35' : 'rgba(0,0,0,.55)', line: 'rgba(255,255,255,.35)', lw: 1, r: 12 }); word(g, h.t, x0 + i * 27 + 12, 31, 16); }); g.globalAlpha = 1;
    if (tray.length && !rolling) tray.forEach((v, i) => { const s = 13, f = flat(v), X = L.w - (t ? 50 : 70) + i * 32, a = Math.min(1, trayT); if (a < 1 && tray.from) { const p = tray.from[i]; drawDie(g, [p.p[0] + (X - p.p[0]) * a, p.p[1] + (34 - p.p[1]) * a, 22 + (s - 22) * a + Math.sin(a * 3.14) * 50], a < 0.5 ? p.q : f.q, a < 0.5 ? p.pips : f.pips, 22 + (s - 22) * a); } else drawDie(g, [X, 34, s], f.q, f.pips, s); });
  };
  W.live = T.live = live;
  const F = felt(ctx, { wide: W, tall: T }, place), N = nav(F.cells), row = el('div', 'mg-row');
  F.cell('pass').dataset.first = 1;
  ctx.body.append(F.el, row);
  const rollB = button(row, 'Roll', 'Space', throwEm, 'go'), rebetB = button(row, 'Rebet', 'R', rebet), clearB = button(row, 'Clear', 'C', clear);
  ctx.keys('<kbd>Click</kbd> Bet <kbd>Right-click</kbd> Take back <kbd>Arrows</kbd> <kbd>Enter</kbd> Bet <kbd>[</kbd> <kbd>]</kbd> Chip <kbd>Space</kbd> Roll');
  const free = () => !rolling && settling <= 0 && !ctx.closed;

  function show() {
    F.set(bets); const s = sumOf(bets), can = free();
    rollB.disabled = !can || !s; clearB.disabled = !can || !Object.keys(bets).some((k) => !locked(k, point)); rebetB.disabled = !can || !!s || !last;
    ctx.stake(s); ctx.busy = !can;
  }
  // may this bet be made now? '' or why not; and how much more may go on it
  function why(k) {
    const n = +k.slice(1);
    if (k === 'pass' || k === 'dont') return point ? `The line opens again on the next come-out${k === 'pass' && bets.pass ? ': back it up with odds' : ''}` : '';
    if (k === 'passO') return !bets.pass ? 'Odds go behind a pass line bet' : !point ? 'Odds go down once there is a point' : '';
    if (k === 'dontO') return !bets.dont ? "Lay odds go with a don't pass bet" : !point ? 'Odds go down once there is a point' : '';
    if (k === 'come' || k === 'dcome') return point ? '' : 'Come bets open once there is a point';
    if (k[0] === 'o') return bets['c' + n] ? '' : `Odds need a come bet on the ${n}`;
    if (k[0] === 'l') return bets['d' + n] ? '' : `Odds need a don't come bet on the ${n}`;
    return '';
  }
  const max = (k) => { const n = +k.slice(1); return k === 'passO' ? bets.pass * ODDS_X[point] : k === 'dontO' ? bets.dont * LAY_X : k === 'pass' || k === 'dont' || k === 'come' || k === 'dcome' ? CRAPS_MAX.line : k[0] === 'o' ? bets['c' + n] * ODDS_X[n] : k[0] === 'l' ? bets['d' + n] * LAY_X : k === 'field' ? CRAPS_MAX.field : k[0] === 'p' ? CRAPS_MAX.place : CRAPS_MAX.prop; };
  function place(k, dir) {
    if (!free()) return;
    if (dir < 0) {
      if (!bets[k] && (k[0] === 'o' || k[0] === 'l')) k = (k[0] === 'o' ? 'c' : 'd') + k.slice(1);
      if (!bets[k]) return; if (locked(k, point)) { ctx.say(`${nameOf(k)} stays down until it wins or loses`, 'bad', 2200); sfx.click(); return; }
      let b = Math.min(bets[k], ctx.bet); bets[k] -= b; if (!bets[k]) delete bets[k];
      const od = k === 'dont' ? 'dontO' : k[0] === 'd' && k !== 'dcome' && k !== 'dontO' ? 'l' + k.slice(1) : ''; if (od && bets[od] > (bets[k] || 0) * LAY_X) { const x = bets[od] - (bets[k] || 0) * LAY_X; b += x; bets[od] -= x; if (!bets[od]) delete bets[od]; } // (odds can't outgrow their bet)
      ctx.pay(b); F.move(k, 'me', b); sfx.click(); ctx.say(`${money(b)} back from ${nameOf(k)}`); return show();
    }
    const w = why(k); if (w) { ctx.say(w, 'bad', 2400); sfx.click(); return; }
    const room = max(k) - (bets[k] || 0); if (room <= 0) { ctx.say(`${nameOf(k)}: ${money(max(k))} is the most you can have there`, 'bad', 2200); sfx.click(); return; }
    const add = Math.min(ctx.bet, room); if (!ctx.charge(add)) return;
    bets[k] = (bets[k] || 0) + add; sfx.chip(); F.move('me', k, add, { dur: 0.25 });
    const off = !point && (k[0] === 'p' && k !== 'pass' && k !== 'passO' || k[0] === 'h') ? ' · off until there is a point' : '';
    ctx.say(`${nameOf(k)}: <b class="mg-money">${money(bets[k])}</b>${off}`); show();
  }
  function clear() { if (!free()) return; let b = 0; for (const k of Object.keys(bets)) if (!locked(k, point)) { b += bets[k]; F.move(k, 'me', bets[k]); delete bets[k]; } if (b) { ctx.pay(b); sfx.chip(); ctx.say(`${money(b)} back in your rack`); } show(); }
  function rebet() { if (!free() || sumOf(bets) || !last) return; const b = {}; for (const [k, v] of Object.entries(last)) if (!why(k) || k === 'pass' || k === 'dont') if (!(point && (k === 'pass' || k === 'dont'))) b[k] = v; const s = sumOf(b); if (!s) { ctx.say('That bet has to wait for the next come-out', 'bad', 2000); return; } if (!ctx.charge(s)) return; bets = b; for (const k of Object.keys(b)) F.move('me', k, b[k], { dur: 0.25 }); sfx.chip(); ctx.say(`Same again: <b class="mg-money">${money(s)}</b>`); show(); }

  function throwEm() {
    if (!free()) return; if (!sumOf(bets)) { ctx.say('Put a bet down first: the pass line is a good start', 'bad', 2200); return; }
    m = pays(); last = Object.fromEntries(Object.entries(bets).filter(([k]) => ['pass', 'dont', 'field', 'crap', 'yo'].includes(k) || /^[ph]\d/.test(k))); if (!Object.keys(last).length) last = null;
    const lw = want(ctx.chips, sumOf(bets), CRAPS_RTP), d = throwDice(bets, point, lw, m);
    rolling = { d, lw, t: 0, hit: 0, path: throwPath(F.L.roll, 22, d), L: F.L }; tray = []; N.clear(); rolls++;
    ctx.lockBet(true); ctx.say('Dice are out'); show();
  }
  // what the dice did: -> { back, stake, evs }
  function result(r) {
    const evs = roll(bets, point, r.d[0], r.d[1], m); let win = 0, back = 0, stake = 0, held = 0;
    for (const e of evs) { if (e.res === 'move') continue; stake += e.stake; if (e.res === 'win') { win += e.win; e.stay ? (held += e.stake) : (back += e.stake); } else if (e.res === 'push') back += e.stake; }
    const w = win > 0 ? capped(win) : 0; if (stake) done(ctx.chips, stake, back + held + w, r.lw.tag);
    return { evs, back: back + w, stake, net: back + held + w - stake };
  }
  function land() {
    const r = rolling, t = r.d[0] + r.d[1], p0 = point; rolling = null;
    const { evs, back, stake, net } = result(r); bets = after(bets, evs); point = nextPoint(point, t); hist.unshift({ t, pt: p0 && t === p0 }); hist.length = Math.min(hist.length, 12);
    const end = r.path.at(9); tray = [...r.d]; tray.from = end.map((b, i) => ({ ...b, pips: r.path.pips[i] })); trayT = -0.9; settling = 0.75;
    const lost = evs.filter((e) => e.res === 'lose'), won = evs.filter((e) => e.res === 'win'), moved = evs.filter((e) => e.res === 'move');
    lost.forEach((e) => F.move(e.k, 'house', e.stake, { at: 0.35 })); won.forEach((e) => { if (e.win) F.move('house', e.k, e.win, { at: 0.35, then: () => { F.move(e.k, 'me', e.win + (e.stay ? 0 : e.stake), { at: 0.35 }); sfx.chip(); } }); }); moved.forEach((e) => F.move(e.k, e.to, e.stake, { at: 0.3 })); evs.filter((e) => e.res === 'push').forEach((e) => F.move(e.k, 'me', e.stake, { at: 0.4 }));
    if (won.length) F.hit(won.map((e) => F.L.at[e.k]?.k || e.k)); if (lost.length) sfx.chip();
    if (back) ctx.pay(back, 'Craps'); if (stake) ctx.result(net > 0);
    const hard = r.d[0] === r.d[1] && [4, 6, 8, 10].includes(t), call = t === 7 && p0 ? 'Seven out' : p0 && t === p0 ? `${CALL[t]}, winner` : hard ? `Hard ${CALL[t].toLowerCase()}` : t === 7 ? 'Seven, winner on the line' : CALL[t], next = !p0 && point ? ` · The point is ${point}` : p0 && !point ? ' · New come-out' : '';
    const bits = won.map((e) => nameOf(e.k)).slice(0, 3).join(', ');
    ctx.say(`<b>${call}!</b>${next}${stake ? ` · ${net > 0 ? `${bits} ${won.length > 1 ? 'pay' : 'pays'} ${gain(net)}` : net < 0 ? `You lose ${money(-net)}` : 'You break even'}` : moved.length ? ` · Your come bet goes to the ${t}` : ''}`, net > 0 ? 'good' : net < 0 ? 'bad' : '');
    if (stake) cheer(ctx, net, stake); ctx.lockBet(false); show();
  }
  function frame(dt) {
    if (settling > 0) { settling -= dt; if (settling <= 0) show(); }
    if (tray.length && trayT < 1) { trayT += dt * 1.8; F.touch(); }
    if (rolling) { const r = rolling; r.t += dt; while (r.hit < r.path.hits.length && r.path.hits[r.hit][0] <= r.t) sfx.clack(r.path.hits[r.hit++][1] * 0.8); if (r.t >= r.path.T + 0.15) land(); }
    F.frame(dt, { busy: !!rolling, over: (g) => { if (rolling) { const b = rolling.path.at(rolling.t); (b[0].p[1] < b[1].p[1] ? [0, 1] : [1, 0]).forEach((i) => drawDie(g, b[i].p, b[i].q, rolling.path.pips[i], 22)); } } });
  }
  show(); ctx.say(`Put a chip on the pass line and roll. Up to ${money(CRAPS_MAX.line)} on the line, ${money(CRAPS_MAX.prop)} on the props.`);
  return {
    frame,
    key(e) {
      if (chipKey(ctx, e)) return true;
      if (e.code === 'Space') { throwEm(); return true; }
      if (e.code === 'KeyR') { sumOf(bets) && N.cur ? place(N.cur.dataset.k, -1) : rebet(); return true; }
      if (e.code === 'Backspace' || e.code === 'Delete') { if (N.cur) place(N.cur.dataset.k, -1); return true; }
      if (e.code === 'KeyC') { clear(); return true; }
      if (e.key === 'Enter' && !N.cur) { throwEm(); return true; }
      return N.key(e);
    },
    hold: () => (Object.keys(bets).some((k) => locked(k, point)) ? 'You have money riding on a number: roll it out first' : ''),
    close(forced) {
      F.close(); if (rolling) { const r = rolling; rolling = null; const x = result(r); bets = after(bets, x.evs); point = nextPoint(point, r.d[0] + r.d[1]); if (x.back) ctx.pay(x.back); }
      const s = sumOf(bets); if (!s) return; const b = forced ? rollOut(bets, point, m) : s, ride = Object.entries(bets).reduce((a, [k, v]) => a + (locked(k, point) ? v : 0), 0); if (forced && ride) done(ctx.chips, ride, b - (s - ride)); bets = {}; ctx.pay(b);
    },
  };
}
