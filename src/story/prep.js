// Between Missions 4 and 5: Tim's to-do list (Dain, 2026-12-14: "introduce more mechanics like going to the gun store
// and stocking up, flynn saying he needs to get his car repaired and then going to a mod shop to get his escape fixed and
// a complimentary mod from the dealer, other stuff too"). Freeplay with four errands, each on the map and the GPS:
//  - get the Escape fixed at a mod shop (it still carries Mission 3's PIT); the mechanic throws in limo tint for free
//  - buy a gun at a gun store, and body armor there too
//  - buy a ski mask at a clothes store (for the safehouse)
// Mission 5's text comes once they're all done (or after 20 minutes of freeplay anyway). Saved in prog.prep.
import { keep } from './mode.js';
import * as cut from './cutscene.js';
import * as escape from './escape.js';
import { mission as line } from '../events/kit.js';
import { modsOf, applyMods } from '../carmods.js';

const ERRANDS = [
  { id: 'car', text: 'get the *Escape* fixed at a *mod shop*', where: (c, p) => c.nearestModShop(p.x, p.z), color: '#40c4ff', name: 'Mod shop' },
  { id: 'gun', text: 'buy a *gun* at a *gun store*', where: (c, p) => c.nearestStore('guns', p.x, p.z), color: '#e5484d', name: 'Gun store' },
  { id: 'armor', text: 'buy *body armor* at a *gun store*', where: (c, p) => c.nearestStore('guns', p.x, p.z), color: '#e5484d', name: 'Gun store' },
  { id: 'mask', text: 'buy a *ski mask* at a *clothes store*', where: (c, p) => c.nearestStore('clothes', p.x, p.z), color: '#b388ff', name: 'Clothes store' },
];
export const FALLBACK = 1200; // (seconds of freeplay: Mission 5 comes anyway)
const LINE = {}; // (the HUD line's owner)
let base = null, visited = false, checkT = 0;

export const active = (prog) => prog.done.includes('m4') && !prog.done.includes('m5');
export const done = (prog) => !!prog.prep && ERRANDS.every((e) => prog.prep[e.id]);
const left = (prog) => ERRANDS.filter((e) => !prog.prep?.[e.id]);
function show(prog, secs = 12) {
  const L = left(prog); if (!L.length) return;
  line(LINE, keep(`Before the safehouse: ${L.map((e) => e.text).join(', ')}.`), secs);
}

// every frame between missions (story index.js), while active(prog)
export function update(dt, prog, ctx, save) {
  const me = ctx.me(); if (!me) return;
  if (!prog.prep) { // just out of Mission 4: the Escape is still banged up, and Tim's list
    prog.prep = {}; save();
    escape.hurt(70);
    setTimeout(() => { cut.sub('Flynn', "Escape's still wrecked from that PIT. Get it fixed, get a real gun, get some armor. And something to hide my face.", 6); show(prog, 14); }, 2500);
  }
  if (base === null) base = { guns: ctx.ownedGuns(), armor: ctx.armor(), mask: ctx.mask() };
  if ((checkT -= dt) > 0) return;
  checkT = 0.5;
  const tick = (id, why) => { if (prog.prep[id]) return; prog.prep[id] = 1; save(); ctx.feed?.(keep(`✓ ${why}`)); ctx.sound?.('pass'); setTimeout(() => (done(prog) ? cut.sub('Flynn', 'Okay. Locked and loaded. Now I just wait on Tim.', 4) : show(prog, 8)), 1200); };
  // the gun store: any new gun, any armor bought (the counts only go up when he buys; a reload starts from what he has)
  if (ctx.ownedGuns() > base.guns) tick('gun', 'Bought a gun');
  base.guns = Math.min(base.guns, ctx.ownedGuns());
  if (ctx.armor() > base.armor + 1) tick('armor', 'Bought body armor');
  base.armor = Math.min(base.armor, ctx.armor());
  if (ctx.mask() && !base.mask) tick('mask', 'Bought a ski mask');
  base.mask = base.mask && ctx.mask();
  // the mod shop: driven in, repaired (escape.js clears its hurt), back out of the menu: the mechanic's free tint
  const E = escape.vehicle(), shop = ctx.inModShop();
  if (shop && E && me.veh === E) visited = true;
  if (!prog.prep.car && visited && !shop && E && !escape.isHurt()) {
    const m = modsOf(E); if (!m.tint) { m.tint = 3; applyMods(E); }
    cut.sub('Mechanic', "Tim's kid, right? Limo tint's on the house. Guy in your line of work shouldn't be seen.", 5);
    tick('car', 'Got the Escape fixed');
  }
}
// the map: each errand still to do at its nearest place (the GPS takes the first)
export function blips(prog, ctx) {
  const me = ctx.me(); if (!me) return [];
  const out = [], seen = new Set();
  for (const e of left(prog)) {
    const w = e.where(ctx, me); if (!w) continue;
    const k = `${Math.round(w.x)},${Math.round(w.z)}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ x: w.x, z: w.z, color: e.color, size: 6, label: '', name: e.name });
  }
  return out;
}
export const target = (prog, ctx) => blips(prog, ctx)[0] || null;
