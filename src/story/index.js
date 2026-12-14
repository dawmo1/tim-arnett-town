// Story mode's mission runner (docs/story.md). Only runs in story mode (mode.js STORY). Each mission is a small module in
// ./missions with { id, title, start: { x, z }, begin(run), step(run, dt) }; the runner gives them a run object (the
// street-event kit's shape: people, cars, props, marks, so kit.js markers, scripted people and cars all work) plus
// pass() / fail(reason). The next mission's start is a yellow blip with its letter; walk into the marker to start it.
// Checkpoints (Dain, 2026-12-14: a fail left you stuck): a mission calls run.checkpoint(id, data) as it reaches a stage;
// a fail shows MISSION FAILED, then a fade restarts it at the last checkpoint (M.begin(run, id, data); id null = the top).
// Progress is kept in this browser (localStorage tat-story-progress) and, with the rest of story mode's save, on your
// account (net.js storyPush / boot.js storyPull); story mode still never joins the shared world.
import { STORY, keep } from './mode.js';
import * as cut from './cutscene.js';
import { K, dropMarker, marker, clearMission, mission as line, timer, carGone, unseen, dropScripted, text, textReply } from '../events/kit.js';
import m1 from './missions/m1.js';
import m2 from './missions/m2.js';
import m3 from './missions/m3.js';
import tae, { TAE_TEXT } from './missions/tae.js';
import * as escape from './escape.js';
import * as rage from './rage.js';
import * as screens from './screens.js';
import { storyPush } from '../net.js';

export const MISSIONS = [m1, m2, m3];
export const SIDES = [tae]; // side jobs: started by a text reply, not a marker; they never move the story on
const findM = (id) => MISSIONS.find((m) => m.id === id) || SIDES.find((m) => m.id === id);
const SAVE = 'tat-story-progress';
let ctx = null, run = null, startMark = null, startRun = null, failT = 0, armed = false, retry = null, restarting = false;
let prog = { done: [], free: 0 }; // free: seconds of freeplay since the last mission passed (a mission with `wait` needs that many)
try { const p = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (p && Array.isArray(p.done)) prog = { free: 0, ...p }; } catch { /* private mode */ }
let saveT = 0, pushT = 20;
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(prog)); } catch { /* private mode */ } };

// main.js: { scene, me(), lock(), waypoint(x, z), clearWaypoint(x, z), announce(t, sub, col), feed(t), place(x, y, z, h),
// camBehind(h), sound(k) }
export function initStory(c) { ctx = c; cut.setSolids(() => K.ctx?.vehicles() || []); cut.setPeople(() => [ctx.me(), ...(run?.people || [])]); for (const M of MISSIONS) M._me = () => ctx.me(); escape.initEscape(() => ctx.me()); }
export { escape };
// M.auto (Mission 1): starts by itself as story mode begins, so nobody walks past the opening (Dain, 2026-12-13);
// after a fail it's the usual marker
let autoUsed = false;
export const autoNext = () => { const M = nextMission(); return !!M && !!M.auto && !autoUsed && ready(M); };
export const nextMission = () => MISSIONS.find((m) => !prog.done.includes(m.id)) || null;
export const busy = () => !!run || cut.active();
// a cut-scene or a TV screen has the keys: Esc there skips or quits it, and the mouse lock the browser lets go of on
// that same Esc mustn't open the pause menu (main.js pointerlockchange)
export const ownsEsc = () => cut.active() || screens.showing() || performance.now() - Math.max(cut.closedAt(), screens.closedAt()) < 700;
export const cutscene = () => cut.active();
export const cam = (camera) => cut.cam(camera);
export const progress = () => ({ done: [...prog.done], cur: run ? run.M.id : null });

function newRun(M) {
  return { M, t: 0, st: null, people: [], cars: [], props: [], marks: [], done: false, ctx, cp: null, cpData: null,
    checkpoint: (id, data = null) => { const r = run; if (!r || r.done) return; r.cp = id; r.cpData = data; prog.cp = { m: M.id, id, data }; save(); },
    cut: (shots, done) => { ctx.lock(); cut.play(shots, done); },
    line: (text, secs = 0) => line(run, keep(text), secs),
    drop: (m) => dropMarker(run, m), pass: (sub) => end(true, sub), fail: (why) => end(false, why) };
}
function begin(M, cp = null, data = null) {
  if (startMark) { dropMarker(startRun, startMark); startMark = null; }
  if (cp && ctx.me()?.veh) ctx.eject?.(); // (a checkpoint starts on foot unless it seats him itself)
  run = newRun(M); run.cp = cp; run.cpData = data;
  try { return M.begin(run, cp, data); } catch (e) { console.warn('story', M.id, e); end(false, 'Something went wrong'); }
}
// after a fail: everything a half-played stage can leave behind goes, then the mission starts again at its checkpoint
async function restart(R) {
  if (restarting) return;
  restarting = true;
  try { await restartNow(R); } finally { restarting = false; }
}
async function restartNow(R) {
  ctx.fade(true);
  await new Promise((r) => setTimeout(r, 700));
  cut.hold(null); screens.hide(); if (cut.active()) cut.play([], null);
  if (rage.busy()) rage.stop();
  if (ctx.room()) ctx.leaveRoom();
  ctx.eject?.(); ctx.clearWanted(); ctx.lock();
  const M = findM(R.m);
  if (!M || prog.done.includes(M.id) || run) { ctx.fade(false); return; }
  try { await begin(M, R.id, R.data); } catch (e) { console.warn('story restart', e); }
  setTimeout(() => ctx.fade(false), 400); // (a checkpoint that set itself up out of sight lifts the black now)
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
  for (const g of r.props) g.parent?.remove(g);
  cut.hold(null); screens.hide(); // (failed mid-game: let go of the TV and the camera)
  for (const m of [...r.marks]) dropMarker(r, m);
  timer(r, null); clearMission(r);
  if (r.wp) ctx.clearWaypoint(r.wp.x, r.wp.z);
}
function end(ok, sub) {
  if (!run || run.done) return;
  const r = run; r.done = true;
  if (cut.active()) cut.play([], null); // (a fail mid-scene: the bars go)
  cleanup(r); run = null;
  if (ok && r.M.side) { // a side job: done, but the story's own clock and texts carry on as they were
    if (!prog.done.includes(r.M.id)) prog.done.push(r.M.id);
    prog.cp = null; if (r.M.id === 'tae') prog.tae = 'done'; save(); setTimeout(storyPush, 1500);
    ctx.announce('SIDE JOB DONE', r.M.title, '#f0c850'); ctx.sound?.('pass');
  } else if (ok) {
    if (!prog.done.includes(r.M.id)) prog.done.push(r.M.id);
    prog.free = 0; prog.texted = null; prog.cp = null; save(); setTimeout(storyPush, 1500); // (the pass's cash lands first)
    ctx.announce('MISSION PASSED', sub || r.M.title, '#f0c850'); ctx.sound?.('pass');
  } else {
    ctx.announce('MISSION FAILED', keep(sub || ''), '#e5484d'); ctx.feed?.(keep(`Mission failed${sub ? ': ' + sub : ''}`));
    retry = { m: r.M.id, id: r.cp, data: r.cpData, t: 3.5 }; // (updateStory: once he's back on his feet, from the checkpoint)
  }
}

export function updateStory(dt) {
  if (!STORY || !ctx) return;
  if ((pushT -= dt) <= 0) { pushT = 20; storyPush(); } // (the account copy: only sent when something changed)
  cut.update(dt);
  const me = ctx.me(); if (!me) return;
  escape.update(dt, (x, z) => !unseen(x, z, 60), !!run);
  rage.update(dt, (!run || !!run.free) && !cut.active() && !me.dead && !ctx.paused?.());
  if (run) {
    run.t += dt;
    if (me.dead) { run.fail('You died'); return; }
    try { run.M.step(run, dt); } catch (e) { console.warn('story', run.M.id, e); run.fail('Something went wrong'); }
    return;
  }
  if (restarting) return;
  if (retry) { // a fail: wait out the banner (and the respawn, if he died), then go again
    if (me.dead || ctx.paused?.()) return;
    if ((retry.t -= dt) <= 0) { const R = retry; retry = null; restart(R); }
    return;
  }
  if (failT > 0) { failT -= dt; return; }
  if (sideJobs()) return; // (only ever between missions: never during one, a fail's retry or a cut-scene)
  const M = nextMission();
  if (!M) return;
  if (!ready(M)) { // (freeplay first: the clock only runs while you play, not in a cut-scene or the pause menu)
    if (!cut.active() && !me.dead && !ctx.paused?.()) { prog.free += dt; if ((saveT -= dt) <= 0) { saveT = 10; save(); } }
    return;
  }
  if (M.text && prog.texted !== M.id) { prog.texted = M.id; save(); if (M.replies) textReply(M.text[0], M.text[1], M.replies); else text(M.text[0], M.text[1]); }
  const cp = prog.cp && prog.cp.m === M.id ? prog.cp : null; // (quit mid-mission last time: carry on from its checkpoint)
  if (M.auto && !autoUsed) { autoUsed = true; if (cp) restart(cp); else begin(M); return; } // (a new story opens on the first mission's cut-scene, once a session)
  const S = M.start; // (can move: Mission 2 starts where the last one left him)
  if (startMark && (startMark.userData.mid !== M.id || Math.hypot(startMark.position.x - S.x, startMark.position.z - S.z) > 3)) { dropMarker(startRun, startMark); startMark = null; }
  if (!startMark) { startRun = { marks: [] }; startMark = marker(startRun, S.x, S.z, 0xffd23f, 1.4, 2.2); startMark.userData.mid = M.id; }
  // walk into it on foot (not in a car, not dead, no stars); only once you've been out of it (not right as you spawn)
  const d = Math.hypot(me.x - S.x, me.z - S.z);
  if (d > 2.2) armed = true;
  else if (armed && d < 1.4 && !me.veh && !me.dead && !(ctx.stars?.() > 0)) { armed = false; if (cp) restart(cp); else begin(M); }
}
const ready = (M) => !M.wait || prog.free >= M.wait;
// Tae's text, half a minute into the freeplay after Mission 2 (Dain, 2026-12-14): answer it and his side job starts
let taeSent = false;
function sideJobs() {
  if (cut.active() || !prog.done.includes('m2') || prog.tae === 'done' || prog.tae === 'declined') return false;
  if (prog.cp && prog.cp.m !== 'tae') return false; // (a main mission left half done: that one picks up first)
  const cp = prog.cp && prog.cp.m === 'tae' ? prog.cp : null;
  if (prog.tae === 'accepted') { begin(tae, cp?.id || null, cp?.data || null); return true; }
  if (prog.done.includes('m3')) { if (!prog.tae) return false; } // (Mission 3 already played: no new offer, but an answered or resent one stands)
  if (!prog.tae || (prog.tae === 'texted' && !taeSent)) { // (a reload loses the phone's threads: send it again)
    if ((prog.free || 0) < 30) return false;
    taeSent = true; prog.tae = 'texted'; save();
    text('Tae', TAE_TEXT, [
      { label: "lmaooo say less. on my way", act: () => { if (prog.tae !== 'texted') return; prog.tae = 'accepted'; save(); if (run) setTimeout(() => text('Tae', 'bet. when ur free 👀'), 1500); } },
      { label: "nah i'm good", act: () => { if (prog.tae !== 'texted') return; prog.tae = 'declined'; save(); setTimeout(() => text('Tae', "ur loss bro 😭"), 1500); } },
    ]);
  }
  return false;
}
// the next mission's start: a yellow blip with Flynn's letter; during one, whatever the mission points at
export function blips() {
  if (!STORY) return [];
  const car = escape.blip(), withCar = (list) => (car && !list.some((b) => b.name === car.name) ? [...list, car] : list);
  if (run) return withCar(run.M.blips?.(run) || []);
  const M = nextMission();
  return withCar(M && failT <= 0 && !retry && !restarting && ready(M) ? [{ x: M.start.x, z: M.start.z, color: '#ffd23f', size: 7, label: 'F', name: M.title }] : []);
}
// the rage meter (main.js: the yellow bar under the minimap, V to hit the vape, melee damage and run speed)
export { rage };
// a corner store's counter in story mode: vapes (once a mission has asked for one, or once the meter's going)
export function counterItems() {
  if (!STORY || !(rage.on() || (run && run.M.vapeBought))) return [];
  return [{ label: 'Vape', sub: `10 hits${rage.hits() ? ` · ${rage.hits()} left` : ''}`, price: 25, ok: () => true,
    buy: () => { rage.giveVape(); if (!rage.on()) rage.introduce(); if (run && run.M.vapeBought) run.M.vapeBought(run); } }];
}
// a bullet (ray o + d * t, t = where it stopped) or a punch / swing in front of (x, z): a mission's own target (true if it hit)
export const shot = (o, d, t) => !!(run && !run.done && run.M.shot?.(run, o, d, t));
export const melee = (x, z, fx, fz, r) => !!(run && !run.done && run.M.melee?.(run, x, z, fx, fz, r));
// debug / testing
export function forceStart(id, cp = null, data = null) { const M = findM(id); retry = null; if (M && !run) begin(M, cp, data); return !!M; }
export function setProgress(p) { Object.assign(prog, p); save(); } // (debug / testing)
export function resetProgress() { prog = { done: [], free: 0 }; save(); }
export function skipWait() { prog.free = 1e6; } // (debug / testing)
export const current = () => run; // (debug / testing)

// leaving the page: one last upload (best effort)
if (STORY) addEventListener('pagehide', () => storyPush());
export const debugState = () => ({ retry, restarting, failT }); // (debug / testing)
