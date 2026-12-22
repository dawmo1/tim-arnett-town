// The arcades, mini golf and axe throwing, hooked into the activities hub (index.js) in one place: online only like the
// rest. Each has its own file (arcade.js, minigolf.js, axes.js), loaded when you come within half a mile of it, so none
// of it is downloaded before play; stage.js holds the camera and your pose while you play.
import * as stage from './stage.js';
import { ARCADES, AXE_SHOP, COURSE, HUT, GOLF_NAME } from './funplaces.js';
import { addDoor } from '../city/doors.js';
import { prize, left } from './prize.js';
import { skey } from '../story/mode.js';
import { addSection } from '../imenu.js';

const PARTS = {
  arcade: { at: ARCADES, prize: 'Arcade gift card', load: () => import('./arcade.js') },
  minigolf: { at: [COURSE], prize: 'Mini golf prize', load: () => import('./minigolf.js') },
  axe: { at: [AXE_SHOP], prize: 'Axe throwing prize', load: () => import('./axes.js') },
};
const ON = []; // the loaded ones
let C = null, wait = 0;
const toysKept = () => { try { return /[1-9]/.test(localStorage.getItem(skey('tat-plush')) || ''); } catch { return false; } };
// out(amount): books a gift card or a prize through the daily cap and pays it
const payer = (id, label) => ({ left: () => left(id), out: (n, why = label) => { const p = prize(id, n); if (p > 0) { C.addCash(p, why); C.feed(`${why} (+$${p.toLocaleString('en-US')})`); } return p; } });
function need(id) {
  const p = PARTS[id]; if (p.on) return p.on;
  p.on = p.load().then((m) => { m.init(C, payer(id, p.prize)); ON.push(m); p.m = m; return m; }).catch((e) => { console.warn('fun', id, e); setTimeout(() => { p.on = null; }, 15000); return null; });
  return p.on;
}
export function init(ctx) {
  C = ctx; stage.init(ctx);
  // keep the doors and the course clear of trees, lamps and parked cars (before their streets are built)
  for (const s of ARCADES) addDoor(s.x, s.z, 3.2);
  addDoor(AXE_SHOP.x, AXE_SHOP.z, 2.6);
  for (let x = COURSE.x0 - 1; x <= COURSE.x1 + 2; x += 5) for (let z = COURSE.z0 - 1; z <= COURSE.z1 + 2; z += 5) addDoor(x, z, 4.2);
  const A = () => PARTS.arcade.m;
  addSection({ id: 'toys', label: 'Arcade toys', order: 16, show: () => !!A()?.hasToys(), sub: () => `${A().tickets().toLocaleString('en-US')} tickets`,
    items: () => A().toyList().map((t) => ({ label: `Plush ${t.name.toLowerCase()}`, sub: t.n > 1 ? `You have ${t.n}` : '', right: t.on ? 'Carrying' : 'Carry', act: () => A().carry(t.k) })) });
}
export function tick(dt, me) {
  if (performance.now() > wait) { wait = performance.now() + 1000; if (!PARTS.arcade.on && toysKept()) need('arcade'); for (const id in PARTS) if (!PARTS[id].on && PARTS[id].at.some((s) => Math.hypot(me.x - s.x, me.z - s.z) < 800)) need(id); }
  for (const m of ON) m.tick(dt, me);
}
export function near(me) { for (const m of ON) { const n = m.near(me); if (n) return n; } return null; }
export const busy = () => ON.some((m) => m.busy());
export const blips = () => [...ARCADES.map((s) => ({ x: s.x, z: s.z, type: 'arcade', name: s.n })), { x: HUT.x, z: HUT.z - 2.2, type: 'minigolf', name: GOLF_NAME }, { x: AXE_SHOP.x, z: AXE_SHOP.z, type: 'axe', name: AXE_SHOP.n }];
