// Player vs player Texas Hold'em at the casino poker tables (Dain, 2026-12-18: "add player vs player poker").
// No-limit hold'em for 2-6 players, played with casino chips (economy.js). The table lives in the database and every
// seated game watches it; one of them is the dealer (the host: the seated player with the lowest uid whose heartbeat
// is fresh). The host shuffles, deals, runs the betting, works out side pots and the showdown, and writes the table.
// Everyone else only writes their own seat (sit down with a buy-in, heartbeat, stand up with what's left) and their
// own action request; the host applies a request only on that player's turn.
// Hole cards go to pokerHole/{uid}/{table}, which only that player can read, so nobody can peek at the table data.
// Like the rest of the game it trusts the clients (the host deals, so a modified host could cheat): fine for friends.
// Database:
//   rooms/WORLD/poker/{tid} = {
//     s: { 0-5: { u, n, st (stack), t (heartbeat, server ms) } },
//     h: the hand { id, ph (pre/flop/turn/river/end), dl (dealer seat), bd (board, '' or 'AhKd7c...'), cb (bet to call
//        this street), mr (min raise), tn (seat to act, -1 none), tt (turn start), r: { seat: bet this street },
//        c: { seat: put in this hand }, f: { seat: 1 folded }, ai: { seat: 1 all-in }, ac: { seat: 1 acted },
//        in: { seat: uid } (who was dealt in), sh?: { seat: 'AhKd' } shown at showdown, w?: [{ s, a, d }] winners,
//        ws?: text, nx?: when the next hand may start },
//     a: { uid: { k: 'f'|'c'|'r', v (raise to), id (hand id), t } }
//   }
//   pokerHole/{uid}/{tid} = { id, c }                     only that player reads it
//   pokerRet/{uid}/{tid}/{key} = stack                    a seat the host had to clear (gone 5 minutes): banked later
import { net, ROOM, fbDb } from './net.js';
import { eco, addChips } from './economy.js';

export const TABLES = {
  low: { name: 'Hold\'em · $25/$50', sb: 25, bb: 50, min: 1000, max: 10000 },
  high: { name: 'High Rollers · $500/$1,000', sb: 500, bb: 1000, min: 20000, max: 250000 },
};
export const SEATS = 6, TURN = 30000, AWAY = 40000, GONE = 300000, NEXT = 6000;
const W = `rooms/${ROOM}/`;
const RANKS = '23456789TJQKA', SUITS = 'shdc';

// ---------- the hand evaluator: the best 5 of 7 cards, as one comparable number ----------
const rv = (c) => RANKS.indexOf(c[0]) + 2;
export const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
function rank5(cs) {
  const v = cs.map(rv).sort((a, b) => b - a), fl = cs.every((c) => c[1] === cs[0][1]);
  const cnt = {}; for (const x of v) cnt[x] = (cnt[x] || 0) + 1;
  const groups = Object.entries(cnt).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const uniq = [...new Set(v)];
  let top = 0;
  if (uniq.length === 5) { if (v[0] - v[4] === 4) top = v[0]; else if (v[0] === 14 && v[1] === 5) top = 5; } // (A-2-3-4-5: the wheel)
  let cat, ks;
  if (top && fl) { cat = 8; ks = [top]; }
  else if (groups[0][0] === 4) { cat = 7; ks = [groups[0][1], groups[1][1]]; }
  else if (groups[0][0] === 3 && groups[1][0] === 2) { cat = 6; ks = [groups[0][1], groups[1][1]]; }
  else if (fl) { cat = 5; ks = v; }
  else if (top) { cat = 4; ks = [top]; }
  else if (groups[0][0] === 3) { cat = 3; ks = groups.map((g) => g[1]); }
  else if (groups[0][0] === 2 && groups[1][0] === 2) { cat = 2; ks = groups.map((g) => g[1]); }
  else if (groups[0][0] === 2) { cat = 1; ks = groups.map((g) => g[1]); }
  else { cat = 0; ks = v; }
  let s = cat; for (let i = 0; i < 5; i++) s = s * 15 + (ks[i] || 0);
  return s;
}
export function best(cards) { // 5-7 cards -> { score, cat, name }
  let b = -1;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let c = a + 1; c < n; c++) {
    const five = cards.filter((_, i) => i !== a && i !== c);
    if (five.length !== 5) continue;
    const s = rank5(five); if (s > b) b = s;
  }
  if (n === 5) b = rank5(cards);
  else if (n === 6) for (let a = 0; a < 6; a++) { const s = rank5(cards.filter((_, i) => i !== a)); if (s > b) b = s; }
  const cat = Math.floor(b / 15 ** 5);
  return { score: b, cat, name: CATS[cat] };
}
export const split = (s) => (s ? s.match(/../g) || [] : []);

// ---------- side pots: from what everyone put in, who can win each layer ----------
export function pots(c, folded) {
  const left = {}; for (const [k, v] of Object.entries(c)) if (v > 0) left[k] = v;
  const out = [];
  while (Object.keys(left).length) {
    const m = Math.min(...Object.values(left)), live = Object.keys(left);
    const pot = { a: m * live.length, e: live.filter((k) => !folded[k]) };
    for (const k of live) { left[k] -= m; if (left[k] <= 0) delete left[k]; }
    const last = out[out.length - 1];
    if (last && (!pot.e.length || last.e.join() === pot.e.join())) last.a += pot.a; // (money only folders put in: the layer below takes it)
    else out.push(pot);
  }
  if (out.length && !out[0].e.length && out[1]) { out[1].a += out[0].a; out.shift(); }
  return out;
}

// ---------- the table watcher (one at a time: the table you sit at) ----------
let T = null; // { tid, conf, data, hole, unsub[], seat, host, mem: { id, deck, holes }, listeners }
const now = () => net.now();
const me = () => net.uid;
const ref = (p) => { const f = fbDb(); return f ? f.M.ref(f.db, p) : null; };
export const state = () => T;
export function watch(tid, conf, onChange) {
  stop();
  const f = fbDb(); if (!f) return false;
  const { M, db } = f;
  T = { tid, conf, data: null, hole: null, seat: -1, host: false, mem: null, on: onChange, unsub: [], hbT: 0, tickT: 0, busy: false, seenId: '' };
  const t = T;
  t.unsub.push(M.onValue(M.ref(db, W + 'poker/' + tid), (s) => { if (T !== t) return; t.data = tidy(s.val()); t.seat = mySeat(t); changed(); }, () => { t.err = true; changed(); }));
  t.unsub.push(M.onValue(M.ref(db, `pokerHole/${me()}/${tid}`), (s) => { if (T !== t) return; t.hole = s.val(); changed(); }, () => {}));
  t.tickT = setInterval(() => tick(t), 400);
  return true;
}
export function stop() {
  if (!T) return;
  for (const u of T.unsub) try { u(); } catch { /* gone */ }
  clearInterval(T.tickT); T = null;
}
// The database turns objects keyed 0, 1, 2 into arrays (with nulls for the gaps): back into plain objects, gaps dropped
const obj = (o) => { if (!o || typeof o !== 'object') return o; const r = {}; for (const k of Object.keys(o)) if (o[k] != null) r[k] = o[k]; return r; };
function tidy(d) {
  d = d || {}; if (d.s) d.s = obj(d.s);
  if (d.h) for (const k of ['in', 'r', 'c', 'f', 'ai', 'ac', 'sh']) if (d.h[k]) d.h[k] = obj(d.h[k]);
  return d;
}
const changed = () => { try { T?.on?.(); } catch (e) { console.warn('poker ui', e); } };
function mySeat(t) { const s = t.data?.s || {}; for (const k of Object.keys(s)) if (s[k]?.u === me()) return +k; return -1; }
export const seats = () => T?.data?.s || {};
export const hand = () => T?.data?.h || null;
const fresh = (st) => st && Number.isFinite(st.t) && now() - st.t < AWAY;

// sit down in seat i with `buy` chips (taken from your chips first, given back if the seat went to someone else)
export async function sit(i, buy) {
  const t = T, f = fbDb(); if (!t || !f) return 'Not connected';
  if (t.seat >= 0) return 'You already have a seat';
  buy = Math.round(buy);
  if (buy < t.conf.min || buy > t.conf.max) return `Buy in between $${t.conf.min.toLocaleString('en-US')} and $${t.conf.max.toLocaleString('en-US')}`;
  if (eco.chips < buy) return 'Not enough chips: buy more at the cashier cage';
  eco.chips -= buy;
  let ok = false;
  try {
    const r = await f.M.runTransaction(f.M.ref(f.db, W + `poker/${t.tid}/s/${i}`), (cur) => (cur ? undefined : { u: me(), n: name(), st: buy, t: f.M.serverTimestamp() }));
    ok = r.committed;
  } catch (e) { console.warn('poker sit', e); }
  if (!ok) { addChips(buy); return 'That seat was just taken'; }
  remember(t.tid, i);
  return '';
}
// stand up: the seat goes, whatever is left in front of you comes back as chips (a hand you're in is folded)
export async function stand() {
  const t = T, f = fbDb(); if (!t || !f || t.seat < 0) return 0;
  const i = t.seat, h = t.data?.h;
  if (h && h.ph !== 'end' && h.in?.[i] === me() && !h.f?.[i]) act('f');
  let got = 0;
  try {
    await f.M.runTransaction(f.M.ref(f.db, W + `poker/${t.tid}/s/${i}`), (cur) => { if (!cur || cur.u !== me()) { got = 0; return undefined; } got = Math.max(0, Math.round(cur.st || 0)); return null; });
  } catch (e) { console.warn('poker stand', e); got = 0; }
  if (got) addChips(got);
  forget();
  return got;
}
export function act(k, v = 0) {
  const t = T, h = t?.data?.h; if (!t || !h || t.seat < 0) return;
  const f = fbDb(); if (!f) return;
  f.M.set(f.M.ref(f.db, W + `poker/${t.tid}/a/${me()}`), { k, v: Math.round(v) || 0, id: h.id, t: f.M.serverTimestamp() }).catch(() => {});
}
let nameFn = () => 'Player';
export function initPoker(o) { if (o?.name) nameFn = o.name; }
const name = () => String(nameFn() || 'Player').replace(/[<>]/g, '').slice(0, 16) || 'Player';

// a seat left behind (the game closed mid-table): cashed out next time; the host's write-offs too
const KEY = 'tat-poker-seat';
function remember(tid, i) { try { localStorage.setItem(KEY, JSON.stringify({ tid, i })); } catch { /* private */ } }
function forget() { try { localStorage.removeItem(KEY); } catch { /* private */ } }
export async function recover() {
  const f = fbDb(); if (!f || !net.uid) return 0;
  let got = 0;
  try {
    const raw = localStorage.getItem(KEY), o = raw && JSON.parse(raw);
    if (o && (!T || T.tid !== o.tid)) {
      await f.M.runTransaction(f.M.ref(f.db, W + `poker/${o.tid}/s/${o.i}`), (cur) => { if (!cur || cur.u !== me()) return undefined; got += Math.max(0, Math.round(cur.st || 0)); return null; });
      forget();
    }
  } catch (e) { console.warn('poker recover', e); }
  try {
    const s = (await f.M.get(f.M.ref(f.db, `pokerRet/${me()}`))).val() || {};
    for (const [tid, ks] of Object.entries(s)) for (const [k, v] of Object.entries(ks || {})) {
      if (!(v > 0)) continue;
      await f.M.remove(f.M.ref(f.db, `pokerRet/${me()}/${tid}/${k}`)); got += Math.round(v);
    }
  } catch { /* rules not published, or nothing there */ }
  if (got) addChips(got);
  return got;
}

// ---------- every 0.4 s: our heartbeat, and the dealing if we're the host ----------
function tick(t) {
  if (T !== t || !t.data) return;
  const f = fbDb(); if (!f) return;
  const { M, db } = f;
  if (t.seat >= 0 && Date.now() - t.hbT > 8000) { t.hbT = Date.now(); M.set(M.ref(db, W + `poker/${t.tid}/s/${t.seat}/t`), M.serverTimestamp()).catch(() => {}); }
  const s = t.data.s || {};
  const alive = Object.values(s).filter(fresh).map((x) => x.u).sort();
  t.host = t.seat >= 0 && alive[0] === me();
  if (t.host && !t.busy) { t.busy = true; host(t).catch((e) => console.warn('poker host', e)).finally(() => { t.busy = false; }); }
}

const seatsIn = (h) => Object.keys(h.in || {}).map(Number).sort((a, b) => a - b);
const nextFrom = (list, from) => { for (let k = 1; k <= SEATS; k++) { const i = (from + k) % SEATS; if (list.includes(i)) return i; } return -1; };
function shuffled() {
  const d = []; for (const r of RANKS) for (const s of SUITS) d.push(r + s);
  const rnd = new Uint32Array(d.length); crypto.getRandomValues(rnd);
  for (let i = d.length - 1; i > 0; i--) { const j = rnd[i] % (i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

async function host(t) {
  const f = fbDb(), { M, db } = f, base = W + `poker/${t.tid}/`;
  const s = t.data.s || {}, h0 = t.data.h || null, acts = t.data.a || {}, n = now();
  const upd = {};
  // seats gone for 5 minutes (a closed game): cleared, their stack banked for them (pokerRet)
  for (const [k, st] of Object.entries(s)) if (st && Number.isFinite(st.t) && n - st.t > GONE && !(h0 && h0.ph !== 'end' && h0.in?.[k] && !h0.f?.[k])) {
    upd[base + 's/' + k] = null;
    if (st.st > 0) upd[`pokerRet/${st.u}/${t.tid}/${Math.round(n)}`] = Math.round(st.st);
  }
  if (!h0 || h0.ph === 'end') {
    if (h0 && n < (h0.nx || 0)) return flush(upd);
    const ready = Object.keys(s).map(Number).filter((k) => fresh(s[k]) && s[k].st >= t.conf.bb && !upd[base + 's/' + k]);
    if (ready.length < 2) { if (h0 && h0.ws !== 'Waiting for players') { upd[base + 'h/ws'] = 'Waiting for players'; upd[base + 'h/tn'] = -1; } return flush(upd); }
    return flush({ ...upd, ...deal(t, ready, h0, s, base) });
  }
  // a hand is on. If we weren't the one who dealt it (the dealer changed hands), call it off and give everything back
  if (!t.mem || t.mem.id !== h0.id) {
    const h = { ...h0, ph: 'end', tn: -1, ws: 'Hand called off (the dealer left). Bets returned.', nx: n + NEXT };
    for (const [k, v] of Object.entries(h0.c || {})) if (s[k] && s[k].u === h0.in?.[k]) upd[base + `s/${k}/st`] = (s[k].st || 0) + v;
    h.c = {}; h.r = {};
    upd[base + 'h'] = h; upd[base + 'a'] = null;
    return flush(upd);
  }
  const h = JSON.parse(JSON.stringify(h0));
  h.r = h.r || {}; h.c = h.c || {}; h.f = h.f || {}; h.ai = h.ai || {}; h.ac = h.ac || {};
  const stack = {}; for (const k of seatsIn(h)) stack[k] = s[k] && s[k].u === h.in[k] ? s[k].st : 0;
  // anyone dealt in who has since stood up is folded
  let moved = false;
  for (const k of seatsIn(h)) if ((!s[k] || s[k].u !== h.in[k]) && !h.f[k]) { h.f[k] = 1; moved = true; }
  const turnUid = h.in[h.tn];
  const a = turnUid && acts[turnUid];
  if (h.tn >= 0 && a && a.id === h.id) { apply(h, stack, h.tn, a.k, a.v, t.conf); upd[base + 'a/' + turnUid] = null; moved = true; }
  else if (h.tn >= 0 && (h.f[h.tn] || n - h.tt > TURN || (s[h.tn] && !fresh(s[h.tn]) && n - h.tt > 8000))) { apply(h, stack, h.tn, (h.r[h.tn] || 0) >= h.cb && !h.f[h.tn] ? 'c' : 'f', 0, t.conf); moved = true; } // (timed out: check if free, else fold)
  for (const [u, x] of Object.entries(acts)) if (x && x.id !== h.id) upd[base + 'a/' + u] = null; // (stale requests)
  if (!moved) return flush(upd);
  advance(t, h, stack, n);
  for (const k of seatsIn(h)) if (s[k] && s[k].u === h.in[k]) upd[base + `s/${k}/st`] = stack[k];
  upd[base + 'h'] = h;
  return flush(upd);

  function flush(u) { return Object.keys(u).length ? M.update(M.ref(db), u).catch((e) => { if (!/permission/i.test(String(e))) console.warn('poker write', e); }) : null; }
}

function deal(t, ready, h0, s, base) {
  const n = now(), id = Math.round(n).toString(36) + Math.random().toString(36).slice(2, 5);
  const dl = nextFrom(ready, h0 && Number.isFinite(h0.dl) ? h0.dl : -1);
  const heads = ready.length === 2;
  const sb = heads ? dl : nextFrom(ready, dl), bb = nextFrom(ready, sb);
  const deck = shuffled(), holes = {};
  const h = { id, ph: 'pre', dl, bd: '', cb: 0, mr: t.conf.bb, tn: -1, tt: n, r: {}, c: {}, f: {}, ai: {}, ac: {}, in: {}, ws: '' };
  const stack = {};
  for (const k of ready) { h.in[k] = s[k].u; stack[k] = s[k].st; holes[k] = deck.pop() + deck.pop(); }
  const post = (k, amt) => { const p = Math.min(amt, stack[k]); stack[k] -= p; h.r[k] = (h.r[k] || 0) + p; h.c[k] = (h.c[k] || 0) + p; if (!stack[k]) h.ai[k] = 1; };
  post(sb, t.conf.sb); post(bb, t.conf.bb);
  h.cb = t.conf.bb;
  h.tn = nextFrom(ready.filter((k) => !h.ai[k]), bb);
  t.mem = { id, deck, holes };
  if (h.tn < 0) advance(t, h, stack, n); // (everyone all-in on the blinds)
  const upd = { [base + 'h']: h, [base + 'a']: null };
  for (const k of ready) { upd[base + `s/${k}/st`] = stack[k]; upd[`pokerHole/${s[k].u}/${t.tid}`] = { id, c: holes[k] }; }
  return upd;
}

// one player's move: f fold, c check / call, r raise to v (more than the stack = all-in)
function apply(h, stack, k, kind, v, conf) {
  const owe = Math.max(0, h.cb - (h.r[k] || 0));
  if (kind === 'f') { h.f[k] = 1; h.ac[k] = 1; h.last = { s: k, k: 'fold' }; return; }
  if (kind === 'r') {
    const most = (h.r[k] || 0) + stack[k];
    let to = Math.min(Math.round(v), most);
    if (to < h.cb + h.mr && to < most) to = Math.min(most, h.cb + h.mr); // (under a min raise: made a min raise)
    if (to > h.cb) {
      const add = to - (h.r[k] || 0);
      stack[k] -= add; h.r[k] = to; h.c[k] = (h.c[k] || 0) + add;
      if (to - h.cb >= h.mr) h.mr = to - h.cb;
      h.cb = to; h.ac = { [k]: 1 }; // (a raise: everyone else has to act again)
      if (!stack[k]) h.ai[k] = 1;
      h.last = { s: k, k: stack[k] ? 'raise' : 'all in', a: to };
      return;
    }
    kind = 'c';
  }
  const pay = Math.min(owe, stack[k]);
  stack[k] -= pay; h.r[k] = (h.r[k] || 0) + pay; h.c[k] = (h.c[k] || 0) + pay; h.ac[k] = 1;
  if (!stack[k]) h.ai[k] = 1;
  h.last = { s: k, k: owe === 0 ? 'check' : stack[k] ? 'call' : 'all in', a: h.r[k] };
}

// after a move: the next player, the next street, or the end of the hand
function advance(t, h, stack, n) {
  const ins = seatsIn(h), live = ins.filter((k) => !h.f[k]);
  if (live.length === 1) return finish(t, h, stack, n, live);
  const canAct = live.filter((k) => !h.ai[k]);
  const pending = canAct.filter((k) => !(h.ac[k] && (h.r[k] || 0) === h.cb));
  const alone = canAct.length === 1 && (h.r[canAct[0]] || 0) >= h.cb; // (everyone else is all in and nothing is owed)
  if (pending.length && !alone) {
    const nx = nextFrom(pending, h.tn >= 0 ? h.tn : h.dl);
    if (nx >= 0) { h.tn = nx; h.tt = n; return; }
  }
  // the street is done: the next one (or run the board out when nobody can bet any more)
  const deck = t.mem.deck;
  const street = () => {
    h.r = {}; h.ac = {}; h.cb = 0; h.mr = t.conf.bb;
    if (h.ph === 'pre') { h.bd = deck.pop() + deck.pop() + deck.pop(); h.ph = 'flop'; }
    else if (h.ph === 'flop') { h.bd += deck.pop(); h.ph = 'turn'; }
    else if (h.ph === 'turn') { h.bd += deck.pop(); h.ph = 'river'; }
    else return false;
    return true;
  };
  if (h.ph === 'river') return finish(t, h, stack, n, live);
  street();
  const can = live.filter((k) => !h.ai[k]);
  if (can.length < 2) { while (h.ph !== 'river') street(); return finish(t, h, stack, n, live); }
  h.tn = nextFrom(can, h.dl); h.tt = n;
}

function finish(t, h, stack, n, live) {
  h.tn = -1; h.ph = 'end'; h.nx = n + NEXT + (live.length > 1 ? 2500 : 0);
  const w = [], names = (k) => t.data?.s?.[k]?.n || 'Player';
  if (live.length === 1) {
    const k = live[0], a = Object.values(h.c).reduce((x, y) => x + y, 0);
    stack[k] += a; w.push({ s: k, a, d: '' });
    h.ws = `${names(k)} wins $${a.toLocaleString('en-US')}`;
  } else {
    const board = split(h.bd), sc = {};
    h.sh = {};
    for (const k of live) { const cs = t.mem.holes[k]; h.sh[k] = cs; sc[k] = best([...split(cs), ...board]); }
    const won = {};
    for (const p of pots(h.c, h.f)) {
      const e = p.e.map(Number); if (!e.length) continue;
      const top = Math.max(...e.map((k) => sc[k].score)), ws = e.filter((k) => sc[k].score === top);
      const each = Math.floor(p.a / ws.length); let odd = p.a - each * ws.length;
      const order = []; for (let i = 1; i <= SEATS; i++) { const k = (h.dl + i) % SEATS; if (ws.includes(k)) order.push(k); }
      for (const k of order) { const g = each + (odd > 0 ? 1 : 0); odd--; stack[k] += g; won[k] = (won[k] || 0) + g; }
    }
    for (const [k, a] of Object.entries(won)) w.push({ s: +k, a, d: sc[k].name });
    h.ws = w.map((x) => `${names(x.s)} wins $${x.a.toLocaleString('en-US')} with ${x.d.toLowerCase()}`).join(' · ');
  }
  h.w = w; h.r = {};
}
