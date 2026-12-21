// Lifetime stats for the menu Profile (Dain, 2026-12-21: "a player profile so they can see their stats and friends in
// the menu"). One small object of counters saved with the profile as `ls` (database.rules.json: a whitelist of keys, each
// a number). Fed by what the game already does: dailies.js mark() (distances, street events, jobs, co-op, races),
// main.js (player kills, deaths, busts, wanted levels lost, play time), heist.js / cheist.js (heists and their cuts),
// races.js (wins and places), luck.js done() (the biggest casino win). Online only: story mode keeps its own save and
// counts nothing here. The older counters (stores robbed, cars jacked, cop cars wrecked) stay in the save's `st`.
import { STORY } from './story/mode.js';

// key -> [label, kind]: 'n' a count, 'm' metres (shown in miles), '$' dollars, 's' seconds, 'max' a best (kept, not added)
export const KEYS = {
  pk: ['Players killed', 'n'], de: ['Deaths', 'n'], dc: ['Deaths to the police', 'n'], nk: ['Townspeople killed', 'n'],
  bu: ['Times busted', 'n'], es: ['Wanted levels lost', 'n'], mx: ['Most stars at once', 'max'],
  hs: ['Heists done', 'n'], ht: ['Heist cuts', '$'], su: ['Heist setups done', 'n'],
  rc: ['Player races finished', 'n'], rw: ['Player races won', 'n'], sr: ['Street races and stunts won', 'n'],
  cj: ['Co-op jobs done', 'n'], ev: ['Street events done', 'n'], cr: ['Street crimes stopped', 'n'], hp: ['People helped', 'n'], bz: ['Business and starter jobs', 'n'],
  dr: ['Miles driven', 'm'], wk: ['Miles on foot', 'm'], eb: ['Miles on e-bikes', 'm'],
  cw: ['Biggest casino win', '$'], cp: ['Casino rounds played', 'n'],
  pt: ['Time played', 's'],
};
const MAXK = new Set(['mx', 'cw']);
const DAILY = { foot: 'wk', drive: 'dr', ebike: 'eb', crime: 'cr', help: 'hp', srace: 'sr', biz: 'bz', setup: 'su', ev: 'ev', coop: 'cj' };
const S = {};
const subs = new Set();
let dirty = false;
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const changed = () => { dirty = true; for (const f of subs) try { f(); } catch { /* a closed panel */ } };

export function add(k, n = 1) {
  if (STORY || !KEYS[k] || !(n > 0) || !Number.isFinite(n)) return;
  if (MAXK.has(k)) { if (n > (S[k] || 0)) { S[k] = n; changed(); } return; }
  S[k] = Math.min(1e12, (S[k] || 0) + n); changed();
}
export const best = add; // (a 'max' key keeps the biggest)
export const get = (k) => S[k] || 0;
// a dailies.js counter (distances in metres)
export function fromDaily(counter, n) { const k = DAILY[counter]; if (k) add(k, n); }

// the save: whole numbers only (distances to the metre, play time to the second)
export function data() {
  const o = {};
  for (const k of Object.keys(KEYS)) if (S[k] > 0) o[k] = Math.min(1e12, Math.floor(S[k]));
  return o;
}
export function setData(d) {
  for (const k of Object.keys(S)) delete S[k];
  if (d && typeof d === 'object') for (const k of Object.keys(KEYS)) { const v = +d[k]; if (Number.isFinite(v) && v > 0) S[k] = v; }
  dirty = false; for (const f of subs) try { f(); } catch { /* */ }
}
export const takeDirty = () => { const d = dirty; dirty = false; return d; };

// shown values
export function fmt(k, v = S[k] || 0) {
  const kind = KEYS[k]?.[1];
  if (kind === 'm') { const mi = v / 1609.344; return mi < 10 ? mi.toFixed(1) : Math.round(mi).toLocaleString('en-US'); }
  if (kind === '$') return '$' + Math.round(v).toLocaleString('en-US');
  if (kind === 's') { const h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60); return h ? `${h.toLocaleString('en-US')} h ${m} min` : `${m} min`; }
  return Math.round(v).toLocaleString('en-US');
}
export function kd() { const k = S.pk || 0, d = S.de || 0; return d ? (k / d).toFixed(2) : k ? k.toFixed(2) : '0.00'; }
