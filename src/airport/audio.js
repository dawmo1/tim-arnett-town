// What the airport sounds like: jet and propeller engines on everything that flies or taxis (the game's own CC0 loops,
// pitched and filtered by what each plane is doing), the roar of reverse thrust, the hall's murmur, the PA (a two-note
// chime and a voice you can't quite make out, both made with the synth) and the alarm bell. No new sound files.
import * as snd from '../sound.js';
import { live } from './traffic.js';

let C = null, paAt = 0, alarmT = 0, alarmP = null, bellAt = 0;
export function initAudio(ctx) { C = ctx; }

const E = {}; // how each phase runs: [vol, rate, low-pass]
E.final = [0.55, 0.92, 2600]; E.roll = [0.5, 0.8, 2200]; E.in = [0.32, 0.72, 3200]; E.gate = [0.12, 0.55, 1800]; E.push = [0.2, 0.6, 2200]; E.start = [0.28, 0.66, 2800]; E.out = [0.34, 0.74, 3200]; E.hold = [0.28, 0.68, 2800]; E.line = [0.36, 0.74, 3200]; E.takeoff = [1, 1.18, 9000]; E.climb = [0.95, 1.1, 5200];

function engines() {
  const L = snd.listenerPos(), near = [];
  for (const [n, e] of live) { if (e.dead || !e.o || (e.o.ph === 'gate' && !(e.o.eng > 0.02))) continue; near.push([Math.hypot(e.o.x - L.x, e.o.z - L.z), n, e]); }
  near.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(4, near.length); i++) {
    const [, n, e] = near[i], o = e.o, q = E[o.ph] || E.in, prop = e.f.k === 'c', v = { x: o.x, y: e.y, z: o.z, vx: Math.sin(o.h) * o.v, vz: Math.cos(o.h) * o.v };
    e.sv = (e.sv ?? q[0]) + (q[0] - (e.sv ?? q[0])) * 0.02; e.sr = (e.sr ?? q[1]) + (q[1] - (e.sr ?? q[1])) * 0.02;
    snd.emit('air' + n, prop ? 'eng_plane' : 'eng_jet', { ...v, vol: e.sv * (prop ? 0.8 : 1), rate: e.sr * (prop ? 0.8 : e.f.k === 'r' ? 1.12 : 0.96), cut: q[2], max: o.ph === 'takeoff' || o.ph === 'climb' ? 1500 : o.g ? 420 : 1100 });
    if (o.rev > 0.1 || o.ph === 'takeoff') snd.emit('airr' + n, 'roll_road', { ...v, vol: 0.7 * Math.max(o.rev || 0, o.ph === 'takeoff' ? 0.5 : 0), rate: 0.55, cut: 1500, max: 900 }); // (the low rumble under it)
  }
}

export function chime() { // bing-bong
  const { ac } = snd.audio(), out = snd.uiOut(); if (!ac || !out) return 0;
  const t = ac.currentTime; [[659, 0], [523, 0.42]].forEach(([f, d]) => { for (const [m, k] of [[1, 0.09], [2, 0.02], [3.01, 0.008]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(k, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.3 / m); o.connect(g); g.connect(out); o.start(t + d); o.stop(t + d + 1.4); } });
  return t + 1.5;
}
function voice(t) { // the announcement after it: syllables through two moving formants, dull and far off
  const { ac } = snd.audio(), out = snd.uiOut(); if (!ac || !t) return;
  const src = ac.createOscillator(), env = ac.createGain(), lp = ac.createBiquadFilter(), sum = ac.createGain(), F = [500, 1500].map((f, i) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 6 + i * 3; b.frequency.value = f; src.connect(b); b.connect(sum); return b; });
  src.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 1900; sum.connect(env); env.connect(lp); lp.connect(out); env.gain.setValueAtTime(0, t); let at = t; const words = 9 + Math.floor(Math.random() * 7), base = Math.random() < 0.5 ? 175 : 115;
  for (let w = 0; w < words; w++) { const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { const d = 0.11 + Math.random() * 0.09; src.frequency.setTargetAtTime(base * (1.1 - w / words * 0.22 + Math.random() * 0.12), at, 0.04); F[0].frequency.setTargetAtTime(320 + Math.random() * 480, at, 0.03); F[1].frequency.setTargetAtTime(950 + Math.random() * 1200, at, 0.03); env.gain.setTargetAtTime(0.11, at, 0.02); env.gain.setTargetAtTime(0.012, at + d * 0.7, 0.025); at += d; } env.gain.setTargetAtTime(0, at, 0.03); at += w % 5 === 4 ? 0.4 : 0.07; }
  src.start(t); src.stop(at + 0.3);
}
export function alarm(x, z, y) { alarmT = 22; alarmP = { x, z, y }; }
function bell(dt) { // the breach alarm: a hard two-tone, on and off
  if (alarmT <= 0) return; alarmT -= dt; const { ac } = snd.audio(), out = snd.uiOut(); if (!ac || !out || ac.currentTime < bellAt) return; const L = snd.listenerPos(), d = Math.hypot(alarmP.x - L.x, alarmP.z - L.z), k = Math.max(0, 1 - d / 170) * 0.05, t = ac.currentTime; bellAt = t + 0.5; if (k < 0.002) return;
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'square'; o.frequency.setValueAtTime(860, t); o.frequency.setValueAtTime(1080, t + 0.19); f.type = 'lowpass'; f.frequency.value = 2600; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.01); g.gain.setValueAtTime(k, t + 0.36); g.gain.linearRampToValueAtTime(0, t + 0.4); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.42);
}
export function updateAudio(dt) {
  const { ac } = snd.audio(); if (!ac) return; engines(); bell(dt);
  const R = C.room(); if (!R?.airport) { paAt = 0; return; }
  const me = C.me(); snd.emit('ap-hall', 'amb_crowd', { x: me.x, y: me.y, z: me.z, vol: 0.4, max: 60, cut: 5200 });
  const now = performance.now(); if (!paAt) paAt = now + 9000 + Math.random() * 9000; else if (now > paAt && alarmT <= 0) { paAt = now + 38000 + Math.random() * 45000; voice(chime()); }
}
