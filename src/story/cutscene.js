// Story cut-scenes: camera shots with GTA-style subtitles under letterbox bars (docs/story.md). A scene is a list of
// shots; each shot is { dur, cam: [x, y, z], look: [x, y, z], to?: { cam, look } (the camera eases there over the shot),
// line?: [who, text], title?: text (the mission name, big, in the middle), at?: () => void (runs as the shot starts),
// each?: (k, dt) => void (every frame, k = 0..1 through the shot: something moving in the shot, a car pulling up) }.
// A shot can also be a function returning one (worked out as it starts, e.g. from where Flynn is standing).
// Space, Enter or Esc skips the whole scene. Every key and click is held while it plays.
import { letterbox } from '../cutscene.js';
import * as W from '../world.js';
import { camReach, ceilAt } from '../modelfloors.js';

let subT = 0, cur = null, subEl = null, titleEl = null, onDone = null, solids = () => [];
// the vehicles the camera must stay out of (index.js: the game's vehicle list); a camera inside a car sees through its roof
export function setSolids(f) { solids = f; }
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
// walls, floors and ceilings between the subject (l) and the camera (c): the camera comes in to just this side of them
// (indoors a shot set up by distance can land in the next room or outside the house)
function inRoom(c, l) {
  if (ceilAt(l[0], l[2], l[1], 0.02) === Infinity) return c; // (only for a subject indoors: outdoor shots of a house look at its walls)
  let dx = c[0] - l[0], dy = c[1] - l[1], dz = c[2] - l[2]; const d = Math.hypot(dx, dy, dz); if (d < 0.3) return c;
  dx /= d; dy /= d; dz /= d;
  let t = Math.min(d, W.rayBuildings(l[0], l[1], l[2], dx, dy, dz, d));
  t = Math.min(t, camReach(l[0], l[1], l[2], dx, dy, dz, t));
  if (t >= d - 0.01) return c;
  t = Math.max(0.35, t - 0.3);
  return [l[0] + dx * t, l[1] + dy * t, l[2] + dz * t];
}
const WHO = { Flynn: '#6fc1ff', Tim: '#ffb34d', Gavin: '#9be37a', Lisa: '#f28bd0', Connor: '#c9a6ff', Crisp: '#ff7a6b' };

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

export function play(shots, done) {
  dom();
  cur = { shots, i: -1, t: 0, st: 0, shot: null };
  onDone = done || null;
  letterbox(true);
  next();
}
export const active = () => !!cur;
// a subtitle during play (no bars, no camera: a phone call while you drive, someone shouting in a fight)
export function sub(who, text, secs = 3.5) {
  dom(); if (cur) return;
  subEl.innerHTML = `<b style="color:${WHO[who] || '#fff'}">${esc(who)}:</b> ${esc(text)}`; subEl.hidden = false; subT = secs;
}

function next() {
  cur.i++; cur.st = 0;
  if (cur.i >= cur.shots.length) { finish(); return; }
  const s = cur.shots[cur.i];
  cur.shot = typeof s === 'function' ? s() : s;
  try { cur.shot.at?.(); } catch (e) { console.warn('cutscene', e); }
  const L = cur.shot.line;
  if (L) { subEl.innerHTML = `<b style="color:${WHO[L[0]] || '#fff'}">${esc(L[0])}:</b> ${esc(L[1])}`; subEl.hidden = false; }
  else subEl.hidden = true;
  if (cur.shot.title) { titleEl.textContent = cur.shot.title; titleEl.hidden = false; titleEl.classList.remove('on'); void titleEl.offsetWidth; titleEl.classList.add('on'); }
}
function finish() {
  if (!cur) return;
  cur = null; subEl.hidden = true; subT = 0; titleEl.hidden = true;
  letterbox(false);
  const f = onDone; onDone = null;
  try { f?.(); } catch (e) { console.warn('cutscene done', e); }
}

export function update(dt) {
  if (subT > 0 && (subT -= dt) <= 0 && !cur) subEl.hidden = true;
  if (!cur) return;
  cur.t += dt; cur.st += dt;
  try { cur.shot.each?.(Math.min(1, cur.st / cur.shot.dur), dt); } catch (e) { console.warn('cutscene', e); }
  if (cur.st >= cur.shot.dur) next();
}
// main.js updateCamera: true = the scene has the camera
export function cam(camera) {
  if (!cur || !cur.shot) return false;
  const s = cur.shot, k = ease(Math.min(1, cur.st / s.dur));
  const l = s.to ? lerp3(s.look, s.to.look || s.look, k) : s.look, c = inRoom(clear(s.to ? lerp3(s.cam, s.to.cam || s.cam, k) : s.cam, l), l);
  camera.position.set(c[0], c[1], c[2]);
  camera.lookAt(l[0], l[1], l[2]);
  return true;
}
