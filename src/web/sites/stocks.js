// BargeX, the Barge Exchange: the Quad Cities stock market (prices and your portfolio: src/market.js). Buy with the
// bank (then cash), sell into the bank. Prices tick every minute, the same for everyone; what you do in the world nudges
// the market for everyone online (rob Tim-Marts and their stock slides, wreck cop cars and Bluelight Fleet climbs...).
import { registerSite } from '../registry.js';
import { h, money, pct, lineChart } from '../dom.js';
import * as M from '../../market.js';
import { censor } from '../../chatfilter.js';

const RANGES = { '1H': [61, 1, (i) => `${60 - i}m`], '1D': [97, 15, (i) => `${24 - i / 4}h`], '1W': [85, 120, (i) => `${7 - i / 12}d`], '1M': [91, 480, (i) => `${30 - i / 3}d`] };
let range = '1D';
const dayChange = (tk) => M.change(tk, 1440);
const px = (p) => (p < 1 ? '$' + p.toFixed(4) : money(p, true)); // (crypto under a dollar: 4 decimals)
const arrow = (f) => h('span.bx-ch' + (f >= 0 ? '.up' : '.dn'), (f >= 0 ? '▲ ' : '▼ ') + pct(f));
function spark(tk) {
  const cv = h('canvas.bx-spark', { width: '110', height: '30', 'aria-hidden': 'true' });
  requestAnimationFrame(() => lineChart(cv, M.history(tk, 49, 30), { fill: false, width: 1.5 }));
  return cv;
}
function tape() {
  const items = M.STOCKS.map((s) => { const f = dayChange(s.tk); return h('span', h('b', s.tk), ' ' + M.price(s.tk).toFixed(2) + ' ', h('em' + (f >= 0 ? '.up' : '.dn'), (f >= 0 ? '▲' : '▼') + Math.abs(f * 100).toFixed(2) + '%')); });
  return h('div.bx-tape', h('div', items, items.map((n) => n.cloneNode(true))));
}
// what you did lately, as market news (the effects still moving your prices)
function movers(api) {
  const SAY = { TMRT: ['Tim-Mart slides after a string of hold-ups', 'Tim-Mart rebounds'], BELL: ['Arnett Belle shares sink after a casino heist', 'Arnett Belle recovers'], BLUE: ['Bluelight Fleet slips', 'Bluelight Fleet climbs on police cruiser orders'], MOLI: ['Mutual of Moline falls on a wave of car claims', 'Mutual of Moline steadies'], GNSK: ['Genesick Health eases', 'Genesick Health up on hospital admissions'], ARMS: ['Arnett Arms dips', 'Arnett Arms up on ammunition sales'], ARSD: ['Arsenal Island Dynamics drops after its hardware goes missing', 'Arsenal Island Dynamics up'], QJET: ['QuadJet Airways tumbles after a plane goes down', 'QuadJet recovers'], KATS: ['Channel Kat falls after a boat sinks', 'Channel Kat steadies'], QCBR: ['Quad City Bank & Rust dips on casino losses', 'Bank & Rust up'] };
  const TRADE = { buy: 'bought big into', sell: 'dumped a pile of', short: 'opened a big short on', cover: 'covered a big short on' };
  const list = M.movers().filter((m) => SAY[m.tk] || TRADE[m.w]).slice(0, 6);
  if (!list.length) return null;
  const ago = (t) => { const m = Math.max(0, Math.round((M.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  return h('section.bx-news', h('h2', M.isShared() ? 'Market news · moved by players' : 'Market news'), h('ul', list.map((m) => TRADE[m.w] ? h('li', { onclick: () => api.go('stocks', m.tk) }, h('b', m.tk), ` ${m.n ? censor(m.n) : 'A trader'} ${TRADE[m.w]} ${M.byTk[m.tk].name} `, arrow(m.d), h('small.bx-who', ` · ${ago(m.t)}`))
    : h('li', { onclick: () => api.go('stocks', m.tk) }, h('b', m.tk), ' ' + SAY[m.tk][m.d < 0 ? 0 : 1] + ' ', arrow(m.d),
    h('small.bx-who', ` · ${m.n ? `after ${censor(m.n)} · ` : ''}${ago(m.t)}`)))));
}
function header(api) {
  const pf = M.portfolio();
  return [
    tape(),
    h('header.bx-head', h('div.bx-logo', { onclick: () => api.go('stocks') }, h('span', h('b', 'Barge'), h('em', 'X')), h('small', 'The Barge Exchange · Est. Davenport')),
      h('div.bx-stats', h('div', h('small', 'Portfolio'), h('b', money(pf.value))), h('div', h('small', 'Gain / loss'), h('b' + (pf.value >= pf.cost ? '.up' : '.dn'), (pf.value >= pf.cost ? '+' : '') + money(pf.value - pf.cost))), h('div', h('small', 'Buying power'), h('b', money(api.bank() + api.cash()))))),
  ];
}
// your open shorts, with live P/L and a close button
function shortsPanel(api) {
  const list = Object.keys(M.inv.s).filter((tk) => M.byTk[tk]);
  if (!list.length) return null;
  return h('section.bx-panel.bx-shorts', h('h2', 'Your shorts'), h('table.bx-table', h('thead', h('tr', h('th', 'Short'), h('th', 'Entry / now'), h('th', 'P / L'), h('th', ''))),
    h('tbody', list.map((tk) => { const x = M.inv.s[tk], eq = M.shortPayout(tk), pl = eq - x.c, call = M.SHORT.keep * M.price(tk) * x.n;
      return h('tr', { onclick: () => api.go('stocks', tk) }, h('td', h('b', tk), h('small', `${x.n.toLocaleString('en-US')} short`)), h('td', `${px(x.p)} → ${px(M.price(tk))}`),
        h('td', h('span.bx-ch' + (pl >= 0 ? '.up' : '.dn'), (pl >= 0 ? '+' : '') + money(pl)), h('small.bx-margin', M.shortEquity(tk) - call < x.c * 0.25 ? 'near a margin call' : `collateral ${money(eq)}`)),
        h('td', h('button.bx-close', { onclick: (e) => { e.stopPropagation(); const got = M.closeShort(tk); if (got) api.addBank(got, `Covered ${tk}`); api.note(`Short closed: ${money(got)} back to your bank (${pl >= 0 ? 'made' : 'lost'} about ${money(Math.abs(pl))})`); api.rerender(); } }, 'Close')));
    }))),
    h('p.bx-fine', `A short pays you when the price falls. You put up ${Math.round(M.SHORT.margin * 100)}% of it as collateral; borrowing costs ${M.SHORT.fee * 100}% a day (${M.SHORT.cfee * 100}% for crypto). If losses eat the collateral down to ${M.SHORT.keep * 100}% of the position it's closed for you (a margin call).`));
}
// the crypto board: same exchange, wilder prices, and the way in to Moonbarge (player meme coins)
function cryptoPanel(api) {
  return h('section.bx-panel.bx-crypto', h('h2', 'Crypto ', h('small', '· trades 24/7 · hold on tight')), h('table.bx-table.all', h('thead', h('tr', h('th', 'Coin'), h('th', 'Price'), h('th', 'Today'), h('th.bx-hide', '24 hours'), h('th', 'Owned'))),
    h('tbody', M.CRYPTO.map((s) => h('tr', { onclick: () => api.go('stocks', s.tk) },
      h('td', h('i.bx-coin', { style: { background: s.color } }, s.icon), h('b', s.tk), h('small', s.name)), h('td', px(M.price(s.tk))), h('td', arrow(dayChange(s.tk))), h('td.bx-hide', spark(s.tk)), h('td', M.held(s.tk) ? M.held(s.tk).toLocaleString('en-US') : '—'))))),
    h('button.bx-moon', { onclick: () => api.go('moonbarge') }, h('b', '🚀 Make your own meme coin'), h('span', 'Launch a coin on Moonbarge and watch other players pump it')));
}
function market(el, api) {
  const owned = [...M.STOCKS, ...M.CRYPTO].filter((s) => M.held(s.tk));
  el.append(...header(api),
    h('div.bx-body',
      owned.length ? h('section.bx-panel', h('h2', 'Your portfolio'), h('table.bx-table', h('thead', h('tr', h('th', 'Stock'), h('th', 'Shares'), h('th', 'Value'), h('th', 'Gain / loss'))),
        h('tbody', owned.map((s) => { const n = M.held(s.tk), v = M.price(s.tk) * n, c = M.inv.h[s.tk].c; return h('tr', { onclick: () => api.go('stocks', s.tk) }, h('td', h('b', s.tk), h('small', s.name)), h('td', n.toLocaleString('en-US')), h('td', money(v)), h('td', h('span.bx-ch' + (v >= c ? '.up' : '.dn'), (v >= c ? '+' : '') + money(v - c) + ` (${pct(c ? v / c - 1 : 0)})`))); })))) : null,
      shortsPanel(api),
      movers(api),
      cryptoPanel(api),
      h('section.bx-panel', h('h2', 'All stocks'), h('table.bx-table.all', h('thead', h('tr', h('th', 'Stock'), h('th', 'Price'), h('th', 'Today'), h('th.bx-hide', '24 hours'), h('th', 'Owned'))),
        h('tbody', M.STOCKS.map((s) => h('tr', { onclick: () => api.go('stocks', s.tk) },
          h('td', h('i.bx-dot', { style: { background: s.color } }), h('b', s.tk), h('small', s.name)), h('td', px(M.price(s.tk))), h('td', arrow(dayChange(s.tk))), h('td.bx-hide', spark(s.tk)), h('td', M.held(s.tk) ? String(M.held(s.tk)) : '—')))))),
      h('p.bx-fine', M.isShared() ? 'Prices update every minute. Every player\'s crimes move the market for everyone.' : 'Prices update every minute.')));
}
function stock(el, api, tk) {
  const s = M.byTk[tk], p = M.price(tk), n = M.held(tk), hold = M.inv.h[tk];
  const cv = h('canvas.bx-chart', { 'aria-label': `${tk} price chart` });
  const draw = () => { const [pts, span, lab] = RANGES[range]; const d = M.history(tk, pts, span); lineChart(cv, d, { dp: p < 1 ? 4 : 2, grid: 'rgba(120,140,170,.18)', text: '#8a96a8', labels: [0, 1, 2, 3, 4].map((k) => lab(((pts - 1) * k) / 4)).map((t, k) => (k === 4 ? 'now' : t)) }); };
  const qty = h('input.bx-qty', { type: 'number', min: '1', step: '1', value: '1', inputmode: 'numeric', 'aria-label': 'Number of shares' });
  const cost = h('span.bx-cost');
  const upd = () => { const q = Math.max(0, Math.floor(+qty.value || 0)), b = M.quote(tk, q, 1), sl = M.quote(tk, q, -1); cost.textContent = b ? `${q.toLocaleString('en-US')} × ${px(p)} · buy ≈ ${money(b.total)} · sell ≈ ${money(sl.total)} · short collateral ≈ ${money(Math.ceil(sl.p * (1 - M.COMM) * q * M.SHORT.margin))}${b.move > 0.004 ? ` · moves the price ~${(b.move * 100).toFixed(1)}%` : ''}` : ''; };
  qty.addEventListener('input', upd); upd();
  const buy = () => { const q = Math.floor(+qty.value || 0); if (q < 1) return api.note('Enter a number of shares', true); const c = M.buy(tk, q, (amt, why) => api.spend(amt, why)); if (!c) return api.note('Not enough money', true); api.note(`Bought ${q} ${tk} for ${money(c)}`); api.rerender(); };
  const sell = () => { const q = Math.floor(+qty.value || 0); if (q < 1 || q > n) return api.note(n ? `You own ${n} shares` : 'You don\'t own any', true); const got = M.sell(tk, q); api.addBank(got, `Sold ${q} ${tk}`); api.note(`Sold ${q} ${tk} for ${money(got)} (paid into your bank)`); api.rerender(); };
  const sh = M.shortOf(tk);
  const short = () => { const q = Math.floor(+qty.value || 0); if (q < 1) return api.note('Enter a number to short', true); const c = M.openShort(tk, q, (amt, why) => api.spend(amt, why)); if (!c) return api.note('Not enough money for the collateral', true); api.note(`Shorted ${q} ${tk}: ${money(c)} put up as collateral`); api.rerender(); };
  const cover = () => { const x = M.shortOf(tk); if (!x) return; const pl = M.shortPayout(tk) - x.c, got = M.closeShort(tk); if (got) api.addBank(got, `Covered ${tk}`); api.note(`Short closed: ${money(got)} back to your bank (${pl >= 0 ? 'made' : 'lost'} about ${money(Math.abs(pl))})`); api.rerender(); };
  const maxBuy = () => { qty.value = String(Math.max(0, Math.floor((api.bank() + api.cash()) / p))); upd(); };
  el.append(...header(api),
    h('div.bx-body',
      h('a.bx-backlink', { href: '#', onclick: (e) => { e.preventDefault(); api.back(); } }, s.crypto ? '‹ Markets' : '‹ All stocks'),
      h('section.bx-panel.bx-detail',
        h('div.bx-title', s.crypto ? h('i.bx-coin.big', { style: { background: s.color } }, s.icon) : h('i.bx-dot', { style: { background: s.color } }), h('div', h('h1', s.name), h('p', `${tk} · ${s.what}`)), h('div.bx-price', h('b', px(p)), arrow(dayChange(tk)))),
        h('div.bx-ranges', Object.keys(RANGES).map((r) => h('button' + (r === range ? '.on' : ''), { onclick: () => { range = r; api.rerender(); } }, r))),
        cv,
        h('div.bx-trade',
          h('div.bx-pos', h('small', 'Your position'), h('b', n ? `${n.toLocaleString('en-US')} ${s.crypto ? tk : 'shares'} · ${money(p * n)}` : 'None'), hold ? h('span.bx-ch' + (p * n >= hold.c ? '.up' : '.dn'), `${p * n >= hold.c ? '+' : ''}${money(p * n - hold.c)} (paid ${money(hold.c)})`) : null),
          h('div.bx-order', h('label', s.crypto ? 'Coins ' : 'Shares ', qty), h('button.bx-mini', { onclick: maxBuy }, 'Max'), n ? h('button.bx-mini', { onclick: () => { qty.value = String(n); upd(); } }, 'All mine') : null, cost),
          h('div.bx-btns', h('button.bx-buy', { onclick: buy }, 'Buy'), h('button.bx-sell', { disabled: !n, onclick: sell }, 'Sell'), h('button.bx-sell.bx-short', { onclick: short }, 'Short'))),
        sh ? h('div.bx-pos.bx-shortpos', h('small', 'Your short'), h('b', `${sh.n.toLocaleString('en-US')} at ${px(sh.p)} · closing pays ${money(M.shortPayout(tk))}`),
          h('span.bx-ch' + (M.shortPayout(tk) >= sh.c ? '.up' : '.dn'), `${M.shortPayout(tk) >= sh.c ? '+' : ''}${money(M.shortPayout(tk) - sh.c)} (put up ${money(sh.c)}, borrow fees so far ${money(M.shortFee(tk))})`), h('button.bx-close', { onclick: cover }, 'Close short')) : null,
        h('p.bx-fine', s.crypto ? 'Crypto trades around the clock and can swing 10-30% in a day. Bank first, then cash; sales go into your bank. Big orders move the price for everyone; 0.25% commission.' : 'Buying uses your bank balance first, then cash. Sales are paid into your bank. Big orders move the price for everyone; 0.25% commission.'))));
  requestAnimationFrame(draw);
  addEventListener('resize', draw);
  return { dispose: () => removeEventListener('resize', draw) };
}
registerSite({
  id: 'stocks', adult: 'open a trading account', name: 'BargeX Stock Exchange', url: 'www.bargex.com', color: '#0f2a4a', icon: '📈', group: 'Money and Services',
  side(api) {
    const top = [...M.STOCKS].map((s) => [s, dayChange(s.tk)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    return h('div', h('h3', 'BargeX movers'), h('ul.bx-sidelist', top.map(([s, f]) => h('li', { onclick: () => api.go('stocks', s.tk) }, h('b', s.tk), h('span', px(M.price(s.tk))), arrow(f)))));
  },
  render(el, api) {
    el.classList.add('bx');
    const tk = typeof api.arg === 'string' && M.byTk[api.arg] ? api.arg : null;
    const v = tk ? stock(el, api, tk) : (market(el, api), null);
    // a new minute, new prices: redraw (unless you're typing an amount)
    let m = Math.floor(M.now() / 60000);
    const iv = setInterval(() => { const m2 = Math.floor(M.now() / 60000); if (m2 !== m && !/INPUT/.test(document.activeElement?.tagName)) { m = m2; api.rerender(); } }, 3000);
    return { dispose: () => { clearInterval(iv); v?.dispose(); } };
  },
});
