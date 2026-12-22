// The horse races: a betting terminal. Eight joke horses, a new field and new odds every race, win / place / trifecta, then
// the race itself on the screen. The odds come from each horse's real chance (rules2.js), so what's on the board is true.
import { el, money, sfx, canvas } from './core.js';
import { nav, chipKey, button, cheer, gain, kay } from './felt.js';
import { makeRace, raceDraw, raceBack, raceStake, triPay, RACE_MAX, RACE_RTP, bend, pays, want, done, cap, total } from './rules2.js';
import { drawRace, banner, runRace, camFor, SILK } from './raceart.js';
import * as fx from '../fx.js';

const WD = 720, HT = 360, odds = (x) => (x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US'));
let raceNo = 1 + Math.floor(Math.random() * 6);

export default function races(ctx) {
  const [cv, g] = canvas(WD, HT, 'mg-race'); cv.style.width = '100%';
  let field = makeRace(), bets = {}, m = pays(), tri = [0, 0, 0], run = null, over = null, idle = 0, hoof = 0, order = null;
  const left = el('div', 'mg-rc'), right = el('div', 'mg-rb'), row = el('div', 'mg-row'); left.append(cv, row); ctx.body.append(left, right);
  const N = nav(() => [...right.querySelectorAll('button'), ...row.querySelectorAll('button')]);
  const goB = button(row, 'Start the race', 'Space', () => (run ? (run.fast = true) : go()), 'go'), clearB = button(row, 'Clear', 'C', clear), newB = button(row, 'Next field', 'N', () => next(false));
  ctx.keys('<kbd>Click</kbd> an odd to bet <kbd>Right-click</kbd> Take back <kbd>Arrows</kbd> <kbd>Enter</kbd> <kbd>[</kbd> <kbd>]</kbd> Bet <kbd>Space</kbd> Race');
  const stake = () => raceStake(bets), can = () => !run && !ctx.closed;
  const mark = (b, n) => { b.querySelector('.mg-chip')?.remove(); if (n) b.append(el('i', 'mg-chip', kay(n))); };
  function board() {
    right.innerHTML = '<div class="mg-rh head"><span></span><span>Horse</span><span>Win</span><span>Place</span></div>';
    for (const h of field) {
      const r = el('div', 'mg-rh', `<i style="background:${SILK[h.n - 1][0]};color:${SILK[h.n - 1][1]}">${h.n}</i>`), s = el('span'); s.textContent = h.name; r.append(s);
      for (const [k, x, t] of [['w', h.win, 'to win'], ['p', h.place, 'to place (first or second)']]) { const b = el('button', 'mg-ro', odds(x * m)); b.type = 'button'; b.dataset.k = k + h.n; b.setAttribute('aria-label', `${h.name} ${t}, pays ${odds(x * m)}`); b.addEventListener('click', () => place(k + h.n, 1)); b.addEventListener('contextmenu', (e) => { e.preventDefault(); place(k + h.n, -1); }); r.append(b); }
      right.append(r);
    }
    const t = el('div', 'mg-tri', '<span>Trifecta<small>1st, 2nd, 3rd</small></span>');
    [0, 1, 2].forEach((i) => { const b = el('button', 'mg-ro'); b.type = 'button'; b.dataset.t = i; b.setAttribute('aria-label', `Trifecta: pick number ${i + 1}`); b.addEventListener('click', () => turn(i, 1)); b.addEventListener('contextmenu', (e) => { e.preventDefault(); turn(i, -1); }); t.append(b); });
    const b = el('button', 'mg-ro bet'); b.type = 'button'; b.dataset.k = 't'; b.addEventListener('click', () => place('t', 1)); b.addEventListener('contextmenu', (e) => { e.preventDefault(); place('t', -1); }); t.append(b); right.append(t, el('div', 'mg-pay-fine', `Odds are what $1 brings back. Up to ${money(RACE_MAX.win)} on a horse, ${money(RACE_MAX.tri)} on a trifecta.`));
    show();
  }
  function turn(i, d) { if (!can()) return; if (bets.t) { ctx.say('Take the trifecta bet back first to change it (right-click it)', 'bad', 2200); return; } renew(); do tri[i] = (tri[i] + d + 9) % 9; while (tri[i] && tri.some((v, j) => j !== i && v === tri[i])); sfx.click(); show(); }
  function show() {
    const free = can(); right.querySelectorAll('button').forEach((b) => { b.disabled = !free; if (b.dataset.k && b.dataset.k !== 't') mark(b, bets[b.dataset.k]); });
    right.querySelectorAll('[data-t]').forEach((b) => { const v = tri[b.dataset.t]; b.textContent = v || '-'; b.style.background = v ? SILK[v - 1][0] : ''; b.style.color = v ? SILK[v - 1][1] : ''; });
    const tb = right.querySelector('.bet'), full = tri.every(Boolean); tb.textContent = full ? odds(triPay(field, ...tri) * m) : 'Pick 3'; tb.setAttribute('aria-label', 'Bet the trifecta'); mark(tb, bets.t?.s);
    goB.firstChild.textContent = run ? 'Skip ahead ' : 'Start the race '; goB.disabled = run ? !!run.fast : !stake(); clearB.disabled = !free || !stake(); newB.disabled = !free || !!stake(); ctx.stake(stake()); ctx.lockBet(!!run); ctx.busy = !!run;
  }
  function renew() { if (over) next(true); } // (a bet after a finished race is on the next one)
  function next(quiet) { if (run) return; over = null; order = null; m = pays(); field = makeRace(field.map((h) => h.name)); raceNo = (raceNo % 12) + 1; tri = [0, 0, 0]; bets = {}; board(); if (!quiet) { sfx.card(); ctx.say(`Race ${raceNo}: the horses are at the gate`); } }
  function place(k, dir) {
    if (!can()) return; const keep = over && k !== 't'; if (over) { renew(); if (keep) { ctx.say(`Race ${raceNo} is next: new horses, new odds`, '', 2500); sfx.card(); } return; } // (the odds just changed: a first click only brings the new board up)
    if (k === 't' && !tri.every(Boolean)) { ctx.say('Pick the first three home, in order', 'bad', 2200); return; }
    const have = k === 't' ? bets.t?.s || 0 : bets[k] || 0, max = k === 't' ? RACE_MAX.tri : RACE_MAX.win, put = (n) => { if (k === 't') { if (n) bets.t = { a: tri[0], b: tri[1], c: tri[2], s: n }; else delete bets.t; } else if (n) bets[k] = n; else delete bets[k]; };
    if (dir < 0) { if (!have) return; const b = Math.min(have, ctx.bet); put(have - b); ctx.pay(b); sfx.click(); return show(); }
    const add = Math.min(ctx.bet, max - have); if (add <= 0) { ctx.say(`The most you can have there is ${money(max)}`, 'bad', 2000); return; } if (!ctx.charge(add)) return; put(have + add); sfx.chip();
    const h = field[+k.slice(1) - 1]; ctx.say(k === 't' ? `Trifecta ${tri.join('-')}: ${money(have + add)} pays <b class="mg-money">${money((have + add) * triPay(field, ...tri) * m)}</b>` : `${money(have + add)} on ${h.name} to ${k[0] === 'w' ? 'win' : 'place'} pays <b class="mg-money">${money((have + add) * (k[0] === 'w' ? h.win : h.place) * m)}</b>`); show();
  }
  function clear() { if (!can() || !stake()) return; ctx.pay(stake()); bets = {}; sfx.chip(); ctx.say('Bets taken back'); show(); }
  function go() {
    if (!can()) return; if (over) { next(false); return; } const st = stake(); if (!st) { ctx.say('Pick a horse first', 'bad', 1800); return; }
    const back = (o) => total(raceBack(field, bets, o, m)), lw = want(ctx.chips, st, RACE_RTP), o = bend(lw, st, raceDraw(field), () => raceDraw(field), back);
    run = { o, lw, st, t: -1.2, r: runRace(o), call: 0 }; order = null; N.clear(); ctx.say(`And they're loading for race ${raceNo}`); sfx.suspense(); show();
  }
  function settle() { const { o, lw, st } = run, each = raceBack(field, bets, o, m), back = cap(total(each), st); run = null; done(ctx.chips, st, back, lw.tag); if (back) ctx.pay(back, 'Horse racing'); return { o, st, back, each }; }
  function finish() {
    const r = run.r, { o, st, back, each } = settle(), net = back - st; over = { r, t: r.end, o, net }; order = o; ctx.result(net > 0); show(); for (const k in each) if (each[k]) right.querySelector(k === 't' ? '.bet' : `[data-k="${k}"]`)?.classList.add('hit'); bets = {}; ctx.stake(0); clearB.disabled = true; newB.disabled = false; goB.disabled = false; goB.firstChild.textContent = 'Next race ';
    const n = (i) => `${o[i]} ${field[o[i] - 1].name}`; ctx.say(`<b>${n(0)}</b> wins, then ${n(1)} and ${n(2)} · ${net > 0 ? `You win ${gain(net)}` : net < 0 ? (back ? `${money(back)} back, you lose ${money(-net)}` : `You lose ${money(-net)}`) : 'You break even'}`, net > 0 ? 'good' : net < 0 ? 'bad' : ''); cheer(ctx, net, st);
  }
  function frame(dt) {
    idle += dt; let d = field.map(() => 0), t = idle, gallop = 0, ord = null;
    if (run) {
      run.t += dt * (run.fast ? 5 : 1); const s = Math.max(0, run.t); d = run.r.at(s); t = run.t; gallop = s > 0 ? Math.min(1, s * 1.5) : 0; ord = run.r.order(s);
      if (run.t > 0 && run.call < 1) { run.call = 1; ctx.say("And they're off!"); sfx.thud(); } if (run.t > run.r.T * 0.5 && run.call < 2) { run.call = 2; ctx.say(`Halfway: ${field[ord[0] - 1].name} leads ${field[ord[1] - 1].name}`); } if (run.t > run.r.T * 0.8 && run.call < 3) { run.call = 3; ctx.say(`Down the stretch: ${field[ord[0] - 1].name} and ${field[ord[1] - 1].name}!`); }
      if (gallop && (hoof -= dt) < 0) { hoof = 0.115 + Math.random() * 0.03; fx.play?.('punch', 0.035, { bus: 'ui', rate: 0.5 + Math.random() * 0.15 }); }
      if (run.t >= run.r.end) return finish();
    } else if (over) { over.t += dt * 0.5; d = over.r.at(Math.min(over.t, over.r.end + 0.6)); gallop = Math.max(0, 1 - (over.t - over.r.end)); ord = over.o; t = over.t; }
    drawRace(g, WD, HT, { d, t, run: gallop, cam: camFor(d), top: `RACE ${raceNo}  ·  ${run ? 'LIVE' : over ? 'RESULT' : 'AT THE GATE'}`, order: ord || field.map((h) => h.n) });
    if (!run && !over) banner(g, WD, HT, `RACE ${raceNo}`, `Favorite: ${[...field].sort((a, b) => b.w - a.w)[0].name}  ·  Place your bets`);
    else if (over) banner(g, WD, HT, `${over.o[0]}  -  ${over.o[1]}  -  ${over.o[2]}`, over.net > 0 ? `You win ${money(over.net)}` : field[over.o[0] - 1].name + ' takes it', over.net > 0 ? '#7dff8a' : '#ffd24a');
  }
  board(); ctx.say('Click the odds next to a horse to bet on it, then start the race.');
  return {
    frame,
    key(e) {
      if (chipKey(ctx, e)) return true; if (e.code === 'Space') { run ? (run.fast = true, show()) : go(); return true; } if (e.code === 'KeyC') { clear(); return true; } if (e.code === 'KeyN') { if (!stake()) next(false); return true; }
      if (e.code === 'KeyR' || e.code === 'Backspace' || e.code === 'Delete') { const c = N.cur; if (c?.dataset.k) place(c.dataset.k, -1); else if (c?.dataset.t) turn(+c.dataset.t, -1); return true; } if (e.key === 'Enter' && !N.cur) { go(); return true; } return N.key(e);
    },
    close() { if (run) settle(); else if (!over && stake()) ctx.pay(stake()); bets = {}; }, // (dragged away mid-race: it's run anyway and pays)
  };
}
