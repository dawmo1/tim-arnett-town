// The bank statement (Dain, 2026-12-21: "let people see their bank statements like where their money went").
// The profile only keeps the last 30 bank lines (`bank.tx`) and 30 cash changes (`cl`) (rules cap both), so this keeps a
// longer copy in the browser: localStorage `tat-statement-<uid>` (story: `tat-story-statement-...`), up to MAX lines
// over KEEP days, fed by economy.js `logTx` / `logCash` as they happen and merged with the saved lists when the page
// opens (a statement on another device still shows that save's last 30 of each). Bank <-> cash moves (deposits,
// withdrawals) are transfers: listed, but left out of the money in / out totals and the "where it went" breakdown.
// No DOM here: the page is src/web/sites/bank.js (Statement).
import { skey } from './story/mode.js';

const MAX = 400, KEEP = 60 * 86400000;
let owner = 'guest', L = null, saveT = 0;
const key = () => skey('tat-statement') + '-' + owner;
function load() {
  if (L) return L;
  try { const v = JSON.parse(localStorage.getItem(key()) || '[]'); L = Array.isArray(v) ? v.filter((x) => x && Number.isFinite(x.a) && Number.isFinite(x.t)) : []; } catch { L = []; }
  return L;
}
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(key(), JSON.stringify(L.slice(0, MAX))); } catch { /* full / private mode */ } }, 400); }
// main.js, once the profile is loaded: whose statement this is
export function setOwner(uid) { const o = String(uid || 'guest'); if (o === owner && L) return; owner = o; L = null; load(); }
// k: 'b' bank, 'c' cash
export function record(k, a, w, t = Date.now()) {
  if (!a) return; load();
  L.unshift({ k, a: Math.round(a), w: String(w || '').slice(0, 40), t });
  const cut = Date.now() - KEEP; while (L.length > MAX || (L.length && L[L.length - 1].t < cut)) L.pop();
  save();
}
// logCash merged a piece into its newest line: do the same here
export function bumpCash(a, w, t = Date.now()) {
  load(); const top = L.find((x) => x.k === 'c');
  if (top && top.w === String(w || '').slice(0, 40)) { top.a += Math.round(a); top.t = t; save(); } else record('c', a, w, t);
}
// every line we know of, newest first: this browser's copy plus the save's lists (bank tx, cash log)
export function lines(tx = [], cl = []) {
  load();
  const out = [...L], seen = new Set(L.map((x) => x.k + x.t + x.w));
  const near = (k, x) => out.some((y) => y.k === k && y.w === x.w && Math.abs(y.t - x.t) < 4000 && (y.a === x.a || k === 'c'));
  for (const x of tx) if (!seen.has('b' + x.t + x.w) && !near('b', x)) out.push({ k: 'b', a: x.a, w: x.w || '', t: x.t });
  for (const x of cl) if (!seen.has('c' + x.t + x.w) && !near('c', x)) out.push({ k: 'c', a: x.a, w: x.w || '', t: x.t });
  return out.sort((a, b) => b.t - a.t);
}
// ---------- categories ----------
const CATS = [
  ['transfer', 'Transfers', /^cash (deposit|withdrawal)|^deposit|^withdr|atm/i],
  ['crew', 'Crew', /crew|treasury|hangout|war\b|turf/i],
  ['crime', 'Robberies and heists', /heist|robbed|stolen|hold.?up|bounty|contract/i],
  ['people', 'Payments with players', /cash tapp|paid you|you paid|tip from/i],
  ['gamble', 'Casino and betting', /sportsbook|casino|chip|poker|slot|blackjack|roulette|wheel|jackpot|\bbet\b/i],
  ['invest', 'Investing and interest', /\$[A-Z]{2,5}\b|^Sold \d+ [A-Z]{2,5}$|^Closed [0-9.]+x |bargex|stock|share|bond|dividend|short|leverag|coin|moonbarge|crypto|interest|margin call|liquidat|covered|launch/],
  ['guns', 'Weapons and armour', /gun|ammo|weapon|armou?r|\barms\b|carbine|rifle|pistol|shotgun|smg|finish|suppress|scope|grenade|rpg|minigun/i],
  ['cars', 'Cars', /\bcars?\b|vehicle|repair|\bmods?\b|respray|tyre|tire|plate|insur|mutual|register|tracker|\btow|garage|dealer|craig|motor|bike|deliver/i],
  ['home', 'Property and furniture', /propert|apartment|condo|penthouse|house|home|furnit|smashley|hangar|dynasty|rent/i],
  ['bills', 'Bills, fines and losses', /hospital|bill|fine|bail|bust|lost|died|death|wasted|debt|deductible|overdraft|left during/i],
  ['work', 'Jobs and business', /job|daily|objective|race|streak|co-op|courier|business|biz|safe|supply|sale|sold|sell|hustle|payout|wage|goal|spudify|listen|music|reward|survived/i],
  ['shop', 'Shopping, food and drink', /store|shop|food|drink|bar\b|beer|snack|cloth|thread|mask|hat|vape|counter|taxi|hot dog|pizza|coffee|bought/i],
];
const INV_WORDS = /bargex|stock|share|bond|dividend|short|leverag|coin|moonbarge|crypto|interest|margin call|liquidat|covered|launch/i;
export function category(w) { w = w || ''; for (const [id, name, re] of CATS) if (re.test(w) || (id === 'invest' && INV_WORDS.test(w))) return { id, name }; return { id: 'other', name: 'Other' }; }
export const isTransfer = (x) => category(x.w).id === 'transfer';
// totals over lines: { in, out, byOut: [{ id, name, a, n }], byIn: [...] } (transfers left out)
export function summary(ls) {
  let tin = 0, tout = 0; const mo = new Map(), mi = new Map();
  for (const x of ls) {
    const c = category(x.w); if (c.id === 'transfer') continue;
    const m = x.a < 0 ? mo : mi, e = m.get(c.id) || { id: c.id, name: c.name, a: 0, n: 0 };
    e.a += Math.abs(x.a); e.n++; m.set(c.id, e);
    if (x.a < 0) tout -= x.a; else tin += x.a;
  }
  const by = (m) => [...m.values()].sort((a, b) => b.a - a.a);
  return { in: tin, out: tout, byOut: by(mo), byIn: by(mi) };
}
