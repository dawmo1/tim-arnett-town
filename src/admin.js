// ~ console (Source/GTA style drop-down). Everyone gets a few harmless commands; the admin code (checked only by the
// database rules, never stored in this repo) unlocks the rest. main.js passes its internals in initAdmin(ctx).
import * as W from './world.js';
import { fmtDist } from './util.js';
import { TYPES } from './vehicles.js';
import { sky, msToHour } from './daynight.js';
import * as ui from './ui.js';
import { net, sendEvent, isAdmin, tryAdminCode, adminLogout, clearChat, setWorld, lookupPassword, listPasswords, listDecalImgs, delDecalImg, listReports, delReport, banUser, unbanUser, listBans, uidOfAccount, PERMA, readProfile, richest, setEcon, wire } from './net.js';
import { forgetImages, imageIds } from './decals.js';
import * as crews from './crews.js';
import * as snap from './snap.js'; // (snaps: reported Instasnap posts)
import { applyEcon, odds, oddsRecord } from './econ.js';
import { econCommands } from './adminecon.js';
import { radarCommands } from './adminradar.js';
import { musicCommands } from './adminmusic.js';
import * as storms from './storms.js';
import * as holidays from './holidays.js';
import { setSeason } from './season.js';
import { describe as luckLine } from './luck.js'; // casino luck (src/luck.js) // odds / stock / econ: hidden economy rebalancing

// cheat state main.js reads every frame
export const adm = { god: false, fly: false, speed: 1, jump: 1, gravity: 1, slowmo: 1, neverWanted: false, frozen: false, spectate: null, clockOff: 0, clockFrozen: null };
let C = null; // ctx from main.js

// Time, weather and game speed are shared: an admin writes rooms/WORLD/world (admins only, by the rules) and every
// client applies it. Offline (or solo) they only change this screen, as before.
const WORLD = { off: 0, fz: null, w: '', sm: 1, tn: null, fl: null }; // tn / fl: a tornado / a flood (storms.js)
function applyWorld(v) {
  WORLD.off = Number.isFinite(v.off) ? v.off : 0; WORLD.fz = Number.isFinite(v.fz) ? v.fz : null;
  WORLD.w = typeof v.w === 'string' ? v.w : ''; WORLD.sm = Number.isFinite(v.sm) && v.sm > 0 ? Math.min(1, v.sm) : 1;
  WORLD.tn = v.tn && typeof v.tn === 'object' ? v.tn : null; WORLD.fl = v.fl && typeof v.fl === 'object' ? v.fl : null;
  adm.clockOff = WORLD.off; adm.clockFrozen = WORLD.fz; sky.force = WORLD.w || null; adm.slowmo = WORLD.sm;
  storms.setShared(WORLD.tn, WORLD.fl);
}
net.handlers.world = applyWorld;
net.handlers.econ = applyEcon; // (rooms/WORLD/econ: casino odds and stock controls, applied without a word to the player)
// change some of it: everyone online when we're an admin, else just here
function shareWorld(patch) {
  const next = { ...WORLD, ...patch };
  if (net.online && isAdmin()) {
    const base = { off: Math.round(next.off), fz: next.fz === null ? null : Math.round(next.fz), w: next.w, sm: next.sm };
    const full = { ...base, tn: next.tn || null, fl: next.fl || null };
    setWorld(full, full.tn || full.fl ? base : null);
  }
  applyWorld(next); // (also right away here; the listener confirms it)
}
const el = document.createElement('div');
el.id = 'console'; el.hidden = true;
el.innerHTML = '<div class="conHead">Console <small>help · Tab completes · ↑↓ history · Esc closes</small></div><ol class="conOut" aria-live="polite"></ol><input class="conIn" autocomplete="off" spellcheck="false" maxlength="200" aria-label="Console command">';
document.body.append(el);
const out = el.querySelector('.conOut'), inp = el.querySelector('.conIn');
const hist = []; let hi = 0;
export const isOpen = () => !el.hidden;
function print(t, cls = '') {
  const li = document.createElement('li'); li.textContent = t; if (cls) li.className = cls;
  out.append(li); while (out.children.length > 300) out.firstChild.remove();
  out.scrollTop = out.scrollHeight;
}
const err = (t) => print(t, 'err'), ok = (t) => print(t, 'ok');
export function openConsole() {
  el.hidden = false;
  if (!out.children.length) print('Tim Arnett Town console. Type help.');
  showNotes();
  setTimeout(() => inp.focus(), 0);
}
export function closeConsole() { el.hidden = true; inp.blur(); C?.closed(); }
// focus can be lost while the pointer lock is being released: any key while open goes back to the input
addEventListener('keydown', () => { if (!el.hidden && document.activeElement !== inp) inp.focus(); }, true);

// ---------- lookups ----------
// Every online player: { uid, name (as everyone sees it, slurs starred out), raw (as they typed it), p, playing }
const playersList = () => Object.entries(net.players).filter(([, p]) => p).map(([uid, p]) => {
  const me = uid === net.uid;
  return { uid, name: me ? C.me.name : String(p.n || '?').slice(0, 16), raw: me ? C.me.name : String(p.rn || p.n || '?').slice(0, 16), p, playing: me ? C.playing() : Array.isArray(p.s) };
});
// The numbers the players command shows (#1, #2...): by name, then uid, so every admin's list reads the same.
// After a `players` listing, #n means the player shown on that line for as long as they're online.
let shown = [];
const ordered = () => playersList().sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || (a.uid < b.uid ? -1 : 1));
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const squash = (s) => norm(s).replace(/[^a-z0-9*]/g, ''); // "Big_Tim", "big tim" and "BigTim" all read "bigtim"
const ALL = /^(all|everyone|\*)$/i;
// Who q names: [players], best tier first. exactOnly skips the prefix and part-of-a-name guesses (used while working
// out where a name with spaces ends). Tiers: me, #n (or a bare list number), uid (or 6+ characters of one), the exact
// name (as shown or as typed, any case), the name ignoring spaces / underscores / dots, then a unique start, then a
// unique part of a name. Two players on one tier: whoever is in the game (not the menu) wins, else it's ambiguous.
function matchPlayers(q, exactOnly = false) {
  const all = playersList(), l = norm(q);
  if (!l) return [];
  if (/^(me|self|myself)$/.test(l)) return all.filter((x) => x.uid === net.uid);
  const pick = (hit) => { if (hit.length < 2) return hit; const on = hit.filter((x) => x.playing); return on.length ? on : hit; };
  const tiers = [
    () => { const m = /^#?(\d{1,3})$/.exec(l); if (!m || (l[0] !== '#' && all.some((x) => norm(x.name) === l || norm(x.raw) === l))) return []; const list = shown.length ? shown.map((u) => all.find((x) => x.uid === u)) : ordered(); const t = list[+m[1] - 1]; return t ? [t] : []; },
    () => { const u = l.replace(/^uid[:=]/, ''); return u.length >= 6 || l !== u ? all.filter((x) => x.uid.toLowerCase().startsWith(u)) : []; },
    () => all.filter((x) => norm(x.name) === l || norm(x.raw) === l),
    () => (squash(l) ? all.filter((x) => squash(x.name) === squash(l) || squash(x.raw) === squash(l)) : []),
  ];
  if (!exactOnly) tiers.push(
    () => all.filter((x) => norm(x.name).startsWith(l) || norm(x.raw).startsWith(l) || (squash(l) && squash(x.raw).startsWith(squash(l)))),
    () => (l.length >= 2 ? all.filter((x) => norm(x.name).includes(l) || norm(x.raw).includes(l)) : []),
  );
  for (const t of tiers) { const hit = pick(t()); if (hit.length) return hit; }
  return [];
}
const label = (x) => `${x.name}${x.raw !== x.name ? ' (' + x.raw + ')' : ''} #${ordered().findIndex((o) => o.uid === x.uid) + 1}`;
// one player, or null after saying why (no such player / which of these did you mean)
function findPlayer(q, quiet = false) {
  if (!q) { if (!quiet) err('Which player? (players lists them; use the #number or "quotes" for a name with spaces)'); return null; }
  const hit = matchPlayers(q);
  if (hit.length === 1) return hit[0];
  if (!quiet) { if (!hit.length) err(`No player named "${q}" (players lists who's online)`); else err(`"${q}" matches ${hit.map(label).join(', ')}: use the #number`); }
  return null;
}
// The target at the start of args (a name may run over several words: the longest run that is exactly someone's name
// wins), or 'all'. Returns { t, all, rest } or null after saying why.
// ban / unban: someone online (any way the console matches players), else an account name, else a raw uid
async function anyone(args) {
  for (let k = args.length; k >= 1; k--) { const hit = matchPlayers(args.slice(0, k).join(' '), true); if (hit.length === 1) return { uid: hit[0].uid, name: hit[0].raw, rest: args.slice(k) }; }
  const q = args[0]; if (!q) return null;
  const u = await uidOfAccount(q).catch(() => null); if (u) return { uid: u, name: q, rest: args.slice(1) };
  if (/^[A-Za-z0-9]{20,40}$/.test(q)) return { uid: q, name: '', rest: args.slice(1) };
  return null;
}
function takeTarget(args, allowAll = true) {
  if (!args.length) { findPlayer(''); return null; }
  if (ALL.test(args[0])) { if (!allowAll) { err("That one can't go to everyone at once."); return null; } return { all: true, rest: args.slice(1) }; }
  for (let k = args.length; k >= 1; k--) {
    const hit = matchPlayers(args.slice(0, k).join(' '), true);
    if (hit.length === 1) return { t: hit[0], rest: args.slice(k) };
  }
  const t = findPlayer(args[0]); return t ? { t, rest: args.slice(1) } : null;
}
const posOf = (x) => (x.uid === net.uid ? { x: C.me.x, z: C.me.z } : Array.isArray(x.p.s) ? { x: x.p.s[0], z: x.p.s[2] } : null);
let placeCache = null;
function places() {
  if (placeCache && placeCache.length) return placeCache;
  const I = W.D.index || {}, P = [];
  for (const t of I.towns || []) P.push({ name: t.name, x: t.x, z: t.z });
  for (const h of I.hoods || []) P.push({ name: h.name, x: h.x, z: h.z });
  for (const h of W.places.hospitals || []) P.push({ name: h.name, x: h.x, z: h.z });
  for (const s of C.police.stations()) P.push({ name: s.name, x: s.x, z: s.z });
  for (const p of I.poi || []) if (p.name) P.push({ name: p.name, x: p.x, z: p.z });
  return (placeCache = P);
}
function findPlace(q) {
  const l = q.toLowerCase(), P = places();
  return P.find((p) => p.name.toLowerCase() === l) || P.find((p) => p.name.toLowerCase().startsWith(l)) || P.find((p) => p.name.toLowerCase().includes(l));
}
const num = (s) => (s !== undefined && s !== '' && Number.isFinite(+s) ? +s : null);
const toggle = (k, label) => { adm[k] = !adm[k]; ok(`${label} ${adm[k] ? 'ON' : 'OFF'}`); };
const playing = () => { if (!C.playing()) { err('Start playing first.'); return false; } return true; };
const myCar = () => { const v = C.me.veh; if (!v || C.me.seat) { err("You're not driving anything."); return null; } return v; };
const dist = (a, b) => Math.round(Math.hypot(a.x - b.x, a.z - b.z));
async function tpPlayer(t) {
  const q = posOf(t); if (!q) return err(`${t.name} is in the menu.`);
  const how = await C.joinPlayer?.(t.uid); // a free seat in their car, or into the room they're in (Dain 2026-12-17)
  if (how === 'seat') return ok(`In ${t.name}'s car`);
  if (how) return ok(`In with ${t.name}`);
  C.teleport(q.x + 2, q.z + 2, true); ok(`Teleported to ${t.name}`);
}

// ---------- commands ----------
// a: admin only. run(args, line) -> nothing; print what happened. args: the words after the command ("quoted words"
// stay together). A [player] can be a name (any case, a unique start of one, "quoted" when it has spaces), the
// #number from the players list, a uid (6+ characters), me, or all (everyone else online) where that makes sense.
const MAXCASH = 1e9;
const cashArg = (s) => { const n = num(s); return n === null ? null : { n, rel: /^[+-]/.test(s) }; };
const applyCash = (c) => { C.eco.cash = Math.round(Math.max(0, Math.min(MAXCASH, c.rel ? C.eco.cash + c.n : c.n))); return C.eco.cash; };
function setWanted(n) {
  if (!n) C.resetWanted(); else Object.assign(C.wanted, { stars: n | 0, search: false, searchT: 0, lk: { x: C.me.x, z: C.me.z } });
}
// "cmd [player|all] <value>": the value is the last word; anything before it names the target (none = you)
function targetAndValue(args, allowAll = true) {
  if (args.length <= 1) return { self: true, v: args[0] };
  const r = takeTarget(args.slice(0, -1), allowAll); if (!r) return null;
  if (r.rest.length) { err(`Didn't understand "${r.rest.join(' ')}"`); return null; }
  return { ...r, v: args[args.length - 1] };
}
// "cmd [player|all]" (none = you)
function targetOnly(args, allowAll = true) {
  if (!args.length) return { self: true };
  const r = takeTarget(args, allowAll); if (!r) return null;
  if (r.rest.length) { err(`Didn't understand "${r.rest.join(' ')}"`); return null; }
  return r;
}
const fmtCash = (n) => '$' + Math.round(n).toLocaleString('en-US');
const toggles = {}; // what we last told each player (god, never wanted...), so the next one flips it
function flip(key, r, want) {
  const id = r.all ? '*' : r.t.uid, cur = id === net.uid ? adm[key] : toggles[key + id];
  const on = want === 'on' ? true : want === 'off' ? false : !cur;
  if (id !== net.uid) toggles[key + id] = on;
  if (r.all) for (const x of playersList()) toggles[key + x.uid] = on;
  return on;
}
const onOff = (s) => (/^(on|1|true|yes)$/i.test(s || '') ? 'on' : /^(off|0|false|no)$/i.test(s || '') ? 'off' : '');
// "god [player|all] [on|off]" style: the optional last word switches, anything else names the target
function targetToggle(args) {
  const last = onOff(args[args.length - 1]), rest = last ? args.slice(0, -1) : args;
  const r = targetOnly(rest); return r && { ...r, want: last };
}
const CMDS = {
  help: { help: 'List commands (help <command> for one)', run([q]) {
    if (q && CMDS[q.toLowerCase()] && (!CMDS[q.toLowerCase()].a || isAdmin())) { const c = CMDS[q.toLowerCase()]; print(`${q.toLowerCase()}${c.use ? ' ' + c.use : ''}  ·  ${c.help}`); for (const l of c.long || []) print(l, 'dim'); return; }
    for (const [n, c] of Object.entries(CMDS)) if ((!c.a || isAdmin()) && !c.alias) print(`${n}${c.use ? ' ' + c.use : ''}  ·  ${c.help}`);
    if (isAdmin()) print('[player] = a name (any case, the start of one, "quotes" for spaces), #n from players, a uid, me, or all. Tab completes names.', 'dim');
    else print('More commands unlock with an admin code.', 'dim');
  } },
  clear: { help: 'Clear the console', run() { out.innerHTML = ''; } },
  fps: { help: 'Frames per second (1 s sample)', run() {
    let n = 0; const t0 = performance.now();
    const f = (t) => { n++; if (t - t0 < 1000) requestAnimationFrame(f); else print(`${Math.round((n * 1000) / (t - t0))} fps`); };
    requestAnimationFrame(f);
  } },
  pos: { help: 'Where you are', run() { const m = C.me, [a, st] = W.areaAt(m.x, m.z); print(`x ${m.x.toFixed(1)}  y ${m.y.toFixed(1)}  z ${m.z.toFixed(1)}  heading ${m.h.toFixed(2)}  ·  ${a}${st ? ', ' + st : ''}`); } },
  login: { use: '<code>', help: 'Enter the admin code (typing just the code works too)', run(a, line) { tryCode(line.replace(/^\s*login\s+/i, '')); } },
  logout: { a: 1, help: 'Give up admin on this browser', async run() { try { await adminLogout(); Object.assign(adm, { god: false, fly: false, speed: 1, jump: 1, gravity: 1, neverWanted: false, spectate: null }); ok('Admin access removed'); } catch (e) { err('Logout failed: ' + (e.code || e.message)); } } },
  // ----- you, or another player -----
  god: { a: 1, use: '[player|all] [on|off]', help: 'Invincibility', run(a) {
    const r = targetToggle(a); if (!r) return;
    if (r.self || r.t?.uid === net.uid) { adm.god = r.want ? r.want === 'on' : !adm.god; return ok(`God mode ${adm.god ? 'ON' : 'OFF'}`); }
    const on = flip('god', r); remote('god', r, { on }, `god mode ${on ? 'on' : 'off'}`);
  } },
  heal: { a: 1, use: '[player|all]', help: 'Full health', run(a) { const r = targetOnly(a); if (r) remote('heal', r, {}, 'healed'); } },
  armor: { a: 1, use: '[player|all]', help: 'Full armor', run(a) { const r = targetOnly(a); if (r) remote('armor', r, {}, 'armor 100'); } },
  money: { a: 1, use: '[player|all] <n|+n|-n>', help: 'Set cash, or add / take some (+n / -n)', run(a) {
    const r = targetAndValue(a); if (!r) return; const c = cashArg(r.v);
    if (!c) return err('money [player|all] <n|+n|-n>');
    if (r.self) return ok(`Cash ${fmtCash(applyCash(c))}`);
    remote('cash', r, { n: Math.round(Math.max(-MAXCASH, Math.min(MAXCASH, c.n))), rel: c.rel }, c.rel ? `${c.n < 0 ? '-' : '+'}${fmtCash(Math.abs(c.n))}` : `cash set to ${fmtCash(c.n)}`);
  } },
  give: { a: 1, use: '<player|all> <n>  (or give money <player> <n>)', help: 'Give a player cash', run(a) {
    if (/^money$/i.test(a[0] || '')) a = a.slice(1);
    const r = targetAndValue(a); const n = r && num(r.v);
    if (!r || r.self || n === null || n <= 0) return err('give <player|all> <n>');
    remote('money', r, { n: Math.min(1e6, Math.round(n)) }, `+${fmtCash(Math.min(1e6, Math.round(n)))}`);
  } },
  weapons: { a: 1, use: '[player|all]', help: 'Every weapon with full ammo', run(a) { const r = targetOnly(a); if (r) remote('weapons', r, {}, 'all weapons, full ammo'); } },
  wanted: { a: 1, use: '[player|all] <0-5>', help: 'Set the wanted level', run(a) {
    const r = targetAndValue(a); if (!r) return; const n = num(r.v);
    if (n === null || n < 0 || n > 5) return err('wanted [player|all] <0-5>');
    if (r.self) { setWanted(n); return ok(`Wanted level ${n | 0}`); }
    remote('wanted', r, { n: n | 0 }, `wanted level ${n | 0}`);
  } },
  neverwanted: { a: 1, use: '[player|all] [on|off]', help: 'Never wanted', run(a) {
    const r = targetToggle(a); if (!r) return;
    if (r.self || r.t?.uid === net.uid) { adm.neverWanted = r.want ? r.want === 'on' : !adm.neverWanted; if (adm.neverWanted) C.resetWanted(); return ok(`Never wanted ${adm.neverWanted ? 'ON' : 'OFF'}`); }
    const on = flip('neverWanted', r); remote('neverwanted', r, { on }, `never wanted ${on ? 'on' : 'off'}`);
  } },
  speed: { a: 1, use: '[player|all] <mult>', help: 'On-foot speed multiplier (1 = normal, up to 10)', run(a) {
    const r = targetAndValue(a); if (!r) return; const n = num(r.v);
    if (n === null || n <= 0) return err('speed [player|all] <mult>');
    const m = Math.min(10, Math.max(0.1, n));
    if (r.self) { adm.speed = m; return ok(`Speed ×${m}`); }
    remote('speed', r, { n: m }, `speed ×${m}`);
  } },
  superjump: { a: 1, use: '[player|all] [on|off]', help: 'Super jump', run(a) {
    const r = targetToggle(a); if (!r) return;
    if (r.self || r.t?.uid === net.uid) { adm.jump = (r.want ? r.want === 'on' : adm.jump === 1) ? 3 : 1; return ok(`Super jump ${adm.jump > 1 ? 'ON' : 'OFF'}`); }
    const on = flip('jump', r); remote('jump', r, { on }, `super jump ${on ? 'on' : 'off'}`);
  } },
  noclip: { a: 1, help: 'Toggle fly through walls (WASD, Space up, Shift down, Ctrl fast)', run() { if (C.me.veh) return err('Get out of the vehicle first.'); toggle('fly', 'Noclip'); } },
  gravity: { a: 1, use: '<x>', help: 'Your gravity (1 = normal)', run([s]) { const n = num(s); if (n === null || n <= 0) return err('gravity <x>'); adm.gravity = Math.min(5, Math.max(0.05, n)); ok(`Gravity ×${adm.gravity}`); } },
  slowmo: { a: 1, use: '<x>', help: 'Game speed for everyone (1 = normal, 0.3 = slow)', run([s]) { const n = num(s); if (n === null || n <= 0) return err('slowmo <x>'); shareWorld({ sm: Math.min(1, Math.max(0.05, n)) }); ok(`Game speed ×${adm.slowmo}`); } },
  reset: { a: 1, use: '[player|all]', help: 'Back to normal: god, never wanted, speed, super jump, frozen', run(a) {
    const r = targetOnly(a); if (!r) return;
    if (r.self) { Object.assign(adm, { god: false, neverWanted: false, speed: 1, jump: 1, gravity: 1, fly: false }); return ok('Your cheats are off'); }
    for (const k of ['god', 'neverWanted', 'jump']) { if (r.all) for (const x of playersList()) delete toggles[k + x.uid]; else delete toggles[k + r.t.uid]; }
    if (!r.all) frozen[r.t.uid] = false; else for (const k in frozen) frozen[k] = false;
    remote('reset', r, {}, 'back to normal');
  } },
  tp: { a: 1, use: '<x z | waypoint | place | player> (or tp <player> <player | me | place | x z | waypoint>)', help: 'Teleport', run(a) {
    if (!a.length) return err('tp <x z | waypoint | place | player>');
    const x = num(a[0]), z = num(a[1]);
    if (a.length === 2 && x !== null && z !== null && !matchPlayers(a.join(' '), true).length) { if (playing()) { C.teleport(x, z, true); ok(`Teleported to ${x}, ${z}`); } return; }
    const q = a.join(' ');
    if (/^(waypoint|wp)$/i.test(q)) { if (!playing()) return; const w = C.waypoint(); if (!w) return err('No waypoint set (pick one on the map).'); C.teleport(w.x, w.z, false); return ok('Teleported to the waypoint'); }
    // tp <player> <player|me>: send someone to someone else
    const two = a.length >= 2 && (() => { for (let k = 1; k < a.length; k++) { const A = matchPlayers(a.slice(0, k).join(' ')), B = matchPlayers(a.slice(k).join(' ')); if (A.length === 1 && B.length === 1 && A[0].uid !== B[0].uid) return [A[0], B[0]]; } return null; })();
    if (two && !matchPlayers(q, true).length) return sendTo(two[0], two[1]);
    const exact = matchPlayers(q, true), place = findPlace(q), exactPlace = place && place.name.toLowerCase() === q.toLowerCase();
    // tp <player> <place | x z | waypoint>: send someone somewhere (a whole line that's a place or a player wins)
    const toPlace = a.length >= 2 && !exact.length && !exactPlace && (() => {
      for (let k = 1; k < a.length; k++) {
        const A = matchPlayers(a.slice(0, k).join(' ')); if (A.length !== 1) continue;
        const rest = a.slice(k), rq = rest.join(' ');
        let p = null;
        if (rest.length === 2 && num(rest[0]) !== null && num(rest[1]) !== null) p = { x: num(rest[0]), z: num(rest[1]), name: `${rest[0]}, ${rest[1]}` };
        else if (/^(waypoint|wp)$/i.test(rq)) { const w = C.waypoint(); if (w) p = { x: w.x, z: w.z, name: 'the waypoint' }; }
        else p = findPlace(rq);
        if (p) return [A[0], p];
      }
      return null;
    })();
    if (toPlace) {
      const [t, p] = toPlace;
      if (t.uid === net.uid) { if (playing()) { C.teleport(p.x, p.z, true); ok(`Teleported to ${p.name}`); } return; }
      return remote('bring', { t }, { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, who: p.name }, `sent to ${p.name}`);
    }
    const pl = exact.length ? exact : exactPlace ? [] : matchPlayers(q);
    if (pl.length === 1) { if (pl[0].uid === net.uid) return err("That's you."); if (playing()) tpPlayer(pl[0]); return; }
    if (pl.length > 1) return err(`"${q}" matches ${pl.map(label).join(', ')}: use the #number`);
    if (place) { if (playing()) { C.teleport(place.x, place.z, false); ok(`Teleported to ${place.name}`); } return; }
    err(`No player or place called "${q}" (players lists who's online, places <text> finds places)`);
  } },
  goto: { a: 1, use: '<player>', help: 'Teleport to a player', run(a) { const t = playing() && findPlayer(a.join(' ')); if (t) t.uid === net.uid ? err("That's you.") : tpPlayer(t); } },
  bring: { a: 1, use: '<player|all>', help: 'Teleport a player (or everyone) to you', run(a) {
    if (!playing()) return; const r = takeTarget(a); if (!r) return;
    if (r.t && r.t.uid === net.uid) return err("That's you.");
    remote('bring', r, { x: Math.round(C.me.x * 10) / 10, z: Math.round(C.me.z * 10) / 10 }, 'brought to you');
  } },
  places: { a: 1, use: '<text>', help: 'Find place names for tp', run(a) {
    const l = a.join(' ').toLowerCase(); if (!l) return err('places <text>');
    const hit = places().filter((p) => p.name.toLowerCase().includes(l)).slice(0, 15);
    print(hit.length ? hit.map((p) => p.name).join(' · ') : 'Nothing matches');
  } },
  car: { a: 1, use: '<type | list>', help: 'Spawn a vehicle in front of you', run(a) {
    const q = a.join(' ').toLowerCase();
    if (!q || q === 'list') return print(TYPES.map((t) => t.name).join(' · '));
    if (!playing()) return;
    const k = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''), kq = k(q); // (spaces and hyphens don't matter: "ebike", "e-bike")
    const ti = [TYPES.findIndex((t) => k(t.name) === kq), TYPES.findIndex((t) => k(t.name).startsWith(kq)), TYPES.findIndex((t) => k(t.name).includes(kq))].find((i) => i >= 0);
    if (ti === undefined) return err(`No vehicle "${q}" (car list)`);
    C.spawnCar(ti); ok(`Spawned a ${TYPES[ti].name}`);
  } },
  fix: { a: 1, help: 'Repair your vehicle', run() { const v = myCar(); if (v) { C.repairCar(v); ok('Repaired'); } } },
  boost: { a: 1, use: '[player|all]', help: 'Refill nitro and launch the car forward', run(a) { const r = targetOnly(a); if (!r) return; if (r.self && !myCar()) return; remote('boost', r, {}, 'boost'); } },
  flip: { a: 1, help: 'Put your vehicle back on its wheels', run() { const v = myCar(); if (!v) return; v.fr = v.fp = v.frV = v.fpV = 0; v.y += 0.8; ok('Flipped upright'); } },
  explode: { a: 1, help: 'Blow up the vehicle under your crosshair (or the nearest one)', run() { if (playing()) { const n = C.explodeTarget(); n ? ok(`Boom: ${n}`) : err('No vehicle nearby'); } } },
  time: { a: 1, use: '<hh[:mm] | freeze | auto>', help: 'Set the time of day for everyone', run([s = '']) {
    if (/^freeze$/i.test(s)) return freezeTime();
    if (/^auto$/i.test(s)) { shareWorld({ off: 0, fz: null }); return ok('Clock back to the normal time'); }
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(s); if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return err('time <hh[:mm] | freeze | auto>');
    const now = adm.clockFrozen ?? net.now() + adm.clockOff, shift = msToHour(now, +m[1] + (+m[2] || 0) / 60);
    if (adm.clockFrozen !== null) shareWorld({ fz: adm.clockFrozen + shift }); else shareWorld({ off: adm.clockOff + shift });
    ok(`Time ${m[1].padStart(2, '0')}:${(m[2] || '00')}`);
  } },
  weather: { a: 1, use: '<clear|cloudy|rain|storm|fog|snow|auto>', help: 'Set the weather for everyone', run([s = '']) {
    const w = s.toLowerCase(); if (w === 'auto') { shareWorld({ w: '' }); return ok('Weather back to the normal forecast'); }
    if (!['clear', 'cloudy', 'rain', 'storm', 'fog', 'snow'].includes(w)) return err('weather <clear|cloudy|rain|storm|fog|snow|auto>');
    shareWorld({ w }); ok(`Weather: ${w} (it eases in)`);
  } },
  tornado: { a: 1, use: '[off]', help: 'A tornado for everyone: the sirens, then it touches down half a mile southwest of you and heads your way', run([s = '']) {
    if (/^off$/i.test(s)) { shareWorld({ tn: null }); return ok('Tornado called off'); }
    const h = 0.8, back = storms.T_SPEED * 70; // (about 70 s after it touches down it's on you)
    shareWorld({ tn: { t: Math.round(net.now()), x: Math.round(C.me.x - Math.sin(h) * back), z: Math.round(C.me.z - Math.cos(h) * back), h } });
    ok(`Tornado: sirens now, touchdown in ${storms.T_LEAD} s`);
  } },
  flood: { a: 1, use: '[minutes | off]', help: 'Flood the riverfront for everyone (default 20 minutes; the river rises over 4 minutes)', run([s = '']) {
    if (/^off$/i.test(s)) { shareWorld({ fl: null }); return ok('Flood over'); }
    const m = Math.min(360, Math.max(5, num(s) || 20)), t = Math.round(net.now());
    shareWorld({ fl: { t, e: t + m * 60000 } }); ok(`The river's rising for ${m} minutes (12.5 ft at its height)`);
  } },
  season: { a: 1, use: '<spring|summer|autumn|winter|auto>', help: 'Show a season on this screen only (testing)', run([s = '']) {
    const h = s.toLowerCase(); if (!['spring', 'summer', 'autumn', 'winter', 'auto'].includes(h)) return err('season <spring|summer|autumn|winter|auto>');
    const n = setSeason(h); ok(h === 'auto' ? `The season by the date again (${n})` : `Season: ${n}`);
  } },
  holiday: { a: 1, use: '<xmas|july4|halloween|none|auto>', help: 'Show a holiday on this screen only (testing)', run([s = '']) {
    const h = s.toLowerCase(); if (!['xmas', 'july4', 'halloween', 'none', 'auto'].includes(h)) return err('holiday <xmas|july4|halloween|none|auto>');
    holidays.setForce(h === 'auto' ? null : h); ok(h === 'auto' ? 'Holidays by the date again' : `Holiday: ${h}`);
  } },
  killpeds: { a: 1, use: '[radius ft]', help: 'Knock out pedestrians near you (default 200 ft)', run([s]) { ok(`${C.killPeds(num(s) * 0.3048 || 60)} down`); } },
  clearcops: { a: 1, help: 'Remove the police and clear your stars', run() { C.clearCops(); ok('Cops cleared'); } },
  cleartraffic: { a: 1, use: '[radius ft]', help: 'Remove traffic near you (default 500 ft)', run([s]) { ok(`${C.clearTraffic(num(s) * 0.3048 || 150)} cars removed`); } },
  // ----- online moderation (receivers check net.admins[from]) -----
  players: { a: 1, help: 'Who is online, numbered (#n works wherever a player is asked for)', run() {
    const list = ordered(); shown = list.map((x) => x.uid);
    if (!list.length) return print('Nobody online.', 'dim');
    const me = { x: C.me.x, z: C.me.z };
    list.forEach((x, i) => {
      const q = posOf(x), where = x.uid === net.uid ? 'you' : !x.playing ? 'in the menu' : `${String(x.p.a || '').slice(0, 30)}${q ? `  ·  ${Math.round(dist(q, me) * 3.28)} ft` : ''}`;
      print(`#${i + 1}  ${x.name}${x.raw !== x.name ? ' (typed: ' + x.raw + ')' : ''}${net.admins[x.uid] ? ' [ADMIN]' : ''}  ·  ${x.uid.slice(0, 8)}  ·  ${where}`);
    });
  } },
  netinfo: { a: 1, use: '[seconds]', help: 'Online sync: shared cells, your group and host, mirrored people and cars, and what each stream costs (received and sent, by path)', run(a) {
    const i = C.netInfo(), names = (uids) => uids.map((u) => (playersList().find((x) => x.uid === u) || { name: u.slice(0, 6) }).name).join(', ');
    print(`online ${net.online ? 'yes' : 'no'}${net.online ? (net.connected ? ', connected' : ', DISCONNECTED') : ''}  ·  cells ${net.cells ? 'ON' : 'OFF (shared traffic and people are off: the database rules are not published)'}`);
    print(`group (${i.group.length}): ${names(i.group)}  ·  cop host: ${names([i.host])}${i.isHost ? ' (you)' : ''}`);
    const s = i.amb;
    print(`people: ${s.mirrorPeds} mirrored, ${s.pubPeds} sent  ·  traffic: ${s.mirrorCars} mirrored, ${s.pubCars} sent  ·  ${s.mirroring ? 'following the host\'s crowd' : 'running our own crowd'}  ·  police units here: ${i.cops}`);
    const secs = Math.max(3, Math.min(120, +a[0] || 10));
    print(`listening to ${i.cells} cells  ·  measuring the connection for ${secs} s…`, 'dim');
    wireSample(secs * 1000).then(({ rx, tx, ms }) => {
      const h = 3600000 / ms, m = 60000 / ms, mb = (b) => (b * h / 1048576).toFixed(2);
      const tot = (T) => Object.values(T).reduce((q, e) => ({ n: q.n + e.n, b: q.b + e.b }), { n: 0, b: 0 });
      const table = (T, what) => {
        const all = tot(T);
        print(`${what}: ${mb(all.b)} MB/h  (${(all.b / 1024 / (ms / 1000)).toFixed(1)} KB/s, ${Math.round(all.n * m)} messages/min)`);
        for (const [k, e] of Object.entries(T).sort((x, y) => y[1].b - x[1].b)) print(`   ${k.padEnd(14)} ${mb(e.b).padStart(6)} MB/h  ${String(Math.round(e.n * m)).padStart(5)}/min  ${Math.round(e.b / e.n)} B each`, 'dim');
      };
      table(rx, 'received'); table(tx, 'sent');
      print('(acks: the server answering each of our writes; received counts toward the database bill)', 'dim');
    });
    for (const n of notes) print(n, 'err');
  } },
  perf: { a: 1, help: 'This game\'s frame: draw calls, frame times, shader programs, late shader compiles, what draws most', run() {
    const p = C.perf(), f = (n) => n.toFixed(1);
    print(`draw calls ${p.calls} a frame (all passes)  ·  triangles ${Math.round(p.tris / 1000)}k  ·  programs ${p.programs}  ·  geometries ${p.geometries}  ·  textures ${p.textures}${p.heapMB != null ? `  ·  heap ${p.heapMB} MB` : ''}`);
    print(`frame ms over the last ${p.frames}: avg ${f(p.frameAvg)} (${p.frameAvg ? Math.round(1000 / p.frameAvg) : 0} fps)  ·  95% under ${f(p.frameP95)}  ·  worst ${f(p.frameMax)}`);
    print(`late shader compiles (after the loading pictures): ${p.lateN}`, p.lateN ? 'err' : 'dim');
    for (const e of p.late.slice(-10)) print(`  ${e.t} s  ${e.prog ? e.prog + '  ·  ' : ''}${e.mat}  ·  on ${e.obj}`, 'dim');
    print('counting draws by owner for 2 frames…', 'dim');
    C.drawOwners().then((r) => {
      if (!r) return;
      print(`main pass ${Math.round(r.mainTotal)}: ${r.main.slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', ')}`);
      print(`shadow pass ${Math.round(r.shadowTotal)}: ${r.shadow.slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    });
  } },
  ghosts: { a: 1, help: 'Every player record online, and why each one is or isn\'t on your screen', run() {
    const rows = C.ghosts();
    if (!rows.length) return print('No other player records.');
    print(`heartbeat = seconds since their game last checked in (hidden after 120)  ·  still = seconds since their record last changed`, 'dim');
    for (const p of rows.sort((a, b) => b.shown - a.shown || a.n.localeCompare(b.n))) {
      const why = !p.shown ? 'HIDDEN (heartbeat too old: a ghost record, deleted after 5 min)' : !p.playing ? 'in the menu or loading (no character)' : p.room ? 'inside a room (not drawn up here)' : !p.made ? 'playing but NO CHARACTER on your screen' : p.drawn ? 'on your screen' : `playing, not drawn${p.dist != null ? ` (${fmtDist(p.dist)} away)` : ''}`;
      print(`${p.n} (${p.uid.slice(0, 6)}): ${why}  ·  heartbeat ${p.hAge ?? 'none'}  ·  still ${p.still}${p.away ? '  ·  tabbed out' : ''}${p.playing && !p.fast ? '  ·  slow copy only' : ''}`, p.shown && p.playing && !p.made ? 'err' : p.shown ? '' : 'dim');
    }
  } },
  kick: { a: 1, use: '<player> [reason]', help: 'Send a player to the menu (2 min block)', run(a) {
    const r = takeTarget(a, false); if (!r) return;
    if (r.t.uid === net.uid) return err("You can't kick yourself.");
    const reason = r.rest.join(' ').slice(0, 80);
    remote('kick', r, { reason }, 'kicked');
    // (and a 2-minute ban on the server, so a modified client can't just stay or come straight back)
    banUser(r.t.uid, 2, reason ? 'kicked: ' + reason : 'kicked', r.t.raw).catch(() => print('(the 2-minute block needs the new database rules published; the kick still went out)', 'dim'));
  } },
  ban: { a: 1, use: '<player | account name | uid> [30m | 12h | 7d | perm] [reason]', help: 'Ban an account from online play (default: for good)', async run(a) {
    if (!net.online) return err('Offline: bans are on the online server.');
    const r = await anyone(a); if (!r) return err('ban <player | account name | uid> [30m | 12h | 7d | perm] [reason]  (no online player, account or uid matches)');
    if (r.uid === net.uid) return err("You can't ban yourself.");
    if (net.admins[r.uid] === true) return err("That's an admin: take their admin away first.");
    let mins = 0, rest = r.rest;
    const d = /^(\d+)(m|h|d)$|^(perm|forever|permanent)$/i.exec(rest[0] || '');
    if (d) { mins = d[3] ? 0 : +d[1] * { m: 1, h: 60, d: 1440 }[d[2].toLowerCase()]; rest = rest.slice(1); }
    const reason = rest.join(' ').slice(0, 120);
    try {
      await banUser(r.uid, mins, reason, r.name);
      const on = playersList().find((x) => x.uid === r.uid);
      if (on) sendEvent('adm', { op: 'kick', to: r.uid, reason: 'banned' + (reason ? ': ' + reason : '') });
      ok(`${r.name || r.uid} banned ${mins ? 'for ' + d[0] : 'for good'}${reason ? ' (' + reason + ')' : ''}${on ? ', and kicked' : ''}`);
    } catch (e) { err('Ban failed: ' + (/permission/i.test(e.code || e.message || '') ? 'refused (are the new database rules published? are you an admin?)' : e.code || e.message)); }
  } },
  unban: { a: 1, use: '<account name | uid | name from bans>', help: 'Lift a ban', async run(a) {
    if (!net.online) return err('Offline: bans are on the online server.');
    const q = a.join(' '); if (!q) return err('unban <account name | uid>');
    try {
      const all = await listBans(), l = q.toLowerCase();
      let hit = all.find((b) => b.uid === q) || all.find((b) => String(b.n || '').toLowerCase() === l);
      if (!hit) { const u = await uidOfAccount(q).catch(() => null); hit = u && all.find((b) => b.uid === u); }
      if (!hit) return err(`No active ban for "${q}" (bans lists them).`);
      await unbanUser(hit.uid); ok(`${hit.n || hit.uid} unbanned`);
    } catch (e) { err('Unban failed: ' + (e.code || e.message)); }
  } },
  luck: { a: 1, use: '[on | off | player | account name | uid]', help: "Hidden casino luck: on / off for everyone, or one player's stage", async run(a) {
    if (!net.online) return err('Offline: casino luck lives on the online server.');
    const w = String(a[0] || '').toLowerCase();
    if (!w) { print(`Casino luck is ${odds.lk ? 'ON' : 'OFF'} for everyone (luck on | off).`); print('Beginner: 40 plays at 115%, sliding to the house by play 200, bets up to $2,500, $15k of boosted wins at most (accounts only). Bite: up at the casino + a $10k+ bet 4x their usual = a third of the win chance. Comeback: 5 plays at 112% after a big loss (a quarter of it, $20k at most). Welcome back: a week away = 8 plays at 106%, $3k.', 'dim'); return; }
    if (w === 'on' || w === 'off') {
      const o = { ...odds, wh: { ...odds.wh }, lk: w === 'on' ? 1 : 0 };
      try { await setEcon('o', oddsRecord(o)); ok(`Casino luck ${w.toUpperCase()} for everyone`); } catch (e) { err('Not saved: ' + (e.code || e.message)); }
      return;
    }
    const r = await anyone(a); if (!r) return err('luck <player | account name | uid>');
    try {
      const p = await readProfile(r.uid);
      if (!p) return err(`No online save for ${r.name || r.uid}.`);
      print(`${String(p.n || r.name || '?').slice(0, 16)}: ${p.lk ? luckLine({ n: 0, b: 0, w: 0, a: 0, p: 0, c: 0, cb: 0, wb: 0, wp: 0, ...p.lk }) : 'never played the casino (a new gambler)'}`);
    } catch (e) { err('Could not read the save: ' + (e.code || e.message)); }
  } },
  balance: { a: 1, use: '<player | account name | uid> [how many moves]', help: "A player's cash, bank and recent money in / out (from their last save)", async run(a) {
    if (!net.online) return err('Offline: saves are on the online server.');
    const r = await anyone(a); if (!r) return err('balance <player | account name | uid>');
    try {
      const p = await readProfile(r.uid);
      if (!p) return err(`No online save for ${r.name || r.uid}.`);
      const cash = +p.cash || 0, bank = +p.bank?.b || 0, held = Object.keys(p.inv?.h || {}).length, shorts = Object.keys(p.inv?.s || {}).length;
      const on = playersList().some((x) => x.uid === r.uid), when = typeof p.t === 'number' ? new Date(p.t).toLocaleString() : '?';
      print(`${String(p.n || r.name || '?').slice(0, 16)}  ·  ${r.uid}${on ? '  ·  online now' : ''}`);
      print(`Cash ${fmtCash(cash)}  ·  Bank ${fmtCash(bank)}  ·  Total ${fmtCash(cash + bank)}`);
      if (held || shorts) print(`Investments: ${held} holding${held === 1 ? '' : 's'}${shorts ? `, ${shorts} short${shorts === 1 ? '' : 's'}` : ''}`, 'dim');
      // money in and out, newest first: the bank statement (bank.tx) and the cash log (cl), side by side
      const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter((x) => x && Number.isFinite(+x.a) && Number.isFinite(+x.t));
      const rows = [...arr(p.bank?.tx).map((x) => ({ ...x, k: 'Bank' })), ...arr(p.cl).map((x) => ({ ...x, k: 'Cash' }))].sort((x, y) => y.t - x.t);
      const n = Math.max(1, Math.min(60, parseInt(r.rest[0], 10) || 20));
      if (rows.length) {
        print(`Last ${Math.min(n, rows.length)} of ${rows.length} money moves (balance ${r.name || 'player'} <n> for more):`, 'dim');
        for (const x of rows.slice(0, n)) {
          const d = new Date(+x.t), ago = Math.max(0, Date.now() - x.t), ts = ago < 864e5 ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          print(`${ts.padEnd(15)} ${x.k}  ${(x.a >= 0 ? '+' : '-') + fmtCash(Math.abs(x.a))}  ${String(x.w || (x.k === 'Cash' ? '(no reason given)' : '')).slice(0, 40)}`, x.a >= 0 ? 'ok' : 'err');
        }
      } else print('No money moves saved yet (the cash log starts with this update).', 'dim');
      ok(`Last saved ${when}${on ? ' (they save about every 30 s while playing)' : ''}`);
    } catch (e) { err('Could not read their save: ' + (/permission/i.test(e.code || e.message || '') ? 'refused (are the new database rules published? are you an admin?)' : e.code || e.message)); }
  } },
  baltop: { a: 1, use: '[how many]', help: 'The richest players (cash + bank + chips, from their last saves; admins left out)', async run(a) {
    if (!net.online) return err('Offline: saves are on the online server.');
    const n = Math.max(1, Math.min(50, parseInt(a[0], 10) || 10));
    print('Reading saves...', 'dim');
    try {
      const rows = await richest(n);
      if (!rows.length) return print('No saves found.', 'dim');
      const on = new Set(playersList().map((x) => x.uid));
      rows.forEach((r, i) => print(`${String(i + 1).padStart(2)}. ${r.n.slice(0, 16).padEnd(16)} ${fmtCash(r.total).padStart(14)}   cash ${fmtCash(r.cash)} · bank ${fmtCash(r.bank)}${r.chips ? ' · chips ' + fmtCash(r.chips) : ''}${on.has(r.uid) ? '  · online' : ''}`, i < 3 ? 'ok' : undefined));
      ok(`Top ${rows.length} (balance <name> for one player's money moves)`);
    } catch (e) { err('Could not read the saves: ' + (/permission|index/i.test(e.code || e.message || '') ? 'refused (publish the new database rules: admins need to read the saves list)' : e.code || e.message)); }
  } },
  ...radarCommands({ print, ok, err, C: { featTimes: (s) => C.featTimes(s) } }), // faults, radar, features, audio (src/adminradar.js)
  ...econCommands({ print, ok, err }), // odds, stock, econ (src/adminecon.js)
  ...musicCommands({ print, ok, err }), // tracks, trackdel, trackok: Spudify moderation (src/adminmusic.js)
  crews: { a: 1, use: '[part of a name]', help: 'List crews: tag, name, members, id', run(a) {
    const l = a.length ? crews.findCrew(a.join(' ')) : crews.list().map((c) => ({ id: c.id, n: c.n, k: c.k, mc: c.mc }));
    if (!l.length) return print(crews.ready() ? 'No crews found.' : 'Crews are still loading (or unavailable).', 'dim');
    for (const c of l) print(`[${c.k}] ${c.n}  ·  ${c.mc} member${c.mc === 1 ? '' : 's'}  ·  ${c.id}`);
    ok(`${l.length} crew${l.length === 1 ? '' : 's'}`);
  } },
  // rule-breaking crews (Dain 2026-12-17): rename it / change its tag, free, any crew
  crewname: { a: 1, use: '<tag | crew id> <new name>', help: "Rename a crew (for names that break the rules)", async run(a) {
    if (a.length < 2) return err('crewname <tag | crew id> <new name>   (crews lists them)');
    const hit = crews.findCrew(a[0]); if (hit.length !== 1) return err(hit.length ? `"${a[0]}" matches ${hit.length} crews: use its id (crews lists them).` : `No crew "${a[0]}" (crews lists them).`);
    const name = a.slice(1).join(' '), e = await crews.adminRename(hit[0].id, name);
    if (e) return err(e);
    ok(`[${hit[0].k}] ${hit[0].n} is now ${name.trim().replace(/\s+/g, ' ')}`);
  } },
  crewtag: { a: 1, use: '<tag | crew id> <new tag>', help: "Change a crew's tag (2 to 4 letters or numbers)", async run(a) {
    if (a.length !== 2) return err('crewtag <tag | crew id> <new tag>');
    const hit = crews.findCrew(a[0]); if (hit.length !== 1) return err(hit.length ? `"${a[0]}" matches ${hit.length} crews: use its id.` : `No crew "${a[0]}".`);
    const e = await crews.adminTag(hit[0].id, a[1]); if (e) return err(e);
    ok(`${hit[0].n}: tag [${hit[0].k}] is now [${a[1].toUpperCase()}]`);
  } },
  bans: { a: 1, help: 'List active bans', async run() {
    if (!net.online) return err('Offline: bans are on the online server.');
    try {
      const all = await listBans();
      if (!all.length) return print('No active bans.', 'dim');
      for (const b of all) print(`${b.n || '?'}  ·  ${b.u >= PERMA ? 'for good' : 'until ' + new Date(b.u - net.offset).toLocaleString()}${b.r ? '  ·  ' + b.r : ''}  ·  ${b.uid}`);
      ok(`${all.length} ban${all.length === 1 ? '' : 's'}`);
    } catch (e) { err('Could not read bans (are the new database rules published?) ' + (e.code || e.message || '')); }
  } },
  kill: { a: 1, use: '[player|all]', help: 'Kill a player (or yourself)', run(a) { const r = targetOnly(a); if (!r) return; if (r.self) { if (playing()) C.killMe(); return; } remote('kill', r, {}, 'killed'); } },
  freeze: { a: 1, use: '<player|all|time> [on|off]', help: 'Freeze a player in place (again to let go), or the clock', run(a) {
    if (/^time$/i.test(a[0] || '')) return freezeTime();
    const r = targetToggle(a); if (!r) return; if (r.self) return err('freeze <player|all|time>');
    const ids = r.all ? playersList().filter((x) => x.uid !== net.uid).map((x) => x.uid) : [r.t.uid];
    const on = r.want ? r.want === 'on' : !ids.every((u) => frozen[u]);
    for (const u of ids) frozen[u] = on;
    remote('freeze', r, { on }, on ? 'frozen' : 'unfrozen');
  } },
  unfreeze: { a: 1, use: '<player|all>', help: 'Unfreeze a player', run(a) { const r = takeTarget(a); if (!r) return; for (const u of r.all ? Object.keys(frozen) : [r.t.uid]) frozen[u] = false; remote('freeze', r, { on: false }, 'unfrozen'); } },
  announce: { a: 1, use: '<message>', help: 'Big banner for everyone', run(a, line) {
    const msg = line.replace(/^\s*announce\s+/i, '').trim().slice(0, 100); if (!msg || /^announce$/i.test(msg)) return err('announce <message>');
    sendEvent('adm', { op: 'announce', msg }); showAnnounce(msg); ok('Announced');
  } },
  clearchat: { a: 1, help: 'Delete every chat message', async run() {
    try { const n = await clearChat(); sendEvent('adm', { op: 'clearchat' }); C.clearChatLog(); ok(`Chat cleared (${n} messages)`); } catch (e) { err('Clear failed: ' + (e.code || e.message)); }
  } },
  spectate: { a: 1, use: '[player]', help: 'Follow a player with the camera (spectate again to stop)', run(a) {
    if (adm.spectate || !a.length) { adm.spectate = null; return ok('Spectate off'); }
    const t = findPlayer(a.join(' ')); if (!t) return;
    if (t.uid === net.uid || !Array.isArray(t.p.s)) return err(`${t.name} isn't playing.`);
    adm.spectate = t.uid; ok(`Spectating ${t.name} (type spectate to stop)`);
  } },
  // players' own car pictures (decals.js, decalImg/{id} in the database): the picture id is the 6 characters after the U
  // in a car's decal code; a player can be anyone online (any [player] form) or a uid
  decalimg: { a: 1, use: '<near | list <player|uid> | del <id|player|uid>>', help: "Players' uploaded car pictures: on cars near you, list or delete", async run([op = '', ...rest]) {
    const q = rest.join(' '), o = op.toLowerCase();
    if (o === 'near') {
      const near = C.vehicles().filter((v) => v.mesh?.parent && imageIds(v.mods?.dec).length && Math.hypot(v.x - C.me.x, v.z - C.me.z) < 60);
      if (!near.length) return print('No car with a picture within 200 ft.', 'dim');
      for (const v of near) print(`${v.T.name}${v.owner ? ' (owner ' + (net.players[v.owner]?.n || v.owner) + ')' : ''}  ·  ${imageIds(v.mods.dec).join(', ')}  ·  ${fmtDist(dist(v, C.me))}`);
      return;
    }
    if (!net.online) return err('Offline: the pictures are on the online server.');
    if ((o !== 'list' && o !== 'del' && o !== 'delete') || !q) return err('decalimg near  ·  decalimg list <player|uid>  ·  decalimg del <id|player|uid>');
    const t = findPlayer(q, true), uid = t ? t.uid : /^[A-Za-z0-9]{10,40}$/.test(q) ? q : null, who = t ? t.name : uid;
    try {
      if (o === 'list') {
        if (!uid) return err(`No player or uid "${q}" (players lists who's online)`);
        const all = await listDecalImgs(uid);
        if (!all.length) return print(`${who} has no pictures online.`, 'dim');
        for (const x of all) print(`${x.id}  ·  ${x.kb} KB  ·  ${x.t ? new Date(x.t).toLocaleString() : ''}`);
        return ok(`${who}: ${all.length} picture${all.length === 1 ? '' : 's'}`);
      }
      const ids = uid ? (await listDecalImgs(uid)).map((x) => x.id) : /^[a-z0-9]{6}$/.test(q) ? [q] : null;
      if (!ids) return err(`"${q}" isn't a picture id (6 letters and digits), a player or a uid`);
      if (!ids.length) return print(`${who} has no pictures online.`, 'dim');
      for (const id of ids) await delDecalImg(id);
      forgetImages(ids, C.vehicles()); sendEvent('adm', { op: 'decaldel', to: '*', ids });
      ok(`Deleted ${ids.length} picture${ids.length === 1 ? '' : 's'}${uid ? ' of ' + who : ''}: ${ids.join(', ')} (their cars show paint there now)`);
    } catch (e) { err('Failed: ' + (/permission/i.test(e.code || e.message || '') ? 'the server refused (not an admin, or the decalImg rules are not published).' : e.code || e.message)); }
  } },
  reports: { a: 1, use: '[count | del <n> | clear]', help: 'Bug reports players sent from Settings (newest first)', async run([a, b]) {
    if (!net.online) return err('Offline: bug reports are on the online server.');
    try {
      if (a === 'clear') { const all = await listReports(1000); for (const r of all) await delReport(r.id); return ok(`Deleted ${all.length} report${all.length === 1 ? '' : 's'}.`); }
      if (a === 'del') { const all = await listReports(Math.max(1, +b || 0)); const r = all[(+b || 0) - 1]; if (!r) return err('reports del <n>: n from the list'); await delReport(r.id); return ok('Deleted report ' + b + '.'); }
      const all = await listReports(Math.min(100, Math.max(1, +a || 20)));
      if (!all.length) return print('No bug reports.', 'dim');
      all.forEach((r, i) => print(`${i + 1}. ${r.t ? new Date(r.t).toLocaleString() : ''} · ${r.n} · v${r.v} · ${r.w}${typeof r.x === 'number' ? ` (${r.x}, ${r.z})` : ''}`) || print('   ' + r.m, 'dim'));
      return ok(`${all.length} report${all.length === 1 ? '' : 's'} (tp to a spot with its x z)`);
    } catch (e) { return err('Could not read reports (are the new database rules published?) ' + (e.code || e.message || '')); }
  } },
  snaps: { a: 1, use: '[count | del <n> | cdel <n> | ok <n>]', help: 'Reported Instasnap posts (newest report first): del removes the post, cdel only its reported comments, ok keeps it and clears its reports', async run([a, b]) {
    if (!net.online) return err('Offline: Instasnap reports are on the online server.');
    try {
      if (a === 'del' || a === 'ok' || a === 'cdel') {
        const all = await snap.reports(Math.max(1, +b || 0)), x = all[(+b || 0) - 1];
        if (!x) return err(`snaps ${a} <n>: n from the list`);
        if (a === 'cdel') {
          const cs = [...new Set(x.reps.filter((r) => r.c).map((r) => r.c))];
          if (!cs.length) return err(`Post ${b} has no reported comments (snaps del ${b} removes the post)`);
          for (const c of cs) { const e = await snap.delComment(x.id, c); if (e) return err(e); }
          await snap.clearReports(x.id);
          return ok(`Removed ${cs.length} reported comment${cs.length === 1 ? '' : 's'} on post ${b}; its reports are cleared.`);
        }
        const e = a === 'del' ? await snap.remove(x.id) : await snap.clearReports(x.id);
        if (e) return err(e);
        if (a === 'del') await snap.clearReports(x.id);
        return ok(a === 'del' ? `Removed post ${b}${x.post ? ` by ${x.post.n}` : ''} and its reports.` : `Kept post ${b}; its reports are cleared.`);
      }
      const all = await snap.reports(Math.min(50, Math.max(1, +a || 15)));
      if (!all.length) return print('No reported posts.', 'dim');
      all.forEach((x, i) => {
        const p = x.post;
        print(`${i + 1}. ${p ? `${p.n} (${String(p.u).slice(0, 8)})` : '[post already gone]'} · ${x.reps.length} report${x.reps.length === 1 ? '' : 's'} · ${new Date(x.t).toLocaleString()}${p?.c ? ` · "${p.c}"` : ''}`);
        for (const r of x.reps.slice(0, 4)) print(`   ${r.n}: ${r.r}${r.c ? ` (comment: "${r.m}")` : ''}`, 'dim');
      });
      return ok(`${all.length} reported post${all.length === 1 ? '' : 's'} · snaps del <n> removes one, cdel <n> its reported comments, ok <n> keeps it`);
    } catch (e) { return err('Could not read Instasnap reports (are the snapRep rules published?) ' + (e.code || e.message || '')); }
  } },
  pw: { a: 1, use: '<account name | list>', help: "A player's account password (to help someone who forgot)", async run([n]) {
    if (!net.online) return err('Offline: account passwords are on the online server.');
    if (!n) return err('pw <account name>  or  pw list');
    try {
      if (n.toLowerCase() === 'list') {
        const all = await listPasswords();
        if (!all.length) return print('No accounts with a stored password yet.', 'dim');
        for (const x of all) print(`${x.n}  ·  ${x.p}  ·  ${x.t ? new Date(x.t).toLocaleDateString() : ''}`);
        return ok(`${all.length} account${all.length === 1 ? '' : 's'}`);
      }
      const r = await lookupPassword(n);
      if (r.missing === 'name') return err(`No account called "${n}".`);
      if (r.missing === 'pw') return err(`"${n}" has an account, but no stored password (it was made before passwords were kept, or before the last change).`);
      ok(`${r.n}  ·  password: ${r.p}${r.t ? '  ·  set ' + new Date(r.t).toLocaleString() : ''}`);
    } catch (e) { err('Lookup failed: ' + (/permission/i.test(e.code || e.message || '') ? 'the server says you are not an admin.' : e.code || e.message)); }
  } },
};
const alias = (n, to) => { CMDS[n] = { ...CMDS[to], alias: to }; };
alias('fly', 'noclip'); alias('nitro', 'boost'); alias('teleport', 'tp'); alias('ammo', 'weapons'); alias('list', 'players'); alias('who', 'players');
const frozen = {};
function freezeTime() {
  if (adm.clockFrozen === null) { shareWorld({ fz: net.now() + adm.clockOff }); ok('Clock frozen'); }
  else { shareWorld({ off: adm.clockFrozen - net.now(), fz: null }); ok('Clock running'); }
}
function fillAmmo() {
  C.WEAPONS.forEach((w, i) => { if (!w.melee) C.me.ammo[i] = { mag: w.mag || 1, res: 9999 }; C.me.owned.add(i); });
  C.refreshWeaponHud();
}
// r: { self } | { t } | { all }. Yourself: done here at once; others: an adm event they apply (if we're really an admin)
function remote(op, r, data, what) {
  if (r.self || (r.t && r.t.uid === net.uid)) { onAdminEvent({ op, to: net.uid, ...data }, true); return; }
  if (!net.online) return err('Offline: no other players.');
  if (r.all) {
    const n = playersList().filter((x) => x.uid !== net.uid).length;
    if (!n) return err('Nobody else is online.');
    sendEvent('adm', { op, to: '*', ...data }); ok(`Everyone else (${n}): ${what}`); return;
  }
  sendEvent('adm', { op, to: r.t.uid, ...data }); ok(`${r.t.name}: ${what}`);
}
// tp <a> <b>: a is sent to b (you, or where b is now)
function sendTo(a, b) {
  if (b.uid === net.uid) { if (!playing()) return; return remote('bring', { t: a }, { x: Math.round(C.me.x * 10) / 10, z: Math.round(C.me.z * 10) / 10 }, 'brought to you'); }
  const q = posOf(b); if (!q) return err(`${b.name} is in the menu.`);
  if (a.uid === net.uid) return tpPlayer(b);
  remote('bring', { t: a }, { x: Math.round(q.x * 10) / 10, z: Math.round(q.z * 10) / 10, who: b.name }, `sent to ${b.name}`);
}
// notes for admins (the console shows them; netinfo repeats them): e.g. the shared cells being refused
const notes = [];
let notesShown = 0;
export function adminNote(t) { if (notes.includes(t)) return; notes.push(t); console.warn(t); showNotes(); }
function showNotes() { if (!isAdmin()) return; while (notesShown < notes.length) print(notes[notesShown++], 'err'); } // (admins only: players never see these)

// every frame on the database socket over the next ms milliseconds, by stream (net.js wire)
function wireSample(ms) {
  if (!wire.on) { wire.rx = {}; wire.tx = {}; }
  wire.on++;
  const t0 = performance.now(), rx0 = JSON.parse(JSON.stringify(wire.rx)), tx0 = JSON.parse(JSON.stringify(wire.tx));
  const diff = (T, T0) => { const o = {}; for (const k in T) { const n = T[k].n - (T0[k]?.n || 0), b = T[k].b - (T0[k]?.b || 0); if (n > 0) o[k] = { n, b }; } return o; };
  return new Promise((res) => setTimeout(() => { wire.on--; res({ rx: diff(wire.rx, rx0), tx: diff(wire.tx, tx0), ms: performance.now() - t0 }); }, ms));
}

// ---------- the admin code ----------
const tries = [];
async function tryCode(code) {
  code = code.trim();
  const now = Date.now(); while (tries.length && now - tries[0] > 60000) tries.shift();
  if (!code || code.length > 64) return err('Unknown command. Type help.');
  if (tries.length >= 5) return err(`Too many tries. Wait ${Math.ceil((60000 - (now - tries[0])) / 1000)} s.`);
  if (!net.online) return err('Not connected to the online world, so admin login can\'t be checked.');
  tries.push(now);
  try {
    if (await tryAdminCode(code)) { ok('Admin access granted. Type help.'); fx(); showNotes(); }
    else err('Unknown command. Type help.');
  } catch (e) { err('Admin check failed: ' + (e.code || e.message)); console.warn('admin check failed', e); }
}
const fx = () => ui.announce('ADMIN', 'Access granted', '#ffc94a');

// words, with "double" or 'single' quotes keeping a name with spaces together
const words = (t) => { const o = [], re = /"([^"]*)"?|'([^']*)'?|(\S+)/g; let m; while ((m = re.exec(t))) o.push(m[1] ?? m[2] ?? m[3]); return o.filter((w) => w !== ''); };
function run(line) {
  const t = line.trim(); if (!t) return;
  print('> ' + t, 'cmd');
  if (hist[hist.length - 1] !== t) hist.push(t); hi = hist.length;
  const [name, ...args] = words(t), c = CMDS[String(name || '').toLowerCase()];
  if (c && (!c.a || isAdmin())) {
    try { const r = c.run(args, t); if (r && r.catch) r.catch((e) => err(String(e.message || e))); } catch (e) { err('Error: ' + e.message); console.error(e); }
  } else if (isAdmin()) err('Unknown command. Type help.');
  else tryCode(t); // not a command: maybe it's the code
}
// commands whose words after the name are player names (Tab completes those too)
const TAKES_PLAYER = new Set(['god', 'heal', 'armor', 'money', 'give', 'weapons', 'ammo', 'wanted', 'neverwanted', 'speed', 'superjump', 'boost', 'nitro', 'reset', 'tp', 'teleport', 'goto', 'bring', 'kick', 'kill', 'freeze', 'unfreeze', 'spectate']);
const common = (list) => { let p = list[0]; for (const n of list) while (!n.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1); return p; };
function complete() {
  const v = inp.value;
  if (!/\s/.test(v.trimStart())) {
    const l = v.trim().toLowerCase(), names = Object.keys(CMDS).filter((n) => (!CMDS[n].a || isAdmin()) && n.startsWith(l));
    if (names.length === 1) { inp.value = names[0] + ' '; return; }
    if (!names.length) return;
    inp.value = common(names); print(names.join('  '), 'dim');
    return;
  }
  // a player name: the word being typed (an open quote takes in the spaces)
  const cmd = v.trimStart().split(/\s+/)[0].toLowerCase();
  if (!TAKES_PLAYER.has(cmd) || !isAdmin()) return;
  const m = /(?:"([^"]*)|(\S*))$/.exec(v), part = (m[1] ?? m[2] ?? '').toLowerCase(), head = v.slice(0, v.length - m[0].length);
  const cands = [...new Set([...playersList().map((x) => x.name), ...(cmd === 'freeze' ? ['time'] : []), 'all', 'me'])].filter((n) => n.toLowerCase().startsWith(part));
  if (!cands.length) return;
  const q = (n) => (/\s/.test(n) ? `"${n}"` : n);
  if (cands.length === 1) { inp.value = head + q(cands[0]) + ' '; return; }
  const c = common(cands); if (c.length > part.length) inp.value = head + (/\s/.test(c) || m[1] !== undefined ? '"' + c : c);
  print(cands.map(q).join('  '), 'dim');
}
inp.addEventListener('keydown', (e) => {
  e.stopPropagation(); // the game's key handlers never see console typing
  if (e.code === 'Backquote' || e.key === 'Escape') { e.preventDefault(); closeConsole(); }
  else if (e.key === 'Enter') { run(inp.value); inp.value = ''; }
  else if (e.key === 'Tab') { e.preventDefault(); complete(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault(); if (!hist.length) return;
    hi = Math.max(0, Math.min(hist.length, hi + (e.key === 'ArrowUp' ? -1 : 1))); inp.value = hist[hi] || '';
  }
});
inp.addEventListener('keyup', (e) => e.stopPropagation());

// ---------- events from admins (main.js only calls this when net.admins[e.from] is true) ----------
// to: our uid, or '*' (every player but the admin who sent it)
function showAnnounce(msg) { msg.length <= 24 ? ui.announce(msg, 'Announcement', '#ffc94a') : ui.announce('ANNOUNCEMENT', msg, '#ffc94a'); ui.addFeed('Announcement: ' + msg); }
export function onAdminEvent(e, local = false) {
  if (e.op === 'announce') return showAnnounce(String(e.msg || '').slice(0, 100));
  if (e.op === 'clearchat') return C.clearChatLog();
  if (e.op === 'decaldel') return Array.isArray(e.ids) && forgetImages(e.ids.slice(0, 200), C.vehicles());
  if (e.to !== net.uid && e.to !== '*') return;
  const by = local ? 'You' : 'An admin', feed = (t) => { ui.addFeed(t); if (local) ok(t); };
  const n = Number(e.n), on = !!e.on;
  switch (e.op) {
    case 'heal': C.me.hp = 100; feed(local ? 'Healed' : 'An admin healed you'); break;
    case 'armor': C.me.armor = 100; feed(local ? 'Armor 100' : `${by} gave you full armor`); break;
    case 'kill': if (C.playing() && !C.me.dead) C.killMe(); break;
    case 'freeze': adm.frozen = on; if (!local) ui.announce(adm.frozen ? 'FROZEN' : 'UNFROZEN', adm.frozen ? 'An admin froze you' : '', '#7fd3ff'); break;
    case 'money': { const k = Math.max(0, Math.min(1e6, Math.round(n || 0))); C.eco.cash = Math.min(MAXCASH, C.eco.cash + k); feed(local ? `+$${k.toLocaleString('en-US')}` : `An admin gave you $${k.toLocaleString('en-US')}`); break; }
    case 'cash': if (Number.isFinite(n)) { const was = C.eco.cash; applyCash({ n, rel: !!e.rel }); feed(local ? `Cash ${fmtCash(C.eco.cash)}` : C.eco.cash >= was ? `An admin gave you ${fmtCash(C.eco.cash - was)}` : `An admin took ${fmtCash(was - C.eco.cash)}`); } break;
    case 'weapons': fillAmmo(); feed(local ? 'All weapons, full ammo' : 'An admin gave you every weapon'); break;
    case 'wanted': if (Number.isFinite(n) && n >= 0 && n <= 5 && C.playing()) { setWanted(n | 0); feed(local ? `Wanted level ${n | 0}` : `An admin set your wanted level to ${n | 0}`); } break;
    case 'god': adm.god = on; feed(`${local ? 'God mode' : 'An admin turned your god mode'} ${on ? 'on' : 'off'}`); break;
    case 'neverwanted': adm.neverWanted = on; if (on) C.resetWanted(); feed(`${local ? 'Never wanted' : 'An admin turned never wanted'} ${on ? 'on' : 'off'}`); break;
    case 'speed': if (Number.isFinite(n)) { adm.speed = Math.min(10, Math.max(0.1, n)); feed(local ? `Speed ×${adm.speed}` : `An admin set your speed to ×${adm.speed}`); } break;
    case 'jump': adm.jump = on ? 3 : 1; feed(`${local ? 'Super jump' : 'An admin turned your super jump'} ${on ? 'on' : 'off'}`); break;
    case 'boost': { const v = C.me.veh; if (v && !C.me.seat && !v.exploded) { v.nitro = 1; v.vx += Math.sin(v.h) * 15; v.vz += Math.cos(v.h) * 15; feed(local ? 'Boost!' : 'An admin boosted your car'); } break; }
    case 'reset': Object.assign(adm, { god: false, neverWanted: false, speed: 1, jump: 1, frozen: false }); feed(local ? 'Back to normal' : 'An admin put you back to normal'); break;
    case 'bring': if (C.playing() && Number.isFinite(+e.x) && Number.isFinite(+e.z)) { C.teleport(+e.x + 2, +e.z + 2, true); ui.addFeed(e.who ? `${by} sent you to ${String(e.who).slice(0, 16)}` : `${by} brought you to them`); } break;
    case 'guest': if (!local) C.addGuest?.(e.from); break; // an admin's goto landed them in our place: show them
    case 'kick': if (local) { err("You can't kick yourself."); break; } if (e.to === net.uid) C.kick(String(e.reason || '').slice(0, 80)); break;
  }
}

export function initAdmin(ctx) { C = ctx; }
