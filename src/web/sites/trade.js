// The Trade app (phone home screen, online only): swap cash and cars with a player standing next to you. trade.js holds
// both sides until each is in. Built from the site kit (src/web/kit.js).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as trade from '../../trade.js';
import { modsText } from '../../carmkt.js';
import { STORY } from '../../story/mode.js';

let amt = '', car = -1, msg = '', bad = false, last = '', drawn = '';
const what = (o) => [o.c ? money(o.c) : '', o.car ? o.car.name : ''].filter(Boolean).join(' + ') || 'Nothing yet';
if (!STORY) registerSite({
  id: 'trade', name: 'Trade', url: 'www.shakeonit.com', color: '#c98a2b', icon: '🤝', group: 'Money and Services',
  render(el, api) {
    const said = (p, ok = '') => Promise.resolve(p).then((e) => { msg = e || ok; bad = !!e; api.rerender(); });
    const page = K.sitePage({ accent: '#e0a040', accentFg: '#1b1305', bg: '#15120d', head: 'linear-gradient(135deg,#c98a2b,#4a2f0c)' }, 'td'), b = K.body(), t = trade.current();
    page.append(K.siteHead({ logo: 'SHAKE ON IT', tag: 'Trade cash and cars, face to face', api }), b);
    if (msg) b.append(bad ? K.warn(msg) : K.note(msg));
    if ((t?.id || '') !== last) { last = t?.id || ''; amt = ''; car = -1; }
    const key = () => JSON.stringify([trade.current(), trade.near().map((p) => p.uid), trade.available()]);
    drawn = key();
    if (!trade.available()) b.append(K.empty('Trades are closed', 'They need the online server. Try again in a minute.'));
    else if (!t) {
      const ppl = trade.near();
      b.append(K.heading('Players next to you'));
      if (!ppl.length) b.append(K.empty('Nobody is close enough', 'Stand next to another player, then open a trade with them.'));
      else b.append(K.list(...ppl.map((p) => K.row(p.name, 'Right here', K.btn('Trade', { on: () => said(trade.start(p.uid), `Asked ${p.name}. Put your side on the table.`) })))));
      b.append(K.note(`Up to ${money(trade.CASH_MAX)} and one car each. Both sides are held until each of you has paid in, so nobody can take your things and run.`));
    } else {
      b.append(K.card(K.heading(`Trading with ${t.with}`),
        K.list(K.row('You give', t.mine.car ? modsText(t.mine.car) : '', what(t.mine)), K.row('You get', t.theirs.car ? modsText(t.theirs.car) : '', what(t.theirs))),
        K.note(t.paying ? 'Both of you said yes. Swapping...' : t.yes ? `Waiting for ${t.with} to say yes.` : t.theirYes ? `${t.with} said yes to this.` : 'Either side can change their offer until you both say yes.')));
      if (!t.paying) {
        const box = K.input({ type: 'number', min: '0', max: String(trade.CASH_MAX), step: '1', inputmode: 'numeric', placeholder: '0', value: amt, 'aria-label': 'Cash you put in', oninput: (e) => { amt = e.target.value; } });
        const rows = trade.cars().filter((c) => !c.ok || c.i === car);
        const pick = h('select.wkInput', { 'aria-label': 'Car you put in', onchange: (e) => { car = +e.target.value; } }, h('option', { value: '-1' }, 'No car'), rows.map((c) => h('option', { value: String(c.i) }, c.name)));
        pick.value = String(car);
        b.append(K.card(K.heading('Your side'), K.field('Cash', box), K.field('Car', pick),
          K.actions(K.btn('Put it on the table', { kind: 'secondary', on: () => said(trade.offer(amt, car), 'On the table.') }),
            K.btn(t.yes ? 'You said yes' : 'Say yes to this trade', { off: t.yes || t.empty, on: () => said(trade.agree()) }),
            K.btn('Walk away', { kind: 'danger', on: () => said(trade.cancel()) }))));
      }
    }
    page.append(K.foot('Shake On It · every deal in the Quad Cities ends with a handshake'));
    el.append(page);
    // (redrawn only when something changed and nobody is typing)
    const again = () => { if (key() !== drawn && !(document.activeElement && el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName))) api.rerender(); };
    trade.setListener(() => { if (key() !== drawn) api.rerender(); });
    const iv = setInterval(again, 1000);
    return { dispose() { clearInterval(iv); trade.setListener(null); } };
  },
});
