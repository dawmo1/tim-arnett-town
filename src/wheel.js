// The weapon wheel (hold Tab / Q, or LB on a controller), rebuilt GTA V style for Phase 10 (WHL-01..03, 2026-12-21):
//  - eight class slices round a dark hub, each with the picture of the gun you'd get from it (weaponthumbs.js), its
//    number key (1-8), a dot per gun you own in it and a star on your favourite
//  - inside a slice, the mouse wheel or Q / E (whichever didn't open the wheel), [ / ] or the d-pad's left / right step
//    through its guns; the hub shows the name, the rounds, the fitted gun store parts (gunmods.js) and stat bars
//  - F (or the controller's Y) makes the shown gun that slice's favourite: number keys 1-8 pick a slice's favourite
//    without opening the wheel (kept per browser in localStorage tat-wheel-fav; story mode has its own key)
//  - under the ring, extra cards: the drug stash and the wardrobe (both open their own ring of cards, as before), the
//    radio (in a vehicle: next station) and your body armor
// Selecting: move the mouse (pointer locked) or hover (unlocked), the right stick on a controller, arrows step round
// (the extra cards come after the slices), click / Enter picks, letting go of the wheel key equips. main.js owns the
// keys, the quick tap (last weapon) and the slow motion while it's up.
import { gunPic } from './weaponthumbs.js';
import * as drugs from './drugs.js';

// the eight slices, clockwise from the top; the number keys follow this order
export const SLICES = [
  ['Melee', ['Fists', 'Knife', 'Bat', 'Crowbar', 'Machete', 'Golf Club']],
  ['Sidearm', ['Pistol', 'Heavy Pistol', 'Revolver', 'Taser', 'Raygun']],
  ['SMG / MG', ['SMG', 'Micro SMG', 'LMG', 'Minigun']],
  ['Shotgun', ['Shotgun', 'Sawed-Off', 'Auto Shotgun']],
  ['Rifle', ['Rifle', 'Carbine']],
  ['Sniper', ['Sniper', 'Marksman Rifle']],
  ['Heavy', ['RPG', 'Grenade Launcher', 'Flamethrower']],
  ['Thrown', ['Grenade', 'Molotov', 'Sticky Bomb']],
];
const ROLE = {}; for (const [r, L] of SLICES) for (const n of L) ROLE[n] = r;
export const roleOf = (name) => ROLE[name] || '';
// original silhouettes in the same 48 x 24 box as weapon-icons.js
const XICONS = {
  stash: '<path d="M17 3.2h14a1 1 0 0 1 1 1v.8H16v-.8a1 1 0 0 1 1-1z"/><path fill-rule="evenodd" d="M15.4 6.4h17.2c.9 0 1.6.7 1.6 1.6v13.2c0 .9-.7 1.6-1.6 1.6H15.4c-.9 0-1.6-.7-1.6-1.6V8c0-.9.7-1.6 1.6-1.6zm4.2 8.6a2.6 2.6 0 0 0 0 5.2h3.2v-5.2zm4.6 0v5.2h3.2a2.6 2.6 0 0 0 0-5.2zM17 9.4v1.4h14V9.4z"/>',
  weed: '<g transform="translate(0 .5)"><ellipse cx="24" cy="10.6" rx="2.3" ry="8.4"/><ellipse cx="24" cy="12" rx="1.9" ry="7" transform="rotate(-38 24 19)"/><ellipse cx="24" cy="12" rx="1.9" ry="7" transform="rotate(38 24 19)"/><ellipse cx="24" cy="14.2" rx="1.4" ry="4.8" transform="rotate(-76 24 19)"/><ellipse cx="24" cy="14.2" rx="1.4" ry="4.8" transform="rotate(76 24 19)"/><rect x="23.4" y="18.5" width="1.2" height="5" rx=".6"/></g>',
  pills: '<g transform="rotate(-28 20 13)"><path d="M14.6 9h5.6v8h-5.6a4 4 0 0 1 0-8z"/><path d="M21 9.7h5a3.3 3.3 0 0 1 0 6.6h-5z" fill="none" stroke="currentColor" stroke-width="1.4"/></g><path fill-rule="evenodd" d="M34 9.6a5.4 5.4 0 1 1 0 10.8 5.4 5.4 0 0 1 0-10.8zm-.4.4c.6 1.6 1.9 2.5 3.3 2.5s2.7-.9 3.3-2.5l-1.1-.4c-.4 1-1.2 1.6-2.2 1.6s-1.8-.6-2.2-1.6zm1.2-3.2a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zm4.2 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z"/>',
  snow: '<rect x="18.4" y="2.6" width="11.2" height="2.2" rx="1.1"/><path d="M19.4 5.6h9.2l-.6 2.2 4.4 12.6c.4 1.2-.5 2.4-1.7 2.4H17.3c-1.2 0-2.1-1.2-1.7-2.4L20 7.8z" fill-opacity=".38"/><path d="M16.4 21.6c1.2-3.6 4-5.6 7.6-5.6s6.4 2 7.6 5.6z"/>',
  ice: '<path d="M14.6 22.4l3.4-12.6 4.4 6.6-1.8 6z"/><path d="M21.6 22.4l4-18.2 5.4 10.2-3 8z"/><path d="M29.6 22.4l2.8-9 4.8 5.6-1.4 3.4z"/><path d="M12.4 22.4h24.8v1.2H12.4z"/>',
  wardrobe: '<path d="M24 3.4a3 3 0 0 0-3 3h2.2a.8.8 0 1 1 1.3.6L23 8.3v1.5L11.6 17.4c-1.3.9-.7 2.9.9 2.9h23c1.6 0 2.2-2 .9-2.9L25.2 9.8V9l1.2-.9A3 3 0 0 0 24 3.4zM24 11.6l9.6 6.4H14.4z"/>',
  mask: '<path d="M24 2.8c-6 0-9.4 4.6-9.4 10.2 0 5 3.2 8.2 9.4 8.2s9.4-3.2 9.4-8.2c0-5.6-3.4-10.2-9.4-10.2zm-6.2 8h4.6a1.6 1.6 0 0 1 0 3.2h-4.6a1.6 1.6 0 0 1 0-3.2zm7.8 0h4.6a1.6 1.6 0 0 1 0 3.2h-4.6a1.6 1.6 0 0 1 0-3.2zM21 16.6h6a1.4 1.4 0 0 1 0 2.8h-6a1.4 1.4 0 0 1 0-2.8z"/>',
  hat: '<path d="M24 5c-5 0-8.4 3.6-8.6 9.2h17.2C32.4 8.6 29 5 24 5zM13 15.6c-1 0-1.2 1.4-.2 1.8 2.8 1 6.6 1.6 11.2 1.6s8.4-.6 11.2-1.6c1-.4.8-1.8-.2-1.8z"/>',
  glasses: '<path d="M9.6 9.6h11.2l1.4 1.4h3.6l1.4-1.4h11.2v2l-1 .6-1.4 5.6c-.3 1-1.2 1.6-2.2 1.6h-5c-1 0-1.9-.7-2.2-1.7L25.4 13h-2.8l-1.2 4.7c-.3 1-1.2 1.7-2.2 1.7h-5c-1 0-1.9-.6-2.2-1.6l-1.4-5.6-1-.6z"/>',
  back: '<path d="M19.6 5.4L10 13l9.6 7.6v-4.8H37v-5.6H19.6z"/>',
  radio: '<path fill-rule="evenodd" d="M12 8.6h24c1.1 0 2 .9 2 2v9.8c0 1.1-.9 2-2 2H12c-1.1 0-2-.9-2-2v-9.8c0-1.1.9-2 2-2zm6.6 2.8a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zm9.4 1h6.4v1.6H28zm0 3.2h6.4v1.6H28zm0 3.2h4v1.6h-4z"/><path d="M14 7.4L31.6 2l.5 1.4L16.6 8.6z"/>',
  armor: '<path fill-rule="evenodd" d="M18 3.4l-6.6 2.8v6.6c0 4.8 2.8 8.4 12.6 9.8 9.8-1.4 12.6-5 12.6-9.8V6.2L30 3.4c-1.2 2-3.4 3.2-6 3.2s-4.8-1.2-6-3.2zm1.6 7.2h8.8v1.8h-8.8zm0 3.6h8.8V16h-8.8z"/>',
};
const DRUG_C = { weed: '#86cf6e', pills: '#f39ac0', snow: '#e8eef5', ice: '#68c8ff' };
const SVG = (icon) => `<svg viewBox="0 0 48 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;
const R = 40; // stash / wardrobe card centres: % of the ring's width from its middle
const N8 = SLICES.length, R_IN = 40, R_OUT = 96; // the slices' inner / outer radius in the ring's -100..100 box
const FAV_KEY = 'tat-wheel-fav';

// a slice's ring segment (a = its middle, clockwise from the top, in radians), with a small gap either side
function wedge(k) {
  const span = (Math.PI * 2) / N8, a0 = -Math.PI / 2 + (k - 0.5) * span + 0.012, a1 = a0 + span - 0.024;
  const p = (r, a) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  return `M${p(R_IN, a0)}L${p(R_OUT, a0)}A${R_OUT} ${R_OUT} 0 0 1 ${p(R_OUT, a1)}L${p(R_IN, a1)}A${R_IN} ${R_IN} 0 0 0 ${p(R_IN, a0)}Z`;
}

export function createWheel(ctx) { // ctx: { weapons, current(), owned(i), ammo(i), unlimited, equip(i), take(i) -> bool, closed(), sound(k), wardrobe(), wear(id), parts(i), radio(), nextRadio(), armor(), skey(k) }
  const root = document.getElementById('wheel');
  root.innerHTML = `<div class="wTabs"><button type="button" data-m="weapons">Weapons</button><button type="button" data-m="stash">Stash <b></b></button><button type="button" data-m="wardrobe">Wardrobe</button></div>
    <div class="wRing"><svg class="wSlices" viewBox="-100 -100 200 200" aria-hidden="true"></svg><svg class="wGuide" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="${R * 2}"/><circle r="${R_IN - 1.5}" class="in"/></svg><div class="wPtr"><i></i></div>
    <div class="wCards"></div><div class="hub"><div class="wRole"></div><div class="wName"></div><div class="wAmmo"></div><div class="wParts"></div><div class="wStats"></div></div></div><small class="wHint"></small>
    <div class="wExtra"></div>`;
  const cardsEl = root.querySelector('.wCards'), hub = root.querySelector('.hub'), ptr = root.querySelector('.wPtr'), slicesEl = root.querySelector('.wSlices'), extraEl = root.querySelector('.wExtra');
  const $h = (c) => hub.querySelector(c);
  const tabs = [...root.querySelectorAll('.wTabs button')];
  let open = false, mode = 'weapons', slots = [], cards = [], sel = 0, mx = 0, my = 0, scrollAcc = 0, ptrDeg = 0, hideT = 0;

  const wIdx = (name) => ctx.weapons.findIndex((w) => w.name === name);
  const last = {}; // slice -> the weapon index last picked from it
  // favourites per slice (weapon names, so a reorder of WEAPONS can't move them)
  const favKey = () => (ctx.skey ? ctx.skey(FAV_KEY) : FAV_KEY);
  let fav = {};
  try { fav = JSON.parse(localStorage.getItem(favKey()) || '{}') || {}; } catch { fav = {}; }
  const saveFav = () => { try { localStorage.setItem(favKey(), JSON.stringify(fav)); } catch { /* private window */ } };
  function sliceOwn(k) { const all = SLICES[k][1].map(wIdx).filter((i) => i >= 0); return { all, own: all.filter((i) => !ctx.owned || ctx.owned(i)) }; }
  const favOf = (k) => wIdx(fav[SLICES[k][0]] || '');
  // the gun a slice gives: the one in your hands, else the one last picked from it, else its favourite, else the first owned
  function sliceGun(k) {
    const { all, own } = sliceOwn(k), cur = ctx.current(), f = favOf(k);
    return own.includes(cur) ? cur : own.includes(last[k]) ? last[k] : own.includes(f) ? f : own[0] ?? all[0];
  }
  const EXTRA = ['stash', 'wardrobe', 'radio', 'armor'];
  function buildSlots() {
    if (mode === 'weapons') {
      const out = SLICES.map(([r], k) => { const { own } = sliceOwn(k); return { k: 'w', s: k, r, i: sliceGun(k), own, none: !own.length }; });
      for (const x of EXTRA) out.push({ k: x });
      return out;
    }
    if (mode === 'wardrobe') return [...(ctx.wardrobe?.() || []).map((o) => ({ k: 'c', ...o })), { k: 'back' }];
    return [...drugs.DRUGS.map((D, i) => ({ k: 'd', i })), { k: 'back' }];
  }
  const ammoText = (i) => {
    const w = ctx.weapons[i]; if (w.melee) return '';
    if (w.inf) return '∞'; // (the raygun)
    const a = ctx.ammo(i);
    if (w.grenade || w.rocket) return ctx.unlimited ? '∞' : String(a.mag + a.res);
    return `${a.mag}<i>/${ctx.unlimited ? '∞' : a.res}</i>`;
  };
  // ---- the weapons ring: SVG slices with the gun pictures as HTML over them ----
  function sliceHtml(s) {
    const w = ctx.weapons[s.i], dots = s.own.length > 1 ? `<span class="d">${s.own.map((i) => `<i class="${i === s.i ? 'on' : ''}"></i>`).join('')}</span>` : '';
    const star = favOf(s.s) >= 0 && favOf(s.s) === s.i ? '<b class="fav">★</b>' : '';
    return `<span class="num">${s.s + 1}</span>${star}<span class="r">${s.r}</span>${s.none ? '' : gunPic(w.name, ctx.code?.(s.i) || 0)}<span class="n">${s.none ? '' : ammoText(s.i)}</span>${dots}`;
  }
  function extraHtml(s) {
    if (s.k === 'stash') { const n = drugs.held(); return `${SVG(XICONS.stash)}<span class="r">Stash</span><span class="n">${n ? '×' + n : ''}</span>`; }
    if (s.k === 'wardrobe') return `${SVG(XICONS.wardrobe)}<span class="r">Wardrobe</span><span class="n"></span>`;
    if (s.k === 'radio') { const r = ctx.radio?.() || { name: 'Radio' }; return `${SVG(XICONS.radio)}<span class="r">Radio</span><span class="n">${r.can ? r.name : 'In a vehicle'}</span>`; }
    const a = Math.round(ctx.armor?.() || 0); return `${SVG(XICONS.armor)}<span class="r">Armor</span><span class="n">${a}%</span><i class="bar"><b style="width:${a}%"></b></i>`;
  }
  // ---- the stash / wardrobe ring: cards on a circle (as before) ----
  function cardHtml(s) {
    if (s.k === 'c') return `<span class="r">${s.label}</span>${SVG(XICONS[s.icon] || XICONS.wardrobe)}<span class="n">${s.have ? (s.on ? 'On' : 'Off') : ''}</span>`;
    if (s.k === 'back') return `<span class="r">Back</span>${SVG(XICONS.back)}<span class="n"></span>`;
    const D = drugs.DRUGS[s.i]; return `<span class="r">${D.name}</span>${SVG(XICONS[D.id] || XICONS.stash)}<span class="n">×${drugs.inv[s.i]}</span>`;
  }
  function render(anim) {
    slots = buildSlots();
    cardsEl.innerHTML = ''; slicesEl.innerHTML = ''; extraEl.innerHTML = '';
    if (mode === 'weapons') {
      cards = slots.map((s, k) => {
        if (s.k === 'w') {
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', wedge(k)); path.setAttribute('class', 'wSl' + (s.none ? ' empty' : '') + (s.own.includes(ctx.current()) ? ' cur' : ''));
          slicesEl.append(path);
          const a = -Math.PI / 2 + (k * Math.PI * 2) / N8, rr = (R_IN + R_OUT) / 4; // (the picture in the middle of the slice, in % of the ring)
          const c = document.createElement('div');
          c.className = 'wSlice' + (s.none ? ' empty' : '') + (s.own.includes(ctx.current()) ? ' cur' : '');
          c.style.left = (50 + Math.cos(a) * rr).toFixed(2) + '%'; c.style.top = (50 + Math.sin(a) * rr).toFixed(2) + '%';
          if (anim) c.style.animationDelay = (k * 14) + 'ms';
          c.innerHTML = sliceHtml(s);
          for (const el of [c, path]) {
            el.addEventListener('pointerenter', () => { if (!document.pointerLockElement) highlight(k); });
            el.addEventListener('click', () => { if (!document.pointerLockElement) pick(k); });
          }
          cardsEl.append(c); c.path = path;
          return c;
        }
        const c = document.createElement('button'); c.type = 'button';
        c.className = 'wX ' + s.k + (s.k === 'radio' && !ctx.radio?.().can ? ' none' : '');
        c.innerHTML = extraHtml(s);
        c.addEventListener('pointerenter', () => { if (!document.pointerLockElement) highlight(k); });
        c.addEventListener('click', () => { if (!document.pointerLockElement) pick(k); });
        extraEl.append(c);
        return c;
      });
    } else {
      const n = slots.length;
      cards = slots.map((s, k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / n;
        const c = document.createElement('div');
        c.className = 'wCard stash' + (s.k === 'c' && !s.have ? ' none' : '') + (s.k === 'd' ? ' drug' : '') + (s.k === 'back' ? ' back' : '') + (s.k === 'd' && !drugs.inv[s.i] ? ' none' : '');
        c.style.left = (50 + Math.cos(a) * R).toFixed(2) + '%'; c.style.top = (50 + Math.sin(a) * R).toFixed(2) + '%';
        if (s.k === 'd') c.style.setProperty('--c', DRUG_C[drugs.DRUGS[s.i].id] || '#fff');
        if (anim) c.style.animationDelay = (k * 14) + 'ms';
        c.innerHTML = cardHtml(s);
        c.addEventListener('pointerenter', () => { if (!document.pointerLockElement) highlight(k); });
        c.addEventListener('click', () => { if (!document.pointerLockElement) pick(k); });
        cardsEl.append(c);
        return c;
      });
    }
    root.classList.toggle('isStash', mode !== 'weapons');
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    tabs[1].querySelector('b').textContent = drugs.held() || '';
    if (anim) { cardsEl.classList.remove('pop'); void cardsEl.offsetWidth; cardsEl.classList.add('pop'); }
  }
  const bars = (rows) => rows.map(([k, v]) => `<div><span>${k}</span><i><b style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%"></b></i></div>`).join('');
  function highlight(k, quiet) {
    if (k < 0 || k >= slots.length) return;
    if (k !== sel && !quiet) ctx.sound?.('click');
    sel = k;
    cards.forEach((c, j) => { c.classList.toggle('sel', j === k); c.path?.classList.toggle('sel', j === k); });
    const s = slots[k];
    // the pointer on the hub's rim turns the short way round to the picked slice / card (hidden on the extra cards)
    const n = mode === 'weapons' ? N8 : slots.length, onRing = mode !== 'weapons' || s.k === 'w';
    if (onRing) { const want = (k * 360) / n; ptrDeg += ((((want - ptrDeg) % 360) + 540) % 360) - 180; ptr.style.transform = `rotate(${ptrDeg.toFixed(1)}deg)`; }
    ptr.classList.toggle('off', !onRing);
    let role = '', name = '', ammo = '', parts = '', stats = '', hint = '';
    if (s.k === 'w' && s.none) { role = s.r; hint = 'Nothing in this slot'; }
    else if (s.k === 'w') {
      const w = ctx.weapons[s.i];
      role = `${s.s + 1} · ${s.r}`; name = w.name;
      if (w.melee) ammo = '<em>Melee</em>';
      else if (w.grenade || w.rocket) ammo = `${ammoText(s.i)}<em>${w.rocket ? 'rockets' : 'carried'}</em>`;
      else ammo = `${ammoText(s.i)}<em>rounds</em>`;
      const p = ctx.parts?.(s.i); if (p && p !== 'Factory') parts = p.split(' · ').map((x) => `<span>${x}</span>`).join('');
      const dmg = w.grenade || w.rocket || w.launcher ? 100 : w.flame ? 70 : w.taser ? 5 : (w.dmg * (w.pellets || 1)) / 0.9;
      const rows = [['Damage', dmg], ['Fire rate', w.melee ? w.rate * 30 : w.rate * 8], ['Range', w.melee ? w.range * 4 : w.grenade ? 30 : w.range / 2]];
      if (w.spread) rows.push(['Accuracy', 100 - w.spread * 1000]);
      stats = bars(rows);
      const isFav = favOf(s.s) === s.i;
      hint = (s.own.length > 1 ? 'Scroll / Q E: switch · ' : '') + (isFav ? `Favourite: key ${s.s + 1}` : `F: favourite for key ${s.s + 1}`);
    } else if (s.k === 'stash') {
      role = 'Items'; name = 'Stash';
      const n2 = drugs.held();
      ammo = n2 ? `${n2}<em>carried</em>` : '<em>Empty</em>';
      stats = drugs.DRUGS.map((D, i) => `<p class="${drugs.inv[i] ? '' : 'none'}"><span>${D.name}</span><span>×${drugs.inv[i]}</span></p>`).join('');
      hint = 'Open';
    } else if (s.k === 'wardrobe') {
      role = 'Quick actions'; name = 'Wardrobe'; ammo = '<em>Mask · hat · glasses</em>'; hint = 'Open';
    } else if (s.k === 'radio') {
      const r = ctx.radio?.() || {};
      role = 'Radio'; name = r.can ? r.name : 'Radio'; ammo = r.can ? `<em>${r.sub || ''}</em>` : '<em>Get in a vehicle</em>'; hint = r.can ? 'Click: next station' : '';
    } else if (s.k === 'armor') {
      const a = Math.round(ctx.armor?.() || 0);
      role = 'Protection'; name = 'Body armor'; ammo = `${a}<em>%</em>`; stats = bars([['Armor', a]]); hint = a < 100 ? 'Buy armor at a gun store' : 'Fully armored';
    } else if (s.k === 'c') {
      role = 'Wardrobe'; name = s.label; ammo = s.have ? `<em>${s.on ? 'Wearing it' : 'Taken off'}</em>` : '<em>None to wear</em>';
      hint = !s.have ? 'Buy one at a clothes store' : s.on ? 'Click to take it off' : 'Click to put it back on';
    } else if (s.k === 'back') {
      role = mode === 'wardrobe' ? 'Wardrobe' : 'Stash'; name = 'Weapons'; hint = 'Back';
    } else {
      const D = drugs.DRUGS[s.i], have = drugs.inv[s.i];
      role = 'Stash'; name = D.name;
      ammo = `${have}<em>carried</em>`;
      stats = `<p class="desc">${D.sub}</p>` + bars([['Strength', D.dose * 220], ['Overdose', drugs.loadLevel() * 100]]);
      hint = have ? 'Click to take' : 'Dealers sell it';
    }
    $h('.wRole').textContent = role; $h('.wName').textContent = name;
    $h('.wAmmo').innerHTML = ammo; $h('.wParts').innerHTML = parts; $h('.wStats').innerHTML = stats; root.querySelector('.wHint').textContent = hint;
    hub.classList.toggle('drugHub', s.k !== 'w');
  }
  function setMode(m, focus) {
    if (m === mode && cards.length) return;
    mode = m; mx = my = 0;
    render(true);
    let k = 0;
    if (mode === 'weapons') k = focus === 'stash' || focus === 'wardrobe' ? slots.findIndex((s) => s.k === focus) : slots.findIndex((s) => s.k === 'w' && s.own.includes(ctx.current()));
    else if (mode === 'wardrobe') k = 0;
    else k = Math.max(0, drugs.inv.findIndex((v) => v > 0));
    sel = -1; highlight(Math.max(0, k), true);
  }
  function refresh() { const k = sel; render(false); sel = -1; highlight(Math.max(0, k), true); }
  function pick(k = sel) {
    const s = slots[k]; if (!s) return;
    if (s.k === 'w') { if (s.none) { ctx.sound?.('error'); return; } last[s.s] = s.i; ctx.equip(s.i); close(); return; }
    if (s.k === 'stash') { ctx.sound?.('confirm'); setMode('stash'); return; }
    if (s.k === 'wardrobe') { ctx.sound?.('confirm'); setMode('wardrobe'); return; }
    if (s.k === 'radio') { if (!ctx.radio?.().can) { ctx.sound?.('error'); return; } ctx.nextRadio?.(); ctx.sound?.('click'); refresh(); return; }
    if (s.k === 'armor') { ctx.sound?.('error'); return; }
    if (s.k === 'back') { ctx.sound?.('back'); setMode('weapons', mode === 'wardrobe' ? 'wardrobe' : 'stash'); return; }
    if (s.k === 'c') { // take it off / put it back on; the ring stays up
      if (!s.have || !ctx.wear?.(s.id)) { ctx.sound?.('error'); return; }
      ctx.sound?.('confirm'); refresh(); return;
    }
    if (!drugs.inv[s.i]) { ctx.sound?.('error'); return; }
    if (ctx.take(s.i)) close();
  }
  function show(on) {
    clearTimeout(hideT);
    if (on) { root.hidden = false; void root.offsetWidth; root.classList.add('on'); }
    else { root.classList.remove('on'); hideT = setTimeout(() => { root.hidden = true; }, 140); }
  }
  function close() { if (!open) return; open = false; show(false); ctx.closed(); }
  tabs.forEach((b) => b.addEventListener('click', () => { if (open) setMode(b.dataset.m, mode === 'wardrobe' ? 'wardrobe' : 'stash'); }));

  const api = {
    get open() { return open; },
    get mode() { return mode; },
    get moved() { return mx !== 0 || my !== 0; },
    show(stash) { // (re)builds the ring for the current ammo / stash and shows it
      open = true; scrollAcc = 0; cards = []; mode = stash ? 'stash' : 'weapons';
      const m = mode; mode = ''; setMode(m);
      show(true);
    },
    setMode,
    hide() { if (open) { open = false; show(false); } },
    // the wheel key let go: equip what's under the cursor; on the Stash / Wardrobe card the wheel stays up on it
    release() {
      if (mode !== 'weapons') return false;
      const s = slots[sel];
      if (s && (s.k === 'stash' || s.k === 'wardrobe')) { pick(); return false; }
      if (s && s.k === 'w' && !s.none) { last[s.s] = s.i; ctx.equip(s.i); }
      return true;
    },
    // switch between the guns of the highlighted slice (false: it has only one)
    cycle(d) {
      const s = slots[sel]; if (!s || s.k !== 'w' || s.own.length < 2) return false;
      const j = s.own.indexOf(s.i), i = s.own[(((j < 0 ? 0 : j) + d) % s.own.length + s.own.length) % s.own.length];
      last[s.s] = i; s.i = i; cards[sel].innerHTML = sliceHtml(s); ctx.sound?.('click');
      const k = sel; sel = -1; highlight(k, true); return true;
    },
    // F / Y: the shown gun becomes its slice's favourite (pressed again: no favourite)
    toggleFav() {
      const s = slots[sel]; if (!s || s.k !== 'w' || s.none) return false;
      const name = ctx.weapons[s.i].name;
      if (fav[s.r] === name) delete fav[s.r]; else fav[s.r] = name;
      saveFav(); ctx.sound?.('confirm'); cards[sel].innerHTML = sliceHtml(s);
      const k = sel; sel = -1; highlight(k, true); return true;
    },
    // number key n (1-8): the gun that slice gives (its favourite first, then the last picked, then the first owned); -1: none
    slotGun(n) {
      const k = n - 1; if (k < 0 || k >= N8) return -1;
      const { own } = sliceOwn(k), f = favOf(k), cur = ctx.current();
      if (!own.length) return -1;
      if (own.includes(cur) && own.length > 1) return own[(own.indexOf(cur) + 1) % own.length]; // (pressed again in the same slice: the next one)
      return own.includes(f) ? f : own.includes(last[k]) ? last[k] : own[0];
    },
    favourites: () => ({ ...fav }),
    move(dx, dy) {
      mx = Math.max(-120, Math.min(120, mx + dx)); my = Math.max(-120, Math.min(120, my + dy));
      if (Math.hypot(mx, my) < 25) return;
      const n = mode === 'weapons' ? N8 : slots.length, a = Math.atan2(my, mx) + Math.PI / 2;
      highlight(((Math.round(a / ((Math.PI * 2) / n)) % n) + n) % n);
    },
    // a controller's stick: x, y in -1..1 (pushed past 0.5 picks the slice that way)
    aim(x, y) {
      if (Math.hypot(x, y) < 0.5) return;
      mx = x * 100; my = y * 100;
      const n = mode === 'weapons' ? N8 : slots.length, a = Math.atan2(y, x) + Math.PI / 2;
      highlight(((Math.round(a / ((Math.PI * 2) / n)) % n) + n) % n);
    },
    step(d) { const n = slots.length; mx = my = 0; highlight((((sel + d) % n) + n) % n); },
    scroll(dy) { // a mouse notch is ~100, a trackpad sends lots of small ones
      scrollAcc += dy;
      if (Math.abs(scrollAcc) < 45) return;
      const d = Math.sign(scrollAcc); scrollAcc = 0;
      if (this.cycle(d)) return;
      if (mode !== 'weapons') { this.step(d); return; }
      mx = my = 0; highlight((((sel < N8 ? sel + d : 0) % N8) + N8) % N8); // (round the ring only: letting go on the Stash card keeps the wheel up, which read as frozen)
    },
    pick: () => pick(),
    // keys while it's up; opener: the key that opened it (Tab / KeyQ), so the other of Q / E cycles; true = used
    key(e, opener) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { this.step(-1); return true; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { this.step(1); return true; }
      if (e.key === '[' || e.key === ']') { this.cycle(e.key === ']' ? 1 : -1); return true; }
      if (mode === 'weapons' && (e.code === 'KeyE' || (e.code === 'KeyQ' && opener !== 'KeyQ'))) { if (!e.repeat) this.cycle(e.code === 'KeyE' ? 1 : -1); return true; }
      if (e.repeat) return false;
      if (mode === 'weapons' && e.code === 'KeyF') { this.toggleFav(); return true; }
      if (mode === 'weapons' && /^Digit[1-8]$/.test(e.code)) { mx = my = 0; highlight(+e.code.slice(5) - 1); return true; }
      if (e.key === 'Enter' || (e.code === 'Space' && mode !== 'weapons')) { pick(); return true; }
      if (e.key === 'Backspace' && mode !== 'weapons') { setMode('weapons', mode); return true; }
      if (e.key === 'Escape') { close(); return true; }
      return false;
    },
  };
  return api;
}
