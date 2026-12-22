// Errors in players' games, sent in so an admin can see what's breaking (review QA-IDEA-2; admin console: faults).
// Every uncaught error or rejected promise of our own code (main.js fault() rethrows what a feature tick threw, so those
// arrive here too) goes to the database once per kind per page, at most one every 12 s and 12 a page. What's sent: the
// message, the top of the stack as file:line, the build. Nothing about the player but their uid (the rules check it).
import { net, sendFault } from './net.js';

const MAX = 12, GAP = 12000;
const seen = new Set(), queue = [];
let timer = 0, sent = 0;
const build = () => (document.querySelector('meta[name="tat-build"]')?.content || 'dev').replace(/\W/g, '').slice(0, 14);
const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
// "at tick (https://.../src/npc.js?v=1:12:9)" -> "npc.js:12 tick"; only our own files count
export function frames(stack) {
  const out = [];
  for (const l of String(stack || '').split('\n')) {
    const m = l.match(/([\w$.<>]*)[\s(@]*(?:https?:\/\/[^/\s]+)\/(?:[\w.-]+\/)*?(?:src|vendor)\/([\w./-]+\.js)[^:]*:(\d+)/);
    if (m) out.push(`${m[2]}:${m[3]}${m[1] && m[1] !== 'at' ? ' ' + m[1] : ''}`);
    if (out.length === 3) break;
  }
  return out;
}
// (not bugs: a dropped connection, a browser's own chatter, a file that didn't arrive, an extension's script)
const NOISE = /ResizeObserver|Script error|NetworkError|Failed to fetch|Load failed|dynamically imported|network.?request|permission.?denied|AbortError|play\(\) request|NotAllowedError|pointer lock|quota/i;
export function report(e) {
  try {
    const msg = String(e?.message ?? e ?? '').replace(/https?:\/\/\S+/g, 'URL').replace(/\s+/g, ' ').trim().slice(0, 200), at = frames(e?.stack);
    if (msg.length < 3 || !at.length || NOISE.test(msg) || NOISE.test(String(e?.name || ''))) return false;
    // (numbers in the message vary from one case to the next: the same bug all the same)
    const k = msg.replace(/[-\d.]+/g, '#') + '|' + at[0], id = `${build()}_${hash(k)}`;
    if (seen.has(id) || seen.size >= MAX) return false;
    seen.add(id); queue.push([id, { b: build(), m: msg, s: at.join(' < ').slice(0, 300) }]);
    if (!timer) timer = setInterval(flush, GAP / 4);
    return true;
  } catch { return false; } // (never an error about an error)
}
let last = -GAP;
async function flush() {
  if (!queue.length) { clearInterval(timer); timer = 0; return; }
  if (!net.online || !net.connected || performance.now() - last < GAP) return;
  last = performance.now(); sent++;
  await sendFault(...queue.shift());
}
export function initFaults() {
  if (location.hostname === 'localhost' && !/[?&]faults=1/.test(location.search)) return; // (our own tests)
  addEventListener('error', (ev) => { if (ev.error) report(ev.error); });
  addEventListener('unhandledrejection', (ev) => report(ev.reason));
}
