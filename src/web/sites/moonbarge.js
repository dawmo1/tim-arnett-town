// Moonbarge (www.moonbarge.fun): the meme coin launchpad, a pump.fun parody. Mint your own coin, trade everyone's on a
// shared bonding curve, watch the king of the hill. The coins and the curve: src/memecoins.js.
import { registerSite } from '../registry.js';
import { h, money, lineChart } from '../dom.js';
import * as C from '../../memecoins.js';

// kept across redraws (a trade arriving mustn't wipe what you typed)
let tab = 'new', form = { n: '', tk: '', e: C.EMOJI[0], c: C.COLORS[0], d: '', s: 1e9, dev: '' }, buyAmt = '', sellPct = '', side = 'buy', minting = 0;
let txTk = '', txOff = null, txs = [], txStop = 0, rerender = null, editing = false;
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
const big = (n) => (n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'K' : String(Math.round(n)));
const usd = (n) => '$' + big(n);
const px = (p) => (p >= 1 ? '$' + p.toFixed(2) : p >= 0.0001 ? '$' + p.toFixed(6) : '$' + p.toExponential(2));
const logo = (c, cls = '') => h('span.mbLogo' + cls, { style: { background: c.c } }, c.e);
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && document.activeElement.closest?.('.mb');
const redraw = () => { if (typing()) { editing = true; return; } rerender?.(); };
// the trade log of the coin on screen (one listener, kept a few seconds after the page goes)
function follow(tk) {
  clearTimeout(txStop);
  if (txTk === tk && txOff) return;
  txOff?.(); txs = []; txTk = tk;
  txOff = C.watchTx(tk, (list) => { txs = list; redraw(); });
}
const unfollow = () => { clearTimeout(txStop); txStop = setTimeout(() => { txOff?.(); txOff = null; txTk = ''; txs = []; }, 4000); };

function card(c, api, king) {
  const prog = Math.min(1, C.reserve(c) / C.GRAD);
  return h('div.mbCard', { cls: king ? 'king' : '', onclick: () => api.go('moonbarge', c.tk) },
    logo(c),
    h('div.mbInfo',
      h('div.mbName', h('b', c.n), h('em', '$' + c.tk), C.graduated(c) ? h('i.mbTag.grad', '🎓 graduated') : king ? h('i.mbTag.king', '👑 king of the hill') : null),
      h('small', `created by `, h('u', c.bn), ` · ${ago(c.t)}`),
      h('div.mbCap', 'market cap: ', h('b', usd(C.mcap(c))), h('span', ` · ${C.holders(c)} holder${C.holders(c) === 1 ? '' : 's'} · ${c.nt} trades`)),
      h('div.mbBar', h('i', { style: { width: (prog * 100).toFixed(1) + '%' } })),
      c.d ? h('p', c.d) : null));
}
function head(api) {
  return h('header.mbHead',
    h('div.mbBrand', { onclick: () => api.go('moonbarge') }, h('b', 'moonbarge'), h('span', '.fun')),
    h('div.mbWallet', h('span', h('small', 'bank'), money(api.bank())), h('span', h('small', 'cash'), money(api.cash()))));
}
function home(el, api) {
  const k = C.king();
  const list = tab === 'top' ? C.biggest() : tab === 'bags' ? C.bags().map((b) => b.c) : C.newest();
  el.append(head(api), h('div.mbBody',
    h('button.mbStart', { onclick: () => api.go('moonbarge', 'new') }, '[start a new coin]'),
    k ? h('section.mbKing', h('h3', '👑 king of the hill'), card(k, api, true)) : null,
    h('nav.mbTabs', [['new', 'new'], ['top', 'market cap'], ['bags', `my bags${C.bags().length ? ` (${C.bags().length})` : ''}`]].map(([id, l]) => h('button', { cls: tab === id ? 'on' : '', onclick: () => { tab = id; api.rerender(); } }, l))),
    tab === 'bags' && C.bags().length ? h('div.mbBagSum', 'your bags are worth ', h('b', money(C.bags().reduce((a, b) => a + b.value, 0))), ' if you sold right now') : null,
    list.length ? h('div.mbGrid', list.map((c) => card(c, api, k && k.tk === c.tk)))
      : h('p.mbNote', tab === 'bags' ? "You aren't holding any meme coins. Ape into one." : 'No coins yet. Be the first: start a new coin.'),
    h('p.mbFine', `Coins trade on a bonding curve: every buy raises the price, every sell lowers it. ${Math.round(C.FEE * 100)}% fee + $${C.GAS} gas a trade. A coin with no trades for 3 days dies and its bags are worth nothing. Not financial advice.`)));
}
function launchPage(el, api) {
  const s = form.s, lq = C.quoteLaunch(s, Math.floor(+form.dev || 0)), tkErr = form.tk ? C.checkTicker(form.tk) : '';
  const sum = h('div.mbSum');
  const fill = () => {
    const q = C.quoteLaunch(form.s, Math.floor(+form.dev || 0));
    sum.replaceChildren(
      h('div', h('span', 'launch fee (gas + listing)'), h('b', money(C.LAUNCH_FEE))),
      h('div', h('span', 'dev buy'), h('b', q.over ? 'too big' : q.q ? `${money(q.q.total)} → ${big(q.q.tokens)} $${form.tk || 'TICKER'} (${(q.q.tokens / form.s * 100).toFixed(2)}%)` : 'none')),
      h('div.tot', h('span', 'total'), h('b', q.over ? '—' : money(q.total))));
  };
  fill();
  const inp = (k, attrs) => h('input.mbIn', { value: form[k], oninput: (e) => { form[k] = k === 'tk' ? e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) : e.target.value; if (k === 'tk') { e.target.value = form.tk; tkNote.textContent = form.tk ? C.checkTicker(form.tk) || `$${form.tk} is available` : ''; tkNote.className = 'mbHint' + (C.checkTicker(form.tk) ? ' bad' : ' ok'); } fill(); }, ...attrs });
  const tkNote = h('span.mbHint' + (tkErr ? '.bad' : form.tk ? '.ok' : ''), form.tk ? tkErr || `$${form.tk} is available` : '');
  const go = async () => {
    if (minting) return;
    minting = 1; api.rerender();
    const steps = ['deploying contract…', 'minting supply…', 'seeding the bonding curve…'];
    const run = C.launch({ ...form, dev: Math.floor(+form.dev || 0) });
    for (const st of steps) { minting = st; api.rerender(); await new Promise((r) => setTimeout(r, 550)); }
    const err = await run;
    minting = 0;
    if (err) { api.note(err, true); api.rerender(); return; }
    const tk = form.tk; form = { n: '', tk: '', e: C.EMOJI[0], c: C.COLORS[0], d: '', s: 1e9, dev: '' };
    api.note(`$${tk} is live. Shill it.`);
    api.go('moonbarge', tk);
  };
  el.append(head(api), h('div.mbBody.mbForm',
    h('a.mbBack', { href: '#', onclick: (e) => { e.preventDefault(); api.go('moonbarge'); } }, '[go back]'),
    h('h1', 'start a new coin'),
    minting ? h('div.mbMint', h('span.mbSpin', form.e), h('b', typeof minting === 'string' ? minting : 'signing…'), h('small', `$${form.tk}`)) : null,
    h('label', 'name', inp('n', { maxlength: '24', placeholder: 'Possum Cash' })),
    h('label', 'ticker', h('div.mbTk', h('span', '$'), inp('tk', { maxlength: '6', placeholder: 'PSUM' })), tkNote),
    h('label', 'description', h('textarea.mbIn', { maxlength: '140', rows: '3', placeholder: 'the only possum on the blockchain', oninput: (e) => { form.d = e.target.value; } }, form.d)),
    h('div.mbLbl', 'image'),
    h('div.mbPick', C.EMOJI.map((e) => h('button', { cls: form.e === e ? 'on' : '', style: { background: form.c }, 'aria-label': 'logo ' + e, onclick: () => { form.e = e; api.rerender(); } }, e))),
    h('div.mbPick.col', C.COLORS.map((c) => h('button', { cls: form.c === c ? 'on' : '', style: { background: c }, 'aria-label': 'colour ' + c, onclick: () => { form.c = c; api.rerender(); } }))),
    h('div.mbLbl', 'total supply'),
    h('div.mbSeg', C.SUPPLIES.map((n) => h('button', { cls: s === n ? 'on' : '', onclick: () => { form.s = n; api.rerender(); } }, big(n)))),
    h('label', `dev buy (optional, up to ${Math.round(C.DEV_MAX * 100)}% of the supply: ${money(C.devMax(s))})`, h('div.mbTk', h('span', '$'), inp('dev', { type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: '0' }))),
    h('div.mbPreview', logo({ e: form.e, c: form.c }, '.big'), h('div', h('b', form.n || 'Your Coin'), h('em', '$' + (form.tk || 'TICKER')), h('small', `${big(s)} supply · starts at ${usd(C.mcap({ s, y: s * 1.25 }))} market cap`))),
    sum,
    h('button.mbGo', { disabled: !!minting || lq.over, onclick: go }, minting ? 'launching…' : 'launch coin'),
    h('p.mbFine', `Up to ${C.SLOTS} live coins each, one launch every 10 minutes. The whole supply sits on the bonding curve; your dev buy is the first trade, at the lowest price. Other players buying pumps the price. You can sell your bag any time, like anyone else.`)));
}
function coinPage(el, api, tk) {
  const c = C.get(tk);
  follow(tk);
  if (!c) { el.append(head(api), h('div.mbBody', h('a.mbBack', { href: '#', onclick: (e) => { e.preventDefault(); api.go('moonbarge'); } }, '[go back]'), h('p.mbNote', C.state.closed ? 'The launchpad is closed right now.' : `$${tk} isn't trading (it died, or it's still loading).`))); return; }
  const mine = C.bag(c), p = C.priceOf(c), sellAll = C.quoteSell(c, mine);
  const devBag = C.bag(c, c.by), devSold = txs.some((t) => t.u === c.by && !t.b);
  // the chart: the price after every trade we have, starting from the launch price
  const pts = [C.priceOf(c, c.s * 1.25), ...txs.map((t) => C.priceOf(c, t.y))];
  if (pts.length < 2 || Math.abs(pts[pts.length - 1] - p) > p * 1e-9) pts.push(p);
  const cv = h('canvas.mbChart', { 'aria-label': `$${tk} price chart` });
  const q = h('div.mbQuote');
  const quote = () => {
    if (side === 'buy') { const r = C.quoteBuy(c, Math.floor(+buyAmt || 0)); q.textContent = r ? `you get ${r.tokens.toLocaleString('en-US')} $${tk} · price impact ${((C.priceOf(c, r.y) / p - 1) * 100).toFixed(1)}% · fee ${money(r.fee)} + gas $${C.GAS}` : 'enter an amount in dollars'; }
    else { const n = Math.floor(mine * Math.min(100, +sellPct || 0) / 100), r = C.quoteSell(c, n); q.textContent = r ? `you get ${money(r.out)} · ${n.toLocaleString('en-US')} $${tk} · fee ${money(r.fee)} + gas $${C.GAS}` : mine ? 'pick how much of your bag to sell' : `you don't hold any $${tk}`; }
  };
  quote();
  const amt = h('input.mbIn', side === 'buy' ? { type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: '0.00', value: buyAmt, oninput: (e) => { buyAmt = e.target.value; quote(); } }
    : { type: 'number', min: '0', max: '100', step: '1', inputmode: 'numeric', placeholder: '% of your bag', value: sellPct, oninput: (e) => { sellPct = e.target.value; quote(); } });
  let busy = false;
  const place = async () => {
    if (busy) return;
    const n = side === 'buy' ? Math.floor(+buyAmt || 0) : Math.floor(mine * Math.min(100, +sellPct || 0) / 100);
    if (n < 1) return api.note(side === 'buy' ? 'Enter an amount' : 'Pick how much to sell', true);
    busy = true; btn.textContent = 'confirming…';
    const r = await C.trade(tk, side === 'buy', n);
    busy = false;
    if (r.err) { api.note(r.err, true); api.rerender(); return; }
    api.note(side === 'buy' ? `Bought ${r.tokens.toLocaleString('en-US')} $${tk} for ${money(r.dollars)}` : `Sold ${r.tokens.toLocaleString('en-US')} $${tk} for ${money(r.dollars)} (into your bank)`);
    buyAmt = ''; sellPct = '';
    api.rerender();
  };
  const btn = h('button.mbGo' + (side === 'sell' ? '.sell' : ''), { onclick: place }, side === 'buy' ? 'place trade' : 'sell');
  const presets = side === 'buy' ? [100, 1000, 10000, 50000].map((v) => h('button', { onclick: () => { buyAmt = String(v); amt.value = buyAmt; quote(); } }, usd(v)))
    : [25, 50, 100].map((v) => h('button', { onclick: () => { sellPct = String(v); amt.value = sellPct; quote(); } }, `${v}%`));
  const top = Object.entries(c.hd).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const curvePct = Math.min(100, C.reserve(c) / C.GRAD * 100);
  el.append(head(api), h('div.mbBody.mbCoin',
    h('a.mbBack', { href: '#', onclick: (e) => { e.preventDefault(); api.go('moonbarge'); } }, '[go back]'),
    h('div.mbTop', logo(c, '.big'), h('div', h('h1', c.n, h('em', ' $' + c.tk)), h('small', 'run by ', h('u', c.bn), c.by === C.myUid() ? ' (you)' : '', ` · ${ago(c.t)}`), c.d ? h('p', c.d) : null),
      h('div.mbPx', h('b', px(p)), h('small', 'market cap ' + usd(C.mcap(c))))),
    h('div.mbStats',
      h('span', h('small', 'reserve'), usd(C.reserve(c))), h('span', h('small', 'holders'), String(C.holders(c))),
      h('span', h('small', 'volume'), usd(c.v)), h('span', h('small', 'sold'), (C.sold(c) * 100).toFixed(1) + '%')),
    devSold ? h('div.mbFlag', `🚩 the dev has sold${devBag ? ` (still holds ${(devBag / c.s * 100).toFixed(2)}%)` : ' their whole bag'}`) : null,
    cv,
    h('div.mbCurve', h('div', h('span', `bonding curve progress: ${curvePct.toFixed(1)}%`), C.graduated(c) ? h('b', '🎓 graduated') : null), h('div.mbBar', h('i', { style: { width: curvePct + '%' } })),
      h('small', C.graduated(c) ? 'This coin filled its curve. It keeps trading on the curve as long as people buy and sell.' : `When the curve holds ${usd(C.GRAD)} the coin graduates.`)),
    h('section.mbTrade',
      h('div.mbSide', h('button', { cls: side === 'buy' ? 'on buy' : '', onclick: () => { side = 'buy'; api.rerender(); } }, 'buy'), h('button', { cls: side === 'sell' ? 'on sell' : '', onclick: () => { side = 'sell'; api.rerender(); } }, 'sell')),
      h('div.mbAmt', side === 'buy' ? h('span', '$') : null, amt, side === 'sell' ? h('span', '%') : null),
      h('div.mbPre', presets), q, btn,
      h('div.mbMine', mine ? `your bag: ${mine.toLocaleString('en-US')} $${tk} (${(mine / c.s * 100).toFixed(2)}%) · worth ${money(sellAll ? sellAll.out : 0)}` : `you don't hold any $${tk}`)),
    c.by === C.myUid() ? h('section.mbEdit', h('h3', 'edit your coin'), h('textarea.mbIn', { rows: '2', maxlength: '140', id: 'mbEditD' }, c.d),
      h('button.mbMiniBtn', { onclick: async () => { const e = await C.edit(tk, document.getElementById('mbEditD')?.value, c.e); api.note(e || 'Saved', !!e); } }, 'save description'),
      closeBox(api, c)) : null,
    h('section.mbList', h('h3', 'holder distribution'), top.length ? h('ol', top.map(([u, n]) => h('li', h('span', u === c.by ? `${c.bn} (dev)` : u === C.myUid() ? 'you' : holderName(u)), h('b', (n / c.s * 100).toFixed(2) + '%')))) : h('p.mbNote', 'nobody holds it yet'),
      h('div.mbCurveRow', h('span', 'bonding curve'), h('b', ((c.y - c.s / 4) / c.s * 100).toFixed(2) + '%'))),
    h('section.mbList', h('h3', 'trades'), txs.length ? h('table.mbTx', h('tbody', [...txs].reverse().slice(0, 30).map((t) => h('tr', h('td', t.n), h('td', { cls: t.b ? 'up' : 'dn' }, t.b ? 'buy' : 'sell'), h('td', money(t.d)), h('td', big(t.a)), h('td', ago(t.t)))))) : h('p.mbNote', 'no trades yet'))));
  const draw = () => lineChart(cv, pts, { dp: p >= 1 ? 2 : 6, grid: 'rgba(120,255,170,.12)', text: '#7fa58e', labels: ['launch', '', '', '', 'now'] });
  requestAnimationFrame(draw);
  addEventListener('resize', draw);
  return { dispose: () => removeEventListener('resize', draw) };
}
// who a holder is: their name from the trade log (else a short wallet address, like a real explorer)
// the owner's close button: sells their whole bag, then hands the coin to the biggest other holder (or deletes it if
// nobody else holds any). Two presses: the first says what will happen
let closeArm = '', closing = false;
function closeBox(api, c) {
  const others = Object.entries(c.hd).filter(([u]) => u !== C.myUid()).sort((a, b) => b[1] - a[1]);
  const mine = C.bag(c), q = mine ? C.quoteSell(c, mine) : null;
  const what = (mine ? `Sells your bag${q ? ` (about ${money(q.out)})` : ' (too small to clear the gas)'}, then ` : '')
    + (others.length ? `hands $${c.tk} to its biggest holder, ${holderName(others[0][0])}.` : `deletes $${c.tk} for good (nobody else holds any).`);
  const armed = closeArm === c.tk;
  return h('div.mbClose', h('h3', 'close your coin'), armed ? h('p.mbFine', what) : null,
    h('button.mbMiniBtn.sell', { disabled: closing, onclick: async () => {
      if (!armed) { closeArm = c.tk; api.rerender(); return; }
      closing = true; api.rerender();
      const r = await C.closeCoin(c.tk);
      closing = false; closeArm = '';
      if (r.err) { api.note(r.err, true); api.rerender(); return; }
      const sold = r.out ? `Sold your bag for ${money(r.out)}. ` : '';
      api.note(r.closed ? `${sold}$${c.tk} is closed` : `${sold}$${c.tk} now belongs to ${r.to}`);
      if (r.closed) api.go('moonbarge'); else api.rerender();
    } }, closing ? 'closing…' : armed ? 'yes, close it' : 'close coin'));
}
function holderName(u) { const t = [...txs].reverse().find((x) => x.u === u); return t ? t.n : u.slice(0, 4) + '…' + u.slice(-4); }

registerSite({
  id: 'moonbarge', adult: 'trade crypto', name: 'Moonbarge', url: 'www.moonbarge.fun', color: '#0e1a13', icon: '🚀', group: 'Money and Services',
  side(api) {
    const k = C.online() ? C.king() : null;
    return h('div', h('h3', 'Moonbarge'), h('p', k ? `👑 $${k.tk} is king of the hill at ${usd(C.mcap(k))}` : 'Launch your own meme coin in a minute.'), h('button', { onclick: () => api.go('moonbarge', 'new') }, 'Start a coin'));
  },
  render(el, api) {
    rerender = () => api.rerender();
    C.setListener(redraw);
    let off = C.online() ? C.watch() : null;
    const page = h('div.mb');
    el.append(page);
    const blur = () => { if (editing) { editing = false; setTimeout(() => { if (!typing()) api.rerender(); }, 0); } };
    page.addEventListener('focusout', blur);
    const done = (v) => ({ dispose() { v?.dispose?.(); page.removeEventListener('focusout', blur); C.setListener(null); if (off) { off(); off = null; } unfollow(); } });
    if (!C.online() || C.state.closed) {
      page.append(head(api), h('div.mbBody', h('p.mbNote', !C.online() ? 'Moonbarge only works when you play online.' : 'The launchpad is closed right now. Nothing has moved: your money and bags are safe. Try again later.')));
      return done();
    }
    const arg = typeof api.arg === 'string' ? api.arg : '';
    if (arg === 'new') { launchPage(page, api); return done(); }
    if (/^[A-Z]{3,6}$/.test(arg)) return done(coinPage(page, api, arg));
    home(page, api);
    return done();
  },
});
