// Big Muddy Defense Surplus: the phone's military dealer. It sells the tank and the fighter jet (stock and prices in
// src/carshop.js, dealer 'surplus'), very dear. The jet needs a hangar of yours with a free bay (property.js tier 'hangar')
// and is delivered into it; the tank waits at the depot by the Rock Island Arsenal Museum on Rodman Ave (garage.js
// DEPOT), or goes into a hangar too. Both are ordinary vehicles in your garage list after that (garage.js), so they count
// toward the cap and are taken out the same way. Drawn with the shared vehicle-site pieces in src/web/cars.js.
import { registerSite } from '../registry.js';
import { h, esc, money, pic, bars, header } from '../cars.js';
import { DEALERS, LISTINGS, topSpeed } from '../../carshop.js';
import { TYPES } from '../../vehicles.js';
import * as garage from '../../garage.js';
import * as property from '../../property.js';
import * as fx from '../../fx.js';

const ID = 'surplus', D = DEALERS[ID];
const FINISH = [['Olive drab', 0x5b6239], ['Desert tan', 0xb59a6a], ['Haze gray', 0x8a939c], ['Matte black', 0x1d1f21], ['Navy gray', 0x4c5866]];

registerSite({
  id: ID, name: D.name, url: D.url, color: D.color, icon: D.icon, group: 'Travel and Transport',
  render(el, api) {
    const wrap = h('div', 'cw cw-surplus'); wrap.style.setProperty('--c', D.color); el.append(wrap);
    const refresh = header(wrap, D.name, D.tag, api);
    const body = h('div', 'cw-body'); wrap.append(body);
    const list = LISTINGS.filter((l) => l.dealer === ID);
    const sel = api.arg !== undefined && list.find((l) => l.ti === +api.arg);
    property.ready().then(() => (sel ? detail(sel) : grid()));
    function grid() {
      body.replaceChildren(h('p', 'cw-sub', esc(D.sub)));
      const own = property.owned().filter(property.isHangar);
      body.append(h('p', 'cw-sub', own.length ? `Your hangars: ${own.map((p) => esc(property.title(p))).join(', ')}.` : 'You don\'t own a hangar. The jet can only be delivered to one: hangars at Davenport Municipal and Quad City International are listed on Dynasty Ate.'));
      const g = h('div', 'cw-grid'); body.append(g);
      for (const l of list) {
        const card = h('button', 'cw-card'), short = api.cash() + api.bank() < l.price;
        card.append(pic(l.ti, FINISH[TYPES[l.ti].jet ? 2 : 0][1]), h('div', 'cw-name', esc(l.name)), h('div', 'cw-price' + (short ? ' short' : ''), money(l.price)), bars(l.ti));
        card.addEventListener('click', () => detail(l));
        g.append(card);
      }
      body.scrollTop = 0;
    }
    function detail(l) {
      const jet = !!TYPES[l.ti].jet;
      let color = FINISH[jet ? 2 : 0][1];
      body.replaceChildren();
      const back = h('button', 'cw-back', '‹ All hardware'); back.addEventListener('click', grid); body.append(back);
      const page = h('div', 'cw-detail'); body.append(page);
      const left = h('div', 'cw-show'); let img = pic(l.ti, color, 'cw-pic big'); left.append(img);
      const colorName = h('div', 'cw-colname', esc(FINISH.find((f) => f[1] === color)[0]));
      const sw = h('div', 'cw-swatches');
      for (const [n, c] of FINISH) {
        const b = h('button', 'cw-sw' + (c === color ? ' on' : '')); b.title = n; b.style.background = '#' + c.toString(16).padStart(6, '0');
        b.addEventListener('click', () => { color = c; sw.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); colorName.textContent = n; const nu = pic(l.ti, c, 'cw-pic big'); img.replaceWith(nu); img = nu; });
        sw.append(b);
      }
      left.append(colorName, sw);
      const right = h('div', 'cw-info');
      right.append(h('h3', '', esc(l.name)), h('div', 'cw-price big', money(l.price)), h('p', 'cw-blurb', esc(l.blurb)), bars(l.ti),
        h('p', 'cw-spec', `Top speed ${topSpeed(l.ti)} mph · ${jet ? 'Delivered into your hangar' : 'Waits at our depot by the Rock Island Arsenal Museum, or goes into your hangar'}`));
      // where it goes: a hangar of yours with a free bay (the jet must; the tank may), else the depot (the tank)
      const free = property.hangarsFree(), to = h('select', 'cw-btn');
      if (!jet) to.append(new Option('Rock Island Arsenal depot (Rodman Avenue)', ''));
      for (const p of free) to.append(new Option(`Hangar: ${property.title(p)}, ${p.town}`, p.id));
      if (to.options.length > 1) right.append(h('p', 'cw-spec', 'Deliver to'), to);
      const buy = h('button', 'cw-buy', `Buy for ${money(l.price)}`); right.append(buy);
      const msg = h('p', 'cw-msg'); right.append(msg);
      if (jet && !free.length) {
        buy.disabled = true;
        msg.textContent = property.owned().some(property.isHangar) ? 'Your hangars are full. Make room in one first (sell an aircraft at Arnett Auto).' : 'The jet needs a hangar. Buy one on Dynasty Ate first.';
        const go = h('button', 'cw-btn main', 'Hangars on Dynasty Ate'); go.addEventListener('click', () => api.go('dynasty')); right.append(go);
      }
      buy.addEventListener('click', () => {
        if (garage.full()) { msg.textContent = `Your garage is full (${garage.cap()} vehicles). Sell one at Arnett Auto first.`; return; }
        const where = jet ? (to.value || free[0]?.id) : to.value;
        if (jet && !where) { msg.textContent = 'The jet needs a hangar with a free bay.'; return; }
        if (!api.spend(l.price, `bought a ${l.name.toLowerCase()}`)) { msg.textContent = `Not enough money: you need ${money(l.price - api.cash() - api.bank())} more.`; return; }
        const slot = garage.addCar(l.ti, color, where ? { where } : {});
        fx.soundCash?.(); refresh();
        buy.disabled = true; buy.textContent = 'Sold';
        if (slot < 0) { msg.textContent = 'Purchase failed.'; return; }
        const hg = where && property.byId.get(where);
        if (hg) {
          property.gps(hg);
          api.text(D.name, `Your ${l.name.toLowerCase()} is in your hangar at ${property.title(hg)}, ${hg.town}. GPS set to the hangar.`);
          msg.textContent = `Delivered to ${property.title(hg)}. GPS set.`;
        } else {
          garage.deliver(slot);
          api.text(D.name, `Your ${l.name.toLowerCase()} is waiting at our depot on Rodman Avenue, by the Rock Island Arsenal Museum. Follow the GPS.`);
          msg.textContent = 'Waiting at the depot. Follow the GPS.';
        }
      });
      page.append(left, right);
      body.scrollTop = 0;
    }
  },
});
