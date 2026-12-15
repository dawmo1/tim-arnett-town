// Story cut-scenes: camera shots with GTA-style subtitles under letterbox bars (docs/story.md). A scene is a list of
// shots; each shot is { dur, cam: [x, y, z], look: [x, y, z], to?: { cam, look } (the camera eases there over the shot),
// line?: [who, text], title?: text (the mission name, big, in the middle), at?: () => void (runs as the shot starts),
// raw?: true (no wall checks: a shot placed by hand), each?: (k, dt) => void (every frame, k = 0..1 through the shot: something moving in the shot, a car pulling up) }.
// Cinematic extras (Dain, 2026-12-14 evening: "all cutscenes super cinematic"): fov / to.fov (the lens in degrees:
// 28-40 a long lens close-up, 60+ wide; eased like the move), roll (a dutch tilt in radians, to.roll), shake (handheld
// sway in metres: every shot breathes a little, 0.012, unless set; 0 = locked off), fade ('in' | 'out' | 'both': from or
// to black over the shot's first / last 0.45 s), slow (k eased in and out more: a slower start and stop).
// A shot can also be a function returning one (worked out as it starts, e.g. from where Flynn is standing).
// Space, Enter or Esc skips the whole scene. Every key and click is held while it plays.
import { letterbox } from '../cutscene.js';
import { keep } from './mode.js';
import * as W from '../world.js';
import { camReach, ceilAt } from '../modelfloors.js';
import { rayOBB } from '../util.js';
import { calmIdles } from '../people/pose.js';

let subN = 0, subT = 0, cur = null, subEl = null, titleEl = null, onDone = null, solids = () => [];
// the vehicles the camera must stay out of (index.js: the game's vehicle list); a camera inside a car sees through its roof
export function setSolids(f) { solids = f; }
// people the camera must not sit inside (Flynn, the mission's cast): a shot of Tim framed by distance can land in Flynn's head
let people = () => [];
export function setPeople(f) { people = f; }
function offPeople(c, l) {
  for (const p of people()) {
    if (!p || Math.hypot(p.x - l[0], p.z - l[2]) < 0.8) continue; // (the subject itself)
    const py = p.y ?? c[1] - 1; if (c[1] < py - 0.2 || c[1] > py + 2.1) continue;
    let dx = c[0] - p.x, dz = c[2] - p.z; const d = Math.hypot(dx, dz);
    if (d >= 0.6) continue;
    if (d < 0.01) { dx = l[2] - c[2]; dz = c[0] - l[0]; } // (dead centre: step sideways to the view)
    const k = Math.hypot(dx, dz) || 1, push = 0.65 - d;
    c = [c[0] + dx / k * push, c[1], c[2] + dz / k * push];
  }
  return c;
}
// slide the camera from (c) toward what it looks at (l) until it's clear of every vehicle's box (+0.5 m)
const inBox = (v, p, pad) => { const dx = p[0] - v.x, dz = p[2] - v.z, s = Math.sin(v.h), co = Math.cos(v.h), y = p[1] - (v.y ?? 0); return Math.abs(dx * s + dz * co) < v.T.len / 2 + pad && Math.abs(dx * co - dz * s) < v.T.wid / 2 + pad && y < v.T.hgt + 0.4; };
function clear(c, l) {
  const list = solids().filter((v) => v && v.T && Math.abs(v.x - c[0]) < 12 && Math.abs(v.z - c[2]) < 12 && !inBox(v, l, 0)); // (not the car the subject sits in)
  for (let it = 0; it < 40; it++) {
    let hit = false;
    for (const v of list) if (inBox(v, c, 0.5)) { hit = true; break; }
    if (!hit) return c;
    // up and toward the subject a little each step
    const dx = l[0] - c[0], dy = l[1] - c[1], dz = l[2] - c[2], d = Math.hypot(dx, dy, dz) || 1;
    c = [c[0] + dx / d * 0.15, c[1] + 0.12, c[2] + dz / d * 0.15];
  }
  return c;
}
// walls, floors and ceilings between the subject (l) and the camera (c): the camera comes in to just this side of them.
// Indoors a shot set up by distance can land in the next room or outside the house; outdoors one behind a house or a
// shop sees through its walls (Dain, 2026-12-13). Outdoors the ray starts 0.9 m out from the subject, so the wall someone
// stands against (or a shot of a door) isn't counted.
function blocked(c, l) {
  let dx = c[0] - l[0], dy = c[1] - l[1], dz = c[2] - l[2]; const d = Math.hypot(dx, dy, dz); if (d < 0.3) return 1;
  dx /= d; dy /= d; dz /= d;
  const indoor = ceilAt(l[0], l[2], l[1], 0.02) < Infinity, t0 = indoor ? 0 : Math.min(0.9, d * 0.5);
  // a camera out in the open aimed at a point inside (a house front framed on its door): the walls in between are the
  // shot, so they don't pull it in (it used to come in through the front window and end up on the stairs)
  // (a map building you can't walk into, framed on a point inside it, is the same: walls all round, no ceiling)
  const wallsOk = (indoor || shut(l)) && ceilAt(c[0], c[2], c[1], 0.02) === Infinity && !shut(c);
  const ox = l[0] + dx * t0, oy = l[1] + dy * t0, oz = l[2] + dz * t0, span = d - t0;
  let t = wallsOk ? span : Math.min(span, W.rayBuildings(ox, oy, oz, dx, dy, dz, span));
  if (!wallsOk) t = Math.min(t, camReach(ox, oy, oz, dx, dy, dz, t));
  // a parked car between the two: the camera comes in to this side of it (a shot through a car's windows, Dain 2026-12-14)
  for (const v of solids()) {
    if (!v || !v.T || Math.abs(v.x - (l[0] + c[0]) / 2) > d / 2 + 6 || Math.abs(v.z - (l[2] + c[2]) / 2) > d / 2 + 6 || inBox(v, l, 0.3)) continue;
    const s = Math.sin(v.h), co = Math.cos(v.h), hy = (v.T.hgt || 1.5) / 2;
    const tv = rayOBB(ox, oy, oz, dx, dy, dz, v.x, (v.y ?? 0) + hy, v.z, s, co, v.T.len / 2 + 0.2, hy + 0.1, co, -s, v.T.wid / 2 + 0.2);
    if (tv < t) t = Math.max(0, tv - 0.3);
  }
  if (t >= span - 0.01) return 1;
  return Math.max(0.35, t0 + t - 0.35) / d; // (the share of the way out the camera may go)
}
// walled in on all four sides within 30 m (inside a building's footprint)
function shut(p) {
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (W.rayBuildings(p[0], p[1], p[2], dx, 0, dz, 30) >= 30) return false;
  return true;
}
// shots without their own move drift a little (a slow push in and a slight orbit): nothing in a scene sits dead still
function drift(s, k, i) {
  const c = s.cam, l = s.look, dx = c[0] - l[0], dz = c[2] - l[2], a = (i % 2 ? 1 : -1) * 0.07 * k, f = 1 - 0.1 * k;
  const ca = Math.cos(a), sa = Math.sin(a);
  return [l[0] + (dx * ca - dz * sa) * f, c[1] + 0.12 * k, l[2] + (dx * sa + dz * ca) * f];
}
const WHO = { Flynn: '#6fc1ff', Tim: '#ffb34d', Gavin: '#9be37a', Lisa: '#f28bd0', Connor: '#c9a6ff', Crisp: '#ff7a6b', Tae: '#ffd23f', Josh: '#7ad7ff', Eric: '#ff9f43', 'Gavin W': '#b5f56b', Glenn: '#5ec8c8', Meese: '#e0c070', Guard: '#c0c0c0' };

function dom() {
  if (subEl) return;
  subEl = Object.assign(document.createElement('div'), { id: 'storySub' }); subEl.hidden = true;
  titleEl = Object.assign(document.createElement('div'), { id: 'storyTitle' }); titleEl.hidden = true;
  document.body.append(subEl, titleEl);
}
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const ease = (k) => k * k * (3 - 2 * k);
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// swallow input while a scene plays (capture on window runs before the game's own listeners)
const SKIP = new Set(['Space', 'Enter', 'Escape']);
function block(e) {
  if (!cur) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.type === 'keydown' && SKIP.has(e.code) && !e.repeat && cur.t > 0.6) finish();
}
for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu']) window.addEventListener(t, block, { capture: true, passive: false });

let baseFov = null, fadeEl = null;
function fader() {
  if (!fadeEl) { fadeEl = Object.assign(document.createElement('div'), { id: 'storyFade' }); Object.assign(fadeEl.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', zIndex: '40' }); document.body.append(fadeEl); }
  return fadeEl;
}
export function play(shots, done) {
  dom(); calmIdles(true);
  cur = { shots, i: -1, t: 0, st: 0, shot: null };
  onDone = done || null;
  letterbox(true);
  next();
}
function overLine() {
  const ev = document.getElementById('evMission'), r = ev && ev.offsetHeight ? ev.getBoundingClientRect() : null;
  subEl.style.bottom = r && r.height > 4 ? `${Math.round(innerHeight - r.top + 8)}px` : '';
}
export const active = () => !!cur;
export const where = () => (cur && cur.shot ? { i: cur.i, k: cur.st / cur.shot.dur, n: cur.shots.length } : null); // (debug / testing)
// a subtitle during play (no bars, no camera: a phone call while you drive, someone shouting in a fight)
export function sub(who, text, secs = 3.5) {
  dom(); if (cur) return;
  subEl.innerHTML = `<b style="color:${WHO[who] || '#fff'}">${keep(esc(who))}:</b> ${keep(esc(text))}`; subEl.hidden = false; subT = secs;
  // out of a scene the mission line is up too (bottom centre): the subtitle goes just above it, however tall it is (a
  // two-row line used to have the subtitle printed on top of it)
  overLine();
}

function next() {
  cur.i++; cur.st = 0;
  if (cur.i >= cur.shots.length) { finish(); return; }
  const s = cur.shots[cur.i];
  cur.shot = typeof s === 'function' ? s() : s;
  try { cur.shot.at?.(); } catch (e) { console.warn('cutscene', e); }
  const L = cur.shot.line;
  if (L) { subEl.innerHTML = `<b style="color:${WHO[L[0]] || '#fff'}">${keep(esc(L[0]))}:</b> ${keep(esc(L[1]))}`; subEl.hidden = false; subEl.style.bottom = ''; }
  else subEl.hidden = true;
  if (cur.shot.title) { titleEl.textContent = cur.shot.title; titleEl.hidden = false; titleEl.classList.remove('on'); void titleEl.offsetWidth; titleEl.classList.add('on'); }
}
let closed = 0;
export const closedAt = () => closed; // (story index.js ownsEsc)
function finish() {
  if (!cur) return;
  closed = performance.now();
  cur = null; subEl.hidden = true; subT = 0; titleEl.hidden = true; calmIdles(false);
  if (fadeEl) fadeEl.style.opacity = '0';
  letterbox(false);
  const f = onDone; onDone = null;
  try { f?.(); } catch (e) { console.warn('cutscene done', e); }
}

export function update(dt) {
  if (subT > 0 && !cur && ((subN = (subN + 1) % 12) === 0)) overLine(); // (the line under it changed)
  if (subT > 0 && (subT -= dt) <= 0 && !cur) subEl.hidden = true;
  if (!cur) return;
  cur.t += dt; cur.st += dt;
  try { cur.shot.each?.(Math.min(1, cur.st / cur.shot.dur), dt); } catch (e) { console.warn('cutscene', e); }
  if (cur.st >= cur.shot.dur) next();
}
// main.js updateCamera: true = the scene has the camera
let reach = 1, reachShot = null, reachAt = 0;
let held = null;
// a fixed camera outside any scene (no bars, no input taken): the mock game on Flynn's TV. hold(null) lets go.
export function hold(c, l) { held = c ? { c, l } : null; const h = document.getElementById('hud'); if (h) h.style.visibility = held ? 'hidden' : ''; }
export function cam(camera) {
  if (!cur && held) { camera.position.set(held.c[0], held.c[1], held.c[2]); camera.lookAt(held.l[0], held.l[1], held.l[2]); return true; }
  if (!cur || !cur.shot) return false;
  const s = cur.shot, k0 = Math.min(1, cur.st / s.dur), k = s.slow ? ease(ease(k0)) : ease(k0);
  if (baseFov === null || !cur.fovSet) { if (!cur.fovSet) { baseFov = camera.fov; cur.fovSet = true; } }
  const fov = s.fov ? (s.to?.fov ? s.fov + (s.to.fov - s.fov) * k : s.fov) : baseFov;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (s.fade) { const a = s.fade === 'in' || s.fade === 'both' ? Math.max(0, 1 - cur.st / 0.45) : 0, b = s.fade === 'out' || s.fade === 'both' ? Math.max(0, 1 - (s.dur - cur.st) / 0.45) : 0; fader().style.opacity = String(Math.min(1, Math.max(a, b))); }
  else if (fadeEl && fadeEl.style.opacity !== '0') fadeEl.style.opacity = '0';
  const l = s.to ? lerp3(s.look, s.to.look || s.look, k) : s.look;
  const c0 = s.to ? lerp3(s.cam, s.to.cam || s.cam, k) : drift(s, k, cur.i);
  let c = s.inCar ? c0 : offPeople(clear(c0, l), l); // (inCar: a camera inside a cab, placed by hand)
  // something in the way: in at once; clear again: back out gently (a ray grazing a corner frame to frame flickered)
  const now = performance.now(), dt = Math.min(0.1, (now - reachAt) / 1000), want = s.raw ? 1 : blocked(c, l); reachAt = now; // (raw: a shot placed by hand, no wall checks)
  if (reachShot !== s) { reachShot = s; reach = want; } else reach = want < reach ? want : Math.min(want, reach + dt * 0.8);
  if (reach < 1) c = lerp3(l, c, reach);
  const gh = W.groundHeight(c[0], c[2]); if (l[1] > gh - 50) c[1] = Math.max(c[1], gh + 0.35); // (never under the lawn on a slope; a room built under the street is left alone)
  // handheld: a slow sway (two sines per axis, never repeating quite the same), more when the shot asks for it
  const sh = s.shake ?? 0.012, T = cur.t;
  if (sh) { c = [c[0] + (Math.sin(T * 0.9) * 0.6 + Math.sin(T * 2.3 + 1) * 0.4) * sh, c[1] + (Math.sin(T * 1.3 + 2) * 0.6 + Math.sin(T * 3.1) * 0.4) * sh, c[2] + (Math.sin(T * 1.1 + 4) * 0.6 + Math.sin(T * 2.7 + 3) * 0.4) * sh]; }
  camera.position.set(c[0], c[1], c[2]);
  camera.lookAt(l[0], l[1], l[2]);
  const roll = s.roll ? (s.to?.roll != null ? s.roll + (s.to.roll - s.roll) * k : s.roll) : 0;
  if (roll) camera.rotateZ(roll);
  return true;
}
