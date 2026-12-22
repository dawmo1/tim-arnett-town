// Cash Tapp (phone home-screen app, and a tile in the browser): send money to another online player, or ask them for
// some. A friend who's off gets it next time they play. Up to $10,000 a transfer, bank to bank (yours pays from the bank first, then cash). The rules and the network
// side are in src/paytx.js; this is only the page.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as pay from '../../paytx.js';

let who = '', amt = ''; // (kept across redraws: a request arriving mustn't wipe what you were typing)
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? 'just now' : `${Math.floor(s / 60)} min ago`; };

registerSite({
  id: 'cashtapp', name: 'Cash Tapp', url: 'www.cashtapp.com', color: '#2fbf71', icon: '💸', group: 'Money and Services',
  render(el, api) {
    pay.setListener(() => api.rerender());
    const page = h('div.rk.ct');
    const btn = (label, sub, on, off = false, cls = '') => h('button.rkBtn', { cls: cls + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
    const said = (e, ok) => { if (e) api.note(e, true); else { api.note(ok); api.rerender(); } };
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', 'CASH TAPP'), h('span.rkTag', 'Send and request money')),
      h('div.rkStats', h('span', h('small', 'Bank'), money(api.bank())), h('span', h('small', 'Cash'), money(api.cash())))));
    const list = h('div.rkList'); page.append(list);
    if (!pay.online()) {
      list.append(h('p.rkNote', 'Cash Tapp only works when you play online.'));
      el.append(page);
      return { dispose() { pay.setListener(null); } };
    }
    // requests for you
    if (pay.incoming.length) {
      list.append(h('h4.rkH', 'Requests for you'));
      for (const r of pay.incoming) {
        list.append(h('div.rkRow', h('span', h('b', `${r.n} requests ${money(r.a)}`), h('em', ago(r.t))),
          h('div.ctActs',
            btn('Pay', money(r.a), () => said(pay.send(r.from, r.a, r.id), `Sent ${money(r.a)} to ${r.n}`), false, 'gold'),
            btn('Decline', '', () => { pay.decline(r.id); api.rerender(); }, false, 'red'))));
      }
    }
    // pick a player and an amount
    const ppl = pay.people();
    if (who && !ppl.some((p) => p.uid === who)) who = '';
    list.append(h('h4.rkH', pay.wire ? 'Players online and friends' : 'Players online'));
    if (!ppl.length) list.append(h('p.rkNote', 'Nobody else is online right now.'));
    else list.append(h('div.ctPeople', ppl.map((p) => h('button.ctWho', { cls: p.uid === who ? 'on' : '', onclick: () => { who = p.uid; api.rerender(); } }, p.name, p.off ? h('em', ' (offline)') : null))));
    const box = h('input.ctAmt', { type: 'number', min: '1', max: String(pay.MAX), step: '1', inputmode: 'numeric', placeholder: 'Amount', value: amt, 'aria-label': 'Amount in dollars', oninput: (e) => { amt = e.target.value; } });
    const chip = (n) => h('button.ctChip', { onclick: () => { amt = String(n); box.value = amt; } }, money(n));
    const val = () => Math.floor(+amt || 0);
    const name = ppl.find((p) => p.uid === who)?.name || '';
    const go = (f, ok) => () => {
      if (!who) return api.note('Pick a player first', true);
      const n = val(), e = f(who, n);
      if (!e) amt = '';
      said(e, ok.replace('$', money(n)));
    };
    list.append(h('div.rkCard',
      h('div.ctAmtRow', h('span', '$'), box),
      h('div.ctChips', [100, 500, 1000, 5000, 10000].map(chip)),
      h('div.rkActs',
        btn(name ? `Send to ${name}` : 'Send', 'From your bank', go(pay.send, `Sent $ to ${name}`), !who, 'gold'),
        btn(name ? `Request from ${name}` : 'Request', 'They can pay or decline', go(pay.request, `Asked ${name} for $`), !who)),
      h('p.rkNote', `Up to ${money(pay.MAX)} a transfer. It goes straight to their bank.${pay.wire ? ` You've sent ${money(pay.sentToday())} of the ${money(pay.DAY_MAX)} a day you can send.` : ''}`)));
    // on the way, and what you asked for
    const out = pay.pending();
    if (out.length || pay.asked.length) {
      list.append(h('h4.rkH', 'Activity'));
      for (const o of out) list.append(h('div.rkRow', h('span', h('b', `${money(o.a)} to ${o.n}`), h('em', 'Sending...'))));
      for (const r of pay.asked) list.append(h('div.rkRow', h('span', h('b', `You asked ${r.n} for ${money(r.a)}`), h('em', ago(r.t))), h('em', r.s === 'paid' ? 'Paid' : r.s === 'no' ? 'Declined' : 'Waiting')));
    }
    page.append(h('footer.rkFoot', 'Cash Tapp · transfers between Quad Cities bank accounts'));
    el.append(page);
    return { dispose() { pay.setListener(null); } };
  },
});
