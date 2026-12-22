// The main menu: Play (the Story Mode / Online chooser, then the start map), Profile, Online, Character (the creator and
// the account), Settings, Updates, Credits, the header, the newswire and the backdrop pictures. What it needs of main.js
// comes in through initMenu: constants and functions by name, main.js variables through the ctx's getters and setters
// (C.profile). Starting a game (startGame) stays in main.js.
import * as W from '../world.js';
import { DAY_SECONDS, weatherAt, msToHour } from '../daynight.js';
import { createStartMap } from '../startmap.js';
import { initAccount } from '../account.js';
import * as proPanel from '../profile.js';
import * as friends from '../friends.js';
import * as meet from '../meetup.js';
import { UPDATES } from '../updates.js';
import * as fx from '../fx.js';
import * as ui from '../ui.js';
import { net, sendReport, account, accountsOn, setLook as netSetLook, saveProfile } from '../net.js';
import { eco } from '../economy.js';
import * as garage from '../garage.js';
import * as property from '../property.js';
import { STORY, switchMode } from '../story/mode.js';
import * as crews from '../crews.js';
import { openConsole } from '../admin.js';

let C, scene, camera, loader, loading, playBtn, spawnFor, newbie, firstId, me, netStatus, setMyName, welcome, welcomed,
  firstLaunch, connecting, startGame, refreshOnline, kickNote;
export let acct, startMap, modePick; // the account part of the Character panel, the start map, Play's first screen
const storyBtn = document.getElementById('storyBtn');
// Story Mode was locked behind the debug code in Settings while it was built (Dain, 2026-12-13); it's out for everyone
// as a beta now (Dain, 2026-12-15: STORY_OUT). Set it false to lock it again (the code then unlocks one browser).
const STORY_OUT = true;
const DEV_KEY = 'tat-dev-story', DEV_HASH = -1280850083;
export const storyOpen = () => { if (STORY_OUT) return true; try { return localStorage.getItem(DEV_KEY) === '1'; } catch { return false; } };
const STORY_DESC = storyBtn.dataset.open; // index.html ships the locked look, so a stale cached script still shows SOON
export const mdStory = document.getElementById('mdStory'), mdOnline = document.getElementById('mdOnline');
function lockStory() {
  mdStory.classList.toggle('soon', !STORY && !storyOpen());
  if (STORY) return;
  const open = storyOpen();
  storyBtn.classList.toggle('soon', !open);
  storyBtn.innerHTML = open ? 'Story Mode' : 'Story Mode <small>Soon</small>'; // (the menu's small tag, like Online's SOLO)
  storyBtn.dataset.desc = open ? STORY_DESC : "Coming soon: Flynn Arnett's story, played alone, with its own missions and money.";
}
export let mmItems = []; // (the rows on the list: initMenu)
const mmPanel = document.getElementById('mmPanel');
const mmHi = document.querySelector('.mmHi'), mmDesc = document.querySelector('.mmDesc');
export const stillMotion = matchMedia('(prefers-reduced-motion: reduce)');
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }; // restart a CSS animation
const borrowed = []; // the pause menu lends its Settings and Controls panels; they go back when you start
export let mmOpen = null;
let mmCloseT = 0;
function giveBack() { clearTimeout(mmCloseT); if (!STORY) proPanel.hide(); for (const b of borrowed.splice(0)) b.home.append(b.el); mmPanel.querySelector('.mmBody').replaceChildren(); }
// what each menu panel shows: [tab name, the element whose children it borrows] (two or more: tabs along the top)
const MM_PANELS = {
  profile: [['Stats', 'mmProStats'], ['Friends', 'mmProFriends'], ['Messages', 'mmProMsgs']], // (src/profile.js draws them)
  online: [['Online', 'mmOnline']],
  character: [['Character', 'mmCharacter']],
  settings: [['Settings', '[data-panel="settings"]'], ['Controls', '[data-panel="controls"]']],
  credits: [['Credits', 'mmCredits']],
};
const mmEl = (q) => (q.startsWith('[') ? document.querySelector(q) : document.getElementById(q));
// now: skip the slide-out (Play needs the pause panels home straight away)
export function mmShow(which, now = false) {
  if (which === mmOpen && !now) return;
  const was = mmOpen; mmOpen = which;
  ui.el.menu.classList.toggle('panelOpen', !!which);
  if (!which) {
    if (now || !was) { giveBack(); mmPanel.hidden = true; mmPanel.classList.remove('closing'); return; }
    mmPanel.classList.add('closing'); // slide out, then hand the borrowed panels back
    clearTimeout(mmCloseT); mmCloseT = setTimeout(() => { giveBack(); mmPanel.hidden = true; mmPanel.classList.remove('closing'); }, 200);
    return;
  }
  giveBack();
  if (which === 'character') acct.show();
  if (which === 'profile') setTimeout(() => proPanel.show(), 0); // (after the borrowed panes are in)
  mmPanel.querySelector('h2').textContent = which === 'online' ? 'Players & chat' : which;
  const body = mmPanel.querySelector('.mmBody'), parts = MM_PANELS[which];
  const tabs = document.createElement('div'); tabs.className = 'acTabs mmTabs'; tabs.setAttribute('role', 'tablist');
  parts.forEach(([name, q], k) => {
    const src = mmEl(q), box = document.createElement('div'); box.hidden = k > 0;
    for (const el of [...src.children]) { borrowed.push({ el, home: src }); box.append(el); }
    if (parts.length > 1) {
      const t = document.createElement('button'); t.type = 'button'; t.role = 'tab'; t.textContent = name; t.classList.toggle('on', !k); t.setAttribute('aria-selected', String(!k));
      t.addEventListener('click', () => {
        if (t.classList.contains('on')) return;
        fx.soundUi('click');
        [...tabs.children].forEach((b, j) => { b.classList.toggle('on', j === k); b.setAttribute('aria-selected', String(j === k)); });
        [...body.children].slice(1).forEach((b, j) => { b.hidden = j !== k; });
        body.scrollTop = 0; mmPanel.scrollTop = 0; replay(box, 'swap');
      });
      tabs.append(t);
    }
    body.append(box);
  });
  if (parts.length > 1) body.prepend(tabs);
  body.scrollTop = 0; mmPanel.scrollTop = 0;
  const opening = mmPanel.hidden || mmPanel.classList.contains('closing');
  mmPanel.classList.remove('closing'); mmPanel.hidden = false;
  { const top = mmPanel.getBoundingClientRect().top, bar = document.querySelector('.mmBot'); // the panel may run down to just above the bottom bar
    const floor = bar ? bar.getBoundingClientRect().top : innerHeight; mmPanel.style.setProperty('--pmax', Math.max(200, floor - top - 16) + 'px'); }
  if (!opening) replay(mmPanel, 'swap'); // a cross-fade between panels (a fresh one slides in by itself)
}
// the white bar glides to the selected row
function placeHi(snap) {
  const b = mmItems[mmIndex()];
  if (!b || !b.offsetHeight) return;
  mmHi.classList.toggle('snap', !!snap);
  mmHi.style.height = b.offsetHeight + 'px'; mmHi.style.transform = `translateY(${b.offsetTop}px)`;
  if (snap) requestAnimationFrame(() => mmHi.classList.remove('snap'));
}
export const mmIndex = () => Math.max(0, mmItems.findIndex((b) => b.classList.contains('on')));
let mmQuiet = true; // no tick for the menu's own focus moves (boot, after the name prompt)
// moving the highlight (hover, arrows) never opens anything; a panel opens only when you click or press Enter
function mmSelect(i) {
  const b = mmItems[i], changed = !b.classList.contains('on');
  mmItems.forEach((x, k) => x.classList.toggle('on', k === i));
  if (changed) { placeHi(); if (!mmQuiet) fx.soundUi('click'); mmDesc.textContent = b.dataset.desc || ''; replay(mmDesc, 'swap'); }
  mmQuiet = false;
}
// clicking a row: open its panel with a wipe (click the open one again to close it)
function mmPress(i) {
  const b = mmItems[i], want = b.dataset.mm || null;
  mmSelect(i);
  if (!want) return;
  if (mmOpen === want) { fx.soundUi('back'); mmShow(null); return; }
  fx.soundUi('confirm'); replay(b, 'press');
  if (mmOpen) { mmShow(null, true); }
  mmShow(want);
}
const mmSideBySide = matchMedia('(min-width: 821px) and (min-height: 521px)'); // stacked layout: hover must not swap the panel while the mouse heads down to it
// the header: you, your cash and who's on
const mmMe = { name: document.getElementById('mmMeName'), cash: document.getElementById('mmMeCash'), net: document.getElementById('mmMeNet') };
function mmHeader() {
  if (ui.el.menu.hidden) return;
  mmMe.name.textContent = me.name || C.storedName || '';
  const cash = C.profile && Number.isFinite(C.profile.cash) ? C.profile.cash : eco.cash;
  mmMe.cash.textContent = '$' + Math.round(cash).toLocaleString('en-US');
  const n = Object.values(net.players).filter(Boolean).length;
  mmMe.net.classList.toggle('on', !!net.online);
  mmMe.net.querySelector('em').textContent = net.online ? `${n} online` : STORY ? 'Story' : 'Solo';
}
// the bottom bar's newswire: made-up local headlines (no tips, no keys)
const NEWS = [
  'I-74 bridge arches voted "most photographed thing in Bettendorf" for the ninth year running',
  'Tim Arnett denies running for mayor; yard signs appear overnight anyway',
  'Moline reminds everyone, again, that it is pronounced Mo-LEEN',
  'Channel Cat water taxi adds a cupholder, ridership expected to double',
  'Arnett Belle insists its paddle wheel is "not just for show"',
  'The Quad Cities, which have more than four cities, add no cities this year',
  'Lock and Dam 15 reports another busy day of going up and down',
  'Rock Island and Davenport still arguing over which side has the better view of the other',
  'Bix runners spotted training up Brady Street hill in January, against all advice',
  'Weather: sunny on the Iowa side, sunny on the Illinois side, both sides deny it',
  'Local man swears he saw a bald eagle at the Arsenal. It was a bald eagle',
  'Skybridge lights change colour again; nobody can agree which one was best',
];
const newsEl = document.getElementById('mmNewsText');
function startNews() {
  const lines = NEWS.slice().sort(() => Math.random() - 0.5);
  if (stillMotion.matches) { let k = 0; newsEl.textContent = lines[0]; setInterval(() => { if (!ui.el.menu.hidden) newsEl.textContent = lines[++k % lines.length]; }, 7000); return; }
  newsEl.textContent = lines.join('   ·   ');
  newsEl.style.setProperty('--dur', Math.round(newsEl.textContent.length / 5.5) + 's'); // ~ 60 px a second
}
// The backdrop: the loading screen's pictures (the same shuffled bag), each slowly panning and zooming (Ken Burns)
// and cross-fading into the next every few seconds. The 3D city isn't drawn behind the menu at all (frame() skips it),
// it only keeps building the streets where you're likely to start.
const mmArt = ui.el.menu.querySelector('.mmArt');
let artN = 0, artAt = 0;
function menuArt(url) {
  url = url || `assets/load/art${window.tatNextArt() + 1}.jpg`;
  const img = new Image(); img.src = url; img.alt = '';
  img.decode().catch(() => {}).then(() => {
    const sl = document.createElement('div'); sl.className = 'slide';
    // zoom in or out (alternately), drifting toward a random side
    const r = (a) => ((Math.random() * 2 - 1) * a).toFixed(2) + '%', inward = artN++ % 2 === 0, big = 1.15, small = 1.03;
    const v = { '--s0': inward ? small : big, '--s1': inward ? big : small, '--x0': r(1.2), '--y0': r(0.8), '--x1': r(1.6), '--y1': r(1), '--ox': (30 + Math.random() * 40).toFixed(0) + '%', '--oy': (30 + Math.random() * 25).toFixed(0) + '%', '--kd': '14s' };
    for (const [k, x] of Object.entries(v)) img.style.setProperty(k, x);
    sl.append(img); mmArt.append(sl);
    requestAnimationFrame(() => requestAnimationFrame(() => sl.classList.add('on')));
    const old = [...mmArt.children].slice(0, -1);
    setTimeout(() => old.forEach((o) => o.remove()), 2200);
  });
}
// the clock's next moment at `hour` with clear or cloudy weather (the creator's lineup light)
function clearTime(nowMs, hour) {
  const day = DAY_SECONDS * 1000;
  let base = nowMs + msToHour(nowMs, hour);
  for (let n = 0; n < 60 && !['clear', 'cloudy'].includes(weatherAt(base)); n++) base += day;
  return base;
}
// boot: the loading picture stays, the bars close in and the list slides in
export function showMenu() {
  const cur = loader.querySelector('.slides .slide:last-child img'); // carry on from the picture the loading screen is showing
  artAt = performance.now(); menuArt(cur && cur.getAttribute('src'));
  ui.el.menu.hidden = false; ui.el.menu.classList.add('intro'); C.idleStart();
  mmQuiet = true; playBtn.focus({ preventScroll: true }); placeHi(true); mmHeader();
  // the boot intro (index.html #intro) plays over the first menu, then fades into it and the menu runs its own entrance again
  if (window.tatIntro?.on && !introDone) { introDone = true; window.tatIntro.done(() => { const m = ui.el.menu; m.classList.remove('intro'); void m.offsetWidth; m.classList.add('intro'); setTimeout(() => m.classList.remove('intro'), 2200); }); }
  setTimeout(() => { if (C.starting) return; loading(false); fx.setMusic(true); }, 1000); // (once the menu's own picture is in) the beat keeps playing under the menu; not if a game is already loading (a mode switch goes straight on: story mode's pictures once lifted after a second)
  setTimeout(() => ui.el.menu.classList.remove('intro'), 2200);
  if (!modePick.resume()) setTimeout(maybeShowcase, 2600);
}
// ---- Character: the look (the creator, src/creator.js) and the account, in one panel
const charBtn = document.getElementById('charBtn');
// (creator.js loads the first time it's opened; until then a stand-in that's never active)
export let creator = { active: false, update: () => false, at: null };
let creatorP = null, introDone = false; // (introDone: the boot title has played)
const creatorCtx = () => ({ scene, camera, sunDir: () => ({ x: Math.cos((14 / 24 - 0.25) * Math.PI * 2) * 0.9, z: 0.35 }) /* the sun at 14:00 (daynight.js) */, root: document.getElementById('creator'), sound: (n) => fx.soundUi(n), still: stillMotion.matches });
export let creatorClk = 0;
export async function openCreator(title) {
  if (creator.active || ui.el.menu.classList.contains('leaving') || !document.getElementById('namePrompt').hidden) return;
  fx.soundUi('confirm');
  await connecting; // (your saved look is in by then)
  mmShow(null, true);
  creatorClk = clearTime(net.now(), 14); // the lineup in early afternoon light
  ui.el.menu.classList.add('creating'); // the pictures step aside and the 3D lineup is drawn (frame())
  if (!creator.open) await (creatorP ||= import('../creator.js').then((m) => { creator = m.createCreator(creatorCtx()); }));
  const L = await creator.open(me.look, C.menuFocus, title);
  ui.el.menu.classList.remove('creating');
  fx.setAmbient({ hum: 0, rain: 0, waves: 0, crickets: 0, birds: 0, crowd: 0, wind: 0, work: 0, sirens: 0 }); // back to just the music
  if (L) {
    me.look = L; netSetLook(L); // other players see it in the menu list right away
    C.profile = { ...(C.profile || { cash: eco.cash }), look: L, t: net.now() }; if (me.name) C.profile.n = me.name;
    saveProfile(C.profile); // (a guest's anonymous profile, or the account's)
  }
  mmQuiet = true; charBtn.focus({ preventScroll: true }); placeHi(true); // (back on Character, its panel open)
}
// a guest who got past the launch box somehow (it was still loading): the account box again, no Not now
async function needAccount() {
  if (mmOpen) mmShow(null, true);
  welcomed(await welcome.open({ accounts: true, noLater: true, name: C.storedName || me.name, need: 'To play, make an account or sign in. Your money, cars and homes on this computer come with you.' }));
}
const SHOWCASE_ID = () => { const u = UPDATES.find((x) => x.showcase?.length); return u ? u.date + '|' + u.title : '-'; };
// ---- Updates: everything new, newest first (src/updates.js), with a NEW tag until you've looked
const updEl = document.getElementById('mmUpdates'), updatesBtn = document.getElementById('updatesBtn');
// versions compare as numbers (0.7.04 -> 7004); the log used to remember the newest date seen, so an old date
// counts as every update up to it (2026-12-09 = up to 0.7.03, the last one before versions)
const vnum = (v) => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
let seenUpd = ''; try { seenUpd = localStorage.getItem('tat-updates-seen') || ''; } catch { /* private mode */ }
if (seenUpd.includes('-')) seenUpd = seenUpd >= '2026-12-09' ? '0.7.03' : (UPDATES.find((u) => u.date <= seenUpd)?.v || '');
const fmtDay = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
function markUpdates() {
  const fresh = vnum(UPDATES[0].v) > vnum(seenUpd), sm = document.createElement('small'); sm.className = 'mmNew'; sm.textContent = 'New';
  updatesBtn.replaceChildren('Updates', ...(fresh ? [sm] : []));
}
function openUpdates() {
  if (!updEl.hidden) return;
  const list = updEl.querySelector('.updList'); list.replaceChildren();
  for (const u of UPDATES) {
    const sec = document.createElement('section'), h = document.createElement('h3'), d = document.createElement('time'), ul = document.createElement('ul');
    d.dateTime = u.date; d.textContent = `v${u.v} · ${fmtDay(u.date)}`; h.textContent = u.title;
    if (vnum(u.v) > vnum(seenUpd) && (seenUpd || u === UPDATES[0])) { const n = document.createElement('small'); n.className = 'mmNew'; n.textContent = 'New'; h.append(n); }
    for (const t of u.items) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    sec.append(d, h, ul); list.append(sec);
  }
  list.scrollTop = 0;
  seenUpd = UPDATES[0].v; try { localStorage.setItem('tat-updates-seen', seenUpd); } catch { /* ignore */ }
  markUpdates(); fx.soundUi('confirm');
  updEl.hidden = false; ui.el.menu.classList.add('modal');
  setTimeout(() => list.focus({ preventScroll: true }), 0);
}
function closeUpdates() { if (updEl.hidden) return; updEl.hidden = true; ui.el.menu.classList.remove('modal'); fx.soundUi('back'); updatesBtn.focus({ preventScroll: true }); }
// ---- What's new: the newest update with a showcase gets a few big cards, once, the first time a returning player
// sees the menu after it (Dain 2026-12-09: an update showcase, not a tutorial). Brand-new players skip it.
const scEl = document.getElementById('mmShowcase'), SHOWCASE = UPDATES.find((u) => u.showcase?.length) || null;
const scId = SHOWCASE ? SHOWCASE.date + '|' + SHOWCASE.title : '';
let scSeen = ''; try { scSeen = localStorage.getItem('tat-showcase-seen') || ''; } catch { /* private mode */ }
let scAt = 0;
function scDraw(dir = 1) {
  const S = SHOWCASE.showcase, c = S[scAt], card = document.createElement('div'), art = document.createElement('div'), p = document.createElement('p');
  card.className = 'scCard' + (dir < 0 ? ' back' : ''); art.className = 'scArt'; p.className = 'scText';
  if (c.art) { const im = document.createElement('img'); im.src = c.art; im.alt = ''; art.append(im); }
  const n = document.createElement('b'), t = document.createElement('i'); n.textContent = String(scAt + 1).padStart(2, '0'); t.textContent = c.title; art.append(n, t);
  p.textContent = c.text; card.append(art, p);
  scEl.querySelector('.scCards').replaceChildren(card);
  scEl.querySelector('.scDots').replaceChildren(...S.map((_, i) => { const d = document.createElement('i'); if (i === scAt) d.className = 'on'; return d; }));
  scEl.querySelector('.scBack').disabled = scAt === 0;
  scEl.querySelector('.scNext').textContent = scAt === S.length - 1 ? 'Got it' : 'Next';
}
function scGo(d) {
  const n = scAt + d; if (n < 0) return;
  if (n >= SHOWCASE.showcase.length) { closeShowcase(); return; }
  scAt = n; fx.soundUi('click'); scDraw(d);
}
function openShowcase() {
  if (!SHOWCASE || !scEl.hidden || !updEl.hidden) return;
  scAt = 0; scEl.querySelector('#scTitle').textContent = SHOWCASE.title; scDraw();
  scEl.hidden = false; ui.el.menu.classList.add('modal'); fx.soundUi('confirm');
  setTimeout(() => scEl.querySelector('.scNext').focus({ preventScroll: true }), 0);
}
function closeShowcase(toAll) {
  if (scEl.hidden) return;
  scEl.hidden = true; ui.el.menu.classList.remove('modal');
  scSeen = scId; try { localStorage.setItem('tat-showcase-seen', scId); } catch { /* ignore */ }
  if (toAll) openUpdates(); else { fx.soundUi('back'); playBtn.focus({ preventScroll: true }); }
}
function scKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeShowcase(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); scGo(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); scGo(-1); }
}
// shown once the menu has come in, to players who've been on before (an earlier updates visit or a saved name)
function maybeShowcase() {
  if (!SHOWCASE || scSeen === scId || firstLaunch || !(seenUpd || C.storedName)) return; // (a brand-new player: nothing is new to them)
  if (ui.el.menu.hidden || startMap.active || modePick.active || creator.active || mmOpen || !document.getElementById('namePrompt').hidden) return;
  openShowcase();
}
const IOWA_TOWNS = new Set(['Davenport', 'Bettendorf', 'Le Claire']); // the other start towns are across the river, in Illinois
// ---- Play's first screen: Story Mode (left) or Online (right). Left / right or the mouse pick, Enter / click go, Esc back.
// Story Mode stays greyed out until the Settings debug code unlocks it (lockStory). In story mode Online reloads online.
function makeModePick() {
  const el = document.getElementById('mmMode'), cards = [mdStory, mdOnline], M = { active: false, i: 1 };
  const mark = (k, snd) => { if (k !== M.i && snd) fx.soundUi('click'); M.i = k; cards.forEach((c, j) => c.classList.toggle('on', j === k)); };
  function open() {
    lockStory(); refreshOnline(); M.active = true;
    if (M.auto !== undefined) { const k = M.auto; M.auto = undefined; go(k); return; } // (just switched modes: carry on with the pick)
    el.hidden = false; mark(STORY ? 0 : 1); cards[M.i].focus({ preventScroll: true });
  }
  // a pick that needs the other mode reloads the page (switchMode); this remembers it so the new page goes straight on
  const GO = 'tat-go', hop = (k, story) => { try { sessionStorage.setItem(GO, String(k)); } catch { /* private mode */ } switchMode(story); };
  function close() { M.active = false; el.hidden = true; }
  function back() { fx.soundUi('back'); close(); ui.el.menu.classList.remove('picking'); mmQuiet = true; playBtn.focus({ preventScroll: true }); placeHi(true); }
  async function go(k) {
    mark(k);
    if (k === 0) {
      if (mdStory.classList.contains('soon')) { fx.soundUi('error'); return; }
      fx.soundUi('confirm'); close();
      if (STORY) startGame('story'); else hop(0, true);
      return;
    }
    fx.soundUi('confirm');
    if (STORY) { close(); hop(1, false); return; }
    const guest = net.online && account().guest && await accountsOn(); // (Dain: everyone plays on an account, so progress saves)
    close();
    if (guest) { ui.el.menu.classList.remove('picking'); needAccount(); return; }
    if (ui.el.menu.hidden || creator.active) return;
    // a ?join=<name> link: the person it names, picked for you (Enter starts by them); a new player: Davenport
    startMap.open(C.joinUid && meet.playerAt(C.joinUid) ? 'p:' + C.joinUid : newbie() ? 'Davenport' : undefined);
  }
  cards.forEach((c, k) => {
    c.addEventListener('mousemove', () => { if (M.active && M.i !== k && matchMedia('(hover: hover)').matches) mark(k, true); }); // (a real move: the card that opens under a still cursor doesn't steal Online's highlight)
    c.addEventListener('click', () => go(k));
  });
  el.querySelector('.mdBack').addEventListener('click', back);
  addEventListener('keydown', (e) => {
    if (!M.active || ui.el.menu.hidden) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd') { e.preventDefault(); const k = e.key === 'ArrowLeft' || e.key === 'a' ? 0 : 1; mark(k, true); cards[k].focus({ preventScroll: true }); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(M.i); }
    else if (e.key === 'Escape') { e.preventDefault(); back(); }
  });
  function resume() { // (showMenu) the page came back from a mode switch: Play and the same pick again, no clicks
    let k = null; try { k = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); } catch { /* private mode */ }
    if (k !== '0' && k !== '1') return false;
    M.auto = +k; playBtn.click(); return true;
  }
  return Object.assign(M, { open, close, resume });
}

// Called once the city's index is in (the start map lists its towns): builds the parts and hooks everything up.
export function initMenu(c) {
  C = c;
  ({ scene, camera, loader, loading, playBtn, spawnFor, newbie, firstId, me, netStatus, setMyName, welcome, welcomed,
  firstLaunch, connecting, startGame, refreshOnline, kickNote } = c);
  // Story Mode and Online aren't menu entries any more (Dain, 2026-12-13): Play opens a big chooser, Story Mode on the
  // left, Online on the right (#mmMode, modePick below). Online is set five years after the story.
  {
    // (review CRE-12: the Online row is back as "Players & chat": who's on, the chat and your friends before you drop in)
    const park = document.createElement('div'); park.hidden = true; document.body.append(park); park.append(storyBtn);
    if (STORY) park.append(document.getElementById('onlineBtn')); // (story mode is offline)
    if (STORY) park.append(document.getElementById('charBtn')); // (Flynn is Flynn)
    if (STORY) park.append(document.getElementById('profileBtn')); // (the Profile is the online character's)
    playBtn.dataset.desc = STORY ? "Carry on Flynn's story, or go back Online." : 'Choose Story Mode or Online, then drop into the Quad Cities: Davenport, Bettendorf, Rock Island, Moline and the towns around them, at full size.';
  }
  lockStory();
  {
    const box = document.getElementById('devCode'), out = document.getElementById('devOut');
    const hash = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
    if (storyOpen()) out.textContent = 'Story Mode unlocked';
    // (review CRE-15: hidden from players. It shows in a browser that has used a code before, or after Ctrl + Alt + D,
    // for the day something is locked behind it again)
    let devSeen = false; try { devSeen = localStorage.getItem(DEV_KEY) === '1'; } catch { /* private mode */ }
    const devRow = [box.labels?.[0] || document.querySelector('label[for="devCode"]'), box].filter(Boolean);
    const devShow = (on) => { for (const el of devRow) el.hidden = !on; };
    devShow(devSeen);
    addEventListener('keydown', (e) => { if (e.ctrlKey && e.altKey && e.code === 'KeyD') devShow(true); });
    const check = () => {
      const t = box.value.trim().toUpperCase(); if (!t) return;
      if (hash(t) === DEV_HASH) { try { localStorage.setItem(DEV_KEY, '1'); } catch { /* private mode */ } out.textContent = 'Story Mode unlocked'; fx.soundUi('confirm'); lockStory(); box.value = ''; }
      else { out.textContent = 'Wrong code'; fx.soundUi('error'); }
    };
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') check(); });
    box.addEventListener('change', check);
  }
  storyBtn.addEventListener('click', () => { if (!STORY && !storyOpen()) { fx.soundUi('error'); return; } fx.soundUi('confirm'); storyBtn.disabled = true; storyBtn.textContent = STORY ? 'Going online…' : 'Loading story…'; setTimeout(() => switchMode(!STORY), 150); });
  mmItems = [...document.querySelectorAll('.mmList button')];
  mmItems.forEach((b, i) => b.style.setProperty('--i', i));
  mmDesc.textContent = mmItems[0].dataset.desc;
  addEventListener('resize', () => placeHi(true));
  mmItems.forEach((b, i) => {
    b.addEventListener('mouseenter', () => {
      if (!mmSideBySide.matches) return;
      if (document.activeElement?.closest?.('.mmList')) b.focus({ preventScroll: true }); else mmSelect(i); // (never steal focus from the chat box)
    });
    b.addEventListener('focus', () => mmSelect(i));
    if (b.dataset.mm) b.addEventListener('click', () => mmPress(i));
  });
  // sounds can start once you've clicked or pressed a key (browser rule); the beat already waits for the same
  addEventListener('pointerdown', () => fx.unlockAudio(), { once: true });
  addEventListener('keydown', () => fx.unlockAudio(), { once: true });
  addEventListener('keydown', (e) => {
    if (ui.el.menu.hidden || C.playing || !document.getElementById('namePrompt').hidden || ui.el.menu.classList.contains('leaving') || creator.active) return;
    if (e.code === 'Backquote' && !e.repeat && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); openConsole(); return; } // the ~ console works here too (admin password lookups)
    if (startMap.active || modePick.active) return; // the start picker and the mode chooser have their own keys
    if (!scEl.hidden) { scKey(e); return; }
    if (!updEl.hidden) { if (e.key === 'Escape') { e.preventDefault(); closeUpdates(); } return; }
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape') return; // typing a chat message or your name
    const i = mmIndex();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      let k = i; for (let n = 0; n < mmItems.length; n++) { k = (k + (e.key === 'ArrowDown' ? 1 : mmItems.length - 1)) % mmItems.length; if (!mmItems[k].disabled) break; }
      mmItems[k].focus({ preventScroll: true }); mmSelect(k); // (focus alone does nothing if the mouse had moved the highlight off it)
    } else if (e.key === 'Enter' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target !== mmItems[i]) { e.preventDefault(); mmItems[i].click(); }
    else if (e.key === 'Escape') { if (mmOpen) { fx.soundUi('back'); mmShow(null); mmItems[i].focus({ preventScroll: true }); } }
  });
  setInterval(mmHeader, 1000);
  startNews();
  setInterval(() => { // a new picture every 9 s while the menu is on screen
    if (ui.el.menu.hidden || creator.active || document.hidden || performance.now() - artAt < 9000) return;
    artAt = performance.now(); menuArt();
  }, 500);
  document.getElementById('charEdit').addEventListener('click', () => openCreator('Character'));
  // ---- Account: create / sign in / sign out (src/account.js), in the Character panel
  acct = initAccount({
    root: document.getElementById('mmCharacter'),
    sound: (n) => fx.soundUi(n),
    changed: (a) => { // (review CRE-17: no GUEST tag for ever; a guest can only be offline now, or before the account box)
      const sm = document.createElement('small'); sm.textContent = !a.guest ? a.name : net.online ? 'no account' : 'offline';
      sm.classList.toggle('mmWarn', a.guest && net.online); charBtn.replaceChildren('Character', sm);
      charBtn.dataset.desc = a.guest && net.online ? 'Make a free account to play: it keeps your money, cars and homes and lets you sign in on any computer.' : 'Change how you look, and manage your account (password, sign out).';
    },
    created: (name) => { setMyName(name); setTimeout(() => openCreator('Create your character'), 400); },
    signedIn: (name) => { try { localStorage.setItem('tat-name', name); } catch { /* ignore */ } },
  });
  connecting.then(() => acct.show());
  updatesBtn.addEventListener('click', openUpdates);
  updEl.querySelector('.updClose').addEventListener('click', closeUpdates);
  document.querySelector('#menu .mmScrim').addEventListener('click', () => closeUpdates());
  if (firstLaunch && SHOWCASE_ID()) { // (a brand-new player has seen everything there is: no NEW tag, no showcase later)
    seenUpd = UPDATES[0].v;
    try { localStorage.setItem('tat-updates-seen', seenUpd); localStorage.setItem('tat-showcase-seen', SHOWCASE_ID()); } catch { /* private mode */ }
  }
  markUpdates();
  // ---- Report a bug (Settings footer): a short note with the version and where you are goes to reports/ (admins: reports)
  {
    const foot = document.querySelector('.verFoot'), form = foot.querySelector('.bugForm'), ta = form.querySelector('textarea'), msg = form.querySelector('.bugMsg'), btn = foot.querySelector('.bugBtn');
    let sentAt = 0;
    btn.addEventListener('click', () => { form.hidden = !form.hidden; msg.textContent = ''; if (!form.hidden) ta.focus(); });
    form.querySelector('.bugCancel').addEventListener('click', () => { form.hidden = true; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const m = ta.value.trim();
      if (m.length < 3) { msg.textContent = 'Write a few words about what happened.'; return; }
      if (Date.now() - sentAt < 60000) { msg.textContent = 'Thanks! Wait a minute before sending another.'; return; }
      const r = { n: String(me.name || 'Player').slice(0, 40), m: m.slice(0, 1000), v: UPDATES[0].v, w: 'Menu' };
      if (C.playing) { r.x = Math.round(me.x); r.z = Math.round(me.z); r.w = (W.townAt(me.x, me.z)?.name || 'Out of town').slice(0, 40); }
      msg.textContent = 'Sending…';
      const ok = await sendReport(r);
      if (ok) { sentAt = Date.now(); ta.value = ''; msg.textContent = 'Sent. Thanks!'; setTimeout(() => { if (msg.textContent === 'Sent. Thanks!') form.hidden = true; }, 2500); }
      else msg.textContent = ok === false ? "Couldn't send it right now. Try again later." : 'Reports need the online connection (you are offline).';
    });
  }
  // ---- the version you're running (the newest entry in the update log), at the bottom of Settings
  for (const el of document.querySelectorAll('.verTag')) {
    el.textContent = `Version ${UPDATES[0].v}`;
    el.title = `Build ${document.querySelector('meta[name="tat-build"]')?.content || '?'}`;
  }
  scEl.querySelector('.scNext').addEventListener('click', () => scGo(1));
  scEl.querySelector('.scBack').addEventListener('click', () => scGo(-1));
  scEl.querySelector('.scAll').addEventListener('click', () => closeShowcase(true));
  document.querySelector('#menu .mmScrim').addEventListener('click', () => closeShowcase());
  // ---- Play: a map of where you can start (src/startmap.js); picking a place drops you in there
  startMap = createStartMap({
    root: document.getElementById('mmStart'),
    draw: ui.drawPickMap,
    towns: W.startTowns().map((n) => { const t = W.places.towns.find((x) => x.name === n); return { name: n, x: t.x, z: t.z, sub: IOWA_TOWNS.has(n) ? 'Iowa' : 'Illinois', line: meet.TOWN_LINE[n], star: n === 'Davenport' ? newbie : null }; }),
    people: () => (net.online && !STORY ? meet.people({ friend: friends.isFriend, mate: (uid) => { const c = crews.tagOf(uid); return !!(c && (c.mate || c.ally)); }, extra: C.joinUid }) : []), // (friends and crewmates playing now: start next to them)
    last: () => (C.savedPos ? { x: C.savedPos.x, z: C.savedPos.z, sub: W.areaAt(C.savedPos.x, C.savedPos.z)[0] || 'Where you left off' } : null),
    homes: () => [...property.homes().map((p) => ({ id: 'prop:' + p.id, name: property.title(p), sub: `${p.unit ? p.unit + ' · ' : ''}${p.town}`, x: p.x, z: p.z })), // your places: wake up inside
      ...property.garages().map((p) => ({ id: 'gar:' + p.id, name: property.hasHome(p) ? `${property.title(p)} garage` : property.title(p), tag: property.isHangar(p) ? 'hangar' : 'garage', // your garages and hangars: start by your vehicles
        sub: `${property.isHangar(p) ? 'Hangar' : 'Garage'} · ${garage.carsAt(p.id).length} of ${p.slots} ${property.isHangar(p) ? 'aircraft' : 'cars'} · ${p.town}`, x: p.x, z: p.z }))],
    sound: (n) => fx.soundUi(n),
    hover: (id) => { if (!id.startsWith('p:')) spawnFor(firstId(id)); }, // resting on a choice starts downloading its streets
    pick: (id) => startGame(firstId(id)),
    back: () => { setTimeout(() => modePick.open()); }, // (back to the Story Mode / Online chooser; next tick, so the same Esc doesn't close it too)
  });
  playBtn.addEventListener('click', async () => {
    if (!document.getElementById('namePrompt').hidden || startMap.active || playBtn.disabled) return;
    if (kickNote()) { netStatus.textContent = kickNote(); fx.soundUi('error'); return; }
    fx.soundUi('confirm');
    playBtn.disabled = true; playBtn.textContent = 'Joining…';
    await connecting; // online, named, and your saved spot known
    playBtn.disabled = false; playBtn.textContent = 'Play';
    if (ui.el.menu.hidden || creator.active) return;
    mmShow(null, true);
    ui.el.menu.classList.add('picking');
    modePick.open();
  });
  modePick = makeModePick();
}
