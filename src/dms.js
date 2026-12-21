// Texts between players (Dain, 2026-12-14: "in online you can message players and send them a personal text like GTA 5").
// dms/{toUid}/{id} = { f: sender's uid, n: sender's name, m: the text, t: server time } (database.rules.json): only the
// person it's for can read their inbox; anyone signed in may drop a text in someone else's (never change one); the
// recipient or the sender may delete it. Our game hands each text to the phone's Messages app and then deletes it, so a
// text sent while someone is offline reaches them the next time they play. Online only (story mode is offline).
import { net, fbDb, stamped } from './net.js';
import { censor } from './chatfilter.js';
import { STORY } from './story/mode.js';
import { has as blocked } from './blocks.js';

export const MAX_LEN = 200;
const GAP = 1500; // ms between two texts from you
let ctx = null, off = null, uidOn = '', lastSend = 0;
export let refused = false; // the rules for dms aren't published yet

// main.js: { got(uid, name, msg) (a text came in), name() (yours) }
export function initDms(c) { ctx = c; if (STORY) return; setInterval(tick, 2000); tick(); }
function tick() {
  const d = fbDb();
  if (!ctx || !d || !net.uid || (off && uidOn === net.uid)) return;
  off?.(); uidOn = net.uid;
  const ref = d.M.ref(d.db, 'dms/' + net.uid), seen = new Set();
  off = d.M.onChildAdded(ref, (s) => {
    const r = s.val(); d.M.remove(s.ref).catch(() => {});
    if (seen.has(s.key) || !r || typeof r.m !== 'string' || typeof r.f !== 'string') return;
    seen.add(s.key);
    if (blocked(r.f)) return; // (someone you blocked: dropped unread, src/blocks.js)
    try { ctx.got(r.f, censor(String(r.n || 'Player').slice(0, 24)), censor(r.m.slice(0, MAX_LEN))); } catch (e) { console.warn('dm', e); }
  }, () => { refused = true; });
}
// send a text: 'ok', 'slow' (too soon after the last one), 'off' (not online) or 'fail' (refused / no connection)
export async function sendDm(to, msg) {
  const d = fbDb(); msg = censor(String(msg).trim()).slice(0, MAX_LEN);
  if (STORY || !d || !net.uid || !to || to === net.uid) return 'off';
  if (!msg) return 'fail';
  const now = performance.now(); if (now - lastSend < GAP) return 'slow'; lastSend = now;
  const name = censor(String(ctx?.name?.() || 'Player')).slice(0, 24) || 'Player';
  const id = d.M.push(d.M.ref(d.db, 'dms/' + to)).key;
  try { await stamped(`dms/${to}/${id}`, { f: net.uid, n: name, m: msg, t: d.M.serverTimestamp() }, 'dm', `${to}/${id}`); return 'ok'; }
  catch (e) { if (/permission/i.test(String(e?.code || e?.message))) refused = true; console.warn('dm send', e); return 'fail'; }
}
