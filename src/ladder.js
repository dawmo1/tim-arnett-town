// The goals ladder (review ECO-08, Dain 2026-12-20): a short list of first steps for a new player, shown in the phone's
// Goals site (src/web/sites/goals.js), each with a small reward. No pop-ups: a finished goal shows the usual GOAL COMPLETE
// banner and a feed line, and its reward goes into your cash. Online only (story mode has its own missions).
// Saved on the profile as gl = { d: [ids done], j: starter jobs finished } (rules: profiles/$uid/gl; net.js drops it
// from a save the rules refuse).
// Goals that read the game's state (a car, a property, a business, $100k, a crew) are checked every 2 s once the
// profile is in; the rest are marked by what does them: a starter job (events/starter.js -> mark('job')), a heist
// cut paid (heist.js / cheist.js -> mark('heist')).
import { STORY } from './story/mode.js';
import { eco, addCash } from './economy.js';
import * as garage from './garage.js';
import * as property from './property.js';
import * as biz from './biz.js';
import * as crews from './crews.js';

// in the order the app lists them (the ladder: each one a step up from the last)
export const GOALS = [
  { id: 'job', text: 'Finish a starter job', how: 'Look for an orange ! with a courier, delivery or tow job and walk up to it', reward: 250 },
  { id: 'car', text: 'Get your first car', how: "Buy one on Tim's Used Cars (Internet), or register one at a mod shop", reward: 500 },
  { id: 'jobs5', text: 'Finish 5 starter jobs', how: 'Courier, delivery and tow jobs pay $400-$900 each', reward: 750, max: 5, get: () => S.j },
  { id: 'prop', text: 'Buy your first property', how: 'A For Sale sign, or Dynasty Ate Real Estate (Internet)', reward: 1000 },
  { id: 'biz', text: 'Start your first business', how: "A food cart or a corner racket from $3,500 (the Business site on your phone's Internet, Hustles)", reward: 1000 },
  { id: 'bizb', text: 'Buy a building business', how: 'Lien Street (Internet), or the Business site, For sale', reward: 2500 },
  { id: 'k100', text: 'Have $100,000 to your name', how: 'Cash and bank together', reward: 2500 },
  { id: 'crew', text: 'Join or found a crew', how: 'The Crew app: found one, or get an invite', reward: 1000 },
  { id: 'heist', text: 'Finish a heist', how: 'With your crew: the Crew app, Heists', reward: 5000 },
];
const byId = new Map(GOALS.map((g) => [g.id, g]));
const S = { d: new Set(), j: 0 };
let ready = () => false, announce = () => {}, sound = () => {}, dirty = false, timer = 0;
export const takeDirty = () => { const d = dirty; dirty = false; return d; };
// main.js: ready() = the profile is in and you're playing online; announce(title, sub, color); sound()
export function initLadder(c) {
  if (STORY) return;
  if (c.ready) ready = c.ready;
  if (c.announce) announce = c.announce;
  if (c.sound) sound = c.sound;
  clearInterval(timer); timer = setInterval(check, 2000);
}
export const data = () => (S.d.size || S.j ? { d: [...S.d].slice(0, 16), j: Math.min(1e6, S.j | 0) } : undefined);
export function setData(gl) {
  S.d = new Set((Array.isArray(gl?.d) ? gl.d : gl?.d && typeof gl.d === 'object' ? Object.values(gl.d) : []).filter((id) => byId.has(id)));
  S.j = Math.max(0, Math.min(1e6, Math.floor(+gl?.j || 0)));
}
export const isDone = (id) => S.d.has(id);
export const doneCount = () => S.d.size;
// the app's rows: { id, text, how, reward, done, prog: [n, max] | null }
export const list = () => GOALS.map((g) => ({ id: g.id, text: g.text, how: g.how, reward: g.reward, done: S.d.has(g.id), prog: g.max && !S.d.has(g.id) ? [Math.min(g.get(), g.max), g.max] : null }));
export const next = () => GOALS.find((g) => !S.d.has(g.id)) || null;

function complete(id) {
  const g = byId.get(id);
  if (!g || S.d.has(id) || STORY || !ready()) return;
  S.d.add(id); dirty = true;
  addCash(g.reward, `Goal: ${g.text}`); // (the feed line)
  announce('GOAL COMPLETE', `${g.text} · +$${g.reward.toLocaleString('en-US')}`, '#7cf29a');
  sound();
}
// something that finishes a goal happened: 'job' (a starter job paid), 'heist' (a heist cut paid)
export function mark(what) {
  if (STORY) return;
  if (what === 'job') { S.j++; dirty = true; complete('job'); if (S.j >= 5) complete('jobs5'); return; }
  complete(what);
}
const safe = (f) => { try { return f(); } catch { return false; } };
function check() {
  if (STORY || !ready()) return;
  if (!S.d.has('car') && safe(() => garage.cars().length > 0)) complete('car');
  if (!S.d.has('prop') && safe(() => property.owned().length > 0)) complete('prop');
  if (!S.d.has('bizb') && safe(() => biz.ownedList().length > 0)) complete('bizb');
  if (!S.d.has('biz') && safe(() => biz.ownedCount() > 0)) complete('biz');
  if (!S.d.has('k100') && eco.cash + Math.max(0, eco.bank) >= 100000) complete('k100');
  if (!S.d.has('crew') && safe(() => !!crews.myId())) complete('crew');
  if (!S.d.has('jobs5') && S.j >= 5) complete('jobs5');
}
