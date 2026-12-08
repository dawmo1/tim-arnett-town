// The Quad City Tattler: the local rag. Its front page is what happened around you (phone.js logs crimes, crashes,
// robberies and deaths as they happen), padded out with filler; every story opens a full article.
import { registerSite } from '../registry.js';
import { h, seeded } from '../dom.js';
import { news, FILLER, headline } from '../../phone.js';
import { clockText } from '../../daynight.js';

const BYLINES = ['Barb Kowalski', 'Doug "Scoop" Pfeiffer', 'Staff Intern (Unpaid)', 'Linda from Accounting', 'Rusty Van Dyke', 'An Anonymous Barge Captain'];
const QUOTES = ['"I heard a noise and then I heard another noise," said one neighbor.', '"This never happens here. Well, it happens. But not on Tuesdays," a witness said.', '"I\'m just glad nobody touched my truck," said a man who asked us to mention his truck.', '"Mayor Arnett is aware," said a spokesperson for Mayor Arnett, who was not aware.', 'Police asked anyone with information to "please call, we are so bored."', '"My dog saw the whole thing," one resident offered. The dog declined to comment.'];
const PARAS = ['Authorities arrived on the scene shortly after, or at least within the same business day.', 'The incident is the latest in a string of events that locals describe as "very Quad Cities."', 'Traffic on the nearby bridge was reportedly unaffected, mostly because it was already stuck.', 'A GoFundMe has been started. It is for the reporter\'s car, which was towed while writing this story.', 'Experts say incidents like this are up this year, citing "vibes."', 'The Tattler reached out to the police department, which put us on hold and played the same three seconds of jazz for an hour.'];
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
    h('p.tt-lede', s.live ? `${s.area.toUpperCase()} — ${pick(['Residents were left shaken', 'Locals were left mildly inconvenienced', 'Neighbors were left with questions'])} after what police are calling "an incident" earlier today.` : 'QUAD CITIES — In a development nobody asked for, the story continues.'),
    h('p', pick(QUOTES)), h('p', pick(PARAS)), h('p', pick(PARAS.filter((x) => x))), h('p', pick(QUOTES)),
    h('p.tt-end', 'Comments (0): Comments have been disabled after Uncle Dale found them.')));
}
registerSite({
  id: 'tattler', name: 'Quad City Tattler', url: 'www.quadcitytattler.com', color: '#7a1f1f', icon: '📰', group: 'Media and News',
  side(api) {
    const list = stories().slice(0, 4);
    return h('div', h('h3', 'Quad City Tattler'), h('ul.tt-sidelist', list.map((s) => h('li', h('a', { href: '#', onclick: (e) => { e.preventDefault(); api.go('tattler', s); } }, s.title)))));
  },
  render(el, api) {
    el.classList.add('tt');
    el.append(h('header.tt-mast', h('div.tt-top', h('span', 'Est. 1857 (allegedly)'), h('span', `Today · ${clockText()}`), h('span', '25¢ · Free if you steal it')),
      h('h1', { onclick: () => api.go('tattler') }, 'The Quad City Tattler'),
      h('nav', ['Local', 'Crime', 'River', 'Sports', 'Corn', 'Opinion'].map((t) => h('span', t)))));
    if (api.arg && api.arg.title) return article(el, api, api.arg);
    const list = stories(), lead = list[0];
    const open = (s) => (e) => { e.preventDefault(); api.go('tattler', s); };
    el.append(h('div.tt-front',
      h('a.tt-lead', { href: '#', onclick: open(lead) }, photo(lead, true), h('div', h('p.tt-kicker', lead.live ? `${lead.area} · ${lead.time}` : 'Top story'), h('h2', lead.title), h('p', 'Full story inside. Eyewitnesses, blurry details and a quote from a man with a truck.'))),
      h('div.tt-grid', list.slice(1).map((s) => h('a.tt-card', { href: '#', onclick: open(s) }, photo(s), h('p.tt-kicker', s.live ? `${s.area} · ${s.time}` : 'In other news'), h('h3', s.title)))),
      h('aside.tt-aside', h('h3', 'Most read'), h('ol', ['Is The Bridge Open? (No.)', 'Ten Barges That Changed My Life', 'Local Corn: Too Tall?', 'Mayor Arnett\'s Hair: An Investigation'].map((t) => h('li', t))),
        h('div.tt-ad', { onclick: () => api.go('dale') }, h('b', 'THEY DON\'T WANT YOU TO KNOW'), h('p', 'One weird trick the Skybridge is hiding. Click here.')),
        h('div.tt-ad.b', { onclick: () => api.go('bridge') }, h('b', 'Stuck on the bridge?'), h('p', 'Check before you go: isthebridgeopen.com')))));
  },
});
