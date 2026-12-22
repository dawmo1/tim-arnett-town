// Video poker: Jacks or Better, 1 to 5 credits, hold what you like and draw once. Pays and luck: rules2.js.
import { el, money, sfx } from './core.js';
import { nav, chipKey, button, cheer, gain, cardEl, flip, wait } from './felt.js';
import { VP, VP_RTP, vpPay, rank5, vpDeal, vpDraw, vpHold, pays, want, done, cap } from './rules2.js';
import { short } from '../econ.js';

export default function videopoker(ctx) {
  let credits = 5, phase = 'bet', hand = [], held = [], R = null, m = pays(), token = 0;
  const box = el('div', 'mg-vp'), tab = el('table'), cards = el('div', 'mg-vph'), row = el('div', 'mg-row'); box.append(tab, cards); ctx.body.append(box, row);
  const slot = [0, 1, 2, 3, 4].map((i) => { const b = el('button', 'mg-vpc', `<em>HELD</em><div class="in"></div><kbd>${i + 1}</kbd>`); b.type = 'button'; b.setAttribute('aria-label', `Hold card ${i + 1}`); b.addEventListener('click', () => hold(i)); cards.append(b); return b; });
  const goB = button(row, 'Deal', 'Space', go, 'go'), oneB = button(row, 'Bet one', 'B', () => setCredits((credits % 5) + 1)), maxB = button(row, 'Bet max', 'M', () => setCredits(5, true)), N = nav(() => [...(phase === 'hold' ? slot : []), ...row.querySelectorAll('button')]);
  ctx.keys('<kbd>1</kbd>-<kbd>5</kbd> Hold <kbd>Arrows</kbd> <kbd>Enter</kbd> Hold <kbd>B</kbd> Credits <kbd>[</kbd> <kbd>]</kbd> Credit value <kbd>Space</kbd> Deal / draw');
  ctx.root.querySelector('.mg-bets span').textContent = 'Credit';
  const bet = () => credits * ctx.bet;
  function table(hit = -1) { tab.innerHTML = VP.map(([n], r) => `<tr class="${r === hit ? 'hit' : ''}"><td>${n}</td>${[1, 2, 3, 4, 5].map((c) => `<td class="${c === credits ? 'on' : ''}">${short(vpPay(r, c, m)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>`).join('')}</tr>`).join(''); }
  function show() { const b = phase === 'bet', h = phase === 'hold'; goB.firstChild.textContent = h ? 'Draw ' : `Deal ${money(bet())} `; goB.disabled = !(b || h); oneB.disabled = maxB.disabled = !b; slot.forEach((s, i) => { s.classList.toggle('held', h && !!held[i]); s.disabled = !h; }); ctx.lockBet(!b); ctx.busy = phase === 'deal'; ctx.stake(b ? 0 : R.bet); }
  function setCredits(n, deal) { if (phase !== 'bet') return; credits = n; m = pays(); for (let i = 0; i < n; i++) setTimeout(() => !ctx.closed && sfx.click(), i * 45); table(); show(); if (deal) go(); }
  function hold(i) { if (phase !== 'hold') return; held[i] = !held[i]; sfx.click(); show(); }
  const put = (i, c, down) => { const e = cardEl(c, down), s = slot[i].querySelector('.in'); s.innerHTML = ''; s.append(e); slot[i].classList.remove('win'); return e; };
  function go() { phase === 'bet' ? deal() : phase === 'hold' && draw(); }
  async function deal() {
    if (ctx.closed) return; m = pays(); const b = bet(); if (!ctx.charge(b)) return; const my = ++token, lw = want(ctx.chips, b, VP_RTP); R = { bet: b, lw, unit: ctx.bet, cr: credits, pay: (h) => Math.floor(vpPay(rank5(h), credits, m) * ctx.bet + 1e-9) };
    hand = vpDeal(lw).hand; held = [false, false, false, false, false]; phase = 'deal'; N.clear(); table(); show(); ctx.say('Good luck'); sfx.chip();
    const es = hand.map((c, i) => put(i, c, true)); for (const e of es) { await wait(110); if (ctx.closed || my !== token) return; flip(e); } await wait(150); if (ctx.closed || my !== token) return;
    const r = rank5(hand); phase = 'hold'; table(r); show(); ctx.say(r >= 0 ? `<b>${VP[r][0]}</b> already. Hold the cards you want, then draw.` : 'Hold the cards you want, then draw.', r >= 0 ? 'good' : '');
  }
  const final = () => vpDraw(R.lw, R.bet, hand, held, R.pay);
  async function draw() {
    const my = token; phase = 'deal'; ctx.act?.('press'); const f = (R.final = final()); N.clear(); show(); slot.forEach((s, i) => s.classList.toggle('held', held[i]));
    const es = f.map((c, i) => (held[i] ? null : put(i, c, true))); for (const e of es) if (e) { await wait(150); if (ctx.closed || my !== token) return; flip(e); } await wait(300); if (ctx.closed || my !== token) return; hand = f; finish();
  }
  function settle(f) { const back = cap(R.pay(f), R.bet); done(ctx.chips, R.bet, back, R.lw.tag); if (back) ctx.pay(back, 'Video poker'); return back; }
  function finish() {
    const back = settle(hand), net = back - R.bet, r = rank5(hand); phase = 'bet'; ctx.result(net > 0); table(r); show();
    if (r >= 0) { const c = {}; hand.forEach((x) => (c[x.v] = (c[x.v] || 0) + 1)); hand.forEach((x, i) => slot[i].classList.toggle('win', r <= 1 || (r >= 3 && r <= 5) || c[x.v] > 1)); }
    ctx.say(r < 0 ? `No win. Lost ${money(R.bet)}.` : `<b>${VP[r][0]}!</b> ${net > 0 ? `You win ${gain(net)} <small>(paid ${money(back)})</small>` : 'Your bet comes back'}`, r >= 0 ? 'good' : ''); if (r >= 0) cheer(ctx, Math.max(0, net), R.bet);
  }
  ctx.onBet = () => { table(); show(); }; hand = [10, 11, 12, 13, 14].map((v, i) => ({ v, r: ['10', 'J', 'Q', 'K', 'A'][i], s: '♠' })); hand.forEach((c, i) => put(i, c)); table(); show(); ctx.say('Jacks or better pays. Five credits turn a royal flush into 4,000.');
  return {
    key(e) {
      if (chipKey(ctx, e)) return true; const d = /^(?:Digit|Numpad)([1-5])$/.exec(e.code); if (d) { hold(+d[1] - 1); return true; } if (e.code === 'Space' || (e.key === 'Enter' && !N.cur)) { go(); return true; }
      if (e.code === 'KeyB' || (e.code === 'KeyR' && phase === 'bet')) { if (phase === 'bet') setCredits((credits % 5) + 1); return true; } if (e.code === 'KeyM') { if (phase === 'bet') setCredits(5, true); return true; } if (e.code === 'KeyR') { held = [false, false, false, false, false]; show(); return true; } return N.key(e);
    },
    hold: () => (phase === 'hold' ? 'Draw first: your hand is still going' : ''),
    close() { token++; if (phase === 'bet') return; if (R.final) settle(R.final); else { if (phase === 'deal' || !held.some(Boolean)) held = vpHold(hand); settle(final()); } }, // (dragged away: what's held is drawn to, or the cards most people would keep)
  };
}
