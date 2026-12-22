// Blackjack: 6-deck shoe, the dealer peeks on A/10 and stands on all 17s, blackjack pays 3:2, no insurance.
// Hit, stand, double on any first two cards (after a split too), split a pair up to four hands (split aces get one
// card each, and 21 on a split hand is not a blackjack).
import { el, money, sfx, shuffle, sleep } from './core.js';
import { bjWin, bjDealerCard, bjPlayerCard, bjTilt, bjRtp, capped, short, luckWant, luckDone } from '../econ.js'; // (house odds and admin odds: src/econ.js)

const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const DEALERS = ['Rosa', 'Marcus', 'Jolene', 'Dwayne', 'Priya'];
export const cardVal = (c) => (c.r === 'A' ? 11 : ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r);
export function total(hand) {
  let t = 0, aces = 0;
  for (const c of hand) { t += cardVal(c); if (c.r === 'A') aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { t, soft: aces > 0 && t <= 21 };
}
const isBJ = (h) => h.length === 2 && total(h).t === 21;
export const MAX_HANDS = 4;
// what a finished hand gets back (stake included) against the dealer's final cards; m = what winnings pay (1 = as
// always: 3 to 2 on a blackjack, 1 to 1 on a win)
export function settle(hand, dealer, m = 1) {
  const p = total(hand.cards).t, d = total(dealer).t, bj = isBJ(hand.cards) && !hand.split, dbj = isBJ(dealer);
  if (p > 21) return { res: 'lose', back: 0 };
  if (bj && !dbj) return { res: 'bj', back: hand.stake * (1 + 1.5 * m) };
  if (dbj && !bj) return { res: 'lose', back: 0 };
  if (bj && dbj) return { res: 'push', back: hand.stake };
  if (d > 21 || p > d) return { res: 'win', back: hand.stake * (1 + m) };
  return p === d ? { res: 'push', back: hand.stake } : { res: 'lose', back: 0 };
}

export default function blackjack(ctx) {
  const dealer = DEALERS[Math.floor(Math.random() * DEALERS.length)];
  const felt = el('div', 'mg-felt', `
    <div class="mg-bj-row"><div class="mg-bj-label">Dealer · ${dealer} <b class="mg-bj-tot" data-d></b></div><div class="mg-hand" data-dh></div></div>
    <div class="mg-bj-rules"></div>
    <div class="mg-bj-hands" data-ph></div>
    <div class="mg-bj-fine">Double on any two cards · Split pairs up to ${MAX_HANDS} hands · No insurance</div>`);
  const side = el('div', 'mg-side mg-actions');
  const btn = (label, key, fn) => { const b = el('button', 'mg-btn', `${label} <kbd>${key}</kbd>`); b.type = 'button'; b.addEventListener('click', fn); side.append(b); return b; };
  const dealB = btn('Deal', 'Space', deal), hitB = btn('Hit', 'H', hit), standB = btn('Stand', 'S', () => stand()), dblB = btn('Double', 'D', double), splitB = btn('Split', 'P', split);
  ctx.body.append(felt, side);
  ctx.keys('<kbd>Space</kbd> Deal <kbd>H</kbd> Hit <kbd>S</kbd> Stand <kbd>D</kbd> Double <kbd>P</kbd> Split <kbd>←</kbd><kbd>→</kbd> Bet');
  const $ = (s) => felt.querySelector(s);
  const dh = $('[data-dh]'), ph = $('[data-ph]');
  // the table's rules line says what wins pay (an admin change shows here from the next deal)
  const rules = () => { const m = bjWin(); $('.mg-bj-rules').textContent = (m === 1 ? 'Blackjack pays 3 to 2' : `Blackjack pays ${short(1.5 * m)} to 1 · Wins pay ${short(m)} to 1`) + ' · Dealer stands on all 17s'; return m; };
  let winM = rules();

  // hands: [{ cards, stake, box, cardsEl, totEl, chipEl, done, split, aces }]
  let shoe = [], phase = 'bet', hands = [], cur = 0, dealerH = [], holeEl = null;
  function fillShoe() { shoe = shuffle(Array.from({ length: 6 }, () => SUITS.flatMap((s) => RANKS.map((r) => ({ r, s })))).flat()); }
  fillShoe();

  function cardEl(c, down) {
    const red = c.s === '♥' || c.s === '♦';
    return el('div', `mg-card${red ? ' red' : ''}${down ? ' down' : ''}`,
      `<div class="mg-card-in"><div class="mg-face"><b>${c.r}<i>${c.s}</i></b><span>${['J', 'Q', 'K'].includes(c.r) ? c.r : c.s}</span><b class="br">${c.r}<i>${c.s}</i></b></div><div class="mg-back"><span>V</span></div></div>`);
  }
  let lw = null, tilt = 0; // this hand's luck and the dealer's tilt with it
  function newHand(stake, cards = []) {
    const box = el('div', 'mg-bj-hand', '<div class="mg-hand"></div><div class="mg-bj-label"><b class="mg-bj-tot"></b><span class="mg-chipstack"></span><i class="mg-bj-res"></i></div>');
    const h = { cards, stake, box, cardsEl: box.querySelector('.mg-hand'), totEl: box.querySelector('.mg-bj-tot'), chipEl: box.querySelector('.mg-chipstack'), resEl: box.querySelector('.mg-bj-res'), done: false, split: false, aces: false };
    return h;
  }
  async function draw(hand, down = false, dealerHit = false) {
    const bite = lw && lw.W < 1;
    const c = dealerHit ? bjDealerCard(shoe, (x) => total([...dealerH, x]).t, tilt, bite ? 3 : 1) : bite && hand && hand.cards.length >= 2 ? bjPlayerCard(shoe, (x) => total([...hand.cards, x]).t) : shoe.pop();
    const box = hand ? hand.cardsEl : dh;
    (hand ? hand.cards : dealerH).push(c);
    const e = cardEl(c, down); box.append(e); sfx.card();
    if (down) holeEl = e;
    showTotals(); await sleep(380);
    return c;
  }
  const staked = () => hands.reduce((a, h) => a + (h.done === 'paid' ? 0 : h.stake), 0);
  function showTotals() {
    const d = total(holeEl ? dealerH.slice(0, 1) : dealerH);
    $('[data-d]').textContent = dealerH.length ? d.t : '';
    hands.forEach((h, i) => {
      const p = total(h.cards);
      h.totEl.textContent = h.cards.length ? (p.soft && p.t < 21 && !h.done ? `${p.t - 10} / ${p.t}` : p.t) : '';
      h.chipEl.textContent = money(h.stake);
      h.box.classList.toggle('on', phase === 'play' && i === cur && hands.length > 1);
    });
    ctx.stake(staked());
  }
  const hand = () => hands[cur];
  const canDouble = () => phase === 'play' && hand()?.cards.length === 2 && !hand().aces && ctx.cash() >= hand().stake;
  const canSplit = () => {
    const h = hand();
    return phase === 'play' && h?.cards.length === 2 && hands.length < MAX_HANDS && cardVal(h.cards[0]) === cardVal(h.cards[1]) && !h.aces && ctx.cash() >= h.stake;
  };
  function buttons() {
    dealB.disabled = phase !== 'bet';
    hitB.disabled = standB.disabled = phase !== 'play';
    dblB.disabled = !canDouble();
    splitB.disabled = !canSplit();
  }
  async function reveal() { if (!holeEl) return; holeEl.classList.remove('down'); holeEl = null; sfx.card(); showTotals(); await sleep(550); }

  async function deal() {
    if (phase !== 'bet' || ctx.closed) return;
    if (!ctx.charge(ctx.bet)) return;
    winM = rules();
    lw = luckWant(ctx.chips, ctx.bet, bjRtp()); tilt = bjTilt(lw.W < 1 ? 1 : lw.W); // the player's own luck (src/luck.js): the dealer's draws
    if (shoe.length < 78) { fillShoe(); ctx.say('Fresh shoe, six decks shuffled', '', 1600); }
    dealerH = []; holeEl = null; dh.innerHTML = ''; ph.innerHTML = '';
    hands = [newHand(ctx.bet)]; cur = 0; ph.append(hands[0].box);
    phase = 'deal'; ctx.busy = true; ctx.lockBet(true); buttons(); sfx.chip(); ctx.say('');
    await draw(hands[0]); await draw(null); await draw(hands[0]); await draw(null, true);
    if (ctx.closed) return;
    const up = dealerH[0];
    if (cardVal(up) >= 10) { // the dealer peeks under a 10 or an ace
      ctx.say(`${dealer} checks the hole card…`); await sleep(900);
      if (ctx.closed) return;
      if (isBJ(dealerH)) { await reveal(); return finish('Dealer has blackjack'); }
      ctx.say(`${dealer} doesn't have it.`);
    }
    if (isBJ(hands[0].cards)) { await reveal(); return finish(); }
    phase = 'play'; ctx.busy = false; buttons(); showTotals();
    prompt();
  }
  function prompt() {
    const h = hand(), more = [canDouble() && 'double', canSplit() && 'split'].filter(Boolean);
    const which = hands.length > 1 ? `Hand ${cur + 1}: ${total(h.cards).t}. ` : '';
    ctx.say(`${which}${dealer} shows ${dealerH[0].r}. Hit, stand${more.length ? ', ' + more.join(' or ') : ''}?`);
  }
  async function hit() {
    if (phase !== 'play') return;
    ctx.act('tap'); phase = 'deal'; ctx.busy = true; buttons();
    await draw(hand());
    if (ctx.closed) return;
    const t = total(hand().cards).t;
    if (t > 21) { ctx.say(hands.length > 1 ? `Hand ${cur + 1} busts` : 'Bust', 'bad'); sfx.lose(); await sleep(500); return next(); }
    if (t === 21) return next();
    phase = 'play'; ctx.busy = false; buttons(); showTotals(); prompt();
  }
  async function double() {
    if (!canDouble()) return;
    if (!ctx.charge(hand().stake)) return;
    hand().stake *= 2; sfx.chip(); phase = 'deal'; ctx.busy = true; buttons(); showTotals();
    await draw(hand());
    if (ctx.closed) return;
    if (total(hand().cards).t > 21) { ctx.say('Bust', 'bad'); sfx.lose(); await sleep(500); }
    next();
  }
  async function split() {
    if (!canSplit()) return;
    const h = hand();
    if (!ctx.charge(h.stake)) return;
    sfx.chip(); phase = 'deal'; ctx.busy = true; buttons();
    const b = newHand(h.stake, [h.cards.pop()]); b.split = h.split = true; b.aces = h.aces = h.cards[0].r === 'A';
    h.cardsEl.lastChild.remove(); b.cardsEl.append(cardEl(b.cards[0]));
    hands.splice(cur + 1, 0, b); h.box.after(b.box);
    showTotals(); await sleep(300);
    await draw(h);
    if (ctx.closed) return;
    if (h.aces || total(h.cards).t === 21) return next(); // split aces: one card each
    phase = 'play'; ctx.busy = false; buttons(); showTotals(); prompt();
  }
  function stand() { if (phase === 'play') { ctx.act('fold'); next(); } }
  // this hand is done: on to the next one (a split hand gets its second card now), or the dealer's turn
  async function next() {
    hand().done = true;
    while (++cur < hands.length) {
      const h = hand();
      phase = 'deal'; ctx.busy = true; buttons(); showTotals();
      if (h.cards.length < 2) await draw(h);
      if (ctx.closed) return;
      if (h.aces || total(h.cards).t === 21) { h.done = true; continue; }
      phase = 'play'; ctx.busy = false; buttons(); showTotals(); prompt();
      return;
    }
    cur = hands.length - 1;
    phase = 'dealer'; ctx.busy = true; buttons();
    await reveal();
    if (hands.some((h) => total(h.cards).t <= 21 && !(isBJ(h.cards) && !h.split))) { // nothing to draw for when every hand is bust
      while (total(dealerH).t < 17 && !ctx.closed) { await sleep(250); await draw(null, false, true); }
    }
    if (ctx.closed) return;
    const d = total(dealerH).t;
    finish(d > 21 ? `${dealer} busts with ${d}` : `${dealer} has ${d}`);
  }
  function finish(why = '') {
    if (ctx.closed) return;
    let back = 0, bet = 0, best = 'lose';
    const RANK = { lose: 0, push: 1, win: 2, bj: 3 };
    for (const h of hands) {
      const r = settle(h, dealerH, winM);
      back += r.back; bet += h.stake;
      if (RANK[r.res] > RANK[best]) best = r.res;
      h.resEl.textContent = { bj: 'Blackjack', win: 'Win', lose: total(h.cards).t > 21 ? 'Bust' : 'Lose', push: 'Push' }[r.res];
      h.resEl.className = 'mg-bj-res ' + r.res;
      h.done = 'paid';
    }
    if (winM !== 1) back = Math.round(back); if (back > bet) back = Math.max(bet, capped(back)); // (cap: src/econ.js)
    if (back) ctx.pay(back, back > bet ? 'Blackjack' : undefined);
    if (lw) { luckDone(ctx.chips, bet, back, lw.tag); lw = null; }
    const gain = back - bet;
    const head = hands.length === 1 ? { bj: 'Blackjack!', win: 'You win', lose: 'You lose', push: 'Push' }[best]
      : gain > 0 ? 'You come out ahead' : gain < 0 ? 'The house wins' : 'Even';
    const tone = gain > 0 ? 'good' : gain < 0 ? 'bad' : '';
    ctx.say(`<b>${head}</b>${why ? ` · ${why}` : ''}${gain ? ` · <b class="mg-money">${gain > 0 ? '+' : ''}${money(gain)}</b>` : ''}`, tone);
    (gain < 0 ? sfx.lose : gain === 0 ? sfx.click : sfx.win)();
    if (best === 'bj' && hands.length === 1) for (let i = 0; i < 5; i++) sfx.coin(0.3 + i * 0.08);
    ctx.result(gain > 0);
    phase = 'bet'; ctx.busy = false; ctx.lockBet(false); buttons(); showTotals();
  }

  buttons();
  ctx.say(`${dealer} nods. Set your bet and deal.`);
  return {
    key(e) {
      if (e.code === 'Space' || e.key === 'Enter') { deal(); return true; }
      if (e.code === 'KeyH') { hit(); return true; }
      if (e.code === 'KeyS') { stand(); return true; }
      if (e.code === 'KeyD') { double(); return true; }
      if (e.code === 'KeyP') { split(); return true; }
      return false;
    },
    hold: () => (phase === 'play' ? 'Finish the hand first' : ''),
    close(forced) { if (forced && phase !== 'bet') ctx.pay(staked()); }, // dragged away mid-hand: the bets come back
  };
}
