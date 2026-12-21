// The beat engine behind Cornfield Loops (the phone's beat maker, src/web/sites/cornloops.js) and Spudify (the streaming
// site, src/web/sites/spudify.js): a 16-step, 8-track sequencer whose every sound is synthesized with WebAudio (no
// samples to download or credit). It plays through the game's UI bus (src/sound.js uiOut), so the master volume applies.
// A beat: { p: 32 hex digits (8 tracks x 16 steps, 4 digits a track, bit i = step i), bpm 60-180, k kit 0-4,
//   nt: [bass, synth 1, synth 2] semitones 0-23, sw swing 0-60 (% of a 16th the off-beats are pushed late) }.
// No DOM here: the pattern helpers also run in node.
import { audio, uiOut, unlockAudio } from './sound.js';

export const TRACKS = ['Kick', 'Snare', 'Clap', 'Hat', 'Perc', 'Bass', 'Synth 1', 'Synth 2'];
export const STEPS = 16;
export const BPM = [60, 180];
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// note n (0-23) of a track: bass from E1, the synths from G3
const BASS0 = 28, SYN0 = 55;
export const noteName = (track, n) => { const m = (track === 5 ? BASS0 : SYN0) + n; return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- kits: what each voice sounds like ----------
// kick: f0 -> f1 pitch drop over pd, decay dec, w wave; snare: tone, ndec noise decay, hp; hat: dec, hp; perc: kind;
// bass / syn: w wave, dec decay, f lowpass, glide (808 slide), det (detune cents of a second osc); lp: whole-kit lowpass;
// crackle: vinyl hiss level
export const KITS = [
  { name: 'Trap 563', kick: { f0: 160, f1: 46, pd: 0.09, dec: 0.75, w: 'sine', v: 1 }, snare: { tone: 210, ndec: 0.16, hp: 1800, v: 0.7 }, clap: { bp: 1300, v: 0.6 },
    hat: { dec: 0.035, hp: 8500, v: 0.32 }, perc: { kind: 'rim', v: 0.45 }, bass: { w: 'sine', dec: 0.55, f: 900, glide: 1, v: 0.95 }, syn: { w: 'sawtooth', dec: 0.35, f: 2600, det: 9, v: 0.22 } },
  { name: 'Boom Bap', kick: { f0: 120, f1: 52, pd: 0.05, dec: 0.32, w: 'sine', v: 1 }, snare: { tone: 185, ndec: 0.22, hp: 900, v: 0.8 }, clap: { bp: 1100, v: 0.55 },
    hat: { dec: 0.06, hp: 6500, v: 0.3 }, perc: { kind: 'block', v: 0.45 }, bass: { w: 'triangle', dec: 0.3, f: 700, v: 0.9 }, syn: { w: 'keys', dec: 0.6, f: 3000, v: 0.3 } },
  { name: 'Corn House', kick: { f0: 140, f1: 50, pd: 0.04, dec: 0.28, w: 'sine', v: 1 }, snare: { tone: 230, ndec: 0.12, hp: 1500, v: 0.6 }, clap: { bp: 1500, v: 0.75 },
    hat: { dec: 0.12, hp: 7500, v: 0.28 }, perc: { kind: 'cow', v: 0.3 }, bass: { w: 'sawtooth', dec: 0.2, f: 600, v: 0.55 }, syn: { w: 'square', dec: 0.18, f: 1800, det: 6, v: 0.18 } },
  { name: 'River Lo-Fi', kick: { f0: 110, f1: 48, pd: 0.06, dec: 0.35, w: 'sine', v: 0.9 }, snare: { tone: 170, ndec: 0.18, hp: 700, v: 0.55 }, clap: { bp: 900, v: 0.45 },
    hat: { dec: 0.05, hp: 4500, v: 0.22 }, perc: { kind: 'shaker', v: 0.35 }, bass: { w: 'sine', dec: 0.4, f: 500, v: 0.85 }, syn: { w: 'keys', dec: 0.9, f: 1600, v: 0.3 }, lp: 3200, crackle: 0.025 },
  { name: '8-Bit Barge', kick: { f0: 180, f1: 40, pd: 0.07, dec: 0.18, w: 'square', v: 0.55 }, snare: { tone: 300, ndec: 0.1, hp: 2500, v: 0.5, w: 'square' }, clap: { bp: 2000, v: 0.4 },
    hat: { dec: 0.025, hp: 9000, v: 0.25 }, perc: { kind: 'blip', v: 0.25 }, bass: { w: 'square', dec: 0.18, f: 1400, v: 0.3 }, syn: { w: 'square', dec: 0.14, f: 5000, v: 0.16 } },
];

// ---------- the pattern ----------
export const emptyGrid = () => new Array(TRACKS.length).fill(0);
export function encode(grid) { return grid.map((m) => (m & 0xffff).toString(16).padStart(4, '0')).join(''); }
export function decode(p) {
  const g = emptyGrid();
  if (typeof p !== 'string' || !/^[0-9a-f]{32}$/.test(p)) return g;
  for (let i = 0; i < TRACKS.length; i++) g[i] = parseInt(p.slice(i * 4, i * 4 + 4), 16);
  return g;
}
export const on = (grid, t, s) => !!(grid[t] & (1 << s));
export function clean(b) { // a beat as it may be stored / played (anything odd put back in range)
  const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);
  const nt = Array.isArray(b?.nt) ? b.nt : typeof b?.nt === 'string' ? [...b.nt].map((c) => parseInt(c, 36)) : [];
  return { p: /^[0-9a-f]{32}$/.test(b?.p) ? b.p : encode(emptyGrid()), bpm: int(b?.bpm, BPM[0], BPM[1], 100), k: int(b?.k, 0, KITS.length - 1, 0),
    nt: [0, 1, 2].map((i) => int(nt[i], 0, 23, [5, 12, 16][i])), sw: int(b?.sw, 0, 60, 0) };
}
export const ntCode = (nt) => nt.map((n) => n.toString(36)).join(''); // (3 characters 0-n, how the database keeps it)
// a fresh beat that already sounds like something
export function starter() {
  const g = emptyGrid(), set = (t, steps) => { for (const s of steps) g[t] |= 1 << s; };
  set(0, [0, 6, 10]); set(1, [4, 12]); set(3, [0, 2, 4, 6, 8, 10, 12, 14]); set(5, [0, 6, 10]); set(6, [0, 8]); set(7, [3, 11]);
  return { p: encode(g), bpm: 92, k: 1, nt: [5, 12, 16], sw: 18 };
}

// ---------- a whole track on the streaming site: 16 bars with a short arrangement ----------
export const SONG_BARS = 16;
// which tracks play in bar b (mask of 8 bits): two bars of intro (no kick / bass / snare), a breakdown in bar 13
export function barMask(b) { if (b < 2) return 0b11011000; if (b === 13) return 0b11100000 | 0b1000; return 0xff; }
export const stepSec = (bpm) => 60 / bpm / 4;
// a track is at most MAX_SONG seconds (Dain, 2026-12-21: "make songs a max of 3 minutes"; 16 bars run 21-64 s today)
export const MAX_SONG = 180;
export const songBars = (bpm) => Math.max(1, Math.min(SONG_BARS, Math.floor(MAX_SONG / (stepSec(bpm) * STEPS))));
export const songSec = (bpm) => stepSec(bpm) * STEPS * songBars(bpm);

// ---------- voices ----------
let A = null; // { ac, noise } while a player runs
function env(g, t, peak, dec, att = 0.002) {
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
}
function osc(ac, type, f, t, stop, dest) {
  const o = ac.createOscillator();
  if (type === 'keys') { // a soft electric piano: a sine with a little 2nd and 3rd harmonic
    const re = new Float32Array([0, 1, 0.35, 0.12, 0.05]), im = new Float32Array(re.length);
    o.setPeriodicWave(ac.createPeriodicWave(re, im));
  } else o.type = type;
  o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(stop); return o;
}
function noiseSrc(ac, t, dur, dest) {
  const s = ac.createBufferSource(); s.buffer = A.noise; s.connect(dest);
  s.start(t, Math.random() * 0.8, Math.min(1.4, dur + 0.05)); return s;
}
function filt(ac, type, f, q, dest) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; }
function gainTo(ac, dest) { const g = ac.createGain(); g.gain.value = 0; g.connect(dest); return g; }

export function hit(track, t, kit, nt, dest, vel = 1) {
  const ac = A.ac, K = KITS[kit] || KITS[0];
  if (track === 0) { const k = K.kick, g = gainTo(ac, dest); env(g, t, k.v * vel, k.dec); const o = osc(ac, k.w, k.f0, t, t + k.dec + 0.05, g); o.frequency.exponentialRampToValueAtTime(k.f1, t + k.pd); return; }
  if (track === 1) {
    const k = K.snare, g = gainTo(ac, dest); env(g, t, k.v * vel, k.ndec); noiseSrc(ac, t, k.ndec, filt(ac, 'highpass', k.hp, 0.7, g));
    const g2 = gainTo(ac, dest); env(g2, t, k.v * 0.6 * vel, 0.08); osc(ac, k.w || 'triangle', k.tone, t, t + 0.12, g2); return;
  }
  if (track === 2) {
    const k = K.clap, bp = filt(ac, 'bandpass', k.bp, 1.4, dest);
    for (const [d, dec, v] of [[0, 0.012, 1], [0.011, 0.012, 0.9], [0.022, 0.16, 0.85]]) { const g = gainTo(ac, bp); env(g, t + d, k.v * v * vel * 2.2, dec); noiseSrc(ac, t + d, dec, g); }
    return;
  }
  if (track === 3) { const k = K.hat, g = gainTo(ac, dest); env(g, t, k.v * vel, k.dec); noiseSrc(ac, t, k.dec, filt(ac, 'highpass', k.hp, 0.9, g)); return; }
  if (track === 4) {
    const k = K.perc, g = gainTo(ac, dest);
    if (k.kind === 'rim') { env(g, t, k.v * vel, 0.04); osc(ac, 'triangle', 1700, t, t + 0.06, g); }
    else if (k.kind === 'block') { env(g, t, k.v * vel, 0.07); const o = osc(ac, 'sine', 950, t, t + 0.1, g); o.frequency.exponentialRampToValueAtTime(780, t + 0.06); }
    else if (k.kind === 'cow') { env(g, t, k.v * vel, 0.22); const b = filt(ac, 'bandpass', 900, 2, g); osc(ac, 'square', 545, t, t + 0.25, b); osc(ac, 'square', 815, t, t + 0.25, b); }
    else if (k.kind === 'shaker') { env(g, t, k.v * vel, 0.06, 0.02); noiseSrc(ac, t, 0.09, filt(ac, 'bandpass', 5200, 1.2, g)); }
    else { env(g, t, k.v * vel, 0.05); const o = osc(ac, 'square', 1250, t, t + 0.07, g); o.frequency.setValueAtTime(1870, t + 0.025); }
    return;
  }
  // bass / synths: a pitched pluck through a lowpass that closes as it fades
  const bass = track === 5, k = bass ? K.bass : K.syn, n = nt[track - 5] | 0, f = mtof((bass ? BASS0 : SYN0) + n);
  const g = gainTo(ac, dest), lp = filt(ac, 'lowpass', k.f, 1.2, g);
  env(g, t, k.v * vel, k.dec, 0.004);
  lp.frequency.setValueAtTime(k.f * (bass ? 1 : 1.6), t); lp.frequency.exponentialRampToValueAtTime(Math.max(120, k.f * 0.35), t + k.dec);
  const o = osc(ac, k.w, k.glide ? f * 1.5 : f, t, t + k.dec + 0.05, lp);
  if (k.glide) o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  if (k.det) { const o2 = osc(ac, k.w, f, t, t + k.dec + 0.05, lp); o2.detune.value = k.det; }
  if (!bass && track === 7) { const o3 = osc(ac, k.w === 'keys' ? 'keys' : 'triangle', f * 2, t, t + k.dec * 0.6, lp); o3.detune.value = -4; } // (synth 2 a touch brighter: an octave on top)
}

// ---------- the player ----------
// one beat at a time (the studio and the streaming site share it)
let P = null; // { beat, grid, out, step, next, bar, song, timer, onStep, onEnd, started, tag, crackle }
export const playing = () => !!P;
export const playingTag = () => P?.tag ?? null;
export function ready() { unlockAudio(); const a = audio(); if (!a.ac) return null; if (a.ac.state === 'suspended') a.ac.resume().catch(() => {}); A = { ac: a.ac, noise: a.noise }; return A; }
// opts: { song: false loops one bar forever, true plays the 16-bar track once; onStep(step, bar); onEnd(); tag (who started it) }
export function play(beat, opts = {}) {
  stop();
  if (!ready()) return false;
  const ac = A.ac, b = clean(beat), K = KITS[b.k];
  const out = ac.createGain(); out.gain.value = 0.55;
  let into = out;
  if (K.lp) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = K.lp; lp.connect(out); into = lp; }
  out.connect(uiOut());
  P = { beat: b, grid: decode(b.p), out, into, step: 0, bar: 0, next: ac.currentTime + 0.06, song: !!opts.song, onStep: opts.onStep, onEnd: opts.onEnd, tag: opts.tag ?? null, started: ac.currentTime + 0.06, marks: [] };
  if (K.crackle) { const s = ac.createBufferSource(); s.buffer = A.noise; s.loop = true; const g = ac.createGain(); g.gain.value = K.crackle; const hp = filt(ac, 'highpass', 3000, 0.5, g); s.connect(hp); g.connect(out); s.start(); P.crackle = s; }
  P.timer = setInterval(pump, 25); pump();
  return true;
}
// change what's playing without restarting (the studio while you edit)
export function update(beat) {
  if (!P) return;
  const b = clean(beat), relp = KITS[b.k].lp !== KITS[P.beat.k].lp || !!KITS[b.k].crackle !== !!KITS[P.beat.k].crackle;
  if (relp) { const keep = { song: P.song, onStep: P.onStep, onEnd: P.onEnd, tag: P.tag }; play(b, keep); return; }
  P.beat = b; P.grid = decode(b.p);
}
export function stop() {
  if (!P) return;
  clearInterval(P.timer);
  const p = P; P = null;
  try { p.crackle?.stop(); } catch { /* already stopped */ }
  try { p.out.gain.setTargetAtTime(0, A.ac.currentTime, 0.03); setTimeout(() => { try { p.out.disconnect(); } catch { /* gone */ } }, 300); } catch { /* audio gone */ }
}
// seconds into the current play (the streaming site's progress bar)
export const position = () => (P ? Math.max(0, A.ac.currentTime - P.started) : 0);
function pump() {
  if (!P) return;
  const ac = A.ac, b = P.beat, sd = stepSec(b.bpm);
  if (ac.state !== 'running') { P.next = Math.max(P.next, ac.currentTime + 0.05); return; } // (tabbed out: the audio is suspended)
  while (P.next < ac.currentTime + 0.12) {
    if (P.song && P.bar >= songBars(P.beat.bpm)) { const end = P.onEnd; stop(); end?.(); return; }
    const s = P.step, t = P.next + (s % 2 ? (b.sw / 100) * sd * 0.5 : 0), mask = P.song ? barMask(P.bar) : 0xff;
    for (let tr = 0; tr < TRACKS.length; tr++) if ((mask & (1 << tr)) && on(P.grid, tr, s)) hit(tr, t, b.k, b.nt, P.into, s % 4 === 0 ? 1 : 0.85);
    P.marks.push([P.next, s, P.bar]);
    P.next += sd;
    if (++P.step >= STEPS) { P.step = 0; P.bar++; }
  }
  // tell the page which step is sounding now (for the playhead)
  while (P.marks.length && P.marks[0][0] <= ac.currentTime) { const [, s, bar] = P.marks.shift(); try { P.onStep?.(s, bar); } catch (e) { console.warn(e); } }
}
// one hit on its own (clicking a step on in the studio)
export function preview(track, beat) {
  if (P || !ready()) return;
  const b = clean(beat), g = A.ac.createGain(); g.gain.value = 0.55; g.connect(uiOut());
  hit(track, A.ac.currentTime + 0.01, b.k, b.nt, g);
  setTimeout(() => { try { g.disconnect(); } catch { /* gone */ } }, 1500);
}
