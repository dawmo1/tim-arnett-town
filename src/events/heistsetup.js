// What the heists' setup jobs share (events/heist.js: the bank, events/cheist.js: the casino): the mission line with its
// ring, blip and GPS, how a setup starts, ends and fails, waking the guards, and photographing things (the two scouts).
// Everything about one runs off its event `ev`; ev.hue is the heist's colour (yellow / green).
import * as W from '../world.js';
import * as anim from '../anim.js';
import { crime } from '../wanted.js';
import { provoke } from '../npc.js';
import { K, dP, live, beaten, mission, fail, clearMission, marker, dropMarker, shout, fx, headArrow, dropArrow } from './kit.js';
import { bizJob } from './biz.js';

export const line = (ev, text) => { ev.line = text; mission(ev, text, 0); };
export function clearWp(ev) { if (ev.wp) K.ctx.clearWaypoint?.(ev.wp.x, ev.wp.z); ev.wp = null; }
export function aim(ev, target, name, isVeh, ring = true) {
  for (const m of [...ev.marks]) dropMarker(ev, m);
  ev.aim = { t: target, name, veh: isVeh };
  if (!isVeh && ring) marker(ev, target.x, target.z, ev.hue, 3, 3);
  clearWp(ev); ev.wp = { x: target.x, z: target.z }; K.ctx.waypoint?.(target.x, target.z);
}
const blip = (ev) => (ev.aim && !ev.done ? [{ x: ev.aim.t.x, z: ev.aim.t.z, type: ev.aim.veh ? 'mveh' : 'mdrop', name: ev.aim.name }] : []);
export const stars = () => K.ctx.stars?.() || 0;
export const wrecked = (v) => v.exploded || v.hp <= 0;
export const named = (x, z) => { const [area, street] = W.areaAt(x, z); return street ? `${street}, ${area}` : area; };
export function finish(ev, ok, text) {
  clearWp(ev); ev.aim = null;
  for (const v of ev.cars) v.mission = false;
  if (ok) { ev.done = true; ev.ok = true; clearMission(ev); } else fail(ev, text);
  if (bizJob.ev === ev) bizJob.ev = null;
  if (!ev.paid) { ev.paid = true; ev.J.done(ok); }
}
export function end(ev) { clearWp(ev); for (const v of ev.cars) v.mission = false; if (bizJob.ev === ev) bizJob.ev = null; if (ev.J && !ev.paid) { ev.paid = true; ev.J.done(false); } }
export function base(ev, J, label, hue) { ev.J = J; ev.hue = hue; ev.seen = true; ev.seenT = 0; ev.label = label; ev.keepAlive = true; ev.blip = () => blip(ev); bizJob.ev = ev; bizJob.cancel = false; }
// common checks each frame; false = over
export function alive(ev) {
  if (bizJob.cancel) { bizJob.cancel = false; finish(ev, false, 'Setup called off.'); return false; }
  if (K.P.dead) { finish(ev, false, 'You died. Setup failed.'); return false; }
  return true;
}
// ev.guards go for you once you're within r of (x, z) or one of them is hurt
export function wakeGuards(ev, x, z, r, lines) {
  if (ev.fight || !(dP(x, z) < r || ev.guards.some((w) => w.hp < w.hp0 || beaten(w)))) return;
  ev.fight = true; for (const w of ev.guards) if (live(w)) { shout(w, lines); provoke(w); }
}
// the scout's guard goes for his gun, someone calls it in from (x, y, z), and that's the job over
export function blown(ev, x, y, z, text) {
  if (live(ev.guard)) { ev.guard.temper = 'gunman'; provoke(ev.guard); shout(ev.guard, ['Drop it!', 'Gun! GUN!']); }
  crime('tipoff', x, y, z);
  finish(ev, false, text);
}

// photographs: T = [{ k, x, y, z, name, long, inside }], ev.shots the ones taken. An arrow over each one left (they're easy
// to miss), hold E while looking at one within reach(t). guide(left, names): the line and the GPS, when what's left changes
export function photos(ev, T, dt, inside, { reach, hide, guide }) {
  ev.arrows ||= {};
  for (const t of T) {
    const m = ev.arrows[t.k];
    if (ev.shots.has(t.k) || hide?.(t)) { if (m) { dropArrow(m); ev.arrows[t.k] = null; } continue; }
    const o = t.k === 'guard' && live(ev.guard) ? ev.guard : { x: t.x, z: t.z, y: t.y - 2.25 + 0.7 };
    if (!m) ev.arrows[t.k] = headArrow(ev, o, ev.hue, t.k === 'guard' ? 1.3 : 2.2);
    else if (o === ev.guard || m.userData.w === ev.guard) m.userData.w = o; else Object.assign(m.userData.w, o);
  }
  const todo = T.filter((t) => !ev.shots.has(t.k));
  if (!todo.length) { finish(ev, true); return; }
  const names = todo.map((t) => t.name).join(', ');
  if (ev.left !== names) { ev.left = names; guide(todo, names); }
  // looking at one, close enough
  const cam = K.cam, P = K.P; let at = null;
  if (cam && P.foot) for (const t of todo) {
    if (t.inside !== inside) continue;
    const d = Math.hypot(t.x - P.x, t.z - P.z); if (d > reach(t) || d < 1) continue;
    const dx = t.x - cam.x, dz = t.z - cam.z, L = Math.hypot(dx, dz) || 1;
    if ((dx * cam.fx + dz * cam.fz) / L > 0.95) { at = t; break; }
  }
  ev.at = at;
  const eDown = !!K.ctx.key?.('KeyE');
  if (!eDown) ev.needUp = false; // (one photo per press: let go of E for the next)
  ev.hold = at && eDown && !ev.needUp ? (ev.hold || 0) + dt : 0;
  if (ev.hold > 0) anim.want('photo');
  if (at && ev.hold > 1.0) { ev.hold = 0; ev.needUp = true; ev.shots.add(at.k); fx.soundClick?.(); K.ctx.flash?.(); K.ctx.feed?.(`Photo taken: ${at.long}`); }
}
// the help box while scouting (main.js)
export function photoHint(id) {
  const ev = bizJob.ev; if (!ev || ev.id !== id || ev.done || !ev.at) return '';
  return ev.needUp ? '' : ev.hold > 0 ? `Taking the photo... ${Math.min(100, Math.round(ev.hold * 100))}%` : `Hold <kbd>E</kbd> to photograph ${ev.at.long}`;
}
