// Story cut-scenes: camera shots with GTA-style subtitles under letterbox bars (docs/story.md). A scene is a list of
// shots; each shot is { dur, cam: [x, y, z], look: [x, y, z], to?: { cam, look } (the camera eases there over the shot),
// line?: [who, text], title?: text (the mission name, big, in the middle), at?: () => void (runs as the shot starts) }.
// A shot can also be a function returning one (worked out as it starts, e.g. from where Flynn is standing).
// Space, Enter or Esc skips the whole scene. Every key and click is held while it plays.
import { letterbox } from '../cutscene.js';

let cur = null, subEl = null, titleEl = null, onDone = null;
const WHO = { Flynn: '#6fc1ff', Tim: '#ffb34d', Gavin: '#9be37a' };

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
  cur = null; subEl.hidden = true; titleEl.hidden = true;
  letterbox(false);
  const f = onDone; onDone = null;
  try { f?.(); } catch (e) { console.warn('cutscene done', e); }
}

export function update(dt) {
  if (!cur) return;
  cur.t += dt; cur.st += dt;
  if (cur.st >= cur.shot.dur) next();
}
// main.js updateCamera: true = the scene has the camera
export function cam(camera) {
  if (!cur || !cur.shot) return false;
  const s = cur.shot, k = ease(Math.min(1, cur.st / s.dur));
  const c = s.to ? lerp3(s.cam, s.to.cam || s.cam, k) : s.cam, l = s.to ? lerp3(s.look, s.to.look || s.look, k) : s.look;
  camera.position.set(c[0], c[1], c[2]);
  camera.lookAt(l[0], l[1], l[2]);
  return true;
}
