// The world's moving sound sources, heard from the camera (sound.js does the distance, panning and doppler):
// engines of the cars, trucks and bikes around you, police and emergency sirens (a wail far off, a yelp up close),
// police helicopters, freight trains (diesel, wheels on the rails, the horn at crossings), the crossing bells,
// river barges, and car doors opening and shutting. main.js calls updateSoundscape() once a frame.
import * as snd from './sound.js';
import { spec } from './handling.js';

const MAX_CARS = 5;
// which engine sound a vehicle type uses (yours too): the type's eng class (handling.js spec: T.eng, or worked out
// from its flags) for anything on wheels; aircraft, boats and the tank by kind
export function engineKind(T) {
  return T.ebike ? null : T.heli ? 'heli' : T.jet ? 'jet' : T.plane ? 'plane' : T.tank ? 'diesel' : T.boat ? (T.eng || 'outboard') : spec(T).eng;
}
// rpm of someone else's car: from its speed in the gear their computer says it's in (or the gear it would pick)
function rpmOf(v) {
  const T = v.T, sp = Math.abs(v.speed || 0);
  if (T.boat || T.tank) return Math.min(1, 0.15 + 0.85 * sp / (T.max || 30));
  if (sp < 0.3) return 0.05;
  const S = spec(T);
  let g = v.netGear;
  if (g === -1) return Math.min(1, sp / (S.vg[0] * 0.6));
  if (!(g > 0)) { g = 1; while (g < S.gears && sp > S.vg[g - 1] * 0.92) g++; }
  const hi = S.vg[Math.min(S.gears, g) - 1], lo = g > 1 ? S.vg[g - 2] * 0.55 : 0;
  return Math.max(0.08, Math.min(1.02, (sp - lo) / Math.max(1, hi - lo)));
}
const near = [];
const sirenMode = new WeakMap(); // vehicle -> 'wail' | 'yelp'
const doors = new WeakMap();
const hornAt = new WeakMap(); // train loco -> last horn time
let bargeHorn = 0;

// src: { vehicles, mine, cops, police, trains, crossings, barges }
export function updateSoundscape(src) {
  const a = snd.audio(); if (!a.ac) return;
  const L = snd.listenerPos(), now = performance.now() / 1000;
  const d2 = (x, z) => (x - L.x) * (x - L.x) + (z - L.z) * (z - L.z);
  const vel = (v) => ({ vx: Math.sin(v.h || 0) * (v.speed || 0), vz: Math.cos(v.h || 0) * (v.speed || 0) });

  // ---- engines of the nearest running vehicles (not yours: that's setEngine) ----
  near.length = 0;
  for (const v of src.vehicles) {
    if (v === src.mine || v.exploded || v.hp <= 0 || v.sinkT > 0) continue;
    const running = v.mode === 'traffic' || v.mode === 'service' || v.npcDriver || !!v.driver;
    if (!running) { doorSound(v, d2); continue; }
    const dd = d2(v.x, v.z);
    doorSound(v, d2);
    if (dd > 90 * 90) continue;
    near.push({ v, dd });
  }
  for (const u of src.cops.values()) if (u.kind < 2 && !src.police.isDown(u) && !u.parked) { const dd = d2(u.v.x, u.v.z); if (dd < 90 * 90) near.push({ v: u.v, dd, cop: u }); }
  near.sort((p, q) => p.dd - q.dd);
  for (let i = 0; i < Math.min(MAX_CARS, near.length); i++) {
    const { v } = near[i], kind = engineKind(v.T); if (!kind) continue;
    const acc = v.lastSp === undefined ? 0 : (Math.abs(v.speed || 0) - v.lastSp) * 60; v.lastSp = Math.abs(v.speed || 0);
    const m = snd.engineMix(kind, rpmOf(v), v.braking || v.netBrake ? 0.15 : acc > 0.4 || v.netSlide ? 0.95 : 0.55), id = 'eng' + (v.id || i), V = vel(v);
    if (m.a) snd.emit(id + 'a', m.a, { x: v.x, z: v.z, ...V, vol: m.ga * 0.75, rate: m.ra, max: 90 });
    if (m.b) snd.emit(id + 'b', m.b, { x: v.x, z: v.z, ...V, vol: m.gb * 0.75, rate: m.rb, cut: m.cut, max: 90 });
    // tyres: a road roar at speed (all an electric car makes), and a squeal while it slides (their computer's slide bit)
    const sp = Math.abs(v.speed || 0), wheels = !v.T.boat && !v.T.heli && !(v.T.plane && (v.y || 0) > 2);
    if (wheels && sp > 6 && near[i].dd < 45 * 45) snd.emit(id + 'r', 'roll_road', { x: v.x, z: v.z, ...V, vol: (m.elec ? 0.5 : 0.28) * Math.min(1, sp / 25), rate: 0.75 + 0.4 * Math.min(1, sp / 30), max: 45 });
    if (wheels && (v.netSlide || v.slip > 6) && sp > 4) snd.emit(id + 's', 'loop_squeal', { x: v.x, z: v.z, ...V, vol: 0.4, rate: 0.95 + Math.random() * 0.05, max: 110 });
  }

  // ---- sirens: chasing police units, ambulances and fire trucks on a call (the nearest three) ----
  const sir = [];
  for (const u of src.cops.values()) if (u.kind < 2 && !src.police.isDown(u) && !u.parked && (u.target || u.v.sirenOn)) sir.push(u.v);
  for (const v of src.vehicles) if (v.T.siren && v.sirenOn && v !== src.mine) sir.push(v);
  if (src.mine && src.mine.T.siren && src.mine.sirenOn) sir.push(src.mine);
  sir.sort((p, q) => d2(p.x, p.z) - d2(q.x, q.z));
  for (let i = 0; i < Math.min(3, sir.length); i++) {
    const v = sir[i], dd = Math.sqrt(d2(v.x, v.z));
    let mode = sirenMode.get(v) || 'wail';
    if (mode === 'wail' && dd < 45) mode = 'yelp'; else if (mode === 'yelp' && dd > 70) mode = 'wail';
    sirenMode.set(v, mode);
    const name = /fire/i.test(v.T.name || '') && mode === 'yelp' ? 'siren_hilo' : 'siren_' + mode;
    snd.emit('sir' + (v.id || i), name, { x: v.x, z: v.z, ...vel(v), vol: v === src.mine ? 0.4 : 1, max: 420 });
  }
  if (sir.length) snd.sirensHandled();

  // ---- police helicopters (and anyone else's) ----
  for (const u of src.cops.values()) if (u.kind === 3 && !u.dead && d2(u.x, u.z) < 500 * 500) snd.emit('heli' + u.id, 'eng_heli', { x: u.x, z: u.z, vol: 1, max: 500, rate: 1 });
  for (const v of src.vehicles) if (v.T.heli && v !== src.mine && v.driver && d2(v.x, v.z) < 500 * 500) snd.emit('heli' + v.id, 'eng_heli', { x: v.x, z: v.z, ...vel(v), vol: 1, max: 500 });

  // ---- freight trains: the locomotives' diesels, the rumble of the cars nearest you, the horn at crossings ----
  let best = null, bd = 300 * 300;
  for (const c of src.trains) {
    if (!c.active) continue;
    const dd = d2(c.x, c.z);
    if (c.k === 'loco' && dd < 350 * 350) {
      snd.emit('loco' + c.li + '_' + c.off, 'eng_loco', { x: c.x, z: c.z, vx: c.vx || 0, vz: c.vz || 0, vol: 1, max: 350, rate: 0.9 });
      // two longs, a short, a long when it nears a crossing that's closed (the real US grade-crossing signal)
      const last = hornAt.get(c) || 0;
      if (now - last > 25 && src.crossings.some((x) => Math.hypot(x.x - c.x, x.z - c.z) < 160)) { hornAt.set(c, now); snd.play('train_horn', 0.9, { x: c.x, z: c.z, max: 900, delay: true }); }
    }
    if (dd < bd) { bd = dd; best = c; }
  }
  if (best) { const sp = Math.hypot(best.vx || 0, best.vz || 0); snd.emit('trainroll', 'train_roll', { x: best.x, z: best.z, vol: Math.min(1, 0.3 + sp / 12), rate: 0.85 + Math.min(0.3, sp / 40), max: 300 }); }
  // the crossing bells (the nearest two)
  const xs = src.crossings.map((c) => ({ c, dd: d2(c.x, c.z) })).filter((o) => o.dd < 200 * 200).sort((p, q) => p.dd - q.dd);
  for (let i = 0; i < Math.min(2, xs.length); i++) snd.emit('xing' + Math.round(xs[i].c.x) + '_' + Math.round(xs[i].c.z), 'xing_bell', { x: xs[i].c.x, z: xs[i].c.z, vol: 0.55, max: 200 });

  // ---- barges on the Mississippi: the towboat's diesel, a horn now and then ----
  for (const [i, b] of (src.barges || []).entries()) {
    if (d2(b.x, b.z) > 400 * 400) continue;
    snd.emit('barge' + i, 'eng_loco', { x: b.x, z: b.z, vol: 0.7, rate: 0.6, max: 400 });
    if (now - bargeHorn > 70 && Math.random() < 0.002) { bargeHorn = now; snd.play('ship_horn', 0.8, { x: b.x, z: b.z, max: 1500, delay: true }); }
  }
}
// a door swinging open or shutting, on any car near you
function doorSound(v, d2) {
  const o = v.doorOpen ? 1 : 0, was = doors.get(v);
  doors.set(v, o);
  if (was === undefined || was === o || v.T.bike || d2(v.x, v.z) > 40 * 40) return;
  snd.soundDoor(!!o, v.x, v.z);
}
