// Spudify (www.spudify.fm): the streaming site for beats made in Cornfield Loops. New releases, the top tracks, artist
// pages, your own music and earnings, a player bar. A listen by another player (an account) that plays 20 s pays the
// artist $5 into the bank, once a day per track per listener, at most $500 a day per artist (src/beats.js; the rules
// check it all). Online only.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import * as S from '../../beatsynth.js';
import * as B from '../../beats.js';
import { isOpen } from '../browser.js';
import { STORY } from '../../story/mode.js';
import { musicStyle } from './musicstyle.js';

const COVERS = [['#7b2ff7', '#f15a24'], ['#00b4d8', '#7209b7'], ['#ff006e', '#ffbe0b'], ['#06d6a0', '#118ab2'], ['#ef476f', '#3a0ca3'], ['#f77f00', '#d62828'], ['#2ec4b6', '#011627'], ['#8338ec', '#3a86ff']];
const KIT_ICON = ['♛', '♜', '♣', '☾', '◆'];
const hashOf = (s) => { let x = 7; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
const cover = (tr) => { const [a, b] = COVERS[hashOf(tr.id) % COVERS.length]; return h('span.spCover', { style: { background: `linear-gradient(${hashOf(tr.ti) % 360}deg, ${a}, ${b})` } }, KIT_ICON[tr.k] || '♪'); };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };

// what's loaded (kept across redraws; refetched after 30 s or on a refresh)
const cache = new Map(); // key -> { t, v, p (promise) }
function load(key, fn, api, force = false) {
  const c = cache.get(key);
  if (c && !force && (c.p || Date.now() - c.t < 30000)) return c.v;
  const p = fn().then((v) => { cache.set(key, { t: Date.now(), v }); api.rerender(); }, () => { cache.set(key, { t: Date.now(), v: c?.v ?? null, err: true }); api.rerender(); });
  cache.set(key, { t: c?.t || 0, v: c?.v, p });
  return c?.v;
}
const bust = () => cache.clear();

// ---------- the player ----------
let np = null, tick = 0, lastT = 0, rr = null;
function play(tr, api) {
  rr = () => api.rerender();
  if (np && np.tr.id === tr.id && S.playingTag() === 'sp') { stop(); rr(); return; }
  S.play(tr, { song: true, tag: 'sp', onEnd: () => { const t = np; stop(); if (t) { t.done = true; np = t; } rr?.(); } });
  const why = B.startListen(tr);
  np = { tr, len: S.songSec(tr.bpm), why, done: false };
  lastT = performance.now();
  clearInterval(tick); tick = setInterval(step, 250);
  api.rerender();
}
function stop() { if (S.playingTag() === 'sp') S.stop(); clearInterval(tick); B.stopListen(); np = null; }
async function step() {
  if (!isOpen()) { stop(); return; }
  const t = performance.now(), dt = Math.min(1, (t - lastT) / 1000); lastT = t;
  if (!np || S.playingTag() !== 'sp') return;
  const el = document.querySelector('.sp .spNow');
  if (el) {
    const pos = S.position();
    el.querySelector('.wkBar i').style.width = `${Math.min(100, (pos / np.len) * 100)}%`;
    el.querySelector('.spTime').textContent = `${mmss(pos)} / ${mmss(np.len)}`;
    for (const i of el.querySelectorAll('.spEq i')) i.style.height = `${20 + Math.random() * 80}%`;
    const L = B.listen(), st = el.querySelector('.spState');
    if (L && st) st.textContent = stateText(L);
  }
  if (document.visibilityState !== 'visible') return;
  const r = await B.addListen(dt);
  if (r) { if (r.state === 'paid') bust(); rr?.(); }
}
function stateText(L) {
  if (!L) return '';
  if (L.state === 'paid') return `Listen counted: ${L.n} got $${B.PAY}`;
  if (L.state === 'free') return `Not a paid listen (${L.why})`;
  return L.secs >= B.LISTEN_SECS ? 'Counting your listen…' : `Pays ${L.n} $${B.PAY} after ${Math.ceil(B.LISTEN_SECS - L.secs)} s`;
}

let tab = 'home';
if (!STORY) registerSite({
  id: 'spudify', name: 'Spudify', url: 'www.spudify.fm', color: '#9b5de5', icon: '🥔', group: 'Media and News',
  render(el, api) {
    musicStyle();
    rr = () => api.rerender();
    const arg = typeof api.arg === 'string' ? api.arg : '';
    if (arg === 'me') tab = 'me'; else if (arg.startsWith('artist:')) tab = arg;
    const page = K.sitePage({ accent: '#c77dff', accentFg: '#1a0f24', bg: '#110a18', head: '#1a0f24', card: '#1e1429', line: '#3b2a52', fg: '#f4ecff', muted: '#a998c2' }, 'sp');
    page.append(K.siteHead({ logo: h('span.spLogo', h('i'), 'Spudify'), tag: 'Beats from the Quad Cities', api }));
    if (!B.online()) { page.append(K.body(K.empty('Spudify only works online', 'Play Online to hear what everyone is making.'))); el.append(page); return; }
    page.append(K.tabs([['home', 'New releases'], ['top', 'Top tracks'], ['me', 'Your music']], tab.startsWith('artist:') ? '' : tab, (id) => { tab = id; api.go('spudify'); }));
    const bod = K.body();
    const row = (tr, i) => {
      const mine = tr.u === B.myUid(), on = np && np.tr.id === tr.id;
      return K.row(tr.ti, h('span.spMeta',
        h('button.spLink', { type: 'button', onclick: (e) => { e.stopPropagation(); tab = 'artist:' + tr.u; api.go('spudify', 'artist:' + tr.u); } }, tr.n),
        h('span', `${tr.pl.toLocaleString('en-US')} paid listen${tr.pl === 1 ? '' : 's'}`), h('span', `${tr.bpm} BPM · ${S.KITS[tr.k]?.name}`), h('span', ago(tr.t)),
        mine ? h('button.spLink', { type: 'button', onclick: async (e) => { e.stopPropagation(); const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'press again to delete'; return; } const er = await B.remove(tr.id); api.note(er || 'Taken down', !!er); bust(); api.rerender(); } }, 'delete')
          : h('button.spLink', { type: 'button', onclick: async (e) => { e.stopPropagation(); const er = await B.report(tr.id, 'Reported from Spudify'); api.note(er || 'Reported. Thanks: an admin will look.', !!er); } }, 'report')),
      h('button.spBtn', { type: 'button', 'aria-label': on ? 'Stop' : 'Play', onclick: () => play(tr, api) }, on && S.playingTag() === 'sp' ? '❚❚' : '▶'),
      { lead: h('span', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, i !== undefined ? h('b', { style: { width: '20px', textAlign: 'right', color: 'var(--wk-muted)' } }, String(i + 1)) : null, cover(tr)), cls: 'spRow' + (on ? ' on' : '') });
    };
    const tracks = (l, numbered) => (l === undefined ? K.note('Loading…') : !l || !l.length ? K.empty('No tracks yet', 'Make one in Cornfield Loops and post it here.') : K.list(...l.map((t, i) => row(t, numbered ? i : undefined))));
    if (!B.isAccount()) bod.append(K.warn('Guests can listen, but their plays don\'t pay artists', 'Make an account (Character > Account) to post your own beats and to pay the artists you play.'));
    if (tab === 'home') {
      bod.append(h('div.spHero', h('small', 'SPUDIFY FOR ARTISTS'), h('b', `Make a beat. Get paid $${B.PAY} a listen.`), h('span', `Every other player who plays your track for ${B.LISTEN_SECS} seconds pays you $${B.PAY}, once a day, up to ${money(B.DAY_CAP)} a day.`)),
        K.actions(K.btn('Open Cornfield Loops', { sub: 'The beat studio', on: () => api.go('cornloops') }), K.btn('Refresh', { kind: 'secondary', on: () => { bust(); api.rerender(); } })),
        K.heading('New releases'), tracks(load('new', () => B.newest(40), api)));
    } else if (tab === 'top') {
      bod.append(K.heading('Top tracks'), tracks(load('top', () => B.top(40), api), true));
    } else if (tab === 'me') {
      const e = load('earn', () => B.earnings(), api);
      bod.append(
        e ? K.card(h('small.wkKicker', 'TODAY'), h('b.wkBig', `${money(e.today * B.PAY)} of ${money(B.DAY_CAP)}`), K.bar(e.today / B.DAY_CAP_LISTENS, `${e.today} / ${B.DAY_CAP_LISTENS} paid listens`),
          K.note(`All time: ${e.all.toLocaleString('en-US')} paid listen${e.all === 1 ? '' : 's'} on ${e.tracks} track${e.tracks === 1 ? '' : 's'} (${money(e.all * B.PAY)}). Pay goes into your bank, even while you're offline: it's banked the next time you play.`))
          : K.note('Loading…'),
        K.actions(K.btn('Make a new beat', { on: () => api.go('cornloops') }), K.btn('Refresh', { kind: 'secondary', on: () => { bust(); api.rerender(); } })),
        K.heading('Your tracks'), tracks(e?.list));
    } else {
      const uid = tab.slice(7), l = load('a:' + uid, () => B.byArtist(uid), api), n = l?.[0]?.n || 'Artist';
      bod.append(h('div.spHero', h('small', 'ARTIST'), h('b', n), h('span', l ? `${l.length} track${l.length === 1 ? '' : 's'} · ${l.reduce((a, t) => a + t.pl, 0).toLocaleString('en-US')} paid listens` : '')), tracks(l));
    }
    page.append(bod);
    if (np) {
      const L = B.listen(), pos = S.position();
      page.append(h('div.spNow', cover(np.tr), h('div', h('b', np.tr.ti), h('small', np.tr.n + ' · ', h('span.spTime', `${mmss(pos)} / ${mmss(np.len)}`)), h('small.spState', { cls: L?.state === 'paid' ? 'spPaid' : '' }, np.done ? 'Finished' : stateText(L))),
        h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, h('span.spEq', [0, 1, 2, 3, 4].map(() => h('i'))), h('button.spBtn', { type: 'button', 'aria-label': 'Play or stop', onclick: () => play(np.tr, api) }, S.playingTag() === 'sp' ? '❚❚' : '▶')),
        K.bar(np.done ? 1 : pos / np.len)));
    }
    el.append(page);
  },
});
