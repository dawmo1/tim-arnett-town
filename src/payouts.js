// Money owed to a player that waits in the database until their game picks it up, so it reaches them even when they're
// offline: rooms/WORLD/payouts/{uid}/{id} = { a: whole dollars, w: what for, n: a name to show, b?: extra, t: when }.
// Anyone signed in may create one for anyone (never change it); only the owner deletes (database.rules.json).
// Our game hands each one to the module that registered its kind (onPayout(w, fn)), once (ids remembered in
// localStorage, in case the delete after it fails), then deletes it. Kinds nobody here handles are left alone.
// Users: bounty.js ('hit': a contract you collected, 'refund': your contract money back).
const KEY = 'tat-payouts-seen';
const handlers = new Map(); // w -> fn(rec, id)
const waiting = new Map(); // id -> rec of a kind with no handler yet
let ctx = null, seen = [], ref = null, offs = [], timer = 0, uidOn = '';
try { seen = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch { seen = []; }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* private mode */ } };
function remember(id) { seen.push(id); if (seen.length > 300) seen.splice(0, seen.length - 300); keep(); }

export const MAX = 10000000; // dollars in one payout

// main.js: { db() -> { M, room } | null (net.js roomDb), uid(), ready() (the profile is loaded: banking now sticks), save() }
export function initPayouts(c) { ctx = c; clearInterval(timer); timer = setInterval(tick, 2000); tick(); }
// fn(rec, id): pay it out (rec.a is a checked whole number)
export function onPayout(w, fn) {
  handlers.set(w, fn);
  for (const [id, r] of [...waiting]) if (r.w === w) { waiting.delete(id); take(id, r); }
}
export const newPayoutId = (tag = 'p') => tag + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// owe uid some money: resolves true once it's stored (they bank it the next time they play), false if refused
export async function writePayout(uid, rec, id = newPayoutId()) {
  const d = ctx?.db?.();
  if (!d || !uid || !(rec.a >= 1)) return false;
  const v = { a: Math.min(MAX, Math.floor(rec.a)), w: String(rec.w).slice(0, 16), n: String(rec.n || '').slice(0, 40), t: Math.round(rec.t || Date.now()) };
  if (rec.b !== undefined) v.b = String(rec.b).slice(0, 40);
  const r = d.M.child(d.room, `payouts/${uid}/${id}`);
  try { await d.M.set(r, v); return true; } catch (e) {
    // (payouts are write-once: a retry of one that did get through is refused. Still there, or already banked by
    // them, which can't be told apart from here: their game remembers the id, so writing it again pays nothing twice)
    try { if ((await d.M.get(r)).exists()) return true; } catch { /* offline */ }
    console.warn('payout write', e); return false;
  }
}

function tick() {
  if (!ctx) return;
  const d = ctx.db?.(), uid = ctx.uid?.();
  if (!d || !uid || !ctx.ready?.()) return;
  if (ref && uidOn === uid) return;
  for (const f of offs) f(); offs = [];
  uidOn = uid; ref = d.M.child(d.room, 'payouts/' + uid);
  offs.push(d.M.onChildAdded(ref, (s) => got(s.key, s.val()), () => { /* the rules aren't published yet: nothing to pick up */ }));
}
function drop(id) { const d = ctx?.db?.(); if (d && ref) d.M.remove(d.M.child(ref, id)).catch(() => {}); }
function got(id, r) {
  if (!r || typeof r !== 'object') return;
  if (seen.includes(id)) { drop(id); return; } // already banked; the delete didn't go through last time
  if (!handlers.has(r.w)) { waiting.set(id, r); return; }
  take(id, r);
}
function take(id, r) {
  const a = Math.floor(+r.a || 0);
  remember(id);
  if (a >= 1 && a <= MAX) {
    try { handlers.get(r.w)({ ...r, a, n: String(r.n || '').slice(0, 40) }, id); } catch (e) { console.warn('payout', e); }
    try { ctx.save?.(); } catch { /* ignore */ }
  }
  drop(id);
}
// tests: feed a record in as if it arrived
export const _got = got;
