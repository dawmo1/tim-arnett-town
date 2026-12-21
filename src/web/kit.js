// The phone sites' style kit (review UIX-IDEA-5): one set of building blocks so every site has the same header, tabs,
// cards, buttons, inputs, empty states and footer, each in its own colours. The CSS is social.css (.wk...): a site
// sets its look with CSS variables on its page (theme below), never by restyling the parts.
//   const page = sitePage({ accent: '#c62828', bg: '#141012' });
//   page.append(siteHead({ logo: 'LOOSE ENDS', tag: 'Discreet classifieds', api }), tabs([...], cur, pick), card(...));
// Theme keys -> variables: bg, fg, muted, card, line, accent, accentFg (text on the accent), head (the header's
// background), font, logoFont. Unset keys keep the kit's dark default. Sites on the kit: goals.js, looseends.js.
import { h, money } from './dom.js';

const VARS = { bg: '--wk-bg', fg: '--wk-fg', muted: '--wk-muted', card: '--wk-card', line: '--wk-line', accent: '--wk-accent', accentFg: '--wk-accent-fg', head: '--wk-head', font: '--wk-font', logoFont: '--wk-logo-font' };
export function sitePage(theme = {}, cls = '') {
  const style = {};
  for (const [k, v] of Object.entries(theme)) if (VARS[k] && v) style[VARS[k]] = v;
  return h('div.wk', { cls, style });
}
// the header: the logo (text or a node), a tag line, and the wallet (bank + cash from the browser's api) or `right`
export function siteHead({ logo, tag = '', api = null, wallet = !!api, right = null, extra = null } = {}) {
  return h('header.wkHead',
    h('div.wkBrand', typeof logo === 'string' ? h('b.wkLogo', logo) : logo, tag ? h('span.wkTag', tag) : null),
    right || (wallet && api ? h('div.wkWallet', h('span', h('small', 'Bank'), money(api.bank())), h('span', h('small', 'Cash'), money(api.cash()))) : null),
    extra);
}
// a tab bar: list = [[id, label], ...]; on(id) when one is picked
export const tabs = (list, cur, on) => h('nav.wkTabs', list.map(([id, label]) => h('button', { type: 'button', cls: id === cur ? 'on' : '', 'aria-pressed': String(id === cur), onclick: () => on(id) }, label)));
export const body = (...kids) => h('div.wkBody', ...kids);
export const card = (...kids) => h('section.wkCard', ...kids);
export const heading = (text) => h('h4.wkH', text);
// a button: kind 'primary' (the accent), 'secondary', 'danger' or 'gold'; sub = a small second line; off = disabled
export function btn(label, { sub = '', on = null, kind = 'primary', off = false, type = 'button' } = {}) {
  return h('button.wkBtn', { type, cls: kind + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
}
export const actions = (...btns) => h('div.wkActs', ...btns);
// an input (attrs as dom.js h(): type, value, placeholder, oninput...); field() puts a label over it
export const input = (attrs = {}) => h('input.wkInput', { type: 'text', autocomplete: 'off', spellcheck: 'false', ...attrs });
export const field = (label, el) => h('label.wkField', h('span', label), el);
// a list row: the main part (title + sub), something at its right; opts: { lead (a node or text before it), on (click), cls }
export function row(title, sub = '', right = null, { lead = null, on = null, cls = '' } = {}) {
  return h(on ? 'button.wkRow' : 'div.wkRow', { cls, onclick: on, type: on ? 'button' : undefined },
    lead !== null ? h('span.wkLead', lead) : null,
    h('span.wkMain', h('b', title), sub ? (sub instanceof Node ? sub : h('em', sub)) : null),
    right !== null ? (right instanceof Node ? right : h('strong.wkRight', right)) : null);
}
export const list = (...rows) => h('div.wkList', ...rows);
// a choice of a few things (people, amounts): items = [{ id, label, sub? }], on(id)
export const chips = (items, cur, on) => h('div.wkChips', items.map((it) => h('button.wkChip', { type: 'button', cls: it.id === cur ? 'on' : '', onclick: () => on(it.id) }, it.label, it.sub ? h('em', ` ${it.sub}`) : null)));
export const bar = (frac, label = '') => h('div.wkBar', h('i', { style: { width: `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` } }), label ? h('span', label) : null);
export const note = (text) => h('p.wkNote', text);
export const warn = (title, text = '') => h('div.wkWarn', h('b', title), text ? h('span', text) : null);
export const empty = (title, sub = '') => h('div.wkEmpty', h('b', title), sub ? h('p', sub) : null);
export const foot = (text) => h('footer.wkFoot', text);
