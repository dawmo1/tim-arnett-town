// The Business app (phone home screen, and a tile in the browser): Rook & Co., the one place to run everything you own.
// - Overview: the job you're on (with its objective, GPS and a way to call it off), every business you run with its
//   stock, supplies, safe / account and buttons for all of it (orders, supply runs, sales, upgrades, collecting)
// - Hustles: the phone-only businesses (phonebiz.js) to start
// - For sale: every building business on the map, nearest first, with a GPS button
// - Street: the nearest backstreet dealers and ATMs, with GPS
// The rules live in biz.js and phonebiz.js; this is only the page.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as biz from '../../biz.js';
import { dealerSpots } from '../../dealers.js';
import { atms } from '../../atm.js';
import { inv, DRUGS } from '../../drugs.js';
import { fmtDist } from '../../util.js';

const PB = biz.PB;
let tab = 'mine', sure = null, sureAt = 0; // (closing a hustle down asks twice)
const fmtD = fmtDist;
const mins = (s) => (s >= 60 ? `${Math.ceil(s / 60)} min` : `${Math.ceil(s)} s`);

function btn(label, sub, on, off = false, cls = '') {
  return h('button.rkBtn', { cls: cls + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
}
function bar(label, k, color) {
  return h('div.rkBar', h('i', { style: { width: `${Math.max(0, Math.min(100, k * 100))}%`, background: color } }), h('span', label));
}

const shot = (s) => { const i = h('img.rkShot'); i.loading = 'lazy'; i.alt = ''; i.src = `assets/web/biz-${s.type}.jpg`; i.onerror = () => i.remove(); return i; }; // (the room inside)
registerSite({
  id: 'rookco', adult: 'own and run a business', name: 'Rook & Co. Business Manager', url: 'www.rookandco.biz', color: '#d4a017', icon: '💼', group: 'Money and Services',
  render(el, api) {
    if (['mine', 'hustles', 'sale', 'street'].includes(api.arg)) tab = api.arg;
    const pay = (n, why) => api.spend(n, why || 'Rook & Co.');
    const me = api.ctx?.player?.() || { x: 0, z: 0 };
    const dist = (p) => Math.hypot(p.x - me.x, p.z - me.z);
    const said = (e, ok) => { if (e) api.note(e, true); else { if (ok) api.note(ok); api.rerender(); } };
    // selling a business asks twice: the first press shows the price
    const sellBtn = (id, val, fn, ok, off) => btn(sure === id && Date.now() - sureAt < 6000 ? 'Press again to sell' : 'Sell the business', off ? 'Finish the job you are on first' : `${money(val)} to your bank · frees a slot`, () => { if (sure === id && Date.now() - sureAt < 6000) { sure = null; said(fn(), ok); } else { sure = id; sureAt = Date.now(); api.note(`Sell it for ${money(val)}? Press again to sell`, true); } }, off, 'red');
    // jobs: start it, close the phone, and let the mission line / GPS take over
    const job = (e, ok) => { if (e) api.note(e, true); else { api.note(ok); setTimeout(() => api.close(), 700); } };
    const gps = (x, z, what) => { biz.gpsTo(x, z); api.note(`Waypoint set: ${what}`); };

    const mine = biz.ownedList(), phone = PB.ownedIds();
    let waiting = 0;
    for (const s of mine) waiting += biz.safeOf(s.id);
    for (const id of phone) waiting += PB.waiting(PB.get(id));

    const page = h('div.rk');
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', 'ROOK & CO.'), h('span.rkTag', 'Business management')),
      h('div.rkStats',
        h('span', h('small', 'Businesses'), `${biz.ownedCount()} / ${biz.MAX_OWN}`),
        h('span', h('small', 'Waiting to collect'), money(waiting)),
        btn('Collect everything', 'Into your bank', () => {
          let n = 0;
          for (const s of mine) if (biz.safeOf(s.id) >= 1 && !biz.collect(s.id)) n++;
          for (const id of phone) if (PB.waiting(PB.get(id)) >= 1 && !PB.collect(id)) n++;
          said(n ? null : 'Nothing to collect yet', n ? `Collected from ${n} business${n > 1 ? 'es' : ''}` : '');
        }, waiting < 1, 'gold'))));
    // the job you're on
    const J = biz.jobInfo();
    if (J) {
      page.append(h('section.rkJob', h('div', h('small', 'JOB IN PROGRESS'), h('h3', J.title), h('p', J.line || 'Check your map')),
        h('div.rkActs',
          J.x !== undefined ? btn('GPS', 'Waypoint to the objective', () => gps(J.x, J.z, J.title)) : null,
          btn('Call it off', 'The job fails', () => said(biz.cancelJob(), 'Job called off'), false, 'red'))));
    } else if (biz.busy()) page.append(h('section.rkJob', h('div', h('small', 'SETTING UP'), h('h3', 'Arranging the job'), h('p', 'It goes on your GPS shortly'))));

    const tabs = h('nav.rkTabs');
    for (const [id, label] of [['mine', 'My businesses'], ['hustles', 'Phone hustles'], ['sale', 'Buildings for sale'], ['street', 'The street']]) {
      tabs.append(h('button', { cls: tab === id ? 'on' : '', onclick: () => { tab = id; api.rerender(); } }, label));
    }
    page.append(tabs);
    const list = h('div.rkList');
    page.append(list);

    if (tab === 'mine') {
      if (!mine.length && !phone.length) list.append(h('p.rkNote', 'You don\'t run anything yet. Start a phone hustle on the Phone hustles tab (cheap, no building), or buy a building on the Buildings for sale tab.'));
      for (const s of mine) {
        const st = biz.status(s.id), busy = biz.busy();
        const c = h('article.rkCard', { style: { '--c': s.T.color } });
        c.append(shot(s), h('div.rkInfo', h('small', `${s.T.name.toUpperCase()} · ${fmtD(dist(s))} away`), h('h3', s.name), h('p', biz.where(s)),
          bar(`Stock ${st.stock} / ${st.cap} · worth ${money(st.value)}`, st.stock / st.cap, '#7cf29a'),
          bar(st.order ? `Supplies ${st.supplies}% · more arriving in ${st.order} s` : `Supplies ${st.supplies}%`, st.supplies / 100, '#ffd23f'),
          st.front ? bar(`Safe ${money(st.safe)} of ${money(st.safeCap)}`, st.safe / st.safeCap, '#40c4ff') : null,
          h('p.rkMeta', `Makes about ${money(st.hourly)} an hour while it has supplies${st.front ? ` · the front takes ${money(st.front)} an hour into the safe` : ''}`)));
        const acts = h('div.rkActs',
          st.front ? btn('Empty the safe', money(st.safe), () => said(biz.collect(s.id), 'Into your bank'), st.safe < 1, 'gold') : null,
          btn('Order supplies', st.order ? `Arriving in ${st.order} s` : st.supplies >= 99 ? 'Full' : `${money(st.supplyCost)} · here in about a minute`, () => said(biz.buySupplies(s.id, pay), 'Supplies ordered'), st.supplies >= 99 || !!st.order),
          btn('Supply run', 'Steal a truck (free): it goes on your GPS', () => job(biz.startSupply(s.id), 'Finding a truck: follow your GPS'), st.supplies >= 90 || !!st.order || busy),
          btn(`Sell ${s.T.product}`, st.stock < 3 ? 'Not enough stock yet' : `${money(st.value)} · a van at the door, on your GPS`, () => job(biz.startSell(s.id), 'The van is at the door: follow your GPS'), st.stock < 3 || busy),
          btn('GPS', 'Waypoint to the door', () => gps(s.x, s.z, s.name)));
        for (const U of biz.UPGRADES) acts.append(btn(U.name, st.u & U.bit ? 'Owned' : `${money(s.T.price * U.cost)} · ${U.sub}`, () => said(biz.upgrade(s.id, U.bit, pay), `${U.name} upgraded`), !!(st.u & U.bit)));
        acts.append(sellBtn(s.id, biz.saleValue(s.id), () => biz.sell(s.id), `${s.name} sold`, busy));
        c.append(acts); list.append(c);
      }
      for (const id of phone) list.append(phoneCard(id));
    } else if (tab === 'hustles') {
      list.append(h('p.rkNote', 'Phone businesses: no building needed. Keep them stocked, use the actions and collect the earnings. They keep earning at a slower rate while you\'re away, for up to 8 hours.'));
      for (const id of PB.ids) {
        if (PB.isOwned(id)) { list.append(phoneCard(id)); continue; }
        const T = PB.PTYPES[id];
        list.append(h('article.rkCard', { style: { '--c': T.color } },
          h('div.rkInfo', h('small', (T.starter ? 'STARTER · ' : '') + T.kind.toUpperCase()), h('h3', `${T.icon} ${T.name}`), h('p', T.blurb),
            h('p.rkMeta', `Makes about ${money(T.rate)} an hour while it has ${T.fuel.toLowerCase()}${T.job ? ` · side jobs: ${T.job.label.toLowerCase()}` : ''}`)),
          h('div.rkActs', btn('Start it', money(T.cost), () => said(PB.start(id, pay), `${T.name} is live`), false, 'gold'))));
      }
    } else if (tab === 'sale') {
      if (!biz.spots.length) list.append(h('p.rkNote', 'Loading listings...'));
      const L = biz.spots.filter((s) => !biz.isOwned(s.id)).sort((a, b) => dist(a) - dist(b));
      for (const s of L) {
        list.append(h('article.rkCard', { style: { '--c': s.T.color } }, shot(s),
          h('div.rkInfo', h('small', `${s.T.name.toUpperCase()} · ${fmtD(dist(s))} away`), h('h3', s.name), h('p', biz.where(s)),
            h('p.rkMeta', `Makes about ${money(biz.hourly(s.T))} an hour of ${s.T.product}${s.T.front ? ` · front income ${money(s.T.front)} an hour` : ''}. Buy it here, or at the For Sale sign by its door`)),
          h('div.rkActs',
            btn('Buy it', money(s.T.price), () => said(biz.buy(s.id, pay), `The ${s.name} is yours`), false, 'gold'),
            btn('GPS', 'Waypoint to the door', () => gps(s.x, s.z, s.name)))));
      }
    } else {
      const held = DRUGS.map((D, i) => `${D.name} ${inv[i]}`).join(' · ');
      list.append(h('p.rkNote', `Your stash: ${held}. Buy from a dealer (walk up to them), sell to people on the street.`));
      const dl = dealerSpots().slice().sort((a, b) => dist(a) - dist(b)).slice(0, 6);
      list.append(h('h4.rkH', 'Nearest dealers'));
      for (const d of dl) list.append(h('article.rkRow', h('span', h('b', d.name || 'Dealer'), h('em', `${fmtD(dist(d))}${d.night ? ' · nights only (8 pm - 5 am)' : ''}`)), btn('GPS', '', () => gps(d.x, d.z, d.name || 'a dealer'))));
      const al = atms.slice().sort((a, b) => dist(a) - dist(b)).slice(0, 4);
      list.append(h('h4.rkH', 'Nearest ATMs'));
      if (!al.length) list.append(h('p.rkNote', 'No ATMs found near you yet. They stand outside the banks.'));
      for (const a of al) list.append(h('article.rkRow', h('span', h('b', 'ATM'), h('em', fmtD(dist(a)))), btn('GPS', '', () => gps(a.x, a.z, 'the ATM'))));
    }
    el.append(page);

    // a phone business's card
    function phoneCard(id) {
      const T = PB.PTYPES[id], b = PB.get(id), w = PB.waiting(b), busy = biz.busy();
      const c = h('article.rkCard', { style: { '--c': T.color } });
      c.append(h('div.rkInfo', h('small', `${T.kind.toUpperCase()} · ON YOUR PHONE`), h('h3', `${T.icon} ${T.name}`),
        bar(`${T.fuel} ${Math.round(b.s)}%${b.s <= 0 ? ' · NOT EARNING' : ''}`, b.s / 100, b.s > 15 ? '#ffd23f' : '#ff5e5b'),
        bar(`Account ${money(w)} of ${money(PB.K_MAX * PB.K_UNIT)}`, b.k / PB.K_MAX, '#7cf29a'),
        h('p.rkMeta', `Makes about ${money(PB.hourly(T, b))} an hour while it has ${T.fuel.toLowerCase()}`)));
      const acts = h('div.rkActs',
        btn('Collect', money(w), () => said(PB.collect(id), 'Into your bank'), w < 1, 'gold'),
        btn(T.refill.label, b.s >= 99 ? 'Full' : `${money(PB.refillCost(T, b))} · ${T.refill.sub}`, () => said(PB.refill(id, pay), `${T.fuel} topped up`), b.s >= 99));
      for (const A of T.acts) {
        const cd = PB.coolLeft(id, A.id);
        acts.append(btn(A.label, cd > 0 ? `Again in ${mins(cd)}` : `${A.cost ? money(A.cost) : 'Free'} · ${A.sub}`, () => { const r = PB.act(id, A.id, pay); if (r.err) api.note(r.err, true); else { api.note(r.msg); api.rerender(); } }, cd > 0));
      }
      if (T.job) { const jl = PB.jobLeft(id); acts.append(btn(T.job.label, jl > 0 ? `Next one in ${mins(jl)}` : `${money(T.job.pay * PB.mul(b))} · ${T.job.sub}. On your GPS`, () => job(PB.job(id), 'Job on: follow your GPS'), jl > 0 || busy, 'job')); }
      T.ups.forEach(([name, sub], i) => { const bit = 1 << i; acts.append(btn(name, b.u & bit ? 'Owned' : `${money(PB.upCost(T, bit))} · ${sub}`, () => said(PB.upgrade(id, bit, pay), `${name} bought`), !!(b.u & bit))); });
      acts.append(sellBtn(id, PB.saleValue(id), () => PB.sell(id), `${T.name} sold`, busy));
      c.append(acts);
      return c;
    }
    // keep the numbers moving while it's open
    const iv = setInterval(() => { if (document.activeElement?.tagName !== 'INPUT') api.rerender(); }, 3000);
    return { dispose: () => clearInterval(iv) };
  },
});
