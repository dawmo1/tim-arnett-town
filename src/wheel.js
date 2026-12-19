// The weapon wheel (hold Tab / Q): a ring of cards round a centre panel, a modern take on GTA V's wheel with
// GTA VI's look (cards on a circle, each slot labelled by its role with its own count, the world blurred and tinted
// behind). The drug stash (drugs.js) is one more card: picking it turns the ring into the stash (one card per drug
// and a Back card), which stays up until you take something, go back, or close it. K opens it straight on the stash.
// The Wardrobe card (Dain, 2026-12-17) works the same way: take your mask, hat or glasses off and put them back on.
// Selecting: move the mouse (pointer locked) or hover (unlocked), scroll / arrow keys step round, click / Enter picks,
// letting go of Tab / Q equips the weapon under the cursor. main.js owns the keys and the slow motion while it's up.
import { ICONS } from './weapon-icons.js';
import * as drugs from './drugs.js';

// 0.9.00: one card per weapon CLASS (GTA V style), clockwise from the top; a class holds every weapon of that kind you own
// and shows the one you last picked from it; scrolling over a card (or [ / ]) switches between them. 'stash' is the stash card.
const GROUPS = [
  ['Sidearm', ['Pistol', 'Heavy Pistol', 'Revolver', 'Taser', 'Raygun']],
  ['SMG', ['SMG', 'Micro SMG']],
  ['Shotgun', ['Shotgun', 'Sawed-Off', 'Auto Shotgun']],
  ['Rifle', ['Rifle', 'Carbine']],
  ['MG', ['LMG', 'Minigun']],
  ['Sniper', ['Sniper', 'Marksman Rifle']],
  ['Heavy', ['RPG', 'Grenade Launcher', 'Flamethrower']],
  ['Thrown', ['Grenade', 'Molotov', 'Sticky Bomb']],
  ['stash'],
  ['wardrobe'],
  ['Unarmed', ['Fists']],
  ['Melee', ['Knife', 'Bat', 'Crowbar', 'Machete', 'Golf Club']],
];
const ROLE = {}; for (const [r, L] of GROUPS) if (L) for (const n of L) ROLE[n] = r;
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
};
const DRUG_C = { weed: '#86cf6e', pills: '#f39ac0', snow: '#e8eef5', ice: '#68c8ff' };
const SVG = (icon) => `<svg viewBox="0 0 48 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;
const label = (n) => ROLE[n] || n; // a card shows its class (GTA VI style)
const R = 40; // card centres: % of the ring's width from its middle

export function createWheel(ctx) { // ctx: { weapons, current(), owned(i), ammo(i), unlimited, equip(i), take(i) -> bool, closed(), sound(k) }
  const root = document.getElementById('wheel');
  root.innerHTML = `<div class="wTabs"><button type="button" data-m="weapons">Weapons</button><button type="button" data-m="stash">Stash <b></b></button><button type="button" data-m="wardrobe">Wardrobe</button></div>
    <div class="wRing"><svg class="wGuide" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="${R * 2}"/><circle r="56.5" class="in"/></svg><div class="wPtr"><i></i></div>
    <div class="wCards"></div><div class="hub"><div class="wRole"></div><div class="wName"></div><div class="wAmmo"></div><div class="wStats"></div><small class="wHint"></small></div></div>`;
  const cardsEl = root.querySelector('.wCards'), hub = root.querySelector('.hub'), ptr = root.querySelector('.wPtr');
  const $h = (c) => hub.querySelector(c);
  const tabs = [...root.querySelectorAll('.wTabs button')];
  let open = false, mode = 'weapons', slots = [], cards = [], sel = 0, mx = 0, my = 0, scrollAcc = 0, ptrDeg = 0, hideT = 0;

  const wIdx = (name) => ctx.weapons.findIndex((w) => w.name === name);
  const last = {}; // class -> the weapon index last picked from it
  function buildSlots() {
    if (mode === 'weapons') return GROUPS.map(([r, L]) => {
      if (r === 'stash') return { k: 'stash' };
      if (r === 'wardrobe') return { k: 'wardrobe' };
      const all = L.map(wIdx).filter((i) => i >= 0), own = all.filter((i) => !ctx.owned || ctx.owned(i));
      const cur = ctx.current(), i = own.includes(cur) ? cur : own.includes(last[r]) ? last[r] : own[0] ?? all[0];
      return { k: 'w', r, i, own, none: !own.length };
    });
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
  function cardHtml(s) {
    if (s.k === 'w' && s.none) return ''; // a class you own nothing in: an empty slot, not a greyed-out gun
    if (s.k === 'w') { const w = ctx.weapons[s.i]; return `<span class="r">${s.r}${s.own.length > 1 ? ` <i>${s.own.indexOf(s.i) + 1}/${s.own.length}</i>` : ''}</span>${SVG(ICONS[w.name] || '')}<span class="n">${s.none ? '' : ammoText(s.i)}</span>`; }
    if (s.k === 'stash') { const n = drugs.held(); return `<span class="r">Stash</span>${SVG(XICONS.stash)}<span class="n">${n ? '×' + n : ''}</span>`; }
    if (s.k === 'wardrobe') return `<span class="r">Wardrobe</span>${SVG(XICONS.wardrobe)}<span class="n"></span>`;
    if (s.k === 'c') return `<span class="r">${s.label}</span>${SVG(XICONS[s.icon] || XICONS.wardrobe)}<span class="n">${s.have ? (s.on ? 'On' : 'Off') : ''}</span>`;
    if (s.k === 'back') return `<span class="r">Back</span>${SVG(XICONS.back)}<span class="n"></span>`;
    const D = drugs.DRUGS[s.i]; return `<span class="r">${D.name}</span>${SVG(XICONS[D.id] || XICONS.stash)}<span class="n">×${drugs.inv[s.i]}</span>`;
  }
  function render(anim) {
    slots = buildSlots();
    const n = slots.length;
    cardsEl.innerHTML = '';
    cards = slots.map((s, k) => {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / n;
      const c = document.createElement('div');
      c.className = 'wCard' + (s.k === 'stash' || s.k === 'wardrobe' || s.k === 'c' ? ' stash' : '') + (s.k === 'c' && !s.have ? ' none' : '') + (s.k === 'd' ? ' drug' : '') + (s.k === 'back' ? ' back' : '')
        + (s.k === 'w' && s.i === ctx.current() ? ' cur' : '') + (s.k === 'd' && !drugs.inv[s.i] ? ' none' : '') + (s.k === 'w' && s.none ? ' empty' : '');
      c.style.left = (50 + Math.cos(a) * R).toFixed(2) + '%'; c.style.top = (50 + Math.sin(a) * R).toFixed(2) + '%';
      if (s.k === 'd') c.style.setProperty('--c', DRUG_C[drugs.DRUGS[s.i].id] || '#fff');
      if (anim) c.style.animationDelay = (k * 14) + 'ms';
      c.innerHTML = cardHtml(s);
      c.addEventListener('pointerenter', () => { if (!document.pointerLockElement) highlight(k); });
      c.addEventListener('click', () => { if (!document.pointerLockElement) pick(k); });
      cardsEl.append(c);
      return c;
    });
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
    cards.forEach((c, j) => c.classList.toggle('sel', j === k));
    // the pointer on the hub's rim turns the short way round to the picked card
    const want = (k * 360) / slots.length;
    ptrDeg += ((((want - ptrDeg) % 360) + 540) % 360) - 180;
    ptr.style.transform = `rotate(${ptrDeg.toFixed(1)}deg)`;
    const s = slots[k];
    let role = '', name = '', ammo = '', stats = '', hint = '';
    if (s.k === 'w' && s.none) { /* empty slot: a blank hub */ }
    else if (s.k === 'w') {
      const w = ctx.weapons[s.i];
      role = s.r; name = w.name;
      if (w.melee) ammo = '<em>Melee</em>';
      else if (w.grenade || w.rocket) ammo = `${ammoText(s.i)}<em>${w.rocket ? 'rockets' : 'carried'}</em>`;
      else ammo = `${ammoText(s.i)}<em>rounds</em>`;
      const dmg = w.grenade || w.rocket || w.launcher ? 100 : w.flame ? 70 : w.taser ? 5 : (w.dmg * (w.pellets || 1)) / 0.9;
      const rows = [['Damage', dmg], ['Fire rate', w.melee ? w.rate * 30 : w.rate * 8], ['Range', w.melee ? w.range * 4 : w.grenade ? 30 : w.range / 2]];
      if (w.spread) rows.push(['Accuracy', 100 - w.spread * 1000]);
      stats = bars(rows); hint = s.own.length > 1 ? 'Scroll to switch · release to equip' : 'Release to equip';
    } else if (s.k === 'stash') {
      role = 'Items'; name = 'Stash';
      const n = drugs.held();
      ammo = n ? `${n}<em>carried</em>` : '<em>Empty</em>';
      stats = drugs.DRUGS.map((D, i) => `<p class="${drugs.inv[i] ? '' : 'none'}"><span>${D.name}</span><span>×${drugs.inv[i]}</span></p>`).join('');
      hint = 'Open';
    } else if (s.k === 'wardrobe') {
      role = 'Quick actions'; name = 'Wardrobe'; ammo = '<em>Mask · hat · glasses</em>'; hint = 'Open';
    } else if (s.k === 'c') {
      role = 'Wardrobe'; name = s.label; ammo = s.have ? `<em>${s.on ? 'Wearing it' : 'Taken off'}</em>` : '<em>None to wear</em>';
      hint = !s.have ? 'Buy one at a clothes store' : s.on ? 'Click to take it off' : 'Click to put it back on';
    } else if (s.k === 'back') {
      role = mode === 'wardrobe' ? 'Wardrobe' : 'Stash'; name = 'Weapons'; ammo = ''; stats = ''; hint = 'Back';
    } else {
      const D = drugs.DRUGS[s.i], have = drugs.inv[s.i];
      role = 'Stash'; name = D.name;
      ammo = `${have}<em>carried</em>`;
      stats = `<p class="desc">${D.sub}</p>` + bars([['Strength', D.dose * 220], ['Overdose', drugs.loadLevel() * 100]]);
      hint = have ? 'Click to take' : 'Dealers sell it';
    }
    $h('.wRole').textContent = role; $h('.wName').textContent = name;
    $h('.wAmmo').innerHTML = ammo; $h('.wStats').innerHTML = stats; $h('.wHint').textContent = hint;
    hub.classList.toggle('drugHub', s.k === 'd' || s.k === 'stash' || s.k === 'wardrobe' || s.k === 'c' || mode !== 'weapons');
  }
  function setMode(m, focus) {
    if (m === mode && cards.length) return;
    mode = m; mx = my = 0;
    render(true);
    let k = 0;
    if (mode === 'weapons') k = focus === 'stash' || focus === 'wardrobe' ? slots.findIndex((s) => s.k === focus) : slots.findIndex((s) => s.k === 'w' && s.i === ctx.current());
    else if (mode === 'wardrobe') k = 0;
    else k = Math.max(0, drugs.inv.findIndex((v) => v > 0));
    sel = -1; highlight(Math.max(0, k), true);
  }
  function pick(k = sel) {
    const s = slots[k]; if (!s) return;
    if (s.k === 'w') { if (s.none) { ctx.sound?.('error'); return; } last[s.r] = s.i; ctx.equip(s.i); close(); return; }
    if (s.k === 'stash') { ctx.sound?.('confirm'); setMode('stash'); return; }
    if (s.k === 'wardrobe') { ctx.sound?.('confirm'); setMode('wardrobe'); return; }
    if (s.k === 'back') { ctx.sound?.('back'); setMode('weapons', mode === 'wardrobe' ? 'wardrobe' : 'stash'); return; }
    if (s.k === 'c') { // take it off / put it back on; the ring stays up
      if (!s.have || !ctx.wear?.(s.id)) { ctx.sound?.('error'); return; }
      ctx.sound?.('confirm'); const k = sel; render(false); sel = -1; highlight(k, true); return;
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

  return {
    get open() { return open; },
    get mode() { return mode; },
    show(stash) { // (re)builds the ring for the current ammo / stash and shows it
      open = true; scrollAcc = 0; cards = []; mode = stash ? 'stash' : 'weapons';
      const m = mode; mode = ''; setMode(m);
      show(true);
    },
    setMode,
    hide() { if (open) { open = false; show(false); } },
    // Tab / Q let go: equip what's under the cursor; on the Stash card (or in the stash) the wheel stays up
    release() { if (mode !== 'weapons') return false; const s = slots[sel]; if (s && (s.k === 'stash' || s.k === 'wardrobe')) { pick(); return false; } if (s && !s.none) { last[s.r] = s.i; ctx.equip(s.i); } return true; },
    // switch between the weapons of the highlighted class (false: it has only one)
    cycle(d) {
      const s = slots[sel]; if (!s || s.k !== 'w' || s.own.length < 2) return false;
      const j = s.own.indexOf(s.i), i = s.own[(((j < 0 ? 0 : j) + d) % s.own.length + s.own.length) % s.own.length];
      last[s.r] = i; s.i = i; cards[sel].innerHTML = cardHtml(s); ctx.sound?.('click');
      const k = sel; sel = -1; highlight(k, true); return true;
    },
    move(dx, dy) {
      mx = Math.max(-120, Math.min(120, mx + dx)); my = Math.max(-120, Math.min(120, my + dy));
      if (Math.hypot(mx, my) < 25) return;
      const n = slots.length, a = Math.atan2(my, mx) + Math.PI / 2;
      highlight(((Math.round(a / ((Math.PI * 2) / n)) % n) + n) % n);
    },
    step(d) { const n = slots.length; mx = my = 0; highlight((((sel + d) % n) + n) % n); },
    scroll(dy) { // a mouse notch is ~100, a trackpad sends lots of small ones
      scrollAcc += dy;
      if (Math.abs(scrollAcc) < 45) return;
      if (!this.cycle(Math.sign(scrollAcc))) this.step(Math.sign(scrollAcc)); scrollAcc = 0;
    },
    pick: () => pick(),
    // keys while it's up; true = used
    key(e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { this.step(-1); return true; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { this.step(1); return true; }
      if (e.key === '[' || e.key === ']') { this.cycle(e.key === ']' ? 1 : -1); return true; }
      if (e.repeat) return false;
      if (e.key === 'Enter' || (e.code === 'Space' && mode !== 'weapons')) { pick(); return true; }
      if (e.key === 'Backspace' && mode !== 'weapons') { setMode('weapons', mode); return true; }
      if (e.key === 'Escape') { close(); return true; }
      return false;
    },
  };
}
