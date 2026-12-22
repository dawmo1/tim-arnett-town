// RiverFind, the browser's home page: a search box, your sites at the top (the ones on your home screen, then the ones
// you opened last, then popular ones to fill the row), and every website in sections. What each site is called and
// what the search knows it by: src/web/pins.js INFO.
import { SITES } from './registry.js';
import { h } from './dom.js';
import { STORY } from '../story/mode.js';
import { INFO, SECTIONS, POPULAR, pins, isPinned, recent, sectionOf, short } from './pins.js';
import { pending } from './pending.js';
import { siteIcon, siteBg } from './icons.js';

const WAVE = '<path d="M0 7 Q10 0 20 7 T40 7 T60 7 T80 7 T100 7 T120 7" fill="none" stroke="currentColor" stroke-width="3"/>';
const count = (id) => { const n = pending(id); return n ? h('i.rf-n', { 'aria-label': `${n} waiting` }, n > 99 ? '99+' : n) : null; };
const words = (s) => `${s.name} ${s.url} ${short(s)} ${INFO[s.id]?.[2] || ''} ${INFO[s.id]?.[3] || ''} ${SECTIONS.find((x) => x[0] === sectionOf(s))?.[1] || ''}`.toLowerCase();
// how well a site answers a search: its name first, then anything it's known by (every word typed has to be there)
function score(s, q) {
  const n = `${short(s)} ${s.name}`.toLowerCase(), w = words(s), parts = q.split(/\s+/);
  if (!parts.every((p) => w.includes(p))) return 0;
  return n.startsWith(q) ? 4 : n.includes(q) ? 3 : new RegExp(`\\b${q.replace(/[^\w ]/g, '.')}`).test(w) ? 2 : 1;
}

// el: the page; go(id): open a site; legacy: extra tiles [{ id, name, url, color, icon, open }]; side: the sidebar cards
export function riverFind(el, { go, legacy = [], side = [] }) {
  el.classList.add('rf');
  const all = [...SITES, ...legacy], open = (s) => (s.open ? s.open() : go(s.id));
  const search = h('input.rf-q', { type: 'search', placeholder: 'Search the Quad Cities web', spellcheck: 'false', 'aria-label': 'Search' });
  const out = h('div.rf-groups');
  const tile = (s) => h('button.rf-tile', { style: { '--c': s.color || '#456' }, onclick: () => open(s) },
    h('span.rf-ico', { style: { background: siteBg(s) }, html: siteIcon(s) }), h('b', s.name), h('small', INFO[s.id]?.[2] || s.url), count(s.id), STORY && s.adult ? h('i.rf-18', '18+') : null);
  const chip = (s) => h('button.rf-fav', { onclick: () => open(s), title: s.name },
    h('span.rf-favI', { style: { background: siteBg(s) } }, h('span.rf-gl', { html: siteIcon(s) }), count(s.id), isPinned(s.id) ? h('i.rf-pin', { 'aria-label': 'On your home screen' }, '★') : null), h('b', short(s)));
  const mine = () => {
    const ids = [...new Set([...pins().map((p) => p.id), ...recent(), ...POPULAR])], list = ids.map((id) => all.find((s) => s.id === id)).filter((s) => s && !(STORY && s.adult));
    return list.slice(0, 8);
  };
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    out.replaceChildren();
    if (q) {
      const hits = all.map((s) => [score(s, q), s]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
      out.append(hits.length ? h('section.rf-group', h('h2', `${hits.length} result${hits.length === 1 ? '' : 's'}`), h('div.rf-tiles', hits.map(tile))) : h('p.rf-none', `No results for "${search.value}". Try "bank" or "news".`));
      return;
    }
    out.append(h('section.rf-group.rf-mine', h('h2', 'Your sites'), h('div.rf-favs', mine().map(chip))));
    for (const [k, name] of SECTIONS) {
      const L = all.filter((s) => sectionOf(s) === k);
      if (L.length) out.append(h('section.rf-group', h('h2', name), h('div.rf-tiles', L.sort((a, b) => order(a) - order(b)).map(tile))));
    }
  };
  const order = (s) => { const i = Object.keys(INFO).indexOf(s.id); return i < 0 ? 999 : i; };
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter' && search.value.trim()) out.querySelector('.rf-tile')?.click(); });
  el.append(
    h('header.rf-head',
      h('div.rf-logo', h('span', 'river'), h('em', 'find'), h('svg', { viewBox: '0 0 120 14', 'aria-hidden': 'true', html: WAVE })),
      h('div.rf-search', search, h('button.rf-go', { onclick: () => { if (search.value.trim()) out.querySelector('.rf-tile')?.click(); else search.focus(); } }, 'Find'))),
    h('div.rf-body', out, h('aside.rf-side', side)));
  draw();
  return { first: () => out.querySelector('.rf-fav, .rf-tile') };
}
