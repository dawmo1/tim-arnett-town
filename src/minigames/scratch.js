// Scratch-off tickets, the screen (the lottery and the wallet are src/scratch.js, the printing scratchart.js): at a gas
// station's counter the rack of games to buy from, and anywhere the tickets you hold, scratched for real: the foil is its
// own canvas and the coin rubs it off. Opened by main.js with minigames.start('scratch', { counter }) (counter = the
// store's name; none = just your tickets).
//   mouse / finger   drag; or hold Space and move the mouse
//   keyboard         arrows / WASD move the coin, hold Space to scratch (it rubs back and forth by itself)
//   controller       left stick moves the coin, RT or Y scratches
//   R = scratch it all, [ ] = your other tickets, Enter = the big button
import * as fx from '../fx.js';
import { sticks } from '../gamepad.js';
import { el, clamp, money, tone, hiss, sfx, BC } from './core.js';
import { TICKETS, byId, top, oneIn, deal, held, count, room, buy, progress, settle, TO_BANK } from '../scratch.js';
import { TW, TH, spotRects, drawPaper, drawFoil, drawCoin, foilOf, fonts } from './scratchart.js';
import { eco } from '../economy.js';

const ENOUGH = 0.6, CELL = 7, BR = 25; // a spot counts as scratched at 60%; how fine that's measured; the coin's reach
const serial = (x) => `No. ${String((Math.abs(x.a) % 900) + 100)}-${String(x.i).padStart(5, '0')}`;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const thumbs = {}; // the rack's pictures, drawn once
function thumb(t) {
  if (thumbs[t.id]) return thumbs[t.id];
  const c = mk(TW / 2, TH / 2), g = c.getContext('2d'); g.scale(0.5, 0.5); drawPaper(g, t, deal(t, 11, 7), 'No. 100-00000');
  const f = mk(TW / 2, TH / 2), h = f.getContext('2d'); h.scale(0.5, 0.5); drawFoil(h, t); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(f, 0, 0);
  return (thumbs[t.id] = c.toDataURL('image/webp', 0.9));
}
// the coin's edge: streaks across the way it's moving, so the foil comes off in scratches and not in a clean line
const brushes = Array.from({ length: 5 }, () => {
  const c = mk(64, 64), g = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const y = 32 + (Math.random() - 0.5) * 50, e = Math.sqrt(1 - ((y - 32) / 27) ** 2); g.fillStyle = `rgba(0,0,0,${0.35 + Math.random() * 0.65})`; g.fillRect(32 - 13 * e - Math.random() * 5, y, 26 * e + Math.random() * 10, 1 + Math.random() * 3.4); }
  g.fillStyle = 'rgba(0,0,0,.8)'; g.beginPath(); g.ellipse(32, 32, 9, 19, 0, 0, 7); g.fill(); return c;
});

export default function make(ctx) {
  const low = () => /"quality":"(low|potato)"/.test(localStorageSafe('tat-settings')) || document.body.classList.contains('lowq');
  const LOW = low(), counter = ctx.opts.counter || '';
  let view = counter ? 'shop' : 'play', sel = 0, qty = 1, dead = false;
  ctx.body.innerHTML = `<div class="sc-main"></div><div class="sc-side"></div>`;
  const main = ctx.body.querySelector('.sc-main'), side = ctx.body.querySelector('.sc-side');

  // ---------- one ticket on the counter ----------
  let T = null, X = null, D = null, R = null, cur = 0; // the game, the wallet's ticket, what's under the foil, the spots; which held ticket
  let paper, foil, fxc, G, stage, cov = [], doneN = 0, finished = false, banner = null, bannerT = 0, W = 0, K = 1;
  const M = { x: TW / 2, y: TH / 2, down: false, hold: false, on: true, sp: 0, lx: null, ly: null, rub: 0, tilt: 0 }, held2 = {}, dust = [], pops = [];
  let auto = null, coinPic = null, sheen = null, sheenG = null;
  const dpr = Math.min(LOW ? 1.25 : 2, devicePixelRatio || 1);

  function build() {
    const list = held(); cur = clamp(cur, 0, Math.max(0, list.length - 1)); X = list[cur] || null; finished = false; banner = null; bannerT = 0; auto = null; dust.length = pops.length = 0; doneN = 0;
    if (!X) { T = null; main.innerHTML = `<div class="sc-none"><b>No tickets to scratch</b><span>${counter ? 'Pick one from the rack.' : 'Scratch-offs are sold at the counter of any gas station.'}</span></div>`; drawSide(); return; }
    T = byId[X.k]; D = deal(T, X.a, X.b); R = spotRects(T);
    main.innerHTML = '<div class="sc-mat"><div class="sc-stage"></div></div>'; stage = main.querySelector('.sc-stage');
    const small = innerWidth < 900, availW = main.clientWidth - 24, availH = Math.max(210, innerHeight * 0.96 - (small ? 330 : innerHeight < 700 ? 204 : 246));
    W = Math.max(280, Math.min(availW, 860, availH * TW / TH)); K = (W * dpr) / TW; stage.style.width = W + 'px'; stage.style.height = W * TH / TW + 'px';
    [paper, foil, fxc] = [0, 1, 2].map((i) => { const c = mk(TW * K, TH * K); c.className = ['sc-paper', 'sc-foil', 'sc-fx'][i]; stage.append(c); return c; });
    if (LOW) foil.style.filter = 'none';
    let g = paper.getContext('2d'); g.scale(K, K); drawPaper(g, T, D, serial(X));
    G = foil.getContext('2d'); G.scale(K, K); drawFoil(G, T);
    cov = R.map((r) => { const nx = Math.ceil(r.w / CELL), ny = Math.ceil(r.h / CELL), a = new Uint8Array(nx * ny); let need = nx * ny; if (r.r >= r.w / 2) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (Math.hypot((i + 0.5) * CELL - r.w / 2, (j + 0.5) * CELL - r.h / 2) > r.w / 2) { a[j * nx + i] = 1; need--; } } return { a, nx, ny, need, got: 0, done: false, wipe: 0 }; });
    coinPic = mk(110 * K, 110 * K); g = coinPic.getContext('2d'); g.scale(K, K); drawCoin(g, 55, 53, 44);
    if (!LOW) { sheen = mk(TW / 2, TH / 2); sheenG = sheen.getContext('2d'); }
    for (let i = 0; i < R.length; i++) if ((X.r >>> i) & 1) { clearSpot(i); cov[i].done = true; cov[i].wipe = 1; doneN++; }
    if (doneN === R.length) finish(); // (closed before it was claimed)
    stage.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch { /* gone */ } M.down = true; M.on = true; place(e); M.lx = M.x; M.ly = M.y; rub(M.x, M.y); });
    stage.addEventListener('pointermove', (e) => { const list = e.getCoalescedEvents?.() || []; for (const q of list.length ? list : [e]) { place(q); if (scratching()) rub(M.x, M.y); else { M.lx = M.x; M.ly = M.y; } } M.on = true; });
    for (const k of ['pointerup', 'pointercancel']) stage.addEventListener(k, () => { M.down = false; });
    drawSide();
  }
  const place = (e) => { const b = stage.getBoundingClientRect(); M.x = (e.clientX - b.left) / b.width * TW; M.y = (e.clientY - b.top) / b.height * TH; M.mouse = performance.now(); };
  const scratching = () => !finished && !auto && (M.down || M.hold);
  function clearSpot(i) { const r = R[i]; G.save(); G.globalCompositeOperation = 'destination-out'; G.beginPath(); G.roundRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8, r.r + 4); G.fill(); G.restore(); }

  // the coin goes from where it was to (x, y): foil off along the way
  function rub(x, y) {
    const x0 = M.lx ?? x, y0 = M.ly ?? y, d = Math.hypot(x - x0, y - y0), n = Math.max(1, Math.ceil(d / 5)), a = d > 0.5 ? Math.atan2(y - y0, x - x0) : M.ang || 0; M.ang = a; M.sp = Math.min(1, M.sp + d / 90); let hit = false;
    G.globalCompositeOperation = 'destination-out';
    for (let k = 1; k <= n; k++) {
      const px = x0 + (x - x0) * k / n, py = y0 + (y - y0) * k / n; let near = false;
      for (let i = 0; i < R.length; i++) {
        const r = R[i], c = cov[i]; if (c.done || px < r.x - BR || px > r.x + r.w + BR || py < r.y - BR || py > r.y + r.h + BR) continue; near = true;
        const i0 = Math.max(0, Math.floor((px - BR - r.x) / CELL)), i1 = Math.min(c.nx - 1, Math.floor((px + BR - r.x) / CELL)), j0 = Math.max(0, Math.floor((py - BR - r.y) / CELL)), j1 = Math.min(c.ny - 1, Math.floor((py + BR - r.y) / CELL));
        for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { // the coin's face is wide across the stroke and thin along it
          const dx = r.x + (q + 0.5) * CELL - px, dy = r.y + (j + 0.5) * CELL - py, u = dx * Math.cos(a) + dy * Math.sin(a), v = dy * Math.cos(a) - dx * Math.sin(a);
          if (u * u / 150 + v * v / 520 < 1 && !c.a[j * c.nx + q]) { c.a[j * c.nx + q] = 1; c.got++; hit = true; }
        }
        if (c.got >= c.need * ENOUGH) reveal(i);
      }
      if (near) { G.save(); G.translate(px, py); G.rotate(a); G.drawImage(brushes[(Math.random() * 5) | 0], -BR, -BR - 3, BR * 2, BR * 2 + 6); G.restore(); }
    }
    G.globalCompositeOperation = 'source-over';
    if (hit) { M.bite = 1; puff(x, y, a, Math.min(5, 1 + d / 12)); }
    M.lx = x; M.ly = y;
  }
  function puff(x, y, a, n) {
    const c = foilOf(T), max = LOW ? 50 : 170;
    for (let i = 0; i < n && dust.length < max; i++) dust.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, vx: Math.cos(a) * 90 * Math.random() + (Math.random() - 0.5) * 120, vy: -60 * Math.random() - 20, r: 1.2 + Math.random() * 3.4, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, c: c[(Math.random() * 3) | 0], t: 0, len: 1 + Math.random() * 2.4 });
  }
  function reveal(i) {
    const c = cov[i]; if (c.done) return; c.done = true; c.wipe = 0; doneN++;
    let m = 0; for (let k = 0; k < cov.length; k++) if (cov[k].done) m |= 1 << k; X.r = m >>> 0; progress(X.i, m);
    tone(700 + doneN * 22, 0.05, { type: 'triangle', vol: 0.05 }); if (doneN === R.length) setTimeout(() => { if (!dead) finish(); }, 260); drawTodo();
  }
  function finish() {
    if (finished) return; finished = true; M.down = M.hold = false; auto = null;
    const P = D.prize; if (P) {
      const k = P / T.price, jack = P === top(T), big = jack || P >= 5000 || k >= 20; banner = { P, big, jack, t: 0 };
      if (jack) { sfx.jackpot(); setTimeout(() => !dead && sfx.jackpot(), 1900); } else if (big) sfx.jackpot(); else if (k >= 2) sfx.win(); else sfx.coin();
      const n = LOW ? 40 : big ? 170 : k >= 2 ? 70 : 24; for (let i = 0; i < n; i++) pops.push({ x: TW / 2 + (Math.random() - 0.5) * 300, y: TH * 0.55, vx: (Math.random() - 0.5) * 900, vy: -300 - Math.random() * 620, a: Math.random() * 6, w: (Math.random() - 0.5) * 12, c: ['#ffd84a', '#fff4b0', '#72c472', '#ff6a5a', '#7fc4ff'][i % 5], t: 0, s: 5 + Math.random() * 7 });
      ctx.say(`${jack ? 'TOP PRIZE! ' : big ? 'BIG WIN! ' : 'Winner. '}<b>${money(P)}</b> on ${T.name}`, 'good'); ctx.result(true);
    } else { hiss(0.12, { freq: 900, vol: 0.05 }); ctx.say('Not a winner', ''); ctx.result(false); }
    drawSide();
  }
  // the big button: claim it / throw it away, and on to the next one
  function claim() {
    if (!X || !finished) return; const P = settle(X.i); if (P == null) { build(); return; }
    if (P) { ctx.paid(P); sfx.coin(); ctx.say(P >= TO_BANK ? `<b>${money(P)}</b> paid into your bank` : `<b>${money(P)}</b> cash in hand`, 'good', 3500); } else ctx.say('');
    if (!count() && counter) { view = 'shop'; show(); } else build();
  }
  function all() { if (!X || finished) return; if (auto) { for (let i = 0; i < R.length; i++) if (!cov[i].done) reveal(i); auto = null; return; } auto = { i: 0, t: 0 }; }
  function turn(d) { const n = count(); if (n < 2 || auto) return; if (finished) { claim(); return; } cur = (cur + d + n) % n; sfx.card(); build(); }

  // ---------- the side of the screen ----------
  const table = (t) => `<table class="sc-tab"><tr><th>Prize</th><th>Odds</th></tr>${[...t.table].reverse().map(([p, n], i) => `<tr class="${i ? '' : 'top'}"><td>${money(p)}</td><td>1 in ${n.toLocaleString('en-US')}</td></tr>`).join('')}</table><p class="sc-odds">About 1 in ${oneIn(t).toFixed(1)} tickets wins something.</p>`;
  let todo = null; const drawTodo = () => { if (todo) todo.textContent = `${doneN} of ${R.length} spots`; };
  function btn(cls, html, fn, dis) { const b = el('button', 'mg-btn ' + cls, html); b.type = 'button'; b.disabled = !!dis; b.addEventListener('click', fn); side.append(b); return b; }
  function drawSide() {
    side.innerHTML = ''; todo = null;
    if (view === 'shop') { shopSide(); return; }
    ctx.keys(X && finished ? `<kbd>Enter</kbd> ${D.prize ? 'Claim' : 'Next'}` : X ? '<kbd>Drag</kbd> or arrows + <kbd>Space</kbd> Scratch <kbd>R</kbd> Scratch all' + (count() > 1 ? ' <kbd>[</kbd><kbd>]</kbd> Other tickets' : '') : '');
    const list = held();
    if (X) {
      side.append(el('div', 'sc-head', `<b>${T.name}</b><span>${T.tag}</span>`));
      if (finished) btn('mg-big sc-go' + (D.prize ? ' win' : ''), `${D.prize ? `Claim ${money(D.prize)}` : list.length > 1 ? 'Next ticket' : counter ? 'Back to the rack' : 'Throw it away'} <kbd>Enter</kbd>`, claim);
      else { btn('mg-big', 'Scratch all <kbd>R</kbd>', all); todo = el('div', 'sc-todo'); side.append(todo); drawTodo(); }
    }
    if (list.length > 1) {
      const s = el('div', 'sc-held', `<h3>Your tickets <i>${list.length}</i></h3>`), w = el('div', 'sc-strip');
      list.forEach((x, i) => { const b = el('button', i === cur ? 'on' : '', `<img src="${thumb(byId[x.k])}" alt="${byId[x.k].name}">`); b.type = 'button'; b.title = byId[x.k].name; b.addEventListener('click', () => { if (i === cur || auto || finished) return; cur = i; sfx.card(); build(); }); w.append(b); });
      s.append(w); side.append(s); w.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
    }
    if (X) side.append(el('div', 'sc-prizes', table(T)));
    if (counter) btn('', 'Buy more <kbd>B</kbd>', toShop);
  }
  function toShop() { if (auto || !counter) return; if (finished && X) { const P = settle(X.i); if (P) { ctx.paid(P); sfx.coin(); } } view = 'shop'; show(); }

  // ---------- the rack ----------
  function shopSide() {
    const t = TICKETS[sel], cost = t.price * qty, can = eco.cash + Math.max(0, eco.bank) >= cost;
    ctx.keys('<kbd>&#8592;</kbd><kbd>&#8594;</kbd> Pick <kbd>[</kbd><kbd>]</kbd> How many <kbd>Enter</kbd> Buy');
    side.append(el('div', 'sc-head', `<b>${t.name}</b><span>${t.tag}</span>`), el('p', 'sc-how', t.how));
    const q = el('div', 'sc-qty', `<button type="button" aria-label="Fewer">&#8722;</button><b>${qty}</b><button type="button" aria-label="More">+</button>`), [a, b] = q.querySelectorAll('button'); a.addEventListener('click', () => more(-1)); b.addEventListener('click', () => more(1)); a.disabled = qty <= 1; b.disabled = qty >= 10; side.append(q);
    btn('mg-big sc-go', `Buy for ${money(cost)} <kbd>Enter</kbd>`, purchase, !can || room() < qty);
    if (!can) side.append(el('div', 'sc-todo', 'Not enough money')); else if (room() < qty) side.append(el('div', 'sc-todo', "You can't hold that many"));
    if (count()) btn('', `Scratch yours (${count()}) <kbd>T</kbd>`, () => { view = 'play'; show(); });
    side.append(el('div', 'sc-prizes', table(t)));
  }
  function more(d) { qty = clamp(qty + d, 1, 10); sfx.tick(); drawSide(); }
  function pickT(i) { sel = (i + TICKETS.length) % TICKETS.length; sfx.click(); show(); }
  function purchase() {
    const got = buy(TICKETS[sel].id, qty);
    if (typeof got === 'string') { ctx.say(got, 'bad', 2500); return; }
    sfx.card(); hiss(0.22, { freq: 2600, vol: 0.12, at: 0.05 }); ctx.say(`${got.length > 1 ? got.length + ' tickets' : 'One ticket'}. Good luck.`, '', 2500);
    cur = count() - got.length; qty = 1; view = 'play'; show();
  }
  function show() {
    ctx.root.querySelector('.mg-panel').classList.toggle('sc-shop', view === 'shop');
    if (view === 'play') { build(); return; }
    X = T = null; main.innerHTML = ''; const rack = el('div', 'sc-rack');
    TICKETS.forEach((t, i) => { const b = el('button', i === sel ? 'on' : '', `<img src="${thumb(t)}" alt=""><span><b>${t.name}</b><i>${money(t.price)}</i></span><small>Win up to ${money(top(t))}</small>`); b.type = 'button'; b.addEventListener('click', () => { if (i === sel) return; pickT(i); }); b.addEventListener('dblclick', purchase); rack.append(b); });
    main.append(rack); drawSide();
  }

  // ---------- the sound of the coin: filtered noise that follows how fast it goes ----------
  let snd = null;
  function rasp(v) {
    const g = fx.audio(); if (!g.ac || !g.out) return;
    if (!snd) { if (v < 0.02) return; const s = g.ac.createBufferSource(), f = g.ac.createBiquadFilter(), h = g.ac.createBiquadFilter(), a = g.ac.createGain(); s.buffer = g.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.9; h.type = 'highpass'; h.frequency.value = 900; a.gain.value = 0; s.connect(f); f.connect(h); h.connect(a); a.connect(g.out); s.start(0, Math.random() * 0.5); snd = { s, f, a, ac: g.ac }; }
    const t = snd.ac.currentTime; snd.a.gain.setTargetAtTime(v * (0.09 + Math.random() * 0.07), t, 0.018); snd.f.frequency.setTargetAtTime(1700 + v * 2300 + Math.random() * 500, t, 0.03); snd.s.playbackRate.setTargetAtTime(0.7 + v * 0.5, t, 0.03);
  }

  // ---------- every frame ----------
  function frame(dt, now) {
    if (view !== 'play' || !X) { rasp(0); return; }
    const st = sticks(), ax = (held2.r ? 1 : 0) - (held2.l ? 1 : 0) + (Math.abs(st?.lx) > 0.18 ? st.lx : 0), ay = (held2.d ? 1 : 0) - (held2.u ? 1 : 0) + (Math.abs(st?.ly) > 0.18 ? st.ly : 0), rt = (st?.rt || 0) > 0.3;
    if (!finished && !auto) {
      if (rt !== !!M.rt) { M.rt = rt; M.hold = rt || !!held2.s; }
      if (ax || ay) { M.x = clamp(M.x + ax * 620 * dt, 0, TW); M.y = clamp(M.y + ay * 620 * dt, 0, TH); M.on = true; }
      if (M.hold && now * 1000 - (M.mouse || 0) > 140) { M.rub += dt * 26; const o = Math.sin(M.rub) * 34; rub(clamp(M.x + o * 0.5, 0, TW), clamp(M.y + o, 0, TH)); M.vis = o; } else { M.vis = 0; if (!M.hold && !M.down) { M.lx = M.x; M.ly = M.y; } }
    }
    if (auto) { // the coin does it by itself, a spot at a time
      while (auto && cov[auto.i]?.done) auto.i++;
      if (auto.i >= R.length) auto = null; else { const r = R[auto.i]; auto.t += dt / (R.length > 14 ? 0.13 : 0.18); const t = Math.min(1, auto.t); if (!auto.go) { auto.go = 1; M.lx = r.x + 8; M.ly = r.y + r.h / 2; } M.x = r.x + 8 + (r.w - 16) * t; M.y = r.y + r.h / 2 + Math.sin(t * 19) * r.h * 0.38; rub(M.x, M.y); if (t >= 1) { if (!cov[auto.i].done) reveal(auto.i); auto.t = 0; auto.go = 0; auto.i++; } }
    }
    M.sp *= Math.exp(-dt * 7); M.bite = Math.max(0, (M.bite || 0) - dt * 7); rasp(M.bite > 0.05 ? Math.max(0.25, M.sp) * Math.min(1, M.bite * 1.6) : scratching() ? M.sp * 0.18 : 0);
    for (let i = 0; i < R.length; i++) { const c = cov[i]; if (c.done && c.wipe < 1) { // what's left of a scratched spot crumbles off
      c.wipe = Math.min(1, c.wipe + dt * 5); const r = R[i]; if (c.wipe >= 1) clearSpot(i); else { G.save(); G.globalCompositeOperation = 'destination-out'; G.globalAlpha = 0.3; G.beginPath(); G.roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, r.r + 3); G.fill(); G.restore(); if (Math.random() < 0.5) puff(r.x + Math.random() * r.w, r.y + Math.random() * r.h, 0, 1); } } }
    const g = fxc.getContext('2d'); g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, TW, TH);
    if (!LOW && doneN < R.length) { // light sliding over the foil as the coin moves, and glitter that catches it
      const s = sheenG, L = ((M.x * 0.7 + M.y * 0.5) % 520) + Math.sin(now * 0.5) * 40; s.setTransform(0.5, 0, 0, 0.5, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, TW, TH);
      for (let k = -2; k < 4; k++) { const x = L + k * 340, q = s.createLinearGradient(x, 0, x + 170, 90); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.42, 'rgba(255,240,255,.28)'); q.addColorStop(0.5, 'rgba(255,255,255,.62)'); q.addColorStop(0.58, 'rgba(210,245,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); s.fillStyle = q; s.fillRect(x - 330, 0, 830, TH); }
      s.fillStyle = '#fff'; for (let i = 0; i < 150; i++) { const x = (i * 197.3) % TW, y = (i * 131.7 + i * i * 3.1) % TH, b = Math.sin(x * 0.05 + L * 0.06 + i * 1.7 + now * 1.4); if (b > 0.86) { const z = (b - 0.86) * 34; s.globalAlpha = 0.9; s.fillRect(x - z, y - 0.6, z * 2, 1.2); s.fillRect(x - 0.6, y - z, 1.2, z * 2); } } s.globalAlpha = 1;
      s.globalCompositeOperation = 'destination-in'; s.setTransform(1, 0, 0, 1, 0, 0); s.drawImage(foil, 0, 0, sheen.width, sheen.height); g.drawImage(sheen, 0, 0, TW, TH);
    }
    if (finished) { bannerT += dt; drawEnd(g, now); }
    for (let i = dust.length - 1; i >= 0; i--) { const p = dust[i]; p.t += dt; p.vy += 900 * dt; p.vx *= 1 - dt * 1.6; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; if (p.y > TH + 20 || p.t > 1.6) { dust.splice(i, 1); continue; } g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r * p.len / 2, -p.r / 2, p.r * p.len, p.r); g.restore(); }
    if (!finished && M.on) { const x = M.x + (M.vis || 0) * 0.5, y = M.y + (M.vis || 0), on = scratching() || auto; g.save(); g.translate(x + 20, y + 26); g.rotate(-0.5 + Math.sin(now * 30) * (on ? 0.03 : 0)); g.scale(1, on ? 0.8 : 0.94); g.drawImage(coinPic, -55, -55, 110, 110); g.restore(); }
  }
  // the winning spots ringed, and what it came to
  function drawEnd(g, now) {
    if (!banner) { g.fillStyle = `rgba(10,10,14,${Math.min(0.42, bannerT * 0.9)})`; g.beginPath(); g.roundRect(0, 0, TW, TH, 16); g.fill(); return; }
    const p = 0.5 + 0.5 * Math.sin(now * 6); g.lineWidth = 6;
    D.spots.forEach((s, i) => { if (!s.win && !(s.mult > 1)) return; const r = R[i]; g.strokeStyle = `rgba(255,216,74,${0.65 + p * 0.35})`; g.shadowColor = '#ffd84a'; g.shadowBlur = LOW ? 0 : 16 * p; g.beginPath(); g.roundRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, r.r + 2); g.stroke(); g.shadowBlur = 0; });
    const b = banner, e = Math.min(1, bannerT * 3.2), sc = 1 + (1 - e) * (1 - e) * 1.6, v = b.big ? b.P * Math.min(1, bannerT / (b.jack ? 2.6 : 1.4)) : b.P, wob = b.big ? Math.sin(now * 5) * 0.012 : 0;
    g.save(); g.globalAlpha = e; g.translate(b.big ? TW / 2 : 168, b.big ? TH / 2 : 470); g.rotate(-0.05 + wob); g.scale(sc, sc);
    const h = b.big ? 190 : 122, w = b.big ? 640 : 288; // (a small win goes over the picture, clear of the spots)
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.roundRect(-w / 2 + 5, -h / 2 + 9, w, h, 14); g.fill(); const q = g.createLinearGradient(0, -h / 2, 0, h / 2); q.addColorStop(0, '#1d7a34'); q.addColorStop(1, '#0a3d18'); g.fillStyle = q; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 14); g.fill(); g.strokeStyle = '#ffd84a'; g.lineWidth = 6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9a0'; g.font = `600 ${b.big ? 42 : 24}px ${BC}`; g.fillText(b.jack ? 'TOP PRIZE' : b.big ? 'BIG WIN' : 'WINNER', 0, b.big ? -52 : -34); g.fillStyle = '#fff'; g.font = `600 ${b.big ? 118 : 60}px ${BC}`; g.fillText(money(Math.round(v)), 0, b.big ? 30 : 18, w - 30); g.restore();
    for (let i = pops.length - 1; i >= 0; i--) { const c = pops[i], dt = 1 / 60; c.t += dt; c.vy += 980 * dt; c.vx *= 0.985; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt; if (c.y > TH + 30) { pops.splice(i, 1); continue; } g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.scale(1, Math.cos(c.a * 2)); g.fillStyle = c.c; g.fillRect(-c.s, -c.s * 0.6, c.s * 2, c.s * 1.2); g.restore(); }
  }

  const DIR = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
  function key(e) {
    if (view === 'shop') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') pickT(sel - 1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') pickT(sel + 1);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') pickT(sel - cols()); else if (e.code === 'ArrowDown' || e.code === 'KeyS') pickT(sel + cols());
      else if (e.code === 'BracketLeft' || e.code === 'Minus') more(-1); else if (e.code === 'BracketRight' || e.code === 'Equal') more(1);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { if (!e.repeat) purchase(); } else if ((e.code === 'KeyT' || e.code === 'KeyR') && count()) { view = 'play'; show(); } else if (e.code === 'Backspace') return false;
      return true;
    }
    if (DIR[e.code]) { if (!e.repeat) held2[DIR[e.code]] = 1; return true; }
    if (e.repeat) return true;
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { if (finished) claim(); else if (X) { held2.s = 1; M.hold = true; M.lx = M.x; M.ly = M.y; } return true; }
    if (e.code === 'KeyR') { all(); return true; }
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') { turn(e.code === 'BracketLeft' ? -1 : 1); return true; }
    if (e.code === 'KeyB' || e.code === 'Backspace') { if (counter) { toShop(); return true; } }
    return false;
  }
  function keyup(e) { if (DIR[e.code]) held2[DIR[e.code]] = 0; if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { held2.s = 0; M.hold = !!M.rt; } }
  const cols = () => (innerWidth < 620 ? 2 : 3);
  let rz = 0; const onSize = () => { clearTimeout(rz); rz = setTimeout(() => { if (!dead && view === 'play' && X && !finished && !auto) build(); }, 200); }; addEventListener('resize', onSize);

  main.innerHTML = '<div class="sc-none"><span>One moment</span></div>'; fonts().then(() => { if (!dead) show(); });
  return {
    key, keyup, frame,
    close() { // a finished ticket is paid (or thrown away) on the way out; one you haven't finished stays in your pocket
      dead = true; removeEventListener('resize', onSize); if (X && finished) { const P = settle(X.i); if (P) ctx.paid(P); }
      if (snd) { try { snd.a.gain.setTargetAtTime(0, snd.ac.currentTime, 0.02); snd.s.stop(snd.ac.currentTime + 0.15); } catch { /* the audio is gone */ } }
    },
  };
}
function localStorageSafe(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
