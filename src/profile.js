// The main menu's Profile (Phase 9, Dain 2026-12-21: "a player profile so they can see their stats and friends in the
// menu and when their friends were last on and direct messages and all of that"). Three tabs in the menu panel:
//  - Stats: your card (name, crew, account, time played), the headline numbers, every lifetime stat (src/stats.js)
//    grouped, and your place on the leaderboards (src/boards.js, looked up when the tab opens).
//  - Friends: the friends list (src/web/sites/friends.js drawFriends: online now and where, last online, requests,
//    add by name, Join), plus Message and Profile on each row.
//  - Messages: your conversations with other players (src/pmsg.js keeps them; src/dms.js sends), a thread view with a
//    text box, and New message to a friend or anyone online.
// Online only (story mode has no Profile). main.js gives ctx (see initProfile) and calls show() when the panel opens.
import { h } from './web/dom.js';
import * as lstats from './stats.js';
import * as pmsg from './pmsg.js';
import * as F from './friends.js';
import * as boards from './boards.js';
import { sendDm, MAX_LEN } from './dms.js';
import { drawFriends } from './web/sites/friends.js';
import { net, account } from './net.js';
import { STORY } from './story/mode.js';
import * as pub from './pubcard.js';

let ctx = null, disposeFr = null, thread = null, draft = {};
const $ = (id) => document.getElementById(id);
const money = (v) => '$' + Math.round(v || 0).toLocaleString('en-US');
const when = (t) => { const d = new Date(t), now = new Date(); const same = d.toDateString() === now.toDateString(); return same ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const colorOf = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${x % 360} 55% 42%)`; };

// ctx: { name(), money() -> { cash, bank, chips, worth }, owned() -> { cars, props, biz }, old() -> { robbed, jacked,
//   copCars }, goals() -> { done, total }, crew() -> { k, n, c } | null, join(uid), view(uid, name) (9.3: someone's card) }
export function initProfile(c) {
  ctx = c;
  if (STORY) return;
  const upd = () => badge();
  pmsg.onChange(upd); F.onChange(upd); setInterval(upd, 5000); upd();
  pmsg.onChange(() => { if (open() && tab() === 2) drawMsgs(); });
  lstats.onChange(() => { if (open() && tab() === 0 && !statT) statT = setTimeout(() => { statT = 0; drawStats(); }, 1000); });
}
let statT = 0;
const open = () => !$('mmPanel').hidden && !!$('proStats')?.isConnected && $('mmPanel').contains($('proStats'));
const tabs = () => [...document.querySelectorAll('#mmPanel .mmTabs button')];
const tab = () => Math.max(0, tabs().findIndex((b) => b.classList.contains('on')));
function goTab(i) { const b = tabs()[i]; if (b && !b.classList.contains('on')) b.click(); }

// the menu button's badge: unread texts + friend requests
function badge() {
  const b = $('profileBtn'); if (!b) return;
  const n = pmsg.unread() + F.requests().length;
  let i = b.querySelector('.mmBadge'); if (!i) { i = document.createElement('i'); i.className = 'mmBadge'; b.append(i); }
  i.textContent = n > 99 ? '99+' : String(n); i.hidden = !n;
  const t = tabs(); if (t.length === 3 && open()) { const u = pmsg.unread(), r = F.requests().length; t[1].textContent = r ? `Friends (${r})` : 'Friends'; t[2].textContent = u ? `Messages (${u})` : 'Messages'; }
}

// the panel opened (main.js mmShow)
export function show(which = 0) {
  if (STORY) return;
  drawStats();
  disposeFr?.(); disposeFr = null;
  const fr = $('proFriends'); fr.replaceChildren();
  const note = h('p.frNote', { 'aria-live': 'polite' }), list = h('div');
  fr.append(note, list);
  disposeFr = drawFriends(list, { note: (t) => { note.textContent = t; }, join: (uid) => ctx?.join?.(uid), msg: (uid, n) => { openThread(uid, n); goTab(2); }, view: ctx?.view ? (uid, n) => ctx.view(uid, n) : undefined });
  thread = null; drawMsgs();
  badge();
  if (which) setTimeout(() => goTab(which), 0);
}
export function hide() { disposeFr?.(); disposeFr = null; }
// open a conversation from somewhere else (a player list, someone's card)
export function message(uid, n) { openThread(uid, n); }
export function goMessages() { goTab(2); }

// ---------- Stats ----------
let ranks = null, ranksAt = 0;
async function loadRanks() {
  if (ranks && performance.now() - ranksAt < 120000) return;
  ranksAt = performance.now(); ranks = {};
  const B = [['heists', 'Heists'], ['coop', 'Co-op jobs'], ['races', 'Races won'], ['streak', 'Daily streak']];
  await Promise.all(B.map(async ([id, label]) => {
    const top = await boards.top(id, 50).catch(() => null);
    const i = top ? top.findIndex((r) => r.me) : -1;
    ranks[id] = { label, text: !top ? 'Not available' : i >= 0 ? `#${i + 1} (${top[i].v.toLocaleString('en-US')})` : top.length >= 50 ? 'Outside the top 50' : 'Not on it yet' };
  }));
  if (open()) drawStats();
}
function drawStats() {
  const el = $('proStats'); if (!el || !ctx) return;
  const m = ctx.money(), o = ctx.owned(), old = ctx.old(), g = ctx.goals(), crew = ctx.crew(), ac = account(), since = accountSince();
  const name = String(ctx.name() || 'Player');
  const S = (k) => lstats.fmt(k);
  const card = h('div.proCard',
    h('div.proAv', { style: { background: crew?.c || colorOf(name) } }, name.slice(0, 1).toUpperCase()),
    h('div.proWho', h('b.proName', name),
      crew ? h('span.proCrew', { style: { color: crew.c || '#fff' } }, `[${crew.k}] ${crew.n}`) : h('span.proCrew.dim', 'No crew'),
      h('small', ac.guest ? 'Guest (no account)' : `Account ${ac.name}${since ? ' · since ' + new Date(since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}`),
      h('small', `Time played: ${S('pt')}`)));
  const big = h('div.proBig', ...[[money(m.worth), 'Net worth'], [lstats.kd(), 'K/D'], [S('hs'), 'Heists'], [S('rw'), 'Races won']].map(([v, l]) => h('div', h('b', v), h('span', l))));
  const grp = (title, rows) => h('section.proGrp', h('h3.frHead', title), h('ul.proList', ...rows.map(([l, v]) => h('li', h('span', l), h('b', String(v))))));
  el.replaceChildren(card, big,
    grp('Money', [['Cash', money(m.cash)], ['Bank', money(m.bank)], ['Casino chips', money(m.chips)], ['Net worth', money(m.worth)]]),
    grp('Owned', [['Cars', o.cars], ['Properties', o.props], ['Businesses', o.biz]]),
    grp('Combat', [['Players killed', S('pk')], ['Deaths', S('de')], ['K/D', lstats.kd()], ['Deaths to the police', S('dc')], ['Townspeople killed', S('nk')], ['Times busted', S('bu')], ['Wanted levels lost', S('es')], ['Most stars at once', lstats.get('mx') ? '★'.repeat(lstats.get('mx')) : '-']]),
    grp('Crime and jobs', [['Stores robbed', old.robbed], ['Cars jacked', old.jacked], ['Cop cars wrecked', old.copCars], ['Heists done', S('hs')], ['Heist cuts', S('ht')], ['Heist setups', S('su')], ['Co-op jobs', S('cj')], ['Street events', S('ev')], ['Street crimes stopped', S('cr')], ['People helped', S('hp')], ['Business and starter jobs', S('bz')]]),
    grp('Racing', [['Player races finished', S('rc')], ['Player races won', S('rw')], ['Street races and stunts won', S('sr')]]),
    grp('Getting around', [['Miles driven', S('dr')], ['Miles on foot', S('wk')], ['Miles on e-bikes', S('eb')]]),
    grp('Casino', [['Biggest win', S('cw')], ['Rounds played', S('cp')]]),
    grp('Goals', [['Goals done', `${g.done} / ${g.total}`]]),
    grp('Leaderboards', ranks ? Object.values(ranks).map((r) => [r.label, r.text]) : [['Looking up your places', '…']]),
    badgesBox(m.worth, crew),
    privacyBox(),
    h('p.proFoot', 'Stats count from version 0.12.00 on. Stores robbed, cars jacked and cop cars wrecked go back further.'));
  if (net.online) loadRanks();
}
function badgesBox(worth, crew) {
  const got = pub.badges(lstats.data(), worth, crew);
  return h('section.proGrp', h('h3.frHead', `Badges (${got.length} of ${pub.BADGES.length})`),
    h('div.pcBadges', ...pub.BADGES.map(([id, nm, how]) => h('span.pcBadge', { cls: (got.includes(id) ? 'b-' + id : 'locked'), title: how }, nm, got.includes(id) ? null : h('small', how)))));
}
function privacyBox() {
  const cur = pub.privacy();
  const sel = h('select.frInput#proPv', { 'aria-label': 'Who can see your profile', onchange: (e) => { pub.setPrivacy(e.target.value); } },
    ...[['a', 'Everyone'], ['f', 'Friends only'], ['n', 'Only me']].map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
  sel.addEventListener('keydown', (e) => e.stopPropagation());
  return h('section.proGrp', h('h3.frHead', 'Who can see your profile'), sel,
    h('p.proFoot', 'Your profile card shows your crew, net worth, a few stats and your badges. Friends always see when you were last on.'));
}
function accountSince() { try { return ctx?.since?.() || 0; } catch { return 0; } }

// ---------- Messages ----------
function openThread(uid, n) { thread = { uid, n: n || pmsg.nameOf(uid) || net.players[uid]?.n || 'Player' }; pmsg.read(uid); drawMsgs(); }
function drawMsgs() {
  const el = $('proMsgs'); if (!el) return;
  const keep = el.querySelector('.pmInput'), had = keep && document.activeElement === keep;
  el.replaceChildren();
  if (!F.online()) { el.append(h('p.frNote', 'Messages only work when you play online.')); return; }
  if (thread === 'new') return drawNew(el);
  if (thread) return drawThread(el, had);
  const list = pmsg.threads();
  el.append(h('div.pmTop', h('button.frBtn.go', { type: 'button', onclick: () => { thread = 'new'; drawMsgs(); } }, 'New message')));
  if (!list.length) { el.append(h('p.frNote', 'No messages yet. Text a friend or anyone online with New message, or from the Friends tab.')); return; }
  for (const t of list) {
    const on = !!net.players[t.uid];
    el.append(h('button.pmRow', { type: 'button', cls: t.u ? 'unread' : '', onclick: () => openThread(t.uid, t.n) },
      h('span.pmAv', { style: { background: colorOf(t.n) } }, t.n.slice(0, 1).toUpperCase(), on ? h('i.frDot.on') : null),
      h('span.pmWho', h('b', t.n), h('small', (t.last.me ? 'You: ' : '') + t.last.m)),
      h('span.pmWhen', when(t.last.t), t.u ? h('i.pmUn', String(t.u)) : null)));
  }
}
function drawNew(el) {
  el.append(h('div.pmTop', h('button.frBtn', { type: 'button', onclick: () => { thread = null; drawMsgs(); } }, '‹ Back'), h('b', 'New message')));
  const seen = new Set(), rows = [];
  for (const f of F.list()) { seen.add(f.uid); rows.push({ uid: f.uid, n: f.n, sub: (f.online ? '' : 'Friend · ') + f.line, on: f.online }); }
  for (const [uid, p] of Object.entries(net.players)) if (p && uid !== net.uid && !seen.has(uid)) rows.push({ uid, n: String(p.n || 'Player').slice(0, 16), sub: 'Online now', on: true });
  if (!rows.length) { el.append(h('p.frNote', 'No friends yet and nobody else online. Add friends in the Friends tab.')); return; }
  el.append(h('p.frNote', 'Someone who is offline gets your text the next time they play.'));
  for (const r of rows) el.append(h('button.pmRow', { type: 'button', onclick: () => openThread(r.uid, r.n) },
    h('span.pmAv', { style: { background: colorOf(r.n) } }, r.n.slice(0, 1).toUpperCase(), r.on ? h('i.frDot.on') : null),
    h('span.pmWho', h('b', r.n), h('small', r.sub))));
}
function drawThread(el, refocus) {
  const { uid, n } = thread, on = !!net.players[uid], fr = F.isFriend(uid);
  void fr;
  const w = F.whereOf(uid), last = F.list().find((f) => f.uid === uid);
  el.append(h('div.pmTop', h('button.frBtn', { type: 'button', onclick: () => { thread = null; drawMsgs(); } }, '‹ Back'),
    h('div.pmHead', h('b', n), h('small', on ? `Online · ${w?.where || ''}` : last ? last.line : fr ? 'Friend' : 'Offline')),
    ctx?.view ? h('button.frBtn', { type: 'button', onclick: () => ctx.view(uid, n) }, 'Profile') : null));
  const box = h('div.pmMsgs');
  const hist = pmsg.history(uid);
  if (!hist.length) box.append(h('p.frNote', `Say hi to ${n}.`));
  let day = '';
  for (const m of hist) {
    const d = new Date(m.t).toDateString();
    if (d !== day) { day = d; box.append(h('div.pmDay', new Date(m.t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))); }
    box.append(h('div.pmBub', { cls: (m.me ? 'me' : '') + (m.fail ? ' fail' : '') }, h('span', m.m), h('small', new Date(m.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))));
  }
  const status = h('small.pmStatus', { 'aria-live': 'polite' });
  const inp = h('input.pmInput.frInput', { type: 'text', maxlength: String(MAX_LEN), placeholder: `Text ${n}`, value: draft[uid] || '', 'aria-label': 'Text message', autocomplete: 'off', oninput: (e) => { draft[uid] = e.target.value; } });
  inp.addEventListener('keydown', (e) => e.stopPropagation()); // (the menu's arrow keys)
  let busy = false;
  const form = h('form.pmSend', { onsubmit: async (e) => {
    e.preventDefault(); const m = inp.value.trim(); if (!m || busy) return;
    busy = true; status.textContent = 'Sending…';
    const r = await sendDm(uid, m); busy = false;
    if (r === 'ok') { pmsg.add(uid, n, m, true); draft[uid] = ''; drawMsgs(); const s2 = document.querySelector('#proMsgs .pmStatus'); if (s2) s2.textContent = on ? 'Delivered' : `Delivered. ${n} gets it next time they play.`; }
    else status.textContent = r === 'slow' ? 'Slow down a moment.' : r === 'off' ? "You're offline." : 'Not delivered. Try again.';
  } }, inp, h('button.frBtn.go', { type: 'submit' }, 'Send'));
  el.append(box, form, status);
  box.scrollTop = box.scrollHeight;
  if (refocus) inp.focus();
}
