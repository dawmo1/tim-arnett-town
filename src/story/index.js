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
import { K, dropMarker, marker, clearMission, mission as line, timer, carGone, unseen, dropScripted, text, textReply, answer } from '../events/kit.js';
import m1 from './missions/m1.js';
import m2 from './missions/m2.js';
import { tvHint, tvPlay, tvBusy } from './missions/m2.js';
import m3 from './missions/m3.js';
import m4 from './missions/m4.js';
import m5 from './missions/m5.js';
import m6 from './missions/m6.js';
import drop from './missions/drop.js';
import tae from './missions/tae.js';
import josh from './missions/josh.js';
import pizza from './missions/pizza.js';
import sickday from './missions/sickday.js';
import gavinw from './missions/gavinw.js';
import * as escape from './escape.js';
import * as prep from './prep.js';
import * as rage from './rage.js';
import * as screens from './screens.js';
import { storyPush } from '../net.js';
import * as phone from '../phone.js';

export const MISSIONS = [m1, m2, m3, m4, m5, m6];
export const SIDES = [tae, josh, pizza, sickday, gavinw, drop]; // side jobs: started by a text reply, not a marker; they never move the story on
const findM = (id) => MISSIONS.find((m) => m.id === id) || SIDES.find((m) => m.id === id);
const SAVE = 'tat-story-progress';
let ctx = null, run = null, startMark = null, startRun = null, failT = 0, armed = false, retry = null, restarting = false;
let prog = { done: [], free: 0 }; // free: seconds of freeplay since the last mission passed (a mission with `wait` needs that many)
try { const p = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (p && Array.isArray(p.done)) prog = { free: 0, ...p }; } catch { /* private mode */ }
prog.side = prog.side || {}; if (prog.tae && !prog.side.tae) prog.side.tae = prog.tae; // (side job answers; older saves kept Tae's in prog.tae)
if (prog.side.eric && !prog.side.pizza) { prog.side.pizza = prog.side.eric; delete prog.side.eric; } // (the Pizza Run was Eric's 'eric' until 2026-12-14 evening)
if (prog.cp?.m === 'eric') prog.cp.m = 'pizza';
let saveT = 0, pushT = 20, ruinSet = false;
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(prog)); } catch { /* private mode */ } };

// main.js: { scene, me(), lock(), waypoint(x, z), clearWaypoint(x, z), announce(t, sub, col), feed(t), place(x, y, z, h),
// camBehind(h), sound(k) }
export function initStory(c) { ctx = c; cut.setSolids(() => K.ctx?.vehicles() || []); cut.setPeople(() => [ctx.me(), ...(run?.people || [])]); for (const M of MISSIONS) M._me = () => ctx.me(); escape.initEscape(() => ctx.me(), (v, n) => ctx.hurtCar?.(v, n)); }
export { escape };
// M.auto (Mission 1): starts by itself as story mode begins, so nobody walks past the opening (Dain, 2026-12-13);
// after a fail it's the usual marker
let autoUsed = false;
export const autoNext = () => { const M = nextMission(); return !!M && !!M.auto && !autoUsed && ready(M); };
export const nextMission = () => MISSIONS.find((m) => !prog.done.includes(m.id)) || null;
export const busy = () => !!run || cut.active();
// a main mission left half done (Dain 2026-12-15: a rejoin puts Flynn at home with the Escape in the driveway, unless he
// was mid-mission: then where he was, the Escape parked nearby)
export const midMission = () => !!prog.cp && MISSIONS.some((M) => hasCp(M) && !prog.done.includes(M.id));
export function joined(x, z) { if (midMission()) escape.parkNear(x, z); else escape.sendHome(); }
export const escapeCar = () => escape;
// a cut-scene or a TV screen has the keys: Esc there skips or quits it, and the mouse lock the browser lets go of on
// that same Esc mustn't open the pause menu (main.js pointerlockchange)
export const ownsEsc = () => cut.active() || screens.showing() || performance.now() - Math.max(cut.closedAt(), screens.closedAt()) < 700;
export const cutscene = () => cut.active();
export const cam = (camera) => cut.cam(camera);
const quitAuto = new Set(); // (quit once: it doesn't start by itself again, its marker does)
// the phone's Mission page: a main mission quit waits at its marker with its checkpoint; a side job is off for good
export function mission() {
  if (!run || cut.active()) return null;
  const r = run, b = (r.M.blips?.(r) || []).find((q) => q.gps !== false), side = !!(r.M.side || r.M.repeat);
  return { title: r.M.title, line: 'Story mission', x: b?.x, z: b?.z, warn: side ? 'The job is off.' : 'You can carry on from your last checkpoint at the mission marker.', quit: () => {
    if (run !== r) return;
    r.done = true; cleanup(r); run = null; armed = false;
    if (side) { prog.cp = null; if (r.M.repeat) { delete prog.side[r.M.id]; prog.dropT = 30; } else prog.side[r.M.id] = 'declined'; }
    else if (!prog.cp || prog.cp.m !== r.M.id) prog.cp = null;
    autoUsed = true; quitAuto.add(r.M.id); save(); ctx.feed?.(keep(`Mission quit: ${r.M.title}`));
  } };
}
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
  // what the failed try left in view goes behind the fade: its cars (the checkpoint builds its own: there used to be two
  // of Tim's truck in the driveway, one inside the other) and anyone of its people still about
  for (const v of R.cars || []) if (!carGone(v) && v !== K.P.veh) K.ctx.remove?.(v);
  for (const w of R.people || []) dropScripted(w);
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
  ctx.slowmo?.(1); ctx.grade?.(''); // (a blast's slow motion and colour)
  ctx.carry?.('billsL', false); // (M3's money, quit mid-hand-off)
  ctx.call?.(false); ctx.phone?.(false); ctx.fill?.(null); // (a phone call cut short, a scene's lamp)
  for (const m of [...r.marks]) dropMarker(r, m);
  timer(r, null); clearMission(r);
  if (r.wp) ctx.clearWaypoint(r.wp.x, r.wp.z);
}
function end(ok, sub) {
  if (!run || run.done) return;
  const r = run; r.done = true;
  if (cut.active()) cut.play([], null); // (a fail mid-scene: the bars go)
  cleanup(r); run = null;
  if (r.M.repeat) { // Tim's drops: done or failed, it's over (no retry); the next one is a text away
    delete prog.side[r.M.id]; prog.cp = null; prog.dropT = ok ? 90 : 30; if (ok) prog.drops = (prog.drops || 0) + 1; save(); setTimeout(storyPush, 1500);
    if (ok) { ctx.announce('DROP DONE', sub || r.M.title, '#f0c850'); ctx.sound?.('pass'); }
    else { ctx.announce('DROP FAILED', keep(sub || ''), '#e5484d'); answer('Tim', "forget it. lay low and text me when you're ready for another."); }
    return;
  }
  if (ok && r.M.side) { // a side job: done, but the story's own clock and texts carry on as they were
    if (!prog.done.includes(r.M.id)) prog.done.push(r.M.id);
    prog.cp = null; prog.side[r.M.id] = 'done'; prog.offerT = 0; prog.offerGap = null;
    // the next main mission's text follows a minute after a side job (Dain, 2026-12-14: "1 minute after you lose the cops")
    const N = nextMission(); if (N?.wait && prog.done.includes(MISSIONS[MISSIONS.indexOf(N) - 1]?.id)) prog.free = Math.max(prog.free || 0, N.wait - 60);
    save(); setTimeout(storyPush, 1500);
    ctx.announce('SIDE JOB DONE', r.M.title, '#f0c850'); ctx.sound?.('pass');
  } else if (ok) {
    if (!prog.done.includes(r.M.id)) prog.done.push(r.M.id);
    prog.free = 0; prog.texted = null; prog.cp = null; save(); setTimeout(storyPush, 1500); // (the pass's cash lands first)
    ctx.announce('MISSION PASSED', sub || r.M.title, '#f0c850'); ctx.sound?.('pass');
  } else {
    ctx.announce('MISSION FAILED', keep(sub || ''), '#e5484d'); ctx.feed?.(keep(`Mission failed${sub ? ': ' + sub : ''}`));
    retry = { m: r.M.id, id: r.cp, data: r.cpData, t: 3.5, cars: r.cars.slice(), people: r.people.slice() }; // (updateStory: once he's back on his feet, from the checkpoint)
  }
}

export function updateStory(dt) {
  if (!STORY || !ctx) return;
  prep.idle(); // (Tim's checklist goes when prep.update stops drawing it)
  if ((pushT -= dt) <= 0) { pushT = 20; storyPush(); } // (the account copy: only sent when something changed)
  cut.update(dt);
  if (!ruinSet && prog.done.includes('m5')) ruinSet = ctx.modelState?.('313-e-pearl-st', 'destroyed') !== false; // (the safehouse stays a ruin after Mission 5)
  const me = ctx.me(); if (!me) return;
  if ((gpsT -= dt) <= 0) { gpsT = 0.5; storyGps(me); }
  escape.update(dt, (x, z) => !unseen(x, z, 60), !!run);
  rage.update(dt, (!run || !!run.free) && !cut.active() && !tvBusy() && !me.dead && !ctx.paused?.());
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
  drops(dt, me);
  if (sideJobs(dt)) return; // (only ever between missions: never during one, a fail's retry or a cut-scene)
  if (prep.active(prog) && !cut.active()) prep.update(dt, prog, ctx, save); // (Tim's to-do list between Missions 4 and 5)
  const M = nextMission();
  if (!M) return;
  if (!waitOver(M) && !hasCp(M)) { // (freeplay first: the clock only runs while you play, not in a cut-scene or the pause menu)
    if (!cut.active() && !me.dead && !ctx.paused?.()) { prog.free += dt; if ((saveT -= dt) <= 0) { saveT = 10; save(); } }
    return;
  }
  if (M.sendText) M.sendText(prog, save); // (Lisa: her own text, with a yes and a no that ends in yes)
  else if (M.text && prog.texted !== M.id) { prog.texted = M.id; save(); if (M.replies) textReply(M.text[0], M.text[1], M.replies); else text(M.text[0], M.text[1]); }
  if (M.gate && !M.gate(prog) && !hasCp(M)) return; // (no marker until he's answered)
  const cp = prog.cp && prog.cp.m === M.id ? prog.cp : null; // (quit mid-mission last time: carry on from its checkpoint)
  if (M.auto && !autoUsed) { autoUsed = true; if (cp) restart(cp); else begin(M); return; }
  if (M.autoGo && !cp && !quitAuto.has(M.id) && !me.dead && !cut.active() && !(ctx.stars?.() > 0)) { begin(M); return; } // (Mission 5: 15 s after Tim's list is done, wherever he is) // (a new story opens on the first mission's cut-scene, once a session)
  const S = M.start; // (can move: Mission 2 starts where the last one left him)
  if (startMark && (startMark.userData.mid !== M.id || Math.hypot(startMark.position.x - S.x, startMark.position.z - S.z) > 3)) { dropMarker(startRun, startMark); startMark = null; }
  if (!startMark) { startRun = { marks: [] }; startMark = marker(startRun, S.x, S.z, 0xffd23f, 1.4, 2.2); startMark.userData.mid = M.id; }
  // walk into it on foot (not in a car, not dead, no stars); only once you've been out of it (not right as you spawn)
  const d = Math.hypot(me.x - S.x, me.z - S.z);
  if (d > 2.2) armed = true;
  else if (armed && d < 1.4 && !me.veh && !me.dead && !(ctx.stars?.() > 0)) { armed = false; if (cp) restart(cp); else begin(M); }
}
const waitOver = (M) => (M.ready ? M.ready(prog) : !M.wait || prog.free >= M.wait);
const hasCp = (M) => !!prog.cp && prog.cp.m === M.id; // (left half done last time: its marker's there at once, no waiting on a text or a clock again)
const ready = (M) => hasCp(M) || (waitOver(M) && (!M.gate || M.gate(prog)));
// Side jobs from friends (Dain, 2026-12-14): each side module has an `offer` { from, after, before?, first?, msg, yes:
// [you send, they answer], no: [...] }. Tae texts half a minute into the freeplay after Mission 2; Josh, Eric and Gavin W
// text at random (1-2.5 minutes of freeplay apart) between missions. One unanswered text at a time; yes starts the job
// (only between missions: never during one, a fail's retry or a cut-scene, and a half-done main mission goes first).
const sentNow = new Set(); // (a reload loses the phone's threads: an unanswered offer is sent again)
const offerOf = (M) => M.offer;
function sendOffer(M) {
  const o = M.offer, id = M.id;
  sentNow.add(id); prog.side[id] = 'texted'; save();
  text(o.from, o.msg, [
    { label: o.yes[0], act: () => { if (prog.side[id] !== 'texted') return; prog.side[id] = 'accepted'; prog.offerT = 0; prog.offerGap = null; save(); if (o.yes[1]) answer(o.from, o.yes[1]); } },
    { label: o.no[0], act: () => { if (prog.side[id] !== 'texted') return; prog.side[id] = 'declined'; prog.offerT = 0; prog.offerGap = null; save(); if (o.no[1]) answer(o.from, o.no[1]); } },
  ]);
}
function sideJobs(dt) {
  if (cut.active()) return false;
  const cpSide = prog.cp && SIDES.find((M) => M.id === prog.cp.m);
  if (prog.cp && !cpSide) return false; // (a main mission left half done: that one picks up first)
  // an accepted job starts now (one left half done carries on from its checkpoint)
  const go = cpSide || SIDES.find((M) => prog.side[M.id] === 'accepted');
  if (go) { const cp = prog.cp && prog.cp.m === go.id ? prog.cp : null; begin(go, cp?.id || null, cp?.data || null); return true; }
  // an unanswered one: nothing new until it's answered
  const open = SIDES.find((M) => prog.side[M.id] === 'texted');
  if (open) { if (!sentNow.has(open.id)) sendOffer(open); return false; }
  const me = ctx.me();
  if (!me || me.dead || ctx.paused?.()) return false;
  prog.offerT = (prog.offerT || 0) + dt;
  const can = SIDES.filter((M) => { const o = offerOf(M); return o && !prog.side[M.id] && prog.done.includes(o.after) && !(o.before && prog.done.includes(o.before)); });
  if (!can.length) return false;
  const first = can.find((M) => M.offer.first != null && prog.free >= M.offer.first); // (Tae: half a minute after Mission 2)
  if (first) { sendOffer(first); return false; }
  if (prog.offerGap == null) { prog.offerGap = 60 + Math.random() * 90; save(); }
  if (prog.offerT >= prog.offerGap && !can.some((M) => M.offer.first != null)) sendOffer(can[Math.floor(Math.random() * can.length)]);
  return false;
}
// Tim's drops (missions/drop.js): his text 40 s into the freeplay after Mission 5, then a standing "Got a drop for me?"
// in his thread; yes starts one when there's nothing else on (a minute and a half between them)
const DROP_ASK = 'Got a drop for me?';
let dropsSent = false;
function askDrop() {
  if (prog.side.drop) return answer('Tim', "you've already got one. finish it.");
  if (run || cut.active() || restarting || retry) return answer('Tim', 'finish what you\'re doing first.');
  if ((prog.dropT || 0) > 0) return answer('Tim', pick(['nothing yet. give it a few minutes.', "still cooking. couple minutes.", 'slow down, kid. few more minutes.']));
  prog.side.drop = 'accepted'; save();
  answer('Tim', pick(['garage. xmas box. I\'ll drop a pin for the buyer.', "bag's in the garage. buyer's waiting. don't speed.", 'same box. new buyer. go.']));
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function drops(dt, me) {
  if (!prog.done.includes('m5')) return;
  if (prog.dropT > 0 && !run && !me.dead) prog.dropT -= dt;
  if (!prog.dropsOn) {
    if (run || cut.active() || prog.free < 40) return;
    prog.dropsOn = true; save(); dropsSent = true;
    textReply('Tim', "lay low for a bit. but if you want cash, I've always got product moving. text me when you want a drop.", [["bet. I'll hit you up", 'good. and Flynn, no more explosions.'], ['how much we talking?', 'depends how far. a few hundred a run. more if it\'s a long one.']]);
  }
  if (!dropsSent) { dropsSent = true; phone.quietThread?.(keep('Tim'), keep("text me when you want a drop.")); } // (a reload: his thread is back, quietly)
  phone.quick?.(keep('Tim'), () => [{ label: keep(DROP_ASK), act: askDrop }]);
}
// Always a GPS route (Dain, 2026-12-14: "there should always be waypoints"): to the next mission's start once it's ready
// (after Tim's text too), and during a mission to the first thing it points at (a blip with gps: false is skipped, like
// the mall cops you're running from). Set again only when the target moves 30 m+, and never from close by (main.js
// drops a waypoint within 25 m: "You reached your waypoint").
let gps = null, gpsT = 0;
function gpsTarget() {
  if (cut.active()) return gps; // (hold it through a cut-scene)
  if (run) return (run.M.blips?.(run) || []).find((b) => b.gps !== false) || null;
  const M = nextMission();
  if (M && failT <= 0 && !retry && !restarting && ready(M)) return M.start;
  return prep.active(prog) && !prep.done(prog) ? prep.target(prog, ctx) : null;
}
function storyGps(me) {
  const t = gpsTarget();
  if (!t) { if (gps) { ctx.clearWaypoint(gps.x, gps.z); gps = null; } return; }
  if (gps && Math.hypot(gps.x - t.x, gps.z - t.z) < 30) return;
  if (gps) { ctx.clearWaypoint(gps.x, gps.z); gps = null; }
  if (Math.hypot(me.x - t.x, me.z - t.z) < 40) return;
  ctx.waypoint(t.x, t.z); gps = { x: t.x, z: t.z };
}
// the next mission's start: a yellow blip with Flynn's letter; during one, whatever the mission points at
export function blips() {
  if (!STORY) return [];
  const car = escape.blip(), withCar = (list) => (car && !list.some((b) => b.name === car.name) ? [...list, car] : list);
  if (run) return withCar(run.M.blips?.(run) || []);
  const M = nextMission();
  if (M && failT <= 0 && !retry && !restarting && ready(M)) return withCar([{ x: M.start.x, z: M.start.z, color: '#ffd23f', size: 7, label: 'F', name: M.title }]);
  return withCar(prep.active(prog) && !prep.done(prog) ? prep.blips(prog, ctx) : []);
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
// freeplay things to use at home (main.js propertyHint / the E key): Flynn's TV and James Roodhouse Town 5
const homeFree = () => !run && !cut.active() && !screens.showing() && prog.done.includes('m2');
// and a mission's own E spots (M.hint(run, me) -> the help text, M.use(run) -> true when it took the key; a hold is
// M.step reading ctx.key('KeyE'))
export function hint(me) { if (run && !run.done && !cut.active()) return run.M.hint?.(run, me) || ''; return homeFree() ? tvHint(me) : ''; }
export function use() { if (run && !run.done) return !cut.active() && !!run.M.use?.(run); return homeFree() && tvPlay(ctx); }

// leaving the page: one last upload (best effort)
if (STORY) addEventListener('pagehide', () => storyPush());
export const debugState = () => ({ retry, restarting, failT }); // (debug / testing)
export const ctxOf = () => ctx; // (debug / testing)
