// Car radio: five stations of real music streamed one track at a time from assets/music/radio/ (nothing downloads until
// you tune in): FreePD (CC0) tracks, and on Gator Country and QC Beats 563 the hour-long royalty-free mixes Dain supplied
// (2026-12-14), cut into 3-minute parts. Turning the radio on, getting in a car or changing station starts the station
// at a random spot (shuffle). The sound goes through a car-speaker EQ.
// The Illinois-side rock station also has a DJ: local news and jokes between songs (shown as text).
// If a track can't load (offline, blocked), the old procedural music (original, made with WebAudio) plays instead.
import { audio, play } from './fx.js';

const STATIONS = [
  { name: 'Tim FM', sub: 'River pop', tracks: [['timfm_1', 180.0, 'City Sunshine'], ['timfm_2', 165.0, 'Funshine'], ['timfm_3', 148.0, 'Feel Good Feel']],
    bpm: 116, wave: 'square', bassWave: 'triangle', prog: [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]], root: 60, hat: 0.5, density: 0.7 },
  { name: 'Bayside Lo-Fi', sub: 'Chill beats', tracks: [['lofi_1', 180.0, 'Study and Relax'], ['lofi_2', 148.2, 'Chill Beat'], ['lofi_3', 177.7, 'Urban Soft Groove']],
    bpm: 78, wave: 'triangle', bassWave: 'sine', prog: [[2, 5, 9], [7, 11, 2], [0, 4, 7], [9, 0, 4]], root: 57, hat: 0.3, density: 0.45, swing: 0.12 },
  { name: 'Gator Country', sub: 'Boot-stompin\' hits', tracks: [['country_1', 180.0, 'Part 1'], ['country_2', 180.0, 'Part 2'], ['country_3', 179.9, 'Part 3'], ['country_4', 180.0, 'Part 4'], ['country_5', 180.0, 'Part 5'], ['country_6', 179.9, 'Part 6'], ['country_7', 180.0, 'Part 7'], ['country_8', 179.9, 'Part 8'], ['country_9', 180.0, 'Part 9'], ['country_10', 180.0, 'Part 10'], ['country_11', 179.9, 'Part 11'], ['country_12', 180.0, 'Part 12'], ['country_13', 180.0, 'Part 13'], ['country_14', 179.9, 'Part 14'], ['country_15', 180.0, 'Part 15'], ['country_16', 179.9, 'Part 16'], ['country_17', 180.0, 'Part 17'], ['country_18', 180.0, 'Part 18'], ['country_19', 179.9, 'Part 19'], ['country_20', 180.0, 'Part 20'], ['country_21', 164.4, 'Part 21']],
    bpm: 104, wave: 'sawtooth', bassWave: 'triangle', prog: [[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]], root: 55, hat: 0.4, density: 0.6 },
  { name: 'QC Beats 563', sub: 'Quad City hip-hop', tracks: [['beats_1', 180.0, 'Part 1'], ['beats_2', 180.0, 'Part 2'], ['beats_3', 179.9, 'Part 3'], ['beats_4', 180.0, 'Part 4'], ['beats_5', 180.0, 'Part 5'], ['beats_6', 179.9, 'Part 6'], ['beats_7', 180.0, 'Part 7'], ['beats_8', 179.9, 'Part 8'], ['beats_9', 180.0, 'Part 9'], ['beats_10', 180.0, 'Part 10'], ['beats_11', 179.9, 'Part 11'], ['beats_12', 180.0, 'Part 12'], ['beats_13', 180.0, 'Part 13'], ['beats_14', 179.9, 'Part 14'], ['beats_15', 180.0, 'Part 15'], ['beats_16', 179.9, 'Part 16'], ['beats_17', 180.0, 'Part 17'], ['beats_18', 180.0, 'Part 18'], ['beats_19', 179.9, 'Part 19'], ['beats_20', 180.0, 'Part 20'], ['beats_21', 139.1, 'Part 21']],
    bpm: 90, wave: 'square', bassWave: 'sine', prog: [[0, 3, 7], [8, 0, 3], [5, 8, 0], [7, 10, 2]], root: 50, hat: 0.7, density: 0.35, swing: 0.08 },
  { name: '97.3 The Other Side', sub: 'Illinois-side rock, news & nonsense', tracks: [['rock_2', 180.0, 'Limit 70'], ['rock_3', 180.0, 'Rebel'], ['rock_4', 180.0, 'Careless Riot'], ['rock_5', 93.7, 'Uberpunch']],
    bpm: 122, wave: 'sawtooth', bassWave: 'square', prog: [[0, 4, 7], [10, 2, 5], [5, 9, 0], [7, 11, 2]], root: 52, hat: 0.6, density: 0.55, talk: true },
];
// made-up local news and jokes for The Other Side (Rock Island, Moline, East Moline, Silvis, Milan, Geneseo...)
const TALK = [
  "This is 97.3 The Other Side, broadcasting from the side of the river with the better sunsets. Fight us, Davenport.",
  'Traffic: the I-74 bridge is open, both arches are still standing, and yes, they still light up purple for no reason.',
  'Moline news: John Deere unveils a tractor so big it now has its own zip code.',
  'Rock Island: The District reports a record night. Police report a record number of people asking where they parked.',
  'East Moline residents remind everyone it is "East Moline", not "Moline but further". Noted.',
  'Silvis: the rail yard reports 400 freight cars came through today. Locals report 400 horn blasts at 3 a.m.',
  'Geneseo is holding its annual "we are not in the Quad Cities" festival. Attendance: everyone from the Quad Cities.',
  'The Channel Cat is running. Ten minutes across the Mississippi, two hours to decide which side has better pizza.',
  "Lock and Dam 15 update: a barge went through. Then another barge. That's the whole update. Back to the music.",
  "Weather: humid. Tomorrow: humid. The weekend: Mississippi-level humid. Bring a towel and a fan and a second fan.",
  'Coal Valley: the zoo says a goat escaped and was found at a bar on John Deere Road. It had a tab.',
  'Milan reminds drivers it is pronounced MY-lun. Italy has been notified.',
  'Port Byron news: someone saw a bald eagle. Then everyone saw a bald eagle. Port Byron is now 40 percent eagle photographers.',
  'Breaking: a Davenport man crossed the Centennial Bridge into Rock Island and immediately asked where the Iowa side was.',
  'Colona: population steady, Rock River steady, corn absolutely thriving.',
  'Coming up after the break: forty minutes of guitar solos and a man named Dale reading the grain prices.',
  'Reminder: Quad City taco pizza is a food group. Your doctor disagrees. Your doctor is wrong.',
  'Sports: the River Bandits won. Or lost. Either way, the Ferris wheel was nice.',
];
let talkT = 25, talkI = Math.floor(Math.random() * TALK.length);
export const radio = { station: 0, on: true };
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
  if (!ac || !master || cur) return; // a real track is playing
  const st = STATIONS[radio.station];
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

// Call every frame: plays while you're in a car with the radio on. Returns a DJ line now and then (talk stations), else ''.
export function updateRadio(inCar, dt = 1 / 60) {
  const { ac, out } = audio();
  if (!ac) return '';
  if (!master) chain(ac, out);
  // getting in a car tunes a random station, like hopping into someone else's ride (Dain, 2026-12-14)
  let hello = '';
  if (inCar && !wasIn) { radio.on = true; radio.station = Math.floor(Math.random() * STATIONS.length); if (want) { shuffle(radio.station); tune(ac); } hello = STATIONS[radio.station].name; }
  wasIn = inCar;
  const on = inCar && radio.on;
  master.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.3);
  if (on && !want) { want = true; shuffle(radio.station); tune(ac); }
  if (!on && want) { want = false; setTimeout(() => { if (!want && el) el.pause(); }, 900); }
  // a track that won't start within a few seconds: fall back to the synth for now
  if (on && cur && !cur.ok && (waitT -= dt) <= 0) { failed.add(cur.file); cur = null; }
  if (on && !cur && !failed.has(onAir(radio.station).file)) tune(ac);
  const synth = on && !cur;
  if (synth && !timer) timer = setInterval(schedule, 100);
  if (!synth && timer) { clearInterval(timer); timer = 0; }
  if (hello) return hello;
  if (on && STATIONS[radio.station].talk && (talkT -= dt) <= 0) { talkT = 40 + Math.random() * 30; talkI = (talkI + 1 + Math.floor(Math.random() * 3)) % TALK.length; return TALK[talkI]; }
  return '';
}
// Cycle stations: Tim FM -> Lo-Fi -> Country -> QC Beats -> The Other Side -> off. Returns {name, sub}.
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
export const currentStation = () => (radio.on ? STATIONS[radio.station] : { name: 'Radio off', sub: '' });
