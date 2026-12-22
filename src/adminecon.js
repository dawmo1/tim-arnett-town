// Admin console: hidden economy rebalancing (src/econ.js). `odds` sets the casino games' payouts and odds for everyone,
// `stock` pushes BargeX prices round, `econ` sums both up. Everything goes to rooms/WORLD/econ (admins only, by the
// rules) and every online client applies it at once without a word to the player.
import { rtps } from './minigames/rules2.js';
import { net, isAdmin, setEcon } from './net.js';
import { odds, DEF, DEF_WH, sameWh, LIMITS, oddsRecord, slotsRtp, bjRtp, rouletteRtp, wheelAvg, wheelLuck, short } from './econ.js';
import * as M from './market.js';

const MIN = 60000, HOUR = 3600000, DAY = 86400000, KEEP = 95 * DAY; // (charts look back 3 months: a control stays that long after it ends)
// the slot machine's numbers and the wheel's prizes come from the games themselves (loaded the first time they're asked
// for: most sessions never open a game, so they aren't loaded with the page)
let SL = null, PRIZES = null;
async function games() {
  if (SL) return;
  const [s, w] = await Promise.all([import('./minigames/slots.js'), import('./minigames/wheel.js')]);
  SL = { r0: s.rtp(), p: s.winChance() }; PRIZES = w.PRIZES;
}
const pctS = (x) => `${(x * 100).toFixed(1)}%`;
const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
const num = (s) => (s !== undefined && s !== '' && Number.isFinite(+String(s).replace(/[%x$,]/g, '')) ? +String(s).replace(/[%x$,]/g, '') : null);
// 30s / 30m / 2h / 1d / 1w -> ms (null if it isn't one)
export function dur(s) { const m = /^(\d+(?:\.\d+)?)(s|m|h|d|w)$/i.exec(String(s || '')); return m ? Math.round(+m[1] * { s: 1000, m: MIN, h: HOUR, d: DAY, w: 7 * DAY }[m[2].toLowerCase()]) : null; }
const durS = (ms) => (ms >= DAY ? `${short(ms / DAY)}d` : ms >= HOUR ? `${short(ms / HOUR)}h` : ms >= MIN ? `${Math.round(ms / MIN)}m` : `${Math.round(ms / 1000)}s`);
const refused = (e) => (/permission/i.test(e?.code || e?.message || '') ? 'refused (are the new database rules published? are you an admin?)' : e?.code || e?.message || String(e));

export function econCommands({ print, ok, err }) {
  const online = () => { if (!net.online || !isAdmin()) { err('Not connected as an admin: economy controls live on the online server.'); return false; } return true; };

  // ---------- odds ----------
  const copy = () => ({ ...odds, wh: { ...odds.wh } });
  function lines(o) {
    const sR = slotsRtp(SL.r0, SL.p, o), b = bjRtp(o), red = rouletteRtp(18 / 37, 2, o), one = rouletteRtp(1 / 37, 36, o), wa = wheelAvg(PRIZES, o.wh);
    const wTxt = sameWh(o.wh, DEF_WH) ? 'normal' : Object.keys(o.wh).length ? Object.entries(o.wh).sort((x, y) => +y[0] - +x[0]).map(([p, w]) => `${usd(+p)} x${short(w)}`).join(', ') : 'all even';
    return [
      [`Global payout x${short(o.all)}  ·  cap ${o.cap ? usd(o.cap) + ' a spin / hand' : 'none'}`, o.all !== 1 || o.cap ? 'ok' : ''],
      [`Slots      pay x${short(o.sp)}, win chance x${short(o.sw)}   RTP ${pctS(sR)}  (normal ${pctS(slotsRtp(SL.r0, SL.p, DEF))}, fair paytable ${pctS(SL.r0)})`, o.sp !== DEF.sp || o.sw !== DEF.sw ? 'ok' : ''],
      [`Blackjack  dealer tilt ${short(o.bj)}${o.all !== 1 ? `, wins pay x${short(o.all)}` : ''}   RTP ${pctS(b)} with basic strategy  (normal ${pctS(bjRtp(DEF))})`, o.bj !== DEF.bj ? 'ok' : ''],
      [`Roulette   pay x${short(o.rp)}, tilt ${short(o.re)}   RTP ${pctS(red)} on red, ${pctS(one)} on a number  (normal ${pctS(rouletteRtp(18 / 37, 2, DEF))} / ${pctS(rouletteRtp(1 / 37, 36, DEF))})`, o.rp !== DEF.rp || o.re !== DEF.re ? 'ok' : ''],
      [`Other games (global payout and cap only)   RTP ${Object.entries(rtps(o)).map(([k, v]) => `${k} ${pctS(v)}`).join(', ')}`, o.all !== 1 ? 'ok' : ''],
      [`Sportsbook house margin ${(o.bk * 100).toFixed(1)}%   about ${pctS(1 / (1 + o.bk))} returned on a single  (normal ${(DEF.bk * 100).toFixed(1)}%)`, o.bk !== DEF.bk ? 'ok' : ''],
      [`Wheel      weights ${wTxt}   ${usd(wa)} a free spin on average  (normal ${usd(wheelAvg(PRIZES, DEF_WH))})`, !sameWh(o.wh, DEF_WH) ? 'ok' : ''],
    ];
  }
  const show = (o = odds) => { for (const [t, c] of lines(o)) print(t, c); };
  async function save(o, what) {
    if (!online()) return;
    try { await setEcon('o', oddsRecord(o)); ok(what); show(o); } catch (e) { err('Odds not saved: ' + refused(e)); }
  }
  const lim = (k, v) => Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], v));
  // solve f(x) = goal for x in [lo, hi] with f increasing (bisection); null if out of reach
  function solve(f, goal, lo, hi) {
    if (goal < f(lo) - 1e-9 || goal > f(hi) + 1e-9) return null;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) < goal) lo = m; else hi = m; }
    return Math.round(((lo + hi) / 2) * 1000) / 1000;
  }
  const GAME = { book: 'book', sportsbook: 'book', sports: 'book', slots: 'slots', slot: 'slots', blackjack: 'bj', bj: 'bj', roulette: 'roulette', rl: 'roulette', wheel: 'wheel', lucky: 'wheel' };
  const ODDS_USE = 'odds  ·  odds reset  ·  odds all <x>  ·  odds cap <$ | off>  ·  odds slots <win x | pay x | rtp %>  ·  odds blackjack <tilt -1..1 | rtp %>  ·  odds roulette <tilt -1..1 | pay x | rtp %>  ·  odds wheel <prize> <weight> | luck <x> | avg <$>  ·  odds book <margin %>  ·  odds <game> reset';
  const oddsCmd = { a: 1, use: '[game] [setting] [value] | reset', help: 'Casino odds for everyone, hidden (help odds for the settings)', long: [
    'odds: every setting and the expected return (RTP) of each game. Changes reach every player at once; nobody is told.',
    'odds reset: everything back to normal.   odds <game> reset: one game.',
    'odds all 0.9: every win pays 90% (slots: the whole pay; blackjack / roulette: the winnings). Shows in the paytables.',
    'odds cap 250000: most chips one spin or hand can pay (off = none). The slots table shows capped amounts.',
    'odds slots 0.8: win chance x0.8 (hidden: some winning spins are drawn again before the reels stop; above 1, some losing ones).   odds slots pay 0.9: paytable x0.9 (shows).   odds slots rtp 90: sets the win chance to hit 90%.',
    'odds blackjack 0.1: the dealer gets the better of two cards on 10% of his hits (hidden; 0.1 is about -2.6% RTP).   odds blackjack rtp 97.',
    'odds roulette 0.1: 10% of spins that would pay the player are spun again in secret (hidden).   odds roulette pay 0.95 (column labels show it).   odds roulette rtp 95 (solved for red).',
    'odds book 8: the sportsbook prices every market 8% under fair (normal 6; 0 = fair odds). Shows in the prices; bets already placed keep theirs.',
    'odds wheel 25000 0.3: the $25,000 segment comes up 30% as often.   odds wheel luck 0.8: bigger prizes rarer.   odds wheel avg 1500: solved to average $1,500 a spin.',
  ], async run(a) {
    await games();
    const [g0, s1, s2] = a.map((x) => String(x).toLowerCase());
    if (!g0) return show();
    if (g0 === 'help') { for (const l of oddsCmd.long) print(l, 'dim'); return; }
    const o = copy();
    if (g0 === 'reset') return save({ ...DEF, wh: { ...DEF_WH } }, 'All odds back to normal');
    if (g0 === 'all' || g0 === 'global') { const v = num(s1); if (v === null || v < 0) return err('odds all <multiplier>   (1 = normal, 0.9 = wins pay 90%)'); o.all = lim('all', v); return save(o, `Every win pays x${short(o.all)}`); }
    if (g0 === 'cap') { if (s1 === 'off' || s1 === 'none' || num(s1) === 0) { o.cap = 0; return save(o, 'No payout cap'); } const v = num(s1); if (v === null || v < 1) return err('odds cap <most chips a spin / hand pays | off>'); o.cap = lim('cap', Math.round(v)); return save(o, `Payouts capped at ${usd(o.cap)} a spin / hand`); }
    const g = GAME[g0];
    if (!g) return err(ODDS_USE);
    if (s1 === 'reset') {
      if (g === 'book') o.bk = DEF.bk; else if (g === 'slots') { o.sp = DEF.sp; o.sw = DEF.sw; } else if (g === 'bj') o.bj = DEF.bj; else if (g === 'roulette') { o.rp = DEF.rp; o.re = DEF.re; } else o.wh = { ...DEF_WH };
      return save(o, `${g0} back to normal`);
    }
    if (g === 'book') {
      let v = num(s1); if (v === null || v < 0) return err('odds book <margin %>   (6 = normal, 0 = fair odds, up to 50)');
      v /= 100; // (always a percent: 6 = 6%)
      o.bk = Math.round(lim('bk', v) * 1000) / 1000; return save(o, `Sportsbook margin ${(o.bk * 100).toFixed(1)}%`);
    }
    if (g === 'slots') {
      if (s1 === 'pay') { const v = num(s2); if (v === null || v < 0) return err('odds slots pay <multiplier>'); o.sp = lim('sp', v); return save(o, `Slots pay x${short(o.sp)}`); }
      if (s1 === 'rtp') { const v = num(s2); if (v === null) return err('odds slots rtp <percent>'); const x = solve((f) => slotsRtp(SL.r0, SL.p, { ...o, sw: f }), v / 100, 0, 5); if (x === null) return err(`Out of reach with slots pay x${short(o.sp)}: try odds slots pay first.`); o.sw = x; return save(o, `Slots win chance x${short(x)}`); }
      const v = num(s1); if (v === null || v < 0) return err('odds slots <win chance multiplier> | pay <x> | rtp <%>'); o.sw = lim('sw', v); return save(o, `Slots win chance x${short(o.sw)}`);
    }
    if (g === 'bj') {
      if (s1 === 'rtp') { const v = num(s2); if (v === null) return err('odds blackjack rtp <percent>'); const x = solve((t) => -bjRtp({ ...o, bj: t }), -v / 100, -1, 1); if (x === null) return err('Out of reach: the tilt only goes from -1 to 1 (about 77% to 129%).'); o.bj = x; return save(o, `Blackjack dealer tilt ${short(x)}`); }
      const v = num(s1); if (v === null) return err('odds blackjack <tilt -1..1, + = house> | rtp <%>'); o.bj = lim('bj', v); return save(o, `Blackjack dealer tilt ${short(o.bj)}`);
    }
    if (g === 'roulette') {
      if (s1 === 'pay') { const v = num(s2); if (v === null || v < 0) return err('odds roulette pay <multiplier>'); o.rp = lim('rp', v); return save(o, `Roulette pays x${short(o.rp)} on wins`); }
      if (s1 === 'rtp') { const v = num(s2); if (v === null) return err('odds roulette rtp <percent>'); const x = solve((t) => -rouletteRtp(18 / 37, 2, { ...o, re: t }), -v / 100, -1, 1); if (x === null) return err('Out of reach with the tilt alone: try odds roulette pay.'); o.re = x; return save(o, `Roulette tilt ${short(x)}`); }
      const v = num(s1); if (v === null) return err('odds roulette <tilt -1..1, + = house> | pay <x> | rtp <%>'); o.re = lim('re', v); return save(o, `Roulette tilt ${short(o.re)}`);
    }
    // the wheel
    const prizes = [...new Set(PRIZES)];
    if (s1 === 'luck') { const v = num(s2); if (v === null || v <= 0 || v > 4) return err('odds wheel luck <x>   (1 = even, 0.8 = big prizes rarer, 1.2 = commoner)'); o.wh = wheelLuck(PRIZES, v); return save(o, `Wheel luck x${short(v)}`); }
    if (s1 === 'avg') {
      const v = num(s2); if (v === null || v <= 0) return err('odds wheel avg <dollars a spin>');
      const x = solve((k) => wheelAvg(PRIZES, wheelLuck(PRIZES, k)), v, 0.05, 4);
      if (x === null) return err(`Out of reach: about ${usd(wheelAvg(PRIZES, wheelLuck(PRIZES, 0.05)))} to ${usd(wheelAvg(PRIZES, wheelLuck(PRIZES, 4)))}.`);
      o.wh = wheelLuck(PRIZES, x); return save(o, `Wheel luck x${short(x)} (about ${usd(wheelAvg(PRIZES, o.wh))} a spin)`);
    }
    const p = num(s1), w = num(s2);
    if (p === null || !prizes.includes(p) || w === null || w < 0) return err(`odds wheel <prize> <weight> (prizes: ${prizes.sort((x, y) => y - x).join(', ')}) | luck <x> | avg <$>`);
    if (w === 1) delete o.wh[p]; else o.wh[p] = Math.min(10, w);
    return save(o, `Wheel: ${usd(p)} weight x${short(w)}`);
  } };

  // ---------- stocks ----------
  const target = (s) => { const u = String(s || '').toUpperCase(); if (u === 'MARKET' || u === 'MKT' || u === 'STOCKS') return 'MKT'; if (u === 'CRYPTO' || u === 'COINS' || u === 'COIN') return 'COIN'; return M.byTk[u] ? u : null; };
  const label = (tk) => (tk === 'MKT' ? 'the market' : tk === 'COIN' ? 'all crypto' : tk);
  const live = (c, t = M.now()) => !(Number.isFinite(c.e) && t > c.e + (c.f || 0));
  const mine = (tk, k) => M.controls().filter((c) => c.tk === tk && (!k || c.k === k) && live(c));
  const newId = () => 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
  // one update: the new / changed records plus the old ones nobody's charts reach any more
  async function write(patch, what) {
    if (!online()) return false;
    const t = M.now(), up = {};
    for (const c of M.controls()) if (Number.isFinite(c.e) && c.e + (c.f || 0) < t - KEEP) up['st/' + c.id] = null;
    Object.assign(up, patch);
    try { await setEcon('', up); ok(what); return true; } catch (e) { err('Not saved: ' + refused(e)); return false; }
  }
  function describe(c, t = M.now()) {
    const w = M.ctlWeight(c, t), ends = Number.isFinite(c.e) ? (t < c.e ? `fades from ${durS(c.e - t)} on over ${durS(c.f || 0)}` : `fading, gone in ${durS(Math.max(0, c.e + (c.f || 0) - t))}`) : 'holds until cleared';
    const head = c.k === 'v' ? `${label(c.tk)} volatility x${short(c.x)}` : `${label(c.tk)} ${c.a >= 0 ? '+' : ''}${((Math.exp(c.a) - 1) * 100).toFixed(1)}%`;
    return `${c.id}  ${head}  · ${Math.round(w * 100)}% in (eases over ${durS(c.r)}, started ${durS(Math.max(0, t - c.t))} ago) · ${ends}${c.n ? ` · "${c.n}"` : ''}`;
  }
  function list(tk) {
    const l = M.controls().filter((c) => live(c) && (!tk || c.tk === tk));
    if (!l.length) return print(tk ? `No controls on ${label(tk)}.` : 'No stock controls running.', 'dim');
    for (const c of l) print(describe(c), M.ctlWeight(c, M.now()) ? 'ok' : '');
  }
  const PRESET = { crash: { stock: -0.35, penny: -0.7, crypto: -0.45, r: 2 * HOUR }, moon: { stock: 0.5, penny: 1.5, crypto: 0.7, r: 3 * HOUR } }; // (eased over hours, not minutes: Dain 2026-12-21, charts drew cliffs)
  function addMove(tk, pct, r, hold, n, fade) {
    const t = Math.round(M.now()), a = Math.round(Math.log(1 + pct) * 1e4) / 1e4, id = newId();
    const c = { tk, k: 'm', a, t, r, v: Math.floor(Math.random() * 1e6) };
    if (hold !== null && hold !== undefined) { c.e = t + r + hold; c.f = fade ?? Math.max(r, 10 * MIN); }
    if (n) c.n = n;
    return write({ ['st/' + id]: c }, `${label(tk)} ${pct >= 0 ? '+' : ''}${(pct * 100).toFixed(1)}% over ${durS(r)}${c.e ? `, holds ${durS(hold)}, then fades over ${durS(c.f)}` : ', then holds until cleared'}${n ? ` · news: "${n}"` : tk.length === 4 ? ' · shows as company news' : ''}  (id ${id})`);
  }
  // Recover (Dain 2026-12-21: "allow stocks to recover from recent crashes"): admin pushes down on the target fade out over
  // the ease time, and if the price is still under its high of the look-back (2 days unless given), a move eases it back up
  // to that high, held a day and faded over 2 like the crash preset (the news that caused a natural crash fades on its own
  // in about 4 days). market / crypto go by the QC index / the crypto index, as one market-wide move.
  function recover(tk, look, r, news) {
    const t = Math.round(M.now()), up = {};
    const downs = M.controls().filter((c) => live(c) && c.k === 'm' && c.a < 0 && c.t < t && !(Number.isFinite(c.e) && c.e <= t) && (c.tk === tk || (tk === 'MKT' && c.tk === 'MKT') || (tk === 'COIN' && c.tk === 'COIN')));
    for (const c of downs) { up[`st/${c.id}/e`] = t; up[`st/${c.id}/f`] = r; }
    const list = tk === 'MKT' ? M.STOCKS : tk === 'COIN' ? M.CRYPTO : null;
    const at = (ms) => (list ? M.indexOf(list, ms) : M.price(tk, ms));
    // what it reads once those pushes are gone (worked out with them taken out, then put back)
    const keep = Object.fromEntries(M.controls().map((c) => [c.id, c])), off = new Set(downs.map((c) => c.id));
    M.setControls(Object.fromEntries(Object.entries(keep).filter(([id]) => !off.has(id))));
    let hi = 0; for (let ms = t - look; ms <= t; ms += Math.max(10 * MIN, look / 144)) hi = Math.max(hi, at(ms));
    const now = at(t);
    M.setControls(keep);
    const gap = hi > 0 && now > 0 ? Math.log(hi / now) : 0;
    let what = downs.length ? `${downs.length} push${downs.length > 1 ? 'es' : ''} down on ${label(tk)} fading out over ${durS(r)}` : '';
    if (gap > 0.01) {
      const id = newId(), a = Math.round(Math.min(gap, Math.log(4)) * 1e4) / 1e4;
      up['st/' + id] = { tk, k: 'm', a, t, r, e: t + r + DAY, f: 2 * DAY, v: Math.floor(Math.random() * 1e6), ...(news ? { n: news } : {}) };
      what = (what ? what + '; ' : '') + `${label(tk)} +${((Math.exp(a) - 1) * 100).toFixed(1)}% back to its ${durS(look)} high over ${durS(r)}, held a day, faded over 2${news ? ` · news: "${news}"` : ''} (id ${id})`;
    }
    if (!what) return err(`${label(tk)} is within 1% of its ${durS(look)} high: nothing to recover.`);
    return write(up, what);
  }
  // Settle (Dain 2026-12-22: "similar to recover but it just settles from a spike like the moon commands"): admin pushes up
  // on the target fade out over the ease time; if it's still over 1% above its usual level then (the middle of what it read
  // over the look-back, with those pushes taken out), one move eases it down there, held a day, faded over 2.
  function settle(tk, look, r, news) {
    const t = Math.round(M.now()), up = {};
    const ups = M.controls().filter((c) => live(c) && c.k === 'm' && c.a > 0 && c.t < t && !(Number.isFinite(c.e) && c.e <= t) && c.tk === tk);
    for (const c of ups) { up[`st/${c.id}/e`] = t; up[`st/${c.id}/f`] = r; }
    const list = tk === 'MKT' ? M.STOCKS : tk === 'COIN' ? M.CRYPTO : null, at = (ms) => (list ? M.indexOf(list, ms) : M.price(tk, ms));
    const keep = Object.fromEntries(M.controls().map((c) => [c.id, c])), off = new Set(ups.map((c) => c.id));
    const seen = [];
    let now;
    try {
      M.setControls(Object.fromEntries(Object.entries(keep).filter(([id]) => !off.has(id))));
      for (let ms = t - look; ms <= t; ms += Math.max(10 * MIN, look / 144)) seen.push(at(ms));
      now = at(t);
    } finally { M.setControls(keep); }
    const mid = seen.sort((a, b) => a - b)[seen.length >> 1], gap = mid > 0 && now > 0 ? Math.log(now / mid) : 0;
    let what = ups.length ? `${ups.length} push${ups.length > 1 ? 'es' : ''} up on ${label(tk)} fading out over ${durS(r)}` : '';
    if (gap > 0.01) {
      const id = newId(), a = -Math.round(Math.min(gap, Math.log(4)) * 1e4) / 1e4;
      up['st/' + id] = { tk, k: 'm', a, t, r, e: t + r + DAY, f: 2 * DAY, v: Math.floor(Math.random() * 1e6), ...(news ? { n: news } : {}) };
      what = (what ? what + '; ' : '') + `${label(tk)} ${((Math.exp(a) - 1) * 100).toFixed(1)}% back to its usual level of the last ${durS(look)} over ${durS(r)}, held a day, faded over 2${news ? ` · news: "${news}"` : ''} (id ${id})`;
    }
    if (!what) return err(`${label(tk)} is within 1% of its usual level of the last ${durS(look)}: nothing to settle.`);
    return write(up, what);
  }
  const STOCK_USE = 'stock list  ·  stock <TICKER>  ·  stock <TICKER|market|crypto> recover|settle [look back 2d] [ease 2h]  ·  stock <TICKER|market|crypto> <+/-pct> [ease 2h] [hold 1d] [news "headline"]  ·  stock <TICKER|market|crypto> crash|moon [news "..."]  ·  stock <TICKER> news "headline"  ·  stock vol <TICKER|market|crypto> <x> [ease]  ·  stock clear <TICKER|market|crypto|id|all> [fade 2h]';
  const stockCmd = { a: 1, use: '<TICKER|market|crypto> <+/-pct | crash | moon | news "..."> [ease] [hold]  (help stock)', help: 'Push BargeX prices for everyone, hidden (help stock for more)', long: [
    'stock BUCK +20 2h: Buck & Doe eases up 20% over 2 hours and stays there until cleared. Moves on one ticker add up.',
    'stock BUCK -15 30m 1d: down 15% over 30 minutes, held a day, then it fades back over 30 minutes.',
    'stock market -8 1d: every stock and penny stock (crypto: stock crypto ...). Market moves only make news with a headline.',
    'stock QJET crash / stock MUDD moon: presets (crash -35% / penny -70% / crypto -45% over 2 hours; moon +50% / +150% / +70% over 3), held a day, faded over 2.',
    'stock ARMS +12 20m news "Arnett Arms wins state contract": the move shows in BargeX News with that headline. Without one a ticker move gets a normal company line.',
    'stock ARMS news "...": puts a headline on its latest move (under 2 hours old), or posts the headline alone.',
    'stock QJET recover / stock market recover 3d 4h: undoes a recent crash: admin pushes down fade out, then it eases back up to its high of the last 2 days (or the given look-back) over 2 hours (or the given ease), held a day, faded over 2.',
    'stock QJET settle / stock market settle 3d 4h: the opposite, after a spike or a moon: admin pushes up fade out, then it eases down to its usual level of the last 2 days (or the given look-back) over 2 hours (or the given ease).',
    'stock vol TOAD 3: noise x3 (eased in over 10 minutes; 1 ends it).   stock clear BUCK [2h]: its controls fade out (2 hours unless given).   stock clear all.',
    'Past prices never change: a control starts at the moment it is made. Shorts, leverage and margin calls all use the controlled price.',
  ], run(a) {
    const w0 = String(a[0] || '').toLowerCase();
    if (!w0 || w0 === 'list') return list();
    if (w0 === 'help') { for (const l of stockCmd.long) print(l, 'dim'); return; }
    if (w0 === 'clear') {
      const k = String(a[1] || '').toLowerCase(), fade = dur(a[2]) ?? 2 * HOUR, t = Math.round(M.now());
      if (!k) return err('stock clear <TICKER|market|crypto|id|all> [fade]');
      const tk = target(k), l = M.controls().filter((c) => live(c) && (k === 'all' || c.id === a[1] || c.tk === tk));
      if (!l.length) return err('Nothing running there (stock list).');
      const up = {};
      for (const c of l) {
        if (c.t >= t) { up['st/' + c.id] = null; continue; } // (not started yet: nothing to fade)
        if (Number.isFinite(c.e) && c.e <= t) continue; // already fading
        up[`st/${c.id}/e`] = t; up[`st/${c.id}/f`] = fade;
      }
      return write(up, `${l.length} control${l.length > 1 ? 's' : ''} fading out over ${durS(fade)}`);
    }
    if (w0 === 'vol') {
      const tk = target(a[1]), x = num(a[2]), r = dur(a[3]) ?? 10 * MIN, t = Math.round(M.now());
      if (!tk || x === null || x < 0 || x > 10) return err('stock vol <TICKER|market|crypto> <x 0-10, 1 = normal> [ease]');
      const up = {};
      for (const c of mine(tk, 'v')) if (!Number.isFinite(c.e)) { up[`st/${c.id}/e`] = t; up[`st/${c.id}/f`] = r; }
      if (x !== 1) up['st/' + newId()] = { tk, k: 'v', x, t, r };
      return write(up, x === 1 ? `${label(tk)} volatility back to normal over ${durS(r)}` : `${label(tk)} volatility x${short(x)} (eased in over ${durS(r)})`);
    }
    const tk = target(a[0]);
    if (!tk) return err(STOCK_USE);
    const ni = a.findIndex((x, i) => i > 0 && String(x).toLowerCase() === 'news'), news = ni > 0 ? a.slice(ni + 1).join(' ').trim().slice(0, 140) : '';
    const rest = ni > 0 ? a.slice(1, ni) : a.slice(1);
    if (ni > 0 && !news) return err('stock <TICKER> news "headline"');
    if (!rest.length && !news) { // stock BUCK: where it stands
      if (M.byTk[tk]) { const s = M.byTk[tk], p = M.price(tk); print(`${tk} ${s.name}: $${p.toFixed(M.decimals(p))}, ${(M.change(tk) * 100).toFixed(2)}% today`); }
      return list(tk);
    }
    if (!rest.length) { // a headline on its own (or on the latest move)
      const t = M.now(), last = mine(tk, 'm').filter((c) => t - c.t < 2 * HOUR).pop();
      if (last) return write({ [`st/${last.id}/n`]: news }, `Headline on ${last.id}: "${news}"`);
      const id = newId();
      return write({ ['st/' + id]: { tk, k: 'm', a: 0, t: Math.round(t), r: 0, n: news } }, `News posted for ${label(tk)}: "${news}" (no price move)`);
    }
    const w1 = String(rest[0]).toLowerCase();
    if (w1 === 'recover' || w1 === 'settle') {
      const look = rest[1] === undefined ? 2 * DAY : dur(rest[1]), r = rest[2] === undefined ? 2 * HOUR : dur(rest[2]);
      if (look === null || r === null || look > 30 * DAY || r > 7 * DAY) return err('stock <TICKER|market|crypto> ' + w1 + ' [look back, up to 30d] [ease, up to 7d]');
      return (w1 === 'settle' ? settle : recover)(tk, look, r, news);
    }
    if (PRESET[w1]) {
      const P = PRESET[w1], s = M.byTk[tk];
      const pct = tk === 'COIN' ? P.crypto : tk === 'MKT' ? P.stock : s.penny ? P.penny : s.crypto ? P.crypto : P.stock;
      return addMove(tk, pct, P.r, DAY, news, 2 * DAY);
    }
    const v = num(rest[0]);
    if (v === null || v <= -95 || v > 1000) return err('stock <TICKER> <+/-pct (-95 to +1000)> [ease] [hold]');
    const r = rest[1] === undefined ? 2 * HOUR : dur(rest[1]), hold = rest[2] === undefined ? null : dur(rest[2]);
    if (r === null || r > 30 * DAY || (rest[2] !== undefined && hold === null)) return err('Durations look like 30s, 30m, 2h, 1d (ease up to 30d).');
    return addMove(tk, v / 100, r, hold, news);
  } };

  const econCmd = { a: 1, help: 'Economy controls at a glance: casino odds and stock controls', async run() {
    await games();
    print('Casino odds (odds to change):', 'dim'); show();
    print('Stock controls (stock to change):', 'dim'); list();
  } };
  return { odds: oddsCmd, stock: stockCmd, econ: econCmd };
}
