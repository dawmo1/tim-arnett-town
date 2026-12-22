// Stock alerts (Dain, 2026-12-22: "let people be able to set notifications for stocks on price alerts, news for the
// stock, and all of that"). Set on a stock's page or BargeX's Alerts page; they pop a phone card and land in the phone's
// Alerts app. Kept in this browser (localStorage tat-stock-alerts), so there is nothing to save on the server.
//   a: [{ i id, tk, k: 'above' | 'below' | 'hour' | 'day', v: price or fraction, r: 1 = keep after it goes off, off: quiet until }]
//   w: { TK: { n: 1 company news, e: 1 a reminder before earnings } } ; own: 1 = news for everything you hold
// Prices are the same maths for everyone at any moment (market.js), so what happened while you were away is looked up
// afterwards and told in one card.
import * as M from './market.js';
import { note } from './notify.js';
import { skey } from './story/mode.js';

const KEY = skey('tat-stock-alerts'), MIN = 60000, HOUR = 60 * MIN, BACK = 3 * 24 * HOUR, EARLY = 15 * MIN;
export const MAX = 30;
export const KINDS = { above: 'Goes above', below: 'Goes below', hour: 'Moves in an hour by', day: 'Moves in a day by' };
const fresh = () => ({ a: [], w: {}, own: 0, t: 0, s: [] });
let S = load(), ctx = null, timer = 0;
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)); if (!d || typeof d !== 'object') return fresh();
    const w = {}; for (const [tk, x] of Object.entries(d.w || {})) if (M.byTk[tk] && x && (x.n || x.e)) w[tk] = { n: x.n ? 1 : 0, e: x.e ? 1 : 0 };
    return { a: (Array.isArray(d.a) ? d.a : []).filter((x) => x && M.byTk[x.tk] && KINDS[x.k] && x.v > 0).slice(0, MAX), w, own: d.own ? 1 : 0, t: +d.t || 0, s: Array.isArray(d.s) ? d.s.slice(-80) : [] };
  } catch { return fresh(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full / private */ } }

export const px = (p) => (p < 1 ? '$' + p.toFixed(4) : '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pc = (f) => `${+(Math.abs(f) * 100).toFixed(1)}%`;
export const isPrice = (k) => k === 'above' || k === 'below';
export const say = (x) => (isPrice(x.k) ? `${KINDS[x.k]} ${px(x.v)}` : `${KINDS[x.k]} ${pc(x.v)} or more`);
export const list = (tk) => S.a.filter((x) => !tk || x.tk === tk);
export const watch = (tk) => S.w[tk] || { n: 0, e: 0 };
export const watched = () => Object.keys(S.w);
export const ownNews = () => !!S.own;
export function setOwnNews(on) { S.own = on ? 1 : 0; save(); }
export function setWatch(tk, k, on) { const w = { ...watch(tk), [k]: on ? 1 : 0 }; if (w.n || w.e) S.w[tk] = w; else delete S.w[tk]; save(); }
export function remove(i) { S.a = S.a.filter((x) => x.i !== i); save(); }
// add one: v is dollars for above / below, a percentage for a move. Returns what's wrong, or ''
export function add(tk, k, v, keep) {
  v = +v; if (!M.byTk[tk] || !KINDS[k]) return 'Pick a stock';
  if (!(v > 0) || !isFinite(v)) return isPrice(k) ? 'Enter a price' : 'Enter a percentage';
  if (S.a.length >= MAX) return `You can have ${MAX} alerts at once`;
  const p = M.price(tk);
  if (k === 'above' && p >= v) return `${tk} is already above ${px(v)}`;
  if (k === 'below' && p <= v) return `${tk} is already below ${px(v)}`;
  if (!isPrice(k)) { if (v < 0.5 || v > 500) return 'Pick a move between 0.5% and 500%'; v /= 100; }
  if (S.a.some((x) => x.tk === tk && x.k === k && Math.abs(x.v - v) < 1e-9)) return 'You already have that alert';
  S.a.push({ i: Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), tk, k, v, r: keep ? 1 : 0, off: 0 }); save(); return '';
}

// what went off between `from` and `to`: [{ tk, title, sub, t }], oldest first. A price alert goes off when the price
// crosses its line; a kept one waits until the price has been back on the other side.
export function due(from, to) {
  const out = [], step = to - from <= 2 * HOUR ? MIN : 10 * MIN, times = [];
  for (let t = from + step; t < to; t += step) times.push(t);
  times.push(to);
  for (const x of [...S.a]) {
    const short = M.byTk[x.tk].short || M.byTk[x.tk].name;
    for (const t of times) {
      const p = M.price(x.tk, t);
      if (isPrice(x.k)) {
        const past = x.k === 'above' ? p >= x.v : p <= x.v;
        if (x.off) { if (!past) x.off = 0; continue; }
        if (!past) continue;
        out.push({ tk: x.tk, t, title: `${x.tk} is ${x.k} ${px(x.v)}`, sub: `${short} is at ${px(p)}` });
        if (x.r) x.off = 1; else { S.a = S.a.filter((y) => y !== x); break; }
      } else {
        const span = x.k === 'hour' ? HOUR : 24 * HOUR; if (t < x.off) continue;
        const f = p / M.price(x.tk, t - span) - 1; if (Math.abs(f) < x.v) continue;
        out.push({ tk: x.tk, t, title: `${x.tk} is ${f > 0 ? 'up' : 'down'} ${pc(f)} in ${x.k === 'hour' ? 'an hour' : 'a day'}`, sub: `${short} is at ${px(p)}` });
        if (x.r) x.off = t + span; else { S.a = S.a.filter((y) => y !== x); break; }
      }
    }
  }
  const once = (key) => { if (S.s.includes(key)) return false; S.s.push(key); if (S.s.length > 80) S.s = S.s.slice(-80); return true; };
  const news = new Set(watched().filter((tk) => S.w[tk].n));
  if (S.own) for (const o of [M.inv.h, M.inv.s, M.inv.l]) for (const tk of Object.keys(o)) if (M.byTk[tk]) news.add(tk);
  for (const tk of news) for (const e of M.newsFeed((to - from) / HOUR + 0.05, tk, to)) { // (a little overlap: an admin's news can arrive late)
    if (once(`${e.tk || 'MKT'}${Math.round(e.t / MIN)}`)) out.push({ tk: e.tk || tk, t: e.t, title: `${e.tk || 'Market'} news`, sub: e.text });
  }
  for (const tk of watched()) if (S.w[tk].e) {
    const t = M.nextEarnings(tk, to); if (!t || t - to > EARLY || !once(`e${tk}${Math.round(t / HOUR)}`)) continue;
    out.push({ tk, t: to, title: `${tk} reports earnings soon`, sub: `${M.byTk[tk].short || tk} reports in about ${Math.max(1, Math.round((t - to) / MIN))} min` });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function tick() {
  if (!ctx.ready()) return;
  const now = M.now();
  if (!S.t || S.t > now) { S.t = now; return save(); }
  if (now - S.t < 5000) return;
  const from = Math.max(S.t, now - BACK), away = now - from > 5 * MIN, hits = due(from, now);
  S.t = now; save();
  if (!hits.length) return;
  for (const n of hits.slice(-20)) note('stock', n.title, n.sub, { go: 'stocks', arg: n.tk });
  if (away || hits.length > 3) ctx.card('BargeX', hits.length === 1 ? `${hits[0].title}. ${hits[0].sub}` : `${hits.length} stock alerts${away ? ' while you were away' : ''}: ${[...new Set(hits.map((n) => n.tk))].slice(0, 6).join(', ')}. See Alerts on your phone.`);
  else for (const n of hits) ctx.card('BargeX', `${n.title}. ${n.sub}`);
}
// ctx: { ready() playing with the save loaded, card(from, text) }
export function initStockAlerts(c) { ctx = c; clearInterval(timer); timer = setInterval(tick, 10000); }
