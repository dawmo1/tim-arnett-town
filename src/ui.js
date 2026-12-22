import { ICONS } from './weapon-icons.js';
import { gunPic } from './weaponthumbs.js'; // (the pictures of the guns)
import { nitroOf } from './nitro.js';
import * as W from './world.js';
import { FT, fmtSpeed, fmtDist } from './util.js';

const $ = (id) => document.getElementById(id);
export const el = {
  hud: $('hud'), menu: $('menu'), stars: $('stars'), feed: $('feed'), chatLog: $('chatLog'), chatInput: $('chatInput'),
  weapon: $('weapon'), weaponIcon: $('weaponIcon'), weaponBox: $('weaponBox'), hpfill: $('hpfill'), prompt: $('prompt'), dead: $('dead'),
  ammo: $('ammo'), armorfill: $('armorfill'), cash: $('cash'), helpbox: $('helpbox'), area: $('area'), areaName: $('areaName'), streetName: $('streetName'),
  pause: $('pause'), bigmap: $('bigmap'), pauseTabs: $('pauseTabs'), resumeBtn: $('resumeBtn'), deadSub: $('deadSub'), shareHint: $('shareHint'),
  roomInfo: $('roomInfo'), playerList: $('playerList'), help: $('help'), minimap: $('minimap'), hurt: $('hurt'),
  announce: $('announce'), speedo: $('speedo'),
  crosshair: $('crosshair'), clock: $('clock'),
  cashDelta: $('cashDelta'), vehName: $('vehName'), bottomleft: $('bottomleft'), pauseCash: $('pauseCash'), pauseTime: $('pauseTime'), pauseDay: $('pauseDay'), shopCash: $('shopCash'),
  spfill: $('spfill'), mmDist: $('mmDist'),
};
// the pause menu has its own owner now; its cash/time slots may or may not exist
const setText = (node, t) => { if (node) node.textContent = t; };
// restart a one-shot CSS animation; the class drops itself when it ends
function replay(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
for (const n of [el.cashDelta, el.vehName]) n.addEventListener('animationend', () => n.classList.remove('on'));

// Simple weapon silhouettes (viewBox 0 0 48 24).
export { ICONS }; // (src/weapon-icons.js)

export function setHealth(hp, regen = false) {
  el.hpfill.style.width = Math.max(0, hp) + '%';
  el.hpfill.classList.toggle('regen', !!regen); // a slow glow while it fills back up
  el.hpfill.style.background = hp > 50 ? '#5bb85b' : hp > 25 ? '#d9a63a' : '#d23c30';
}
export function flashHurt() { el.hurt.classList.remove('on'); void el.hurt.offsetWidth; el.hurt.classList.add('on'); }
// GTA V style: the weapon's silhouette with the ammo beside it (all you're carrying in white, the clip in grey);
// nothing at all with bare fists. The name shows for a moment when you switch.
let shownWeapon = '';
export function setWeapon(name, ammo = '', code = 0) { // code: the parts and finish on it (gunmods.js)
  el.weaponBox.classList.toggle('none', name === 'Fists');
  const m = /^(\d+) \/ (\d+)$/.exec(ammo); // "clip / reserve"
  if (m) el.ammo.innerHTML = `<b>${(+m[1] + +m[2]).toLocaleString('en-US')}</b><span>${m[1]}</span>`;
  else el.ammo.innerHTML = ammo ? `<b>${ammo.replace(/^× /, '')}</b>` : '';
  el.ammo.classList.toggle('busy', /…$/.test(ammo));
  const k = name + '|' + code; if (k === shownWeapon) return;
  if (!shownWeapon.startsWith(name + '|')) { el.weapon.textContent = name; replay(el.weapon, 'on'); }
  shownWeapon = k;
  el.weaponIcon.innerHTML = name === 'Fists' ? '' : gunPic(name, code);
}
// Hidden until wanted. Cops see you: solid stars, red/blue siren glow (and on the minimap frame).
// Searching: stars blink grey, "waning away" until they are lost. Rebuilt only when the count changes.
let lastStars = 0;
export const starsShown = () => lastStars;
export function setStars(n, searching) {
  if (n !== lastStars) el.stars.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  el.stars.classList.toggle('none', n <= 0);
  el.stars.classList.toggle('flash', n > 0 && !!searching);
  el.stars.classList.toggle('hot', n > 0 && !searching);
  el.bottomleft.classList.toggle('hot', n > 0 && !searching);
  const up = n > lastStars;
  lastStars = n;
  return up;
}
let feedHook = null; export const setFeedHook = (f) => { feedHook = f; }
// more listeners on feed lines and announcements (the phone's notification centre, src/notify.js; others may add theirs)
const feedTaps = [], annTaps = [];
export const tapFeed = (f) => { feedTaps.push(f); };
export const tapAnnounce = (f) => { annTaps.push(f); };
const tap = (list, ...a) => { for (const f of list) try { f(...a); } catch { /* a listener's own problem */ } };
export function addFeed(text) {
  try { feedHook?.(text); } catch { /* the hook is only a note */ }
  tap(feedTaps, text);
  const li = document.createElement('li'); li.textContent = text;
  feedPush(li);
}
// Feed lines come in one at a time (Dain, 2026-12-21: on joining, the texts, payouts and alerts all landed at once):
// a line shows at once if the feed has been quiet, otherwise it waits its turn, FEED_GAP after the one before (shorter
// while a long queue builds up). Each stays 8 s from when it shows. onShow runs as it appears (a card's chime).
const FEED_GAP = 1800, feedQ = [];
let feedNext = 0, feedT = null;
export function feedPush(li, onShow = null) {
  feedQ.push([li, onShow]);
  if (!feedT) feedPump();
}
function feedPump() {
  feedT = null;
  const t = performance.now();
  if (t < feedNext) { feedT = setTimeout(feedPump, feedNext - t); return; }
  const it = feedQ.shift(); if (!it) return;
  const [li, onShow] = it;
  el.feed.prepend(li);
  while (el.feed.children.length > 5) el.feed.lastChild.remove();
  setTimeout(() => li.remove(), 8000);
  try { onShow?.(); } catch { /* the caller's own problem */ }
  feedNext = t + (feedQ.length > 6 ? 700 : feedQ.length > 3 ? 1200 : FEED_GAP);
  if (feedQ.length) feedT = setTimeout(feedPump, feedNext - t);
}
// A kill on the feed (review CMB-16 / CMB-IDEA-5): "Killer [weapon icon] Victim". icon: a WEAPONS name, or 'car',
// 'boom', 'fire'; me: you're one of the two (white names on a red line). The plain text goes to the feed hook.
const KILL_ICONS = {
  car: '<path d="M6 13.4l3.4-5.2c.6-.9 1.6-1.4 2.6-1.4h14c1 0 1.9.4 2.5 1.2l4.2 4.8 7.8 1.4c1.5.3 2.5 1.5 2.5 3v2.2c0 .6-.4 1-1 1h-3.2a4 4 0 0 0-7.8 0H16.2a4 4 0 0 0-7.8 0H5c-.6 0-1-.4-1-1v-3.4c0-1.2.8-2.3 2-2.6zm6.6-4.8l-2.6 4h8.6v-4zm8 0v4h9.6l-3.4-3.6c-.3-.3-.7-.4-1.1-.4zM12.3 22.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2zm22.4 0a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2z"/>',
  boom: '<path d="M24 1.5l2.6 6.6 5.6-4.2-1 7 7-1.4-4.4 5.4 6.4 2.6-6.8 1.8 3.6 6.2-6.6-2.8-.6 7-4-5.8-3.4 6-1-7-6.4 3 3.2-6.2-6.8-1.4 6.2-3-4.8-5.2 7 1.2-1.4-6.8 5.8 4z" fill="#ffb347"/><path d="M24 8.6l1.6 4 3.4-2.4-.6 4.2 4.2-.6-2.6 3.2 3.8 1.6-4 1 2 3.6-3.8-1.6-.4 4.2-2.4-3.4-2 3.6-.6-4.2-3.8 1.8 2-3.8-4-.8 3.6-1.8-2.8-3 4.2.6-.8-4 3.4 2.4z" fill="#fff"/>',
};
export function addKill(killer, icon, victim, me = false, code = 0) {
  const text = killer ? `${killer} killed ${victim}` : `${victim} died`;
  try { feedHook?.(text); } catch { /* the hook is only a note */ }
  const li = document.createElement('li'); li.className = 'kill' + (me ? ' mine' : '');
  const gun = icon === 'fire' ? 'Molotov' : ICONS[icon] ? icon : '', svg = KILL_ICONS[icon];
  const a = document.createElement('b'); a.textContent = killer || '';
  const v = document.createElement('b'); v.textContent = victim;
  const i = document.createElement('i'); i.className = 'kIco';
  if (gun) i.innerHTML = gunPic(gun, code); // (the gun itself, with what's on it)
  else if (svg) i.innerHTML = `<svg viewBox="0 0 48 24" aria-label="${String(icon).replace(/[^\w -]/g, '')}" fill="#fff">${svg}</svg>`; // (our own fixed shapes)
  else i.textContent = ' killed ';
  if (killer) li.append(a, i, v); else li.append(v, document.createTextNode(' died'));
  feedPush(li);
}
export const adminBadge = () => Object.assign(document.createElement('i'), { className: 'admBadge', textContent: 'Admin' });
// The top-right column (cash, combat, contract, heist, war, crew line, weapon) never runs into the bottom-right (area
// label, speedo): when it would, the war / heist / crew boxes go to one line, then the lowest-priority ones are left out
// (crew line, war score, heist box; combat and contract always stay). Checked 3 times a second.
const trEl = $('topright'), brEl = $('bottomright'), CUT = ['crewHud', 'warBox', 'heistBox'].map($);
function fitHud() {
  if (!trEl || !brEl || !trEl.offsetParent) return;
  el.hud.classList.remove('hudTight'); for (const c of CUT) c.classList.remove('hudCut');
  const fits = () => trEl.getBoundingClientRect().bottom <= brEl.getBoundingClientRect().top - 10;
  if (fits()) return;
  el.hud.classList.add('hudTight');
  for (const c of CUT) { if (fits()) return; if (!c.hidden) c.classList.add('hudCut'); }
}
setInterval(fitHud, 330);
export function addChat(name, msg, admin = false, note = false, ttl = 60000, crew = null) {
  const li = document.createElement('li');
  if (crew) { li.className = 'crew'; li.style.setProperty('--crew', crew); } // crew chat: its own colour and a CREW tag
  if (note) { li.className = 'note'; li.textContent = msg; } // (a notice: a supply truck on the move, and so on)
  else {
    const b = document.createElement('b'); b.textContent = name + ': ';
    if (admin) b.prepend(adminBadge());
    if (crew) { const t = document.createElement('i'); t.className = 'crewTag'; t.textContent = 'CREW'; b.prepend(t); }
    li.append(b, document.createTextNode(msg));
  }
  el.chatLog.append(li);
  while (el.chatLog.children.length > 8) el.chatLog.firstChild.remove();
  setTimeout(() => li.classList.add('old'), Math.min(15000, ttl));
  setTimeout(() => li.remove(), ttl); // chat doesn't keep: gone a minute after it was sent
}
let promptHold = 0;
// bar (0..1 or null): a GTA-style progress bar under the text (robbery bag filling)
export function setPrompt(t, bar = null) {
  if (performance.now() < promptHold) return;
  el.prompt.textContent = t || ''; el.prompt.hidden = !t;
  if (t && bar !== null) { const b = document.createElement('i'); b.className = 'pbar'; const f = document.createElement('b'); f.style.width = Math.round(bar * 100) + '%'; b.append(f); el.prompt.append(b); }
}
export function flashPrompt(t) { el.prompt.textContent = t; el.prompt.hidden = false; promptHold = performance.now() + 1500; }
let breathOn = false, armorW = '0%';
export function setArmor(a) { armorW = Math.max(0, Math.min(100, a)) + '%'; if (!breathOn) el.armorfill.style.width = armorW; }
// the breath meter (src/swim.js): while it's draining or refilling it takes over the armor bar, in pale blue, and
// flashes when it's nearly gone; null hands the bar back to the armor
export function setBreath(f) {
  const on = f !== null && f !== undefined;
  if (on !== breathOn) { breathOn = on; el.armorfill.parentElement.classList.toggle('breath', on); if (!on) { el.armorfill.style.width = armorW; el.armorfill.parentElement.classList.remove('low'); } }
  if (on) { el.armorfill.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; el.armorfill.parentElement.classList.toggle('low', f < 0.25); }
}
// yellow bar under the minimap (GTA's special ability slot): nitro in a car, how drunk you are on foot (0..1)
export function setSpecial(f) { el.spfill.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; }
let shownCash = -1, deltaSum = 0, deltaUntil = 0;
// casino chips under the bank line: only while you're in a casino (null hides it)
let shownChips = null;
export function setChips(n) {
  if (n === shownChips) return;
  const e = document.getElementById('chipLine'); if (!e) return;
  if (n === null) { e.hidden = true; shownChips = null; return; }
  if (shownChips !== null) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
  e.hidden = false; e.querySelector('span').textContent = Math.round(n).toLocaleString('en-US'); shownChips = n;
}
// a grey cloud with a slash by the cash while the server isn't taking our saves (no text: the title says why)
let shownNoSave = false;
export function setNoSave(on) {
  if (on === shownNoSave) return; shownNoSave = on;
  const e = document.getElementById('noSave'); if (e) e.hidden = !on;
}
export function setCash(n) {
  if (n === shownCash) return;
  if (shownCash >= 0) {
    replay(el.cash, 'bump');
    // +$ / -$ under the cash; changes close together add up, like GTA
    const now = performance.now(); deltaSum = (now < deltaUntil ? deltaSum : 0) + n - shownCash; deltaUntil = now + 2500;
    el.cashDelta.textContent = (deltaSum >= 0 ? '+$' : '-$') + Math.abs(deltaSum).toLocaleString('en-US');
    el.cashDelta.classList.toggle('down', deltaSum < 0); replay(el.cashDelta, 'on');
  }
  shownCash = n;
  const t = '$' + n.toLocaleString('en-US');
  el.cash.textContent = t; setText(el.pauseCash, t); setText(el.shopCash, t);
}
// the bank balance (GTA Online style): a line under the cash with the bank's icon, shown for a few seconds when it changes
const bankLine = $('bankLine');
if (bankLine) bankLine.addEventListener('animationend', () => bankLine.classList.remove('on'));
let shownBank = null;
export function setBank(n, show = false) {
  if (!bankLine || (n === shownBank && !show)) return;
  const was = shownBank; shownBank = n;
  bankLine.lastChild.textContent = (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US'); // (in the red: an unpaid deductible)
  bankLine.classList.toggle('neg', n < 0);
  if (was !== null || show) replay(bankLine, 'on');
}
// Top-left help box: short tips, one at a time. Text may contain <kbd>X</kbd>.
const helpQ = []; let helpT = 0, helpNow = '', hintNow = '';
const seenHelp = new Set();
// a door's key hint ("Press E to enter", main.js propertyHint): shown while you stand there, over any queued tip
export function doorHint(html) {
  if (html === hintNow) return;
  hintNow = html || ''; showHelpBox();
}
function showHelpBox() {
  const h = hintNow || helpNow;
  if (!h) { el.helpbox.hidden = true; return; }
  if (el.helpbox.innerHTML !== h) el.helpbox.innerHTML = h;
  el.helpbox.hidden = false;
}
export function help(html, secs = 6, once = true) {
  if (once && seenHelp.has(html)) return;
  seenHelp.add(html); helpQ.push({ html, secs });
  if (!helpT) nextHelp();
}
function nextHelp() {
  const h = helpQ.shift();
  if (!h) { helpNow = ''; showHelpBox(); helpT = 0; return; }
  helpNow = h.html; showHelpBox();
  helpT = setTimeout(nextHelp, h.secs * 1000);
}
// Area + street name, shown for a few seconds when it changes.
let areaKey = '', areaT = 0;
export function showArea(name, street) {
  const key = name + '|' + street;
  if (key === areaKey) return;
  areaKey = key; el.areaName.textContent = name; el.streetName.textContent = street;
  el.area.classList.add('on'); clearTimeout(areaT); areaT = setTimeout(() => el.area.classList.remove('on'), 4000);
}
// list: [{ name, me, host, stars, area, playing }] for the pause ONLINE tab and the main menu's Online panel
// extra(p): an optional node for the end of a row (main.js: the Add friend button)
export function renderPlayers(ul, list, extra) {
  if (ul.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON') return; // (not under a click)
  ul.innerHTML = '';
  for (const p of list) {
    const li = document.createElement('li'), b = document.createElement('b'), sp = document.createElement('span');
    li.classList.toggle('me', !!p.me);
    b.textContent = p.name + (p.stars ? ' ' + '★'.repeat(p.stars) : '');
    if (p.crew) b.prepend(Object.assign(document.createElement('i'), { className: 'crewBadge' + (p.crew.rival ? ' rival' : ''), textContent: p.crew.k, style: `--c: ${p.crew.c}` }), ' '); // their crew's tag (src/crews.js)
    if (p.bounty) b.append(' ', Object.assign(document.createElement('i'), { className: 'bountyBadge', textContent: `$${p.bounty.toLocaleString('en-US')} contract` }));
    if (p.admin) b.append(' ', adminBadge());
    if (p.friend) b.append(' ', Object.assign(document.createElement('i'), { className: 'friendBadge', textContent: 'friend' }));
    sp.textContent = p.playing ? [p.area, p.host ? 'runs the police' : ''].filter(Boolean).join(' · ') || 'Playing' : 'In the menu';
    li.append(b, sp); const x = extra?.(p); if (x) sp.append(' ', x); ul.append(li);
  }
}
export function setPlayers(list, online, link = `${location.origin}${location.pathname}`, extra) {
  const n = list.filter((p) => p.playing).length;
  el.roomInfo.textContent = online ? `Online · ${list.length} on, ${n} playing` : 'Solo mode';
  el.shareHint.textContent = online ? `Everyone plays in the same world. Send friends this link and they start next to you: ${link}` : 'Online play turns on once Firebase is set up (see the README).';
  renderPlayers(el.playerList, list, extra);
}

// Big center-screen callouts ("STUNT JUMP", "WANTED") one at a time.
const queue = [];
let showing = false;
// the contract on our own head: amount and how long until surviving it pays us (ms; null = clock not running)
let bountyKey = '';
// the combat log's timer (main.js): hurt by another player, leaving in the next 20 s costs a quarter of your money
let combatKey = '';
export function setCombat(left) {
  const box = $('combatBox'); if (!box) return;
  const k = left > 0 ? String(Math.ceil(left / 1000)) : '';
  if (k === combatKey) return; combatKey = k;
  box.hidden = !k; if (k) box.querySelector('span').textContent = `Leave now and lose 25% · ${k}s`;
}
export function setBounty(amount, left, paused) {
  const box = $('bountyBox'); if (!box) return;
  const key = amount > 0 ? `${amount}|${Math.ceil(left / 1000)}|${paused || ''}` : '';
  if (key === bountyKey) return; bountyKey = key;
  box.hidden = !(amount > 0); if (!(amount > 0)) return;
  const s = Math.ceil(left / 1000);
  box.querySelector('.amt').textContent = '$' + Math.round(amount).toLocaleString('en-US');
  const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  box.querySelector('.left').textContent = s <= 0 ? 'Survived: collecting…' : paused === 'inside' ? `PAUSED ${t}: go outside to keep it` : `Stay alive ${t} to keep it${paused ? ' (paused)' : ''}`;
}
// crews (src/crews.js): the zone you just walked into, a capture's bar, and the war score while your crew is at war.
// h: { line, cap: { name, pct, contested, war } | null, war: { them, color, us, they, left } | null } or null (all hidden)
let crewKey = '';
export function setCrewHud(h) {
  const box = $('crewHud'), wb = $('warBox'); if (!box || !wb) return;
  const key = JSON.stringify(h ? [h.line, h.cap && [h.cap.name, Math.floor(h.cap.pct * 100), h.cap.contested, h.cap.war, h.cap.enemy, h.cap.raid], h.war && [h.war.them, h.war.us, h.war.they, Math.ceil(h.war.left / 60000)]] : null);
  if (key === crewKey) return; crewKey = key;
  const cap = h?.cap, line = h?.line || '';
  box.hidden = !(cap || line);
  if (!box.hidden) {
    box.querySelector('.ln').textContent = !cap ? line
      : cap.raid ? (cap.contested ? `GUARDED: ${cap.name.replace(/^RAIDING /, '')}` : cap.name) // a crew business raid (crewbiz.js)
      : cap.enemy ? `${cap.contested ? 'CONTESTED' : cap.mine ? 'YOUR TURF UNDER ATTACK' : 'BEING TAKEN'}: ${cap.name}` // another crew's capture
      : cap.contested ? `CONTESTED: ${cap.name}` : `${cap.war ? 'TAKING RIVAL TURF' : 'TAKING TURF'}: ${cap.name}`;
    let who = box.querySelector('.who'); if (!who) { who = document.createElement('span'); who.className = 'who'; box.querySelector('.ln').after(who); }
    who.hidden = !cap?.enemy; who.textContent = cap?.enemy ? `by ${cap.enemy}` : '';
    box.classList.toggle('enemy', !!cap?.enemy); box.style.setProperty('--ec', cap?.color || '#e53935');
    const bar = box.querySelector('.bar'); bar.hidden = !cap;
    if (cap) { bar.firstElementChild.style.width = `${Math.round(cap.pct * 100)}%`; bar.classList.toggle('stall', !!cap.contested); }
  }
  const w = h?.war; wb.hidden = !w;
  if (w) {
    wb.querySelector('.vs').textContent = `WAR vs ${w.them}`; wb.style.setProperty('--c', w.color);
    wb.querySelector('.sc').textContent = `${w.us} - ${w.they}`;
    const m = Math.ceil(w.left / 60000); wb.querySelector('.left').textContent = `${Math.floor(m / 60)} h ${m % 60} min left`;
  }
}
export function announce(text, sub = '', color = '#ffd23f') {
  if (queue.some((q) => q.text === text)) return;
  tap(annTaps, text, sub, color);
  queue.push({ text, sub, color });
  if (!showing) nextAnnounce();
}
// "MISSION PASSED"-style: big coloured title, then a dark band with a strip in the same colour.
function nextAnnounce() {
  const a = queue.shift();
  if (!a) { showing = false; return; }
  showing = true;
  el.announce.innerHTML = '';
  const t = document.createElement('div'); t.className = 'big'; t.textContent = a.text; t.style.color = a.color;
  el.announce.append(t);
  const band = document.createElement('div'); band.className = 'band';
  if (a.sub) { const s = document.createElement('div'); s.className = 'sub'; s.textContent = a.sub; band.append(s); }
  el.announce.append(band); el.announce.style.setProperty('--c', a.color);
  el.announce.classList.remove('on'); void el.announce.offsetWidth; el.announce.classList.add('on');
  setTimeout(nextAnnounce, 2600);
}

// "Friday 9:41 PM" above the minimap
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
let dayIdx = new Date().getDay(), lastHour = -1; // shortcut: weekday counts locally from today's, so players may disagree on the day; upgrade if daynight.js ever exports a day number
export function setClock(time) { // (main.js also passes weather and night; the HUD no longer shows them)
  const [h, m] = time.split(':').map(Number);
  if (h < lastHour - 12) dayIdx = (dayIdx + 1) % 7; // (past midnight; a clock wound back an hour, as Mission 5's night is, isn't a new day)
  lastHour = h;
  const hm = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`, t = `${DAYS[dayIdx]} ${hm}`;
  if (el.clock.textContent !== t) el.clock.textContent = t;
  setText(el.pauseDay, DAYS[dayIdx]); setText(el.pauseTime, hm);
}
let lastVeh = null;
// The driving cluster (bottom-right; Dain 2026-12-15: "make the Car UI smoother and 100000x cooler"). Called every frame
// (main.js updateHud): the shown speed, rpm and needle chase the real ones with a little spring (a needle with weight,
// a touch of overshoot), so nothing steps. The dial: an LED rpm ring of 40 segments that go amber then red at the top,
// a glowing speed sweep with a comet head, the needle, a digital readout with ghost digits, the gear (pops on a shift),
// a shift light strip over the dial that flashes at the redline, a g-ball for the corners, and segmented nitro / body
// bars. Built once; each frame only moves numbers, a few attributes and class flips when a count changes.
const SVGNS = 'http://www.w3.org/2000/svg';
const A0 = Math.PI * 0.75, SWEEP = Math.PI * 1.5; // 270 degrees from bottom-left round to bottom-right
const ARC = (r, f0 = 0, f1 = 1) => { // pathLength 100 so a dash length is a percentage
  const p = (a) => `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`, a0 = A0 + SWEEP * f0, a1 = A0 + SWEEP * f1;
  return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
};
const SEGS = 40, RED = 0.86, AMBER = 0.72;
let sp = null;
function buildSpeedo() {
  let segs = '';
  for (let i = 0; i < SEGS; i++) { const f0 = i / SEGS + 0.004, f1 = (i + 1) / SEGS - 0.004, k = (i + 0.5) / SEGS; segs += `<path d="${ARC(90, f0, f1)}" class="sg${k >= RED ? ' r' : k >= AMBER ? ' a' : ''}"/>`; }
  el.speedo.innerHTML = `<div class="shift"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="dial"><svg viewBox="0 0 200 200" aria-hidden="true">
    <defs><linearGradient id="spGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3ff0ff"/><stop offset=".55" stop-color="#ffffff"/><stop offset=".8" stop-color="#ffd84a"/><stop offset="1" stop-color="#ff5a2f"/></linearGradient>
    <radialGradient id="spFace" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#1d232c"/><stop offset=".7" stop-color="#0b0e13"/><stop offset="1" stop-color="#05070a"/></radialGradient>
    <filter id="spGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <circle cx="100" cy="100" r="99" class="rim"/><circle cx="100" cy="100" r="96" class="face"/>
    <circle cx="100" cy="100" r="82" class="inner"/>
    <g class="segs">${segs}</g>
    <path d="${ARC(76)}" pathLength="100" class="trk"/><path d="${ARC(76)}" pathLength="100" class="fill" stroke-dasharray="0 100"/>
    <circle r="5.5" class="comet" cx="0" cy="0"/>
    <g class="ticks"></g>
    <g class="ndl"><path d="M100 104 L100 30" class="nb"/><path d="M100 60 L100 30" class="nt"/><circle cx="100" cy="100" r="7"/></g></svg>
    <div class="mid"><div class="num"><s>888</s><b>0</b></div><small>MPH</small><i class="gear">N</i></div>
</div>
    <div class="bars"><div class="nos" title="Nitro"><em>N₂O</em><u></u></div><div class="body ok" title="Damage"><em>BODY</em><u class="hpbar"><b class="lag"></b><b class="val"></b></u><span class="pct">100%</span></div><div class="gb" title="Cornering"><em>G</em><div class="gball"><i></i></div></div></div>
    <div class="extra"></div>`;
  const q = (c) => el.speedo.querySelector(c), all = (c) => [...el.speedo.querySelectorAll(c)];
  for (const u of all('.bars u:not(.hpbar)')) for (let i = 0; i < 12; i++) u.append(document.createElement('i'));
  sp = { box: el.speedo, dial: q('.dial'), num: q('.num b'), ghost: q('.num s'), gear: q('.gear'), fill: q('.fill'), comet: q('.comet'), ndl: q('.ndl'), ticks: q('.ticks'),
    segs: all('.sg'), shift: all('.shift i'), ball: q('.gball i'), nos: q('.nos'), nosI: all('.nos u i'), hpVal: q('.body .val'), hpLag: q('.body .lag'), hpPct: q('.body .pct'), hpLbl: q('.body em'), body: q('.body'), extra: q('.extra'),
    top: 0, last: {}, show: 0, vel: 0, rpm: 0, gx: 0, lastH: null, lastT: 0, hp: 1, lag: 1, lagT: 0 };
}
function dialTicks(top) { // major ticks with numbers every `step` mph, minor in between
  const step = top <= 60 ? 10 : top <= 160 ? 20 : 40;
  let h = '';
  for (let m = 0; m <= top + 0.1; m += step / 4) {
    const a = A0 + (m / top) * SWEEP, c = Math.cos(a), s = Math.sin(a), major = m % step === 0, half = !major && m % (step / 2) === 0;
    const r1 = major ? 60 : half ? 63 : 65;
    h += `<line x1="${(100 + 69 * c).toFixed(1)}" y1="${(100 + 69 * s).toFixed(1)}" x2="${(100 + r1 * c).toFixed(1)}" y2="${(100 + r1 * s).toFixed(1)}" class="${major ? 'mj' : half ? 'hf' : ''}"/>`;
    if (major && m > 0 && m < top - 0.1) h += `<text x="${(100 + 49 * c).toFixed(1)}" y="${(100 + 49 * s + 4).toFixed(1)}">${m}</text>`;
  }
  sp.ticks.innerHTML = h;
}
const setIf = (k, val, fn) => { if (sp.last[k] !== val) { sp.last[k] = val; fn(val); } };
// a vehicle's health as 0..1 (a missing or broken number reads as full, never as an empty bar)
function hpOf(v) { const m = v?.T?.hp, h = v?.hp; return m > 0 && Number.isFinite(h) ? Math.max(0, Math.min(1, h / m)) : 1; }
function lit(list, n, cls = 'on') { for (let i = 0; i < list.length; i++) list[i].classList.toggle(cls, i < n); }
export function setSpeedo(v, station = '', nitro = 0, dt = 1 / 60) {
  // vehicle name, big and bottom-right for a few seconds after getting in (GTA does this)
  if (v !== lastVeh) { lastVeh = v; if (v) { el.vehName.textContent = v.T.name; replay(el.vehName, 'on'); } if (sp) { sp.show = 0; sp.vel = 0; sp.rpm = 0; sp.lastH = null; sp.hp = sp.lag = v ? hpOf(v) : 1; sp.lagT = 0; } } // (v null: just got out)
  if (!v) { if (!el.speedo.hidden) el.speedo.hidden = true; return; }
  if (!sp) buildSpeedo();
  if (el.speedo.hidden) { el.speedo.hidden = false; replay(el.speedo, 'in'); }
  dt = Math.min(0.1, Math.max(0.001, dt || 1 / 60));
  const T = v.T, air = T.heli || T.plane, mph = Math.abs(v.speed || 0) * 2.23694;
  const top = Math.max(40, Math.ceil(((T.max || 30) * 2.23694 * (air ? 1 : 1.15)) / 20) * 20);
  if (sp.top !== top) { sp.top = top; dialTicks(top); }
  // the needle: a damped spring towards the real speed (a little overshoot, no steps)
  const k = 140, c = 2 * Math.sqrt(k) * 0.72;
  sp.vel += ((mph - sp.show) * k - sp.vel * c) * dt; sp.show += sp.vel * dt;
  if (!Number.isFinite(sp.show)) { sp.show = mph; sp.vel = 0; }
  const shown = Math.max(0, sp.show), f = Math.min(1.02, shown / top), fa = Math.min(1, f);
  sp.fill.setAttribute('stroke-dasharray', `${(fa * 100).toFixed(2)} 100`);
  const a = A0 + fa * SWEEP;
  sp.comet.setAttribute('cx', (100 + 76 * Math.cos(a)).toFixed(2)); sp.comet.setAttribute('cy', (100 + 76 * Math.sin(a)).toFixed(2));
  sp.comet.style.opacity = fa > 0.01 ? '1' : '0';
  sp.ndl.style.transform = `rotate(${(-135 + f * 270).toFixed(2)}deg)`;
  setIf('n', Math.round(mph), (n) => { sp.num.textContent = n; sp.ghost.textContent = '8'.repeat(Math.max(3, String(n).length)); });
  // the glow of speed: the dial's halo brightens with the sweep
  setIf('glow', Math.round(fa * 10), (x) => sp.dial.style.setProperty('--glow', (x / 10).toFixed(1)));
  // rpm (cars and bikes have a gearbox, vehicles.js; boats and aircraft show the throttle), eased
  const geared = v.gearN != null && !air && !T.boat, rpmT = Math.max(0, Math.min(1, geared ? v.rpm || 0 : air ? v.thr || 0 : fa));
  sp.rpm += (rpmT - sp.rpm) * (1 - Math.exp(-dt * 22));
  setIf('seg', Math.round(sp.rpm * SEGS), (n) => lit(sp.segs, n));
  const red = geared && sp.rpm > 0.9;
  setIf('shift', geared ? Math.max(0, Math.min(7, Math.round((sp.rpm - 0.62) / 0.3 * 7))) : 0, (n) => lit(sp.shift, n));
  setIf('red', red, (x) => { sp.dial.classList.toggle('red', x); sp.box.classList.toggle('redline', x); });
  const g = !geared ? (air ? (T.heli ? 'H' : '✈') : '⚓') : v.gearN === -1 ? 'R' : mph < 1 && !(v.rpm > 0.2) ? 'N' : String(v.gearN || 1);
  setIf('g', g, (x) => { sp.gear.textContent = x; replay(sp.gear, 'pop'); });
  setIf('boost', !!v.boosting, (x) => sp.box.classList.toggle('boost', x));
  // the g-ball: sideways pull from how fast you're turning at this speed (yaw rate x speed), eased
  const now = performance.now() / 1000, h = v.h ?? v.yaw ?? 0;
  let lat = 0;
  if (sp.lastH !== null && now > sp.lastT) { let dh = h - sp.lastH; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); lat = (dh / (now - sp.lastT)) * (v.speed || 0) / 9.81; }
  sp.lastH = h; sp.lastT = now;
  sp.gx += (Math.max(-1.2, Math.min(1.2, Number.isFinite(lat) ? lat : 0)) - sp.gx) * (1 - Math.exp(-dt * 6));
  sp.ball.style.transform = `translateX(${(sp.gx * 52).toFixed(1)}px)`; // (the row is ~140 px wide: a full 1.2 g reaches its end)
  // nitro (cars only) and body, as 12 blocks each
  setIf('hasN', !!nitroOf(v), (x) => { sp.nos.hidden = !x; });
  setIf('nb', Math.round(Math.max(0, Math.min(1, nitro)) * 12), (n) => lit(sp.nosI, n));
  // body: a smooth bar that eases to the car's health, with a white trail of the damage just taken (it holds a moment,
  // then drains), the percentage, and FIRE / WRECKED once the engine has gone (health under 0 means it's burning)
  const hp = hpOf(v);
  if (hp < sp.lag - 0.001) { if (sp.lag - sp.hp < 0.002) sp.lagT = 0.55; } else sp.lag = Math.max(sp.lag, hp);
  sp.hp += (hp - sp.hp) * (1 - Math.exp(-dt * (hp > sp.hp ? 4 : 14)));
  if (sp.lagT > 0) sp.lagT -= dt; else sp.lag += (sp.hp - sp.lag) * (1 - Math.exp(-dt * 3.5));
  if (sp.lag < sp.hp) sp.lag = sp.hp;
  setIf('hv', Math.round(sp.hp * 400), (x) => { sp.hpVal.style.transform = `scaleX(${(x / 400).toFixed(4)})`; });
  setIf('hl', Math.round(sp.lag * 400), (x) => { sp.hpLag.style.transform = `scaleX(${(x / 400).toFixed(4)})`; });
  const dead = v.exploded || (Number.isFinite(v.hp) && v.hp <= 0) || !!v.burnAt;
  setIf('hp', dead ? (v.exploded ? 'WRECK' : 'FIRE') : Math.ceil(hp * 100) + '%', (x) => { sp.hpPct.textContent = x; });
  setIf('hc', dead ? 'dead' : hp > 0.6 ? 'ok' : hp > 0.3 ? 'mid' : 'low', (x) => { sp.body.className = 'body ' + x; });
  // station, altitude and the Arsenal's extras under the dial
  let alt = station ? `<span class="stn">${station}</span>` : '';
  if (air) alt += `<span>Altitude ${Math.round((v.alt ?? v.y) * FT)} ft</span>`;
  // planes: a little artificial horizon (the line tilts with the bank and moves with the pitch) + throttle
  if (T.plane) alt += `<span style="display:flex;align-items:center;gap:8px;justify-content:flex-end">Throttle ${Math.round((v.thr || 0) * 100)}%<i style="position:relative;display:inline-block;width:44px;height:28px;overflow:hidden;border-radius:4px;background:#2b6fb3;box-shadow:0 0 0 1px rgba(0,0,0,.6)"><i style="position:absolute;left:-30px;right:-30px;top:50%;height:60px;background:#7a5a33;transform:translateY(${Math.round(Math.max(-0.8, Math.min(0.8, v.pitch || 0)) * 30)}px) rotate(${(-(v.roll || 0)).toFixed(2)}rad);transform-origin:50% 0"></i><i style="position:absolute;left:14px;right:14px;top:13px;height:2px;background:#ffd23f"></i></i></span>`;
  // landing aid (planes.js approach): sink rate (green / amber / red against what the gear takes), and lined up with a
  // runway: which way to steer, its distance and the 3° glide path (high / on path / low)
  if (T.plane && v.appr) {
    const A = v.appr, k = A.sink / A.lim, col = A.sink < 0.5 ? '#cfd8dc' : k < 0.55 ? '#7cf29a' : k < 0.85 ? '#ffd23f' : '#ff5c5c';
    let t = `Sink <b style="color:${col}">${Math.round(Math.max(0, A.sink) * 196.85)} ft/min</b>`;
    if (A.rw) {
      const d = Math.round((A.rw.steer * 180) / Math.PI), arrow = d > 2 ? '◄ ' + d + '°' : d < -2 ? (-d) + '° ►' : '▲';
      t += ` · Runway ${A.rw.dist < 30 ? '' : A.rw.dist > 950 ? (A.rw.dist / 1609).toFixed(1) + ' mi ' : Math.round(A.rw.dist * 3.281 / 50) * 50 + ' ft '}${arrow} · <b style="color:${A.rw.glide ? '#ffd23f' : '#7cf29a'}">${A.rw.glide > 0 ? 'HIGH' : A.rw.glide < 0 ? 'LOW' : 'ON PATH'}</b>`;
    }
    alt += `<span>${t}</span>`;
  }
  // the Arsenal's jet and tank (military.js): gear, afterburner and missiles; the main gun loading
  if (T.jet) alt += `<span>${v.ab ? '<b style="color:#ff9f43">AFTERBURNER</b> · ' : ''}Gear ${v.gear === 0 ? 'up' : 'down'} · Missiles ${v.msl ?? 4}</span>`;
  if (T.tank) alt += v.uiSeat === 1 ? '<span>Roof gun <b style="color:#7cf29a">ready</b></span>' : v.uiSeat > 1 ? '' : `<span>Main gun ${v.reload > 0 ? 'loading' : '<b style="color:#7cf29a">ready</b>'}</span>`; // (v.uiSeat: our own seat, main.js)
  setIf('x', alt, (x) => { sp.extra.innerHTML = x; });
}
let hitT = 0;
// head: a headshot (the marker flashes gold, a kill stays red)
export function hitMarker(kill, head = false) {
  el.crosshair.classList.remove('hit', 'kill', 'head');
  void el.crosshair.offsetWidth;
  el.crosshair.classList.add(kill ? 'kill' : 'hit');
  if (head && !kill) el.crosshair.classList.add('head');
  clearTimeout(hitT);
  hitT = setTimeout(() => el.crosshair.classList.remove('hit', 'kill', 'head'), kill ? 320 : 160);
}
// Where a hit came from: a red arc round the crosshair pointing at the shooter (rel: radians, 0 = straight ahead,
// + = to your left), fading over a second. Three arcs are reused round-robin.
let arcs = null, arcI = 0;
export function hurtFrom(rel) {
  if (!arcs) { const box = document.getElementById('hurtDir'); if (!box) return; arcs = [0, 1, 2].map(() => box.appendChild(document.createElement('i'))); }
  const a = arcs[arcI++ % arcs.length];
  a.classList.remove('on'); a.style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(1)}deg)`;
  void a.offsetWidth; a.classList.add('on');
}

// ---------- maps ----------
// The whole city is pre-drawn once at 1 px = 4 m (water, land, every street); the minimap and a
// zoomed-in pause map draw crisp vector streets and loaded buildings on top.
const mm = el.minimap.getContext('2d');
const SCALE = 0.6; // minimap pixels per metre (before zoom)
let BASE_S = 0.25; // shrunk for the whole region so the base canvas stays under 4096 px
let minX = 0, minZ = 0, maxX = 1, maxZ = 1, base = null;
// GTA V radar palette: slate land, translucent grey roads (wider on highways), blocks barely lighter than
// the land, water a lighter blue-grey with a pale shoreline. Shared with the pause map. roads: [colour, width factor]
export const MAP_COLORS = {
  land: '#2f3842', offmap: '#2b333d', water: '#3e4c5b', shore: '#7c8a98', bldg: '#37414c', route: '#a65cff',
  roads: { motor: ['rgba(160,167,174,.92)', 1.35], trunk: ['rgba(152,159,166,.9)', 1.25], primary: ['rgba(142,149,156,.86)', 1.1], secondary: ['rgba(142,149,156,.82)', 1], tertiary: ['rgba(142,149,156,.78)', 0.95], minor: ['rgba(142,149,156,.66)', 0.85], residential: ['rgba(142,149,156,.66)', 0.85], service: ['rgba(142,149,156,.5)', 0.7] },
};
const ROAD_STYLE = MAP_COLORS.roads, WATER = MAP_COLORS.water, BLDG = MAP_COLORS.bldg;
export function drawMapBase() {
  const I = W.D.index;
  minX = I.tx0 * 200; maxX = (I.tx1 + 1) * 200; minZ = I.tz0 * 200; maxZ = (I.tz1 + 1) * 200;
  BASE_S = Math.min(0.25, 4096 / (maxX - minX), 4096 / (maxZ - minZ));
  base = document.createElement('canvas');
  base.width = Math.ceil((maxX - minX) * BASE_S); base.height = Math.ceil((maxZ - minZ) * BASE_S);
  const g = base.getContext('2d');
  // land / water from the coarse grid, smoothed by scaling up
  // land as a mask (water left transparent): drawn pale and nudged around first for the shoreline, then land on top
  const c = W.D.coarse;
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const landMask = (colOf) => {
    const cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h;
    const cg = cv.getContext('2d'), img = cg.createImageData(c.w, c.h);
    for (let k = 0; k < c.w * c.h; k++) if (c.kind[k] !== 1) img.data.set([...colOf(c.kind[k]), 255], k * 4);
    cg.putImageData(img, 0, 0); return cv;
  };
  const SH = rgb(MAP_COLORS.shore), CL = rgb(MAP_COLORS.land), CO = rgb(MAP_COLORS.offmap);
  const shore = landMask(() => SH), land = landMask((kind) => (kind === 2 ? CO : CL));
  g.fillStyle = WATER; g.fillRect(0, 0, base.width, base.height);
  g.imageSmoothingEnabled = true;
  const lx = (c.x0 - minX) * BASE_S - c.step * BASE_S / 2, lz = (c.z0 - minZ) * BASE_S - c.step * BASE_S / 2, lw = c.w * c.step * BASE_S, lh = c.h * c.step * BASE_S;
  for (const [ox, oz] of [[-0.8, 0], [0.8, 0], [0, -0.8], [0, 0.8]]) g.drawImage(shore, lx + ox, lz + oz, lw, lh);
  g.drawImage(land, lx, lz, lw, lh);
  g.save(); g.scale(BASE_S, BASE_S); g.translate(-minX, -minZ); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const cls of ['service', 'residential', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motor']) {
    const [color, k] = ROAD_STYLE[cls];
    g.strokeStyle = color; g.lineWidth = Math.max(1 / BASE_S, 0);
    g.beginPath();
    for (const P of W.D.overview.roads?.[cls] || []) polyline(g, P); // major roads for the whole region (street chunks load on demand)
    g.lineWidth = Math.max(cls === 'service' ? 4 : cls === 'residential' || cls === 'minor' ? 7 : 12, (cls === 'motor' || cls === 'trunk' ? 1.6 : 1.1) / BASE_S);
    g.stroke();
  }
  g.restore();
}
function polyline(g, P) { g.moveTo(P[0], P[1]); for (let i = 2; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]); }
// streets + buildings as vectors in world coordinates (the context is already transformed)
function drawVectors(g, x, z, r, pxPerM) { for (const _ of vectorSteps(g, x, z, r, pxPerM, Infinity)); }
// the same in steps (the minimap's cached layer is drawn a few milliseconds a frame): `chunk` buildings or streets at a time
function* vectorSteps(g, x, z, r, pxPerM, chunk) {
  const fp = W.footprintsNear(x, z, r);
  for (let a = 0; a < fp.length; a += chunk) {
    g.fillStyle = BLDG;
    g.beginPath();
    for (let j = a, n = Math.min(fp.length, a + chunk); j < n; j++) { const f = fp[j]; g.moveTo(f[0], f[1]); for (let i = 2; i < f.length; i += 2) g.lineTo(f[i], f[i + 1]); g.closePath(); }
    g.fill();
    yield;
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (r < 3000) W.ensureRoads(x - r, z - r, x + r, z + r); // the streets you're looking at
  const ids = W.edgesNear(x, z, r), byCls = {};
  for (const id of ids) { const e = W.G.edges[id]; (byCls[e.cls] = byCls[e.cls] || []).push(e); }
  for (const cls of ['service', 'residential', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motor']) {
    const list = byCls[cls]; if (!list) continue;
    const [color, k] = ROAD_STYLE[cls];
    g.strokeStyle = color; g.lineWidth = Math.max(list[0].width * k, 2.2 / pxPerM);
    for (let a = 0; a < list.length; a += chunk) {
      g.beginPath(); for (let j = a, n = Math.min(list.length, a + chunk); j < n; j++) polyline(g, list[j].pts); g.stroke();
      yield;
    }
  }
}
function drawRoute(g, route, pxPerM, from = 0) {
  if (!route || route.length < 2) return;
  g.strokeStyle = MAP_COLORS.route; g.lineWidth = 6 / pxPerM; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(route[from][0], route[from][1]); for (let i = from + 1; i < route.length; i++) g.lineTo(route[i][0], route[i][1]); g.stroke();
}
// gang turf: faint coloured circles on both maps
let turfs = [];
export function setTurfs(list) { turfs = list; }
// The police search area while they're looking for you (chase.js searchArea: { x, z, r } in metres, or null): a
// flashing blue / red circle on the minimap and the pause map, like GTA's. Drawn in world units under the blips.
let search = null;
export function setSearchArea(a) { search = a && Number.isFinite(a.x) && Number.isFinite(a.r) ? a : null; }
function drawSearch(c, lineW) {
  if (!search) return;
  const t = performance.now() / 1000, red = Math.floor(t * 2) % 2, a = 0.16 + 0.1 * Math.abs(Math.sin(t * Math.PI));
  c.beginPath(); c.arc(search.x, search.z, search.r, 0, Math.PI * 2);
  c.fillStyle = red ? `rgba(229, 72, 77, ${a})` : `rgba(64, 128, 255, ${a})`; c.fill();
  c.lineWidth = lineW; c.strokeStyle = red ? 'rgba(229, 72, 77, 0.8)' : 'rgba(64, 128, 255, 0.8)'; c.stroke();
}
// The pause map's TURF view (Dain, 2026-12-17: crew turf only shows when you switch it on, never on the normal map or
// the minimap): a button on the map (or T) toggles it while you play online. src(): crews.turfMap(), on(): online.
let turfSrc = null, turfOn = () => false;
export function setTurfSource(src, on) { turfSrc = src; turfOn = on; }
function drawCrewTurf(c, s, P, free) {
  if (!big.turf || !turfSrc || !turfOn()) return;
  const all = turfSrc();
  c.save(); c.translate(big.w / 2, big.h / 2); c.scale(s, s); c.translate(-big.cx, -big.cz);
  for (const t of all) {
    // the outline minus every hole: clip to the outline, then clip out one hole at a time (an even-odd fill filled
    // the bits of a hole poking out past the edge, and where two holes overlap)
    const p = t.z.pts, col = t.color || '#9aa3ad', zr = t.z.r + 120;
    const outline = () => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
    c.save(); outline(); c.clip();
    for (const h of t.z.holes) { c.beginPath(); c.rect(t.z.x - zr, t.z.z - zr, zr * 2, zr * 2); c.moveTo(h[0] + h[2], h[1]); c.arc(h[0], h[1], h[2], 0, Math.PI * 2, true); c.clip('evenodd'); }
    c.fillStyle = t.color ? col + (t.mine ? '66' : '4d') : 'rgba(154,163,173,.16)'; c.fillRect(t.z.x - zr, t.z.z - zr, zr * 2, zr * 2);
    c.lineWidth = (t.mine || t.war || t.cap ? 3 : 1.6) / s; c.strokeStyle = t.war ? '#ff3b30' : t.cap ? t.cap.color : t.color ? col : 'rgba(255,255,255,.55)';
    c.setLineDash(t.cap ? [8 / s, 6 / s] : []);
    for (const h of t.z.holes) { c.beginPath(); c.arc(h[0], h[1], h[2], 0, Math.PI * 2); c.stroke(); } // hole edges, inside the zone only
    c.restore(); c.save(); c.setLineDash(t.cap ? [8 / s, 6 / s] : []); outline(); c.stroke(); c.restore();
  }
  c.restore();
  c.font = `600 14px ${MAP_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)';
  for (const t of all) {
    const [x, y] = P(t.z.ax ?? t.z.x, t.z.az ?? t.z.z), a = s > 0.12 ? t.z.name : '', b = t.tag ? `[${t.tag}]` : s > 0.2 ? 'Unclaimed' : '';
    if (x < -60 || y < -30 || x > big.w + 60 || y > big.h + 30) continue;
    const w = Math.max(c.measureText(a).width, c.measureText(b).width);
    if (!free([x - w / 2 - 2, y - 17, x + w / 2 + 2, y + 17])) continue;
    c.fillStyle = '#fff'; if (a) { c.strokeText(a, x, y - 8); c.fillText(a, x, y - 8); }
    c.fillStyle = t.color || '#cfd8dc'; if (b) { c.strokeText(b, x, y + 8); c.fillText(b, x, y + 8); }
  }
}
function drawTurfs(c, lineW) {
  for (const g of turfs) {
    c.fillStyle = g.color + '22'; c.strokeStyle = g.color + '88'; c.lineWidth = lineW;
    c.beginPath(); c.arc(g.x, g.z, g.r, 0, 7); c.fill(); c.stroke();
  }
}
// The minimap canvas is tilted back in CSS (rotateX inside #mmView), so only part of it is on screen:
// VIS is that part as fractions of the canvas (the narrow bottom edge sets the sides), CY puts the player
// a little below the middle of what you see.
const VIS = { x0: 1 / 7, x1: 6 / 7, y0: 0.07, y1: 1 }, CY = 0.64;
let lastDist = '';
const MAP_FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
// ---------- map blips: GTA-style coloured discs with a white ring and a small white glyph ----------
// icons draw in a 20x20 box centred on 0,0 (the disc has radius 10); fill/stroke are preset to the ink colour
const ICON = {
  text: (t) => (g) => { g.font = `700 14px ${MAP_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 1); },
  gun: (g) => { g.fillRect(-6, -3.5, 12, 3); g.beginPath(); g.moveTo(-5, -1); g.lineTo(-1, -1); g.lineTo(-2.2, 5); g.lineTo(-5.6, 5); g.fill(); },
  shirt: (g) => { g.beginPath(); for (const [x, y] of [[-2.5, -5], [2.5, -5], [6, -2.5], [4.5, 0.5], [3, -0.5], [3, 5], [-3, 5], [-3, -0.5], [-4.5, 0.5], [-6, -2.5]]) g.lineTo(x, y); g.fill(); },
  wrench: (g) => { g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4.5, 4.5); g.lineTo(2, -2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(3.2, -3.2, 2.6, 0.8, 5.5); g.stroke(); },
  cross: (g) => { g.fillRect(-1.8, -5.5, 3.6, 11); g.fillRect(-5.5, -1.8, 11, 3.6); },
  star: (g) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 2.5 : 6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
  flame: (g) => { g.beginPath(); g.moveTo(0, -6.5); g.quadraticCurveTo(6, -0.5, 3.6, 3.8); g.quadraticCurveTo(0, 7, -3.6, 3.8); g.quadraticCurveTo(-5.5, 0, -1.5, -2.5); g.quadraticCurveTo(-0.5, -4, 0, -6.5); g.fill(); },
  pump: (g) => { g.fillRect(-5, -5.5, 6.5, 11); g.lineWidth = 1.4; g.beginPath(); g.moveTo(1.5, -3.5); g.lineTo(4.5, -1.5); g.lineTo(4.5, 3.5); g.stroke(); },
  cart: (g) => { g.lineWidth = 1.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-6.5, -4.5); g.lineTo(-4.5, -4.5); g.lineTo(-2.8, 2); g.lineTo(4.5, 2); g.lineTo(5.8, -2.8); g.lineTo(-3.8, -2.8); g.stroke(); g.beginPath(); g.arc(-1.8, 4.4, 1.3, 0, 7); g.arc(3.6, 4.4, 1.3, 0, 7); g.fill(); },
  food: (g) => {
    g.lineWidth = 1.2; g.beginPath(); for (const x of [-4.5, -3, -1.5]) { g.moveTo(x, -5.5); g.lineTo(x, -1.5); } g.moveTo(-4.5, -1.5); g.quadraticCurveTo(-3, 0.8, -1.5, -1.5); g.stroke();
    g.fillRect(-3.8, -0.5, 1.6, 6); g.beginPath(); g.moveTo(2, -5.5); g.quadraticCurveTo(5.5, -3, 4.2, 1); g.lineTo(2, 1); g.fill(); g.fillRect(2, 0.5, 1.6, 5);
  },
  cup: (g) => { g.beginPath(); g.moveTo(-5.5, -3); g.lineTo(3, -3); g.lineTo(2, 4.5); g.lineTo(-4.5, 4.5); g.fill(); g.lineWidth = 1.5; g.beginPath(); g.arc(3, 0, 2.3, -1.4, 1.4); g.stroke(); },
  glass: (g) => { g.beginPath(); g.moveTo(-5.5, -4.5); g.lineTo(5.5, -4.5); g.lineTo(0, 1.5); g.fill(); g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 1); g.lineTo(0, 5); g.moveTo(-3, 5.2); g.lineTo(3, 5.2); g.stroke(); },
  bank: (g) => { g.beginPath(); g.moveTo(-6.5, -2); g.lineTo(0, -6); g.lineTo(6.5, -2); g.fill(); for (const x of [-5, -1, 3]) g.fillRect(x, -1, 2, 5); g.fillRect(-6.5, 4.5, 13, 1.6); },
  tree: (g) => { g.beginPath(); g.arc(0, -1.5, 4.8, 0, 7); g.fill(); g.fillRect(-1, 2, 2, 4.5); },
  school: (g) => { g.beginPath(); g.moveTo(-7, -2); g.lineTo(0, -5.5); g.lineTo(7, -2); g.lineTo(0, 1.5); g.fill(); g.beginPath(); g.moveTo(-4, -0.5); g.lineTo(-4, 3.5); g.quadraticCurveTo(0, 6, 4, 3.5); g.lineTo(4, -0.5); g.lineTo(0, 1.5); g.fill(); },
  monument: (g) => { g.beginPath(); g.moveTo(-1.8, 3.5); g.lineTo(-1.2, -4); g.lineTo(0, -6); g.lineTo(1.2, -4); g.lineTo(1.8, 3.5); g.fill(); g.fillRect(-4.5, 3.5, 9, 2.2); },
  diamond: (g) => { g.beginPath(); g.moveTo(0, -6); g.lineTo(5, 0); g.lineTo(0, 6); g.lineTo(-5, 0); g.fill(); },
  arrow: (g) => { g.beginPath(); g.moveTo(0, -7); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.fill(); },
  bike: (g) => { g.lineWidth = 1.5; g.beginPath(); g.arc(-3.8, 2.2, 2.9, 0, 7); g.moveTo(6.7, 2.2); g.arc(3.8, 2.2, 2.9, 0, 7); g.moveTo(-3.8, 2.2); g.lineTo(-1, -2.6); g.lineTo(3, -2.6); g.lineTo(3.8, 2.2); g.moveTo(0, 2.2); g.lineTo(-1, -2.6); g.moveTo(-2.4, -4.4); g.lineTo(0.2, -4.4); g.moveTo(3, -2.6); g.lineTo(2.2, -5); g.lineTo(4.2, -5); g.stroke(); },
  pill: (g) => { g.save(); g.rotate(-0.7); g.beginPath(); g.arc(-2.4, 0, 2.6, Math.PI / 2, Math.PI * 1.5); g.lineTo(2.4, -2.6); g.arc(2.4, 0, 2.6, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.restore(); },
  case: (g) => { g.fillRect(-6, -2.5, 12, 8); g.lineWidth = 1.6; g.strokeRect(-2.3, -5, 4.6, 2.8); },
  sofa: (g) => { g.fillRect(-5, -3.5, 10, 4.5); g.fillRect(-7, -1.5, 2.6, 6); g.fillRect(4.4, -1.5, 2.6, 6); g.fillRect(-7, 3, 14, 2); g.fillRect(-6, 5, 1.6, 1.6); g.fillRect(4.4, 5, 1.6, 1.6); },
  house: (g) => { g.beginPath(); g.moveTo(0, -6.5); g.lineTo(6.5, -0.5); g.lineTo(4.5, -0.5); g.lineTo(4.5, 5.5); g.lineTo(1.4, 5.5); g.lineTo(1.4, 1.5); g.lineTo(-1.4, 1.5); g.lineTo(-1.4, 5.5); g.lineTo(-4.5, 5.5); g.lineTo(-4.5, -0.5); g.lineTo(-6.5, -0.5); g.fill(); },
  door: (g) => { g.fillRect(-6, -2, 12, 1.6); g.beginPath(); g.moveTo(-6.5, -2); g.lineTo(0, -6.5); g.lineTo(6.5, -2); g.fill(); for (const y of [0.4, 2.6, 4.8]) g.fillRect(-4.5, y, 9, 1.4); },
  tank: (g) => { g.fillRect(-6.5, 0, 13, 4); g.fillRect(-3.5, -3, 6.5, 3.4); g.fillRect(2.5, -2.2, 5, 1.3); },
  jet: (g) => { g.beginPath(); g.moveTo(0, -7); g.lineTo(1.4, -2); g.lineTo(7, 2.5); g.lineTo(7, 4); g.lineTo(1.4, 2.2); g.lineTo(1.2, 5); g.lineTo(3.2, 6.6); g.lineTo(-3.2, 6.6); g.lineTo(-1.2, 5); g.lineTo(-1.4, 2.2); g.lineTo(-7, 4); g.lineTo(-7, 2.5); g.lineTo(-1.4, -2); g.closePath(); g.fill(); },
  plane: (g) => { g.beginPath(); for (const [x, y] of [[0, -6.5], [1.2, -4.5], [1.2, -1.5], [6.5, 1.5], [6.5, 2.8], [1.2, 1.2], [1.0, 4], [3, 5.5], [3, 6.5], [0, 5.6], [-3, 6.5], [-3, 5.5], [-1.0, 4], [-1.2, 1.2], [-6.5, 2.8], [-6.5, 1.5], [-1.2, -1.5], [-1.2, -4.5]]) g.lineTo(x, y); g.closePath(); g.fill(); },
  skull: (g) => { g.beginPath(); g.arc(0, -1.2, 5, 0, 7); g.fill(); g.fillRect(-3, 2, 6, 4); g.fillStyle = '#7a1010'; g.beginPath(); g.arc(-2, -1.3, 1.5, 0, 7); g.arc(2, -1.3, 1.5, 0, 7); g.fill(); g.fillRect(-0.5, 1.2, 1, 1.4); g.fillRect(-1.9, 4, 0.8, 2); g.fillRect(1.1, 4, 0.8, 2); },
  car: (g) => { g.beginPath(); g.moveTo(-6.5, 2.5); g.lineTo(-6.5, -0.5); g.lineTo(-4, -1.2); g.lineTo(-2.5, -4.5); g.lineTo(2.5, -4.5); g.lineTo(4, -1.2); g.lineTo(6.5, -0.5); g.lineTo(6.5, 2.5); g.fill(); g.beginPath(); g.arc(-3.8, 3, 1.9, 0, 7); g.fill(); g.beginPath(); g.arc(3.8, 3, 1.9, 0, 7); g.fill(); },
};
// legend order; tier = how far out the pause map still shows it (0 = always, 1 = mid zoom, 2 = close in).
// Tier 0 is also what the minimap keeps beyond ~150 m (main.js filters the rest by distance).
export const BLIP_TYPES = {
  you: { name: 'You', color: '#20262d', icon: ICON.arrow, fixed: true },
  waypoint: { name: 'Waypoint', color: MAP_COLORS.route, tier: 0 },
  rob: { name: 'Convenience store', color: '#2fbf4a', icon: ICON.text('$'), tier: 0 },
  guns: { name: 'Gun store', color: '#d23c30', icon: ICON.gun, tier: 0 },
  clothes: { name: 'Clothing', color: '#b45ad6', icon: ICON.shirt, tier: 1 },
  furniture: { name: 'Furniture store', color: '#d9622b', icon: ICON.sofa, tier: 1 },
  garage: { name: 'Mod shop', color: '#3f8fe0', icon: ICON.wrench, tier: 0 },
  safehouse: { name: 'Your property', color: '#2fa84f', icon: ICON.house, tier: 0 },
  propgarage: { name: 'Your garage', color: '#2fa84f', icon: ICON.door, tier: 0 },
  prophangar: { name: 'Your hangar', color: '#2fa84f', icon: ICON.plane, tier: 0 },
  car: { name: 'Personal vehicle', color: '#2f80ed', icon: ICON.car, tier: 0 },
  ebike: { name: 'Arnett Bike dock (e-bikes)', color: '#1e6fd0', icon: ICON.bike, tier: 1 },
  casino: { name: 'Casino', color: '#d4a017', icon: ICON.diamond, tier: 0 },
  fish: { name: 'Fishing spot', color: '#2b9fd9', icon: ICON.text('F'), tier: 1 },
  golf: { name: 'Golf', color: '#3fae4a', icon: ICON.text('G'), tier: 1 },
  bowl: { name: 'Bowling', color: '#ff3fa4', icon: ICON.text('B'), tier: 1 },
  poolhall: { name: 'Pool hall', color: '#1f9d63', icon: ICON.text('8'), tier: 1 },
  bat: { name: 'Batting cages', color: '#e0a21b', icon: ICON.text('C'), tier: 1 },
  arcade: { name: 'Arcade', color: '#8a4cff', icon: ICON.text('A'), tier: 1 },
  minigolf: { name: 'Mini golf', color: '#7cf29a', icon: ICON.text('P'), tier: 1 },
  axe: { name: 'Axe throwing', color: '#ff8a2a', icon: ICON.text('X'), tier: 1 },
  drivein: { name: 'Drive-in movie', color: '#7a4cff', icon: ICON.text('M'), tier: 1 },
  pull: { name: 'Tractor pull', color: '#c9861a', icon: ICON.text('T'), tier: 1 },
  trap: { name: 'Trap shooting', color: '#b8502c', icon: ICON.gun, tier: 1 },
  jump: { name: 'BASE jump', color: '#ff9f1a', icon: ICON.text('J'), tier: 1 },
  airport: { name: 'Airport (tickets)', color: '#3d7fd1', icon: ICON.jet, tier: 0 },
  career: { name: 'Career depot', color: '#1fa38a', icon: ICON.case, tier: 1 },
  barber: { name: 'Barber', color: '#6fd3ff', icon: ICON.text('H'), tier: 1 },
  tattoo: { name: 'Tattoo parlour', color: '#b07cff', icon: ICON.text('I'), tier: 1 },
  hospital: { name: 'Hospital', color: '#fff', ink: '#d23c30', icon: ICON.cross, tier: 0 },
  police: { name: 'Police', color: '#2f6fdc', icon: ICON.star, tier: 0 },
  event: { name: 'Event', color: '#ff9100', icon: ICON.text('!'), tier: 0 },
  bar: { name: 'Bar', color: '#b8427c', icon: ICON.glass, tier: 1 },
  dealer: { name: 'Dealer', color: '#5b8c32', icon: ICON.pill, tier: 1 },
  biz: { name: 'Your business', color: '#16a34a', icon: ICON.case, tier: 0 },
  mveh: { name: 'Job vehicle', color: '#2f80ed', icon: ICON.car, tier: 0 },
  military: { name: 'Tanks', color: '#5b6b3a', icon: ICON.tank, tier: 0 },
  militaryjet: { name: 'Fighter jets', color: '#5b6b3a', icon: ICON.jet, tier: 0 },
  cargo: { name: 'Loaded truck (other player)', color: '#ff9800', icon: ICON.car, tier: 0 },
  mdrop: { name: 'Job drop-off', color: '#f5c400', ink: '#141414', icon: ICON.text('!'), tier: 0 },
  bizsale: { name: 'Business for sale', color: '#8a8f96', icon: ICON.case, tier: 1 },
  player: { name: 'Players', color: '#40c4ff', tier: 0 },
  friend: { name: 'Friends', color: '#4cd964', tier: 0 },
  crew: { name: 'Your crew', color: '#40c4ff', tier: 0 }, // (drawn in the crew's own colour: b.tint)
  rival: { name: 'Rival crew (at war)', color: '#e53935', icon: ICON.skull, tier: 0 },
  cbiz: { name: 'Crew business', color: '#ffb300', icon: ICON.case, tier: 0 }, // (drawn in the crew's own colour: b.tint)
  cbizr: { name: 'Rival crew business (at war)', color: '#e53935', icon: ICON.case, tier: 0 },
  cbizsale: { name: 'Building for a crew business', color: '#8a8f96', icon: ICON.case, tier: 1 },
  bounty: { name: 'Player with a contract on them', color: '#c62828', icon: ICON.skull, tier: 0 },
};
// one blip: typed blips get their colour + glyph (grey when b.dim); untyped ones (cops, players) keep b.color / b.label
export function drawBlip(g, b, x, y, r) {
  const T = BLIP_TYPES[b.type];
  g.fillStyle = b.dim ? '#7a7f87' : b.tint || (T ? T.color : b.color); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.4, r * 0.24);
  g.beginPath();
  if (!T && b.shape === 'square') g.rect(x - r, y - r, r * 2, r * 2); else g.arc(x, y, r, 0, 7);
  g.fill(); g.stroke();
  if (T && T.icon) { g.save(); g.translate(x, y); g.scale(r / 10, r / 10); g.fillStyle = g.strokeStyle = T.ink || '#fff'; T.icon(g); g.restore(); }
  else if (b.label) { g.fillStyle = '#141414'; g.font = `600 ${Math.round(r * 1.8)}px ${MAP_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.label, x, y + 0.5); }
}
// The minimap's ground (the region picture, buildings and streets) is drawn north-up into a canvas a good way bigger
// than the radar; each draw just turns and places that picture. Drawing the vectors every tenth of a second was ~6 ms
// a draw (up to 12) on a 4x throttled CPU. A fresh picture is drawn in the background, 3 ms a draw, once you've moved
// 90 m, the zoom changed or 5 s passed (streets stream in), and swapped in when done; only a jump (a teleport, the
// first draw) waits for it.
const mkLayer = () => ({ cv: document.createElement('canvas'), g: null, x: 0, z: 0, ppm: 0, R: 0, size: 0 });
const layer = { front: mkLayer(), back: mkLayer(), job: null, t: -1e9 };
function* layerSteps(B, x, z, r, ppm) {
  const R = Math.ceil(r + 150), size = Math.ceil(R * 2 * ppm);
  if (B.size !== size) { B.cv.width = B.cv.height = B.size = size; B.g = B.cv.getContext('2d'); }
  const g = B.g;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = WATER; g.fillRect(0, 0, size, size);
  g.setTransform(ppm, 0, 0, ppm, size / 2 - x * ppm, size / 2 - z * ppm);
  if (base) g.drawImage(base, minX, minZ, base.width / BASE_S, base.height / BASE_S);
  yield;
  yield* vectorSteps(g, x, z, R * Math.SQRT2, ppm, 120);
  B.x = x; B.z = z; B.ppm = ppm; B.R = R;
}
function mapLayer(view, r, ppm) {
  const L = layer, F = L.front, now = performance.now(), off = Math.max(Math.abs(view.x - F.x), Math.abs(view.z - F.z));
  const covered = F.size > 0 && off <= F.R - r;
  if (!L.job && (!covered || F.ppm !== ppm || now - L.t > 5000 || off > F.R - r - 60)) { L.job = layerSteps(L.back, view.x, view.z, r, ppm); L.t = now; }
  if (L.job) {
    const end = covered ? now + 3 : Infinity; // (nothing usable to show: finish it now)
    let s; do s = L.job.next(); while (!s.done && performance.now() < end);
    if (s.done) { L.job = null; L.front = L.back; L.back = F; }
  }
  return L.front;
}
export function drawMinimap(view, me, blips, zoom = 1, cones = null, waypoint = null, route = null) {
  const Wd = el.minimap.width, Ht = el.minimap.height, cx = Wd / 2, cy = Ht * CY, k = zoom;
  const alpha = -Math.PI / 2 - Math.atan2(Math.cos(view.yaw), Math.sin(view.yaw));
  const raw = (x, z) => { const dx = (x - view.x) * SCALE * k, dz = (z - view.z) * SCALE * k; return [cx + dx * Math.cos(alpha) - dz * Math.sin(alpha), cy + dx * Math.sin(alpha) + dz * Math.cos(alpha)]; };
  // keep a point inside the frame (for blips that are off the edge)
  const clampPt = ([x, y], m = 8) => {
    const dx = x - cx, dy = y - cy;
    const sx = dx ? (dx > 0 ? (Wd * VIS.x1 - m - cx) / dx : (Wd * VIS.x0 + m - cx) / dx) : Infinity, sy = dy ? (dy > 0 ? (Ht * VIS.y1 - m - cy) / dy : (Ht * VIS.y0 + m - cy) / dy) : Infinity;
    const t = Math.min(1, sx, sy);
    return [cx + dx * t, cy + dy * t, t < 1];
  };
  mm.save();
  mm.clearRect(0, 0, Wd, Ht);
  mm.fillStyle = WATER; mm.fillRect(0, 0, Wd, Ht);
  const ppm = SCALE * k;
  mm.translate(cx, cy); mm.rotate(alpha); mm.scale(ppm, ppm); mm.translate(-view.x, -view.z);
  const L = mapLayer(view, Math.hypot(Wd / 2, Ht * CY) / ppm, ppm), half = L.size / 2 / L.ppm;
  mm.drawImage(L.cv, L.x - half, L.z - half, half * 2, half * 2);
  drawTurfs(mm, 2 / ppm);
  drawSearch(mm, 2 / ppm);
  drawRoute(mm, route, ppm);
  mm.restore();
  if (cones) {
    for (const cn of cones) {
      mm.fillStyle = 'rgba(229, 72, 77, 0.3)'; mm.strokeStyle = 'rgba(229, 72, 77, 0.7)'; mm.lineWidth = 1;
      mm.beginPath();
      if (cn.heli) { const [hx, hy] = raw(cn.x, cn.z); mm.arc(hx, hy, cn.r * SCALE * k, 0, 7); }
      else { const [sx, sy] = raw(cn.x, cn.z); mm.moveTo(sx, sy); for (const p of cn.pts) { const [px, py] = raw(p[0], p[1]); mm.lineTo(px, py); } mm.closePath(); }
      mm.fill(); mm.stroke();
    }
  }
  if (waypoint) {
    const [wx, wy, edge] = clampPt(raw(waypoint.x, waypoint.z), 10);
    if (!route) { const [px, py] = raw(me.x, me.z); mm.strokeStyle = 'rgba(190, 120, 255, 0.85)'; mm.lineWidth = 3; mm.setLineDash([6, 5]); mm.beginPath(); mm.moveTo(px, py); mm.lineTo(wx, wy); mm.stroke(); mm.setLineDash([]); }
    mm.fillStyle = '#b678ff'; mm.strokeStyle = '#000'; mm.lineWidth = 1.5;
    mm.beginPath(); mm.arc(wx, wy, edge ? 5 : 6.5, 0, 7); mm.fill(); mm.stroke();
  }
  for (const b of blips) { const [x, y] = clampPt(raw(b.x, b.z)); drawBlip(mm, b, x, y, b.type ? 6.5 : b.size); }
  const [nx, ny] = clampPt(raw(view.x, view.z - 100000), 11);
  mm.fillStyle = 'rgba(20,24,28,.9)'; mm.beginPath(); mm.arc(nx, ny, 8, 0, 7); mm.fill();
  mm.fillStyle = '#fff'; mm.font = '600 12px "Barlow Condensed", "Arial Narrow", sans-serif'; mm.textAlign = 'center'; mm.textBaseline = 'middle'; mm.fillText('N', nx, ny + 0.5);
  // distance left to the waypoint, along the GPS route when there is one
  let dist = '';
  if (waypoint) {
    let d = 0;
    if (route && route.length > 1) { d = Math.hypot(route[0][0] - view.x, route[0][1] - view.z); for (let i = 1; i < route.length; i++) d += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); }
    else d = Math.hypot(waypoint.x - view.x, waypoint.z - view.z);
    dist = '↑ ' + fmtDist(d);
  }
  if (dist !== lastDist) { lastDist = dist; el.mmDist.textContent = dist; }
  const [px, py] = raw(me.x, me.z);
  const hx = Math.sin(me.h), hz = Math.cos(me.h);
  const ang = Math.atan2(hx * Math.sin(alpha) + hz * Math.cos(alpha), hx * Math.cos(alpha) - hz * Math.sin(alpha));
  mm.save(); mm.translate(px, py); mm.rotate(ang);
  mm.fillStyle = '#fff'; mm.strokeStyle = '#000'; mm.lineWidth = 1.5;
  mm.beginPath(); mm.moveTo(8, 0); mm.lineTo(-5, 5.5); mm.lineTo(-2, 0); mm.lineTo(-5, -5.5); mm.closePath(); mm.fill(); mm.stroke();
  mm.restore();
}

// ---------- pause map ----------
// Zoom bands in pixels per metre. Far out: IOWA / ILLINOIS and the river; mid: town names over soft tinted town limits;
// in: neighbourhood names and borders; closest: street names and every place. Each fades over a 1.7x zoom band.
const Z = { city: 0.035, t1: 0.1, hood: 0.2, t2: 0.35, street: 0.9, max: 3 };
const TIER_S = [0, Z.t1, Z.t2];
const fade = (s, at) => Math.max(0, Math.min(1, Math.log(s / at) / Math.log(1.7) + 0.5));
// view: centre + pixels per metre; ts/za = zoom target and the world point kept under the cursor while easing there.
// w/h = the canvas's CSS size; off = blip types switched off in the legend, hl = the type whose legend row is hovered
const big = { cx: 0, cz: 0, s: 0, ts: 0, za: null, fit: 0, w: el.bigmap.width, h: el.bigmap.height, last: null, drag: null, moved: false, off: loadOff(), hl: null, keys: new Set(), raf: 0, t: 0, shown: [] };
// the types switched off on the pause map (legend rows, the filter chips in src/mapfilter.js), kept in this browser
function loadOff() { try { const a = JSON.parse(localStorage.getItem('tat-map-off') || '[]'); return new Set(Array.isArray(a) ? a.filter((t) => typeof t === 'string') : []); } catch { return new Set(); } }
function saveOff() { try { localStorage.setItem('tat-map-off', JSON.stringify([...big.off])); } catch { /* private window */ } }
// players' blips: their names show from further out than places', and get their spot first (review UIX-IDEA-3)
const PEOPLE_T = new Set(['player', 'crew', 'rival', 'bounty']);
const bm = el.bigmap.getContext('2d');
// towns, counties, states, neighbourhoods and the river label, built once from the region index (paths in world metres)
const IOWA_COUNTIES = new Set(['Scott County', 'Clinton County', 'Muscatine County', 'Cedar County']);
let regions = null;
function regionData() {
  if (regions) return regions;
  const I = W.D.index;
  const pathOf = (rings) => { const p = new Path2D(); for (const r of rings) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); } return p; };
  const centre = (rings) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [(x0 + x1) / 2, (z0 + z1) / 2]; };
  const circle = (x, z, r) => { const p = new Path2D(); p.arc(x, z, r, 0, Math.PI * 2); return p; };
  const counties = (I.counties || []).filter((c) => c.rings?.length).map((c) => { const [x, z] = centre(c.rings); return { path: pathOf(c.rings), x, z, iowa: IOWA_COUNTIES.has(c.name) }; });
  const states = [];
  for (const [name, iowa] of [['IOWA', true], ['ILLINOIS', false]]) {
    const cs = counties.filter((c) => c.iowa === iowa);
    if (cs.length) states.push({ name, x: cs.reduce((a, c) => a + c.x, 0) / cs.length, z: cs.reduce((a, c) => a + c.z, 0) / cs.length });
  }
  const towns = (I.towns || []).map((t, i) => ({ name: t.name, place: t.place, x: t.x, z: t.z, hue: Math.round((i * 137.5) % 360), path: t.rings?.length ? pathOf(t.rings) : null }));
  const hoods = (I.hoods || []).map((h) => ({ name: h.name, x: h.x, z: h.z, path: h.rings?.length ? pathOf(h.rings) : circle(h.x, h.z, h.r || 500) }));
  let river = null;
  const R = I.river;
  if (R?.length > 8) {
    const n = R.length / 2, i = Math.floor(n / 2) * 2, a = Math.max(0, i - 20), b = Math.min(R.length - 2, i + 20);
    let ang = Math.atan2(R[b + 1] - R[a + 1], R[b] - R[a]);
    if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
    river = { x: R[i], z: R[i + 1], ang };
  }
  return (regions = { counties, states, towns, hoods, river });
}
// world-space layers under the roads: tinted town limits, dashed county lines, neighbourhood borders
function drawRegions(g, s) {
  const R = regionData();
  const tint = fade(s, Z.city) * (1 - 0.7 * fade(s, Z.street));
  if (tint > 0.02) {
    g.lineWidth = 1.5 / s;
    for (const t of R.towns) if (t.path) {
      g.fillStyle = `hsla(${t.hue},60%,62%,${(0.14 * tint).toFixed(3)})`; g.fill(t.path, 'evenodd');
      g.strokeStyle = `hsla(${t.hue},60%,72%,${(0.5 * tint).toFixed(3)})`; g.stroke(t.path);
    }
  }
  const ca = 1 - fade(s, Z.street);
  if (ca > 0.02) { g.setLineDash([8 / s, 6 / s]); g.lineWidth = 1.2 / s; g.strokeStyle = `rgba(255,255,255,${(0.25 * ca).toFixed(3)})`; for (const c of R.counties) g.stroke(c.path); }
  const ha = fade(s, Z.hood);
  if (ha > 0.02) { g.setLineDash([4 / s, 4 / s]); g.lineWidth = 1.2 / s; g.strokeStyle = `rgba(255,255,255,${(0.4 * ha).toFixed(3)})`; for (const h of R.hoods) g.stroke(h.path); }
  g.setLineDash([]);
}
// screen-space labels; free(box) reserves a rectangle and says no if it would overlap one already placed
function regionLabels(g, P, s, Wd, Ht, free) {
  const R = regionData();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(20,24,28,.85)';
  const label = (text, wx, wz, font, color, a, spacing = '0px', ang = 0) => {
    if (a < 0.05) return;
    const [x, y] = P(wx, wz);
    if (x < -150 || y < -40 || x > Wd + 150 || y > Ht + 40) return;
    g.font = font; g.letterSpacing = spacing;
    const w = g.measureText(text).width, h = parseInt(font.match(/(\d+)px/)[1], 10), c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
    const hw = (w * c + h * sn) / 2 + 3, hh = (w * sn + h * c) / 2;
    if (free([x - hw, y - hh, x + hw, y + hh])) {
      g.save(); g.globalAlpha = a; g.fillStyle = color; g.translate(x, y); g.rotate(ang);
      g.strokeText(text, 0, 1); g.fillText(text, 0, 1); g.restore();
    }
    g.letterSpacing = '0px';
  };
  const far = 1 - fade(s, Z.city * 2.5);
  for (const st of R.states) label(st.name, st.x, st.z, `700 34px ${MAP_FONT}`, 'rgba(255,255,255,.6)', far, '10px');
  if (R.river) label('MISSISSIPPI RIVER', R.river.x, R.river.z, `italic 600 16px ${MAP_FONT}`, '#b9cddd', 1 - fade(s, Z.hood), '3px', R.river.ang);
  const out = 1 - fade(s, Z.street * 1.5);
  for (const t of R.towns) {
    const big_ = t.place === 'city', at = big_ ? Z.city * 0.8 : t.place === 'town' ? Z.city * 1.4 : t.place === 'village' ? Z.t1 : Z.hood;
    const font = big_ ? `700 21px ${MAP_FONT}` : t.place === 'town' ? `600 18px ${MAP_FONT}` : t.place === 'village' ? `600 16px ${MAP_FONT}` : `500 14px ${MAP_FONT}`;
    label(big_ ? t.name.toUpperCase() : t.name, t.x, t.z, font, '#fff', fade(s, at) * out, big_ ? '2px' : '0px');
  }
  for (const h of R.hoods) label(h.name, h.x, h.z, `italic 500 15px ${MAP_FONT}`, '#e6ecf2', fade(s, Z.hood) * (1 - 0.4 * fade(s, Z.street)));
}
// street names along the longest straight bit of each named street, one label per name per ~260 px
const nameW = new Map();
function streetLabels(g, P, s, Wd, Ht, free) {
  const a = fade(s, Z.street);
  if (a < 0.05) return;
  g.font = `500 13px ${MAP_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(20,24,28,.85)'; g.fillStyle = '#e8edf2'; g.globalAlpha = a;
  const placed = new Map();
  let n = 0;
  for (const id of W.edgesNear(big.cx, big.cz, Math.hypot(Wd, Ht) / s * 0.55)) {
    const e = W.G.edges[id];
    if (!e.name || e.cls === 'service' || n > 90) continue;
    let w = nameW.get(e.name); if (w === undefined) { w = g.measureText(e.name).width; nameW.set(e.name, w); }
    const pts = e.pts;
    let best = 0, bi = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) { const l = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]); if (l > best) { best = l; bi = i; } }
    if (best * s < w + 12) continue;
    const [x, y] = P((pts[bi] + pts[bi + 2]) / 2, (pts[bi + 1] + pts[bi + 3]) / 2);
    if (x < 0 || y < 0 || x > Wd || y > Ht) continue;
    const prev = placed.get(e.name);
    if (prev && prev.some(([px, py]) => Math.hypot(px - x, py - y) < 260)) continue;
    let ang = Math.atan2(pts[bi + 3] - pts[bi + 1], pts[bi + 2] - pts[bi]);
    if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
    const c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang)), hw = (w * c + 13 * sn) / 2 + 2, hh = (w * sn + 13 * c) / 2;
    if (!free([x - hw, y - hh, x + hw, y + hh])) continue;
    (prev || placed.set(e.name, []).get(e.name)).push([x, y]); n++;
    g.save(); g.translate(x, y); g.rotate(ang); g.strokeText(e.name, 0, 1); g.fillText(e.name, 0, 1); g.restore();
  }
  g.globalAlpha = 1;
}
export function drawBigMap(me, blips, waypoint, route) {
  big.last = [me, blips, waypoint, route];
  if (turfTab) { const on = turfOn(); turfTab.hidden = !on; if (!on) big.turf = false; } // (the TURF view: online only)
  // match the buffer to the on-screen size (sharp on hi-dpi); a hidden tab keeps the last size
  const r = el.bigmap.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
  if (r.width && r.height) {
    big.w = r.width; big.h = r.height;
    const bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
    if (el.bigmap.width !== bw || el.bigmap.height !== bh) { el.bigmap.width = bw; el.bigmap.height = bh; }
  }
  const Wd = big.w, Ht = big.h;
  big.fit = Math.min(Wd / (maxX - minX), Ht / (maxZ - minZ));
  if (!big.s) { big.s = big.ts = Math.min(Z.max, Math.max(big.fit * 2.2, 0.12)); big.cx = me.x; big.cz = me.z; }
  const s = big.s;
  // keep the view on the map: past its edge there is no data (that showed as a blank strip)
  const keep = (c, lo, hi, half) => (hi - lo <= half * 2 ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, c)));
  big.cx = keep(big.cx, minX, maxX, Wd / 2 / s); big.cz = keep(big.cz, minZ, maxZ, Ht / 2 / s);
  bm.setTransform(el.bigmap.width / Wd, 0, 0, el.bigmap.height / Ht, 0, 0);
  bm.save();
  bm.fillStyle = MAP_COLORS.offmap; bm.fillRect(0, 0, Wd, Ht);
  bm.translate(Wd / 2, Ht / 2); bm.scale(s, s); bm.translate(-big.cx, -big.cz);
  if (base) { bm.imageSmoothingEnabled = true; bm.drawImage(base, minX, minZ, base.width / BASE_S, base.height / BASE_S); }
  drawRegions(bm, s);
  if (s > 0.45) drawVectors(bm, big.cx, big.cz, Math.hypot(Wd, Ht) / s * 0.55, s);
  drawTurfs(bm, 2 / s);
  drawSearch(bm, 2 / s);
  drawRoute(bm, route, s);
  bm.restore();
  const P = (x, z) => [Wd / 2 + (x - big.cx) * s, Ht / 2 + (z - big.cz) * s];
  const boxes = [], free = (b) => { if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; boxes.push(b); return true; };
  drawCrewTurf(bm, s, P, free); // (crew turf, when the TURF view is on)
  // blips by tier (further out only the important ones); minor underneath; hovering a legend row shows that type at any zoom
  const shown = [];
  for (const b of blips) {
    if (b.type && big.off.has(b.type)) continue;
    const T = BLIP_TYPES[b.type], tier = b.tier ?? T?.tier ?? 0, hl = !!big.hl && b.type === big.hl;
    if (!hl && s < TIER_S[tier]) continue;
    const [x, y] = P(b.x, b.z);
    if (x < -20 || y < -20 || x > Wd + 20 || y > Ht + 20) continue;
    shown.push({ b, x, y, r: (tier === 0 ? 7.5 : s > Z.street ? 6.5 : 5) * (hl ? 1.35 : 1), imp: tier === 0, hl });
  }
  shown.sort((a, b) => a.hl - b.hl || a.imp - b.imp);
  big.shown = shown;
  for (const d of shown) { bm.globalAlpha = big.hl && !d.hl ? 0.3 : 1; drawBlip(bm, d.b, d.x, d.y, d.r); }
  bm.globalAlpha = 1;
  regionLabels(bm, P, s, Wd, Ht, free); // (over the blips, so a town name in a cluster of shops still reads)
  // the legend lists what's on the map (plus anything switched off, so it can be switched back on)
  const seen = new Set(shown.map((d) => d.b.type));
  if (waypoint) seen.add('waypoint');
  for (const [type, li] of legendRows) li.hidden = !seen.has(type) && !big.off.has(type);
  // names: hovered type first, then important ones, minor places only close in; skip any that would overlap
  bm.font = `600 15px ${MAP_FONT}`; bm.textAlign = 'left'; bm.textBaseline = 'middle'; bm.lineWidth = 3; bm.strokeStyle = 'rgba(0,0,0,.8)'; bm.fillStyle = '#fff';
  for (const { b, x, y, r: rr, hl } of shown) { // (players first, in their own colour, from mid zoom)
    if (!b.name || !PEOPLE_T.has(b.type) || big.hl && !hl || !hl && s < Z.t1) continue;
    const bx = x + rr + 5, w = bm.measureText(b.name).width;
    if (!free([bx - 2, y - 9, bx + w + 2, y + 9])) continue;
    bm.fillStyle = b.tint || BLIP_TYPES[b.type]?.color || '#fff';
    bm.strokeText(b.name, bx, y + 1); bm.fillText(b.name, bx, y + 1);
  }
  bm.fillStyle = '#fff';
  for (let i = shown.length - 1; i >= 0; i--) {
    const { b, x, y, r: rr, imp, hl } = shown[i];
    if (!b.name || PEOPLE_T.has(b.type) || big.hl && !hl || !hl && s < (imp ? Z.hood : Z.street)) continue;
    const bx = x + rr + 5, w = bm.measureText(b.name).width;
    if (!free([bx - 2, y - 9, bx + w + 2, y + 9])) continue;
    bm.strokeText(b.name, bx, y + 1); bm.fillText(b.name, bx, y + 1);
  }
  streetLabels(bm, P, s, Wd, Ht, free);
  if (waypoint && !big.off.has('waypoint')) { const [x, y] = P(waypoint.x, waypoint.z); drawBlip(bm, { type: 'waypoint' }, x, y, 8 * (big.hl === 'waypoint' ? 1.35 : 1)); }
  const [px, py] = P(me.x, me.z);
  bm.save(); bm.translate(px, py); bm.rotate(Math.atan2(Math.cos(me.h), Math.sin(me.h)));
  bm.fillStyle = '#fff'; bm.strokeStyle = '#000'; bm.lineWidth = 2;
  bm.beginPath(); bm.moveTo(12, 0); bm.lineTo(-8, 8); bm.lineTo(-4, 0); bm.lineTo(-8, -8); bm.closePath(); bm.fill(); bm.stroke();
  bm.restore();
  bm.font = `500 13px ${MAP_FONT}`; bm.textAlign = 'right'; bm.fillStyle = 'rgba(255,255,255,.7)';
  bm.fillText('Map data © OpenStreetMap contributors', Wd - 10, Ht - 12);
}
// The main menu's start picker (src/startmap.js): the same overview (land, river, roads, county lines) on its own canvas,
// the towns you can start in outlined, the chosen one lit up, and their names. Returns the projection, world -> CSS px.
// opt: { names: Set of selectable town names, hl: the chosen town (or null), all: every selectable town lit (Random) }
export function drawPickMap(cv, cx, cz, s, opt) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), Wd = r.width, Ht = r.height;
  const P = (x, z) => [Wd / 2 + (x - cx) * s, Ht / 2 + (z - cz) * s];
  if (!Wd || !Ht) return P;
  const bw = Math.round(Wd * dpr), bh = Math.round(Ht * dpr);
  if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = MAP_COLORS.offmap; g.fillRect(0, 0, Wd, Ht);
  const R = regionData();
  g.save(); g.translate(Wd / 2, Ht / 2); g.scale(s, s); g.translate(-cx, -cz);
  if (base) { g.imageSmoothingEnabled = true; g.drawImage(base, minX, minZ, base.width / BASE_S, base.height / BASE_S); }
  g.setLineDash([6 / s, 5 / s]); g.lineWidth = 1 / s; g.strokeStyle = 'rgba(255,255,255,.22)'; for (const c of R.counties) g.stroke(c.path);
  g.setLineDash([]);
  for (const t of R.towns) {
    if (!t.path || !opt.names.has(t.name)) continue;
    const on = t.name === opt.hl, lit = on || opt.all;
    g.fillStyle = on ? 'rgba(159,192,138,.42)' : lit ? 'rgba(159,192,138,.2)' : 'rgba(255,255,255,.07)'; g.fill(t.path, 'evenodd');
    g.lineWidth = (on ? 2.5 : 1.2) / s; g.strokeStyle = on ? '#cfe8bf' : lit ? 'rgba(207,232,191,.6)' : 'rgba(255,255,255,.32)'; g.stroke(t.path);
  }
  g.restore();
  // names: the chosen town first (always shown), then the rest, each above, below, right or left of its pin, wherever
  // it doesn't cover another name or pin (else left out: the list beside the map has them all)
  const boxes = [], free = (b) => { if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; boxes.push(b); return true; };
  const towns = R.towns.filter((t) => opt.names.has(t.name)).sort((a, b) => (b.name === opt.hl) - (a.name === opt.hl));
  for (const t of towns) { const [x, y] = P(t.x, t.z); boxes.push([x - 8, y - 8, x + 8, y + 8]); }
  if (opt.last) { const [x, y] = P(opt.last.x, opt.last.z); boxes.push([x - 9, y - 9, x + 9, y + 9]); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const label = (text, wx, wz, font, color, offs = [[0, 0]], spacing = '0px', ang = 0, force = false) => {
    const [x0, y0] = P(wx, wz);
    g.font = font; g.letterSpacing = spacing;
    const w = g.measureText(text).width, h = parseInt(font.match(/(\d+)px/)[1], 10), c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
    const hw = (w * c + h * sn) / 2 + 3, hh = (w * sn + h * c) / 2 + 1;
    const spots = offs.map(([ox, oy]) => [x0 + (ox ? Math.sign(ox) * (Math.abs(ox) + hw) : 0), y0 + oy]).filter(([x, y]) => x - hw >= 0 && x + hw <= Wd && y - hh >= 0 && y + hh <= Ht);
    let at = spots.find(([x, y]) => free([x - hw, y - hh, x + hw, y + hh]));
    if (!at && force && spots.length) { at = spots[0]; boxes.push([at[0] - hw, at[1] - hh, at[0] + hw, at[1] + hh]); } // (the chosen town's name always shows)
    if (at) {
      g.save(); g.translate(at[0], at[1]); g.rotate(ang); g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = color;
      g.strokeText(text, 0, 1); g.fillText(text, 0, 1); g.restore();
    }
    g.letterSpacing = '0px';
  };
  for (const t of towns) {
    const on = t.name === opt.hl, size = Math.round(Math.max(12, Math.min(16, Wd / 60))) + (on ? 3 : 0), d = size * 0.5 + 11;
    label(t.name.toUpperCase(), t.x, t.z, `700 ${size}px ${MAP_FONT}`, on ? '#fff' : 'rgba(255,255,255,.88)', [[0, -d], [0, d], [12, 0], [-12, 0]], '1px', 0, on);
  }
  for (const st of R.states) label(st.name, st.x, st.z, `700 ${Math.round(Math.max(18, Math.min(30, Wd / 30)))}px ${MAP_FONT}`, 'rgba(255,255,255,.42)', [[0, 0]], '8px');
  if (R.river) label('MISSISSIPPI RIVER', R.river.x, R.river.z, `italic 600 14px ${MAP_FONT}`, '#b9cddd', [[0, 0]], '3px', R.river.ang);
  g.letterSpacing = '0px'; g.font = `500 12px ${MAP_FONT}`; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.6)';
  g.fillText('© OpenStreetMap contributors', Wd - 8, Ht - 9);
  return P;
}
const canvasPt = (ev) => { const r = el.bigmap.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
export function bigMapToWorld(ev) {
  const [x, y] = canvasPt(ev);
  return { x: big.cx + (x - big.w / 2) / big.s, z: big.cz + (y - big.h / 2) / big.s };
}
export const bigMapDragged = () => big.moved;
export const mapActive = () => !el.pause.hidden && !el.bigmap.closest('[data-panel]').hidden;
const redraw = () => big.last && drawBigMap(...big.last);
addEventListener('resize', () => { if (!el.pause.hidden) redraw(); });
// Smooth zoom and key panning: frames run only while something moves; at rest the map is drawn once per change.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const PAN = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function tick(now) {
  big.raf = 0;
  if (!mapActive()) { big.keys.clear(); big.za = null; big.s = big.ts || big.s; big.t = 0; return; }
  const dt = big.t ? Math.min(0.05, (now - big.t) / 1000) : 1 / 60; big.t = now;
  let moving = false;
  const gap = Math.log((big.ts || big.s) / big.s);
  if (Math.abs(gap) > 0.003 && !reduceMotion.matches) { big.s *= Math.exp(gap * (1 - Math.exp(-dt * 12))); moving = true; } else big.s = big.ts || big.s;
  if (big.za) { big.cx = big.za.wx - (big.za.sx - big.w / 2) / big.s; big.cz = big.za.wz - (big.za.sy - big.h / 2) / big.s; if (!moving) big.za = null; }
  let kx = 0, kz = 0;
  for (const c of big.keys) { kx += PAN[c][0]; kz += PAN[c][1]; }
  if (kx || kz) { const l = Math.hypot(kx, kz) || 1; big.cx += (kx / l) * 650 * dt / big.s; big.cz += (kz / l) * 650 * dt / big.s; moving = true; }
  redraw();
  if (moving) big.raf = requestAnimationFrame(tick); else big.t = 0;
}
const kick = () => { if (!big.raf) { big.t = 0; big.raf = requestAnimationFrame(tick); } };
function zoomAt(ev, f) {
  if (!big.s) return;
  const [x, y] = canvasPt(ev), p = bigMapToWorld(ev);
  big.ts = Math.max(big.fit * 0.9, Math.min(Z.max, (big.ts || big.s) * f));
  big.za = { wx: p.x, wz: p.z, sx: x, sy: y };
  kick();
}
// legend: a small tab on the map's edge (or L) slides it in over the right side; closed by default
const legend = $('mapLegend'), legendTab = $('mapLegendTab'), legendRows = new Map(); // (type -> its row; fixed rows always show)
function toggleLegend(open = !legend.classList.contains('open')) { legend.classList.toggle('open', open); legend.inert = !open; legendTab.setAttribute('aria-expanded', String(open)); }
legend.inert = true;
legendTab.addEventListener('click', () => toggleLegend());
const turfTab = $('mapTurfTab');
function toggleTurf(on = !big.turf) { if (!turfOn()) on = false; big.turf = on; turfTab?.setAttribute('aria-pressed', String(on)); redraw(); }
turfTab?.addEventListener('click', () => toggleTurf());
const ZOOM_KEYS = { Equal: 1.4, NumpadAdd: 1.4, PageUp: 1.4, Minus: 1 / 1.4, NumpadSubtract: 1 / 1.4, PageDown: 1 / 1.4 };
addEventListener('keydown', (e) => {
  if (!mapActive() || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  // (this listener runs before main.js's pause keys: Esc with the legend out only closes the legend)
  if (e.key === 'Escape' && legend.classList.contains('open')) { e.preventDefault(); e.stopImmediatePropagation(); toggleLegend(false); return; }
  if (ZOOM_KEYS[e.code]) { e.preventDefault(); const r = el.bigmap.getBoundingClientRect(); zoomAt({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, ZOOM_KEYS[e.code]); return; }
  if (PAN[e.code]) { e.preventDefault(); big.keys.add(e.code); big.za = null; kick(); }
  else if (e.code === 'KeyL' && !e.repeat) toggleLegend();
  else if (e.code === 'KeyT' && !e.repeat && turfOn()) toggleTurf();
});
addEventListener('keyup', (e) => { big.keys.delete(e.code); });
addEventListener('blur', () => { big.keys.clear(); });
// legend rows: one per blip type with its icon; click toggles the type, hover highlights it
{
  const ul = legend.querySelector('ul'), dpr = Math.min(devicePixelRatio || 1, 2);
  for (const [type, T] of Object.entries(BLIP_TYPES)) {
    const li = document.createElement('li'), row = document.createElement(T.fixed ? 'div' : 'button'), ic = document.createElement('canvas');
    if (!T.fixed) legendRows.set(type, li);
    ic.width = ic.height = 22 * dpr; const g = ic.getContext('2d'); g.scale(dpr, dpr); drawBlip(g, { type }, 11, 11, 9);
    row.append(ic, T.name); li.append(row); ul.append(li);
    if (T.fixed) continue;
    row.setAttribute('aria-pressed', String(!big.off.has(type)));
    row.addEventListener('click', () => { const on = big.off.has(type); big.off[on ? 'delete' : 'add'](type); row.setAttribute('aria-pressed', String(on)); saveOff(); redraw(); offTaps.forEach((f) => f()); });
    row.addEventListener('mouseenter', () => { big.hl = type; redraw(); });
    row.addEventListener('mouseleave', () => { big.hl = null; redraw(); });
  }
}
// for src/mapfilter.js: the switched-off types, set them all at once, the blip under the mouse
const offTaps = [];
export const mapOff = () => new Set(big.off);
export const onMapOff = (f) => { offTaps.push(f); };
export function setMapOff(types) {
  big.off.clear(); for (const t of types) if (BLIP_TYPES[t] && !BLIP_TYPES[t].fixed) big.off.add(t);
  for (const [type, li] of legendRows) li.firstChild?.setAttribute('aria-pressed', String(!big.off.has(type)));
  saveOff(); redraw();
}
// the named blip nearest the mouse (within 12 px) as drawn last: { b, x, y, dist: metres from you } or null
export function mapPick(ev) {
  const [mx, my] = canvasPt(ev);
  let best = null, bd = 144;
  for (const d of big.shown) { const q = (d.x - mx) ** 2 + (d.y - my) ** 2; if (q < bd && d.b.name) { bd = q; best = d; } }
  const me = big.last?.[0];
  return best && { b: best.b, x: best.x, y: best.y, dist: me ? Math.hypot(best.b.x - me.x, best.b.z - me.z) : 0 };
}
// area and street under the cursor, bottom-left of the map
const mapLoc = $('mapLoc');
el.bigmap.addEventListener('mousemove', (ev) => { const p = bigMapToWorld(ev), [area, street] = W.areaAt(p.x, p.z); mapLoc.textContent = street ? `${area} · ${street}` : area; mapLoc.hidden = !area; });
el.bigmap.addEventListener('mouseleave', () => { mapLoc.hidden = true; });
el.bigmap.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1);
  zoomAt(ev, Math.exp(-Math.max(-150, Math.min(150, dy)) * 0.0035));
}, { passive: false });
el.bigmap.addEventListener('dblclick', (ev) => zoomAt(ev, 2.4));
// drag to pan (pointer events, so a finger works too)
el.bigmap.addEventListener('pointerdown', (ev) => { big.drag = canvasPt(ev); big.moved = false; big.za = null; });
addEventListener('pointermove', (ev) => {
  if (!big.drag) return;
  const [x, y] = canvasPt(ev), dx = x - big.drag[0], dy = y - big.drag[1];
  if (Math.abs(dx) + Math.abs(dy) > 4) big.moved = true;
  if (!big.moved) return;
  big.cx -= dx / big.s; big.cz -= dy / big.s; big.drag = [x, y]; redraw();
});
addEventListener('pointerup', () => { big.drag = null; });
addEventListener('pointercancel', () => { big.drag = null; });
