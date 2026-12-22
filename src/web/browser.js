// The phone's internet, GTA V style: a full-screen web browser over the game (which keeps running underneath: nothing
// pauses, you can still get shot). The phone's Internet app opens it on the RiverFind home page; an ATM opens the bank.
// Sites come from the registry (src/web/registry.js, loaded lazily on first open through src/web/index.js).
// Keys: Esc / Backspace back (from the home page: closes to the phone), mouse and keyboard on the pages, the address bar
// takes a site's address or name. Arrows move between the tiles on the home page (Enter opens one); a controller's
// d-pad moves between the buttons of any page and A presses them. The bar's phone button puts a site on the home screen. While it's open every key is the browser's (none reach the game) and the mouse is free.
import { SITES } from './registry.js';
import { h, money } from './dom.js';
import { STORY } from '../story/mode.js';
import { riverFind } from './riverfind.js';
import * as pins from './pins.js';
import { siteIcon, siteBg } from './icons.js';
import { eco, addCash, addBank, payFromBank, deposit, withdraw } from '../economy.js';

let ctx = null, hooks = { text() {}, legacy: () => [] }, root, page, addr, wallet, noteEl, pinB, loaded = null;
const PIN = '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M14 3.5H8.2A2.2 2.2 0 0 0 6 5.7v12.6a2.2 2.2 0 0 0 2.2 2.2h6.6a2.2 2.2 0 0 0 2.2-2.2V13M17.5 3v6.4M14.3 6.2h6.4"/>', PINNED = '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M14 3.5H8.2A2.2 2.2 0 0 0 6 5.7v12.6a2.2 2.2 0 0 0 2.2 2.2h6.6a2.2 2.2 0 0 0 2.2-2.2V13M14 6.6l2.4 2.4L21 4.4"/>';
let open = false, from = 'phone', hist = [], cur = null, view = null, noteT = 0;
export function initBrowser(c, hk) {
  ctx = c; hooks = { ...hooks, ...hk };
  root = h('div#web', { hidden: true, role: 'dialog', 'aria-label': 'Web browser' });
  const btn = (cls, label, title, fn) => h('button.wb-btn.' + cls, { title, 'aria-label': title, onclick: fn }, label);
  addr = h('input.wb-addr', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Address' });
  addr.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); visitAddress(addr.value); addr.blur(); } });
  addr.addEventListener('focus', () => addr.select());
  wallet = h('div.wb-wallet');
  root.append(
    h('div.wb-bar',
      btn('back', '‹', 'Back (Backspace)', () => back()),
      btn('home', '⌂', 'RiverFind home', () => go('home')),
      btn('reload', '↻', 'Reload', () => rerender()),
      h('div.wb-addrbox', h('i.wb-lock', '🔒'), addr),
      (pinB = btn('pin', '', 'Add to your home screen', () => pinSite())),
      wallet,
      btn('close', '✕', 'Close (Esc)', () => close())),
    (page = h('div.wb-page', { tabindex: '-1' })),
    (noteEl = h('div.wb-note', { hidden: true })));
  document.body.append(root);
  // every key while open belongs to the browser (capture: before main.js's game keys, even from an input)
  addEventListener('keydown', onKey, true);
  // typing in the browser's own boxes: the key goes on to the box (Enter in the address bar / search), then stops here
  root.addEventListener('keydown', (e) => e.stopPropagation());
}
export const isOpen = () => open;

// open(id = home, arg, where): where 'phone' closes back to the phone, 'atm' straight back to the game
export async function openWeb(id = 'home', arg, where = 'phone') {
  if (!root) return;
  from = where; open = true; hist = []; cur = null;
  root.hidden = false; root.classList.toggle('atm', where === 'atm');
  document.exitPointerLock?.();
  ctx.release?.(); // let go of held keys / fire in the game
  if (!loaded) { page.replaceChildren(h('div.wb-loading', 'Connecting…')); loaded = import('./index.js').catch((e) => console.warn('web sites', e)); }
  await loaded;
  if (!open) return;
  page.focus({ preventScroll: true });
  go(id, arg);
}
export function close() {
  if (!open) return;
  dispose(); open = false; root.hidden = true; hist = []; cur = null; page.replaceChildren(); ctx.release?.();
  hooks.closed?.(from);
}
function dispose() { try { view?.dispose?.(); } catch (e) { console.warn(e); } view = null; }

// the site you're on, on or off the phone's home screen
const pinnable = (s) => !!s && s.id !== 'crews' && s.id !== 'instasnap' && !(STORY && s.adult); // (those two are always there)
function pinSite() {
  const s = siteOf(cur?.id); if (!pinnable(s)) return;
  const r = pins.toggle(s); pinState(s);
  note(r === null ? `Your home screen has room for ${pins.MAX_PINS} sites. Take one off first` : r ? `${pins.short(s)} is on your home screen` : `${pins.short(s)} is off your home screen`, r === null);
}
function pinState(s) {
  const on = !!s && pins.isPinned(s.id), t = on ? 'Take off your home screen' : 'Add to your home screen';
  pinB.hidden = !pinnable(s); pinB.classList.toggle('on', on); pinB.title = t; pinB.setAttribute('aria-label', t); pinB.setAttribute('aria-pressed', on);
  pinB.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${on ? PINNED : PIN}</svg>`;
}

// ---------- navigation ----------
const siteOf = (id) => SITES.find((s) => s.id === id);
export function go(id, arg) {
  if (cur) { cur.scroll = page.scrollTop; hist.push(cur); if (hist.length > 30) hist.shift(); }
  cur = { id, arg, scroll: 0 };
  show();
}
function back() {
  if (!hist.length) { if (cur && cur.id !== 'home' && from === 'phone') { cur = null; go('home'); hist = []; return; } close(); return; }
  cur = hist.pop(); show(cur.scroll);
}
export function rerender() { if (open && cur) show(page.scrollTop); }
function visitAddress(q) {
  q = q.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!q) return;
  if (/^(www\.)?riverfind(\.info)?$|^home$/.test(q)) return go('home');
  const s = SITES.find((x) => x.url.toLowerCase() === q || x.url.toLowerCase() === 'www.' + q || x.url.toLowerCase().replace(/^www\./, '') === q.replace(/^www\./, ''))
    || SITES.find((x) => pins.short(x).toLowerCase() === q) || SITES.find((x) => x.name.toLowerCase().includes(q) || x.url.toLowerCase().includes(q));
  if (s) go(s.id); else go('404', q);
}
function show(scroll = 0) {
  dispose();
  page.replaceChildren();
  const el = h('div.wb-site');
  page.append(el);
  let site = null, first = null;
  if (cur.id === 'home') { addr.value = 'www.riverfind.info'; first = riverFind(el, { go: (id) => go(id), legacy: hooks.legacy().filter((l) => !siteOf(l.id)), side: sideBits() }).first(); }
  else if (!(site = siteOf(cur.id))) { addr.value = cur.arg && cur.id === '404' ? String(cur.arg) : 'www.' + cur.id + '.com'; notFound(el); }
  else {
    addr.value = site.url + (cur.arg && typeof cur.arg !== 'object' ? '/' + String(cur.arg).toLowerCase().replace(/[^a-z0-9]+/g, '-') : '');
    el.style.setProperty('--site', site.color || '#333');
    pins.visited(site.id);
    if (STORY && site.adult) ageGate(el, site); // (story mode: Flynn is 17, Dain 2026-12-15)
    else try { view = site.render(el, makeApi(site)) || null; } catch (e) { console.warn('site', site.id, e); el.replaceChildren(h('div.wb-err', h('h2', 'Something went wrong'), h('p', 'This page failed to load.'))); }
  }
  // a site that stops short of the bottom: the page under it takes the site's own background (no grey band)
  const top = el.childElementCount === 1 ? el.firstElementChild : el, bg = getComputedStyle(top).backgroundColor;
  page.style.background = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : '';
  root.querySelector('.wb-btn.back').disabled = !hist.length && cur.id === 'home';
  pinState(site);
  wallet.dataset.v = '';
  tick();
  page.scrollTop = scroll;
  if (first && !scroll) first.focus({ preventScroll: true }); // (the arrows start from your sites; typing goes to the search box)
}
function makeApi(site) {
  const api = {
    site, from, arg: cur.arg, ctx, eco,
    close, rerender, back, go: (id, arg) => go(id, arg),
    note, text: (f, m) => hooks.text(f, m),
    cash: () => eco.cash, bank: () => eco.bank,
    // website purchases: the bank first, then cash (the statement says where it went)
    spend: (n, why) => payFromBank(n, why || site.name),
    addCash: (n, why) => addCash(n, why), addBank: (n, why) => addBank(n, why), deposit, withdraw,
  };
  return api;
}
export function note(t, bad = false) {
  noteEl.textContent = t; noteEl.hidden = false; noteEl.classList.toggle('bad', !!bad);
  clearTimeout(noteT); noteT = setTimeout(() => { noteEl.hidden = true; }, 2600);
}
// per frame from phone.update: the cash / bank figures in the bar (only when they change)
export function tick() {
  if (!open) return;
  const v = eco.cash + '|' + eco.bank;
  if (wallet.dataset.v === v) return;
  wallet.dataset.v = v;
  wallet.replaceChildren(h('span.c', h('small', 'Cash'), money(eco.cash)), h('span.b', h('small', 'Bank'), money(eco.bank)));
}

// ---------- keys ----------
function onKey(e) {
  if (!open) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'button';
  // nothing reaches the game; a key typed into a box inside the browser is stopped at #web instead (after the box sees it)
  if (!(typing && root.contains(e.target) && e.key !== 'Escape')) e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); if (typing) document.activeElement.blur(); else if (!e.repeat) back(); return; }
  if (e.key === 'Backspace' && !typing) { e.preventDefault(); if (!e.repeat) back(); return; }
  if (typing) return;
  if (e.key === 'F5') { e.preventDefault(); rerender(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') { e.preventDefault(); addr.focus(); return; }
  // Enter from a controller is a made-up key, which presses nothing by itself
  const at = document.activeElement, btn = at && root.contains(at) && at.matches('button, a, [role=button]') ? at : null;
  if (e.key === 'Enter' && !e.isTrusted) { e.preventDefault(); if (btn && !e.repeat) btn.click(); return; }
  if (cur?.id === 'home' || !e.isTrusted) {
    if (/^Arrow/.test(e.key) && steer(e.key.slice(5))) { e.preventDefault(); return; }
    if (cur?.id === 'home' && e.isTrusted && e.key.length === 1 && /[a-z0-9]/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { page.querySelector('.rf-q')?.focus(); return; } // (start typing: the letter lands in the search box)
  }
  // arrows / page keys / space scroll the page (focus it so the browser's own scrolling works)
  if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) && document.activeElement?.tagName !== 'BUTTON') {
    const d = { ArrowUp: -60, ArrowDown: 60, PageUp: -page.clientHeight * 0.9, PageDown: page.clientHeight * 0.9, ' ': page.clientHeight * 0.9, Home: -1e6, End: 1e6 }[e.key];
    e.preventDefault(); page.scrollBy({ top: d });
  }
}

// the arrows (or a d-pad) between a page's buttons, by where they are on the screen; false = nothing that way, so the page
// scrolls instead
function steer(dir) {
  const pr = page.getBoundingClientRect(), at = page.contains(document.activeElement) && document.activeElement !== page ? document.activeElement : null;
  const L = [...page.querySelectorAll('button, a[href], input, select, textarea')].filter((n) => !n.disabled && n.offsetParent && n !== at).map((n) => [n, n.getBoundingClientRect()]).filter(([, r]) => r.width > 2 && r.bottom > pr.top - pr.height * 0.6 && r.top < pr.bottom + pr.height * 0.6);
  if (!at) { const f = L.filter(([, r]) => r.top >= pr.top)[0]; if (!f) return false; f[0].focus({ preventScroll: true }); f[0].scrollIntoView({ block: 'nearest' }); return true; }
  const a = at.getBoundingClientRect(), v = dir === 'Up' || dir === 'Down', s = dir === 'Down' || dir === 'Right' ? 1 : -1;
  let best = null, bs = 1e9;
  for (const [n, r] of L) {
    const along = v ? (s > 0 ? r.top - a.bottom : a.top - r.bottom) : (s > 0 ? r.left - a.right : a.left - r.right);
    if (along < -4) continue;
    const off = v ? Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)) : Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom));
    if (!v && off > 0) continue; // (left and right stay in the row)
    const c = v ? Math.abs((r.left + r.right) / 2 - (a.left + a.right) / 2) : 0, score = along + off * 3 + c * 0.25;
    if (score < bs) { bs = score; best = n; }
  }
  if (!best) return !v && cur?.id === 'home';
  best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return true;
}

// Story mode: Flynn is 17 (Dain, 2026-12-15: "he is too young to own businesses, trade stocks, or buy property right now"),
// so a site marked `adult` (what you need to be 18 for) shows its age check instead of the page
function ageGate(el, site) {
  el.classList.add('wb-age');
  el.append(h('div.wb-ageCard',
    h('div.wb-ageIco', { style: { background: siteBg(site) }, html: siteIcon(site) }),
    h('h2', site.name),
    h('div.wb-age18', '18+'),
    h('p', `You must be 18 or older to ${site.adult}.`),
    h('p.wb-ageWhy', 'Date of birth on file: under 18. Come back on your 18th birthday.'),
    h('button.wb-ageBack', { onclick: () => back() }, 'Go back')));
}

// sidebar: whatever the sites offer for it (site.side(api) -> element), e.g. headlines and the market
function sideBits() {
  const out = [];
  for (const s of SITES) if (s.side) { try { const n = s.side(makeApi(s)); if (n) out.push(h('div.rf-card', { style: { '--c': s.color } }, n)); } catch (e) { console.warn(e); } }
  return out;
}
function notFound(el) {
  el.classList.add('nf');
  el.append(h('div.nf-box', h('h1', '404'), h('h2', 'Page not found'),
    h('p', 'Check the address, or go back to ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); go('home'); } }, 'RiverFind'), '.')));
}
