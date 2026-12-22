// Keno: pick 1 to 10 of 80 numbers, 20 balls come out. The paytables are in rules2.js.
import { el, money, sfx } from './core.js';
import { nav, chipKey, button, cheer, gain, calm } from './felt.js';
import { KENO, kenoDraw, kenoBack, kenoRtp, bend, pays, want, done, cap } from './rules2.js';
import { capped, short } from '../econ.js';

export default function keno(ctx) {
  let picks = [], m = pays(), draw = null, t = 0, shown = 0, fast = false, fresh = true; // fresh: the last draw has been wiped off
  const box = el('div', 'mg-kn'), grid = el('div', 'mg-kn-g'), tube = el('div', 'mg-kn-tube'), side = el('div', 'mg-side'), tab = el('div', 'mg-kp'), B = [];
  for (let n = 1; n <= 80; n++) { if (n === 41) grid.append(el('div', 'gap')); const b = el('button', 'mg-kn-n', n); b.type = 'button'; b.addEventListener('click', () => toggle(n)); grid.append(b); B[n] = b; }
  B[1].dataset.first = 1; box.append(tube, grid); side.append(tab); ctx.body.append(box, side);
  const goB = button(side, 'Play', 'Space', () => (draw ? (fast = true) : play()), 'go'), quickB = button(side, 'Quick pick', 'Q', quick), clearB = button(side, 'Clear', 'C', clear), N = nav(() => [...B.slice(1), goB, quickB, clearB]);
  ctx.keys('<kbd>Click</kbd> Pick up to 10 numbers <kbd>Arrows</kbd> <kbd>Enter</kbd> Pick <kbd>Q</kbd> Quick pick <kbd>[</kbd> <kbd>]</kbd> Bet <kbd>Space</kbd> Play');
  const hits = () => (draw ? draw.d.slice(0, shown) : []).filter((n) => picks.includes(n)).length;
  function table(hit = -1) {
    const n = picks.length; if (!n) { tab.innerHTML = '<h3 style="margin:0;padding:6px 12px;background:#000">Pays</h3><div><span></span><span>Pick 1 to 10 numbers</span><b></b></div>'; return; }
    const cur = draw || !fresh ? hits() : -1; tab.innerHTML = `<h3 style="margin:0;padding:6px 12px;background:#000">${n} ${n === 1 ? 'number' : 'numbers'} pay</h3>` + KENO[n].map((x, k) => [x, k]).filter(([x]) => x).reverse().map(([x, k]) => `<div class="${k === hit ? 'on' : draw && k === cur ? 'next' : ''}"><b>${k} hit</b><span>${short(x * m)}x</span><b class="mg-money">${money(capped(Math.floor(ctx.bet * x * m)))}</b></div>`).join('');
  }
  function show() { const on = !!draw; for (let n = 1; n <= 80; n++) B[n].classList.toggle('pick', picks.includes(n)); goB.firstChild.textContent = on ? 'Speed up ' : 'Play '; goB.disabled = on ? fast : !picks.length; quickB.disabled = on; clearB.disabled = on || !picks.length; ctx.lockBet(on); ctx.busy = on; ctx.stake(on ? draw.bet : 0); }
  function wipe() { if (fresh) return; fresh = true; tube.innerHTML = ''; for (let n = 1; n <= 80; n++) B[n].classList.remove('drawn'); shown = 0; table(); }
  function toggle(n) { if (draw || ctx.closed) return; wipe(); const i = picks.indexOf(n); if (i >= 0) picks.splice(i, 1); else if (picks.length < 10) picks.push(n); else { ctx.say('Ten numbers is the most', 'bad', 1600); return; } sfx.click(); table(); show(); }
  function quick() { if (draw) return; wipe(); const k = picks.length || 6; picks = kenoDraw().slice(0, k); sfx.chip(); table(); show(); ctx.say(`${k} lucky numbers`); }
  function clear() { if (draw) return; wipe(); picks = []; sfx.click(); table(); show(); }
  function play() {
    if (draw || ctx.closed) return; if (!picks.length) { ctx.say('Pick some numbers first (or Quick pick)', 'bad', 2000); return; } m = pays(); if (!ctx.charge(ctx.bet)) return; wipe(); fresh = false;
    const bet = ctx.bet, lw = want(ctx.chips, bet, kenoRtp(picks.length)), d = bend(lw, bet, kenoDraw(), kenoDraw, (o) => kenoBack(bet, picks, o, m)); draw = { d, bet, lw }; shown = 0; t = -0.3; fast = false; N.clear(); sfx.chip(); ctx.say('Here come the balls'); table(); show();
  }
  function ball() { const n = draw.d[shown++], hit = picks.includes(n), e = el('span', 'mg-kn-ball' + (hit ? ' hit' : ''), n); tube.append(e); B[n].classList.add('drawn'); hit ? sfx.coin() : sfx.ball(0.3); if (hit) { ctx.say(`${hits()} of ${picks.length}`); table(); } }
  function settle() { const { d, bet, lw } = draw, back = cap(kenoBack(bet, picks, d, m), bet); shown = 20; const k = hits(); draw = null; done(ctx.chips, bet, back, lw.tag); if (back) ctx.pay(back, 'Keno'); return { bet, back, k }; }
  function frame(dt) {
    if (!draw) return; t += dt; const step = fast || calm() ? 0.05 : 0.19; while (draw && shown < 20 && t > step) { t -= step; ball(); } if (shown < 20 || t < 0.45) return;
    const { bet, back, k } = settle(), net = back - bet; ctx.result(net > 0); table(back ? k : -1); show(); ctx.say(`<b>${k} of ${picks.length}</b> · ${net > 0 ? `You win ${gain(net)} <small>(paid ${money(back)})</small>` : net < 0 ? (back ? `${money(back)} back, you lose ${money(-net)}` : `You lose ${money(-net)}`) : 'Your bet comes back'}`, net > 0 ? 'good' : net < 0 ? '' : ''); cheer(ctx, net, bet);
  }
  ctx.onBet = () => table(); table(); show(); ctx.say('Pick your numbers. The more you pick, the more there is to win.');
  return {
    frame,
    key(e) { if (chipKey(ctx, e)) return true; if (e.code === 'Space') { draw ? (fast = true, show()) : play(); return true; } if (e.code === 'KeyQ' || e.code === 'KeyR') { quick(); return true; } if (e.code === 'KeyC' || e.code === 'Backspace') { clear(); return true; } if (e.key === 'Enter' && !N.cur) { play(); return true; } return N.key(e); },
    close() { if (draw) settle(); }, // (dragged away mid-draw: the numbers are already out, so it pays)
  };
}
