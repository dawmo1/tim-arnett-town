// Blocking players (review ACT-07): a player you block is hidden on your screen: their Instasnap posts and comments,
// their texts (dropped unread) and their chat lines. Nothing tells them. Kept in this browser (localStorage tat-blocked,
// uid -> { n: their name, t }) and on your account at blocks/{you}/{them} = { n, t } (database.rules.json, written by
// tools/rules-snap.mjs: only you read or write your own list), so it follows you to another browser once the rules are
// published. Unblock from the same places (a profile in Instasnap, the interaction menu's player list) or the list in
// the interaction menu.
import { net, fbDb } from './net.js';
import { STORY } from './story/mode.js';

const KEY = 'tat-blocked', MAX = 200;
let list = load(), pulled = '', retryAt = 0, listeners = [];
function load() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window */ } }
const changed = () => { for (const f of listeners) try { f(); } catch { /* a listener's own problem */ } };
export const onChange = (f) => { listeners.push(f); };
export const has = (uid) => !!uid && Object.prototype.hasOwnProperty.call(list, uid);
export const all = () => Object.entries(list).map(([uid, b]) => ({ uid, n: String(b?.n || 'Player'), t: +b?.t || 0 })).sort((a, b) => a.n.localeCompare(b.n));
const db = () => (STORY ? null : fbDb());

export function block(uid, name) {
  if (!uid || uid === net.uid || has(uid)) return false;
  if (Object.keys(list).length >= MAX) return false;
  const n = String(name || 'Player').slice(0, 24) || 'Player';
  list[uid] = { n, t: Date.now() }; save(); changed();
  const d = db(); if (d && net.uid) d.M.set(d.M.ref(d.db, `blocks/${net.uid}/${uid}`), { n, t: d.M.serverTimestamp() }).catch(() => {}); // (rules not published: this browser only)
  return true;
}
export function unblock(uid) {
  if (!has(uid)) return false;
  delete list[uid]; save(); changed();
  const d = db(); if (d && net.uid) d.M.remove(d.M.ref(d.db, `blocks/${net.uid}/${uid}`)).catch(() => {});
  return true;
}
// once per account when online: merge the account's list with this browser's (both ways)
export async function sync() {
  const d = db(); if (!d || !net.uid || pulled === net.uid || Date.now() < retryAt) return;
  pulled = net.uid;
  try {
    const o = (await d.M.get(d.M.ref(d.db, `blocks/${net.uid}`))).val() || {};
    let more = false;
    for (const [uid, b] of Object.entries(o)) if (!has(uid) && b && typeof b === 'object') { list[uid] = { n: String(b.n || 'Player').slice(0, 24), t: +b.t || 0 }; more = true; }
    for (const [uid, b] of Object.entries(list)) if (!o[uid] && uid !== net.uid) d.M.set(d.M.ref(d.db, `blocks/${net.uid}/${uid}`), { n: b.n, t: d.M.serverTimestamp() }).catch(() => {});
    if (more) { save(); changed(); }
  } catch { pulled = ''; retryAt = Date.now() + 600000; /* rules not published, or offline: keep this browser's list, ask again in 10 min */ }
}
if (!STORY) setInterval(() => { if (net.online && net.uid) sync(); }, 5000);
