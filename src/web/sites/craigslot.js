// Craig's Lot: the player car market (a used-car classifieds parody). Browse what other players are selling and buy it,
// list a car from your garage with an asking price, take your listings down. The market itself is src/carmkt.js.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import { pic } from '../cars.js';
import * as mkt from '../../carmkt.js';

let tab = 'browse', pick = -1, price = ''; // (kept across redraws: a listing arriving mustn't wipe what you typed)
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
const left = (t) => { const m = Math.max(0, Math.round((t + mkt.TTL - Date.now()) / 60000)); return m < 60 ? `${m} min left` : m < 1440 ? `${Math.floor(m / 60)} h left` : `${Math.floor(m / 1440)} d left`; };

registerSite({
  id: 'craigslot', name: "Craig's Lot", url: 'www.craigslot.com', color: '#7b4bd8', icon: '🚙', group: 'Travel and Transport',
  render(el, api) {
    mkt.setListener(() => api.rerender());
    let off = mkt.online() ? mkt.watch() : null;
    const page = h('div.rk.cl');
    const btn = (label, sub, on, off2 = false, cls = '') => h('button.rkBtn', { cls: cls + (off2 ? ' off' : ''), disabled: off2, onclick: on }, h('span', label), sub ? h('em', sub) : null);
    let wait = false;
    const run = (p, ok) => async () => {
      if (wait) return; wait = true;
      const e = await p(); wait = false;
      if (e) api.note(e, true); else { api.note(ok); }
      api.rerender();
    };
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', "CRAIG'S LOT"), h('span.rkTag', 'Used cars from players all over the Quad Cities')),
      h('div.rkStats', h('span', h('small', 'Bank'), money(api.bank())), h('span', h('small', 'Cash'), money(api.cash())))));
    const done = () => ({ dispose() { mkt.setListener(null); if (off) { off(); off = null; } } });
    const list = h('div.rkList');
    if (!mkt.online() || mkt.state.closed) {
      page.append(list);
      list.append(h('p.rkNote', !mkt.online() ? 'Craig\'s Lot only works when you play online.' : 'The market is closed right now. Your cars are safe in your garage. Try again later.'));
      el.append(page);
      return done();
    }
    const tabs = h('nav.rkTabs');
    const mine = mkt.mine();
    for (const [id, label] of [['browse', 'Browse'], ['sell', 'Sell'], ['mine', `My listings${mine.length ? ` (${mine.length})` : ''}`]]) tabs.append(h('button', { cls: tab === id ? 'on' : '', onclick: () => { tab = id; api.rerender(); } }, label));
    page.append(tabs, list);

    if (tab === 'browse') {
      const cars = mkt.browse();
      if (!cars.length) list.append(h('p.rkNote', 'Nothing for sale right now. Check back later, or list one of yours.'));
      else list.append(h('div.clGrid', cars.map((l) => {
        const short = Math.max(0, api.bank()) + api.cash() < l.p;
        return h('div.clCard',
          pic(l.c.ti, l.c.mods?.paint?.c1 ?? l.c.color, 'cw-pic'),
          h('div.clInfo', h('b.clName', l.c.name), h('span.clPrice', money(l.p)), h('em.clMods', mkt.modsText(l.c)), h('em', `${l.n} · ${ago(l.t)}`)),
          btn('Buy', short ? 'Not enough money' : 'Bank first, then cash', run(() => mkt.buy(l.id), `The ${l.c.name} is yours. It's in your garage.`), short, 'gold'));
      })));
      list.append(h('p.rkNote', 'Bought cars go to your garage: Arnett Auto delivers them for free.'));
    } else if (tab === 'sell') {
      const cars = mkt.sellable();
      if (pick >= 0 && !cars.some((c) => c.i === pick && !c.ok)) pick = -1;
      if (!cars.length) list.append(h('p.rkNote', "Your garage is empty. Buy a car first, or put one away in a garage you own."));
      else {
        list.append(h('h4.rkH', 'Pick a car from your garage'));
        list.append(h('div.clPick', cars.map((c) => h('button.clOpt', { cls: (c.i === pick ? 'on' : '') + (c.ok ? ' no' : ''), disabled: !!c.ok, onclick: () => { pick = c.i; api.rerender(); } },
          pic(c.ti, c.mods?.paint?.c1 ?? c.color, 'cw-pic small'), h('span', h('b', c.name), h('em', c.ok || mkt.modsText(c)))))));
        const box = h('input.ctAmt', { type: 'number', min: String(mkt.MIN), max: String(mkt.MAX), step: '1', inputmode: 'numeric', placeholder: 'Asking price', value: price, 'aria-label': 'Asking price in dollars', oninput: (e) => { price = e.target.value; payNote(); } });
        const youGet = h('p.rkNote');
        const payNote = () => { const p = Math.floor(+price || 0); youGet.textContent = p >= mkt.MIN ? `If it sells you get ${money(p - Math.floor(p * mkt.FEE))} (a ${Math.round(mkt.FEE * 100)}% fee).` : `Prices from ${money(mkt.MIN)} to ${money(mkt.MAX)}.`; };
        payNote();
        const name = cars.find((c) => c.i === pick)?.name || '';
        list.append(h('div.rkCard',
          h('div.ctAmtRow', h('span', '$'), box), youGet,
          h('div.rkActs', btn(name ? `List my ${name}` : 'List', 'It leaves your garage until it sells', run(async () => { const e = await mkt.list(pick, price); if (!e) { price = ''; pick = -1; tab = 'mine'; } return e; }, `Your ${name} is listed`), pick < 0 || mine.length >= mkt.PER, 'gold')),
          h('p.rkNote', `Up to ${mkt.PER} listings at once. A listing lasts 3 days, then the car comes back to your garage. You get paid even if you're offline when it sells.`)));
      }
    } else {
      if (!mine.length) list.append(h('p.rkNote', "You haven't listed anything."));
      for (const l of mine) list.append(h('div.rkRow.clRow', pic(l.c.ti, l.c.mods?.paint?.c1 ?? l.c.color, 'cw-pic small'),
        h('span', h('b', `${l.c.name} · ${money(l.p)}`), h('em', mkt.expired(l) ? 'Ran out: coming back to your garage' : `Listed ${ago(l.t)} · ${left(l.t)}`)),
        btn('Take down', 'Back to your garage', run(() => mkt.cancel(l.id), `Your ${l.c.name} is back in your garage`), false, 'red')));
    }
    page.append(h('footer.rkFoot', "Craig's Lot · player to player · cash or bank, no haggling"));
    el.append(page);
    return done();
  },
});
