// Public profile cards (Phase 9): what other players see when they open your profile from the friends list, a
// conversation or a player list. pub/{uid} = { n, k / cn / kc (crew tag, name, colour), w (net worth), o: { c cars,
// p properties, b businesses }, s: { a few lifetime stats }, b (badge ids, comma list), a (account made), pv (who may
// read it: a everyone, f friends, n nobody), t (the server's time) }. The rules let only you write yours (20 s apart)
// and make pv real: f = only uids in friends/{you}, n = only you and admins. Written a few seconds after the profile
// loads, then every 5 minutes while it changes, and at once when you change who can see it (localStorage tat-pv).
// Badges come from the lifetime stats (src/stats.js), worked out by your own game.
import { net, fbDb, account, accountSince } from './net.js';
import { STORY } from './story/mode.js';
import * as lstats from './stats.js';
import { h } from './web/dom.js';
import * as F from './friends.js';

export const BADGES = [
  ['heist', 'Heist crew', 'Finish a heist', (s) => s.hs >= 1],
  ['bigscore', 'Big score', 'Take $1,000,000 in heist cuts', (s) => s.ht >= 1e6],
  ['million', 'Millionaire', 'Be worth $1,000,000', (s, w) => w >= 1e6],
  ['tycoon', 'Tycoon', 'Be worth $10,000,000', (s, w) => w >= 1e7],
  ['podium', 'Race winner', 'Win a player race', (s) => s.rw >= 1],
  ['king', 'Street king', 'Win 10 player races', (s) => s.rw >= 10],
  ['team', 'Team player', 'Finish 10 co-op jobs', (s) => s.cj >= 10],
  ['five', 'Five stars', 'Reach five stars', (s) => s.mx >= 5],
  ['escape', 'Escape artist', 'Lose the police 25 times', (s) => s.es >= 25],
  ['hundred', 'Hundred down', 'Kill 100 players', (s) => s.pk >= 100],
  ['road', 'Road tripper', 'Drive 100 miles', (s) => s.dr >= 160934],
  ['hero', 'Good neighbor', 'Help 25 people or stop 25 crimes', (s) => (s.hp || 0) + (s.cr || 0) >= 25],
  ['roller', 'High roller', 'Win $100,000 in one casino round', (s) => s.cw >= 100000],
  ['regular', 'Regular', 'Play 10 hours', (s) => s.pt >= 36000],
  ['lifer', 'Lifer', 'Play 100 hours', (s) => s.pt >= 360000],
  ['crew', 'Crew member', 'Join a crew', (s, w, crew) => !!crew],
];
const SHOW = ['pk', 'de', 'hs', 'ht', 'rw', 'rc', 'cj', 'ev', 'es', 'mx', 'dr', 'pt', 'cw'];
const PV_KEY = 'tat-pv';
export const privacy = () => { try { const v = localStorage.getItem(PV_KEY); return v === 'f' || v === 'n' ? v : 'a'; } catch { return 'a'; } };
let ctx = null, lastJson = '', lastAt = 0, wantT = 0;
// ctx: { name(), worth(), owned() -> { cars, props, biz }, crew() -> { k, n, c } | null, old() -> { robbed, jacked, copCars }, ready() (the profile is in) }
export function initPubcard(c) {
  ctx = c;
  if (STORY) return;
  setInterval(() => { if (ctx.ready?.()) publish(); }, 300000);
  setTimeout(function first() { if (ctx.ready?.() && net.uid && net.uid !== 'me') publish(); else setTimeout(first, 5000); }, 8000);
}
export function badges(stats = lstats.data(), worth = ctx?.worth?.() || 0, crew = ctx?.crew?.()) {
  return BADGES.filter(([, , , t]) => { try { return t(stats, worth, crew); } catch { return false; } }).map(([id]) => id);
}
function card() {
  const all = lstats.data(), crew = ctx.crew(), o = ctx.owned(), old = ctx.old(), w = Math.max(0, Math.min(1e11, Math.round(ctx.worth() || 0)));
  const s = {}; for (const k of SHOW) if (all[k]) s[k] = all[k];
  if (old.robbed) s.ro = old.robbed; if (old.jacked) s.ja = old.jacked;
  const out = { n: String(ctx.name() || 'Player').replace(/[<>]/g, '').slice(0, 24) || 'Player', w, o: { c: Math.min(1000, o.cars | 0), p: Math.min(1000, o.props | 0), b: Math.min(1000, o.biz | 0) }, s, b: badges(all, w, crew).join(','), pv: privacy() };
  if (crew) { out.k = String(crew.k || '').replace(/[<>]/g, '').slice(0, 4); out.cn = String(crew.n || '').replace(/[<>]/g, '').slice(0, 24); if (/^#[0-9a-fA-F]{3,8}$/.test(crew.c || '')) out.kc = crew.c; }
  const a = accountSince(); if (a) out.a = Math.min(a, Date.now());
  return out;
}
export async function publish(force = false) {
  const d = fbDb(); if (STORY || !d || !ctx || !net.uid || net.uid === 'me' || account().guest) return;
  const c = card(), j = JSON.stringify(c);
  if (!force && j === lastJson) return;
  if (performance.now() - lastAt < 21000) { clearTimeout(wantT); wantT = setTimeout(() => publish(force), 21500 - (performance.now() - lastAt)); return; }
  lastAt = performance.now();
  try { await d.M.set(d.M.ref(d.db, 'pub/' + net.uid), { ...c, t: d.M.serverTimestamp() }); lastJson = j; }
  catch (e) { /* (rules not published yet, or too soon: tried again in 5 minutes) */ }
}
export function setPrivacy(v) { try { localStorage.setItem(PV_KEY, v); } catch { /* */ } publish(true); }
// someone's card: { card } | { hidden: true } (their privacy) | { none: true } (never published) | { fail: true }
export async function read(uid) {
  const d = fbDb(); if (!d) return { fail: true };
  try { const v = (await d.M.get(d.M.ref(d.db, 'pub/' + uid))).val(); return v && typeof v === 'object' ? { card: v } : { none: true }; }
  catch (e) { return /permission/i.test(String(e?.code || e?.message)) ? { hidden: true } : { fail: true }; }
}

// ---------- the card on screen (a dialog over whatever is showing: the menu or the pause menu) ----------
const money = (v) => '$' + Math.round(v || 0).toLocaleString('en-US');
const colorOf = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${x % 360} 55% 42%)`; };
let box = null;
export function close() { box?.remove(); box = null; removeEventListener('keydown', onKey, true); }
function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
// o: { msg(uid, name) (open a conversation), add(uid, name) }
export async function view(uid, name, o = {}) {
  close();
  const panel = h('div.pcBox', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${name || 'Player'}'s profile` });
  box = h('div.pcWrap', { onclick: (e) => { if (e.target === box) close(); } }, panel);
  document.body.append(box); addEventListener('keydown', onKey, true);
  panel.append(h('p.frNote', 'Loading…'));
  const r = uid === net.uid && ctx ? { card: { ...card(), t: Date.now() } } : await read(uid);
  if (!box || !panel.isConnected) return;
  panel.replaceChildren();
  const c = r.card, n = String(c?.n || name || 'Player').slice(0, 24);
  const on = !!net.players[uid], fr = F.isFriend(uid), w = F.whereOf(uid), last = F.list().find((f) => f.uid === uid);
  panel.append(h('button.pcX', { type: 'button', 'aria-label': 'Close', onclick: close }, '✕'),
    h('div.proCard', h('div.proAv', { style: { background: c?.kc || colorOf(n) } }, n.slice(0, 1).toUpperCase()),
      h('div.proWho', h('b.proName', n),
        c?.k ? h('span.proCrew', { style: { color: c.kc || '#fff' } }, `[${c.k}] ${c.cn || ''}`) : null,
        h('small', on ? `Online · ${w?.where || ''}` : last ? last.line : fr ? 'Friend' : 'Offline'),
        c?.a ? h('small', `Playing since ${new Date(c.a).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`) : null)));
  if (!c) panel.append(h('p.frNote', r.hidden ? `${n} keeps their profile private.` : r.none ? `${n} hasn't got a profile card yet. It appears once they've played version 0.12.00.` : "Couldn't load it. Try again in a moment."));
  else {
    const s = c.s || {}, f = (k) => lstats.fmt(k, s[k] || 0), kd = s.de ? (s.pk || 0) / s.de : s.pk || 0;
    panel.append(h('div.proBig', ...[[money(c.w), 'Net worth'], [kd.toFixed(2), 'K/D'], [f('hs'), 'Heists'], [f('rw'), 'Races won']].map(([v, l]) => h('div', h('b', v), h('span', l)))));
    const rows = [['Cars', c.o?.c || 0], ['Properties', c.o?.p || 0], ['Businesses', c.o?.b || 0], ['Players killed', f('pk')], ['Deaths', f('de')], ['Heist cuts', f('ht')], ['Player races finished', f('rc')], ['Co-op jobs', f('cj')], ['Street events', f('ev')], ['Wanted levels lost', f('es')], ['Stores robbed', f('ro')], ['Cars jacked', f('ja')], ['Miles driven', f('dr')], ['Biggest casino win', f('cw')], ['Time played', f('pt')]];
    panel.append(h('ul.proList', ...rows.map(([l, v]) => h('li', h('span', l), h('b', String(v))))));
    const got = String(c.b || '').split(',').filter(Boolean);
    if (got.length) panel.append(h('h3.frHead', `Badges (${got.length})`), badgeRow(got));
  }
  if (uid !== net.uid) {
    const acts = h('div.pcActs');
    if (o.msg) acts.append(h('button.frBtn.go', { type: 'button', onclick: () => { close(); o.msg(uid, n); } }, 'Message'));
    if (!fr && F.canUse()) acts.append(h('button.frBtn', { type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; const err = await F.request(uid, n); b.textContent = err ? err : F.askedBy(uid) ? 'Friends now' : 'Request sent'; } }, F.sentTo(uid) ? 'Request sent' : F.askedBy(uid) ? 'Accept friend' : 'Add friend'));
    panel.append(acts);
  }
  panel.querySelector('.pcX')?.focus();
}
export function badgeRow(ids) {
  return h('div.pcBadges', ...BADGES.filter(([id]) => ids.includes(id)).map(([id, nm, how]) => h('span.pcBadge', { title: how, cls: 'b-' + id }, nm)));
}
