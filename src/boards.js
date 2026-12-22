// Public leaderboards (review ACT-IDEA-4, Phase 8), in the phone's Jobs site. No money boards (the rich list stays
// admin-only: baltop). rooms/WORLD/lb/{board}/{key} = { v, n, t (server ms), w? }:
//   heists  (uid)  heists finished (a cut paid)          coop   (uid)  co-op jobs finished with someone else
//   races   (uid)  player races won (2+ racers)           streak (uid)  best daily-objective streak (days)
//   wars    (cid)  crew wars won (w: that war's start, so each war counts once however many members' games try)
//   race_<route> (uid)  best time on a preset route, ms (lower is better)
// Each game writes only its own rows (crews: a member, for its crew); counts only go up by one, at most one write per
// key every 20 s (the row's own t), the streak at most once in 20 h, times only get faster and are 15 s at least.
// Read with one indexed query a board when the app opens it (rules: .indexOn v).
import { net, fbDb } from './net.js';
import * as crews from './crews.js';
import { STORY } from './story/mode.js';
import { onCoopDone } from './jobnet.js';
import { onRaceDone, PRESETS } from './races.js';
import { K } from './events/kit.js';

export const BOARDS = [
  { id: 'heists', name: 'Heists finished', unit: '' },
  { id: 'coop', name: 'Co-op jobs', unit: '' },
  { id: 'races', name: 'Races won', unit: '' },
  { id: 'streak', name: 'Daily streak', unit: ' days' },
  { id: 'wars', name: 'Crew wars won', unit: '', crew: true },
  ...PRESETS.map((p) => ({ id: 'race_' + p.id, name: p.name, time: true })),
];
const W_ = 'rooms/WORLD/lb/';
const online = () => !STORY && net.online && !!fbDb() && !!net.uid;
const nameOf = () => K.ctx?.me?.()?.name || net.players[net.uid]?.n;
const mineCache = {}; // board -> my row as last read / written
async function row(board, key) {
  const d = fbDb(); if (!d) return null;
  if (mineCache[board + '/' + key] !== undefined) return mineCache[board + '/' + key];
  try { const v = (await d.M.get(d.M.ref(d.db, W_ + board + '/' + key))).val(); mineCache[board + '/' + key] = v; return v; } catch (e) { return null; }
}
async function put(board, key, rec) {
  const d = fbDb(); if (!d) return false;
  try { await d.M.set(d.M.ref(d.db, W_ + board + '/' + key), { ...rec, t: d.M.serverTimestamp() }); mineCache[board + '/' + key] = { ...rec, t: net.now() }; return true; }
  catch (e) { delete mineCache[board + '/' + key]; return false; }
}
const name = () => String(nameOf() || 'Player').slice(0, 24);
// +1 on a count board
export async function bump(board) {
  if (!online()) return;
  const r = await row(board, net.uid), v = (+r?.v || 0) + 1;
  if (r && typeof r.t === 'number' && net.now() - r.t < 21000) { setTimeout(() => bump(board), 21000 - (net.now() - r.t)); return; }
  await put(board, net.uid, { v, n: name() });
}
// a best (a time: lower; a streak: higher)
export async function best(board, v, lower) {
  if (!online() || !(v > 0)) return;
  const r = await row(board, net.uid);
  if (r && (lower ? +r.v <= v : +r.v >= v)) return;
  await put(board, net.uid, { v: Math.round(v), n: name() });
}
// the daily streak board: the best streak, one day at a time (the rules take +1 at most once in 20 h)
export async function streak(s) {
  if (!online() || !(s > 0)) return;
  const r = await row('streak', net.uid), cur = +r?.v || 0;
  if (s > cur) await put('streak', net.uid, { v: cur + 1, n: name() });
}
export async function crewWin(cid, warStart, crewName) {
  if (!online() || !cid) return;
  const r = await row('wars', cid);
  if (r && +r.w === +warStart) return;
  await put('wars', cid, { v: (+r?.v || 0) + 1, n: String(crewName || 'Crew').slice(0, 24), w: +warStart });
}
// the top rows of a board: [{ key, n, v, me }]
export async function top(board, n = 15) {
  const d = fbDb(); if (!d) return [];
  const B = BOARDS.find((b) => b.id === board); if (!B) return [];
  const q = d.M.query(d.M.ref(d.db, W_ + board), d.M.orderByChild('v'), B.time ? d.M.limitToFirst(n) : d.M.limitToLast(n));
  try {
    const o = (await d.M.get(q)).val() || {};
    const mine = B.crew ? crews.myId() : net.uid;
    return Object.entries(o).filter(([, r]) => r && Number.isFinite(+r.v)).map(([key, r]) => ({ key, n: String(r.n || 'Player').slice(0, 24), v: +r.v, me: key === mine })).sort((a, b) => (B.time ? a.v - b.v : b.v - a.v));
  } catch (e) { return null; }
}

// what counts (wired once)
if (!STORY) {
  onCoopDone(() => bump('coop'));
  onRaceDone(({ rid, ms, place, racers }) => {
    if (rid && ms > 15000) best('race_' + rid, ms, true);
    if (place === 0 && racers >= 2) bump('races');
  });
  crews.hooks.warWon = crews.hooks.warWon || [];
  crews.hooks.warWon.push((cid, s, n) => crewWin(cid, s, n));
}
