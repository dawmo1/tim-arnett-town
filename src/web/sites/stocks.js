// BargeX, the Barge Exchange: the Quad Cities stock market (prices, events, positions: src/market.js). Four pages:
// Markets (indexes, movers, sectors, news, every listing), a stock's own page (line or candle chart over 1H-3M, stats,
// company news, an order panel for shares, shorts and leverage), Portfolio (value over time, every position) and Bonds.
// Buying uses the bank first, then cash; everything sold or paid out goes into the bank.
import { registerSite } from '../registry.js';
import { h, money, pct, lineChart } from '../dom.js';
import * as M from '../../market.js';
import * as AL from '../../stockalerts.js';
import { STORY } from '../../story/mode.js';
import { censor } from '../../chatfilter.js';

const MIN = 60000, HOUR = 3600000;
// range: [candles / points, minutes each, label of point i]
const RANGES = {
  '1H': [60, 1, (i, n) => `${Math.round(60 - i)}m`], '1D': [96, 15, (i) => `${Math.round(24 - i / 4)}h`], '1W': [84, 120, (i) => `${Math.round(7 - i / 12)}d`],
  '1M': [90, 480, (i) => `${Math.round(30 - i / 3)}d`], '3M': [90, 1440, (i) => `${Math.round(90 - i)}d`],
};
let range = '1D', kind = 'candles', side = 'buy', levX = 2;
const dayChange = (tk) => M.change(tk, 1440);
const px = (p) => (p < 1 ? '$' + p.toFixed(4) : money(p, true));
const arrow = (f) => h('span.bx-ch' + (f >= 0 ? '.up' : '.dn'), (f >= 0 ? '▲ ' : '▼ ') + pct(f));
const signed = (n) => (n >= 0 ? '+' : '') + money(n);
const num = (n) => Math.round(n).toLocaleString('en-US');
const ago = (t) => { const m = Math.max(0, Math.round((M.now() - t) / MIN)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const until = (t) => { const m = Math.max(0, Math.round((t - M.now()) / MIN)); return m < 1 ? 'any moment' : m < 60 ? `in ${m} min` : m < 2880 ? `in ${Math.floor(m / 60)} h ${m % 60} min` : `in ${Math.round(m / 1440)} days`; };
const heat = (f) => { const a = Math.min(1, Math.abs(f) / 0.04); return f >= 0 ? `rgba(57,217,138,${0.12 + a * 0.55})` : `rgba(255,107,107,${0.12 + a * 0.55})`; };

function spark(data, w = 110, hh = 30) {
  const cv = h('canvas.bx-spark', { width: String(w), height: String(hh), 'aria-hidden': 'true' });
  requestAnimationFrame(() => lineChart(cv, typeof data === 'function' ? data() : data, { fill: false, width: 1.5 }));
  return cv;
}
const tkSpark = (tk) => spark(() => M.history(tk, 49, 30));
// a candle chart into a canvas: [{ o, h, l, c }], price labels on the right, time labels under it
function candleChart(cv, data, opts = {}) {
  const r = window.devicePixelRatio || 1, W = cv.clientWidth || 300, H = cv.clientHeight || 200;
  cv.width = Math.round(W * r); cv.height = Math.round(H * r);
  const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  if (!data.length) return;
  const pad = { l: 6, r: 62, t: 10, b: 18 };
  let lo = Math.min(...data.map((c) => c.l)), hi = Math.max(...data.map((c) => c.h)); if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const m = (hi - lo) * 0.08; lo -= m; hi += m;
  const cw = (W - pad.l - pad.r) / data.length, Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  g.strokeStyle = 'rgba(120,140,170,.16)'; g.fillStyle = '#8a96a8'; g.font = '11px Arial, sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4, y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke(); g.fillText(v.toFixed(opts.dp ?? 2), W - pad.r + 6, y); }
  data.forEach((c, i) => {
    const x = pad.l + i * cw + cw / 2, up = c.c >= c.o, col = up ? '#39d98a' : '#ff6b6b';
    g.strokeStyle = col; g.fillStyle = col; g.beginPath(); g.moveTo(Math.round(x) + 0.5, Y(c.h)); g.lineTo(Math.round(x) + 0.5, Y(c.l)); g.stroke();
    const y0 = Y(Math.max(c.o, c.c)), y1 = Y(Math.min(c.o, c.c)), bw = Math.max(1, cw * 0.7);
    g.fillRect(x - bw / 2, y0, bw, Math.max(1, y1 - y0));
  });
  // the last price: a dashed line and a tag
  const last = data[data.length - 1].c, y = Y(last);
  g.setLineDash([3, 3]); g.strokeStyle = 'rgba(220,230,245,.5)'; g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke(); g.setLineDash([]);
  g.fillStyle = last >= data[0].o ? '#1f8f5c' : '#b84040'; g.fillRect(W - pad.r + 2, y - 9, pad.r - 4, 18); g.fillStyle = '#fff'; g.fillText(last.toFixed(opts.dp ?? 2), W - pad.r + 6, y);
  if (opts.labels) { g.fillStyle = '#8a96a8'; g.textBaseline = 'alphabetic'; opts.labels.forEach((t, k, a) => { const x = pad.l + (k / (a.length - 1)) * (W - pad.l - pad.r); g.textAlign = k === 0 ? 'left' : k === a.length - 1 ? 'right' : 'center'; g.fillText(t, x, H - 4); }); g.textAlign = 'left'; }
}

// ---------- shared pieces ----------
function tape() {
  const items = [...M.STOCKS, ...M.PENNY].map((s) => { const f = dayChange(s.tk), p = M.price(s.tk); return h('span', h('b', s.tk), ' ' + p.toFixed(M.decimals(p)) + ' ', h('em' + (f >= 0 ? '.up' : '.dn'), (f >= 0 ? '▲' : '▼') + Math.abs(f * 100).toFixed(2) + '%')); });
  return h('div.bx-tape', h('div', items, items.map((n) => n.cloneNode(true))));
}
const TABS = [['', 'Markets'], ['portfolio', 'Portfolio'], ['bonds', 'Bonds'], ['news', 'News'], ...(STORY ? [] : [['alerts', 'Alerts']])];
function header(api, tab) {
  const pf = M.portfolio();
  return [
    tape(),
    h('header.bx-head', h('div.bx-logo', { onclick: () => api.go('stocks') }, h('span', h('b', 'Barge'), h('em', 'X')), h('small', 'The Barge Exchange · Est. Davenport')),
      h('div.bx-stats', h('div', h('small', 'Portfolio'), h('b', money(pf.value))), h('div', h('small', 'Gain / loss'), h('b' + (pf.value >= pf.cost ? '.up' : '.dn'), signed(pf.value - pf.cost))), h('div', h('small', 'Buying power'), h('b', money(api.bank() + api.cash()))))),
    h('nav.bx-nav', TABS.map(([id, name]) => h('button' + (tab === id ? '.on' : ''), { onclick: () => api.go('stocks', id || undefined) }, name))),
  ];
}
// players' doings, as news (shared online)
const SAY = { TMRT: ['Tim-Mart slides after a string of hold-ups', 'Tim-Mart rebounds'], BELL: ['Arnett Belle sinks after a casino heist', 'Arnett Belle recovers'], BLUE: ['Bluelight Fleet slips', 'Bluelight Fleet climbs on police cruiser orders'], MOLI: ['Mutual of Moline falls on a wave of car claims', 'Mutual of Moline steadies'], GNSK: ['Genesick Health eases', 'Genesick Health up on hospital admissions'], ARMS: ['Arnett Arms dips', 'Arnett Arms up on ammunition sales'], ARSD: ['Arsenal Island Dynamics drops after its hardware goes missing', 'Arsenal Island Dynamics up'], QJET: ['QuadJet tumbles after a plane goes down', 'QuadJet recovers'], KATS: ['Channel Kat falls after a boat sinks', 'Channel Kat steadies'], QCBR: ['Bank & Rust dips on casino losses', 'Bank & Rust up'] };
const TRADE = { buy: 'bought big into', sell: 'dumped a pile of', short: 'opened a big short on', cover: 'covered a big short on' };
function playerNews() {
  return M.movers().filter((m) => SAY[m.tk] || TRADE[m.w]).map((m) => ({
    tk: m.tk, t: m.t, move: m.d, player: true,
    text: TRADE[m.w] ? `${m.n ? censor(m.n) : 'A trader'} ${TRADE[m.w]} ${M.byTk[m.tk].short}` : SAY[m.tk][m.d < 0 ? 0 : 1] + (m.n ? ` (after ${censor(m.n)})` : ''),
  }));
}
const TAG = { beat: 'EARNINGS', miss: 'EARNINGS', inline: 'EARNINGS', jump: 'BREAKING', crash: 'BREAKING', flat: 'QUIET' };
function newsList(api, items, opts = {}) {
  if (!items.length) return h('p.bx-fine', 'No news yet.');
  return h('ul.bx-feed', items.map((n) => h('li' + (n.k === 'jump' || n.k === 'crash' ? '.big' : ''), { onclick: () => (n.tk ? api.go('stocks', n.tk) : api.go('stocks')) },
    h('div', TAG[n.k] ? h('i.bx-tag.' + n.k, TAG[n.k]) : n.player ? h('i.bx-tag.pl', 'PLAYERS') : null, h('b', n.tk || 'MARKET'), ' ', n.text),
    h('div.bx-meta', n.k === 'flat' ? h('span.bx-ch', '—') : arrow(n.move), h('small', ' · ' + ago(n.t))))));
}
function allNews(hours, tk) { return [...M.newsFeed(hours, tk), ...playerNews().filter((n) => !tk || n.tk === tk)].sort((a, b) => b.t - a.t); }
function table(api, list, cols) {
  return h('table.bx-table.all', h('thead', h('tr', cols.map((c) => h('th' + (c.hide ? '.bx-hide' : ''), c.th)))),
    h('tbody', list.map((s) => h('tr', { onclick: () => api.go('stocks', s.tk) }, cols.map((c) => h('td' + (c.hide ? '.bx-hide' : ''), c.td(s)))))));
}
const nameCell = (s) => [s.crypto ? h('i.bx-coin', { style: { background: s.color } }, s.icon) : h('i.bx-dot', { style: { background: s.color } }), h('b', s.tk), h('small', s.name)];
const COLS = {
  name: { th: 'Name', td: nameCell }, price: { th: 'Price', td: (s) => px(M.price(s.tk)) }, day: { th: 'Today', td: (s) => arrow(dayChange(s.tk)) },
  spark: { th: '24 hours', hide: true, td: (s) => tkSpark(s.tk) }, sec: { th: 'Sector', hide: true, td: (s) => h('small', s.sec) },
  div: { th: 'Dividend / day', hide: true, td: (s) => (s.div ? h('small', `${(s.div * 100).toFixed(1)}%`) : h('small', '—')) },
  own: { th: 'Owned', td: (s) => (M.held(s.tk) ? num(M.held(s.tk)) : '—') },
  holds: { th: 'Holds', hide: true, td: (s) => h('small', s.of === 'All' ? `All ${s.hold.length} big companies` : s.hold.join(' · ')) },
};

// ---------- Markets ----------
function indexCard(api, name, list, sub, fund) {
  const v = M.indexOf(list), d = v / M.indexOf(list, M.now() - 1440 * MIN) - 1;
  return h('div.bx-index', fund ? { style: { cursor: 'pointer' }, title: `Invest in it: ${fund}`, onclick: () => api.go('stocks', fund) } : {}, h('small', name), h('b', v.toFixed(2)), arrow(d), spark(() => M.indexHistory(list, 49, 30), 150, 34), h('small.bx-sub', sub));
}
function moversPanel(api) {
  const all = [...M.STOCKS, ...M.PENNY].map((s) => [s, dayChange(s.tk)]).sort((a, b) => b[1] - a[1]);
  const tile = ([s, f]) => h('button.bx-mover', { style: { background: heat(f) }, onclick: () => api.go('stocks', s.tk) }, h('b', s.tk), h('span', px(M.price(s.tk))), h('em', pct(f)));
  return h('section.bx-panel', h('h2', 'Today\'s movers'), h('div.bx-movers', h('div', h('small', 'Top gainers'), all.slice(0, 4).map(tile)), h('div', h('small', 'Top losers'), all.slice(-4).reverse().map(tile))));
}
function sectorsPanel(api) {
  return h('section.bx-panel', h('h2', 'Sectors today'), h('div.bx-sectors', M.SECTORS.map((sec) => {
    const list = M.STOCKS.filter((s) => s.sec === sec), f = list.reduce((a, s) => a + dayChange(s.tk), 0) / list.length, fund = M.ETFS.find((e) => e.of === sec);
    return h('div.bx-sector', { style: { background: heat(f), cursor: fund ? 'pointer' : '' }, onclick: fund ? () => api.go('stocks', fund.tk) : null }, h('b', sec), h('em', pct(f)), h('small', list.map((s) => s.tk).join(' · ')));
  })));
}
function market(el, api) {
  const owned = M.ALL.filter((s) => M.held(s.tk));
  el.append(...header(api, ''),
    h('div.bx-body',
      h('div.bx-indexes', indexCard(api, `QC ${M.STOCKS.length} Index`, M.STOCKS, `All ${M.STOCKS.length} big Quad Cities companies · tap to invest (QCIX)`, 'QCIX'), indexCard(api, 'Penny Board', M.PENNY, 'Tiny companies, huge swings'), indexCard(api, 'Crypto 5', M.CRYPTO, 'Trades around the clock')),
      h('div.bx-two', moversPanel(api), h('section.bx-panel.bx-news', h('h2', 'Latest news ', h('a.bx-more', { href: '#', onclick: (e) => { e.preventDefault(); api.go('stocks', 'news'); } }, 'All news ›')), newsList(api, allNews(24).slice(0, 6)))),
      sectorsPanel(api),
      owned.length ? h('section.bx-panel', h('h2', 'You own'), table(api, owned, [COLS.name, COLS.price, COLS.day, { th: 'Value', td: (s) => money(M.price(s.tk) * M.held(s.tk)) }, { th: 'Gain / loss', td: (s) => { const v = M.price(s.tk) * M.held(s.tk), c = M.inv.h[s.tk].c; return h('span.bx-ch' + (v >= c ? '.up' : '.dn'), signed(v - c)); } }])) : null,
      h('section.bx-panel', h('h2', 'Stocks'), table(api, M.STOCKS, [COLS.name, COLS.price, COLS.day, COLS.spark, COLS.sec, COLS.div, COLS.own])),
      h('section.bx-panel.bx-funds', h('h2', 'Index and sector funds ', h('small', '· one ticket buys the whole market or a whole sector: steadier than any one company')), table(api, M.ETFS, [COLS.name, COLS.price, COLS.day, COLS.spark, COLS.holds, COLS.div, COLS.own])),
      h('section.bx-panel.bx-penny', h('h2', 'Penny stocks ', h('small', '· cheap, wild, and they can go to almost nothing')), table(api, M.PENNY, [COLS.name, COLS.price, COLS.day, COLS.spark, COLS.own])),
      h('section.bx-panel.bx-crypto', h('h2', 'Crypto ', h('small', '· trades 24/7 · hold on tight')), table(api, M.CRYPTO, [COLS.name, COLS.price, COLS.day, COLS.spark, COLS.own]),
        h('button.bx-moon', { onclick: () => api.go('moonbarge') }, h('b', '🚀 Make your own meme coin'), h('span', 'Launch a coin on Moonbarge and watch other players pump it'))),
      h('p.bx-fine', `Prices move every few seconds, the same for everyone. Companies pay dividends every 4 game days (1-2% a real day) and report earnings about every 3 real days. ${M.isShared() ? 'Every player\'s crimes and big trades move the market for everyone.' : ''}`)));
}

// ---------- a stock ----------
function statGrid(s) {
  const st = M.stats(s.tk), ne = M.nextEarnings(s.tk), p = M.price(s.tk);
  const cell = (k, v) => h('div', h('small', k), h('b', v));
  return h('div.bx-statgrid',
    cell('Open (24 h ago)', px(st.open)), cell('24 h high', px(st.high)), cell('24 h low', px(st.low)), cell('30 day range', `${px(st.lo30)} - ${px(st.hi30)}`),
    s.etf ? cell('Tracks', s.of === 'All' ? `The QC ${s.hold.length} Index (every big company)` : `${s.of === 'Penny' ? 'Every penny stock' : 'The ' + s.of + ' sector'}: ${s.hold.join(' · ')}`) : cell('Sector', s.sec), cell('Risk', M.riskOf(s)),
    s.crypto ? cell('Earnings', 'None (a coin)') : s.etf ? cell('Earnings', 'None (a fund: its companies report their own)') : cell('Next earnings', until(ne)),
    cell('Dividend', s.div ? `${(s.div * 100).toFixed(1)}% a real day (${px(p * M.divPer(s.tk))} a share every 4 game days) · next ${until(M.nextDividend())}` : 'None'),
    cell('Leverage', `Up to ${M.levMax(s.tk)}x`));
}
function orderPanel(el, api, s) {
  const tk = s.tk, p = M.price(tk), n = M.held(tk), unit = s.crypto ? 'coins' : 'shares';
  const qty = h('input.bx-qty', { type: 'number', min: '1', step: '1', value: '10', inputmode: 'numeric', 'aria-label': `Number of ${unit}` });
  const info = h('div.bx-cost');
  const q = () => Math.max(0, Math.floor(+qty.value || 0));
  const lx = Math.min(levX, M.levMax(tk));
  const upd = () => {
    const k = q(), b = M.quote(tk, k, 1), sl = M.quote(tk, k, -1);
    if (!b) { info.textContent = ''; return; }
    const mv = b.move > 0.004 ? ` · your order moves the price about ${(b.move * 100).toFixed(1)}%` : '';
    if (side === 'buy') info.textContent = `Buy ${num(k)} ≈ ${money(b.total)} · sell ${num(Math.min(k, n) || k)} ≈ ${money(M.quote(tk, Math.min(k, n) || k, -1).total)}${mv}`;
    else if (side === 'short') info.textContent = `Collateral ≈ ${money(Math.ceil(sl.p * (1 - M.COMM) * k * M.SHORT.margin))} (${M.SHORT.margin * 100}%) · borrow fee ${(M.shortRate(tk) * 100).toFixed(1)}% a day${mv}`;
    else { const cost = b.p * k * (1 + M.COMM), margin = Math.ceil(cost / lx), liq = (cost - margin) / (k * (1 - M.LEV.liq / lx)); info.textContent = `Position ${money(cost)} · you put up ${money(margin)} · borrowed ${money(cost - margin)} · liquidated near ${px(liq)}${mv}`; }
  };
  qty.addEventListener('input', upd);
  const need = () => { const k = q(); if (k < 1) { api.note(`Enter a number of ${unit}`, true); return 0; } return k; };
  const doBuy = () => { const k = need(); if (!k) return; const c = M.buy(tk, k, (a, w) => api.spend(a, w)); if (!c) return api.note('Not enough money', true); api.note(`Bought ${num(k)} ${tk} for ${money(c)}`); api.rerender(); };
  const doSell = () => { const k = q(); if (k < 1 || k > n) return api.note(n ? `You own ${num(n)}` : 'You don\'t own any', true); const got = M.sell(tk, k); api.addBank(got, `Sold ${k} ${tk}`); api.note(`Sold ${num(k)} ${tk} for ${money(got)} (paid into your bank)`); api.rerender(); };
  const doShort = () => { const k = need(); if (!k) return; const c = M.openShort(tk, k, (a, w) => api.spend(a, w)); if (!c) return api.note('Not enough money for the collateral', true); api.note(`Shorted ${num(k)} ${tk}: ${money(c)} put up as collateral`); api.rerender(); };
  const doLev = () => {
    const k = need(); if (!k) return;
    const cur = M.levOf(tk); if (cur && cur.x !== lx) return api.note(`You already have a ${cur.x}x position here: close it or pick ${cur.x}x`, true);
    const c = M.openLev(tk, k, lx, (a, w) => api.spend(a, w)); if (!c) return api.note('Not enough money for the margin', true);
    api.note(`${lx}x position: ${num(k)} ${tk}, ${money(c)} of your own money in`); api.rerender();
  };
  const maxIt = () => { const cash = api.bank() + api.cash(); qty.value = String(Math.max(0, Math.floor(side === 'short' ? cash / (p * M.SHORT.margin) : side === 'lev' ? cash * lx / (p * 1.01) : cash / (p * 1.01)))); upd(); };
  const tabs = h('div.bx-sides', [['buy', 'Buy / Sell'], ['short', 'Short'], ['lev', 'Leverage']].map(([id, label]) => h('button' + (side === id ? '.on' : ''), { onclick: () => { side = id; api.rerender(); } }, label)));
  const btns = side === 'buy' ? [h('button.bx-buy', { onclick: doBuy }, 'Buy'), h('button.bx-sell', { disabled: !n, onclick: doSell }, 'Sell')]
    : side === 'short' ? [h('button.bx-sell.bx-short', { onclick: doShort }, 'Open short')]
      : [h('div.bx-levpick', Array.from({ length: M.levMax(tk) - 1 }, (_, i) => i + 2).map((x) => h('button' + (x === lx ? '.on' : ''), { onclick: () => { levX = x; api.rerender(); } }, x + 'x'))), h('button.bx-buy.bx-lev', { onclick: doLev }, `Buy at ${lx}x`)];
  const help = side === 'buy' ? 'Buying uses your bank first, then cash. Sales go into your bank. 0.25% commission; big orders move the price for everyone.'
    : side === 'short' ? `A short pays you when the price falls. You put up ${M.SHORT.margin * 100}% as collateral; if losses eat it down to ${M.SHORT.keep * 100}% of the position it's closed for you (a margin call).`
      : `Leverage multiplies gains and losses: at ${lx}x a 10% rise makes you ${lx * 10}% and a 10% fall loses ${lx * 10}%. Interest on the borrowed part is ${(M.LEV.rate * 100).toFixed(1)}% a day. If your money in the trade falls to ${Math.round(100 * M.LEV.liq / lx)}% of the position, it is sold for you.`;
  requestAnimationFrame(upd);
  return h('div.bx-orderbox', tabs, h('div.bx-order', h('label', (s.crypto ? 'Coins ' : 'Shares '), qty), h('button.bx-mini', { onclick: maxIt }, 'Max'), n && side === 'buy' ? h('button.bx-mini', { onclick: () => { qty.value = String(n); upd(); } }, 'All mine') : null), info, h('div.bx-btns', btns), h('p.bx-fine', help));
}
function positions(api, s) {
  const tk = s.tk, p = M.price(tk), n = M.held(tk), hold = M.inv.h[tk], sh = M.shortOf(tk), lv = M.levOf(tk), out = [];
  if (n) out.push(h('div.bx-pos', h('small', 'Shares'), h('b', `${num(n)} · ${money(p * n)}`), h('span.bx-ch' + (p * n >= hold.c ? '.up' : '.dn'), `${signed(p * n - hold.c)} (paid ${money(hold.c)})`)));
  if (sh) {
    const pay = M.shortPayout(tk);
    out.push(h('div.bx-pos.bx-shortpos', h('small', 'Short'), h('b', `${num(sh.n)} at ${px(sh.p)} · closing pays ${money(pay)}`), h('span.bx-ch' + (pay >= sh.c ? '.up' : '.dn'), `${signed(pay - sh.c)} (put up ${money(sh.c)}, fees so far ${money(M.shortFee(tk))})`),
      h('button.bx-close', { onclick: () => { const pl = M.shortPayout(tk) - sh.c, got = M.closeShort(tk); if (got) api.addBank(got, `Covered ${tk}`); api.note(`Short closed: ${money(got)} back (${pl >= 0 ? 'made' : 'lost'} about ${money(Math.abs(pl))})`); api.rerender(); } }, 'Close short')));
  }
  if (lv) {
    const pay = M.levPayout(tk), eq = M.levEquity(tk), line = M.levLine(tk), danger = eq - line < lv.m * 0.3;
    out.push(h('div.bx-pos.bx-levpos', h('small', `${lv.x}x leveraged`), h('b', `${num(lv.n)} at ${px(lv.p)} · closing pays ${money(pay)}`),
      h('span.bx-ch' + (pay >= lv.m ? '.up' : '.dn'), `${signed(pay - lv.m)} (put up ${money(lv.m)}, borrowed ${money(lv.d)}, interest ${money(M.levInterest(tk))})`),
      h('small.bx-margin' + (danger ? '.bad' : ''), `${danger ? 'Close to liquidation! ' : ''}Liquidated if it falls to about ${px(M.levLiqPrice(tk))}`),
      h('button.bx-close', { onclick: () => { const pl = M.levPayout(tk) - lv.m, got = M.closeLev(tk); if (got) api.addBank(got, `Closed ${lv.x}x ${tk}`); api.note(`Position closed: ${money(got)} back (${pl >= 0 ? 'made' : 'lost'} about ${money(Math.abs(pl))})`); api.rerender(); } }, 'Close position')));
  }
  return out.length ? h('div.bx-positions', out) : null;
}
function stock(el, api, tk) {
  const s = M.byTk[tk], p = M.price(tk), dp = M.decimals(p);
  const cv = h('canvas.bx-chart', { 'aria-label': `${tk} price chart` });
  const draw = () => {
    const [pts, span, lab] = RANGES[range], labels = [0, 1, 2, 3, 4].map((k) => (k === 4 ? 'now' : lab(((pts - 1) * k) / 4, pts)));
    if (kind === 'candles') { const n = range === '1H' ? 30 : Math.min(60, pts); candleChart(cv, M.candles(tk, n, (pts * span) / n), { dp, labels }); }
    else lineChart(cv, M.history(tk, pts + 1, span), { dp, grid: 'rgba(120,140,170,.18)', text: '#8a96a8', labels });
  };
  const rng = RANGES[range], first = M.price(tk, M.now() - rng[0] * rng[1] * MIN), rf = p / first - 1;
  el.append(...header(api, null),
    h('div.bx-body',
      h('a.bx-backlink', { href: '#', onclick: (e) => { e.preventDefault(); api.back(); } }, '‹ Back'),
      h('section.bx-panel.bx-detail',
        h('div.bx-title', s.crypto ? h('i.bx-coin.big', { style: { background: s.color } }, s.icon) : h('i.bx-dot', { style: { background: s.color } }), h('div', h('h1', s.name, s.penny ? h('i.bx-tag.crash', 'PENNY') : null), h('p', `${tk} · ${s.what}`)), h('div.bx-price', h('b', px(p)), arrow(dayChange(tk)), h('small', ` ${range}: ${pct(rf)}`))),
        h('div.bx-charthead', h('div.bx-ranges', Object.keys(RANGES).map((r) => h('button' + (r === range ? '.on' : ''), { onclick: () => { range = r; api.rerender(); } }, r))),
          h('div.bx-ranges', [['candles', 'Candles'], ['line', 'Line']].map(([k, l]) => h('button' + (k === kind ? '.on' : ''), { onclick: () => { kind = k; api.rerender(); } }, l)))),
        cv,
        statGrid(s),
        positions(api, s),
        orderPanel(el, api, s)),
      STORY ? null : alertPanel(api, s),
      h('section.bx-panel.bx-news', h('h2', `${s.short} news`), newsList(api, allNews(72, tk).slice(0, 8)))));
  requestAnimationFrame(draw);
  addEventListener('resize', draw);
  return { dispose: () => removeEventListener('resize', draw) };
}

// ---------- Portfolio ----------
function portfolioPage(el, api) {
  const pf = M.portfolio(), pv = M.pvHistory().filter((x) => x[0] > M.now() - 2 * 86400000).map((x) => x[1]); pv.push(pf.value);
  const cv = h('canvas.bx-chart.small', { 'aria-label': 'Portfolio value' });
  const parts = [['Shares', pf.stocks, '#39d98a'], ['Shorts', pf.shorts, '#ffb020'], ['Leverage', pf.lev, '#8fc2ff'], ['Bonds', pf.bonds, '#c08bff']].filter((x) => x[1] > 0);
  const tot = parts.reduce((a, x) => a + x[1], 0) || 1;
  const held = M.ALL.filter((s) => M.held(s.tk)), shorts = Object.keys(M.inv.s), levs = Object.keys(M.inv.l), bonds = Object.keys(M.inv.b);
  const due = M.ALL.reduce((a, s) => a + (s.div ? M.held(s.tk) * M.price(s.tk) * M.divPer(s.tk) : 0), 0);
  el.append(...header(api, 'portfolio'),
    h('div.bx-body',
      h('section.bx-panel', h('h2', 'Your money in the market'),
        h('div.bx-pfhead', h('div', h('small', 'Worth now'), h('b', money(pf.value))), h('div', h('small', 'Put in'), h('b', money(pf.cost))), h('div', h('small', 'Gain / loss'), h('b' + (pf.value >= pf.cost ? '.up' : '.dn'), `${signed(pf.value - pf.cost)} (${pct(pf.cost ? pf.value / pf.cost - 1 : 0)})`)),
          h('div', h('small', 'Next dividends'), h('b', due >= 1 ? `≈ ${money(due)} ${until(M.nextDividend())}` : 'None'))),
        parts.length ? h('div.bx-split', parts.map(([k, v, c]) => h('i', { style: { width: (100 * v / tot).toFixed(1) + '%', background: c }, title: `${k} ${money(v)}` }))) : null,
        parts.length ? h('div.bx-legend', parts.map(([k, v, c]) => h('span', h('i', { style: { background: c } }), `${k} ${money(v)}`))) : null,
        pv.length > 2 ? cv : h('p.bx-fine', 'Your portfolio\'s value over time shows here once you\'ve held something for a while.')),
      held.length ? h('section.bx-panel', h('h2', 'Shares and coins'), table(api, held, [COLS.name, { th: 'Owned', td: (s) => num(M.held(s.tk)) }, COLS.price, { th: 'Value', td: (s) => money(M.price(s.tk) * M.held(s.tk)) }, { th: 'Gain / loss', td: (s) => { const v = M.price(s.tk) * M.held(s.tk), c = M.inv.h[s.tk].c; return h('span.bx-ch' + (v >= c ? '.up' : '.dn'), `${signed(v - c)} (${pct(c ? v / c - 1 : 0)})`); } }])) : null,
      shorts.length ? h('section.bx-panel.bx-shorts', h('h2', 'Shorts'), table(api, shorts.map((tk) => M.byTk[tk]), [COLS.name, { th: 'Entry → now', td: (s) => `${px(M.inv.s[s.tk].p)} → ${px(M.price(s.tk))}` }, { th: 'P / L', td: (s) => { const x = M.inv.s[s.tk], pl = M.shortPayout(s.tk) - x.c; return h('span.bx-ch' + (pl >= 0 ? '.up' : '.dn'), signed(pl)); } }])) : null,
      levs.length ? h('section.bx-panel', h('h2', 'Leveraged positions'), table(api, levs.map((tk) => M.byTk[tk]), [COLS.name, { th: 'Size', td: (s) => `${M.inv.l[s.tk].x}x · ${num(M.inv.l[s.tk].n)}` }, { th: 'Liquidation', td: (s) => px(M.levLiqPrice(s.tk)) }, { th: 'P / L', td: (s) => { const x = M.inv.l[s.tk], pl = M.levPayout(s.tk) - x.m; return h('span.bx-ch' + (pl >= 0 ? '.up' : '.dn'), signed(pl)); } }])) : null,
      bonds.length ? h('section.bx-panel', h('h2', 'Bonds'), myBonds(api, bonds)) : null,
      !held.length && !shorts.length && !levs.length && !bonds.length ? h('section.bx-panel', h('p', 'You don\'t own anything yet. Pick a stock on the Markets page, or buy a bond for steady interest.')) : null));
  if (pv.length > 2) requestAnimationFrame(() => lineChart(cv, pv, { dp: 0, grid: 'rgba(120,140,170,.18)', text: '#8a96a8', labels: ['earlier', 'now'] }));
}

// ---------- Bonds ----------
const pctDay = (r) => `${(r * 100).toFixed(1).replace(/\.0$/, '')}%`;
function myBonds(api, ids) {
  return h('table.bx-table', h('thead', h('tr', h('th', 'Bond'), h('th', 'Interest paid'), h('th', 'Pays back'), h('th', 'Worth now'), h('th', ''))),
    h('tbody', ids.map((id) => { const x = M.inv.b[id], b = M.bondKind[x.k];
      return h('tr', h('td', h('i.bx-dot', { style: { background: b.color } }), h('b', num(x.n) + ' ×'), h('small', b.name)), h('td', `${x.c} of ${b.term} game days`), h('td', `${money(x.n * M.FACE)} ${until(M.bondMature(x))}`), h('td', money(M.bondValue(id))),
        h('td', h('button.bx-close', { onclick: () => { const v = M.sellBond(id); api.addBank(v, `Sold bonds: ${x.k}`); api.note(`Sold ${num(x.n)} bonds for ${money(v)}`); api.rerender(); } }, 'Sell early')));
    })));
}
function bondsPage(el, api) {
  const lots = Object.keys(M.inv.b);
  el.append(...header(api, 'bonds'),
    h('div.bx-body',
      h('section.bx-panel', h('h2', 'Bonds'), h('p.bx-lead', `A bond is a loan you make for a set time. Each bond costs about ${money(M.FACE)} and pays ${pctDay(M.BONDS[0].cpd)} to ${pctDay(M.BONDS[M.BONDS.length - 1].cpd)} interest a real day, a small part every game day (about ${Math.round(M.GDAY / MIN)} minutes), and gives your ${money(M.FACE)} back when it matures. Riskier issuers pay more, but they can default: the interest stops and you only get part of your money back.`)),
      h('div.bx-bonds', M.BONDS.map((b) => {
        const p = M.bondPrice(b.k), d = M.lastDefault(b.k, 20), total = b.cp * b.term, hrs = Math.round(b.term * M.GDAY / 3600000);
        const qty = h('input.bx-qty', { type: 'number', min: '1', step: '1', value: '10', inputmode: 'numeric', 'aria-label': 'Number of bonds' });
        const cost = h('small.bx-cost');
        const upd = () => { const n = Math.max(0, Math.floor(+qty.value || 0)); cost.textContent = n ? `${num(n)} bonds ≈ ${money(Math.ceil(p * n))} · interest ${money(n * M.FACE * b.cpd)} a real day · back ${money(n * M.FACE)} at the end` : ''; };
        qty.addEventListener('input', upd); upd();
        const buy = () => {
          const n = Math.floor(+qty.value || 0); if (n < 1) return api.note('Enter a number of bonds', true);
          if (n > M.BOND_MAX) return api.note(`At most ${num(M.BOND_MAX)} bonds at once`, true);
          if (lots.length >= M.BOND_LOTS) return api.note(`You can hold ${M.BOND_LOTS} bond purchases at once`, true);
          const c = M.buyBond(b.k, n, (a, w) => api.spend(a, w)); if (!c) return api.note('Not enough money', true);
          api.note(`Bought ${num(n)} ${b.name}s for ${money(c)}`); api.rerender();
        };
        return h('section.bx-panel.bx-bond', { style: { '--bc': b.color } },
          h('div.bx-bondtop', h('b', b.name), h('i.bx-risk.r' + b.risk.toLowerCase(), b.risk === 'None' ? 'No risk' : `${b.risk} risk`)),
          h('p', b.what),
          h('div.bx-statgrid', h('div', h('small', 'Price'), h('b', money(p, true))), h('div', h('small', 'Interest'), h('b', `${pctDay(b.cpd)} a real day`)), h('div', h('small', 'Matures after'), h('b', `${hrs} real hours`)), h('div', h('small', 'If it all goes well'), h('b.up', `+${(total * 100).toFixed(1)}%`)), h('div', h('small', 'If it defaults'), h('b', b.pd ? `${Math.round(b.rec * 100)}% back` : 'It won\'t'))),
          d ? h('p.bx-warn', `Defaulted ${ago(d)}: its new bonds are cheap right now.`) : null,
          h('div.bx-order', h('label', 'Bonds ', qty), h('button.bx-buy', { onclick: buy }, 'Buy')), cost);
      })),
      lots.length ? h('section.bx-panel', h('h2', 'Your bonds'), myBonds(api, lots)) : null,
      h('p.bx-fine', `Selling early fetches 98% of today's price. Interest is paid into your bank; while you're away it's paid when you come back, for at most one real day. Up to ${M.BOND_LOTS} bond purchases at once.`)));
}

// ---------- News ----------
function newsPage(el, api) {
  const up = [...M.STOCKS, ...M.PENNY].map((s) => [s, M.nextEarnings(s.tk)]).sort((a, b) => a[1] - b[1]).slice(0, 5);
  el.append(...header(api, 'news'),
    h('div.bx-body',
      h('section.bx-panel', h('h2', 'Coming up'), h('ul.bx-feed', up.map(([s, t]) => h('li', { onclick: () => api.go('stocks', s.tk) }, h('div', h('i.bx-tag.beat', 'EARNINGS'), h('b', s.tk), ` ${s.short} reports ${until(t)}`))),
        h('li', h('div', h('i.bx-tag.pl', 'DIVIDENDS'), `Companies pay dividends ${until(M.nextDividend())}`)))),
      h('section.bx-panel.bx-news', h('h2', 'Market news · last 2 days'), newsList(api, allNews(48).slice(0, 60)))));
}

// ---------- Alerts (src/stockalerts.js) ----------
let alKind = 'above', alKeep = false;
const toggle = (on, label, f) => h('label.bx-tog', h('input', { type: 'checkbox', ...(on ? { checked: true } : {}), onchange: (e) => f(e.target.checked) }), h('span', label));
const alertRows = (api, rows, name) => h('ul.bx-alerts', rows.map((x) => h('li',
  h('div', name ? h('b', { onclick: () => api.go('stocks', x.tk) }, x.tk) : null, ' ' + AL.say(x), h('small', name ? `now ${px(M.price(x.tk))} · ` : null, x.r ? 'every time' : 'once')),
  h('button.bx-close', { type: 'button', 'aria-label': `Remove the ${x.tk} alert`, onclick: () => { AL.remove(x.i); api.rerender(); } }, 'Remove'))));
function alertPanel(api, s) {
  const p = M.price(s.tk), w = AL.watch(s.tk), rows = AL.list(s.tk);
  const guess = () => (AL.isPrice(alKind) ? (p * (alKind === 'above' ? 1.05 : 0.95)).toFixed(M.decimals(p)) : alKind === 'hour' ? '3' : '10');
  const val = h('input.bx-qty', { type: 'number', step: 'any', min: '0', value: guess(), inputmode: 'decimal', 'aria-label': 'Price or percentage' }), unit = h('span', AL.isPrice(alKind) ? '$' : '%');
  const sel = h('select.bx-sel', { 'aria-label': 'Kind of alert', onchange: (e) => { alKind = e.target.value; val.value = guess(); unit.textContent = AL.isPrice(alKind) ? '$' : '%'; } }, Object.entries(AL.KINDS).map(([k, l]) => h('option', { value: k, ...(k === alKind ? { selected: true } : {}) }, l)));
  const put = (e) => { e.preventDefault(); const bad = AL.add(s.tk, alKind, val.value, alKeep); if (bad) return api.note(bad, true); api.note(`Alert set for ${s.tk}`); document.activeElement?.blur?.(); api.rerender(); };
  return h('section.bx-panel', h('h2', `${s.tk} alerts`),
    h('form.bx-order', { onsubmit: put }, sel, unit, val, toggle(alKeep, 'Every time', (on) => { alKeep = on; }), h('button.bx-buy', { type: 'submit' }, 'Set alert')),
    rows.length ? alertRows(api, rows) : null,
    h('div.bx-order', toggle(w.n, 'News about it', (on) => AL.setWatch(s.tk, 'n', on)), s.crypto || s.etf ? null : toggle(w.e, 'A reminder before earnings', (on) => AL.setWatch(s.tk, 'e', on))),
    h('p.bx-fine', 'Alerts pop up on your phone and stay in its Alerts app.'));
}
function alertsPage(el, api) {
  const rows = AL.list().slice().sort((a, b) => a.tk.localeCompare(b.tk)), w = AL.watched();
  el.append(...header(api, 'alerts'),
    h('div.bx-body',
      h('section.bx-panel', h('h2', `Price alerts · ${rows.length} of ${AL.MAX}`), rows.length ? alertRows(api, rows, true) : h('p', 'None yet. Open a stock and set one under its chart.')),
      h('section.bx-panel', h('h2', 'News and earnings'),
        toggle(AL.ownNews(), 'News for everything I own', (on) => AL.setOwnNews(on)),
        w.length ? h('ul.bx-alerts', w.map((tk) => h('li', h('div', h('b', { onclick: () => api.go('stocks', tk) }, tk), ' ' + [AL.watch(tk).n && 'News', AL.watch(tk).e && 'Earnings'].filter(Boolean).join(' and ')),
          h('button.bx-close', { type: 'button', 'aria-label': `Stop ${tk} news`, onclick: () => { AL.setWatch(tk, 'n', 0); AL.setWatch(tk, 'e', 0); api.rerender(); } }, 'Remove')))) : null),
      h('p.bx-fine', 'Alerts are kept on this device. If one goes off while you\'re away, you\'re told when you come back (up to 3 days back).')));
}

registerSite({
  id: 'stocks', adult: 'open a trading account', name: 'BargeX Stock Exchange', url: 'www.bargex.com', color: '#0f2a4a', icon: '📈', group: 'Money and Services',
  side(api) {
    const top = [...M.STOCKS, ...M.PENNY].map((s) => [s, dayChange(s.tk)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    return h('div', h('h3', 'BargeX movers'), h('ul.bx-sidelist', top.map(([s, f]) => h('li', { onclick: () => api.go('stocks', s.tk) }, h('b', s.tk), h('span', px(M.price(s.tk))), arrow(f)))));
  },
  render(el, api) {
    el.classList.add('bx');
    const a = typeof api.arg === 'string' ? api.arg : '';
    const v = M.byTk[a] ? stock(el, api, a) : a === 'portfolio' ? portfolioPage(el, api) : a === 'bonds' ? bondsPage(el, api) : a === 'news' ? newsPage(el, api) : a === 'alerts' && !STORY ? alertsPage(el, api) : market(el, api);
    // new prices every half minute (on a stock's page) or minute: redraw unless you're typing an amount
    const every = M.byTk[a] ? 30000 : 60000;
    let m = Math.floor(M.now() / every);
    const iv = setInterval(() => { const m2 = Math.floor(M.now() / every); if (m2 !== m && !/INPUT|SELECT/.test(document.activeElement?.tagName)) { m = m2; api.rerender(); } }, 3000);
    return { dispose: () => { clearInterval(iv); v?.dispose?.(); } };
  },
});
