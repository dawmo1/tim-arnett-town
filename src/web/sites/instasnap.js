// Instasnap (phone home-screen app, and a tile in the browser): the photo feed. Everyone / Following, a profile per
// player (their posts, followers, Follow), a post page with likes and comments, and New post (the in-game camera,
// src/snap.js, which also holds all the data calls). Online only.
import { registerSite } from '../registry.js';
import { h } from '../dom.js';
import * as S from '../../snap.js';
import * as F from '../../friends.js';
import { STORY } from '../../story/mode.js';

let tab = 'all', draft = '';
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
const HEART = (on) => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.4-9.2C1.4 8.2 3.4 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.6 0 5.6 3.7 4.4 6.8-1.9 4.6-9.4 9.2-9.4 9.2z" fill="${on ? '#ff3b5c' : 'none'}" stroke="${on ? '#ff3b5c' : 'currentColor'}" stroke-width="1.9"/></svg>`;
const BUBBLE = '<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="M20.5 11.6c0 4.4-3.8 7.9-8.5 7.9-1.3 0-2.6-.3-3.7-.8L3.5 20l1.3-3.9C4 14.8 3.5 13.3 3.5 11.6 3.5 7.2 7.3 3.7 12 3.7s8.5 3.5 8.5 7.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';
const initial = (n) => (String(n || '?').trim()[0] || '?').toUpperCase();
const hue = (u) => { let s = 0; for (const c of String(u)) s = (s * 31 + c.charCodeAt(0)) | 0; return Math.abs(s) % 360; };
const avatar = (u, n, big = false) => h('span.isAv', { cls: big ? 'big' : '', style: { background: `linear-gradient(140deg, hsl(${hue(u)} 70% 55%), hsl(${(hue(u) + 50) % 360} 70% 42%))` } }, initial(n));

if (!STORY) registerSite({ // (online only)
  id: 'instasnap', name: 'Instasnap', url: 'www.instasnap.app', color: '#d62976', icon: '📸', group: 'Media and News',
  render(el, api) {
    const page = h('div.is');
    el.append(page);
    let gone = false;
    const watchers = [];
    const arg = api.arg || null;
    const say = (e, ok) => { if (e) api.note(e, true); else if (ok) api.note(ok); };
    const head = h('header.isHead', h('b.isLogo', 'Instasnap'),
      h('div.isHeadBtns',
        h('button.isNew', { onclick: () => { const e = S.startCamera(); if (e) api.note(e, true); else api.close(); }, title: 'New post' }, '+ New post'),
        h('button.isIcon', { onclick: () => api.go('instasnap', { u: S.myUid(), n: 'You' }), title: 'Your profile' }, avatar(S.myUid(), 'Me'))));
    page.append(head);
    const body = h('div.isBody'); page.append(body);
    if (!S.online()) { body.append(h('p.isNote', 'Instasnap only works when you play online.')); return {}; }
    const wait = S.postWait();
    if (wait > 0) head.querySelector('.isNew').title = `You can post again in ${Math.ceil(wait / 1000)} s`;

    // one post as a card (picture loads when it's drawn)
    const card = (p, full = false) => {
      const img = h('div.isPic', h('span.isLoading', ''));
      // the picture downloads only once the card scrolls near the screen (each is ~20 KB: data on the free plan)
      const load = () => S.image(p.id).then((src) => { if (gone) return; img.replaceChildren(src ? h('img', { src, alt: p.c || `Photo by ${p.n}` }) : h('span.isLoading', 'Photo unavailable')); });
      if (full || !('IntersectionObserver' in window)) load();
      else { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '400px 0px' }); io.observe(img); watchers.push(io); }
      const likeBtn = h('button.isLike', { 'aria-label': 'Like', html: HEART(false) }), count = h('b.isCount', ' ');
      let state = null;
      const show = () => { likeBtn.innerHTML = HEART(state?.mine); count.textContent = state ? `${state.n} like${state.n === 1 ? '' : 's'}` : ' '; };
      S.likes(p.id).then((r) => { if (gone) return; state = r; show(); });
      let busy = false;
      const toggle = async () => { if (busy || !state) return; busy = true; const on = !state.mine; state = { n: Math.max(0, state.n + (on ? 1 : -1)), mine: on }; show(); const e = await S.like(p.id, on); busy = false; if (e) { state = { n: Math.max(0, state.n + (on ? -1 : 1)), mine: !on }; show(); api.note(e, true); } };
      likeBtn.onclick = toggle;
      img.addEventListener('dblclick', () => { if (state && !state.mine) toggle(); });
      const mine = p.u === S.myUid();
      let armed = 0;
      const del = mine || S.isAdmin() ? h('button.isMore', { onclick: async (ev) => { if (Date.now() - armed > 4000) { armed = Date.now(); ev.currentTarget.textContent = 'Tap again to delete'; return; } const e = await S.remove(p.id); if (e) api.note(e, true); else { api.note('Post deleted'); if (full) api.back(); else api.rerender(); } } }, 'Delete') : null;
      return h('article.isCard',
        h('div.isTop', h('button.isWho', { onclick: () => api.go('instasnap', { u: p.u, n: p.n }) }, avatar(p.u, p.n), h('b', p.n)), h('span.isAgo', ago(p.t)), del),
        img,
        h('div.isActs', likeBtn, full ? null : h('button.isCm', { 'aria-label': 'Comments', html: BUBBLE, onclick: () => api.go('instasnap', { post: p.id, p }) })),
        count,
        p.c ? h('p.isCap', h('b', p.n), ' ', p.c) : null,
        full ? null : h('button.isView', { onclick: () => api.go('instasnap', { post: p.id, p }) }, 'View comments'));
    };
    const loading = h('p.isNote', 'Loading...');

    // ---- a post and its comments ----
    if (arg?.post) {
      const p = arg.p;
      body.append(card(p, true));
      const cl = h('div.isCms', loading); body.append(cl);
      // (a form: Enter submits it natively; the browser keeps key events from reaching the page's own listeners)
      const box = h('input.isInput', { type: 'text', maxlength: String(S.CAP), placeholder: 'Add a comment...', value: draft, 'aria-label': 'Comment', oninput: (e) => { draft = e.target.value; } });
      let sending = false;
      const send = async () => { if (sending) return; sending = true; const e = await S.comment(p.id, draft); sending = false; if (e) return api.note(e, true); draft = ''; api.rerender(); };
      body.append(h('form.isCmBox', { onsubmit: (e) => { e.preventDefault(); send(); } }, box, h('button.isSend', { type: 'submit' }, 'Post')));
      S.comments(p.id).then((cs) => {
        if (gone) return;
        cl.replaceChildren(...(cs.length ? cs.map((c) => h('div.isCmRow', avatar(c.u, c.n), h('p', h('b', h('button.isWhoTxt', { onclick: () => api.go('instasnap', { u: c.u, n: c.n }) }, c.n)), ' ', c.m, h('small', ` ${ago(c.t)}`)),
          c.u === S.myUid() || p.u === S.myUid() || S.isAdmin() ? h('button.isX', { 'aria-label': 'Delete comment', onclick: async () => { const e = await S.delComment(p.id, c.cid); if (e) api.note(e, true); else api.rerender(); } }, '×') : null)) : [h('p.isNote', 'No comments yet. Be the first.')]));
      }).catch(() => { if (!gone) cl.replaceChildren(h('p.isNote', "Couldn't load the comments")); });
      return { dispose() { gone = true; for (const w of watchers) w.disconnect(); } };
    }

    // ---- a profile ----
    if (arg?.u) {
      const me = arg.u === S.myUid();
      const top = h('section.isProf', avatar(arg.u, arg.n, true), h('div', h('h2', me ? 'Your profile' : arg.n), h('div.isStats', loading)));
      body.append(top);
      const grid = h('div.isGrid'); body.append(grid);
      S.profile(arg.u).then((pr) => {
        if (gone) return;
        let st = pr;
        const stats = top.querySelector('.isStats');
        const drawStats = (posts) => {
          stats.replaceChildren(h('span', h('b', String(posts)), ' posts'), h('span', h('b', String(st.followers)), ' followers'), h('span', h('b', String(st.following)), ' following'));
          if (!me) stats.append(h('button.isFollow', { cls: st.me ? 'on' : '', onclick: async () => { const on = !st.me; const e = await S.follow(arg.u, on); if (e) return api.note(e, true); st = { ...st, me: on, followers: Math.max(0, st.followers + (on ? 1 : -1)) }; drawStats(posts); say('', on ? `Following ${arg.n}` : `Unfollowed ${arg.n}`); } }, st.me ? 'Following' : 'Follow'));
          if (!me && F.canUse()) { // (friends, src/friends.js)
            const who = top.querySelector('h2').textContent || arg.n;
            stats.append(F.isFriend(arg.u) ? h('span.isFriend', 'Friends') : F.sentTo(arg.u) ? h('span.isFriend', 'Request sent')
              : h('button.isFollow', { onclick: async () => { const e = F.askedBy(arg.u) ? await F.accept(arg.u) : await F.request(arg.u, who); if (e) return api.note(e, true); say('', F.isFriend(arg.u) ? `You and ${who} are friends now` : `Friend request sent to ${who}`); drawStats(posts); } }, F.askedBy(arg.u) ? 'Accept friend' : 'Add friend'));
          }
        };
        S.byUser(arg.u).then((l) => {
          if (gone) return;
          const name = l[0]?.n; if (name && !me) top.querySelector('h2').textContent = name;
          drawStats(l.length);
          if (!l.length) { grid.append(h('p.isNote', me ? 'No posts yet. Tap + New post to take your first photo.' : 'No posts yet.')); return; }
          for (const p of l) {
            const cell = h('button.isCell', { 'aria-label': p.c || 'Photo', onclick: () => api.go('instasnap', { post: p.id, p }) });
            S.image(p.id).then((src) => { if (!gone && src) cell.append(h('img', { src, alt: '' })); });
            grid.append(cell);
          }
        });
      }).catch(() => { if (!gone) top.querySelector('.isStats').textContent = "Couldn't load this profile"; });
      return { dispose() { gone = true; for (const w of watchers) w.disconnect(); } };
    }

    // ---- the feed ----
    const tabs = h('nav.isTabs', ['all', 'following'].map((k) => h('button', { cls: tab === k ? 'on' : '', onclick: () => { tab = k; api.rerender(); } }, k === 'all' ? 'Everyone' : 'Following')),
      h('button.isRefresh', { onclick: async () => { body.replaceChildren(tabs, loading); await S.feed(true).catch(() => {}); api.rerender(); }, 'aria-label': 'Refresh' }, '↻'));
    body.append(tabs, loading);
    (tab === 'all' ? S.feed() : S.following()).then((l) => {
      if (gone) return;
      loading.remove();
      if (!l.length) { body.append(h('p.isNote', tab === 'all' ? 'Nothing posted yet. Tap + New post to share the first photo.' : "Nothing here yet. Follow people from their profile (tap a name) to see their posts here.")); return; }
      for (const p of l) body.append(card(p));
    }).catch((e) => { console.warn('instasnap', e); if (!gone) loading.textContent = "Couldn't load the feed. Try again in a moment."; });
    return { dispose() { gone = true; for (const w of watchers) w.disconnect(); } };
  },
});
