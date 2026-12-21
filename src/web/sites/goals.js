// The Goals app (phone home screen, online only): the goals ladder from src/ladder.js, the next step at the top, each
// goal with how to do it and its reward. Nothing pops up when one is done: the banner and feed line are enough.
// Built from the site kit (src/web/kit.js).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as L from '../../ladder.js';
import { STORY } from '../../story/mode.js';

if (!STORY) registerSite({
  id: 'goals', name: 'Goals', url: 'goals.quadcity.gov', color: '#f2a516', icon: '🏁', group: 'Other',
  render(el) {
    const rows = L.list(), done = rows.filter((r) => r.done).length, nx = L.next(), cur = rows.find((x) => !x.done);
    const left = rows.filter((r) => !r.done).reduce((n, r) => n + r.reward, 0);
    const page = K.sitePage({ accent: '#f2a516', accentFg: '#101318', bg: '#101318', head: 'transparent', logoFont: "400 34px/1 'Pricedown Bl', Impact, sans-serif" }, 'gl');
    page.append(
      K.siteHead({ logo: 'GOALS', tag: `${done} of ${rows.length} done`, extra: K.bar(done / rows.length) }),
      K.body(
        nx ? K.card(h('small.wkKicker', 'NEXT STEP'), h('b.wkBig', nx.text), K.note(nx.how), h('em.wkGood', `+${money(nx.reward)}`))
          : K.card(h('small.wkKicker', 'ALL DONE'), h('b.wkBig', 'Every goal is done'), K.note('You know the town now. The rest is up to you.')),
        K.list(...rows.map((r) => K.row(r.text,
          r.done ? '' : h('span', h('em', r.how), r.prog ? K.bar(r.prog[0] / r.prog[1], `${r.prog[0]} / ${r.prog[1]}`) : null),
          r.done ? 'Paid' : money(r.reward),
          { lead: h('span.glChk', r.done ? '✓' : ''), cls: r.done ? 'done' : r === cur ? 'cur' : '' }))),
        left ? K.foot(`${money(left)} in rewards left. Rewards go into your cash.`) : null));
    el.append(page);
  },
});
