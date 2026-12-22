// Lien Street Foreclosures: buy businesses around the Quad Cities and run the ones you own (stock, supplies,
// upgrades, sell and supply runs). The data and the rules are biz.js; this is just the page.
import { registerSite } from '../registry.js';
import * as biz from '../../biz.js';
import { listingMap } from '../../listmap.js';

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
let tab = 'sale', sure = null, sureAt = 0, pin = null; // (selling asks twice; pin: the business picked on the map)
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const shot = (s) => { const i = h('img', 'lsShot'); i.loading = 'lazy'; i.alt = ''; i.src = `assets/web/biz-${s.type}.jpg`; i.onerror = () => i.remove(); return i; }; // (the room inside: tools/look-check.cjs pictures)
function btn(label, sub, on, dim) {
  const b = h('button', 'lsBtn' + (dim ? ' off' : '')); b.append(h('span', '', label)); if (sub) b.append(h('em', '', sub));
  b.disabled = !!dim; b.addEventListener('click', on); return b;
}
function bar(label, k, color) {
  const w = h('div', 'lsBar'), f = h('i'); f.style.width = `${Math.max(0, Math.min(100, k * 100))}%`; f.style.background = color;
  w.append(f, h('span', '', label)); return w;
}

registerSite({
  id: 'lienstreet', adult: 'bid on foreclosures', name: 'Lien Street Foreclosures', url: 'www.lienstreet.com', color: '#7a1020', icon: '🏚', group: 'Property',
  render(el, api) {
    if (api.arg === 'mine' || api.arg === 'sale') tab = api.arg;
    const pay = (n) => api.spend(n, 'Lien Street');
    const said = (e, ok) => { if (e) api.note(e); else { if (ok) api.note(ok); api.rerender(); } };
    const page = h('div', 'ls');
    const head = h('header', 'lsHead');
    head.append(h('b', 'lsLogo', 'LIEN STREET'), h('span', 'lsTag', 'FORECLOSURES · Businesses for sale across the Quad Cities'));
    const tabs = h('nav', 'lsTabs'), mine = biz.ownedList();
    for (const [id, label] of [['sale', 'For sale'], ['mine', `My businesses (${mine.length})`]]) {
      const t = h('button', tab === id ? 'on' : '', label); t.addEventListener('click', () => { tab = id; api.rerender(); }); tabs.append(t);
    }
    page.append(head, tabs);
    const list = h('div', 'lsList');
    // GTA V's Maze Bank Foreclosures map: every building for sale (or yours, on that tab) a blip; picking one shows its card
    // and scrolls the list to it, the card you're on flies the map there
    const shown = tab === 'sale' ? biz.spots : mine;
    const mark = (id) => { pin = id; for (const c of list.children) c.classList?.toggle('pin', c.dataset.id === id); };
    const map = listingMap({ items: shown.map((s) => ({ id: s.id, x: s.x, z: s.z, name: s.name, sub: `${s.T.name} · ${biz.where(s)}`, price: s.T.price, owned: biz.isOwned(s.id), icon: 'biz' })),
      sel: shown.some((s) => s.id === pin) ? pin : null, fit: !shown.some((s) => s.id === pin), zoom: 0.07,
      onPick: (id) => { mark(id); list.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
    if (shown.length) { const box = h('div', 'lsMap'); box.append(map.el); page.append(box); }
    const hook = (c, s) => { c.dataset.id = s.id; if (s.id === pin) c.classList.add('pin'); c.addEventListener('mouseenter', () => { mark(s.id); map.select(s.id, true); }); };
    if (!biz.spots.length) list.append(h('p', 'lsNote', 'Loading listings...'));
    if (tab === 'sale') {
      const L = biz.spots.slice().sort((a, b) => a.T.price - b.T.price);
      for (const s of L) {
        const own = biz.isOwned(s.id), c = h('article', 'lsCard'); hook(c, s);
        c.style.setProperty('--c', s.T.color);
        c.append(shot(s)); const info = h('div', 'lsInfo');
        info.append(h('small', '', s.T.name.toUpperCase()), h('h3', '', s.name), h('p', '', biz.where(s)),
          h('p', 'lsMeta', `Makes about ${fmt(biz.hourly(s.T))} an hour of ${s.T.product}${s.T.front ? ` · plus ${fmt(s.T.front)} an hour front income` : ''} · holds ${s.T.cap} stock`));
        const side = h('div', 'lsSide');
        side.append(h('strong', '', fmt(s.T.price)));
        side.append(own ? btn('Owned', 'Manage it', () => { tab = 'mine'; api.rerender(); }) : btn('Buy now', 'Bank first, then cash', () => said(biz.buy(s.id, pay), `The ${s.name} is yours`)));
        side.append(btn('Map', 'Set a waypoint', () => { biz.gps(s.id); api.note('Waypoint set'); }));
        c.append(info, side); list.append(c);
      }
    } else {
      if (!mine.length && biz.spots.length) list.append(h('p', 'lsNote', "You don't own anything yet. Every listing on the For sale tab is a real building: buy one, then come back here to run it."));
      for (const s of mine) {
        const st = biz.status(s.id), c = h('article', 'lsCard mine'); hook(c, s);
        c.style.setProperty('--c', s.T.color);
        const info = h('div', 'lsInfo');
        info.append(h('small', '', s.T.name.toUpperCase()), h('h3', '', s.name), h('p', '', biz.where(s)));
        info.append(bar(`Stock ${st.stock} / ${st.cap} · ${fmt(st.value)}`, st.stock / st.cap, '#7cf29a'), bar(`Supplies ${st.supplies}%`, st.supplies / 100, '#ffd23f'));
        info.append(h('p', 'lsMeta', `About ${fmt(st.hourly)} an hour while supplied${st.front ? ` · front income ${fmt(st.front)} an hour` : ''}`));
        const acts = h('div', 'lsActs');
        acts.append(
          btn('Buy supplies', st.supplies >= 99 ? 'Full' : fmt(st.supplyCost), () => said(biz.buySupplies(s.id, pay), 'Supplies ordered: here in about a minute'), st.supplies >= 99),
          btn('Supply run', 'Steal a truck: free', () => { const e = biz.startSupply(s.id); if (e) api.note(e); else api.close(); }, st.supplies >= 90),
          btn(`Sell ${s.T.product}`, fmt(st.value), () => { const e = biz.startSell(s.id); if (e) api.note(e); else api.close(); }, st.stock < 3),
          btn('Map', 'Set a waypoint', () => { biz.gps(s.id); api.note('Waypoint set'); }),
          btn('Sell it', `${fmt(biz.saleValue(s.id))} to your bank`, () => { if (sure === s.id && Date.now() - sureAt < 6000) { sure = null; said(biz.sell(s.id), `${s.name} sold`); } else { sure = s.id; sureAt = Date.now(); api.note(`Sell ${s.name} for ${fmt(biz.saleValue(s.id))}? Press again to sell`); } }, biz.busy()),
        );
        for (const U of biz.UPGRADES) acts.append(btn(`${U.name}`, st.u & U.bit ? 'Owned' : `${fmt(s.T.price * U.cost)} · ${U.sub}`, () => said(biz.upgrade(s.id, U.bit, pay), `${U.name} upgraded`), !!(st.u & U.bit)));
        c.append(info, acts); list.append(c);
      }
    }
    page.append(list);
    el.append(page);
  },
});
