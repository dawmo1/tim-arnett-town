// Hot goods from robberies (online only): jewellery (the jewellery store's cases, pawn shop hold-ups), cigarette cartons
// and lottery tickets (gas station and corner store hold-ups, safes). You carry them (no saved field: they live in this
// browser, localStorage `tat-loot`) and sell them to a fence, who pays more than the till would have. Dying drops half of
// what you carry, getting busted all of it.
// Fences are shady people at a few hand-picked back lots (FENCES, checked off roads, buildings and doors), one standing
// there while you're near, like dealers.js's. E by one opens their offer; they won't deal while the police are after you.
// Each fence's prices move a little from day to day (the same for everyone: from the date).
import * as W from './world.js';
import { addScripted, dropScripted, say, walkers } from './npc.js';
import { addSection } from './imenu.js';
import { addDoor } from './city/doors.js';

export const ITEMS = {
  jewels: { name: 'Jewellery', one: 'piece of jewellery', many: 'pieces of jewellery', price: 420, max: 16 },
  cigs: { name: 'Cigarette cartons', one: 'carton of cigarettes', many: 'cartons of cigarettes', price: 85, max: 12 },
  lotto: { name: 'Lottery tickets', one: 'lottery ticket', many: 'lottery tickets', price: 30, max: 30 },
};
// x, z = where the fence stands (a back lot or an alley off a street), h = the way they face
const FENCES = [
  { name: 'Fingers', x: -2773.4, z: 224.1, h: 2.4, at: 'behind the West 3rd Street shops, Davenport' },
  { name: 'Mo Pawnless', x: 0.9, z: 1717.1, h: -2.2, at: 'the back lot off the District, Rock Island' },
  { name: 'The Accountant', x: 5002, z: 2073, h: 3.1, at: 'behind downtown Moline' },
  { name: 'Slim Jim', x: 6763.4, z: -856.9, h: 0.8, at: 'behind the Central Avenue shops, Bettendorf' },
];
for (const f of FENCES) addDoor(f.x, f.z, 1.6); // (keeps street furniture and parked cars off the spot: city/doors.js)

let ctx = null;
export const loot = { jewels: 0, cigs: 0, lotto: 0 };
function load() {
  try { const o = JSON.parse(localStorage.getItem('tat-loot') || '{}'); for (const k in ITEMS) loot[k] = Math.max(0, Math.min(ITEMS[k].max, Math.floor(+o[k] || 0))); } catch { /* private window: starts empty */ }
}
function save() { try { localStorage.setItem('tat-loot', JSON.stringify(loot)); } catch { /* private window */ } }
export const count = () => Object.keys(ITEMS).reduce((a, k) => a + loot[k], 0);
const plural = (k, n) => `${n} ${n === 1 ? ITEMS[k].one : ITEMS[k].many}`;

// add n of item k (capped); returns how many fit. Quiet: the caller writes the feed line.
export function addLoot(k, n) {
  if (!ITEMS[k] || !(n > 0)) return 0;
  const got = Math.min(n, ITEMS[k].max - loot[k]);
  if (got > 0) { loot[k] += got; save(); }
  return got;
}
// a line for the feed: "+3 pieces of jewellery" (or "your bag is full of ...")
export function gained(k, n, got) { return got > 0 ? `+${plural(k, got)}` : `No room for more ${ITEMS[k].many}`; }

const day = () => Math.floor(Date.now() / 86400000);
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const priceAt = (fi, k) => Math.round(ITEMS[k].price * (0.9 + 0.25 * hash(fi * 7 + Object.keys(ITEMS).indexOf(k), day())) / 5) * 5;

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const HELLO = ['What you got for me?', "Let's see it. Quick.", "Nothing that's still warm, right?", 'You bring me something nice?', "I don't ask, you don't tell."];
const NOPE = ["Not with the cops on you. Beat it.", "You're hot, pal. Lose 'em first.", "Get those sirens off you, then we talk."];
const PAID = ['Pleasure.', 'Never saw you.', 'Bring me more.', "Don't spend it all at once."];

export function initLoot(c) {
  ctx = c; load();
  addSection({ id: 'loot', label: 'Hot goods', order: 15, show: () => count() > 0,
    sub: () => Object.keys(ITEMS).filter((k) => loot[k]).map((k) => `${loot[k]} ${ITEMS[k].name.toLowerCase()}`).join(' · '),
    items: () => [...Object.keys(ITEMS).filter((k) => loot[k]).map((k) => ({ label: ITEMS[k].name, right: `${loot[k]} / ${ITEMS[k].max}`, sub: `A fence pays about $${ITEMS[k].price.toLocaleString('en-US')} each` })),
      { label: 'GPS to the nearest fence', act: () => { const f = nearestFence(); if (f) ctx.waypoint(f.x, f.z); } }] });
}
export function nearestFence() {
  const me = ctx.me(), px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  let best = null, bd = Infinity;
  for (const f of FENCES) { const d = Math.hypot(f.x - px, f.z - pz); if (d < bd) { bd = d; best = f; } }
  return best;
}
export const blips = () => (count() > 0 ? FENCES.map((f) => ({ x: f.x, z: f.z, type: 'dealer', tint: '#c9a227', name: `Fence: ${f.name}` })) : []);

// the fence you're standing by (within 2 m of them), or null
function fenceAt(me) {
  if (me.veh || me.dead) return null;
  for (const f of FENCES) if (f.w && !f.w.dead && walkers.includes(f.w) && Math.hypot(f.w.x - me.x, f.w.z - me.z) < 2.2) return f;
  return null;
}
export function hint(me) { return fenceAt(me) ? 'Press <kbd>E</kbd> to talk to the fence' : ''; }
export function use(me) {
  const f = fenceAt(me);
  if (!f) return false;
  const fi = FENCES.indexOf(f);
  f.w.h = Math.atan2(me.x - f.w.x, me.z - f.w.z);
  if (ctx.stars() > 0) { say(f.w, pick(NOPE), 2.6); return true; }
  if (!count()) { say(f.w, "You're wasting my time. Come back with something.", 2.6); return true; }
  say(f.w, pick(HELLO), 2.4);
  const items = () => [
    ...Object.keys(ITEMS).filter((k) => loot[k] > 0).map((k) => {
      const each = priceAt(fi, k), n = loot[k];
      return { label: `Sell ${plural(k, n)}`, sub: `$${each.toLocaleString('en-US')} each`, tag: `$${(each * n).toLocaleString('en-US')}`, act: () => sell(f, k, each) };
    }),
    count() > 1 && { label: 'Sell everything', sub: 'All of it, at these prices', tag: `$${Object.keys(ITEMS).reduce((a, k) => a + loot[k] * priceAt(fi, k), 0).toLocaleString('en-US')}`, act: () => { for (const k of Object.keys(ITEMS)) if (loot[k]) sell(f, k, priceAt(fi, k), true); ctx.closeShop(); } },
  ].filter(Boolean);
  ctx.openShop(`${f.name} (fence)`, items(), items, { sub: 'Hot goods', cash: true, close: 'Walk away' });
  return true;
}
function sell(f, k, each, quiet = false) {
  const n = loot[k];
  if (!n) return;
  loot[k] = 0; save();
  const a = each * n;
  ctx.addCash(a, `Fence: ${ITEMS[k].name.toLowerCase()}`);
  ctx.sound('cash'); ctx.feed(`Sold ${plural(k, n)} to ${f.name} · +$${a.toLocaleString('en-US')}`);
  if (!quiet && f.w) say(f.w, pick(PAID), 2);
  if (!count()) ctx.closeShop();
}
// losing it: dying drops half (rounded down), getting busted all of it
export function lose(frac, why) {
  let lost = 0;
  for (const k in ITEMS) { const n = Math.ceil(loot[k] * frac); loot[k] -= n; lost += n; }
  if (lost) { save(); ctx.feed(`${why}: you lost ${lost} hot item${lost === 1 ? '' : 's'}`); }
}

let wasDead = false, wasBusted = false, scanT = 0;
export function updateLoot(dt) {
  if (!ctx) return;
  const me = ctx.me();
  if (me.dead && !wasDead) lose(0.5, 'Wasted');
  if (me.busted && !wasBusted) lose(1, 'Busted');
  wasDead = !!me.dead; wasBusted = !!me.busted;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  for (const f of FENCES) {
    if (f.w && (!walkers.includes(f.w) || f.w.mode !== 'script')) { if (Math.hypot(f.x - px, f.z - pz) > 160) { if (walkers.includes(f.w)) dropScripted(f.w); f.w = null; } continue; } // (scared off or fighting: gone once you're away)
    if (!f.w) continue;
    const d = Math.hypot(f.w.x - px, f.w.z - pz);
    if (d > 180) { dropScripted(f.w); f.w = null; continue; }
    if (d < 6 && !me.veh) { const a = Math.atan2(px - f.w.x, pz - f.w.z); f.w.h += Math.atan2(Math.sin(a - f.w.h), Math.cos(a - f.w.h)) * Math.min(1, dt * 4); if (!f.hiT || performance.now() - f.hiT > 15000) { f.hiT = performance.now(); say(f.w, count() ? 'Psst. Over here.' : 'Keep moving.', 2); } }
  }
  if ((scanT -= dt) > 0) return;
  scanT = 0.6;
  for (const f of FENCES) {
    if (f.w || Math.hypot(f.x - px, f.z - pz) > 130 || W.noGo?.(f.x, f.z)) continue;
    const w = addScripted('crook', f.x, f.z, f.h, null);
    w.temper = 'brawler'; w.hp = 140; w.fence = f;
    w.script.pose = Math.random() < 0.5 ? { smoke: true } : { lean: true };
    f.w = w;
  }
}
