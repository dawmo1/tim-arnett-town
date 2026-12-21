// BETtendorf Sportsbook (www.bettendorf.bet): the phone's sports book. Four fake leagues of Quad Cities teams, games
// every few minutes, moneyline and over / under, live betting on games under way with each side's chance shown like a
// prediction market (Dain, 2026-12-21: "like kalshi where the odds are shown of whos gonna win"), a bet slip and your
// bets. Singles only (Dain dropped parlays). The book itself: src/book.js. 18+ (story mode's Flynn is 17).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as BK from '../../book.js';
import { isOpen } from '../browser.js';
import { musicStyle } from './musicstyle.js';

let tab = 'games', league = 'all', stake = '100', slip = null, timer = 0; // slip: { id, pick, d (odds shown) }
const when = (ms) => { const m = Math.round(ms / 60000); return m <= 0 ? 'now' : m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h ${m % 60}m`; };
const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const typing = () => /INPUT/.test(document.activeElement?.tagName || '') && document.activeElement.closest?.('.bt');
const pct = (p) => (p >= 0.995 ? '>99%' : p <= 0.005 ? '<1%' : Math.round(p * 100) + '%');
const cents = (d) => Math.round(100 / d) + '¢';
// live scores and prices: redraw every 3 s while the page is up (not while a stake is being typed)
function live(api) {
  clearInterval(timer);
  timer = setInterval(() => { if (!isOpen() || !document.querySelector('.wk.bt')) { clearInterval(timer); return; } if (!typing()) api.rerender(); }, 3000);
}
// the market of a game now: { chances, P prices (null = closed), live, open }
function market(g, t) {
  if (t < g.k - 5000) return { c: { pHome: g.pHome, pOver: g.pOver }, P: BK.prices(g), live: false, open: true };
  const lm = t < g.end ? BK.liveMarket(g, t) : null;
  if (lm) return { c: lm.c, P: lm.P, live: true, open: true };
  return { c: null, P: { H: null, A: null, O: null, U: null }, live: t >= g.k && t < g.end, open: false };
}
function oddBtn(g, pick, d) {
  const on = slip && slip.id === g.id && slip.pick === pick;
  return h('button.btOdd', { type: 'button', cls: on ? 'on' : '', disabled: !d, 'aria-pressed': String(on), title: d ? `Pays ${d.toFixed(2)}x your stake` : 'Closed', onclick: (e) => {
    e.currentTarget.blur();
    slip = on ? null : { id: g.id, pick, d };
    e.currentTarget.dispatchEvent(new CustomEvent('slip', { bubbles: true }));
  } }, d ? cents(d) : '—', h('small', d ? `${d.toFixed(2)}x` : 'closed'));
}
// the home side's chance over the game so far, as a small line chart
function chart(g, t) {
  const tr = BK.chanceTrail(g, t); if (tr.length < 2) return null;
  const n = g.L.dur + 1, W = 300, H = 46, x = (i) => (i / n) * W, y = (p) => 3 + (1 - p) * (H - 6);
  const pts = tr.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" class="mid"/><polyline points="${pts}" class="ln"/><circle cx="${x(tr.length - 1)}" cy="${y(tr[tr.length - 1])}" r="3" class="dot"/></svg>`;
  const el = h('div.btChart', h('small', `${BK.teamShort(g, 'H')} chance to win`)); el.insertAdjacentHTML('beforeend', svg); return el;
}
function gameCard(g, t) {
  const st = BK.state(g, t), M = market(g, t), started = st.st !== 'soon';
  const head = h('div.btHd', h('span', `${g.L.icon} ${g.L.short}`),
    st.st === 'live' ? h('span.live', `● LIVE ${st.clock || ''}`) : st.st === 'final' ? h('span', st.clock) : st.st === 'wait' ? h('span', 'Final score coming in') : t >= g.k - 5000 ? h('span', 'Kick-off') : h('span', `${clockTime(g.k)} · ${when(g.k - t)}`));
  const pH = M.c ? M.c.pHome : st.st === 'final' ? (st.h > st.a ? 1 : 0) : null;
  const row = (side) => {
    const p = pH === null ? null : side === 'H' ? pH : 1 - pH;
    return [h('div.btTeam', BK.teamName(g, side), h('small', side === 'H' ? 'home' : 'away')),
      started ? h('span.btScore', String(side === 'H' ? st.h : st.a)) : h('span'),
      h('div.btPct', p === null ? h('b', '—') : h('b', pct(p)), h('i', h('span', { style: { width: `${Math.round((p || 0) * 100)}%` } }))),
      st.st === 'final' || st.st === 'wait' ? h('span') : oddBtn(g, side, M.P[side])];
  };
  const totals = st.st === 'final' || st.st === 'wait' ? h('div.btTot', `Total ${st.h + st.a} · line ${g.line}`)
    : h('div.btTotRow', h('div.btTot', `Total points ${g.line}`, M.c ? h('small', ` · over ${pct(M.c.pOver)}`) : null), h('span'), h('span'),
      h('div.btOU', oddBtn(g, 'O', M.P.O), oddBtn(g, 'U', M.P.U)));
  const note = M.live && !M.c ? h('small.btWait', 'Odds updating…') : M.live ? h('small.btWait', 'Live odds update every game minute') : null;
  return h('div.btGame', { cls: M.live ? 'isLive' : '' }, head, h('div.btTeams', ...row('A'), ...row('H')), totals, started ? chart(g, t) : null, note);
}
function legLine(leg, mark = true) {
  const g = BK.gameById(leg[0]); if (!g) return h('div.btLeg', 'A game that no longer exists');
  const r = mark ? BK.legResult(leg) : null, st = BK.state(g), liveAt = Number.isInteger(leg[4]) ? ` · live, minute ${leg[4] + 1}` : '';
  return h('div.btLeg', h('span', r === 'win' ? h('b.w', '✓ ') : r === 'lose' ? h('b.l', '✗ ') : null, h('b', BK.pickText(g, leg[1], leg[2])), ` · ${BK.teamShort(g, 'A')} @ ${BK.teamShort(g, 'H')}`,
    st.st === 'soon' ? ` · ${when(g.k - BK.clock())}` : ` · ${st.a}-${st.h} ${st.clock || ''}`, liveAt), h('b', (+leg[3]).toFixed(2) + 'x'));
}

registerSite({
  id: 'bettendorf', name: 'BETtendorf Sportsbook', url: 'www.bettendorf.bet', color: '#ffd23f', icon: '🏟', group: 'Money and Services', adult: 'bet on sports',
  render(el, api) {
    musicStyle();
    const t = BK.clock();
    const page = K.sitePage({ accent: '#ffd23f', accentFg: '#0c1a2b', bg: '#0b1522', head: '#0f2036', card: '#122640', line: '#24456b', fg: '#eef4ff', muted: '#8fa6c4' }, 'bt');
    page.addEventListener('slip', () => api.rerender());
    const open = BK.openBets(), nLive = BK.upcoming(t).filter((g) => t >= g.k && t < g.end).length;
    page.append(K.siteHead({ logo: h('span.btLogo', h('span', 'BET'), 'tendorf'), tag: 'Sportsbook', api }),
      K.tabs([['games', 'Upcoming'], ['live', `Live${nLive ? ` (${nLive})` : ''}`], ['bets', `My bets${open.length ? ` (${open.length})` : ''}`]], tab, (id) => { tab = id; api.rerender(); }));
    const bod = K.body();
    if (slip) {
      const g = BK.gameById(slip.id), q0 = g ? BK.quoteNow(slip.id, slip.pick, t) : 'gone';
      if (!g || (typeof q0 === 'string' && t >= g.end - 3000)) slip = null;
      else {
        const d = typeof q0 === 'string' ? null : q0.d, moved = d && Math.abs(d - slip.d) > 0.004;
        const leg = [slip.id, slip.pick, g.line, d || slip.d];
        const n = Math.floor(+stake || 0), q = BK.quote([leg], n);
        const pays = h('b', d ? `Pays ${money(q.win)}${q.win >= BK.MAX_PAYOUT ? ' (max)' : ''}` : q0);
        const inp = K.input({ type: 'number', min: BK.MIN_STAKE, max: BK.MAX_STAKE, step: 10, value: stake, inputmode: 'numeric', 'aria-label': 'Stake', oninput: (e) => { stake = e.target.value; if (!d) return; const qq = BK.quote([leg], Math.floor(+stake || 0)); pays.textContent = `Pays ${money(qq.win)}${qq.win >= BK.MAX_PAYOUT ? ' (max)' : ''}`; } });
        const place = () => {
          if (!d) return api.note(q0, true);
          const e = BK.place([[slip.id, slip.pick]], Math.floor(+stake || 0), slip.d);
          if (e) { const q1 = BK.quoteNow(slip.id, slip.pick); if (typeof q1 !== 'string') slip.d = q1.d; api.rerender(); return api.note(e, true); }
          api.note(q0.j !== undefined ? 'Live bet placed. Good luck.' : 'Bet placed. Good luck.'); slip = null; api.rerender();
        };
        bod.append(K.card(h('small.wkKicker', q0.j !== undefined ? 'LIVE BET' : 'BET SLIP'),
          h('div.btLeg', legLine(leg, false), h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => { slip = null; api.rerender(); } }, '✕')),
          moved ? h('div.btMoved', `Odds moved: ${slip.d.toFixed(2)}x → ${d.toFixed(2)}x`, K.btn('Accept', { on: () => { slip.d = d; api.rerender(); } })) : null,
          h('form.btSum', { onsubmit: (e) => { e.preventDefault(); place(); } }, K.field('Stake (from your bank)', inp), pays, K.btn('Place bet', { type: 'submit', sub: `${money(BK.MIN_STAKE)} - ${money(BK.MAX_STAKE)}`, off: !d || moved }))));
        bod.lastChild.classList.add('btSlip');
      }
    }
    if (tab === 'games') {
      const all = BK.upcoming(t).filter((g) => t < g.k);
      bod.append(K.chips([{ id: 'all', label: 'All' }, ...BK.LEAGUES.map((L) => ({ id: L.id, label: `${L.icon} ${L.short}` }))], league, (id) => { league = id; api.rerender(); }));
      const list = all.filter((g) => league === 'all' || g.L.id === league).slice(0, 24);
      bod.append(...(list.length ? list.map((g) => gameCard(g, t)) : [K.empty('No games open right now', 'New fixtures come up every few minutes.')]));
    } else if (tab === 'live') {
      const lv = BK.upcoming(t).filter((g) => t >= g.k && t < g.end + 60000), done = BK.recent(t, 2).slice(0, 16);
      bod.append(K.heading('Live now'), ...(lv.length ? lv.map((g) => gameCard(g, t)) : [K.note('Nothing on right now. A game starts every few minutes.')]), K.heading('Results'), ...(done.length ? done.map((g) => gameCard(g, t)) : [K.note('No results yet.')]));
    } else {
      const all = BK.bets();
      bod.append(...(all.length ? all.map((b) => h('div.btBet', { cls: b.r === 1 ? 'won' : b.r === 2 ? 'lost' : '' },
        h('div.btHd', h('span', `${b.l.length > 1 ? `${b.l.length}-leg parlay` : Number.isInteger(b.l[0][4]) ? 'Live bet' : 'Bet'} · ${new Date(b.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`),
          h('span', { cls: b.r === 0 ? 'live' : '' }, ['OPEN', 'WON', 'LOST', 'VOID'][b.r])),
        ...b.l.map((l) => legLine(l)),
        h('div.btLeg', h('span', `Stake ${money(b.s)} · ${(+b.o).toFixed(2)}x`), h('b', b.r === 1 ? `Paid ${money(b.w)}` : b.r === 3 ? `Refunded ${money(b.w)}` : b.r === 2 ? 'Lost' : `To win ${money(Math.min(BK.MAX_PAYOUT, Math.floor(b.s * b.o)))}`))))
        : [K.empty('No bets yet', 'Tap a price on Upcoming or Live to start a bet.')]));
    }
    bod.append(K.note(`The % is each side's chance to win. A price of 64¢ means a $64 bet pays $100. Live games are repriced every game minute; a side that's all but decided is closed. Stakes ${money(BK.MIN_STAKE)}-${money(BK.MAX_STAKE)} from your bank, payouts up to ${money(BK.MAX_PAYOUT)} into your bank, ${BK.MAX_OPEN} open bets at most. Winnings are paid when the game ends, even if you're away. Please gamble responsibly.`));
    page.append(bod, K.foot('BETtendorf Sportsbook · licensed by absolutely nobody · Quad Cities'));
    el.append(page);
    live(api);
  },
});
