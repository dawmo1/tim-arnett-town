// BETtendorf Sportsbook (www.bettendorf.bet): the phone's sports book. Four fake leagues of Quad Cities teams, games
// every few minutes, moneyline and over / under, parlays of up to 4 legs, live scores, a bet slip and your bets.
// The book itself: src/book.js. 18+ (story mode's Flynn is 17).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as BK from '../../book.js';
import { isOpen } from '../browser.js';
import { musicStyle } from './musicstyle.js';

let tab = 'games', league = 'all', stake = '100', slip = new Map(), timer = 0; // slip: game id -> pick
const when = (ms) => { const m = Math.round(ms / 60000); return m <= 0 ? 'now' : m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h ${m % 60}m`; };
const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const typing = () => /INPUT/.test(document.activeElement?.tagName || '') && document.activeElement.closest?.('.bt');
// live scores: redraw every 3 s while the page is up (not while a stake is being typed)
function live(api) {
  clearInterval(timer);
  timer = setInterval(() => { if (!isOpen() || !document.querySelector('.wk.bt')) { clearInterval(timer); return; } if (!typing()) api.rerender(); }, 3000);
}

function oddBtn(g, pick, label, d, open) {
  const on = slip.get(g.id) === pick;
  return h('button.btOdd', { type: 'button', cls: on ? 'on' : '', disabled: !open, 'aria-pressed': String(on), onclick: (e) => {
    e.currentTarget.blur();
    if (on) slip.delete(g.id); else { if (!slip.has(g.id) && slip.size >= BK.MAX_LEGS) return e.currentTarget.dispatchEvent(new CustomEvent('full', { bubbles: true })); slip.set(g.id, pick); }
    e.currentTarget.dispatchEvent(new CustomEvent('slip', { bubbles: true }));
  } }, h('small', label), open ? d.toFixed(2) : '—');
}
function gameCard(g, t) {
  const st = BK.state(g, t), open = t < g.k - 5000, P = BK.prices(g), started = st.st !== 'soon';
  const head = h('div.btHd', h('span', `${g.L.icon} ${g.L.short}`), st.st === 'live' ? h('span.live', `● LIVE ${st.clock || ''}`) : st.st === 'final' ? h('span', st.clock) : st.st === 'wait' ? h('span', 'Final score coming in') : h('span', `${clockTime(g.k)} · ${when(g.k - t)}`));
  const team = (side) => h('div.btTeam', BK.teamName(g, side), h('small', side === 'H' ? 'home' : 'away'));
  return h('div.btGame', head, h('div.btTeams',
    team('A'), started ? h('span.btScore', String(st.a)) : h('span'), oddBtn(g, 'A', BK.american(P.A), P.A, open),
    team('H'), started ? h('span.btScore', String(st.h)) : h('span'), oddBtn(g, 'H', BK.american(P.H), P.H, open),
    h('div.btTeam', { style: { fontWeight: 400, color: 'var(--wk-muted)', fontSize: '14px' } }, `Total points ${g.line}`), oddBtn(g, 'O', `Over ${g.line}`, P.O, open), oddBtn(g, 'U', `Under ${g.line}`, P.U, open)));
}
function legLine(leg, mark = true) {
  const g = BK.gameById(leg[0]); if (!g) return h('div.btLeg', 'A game that no longer exists');
  const r = mark ? BK.legResult(leg) : null, st = BK.state(g);
  return h('div.btLeg', h('span', r === 'win' ? h('b.w', '✓ ') : r === 'lose' ? h('b.l', '✗ ') : null, h('b', BK.pickText(g, leg[1], leg[2])), ` · ${BK.teamShort(g, 'A')} @ ${BK.teamShort(g, 'H')}`,
    st.st === 'soon' ? ` · ${when(g.k - Date.now())}` : ` · ${st.a}-${st.h} ${st.clock || ''}`), h('b', (+leg[3]).toFixed(2)));
}

registerSite({
  id: 'bettendorf', name: 'BETtendorf Sportsbook', url: 'www.bettendorf.bet', color: '#ffd23f', icon: '🏟', group: 'Money and Services', adult: 'bet on sports',
  render(el, api) {
    musicStyle();
    const t = BK.clock();
    const page = K.sitePage({ accent: '#ffd23f', accentFg: '#0c1a2b', bg: '#0b1522', head: '#0f2036', card: '#122640', line: '#24456b', fg: '#eef4ff', muted: '#8fa6c4' }, 'bt');
    page.addEventListener('slip', () => api.rerender());
    page.addEventListener('full', () => api.note(`A parlay is ${BK.MAX_LEGS} legs at most`, true));
    const open = BK.openBets();
    page.append(K.siteHead({ logo: h('span.btLogo', h('span', 'BET'), 'tendorf'), tag: 'Sportsbook', api }),
      K.tabs([['games', 'Games'], ['live', 'Live & results'], ['bets', `My bets${open.length ? ` (${open.length})` : ''}`]], tab, (id) => { tab = id; api.rerender(); }));
    const bod = K.body();
    // drop picks whose game has kicked off
    for (const [id] of slip) { const g = BK.gameById(id); if (!g || t >= g.k - 5000) slip.delete(id); }
    if (slip.size) {
      const legs = [...slip].map(([id, p]) => { const g = BK.gameById(id); return [id, p, g.line, BK.prices(g)[p]]; });
      const n = Math.floor(+stake || 0), q = BK.quote(legs, n);
      const inp = K.input({ type: 'number', min: BK.MIN_STAKE, max: BK.MAX_STAKE, step: 10, value: stake, inputmode: 'numeric', 'aria-label': 'Stake', oninput: (e) => { stake = e.target.value; const v = Math.floor(+stake || 0), qq = BK.quote(legs, v); pays.textContent = `Pays ${money(qq.win)}${qq.win >= BK.MAX_PAYOUT ? ' (max)' : ''}`; } });
      const pays = h('b', `Pays ${money(q.win)}${q.win >= BK.MAX_PAYOUT ? ' (max)' : ''}`);
      const place = () => { const e = BK.place([...slip], Math.floor(+stake || 0)); if (e) return api.note(e, true); api.note(slip.size > 1 ? 'Parlay placed. Good luck.' : 'Bet placed. Good luck.'); slip.clear(); api.rerender(); };
      bod.append(K.card(h('small.wkKicker', legs.length > 1 ? `${legs.length}-LEG PARLAY · ${q.o.toFixed(2)}` : 'BET SLIP'),
        ...legs.map((l) => h('div.btLeg', legLine(l, false), h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => { slip.delete(l[0]); api.rerender(); } }, '✕'))),
        h('form.btSum', { onsubmit: (e) => { e.preventDefault(); place(); } }, K.field('Stake (from your bank)', inp), pays, K.btn('Place bet', { type: 'submit', sub: `${money(BK.MIN_STAKE)} - ${money(BK.MAX_STAKE)}` }))), );
      bod.lastChild.classList.add('btSlip');
    }
    if (tab === 'games') {
      const all = BK.upcoming(t).filter((g) => t < g.k);
      bod.append(K.chips([{ id: 'all', label: 'All' }, ...BK.LEAGUES.map((L) => ({ id: L.id, label: `${L.icon} ${L.short}` }))], league, (id) => { league = id; api.rerender(); }));
      const list = all.filter((g) => league === 'all' || g.L.id === league).slice(0, 24);
      bod.append(...(list.length ? list.map((g) => gameCard(g, t)) : [K.empty('No games open right now', 'New fixtures come up every few minutes.')]));
    } else if (tab === 'live') {
      const lv = BK.upcoming(t).filter((g) => t >= g.k && t < g.end + 60000), done = BK.recent(t, 2).slice(0, 16);
      bod.append(K.heading('Live'), ...(lv.length ? lv.map((g) => gameCard(g, t)) : [K.note('Nothing on right now.')]), K.heading('Results'), ...(done.length ? done.map((g) => gameCard(g, t)) : [K.note('No results yet.')]));
    } else {
      const all = BK.bets();
      bod.append(...(all.length ? all.map((b) => h('div.btBet', { cls: b.r === 1 ? 'won' : b.r === 2 ? 'lost' : '' },
        h('div.btHd', h('span', `${b.l.length > 1 ? `${b.l.length}-leg parlay` : 'Single'} · ${new Date(b.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`),
          h('span', { cls: b.r === 0 ? 'live' : '' }, ['OPEN', 'WON', 'LOST', 'VOID'][b.r])),
        ...b.l.map((l) => legLine(l)),
        h('div.btLeg', h('span', `Stake ${money(b.s)} · odds ${(+b.o).toFixed(2)}`), h('b', b.r === 1 ? `Paid ${money(b.w)}` : b.r === 3 ? `Refunded ${money(b.w)}` : b.r === 2 ? 'Lost' : `To win ${money(Math.min(BK.MAX_PAYOUT, Math.floor(b.s * b.o)))}`))))
        : [K.empty('No bets yet', 'Pick a price on the Games tab to start a bet slip.')]));
    }
    bod.append(K.note(`Bets close at kick-off. Stakes ${money(BK.MIN_STAKE)}-${money(BK.MAX_STAKE)} from your bank, payouts up to ${money(BK.MAX_PAYOUT)} into your bank, ${BK.MAX_LEGS}-leg parlays, ${BK.MAX_OPEN} open bets at most. Winnings are paid when the last game ends, even if you're away. Please gamble responsibly.`));
    page.append(bod, K.foot('BETtendorf Sportsbook · licensed by absolutely nobody · Quad Cities'));
    el.append(page);
    live(api);
  },
});
