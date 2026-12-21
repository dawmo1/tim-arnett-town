// Loose Ends (a tile in the browser's Money and Services): the contracts board. Put money on another online
// player's head; whoever kills them collects it. The rules and the network side are in src/bounty.js; this is only the page.
// Built from the site kit (src/web/kit.js).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as bt from '../../bounty.js';
import { fmtDist } from '../../util.js';

let tab = 'open', who = '', amt = '', busy = false; // (kept across redraws: a contract going up mustn't wipe what you were typing)
const left = (ms) => { const hr = Math.floor(ms / 3600000); return hr >= 1 ? `${hr} h left` : `${Math.max(1, Math.ceil(ms / 60000))} min left`; };

registerSite({
  id: 'looseends', name: 'Loose Ends', url: 'www.looseends.qc', color: '#c62828', icon: '💀', group: 'Money and Services',
  render(el, api) {
    bt.setListener(() => { if (!busy) api.rerender(); });
    const page = K.sitePage({ accent: '#e5484d', accentFg: '#fff', bg: '#120d0f', card: '#1d1316', line: '#3a2328', head: 'linear-gradient(115deg, #141012 0%, #22121a 60%, #4a0f14 100%)' }, 'le');
    page.append(K.siteHead({ logo: 'LOOSE ENDS', tag: 'Discreet classifieds. No names, no questions.', api }));
    const done = () => { el.append(page); return { dispose() { bt.setListener(null); } }; };
    const list = K.body();
    if (!bt.online()) { list.append(K.empty('Offline', 'Loose Ends only works when you play online.')); page.append(list); return done(); }
    if (!bt.available()) { list.append(K.empty('Closed', 'Contracts are unavailable right now. Nothing has been charged.')); page.append(list); return done(); }
    const all = bt.contracts(), mine = all.filter((c) => c.mine > 0), meUp = all.find((c) => c.me);
    page.append(K.tabs([['open', `Open contracts (${all.length})`], ['place', 'Place a contract'], ['mine', `Yours (${mine.length})`]], tab, (id) => { tab = id; api.rerender(); }), list);
    if (meUp) list.append(K.warn(`There's a ${money(meUp.a)} contract on your head.`, `Whoever kills you collects it. Stay alive ${Math.ceil(bt.survivedLeft() / 60000)} more minute${Math.ceil(bt.survivedLeft() / 60000) === 1 ? '' : 's'} and it's yours.`));
    const row = (c) => K.row(c.me ? `${c.n} (you)` : c.n,
      [c.on ? (c.dist !== null && !c.me ? `${fmtDist(c.dist)} away` : 'Online') : 'Offline', left(c.left), c.mine ? `you put in ${money(c.mine)}` : ''].filter(Boolean).join(' · '),
      h('strong.leAmt', money(c.a)), { cls: c.me ? 'you' : '' });

    if (tab === 'open') {
      if (!bt.ready()) list.append(K.note('Loading the board...'));
      else if (!all.length) list.append(K.empty('No open contracts right now', 'The town is quiet.'));
      else list.append(K.list(...all.map(row)));
      list.append(K.note(`Kill the target to collect. The money goes straight to your bank. Contracts you put up yourself can't be collected by you. Unclaimed contracts are refunded after ${bt.TTL / 3600000} hours.`));
    } else if (tab === 'place') {
      const ppl = bt.people();
      if (who && !ppl.some((p) => p.uid === who)) who = '';
      list.append(K.heading('Pick a target'));
      if (!ppl.length) list.append(K.empty('Nobody else is online right now'));
      else list.append(K.chips(ppl.map((p) => ({ id: p.uid, label: p.name, sub: p.a ? bt.short(p.a) : '' })), who, (id) => { who = id; api.rerender(); }));
      const box = K.input({ type: 'number', min: String(bt.MIN), max: String(bt.MAX), step: '100', inputmode: 'numeric', placeholder: 'Amount', value: amt, 'aria-label': 'Amount in dollars', oninput: (e) => { amt = e.target.value; } });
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
      list.append(K.card(
        K.field('Amount ($)', box),
        K.chips([1000, 5000, 10000, 25000, 50000, 100000].map((n) => ({ id: String(n), label: money(n) })), String(amt), (id) => { amt = id; box.value = amt; api.rerender(); }),
        K.actions(K.btn(name ? `Put it on ${name}` : 'Place the contract', { sub: 'Paid from your bank, then cash', on: go, off: !who, kind: 'gold' })),
        K.note(`${money(bt.MIN)} to ${money(bt.MAX)} a contract, up to ${money(bt.CAP)} on one head. Anyone can add to a contract. Nobody is told who paid.`)));
    } else {
      if (!mine.length) list.append(K.empty("You haven't put money on anyone."));
      else list.append(K.list(...mine.map(row)));
      if (mine.length) list.append(K.note(`If nobody collects in ${bt.TTL / 3600000} hours, your money comes back to your bank.`));
    }
    page.append(K.foot('Loose Ends · we never met'));
    return done();
  },
});
