// Story mode's mission runner (docs/story.md). Only runs in story mode (mode.js STORY). Each mission is a small module in
// ./missions with { id, title, start: { x, z }, begin(run), step(run, dt) }; the runner gives them a run object (the
// street-event kit's shape: people, cars, props, marks, so kit.js markers, scripted people and cars all work) plus
// pass() / fail(reason). The next mission's start is a yellow blip with its letter; walk into the marker to start it.
// Progress lives in this browser only (localStorage tat-story-progress), never online.
import { STORY } from './mode.js';
import * as cut from './cutscene.js';
import { K, dropMarker, marker, clearMission, mission as line, timer, carGone, unseen, dropScripted } from '../events/kit.js';
import m1 from './missions/m1.js';

export const MISSIONS = [m1];
const SAVE = 'tat-story-progress';
let ctx = null, run = null, startMark = null, startRun = null, failT = 0, armed = false;
let prog = { done: [] };
try { const p = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (p && Array.isArray(p.done)) prog = p; } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(prog)); } catch { /* private mode */ } };

// main.js: { scene, me(), lock(), waypoint(x, z), clearWaypoint(x, z), announce(t, sub, col), feed(t), place(x, y, z, h),
// camBehind(h), sound(k) }
export function initStory(c) { ctx = c; }
export const nextMission = () => MISSIONS.find((m) => !prog.done.includes(m.id)) || null;
export const busy = () => !!run || cut.active();
export const cutscene = () => cut.active();
export const cam = (camera) => cut.cam(camera);
export const progress = () => ({ done: [...prog.done], cur: run ? run.M.id : null });

function newRun(M) {
  return { M, t: 0, st: null, people: [], cars: [], props: [], marks: [], done: false, ctx,
    cut: (shots, done) => { ctx.lock(); cut.play(shots, done); },
    line: (text, secs = 0) => line(run, text, secs),
    pass: (sub) => end(true, sub), fail: (why) => end(false, why) };
}
function begin(M) {
  if (startMark) { dropMarker(startRun, startMark); startMark = null; }
  run = newRun(M);
  try { M.begin(run); } catch (e) { console.warn('story', M.id, e); end(false, 'Something went wrong'); }
}
function cleanup(r) {
  try { r.M.end?.(r); } catch (e) { console.warn('story end', e); }
  for (const w of r.people) if (w.mode === 'script') dropScripted(w);
  for (const v of r.cars) {
    if (carGone(v)) continue;
    v.keep = false; v.mission = false;
    if (v === K.P.veh || v.driver) continue;
    if (unseen(v.x, v.z, 60)) K.ctx.remove?.(v);
  }
  for (const m of [...r.marks]) dropMarker(r, m);
  timer(r, null); clearMission(r);
  if (r.wp) ctx.clearWaypoint(r.wp.x, r.wp.z);
}
function end(ok, sub) {
  if (!run || run.done) return;
  const r = run; r.done = true;
  if (cut.active()) cut.play([], null); // (a fail mid-scene: the bars go)
  cleanup(r); run = null;
  if (ok) {
    if (!prog.done.includes(r.M.id)) prog.done.push(r.M.id);
    save();
    ctx.announce('MISSION PASSED', sub || r.M.title, '#f0c850'); ctx.sound?.('pass');
  } else {
    ctx.announce('MISSION FAILED', sub || '', '#e5484d'); ctx.feed?.(`Mission failed${sub ? ': ' + sub : ''}`);
    failT = 4; // (the start blip comes back after a moment: walk in again to retry)
  }
}

export function updateStory(dt) {
  if (!STORY || !ctx) return;
  cut.update(dt);
  const me = ctx.me(); if (!me) return;
  if (run) {
    run.t += dt;
    if (me.dead) { run.fail('You died'); return; }
    try { run.M.step(run, dt); } catch (e) { console.warn('story', run.M.id, e); run.fail('Something went wrong'); }
    return;
  }
  if (failT > 0) { failT -= dt; return; }
  const M = nextMission();
  if (!M) return;
  if (!startMark) { startRun = { marks: [] }; startMark = marker(startRun, M.start.x, M.start.z, 0xffd23f, 1.4, 2.2); }
  // walk into it on foot (not in a car, not dead, no stars); only once you've been out of it (not right as you spawn)
  const d = Math.hypot(me.x - M.start.x, me.z - M.start.z);
  if (d > 2.2) armed = true;
  else if (armed && d < 1.4 && !me.veh && !me.dead && !(ctx.stars?.() > 0)) { armed = false; begin(M); }
}
// the next mission's start: a yellow blip with Flynn's letter; during one, whatever the mission points at
export function blips() {
  if (!STORY) return [];
  if (run) return run.M.blips?.(run) || [];
  const M = nextMission();
  return M && failT <= 0 ? [{ x: M.start.x, z: M.start.z, color: '#ffd23f', size: 7, label: 'F', name: M.title }] : [];
}
// debug / testing
export function forceStart(id) { const M = MISSIONS.find((m) => m.id === id); if (M && !run) begin(M); return !!M; }
export function resetProgress() { prog = { done: [] }; save(); }
export const current = () => run; // (debug / testing)
