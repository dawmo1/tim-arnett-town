// Mostly Mutual Insurance: every vehicle you own is covered; a destroyed one comes back for a small fee.
import { registerSite } from '../registry.js';
import { h, esc, money, pic, header } from '../cars.js';
import * as garage from '../../garage.js';
import * as fx from '../../fx.js';

registerSite({
  id: 'mutual', name: 'Mostly Mutual Insurance', url: 'www.mostlymutual.com', color: '#2f6fb3', icon: '☂️',
  render(el, api) {
    const wrap = h('div', 'cw cw-mm'); wrap.style.setProperty('--c', '#2f6fb3'); el.append(wrap);
    const refresh = header(wrap, 'Mostly Mutual', "We've got you mostly covered.", api);
    const body = h('div', 'cw-body'); wrap.append(body);
    draw();
    function draw() {
      refresh();
      body.replaceChildren(h('p', 'cw-sub', 'Every vehicle bought from a dealer, or fitted with a tracker at Arnett Auto, is insured with us. If it gets blown up, set on fire, sunk or dropped off the Centennial Bridge, file a claim and Arnett Auto will have a new one ready. Exclusions apply. Most things are exclusions.'));
      const list = garage.cars(), dead = list.filter((c) => c.dead);
      body.append(h('h4', 'cw-h', dead.length ? 'Open claims' : 'No claims to file'));
      for (const c of dead) {
        const row = h('div', 'cw-row dead'), b = h('button', 'cw-btn main', `File claim · ${money(c.fee)}`);
        const info = h('div', 'cw-rinfo'); info.append(h('div', 'cw-name', esc(c.name)), h('div', 'cw-where', 'Destroyed · deductible ' + money(c.fee)));
        b.addEventListener('click', () => {
          if (!api.spend(c.fee)) { api.note(`You need ${money(c.fee - api.cash())} more for the deductible`); return; }
          garage.claim(c.i); fx.soundCash?.();
          api.text('Mostly Mutual', `Claim approved. Your replacement ${c.name} is at Arnett Auto: call them or use arnettauto.com and they'll bring it round.`);
          draw();
        });
        const btns = h('div', 'cw-rbtns'); btns.append(b);
        row.append(pic(c.ti, c.color, 'cw-pic small'), info, btns); body.append(row);
      }
      const ok = list.filter((c) => !c.dead);
      if (ok.length) {
        body.append(h('h4', 'cw-h', 'Covered vehicles'));
        for (const c of ok) { const row = h('div', 'cw-row'), info = h('div', 'cw-rinfo'); info.append(h('div', 'cw-name', esc(c.name)), h('div', 'cw-where', 'Fully covered · deductible ' + money(c.fee))); row.append(pic(c.ti, c.color, 'cw-pic small'), info); body.append(row); }
      }
    }
  },
});
