// Friends (on the phone's browser, and the main menu's Players & chat panel): add a friend by name, requests in and out,
// your friends with where they are now or when they were last on, and the people online you could add. The data side
// is src/friends.js. Online only. drawFriends() is the one drawing, used by both.
import { registerSite } from '../registry.js';
import { h } from '../dom.js';
import * as F from '../../friends.js';
import { net } from '../../net.js';
import { STORY } from '../../story/mode.js';

let draft = '';
// el: where to draw; o: { note(text, bad), join(uid) (the menu: spawn by them), msg(uid, name) / view(uid, name) (the menu
// Profile: text them / their card), menu (smaller, no people-online list) }
// -> dispose()
export function drawFriends(el, o = {}) {
  const page = h('div.fr', { cls: o.menu ? 'frMenu' : '' });
  el.append(page);
  let gone = false, armed = '', armT = 0;
  const note = (e, ok) => { if (e) o.note?.(e, true); else if (ok) o.note?.(ok); };
  const act = (fn, ok) => async (ev) => { const b = ev.currentTarget; b.disabled = true; const e = await fn(); if (gone) return; b.disabled = false; note(e, e ? '' : ok); draw(); };
  const dot = (on, playing) => h('i.frDot', { cls: on ? (playing ? 'on' : 'menu') : '' });
  function draw() {
    if (gone) return;
    page.replaceChildren();
    if (!F.online()) { page.append(h('p.frNote', 'Friends only work when you play online.')); return; }
    if (!F.canUse()) { page.append(h('p.frNote', 'Make an account (Character in the main menu) to add friends.')); return; }
    // ---- add by name
    const box = h('input.frInput', { type: 'text', maxlength: '16', placeholder: 'Player name', value: draft, 'aria-label': 'Player name', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', oninput: (e) => { draft = e.target.value; } });
    box.addEventListener('keydown', (e) => e.stopPropagation()); // (the menu's arrow keys)
    let busy = false;
    const send = async () => { const n = draft.trim(); if (!n || busy) return; busy = true; const e = await F.request(null, n); busy = false; if (gone) return; if (!e) { note('', `Friend request sent to ${n}`); draft = ''; } else note(e); draw(); };
    page.append(h('form.frAdd', { onsubmit: (e) => { e.preventDefault(); send(); } }, box, h('button.frBtn.go', { type: 'submit' }, 'Add friend')));
    // ---- requests to you
    const req = F.requests();
    if (req.length) {
      page.append(h('h3.frHead', `Friend requests (${req.length})`));
      for (const r of req) page.append(h('div.frRow', h('div.frWho', h('b', r.n), h('small', `Sent ${F.ago(r.t)}`)),
        h('div.frActs', h('button.frBtn.go', { onclick: act(() => F.accept(r.uid), `You and ${r.n} are friends now`) }, 'Accept'), h('button.frBtn', { onclick: act(() => F.decline(r.uid)) }, 'Decline'))));
    }
    // ---- your friends
    const L = F.list();
    page.append(h('h3.frHead', `Friends${L.length ? ` (${L.filter((f) => f.online).length} of ${L.length} online)` : ''}`));
    if (!L.length) page.append(h('p.frNote', 'No friends yet. Add someone by their player name, or from the people online below.'));
    for (const f of L) {
      const key = 'rm' + f.uid, sure = armed === key && Date.now() - armT < 4000;
      page.append(h('div.frRow', { cls: f.online ? 'online' : '' }, dot(f.online, f.playing), h('div.frWho', h('b', f.n), h('small', f.line)),
        h('div.frActs',
          o.join && f.playing ? h('button.frBtn.go', { onclick: () => o.join(f.uid), title: `Start next to ${f.n}` }, 'Join') : null,
          o.msg ? h('button.frBtn', { onclick: () => o.msg(f.uid, f.n), title: `Text ${f.n}` }, 'Message') : null,
          o.view ? h('button.frBtn', { onclick: () => o.view(f.uid, f.n), title: `${f.n}'s profile` }, 'Profile') : null,
          h('button.frBtn', { cls: sure ? 'warn' : '', onclick: sure ? act(() => F.remove(f.uid), `Removed ${f.n}`) : () => { armed = key; armT = Date.now(); draw(); } }, sure ? 'Sure?' : 'Remove'))));
    }
    // ---- requests you sent
    const out = F.sent();
    if (out.length) {
      page.append(h('h3.frHead', 'Requests you sent'));
      for (const r of out) page.append(h('div.frRow', h('div.frWho', h('b', r.n), h('small', `Sent ${F.ago(r.t)} · waiting`)), h('div.frActs', h('button.frBtn', { onclick: act(() => F.cancel(r.uid)) }, 'Cancel'))));
    }
    // ---- people online you could add (the player list)
    if (!o.menu) {
      const ppl = Object.entries(net.players).filter(([uid, p]) => p && uid !== net.uid && !F.isFriend(uid)).map(([uid, p]) => ({ uid, n: String(p.n || 'Player').slice(0, 16), w: F.whereOf(uid) })).sort((a, b) => a.n.localeCompare(b.n));
      page.append(h('h3.frHead', 'Online now'));
      if (!ppl.length) page.append(h('p.frNote', 'Nobody else is on right now.'));
      for (const p of ppl) page.append(h('div.frRow', dot(true, p.w?.playing), h('div.frWho', h('b', p.n), h('small', p.w ? (p.w.playing ? `Playing ${p.w.where}` : 'In the menu') : '')),
        h('div.frActs', o.view ? h('button.frBtn', { onclick: () => o.view(p.uid, p.n) }, 'Profile') : null, F.askedBy(p.uid) ? h('button.frBtn.go', { onclick: act(() => F.accept(p.uid), `You and ${p.n} are friends now`) }, 'Accept')
          : F.sentTo(p.uid) ? h('small.frSent', 'Request sent')
          : h('button.frBtn', { onclick: act(() => F.request(p.uid, p.n), `Friend request sent to ${p.n}`) }, 'Add'))));
    }
  }
  draw();
  const off = F.onChange(() => { if (!page.contains(document.activeElement)) draw(); });
  const tick = setInterval(() => { if (!page.contains(document.activeElement)) draw(); }, 15000); // (online / last on lines)
  return () => { gone = true; off(); clearInterval(tick); };
}

if (!STORY) registerSite({ // (online only)
  id: 'friends', name: 'Friends', url: 'friends.tatv', color: '#2e9d57', icon: '👥', group: 'Other',
  render(el, api) {
    el.append(h('header.frTop', h('b', 'Friends')));
    const body = h('div.frBody'); el.append(body);
    const dispose = drawFriends(body, { note: (t, bad) => api.note(t, bad) });
    return { dispose };
  },
});
