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
  const list = M.movers().filter((m) => SAY[m.tk]).slice(0, 6);
  if (!list.length) return null;
  const ago = (t) => { const m = Math.max(0, Math.round((M.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  return h('section.bx-news', h('h2', M.isShared() ? 'Market news · moved by players' : 'Market news'), h('ul', list.map((m) => h('li', { onclick: () => api.go('stocks', m.tk) }, h('b', m.tk), ' ' + SAY[m.tk][m.d < 0 ? 0 : 1] + ' ', arrow(m.d),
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
function market(el, api) {
  const owned = M.STOCKS.filter((s) => M.held(s.tk));
  el.append(...header(api),
    h('div.bx-body',
      owned.length ? h('section.bx-panel', h('h2', 'Your portfolio'), h('table.bx-table', h('thead', h('tr', h('th', 'Stock'), h('th', 'Shares'), h('th', 'Value'), h('th', 'Gain / loss'))),
        h('tbody', owned.map((s) => { const n = M.held(s.tk), v = M.price(s.tk) * n, c = M.inv.h[s.tk].c; return h('tr', { onclick: () => api.go('stocks', s.tk) }, h('td', h('b', s.tk), h('small', s.name)), h('td', String(n)), h('td', money(v)), h('td', h('span.bx-ch' + (v >= c ? '.up' : '.dn'), (v >= c ? '+' : '') + money(v - c) + ` (${pct(c ? v / c - 1 : 0)})`))); })))) : null,
      movers(api),
      h('section.bx-panel', h('h2', 'All stocks'), h('table.bx-table.all', h('thead', h('tr', h('th', 'Stock'), h('th', 'Price'), h('th', 'Today'), h('th.bx-hide', '24 hours'), h('th', 'Owned'))),
        h('tbody', M.STOCKS.map((s) => h('tr', { onclick: () => api.go('stocks', s.tk) },
          h('td', h('i.bx-dot', { style: { background: s.color } }), h('b', s.tk), h('small', s.name)), h('td', money(M.price(s.tk), true)), h('td', arrow(dayChange(s.tk))), h('td.bx-hide', spark(s.tk)), h('td', M.held(s.tk) ? String(M.held(s.tk)) : '—')))))),
      h('p.bx-fine', M.isShared() ? 'Prices update every minute. Every player\'s crimes move the market for everyone.' : 'Prices update every minute.')));
}
function stock(el, api, tk) {
  const s = M.byTk[tk], p = M.price(tk), n = M.held(tk), hold = M.inv.h[tk];
  const cv = h('canvas.bx-chart', { 'aria-label': `${tk} price chart` });
  const draw = () => { const [pts, span, lab] = RANGES[range]; const d = M.history(tk, pts, span); lineChart(cv, d, { grid: 'rgba(120,140,170,.18)', text: '#8a96a8', labels: [0, 1, 2, 3, 4].map((k) => lab(((pts - 1) * k) / 4)).map((t, k) => (k === 4 ? 'now' : t)) }); };
  const qty = h('input.bx-qty', { type: 'number', min: '1', step: '1', value: '1', inputmode: 'numeric', 'aria-label': 'Number of shares' });
  const cost = h('span.bx-cost');
  const upd = () => { const q = Math.max(0, Math.floor(+qty.value || 0)); cost.textContent = `${q} × ${money(p, true)} = ${money(Math.ceil(q * p))}`; };
  qty.addEventListener('input', upd); upd();
  const buy = () => { const q = Math.floor(+qty.value || 0); if (q < 1) return api.note('Enter a number of shares', true); const c = M.buy(tk, q, (amt, why) => api.spend(amt, why)); if (!c) return api.note('Not enough money', true); api.note(`Bought ${q} ${tk} for ${money(c)}`); api.rerender(); };
  const sell = () => { const q = Math.floor(+qty.value || 0); if (q < 1 || q > n) return api.note(n ? `You own ${n} shares` : 'You don\'t own any', true); const got = M.sell(tk, q); api.addBank(got, `Sold ${q} ${tk}`); api.note(`Sold ${q} ${tk} for ${money(got)} (paid into your bank)`); api.rerender(); };
  const maxBuy = () => { qty.value = String(Math.max(0, Math.floor((api.bank() + api.cash()) / p))); upd(); };
  el.append(...header(api),
    h('div.bx-body',
      h('a.bx-backlink', { href: '#', onclick: (e) => { e.preventDefault(); api.back(); } }, '‹ All stocks'),
      h('section.bx-panel.bx-detail',
        h('div.bx-title', h('i.bx-dot', { style: { background: s.color } }), h('div', h('h1', s.name), h('p', `${tk} · ${s.what}`)), h('div.bx-price', h('b', money(p, true)), arrow(dayChange(tk)))),
        h('div.bx-ranges', Object.keys(RANGES).map((r) => h('button' + (r === range ? '.on' : ''), { onclick: () => { range = r; api.rerender(); } }, r))),
        cv,
        h('div.bx-trade',
          h('div.bx-pos', h('small', 'Your position'), h('b', n ? `${n} shares · ${money(p * n)}` : 'None'), hold ? h('span.bx-ch' + (p * n >= hold.c ? '.up' : '.dn'), `${p * n >= hold.c ? '+' : ''}${money(p * n - hold.c)} (paid ${money(hold.c)})`) : null),
          h('div.bx-order', h('label', 'Shares ', qty), h('button.bx-mini', { onclick: maxBuy }, 'Max'), n ? h('button.bx-mini', { onclick: () => { qty.value = String(n); upd(); } }, 'All mine') : null, cost),
          h('div.bx-btns', h('button.bx-buy', { onclick: buy }, 'Buy'), h('button.bx-sell', { disabled: !n, onclick: sell }, 'Sell'))),
        h('p.bx-fine', 'Buying uses your bank balance first, then cash. Sales are paid into your bank.'))));
  requestAnimationFrame(draw);
  addEventListener('resize', draw);
  return { dispose: () => removeEventListener('resize', draw) };
}
registerSite({
  id: 'stocks', adult: 'open a trading account', name: 'BargeX Stock Exchange', url: 'www.bargex.com', color: '#0f2a4a', icon: '📈', group: 'Money and Services',
  side(api) {
    const top = [...M.STOCKS].map((s) => [s, dayChange(s.tk)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    return h('div', h('h3', 'BargeX movers'), h('ul.bx-sidelist', top.map(([s, f]) => h('li', { onclick: () => api.go('stocks', s.tk) }, h('b', s.tk), h('span', money(M.price(s.tk), true)), arrow(f)))));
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
