// Arnett Auto's owner page: every vehicle you own, where it is, delivery, selling and insurance claims.
import { registerSite } from '../registry.js';
import { h, esc, money, pic, header } from '../cars.js';
import * as garage from '../../garage.js';
import * as fx from '../../fx.js';

registerSite({
  id: 'arnettauto', name: 'Arnett Auto: My Vehicles', url: 'www.arnettauto.com/my-vehicles', color: '#e5484d', icon: '🔧',
  render(el, api) {
    const wrap = h('div', 'cw cw-aa'); wrap.style.setProperty('--c', '#e5484d'); el.append(wrap);
    const refresh = header(wrap, 'Arnett Auto', 'Vehicle delivery, sales and insurance claims', api);
    const body = h('div', 'cw-body'); wrap.append(body);
    let confirm = -1, naming = -1;
    draw();
    function draw() {
      refresh();
      body.replaceChildren(h('p', 'cw-sub', 'Delivery is free. We buy vehicles back for a quarter of the list price plus a quarter of what you spent on mods. For mods, repairs, trackers and street-car sales, drive in to the shop on Brady Street.'));
      const list = garage.cars();
      if (!list.length) { body.append(h('p', 'cw-empty', "You don't own any vehicles yet. Try Tim's Discount Wheels, Kimberly Road Auto Plaza, Levee Legends or SkyRiver Air & Marine.")); return; }
      const g = h('div', 'cw-rows'); body.append(g);
      for (const c of list) {
        const row = h('div', 'cw-row' + (c.dead ? ' dead' : ''));
        const info = h('div', 'cw-rinfo');
        info.append(h('div', 'cw-name', esc(c.name) + (c.selected ? ' <small>last used</small>' : '')), h('div', 'cw-where', esc(c.place)));
        const btns = h('div', 'cw-rbtns');
        const btn = (t, cls, f) => { const b = h('button', cls, t); b.addEventListener('click', f); btns.append(b); return b; };
        if (c.dead) btn(`Claim on Mostly Mutual`, 'cw-btn', () => api.go('mutual'));
        else if (!c.out) btn(c.hangar ? 'Roll out of the hangar' : c.kind === 'air' ? 'Send to the airport' : c.kind === 'boat' ? 'Send to the marina' : c.kind === 'depot' ? 'Send to the depot' : 'Deliver', 'cw-btn main', () => {
          const p = api.ctx?.player?.(), street = c.kind === 'road' && !c.hangar;
          if (street && p?.inHall) { api.note('Go outside first: road vehicles are delivered to the street.'); return; }
          if (street) { api.text('Arnett Auto', `Your ${c.name} is on the way, follow the GPS.`); api.close(); setTimeout(() => garage.deliver(c.i), 300); }
          else { garage.deliver(c.i); api.text('Arnett Auto', garage.waitNote(c.i)); draw(); }
        });
        if (c.driving) btns.append(h('span', 'cw-note', 'Get out before you sell it'));
        else if (c.dead) btns.append(h('span', 'cw-note', 'Destroyed: claim it before you sell it'));
        else if (confirm === c.i) btn(`Confirm: sell for ${money(c.value)}`, 'cw-btn sell', () => {
          confirm = -1;
          const n = garage.sellCar(c.i, (m, why) => api.addCash(m, why));
          if (n) { fx.soundCash?.(); api.note(`Sold your ${c.name} for ${money(n)}`); }
          draw();
        });
        else btn(`Sell ${money(c.value)}`, 'cw-btn', () => { confirm = c.i; draw(); });
        // its name: yours to change (a form: the browser keeps key events from reaching a page's own listeners)
        if (naming === c.i) {
          const f = h('form', 'cw-form'), inp = h('input', 'cw-in'); inp.maxLength = garage.NAME_MAX; inp.value = c.named ? c.name : ''; inp.placeholder = 'Name, or empty for the model'; inp.setAttribute('aria-label', 'Name');
          const ok = h('button', 'cw-btn main', 'Save'); ok.type = 'submit'; f.append(inp, ok); btns.replaceChildren(f); setTimeout(() => inp.focus(), 0);
          f.addEventListener('submit', (e) => { e.preventDefault(); const bad = garage.rename(c.i, inp.value); if (bad) { api.note(bad); return; } naming = -1; draw(); });
        } else btn('Name', 'cw-btn', () => { naming = c.i; confirm = -1; draw(); });
        row.append(pic(c.ti, c.color, 'cw-pic small'), info, btns);
        g.append(row);
      }
    }
  },
});
