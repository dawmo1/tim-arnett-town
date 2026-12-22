// Car radio: four stations of real music streamed one track at a time from assets/music/radio/ (nothing downloads until
// you tune in): the hour-plus royalty-free mixes Dain supplied (2026-12-14: pop, lo-fi, country, hip-hop), cut into
// 3-minute parts. Getting in a car tunes a random station; turning it on or changing station starts at a random spot
// (shuffle). The sound goes through a car-speaker EQ.
// If a track can't load (offline, blocked), the old procedural music (original, made with WebAudio) plays instead.
import { audio, play, radioOut } from './fx.js';
import { listenerPos } from './sound.js';

const STATIONS = [
  { name: 'Tim FM', sub: 'Non-stop pop', tracks: [['timfm_1', 180.0, 'Part 1'], ['timfm_2', 180.0, 'Part 2'], ['timfm_3', 179.9, 'Part 3'], ['timfm_4', 180.0, 'Part 4'], ['timfm_5', 180.0, 'Part 5'], ['timfm_6', 179.9, 'Part 6'], ['timfm_7', 180.0, 'Part 7'], ['timfm_8', 179.9, 'Part 8'], ['timfm_9', 180.0, 'Part 9'], ['timfm_10', 180.0, 'Part 10'], ['timfm_11', 179.9, 'Part 11'], ['timfm_12', 180.0, 'Part 12'], ['timfm_13', 180.0, 'Part 13'], ['timfm_14', 179.9, 'Part 14'], ['timfm_15', 180.0, 'Part 15'], ['timfm_16', 179.9, 'Part 16'], ['timfm_17', 180.0, 'Part 17'], ['timfm_18', 180.0, 'Part 18'], ['timfm_19', 179.9, 'Part 19'], ['timfm_20', 180.0, 'Part 20'], ['timfm_21', 180.0, 'Part 21'], ['timfm_22', 18.6, 'Part 22']],
    bpm: 116, wave: 'square', bassWave: 'triangle', prog: [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]], root: 60, hat: 0.5, density: 0.7 },
  { name: 'Bayside Lo-Fi', sub: 'Chill beats', tracks: [['lofi_1', 180.0, 'Part 1'], ['lofi_2', 180.0, 'Part 2'], ['lofi_3', 179.9, 'Part 3'], ['lofi_4', 180.0, 'Part 4'], ['lofi_5', 180.0, 'Part 5'], ['lofi_6', 179.9, 'Part 6'], ['lofi_7', 180.0, 'Part 7'], ['lofi_8', 179.9, 'Part 8'], ['lofi_9', 180.0, 'Part 9'], ['lofi_10', 180.0, 'Part 10'], ['lofi_11', 179.9, 'Part 11'], ['lofi_12', 180.0, 'Part 12'], ['lofi_13', 180.0, 'Part 13'], ['lofi_14', 179.9, 'Part 14'], ['lofi_15', 180.0, 'Part 15'], ['lofi_16', 179.9, 'Part 16'], ['lofi_17', 180.0, 'Part 17'], ['lofi_18', 180.0, 'Part 18'], ['lofi_19', 179.9, 'Part 19'], ['lofi_20', 180.0, 'Part 20'], ['lofi_21', 180.0, 'Part 21'], ['lofi_22', 179.9, 'Part 22'], ['lofi_23', 180.0, 'Part 23'], ['lofi_24', 179.9, 'Part 24'], ['lofi_25', 180.0, 'Part 25'], ['lofi_26', 180.0, 'Part 26'], ['lofi_27', 179.9, 'Part 27'], ['lofi_28', 180.0, 'Part 28'], ['lofi_29', 180.0, 'Part 29'], ['lofi_30', 179.9, 'Part 30'], ['lofi_31', 180.0, 'Part 31'], ['lofi_32', 179.9, 'Part 32'], ['lofi_33', 180.0, 'Part 33'], ['lofi_34', 120.0, 'Part 34']],
    bpm: 78, wave: 'triangle', bassWave: 'sine', prog: [[2, 5, 9], [7, 11, 2], [0, 4, 7], [9, 0, 4]], root: 57, hat: 0.3, density: 0.45, swing: 0.12 },
  { name: 'Gator Country', sub: 'Boot-stompin\' hits', tracks: [['country_1', 180.0, 'Part 1'], ['country_2', 180.0, 'Part 2'], ['country_3', 179.9, 'Part 3'], ['country_4', 180.0, 'Part 4'], ['country_5', 180.0, 'Part 5'], ['country_6', 179.9, 'Part 6'], ['country_7', 180.0, 'Part 7'], ['country_8', 179.9, 'Part 8'], ['country_9', 180.0, 'Part 9'], ['country_10', 180.0, 'Part 10'], ['country_11', 179.9, 'Part 11'], ['country_12', 180.0, 'Part 12'], ['country_13', 180.0, 'Part 13'], ['country_14', 179.9, 'Part 14'], ['country_15', 180.0, 'Part 15'], ['country_16', 179.9, 'Part 16'], ['country_17', 180.0, 'Part 17'], ['country_18', 180.0, 'Part 18'], ['country_19', 179.9, 'Part 19'], ['country_20', 180.0, 'Part 20'], ['country_21', 164.4, 'Part 21']],
    bpm: 104, wave: 'sawtooth', bassWave: 'triangle', prog: [[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]], root: 55, hat: 0.4, density: 0.6 },
  { name: 'QC Beats 563', sub: 'Quad City hip-hop', tracks: [['beats_1', 180.0, 'Part 1'], ['beats_2', 180.0, 'Part 2'], ['beats_3', 179.9, 'Part 3'], ['beats_4', 180.0, 'Part 4'], ['beats_5', 180.0, 'Part 5'], ['beats_6', 179.9, 'Part 6'], ['beats_7', 180.0, 'Part 7'], ['beats_8', 179.9, 'Part 8'], ['beats_9', 180.0, 'Part 9'], ['beats_10', 180.0, 'Part 10'], ['beats_11', 179.9, 'Part 11'], ['beats_12', 180.0, 'Part 12'], ['beats_13', 180.0, 'Part 13'], ['beats_14', 179.9, 'Part 14'], ['beats_15', 180.0, 'Part 15'], ['beats_16', 179.9, 'Part 16'], ['beats_17', 180.0, 'Part 17'], ['beats_18', 180.0, 'Part 18'], ['beats_19', 179.9, 'Part 19'], ['beats_20', 180.0, 'Part 20'], ['beats_21', 139.1, 'Part 21']],
    bpm: 90, wave: 'square', bassWave: 'sine', prog: [[0, 3, 7], [8, 0, 3], [5, 8, 0], [7, 10, 2]], root: 50, hat: 0.7, density: 0.35, swing: 0.08 },
];
export const radio = { station: 0, on: true };
// the drive-in's FM (src/activities/drivein.js): parked facing the screen, the radio plays the movie's score, made
// here with the same synth as the fallback (original, nothing recorded); setDriveIn(false) gives the stations back
const DRIVEIN = { name: 'Drive-in 88.7', sub: "Tonight's feature", bpm: 66, wave: 'sine', bassWave: 'sine', prog: [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]], root: 62, hat: 0.08, density: 0.3, swing: 0.1 };
let driveIn = false;
export function setDriveIn(on) { on = !!on; if (on === driveIn) return; if (on) leave(); driveIn = on; cur = null; step = 0; if (on && el) el.pause(); }
let master = null, eq = null, tone = null, offByPlayer = false, timer = 0, nextNote = 0, step = 0;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---------- the streamed music ----------
const T0 = Date.now() / 1000 - Math.random() * 3600; // the stations have been on air a while
const OFFSET = STATIONS.map(() => Math.random() * 1000);
// two decks: the next part is loaded on the other one a little before the end, so a station never drops out between parts
let deck = 0, ahead = null;
const decks = [null, null];
// a bar's jukebox plays one station, always the same in that bar (radio.js picks it from the bar's spot)
let juke = null, jukeSt = 0;
const bad = (f) => performance.now() - (failed.get(f) ?? -1e9) < 25000; // (a part that wouldn't load is tried again after a while: a slow moment used to lose it for good, so the station jumped on)
const station = () => (juke ? jukeSt : radio.station);
let el = null, cur = null, failed = new Map(), want = false, waitT = 0, wasIn = false;
// which track (and how far in) a station is playing right now
function onAir(i) {
  const st = STATIONS[i], total = st.tracks.reduce((s, t) => s + t[1], 0);
  let p = (Date.now() / 1000 - T0 + OFFSET[i]) % total;
  for (const t of st.tracks) { if (p < t[1]) return { file: t[0], at: p, len: t[1], title: t[2] }; p -= t[1]; }
  return { file: st.tracks[0][0], at: 0, len: st.tracks[0][1], title: st.tracks[0][2] };
}
// A station starts at a random spot the first time it's tuned in (Dain, 2026-12-14); after that it waits where you left it
// (Dain, 2026-12-22: "when i get off a radio station then go back make it keep playing that same song"): HOLD is that spot,
// in seconds along its playlist. leave() before the station changes or the radio goes quiet, resume() as it comes back.
const HOLD = STATIONS.map(() => null), lengthOf = (i) => STATIONS[i].tracks.reduce((a, t) => a + t[1], 0);
function leave() {
  if (!cur || HOLD[cur.station] === undefined) return;
  let p = 0; for (const t of STATIONS[cur.station].tracks) { if (t[0] === cur.file) { p += Math.min(cur.ok && el ? el.currentTime : cur.at, t[1] - 1); break; } p += t[1]; }
  HOLD[cur.station] = p;
}
function resume(i) {
  const p = HOLD[i] ?? Math.random() * lengthOf(i), total = lengthOf(i);
  OFFSET[i] = (((p - (Date.now() / 1000 - T0)) % total) + total) % total;
  if (cur && cur.station !== i) cur = null;
}
function makeDeck(ac, k) {
  const e = new Audio(); e.preload = 'auto';
  e.addEventListener('ended', () => { // on to the next song (nudging the station's clock if it ran a little behind the file)
    if (e !== el) return;
    step1();
    if (want) tune(ac);
  });
  e.addEventListener('error', () => { if (e === el) { if (cur) failed.set(cur.file, performance.now()); cur = null; } else ahead = null; });
  try { ac.createMediaElementSource(e).connect(eq); } catch { /* no routing: it plays straight out */ }
  return (decks[k] = e);
}
function step1() { if (cur) { const A2 = onAir(cur.station); if (A2.file === cur.file) OFFSET[cur.station] += A2.len - A2.at + 0.02; } cur = null; }
// the part after this one: loaded 12 s early on the other deck, started the moment this one runs out
function handOver(ac) {
  if (!cur || !cur.ok || !el || !el.duration) return;
  const left = el.duration - el.currentTime;
  if (left > 12 || left < 0) return;
  const T = STATIONS[cur.station].tracks, n = T[(T.findIndex((t) => t[0] === cur.file) + 1) % T.length][0];
  if (!ahead || ahead.file !== n) { if (bad(n)) return; const e = decks[1 - deck] || makeDeck(ac, 1 - deck); ahead = { file: n, e }; e.src = `assets/music/radio/${n}.mp3`; e.load(); return; }
  if (left < 0.045 && ahead.e.readyState >= 3) {
    const st = cur.station, old = el; step1();
    deck = 1 - deck; el = ahead.e; ahead = null; cur = { file: n, station: st, at: 0, ok: true };
    el.play().catch(() => {}); setTimeout(() => { if (old !== el) old.pause(); }, 80);
  }
}
function tune(ac) {
  const i = station(), A = onAir(i);
  if (bad(A.file)) { cur = null; return; }
  if (!el) el = makeDeck(ac, deck);
  if (cur && cur.file === A.file && cur.station === i) { if (el.paused) el.play().catch(() => {}); return; }
  cur = { file: A.file, station: i, at: A.at, ok: false };
  const e = el;
  e.src = `assets/music/radio/${A.file}.mp3`;
  waitT = 15;
  const seek = () => { e.removeEventListener('loadedmetadata', seek); if (cur && cur.file === A.file) { try { e.currentTime = Math.min(A.at, (e.duration || A.at + 1) - 1); } catch { /* not seekable yet */ } cur.ok = true; } if (want) e.play().catch(() => {}); };
  e.addEventListener('loadedmetadata', seek);
  e.load();
}
// a car stereo: no deep bass, rolled-off top, a little bump in the mids
function chain(ac, out) {
  master = ac.createGain(); master.gain.value = 0; master.connect(out);
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70;
  const mid = ac.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2500; mid.gain.value = 2; mid.Q.value = 0.8;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 12000;
  const g = ac.createGain(); g.gain.value = 0.62; // the tracks are mastered to -16 LUFS; this sits them under the engine
  tone = lp; hp.connect(mid); mid.connect(lp); lp.connect(g); g.connect(master);
  eq = hp;
}

// ---------- the procedural fallback ----------
function note(ac, t, freq, dur, type, vol) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function hit(ac, noise, t, dur, freq, vol, type = 'highpass') {
  const s = ac.createBufferSource(); s.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}
function kick(ac, t, vol) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.22);
}
function schedule() {
  const { ac, noise } = audio();
  if (!ac || !master || (cur && !driveIn)) return; // a real track is playing
  const st = driveIn ? DRIVEIN : STATIONS[station()];
  const eighth = 60 / st.bpm / 2;
  if (nextNote < ac.currentTime) nextNote = ac.currentTime + 0.05;
  while (nextNote < ac.currentTime + 0.35) {
    const t = nextNote + (step % 2 && st.swing ? st.swing * eighth : 0);
    const bar = Math.floor(step / 8) % st.prog.length, beat = step % 8, chord = st.prog[bar];
    if (beat % 4 === 0) kick(ac, t, 0.5);
    if (beat % 4 === 2) hit(ac, noise, t, 0.12, 1500, 0.22, 'bandpass');
    if (Math.random() < st.hat) hit(ac, noise, t, 0.04, 7000, 0.07);
    if (beat % 2 === 0) note(ac, t, midi(st.root - 24 + chord[0]), eighth * 1.8, st.bassWave, 0.18);
    if (beat === 0) for (const n of chord) note(ac, t, midi(st.root + n), eighth * 7, 'sine', 0.035);
    if (Math.random() < st.density) note(ac, t, midi(st.root + 12 + chord[Math.floor(Math.random() * 3)] + (Math.random() < 0.2 ? 12 : 0)), eighth * 0.9, st.wave, 0.04);
    nextNote += eighth; step++;
  }
}

// Call every frame: plays while you're in a car with the radio on. Returns the station's name as you get in, else ''.
// jk: { x, z } = the jukebox of the bar you're in: its station, from over there, through a box in the corner
// car: which vehicle it is (its id): back into the same one, the radio is as you left it
let lastCar = null;
export function updateRadio(inCar, dt = 1 / 60, jk = null, car = null) {
  const { ac } = audio();
  if (!ac) return '';
  if (!master) chain(ac, radioOut());
  if (inCar) jk = null;
  if (!jk !== !juke) { juke = jk; if (jk) jukeSt = Math.abs(Math.round(jk.x * 7 + jk.z * 13)) % STATIONS.length; if (want) { want = false; leave(); if (el) el.pause(); } cur = null; ahead = null; } else juke = jk;
  // getting in a car tunes a random station, like hopping into someone else's ride (Dain, 2026-12-14)
  let hello = '';
  if (inCar && !wasIn && !offByPlayer) { radio.on = true; // (switched off by the player: it stays off until they switch it on again)
    if (car === null || car !== lastCar) { leave(); radio.station = Math.floor(Math.random() * STATIONS.length); if (want) { resume(radio.station); tune(ac); } hello = STATIONS[radio.station].name; } }
  if (inCar) lastCar = car;
  wasIn = inCar;
  const on = (inCar && (radio.on || driveIn)) || !!juke;
  let lvl = 0.55, top = 12000;
  if (juke) { const L = listenerPos(), d = Math.hypot(juke.x - L.x, juke.z - L.z); lvl = 0.95 / (1 + d * 0.11); top = Math.max(1500, 5200 - d * 260); }
  tone.frequency.setTargetAtTime(top, ac.currentTime, 0.2);
  master.gain.setTargetAtTime(on ? lvl : 0, ac.currentTime, 0.3);
  if (on && want) handOver(ac);
  if (driveIn) { if (el && !el.paused) el.pause(); cur = null; want = false; }
  else if (on && !want) { want = true; resume(station()); tune(ac); }
  if (!on && want) { want = false; leave(); setTimeout(() => { if (!want && el) el.pause(); }, 900); }
  // a track that won't start within a few seconds: fall back to the synth for now
  if (on && cur && !cur.ok && (waitT -= dt) <= 0) { failed.set(cur.file, performance.now()); cur = null; }
  if (on && !driveIn && !cur && !bad(onAir(station()).file)) tune(ac);
  const synth = on && !cur;
  if (synth && !timer) timer = setInterval(schedule, 100);
  if (!synth && timer) { clearInterval(timer); timer = 0; }
  return hello;
}
// Cycle stations: Tim FM -> Lo-Fi -> Country -> QC Beats -> off. Returns {name, sub}.
export function nextStation() {
  return setStation(!radio.on ? 0 : radio.station === STATIONS.length - 1 ? -1 : radio.station + 1);
}
// the radio wheel's list, and picking from it: i = a station, -1 = off
export const listStations = () => STATIONS.map((s, i) => ({ name: s.name, sub: s.sub, title: radio.on && cur && cur.station === i ? onAir(i).title : '' }));
export function setStation(i) {
  if (i < 0 ? !radio.on : radio.on && i === radio.station) return currentStation(); // (already on)
  leave(); radio.on = i >= 0; if (radio.on) radio.station = i;
  offByPlayer = !radio.on; ahead = null;
  step = 0; if (radio.on) resume(radio.station);
  const { ac } = audio();
  play('radio_tune', 0.22, { dur: 0.35, offset: Math.random() * 1.0 }); // the dial's hiss between stations
  if (ac && master) { if (radio.on && want) tune(ac); else if (!radio.on && el) el.pause(); }
  return radio.on ? STATIONS[radio.station] : { name: 'Radio off', sub: '' };
}
export const currentStation = () => (driveIn ? DRIVEIN : radio.on ? STATIONS[radio.station] : { name: 'Radio off', sub: '' });
