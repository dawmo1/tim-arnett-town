// Your conversations with other players, kept (Phase 9, Dain 2026-12-21: "direct messages and all of that" in the menu
// Profile). The server only holds a text until it's delivered (src/dms.js deletes it once our game has it), so the
// history lives in this browser: localStorage tat-pm-<your uid> = { v: 1, t: { [their uid]: { n, u (unread), m: [[text,
// 1 = you sent it, ms], ...] } } }, 200 lines a thread, 60 threads. The menu's Messages tab draws it, and the phone's
// player threads start from it, so a thread survives a reload and reading it in one place marks it read in the other.
import { net } from './net.js';
import { STORY } from './story/mode.js';

const KEEP = 200, THREADS = 60;
let uid = '', T = {};
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const key = () => 'tat-pm-' + uid;
function load() {
  if (uid === net.uid) return;
  uid = net.uid || ''; T = {};
  if (!uid || uid === 'me') return;
  try { const o = JSON.parse(localStorage.getItem(key()) || 'null'); if (o && o.v === 1 && o.t && typeof o.t === 'object') T = o.t; } catch { /* private mode */ }
  for (const [k, th] of Object.entries(T)) if (!th || !Array.isArray(th.m)) delete T[k];
}
let saveT = 0;
function save() {
  for (const f of subs) try { f(); } catch { /* a closed panel */ }
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const ids = Object.keys(T).sort((a, b) => last(T[b]) - last(T[a]));
    for (const k of ids.slice(THREADS)) delete T[k];
    try { localStorage.setItem(key(), JSON.stringify({ v: 1, t: T })); } catch { /* full */ }
  }, 300);
}
const last = (th) => th?.m?.[th.m.length - 1]?.[2] || 0;
const clean = (n) => String(n || 'Player').replace(/[<>\u0000-\u001f]/g, '').slice(0, 24) || 'Player';

// a text: in (mine false) or out (mine true)
export function add(them, name, msg, mine) {
  if (STORY || !them) return;
  load(); if (!uid) return;
  const th = T[them] || (T[them] = { n: clean(name), u: 0, m: [] });
  if (name) th.n = clean(name);
  th.m.push([String(msg).slice(0, 200), mine ? 1 : 0, Date.now()]);
  while (th.m.length > KEEP) th.m.shift();
  if (!mine) th.u = (th.u || 0) + 1;
  save();
}
export function read(them) { load(); const th = T[them]; if (th && th.u) { th.u = 0; save(); } }
export function remove(them) { load(); if (T[them]) { delete T[them]; save(); } }
export function history(them) { load(); return (T[them]?.m || []).map(([m, me, t]) => ({ m, me: !!me, t })); }
export function nameOf(them) { load(); return T[them]?.n || ''; }
export function unread() { load(); return Object.values(T).reduce((a, th) => a + (th.u || 0), 0); }
// [{ uid, n, last: { m, me, t }, u }] newest first
export function threads() {
  load();
  return Object.entries(T).filter(([, th]) => th.m.length).map(([k, th]) => { const l = th.m[th.m.length - 1]; return { uid: k, n: th.n, u: th.u || 0, last: { m: l[0], me: !!l[1], t: l[2] } }; })
    .sort((a, b) => b.last.t - a.last.t);
}
