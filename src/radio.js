// Car radio: four stations of real music streamed one track at a time from assets/music/radio/ (nothing downloads until
// you tune in): the hour-plus royalty-free mixes Dain supplied (2026-12-14: pop, lo-fi, country, hip-hop), cut into
// 3-minute parts. Getting in a car tunes a random station; turning it on or changing station starts at a random spot
// (shuffle). The sound goes through a car-speaker EQ.
// If a track can't load (offline, blocked), the old procedural music (original, made with WebAudio) plays instead.
import { audio, play } from './fx.js';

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
export function setDriveIn(on) { on = !!on; if (on === driveIn) return; driveIn = on; cur = null; step = 0; if (on && el) el.pause(); }
let master = null, eq = null, timer = 0, nextNote = 0, step = 0;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---------- the streamed music ----------
const T0 = Date.now() / 1000 - Math.random() * 3600; // the stations have been on air a while
const OFFSET = STATIONS.map(() => Math.random() * 1000);
let el = null, elSrc = null, cur = null, failed = new Set(), want = false, waitT = 0, wasIn = false;
// which track (and how far in) a station is playing right now
function onAir(i) {
  const st = STATIONS[i], total = st.tracks.reduce((s, t) => s + t[1], 0);
  let p = (Date.now() / 1000 - T0 + OFFSET[i]) % total;
  for (const t of st.tracks) { if (p < t[1]) return { file: t[0], at: p, len: t[1], title: t[2] }; p -= t[1]; }
  return { file: st.tracks[0][0], at: 0, len: st.tracks[0][1], title: st.tracks[0][2] };
}
// a random spot on the station's playlist (Dain, 2026-12-14): turning the radio on, getting in a car or changing station
// never starts from the same place twice
function shuffle(i) { const total = STATIONS[i].tracks.reduce((a, t) => a + t[1], 0); OFFSET[i] = Math.random() * total; cur = null; }
function tune(ac) {
  const i = radio.station, A = onAir(i);
  if (failed.has(A.file)) { cur = null; return; }
  if (!el) {
    el = new Audio(); el.preload = 'auto';
    el.addEventListener('ended', () => { // on to the next song (nudging the station's clock if it ran a little behind the file)
      if (cur) { const A2 = onAir(cur.station); if (A2.file === cur.file) OFFSET[cur.station] += A2.len - A2.at + 0.2; }
      cur = null; if (want) tune(ac);
    });
    el.addEventListener('error', () => { if (cur) failed.add(cur.file); cur = null; });
    try { elSrc = ac.createMediaElementSource(el); elSrc.connect(eq); } catch { elSrc = null; }
  }
  if (cur && cur.file === A.file && cur.station === i) { if (el.paused) el.play().catch(() => {}); return; }
  cur = { file: A.file, station: i, at: A.at, ok: false };
  el.src = `assets/music/radio/${A.file}.mp3`;
  waitT = 8;
  const seek = () => { el.removeEventListener('loadedmetadata', seek); if (cur && cur.file === A.file) { try { el.currentTime = Math.min(A.at, (el.duration || A.at + 1) - 1); } catch { /* not seekable yet */ } cur.ok = true; } if (want) el.play().catch(() => {}); };
  el.addEventListener('loadedmetadata', seek);
  el.load();
}
// a car stereo: no deep bass, rolled-off top, a little bump in the mids
function chain(ac, out) {
  master = ac.createGain(); master.gain.value = 0; master.connect(out);
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70;
  const mid = ac.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2500; mid.gain.value = 2; mid.Q.value = 0.8;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 12000;
  const g = ac.createGain(); g.gain.value = 0.62; // the tracks are mastered to -16 LUFS; this sits them under the engine
  hp.connect(mid); mid.connect(lp); lp.connect(g); g.connect(master);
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
  const st = driveIn ? DRIVEIN : STATIONS[radio.station];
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
export function updateRadio(inCar, dt = 1 / 60) {
  const { ac, out } = audio();
  if (!ac) return '';
  if (!master) chain(ac, out);
  // getting in a car tunes a random station, like hopping into someone else's ride (Dain, 2026-12-14)
  let hello = '';
  if (inCar && !wasIn) { radio.on = true; radio.station = Math.floor(Math.random() * STATIONS.length); if (want) { shuffle(radio.station); tune(ac); } hello = STATIONS[radio.station].name; }
  wasIn = inCar;
  const on = inCar && (radio.on || driveIn);
  master.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.3);
  if (driveIn) { if (el && !el.paused) el.pause(); cur = null; want = false; }
  else if (on && !want) { want = true; shuffle(radio.station); tune(ac); }
  if (!on && want) { want = false; setTimeout(() => { if (!want && el) el.pause(); }, 900); }
  // a track that won't start within a few seconds: fall back to the synth for now
  if (on && cur && !cur.ok && (waitT -= dt) <= 0) { failed.add(cur.file); cur = null; }
  if (on && !driveIn && !cur && !failed.has(onAir(radio.station).file)) tune(ac);
  const synth = on && !cur;
  if (synth && !timer) timer = setInterval(schedule, 100);
  if (!synth && timer) { clearInterval(timer); timer = 0; }
  return hello;
}
// Cycle stations: Tim FM -> Lo-Fi -> Country -> QC Beats -> off. Returns {name, sub}.
export function nextStation() {
  if (!radio.on) { radio.on = true; radio.station = 0; }
  else if (radio.station === STATIONS.length - 1) radio.on = false;
  else radio.station++;
  step = 0; if (radio.on) shuffle(radio.station);
  const { ac } = audio();
  play('radio_tune', 0.22, { dur: 0.35, offset: Math.random() * 1.0 }); // the dial's hiss between stations
  if (ac && master) { if (radio.on && want) tune(ac); else if (!radio.on && el) el.pause(); }
  return radio.on ? STATIONS[radio.station] : { name: 'Radio off', sub: '' };
}
export const currentStation = () => (driveIn ? DRIVEIN : radio.on ? STATIONS[radio.station] : { name: 'Radio off', sub: '' });
