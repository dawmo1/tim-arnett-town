// Smashley HomeStore online: furniture and decor for the places you own (the same catalogue as the stores' counters and
// Customize at home: furniture.js). Pick a room, a category, then an option; paid by card (api.spend: bank, then cash),
// fitted at once. Things bought belong to that place; switching back to one you've bought is free.
import { registerSite } from '../registry.js';
import { h, esc, money } from '../cars.js';
import * as F from '../../furniture.js';
import * as P from '../../property.js';
import { thumb, cancel } from '../../furnthumbs.js';

const state = { room: 0, ci: -1 }; // (kept while the browser stays up)
// a colour chip for an option: the first colour in its look (walls, floors, fabric...), as CSS
function chip(look) {
  const seen = [];
  const walk = (v) => { if (seen.length) return; if (typeof v === 'number' && v > 0xff) seen.push(v); else if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) seen.push(parseInt(v.slice(1), 16)); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(look);
  return seen.length ? '#' + seen[0].toString(16).padStart(6, '0') : null;
}

registerSite({
  id: 'smashley', name: 'Smashley HomeStore', url: 'www.smashleyhomestore.com', color: '#d9622b', icon: '🛋', group: 'Shopping',
  render(el, api) {
    const wrap = h('div', 'cw cw-fur'); wrap.style.setProperty('--c', '#d9622b'); el.append(wrap);
    const top = h('header', 'cw-top'), acct = h('div', 'cw-acct');
    top.append(h('div', 'cw-logo', 'Smashley HomeStore'), h('div', 'cw-tag', 'Furniture and decor, fitted today. Also at Slumberbland and HomeBads.'), acct);
    const body = h('div', 'cw-body'); wrap.append(top, body);
    draw();
    function draw() {
      acct.innerHTML = `<b>${money(api.bank() + api.cash())}</b><span>Card: bank first, then cash</span>`;
      cancel(); // (pictures for the last page: not needed now)
      body.replaceChildren();
      const rooms = F.spots();
      if (!rooms.length) {
        body.append(h('p', 'cw-sub', "You don't own a place yet. Find one on Dynasty Ate Real Estate, then come back to fit it out."));
        const b = h('button', 'cw-btn main', 'Go to Dynasty Ate'); b.addEventListener('click', () => api.go('dynasty')); body.append(b);
        return;
      }
      if (state.room >= rooms.length) state.room = 0;
      const { p, part } = rooms[state.room];
      body.append(h('p', 'cw-sub', 'Everything belongs to the place you buy it for. Bought it once? Switching back to it is free, here, at the store counter or from Customize at home.'));
      const tabs = h('div', 'cw-furTabs');
      rooms.forEach((r, i) => {
        const b = h('button', 'cw-furTab' + (i === state.room ? ' on' : ''), `<b>${esc(P.title(r.p))}${r.p.unit ? ', ' + esc(r.p.unit) : ''}</b><span>${F.roomName(r.p, r.part)} · ${esc(r.p.town)}</span>`);
        b.addEventListener('click', () => { state.room = i; state.ci = -1; draw(); });
        tabs.append(b);
      });
      body.append(tabs);
      const cats = F.cats(p, part);
      if (!cats.includes(state.ci)) state.ci = cats[0];
      const side = h('div', 'cw-furCats');
      for (const ci of cats) {
        const b = h('button', 'cw-furCat' + (ci === state.ci ? ' on' : ''), `<b>${esc(F.CATS[ci].name)}</b><span>${esc(F.CATS[ci].o[F.choice(p.id, ci)][0])}</span>`);
        b.addEventListener('click', () => { state.ci = ci; draw(); });
        side.append(b);
      }
      const c = F.CATS[state.ci], g = h('div', 'cw-shop');
      c.o.forEach((o, oi) => {
        const inUse = F.choice(p.id, state.ci) === oi, mine = F.owns(p.id, state.ci, oi), col = chip(o[2]);
        const card = h('div', 'cw-item' + (inUse ? ' have' : ''));
        // a picture of it in your own room (furnthumbs.js); its colour (or stripes) until the picture's ready
        const sw = h('div', 'cw-furSw pic'); if (col) sw.style.background = col; else sw.classList.add('none');
        const img = document.createElement('img'); img.alt = o[0]; sw.append(img);
        const show = (url) => { if (url) { img.src = url; img.classList.add('on'); } };
        show(thumb(p, part, state.ci, oi, show));
        const b = h('button', 'cw-btn main', inUse ? 'In use' : mine ? 'Use this' : money(F.price(state.ci, oi))); b.disabled = inUse;
        b.addEventListener('click', () => {
          const why = F.choose(p, state.ci, oi, (n) => api.spend(n, `Smashley: ${o[0]}`.slice(0, 40)));
          if (why) { api.note(why, true); return; }
          F.refresh(p);
          api.note(mine ? `${o[0]}: switched` : `${o[0]}: delivered and fitted`);
          draw();
        });
        card.append(sw, h('div', 'cw-name', esc(o[0])), h('div', 'cw-where', oi === 0 ? 'The look it came with' : mine ? 'Yours: free to switch' : 'Delivered and fitted today'), b);
        g.append(card);
      });
      const main = h('div', 'cw-furMain'); main.append(h('h4', 'cw-h', esc(c.name)), g);
      const cols = h('div', 'cw-furCols'); cols.append(side, main); body.append(cols);
    }
  },
});
