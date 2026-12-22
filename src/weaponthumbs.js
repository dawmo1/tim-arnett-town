// The pictures of the guns, everywhere one shows: the weapon wheel, the ammo counter, the kill feed, the gun store's
// counter and Arnett Arms. A factory gun's is a file shot ahead of time from the same model (tools/weapon-pics.cjs ->
// assets/pics/weapons/<model>.webp); one with parts, a finish or a livery on it is shot here (weaponstudio.js), one a
// frame, and kept. Without a renderer or the models the factory picture stands in; without that, the old silhouette.
import { weaponModel, fullGuns, gunFull } from './character.js';
import { dress, fistModel, looks, partsReady } from './gunmods.js';
import { shoot } from './weaponstudio.js';
import { ICONS } from './weapon-icons.js';

let R = null, NAMES = {}, ready = false;
export function initWeaponThumbs(renderer) { R = renderer; partsReady.then(() => { ready = true; }); }
let asked = false; // (the detailed guns are fetched for the first picture that needs them)
export const setWeaponModels = (byName) => { NAMES = { ...byName, Fists: 'fist' }; };
const file = (model) => `assets/pics/weapons/${model}.webp`;
const KEEP = 90, cache = new Map(), waiting = new Map(), queue = [];
let busy = false;

// weaponThumb(model, cb, code): its picture's address now; cb(url) later if a better one is on its way (the fitted gun)
export function weaponThumb(model, cb = null, code = 0) {
  if (!model) return null;
  const c = looks(model, code); if (!c) return file(model);
  const k = model + '|' + c, u = cache.get(k);
  if (u) { cache.delete(k); cache.set(k, u); return u; } // (the latest asked for goes last out)
  if (R && ready) {
    if (!waiting.has(k)) { waiting.set(k, []); queue.push([k, model, c]); }
    if (cb) waiting.get(k).push(cb);
    if (!busy) { busy = true; if (asked) requestAnimationFrame(pump); else fullGuns().then((ok) => { asked = ok; pump(); }); }
  }
  return file(model);
}
function pump() {
  const j = queue.pop(); if (!j) { busy = false; return; } // (the newest first: the row you're on now)
  const [k, model, c] = j; let url = null;
  try { url = take(model, c); } catch (e) { console.warn('weapon picture', e); }
  if (url) { cache.set(k, url); if (cache.size > KEEP) cache.delete(cache.keys().next().value); for (const cb of waiting.get(k) || []) cb(url); for (const i of document.querySelectorAll(`img[data-gun="${k}"]`)) i.src = url; }
  waiting.delete(k);
  requestAnimationFrame(pump);
}
function take(model, c) {
  const m = model === 'fist' ? fistModel()?.clone(true) : weaponModel(model); if (!m) return null;
  gunFull(m); dress(m, model, c);
  return shoot(R, m, model, 480, 240)?.toDataURL('image/webp', 0.9) || null;
}
// the studio's programs, made while the loading screen is up
export function warmWeaponPics() { if (R) try { take('pistol', 0); } catch (e) { console.warn('weapon picture', e); } }

// an <img> of a weapon by its name in the game, for HTML built as text: it swaps itself for the fitted gun when that's ready
export function gunPic(name, code = 0, cls = '') {
  const model = NAMES[name]; if (!model) return ICONS[name] ? svg(name) : '';
  return `<img class="gunPic ${cls}" alt="" draggable="false" data-n="${name}" data-gun="${model}|${looks(model, code)}" src="${weaponThumb(model, null, code)}">`;
}
const svg = (name) => `<svg viewBox="0 0 48 24" fill="currentColor" aria-hidden="true">${ICONS[name] || ''}</svg>`;
// a picture that can't be had (offline, a file gone): the plain silhouette in its place
if (typeof document !== 'undefined') document.addEventListener('error', (e) => { const i = e.target; if (i.tagName === 'IMG' && i.classList.contains('gunPic')) i.outerHTML = svg(i.dataset.n); }, true);
