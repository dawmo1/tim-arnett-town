// Arnett Arms online: ammo, loadouts and body armor shipped straight to your pockets (the same stock as the stores:
// main.js gunShopItems, reached through the phone's ctx.ammoItems()).
import { registerSite } from '../registry.js';
import { h, esc, money } from '../cars.js';
import * as fx from '../../fx.js';

registerSite({
  id: 'arms', name: 'Arnett Arms', url: 'www.arnettarms.com', color: '#a3261f', icon: '🎯',
  render(el, api) {
    const wrap = h('div', 'cw cw-arms'); wrap.style.setProperty('--c', '#a3261f'); el.append(wrap);
    const top = h('header', 'cw-top'), acct = h('div', 'cw-acct');
    top.append(h('div', 'cw-logo', 'Arnett Arms'), h('div', 'cw-tag', 'Family owned. Family armed. Since whenever.'), acct);
    const body = h('div', 'cw-body'); wrap.append(top, body);
    draw();
    function draw() {
      acct.innerHTML = `<b>${money(api.cash())}</b><span>Ships to your pockets</span>`;
      const items = api.ctx?.ammoItems?.() || [];
      body.replaceChildren(h('p', 'cw-sub', 'Every weapon is already yours: we sell the rounds, the bundles and the vests. No background check, we checked your background and it was fine.'));
      const groups = [['Ammo', (it) => !/loadout|armor/i.test(it.label)], ['Loadouts', (it) => /loadout/i.test(it.label)], ['Armor', (it) => /armor/i.test(it.label)]];
      for (const [title, f] of groups) {
        const list = items.filter(f); if (!list.length) continue;
        body.append(h('h4', 'cw-h', title));
        const g = h('div', 'cw-shop'); body.append(g);
        for (const it of list) {
          const have = it.ok && !it.ok(), card = h('div', 'cw-item' + (have ? ' have' : ''));
          const b = h('button', 'cw-btn main', have ? 'Owned' : money(it.price)); b.disabled = have;
          b.addEventListener('click', () => {
            if (it.ok && !it.ok()) { api.note('You already have that'); return; }
            if (!api.spend(it.price)) { api.note('Not enough money'); return; }
            it.buy(); fx.soundCash?.(); api.note('Shipped straight to your pockets'); draw();
          });
          card.append(h('div', 'cw-name', esc(it.label)), h('div', 'cw-where', esc(it.sub || '')), b);
          g.append(card);
        }
      }
    }
  },
});
