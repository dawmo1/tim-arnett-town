// Loose Ends (a tile in the browser's Money and Services): the contracts board. Put money on another online
// player's head; whoever kills them collects it. The rules and the network side are in src/bounty.js; this is only the page.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as bt from '../../bounty.js';
import { fmtDist } from '../../util.js';

let tab = 'open', who = '', amt = '', busy = false; // (kept across redraws: a contract going up mustn't wipe what you were typing)
const left = (ms) => { const hr = Math.floor(ms / 3600000); return hr >= 1 ? `${hr} h left` : `${Math.max(1, Math.ceil(ms / 60000))} min left`; };

registerSite({
  id: 'looseends', name: 'Loose Ends', url: 'www.looseends.qc', color: '#c62828', icon: '💀', group: 'Money and Services',
  render(el, api) {
    bt.setListener(() => { if (!busy) api.rerender(); });
    const page = h('div.rk.le');
    const btn = (label, sub, on, off = false, cls = '') => h('button.rkBtn', { cls: cls + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', 'LOOSE ENDS'), h('span.rkTag', 'Discreet classifieds. No names, no questions.')),
      h('div.rkStats', h('span', h('small', 'Bank'), money(api.bank())), h('span', h('small', 'Cash'), money(api.cash())))));
    const done = () => { el.append(page); return { dispose() { bt.setListener(null); } }; };
    const list = h('div.rkList');
    if (!bt.online()) { list.append(h('p.rkNote', 'Loose Ends only works when you play online.')); page.append(list); return done(); }
    if (!bt.available()) { list.append(h('p.rkNote', 'Contracts are unavailable right now. Nothing has been charged.')); page.append(list); return done(); }
    const all = bt.contracts(), mine = all.filter((c) => c.mine > 0), meUp = all.find((c) => c.me);
    const tabs = h('nav.rkTabs');
    for (const [id, label] of [['open', `Open contracts (${all.length})`], ['place', 'Place a contract'], ['mine', `Yours (${mine.length})`]]) {
      tabs.append(h('button', { cls: tab === id ? 'on' : '', onclick: () => { tab = id; api.rerender(); } }, label));
    }
    page.append(tabs, list);
    if (meUp) list.append(h('div.leWarn', h('b', `There's a ${money(meUp.a)} contract on your head.`), h('span', `Whoever kills you collects it. Stay alive ${Math.ceil(bt.survivedLeft() / 60000)} more minute${Math.ceil(bt.survivedLeft() / 60000) === 1 ? '' : 's'} and it's yours.`)));
    const row = (c) => h('div.rkRow.leRow', { cls: c.me ? 'you' : '' },
      h('span', h('b', c.me ? `${c.n} (you)` : c.n), h('em', [c.on ? (c.dist !== null && !c.me ? `${fmtDist(c.dist)} away` : 'Online') : 'Offline', left(c.left), c.mine ? `you put in ${money(c.mine)}` : ''].filter(Boolean).join(' · '))),
      h('strong.leAmt', money(c.a)));

    if (tab === 'open') {
      if (!bt.ready()) list.append(h('p.rkNote', 'Loading the board...'));
      else if (!all.length) list.append(h('p.rkNote', 'No open contracts right now. The town is quiet.'));
      else for (const c of all) list.append(row(c));
      list.append(h('p.rkNote', `Kill the target to collect. The money goes straight to your bank. Contracts you put up yourself can't be collected by you. Unclaimed contracts are refunded after ${bt.TTL / 3600000} hours.`));
    } else if (tab === 'place') {
      const ppl = bt.people();
      if (who && !ppl.some((p) => p.uid === who)) who = '';
      list.append(h('h4.rkH', 'Pick a target'));
      if (!ppl.length) list.append(h('p.rkNote', 'Nobody else is online right now.'));
      else list.append(h('div.ctPeople', ppl.map((p) => h('button.ctWho', { cls: p.uid === who ? 'on' : '', onclick: () => { who = p.uid; api.rerender(); } }, p.name, p.a ? h('em.leOn', ` ${bt.short(p.a)}`) : null))));
      const box = h('input.ctAmt', { type: 'number', min: String(bt.MIN), max: String(bt.MAX), step: '100', inputmode: 'numeric', placeholder: 'Amount', value: amt, 'aria-label': 'Amount in dollars', oninput: (e) => { amt = e.target.value; } });
      const chip = (n) => h('button.ctChip', { onclick: () => { amt = String(n); box.value = amt; } }, money(n));
      const name = ppl.find((p) => p.uid === who)?.name || '';
      const go = async () => {
        if (!who) return api.note('Pick a target first', true);
        if (busy) return;
        const n = Math.floor(+amt || 0), nm = name;
        busy = true; api.note('Posting the contract...');
        const e = await bt.place(who, n);
        busy = false;
        if (e) { api.note(e, true); api.rerender(); return; }
        amt = ''; tab = 'mine';
        api.note(`${money(n)} on ${nm}. It's on the board.`);
        api.rerender();
      };
      list.append(h('div.rkCard',
        h('div.ctAmtRow', h('span', '$'), box),
        h('div.ctChips', [1000, 5000, 10000, 25000, 50000, 100000].map(chip)),
        h('div.rkActs', btn(name ? `Put it on ${name}` : 'Place the contract', 'Paid from your bank, then cash', go, !who, 'gold')),
        h('p.rkNote', `${money(bt.MIN)} to ${money(bt.MAX)} a contract, up to ${money(bt.CAP)} on one head. Anyone can add to a contract. Nobody is told who paid.`)));
    } else {
      if (!mine.length) list.append(h('p.rkNote', "You haven't put money on anyone."));
      for (const c of mine) list.append(row(c));
      if (mine.length) list.append(h('p.rkNote', `If nobody collects in ${bt.TTL / 3600000} hours, your money comes back to your bank.`));
    }
    page.append(h('footer.rkFoot', 'Loose Ends · we never met'));
    return done();
  },
});
