// Baccarat (punto banco): player, banker, tie and the two pair bets, the real third-card rules, eight decks dealt from a
// shoe, and the scoreboard every baccarat table has (the bead plate and the big road). Rules and pays: rules2.js.
import { el, money, sfx, canvas, PD } from './core.js';
import { felt, cloth, frameBox, word, nav, chipKey, button, cheer, gain, cardEl, flip, wait } from './felt.js';
import { coup, bacPts, bacBack, total, shoe, BAC_MAX, BAC_RTP, bend, pays, want, done, cap } from './rules2.js';
import { short } from '../econ.js';

const NAME = { player: 'Player', banker: 'Banker', tie: 'Tie', pp: 'Player pair', bp: 'Banker pair' }, COL = { player: '#2f62d9', banker: '#d0202c', tie: '#1c9a45' };
const layout = (tall) => {
  const w = tall ? 420 : 860, h = tall ? 210 : 176, cells = tall ? { pp: [8, 8, 98, 74], tie: [110, 8, 200, 74], bp: [314, 8, 98, 74], player: [8, 86, 200, 116], banker: [212, 86, 200, 116] } : { pp: [10, 10, 130, 156], player: [144, 10, 214, 156], tie: [362, 10, 136, 156], banker: [502, 10, 214, 156], bp: [720, 10, 130, 156] };
  for (const k in cells) cells[k][4] = NAME[k];
  const at = Object.fromEntries(Object.keys(cells).map((k) => [k, { k, x: tall && k === 'tie' ? 0.82 : 0.5, y: tall && k === 'tie' ? 0.55 : 0.8 }]));
  return { w, h, cells, at, chip: tall ? 14 : 17, tall, art(g, L) {
    cloth(g, w, h, '#8a2130', '#3b0a12', 5);
    for (const [k, [x, y, W, H]] of Object.entries(cells)) { frameBox(g, x, y, W, H, { line: '#e8c46a', fill: k === 'player' ? 'rgba(47,98,217,.28)' : k === 'banker' ? 'rgba(208,32,44,.3)' : k === 'tie' ? 'rgba(28,154,69,.28)' : 'rgba(0,0,0,.22)', r: 10 }); const two = k === 'pp' || k === 'bp', s = two ? (tall ? 19 : 25) : tall ? 31 : k === 'tie' ? 38 : 44; two ? (word(g, k === 'pp' ? 'PLAYER' : 'BANKER', x + W / 2, y + H * (tall ? 0.2 : 0.2), s, { font: PD, col: '#ffe9b8' }), word(g, 'PAIR', x + W / 2, y + H * (tall ? 0.42 : 0.38), s, { font: PD, col: '#ffe9b8' })) : word(g, NAME[k].toUpperCase(), x + W * (tall && k === 'tie' ? 0.38 : 0.5), y + H * (tall && k === 'tie' ? 0.36 : 0.26), s, { font: PD }); }
  } };
};

export default function baccarat(ctx) {
  let bets = {}, last = null, m = pays(), S = shoe(), dealing = null, hist = [], token = 0;
  const W = layout(false), T = layout(true);
  const live = (g, L) => { for (const [k, p] of [['player', 1], ['banker', 0.95], ['tie', 9], ['pp', 11], ['bp', 11]]) { const [x, y, w, h] = L.cells[k], t = L.tall; word(g, `${short(p * m)} TO 1`, x + w * (t && k === 'tie' ? 0.38 : 0.5), y + h * (t ? (k === 'tie' ? 0.76 : k.length > 2 ? 0.5 : 0.66) : 0.52), t ? 14 : 17, { col: '#ffd98a' }); } };
  W.live = T.live = live;
  const F = felt(ctx, { wide: W, tall: T }, place), N = nav(F.cells), row = el('div', 'mg-row'), tb = el('div', 'mg-tb');
  const seat = (k) => { const e = el('div', 'mg-seat', `<h4 style="color:${{ player: '#a9c1ff', banker: '#ffb0ae' }[k]}">${NAME[k]} <b></b></h4><div class="mg-hand"></div>`); return { e, pts: e.querySelector('b'), hand: e.querySelector('.mg-hand') }; };
  const duel = el('div', 'mg-duel'), P = seat('player'), B = seat('banker'); duel.append(P.e, B.e);
  const roads = el('div', 'mg-roads'), [cv, g] = canvas(560, 96, 'mg-road'), tot = el('div', 'mg-tot3'); cv.style.width = 'min(560px, 100%)'; roads.append(cv, tot);
  tb.append(duel, F.el, row, roads); ctx.body.append(tb);
  const dealB = button(row, 'Deal', 'Space', deal, 'go'), rebetB = button(row, 'Rebet', 'R', rebet), clearB = button(row, 'Clear', 'C', clear);
  ctx.keys('<kbd>Click</kbd> Bet <kbd>Right-click</kbd> Take back <kbd>Arrows</kbd> <kbd>Enter</kbd> Bet <kbd>[</kbd> <kbd>]</kbd> Chip <kbd>Space</kbd> Deal');

  // the scoreboard: the bead plate on the left (every hand, top to bottom), the big road on the right (a new column each
  // time the winner changes; a green stroke for a tie)
  function drawRoads() {
    g.clearRect(0, 0, 560, 96); const s = 15.5, y0 = 1.5; g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 36; i++) { g.moveTo(1 + i * s, y0); g.lineTo(1 + i * s, y0 + 6 * s); } for (let i = 0; i <= 6; i++) { g.moveTo(1, y0 + i * s); g.lineTo(559, y0 + i * s); } g.stroke(); g.fillStyle = '#4a2610'; g.fillRect(1 + 10 * s - 1.5, 0, 3, 96);
    const off = Math.max(0, Math.ceil(hist.length / 6) - 10) * 6;
    hist.slice(off).forEach((h, i) => { const x = 1 + (Math.floor(i / 6) + 0.5) * s, y = y0 + ((i % 6) + 0.5) * s; g.fillStyle = COL[h.win]; g.beginPath(); g.arc(x, y, s * 0.44, 0, 7); g.fill(); word(g, h.win[0].toUpperCase(), x, y + 0.5, 11, {}); if (h.pp) { g.fillStyle = '#1d4fd0'; g.beginPath(); g.arc(x + 5, y + 5, 2.2, 0, 7); g.fill(); } if (h.bp) { g.fillStyle = '#ff2a36'; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x - 5, y - 5, 2.4, 0, 7); g.fill(); g.lineWidth = 0.7; g.stroke(); } });
    const cells = [], used = new Set(); let col = -1, c = 0, r = 0, cur = '';
    for (const h of hist) { if (h.win === 'tie') { if (cells.length) cells[cells.length - 1].t++; continue; } if (h.win !== cur) { cur = h.win; col++; while (used.has(col + ',0')) col++; c = col; r = 0; } else if (r < 5 && !used.has(c + ',' + (r + 1))) r++; else c++; used.add(c + ',' + r); cells.push({ c, r, w: h.win, t: 0 }); }
    const shift = Math.max(0, Math.max(0, ...cells.map((q) => q.c)) - 24); for (const q of cells) { if (q.c < shift) continue; const x = 1 + (11 + q.c - shift - 0.5) * s, y = y0 + (q.r + 0.5) * s; g.strokeStyle = COL[q.w]; g.lineWidth = 2.4; g.beginPath(); g.arc(x, y, s * 0.36, 0, 7); g.stroke(); if (q.t) { g.strokeStyle = COL.tie; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 5, y + 5); g.lineTo(x + 5, y - 5); g.stroke(); if (q.t > 1) word(g, q.t, x, y, 9, { col: '#111' }); } }
    const n = (w) => hist.filter((h) => h.win === w).length; tot.innerHTML = `<b class="p">P ${n('player')}</b><b class="b">B ${n('banker')}</b><b class="t">T ${n('tie')}</b><span>${S.length} cards left</span>`;
  }
  function show() { F.set(bets); const s = total(bets); dealB.disabled = !!dealing || !s; clearB.disabled = !!dealing || !s; rebetB.disabled = !!dealing || !!s || !last; ctx.stake(s); ctx.lockBet(!!dealing); ctx.busy = !!dealing; }
  function place(k, dir) {
    if (dealing || ctx.closed) return;
    if (dir < 0) { if (!bets[k]) return; const b = Math.min(bets[k], ctx.bet); bets[k] -= b; if (!bets[k]) delete bets[k]; ctx.pay(b); F.move(k, 'me', b); sfx.click(); return show(); }
    const room = BAC_MAX[k] - (bets[k] || 0); if (room <= 0) { ctx.say(`Table limit: ${money(BAC_MAX[k])} on ${NAME[k].toLowerCase()}`, 'bad', 2000); sfx.click(); return; }
    const add = Math.min(ctx.bet, room); if (!ctx.charge(add)) return; bets[k] = (bets[k] || 0) + add; sfx.chip(); F.move('me', k, add, { dur: 0.25 }); ctx.say(`${NAME[k]}: <b class="mg-money">${money(bets[k])}</b>`); show();
  }
  function clear() { if (dealing) return; const s = total(bets); if (!s) return; ctx.pay(s); for (const k in bets) F.move(k, 'me', bets[k]); bets = {}; sfx.chip(); ctx.say('Chips back in your rack'); show(); }
  function rebet() { if (dealing || total(bets) || !last) return; const s = total(last); if (!ctx.charge(s)) return; bets = { ...last }; for (const k in bets) F.move('me', k, bets[k], { dur: 0.25 }); sfx.chip(); ctx.say(`Same again: <b class="mg-money">${money(s)}</b>`); show(); }

  async function deal() {
    if (dealing || ctx.closed) return; const stake = total(bets); if (!stake) { ctx.say('Bet on the player, the banker or a tie', 'bad', 2000); return; }
    if (S.length < 20) { S = shoe(); hist = []; ctx.say('New shoe'); }
    m = pays(); last = { ...bets };
    const rtp = Object.entries(bets).reduce((s, [k, v]) => s + v * BAC_RTP[k], 0) / stake, lw = want(ctx.chips, stake, rtp), my = ++token;
    // a hand off the top of the shoe; another possible one is six cards pulled from anywhere in it
    const mk = (c) => { let i = 0; const r = coup(() => c[i++]); r.used = c.slice(0, i); return r; }, back = (r) => total(bacBack(bets, r, m));
    const r = bend(lw, stake, mk(S.slice(-6).reverse()), () => { const u = new Set(); while (u.size < 6) u.add(Math.floor(Math.random() * S.length)); return mk([...u].map((i) => S[i])); }, back);
    for (const c of r.used) S.splice(S.indexOf(c), 1);
    dealing = { r, lw, stake }; N.clear(); show();
    P.hand.innerHTML = B.hand.innerHTML = ''; P.pts.textContent = B.pts.textContent = ''; P.e.classList.remove('on'); B.e.classList.remove('on'); ctx.say('No more bets');
    const put = async (s, c) => { const e = cardEl(c, true); s.hand.append(e); sfx.card(); await wait(300); return e; }, up = async (s, es, h) => { for (const e of es) { flip(e); await wait(260); } s.pts.textContent = bacPts(h); }, dead = () => ctx.closed || my !== token;
    const p1 = await put(P, r.p[0]); if (dead()) return; const b1 = await put(B, r.b[0]); if (dead()) return; const p2 = await put(P, r.p[1]); if (dead()) return; const b2 = await put(B, r.b[1]); if (dead()) return;
    await wait(200); await up(P, [p1, p2], r.p.slice(0, 2)); if (dead()) return; await wait(250); await up(B, [b1, b2], r.b.slice(0, 2)); if (dead()) return;
    const nat = bacPts(r.p.slice(0, 2)) >= 8 || bacPts(r.b.slice(0, 2)) >= 8; ctx.say(nat ? 'A natural' : r.p[2] ? 'Player draws' : 'Player stands'); await wait(nat ? 500 : 650); if (dead()) return;
    if (r.p[2]) { const e = await put(P, r.p[2]); if (dead()) return; await wait(350); await up(P, [e], r.p); if (dead()) return; }
    if (r.b[2]) { ctx.say('Banker draws'); await wait(350); if (dead()) return; const e = await put(B, r.b[2]); if (dead()) return; await wait(450); await up(B, [e], r.b); if (dead()) return; } else if (!nat && r.p[2]) { ctx.say('Banker stands'); await wait(500); if (dead()) return; }
    finish();
  }
  function settle() { const d = dealing; dealing = null; const each = bacBack(bets, d.r, m), back = cap(total(each), d.stake); done(ctx.chips, d.stake, back, d.lw.tag); if (back) ctx.pay(back, 'Baccarat'); hist.push(d.r); return { ...d, each, back }; }
  function finish() {
    const { r, stake, each, back } = settle(), net = back - stake; (r.win === 'player' ? [P] : r.win === 'banker' ? [B] : [P, B]).forEach((s) => s.e.classList.add('on'));
    F.hit([r.win, r.pp && 'pp', r.bp && 'bp'].filter(Boolean)); for (const [k, v] of Object.entries(bets)) { if (!each[k]) F.move(k, 'house', v, { at: 0.3 }); else if (each[k] > v) F.move('house', k, each[k] - v, { at: 0.3, then: () => { F.move(k, 'me', each[k], { at: 0.3 }); sfx.chip(); } }); else F.move(k, 'me', v, { at: 0.4 }); }
    bets = {}; ctx.result(net > 0);
    ctx.say(`<b>${r.win === 'tie' ? `Tie at ${r.P}` : `${NAME[r.win]} wins ${Math.max(r.P, r.B)} to ${Math.min(r.P, r.B)}`}</b>${r.pp ? ' · Player pair' : ''}${r.bp ? ' · Banker pair' : ''} · ${net > 0 ? `You win ${gain(net)}` : net < 0 ? `You lose ${money(-net)}` : 'Your bet comes back'}`, net > 0 ? 'good' : net < 0 ? 'bad' : ''); cheer(ctx, net, stake); drawRoads(); show();
  }
  drawRoads(); show(); ctx.say(`Nearest to nine wins. Up to ${money(BAC_MAX.player)} on player or banker.`);
  return {
    frame: (dt) => F.frame(dt),
    key(e) {
      if (chipKey(ctx, e)) return true; if (e.code === 'Space' || (e.key === 'Enter' && !N.cur)) { deal(); return true; }
      if (e.code === 'KeyR') { total(bets) && N.cur ? place(N.cur.dataset.k, -1) : rebet(); return true; } if (e.code === 'Backspace' || e.code === 'Delete') { if (N.cur) place(N.cur.dataset.k, -1); return true; } if (e.code === 'KeyC') { clear(); return true; }
      return N.key(e);
    },
    close() { token++; F.close(); if (dealing) settle(); else if (total(bets)) ctx.pay(total(bets)); bets = {}; }, // (dragged away mid-hand: the cards are already out, so it's settled as they lie)
  };
}
