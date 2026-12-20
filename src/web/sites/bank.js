// Quad City Bank & Rust: your bank account. Online from the phone it's a banking
// website; at an ATM in the world (src/atm.js) the same account comes up on the machine's screen. Money in the bank is
// safe when you die or get busted (the hospital bill and fines come out of cash), and website purchases take it first.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import { portfolio, now } from '../../market.js';
import { interestFor, nextInterest, RATE, CAP, bankRoom } from '../../economy.js';
import { STORY } from '../../story/mode.js';
const FULL = 'Your account is full ($8,000 max)';

const when = (t) => { const d = new Date(t); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
// interest: once a game day (economy.js tickInterest)
function interestLine(api) {
  const n = interestFor(api.bank()), ms = nextInterest(now()), mm = Math.floor(ms / 60000), ss = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return h('p.bk-int', n > 0 ? `Earns ${(RATE * 100).toFixed(1)}% a game day (up to ${money(CAP)}): next ${money(n)} in ${mm}:${ss}` : n < 0 ? `Overdrawn: ${money(-n)} interest in ${mm}:${ss}` : `Earns ${(RATE * 100).toFixed(1)}% a game day (every 38 minutes) on what's in it`);
}
function history(api, n = 30) {
  const tx = api.eco.tx.slice(0, n);
  if (!tx.length) return h('p.bk-empty', 'No transactions yet. Deposit some cash to get started.');
  return h('table.bk-tx', h('thead', h('tr', h('th', 'Date'), h('th', 'Description'), h('th', 'Amount'))),
    h('tbody', tx.map((x) => h('tr', h('td', when(x.t)), h('td', x.w), h('td' + (x.a < 0 ? '.out' : '.in'), (x.a > 0 ? '+' : '') + money(x.a))))));
}
// amount box + deposit / withdraw, with quick picks
function transfer(api) {
  const amt = h('input.bk-amt', { type: 'number', min: '1', step: '1', inputmode: 'numeric', placeholder: 'Amount', 'aria-label': 'Amount in dollars' });
  const val = () => Math.floor(+amt.value || 0);
  const act = (fn, ok, bad) => () => {
    const n = val(); if (n < 1) return api.note('Enter an amount', true);
    if (!fn(n)) return api.note(typeof bad === 'function' ? bad() : bad, true);
    api.note(ok.replace('$', money(n))); api.rerender();
  };
  const chip = (label, f) => h('button.bk-chip', { onclick: () => { amt.value = String(Math.max(0, Math.floor(f()))); amt.focus(); } }, label);
  return h('div.bk-transfer',
    h('div.bk-amtrow', h('span', '$'), amt),
    h('div.bk-chips', chip('$100', () => 100), chip('$500', () => 500), chip('$1,000', () => 1000), chip('All cash', () => api.cash()), chip('All bank', () => api.bank())),
    h('div.bk-acts',
      h('button.bk-btn', { onclick: act(api.deposit, 'Deposited $', () => (STORY && val() > bankRoom() ? FULL : 'You don\'t have that much cash')) }, 'Deposit cash'),
      h('button.bk-btn.alt', { onclick: act(api.withdraw, 'Withdrew $', 'Not enough in your account') }, 'Withdraw cash')));
}
const logo = () => h('div.bk-logo', h('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true', html: '<path d="M20 3 L37 13 V16 H3 V13 Z" fill="currentColor"/><rect x="6" y="18" width="4" height="13" fill="currentColor"/><rect x="14" y="18" width="4" height="13" fill="currentColor"/><rect x="22" y="18" width="4" height="13" fill="currentColor"/><rect x="30" y="18" width="4" height="13" fill="#c96a2b"/><rect x="3" y="33" width="34" height="4" fill="currentColor"/>' }),
  h('span', h('b', 'Quad City'), ' Bank & Rust'));

// the ATM screen: big buttons, GTA style
function atm(el, api) {
  el.classList.add('atm');
  const quick = (n) => h('button.atm-btn', { disabled: api.bank() < n, onclick: () => { if (api.withdraw(n)) { api.note(`Withdrew ${money(n)}`); api.rerender(); } } }, money(n));
  const mode = api.arg === 'atm-log' ? 'log' : 'main';
  el.append(h('div.atm-screen',
    h('header.atm-head', logo(), h('span', 'ATM · Card accepted')),
    h('div.atm-bal', h('div', h('small', 'Account balance'), h('b', money(api.bank()))), h('div', h('small', 'Cash'), h('b', money(api.cash())))),
    mode === 'log' ? h('div.atm-log', h('h2', 'Recent transactions'), history(api, 12), h('button.atm-btn.wide', { onclick: () => api.back() }, '‹ Back'))
      : h('div.atm-main',
        h('h2', 'Withdraw'), h('div.atm-grid', [20, 100, 500, 1000, 5000].map(quick), h('button.atm-btn', { disabled: api.bank() < 1, onclick: () => { const n = api.bank(); if (api.withdraw(n)) { api.note(`Withdrew ${money(n)}`); api.rerender(); } } }, 'All')),
        h('h2', 'Deposit'), h('div.atm-grid', h('button.atm-btn.dep', { disabled: api.cash() < 1, onclick: () => { const n = Math.min(api.cash(), bankRoom()); if (n < 1) return api.note(FULL, true); if (api.deposit(n)) { api.note(`Deposited ${money(n)}`); api.rerender(); } } }, 'Deposit all cash')),
        h('h2', 'Other amount'), transfer(api),
        h('div.atm-grid', h('button.atm-btn.wide', { onclick: () => api.go('bank', 'atm-log') }, 'Transaction log'), h('button.atm-btn.wide.exit', { onclick: () => api.close() }, 'Take card · Exit')))));
}
registerSite({
  id: 'bank', name: 'Quad City Bank & Rust', url: 'www.qcbankandrust.com', color: '#1f4e8c', icon: '🏦', group: 'Money and Services',
  side(api) { return h('div', h('h3', 'Quad City Bank & Rust'), h('p.bk-sidebal', money(api.bank())), h('a', { href: '#', onclick: (e) => { e.preventDefault(); api.go('bank'); } }, 'Online banking ›')); },
  render(el, api) {
    el.classList.add('bk');
    if (api.from === 'atm' && String(api.arg || '').startsWith('atm')) return atm(el, api);
    const pf = portfolio(), name = api.ctx?.name?.() || 'customer';
    el.append(
      h('header.bk-head', logo(), h('nav', h('span', 'Accounts'), h('span', 'Transfers'), h('a', { href: '#', onclick: (e) => { e.preventDefault(); api.go('stocks'); } }, 'Investing'), h('span', 'Help')), h('span.bk-sec', '🔒 Signed in')),
      h('div.bk-hero', h('div', h('h1', `Welcome back, ${name}.`)),
        h('div.bk-total', h('small', 'Total net worth'), h('b', money(api.bank() + api.cash() + pf.value)))),
      h('div.bk-cards',
        h('div.bk-card.main', h('small', 'Everyday Checking ··4471'), h('b', money(api.bank())), h('p', 'Kept when you die. Used first for website purchases.'), interestLine(api)),
        h('div.bk-card', h('small', 'Cash on hand'), h('b', money(api.cash())), h('p', 'Hospital bills and fines come out of cash. Deposit it to keep it safe.')),
        h('div.bk-card.link', { onclick: () => api.go('stocks') }, h('small', 'BargeX investments'), h('b', money(pf.value)), h('p', pf.cost ? `${pf.value >= pf.cost ? '▲' : '▼'} ${money(pf.value - pf.cost)} since you bought` : 'Buy shares on BargeX ›'))),
      h('div.bk-cols',
        h('section.bk-panel', h('h2', 'Move money'), transfer(api), h('p.bk-fine', 'ATMs: at banks and gas stations across the Quad Cities.')),
        h('section.bk-panel.wide', h('h2', 'Recent activity'), history(api))),
      h('footer.bk-foot', '© Quad City Bank & Rust'));
  },
});
