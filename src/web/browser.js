// The phone's internet, GTA V style: a full-screen web browser over the game (which keeps running underneath: nothing
// pauses, you can still get shot). The phone's Internet app opens it on the RiverFind home page; an ATM opens the bank.
// Sites come from the registry (src/web/registry.js, loaded lazily on first open through src/web/index.js).
// Keys: Esc / Backspace back (from the home page: closes to the phone), mouse and keyboard on the pages, the address bar
// takes a site's address or name. While it's open every key is the browser's (none reach the game) and the mouse is free.
import { SITES } from './registry.js';
import { h, money } from './dom.js';
import { STORY } from '../story/mode.js';
import { eco, addCash, addBank, payFromBank, deposit, withdraw } from '../economy.js';

let ctx = null, hooks = { text() {}, legacy: () => [] }, root, page, addr, wallet, noteEl, loaded = null;
let open = false, from = 'phone', hist = [], cur = null, view = null, noteT = 0;
// home-page sections (a site may name its own with `group`)
const GROUPS = ['Money and Services', 'Property', 'Travel and Transport', 'Shopping', 'Media and News', 'Government and Politics', 'Other'];
const GROUP_OF = { bank: 0, stocks: 0, biz: 0, business: 0, dynasty: 1, property: 1, homes: 1, dealer: 2, cars: 2, bridge: 2, arms: 3, tattler: 4, dale: 4, arnett2028: 5 };
const groupOf = (s) => (s.group && GROUPS.includes(s.group) ? s.group : GROUPS[GROUP_OF[s.id] ?? (/estate|propert|home|apartment|garage/i.test(s.name) ? 1 : /bank|money|invest|business|stock/i.test(s.name) ? 0 : /car|auto|motor|wheel|bike|boat|air/i.test(s.name) ? 2 : 6)]);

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
export const openedFrom = () => from;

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
  go(id, arg);
  page.focus({ preventScroll: true });
}
export function close() {
  if (!open) return;
  dispose(); open = false; root.hidden = true; hist = []; cur = null; page.replaceChildren(); ctx.release?.();
  hooks.closed?.(from);
}
function dispose() { try { view?.dispose?.(); } catch (e) { console.warn(e); } view = null; }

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
    || SITES.find((x) => x.name.toLowerCase().includes(q) || x.url.toLowerCase().includes(q));
  if (s) go(s.id); else go('404', q);
}
function show(scroll = 0) {
  dispose();
  page.replaceChildren();
  const el = h('div.wb-site');
  page.append(el);
  let site = null;
  if (cur.id === 'home') { addr.value = 'www.riverfind.info'; homePage(el); }
  else if (!(site = siteOf(cur.id))) { addr.value = cur.arg && cur.id === '404' ? String(cur.arg) : 'www.' + cur.id + '.com'; notFound(el); }
  else {
    addr.value = site.url + (cur.arg && typeof cur.arg !== 'object' ? '/' + String(cur.arg).toLowerCase().replace(/[^a-z0-9]+/g, '-') : '');
    el.style.setProperty('--site', site.color || '#333');
    if (STORY && site.adult) ageGate(el, site); // (story mode: Flynn is 17, Dain 2026-12-15)
    else try { view = site.render(el, makeApi(site)) || null; } catch (e) { console.warn('site', site.id, e); el.replaceChildren(h('div.wb-err', h('h2', 'Something went wrong'), h('p', 'This page failed to load.'))); }
  }
  // a site that stops short of the bottom: the page under it takes the site's own background (no grey band)
  const top = el.childElementCount === 1 ? el.firstElementChild : el, bg = getComputedStyle(top).backgroundColor;
  page.style.background = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : '';
  root.querySelector('.wb-btn.back').disabled = !hist.length && cur.id === 'home';
  wallet.dataset.v = '';
  tick();
  page.scrollTop = scroll;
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
  // arrows / page keys / space scroll the page (focus it so the browser's own scrolling works)
  if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) && document.activeElement?.tagName !== 'BUTTON') {
    const d = { ArrowUp: -60, ArrowDown: 60, PageUp: -page.clientHeight * 0.9, PageDown: page.clientHeight * 0.9, ' ': page.clientHeight * 0.9, Home: -1e6, End: 1e6 }[e.key];
    e.preventDefault(); page.scrollBy({ top: d });
  }
}

// Story mode: Flynn is 17 (Dain, 2026-12-15: "he is too young to own businesses, trade stocks, or buy property right now"),
// so a site marked `adult` (what you need to be 18 for) shows its age check instead of the page
function ageGate(el, site) {
  el.classList.add('wb-age');
  el.append(h('div.wb-ageCard',
    h('div.wb-ageIco', site.icon || site.name[0]),
    h('h2', site.name),
    h('div.wb-age18', '18+'),
    h('p', `You must be 18 or older to ${site.adult}.`),
    h('p.wb-ageWhy', 'Date of birth on file: under 18. Come back on your 18th birthday.'),
    h('button.wb-ageBack', { onclick: () => back() }, 'Go back')));
}

// ---------- the home page: RiverFind ----------
function homePage(el) {
  el.classList.add('rf');
  const legacy = hooks.legacy().filter((l) => !siteOf(l.id));
  const all = [...SITES.map((s) => ({ ...s, open: () => go(s.id) })), ...legacy];
  const search = h('input.rf-q', { type: 'search', placeholder: 'Search the Quad Cities web', spellcheck: 'false', 'aria-label': 'Search' });
  const grid = h('div.rf-groups');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const list = all.filter((s) => !q || (s.name + ' ' + s.url + ' ' + groupOf(s)).toLowerCase().includes(q));
    grid.replaceChildren();
    for (const g of GROUPS) {
      const items = list.filter((s) => groupOf(s) === g);
      if (!items.length) continue;
      grid.append(h('section.rf-group', h('h2', g), h('div.rf-tiles', items.map((s) => h('button.rf-tile', { style: { '--c': s.color || '#456' }, onclick: s.open },
        h('span.rf-ico', s.icon || s.name[0]), h('b', s.name), h('small', s.url), STORY && s.adult ? h('i.rf-18', '18+') : null)))));
    }
    if (!grid.children.length) grid.append(h('p.rf-none', `No results for "${search.value}". Try "bank" or "news".`));
  };
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = grid.querySelector('.rf-tile'); if (first) first.click(); } });
  el.append(
    h('header.rf-head',
      h('div.rf-logo', h('span', 'river'), h('em', 'find'), h('svg', { viewBox: '0 0 120 14', 'aria-hidden': 'true', html: '<path d="M0 7 Q10 0 20 7 T40 7 T60 7 T80 7 T100 7 T120 7" fill="none" stroke="currentColor" stroke-width="3"/>' })),
      h('p.rf-tag', 'Quad Cities web directory'),
      h('div.rf-search', search, h('button.rf-go', { onclick: () => grid.querySelector('.rf-tile')?.click() }, 'Find'))),
    h('div.rf-body', grid, h('aside.rf-side', sideBits())));
  draw();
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
