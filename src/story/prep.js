// Between Missions 4 and 5: Tim's to-do list (Dain, 2026-12-14: "introduce more mechanics like going to the gun store
// and stocking up, flynn saying he needs to get his car repaired and then going to a mod shop to get his escape fixed and
// a complimentary mod from the dealer, other stuff too"). Freeplay with four errands, each on the map and the GPS:
//  - get the Escape fixed at a mod shop (it still carries Mission 3's PIT); the mechanic throws in limo tint for free
//  - buy a gun at a gun store, and body armor there too
//  - buy a ski mask at a clothes store (for the safehouse)
// Tim texts the list (Dain, 2026-12-15: "a little check list tim sends flynn to check for all the things to do before
// beginning mission 5, then once all completed 15 seconds later it begins"): it's on the phone and on screen (a checklist
// panel under the minimap side, each item ticked as it's done). The last tick: Flynn texts him, Tim answers, and 15 s
// later Mission 5 starts by itself (m5.js `autoGo`). Saved in prog.prep, the done moment in prog.prepDoneAt (prog.free).
import { keep } from './mode.js';
import { textReply, answer } from '../events/kit.js';
import * as cut from './cutscene.js';
import * as escape from './escape.js';
import { mission as line } from '../events/kit.js';
import * as phone from '../phone.js';
import { modsOf, applyMods } from '../carmods.js';

const ERRANDS = [
  { id: 'car', short: 'Fix the Escape at a mod shop', text: 'get the *Escape* fixed at a *mod shop*', where: (c, p) => c.nearestModShop(p.x, p.z), color: '#40c4ff', name: 'Mod shop' },
  { id: 'gun', short: 'Buy a gun at a gun store', text: 'buy a *gun* at a *gun store*', where: (c, p) => c.nearestStore('guns', p.x, p.z), color: '#e5484d', name: 'Gun store' },
  { id: 'armor', short: 'Buy body armor', text: 'buy *body armor* at a *gun store*', where: (c, p) => c.nearestStore('guns', p.x, p.z), color: '#e5484d', name: 'Gun store' },
  { id: 'mask', short: 'Buy a ski mask at a clothes store', text: 'buy a *ski mask* at a *clothes store*', where: (c, p) => c.nearestStore('clothes', p.x, p.z), color: '#b388ff', name: 'Clothes store' },
];
export const GO = 15; // (seconds after the last tick: Mission 5 begins)
const LINE = {}; // (the HUD line's owner)
let base = null, visited = false, checkT = 0, flash = null;

export const active = (prog) => prog.done.includes('m4') && !prog.done.includes('m5');
export const done = (prog) => !!prog.prep && ERRANDS.every((e) => prog.prep[e.id]);
const left = (prog) => ERRANDS.filter((e) => !prog.prep?.[e.id]);
function show(prog, secs = 12) {
  const L = left(prog); if (!L.length) return;
  line(LINE, keep(`Work through *Tim's list* (${L.length} left).`), secs); // (the panel has the items)
}

// every frame between missions (story index.js), while active(prog)
export function update(dt, prog, ctx, save) {
  const me = ctx.me(); if (!me) return;
  if (!prog.prep) { // just out of Mission 4: the Escape is still banged up, and Tim's list
    prog.prep = {}; save();
    escape.hurt(70);
    setTimeout(() => {
      textReply('Tim', 'before tonight. check these off:\n☐ get the escape fixed (mod shop)\n☐ a real gun (gun store)\n☐ body armor\n☐ ski mask (clothes store)\ntext me when its all done',
        [['on it', 'good. dont get pinched doing it'], ['all of that?', 'all of that. its your neck on the line']]);
      setTimeout(() => { cut.sub('Flynn', "Escape's still wrecked from that PIT. Okay. Tim's list.", 4); show(prog, 8); }, 2500);
    }, 2000);
  }
  panel(prog, ctx);
  { const E = escape.vehicle(); if (E) E.repairMul = prog.prep.car ? 0 : 0.5; } // (Tim's list: the Escape's repair is half price until it's fixed; Dain 2026-12-15)
  if (done(prog)) return;
  if (base === null) base = { guns: ctx.ownedGuns(), armor: ctx.armor(), mask: ctx.mask() };
  if ((checkT -= dt) > 0) return;
  checkT = 0.5;
  const tick = (id, why) => {
    if (prog.prep[id]) return;
    prog.prep[id] = 1; flash = id; save(); ctx.feed?.(keep(`✓ ${why}`)); ctx.sound?.('pass');
    if (done(prog)) { // the last one: the countdown to Mission 5 starts now
      prog.prepDoneAt = prog.free || 0; save();
      setTimeout(() => { phone.sent?.(keep('Tim'), keep('done. all of it')); answer('Tim', "good. stay where you are, i'm coming. tonight's the night"); line(LINE, keep('Locked and loaded. *Tim* is on his way.'), 6); }, 1200);
    } else setTimeout(() => show(prog, 8), 1200);
  };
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

// the checklist on screen (top left under the help box): Tim's list, a box per errand, ticked and struck through as it's
// done (the newest tick pops), then "Tim's on his way" with the seconds left. Hidden in cut-scenes and while paused.
let el = null, last = '', seenAt = 0;
function panel(prog, ctx) {
  if (!el) { el = document.createElement('div'); el.id = 'storyList'; el.setAttribute('aria-live', 'polite'); document.body.append(el); }
  const hide = cut.active() || ctx.paused?.() || ctx.room?.()?.hall || !ctx.me() || ctx.me().dead;
  const doneAll = done(prog), secs = doneAll ? Math.max(0, Math.ceil(GO - ((prog.free || 0) - (prog.prepDoneAt ?? prog.free ?? 0)))) : 0;
  const html = '<b>Tim\'s list</b>' + ERRANDS.map((e) => `<i class="${prog.prep[e.id] ? 'ok' : ''}${flash === e.id ? ' pop' : ''}"><span></span>${e.short}</i>`).join('')
    + (doneAll ? `<em>Tim's on his way · ${secs}</em>` : '');
  if (html !== last) { el.innerHTML = keep(html); last = html; }
  el.classList.toggle('on', !hide); seenAt = performance.now();
}
// every frame (story index.js): the panel goes once prep stops drawing it (a cut-scene, Mission 5 under way)
export function idle() { if (el && performance.now() - seenAt > 250) el.classList.remove('on'); }
