// Minigames: slots, blackjack, roulette, darts and pool as full-screen GTA-style overlays.
// start(kind, opts) -> Promise<{ won, net }>. While one is open it owns the keyboard and mouse;
// the world keeps rendering behind a dim backdrop. Money goes through economy.js (spend / addCash).
import { eco, spend, addCash, spendChips, addChips } from '../economy.js';
import { el, money, sfx } from './core.js';
import * as stage from './stage.js';
import * as playact from '../playact.js';
// each game's own module loads the first time it's played (most sessions never sit down at a table)
const slots = () => import('./slots.js'), blackjack = () => import('./blackjack.js'), roulette = () => import('./roulette.js'),
  darts = () => import('./darts.js'), pool = () => import('./pool.js'), wheel = () => import('./wheel.js'), poker = () => import('./poker.js');
const craps = () => import('./craps.js'), baccarat = () => import('./baccarat.js'), threecard = () => import('./threecard.js'), videopoker = () => import('./videopoker.js'), keno = () => import('./keno.js'), races = () => import('./races.js'); // (rules, odds and limits: rules2.js)
// the activities (src/activities/*: Phase 10, ACT-21): played free, prizes paid by the activity itself
const fishing = () => import('./fishing.js'), golf = () => import('./golf.js'), bowling = () => import('./bowling.js'), trap = () => import('./trap.js'), batting = () => import('./batting.js');
// played on the real machines, course and lanes (src/activities/fun.js): world = no panel over the picture
const skee = () => import('./skeeball.js'), hoops = () => import('./hoops.js'), whack = () => import('./whack.js'), claw = () => import('./claw.js'), cabinet = () => import('./cabinet.js'),
  minigolf = () => import('./minigolf.js'), axes = () => import('./axes.js');

// the gas stations' scratch-off tickets (src/scratch.js)
const scratch = () => import('./scratch.js');

const GAMES = {
  // bets: the steps the bet goes through (the first and last are the table limits)
  // (table limits raised, Dain 2026-12-18: "increase the cap of the amount people can gamble")
  slots: { load: slots, title: 'Arnett Slots', sub: 'Riverboat Casino', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000] },
  blackjack: { load: blackjack, title: 'Blackjack', sub: 'Riverboat Casino', bets: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000] },
  roulette: { load: roulette, title: 'Roulette', sub: 'Riverboat Casino · European wheel', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 25000, 50000, 100000], chips: true },
  wheel: { load: wheel, title: 'Lucky Wheel', sub: 'Riverboat Casino · One free spin a day', bets: [0], free: true },
  poker: { load: poker, title: "Texas Hold'em", sub: 'Player vs player · No limit', bets: [0], free: true }, // (src/poker.js: real players at one table)
  craps: { load: craps, title: 'Craps', sub: 'Riverboat Casino · 3-4-5x odds', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 25000, 50000, 100000], chips: true },
  baccarat: { load: baccarat, title: 'Baccarat', sub: 'Riverboat Casino · Eight decks', bets: [10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 25000, 50000, 100000, 250000], chips: true },
  threecard: { load: threecard, title: 'Three Card Poker', sub: 'Riverboat Casino', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 25000, 50000, 100000], chips: true },
  videopoker: { load: videopoker, title: 'Video Poker', sub: 'Jacks or Better', bets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2000], chips: true },
  keno: { load: keno, title: 'Keno', sub: 'Riverboat Casino', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500] },
  races: { load: races, title: 'The Races', sub: 'Win, place and trifecta', bets: [5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 25000, 50000, 100000] },
  scratch: { load: scratch, title: 'Scratch-Offs', sub: 'Quad Cities Lottery', bets: [0], free: true },
  // world: played in the room itself (stage.js), the stake picked on the game's own card
  darts: { load: darts, title: 'Darts', sub: '', bets: [0], free: true, world: true },
  pool: { load: pool, title: '8-Ball', sub: '', bets: [0], free: true, world: true },
  fishing: { load: fishing, title: 'Fishing', sub: 'Upper Mississippi', bets: [0], free: true },
  golf: { load: golf, title: 'Golf', sub: 'Duck Creek Golf Course', bets: [0], free: true },
  bowling: { load: bowling, title: 'Bowling', sub: '', bets: [0], free: true, world: true },
  batting: { load: batting, title: 'Batting cage', sub: '', bets: [0], free: true, world: true },
  trap: { load: trap, title: 'Trap Shooting', sub: "Bi-State Sportsman's Club · Colona", bets: [0], free: true },
  skee: { load: skee, title: 'Alley Roll', sub: 'Arcade', bets: [0], free: true },
  hoops: { load: hoops, title: 'Levee Hoops', sub: 'Arcade', bets: [0], free: true },
  whack: { load: whack, title: 'Whack-A-Carp', sub: 'Arcade', bets: [0], free: true },
  claw: { load: claw, title: 'Catfish Claw', sub: 'Arcade', bets: [0], free: true },
  cabinet: { load: cabinet, title: 'Arcade', sub: 'Arcade', bets: [0], free: true },
  minigolf: { load: minigolf, title: 'Mini Golf', sub: "Li'l Mississippi Golf", bets: [0], free: true },
  axes: { load: axes, title: 'Axe Throwing', sub: 'Brady Street Axe Co.', bets: [0, 25, 50, 100, 250] },
};

let cur = null, opening = null; // { kind, leave }; opening: { cancelled } while a game's module is on its way
// main.js checks this so the pointer unlock a minigame causes doesn't open the pause menu
export const isOpen = () => !!cur;
export const current = () => cur?.kind || null; // which game is open (main.js poses the player for it)
// Force-close whatever is open (player died, got arrested...): bets still on the table or mid-round are refunded.
// (the tab going away in the middle of a round: these settle what's on the table, before the last save goes out)
const SETTLES = ['craps', 'baccarat', 'threecard', 'videopoker', 'keno', 'races'];
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { if (SETTLES.includes(cur?.kind)) close(); }, { capture: true });
export function close() { cur?.leave(true); if (opening) opening.cancelled = true; } // (a game still loading doesn't open)

export function start(kind, opts = {}) {
  const def = GAMES[kind];
  if (!def) return Promise.reject(new Error('Unknown minigame: ' + kind));
  if (cur || opening) return Promise.resolve({ won: false, net: 0 });
  const o = (opening = { cancelled: false });
  return Promise.all([def.load(), def.world ? stage.ready() : 0]).then(([m]) => {
    opening = null;
    if (o.cancelled) return { won: false, net: 0 };
    return new Promise((resolve) => open(kind, { ...def, make: m.default }, opts, resolve));
  }, (e) => { opening = null; throw e; });
}

function open(kind, def, opts, resolve) {
  const root = el('div', def.world ? 'mg mg-w' : 'mg', `
    <div class="mg-panel mg-k-${kind}" role="dialog" aria-label="${def.title}">
      <h2 class="mg-title"></h2>
      <div class="mg-sub"><span class="mg-subt"></span><span class="mg-stats"><span><span class="mg-wal">Cash</span> <b class="mg-cash"></b></span><span class="mg-st-stake">On the table <b class="mg-stake"></b></span><span>Session <b class="mg-net"></b></span></span></div>
      <div class="mg-body"></div>
      <div class="mg-msg" aria-live="polite"></div>
      <div class="mg-foot"><div class="mg-bets"></div><div class="mg-keys"></div><button class="mg-leave" type="button">Leave <kbd>Esc</kbd></button></div>
    </div>`);
  const $ = (s) => root.querySelector(s);
  $('.mg-title').textContent = opts.title || def.title;
  $('.mg-subt').textContent = opts.sub || def.sub;
  const cashEl = $('.mg-cash'), msgEl = $('.mg-msg'), betsEl = $('.mg-bets'), stakeEl = $('.mg-stake'), netEl = $('.mg-net');
  const bets = def.bets, paid = bets.filter((b) => b > 0);
  if (paid.length > 1 && !opts.title) $('.mg-subt').textContent += ` · Limits ${money(paid[0])} to ${money(paid[paid.length - 1])}`;

  // ---------- bet stepper (GTA V style: < $50 >) ----------
  const want = opts.bet ?? bets[1]; // closest step to what the caller asked for
  let betI = bets.reduce((bi, b, i) => (Math.abs(b - want) < Math.abs(bets[bi] - want) ? i : bi), 0);
  betsEl.innerHTML = `<span>${def.chips ? 'Chip' : 'Bet'}</span><button type="button" data-d="-1" aria-label="Lower">&#9664;</button><b class="mg-betv"></b><button type="button" data-d="1" aria-label="Raise">&#9654;</button>`;
  const betV = betsEl.querySelector('.mg-betv'), [downB, upB] = betsEl.querySelectorAll('button');
  const showBet = () => { betV.textContent = bets[betI] ? money(bets[betI]) : 'Free'; downB.disabled = betI === 0; upB.disabled = betI === bets.length - 1; };
  const stepBet = (d) => {
    if (ctx.betLocked) return;
    const i = Math.max(0, Math.min(bets.length - 1, betI + d));
    if (i === betI) return;
    betI = i; showBet(); sfx.chip(); ctx.onBet?.();
  };
  downB.addEventListener('click', () => stepBet(-1)); upB.addEventListener('click', () => stepBet(1));
  betsEl.hidden = !!def.free; // (the Lucky Wheel: nothing to bet)
  showBet();

  // in a casino every bet is in chips (bought at the cashier cage); the bars' pool and darts are played for cash
  const CH = !!opts.chips, wallet = () => (CH ? eco.chips : eco.cash);
  if (CH) $('.mg-wal').textContent = 'Chips';
  let net = 0, wins = 0, losses = 0, msgTimer = 0;
  const ctx = {
    kind, opts, root, sfx, chips: CH, body: $('.mg-body'), busy: false, betLocked: false, closed: false,
    get bet() { return bets[betI]; },
    cash: wallet,
    charge(n) { if (n <= 0) return true; if (!(CH ? spendChips(n) : spend(n))) { ctx.say(CH ? `Not enough chips (${money(n)}): buy more at the cashier cage` : `Not enough cash (${money(n)})`, 'bad'); sfx.lose(); return false; } net -= n; playact.event('bet'); return true; },
    pay(n, why) { if (n <= 0) return; if (CH) addChips(n); else addCash(n, why); net += n; },
    paid(n) { if (n > 0) net += n; }, // (a prize the caller already paid: activities' done() -> { pay })
    stake(n) { stakeEl.textContent = money(n); stakeEl.parentNode.classList.toggle('on', n > 0); }, // what's riding on this round
    result(won) { won ? wins++ : losses++; playact.event('result', won); },
    act(k, hold) { playact.event(k, hold); }, // (your character's gesture: playact.js)
    lockBet(b) { ctx.betLocked = b; betsEl.classList.toggle('locked', b); },
    keys(html) { $('.mg-keys').innerHTML = html; },
    say(text, tone = '', ms = 0) {
      msgEl.innerHTML = text; msgEl.className = 'mg-msg ' + tone;
      clearTimeout(msgTimer); if (ms) msgTimer = setTimeout(() => { msgEl.textContent = ''; }, ms);
    },
  };

  if (def.world) stage.open();
  let game;
  try { game = def.make(ctx); } catch (e) { if (def.world) stage.close(); throw e; }

  // ---------- input takeover ----------
  const onKey = (e) => {
    e.stopPropagation(); // main.js listens on window in the bubble phase; keep the player still
    if (e.repeat && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.key === 'Escape') { e.preventDefault(); if (!game.esc?.()) leave(); return; } // (esc: a shot half loaded is put down first)
    if (game.key?.(e)) { e.preventDefault(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepBet(e.key === 'ArrowLeft' ? -1 : 1); }
    if (e.code === 'Space') e.preventDefault();
  };
  const onKeyUp = (e) => game.keyup?.(e);
  const stop = (e) => e.stopPropagation();
  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKeyUp, true);
  for (const t of ['mousedown', 'mouseup', 'click', 'mousemove', 'wheel', 'contextmenu', 'pointerdown', 'pointerup']) root.addEventListener(t, stop);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  // clicked buttons don't keep focus, or the next Space would press them again (Space after clicking Hit = another hit)
  root.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('.mg-leave').addEventListener('click', () => leave());

  dispatchEvent(new Event('blur')); // main.js clears held keys and the fire button on blur
  document.exitPointerLock?.();
  document.body.append(root); if (!def.world) dock();
  root.tabIndex = -1; root.focus({ preventScroll: true });

  let wasBusy = false, last = performance.now(), raf = 0, shownCash = -1, shownNet = NaN;
  ctx.stake(0);
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (wallet() !== shownCash) { shownCash = wallet(); cashEl.textContent = money(shownCash); }
    if (net !== shownNet) { shownNet = net; netEl.textContent = (net > 0 ? '+' : '') + money(net); netEl.className = 'mg-net' + (net > 0 ? ' up' : net < 0 ? ' down' : ''); }
    if (ctx.busy !== wasBusy) { wasBusy = ctx.busy; playact.event('busy', wasBusy); }
    game.frame?.(dt, now / 1000);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  cur = { kind, leave };

  // room enough: the panel stands on the right and you're seen at the table beside it; if it won't fit, it's in the middle as before
  function dock() {
    if (!playact.on() || !playact.dockable()) { root.classList.remove('dock'); return; }
    root.classList.add('dock'); const p = root.querySelector('.mg-panel'); if (p.scrollHeight > p.clientHeight + 4) root.classList.remove('dock');
  }
  addEventListener('resize', dock);
  function leave(forced = false) {
    if (ctx.closed) return;
    if (ctx.busy && !forced) { ctx.say('Hang on, let it finish', 'bad', 1500); return; }
    const hold = !forced && game.hold?.(); // (a hand still being played: finish it first)
    if (hold) { ctx.say(hold, 'bad', 2000); return; }
    ctx.closed = true;
    game.close?.(forced); if (def.world) stage.close(); // refunds unplayed chips; Esc forfeits a game in progress, a forced close refunds it
    cancelAnimationFrame(raf); clearTimeout(msgTimer);
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onKeyUp, true);
    root.remove(); cur = null; removeEventListener('resize', dock);
    // give the mouse back to the game. Leave-button clicks get it; Esc isn't a user gesture so the browser refuses,
    // and the next click on the game canvas grabs it (main.js) instead of a pause menu popping up
    if (!forced) try { document.getElementById('game')?.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not allowed here */ }
    resolve({ won: wins > losses || (wins === losses && net > 0), net });
  }
}
