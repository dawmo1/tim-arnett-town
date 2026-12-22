// The gun counter: what gun stores and corner stores sell (gunShopItems), and the workshop that fits parts to your guns, at
// the counter, on the Arnett Arms site and at the bench in your garage (parts and prices: src/gunmods.js). What it needs of
// main.js comes in through initGunshop: constants and functions by name, main.js variables through the ctx's getters.
import { weaponModel } from '../character.js';
import * as interior from '../interiors.js';
import * as anim from '../anim.js';
import * as combat from '../combat.js';
import * as fx from '../fx.js';
import * as ui from '../ui.js';
import { STORY } from '../story/mode.js';
import * as gunmods from '../gunmods.js';
import * as gunbench from '../gunbench.js';
import * as act from '../activities/index.js';
import { scene } from './graphics.js';

let C, UNLIMITED_AMMO, WEAPONS, me, selectWeapon, ammoOf, refreshWeaponHud, markDirty, raycast, openShop;
export function initGunshop(c) {
  C = c;
  ({ UNLIMITED_AMMO, WEAPONS, me, selectWeapon, ammoOf, refreshWeaponHud, markDirty, raycast, openShop } = c);
  gunbench.initGunbench({ scene, weapons: WEAPONS, weaponModel, dress: (m, model, c) => gunmods.dress(m, model, c) });
}

export function counterSale() {
  if (me.veh) return;
  anim.play('give', 0.55).then('take', 0.55);
  const R = interior.room;
  if (R?.clerk) R.clerkAct = { at: performance.now(), seq: [['take', 0.55], ['give', 0.55]] };
}
// corner stores and gas stations sell basic rounds at the counter while you aren't robbing them
const BASIC_AMMO = ['Pistol', 'SMG', 'Shotgun', 'Heavy Pistol', 'Revolver', 'Micro SMG', 'Sawed-Off'];
export function canBuyAtCounter() {
  const R = interior.room;
  return !!R && R.kind === 'rob' && !!R.clerk && !R.clerk.dead && interior.nearCounter(me.x, me.z) && !C.aiming && !(R.store.progress > 0) && !R.store.alarmed;
}
// Everyone owns every weapon, so the shop sells ammo packs and discounted full loadouts (Arnett Arms only, with armor).
export function gunShopItems(basic = false) {
  // 0.9.00: weapons are bought (each comes with a full mag and a box of ammo), then ammo for the ones you own.
  // A corner store sells only the everyday ammo (BASIC_AMMO) for guns you have.
  const items = [], guns = [];
  WEAPONS.forEach((w, i) => {
    const own = me.owned.has(i);
    if (!own) {
      if (basic || !w.price) return;
      guns.push({ pic: w.model, picName: w.name, label: w.name, sub: w.melee ? 'Melee weapon' : `Comes with ${w.grenade ? w.ammoPack + ' ' + w.name.toLowerCase() + 's' : 'a full mag and ' + w.ammoPack + ' ' + (w.flame ? 'fuel' : 'rounds')}`, price: w.price, weapon: true,
        ok: () => !me.owned.has(i), buy: () => { me.owned.add(i); if (!w.melee) { const a = ammoOf(i); a.mag = w.grenade ? 1 : w.mag; a.res += w.grenade ? w.ammoPack - 1 : w.ammoPack; } selectWeapon(i); markDirty(); } });
      return;
    }
    if (w.melee || w.inf || (basic && !BASIC_AMMO.includes(w.name))) return;
    const a = ammoOf(i), unit = w.grenade ? (w.sticky ? 'bombs' : w.name.toLowerCase() + 's') : w.flame ? 'fuel' : w.launcher ? 'grenades' : 'rounds', have = UNLIMITED_AMMO ? 'unlimited' : w.grenade ? a.mag + a.res : a.res;
    items.push({ pic: w.model, picName: w.name, label: w.grenade ? `${w.name}s` : `${w.name} ${w.flame ? 'fuel' : 'ammo'}`, sub: `+${w.ammoPack} ${unit} · you have ${have}`, price: w.ammoPrice, buy: () => { a.res += w.ammoPack; refreshWeaponHud(); markDirty(); } });
    if (basic) return;
    const price = Math.round((w.ammoPrice * 2.5) / 10) * 10;
    items.push({ pic: w.model, picName: w.name, label: `${w.grenade ? w.name : w.name + " " + (w.flame ? "fuel" : "ammo")} crate`, sub: `+${w.ammoPack * 3} ${unit} (save $${(w.ammoPrice * 3 - price).toLocaleString('en-US')})`, price, buy: () => { a.res += w.ammoPack * 3; refreshWeaponHud(); markDirty(); } });
  });
  if (!basic) items.push({ label: 'Body armor', sub: 'Full armor', price: 250, ok: () => me.armor < 100, buy: () => { me.armor = 100; markDirty(); } });
  if (!basic && !STORY) items.push({ label: 'Parachute', sub: me.hasChute ? 'You have one packed' : 'For BASE jumps and bailing out: one jump', price: 500, ok: () => !me.hasChute, buy: () => { me.hasChute = true; act.chuteBought(true); } }); // (kept in this browser until it's pulled: src/activities)
  const ws = !basic && gunStore && gunModGuns().length ? [{ label: 'Customize your guns', sub: 'Suppressors, sights and scopes, grips, mags, lights and lasers, tracers, paint', tag: '›', act: () => workshopMenu(gunStore) }] : []; // (at a gun store's counter; the site has its own workshop)
  return [...ws, ...guns, ...items]; // (the guns first, then ammo for the ones you have)
}
// ---------- gun store mods (src/gunmods.js): the workshop at the counter and on the Arnett Arms site ----------
let gunStore = null; // the gun store whose counter you're at (the workshop row)
export const setGunStore = (name) => { gunStore = name; };
let gmPreview = null; // { i, c }: a part shown on the gun in your hands while its row is picked in the workshop
export const gmCode = (i) => (gmPreview && gmPreview.i === i ? gmPreview.c : gunmods.code(i));
export function setGunMods(a, a2) {
  gunmods.setData(a, WEAPONS.length, a2); gunmods.applyStats(WEAPONS);
  WEAPONS.forEach((w, i) => { const am = me.ammo[i]; if (am && !w.melee && !w.grenade && am.mag > w.mag) { am.res += am.mag - w.mag; am.mag = w.mag; } }); // (a smaller mag fitted: the spare rounds go back in the box)
}
function gunModsChanged(i) { setGunMods(gunmods.data(), gunmods.data2()); gunbench.preview(i, gunmods.code(i)); if (i === me.weapon) { me.reloadT = 0; refreshWeaponHud(); } markDirty(); }
export const laserRay = (o, d) => raycast(o, d, 60).t; // (your laser stops on what it hits)
// once a frame: the scope view (4x / 8x and the built-in scopes) and the red dot / holo crosshair
export function gunView(w, gun) {
  const on = C.aiming && gun && !me.dead && !me.veh && !me.swim;
  gunmods.scopeView(on ? combat.aimBlend() : 0, w.scope ? (w.mod?.zoom >= 8 || (w.base?.scope && w.name === 'Sniper' && !(w.mod?.zoom >= 4)) ? '8' : '4') : '', w.mod?.scopeFx || '');
  gunmods.crosshairKind(on && w.mod?.sight === 1 ? 'dot' : on && w.mod?.sight === 2 ? 'holo' : '');
}
// what the workshop offers on gun i: [{ k, name, opts: [{ j, n, d, price, state: fitted | owned | buy }] }]
function gunModCats(i) {
  const w = WEAPONS[i], f = gunmods.fits(w.model); if (!f) return [];
  return gunmods.SHOP_ORDER.map((k) => gunmods.CAT[k]).filter((C) => f[C.k]).map((C) => ({ k: C.k, name: C.name, opts: [0, ...f[C.k]].map((j) => ({ j, n: C.opts[j].n, d: C.opts[j].d || '', price: gunmods.price(w, C.k, j),
    state: gunmods.part(gunmods.code(i), C.k) === j ? 'fitted' : gunmods.owned(i, C.k, j) ? 'owned' : 'buy' })) }));
}
const gunModGuns = () => WEAPONS.map((w, i) => ({ i, w })).filter(({ i, w }) => me.owned.has(i) && gunmods.fits(w.model)).map(({ i, w }) => ({ i, name: w.name, pic: w.model, code: gunmods.code(i), desc: gunmods.describe(w.model, gunmods.code(i)) }));
// fit a part (buying it first if needed: the price is taken by the caller); returns false if it can't go on
function gunModTake(i, k, j) {
  if (!me.owned.has(i) || !gunmods.canFit(WEAPONS[i].model, k, j)) return false;
  if (gunmods.owned(i, k, j)) gunmods.fit(i, k, j); else gunmods.buy(i, k, j);
  gunModsChanged(i); return true;
}
// E at the gunsmith bench in your garage: the gun mod menu, with the gun turning on the bench in front of the camera
export function useGunbench(s) {
  if (!gunModGuns().length) { ui.flashPrompt('No gun you own takes parts'); return; }
  gunbench.open(s, interior.room.y);
  const i = gunmods.fits(WEAPONS[me.weapon].model) && me.owned.has(me.weapon) ? me.weapon : gunModGuns()[0].i;
  gunbench.preview(i, gunmods.code(i));
  workshopMenu('Gunsmith bench');
}
export const gunModsApi = { guns: gunModGuns, look: (i, k, j) => gunmods.withPart(gunmods.code(i), k, j), cats: gunModCats, take: gunModTake, owned: (i, k, j) => gunmods.owned(i, k, j) };
function workshopMenu(store) {
  const back = { label: 'Back', sub: 'Guns and ammo', tag: '‹', act: () => openShop(store, gunShopItems(), gunShopItems) };
  const rows = gunModGuns().map((g) => ({ ...(gunbench.on() ? {} : { pic: g.pic, picName: g.name }), label: g.name, sub: g.desc, tag: '›', act: () => { selectWeapon(g.i); gunModMenu(store, g.i); }, peek: () => gunbench.preview(g.i, gunmods.code(g.i)) }));
  openShop(store, gunbench.on() ? rows : [...rows, back], null, { sub: 'Customize · pick a gun', close: 'Leave', onClose: () => { gmPreview = null; } });
}
function gunModMenu(store, i) {
  const w = WEAPONS[i];
  const rows = () => [...gunModCats(i).map((c) => ({ ...(gunbench.on() ? {} : { pic: w.model, picName: w.name }), label: c.name, sub: c.opts.find((o) => o.state === 'fitted')?.n || '', tag: '›', act: () => gunModCat(store, i, c.k) })),
    { label: 'Back', sub: 'Your guns', tag: '‹', act: () => workshopMenu(store) }];
  gmPreview = null; gunbench.preview(i, gunmods.code(i));
  openShop(store, rows(), rows, { sub: `Customize · ${w.name}`, close: 'Leave', onClose: () => { gmPreview = null; } });
}
function gunModCat(store, i, k) {
  const w = WEAPONS[i];
  const rows = () => [...(gunModCats(i).find((c) => c.k === k)?.opts || []).map((o) => {
    const peek = () => { gmPreview = { i, c: gunmods.withPart(gunmods.code(i), k, o.j) }; gunbench.preview(i, gmPreview.c); if (me.ch.held && me.weapon === i) gunmods.dress(me.ch.held, me.ch.heldName, gmCode(i)); };
    const pic = gunbench.on() ? {} : { pic: w.model, picName: o.n, picCode: gunmods.withPart(gunmods.code(i), k, o.j) }; // (the gun with it on)
    if (o.state === 'fitted') return { ...pic, label: o.n, sub: o.d, tag: 'Fitted', act: () => {}, peek };
    if (o.state === 'owned') return { ...pic, label: o.n, sub: o.d, tag: 'Owned · fit it', act: () => { gunModTake(i, k, o.j); fx.soundCash(); }, peek };
    return { ...pic, label: o.n, sub: o.d, price: o.price, ok: () => me.owned.has(i), buy: () => gunModTake(i, k, o.j), peek };
  }), { label: 'Back', sub: w.name, tag: '‹', act: () => gunModMenu(store, i) }];
  openShop(store, rows(), rows, { sub: `${w.name} · ${gunmods.CAT[k].name}`, close: 'Leave', onClose: () => { gmPreview = null; } });
}
