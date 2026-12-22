// Texas Hold'em against other players (src/poker.js runs the table; this is the screen). Pick an empty seat to sit down
// with a buy-in from your chips; Esc stands you up with whatever is in front of you. Keys: F fold, C check / call,
// R raise (the slider, the up / down arrows or the Min / Half pot / Pot / All in buttons set how much). The table is a stage of
// a fixed shape and everything on it is sized from its width (cqw in style.css), so nothing moves or squashes when the
// controls under it change.
import * as P from '../poker.js';
import { el, money, sfx } from './core.js';
import { eco } from '../economy.js';
import { net } from '../net.js';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const card = (c, cls = '') => {
  if (!c) return `<i class="pk-card back ${cls}"></i>`;
  const r = c[0] === 'T' ? '10' : c[0], red = c[1] === 'h' || c[1] === 'd';
  return `<i class="pk-card ${red ? 'red' : ''} ${cls}"><b>${r}</b><em>${SUIT[c[1]]}</em><s>${SUIT[c[1]]}</s></i>`;
};

export default function make(ctx) {
  const conf = ctx.opts.table;
  ctx.root.querySelector('.mg-panel').classList.add('pk-wide');
  ctx.body.innerHTML = `
    <div class="pk-wrap">
      <div class="pk-table"><div class="pk-felt"><div class="pk-logo">${conf.name}</div>
        <div class="pk-pot"></div><div class="pk-board"></div><div class="pk-ws"></div></div>
        <div class="pk-seats"></div></div>
      <div class="pk-ctl"></div>
    </div>`;
  const $ = (s) => ctx.body.querySelector(s);
  const face = (n) => { let k = 0; for (const c of String(n)) k = (k * 31 + c.charCodeAt(0)) >>> 0; return `<i class="pk-face" style="--h:${k % 360}">${esc(String(n || '?').trim()[0] || '?').toUpperCase()}</i>`; };
  const chips = (n) => `<i class="pk-chips c${n >= conf.bb * 100 ? 3 : n >= conf.bb * 20 ? 2 : n >= conf.bb * 4 ? 1 : 0}"></i>`;
  const seatsEl = $('.pk-seats'), boardEl = $('.pk-board'), potEl = $('.pk-pot'), wsEl = $('.pk-ws'), ctl = $('.pk-ctl');
  ctx.keys('<kbd>F</kbd> Fold · <kbd>C</kbd> Check / Call · <kbd>R</kbd> Raise · <kbd>&uarr;</kbd> <kbd>&darr;</kbd> Raise amount');
  let buy = Math.max(conf.min, Math.min(conf.max, Math.floor(eco.chips), conf.min * 4));
  let seatBoxes = [], lastMine = '', raiseTo = 0, lastId = '', lastTurn = -1, lastWs = '', leaveArm = 0, sitting = false;
  if (!P.watch(conf.id, conf, () => draw())) ctx.say('Poker needs you to be playing online', 'bad');

  const view = (i, mine) => (mine >= 0 ? (i - mine + P.SEATS) % P.SEATS : i); // (your seat at the bottom)
  function draw() {
    const T = P.state(); if (!T) return;
    const s = P.seats(), h = P.hand(), mine = T.seat, hole = T.hole && h && T.hole.id === h.id ? P.split(T.hole.c) : null;
    const live = h && h.ph !== 'end';
    // seats round the table (each box keeps its element; its insides are only replaced when they change, so the cards'
    // deal-in animation plays once instead of every redraw)
    if (seatBoxes.length !== P.SEATS) { seatsEl.innerHTML = ''; seatBoxes = []; for (let i = 0; i < P.SEATS; i++) { const b = el('div', 'pk-seat'); b.addEventListener('click', () => { if (P.state()?.seat < 0 && !P.seats()[b._i]) sitAt(b._i); }); seatBoxes.push(b); seatsEl.append(b); } }
    for (let i = 0; i < P.SEATS; i++) {
      const st = s[i], v = view(i, mine), dealt = live || (h && h.in?.[i]), box = seatBoxes[v];
      box._i = i;
      const won = st && h?.ph === 'end' ? (h.w || []).find((x) => x.s === i) : null;
      const cls = `pk-seat pk-p${v}` + (st ? '' : ' empty') + (h && h.tn === i ? ' turn' : '') + (st && h?.f?.[i] && h.in?.[i] ? ' folded' : '') + (i === mine ? ' me' : '') + (won ? ' won' : '');
      if (box.className !== cls) box.className = cls;
      let html;
      if (!st) html = mine < 0 ? '<span class="pk-sit">Sit here</span>' : '<span class="pk-open">Open seat</span>';
      else {
        let cards = '';
        if (h && h.in?.[i] === st.u && !(h.f?.[i])) {
          const shown = h.sh?.[i] ? P.split(h.sh[i]) : i === mine && hole ? hole : null;
          cards = shown ? card(shown[0]) + card(shown[1]) : dealt ? card(null) + card(null) : '';
        }
        const away = !Number.isFinite(st.t) || net.now() - st.t > P.AWAY;
        const bet = h?.r?.[i] ? `<div class="pk-bet">${chips(h.r[i])}${money(h.r[i])}</div>` : '';
        const tag = h?.ai?.[i] && h.in?.[i] ? '<u>ALL IN</u>' : h?.f?.[i] && h.in?.[i] ? '<u>FOLD</u>' : away ? '<u>AWAY</u>' : '';
        const made = i === mine && hole && cards && !won ? handName(hole, P.split(h.bd)) : '';
        html = `<div class="pk-cards">${cards}</div><div class="pk-pod">${face(st.n)}<div class="pk-who"><div class="pk-name">${esc(st.n)}</div><div class="pk-stack">${money(st.st)}</div></div><div class="pk-timer"><i></i></div></div>${tag}${h && h.dl === i ? '<span class="pk-d">D</span>' : ''}${bet}${won ? `<div class="pk-won">+${money(won.a)}${won.d ? ` · ${esc(won.d)}` : ''}</div>` : made ? `<div class="pk-made">${made}</div>` : ''}`;
      }
      if (box._h !== html) { box._h = html; box.innerHTML = html; }
      const bar = box.querySelector('.pk-timer');
      if (bar) { const on = st && h && h.tn === i && live; bar.style.display = on ? '' : 'none'; if (on) bar.firstChild.style.width = (Math.max(0, 1 - (net.now() - h.tt) / P.TURN) * 100).toFixed(0) + '%'; }
    }
    const told = mine < 0 ? 'sit' : live ? 'play' : Object.keys(s).length > 1 ? 'next' : 'alone';
    if (told !== lastMine) {
      lastMine = told;
      const bl = `Blinds ${money(conf.sb)} / ${money(conf.bb)}`;
      ctx.say(told === 'sit' ? `Pick an empty seat to sit down. Buy-in ${money(conf.min)} to ${money(conf.max)}. ${bl}.` : told === 'alone' ? `You're in. ${bl}. A hand starts once another player sits down.` : told === 'next' ? `${bl}. The next hand starts in a moment.` : `${bl}. ${money(conf.bb)} is the smallest bet.`);
    }
    const bd = h ? P.split(h.bd) : [];
    const bh = [0, 1, 2, 3, 4].map((k) => (bd[k] ? card(bd[k], 'board') : '<i class="pk-card slot"></i>')).join('');
    if (boardEl._h !== bh) { boardEl._h = bh; boardEl.innerHTML = bh; }
    const pot = h ? Object.values(h.c || {}).reduce((a, b) => a + b, 0) : 0;
    const ph = pot ? `${chips(pot)}Pot ${money(pot)}` : ''; if (potEl._h !== ph) { potEl._h = ph; potEl.innerHTML = ph; }
    wsEl.textContent = h?.ph === 'end' ? h.ws || '' : h?.last ? lastText(h, s) : h?.ws || '';
    // sounds
    if (h && h.id !== lastId) { lastId = h.id; if (live) sfx.card(); }
    if (h && h.tn !== lastTurn) { lastTurn = h.tn; if (h.tn === mine && live) { sfx.chip(); raiseTo = 0; } }
    if (h && h.ph === 'end' && h.ws !== lastWs) { lastWs = h.ws; if ((h.w || []).some((x) => x.s === mine)) sfx.win(); }
    controls(T, h, mine);
  }
  const esc = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const handName = (hole, bd) => (bd.length >= 3 ? P.best([...hole, ...bd]).name : hole[0][0] === hole[1][0] ? 'Pair' : ''); // (what you hold right now)
  const lastText = (h, s) => { const L = h.last; const n = s[L.s]?.n || 'Player'; return L.k === 'fold' ? `${n} folds` : L.k === 'check' ? `${n} checks` : L.k === 'call' ? `${n} calls ${money(L.a)}` : L.k === 'raise' ? `${n} raises to ${money(L.a)}` : `${n} is all in (${money(L.a)})`; };

  function controls(T, h, mine) {
    if (mine < 0) {
      const have = Math.floor(eco.chips), top = Math.min(conf.max, have), key = 'buy' + top;
      if (ctl.dataset.m === key) return; // (only rebuilt when your chips change: dragging the slider stays smooth)
      ctl.dataset.m = key; ctx.act('peek');
      if (have < conf.min) {
        ctl.innerHTML = `<span class="pk-wait">You need at least ${money(conf.min)} in chips to sit here (you have ${money(have)}). Buy chips at the cashier cage.</span>`;
        return;
      }
      buy = Math.max(conf.min, Math.min(top, buy || conf.min));
      ctl.innerHTML = `<label>Buy-in <input type="range" min="${conf.min}" max="${top}" step="${conf.bb}" value="${buy}"></label><b class="pk-buy">${money(buy)}</b><span class="pk-have">You have ${money(have)} in chips</span>`;
      const r = ctl.querySelector('input'), b = ctl.querySelector('.pk-buy');
      r.addEventListener('input', () => { buy = Math.min(+r.value, Math.floor(eco.chips)); b.textContent = money(buy); });
      return;
    }
    const my = P.seats()[mine], turn = h && h.ph !== 'end' && h.tn === mine;
    if (!turn) { if (ctl.dataset.m !== 'wait' + (h?.ph || '')) { ctl.dataset.m = 'wait' + (h?.ph || ''); ctl.innerHTML = `<span class="pk-wait">${h && h.ph !== 'end' ? (h.f?.[mine] || !h.in?.[mine] ? 'Sitting this hand out' : 'Waiting for the others...') : 'Next hand soon'}</span>`; } return; }
    const owe = Math.max(0, h.cb - (h.r?.[mine] || 0)), stack = my?.st || 0, mostTo = (h.r?.[mine] || 0) + stack;
    const minTo = Math.min(mostTo, h.cb + h.mr), pot = Object.values(h.c || {}).reduce((a, b) => a + b, 0);
    if (!raiseTo || raiseTo < minTo) raiseTo = minTo;
    const key = `turn${h.id}${h.ph}${h.cb}`;
    if (ctl.dataset.m === key) { showRaise(); return; }
    ctl.dataset.m = key; lim = [minTo, mostTo];
    ctl.innerHTML = `<button class="pk-btn fold" data-k="f">Fold <kbd>F</kbd></button>
      <button class="pk-btn call" data-k="c">${owe ? `Call ${money(Math.min(owe, stack))}` : 'Check'} <kbd>C</kbd></button>
      ${mostTo > h.cb ? `<button class="pk-btn raise" data-k="r">${h.cb ? 'Raise to' : 'Bet'} <b class="pk-rv">${money(raiseTo)}</b> <kbd>R</kbd></button>
      <span class="pk-raise"><input type="range" aria-label="Raise amount" min="${minTo}" max="${mostTo}" step="${mostTo > minTo ? Math.min(conf.sb, mostTo - minTo) : 1}" value="${raiseTo}"><span><button data-p="min">Min</button><button data-p="half">½ Pot</button><button data-p="pot">Pot</button><button data-p="all">All in</button></span></span>` : ''}`;
    for (const b of ctl.querySelectorAll('[data-k]')) b.addEventListener('click', () => go(b.dataset.k));
    for (const b of ctl.querySelectorAll('[data-p]')) b.addEventListener('click', () => {
      const p = b.dataset.p;
      raiseTo = p === 'min' ? minTo : p === 'all' ? mostTo : Math.max(minTo, Math.min(mostTo, h.cb + owe + Math.round((pot + owe) * (p === 'half' ? 0.5 : 1))));
      showRaise(); sfx.chip();
    });
    ctl.querySelector('.pk-raise input')?.addEventListener('input', (e) => { const v = +e.target.value; raiseTo = v + conf.sb > mostTo ? mostTo : v; showRaise(true); }); // (the last step is all in)
  }
  let lim = [0, 0];
  function showRaise(own) { const v = ctl.querySelector('.pk-rv'), r = ctl.querySelector('.pk-raise input'); if (v) v.textContent = money(raiseTo) + (raiseTo === lim[1] ? ' · All in' : ''); if (r && !own) r.value = raiseTo; }
  function go(k) {
    const h = P.hand(), T = P.state(); if (!h || !T || h.tn !== T.seat || h.ph === 'end') return;
    P.act(k, k === 'r' ? raiseTo : 0); sfx.chip(); ctx.act(k === 'f' ? 'fold' : k === 'r' || h.cb > (h.r?.[T.seat] || 0) ? 'bet' : 'tap'); ctl.dataset.m = ''; ctl.innerHTML = '<span class="pk-wait">...</span>';
  }
  async function sitAt(i) {
    if (sitting) return;
    if (eco.chips < conf.min) { ctx.say(`You need at least ${money(conf.min)} in chips: buy them at the cashier cage`, 'bad', 3000); sfx.lose(); return; }
    buy = Math.max(conf.min, Math.min(buy, conf.max, Math.floor(eco.chips)));
    sitting = true;
    const e = await P.sit(i, buy); sitting = false;
    if (e) { ctx.say(e, 'bad', 3000); sfx.lose(); } else sfx.chip();
    draw();
  }
  let tick = 0;
  return {
    frame(dt) {
      tick += dt; if (tick > 1) { tick = 0; draw(); } // (data changes redraw at once through the watcher; this is for the clocks)
      const h = P.hand(); // the turn clock glides every frame instead of jumping
      if (h && h.ph !== 'end' && h.tn >= 0) for (const box of seatBoxes) if (box._i === h.tn) { const i = box.querySelector('.pk-timer i'); if (i) i.style.width = (Math.max(0, 1 - (net.now() - h.tt) / P.TURN) * 100).toFixed(1) + '%'; }
    },
    key(e) {
      const k = e.key.toLowerCase();
      if ((k === 'arrowup' || k === 'arrowdown') && ctl.querySelector('.pk-rv')) { raiseTo = Math.max(lim[0], Math.min(lim[1], raiseTo + (k === 'arrowup' ? conf.bb : -conf.bb))); showRaise(); return true; }
      if (k === 'f') { go('f'); return true; }
      if (k === 'c') { go('c'); return true; }
      if (k === 'r') { go('r'); return true; }
      return false;
    },
    hold() {
      const T = P.state(), h = P.hand();
      if (T && T.seat >= 0 && h && h.ph !== 'end' && h.in?.[T.seat] && !h.f?.[T.seat] && performance.now() - leaveArm > 3000) { leaveArm = performance.now(); return 'You\'re in this hand: Esc again to fold and stand up'; }
      return '';
    },
    close() {
      const T = P.state();
      if (T && T.seat >= 0) P.stand().then((n) => { if (n) ctx.pay?.(0); }).finally(() => P.stop());
      else P.stop();
    },
  };
}
