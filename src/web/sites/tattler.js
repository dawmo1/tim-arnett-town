// The Quad City Tattler: the local paper. Its front page is what happened around you (phone.js logs crimes, crashes,
// robberies and deaths as they happen), padded out with filler; every story opens a full article.
import { registerSite } from '../registry.js';
import { h, seeded } from '../dom.js';
import { news, FILLER, headline } from '../../phone.js';
import { clockText } from '../../daynight.js';

const BYLINES = ['Barb Kowalski', 'Doug Pfeiffer', 'Staff reporter', 'Linda Hansen', 'Rusty Van Dyke', 'Mike Novak'];
const QUOTES = ['"I heard shouting, then sirens," said one neighbor.', '"It happened fast," a witness said.', 'Police asked anyone with information to call the non-emergency line.', '"We are reviewing what happened," a city spokesperson said.'];
const PARAS = ['Police arrived shortly after.', 'No further details have been released.', 'Traffic in the area was delayed for a time.', 'The investigation is ongoing.'];
const PICS = { kill: ['#3a1010', '⚠'], gunfire: ['#3b2a10', '💥'], assault: ['#3b1d10', '👊'], carjack: ['#10253b', '🚗'], steal: ['#10253b', '🚗'], military: ['#22301a', '🛡'], robbery: ['#2b1b3b', '💰'], crash: ['#3b2410', '🚧'], death: ['#1b2b3b', '🚑'], drunk: ['#3b3010', '🍺'], wanted: ['#101e3b', '🚓'], copcar: ['#101e3b', '🚓'], hitcop: ['#101e3b', '🚓'], filler: ['#1e3340', '🌊'] };

function stories() {
  const live = news.slice(0, 12).map((e, i) => ({ key: 'n' + e.area + e.time + e.type, title: headline(e) + (e.n > 1 ? ` (x${e.n})` : ''), area: e.area, time: e.time, type: e.type, live: true, i }));
  const fill = FILLER.slice(0, Math.max(3, 8 - live.length)).map((t, i) => ({ key: 'f' + i, title: t, area: 'Quad Cities', time: 'In other news', type: 'filler' }));
  return [...live, ...fill];
}
// a newspaper "photo": a colour field, a skyline and the story's glyph (no image files)
function photo(s, big) {
  const [c, g] = PICS[s.type] || PICS.filler, r = seeded(s.key);
  const sky = Array.from({ length: 9 }, (_, i) => `<rect x="${i * 12}" y="${30 - r() * 18}" width="${8 + r() * 5}" height="40" />`).join('');
  return h('div.tt-photo' + (big ? '.big' : ''), { style: { background: `linear-gradient(160deg, ${c}, #0b0d10)` } },
    h('svg', { viewBox: '0 0 110 50', preserveAspectRatio: 'none', 'aria-hidden': 'true', html: `<g fill="rgba(0,0,0,.45)">${sky}</g><path d="M0 46 Q27 42 55 46 T110 46 V50 H0Z" fill="rgba(80,140,190,.35)"/>` }),
    h('span', g));
}
function article(el, api, s) {
  const r = seeded(s.key);
  const pick = (a) => a[Math.floor(r() * a.length)];
  el.append(h('article.tt-art',
    h('a.tt-back', { href: '#', onclick: (e) => { e.preventDefault(); api.back(); } }, '‹ Front page'),
    h('p.tt-kicker', s.live ? `${s.area} · Breaking` : 'In other news'),
    h('h1', s.title), h('p.tt-by', `By ${pick(BYLINES)} · ${s.time}`),
    photo(s, true),
    h('p.tt-lede', s.live ? `${s.area.toUpperCase()} — Police are looking into an incident earlier today.` : 'QUAD CITIES — More details as they become available.'),
    h('p', pick(QUOTES)), h('p', pick(PARAS))));
}
registerSite({
  id: 'tattler', name: 'Quad City Tattler', url: 'www.quadcitytattler.com', color: '#7a1f1f', icon: '📰', group: 'Media and News',
  side(api) {
    const list = stories().slice(0, 4);
    return h('div', h('h3', 'Quad City Tattler'), h('ul.tt-sidelist', list.map((s) => h('li', h('a', { href: '#', onclick: (e) => { e.preventDefault(); api.go('tattler', s); } }, s.title)))));
  },
  render(el, api) {
    el.classList.add('tt');
    el.append(h('header.tt-mast', h('div.tt-top', h('span', 'Est. 1857'), h('span', `Today · ${clockText()}`), h('span', '25¢')),
      h('h1', { onclick: () => api.go('tattler') }, 'The Quad City Tattler'),
      h('nav', ['Local', 'Crime', 'River', 'Sports', 'Business', 'Opinion'].map((t) => h('span', t)))));
    if (api.arg && api.arg.title) return article(el, api, api.arg);
    const list = stories(), lead = list[0];
    const open = (s) => (e) => { e.preventDefault(); api.go('tattler', s); };
    el.append(h('div.tt-front',
      h('a.tt-lead', { href: '#', onclick: open(lead) }, photo(lead, true), h('div', h('p.tt-kicker', lead.live ? `${lead.area} · ${lead.time}` : 'Top story'), h('h2', lead.title), h('p', 'Read the full story.'))),
      h('div.tt-grid', list.slice(1).map((s) => h('a.tt-card', { href: '#', onclick: open(s) }, photo(s), h('p.tt-kicker', s.live ? `${s.area} · ${s.time}` : 'In other news'), h('h3', s.title)))),
      h('aside.tt-aside',
        h('div.tt-ad.b', { onclick: () => api.go('bridge') }, h('b', 'Bridge status'), h('p', 'Check the river bridges before you go: isthebridgeopen.com')))));
  },
});
