// Arnett Arms online: weapons (0.9.00), ammo, crates and body armor shipped straight to your pockets (the same stock as the stores:
// main.js gunShopItems, reached through the phone's ctx.ammoItems()).
import { registerSite } from '../registry.js';
import { h, esc, money } from '../cars.js';
import * as fx from '../../fx.js';
import { weaponThumb } from '../../weaponthumbs.js';

registerSite({
  id: 'arms', name: 'Arnett Arms', url: 'www.arnettarms.com', color: '#a3261f', icon: '🎯',
  render(el, api) {
    const wrap = h('div', 'cw cw-arms'); wrap.style.setProperty('--c', '#a3261f'); el.append(wrap);
    const top = h('header', 'cw-top'), acct = h('div', 'cw-acct');
    top.append(h('div', 'cw-logo', 'Arnett Arms'), h('div', 'cw-tag', 'Weapons, ammo and body armor'), acct);
    const body = h('div', 'cw-body'); wrap.append(top, body);
    draw();
    function draw() {
      acct.innerHTML = `<b>${money(api.cash())}</b><span>Delivered to your inventory</span>`;
      const items = api.ctx?.ammoItems?.() || [];
      body.replaceChildren(h('p', 'cw-sub', 'Family owned since forever. Every gun ships with a full mag and a box of ammo; orders go straight to your inventory.'));
      const groups = [['Weapons', (it) => it.weapon], ['Ammo', (it) => !it.weapon && !/crate|armor/i.test(it.label)], ['Crates', (it) => /crate/i.test(it.label)], ['Armor', (it) => /armor/i.test(it.label)]];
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
            it.buy(); fx.soundCash?.(); api.note('Added to your inventory'); draw();
          });
          if (it.pic) { // the gun itself (weaponthumbs.js)
            const pic = h('div', 'cw-armsPic'), img = document.createElement('img'); img.alt = ''; pic.append(img);
            const show = (url) => { if (url) { img.src = url; pic.classList.add('on'); } };
            show(weaponThumb(it.pic, show)); card.append(pic);
          }
          card.append(h('div', 'cw-name', esc(it.label)), h('div', 'cw-where', esc(it.sub || '')), b);
          g.append(card);
        }
      }
    }
  },
});
