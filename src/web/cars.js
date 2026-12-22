// Shared page code for the vehicle websites (src/web/sites/): the four dealerships, Arnett Auto's owner page and
// Mostly Mutual. Pages are built only while open (plain DOM in the browser's page element, styles in style.css .cw-*).
import { linerColors } from '../planes.js';
import { TYPES } from '../vehicles.js';
import { PALETTE } from '../carmods.js';
import { DEALERS, LISTINGS, stats, topSpeed, deliveryOf } from '../carshop.js';
import { thumb } from '../carthumbs.js';
import * as garage from '../garage.js';
import * as fx from '../fx.js';

export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// an <img> of vehicle ti in colour c (rendered once, cached; filled in when ready)
export function pic(ti, c, cls = 'cw-pic') {
  const img = h('img', cls); img.alt = TYPES[ti]?.name || ''; img.decoding = 'async';
  const url = thumb(ti, c, (u) => { img.src = u; img.classList.add('on'); });
  if (url) { img.src = url; img.classList.add('on'); }
  return img;
}
export function bars(ti) {
  const box = h('div', 'cw-bars');
  for (const [label, v] of stats(ti)) box.append(h('div', 'cw-bar', `<span>${label}</span><i><b style="width:${Math.round(v * 100)}%"></b></i>`));
  return box;
}
export function header(wrap, title, tag, api) {
  const top = h('header', 'cw-top');
  top.append(h('div', 'cw-logo', esc(title)), h('div', 'cw-tag', esc(tag)));
  const acct = h('div', 'cw-acct');
  const refresh = () => { const n = garage.cars().length; acct.innerHTML = `<b>${money(api.cash())}</b><span>Garage ${n} / ${garage.cap()}</span>`; };
  refresh(); top.append(acct); wrap.append(top);
  return refresh;
}

// ---------- a dealership: a grid of cards, then one vehicle's page with colours and Buy ----------
export function dealerPage(id) {
  const D = DEALERS[id];
  return {
    id, name: D.name, url: D.url, color: D.color, icon: D.icon,
    render(el, api) {
      const wrap = h('div', `cw cw-${id}`); wrap.style.setProperty('--c', D.color); el.append(wrap);
      const refresh = header(wrap, D.name, D.tag, api);
      const body = h('div', 'cw-body'); wrap.append(body);
      const list = LISTINGS.filter((l) => l.dealer === id);
      const sel = api.arg !== undefined && list.find((l) => l.ti === +api.arg);
      if (sel) detail(sel); else grid();
      function grid() {
        body.replaceChildren(h('p', 'cw-sub', esc(D.sub)));
        const g = h('div', 'cw-grid'); body.append(g);
        for (const l of list) {
          const card = h('button', 'cw-card'), short = api.cash() < l.price;
          card.append(pic(l.ti, defaultColor(l.ti)), h('div', 'cw-name', esc(l.name)), h('div', 'cw-price' + (short ? ' short' : ''), money(l.price)), bars(l.ti));
          card.addEventListener('click', () => detail(l));
          g.append(card);
        }
        body.scrollTop = 0;
      }
      function detail(l) {
        let color = defaultColor(l.ti);
        body.replaceChildren();
        const back = h('button', 'cw-back', '‹ All vehicles'); back.addEventListener('click', grid); body.append(back);
        const page = h('div', 'cw-detail'); body.append(page);
        const left = h('div', 'cw-show'); let img = pic(l.ti, color, 'cw-pic big'); left.append(img);
        const sw = h('div', 'cw-swatches');
        for (const [n, c] of palOf(l.ti)) {
          const b = h('button', 'cw-sw' + (c === color ? ' on' : '')); b.title = n; b.style.background = hex(c);
          b.addEventListener('click', () => { color = c; sw.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); colorName.textContent = n; const nu = pic(l.ti, c, 'cw-pic big'); img.replaceWith(nu); img = nu; });
          sw.append(b);
        }
        const colorName = h('div', 'cw-colname', esc(palOf(l.ti).find((p) => p[1] === color)?.[0] || ''));
        left.append(colorName, sw);
        const right = h('div', 'cw-info'), k = deliveryOf(l.ti);
        right.append(h('h3', '', esc(l.name)), h('div', 'cw-price big', money(l.price)), h('p', 'cw-blurb', esc(l.blurb)), bars(l.ti),
          h('p', 'cw-spec', `Top speed ${topSpeed(l.ti)} mph · ${k === 'air' ? 'Delivered to Quad City International' : k === 'boat' ? 'Delivered to the nearest marina' : 'Delivered to the nearest street'}`));
        const buy = h('button', 'cw-buy', `Buy for ${money(l.price)}`); right.append(buy);
        const msg = h('p', 'cw-msg'); right.append(msg);
        buy.addEventListener('click', () => {
          if (garage.full()) { msg.textContent = `Your garage is full (${garage.cap()} vehicles). Sell one at Arnett Auto first.`; return; }
          if (!api.spend(l.price)) { msg.textContent = `Not enough money: you need ${money(l.price - api.cash())} more.`; return; }
          const slot = garage.addCar(l.ti, color);
          fx.soundCash?.(); refresh();
          buy.disabled = true; buy.textContent = 'Sold';
          if (slot < 0) { msg.textContent = 'Purchase failed.'; return; }
          api.text(D.name, k === 'air' ? `Your ${l.name} is at Quad City International. Follow the GPS.` : k === 'boat' ? `Your ${l.name} is at the marina. Follow the GPS.` : `Your ${l.name} is parked nearby. Follow the GPS. It's also in your garage: Arnett Auto can deliver it any time.`);
          if (k !== 'road') { garage.deliver(slot); msg.textContent = 'Delivered. Follow the GPS.'; return; }
          const p = api.ctx?.player?.();
          if (p && (p.inHall || p.dead)) { msg.textContent = "It's in your garage. Call Arnett Auto once you're outside."; return; }
          msg.textContent = 'On its way to the nearest street.';
          setTimeout(() => { api.close(); garage.deliver(slot); }, 900);
        });
        page.append(left, right);
        body.scrollTop = 0;
      }
    },
  };
}
// the showroom colour: a bright one that suits the type
const palOf = (ti) => (TYPES[ti]?.liner ? linerColors(TYPES[ti]).map((c) => [{ 0xf4f4f4: 'White', 0x24272c: 'Black', 0x12325f: TYPES[ti].liner === 'n' ? 'QuadJet Airways' : 'Navy and white', 0x7a1f24: 'Burgundy and cream', 0xe8691e: 'Allegedly Air' }[c], c]) : PALETTE);
const defaultColor = (ti) => TYPES[ti]?.liner ? 0xf4f4f4 : TYPES[ti]?.farm ? 0x2e7d32 : TYPES[ti]?.hearse ? 0x0c0d0f : [0xc62828, 0x1565c0, 0xf2f2f0, 0x0c0d0f, 0xe0a526, 0xb9bcbf, 0x2e7d32][ti % 7];
