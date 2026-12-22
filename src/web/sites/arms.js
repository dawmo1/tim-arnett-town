// Arnett Arms online: weapons (0.9.00), ammo, crates and body armor shipped straight to your pockets (the same stock as the stores:
// main.js gunShopItems, reached through the phone's ctx.ammoItems()).
import { registerSite } from '../registry.js';
import { h, esc, money } from '../cars.js';
import * as fx from '../../fx.js';
import { weaponThumb } from '../../weaponthumbs.js';
import { CAT as GM_CAT } from '../../gunmods.js';

registerSite({
  id: 'arms', name: 'Arnett Arms', url: 'www.arnettarms.com', color: '#a3261f', icon: '🎯',
  render(el, api) {
    const wrap = h('div', 'cw cw-arms'); wrap.style.setProperty('--c', '#a3261f'); el.append(wrap);
    const top = h('header', 'cw-top'), acct = h('div', 'cw-acct');
    top.append(h('div', 'cw-logo', 'Arnett Arms'), h('div', 'cw-tag', 'Weapons, ammo and body armor'), acct);
    const body = h('div', 'cw-body'); wrap.append(top, body);
    let work = null; // the workshop: null = the shop, -1 = pick a gun, n = gun index n
    draw();
    function draw() {
      acct.innerHTML = `<b>${money(api.cash())}</b><span>Delivered to your inventory</span>`;
      const gm = api.ctx?.gunMods?.();
      if (gm && work !== null) { workshop(gm); return; }
      const items = (api.ctx?.ammoItems?.() || []).filter((it) => !it.act);
      body.replaceChildren(h('p', 'cw-sub', 'Family owned since forever. Every gun ships with a full mag and a box of ammo; orders go straight to your inventory.'));
      if (gm && gm.guns().length) { // the workshop: parts for the guns you own (src/gunmods.js through main.js gunModsApi)
        const b = h('button', 'cw-btn main', 'Customize your guns'); b.addEventListener('click', () => { work = -1; draw(); });
        const box = h('div', 'cw-item cw-armsWs'); box.append(h('div', 'cw-name', 'Gunsmith'), h('div', 'cw-where', 'Suppressors, red dots, holo sights and scopes, grips, bigger mags, lights and lasers, tracer colours, camo, gold and chrome. Fitted the moment you pay.'), b);
        body.append(box);
      }
      { // the luxury finishes, shown to everyone as something to save up for (Phase 5, 2026-12-20)
        const lux = GM_CAT.fin.opts.filter((o) => o.lux), box = h('div', 'cw-item cw-armsWs cw-armsLux');
        box.append(h('div', 'cw-name', 'The Gold Room'), h('div', 'cw-where', 'Luxury finishes, hand done on any gun you own, every part of it. One price whatever the gun. Ask at the counter or in the Gunsmith.'));
        for (const o of lux) box.append(h('div', 'cw-where', `<b>${esc(o.n)}</b> · ${money(o.p)} · ${esc(o.d)}`));
        body.append(box);
      }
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
            show(weaponThumb(it.pic, show, it.picCode || 0)); card.append(pic);
          }
          card.append(h('div', 'cw-name', esc(it.label)), h('div', 'cw-where', esc(it.sub || '')), b);
          g.append(card);
        }
      }
    }
    function pic(model, code = 0) {
      const p = h('div', 'cw-armsPic'), img = document.createElement('img'); img.alt = ''; p.append(img);
      const show = (url) => { if (url) { img.src = url; p.classList.add('on'); } };
      show(weaponThumb(model, show, code)); return p;
    }
    function workshop(gm) {
      const back = h('button', 'cw-btn', work === -1 ? '‹ Back to the shop' : '‹ All your guns');
      back.addEventListener('click', () => { work = work === -1 ? null : -1; draw(); });
      body.replaceChildren(back);
      if (work === -1) {
        body.append(h('h4', 'cw-h', 'Pick a gun to customize'));
        const g = h('div', 'cw-shop'); body.append(g);
        for (const it of gm.guns()) {
          const card = h('div', 'cw-item'), b = h('button', 'cw-btn main', 'Customize');
          b.addEventListener('click', () => { work = it.i; draw(); });
          card.append(pic(it.pic, it.code), h('div', 'cw-name', esc(it.name)), h('div', 'cw-where', esc(it.desc)), b); g.append(card);
        }
        return;
      }
      const gun = gm.guns().find((x) => x.i === work);
      if (!gun) { work = -1; draw(); return; }
      const head = h('div', 'cw-item cw-armsWs'); head.append(pic(gun.pic, gun.code), h('div', 'cw-name', esc(gun.name)), h('div', 'cw-where', esc(gun.desc)));
      body.append(head);
      for (const c of gm.cats(work)) {
        body.append(h('h4', 'cw-h', esc(c.name)));
        const g = h('div', 'cw-shop'); body.append(g);
        for (const o of c.opts) {
          const card = h('div', 'cw-item' + (o.state === 'fitted' ? ' have' : ''));
          const label = o.state === 'fitted' ? 'Fitted' : o.state === 'owned' ? 'Fit it' : money(o.price);
          const b = h('button', 'cw-btn main', label); b.disabled = o.state === 'fitted';
          b.addEventListener('click', () => {
            if (o.state === 'buy' && !api.spend(o.price)) { api.note('Not enough money'); return; }
            if (!gm.take(work, c.k, o.j)) { api.note('That doesn\'t fit this gun'); return; }
            fx.soundCash?.(); api.note(o.state === 'buy' ? 'Bought and fitted' : 'Fitted'); draw();
          });
          if (c.k !== 'amo' && c.k !== 'trc') card.append(pic(gun.pic, gm.look(work, c.k, o.j))); // (your gun with it on)
          card.append(h('div', 'cw-name', esc(o.n)), h('div', 'cw-where', esc(o.d)), b); g.append(card);
        }
      }
    }
  },
});
