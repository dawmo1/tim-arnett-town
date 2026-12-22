// All game sound: recorded CC0 samples (assets/sfx, sources in docs/audio-credits.md), with the old synthesized
// sounds kept as the fallback until a file has loaded (or if it fails to).
//
// Graph:  one-shots / loops -> fx bus (-> the room's reverb) -> world bus (Effects) -> underwater low-pass -> master (Volume)
//         -> limiter -> speakers.  ambience -> indoor low-pass -> world bus   UI blips (Effects) -> master
//         car radio (Radio) -> underwater low-pass          music the player makes on the phone (Music) -> master
// Positional sounds take an x/z: distance fades them (and dulls them, and delays far gunshots by the speed of
// sound), the camera's facing pans them, and looping emitters (traffic, trains, sirens, fires) get a doppler shift.

import { TAKES } from './sfxlevels.js';

let ac = null, noise = null, volume = 1;
let fxBus = null, radioBus = null, tuneBus = null; const mix = { sfx: 1, radio: 1, music: 1 };
let master = null, limiter = null, clip = null, clipIn = null, world = null, uiBus = null, ambBus = null, ambLp = null, muffle = null, muffled = false;
const MARGIN = 0.1; // loops are stored with 0.1 s of wrap-around padding at both ends (see docs/audio-credits.md)

// ---------- sample library ----------
// one-shots: name -> takes (assets/sfx/<name>_<n>.mp3). CORE ones load when sound unlocks, the rest the first time
// they're asked for (that first time the synth stands in).
const CORE = {
  gun_pistol: 4, gunfar_pistol: 2, gun_smg: 4, gunfar_smg: 2, gun_shotgun: 4, gunfar_shotgun: 2, gun_rifle: 4, gunfar_rifle: 2, gun_sniper: 4, gunfar_sniper: 2,
  metal: 4, crash: 6, glass: 5, punch: 6, punchheavy: 1, bat: 1, step: 6, stepsoft: 6, step_wood: 4, step_metal: 4, step_gravel: 4, step_puddle: 4,
  click: 2, back: 1, confirm: 1, error: 1, boom: 3, splash: 3, swim: 5, bubble: 3, bullet: 4, ric: 3, casing: 4, cricket: 5,
  door_open: 1, door_close: 2, horn_car: 1, backfire: 2, reload_pistol: 1, reload_rifle: 1, pump: 2, bolt: 1, dryfire: 1, cash: 1, whoosh: 2,
  start: 1, bodyfall: 2, mission_pass: 1, wasted_hit: 1, chirp: 1, chatter: 1, whiz: 1,
};
const LAZY = {
  bird: 3,
  gun_revolver: 4, gunfar_revolver: 2, gun_heavy: 4, gunfar_heavy: 2, gun_micro: 4, gunfar_micro: 2, gun_sawnoff: 4, gunfar_sawnoff: 2, gun_autoshot: 4, gunfar_autoshot: 2,
  gun_carbine: 4, gunfar_carbine: 2, gun_marksman: 4, gunfar_marksman: 2, gun_lmg: 4, gunfar_lmg: 2, gun_minigun: 4, gunfar_minigun: 2,
  door_handle: 1, car_lock: 1, crank: 1, horn_truck: 1, ringtone: 1, notify: 1, coins: 1, chips: 2, card: 2, roulette_spin: 1, roulette_ball: 1,
  slot_spin: 1, slot_payout: 1, pool_hit: 1, pool_clack: 1, pool_pot: 3, dart: 3, clink: 1, bottles: 1, gulp: 1, 
  radio_tune: 1, icecream: 1, ship_horn: 1, train_horn: 1, bike_bell: 1,
};
// weather: fetched the first time it rains (setAmbient), not at unlock (review PRF-12: ~650 KB and ~13 MB of decoded
// audio a clear-weather session never plays). The rain loops fade in from nothing, so they're in before they're heard.
const WEATHER = { thunder: 4 };
const WEATHER_LOOPS = ['amb_rain', 'amb_rainheavy', 'amb_rainroof'];
// seamless loops: name -> loop length in seconds (assets/sfx/<name>.mp3)
const LOOPS = { amb_rain: 19.9959, amb_rainheavy: 12.0147, amb_rainroof: 16.0283, amb_wind: 24.0154, amb_city: 23.9754, amb_river: 19.9755, amb_crowd: 24.0066,
  amb_birds: 7.2478, amb_work: 9.97435, amb_under: 15.9865, amb_fire: 8.0294, eng_car_idle: 3.0201, eng_car_hi: 2.9784, eng_sport_idle: 2.9812, eng_sport_hi: 2.7853,
  eng_muscle_idle: 3.01815, eng_muscle_hi: 2.4037, eng_truck_idle: 3.0006, eng_truck_hi: 3.9934, eng_bike_idle: 3.0269, eng_bike_hi: 2.0006, eng_scooter: 1.99,
  eng_heli: 4.9778, eng_plane: 3.9722, eng_boat: 4.0144, eng_loco: 4.0176, train_roll: 8.0032, xing_bell: 3.7909, siren_wail: 10.094, siren_yelp: 3.0329,
  siren_hilo: 2.8466, car_alarm: 6.00005, loop_squeal: 4.0185, loop_scrape: 2.987, loop_freewheel: 2.97942,
  eng_v8_idle: 3.077, eng_v8_hi: 2.4537, eng_diesel: 3.0102, eng_outboard: 2.8768, eng_jet: 5.23205, eng_tractor_idle: 2.9894, eng_tractor_hi: 2.9724,
  roll_gravel: 3.8384, roll_road: 5.0744 };
const CORE_LOOPS = ['amb_wind', 'amb_city', 'amb_river', 'amb_crowd', 'amb_birds', 'amb_under', 'siren_wail', 'siren_yelp', 'loop_squeal',
  'eng_car_idle', 'eng_car_hi'];
// level trims in dB (measured: every one-shot brought to the same short-term loudness, every loop to the same RMS), so
// the volumes in the code below are relative and mean the same thing for every sound
const TRIM = { amb_birds: 2, amb_city: 0, amb_crowd: 0, amb_fire: 8, amb_rain: 1, amb_rainheavy: -2, amb_rainroof: 2, amb_river: 0, amb_under: 6, amb_wind: 2, amb_work: 0, back: 3,
  backfire: -6, bat: -5, bike_bell: -4, bodyfall: 2, bolt: 4, boom: -1, bottles: 9, bubble: -1, bullet: -1, car_alarm: -2, car_lock: -4, card: 7, cash: -2, casing: 8, chatter: -2,
  chips: 5, chirp: -8, click: -2, clink: -4, coins: 3, confirm: -5, crank: -2, crash: -1, cricket: -4, dart: 4, door_close: 1, door_handle: 2, door_open: 4, dryfire: -3,
  eng_bike_hi: 0, eng_bike_idle: 2, eng_boat: -1, eng_diesel: 0, eng_jet: 0, eng_outboard: 0, eng_tractor_hi: 0, eng_tractor_idle: 0, eng_v8_hi: 1, eng_v8_idle: 1, eng_car_hi: 2, eng_car_idle: -1, eng_heli: -1, eng_loco: 2, eng_muscle_hi: 3, eng_muscle_idle: 3, eng_plane: 0, eng_scooter: -1,
  eng_sport_hi: 3, eng_sport_idle: 4, eng_truck_hi: -1, eng_truck_idle: -1, error: 7, glass: 0, gulp: -5, gun_pistol: 2, gun_rifle: 2, gun_shotgun: 0, gun_smg: 4, gun_sniper: 2,
  gun_revolver: 2, gunfar_revolver: -1, gun_heavy: -1, gunfar_heavy: -2, gun_micro: -1, gunfar_micro: 1, gun_sawnoff: 0, gunfar_sawnoff: 0, gun_autoshot: -1, gunfar_autoshot: 1,
  gun_carbine: 0, gunfar_carbine: 2, gun_marksman: 1, gunfar_marksman: -1, gun_lmg: 2, gunfar_lmg: -1, gun_minigun: 2, gunfar_minigun: 1,
  gunfar_pistol: 0, gunfar_rifle: 2, gunfar_shotgun: 0, gunfar_smg: 1, gunfar_sniper: 1, horn_car: -5, horn_truck: -9, icecream: -5, loop_freewheel: 4, loop_scrape: 0,
  loop_squeal: -2, metal: -2, mission_pass: -6, notify: -4, pool_clack: 2, pool_hit: 4, pool_pot: 1, pump: 5, punch: -2, punchheavy: -1, radio_tune: 4, reload_pistol: 1, roll_gravel: 0, roll_road: 2,
  reload_rifle: -3, ric: 1, ringtone: 1, roulette_ball: 12, roulette_spin: 3, ship_horn: -2, siren_hilo: -2, siren_wail: -2, siren_yelp: -2, slot_payout: 0, slot_spin: 0,
  splash: 3, start: -4, step: 1, step_gravel: 4, step_metal: 1, step_puddle: 10, step_wood: 7, stepsoft: 5, swim: 4, thunder: 0, train_horn: -8, train_roll: 1, wasted_hit: -2,
  whiz: -1, whoosh: -3, xing_bell: -2 };
const trim = (name) => Math.pow(10, (TRIM[name] || 0) / 20);

const bufs = {};      // name -> [AudioBuffer...] (one-shots) or AudioBuffer (loops)
const loading = {};
function fetchBuf(url) { return fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then((a) => new Promise((ok, no) => ac.decodeAudioData(a, ok, no))); }
// a few at a time so the first gunfight isn't waiting behind the whole library
const queue = []; let active = 0;
// Once the core set is in, the LAZY one-shots follow in idle time, two at a time (review AUD-16: their first use played
// the synth stand-in, or nothing for the minigames' spins). A sound asked for meanwhile jumps the line (want()).
const idle = []; let idleOn = false;
const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));
function pump() {
  while (active < 6 && queue.length) { const job = queue.shift(); active++; job().finally(() => { active--; pump(); }); }
  if (idleOn && !queue.length && active < 2 && idle.length) { idleOn = false; later(() => { idleOn = true; while (active < 2 && !queue.length && idle.length) want(idle.shift()); }); }
}
function want(name) {
  if (!ac || loading[name]) return;
  loading[name] = true;
  if (LOOPS[name]) { queue.push(() => fetchBuf(`assets/sfx/${name}.mp3`).then((b) => { bufs[name] = b; }).catch(() => {})); pump(); return; }
  const n = CORE[name] || LAZY[name] || WEATHER[name]; if (!n) return;
  for (let i = 1; i <= n; i++) queue.push(() => fetchBuf(`assets/sfx/${name}_${i}.mp3`).then((b) => { b.lvl = Math.pow(10, (TAKES[name]?.[i - 1] || 0) / 20); (bufs[name] ||= []).push(b); }).catch(() => {}));
  pump();
}
function loadCore() { for (const k of Object.keys(CORE)) want(k); for (const k of CORE_LOOPS) want(k); idle.push(...Object.keys(LAZY)); idleOn = true; pump(); }
export const sfxLoaded = () => Object.keys(bufs); // (for checks)

// ---------- graph ----------
function graph() {
  if (master) return;
  // a true safety limiter (review AUD-13: at -9 dB it pumped the whole mix on every shot, and added 4 dB of its own)
  limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.08;
  master = ac.createGain(); master.gain.value = volume;
  muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 22000;
  world = ac.createGain(); fxBus = ac.createGain(); uiBus = ac.createGain(); ambBus = ac.createGain(); radioBus = ac.createGain(); tuneBus = ac.createGain();
  fxBus.connect(world); radioBus.connect(muffle); tuneBus.connect(master); applyMix();
  ambLp = ac.createBiquadFilter(); ambLp.type = 'lowpass'; ambLp.frequency.value = 22000;
  ambBus.connect(ambLp); ambLp.connect(world); world.connect(muffle); muffle.connect(master); uiBus.connect(master); master.connect(limiter);
  // (the limiter lets the first millisecond of several blasts at once through: a soft curve over -2 dB rounds that off instead of clipping)
  clip = ac.createWaveShaper(); { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x) * 2; c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); } clip.curve = c; }
  clipIn = ac.createGain(); clipIn.gain.value = 0.5; limiter.connect(clipIn); clipIn.connect(clip); clip.connect(ac.destination);
}
function applyMix() { if (!master) return; const t = ac.currentTime; world.gain.setTargetAtTime(mix.sfx, t, 0.02); uiBus.gain.setTargetAtTime(mix.sfx, t, 0.02); radioBus.gain.setTargetAtTime(mix.radio, t, 0.02); tuneBus.gain.setTargetAtTime(mix.music, t, 0.02); }
// Settings: Effects, Radio and Music each 0..1 under the main Volume (review AUD-10)
export function setMix(m) { for (const k of ['sfx', 'radio', 'music']) if (Number.isFinite(m[k])) mix[k] = Math.max(0, Math.min(1, m[k])); applyMix(); if (musicOn) fadeMusic(); }
export const radioOut = () => (ac ? (graph(), radioBus) : null);
function out() { graph(); return fxBus; }
export function setUnderwater(on) {
  if (on === muffled || !ac || !master) return;
  muffled = on;
  muffle.frequency.setTargetAtTime(on ? 520 : 22000, ac.currentTime, 0.08);
}
// a blast right next to you (story cut-scenes): the world goes dull and a high ring fades out over `secs`
export function deafen(secs = 5) {
  if (!ac || !master) return;
  const t = ac.currentTime, f = muffle.frequency;
  f.cancelScheduledValues(t); f.setValueAtTime(320, t); f.setValueAtTime(320, t + secs * 0.35); f.exponentialRampToValueAtTime(22000, t + secs);
  for (const [hz, v] of [[3150, 0.07], [3190, 0.05]]) { // (two close tones: the beat makes it ring, not beep)
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.25); g.gain.setValueAtTime(v, t + secs * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    o.connect(g); g.connect(uiBus); o.start(t); o.stop(t + secs + 0.1);
  }
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; if (musicOn) fadeMusic(); }
// tabbed out: silence (engine and ambience loops would otherwise drone on, frozen at their last level)
export function suspendAudio(on) { if (!ac) return; (on ? ac.suspend() : ac.resume()).catch(() => {}); }
export function unlockAudio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    graph(); loadCore();
  } catch { ac = null; }
}
export const audio = () => ({ ac, noise, out: ac ? out() : null });
// the UI bus (not muffled underwater, not positional; the master volume still applies): music the player makes on the
// phone (src/beatsynth.js: the beat maker and the streaming site)
export const uiOut = () => (ac ? (graph(), tuneBus) : null);

// ---------- listener: the camera ----------
let cam = null; const L = { x: 0, z: 0, rx: 1, rz: 0, vx: 0, vz: 0, t: 0 };
export function setListener(camera) { cam = camera; }
export const listenerPos = () => L;
function listen() {
  if (!cam) return;
  const now = performance.now(), p = cam.position, e = cam.matrixWorld.elements, dt = Math.min(0.5, (now - L.t) / 1000);
  if (dt > 0.001) { L.vx += ((p.x - L.x) / dt - L.vx) * 0.3; L.vz += ((p.z - L.z) / dt - L.vz) * 0.3; }
  L.x = p.x; L.z = p.z; L.t = now;
  const rl = Math.hypot(e[0], e[2]) || 1; L.rx = e[0] / rl; L.rz = e[2] / rl; // the camera's right-hand direction
}
// ---------- rooms: what's over or under you isn't heard (review AUD-01) ----------
// Positional sounds only carry x / z, but a room is often built 400 m under the street (property, the Belle's floor,
// mod shops, heist vaults), so the street above used to play at full volume indoors. interiors.js tells us the room
// you're in each frame (setAudioRoom: the room and the street height over it). A sound whose height is known (o.y,
// or soundY(y) for the next calls: a remote player's shots) and is SPLIT m+ above or below the camera is cut. One
// whose height isn't known is taken as street level: cut while you're down in a deep room unless it's within the
// room's own footprint (the clerk, your own shots, a guard), muffled in a room at street level (a walk-in store, a hall).
const SPLIT = 30, CUT_D = 1e6;
let aRoom = null, aStreet = 0, srcY = null;
export function setAudioRoom(R, streetY = 0) { R ||= null; if (R !== aRoom) { aRoom = R; setVerb(R); } aStreet = streetY; }
// ---------- the room's own echo (review AUD-IDEA-1) ----------
// Everything you hear in a room also goes through a short reverb made for it: from the room's size and what it's lined
// with (a tiled hall or a concrete vault rings, a home's carpets and curtains don't). The impulse is decaying noise made
// here, no files; outdoors nothing is connected, so it costs nothing there.
// kind -> [seconds, brightness (low-pass Hz), level]
const VERB = { home: [0.35, 2600, 0.12], casino: [0.8, 3800, 0.16], bar: [0.45, 2800, 0.14], hall: [1.5, 4200, 0.26], bowl: [1.1, 4200, 0.22], arcade: [0.8, 3800, 0.18], axe: [0.8, 3200, 0.18], heistvault: [1.7, 3000, 0.34], biz: [0.9, 3400, 0.22], modshop: [1.0, 3800, 0.24], safehouse: [0.5, 2600, 0.16], gbc: [0.7, 3200, 0.18] };
let verb = null, verbKey = '';
function setVerb(R) {
  if (!ac || !master) { verbKey = ''; return; }
  let V = null;
  if (R) {
    const area = R.w > 0 && R.d > 0 ? R.w * R.d : 60, big = Math.min(1.8, Math.sqrt(area / 120));
    V = VERB[R.kind] || [0.4 + 0.3 * big, 3200, 0.14];
    if (R.kind === 'home' && /garage|hangar/i.test(String(R.name || R.part || ''))) V = [0.9, 3800, 0.24];
  }
  const key = V ? V.join() : '';
  if (key === verbKey) return;
  verbKey = key;
  if (verb) { const o = verb; verb = null; o.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); setTimeout(() => { try { fxBus.disconnect(o.c); o.g.disconnect(); } catch { /* gone */ } }, 400); }
  if (!V) return;
  const [secs, hz, lvl] = V, n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let lp = 0; const k = 1 - Math.exp(-2 * Math.PI * hz / ac.sampleRate);
    for (let i = 0; i < n; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-6.9 * i / n); lp += (x - lp) * k * (1 - 0.6 * i / n); d[i] = lp; }
    for (const [ms, a] of [[7, 0.5], [13, 0.4], [21, 0.32], [34, 0.22]]) { const j = Math.floor((ms + c * 1.7) * 0.001 * ac.sampleRate); if (j < n) d[j] += a; } // (the first bounces off the walls)
  }
  const c = ac.createConvolver(), g = ac.createGain(); c.buffer = buf; g.gain.value = lvl * 2; fxBus.connect(c); c.connect(g); g.connect(world);
  verb = { c, g };
}
export function soundY(y) { srcY = Number.isFinite(y) ? y : null; } // (call soundY(null) after)
export const roomCheck = (x, z, y) => { listen(); return place(x, z, 0, 0, y).d; }; // (for checks: the distance a sound there is played at; 1e6 = not heard)
function inRoom(R, x, z) {
  const dx = x - R.x, dz = z - R.z, m = 4;
  if (!(R.w > 0 && R.d > 0)) return Math.hypot(dx, dz) < 35; // (a room without a size: your apartment, a story room)
  const cs = R.cs ?? 1, sn = R.sn ?? 0;
  return Math.abs(dx * cs - dz * sn) < R.w / 2 + m && Math.abs(dx * sn + dz * cs) < R.d / 2 + m;
}
// d: the plain distance; back: the distance to use (CUT_D = not heard; further = quieter and duller)
function roomDist(x, z, y, d) {
  if (!cam) return d;
  const ly = cam.position.y, sy = y ?? srcY;
  const R = aRoom;
  // (out in the open only something far BELOW you is cut (150 m+: a room under the street; a roof or a low helicopter still hears the traffic): a helicopter or plane overhead is heard)
  if (sy != null && (R ? Math.abs(sy - ly) > SPLIT : ly - sy > 150)) return CUT_D;
  if (!R || inRoom(R, x, z)) return d;
  if (aStreet - ly > SPLIT) return sy != null ? d : CUT_D; // (deep: the street isn't heard; something down here at your depth is)
  return d * 1.6 + 45; // (a room at street level: through the walls)
}
// distance, stereo pan and the radial speed (for doppler) of a point (y: its height, when known)
function place(x, z, vx = 0, vz = 0, y) {
  const dx = x - L.x, dz = z - L.z, d = roomDist(x, z, y, Math.hypot(dx, dz) || 0.001);
  const pan = Math.max(-1, Math.min(1, ((dx * L.rx + dz * L.rz) / d) * Math.min(1, d / 4))) * 0.8;
  const vr = ((vx - L.vx) * dx + (vz - L.vz) * dz) / d; // > 0: moving apart
  return { d, pan, vr };
}
// how loud at d metres for a sound heard out to max metres: full inside 5 m, then a curve that sounds natural
const att = (d, max) => (d <= 5 ? 1 : Math.pow(Math.max(0, 1 - (d - 5) / max), 1.8) * (14 / (14 + (d - 5) * 0.35)));
// the air takes the top off distant sounds
const airCut = (d) => (d < 25 ? 0 : Math.max(900, 16000 * Math.exp(-d / 90)));
const fall = (dist) => Math.max(0, 1 - dist / 140); // (the synth fallbacks' old fade)

// ---------- playing samples ----------
// play a random take of `name`; false = not loaded yet (the caller's synth stands in). opts: rate, cut (low-pass Hz),
// send (echo amount), t0 (delay), pan, dur (stop after, with a fade), offset, bus ('ui' | 'amb'), x/z (positional:
// attenuation, pan, air absorption, all worked out here; max = audible range)
function sample(name, vol, o = {}) {
  if (!ac) return false;
  const list = bufs[name];
  if (!list || !list.length) { want(name); return false; }
  let pan = o.pan || 0, cut = o.cut || 0, t0 = o.t0 || 0;
  if (o.x !== undefined && cam) {
    listen(); const P = place(o.x, o.z, 0, 0, o.y); vol *= att(P.d, o.max || 160); pan = P.pan;
    const a = airCut(P.d); if (a) cut = cut ? Math.min(cut, a) : a;
    if (o.delay) t0 += P.d / 343;
  }
  if (vol <= 0.004) return true;
  if (voices > VOICE_MAX && vol < 0.08) return true; // (a crowded mix drops its quiet extras: review AUD-14)
  const s = ac.createBufferSource(), g = ac.createGain();
  let pick = (Math.random() * list.length) | 0; if (list.length > 1 && pick === lastTake.get(name)) pick = (pick + 1) % list.length; lastTake.set(name, pick); // (never the same take twice running)
  const buf = s.buffer = list[pick], lvl = trim(name) * (buf.lvl || 1);
  track(name, s, g);
  s.playbackRate.value = (o.rate || 1) * (o.exact ? 1 : 0.95 + Math.random() * 0.1);
  g.gain.value = vol * lvl;
  let n = s;
  if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; n.connect(f); n = f; }
  n.connect(g); n = g;
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
  n.connect(o.bus === 'ui' ? uiBus : o.bus === 'amb' ? ambBus : out());
  if (o.send > 0.01) { const eg = ac.createGain(); eg.gain.value = o.send; g.connect(eg); eg.connect(echo()); }
  const t = ac.currentTime + t0;
  s.start(t, o.offset || 0);
  if (o.dur) { g.gain.setValueAtTime(vol * lvl, t + o.dur * 0.7); g.gain.linearRampToValueAtTime(0, t + o.dur); s.stop(t + o.dur + 0.02); }
  return true;
}
// Voice cap (review AUD-14: 117 one-shots at once were seen in a pile-up): every one-shot is counted until it ends; past
// VOICE_MAX the quiet ones are skipped, and the busy impact sounds keep at most PER_NAME takes each, the oldest cut
// short with a quick fade when a new one starts.
const VOICE_MAX = 48, PER_NAME = 4, CAPPED = new Set(['crash', 'metal', 'glass', 'bullet', 'punch', 'ric', 'casing']);
let voices = 0;
const lastTake = new Map();
const byName = new Map();
function track(name, s, g) {
  voices++;
  let list = null;
  if (CAPPED.has(name)) {
    list = byName.get(name); if (!list) byName.set(name, (list = []));
    if (list.length >= PER_NAME) { const o = list.shift(), t = ac.currentTime; try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.01); o.s.stop(t + 0.05); } catch { /* already stopped */ } }
    list.push({ s, g });
  }
  s.onended = () => { voices--; if (list) { const i = list.findIndex((o) => o.s === s); if (i >= 0) list.splice(i, 1); } };
}
export const voiceCount = () => voices; // (for checks)
// for other modules (minigames, phone, e-bikes...): true if a recording played
export function play(name, vol = 0.5, opts = {}) { return sample(name, vol, opts); }

// a looping voice on a loop buffer (null until the file has loaded)
function loopVoice(name, dest) {
  const b = bufs[name]; if (!b) { want(name); return null; }
  const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = MARGIN; s.loopEnd = MARGIN + LOOPS[name];
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000;
  const g = ac.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g);
  let p = null; if (ac.createStereoPanner) { p = ac.createStereoPanner(); g.connect(p); p.connect(dest || out()); } else g.connect(dest || out());
  s.start(0, MARGIN + Math.random() * LOOPS[name]);
  return { s, f, g, p, name, k: trim(name) };
}
const setV = (v, gain, tc = 0.08) => v.g.gain.setTargetAtTime(gain * v.k, ac.currentTime, tc);

// ---------- positional looping emitters (traffic, trains, crossings, sirens, helicopters, fires) ----------
// call emit() every frame for each sound source that should be heard; one that stops being emitted fades out
const emitters = new Map(); let frame = 0;
export function emit(id, name, o) {
  if (!ac || !cam) return;
  listen();
  const P = place(o.x, o.z, o.vx || 0, o.vz || 0, o.y);
  const max = o.max || 120;
  if (P.d > max && !emitters.has(id)) return;
  let e = emitters.get(id);
  if (!e || e.name !== name) {
    if (e) kill(e);
    const v = loopVoice(name); if (!v) return;
    e = v; emitters.set(id, e);
  }
  e.frame = frame; e.d = P.d;
  const t = ac.currentTime, dop = Math.max(0.7, Math.min(1.4, 343 / (343 + P.vr)));
  e.g.gain.setTargetAtTime((o.vol ?? 1) * att(P.d, max) * e.k, t, 0.06);
  e.s.playbackRate.setTargetAtTime((o.rate || 1) * dop, t, 0.06);
  e.f.frequency.setTargetAtTime(Math.min(o.cut || 20000, airCut(P.d) || 20000), t, 0.1);
  if (e.p) e.p.pan.setTargetAtTime(P.pan, t, 0.05);
}
function kill(e) { e.g.gain.setTargetAtTime(0, ac.currentTime, 0.12); try { e.s.stop(ac.currentTime + 0.6); } catch { /* stopped */ } }
// end of a frame's emits: anything not emitted this frame fades away
export function emitFlush() {
  if (!ac) return;
  for (const [id, e] of emitters) if (frame - e.frame > 1) { kill(e); emitters.delete(id); }
  frame++;
}
// the admin console's audio command: what's playing right now, the loudest loops and how far off they are
export function audioState() {
  const loops = [];
  for (const [id, e] of emitters) loops.push({ id: String(id), name: e.name, g: e.g.gain.value, d: e.d });
  return { voices, loops: loops.sort((a, b) => b.g - a.g), meter: meter() };
}

// ---------- loading / menu music: the TATV soundtrack Dain supplied (2026-12-13), looped ----------
let music = null, musicOn = false, musicFade = 0;
export function setMusic(on) {
  musicOn = on;
  if (!music) {
    if (!on) return;
    music = new Audio('assets/music/menu.mp3'); music.loop = true; music.volume = 0;
    music.addEventListener('timeupdate', () => { if (music.currentTime > 418.9) music.currentTime = 0.43; }); // (the file ends in 6 s of silence: straight back to the first note)
    // browsers block sound until the first click or key press
    const kick = () => { if (musicOn && music.paused) music.play().catch(() => {}); };
    addEventListener('pointerdown', kick); addEventListener('keydown', kick);
  }
  if (on && music.paused) music.play().catch(() => {});
  fadeMusic();
}
function fadeMusic() {
  clearInterval(musicFade);
  if (!music) return;
  const target = musicOn ? Math.min(1, 0.45 * volume * mix.music) : 0;
  musicFade = setInterval(() => {
    const d = target - music.volume;
    if (Math.abs(d) <= 0.025) { music.volume = target; clearInterval(musicFade); if (!musicOn) music.pause(); } else music.volume += Math.sign(d) * 0.025;
  }, 40);
}

// ---------- synth building blocks (the fallbacks) ----------
function burst(dur, freq, vol, dest) {
  if (!ac || vol <= 0.01) return;
  const src = ac.createBufferSource(); src.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(f); f.connect(g); g.connect(dest || out());
  src.start(); src.stop(ac.currentTime + dur);
}
function tone(type, freq, dur, vol, t0 = 0, dest) {
  if (!ac || vol <= 0.01) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ac.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t0 + dur);
  o.connect(g); g.connect(dest || out());
  o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + dur);
}
// filtered noise hit starting t0 seconds from now
function band(t0, dur, freq, q, vol, type = 'bandpass') {
  if (!ac || vol <= 0.005) return;
  const t = ac.currentTime + t0, src = ac.createBufferSource(); src.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(out()); src.start(t, Math.random()); src.stop(t + dur + 0.02);
}
export function soundUi(name) { if (!sample(name, 0.25, { bus: 'ui', exact: true })) burst(0.03, 4000, 0.25, uiBus); }

// ---------- guns ----------
// Street canyons echo: a short feedback delay, dulled, fed by gunshots and explosions (echoAmount 0..1 from main).
let echoBus = null;
function echo() {
  if (echoBus) return echoBus;
  const d = ac.createDelay(1), d2 = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(), g = ac.createGain(), o2 = ac.createGain();
  d.delayTime.value = 0.13; d2.delayTime.value = 0.29; fb.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 1800; g.gain.value = 1; o2.gain.value = 0.45;
  g.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(out());
  g.connect(d2); d2.connect(o2); o2.connect(lp);
  return (echoBus = g);
}
export let echoAmount = 0;
export function setEcho(e) { echoAmount = e; }
// level of each gun close up, and the synth fallback's [vol, len, bright, thump]
const GUN = { pistol: [0.6, 0.14, 3200, 95, 0.95], smg: [0.45, 0.07, 3800, 110, 0.75], shotgun: [1.0, 0.4, 2000, 70, 1.1], rifle: [0.85, 0.22, 3600, 85, 0.95], sniper: [1.0, 0.35, 3000, 60, 1.1] };
// Gunshots: the close recording up close, the distant one (with its natural slap-back off the buildings) far away,
// crossfaded between 40 and 110 m; far shots arrive late (sound is slow) and dull, and are panned to where they are.
// dist: metres from the camera (x, z: where, when known)
// Every gun has its own recordings (gun_* / gunfar_*, Phase 11.g). Until a gun's have loaded: a close relative's at
// another speed (rate); the third number is how loud that gun is next to the relative, with either recording
const ALIAS = { revolver: ['sniper', 1.18, 0.95], heavy: ['pistol', 0.84, 1.15], micro: ['smg', 1.16, 0.85], sawnoff: ['shotgun', 0.9, 1.15], autoshot: ['shotgun', 1.08, 0.9],
  carbine: ['rifle', 1.07, 0.95], marksman: ['sniper', 1.06, 0.95], lmg: ['rifle', 0.9, 1.05], minigun: ['smg', 0.82, 0.8] };
export function soundShot(kind, dist = 0, x, z) {
  if (!ac) return;
  const al = ALIAS[kind], own = al ? kind : null; if (al) kind = al[0];
  const k = GUN[kind] ? kind : 'pistol', G = GUN[k];
  let pan = 0;
  if (x !== undefined && cam) { listen(); const P = place(x, z); dist = P.d; pan = P.pan; }
  if (dist > 900) return;
  const far = Math.max(0, Math.min(1, (dist - 40) / 70)), base = G[4] * (dist <= 5 ? 1 : Math.pow(Math.max(0, 1 - dist / 900), 1.4) * (25 / (25 + dist)));
  const o = { cut: dist > 30 ? Math.max(1000, 14000 * Math.exp(-dist / 140)) : 0, send: echoAmount * 0.7, t0: dist / 343, pan };
  let ok = false;
  const ar = al ? al[1] : 1, av = al ? al[2] : 1;
  if (own) { if (far < 1) ok = sample('gun_' + own, base * av * (1 - far), o) || ok; if (far > 0) ok = sample('gunfar_' + own, base * av * Math.max(far, 0.35) * 1.2, { ...o, rate: 0.97 }) || ok; if (ok) return; }
  if (far < 1) ok = sample('gun_' + k, base * av * (1 - far), { ...o, rate: ar }) || ok;
  if (far > 0) ok = sample('gunfar_' + k, base * av * Math.max(far, 0.35) * 1.2, { ...o, rate: 0.97 * ar }) || ok;
  if (ok) return;
  const [vol, len, bright, thump] = G;
  const v = vol * Math.max(0, 1 - dist / 260), cut = bright * Math.max(0.15, 1 - dist / 180);
  if (v <= 0.01) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource(); src.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * 1.6, t); f.frequency.exponentialRampToValueAtTime(cut * 0.35, t + len);
  const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(f); f.connect(g); g.connect(out());
  const e = echo(), eg = ac.createGain(); eg.gain.value = echoAmount * 0.8; g.connect(eg); eg.connect(e);
  src.start(t, Math.random() * 0.5); src.stop(t + len + 0.05);
  if (dist < 60) { const c = ac.createBufferSource(); c.buffer = noise; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; const cg = ac.createGain(); cg.gain.setValueAtTime(v * 0.7 * (1 - dist / 60), t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.03); c.connect(hp); hp.connect(cg); cg.connect(out()); c.start(t); c.stop(t + 0.04); }
  const os = ac.createOscillator(), og = ac.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(thump * 1.8, t); os.frequency.exponentialRampToValueAtTime(thump * 0.6, t + 0.12);
  og.gain.setValueAtTime(v * 0.8, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.18); os.connect(og); og.connect(out()); os.start(t); os.stop(t + 0.2);
}
// a suppressed shot (gun store mods, src/gunmods.js): the gun's own recording, quiet, dull and a touch faster, plus the
// sharp "thwip" of the gas and the action cycling. Carries about 120 m instead of 900.
export function soundShotSup(kind, x, z) {
  if (!ac) return;
  const al = ALIAS[kind]; let k = al ? al[0] : kind; k = GUN[k] ? k : 'pistol';
  let v = 0.28 * (al ? al[2] : 1), pan = 0, cut = 1700, d = 0;
  if (x !== undefined && cam) { listen(); const P = place(x, z); d = P.d; pan = P.pan; v *= att(d, 120); cut = Math.min(cut, airCut(d) || cut); }
  if (v < 0.01) return;
  if (!al || !sample('gun_' + kind, v * GUN[k][4], { cut, pan, rate: 1.25, send: echoAmount * 0.15 })) sample('gun_' + k, v * GUN[k][4], { cut, pan, rate: 1.25 * (al ? al[1] : 1), send: echoAmount * 0.15 });
  const t = ac.currentTime, src = ac.createBufferSource(); src.buffer = noise;
  const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400; hp.Q.value = 0.8;
  const g = ac.createGain(); g.gain.setValueAtTime(v * 1.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  let n = g; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
  src.connect(hp); hp.connect(g); n.connect(out()); src.start(t, Math.random() * 0.5); src.stop(t + 0.08);
  if (d < 25) { const c = ac.createBufferSource(); c.buffer = noise; const f2 = ac.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 4500; const cg = ac.createGain(); cg.gain.setValueAtTime(v * 0.5, t + 0.05); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.075); c.connect(f2); f2.connect(cg); cg.connect(out()); c.start(t + 0.05); c.stop(t + 0.08); } // (the slide / bolt)
}
// 0.9.00: the flamethrower's roar (call it every shot: it keeps one rumble going), the taser's crackle, the minigun winding
// up / down (k: 0..1 spin), the grenade launcher's hollow thump
let flameT = 0;
export function soundFlame(x, z) {
  if (!ac) return;
  const now = ac.currentTime; if (now < flameT) return; flameT = now + 0.11;
  let v = 0.32, cut = 0;
  if (x !== undefined && cam) { listen(); const P = place(x, z); v *= att(P.d, 90); cut = airCut(P.d); }
  if (v < 0.01) return;
  band(0, 0.16, cut ? Math.min(cut, 380) : 380, 0.7, v, 'lowpass'); band(0, 0.13, 1400, 0.9, v * 0.35);
  if (Math.random() < 0.25) sample('whoosh', v * 0.4, { rate: 0.5 + Math.random() * 0.2 });
}
export function soundTaser(x, z) {
  if (!ac) return; let v = 0.4;
  if (x !== undefined && cam) { listen(); v *= att(place(x, z).d, 60); }
  for (let t = 0; t < 0.7; t += 0.045 + Math.random() * 0.03) band(t, 0.025, 3000 + Math.random() * 3000, 4, v * (0.6 + Math.random() * 0.4));
  tone('square', 70, 0.7, v * 0.12);
}
let spinVoice = null;
export function soundSpin(k) {
  if (!ac) return;
  if (k <= 0.01) { if (spinVoice) { const sv = spinVoice; spinVoice = null; sv.g.gain.setTargetAtTime(0, ac.currentTime, 0.08); setTimeout(() => { try { sv.o.stop(); sv.o2.stop(); } catch { /* gone */ } }, 600); } return; }
  if (!spinVoice) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'bandpass'; f.Q.value = 1.4; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(out()); o.start(); o2.start(); spinVoice = { o, o2, f, g };
  }
  const t = ac.currentTime;
  spinVoice.o.frequency.setTargetAtTime(40 + k * 160, t, 0.05); spinVoice.o2.frequency.setTargetAtTime(90 + k * 520, t, 0.05);
  spinVoice.f.frequency.setTargetAtTime(300 + k * 1600, t, 0.05); spinVoice.g.gain.setTargetAtTime(0.05 + k * 0.07, t, 0.05);
}
export function soundLauncher(x, z) {
  if (!ac) return; let v = 0.6;
  if (x !== undefined && cam) { listen(); v *= att(place(x, z).d, 200); }
  if (!sample('gun_shotgun', v * 0.55, { rate: 0.55 })) burst(0.25, 500, v);
  tone('sine', 85, 0.22, v * 0.5);
}
export function tink() { tone('triangle', 3200 + Math.random() * 1500, 0.06, 0.03); }
// reloading: the mag out and in / the shotgun pumped / the bolt worked, per gun
export function soundReload(name = 'Pistol') {
  let n = name.toLowerCase();
  // (0.9.00: the new guns reload like their nearest relative)
  n = { 'auto shotgun': 'smg', 'sawed-off': 'shotgun', 'marksman rifle': 'rifle', carbine: 'rifle', lmg: 'rpg', minigun: 'rpg', 'grenade launcher': 'rpg', flamethrower: 'rpg', 'micro smg': 'smg' }[n] || n;
  if (n === 'shotgun') { if (sample('pump', 0.5, { t0: 0.1 })) { sample('pump', 0.5, { t0: 0.75 }); return; } }
  else if (n === 'sniper') { if (sample('bolt', 0.55, { t0: 0.2 })) return; }
  else if (n === 'rifle' || n === 'rpg') { if (sample('reload_rifle', 0.5, { rate: n === 'rpg' ? 0.8 : 1 })) return; }
  else if (n === 'smg') { if (sample('reload_rifle', 0.45, { rate: 1.15 })) return; }
  else if (sample('reload_pistol', 0.5)) return;
  burst(0.05, 3000, 0.3); setTimeout(() => burst(0.06, 2000, 0.35), 350);
}
// pulling the trigger on an empty gun
export function soundDryFire() { if (!sample('dryfire', 0.45)) soundUi('click'); }
// a bullet landing: a crack and debris on walls and ground, a whining ricochet now and then off metal
let lastImpact = 0;
export function soundImpact(kind, x, z) {
  if (!ac) return;
  const now = performance.now(); if (now - lastImpact < 25) return; lastImpact = now; // (a burst of pellets or rounds: one crack per 25 ms is all the ear can tell apart)
  const pos = { x, z, max: 90 };
  if (kind === 'metal') { if (Math.random() < 0.35) sample('ric', 0.35, { ...pos, rate: 0.9 + Math.random() * 0.25 }); else sample('metal', 0.25, { ...pos, rate: 1.5 + Math.random() * 0.4 }); return; }
  if (kind === 'water') { sample('splash', 0.2, { ...pos, rate: 1.7 + Math.random() * 0.3, dur: 0.5 }); return; }
  if (kind === 'glass') { sample('glass', 0.32, { ...pos, rate: 1.15 + Math.random() * 0.3 }); return; }
  if (kind === 'flesh') { sample('punch', 0.3, { ...pos, rate: 1.3 + Math.random() * 0.25, cut: 2600 }); return; }
  sample('bullet', kind === 'ground' ? 0.3 : 0.38, { ...pos, rate: 0.9 + Math.random() * 0.2 });
  if (Math.random() < 0.08) sample('ric', 0.2, { ...pos, t0: 0.02 });
}
// a spent case hitting the ground a moment after it flies out
export function soundCasing(x, z, shell = false) { sample('casing', 0.18, { x, z, max: 25, t0: 0.35 + Math.random() * 0.15, rate: shell ? 0.7 : 1 + Math.random() * 0.2 }); }
// a bullet passing close by
export function soundWhiz(x, z) { sample('whiz', 0.35, { x, z, max: 30 }); }

// explosion: the blast, a deep rumble under it, debris; far ones arrive late and dull. size: how big (a grenade 1, a
// plane 2-4, an explosive round 0.2): louder, deeper and heard further
export function soundBoom(dist = 0, x, z, size = 1) {
  if (!ac) return;
  if (x !== undefined && cam) { listen(); dist = place(x, z).d; }
  const sq = Math.sqrt(size), reach = 1200 * sq, low = Math.pow(size, -0.14);
  const v = Math.min(1.7, sq) * Math.pow(Math.max(0, 1 - dist / reach), 1.5) * (40 / (40 + dist)), cut = Math.max(600, 16000 * Math.exp(-dist / (160 * sq))), t0 = dist / 343;
  if (v < 0.004) return;
  if (sample('boom', 1.1 * v, { cut, t0, rate: low, send: 0.5 + echoAmount * 0.4 })) {
    if (size >= 0.5) sample('gunfar_shotgun', 0.6 * v, { rate: 0.45 * low, cut, t0 });
    if (dist < 120 && size >= 0.5) { sample('crash', 0.35 * v, { rate: 0.75, cut, t0: t0 + 0.08 }); for (let i = 0; i < 4; i++) sample('metal', 0.1 * v, { rate: 1 + Math.random(), cut, t0: t0 + 0.5 + Math.random() * 1.2 }); } // (bits coming down)
    band(t0, 0.35 + 0.25 * sq, 62 * low, 0.8, 0.8 * v, 'lowpass'); band(t0 + 0.05, 1.6 + 1.2 * sq, 150 * low, 0.6, 0.4 * v, 'lowpass'); // (the thump in the chest, then the roll)
    return;
  }
  burst(1.4, 500, 1.2 * v);
}
// a tyre going: a flat bang and the air rushing out
export function soundPop(x, z) {
  if (!ac) return;
  const pos = x !== undefined ? { x, z, max: 120 } : {}; let v = 1; if (x !== undefined && cam) { listen(); v = att(place(x, z).d, 120); }
  if (!sample('backfire', 0.5, { ...pos, rate: 0.7 })) burst(0.08, 900, 0.5 * v);
  band(0.03, 0.55, 3800, 0.7, 0.16 * v, 'highpass');
}
// a bottle of petrol breaking and catching
export function soundMolotov(x, z) {
  const pos = { x, z, max: 120 };
  sample('glass', 0.4, { ...pos, rate: 1.2 }); if (!sample('whoosh', 0.7, { ...pos, rate: 0.55, t0: 0.05 })) burst(0.5, 700, 0.3);
  let v = 1; if (cam) { listen(); v = att(place(x, z).d, 120); } band(0.05, 0.7, 260, 0.7, 0.45 * v, 'lowpass');
}
// a rocket leaving the tube: a hollow bang, then the motor tearing away
export function soundRocket(x, z) {
  if (!ac) return;
  const pos = x !== undefined ? { x, z, max: 300 } : {}; let v = 1; if (x !== undefined && cam) { listen(); v = att(place(x, z).d, 300); }
  sample('gun_shotgun', 0.6, { ...pos, rate: 0.6, send: echoAmount * 0.5 }); sample('whoosh', 0.6, { ...pos, rate: 0.7, t0: 0.05 });
  band(0.04, 0.9, 900, 0.5, 0.35 * v); band(0.04, 1.3, 220, 0.7, 0.4 * v, 'lowpass');
}
// a city bus at a stop: the air brakes let go and the doors fold (open), or shut and off it goes
export function soundBus(x, z, open) {
  if (!ac || !cam) return;
  listen(); const v = att(place(x, z).d, 60); if (v < 0.02) return;
  if (open) { band(0, 0.5, 4200, 0.6, 0.16 * v, 'highpass'); band(0.45, 0.35, 2400, 0.8, 0.1 * v); } else band(0.3, 0.7, 3600, 0.6, 0.14 * v, 'highpass');
  sample('door_close', 0.18, { x, z, max: 60, rate: 0.75, t0: open ? 0.7 : 0.1 });
}
// a relay ticking behind the dash (your own turn signals and hazards)
export function soundTick(on) { sample('click', 0.07, { bus: 'ui', rate: on ? 0.75 : 0.6, exact: true }); }
// a door in a building: you going in or out
export function soundRoomDoor(open) { if (open) { sample('door_handle', 0.22, { bus: 'ui', rate: 0.9 }); sample('door_open', 0.3, { bus: 'ui', rate: 0.72, t0: 0.12 }); } else sample('door_close', 0.3, { bus: 'ui', rate: 0.72 }); }
// a shop's or a hall's own doors (entrydoors.js): sliders on their motor, or a swing door's push bar and closer
export function soundEntry(kind, open, x, z) {
  if (!ac || !cam) return;
  if (kind !== 'slide') { if (open) { sample('door_handle', 0.14, { x, z, max: 26, rate: 0.85 }); sample('door_open', 0.12, { x, z, max: 26, rate: 0.7, t0: 0.08 }); } else sample('door_close', 0.14, { x, z, max: 26, rate: 0.7, t0: 0.6 }); return; }
  listen(); const v = att(place(x, z).d, 30); if (v < 0.03) return;
  band(0, 0.5, 520, 0.9, 0.05 * v); band(0.02, 0.45, 2600, 0.6, 0.022 * v); band(open ? 0.42 : 0.72, 0.07, 190, 1.2, 0.09 * v, 'lowpass');
}
// a weapon coming to hand: a scrape of cloth, and the gun's own metal by its weight (heavy 0..1; null: a blade, a bat, fists)
export function soundDraw(heavy) { band(0, 0.09, 1500, 0.8, 0.05); if (heavy != null) sample('dryfire', 0.13 + 0.1 * heavy, { bus: 'ui', rate: 1.15 - 0.45 * heavy, t0: 0.06 }); }

// the jet's missile seeker (military.js): a low growl while it's acquiring, a high tone once it's locked
export function soundLock(locked) { tone('square', locked ? 1560 : 820, locked ? 0.1 : 0.07, 0.035, 0, uiBus); }
// the hit marker's tick (a bullet landed), louder and lower for a kill
export function soundHitMark(kill = false) { tone('square', kill ? 1180 : 1900, 0.035, kill ? 0.09 : 0.06, 0, uiBus); tone('triangle', kill ? 620 : 2600, 0.05, 0.05, 0.012, uiBus); if (kill) tone('triangle', 420, 0.12, 0.08, 0.05, uiBus); }
// a fist or bat cutting the air
export function soundSwish(heavy = false) { burst(heavy ? 0.16 : 0.09, heavy ? 900 : 1700, heavy ? 0.22 : 0.14); }
// a blow landing: fists, a bat or crowbar ('bat'), a knife; heavy: a knockdown
export function soundHit(kind, heavy = false) {
  if (kind === 'bat' && sample('bat', 0.6)) return;
  if (heavy && sample('punchheavy', 0.6)) return;
  if (!sample('punch', 0.55)) burst(0.06, 900, 0.4);
}
export function soundBodyFall(x, z) { sample('bodyfall', 0.45, x !== undefined ? { x, z, max: 40 } : {}); }

// ---------- cars ----------
// the horn: a real one (a truck's air horn for trucks and buses)
// each car's own horn pitch, from its id (0.82 .. 1.2)
export function hornPitch(v) { const id = String((v && v.id) || ''); let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return 0.82 + (h % 39) / 100; }
// pitch: each car's own horn (0.8 .. 1.25; vehicles get one from their id), so a jam isn't one horn copied
export function soundHorn(dist = 0, x, z, big = false, pitch = 1) {
  const o = x !== undefined ? { x, z, max: 220 } : {};
  if (sample(big ? 'horn_truck' : 'horn_car', x !== undefined ? 0.5 : 0.5 * Math.pow(fall(dist * 0.8), 1.5), { ...o, dur: big ? 0.9 : 0.45, rate: pitch, exact: true })) return;
  const v = 0.18 * fall(dist * 1.5); tone('square', 392, 0.35, v); tone('square', 494, 0.35, v * 0.8);
}
// a car door: open (the handle and the door swinging) or shut
export function soundDoor(open, x, z) {
  const o = x !== undefined ? { x, z, max: 35 } : {};
  if (open) { sample('door_open', 0.4, o); } else sample('door_close', 0.5, o);
}
// a side window going in: recorded glass, plus a crunchy noise hit so it still reads before the samples load
export function soundGlass(dist = 0, vol = 0.75) { const v = vol * fall(dist); if (!sample('glass', v, { rate: 1.05 + Math.random() * 0.15 })) burst(0.3, 5200, 0.45 * v); band(0, 0.08, 900, 1.5, 0.35 * v); }
// a locked handle rattling: n tugs
export function soundLatch(dist = 0, n = 2) {
  const v = fall(dist);
  for (let i = 0; i < n; i++) if (!sample('door_handle', 0.4 * v, { t0: i * 0.17, rate: 1 + i * 0.05, dur: 0.16 })) { band(i * 0.17, 0.06, 1300, 4, 0.4 * v); band(i * 0.17 + 0.02, 0.04, 3400, 6, 0.12 * v); }
}
// the lock popping up from inside
export function soundUnlock(dist = 0) { const v = fall(dist); if (sample('car_lock', 0.3 * v, { rate: 1.1 })) return; band(0, 0.04, 2200, 5, 0.35 * v); band(0.06, 0.05, 1500, 5, 0.3 * v); }
// hotwiring: wires sparking and the starter motor cranking (len seconds of cranking)
export function soundSpark(dist = 0) { const v = fall(dist); band(0, 0.05, 6000, 2, 0.25 * v); band(0.05, 0.03, 4200, 3, 0.15 * v); }
export function soundCrank(dist = 0, len = 0.6) { const v = fall(dist); if (sample('crank', 0.5 * v, { dur: len, offset: Math.random() * 1.2 })) return; for (let t = 0; t < len; t += 0.11) band(t, 0.09, 140 + Math.random() * 30, 2, 0.5 * v, 'lowpass'); }
// it catches: a rough crank, then the engine roars into life
let lastCatch = 0;
export function soundCatch(dist = 0) {
  lastCatch = performance.now();
  const v = fall(dist); if (sample('start', 0.55 * v, { offset: 0.4 })) return;
  soundCrank(dist, 0.35); band(0.35, 0.5, 120, 1, 0.6 * v, 'lowpass'); band(0.4, 0.25, 600, 2, 0.25 * v);
}
let lastCrunch = 0, lastScrape = 0, lastSqueal = 0;
// A crash, layered by how hard it was (power ~ impact speed / 18): a low thud, metal, then wreckage and glass on the
// big ones. x/z: where (else dist from the camera)
export function soundCrunch(power = 1, dist = 0, x, z) {
  if (!ac) return;
  const now = performance.now();
  if (now - lastCrunch < 120) return;
  lastCrunch = now;
  const p = Math.min(1.5, power), pos = x !== undefined ? { x, z, max: 200 } : {}, v = Math.min(1, p) * (x !== undefined ? 1 : Math.pow(fall(dist * 0.7), 1.5));
  if (v <= 0.01) return;
  const t = ac.currentTime, o = ac.createOscillator(), og = ac.createGain(), tv = x !== undefined && cam ? (listen(), att(place(x, z).d, 200)) : 1;
  o.type = 'sine'; o.frequency.setValueAtTime(100 + Math.random() * 30, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.25);
  og.gain.setValueAtTime(0.7 * v * tv, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.32); o.connect(og); og.connect(out()); o.start(t); o.stop(t + 0.34);
  if (sample(p > 0.9 ? 'crash' : 'metal', 0.8 * v, { ...pos, rate: 0.8 + 0.2 * Math.random() })) {
    if (p > 0.5) sample('crash', 0.65 * v, { ...pos, rate: 0.9, t0: 0.03 });
    if (p > 0.8) sample('glass', 0.5 * v, { ...pos, t0: 0.05 });
    return;
  }
  burst(0.35 + 0.3 * p, 600, 0.55 * v);
  const n = 2 + Math.round(p * 3);
  for (let i = 0; i < n; i++) band(i * 0.03 + Math.random() * 0.02, 0.1 + Math.random() * 0.15 * p, 500 + Math.random() * 1800, 1.4, 0.6 * v * (1 - i / (n + 1)));
  if (p > 0.8) { band(0.02, 0.4, 4500, 0.7, 0.3 * v, 'highpass'); for (let i = 0; i < 9; i++) tone('triangle', 2600 + Math.random() * 4200, 0.04 + Math.random() * 0.06, 0.05 * v, 0.03 + Math.random() * 0.3); }
  if (p > 0.4) for (let i = 0; i < 3 + p * 6; i++) tone('triangle', 1600 + Math.random() * 2600, 0.04, 0.03 * v, 0.3 + Math.random() * 0.9);
}
// Loops for the car you're in: tyre squeal (by slip), metal scraping (by slide speed), turbo whistle (synth).
let loops = null;
function loopsOn() {
  if (loops) return loops;
  const mk = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out()); s.start(); return { b, g }; };
  const osc = (type, f) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0; o.connect(g); g.connect(out()); o.start(); return { o, g }; };
  return (loops = { screech: mk('bandpass', 1300, 9), squeal: osc('triangle', 1150), scrape: mk('bandpass', 2600, 1.1), grind: mk('lowpass', 260, 1), turbo: osc('sine', 1500), spool: 0, thr: false, sq: null, sc: null });
}
export function setScreech(a) {
  if (!ac) return; const L2 = loopsOn(), t = ac.currentTime;
  if (!L2.sq) L2.sq = loopVoice('loop_squeal');
  if (L2.sq) { // the recording: louder and a touch higher the harder the tyres slide
    setV(L2.sq, 0.5 * Math.pow(a, 1.3), 0.05); L2.sq.s.playbackRate.setTargetAtTime(0.9 + 0.2 * a, t, 0.1);
    L2.screech.g.gain.setTargetAtTime(0, t, 0.05); L2.squeal.g.gain.setTargetAtTime(0, t, 0.05); return;
  }
  L2.screech.g.gain.setTargetAtTime(0.09 * a, t, 0.05); L2.screech.b.frequency.setTargetAtTime(1100 + 400 * a, t, 0.05);
  L2.squeal.g.gain.setTargetAtTime(0.025 * a, t, 0.05); L2.squeal.o.frequency.setTargetAtTime(1050 + 250 * a + Math.random() * 60, t, 0.03);
}
export function setScrape(a) {
  if (!ac) return; const L2 = loopsOn(), t = ac.currentTime, crackle = 0.6 + Math.random() * 0.8;
  if (!L2.sc && a > 0) L2.sc = loopVoice('loop_scrape');
  if (L2.sc) { setV(L2.sc, 0.55 * a * crackle, 0.03); L2.sc.s.playbackRate.setTargetAtTime(0.8 + 0.4 * a, t, 0.1); L2.grind.g.gain.setTargetAtTime(0.12 * a, t, 0.05); L2.scrape.g.gain.setTargetAtTime(0, t, 0.05); return; }
  L2.scrape.g.gain.setTargetAtTime(0.16 * a * crackle, t, 0.02); L2.grind.g.gain.setTargetAtTime(0.22 * a, t, 0.05);
  L2.scrape.b.frequency.setTargetAtTime(1800 + 1600 * a, t, 0.05);
}
// turbo: whistle rises with boost; lifting off with boost up gives a blow-off "pssh"
export function setTurbo(spool, throttle) {
  if (!ac) return; const L2 = loopsOn(), t = ac.currentTime;
  if (L2.thr && !throttle && L2.spool > 0.6) blowOff(L2.spool);
  L2.spool = spool; L2.thr = throttle;
  L2.turbo.o.frequency.setTargetAtTime(1500 + 4500 * spool, t, 0.08); L2.turbo.g.gain.setTargetAtTime(0.018 * spool * (throttle ? 1 : 0.3), t, 0.08);
}
// the blow-off valve when you lift with the turbo spooled (2026-12-10): a falling hiss with the compressor's flutter
// (stu-tu-tu) under it, both synthesized
function blowOff(k) {
  if (!ac) return;
  const t = ac.currentTime, src = ac.createBufferSource(); src.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
  f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1700, t + 0.45);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * k, t + 0.025); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  src.connect(f); f.connect(g); g.connect(out()); src.start(t, Math.random()); src.stop(t + 0.55);
  for (let i = 0; i < 6; i++) band(0.05 + i * (0.042 + i * 0.004), 0.03, 820 - i * 55, 2.5, 0.07 * k * (1 - i / 7));
}
// overrun: a burble of small pops out of the exhaust after a lift at high revs (sports and muscle exhausts)
export function soundCrackle(rpm = 0.8, deep = 1) {
  if (!ac) return;
  const n = 3 + Math.floor(Math.random() * 4 * rpm);
  for (let i = 0, t = 0.12; i < n; i++, t += 0.04 + Math.random() * 0.11) {
    const v = (0.05 + Math.random() * 0.08) * rpm;
    setTimeout(() => { if (!sample('backfire', v, { rate: (1.5 + Math.random() * 0.6) * deep, dur: 0.1, cut: 3200 })) band(0, 0.03, 600 * deep, 1.2, v * 0.8); }, t * 1000);
  }
}
export function soundScrape(dist = 0) {
  const now = performance.now();
  if (now - lastScrape < 90) return;
  lastScrape = now;
  if (!sample('metal', 0.22 * fall(dist), { rate: 1.6 + Math.random() * 0.4, cut: 5000, dur: 0.25 })) burst(0.12, 5000, 0.18 * fall(dist));
}
export function soundSqueal(dist = 0) {
  const now = performance.now();
  if (now - lastSqueal < 140) return;
  lastSqueal = now;
  const b = ac && bufs.loop_squeal, v = 0.35 * Math.pow(fall(dist), 1.5);
  if (b) { // a short chirp of the squeal recording
    if (v < 0.01) return;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = 1.05 + Math.random() * 0.15;
    g.gain.setValueAtTime(v * trim('loop_squeal'), ac.currentTime); g.gain.linearRampToValueAtTime(0, ac.currentTime + 0.35);
    s.connect(g); g.connect(out()); s.start(0, MARGIN + Math.random() * 3); s.stop(ac.currentTime + 0.36); return;
  }
  want('loop_squeal');
  tone('sawtooth', 1150 + Math.random() * 120, 0.16, 0.035 * fall(dist));
}
export function soundBackfire(dist = 0, x, z) {
  const o = x !== undefined ? { x, z, max: 150 } : {};
  if (sample('backfire', x !== undefined ? 0.55 : 0.55 * fall(dist), o)) return;
  burst(0.09, 700, 0.55 * fall(dist)); setTimeout(() => burst(0.06, 500, 0.35 * fall(dist)), 70);
}
export function soundNitro() { if (!sample('whoosh', 0.4, { rate: 0.6 })) burst(0.6, 900, 0.3); }

// ---------- engines ----------
// Each vehicle class has an idle loop and an on-load loop (recorded at roughly fi / fh Hz firing frequency); both are
// pitched to the engine's firing frequency for the current rpm (lo at idle .. top at the redline) and crossfaded,
// the on-load one dulled and quieter when you lift off. Single-loop classes (heli, plane, boat, scooter) just pitch.
const ENG = {
  car: { idle: 'eng_car_idle', hi: 'eng_car_hi', fi: 25, fh: 88, lo: 26, top: 118, vol: 0.5 },
  sports: { idle: 'eng_sport_idle', hi: 'eng_sport_hi', fi: 28, fh: 85, lo: 30, top: 150, vol: 0.55 },
  muscle: { idle: 'eng_muscle_idle', hi: 'eng_muscle_hi', fi: 30, fh: 66, lo: 28, top: 118, vol: 0.6 },
  truck: { idle: 'eng_truck_idle', hi: 'eng_truck_hi', fi: 42, fh: 40, lo: 40, top: 82, vol: 0.55 },
  bike: { idle: 'eng_bike_idle', hi: 'eng_bike_hi', fi: 30, fh: 113, lo: 30, top: 175, vol: 0.5 },
  scooter: { one: 'eng_scooter', r0: 0.55, r1: 1.6, vol: 0.4 },
  heli: { one: 'eng_heli', r0: 0.85, r1: 1.12, vol: 0.7 },
  plane: { one: 'eng_plane', r0: 0.7, r1: 1.25, vol: 0.6 },
  jet: { one: 'eng_jet', r0: 0.6, r1: 1.45, vol: 0.95 }, // the Arsenal's fighter: a recorded turbine, pitched up with the throttle
  boat: { one: 'eng_boat', r0: 0.75, r1: 1.7, vol: 0.55 },
  // (2026-12-08) more classes; a type picks one with its `eng` field (see handling.js), unknown names play 'car'
  v8: { idle: 'eng_v8_idle', hi: 'eng_v8_hi', fi: 30, fh: 58, lo: 28, top: 112, vol: 0.6 },          // police cruisers, limos, pickups
  diesel: { idle: 'eng_diesel', hi: 'eng_truck_hi', fi: 36, fh: 40, lo: 34, top: 78, vol: 0.6 },     // trucks, garbage / fire / tow, the tank
  bus: { idle: 'eng_diesel', hi: 'eng_truck_hi', fi: 36, fh: 40, lo: 30, top: 66, vol: 0.55 },
  tractor: { idle: 'eng_tractor_idle', hi: 'eng_tractor_hi', fi: 28, fh: 54, lo: 26, top: 62, vol: 0.6 },
  outboard: { idle: 'eng_boat', hi: 'eng_outboard', fi: 30, fh: 49, lo: 30, top: 62, vol: 0.6 },    // the speedboat: rattly at idle, a howl on the plane
  electric: { elec: true },                                                                         // no loops: a motor whine (synth) under the road noise
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// gains and rates of the two loops for an rpm (0..1) and load (0..1)
function engineMix(kind, rpm, load) {
  const P = ENG[kind] || ENG.car;
  if (P.elec) return { a: null, ra: 1, ga: 0, b: null, elec: true };
  if (P.one) return { a: P.one, ra: P.r0 + (P.r1 - P.r0) * rpm, ga: P.vol * (0.55 + 0.45 * load), b: null };
  const hz = P.lo + (P.top - P.lo) * rpm, x = clamp((hz - P.lo * 1.3) / (P.lo * 1.3), 0, 1);
  return { a: P.idle, ra: clamp(hz / P.fi, 0.6, 2.4), ga: P.vol * Math.cos(x * Math.PI / 2), b: P.hi, rb: clamp(hz / P.fh, 0.45, 2.4), gb: P.vol * Math.sin(x * Math.PI / 2) * (0.5 + 0.5 * load), cut: 2200 + 14000 * Math.max(load, 0.15) };
}
export { engineMix };
const ENGINE_SYN = { // the old synth engine: [base Hz at idle, Hz at redline, waveform, filter, lumpiness, volume]
  car: [42, 160, 'sawtooth', 900, 0, 0.11], sports: [60, 260, 'sawtooth', 1800, 0.05, 0.12], muscle: [34, 150, 'sawtooth', 700, 0.5, 0.15],
  truck: [26, 90, 'sawtooth', 500, 0.15, 0.14], bike: [70, 330, 'square', 1500, 0.2, 0.09], scooter: [110, 420, 'square', 2200, 0, 0.06],
  heli: [9, 18, 'sawtooth', 300, 0.9, 0.2], boat: [55, 210, 'square', 1200, 0.1, 0.08], plane: [28, 80, 'sawtooth', 650, 0.4, 0.15],
  jet: [90, 320, 'sawtooth', 2600, 0, 0.1], v8: [34, 140, 'sawtooth', 800, 0.4, 0.14], diesel: [26, 80, 'sawtooth', 480, 0.2, 0.14],
  bus: [24, 70, 'sawtooth', 450, 0.15, 0.13], tractor: [22, 60, 'sawtooth', 420, 0.5, 0.15], outboard: [55, 230, 'square', 1300, 0.1, 0.08],
  electric: [160, 1500, 'sine', 3200, 0, 0.035],
};
let eng = null, engOffAt = 0, lastRpm = 0, shiftT = 0, roof = false;
const ROOFED = new Set(['car', 'sports', 'muscle', 'truck', 'heli', 'plane', 'jet', 'v8', 'diesel', 'bus', 'electric']);
function stopSyn(e) { if (!e || !e.syn) return; e.syn.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); e.syn.lg.gain.setTargetAtTime(0, ac.currentTime, 0.05); const s = e.syn; setTimeout(() => { try { s.o1.stop(); s.o2.stop(); s.lfo.stop(); } catch { /* stopped */ } }, 400); e.syn = null; }
function stopEng(e) { if (!e) return; stopSyn(e); for (const v of [e.va, e.vb]) if (v) { v.g.gain.setTargetAtTime(0, ac.currentTime, 0.12); try { v.s.stop(ac.currentTime + 0.8); } catch { /* stopped */ } } }
// opts (handling.js gearbox): shift = a gear change under way (the on-load loop dips), spin = wheelspin 0..1 (revs flare)
export function setEngine(kind, rpm = 0, load = 0, opts = null) {
  if (!ac) return;
  if (!kind) {
    roof = false;
    if (eng) { stopEng(eng); eng = null; engOffAt = performance.now(); }
    if (loops) { setScreech(0); setScrape(0); setTurbo(0, false); }
    setRoll(0, 0);
    return;
  }
  roof = ROOFED.has(kind);
  const now = performance.now();
  if (!eng || eng.kind !== kind) {
    const fresh = !eng && now - engOffAt > 4000 && now - lastCatch > 3000 && rpm < 0.4 && !['heli', 'plane', 'jet', 'boat', 'outboard', 'electric'].includes(kind);
    if (eng) stopEng(eng);
    eng = { kind, va: null, vb: null, syn: null, startAt: fresh ? now + 900 : now };
    if (fresh) sample('start', 0.45); // turning the key (a car that's already running just carries on)
  }
  if (opts && opts.spin > 0.2) rpm = Math.min(1.02, rpm + 0.12 * opts.spin); // wheelspin: the revs flare
  const m = engineMix(kind, rpm, load), t = ac.currentTime, on = now >= eng.startAt ? 1 : 0;
  if (m.elec) { synthEngine(kind, rpm, load); return; }
  // gear change: the revs fall away on the throttle; a brief dip in the on-load loop sells the shift
  if (opts) { if (opts.shift && load > 0.5) shiftT = Math.max(shiftT, 0.08); }
  else if (rpm < lastRpm - 0.22 && load > 0.5) shiftT = 0.12;
  lastRpm = rpm; shiftT = Math.max(0, shiftT - 1 / 60);
  if (!eng.va) eng.va = loopVoice(m.a);
  if (m.b && !eng.vb) eng.vb = loopVoice(m.b);
  if (eng.va && (!m.b || eng.vb)) {
    stopSyn(eng);
    setV(eng.va, m.ga * on, 0.05); eng.va.s.playbackRate.setTargetAtTime(m.ra, t, 0.05);
    if (eng.vb) { setV(eng.vb, m.gb * on * (shiftT > 0 ? 0.35 : 1), shiftT > 0 ? 0.02 : 0.05); eng.vb.s.playbackRate.setTargetAtTime(m.rb, t, 0.05); eng.vb.f.frequency.setTargetAtTime(m.cut, t, 0.08); }
    return;
  }
  synthEngine(kind, rpm, load);
}
// the old oscillator engine, until the loops have loaded
function synthEngine(kind, rpm, load) {
  const P = ENGINE_SYN[kind] || ENGINE_SYN.car;
  if (!eng.syn) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o1.type = P[2]; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = P[3]; f.Q.value = 2;
    lfo.type = 'square'; lg.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); lfo.connect(lg); lg.connect(g.gain); g.gain.value = 0; g.connect(out());
    o1.start(); o2.start(); lfo.start();
    eng.syn = { o1, o2, f, g, lfo, lg };
  }
  const e = eng.syn, t = ac.currentTime, hz = P[0] + (P[1] - P[0]) * rpm;
  e.o1.frequency.setTargetAtTime(hz, t, 0.05); e.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.05);
  e.f.frequency.setTargetAtTime(P[3] * (0.6 + 0.8 * load + rpm * 0.6), t, 0.05);
  e.lfo.frequency.setTargetAtTime(hz / 4, t, 0.05); e.lg.gain.setTargetAtTime(P[4] * P[5] * 0.6, t, 0.05);
  e.g.gain.setTargetAtTime(P[5] * (0.55 + 0.45 * load) * (0.7 + 0.3 * rpm), t, 0.05);
}

// an upshift: a clunk through the floor, and on the loud ones a blip and the odd pop
export function soundShift(kind) {
  if (!ac) return;
  band(0, 0.05, 240, 1.4, 0.06);
  if ((kind === 'sports' || kind === 'bike' || kind === 'muscle' || kind === 'v8') && Math.random() < 0.45) sample('backfire', 0.14, { rate: 1.3 + Math.random() * 0.3, dur: 0.2 });
}
// tyres on the road for the car you're in: a road roar that grows with speed, gravel crunch on dirt and sand
// (surf: 1 road, 2 dirt, 3 sand, 0 = not rolling), muffled inside a closed car
let roll = null;
export function setRoll(sp, surf, inside = false) {
  if (!ac) return;
  if (!roll) { if (!sp) return; roll = { r: null, g: null }; }
  const t = ac.currentTime, k = Math.min(1, sp / 30), rough = surf >= 2 ? Math.min(1, sp / 12) : 0;
  if (!roll.r && sp > 0) roll.r = loopVoice('roll_road');
  if (!roll.g && rough > 0) roll.g = loopVoice('roll_gravel');
  if (roll.r) { setV(roll.r, (surf === 1 ? 0.34 : 0.1) * Math.pow(k, 1.2), 0.15); roll.r.s.playbackRate.setTargetAtTime(0.75 + 0.45 * k, t, 0.2); roll.r.f.frequency.setTargetAtTime(inside ? 1800 + 2000 * k : 9000, t, 0.2); }
  if (roll.g) { setV(roll.g, 0.5 * rough, 0.12); roll.g.s.playbackRate.setTargetAtTime(0.8 + 0.4 * Math.min(1, sp / 20), t, 0.2); }
}
// the suspension bottoming out on a landing or a big kerb (power ~ m/s of drop)
export function soundThud(power, x, z) {
  if (!ac) return;
  const v = Math.min(1, power / 12), o = x !== undefined ? { x, z, max: 60 } : {};
  band(0, 0.14, 85, 0.9, 0.35 * v, 'lowpass'); band(0.01, 0.08, 520, 1.2, 0.12 * v);
  if (power > 6) sample('metal', 0.18 * v, { ...o, rate: 0.55 + Math.random() * 0.15, dur: 0.3, cut: 2200 });
}

// ---------- police sirens ----------
// main.js gives the nearest chasing unit's closeness; soundscape.js plays the units themselves (positional, wail far
// off and yelp up close) and takes over from this whenever it's running.
let siren = null, sirenSyn = null, sceneSirens = 0;
export function sirensHandled() { sceneSirens = performance.now(); }
export function setSiren(vol) {
  if (!ac) return;
  if (performance.now() - sceneSirens < 500) vol = 0;
  if (!siren) siren = loopVoice('siren_wail');
  if (siren) { setV(siren, Math.max(0, Math.min(1, vol)) * 0.8, 0.2); if (sirenSyn) sirenSyn.gain.setTargetAtTime(0, ac.currentTime, 0.2); return; }
  if (!sirenSyn) {
    const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = 760; lfo.frequency.value = 0.55; lg.gain.value = 260;
    lfo.connect(lg); lg.connect(o.frequency);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    g.gain.value = 0; o.connect(f); f.connect(g); g.connect(out());
    o.start(); lfo.start();
    sirenSyn = g;
  }
  sirenSyn.gain.setTargetAtTime(Math.max(0, Math.min(0.09, vol * 0.09)), ac.currentTime, 0.2);
}

// ---------- weather and ambience ----------
export function soundThunder(power = 1) {
  // a close strike cracks, a far one just rolls: the further (weaker) the duller
  const cut = 1500 + 9000 * power * power;
  if (sample('thunder', 0.55 * power, { cut, rate: 0.85 + Math.random() * 0.2, bus: 'amb' })) { setTimeout(() => burst(2.2, 120, 0.35 * power, ambBus), 80); return; }
  burst(2.8, 260, 1.0 * power); setTimeout(() => burst(1.6, 180, 0.6 * power), 300);
}
// Looping ambience. vols: {hum, rain, waves, crickets, birds, crowd, wind, work, sirens, indoors} 0..1
let amb = null, ambSyn = null, indoor = false;
function loopNoise(type, freq, q = 1) {
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(ambBus); src.start();
  return g;
}
const AMB = { hum: 'amb_city', rain: 'amb_rain', heavy: 'amb_rainheavy', roof: 'amb_rainroof', waves: 'amb_river', crowd: 'amb_crowd', wind: 'amb_wind', work: 'amb_work', birds: 'amb_birds', under: 'amb_under' };
let birdAt = 0, cricketAt = 0, sirenAt = 0, weatherWanted = false;
function wantWeather() { for (const k of WEATHER_LOOPS) want(k); for (const k of Object.keys(WEATHER)) want(k); } // (setAmbient has a `want` of its own)
export function setAmbient(v) {
  if (!ac) return;
  graph();
  if (!amb) amb = {};
  const t = ac.currentTime, rain = v.rain || 0;
  if (rain > 0 && !weatherWanted) { weatherWanted = true; wantWeather(); } // (the first rain of the session)
  if (v.indoors !== undefined && !!v.indoors !== indoor) { indoor = !!v.indoors; ambLp.frequency.setTargetAtTime(indoor ? 650 : 22000, t, 0.25); ambBus.gain.setTargetAtTime(indoor ? 0.45 : 1, t, 0.25); }
  // rain: a light patter loop, a downpour loop on top as it gets heavier, and on the roof when you're in a car
  const inCar = roof && !!eng;
  const want = {
    hum: 0.3 * v.hum, rain: (inCar ? 0.18 : 0.35) * Math.min(1, rain * 1.6), heavy: (inCar ? 0.14 : 0.4) * Math.max(0, rain - 0.4) / 0.6, roof: inCar ? 0.5 * Math.min(1, rain * 1.4) : 0,
    waves: 0.32 * v.waves * (0.75 + 0.25 * Math.sin(t * 0.7)), crowd: 0.22 * (v.crowd || 0), wind: 0.32 * Math.min(1.2, v.wind || 0) * (0.6 + 0.4 * Math.sin(t * 0.37) * Math.sin(t * 0.91)),
    // birds come and go in quiet spells instead of a constant chorus (toned down 2026-12-11)
    // birds (2026-12-14: the old loop's held whistle and a loud call every 10 s sounded off): a soft bed of distant chirps
    // that swells and fades, and now and then one bird's call from somewhere, never the same way twice
    work: 0.22 * (v.work || 0), birds: 0.05 * v.birds * (0.45 + 0.55 * Math.max(0, Math.sin(t * 0.05) * 0.6 + Math.sin(t * 0.13) * 0.4)), under: muffled ? 0.6 : 0,
  };
  let fallback = false;
  for (const [k, name] of Object.entries(AMB)) {
    const g = want[k] || 0;
    if (!amb[k]) { if (g <= 0.001) continue; amb[k] = loopVoice(name, k === 'under' ? uiBus : ambBus); if (!amb[k]) { fallback = true; continue; } }
    setV(amb[k], g, 0.5);
  }
  // until the loops load: the old filtered-noise beds
  if (fallback) {
    if (!ambSyn) ambSyn = { hum: loopNoise('lowpass', 220), rain: loopNoise('highpass', 1800), waves: loopNoise('bandpass', 420, 0.6) };
    ambSyn.hum.gain.setTargetAtTime(amb.hum ? 0 : 0.05 * v.hum, t, 0.5);
    ambSyn.rain.gain.setTargetAtTime(amb.rain ? 0 : 0.06 * rain, t, 0.5);
    ambSyn.waves.gain.setTargetAtTime(amb.waves ? 0 : 0.09 * v.waves, t, 0.4);
  } else if (ambSyn) { for (const g of Object.values(ambSyn)) g.gain.setTargetAtTime(0, t, 0.5); }
  roomTone(indoor ? v.room : '', t);
  if (v.birds > 0.2 && !indoor && t > birdAt) {
    birdAt = t + 7 + Math.random() * 20;
    sample('bird', (0.025 + 0.05 * Math.random()) * v.birds, { pan: Math.random() * 1.6 - 0.8, rate: 0.85 + Math.random() * 0.3, bus: 'amb' });
  }
  // crickets: now and then a short chirp from somewhere (never a held tone: that sounded like ringing ears); timed in
  // seconds, not per call, so the rate doesn't follow the frame rate
  if (v.crickets > 0.2 && t > cricketAt) {
    cricketAt = t + 1.5 + Math.random() * 6 / v.crickets;
    if (!sample('cricket', (0.05 + 0.07 * Math.random()) * v.crickets, { pan: Math.random() * 1.6 - 0.8, rate: 0.9 + Math.random() * 0.25, bus: 'amb' })) {
      const f = 3600 + Math.random() * 1400, n = 2 + ((Math.random() * 3) | 0), vol = 0.004 + 0.004 * v.crickets * Math.random();
      for (let i = 0; i < n; i++) tone('sine', f, 0.025, vol, i * 0.055, ambBus);
    }
  }
  // a far siren every 30 s to 2 min or so in town (never indoors; main.js scales v.sirens by how built-up it is)
  if ((v.sirens || 0) > 0.05 && !indoor) {
    if (!sirenAt) sirenAt = t + 20 + Math.random() * 60;
    else if (t > sirenAt) { sirenAt = t + 30 + Math.random() * 90 / Math.max(0.2, v.sirens); farSiren(); }
  }
}
// A casino floor and a bar are never quiet (review AUD-12): people talking (straight, not through the wall filter the
// street gets), and now and then a machine paying out, chips, glasses. The machines' jingles are made here: a few soft
// notes of one chord, so forty of them at once sound like a casino and not like a tune.
let tone1 = null, toneAt = 0;
function roomTone(kind, t) {
  const on = kind === 'casino' ? 0.34 : kind === 'bar' || kind === 'gbc' ? 0.2 : 0;
  if (!tone1) { if (!on) return; tone1 = loopVoice('amb_crowd', world); if (!tone1) return; }
  setV(tone1, on, 0.6); if (tone1.s.playbackRate.value !== 0.93) tone1.s.playbackRate.value = 0.93;
  if (!on || t < toneAt) return;
  const pan = Math.random() * 1.6 - 0.8;
  if (kind === 'casino') {
    toneAt = t + 0.35 + Math.random() * 1.1;
    const k = Math.random();
    if (k < 0.8) { const n = 3 + ((Math.random() * 5) | 0), up = Math.random() < 0.6, sp = 0.07 + Math.random() * 0.06, C = [523, 587, 659, 784, 880, 1046, 1174, 1318], b = (Math.random() * 3) | 0; for (let i = 0; i < n; i++) chime(C[Math.min(7, b + (up ? i : n - i))], 0.16, 0.012 + Math.random() * 0.008, i * sp, pan); } else if (k < 0.9) sample('chips', 0.09, { pan, rate: 0.95, cut: 5000 }); else if (k < 0.96) sample('coins', 0.09, { pan, cut: 5000 }); else sample('slot_payout', 0.07, { pan, cut: 4000 });
  } else { toneAt = t + 2.5 + Math.random() * 8; const k = Math.random(); if (k < 0.55) sample('clink', 0.08 + Math.random() * 0.06, { pan, cut: 6000 }); else if (k < 0.8) sample('bottles', 0.07, { pan, cut: 5000 }); else sample('pool_clack', 0.08, { pan, cut: 5000 }); }
}
function chime(f, dur, vol, t0, pan) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0; o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0002, t + dur);
  o.connect(g); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(fxBus); } else g.connect(fxBus);
  o.start(t); o.stop(t + dur + 0.02);
}
// a siren somewhere across town: a few seconds of the wail, faint and dull, off to one side
function farSiren() {
  const b = bufs.siren_wail;
  if (!b) { want('siren_wail'); return; }
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime, len = 5 + Math.random() * 4;
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 500;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 1.5); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f); f.connect(g);
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.random() * 1.4 - 0.7; g.connect(p); p.connect(ambBus); } else g.connect(ambBus);
  s.playbackRate.value = 0.94 + Math.random() * 0.1; s.start(t, MARGIN + Math.random() * 5); s.stop(t + len + 0.1);
}

// ---------- on foot ----------
// footsteps: concrete, grass, wood floors and porches, metal roofs and decks, gravel, puddles in the wet
const STEP = { concrete: ['step', 0.11], grass: ['stepsoft', 0.12], snow: ['stepsoft', 0.12], wood: ['step_wood', 0.11], metal: ['step_metal', 0.1], gravel: ['step_gravel', 0.11], dirt: ['step_gravel', 0.09], water: ['step_puddle', 0.11] };
export function footstep(kind, loud = 1) {
  if (!ac) return;
  const S = STEP[kind] || STEP.concrete;
  if (sample(S[0], S[1] * loud, { rate: kind === 'snow' ? 0.8 : 1 })) { if (kind === 'water') sample('step', 0.05 * loud); return; }
  const v = 0.08 * loud;
  if (kind === 'grass') burst(0.07, 900, v * 0.7);
  else if (kind === 'metal') { burst(0.04, 3500, v * 0.6); tone('square', 520 + Math.random() * 120, 0.05, v * 0.12); }
  else if (kind === 'wood') { burst(0.05, 1200, v * 0.7); tone('sine', 180 + Math.random() * 40, 0.06, v * 0.25); }
  else if (kind === 'water') burst(0.12, 1800, v * 0.9);
  else if (kind === 'snow') burst(0.09, 600, v * 0.8);
  else burst(0.035, 2600 + Math.random() * 600, v * 0.75);
}
// someone else's feet: another player, a cop or a passer-by near you (soundscape.js picks who)
export function footstepAt(kind, x, z, loud = 1, y) { const S = STEP[kind] || STEP.concrete; sample(S[0], S[1] * 0.9 * loud, { x, z, y, max: 28, rate: kind === 'snow' ? 0.8 : 1 }); }
// water: hitting it (big: a jump or a fall), a swimming stroke, bubbles, and a gasp for air when you come up
export function soundSplash(size = 1, dist = 0) { const v = (0.25 + 0.55 * size) * fall(dist); if (!sample('splash', v, { rate: 1.15 - size * 0.25 })) burst(0.35 + size * 0.3, 1500, v * 0.6); }
export function soundStroke(vol = 0.4) { if (!sample('swim', 0.18 * vol + 0.06)) burst(0.12, 1800, 0.05 * vol); }
export function soundBubble() { if (!sample('bubble', 0.22, { rate: 0.9 + Math.random() * 0.3 })) tone('sine', 500 + Math.random() * 400, 0.06, 0.04); }
export function soundGasp() {
  if (!ac) return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.4;
  f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.35);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  s.connect(f); f.connect(g); g.connect(out()); s.start(t); s.stop(t + 0.55);
}

// ---------- stingers, money, UI ----------
// WASTED: a heavy hit and a low boom with a falling, detuned chord over it
export function soundWasted() {
  if (!ac) return;
  sample('wasted_hit', 0.6, { bus: 'ui' });
  burst(1.6, 220, 0.7, uiBus);
  for (const [f, d] of [[196, 0], [233, 0.02], [147, 0.04]]) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + 0.05 + d;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 2.4);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    o.connect(lp); lp.connect(g); g.connect(uiBus); o.start(t); o.stop(t + 2.7);
  }
}
// a doorbell: ding-dong (someone at your door, or you ringing one)
export function soundDoorbell() { tone('sine', 784, 0.7, 0.14, 0, uiBus); tone('sine', 622, 0.9, 0.14, 0.42, uiBus); }
export function soundStunt() { [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, 0.18, 0.12, i * 0.08, uiBus)); }
// wanted level up: a dispatcher's radio squelch and a burst of chatter
export function soundWanted() {
  if (sample('chirp', 0.3, { bus: 'ui' })) { sample('chatter', 0.22, { bus: 'ui', t0: 0.25, dur: 1.6, offset: Math.random() * 1.5 }); return; }
  tone('sawtooth', 220, 0.25, 0.08, 0, uiBus); tone('sawtooth', 330, 0.25, 0.08, 0.12, uiBus);
}
export function soundGoal() { if (!sample('mission_pass', 0.5, { bus: 'ui', exact: true })) [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, 0.22, 0.13, i * 0.09, uiBus)); }
// a street job failed: two falling tones (synth on purpose: short, and it never clashes with the music)
export function soundFail() { if (!ac) return; tone('square', 330, 0.18, 0.05, 0, uiBus); tone('square', 247, 0.3, 0.05, 0.16, uiBus); tone('sine', 165, 0.42, 0.07, 0.16, uiBus); }
// lost the police: a lower dispatcher's chirp
export function soundClear() { if (!sample('chirp', 0.2, { bus: 'ui', rate: 0.8 })) tone('sine', 660, 0.12, 0.05, 0, uiBus); }
export function soundCash() { if (!sample('cash', 0.25, { bus: 'ui' })) { tone('square', 1318, 0.06, 0.06, 0, uiBus); tone('square', 1760, 0.08, 0.06, 0.06, uiBus); } }
export function soundWhoosh() { if (!sample('whoosh', 0.35, { bus: 'ui' })) { burst(0.32, 1400, 0.3, uiBus); burst(0.5, 400, 0.25, uiBus); } } // the spawn camera's cuts
export function soundClick() { soundUi('click'); }

// ---------- a few non-positional loops other modules drive (the e-bike's freewheel...) ----------
const selfLoops = new Map();
export function emitSelf(id, name, vol, rate = 1) {
  if (!ac) return;
  let v = selfLoops.get(id);
  if (!v) { if (vol <= 0.001) return; v = loopVoice(name); if (!v) return; selfLoops.set(id, v); }
  setV(v, vol, 0.08); v.s.playbackRate.setTargetAtTime(rate, ac.currentTime, 0.08);
}
export const hasLoop = (name) => !!bufs[name];
// a level meter on the final mix (after the limiter), for checking the balance from the console
let meterNode = null;
export function meter() {
  if (!ac) return null;
  graph();
  if (!meterNode) { meterNode = ac.createAnalyser(); meterNode.fftSize = 2048; clip.connect(meterNode); }
  const d = new Float32Array(meterNode.fftSize); meterNode.getFloatTimeDomainData(d);
  let pk = 0, s = 0; for (const x of d) { pk = Math.max(pk, Math.abs(x)); s += x * x; }
  return { peak: pk, rms: Math.sqrt(s / d.length) };
}
// a parachute opening: the rush of the canopy filling and the fabric snapping taut (x/z: someone else's, positional)
export function soundChute(x, z) {
  const pos = x !== undefined ? { x, z, max: 150 } : {};
  sample('whoosh', 0.55, { ...pos, rate: 0.55 });
  sample('whoosh', 0.45, { ...pos, rate: 1.3, t0: 0.45 });
  if (x === undefined) { band(0.5, 0.12, 320, 1.2, 0.5, 'lowpass'); band(0.52, 0.08, 1400, 2, 0.25); } // the snap
}
