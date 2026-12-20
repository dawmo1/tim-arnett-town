// The Goals app (phone home screen, online only): the goals ladder from src/ladder.js, the next step at the top, each
// goal with how to do it and its reward. Nothing pops up when one is done: the banner and feed line are enough.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as L from '../../ladder.js';
import { STORY } from '../../story/mode.js';

if (!STORY) registerSite({
  id: 'goals', name: 'Goals', url: 'goals.quadcity.gov', color: '#f2a516', icon: '🏁', group: 'Other',
  render(el) {
    const rows = L.list(), done = rows.filter((r) => r.done).length, nx = L.next();
    const left = rows.filter((r) => !r.done).reduce((n, r) => n + r.reward, 0);
    const page = h('div.gl',
      h('header.glHead', h('b', 'GOALS'), h('span', `${done} of ${rows.length} done`),
        h('div.glBar', h('i', { style: { width: `${Math.round((done / rows.length) * 100)}%` } }))),
      nx ? h('section.glNext', h('small', 'NEXT STEP'), h('b', nx.text), h('p', nx.how), h('em', `+${money(nx.reward)}`))
        : h('section.glNext.all', h('small', 'ALL DONE'), h('b', 'Every goal is done'), h('p', 'You know the town now. The rest is up to you.')),
      h('ol.glList', rows.map((r) => h('li', { cls: r.done ? 'done' : r === rows.find((x) => !x.done) ? 'cur' : '' },
        h('span.glChk', r.done ? '✓' : ''),
        h('div', h('b', r.text), r.done ? null : h('p', r.how), r.prog ? h('div.glProg', h('i', { style: { width: `${(r.prog[0] / r.prog[1]) * 100}%` } }), h('span', `${r.prog[0]} / ${r.prog[1]}`)) : null),
        h('em', r.done ? 'Paid' : money(r.reward))))),
      left ? h('p.glFoot', `${money(left)} in rewards left. Rewards go into your cash.`) : null);
    el.append(page);
  },
});
