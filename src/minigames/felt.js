// Shared by the newer casino games (craps, baccarat, Three Card Poker, video poker, keno, the races): a painted felt you
// bet on (canvas underneath, real buttons on top, so the mouse, the keyboard and a controller all work), chip stacks
// that slide about, cards, the coin shower for a good win, and the styles of all six.
import { el, money, sfx, PD, BC, clamp, sleep } from './core.js';

const TAU = Math.PI * 2;
export const kay = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1000 ? `${+(n / 1000).toFixed(n < 10000 ? 2 : 1)}k` : String(n));
export const gain = (n) => `<b class="mg-money">${n > 0 ? '+' : ''}${money(n)}</b>`;
export const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// ---------- chips ----------
const DENOM = [[100000, '#e8e2d0', '#a4842c'], [25000, '#c9a227', '#6b4c08'], [5000, '#a5682a', '#f3dcb0'], [1000, '#e0b020', '#111'], [500, '#6d3fa8', '#fff'], [100, '#1c1c20', '#fff'], [25, '#17803f', '#fff'], [5, '#c0222e', '#fff'], [1, '#dcdcdc', '#2b5fb0']];
function pile(n) { const out = []; for (const [v, a, b] of DENOM) while (n >= v && out.length < 6) { out.push([a, b]); n -= v; } return out.length ? out.reverse() : [[DENOM[8][1], DENOM[8][2]]]; }
// a stack of chips worth n, seen from a little in front; r: a chip's radius
export function drawChips(g, x, y, n, r = 14, label = true) {
  const st = pile(n), t = r * 0.24;
  g.save(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + r * 0.2, y + r * 0.22, r * 1.08, r * 0.92, 0, 0, TAU); g.fill();
  st.forEach(([a, b], i) => {
    const cy = y - i * t;
    g.fillStyle = a; g.beginPath(); g.ellipse(x, cy, r, r * 0.86, 0, 0, TAU); g.fill();
    g.strokeStyle = b; g.lineWidth = r * 0.2; g.setLineDash([r * 0.44, r * 0.46]); g.beginPath(); g.ellipse(x, cy, r * 0.88, r * 0.75, 0, 0, TAU); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, cy, r, r * 0.86, 0, 0, TAU); g.stroke();
  });
  const top = y - (st.length - 1) * t;
  g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.ellipse(x, top, r * 0.66, r * 0.55, 0, 0, TAU); g.fill();
  if (label) { const s = kay(n); g.fillStyle = '#111'; g.font = `700 ${r * (s.length > 3 ? 0.62 : 0.8)}px ${BC}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, top + 0.5); }
  g.restore();
}

// ---------- moving about with the arrow keys or a controller ----------
// items(): the elements that can be picked now. Arrow keys go to the nearest one that way; Enter presses it.
export function nav(items) {
  let cur = null;
  const mid = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width / 2, b.height / 2]; };
  const set = (e) => { cur?.classList.remove('cur'); cur = e; cur?.classList.add('cur'); };
  return {
    get cur() { return cur && cur.isConnected && !cur.disabled ? cur : null; }, set, clear: () => set(null),
    key(e) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const L = items().filter((x) => x.isConnected && !x.disabled && x.offsetParent);
      if (d) {
        if (!L.length) return true;
        if (!this.cur) { set(L.find((x) => x.dataset.first) || L[0]); return true; }
        const [cx, cy, cw, ch] = mid(cur); let best = null, bs = 1e9;
        for (const x of L) if (x !== cur) {
          const [ax, ay, aw, ah] = mid(x), along = (ax - cx) * d[0] + (ay - cy) * d[1]; if (along < 4) continue;
          const side = d[0] ? Math.max(0, Math.abs(ay - cy) - ah) : Math.max(0, Math.abs(ax - cx) - aw), off = d[0] ? Math.abs(ay - cy) : Math.abs(ax - cx); // (in line with it first)
          const gap = Math.max(0, along - (d[0] ? cw + aw : ch + ah)), s = gap + side * 4 + off * 0.35 + along * 0.05; if (s < bs) { bs = s; best = x; }
        }
        if (best) { set(best); sfx.tick(); } return true;
      }
      if (e.key === 'Enter') { if (this.cur) cur.click(); else if (L.length) set(L.find((x) => x.dataset.first) || L[0]); return true; }
      return false;
    },
  };
}
// the chip size from the keyboard: [ and ] (a controller's shoulder buttons)
export function chipKey(ctx, e) {
  const i = e.code === 'BracketLeft' ? 0 : e.code === 'BracketRight' ? 1 : -1; if (i < 0) return false;
  ctx.root.querySelectorAll('.mg-bets button')[i]?.click(); return true;
}

// ---------- the felt ----------
// lay: { wide: { w, h, cells, art(g) }, tall: {...} }; cells: { key: [x, y, w, h, 'spoken label'] }. on(key, +1 | -1).
export function felt(ctx, lay, on, { cls = '' } = {}) {
  const box = el('div', 'mg-ft ' + cls), cv = document.createElement('canvas'), g = cv.getContext('2d'); box.append(cv);
  let L = null, art = null, btns = {}, bets = {}, hot = new Set(), hotT = 0, movers = [], dirty = true, off = new Set(), D = 1;
  const pick = () => (Math.min(innerWidth, ctx.root.clientWidth || innerWidth) < 720 ? lay.tall : lay.wide);
  function build() {
    const n = pick(); if (n === L) return; L = n; D = Math.min(2, devicePixelRatio || 1); cv.width = L.w * D; cv.height = L.h * D;
    box.style.setProperty('--r', (L.w / L.h).toFixed(4)); box.style.setProperty('--w', L.w + 'px');
    art = document.createElement('canvas'); art.width = cv.width; art.height = cv.height; const a = art.getContext('2d'); a.scale(D, D); L.art(a, L);
    for (const b of Object.values(btns)) b.remove(); btns = {};
    for (const [k, [x, y, w, h, t]] of Object.entries(L.cells)) {
      const b = el('button', 'mg-fc'); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', t || k); b.title = t || '';
      Object.assign(b.style, { left: (x / L.w) * 100 + '%', top: (y / L.h) * 100 + '%', width: (w / L.w) * 100 + '%', height: (h / L.h) * 100 + '%' });
      b.addEventListener('click', () => on(k, 1)); b.addEventListener('contextmenu', (e) => { e.preventDefault(); on(k, -1); });
      b.disabled = off.has(k); box.append(b); btns[k] = b;
    }
    dirty = true;
  }
  const spot = (k) => { const c = L.cells[L.at?.[k]?.k || k], a = L.at?.[k]; return a?.p || (c ? [c[0] + c[2] * (a?.x ?? c[5]?.x ?? 0.5), c[1] + c[3] * (a?.y ?? c[5]?.y ?? 0.55)] : [L.w / 2, L.h / 2]); };
  build(); addEventListener('resize', build);
  const F = {
    el: box, g, get L() { return L; }, spot,
    cells: () => Object.values(btns), cell: (k) => btns[k],
    set(b) { bets = { ...b }; dirty = true; },
    disable(keys) { off = new Set(keys); for (const [k, b] of Object.entries(btns)) b.disabled = off.has(k); },
    hit(keys, secs = 2.6) { hot = new Set(keys); hotT = secs; dirty = true; },
    // a stack slides from one place to another: 'house', 'me' or a cell; then()
    move(from, to, n, { at = 0, dur = 0.42, then } = {}) { const P = (k) => (k === 'house' ? [L.w * 0.5, -30] : k === 'me' ? [L.w * 0.5, L.h + 30] : Array.isArray(k) ? k : spot(k)); movers.push({ a: P(from), b: P(to), n, t: -at, dur: calm() ? 0.01 : dur, then }); },
    get moving() { return movers.length > 0; },
    touch() { dirty = true; },
    // under(g): painted over the felt but under the chips; over(g): on top. busy: draw every frame
    frame(dt, { over, busy } = {}) {
      if (hotT > 0) { hotT -= dt; dirty = true; if (hotT <= 0) hot.clear(); }
      if (movers.length) dirty = true;
      if (!dirty && !busy) return; dirty = false;
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(art, 0, 0); g.setTransform(D, 0, 0, D, 0, 0);
      L.live?.(g, L);
      if (hot.size) { const a = 0.22 + 0.2 * Math.sin(hotT * 9); g.fillStyle = `rgba(255,214,90,${a})`; g.strokeStyle = '#ffd65a'; g.lineWidth = 3; for (const k of hot) { const c = L.cells[k]; if (c) { g.fillRect(c[0] + 1.5, c[1] + 1.5, c[2] - 3, c[3] - 3); g.strokeRect(c[0] + 1.5, c[1] + 1.5, c[2] - 3, c[3] - 3); } } }
      for (const [k, n] of Object.entries(bets)) if (n > 0) { const [x, y] = spot(k); drawChips(g, x, y, n, L.chip || 15); }
      for (const m of movers) { m.t += dt; if (m.t < 0) continue; const u = clamp(m.t / m.dur, 0, 1), e = 1 - (1 - u) ** 3; if (u < 1) drawChips(g, m.a[0] + (m.b[0] - m.a[0]) * e, m.a[1] + (m.b[1] - m.a[1]) * e - Math.sin(u * Math.PI) * 14, m.n, L.chip || 15); }
      const end = movers.filter((m) => m.t >= m.dur); if (end.length) { movers = movers.filter((m) => m.t < m.dur); for (const m of end) m.then?.(); dirty = true; }
      over?.(g, L);
    },
    close() { removeEventListener('resize', build); },
  };
  return F;
}
// felt paint: the cloth with its nap, a box, words
export function cloth(g, w, h, a, b, seed = 1) {
  const gr = g.createRadialGradient(w / 2, h * 0.35, h * 0.1, w / 2, h * 0.5, w * 0.72); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  let s = seed * 9301 + 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.save(); for (let i = 0; i < (w * h) / 26; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; g.fillRect(r() * w, r() * h, 1.4, 0.8); } g.restore();
}
export function frameBox(g, x, y, w, h, { fill, line = 'rgba(255,255,255,.75)', lw = 2, r = 4 } = {}) { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } }
export function word(g, t, x, y, size, { col = '#fff', font = BC, w = 700, max, rot = 0, align = 'center', sp = 0 } = {}) {
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.fillStyle = col; g.font = `${font === PD ? '' : w + ' '}${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; try { g.letterSpacing = sp + 'px'; } catch { /* older browsers */ } g.fillText(t, 0, 0, max); g.restore();
}

// ---------- cards ----------
export function cardEl(c, down = false, cls = '') {
  const e = el('div', `mg-card ${c.s === '♥' || c.s === '♦' ? 'red' : ''} ${down ? 'down' : ''} ${cls}`), f = `<b>${c.r}<i>${c.s}</i></b>`;
  e.innerHTML = `<div class="mg-card-in"><div class="mg-face">${f}<span>${c.s}</span>${f.replace('<b>', '<b class="br">')}</div><div class="mg-back"><span>A</span></div></div>`;
  return e;
}
export const flip = (e, up = true) => { e.classList.toggle('down', !up); sfx.card(); };

// ---------- a good win: coins and chips come down over the panel ----------
export function shower(ctx, power = 1) {
  if (calm() || ctx.closed) return;
  const p = ctx.root.querySelector('.mg-panel'), c = document.createElement('canvas'), b = p.getBoundingClientRect(); c.className = 'mg-shower'; c.width = b.width; c.height = Math.min(b.height, innerHeight); p.append(c);
  const g = c.getContext('2d'), N = Math.round(clamp(26 * power, 16, 120)), P = Array.from({ length: N }, () => ({ x: c.width * (0.2 + Math.random() * 0.6), y: -20 - Math.random() * 160, vx: (Math.random() - 0.5) * 260, vy: 60 + Math.random() * 200, a: Math.random() * 7, s: 6 + Math.random() * 7, k: Math.random() < 0.7 ? '#ffd24a' : ['#c0222e', '#17803f', '#6d3fa8'][Math.floor(Math.random() * 3)] }));
  let last = performance.now(), t = 0;
  const f = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; if (t > 2.6 || ctx.closed) { c.remove(); return; } g.clearRect(0, 0, c.width, c.height); g.globalAlpha = clamp((2.6 - t) * 2, 0, 1);
    for (const o of P) { o.vy += 900 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += dt * 9; if (o.y > c.height - 8 && o.vy > 0) o.vy *= -0.45; g.fillStyle = o.k; g.beginPath(); g.ellipse(o.x, o.y, o.s * Math.abs(Math.cos(o.a)) + 1, o.s, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke(); }
    requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
// the sounds and the shower for what a round brought: net = what the player is up, stake = what they put in
export function cheer(ctx, net, stake) {
  if (net > 0) { const x = net / Math.max(1, stake); if (x >= 20) sfx.jackpot(); else sfx.win(); for (let i = 0; i < clamp(Math.round(x * 2), 1, 10); i++) sfx.coin(0.3 + i * 0.08); if (x >= 3) shower(ctx, Math.min(4, x / 6 + 0.6)); }
  else if (net < 0) sfx.lose(); else sfx.click();
}
export const button = (side, label, key, fn, cls = '') => { const b = el('button', 'mg-btn ' + cls, `${label} <kbd>${key}</kbd>`); b.type = 'button'; b.addEventListener('click', fn); side.append(b); return b; };
export const wait = (ms) => sleep(calm() ? Math.min(ms, 250) : ms);

const CSS = `
.mg-k-craps .mg-title, .mg-k-baccarat .mg-title, .mg-k-threecard .mg-title { background: linear-gradient(125deg, #8a1f2b, #24060c 70%); }
.mg-k-videopoker .mg-title, .mg-k-keno .mg-title { background: linear-gradient(125deg, #1c4fa0, #081430 70%); }
.mg-k-races .mg-title { background: linear-gradient(125deg, #2c7a3c, #0b2412 70%); }
.mg-ft { position: relative; width: min(var(--w), 100%, calc((100vh - 330px) * var(--r))); aspect-ratio: var(--r); border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 7px #4a2610, 0 0 0 9px #8a5a2a, 0 8px 22px 6px rgba(0,0,0,.55); margin: 9px; flex: none; }
.mg-ft canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.mg-fc { position: absolute; padding: 0; margin: 0; border: 0; background: transparent; cursor: pointer; border-radius: 4px; }
.mg-fc:hover:not(:disabled) { background: rgba(255,255,255,.14); box-shadow: inset 0 0 0 2px #fff; }
.mg-fc:disabled { cursor: not-allowed; }
.mg .cur { outline: 3px solid #ffd24a !important; outline-offset: -2px; box-shadow: 0 0 14px rgba(255,210,74,.8) !important; z-index: 2; }
.mg-row { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; width: 100%; }
.mg-row .mg-btn { width: auto; min-width: 128px; }
.mg-btn.go { background: #1f7a2a; } .mg-btn.go:disabled { background: rgba(31,122,42,.25); }
.mg-shower { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 5; }
.mg-k-craps .mg-panel, .mg-k-baccarat .mg-panel, .mg-panel { position: relative; }
.mg-hist { display: flex; flex-wrap: wrap; gap: 3px; align-items: center; justify-content: center; }
/* baccarat and three card poker: the cards over the felt */
.mg-tb { display: grid; gap: 8px; justify-items: center; width: 100%; }
.mg-duel { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: min(900px, 100%); padding: 10px 14px; border-radius: 12px; background: radial-gradient(ellipse at 50% 20%, #7d1f2a, #35080e 80%); box-shadow: inset 0 0 40px rgba(0,0,0,.5), 0 0 0 6px #4a2610; }
.mg-seat { display: grid; gap: 6px; justify-items: center; padding: 6px; border-radius: 8px; border: 2px solid transparent; transition: border-color .2s, background .2s; min-width: 0; }
.mg-seat.on { border-color: #ffd24a; background: rgba(255,210,74,.12); }
.mg-seat h4 { margin: 0; display: flex; gap: 8px; align-items: center; font: 600 20px 'Barlow Condensed', sans-serif; text-transform: uppercase; letter-spacing: 1px; }
.mg-seat h4 b { background: #000; min-width: 34px; padding: 0 8px; text-align: center; font-size: 24px; }
  .mg-duel .mg-hand:empty::before { content: ''; width: 200px; max-width: 80%; height: 116px; border: 2px dashed rgba(255,255,255,.16); border-radius: 10px; }
.mg-seat h4 b:empty { display: none; }
.mg-k-baccarat .mg-card:nth-child(3) .mg-card-in { transform: rotate(90deg) scale(.92); } .mg-k-baccarat .mg-card:nth-child(3) { margin-left: 2px; } .mg-k-baccarat .mg-card:nth-child(3).down .mg-card-in { transform: rotate(90deg) rotateY(180deg) scale(.92); }
.mg-k-baccarat .mg-card + .mg-card, .mg-k-threecard .mg-card + .mg-card { margin-left: 6px; } .mg-k-baccarat .mg-card:nth-child(3) { margin-left: 18px; }
.mg-roads { display: flex; gap: 8px; align-items: stretch; justify-content: center; flex-wrap: wrap; width: 100%; }
.mg-roads canvas { background: #f4f0e4; border-radius: 4px; max-width: 100%; }
.mg-tot3 { display: flex; gap: 6px; align-items: center; font-weight: 600; font-size: 16px; }
.mg-tot3 b { padding: 0 8px; color: #fff; } .mg-tot3 .p { background: #1d4fb8; } .mg-tot3 .b { background: #b8141c; } .mg-tot3 .t { background: #14833b; }
/* video poker */
.mg-vp { width: min(820px, 100%); display: grid; gap: 8px; padding: 12px; border-radius: 12px; background: linear-gradient(#10244f, #050b1c); box-shadow: 0 0 0 5px #b98a2c, 0 0 0 8px #3a2a0c, inset 0 0 50px rgba(0,0,0,.7); }
.mg-vp table { width: 100%; border-collapse: collapse; font: 600 18px/1.22 'Barlow Condensed', sans-serif; color: #ffe27a; background: #0a1740; table-layout: fixed; }
.mg-vp td { padding: 0 10px; border: 1px solid #c9a227; text-align: right; font-variant-numeric: tabular-nums; } .mg-vp td:first-child { text-align: left; text-transform: uppercase; letter-spacing: .5px; width: 34%; }
.mg-vp td.on { background: #a3141c; color: #fff; } .mg-vp tr.hit td { background: #ffe27a; color: #000; animation: mgHit .4s ease-in-out 5 alternate; }
.mg-vph { display: flex; gap: 8px; justify-content: center; }
.mg-vpc { position: relative; flex: 0 1 132px; min-width: 0; border: 0; padding: 26px 0 0; background: none; cursor: pointer; border-radius: 8px; font: inherit; color: inherit; text-align: center; }
.mg-vpc .mg-card { width: 100%; height: auto; aspect-ratio: 5 / 7; margin: 0 !important; } .mg-vpc .mg-face span { font-size: clamp(34px, 9vw, 74px); } .mg-vpc .mg-face b { font-size: clamp(19px, 4vw, 30px); } .mg-vpc .mg-face b i { font-size: .8em; }
.mg-vpc em { position: absolute; left: 0; right: 0; top: 0; font: 600 20px/24px 'Barlow Condensed', sans-serif; letter-spacing: 1px; color: transparent; } .mg-vpc.held em { color: #000; background: #ffe27a; border-radius: 4px; }
.mg-vpc kbd { margin-top: 4px; } .mg-vpc.win .mg-face { box-shadow: 0 0 0 4px #ffd24a, 0 0 18px #ffd24a; }
/* keno */
.mg-kn { width: min(620px, 100%); display: grid; gap: 8px; padding: 12px; border-radius: 12px; background: linear-gradient(#1a1140, #080418); box-shadow: 0 0 0 5px #6a4cc0, 0 0 0 8px #1c1238; }
.mg-kn-g { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; }
.mg-kn-g .gap { grid-column: 1 / -1; height: 4px; }
.mg-kn-n { aspect-ratio: 1.12; border: 0; padding: 0; border-radius: 6px; cursor: pointer; background: linear-gradient(#4d3b9c, #2c1f66); color: #dcd4ff; font: 700 clamp(14px, 2.4vw, 21px) 'Barlow Condensed', sans-serif; box-shadow: inset 0 2px 0 rgba(255,255,255,.18), 0 2px 0 #120a30; }
.mg-kn-n:hover:not(:disabled) { filter: brightness(1.3); }
.mg-kn-n.pick { background: linear-gradient(#ffe27a, #d69a1a); color: #1a1000; } .mg-kn-n.drawn { background: linear-gradient(#5a86ff, #1d3fb0); color: #fff; } .mg-kn-n.pick.drawn { background: linear-gradient(#7dff8a, #129a35); color: #04200a; animation: mgPop .4s ease-out; }
@keyframes mgPop { 0% { transform: scale(1.6); } 100% { transform: none; } }
.mg-kn-tube { display: flex; gap: 3px; min-height: 34px; padding: 3px; border-radius: 18px; background: rgba(0,0,0,.45); overflow: hidden; }
.mg-kn-ball { flex: 0 0 calc(5% - 3px); aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center; font: 700 clamp(9px, 1.7vw, 15px) 'Barlow Condensed', sans-serif; color: #111; background: radial-gradient(circle at 35% 30%, #fff, #d8dcff 55%, #7f86c8); animation: mgBall .3s ease-out; } .mg-kn-ball.hit { background: radial-gradient(circle at 35% 30%, #fff, #8dffa0 50%, #159a38); }
@keyframes mgBall { from { transform: translateX(160px) rotate(300deg); } }
.mg-kp { background: rgba(0,0,0,.6); } .mg-kp div { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; padding: 2px 12px; font-size: 18px; } .mg-kp div.on { background: #ffe27a; color: #000; } .mg-kp div.on .mg-money { color: #0a5a1a; } .mg-kp div.next { box-shadow: inset 3px 0 #ffe27a; }
/* the races */
.mg-rc { width: min(720px, 100%); display: grid; gap: 8px; align-content: start; }
.mg-rc canvas { width: 100%; height: auto; border-radius: 8px; box-shadow: 0 0 0 4px #1c1c20, 0 0 0 6px #b98a2c; }
.mg-rb { width: min(400px, 100%); display: grid; gap: 3px; align-content: start; }
.mg-rh { display: grid; grid-template-columns: 26px minmax(0, 1fr) 78px 78px; gap: 3px; align-items: stretch; }
.mg-rh > i { font-style: normal; display: grid; place-items: center; font-weight: 700; border-radius: 3px; }
.mg-rh > span { display: flex; align-items: center; padding: 0 8px; background: rgba(0,0,0,.6); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 17px; }
.mg-rh.head { font-size: 14px; text-transform: uppercase; color: rgba(255,255,255,.65); text-align: center; } .mg-rh.head span { background: none; }
.mg-ro { position: relative; border: 0; padding: 4px 0; min-height: 32px; background: #14502a; color: #fff; font: 700 18px 'Barlow Condensed', sans-serif; cursor: pointer; font-variant-numeric: tabular-nums; } .mg-ro:hover:not(:disabled) { background: #fff; color: #000; } .mg-ro:disabled { cursor: not-allowed; } .mg-ro.hit { background: #ffd24a; color: #000; }
.mg-ro:has(.mg-chip) { padding-right: 28px; } .mg-ro .mg-chip { right: 1px; top: 50%; transform: translateY(-50%); }
.mg-tri { display: grid; grid-template-columns: auto repeat(3, 1fr) auto; gap: 3px; align-items: stretch; background: rgba(0,0,0,.6); padding: 4px 4px 4px 10px; } .mg-tri > span { display: grid; align-content: center; font-size: 15px; line-height: 1.1; } .mg-tri .mg-ro { background: #3a2a70; } .mg-tri .mg-ro.on { box-shadow: inset 0 -4px #ffd24a; }
.mg-tri .bet { background: #7a2a9a; padding: 0 10px; }
@media (max-height: 700px) and (min-width: 721px) { .mg-roads canvas { height: 58px !important; width: auto !important; } }
@media (max-height: 780px) {
  .mg-ft { width: min(var(--w), 100%, calc((100vh - 262px) * var(--r))); margin: 8px; }
  .mg-row .mg-btn { min-width: 104px; font-size: 17px; padding: 4px 10px; }
  .mg-k-baccarat .mg-ft, .mg-k-threecard .mg-ft { width: min(var(--w), 100%, calc((100vh - 444px) * var(--r))); }
  .mg-duel .mg-hand:empty::before { height: 86px !important; } .mg-duel { padding: 4px 12px; } .mg-seat { padding: 3px; gap: 3px; } .mg-seat h4 { font-size: 17px; }
  .mg-vp { padding: 7px; gap: 4px; } .mg-vp table { font-size: 15px; line-height: 1.12; } .mg-vpc { flex-basis: min(112px, calc((100vh - 470px) * .72)); padding-top: 22px; } .mg-vpc em { font-size: 17px; line-height: 20px; } .mg-vpc .mg-face span { font-size: 40px; } .mg-vpc .mg-face b { font-size: 19px; } .mg-vpc kbd { display: none; }
  .mg-k-keno .mg-body, .mg-k-races .mg-body { flex-wrap: nowrap; } .mg-kn { width: min(540px, calc((100vh - 250px) * 1.2)); padding: 8px; gap: 5px; } .mg-kn-n { aspect-ratio: auto; height: calc((100vh - 330px) / 8.6); font-size: 17px; } .mg-kn-tube { min-height: 26px; }
  .mg-rc { width: min(640px, calc((100vh - 270px) * 1.72)); } .mg-ro { min-height: 26px; padding: 1px 0; font-size: 16px; } .mg-rh > span { font-size: 15px; } .mg-tri { padding: 2px 2px 2px 8px; }
}
@media (max-width: 720px) {
  .mg-k-keno .mg-body, .mg-k-races .mg-body { flex-wrap: wrap; } .mg-kn, .mg-rc, .mg-rb { width: 100%; }
  .mg-ft { width: min(calc(100% - 18px), var(--w)) !important; } .mg-row .mg-btn { flex: 1; min-width: 96px; }
  .mg-vp { padding: 8px; } .mg-vp table { font-size: 14px; } .mg-vp td { padding: 0 4px; } .mg-vph { gap: 4px; } .mg-vpc { flex: 1 1 0; } .mg-kn { padding: 8px; } .mg-kn-g { gap: 3px; }
  :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-keys, :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-row kbd, :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-vpc kbd { display: none; } :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-row .mg-btn { justify-content: center; min-width: 78px; padding: 6px 8px; } :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-foot { justify-content: space-between; position: sticky; bottom: 0; z-index: 3; } :is(.mg-k-craps, .mg-k-baccarat, .mg-k-threecard, .mg-k-videopoker, .mg-k-keno, .mg-k-races) .mg-sub { padding: 4px 12px; font-size: 14px; letter-spacing: .4px; gap: 1px 12px; }
  .mg-tcp-pay { font-size: 14px; } .mg-vp td:first-child { font-size: 12.5px; } .mg-duel .mg-face span { font-size: 24px; place-items: end center; padding-bottom: 8px; } .mg-duel .mg-face b.br { display: none; } .mg-duel .mg-hand { width: 100%; box-sizing: border-box; justify-content: center; }
  .mg-duel .mg-hand:empty::before { height: 70px !important; width: 150px; } .mg-duel { padding: 6px; gap: 4px; } .mg-duel .mg-card { width: 50px; height: 72px; } .mg-duel .mg-hand { min-height: 76px; } .mg-k-baccarat .mg-card:nth-child(3) { margin-left: 12px; } .mg-duel .mg-card + .mg-card { margin-left: 3px; }
}
@media (prefers-reduced-motion: reduce) { .mg-kn-ball, .mg-kn-n.pick.drawn, .mg-vp tr.hit td { animation: none; } }
`;
export function styles() { if (document.getElementById('mgTables')) return; const s = document.createElement('style'); s.id = 'mgTables'; s.textContent = CSS; document.head.append(s); }
styles();
