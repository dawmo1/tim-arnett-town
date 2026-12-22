// The phone's notification centre (review UIX-IDEA-4): everything that announced itself lands in one list with the
// time, so a tow, a payout or a crew message you missed while the feed line faded is still there. Sources:
//   - texts (phone.js text(): the thread they came in)
//   - the big announcements (ui.js announce: CONTRACT ON YOU, WAR WON, CREW MESSAGE, YOUR CAR WAS TOWED, MISSION PASSED...)
//   - feed lines with a dollar amount (payouts, sales, fines), plus a few others worth keeping (towed, crew, contract)
//   - anything else through note(kind, title, sub, data)
// Each entry says where tapping it goes (go: 'thread' + from, a web site id, or 'map'); phone.js draws the list and does
// the jump. Kept in this browser only (localStorage tat-notes, story mode its own copy), the newest 60. Unread = newer
// than when you last opened the list (tat-notes-seen).
import { skey } from './story/mode.js';
import * as ui from './ui.js';

const MAX = 60, KEY = skey('tat-notes'), SEEN = skey('tat-notes-seen');
let list = load(), seenAt = num(SEEN), listeners = [];
function num(k) { try { return +localStorage.getItem(k) || 0; } catch { return 0; } }
function load() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((n) => n && typeof n.title === 'string').slice(0, MAX) : []; } catch { return []; } }
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full / private */ } }, 300); }
const changed = () => { for (const f of listeners) try { f(); } catch { /* the listener's problem */ } };
export const onChange = (f) => { listeners.push(f); };

// where an entry goes when tapped, from what it says (the web site ids are src/web/sites/*.js)
const ROUTES = [
  [/^(race won|race over|daily done|streak bonus|crew goal done|setup complete|co-op job)\b/i, 'jobs'], // (the Jobs site: races.js, dailies.js, jobnet.js)
  [/contract|loose ends|bounty/i, 'looseends'],
  [/\bcrew\b|\bwar\b|alliance|\bturf\b|captur|treasury|surrender/i, 'crews'],
  [/towed|dropped your .* off|marked on your map/i, 'map'],
  [/heist|vault|lucky arnett/i, 'crews'],
  [/instasnap|liked your|commented/i, 'instasnap'],
  [/stock|bargex|dividend|bond|shares/i, 'stocks'],
  [/\$\s?\d|paid|payout|banked|deposit|withdr|fine|bill/i, 'bank'],
];
const routeOf = (s) => (ROUTES.find(([re]) => re.test(s)) || [null, ''])[1];
const KIND_OF = { jobs: 'job', looseends: 'contract', crews: 'crew', map: 'map', instasnap: 'social', stocks: 'money', bank: 'money' };

// add one. kind: 'text' | 'announce' | 'feed' | anything; data: { from } for a text, { go } to say where it goes
export function note(kind, title, sub = '', data = {}) {
  title = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 80); sub = String(sub || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!title) return;
  const now = Date.now(), all = `${title} ${sub}`;
  // the same thing twice in a few seconds (an announcement and its feed line): one entry
  if (list.slice(0, 4).some((n) => now - n.t < 6000 && (n.title === title || `${n.title} ${n.sub}`.includes(title) || all.includes(n.title)))) return;
  const go = kind === 'text' ? 'thread' : data.go ?? routeOf(all);
  const n = { t: now, k: kind === 'text' ? 'text' : KIND_OF[go] || kind, title, sub, go };
  if (data.from) n.from = String(data.from).slice(0, 40);
  if (data.arg) n.arg = String(data.arg).slice(0, 40); // (the page of that site: a stock's ticker)
  list.unshift(n); if (list.length > MAX) list.length = MAX;
  save(); changed();
}
export const all = () => list.slice();
export const unread = () => list.reduce((c, n) => c + (n.t > seenAt ? 1 : 0), 0);
export const seen = () => seenAt;
export function markRead() { if (!list.length || list[0].t <= seenAt) return; seenAt = list[0].t; try { localStorage.setItem(SEEN, String(seenAt)); } catch { /* private */ } changed(); }
export function clear() { list = []; save(); changed(); }
export function ago(t) { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; }

// feed lines worth keeping: money moves and a few kinds of news (not "X joined", kills or prompts)
const KEEP_FEED = /\$\s?\d|towed|contract|\bcrew\b|\bwar\b|alliance|payout|banked/i;
const SKIP_FEED = /joined|left the game|^📻|killed|wasted/i;
// big announcements that aren't news (the death screen, plain mission banners keep their own line: kept, they're short)
const SKIP_ANN = /^(wasted|busted)$/i;
ui.tapFeed?.((t) => { t = String(t || ''); if (KEEP_FEED.test(t) && !SKIP_FEED.test(t)) note('feed', t); });
ui.tapAnnounce?.((text, sub) => { if (!SKIP_ANN.test(String(text).trim())) note('announce', text, sub); });
