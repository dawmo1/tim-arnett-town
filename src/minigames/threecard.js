// Three Card Poker: an ante against the dealer (play or fold once you've seen your cards) and pair plus, which only looks
// at your own three. Rules and pays: rules2.js.
import { el, money, sfx, PD } from './core.js';
import { felt, cloth, frameBox, word, nav, chipKey, button, cheer, gain, cardEl, flip, wait } from './felt.js';
import { deck, pickN, rank3, kind3, KIND3, PP_PAY, BONUS, TCP_MAX, TCP_RTP, ppBack, playBack, shouldPlay, bend, pays, want, done, cap } from './rules2.js';
import { short } from '../econ.js';

const NAME = { pp: 'Pair plus', ante: 'Ante', play: 'Play' };
const layout = (tall) => {
  const w = tall ? 420 : 860, h = tall ? 236 : 186, cells = tall ? { pp: [16, 10, 180, 216], ante: [214, 10, 190, 104], play: [214, 122, 190, 104] } : { pp: [150, 12, 190, 162], ante: [358, 12, 170, 162], play: [546, 12, 170, 162] };
  for (const k in cells) cells[k][4] = NAME[k];
  return { w, h, cells, at: { pp: { k: 'pp', x: 0.5, y: tall ? 0.3 : 0.4 }, ante: { k: 'ante', x: tall ? 0.78 : 0.5, y: tall ? 0.5 : 0.7 }, play: { k: 'play', x: tall ? 0.78 : 0.5, y: tall ? 0.5 : 0.7 } }, chip: 17, tall, art(g) {
    cloth(g, w, h, '#1c4f8a', '#081f3d', 9);
    const C = cells, box = (k, a, b) => { const [x, y, W, H] = C[k]; frameBox(g, x, y, W, H, { line: '#e8c46a', fill: 'rgba(0,0,0,.2)', r: k === 'pp' ? 90 : 12 }); word(g, a, x + W * (tall ? 0.4 : 0.5), y + H * (tall ? 0.38 : 0.26), tall ? 32 : 40, { font: PD }); if (b) word(g, b, x + W * (tall ? 0.4 : 0.5), y + H * (tall ? 0.7 : 0.46), 13, { col: 'rgba(255,255,255,.65)', max: W * 0.72 }); };
    { const [x, y, W, H] = C.pp; frameBox(g, x, y, W, H, { line: '#e8c46a', fill: 'rgba(0,0,0,.2)', r: Math.min(W, H) / 2 }); word(g, 'PAIR', x + W / 2, y + H * (tall ? 0.55 : 0.66), 28, { font: PD, col: '#ffe08a' }); word(g, 'PLUS', x + W / 2, y + H * (tall ? 0.68 : 0.83), 28, { font: PD, col: '#ffe08a' }); }
    box('ante', 'ANTE', ''); box('play', 'PLAY', 'MATCHES THE ANTE');
  } };
};

export default function threecard(ctx) {
  let bets = {}, last = null, m = pays(), phase = 'bet', R = null, token = 0;
  const F = felt(ctx, { wide: layout(false), tall: layout(true) }, place), N = nav(() => [...F.cells().filter((b) => b.dataset.k !== 'play' || phase === 'play'), ...row.querySelectorAll('button')]), row = el('div', 'mg-row'), tb = el('div', 'mg-tb');
  const seat = (n) => { const e = el('div', 'mg-seat', `<h4>${n} <b></b></h4><div class="mg-hand"></div>`); return { e, t: e.querySelector('b'), hand: e.querySelector('.mg-hand') }; }, duel = el('div', 'mg-duel'), D = seat('Dealer'), Y = seat('You'); duel.append(D.e, Y.e);
  const pay = el('div', 'mg-roads'); tb.append(duel, F.el, row, pay); ctx.body.append(tb);
  const goB = button(row, 'Deal', 'Space', () => (phase === 'play' ? decide(true) : deal()), 'go'), foldB = button(row, 'Fold', 'F', () => decide(false)), rebetB = button(row, 'Rebet', 'R', rebet), clearB = button(row, 'Clear', 'C', clear);
  ctx.keys('<kbd>Click</kbd> Bet <kbd>Right-click</kbd> Take back <kbd>Arrows</kbd> <kbd>Enter</kbd> Bet <kbd>[</kbd> <kbd>]</kbd> Chip <kbd>Space</kbd> Deal / play <kbd>F</kbd> Fold');
  function table() { pay.innerHTML = `<div class="mg-tot3" style="flex-wrap:wrap;justify-content:center"><b class="p">Pair plus</b>${[5, 4, 3, 2, 1].map((k) => `<span>${KIND3[k]} ${short(PP_PAY[k] * m)}:1</span>`).join('')}<b class="t">Ante bonus</b>${[5, 4, 3].map((k) => `<span>${KIND3[k]} ${short(BONUS[k] * m)}:1</span>`).join('')}</div>`; }
  const all = () => (bets.ante || 0) + (bets.pp || 0) + (bets.play || 0);
  function show() {
    F.set(bets); const b = phase === 'bet', p = phase === 'play'; F.disable(b ? ['play'] : p ? ['ante', 'pp'] : ['ante', 'pp', 'play']);
    goB.firstChild.textContent = p ? `Play ${money(bets.ante)} ` : 'Deal '; goB.disabled = !(p || (b && bets.ante)); foldB.disabled = !p; rebetB.disabled = !b || !!all() || !last; clearB.disabled = !b || !all(); ctx.stake(all()); ctx.lockBet(!b); ctx.busy = phase === 'deal';
  }
  function place(k, dir) {
    if (ctx.closed) return; if (k === 'play') { if (phase === 'play' && dir > 0) decide(true); return; } if (phase !== 'bet') return;
    if (dir < 0) { if (!bets[k]) return; const b = Math.min(bets[k], ctx.bet); bets[k] -= b; if (!bets[k]) delete bets[k]; ctx.pay(b); F.move(k, 'me', b); sfx.click(); return show(); }
    const room = TCP_MAX[k] - (bets[k] || 0); if (room <= 0) { ctx.say(`Table limit: ${money(TCP_MAX[k])} on ${NAME[k].toLowerCase()}`, 'bad', 2000); sfx.click(); return; }
    const add = Math.min(ctx.bet, room); if (!ctx.charge(add)) return; bets[k] = (bets[k] || 0) + add; sfx.chip(); F.move('me', k, add, { dur: 0.25 }); ctx.say(`${NAME[k]}: <b class="mg-money">${money(bets[k])}</b>${k === 'pp' && !bets.ante ? ' · an ante gets you the cards' : ''}`); show();
  }
  function clear() { if (phase !== 'bet') return; const s = all(); if (!s) return; ctx.pay(s); for (const k in bets) F.move(k, 'me', bets[k]); bets = {}; sfx.chip(); ctx.say('Chips back in your rack'); show(); }
  function rebet() { if (phase !== 'bet' || all() || !last) return; const s = last.ante + (last.pp || 0); if (!ctx.charge(s)) return; bets = { ...last }; for (const k in bets) F.move('me', k, bets[k], { dur: 0.25 }); sfx.chip(); ctx.say(`Same again: <b class="mg-money">${money(s)}</b>`); show(); }
  async function deal() {
    if (phase !== 'bet' || ctx.closed) return; if (!bets.ante) { ctx.say('Put an ante down first', 'bad', 2000); return; }
    m = pays(); table(); last = { ...bets }; const my = ++token, a = bets.ante, pp = bets.pp || 0, risk = a * 2 + pp, C = deck();
    // the luck looks at the whole hand as a sensible player would play it (a fold loses the ante)
    const lw = want(ctx.chips, risk, TCP_RTP), back = (c) => { const h = c.slice(0, 3); return ppBack(pp, h, m) + (shouldPlay(h) ? playBack(a, h, c.slice(3), m).back : a); }, c = bend(lw, risk, pickN(C, 6), () => pickN(C, 6), back);
    R = { h: c.slice(0, 3), d: c.slice(3), lw }; phase = 'deal'; N.clear(); D.hand.innerHTML = Y.hand.innerHTML = ''; D.t.textContent = Y.t.textContent = ''; D.e.classList.remove('on'); Y.e.classList.remove('on'); show(); ctx.say('Good luck');
    R.ye = []; R.de = []; for (let i = 0; i < 3; i++) for (const s of [0, 1]) { const e = cardEl(s ? R.d[i] : R.h[i], true); (s ? D : Y).hand.append(e); (s ? R.de : R.ye).push(e); sfx.card(); await wait(190); if (ctx.closed || my !== token) return; }
    await wait(250); for (const e of R.ye) { flip(e); await wait(200); if (ctx.closed) return; }
    const k = kind3(rank3(R.h)); Y.t.textContent = k ? KIND3[k] : `${R.h.reduce((x, y) => (y.v > x.v ? y : x)).r} high`; phase = 'play'; ctx.act('peek'); show(); ctx.say(`${k ? `<b>${KIND3[k]}!</b> ` : ''}Play for another ${money(a)}, or fold?`, k ? 'good' : '');
  }
  async function decide(play) {
    if (phase !== 'play' || ctx.closed) return;
    if (play) { if (!ctx.charge(bets.ante)) return; bets.play = bets.ante; sfx.chip(); F.move('me', 'play', bets.play, { dur: 0.25 }); }
    if (!play) ctx.act('fold'); phase = 'deal'; R.play = play; const my = token; N.clear(); show(); if (!play) ctx.say('Folded'); await wait(play ? 450 : 200); if (ctx.closed || my !== token) return;
    for (const e of R.de) { flip(e); await wait(260); if (ctx.closed || my !== token) return; }
    await wait(250); if (!ctx.closed && my === token) finish();
  }
  function settle() { const a = bets.ante, pp = bets.pp || 0, r = R.play ? playBack(a, R.h, R.d, m) : { back: 0, bonus: 0, res: 'fold' }, pb = ppBack(pp, R.h, m), stake = all(), back = cap(r.back + pb, stake); done(ctx.chips, stake, back, R.lw.tag); if (back) ctx.pay(back, 'Three Card Poker'); phase = 'bet'; return { r, pb, stake, back }; }
  function finish() {
    const { r, pb, stake, back } = settle(), net = back - stake, dk = kind3(rank3(R.d)); D.t.textContent = dk ? KIND3[dk] : `${R.d.reduce((x, y) => (y.v > x.v ? y : x)).r} high`;
    const won = r.res === 'win' || r.res === 'noqual'; (won ? Y : r.res === 'push' ? Y : D).e.classList.add('on'); if (r.res === 'push') D.e.classList.add('on');
    F.hit([pb && 'pp', won && 'ante', r.res === 'win' && 'play'].filter(Boolean));
    const mv = (k, b) => { const v = bets[k]; if (!v) return; if (!b) F.move(k, 'house', v, { at: 0.3 }); else if (b > v) F.move('house', k, b - v, { at: 0.3, then: () => { F.move(k, 'me', b, { at: 0.3 }); sfx.chip(); } }); else F.move(k, 'me', b, { at: 0.4 }); };
    const w = Math.floor(bets.ante * m); mv('pp', pb); mv('ante', won ? bets.ante + w + r.bonus : r.res === 'push' ? bets.ante + r.bonus : r.bonus); mv('play', r.res === 'win' ? bets.ante + w : won || r.res === 'push' ? bets.ante : 0); bets = {}; ctx.result(net > 0);
    const head = { win: 'You beat the dealer', noqual: "Dealer doesn't qualify (needs a queen)", push: 'A tie', lose: 'Dealer wins', fold: 'Folded' }[r.res];
    ctx.say(`<b>${head}</b>${pb ? ` · Pair plus pays ${money(pb - (last.pp || 0))}` : ''}${r.bonus ? ` · Ante bonus ${money(r.bonus)}` : ''} · ${net > 0 ? `You win ${gain(net)}` : net < 0 ? `You lose ${money(-net)}` : 'You break even'}`, net > 0 ? 'good' : net < 0 ? 'bad' : ''); cheer(ctx, net, stake); show();
  }
  table(); show(); ctx.say(`Ante up. Up to ${money(TCP_MAX.ante)} on the ante, ${money(TCP_MAX.pp)} on pair plus.`);
  return {
    frame: (dt) => F.frame(dt),
    key(e) {
      if (chipKey(ctx, e)) return true; if (e.code === 'Space' || (e.key === 'Enter' && !N.cur && phase === 'play')) { phase === 'play' ? decide(true) : deal(); return true; } if (e.code === 'KeyF') { decide(false); return true; }
      if (e.code === 'KeyR') { phase === 'play' ? decide(false) : all() && N.cur?.dataset.k ? place(N.cur.dataset.k, -1) : rebet(); return true; } if (e.code === 'Backspace' || e.code === 'Delete') { if (N.cur?.dataset.k) place(N.cur.dataset.k, -1); return true; } if (e.code === 'KeyC') { clear(); return true; }
      return N.key(e);
    },
    hold: () => (phase === 'play' ? 'Play or fold first' : ''),
    close() { // dragged away: a hand already played out is settled as it lies; one still waiting is played by the book, so walking off a bad hand saves nothing
      token++; F.close(); if (phase === 'bet') { if (all()) ctx.pay(all()); } else { if (R.play === undefined && (R.play = shouldPlay(R.h) && ctx.charge(bets.ante))) bets.play = bets.ante; settle(); } bets = {};
    },
  };
}
