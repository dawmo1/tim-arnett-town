// The TBK's fieldhouse (Dain, 2026-12-23: "actually let people play sports in the TBK"): a soccer pitch, eight basketball
// courts and four sand volleyball courts, played in the world with your own character.
//   Free play: a ball on the pitch and one on every court. They're shared: whoever plays one tells the others in the hall
//   (a 'ball' event: where it is and how it moves; k 'm' rolling or flying, 'h' in their hands), and every game rolls it on
//   by the same rules, so friends can kick about or play a game together.
//   Against the clock or the house: a 60-second shootout (E at a stand by the first four courts), five penalties against a
//   keeper, volleyball to seven against a local. Small prizes, capped by the day (prize.js).
// Map metres throughout; heights are over the hall's floor (S.y).
import * as THREE from 'three';
import { STORY } from '../story/mode.js';
import * as interior from '../interiors.js';
import { Fit } from '../fit.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addScripted, dropScripted, say } from '../npc.js';
import { tone, hiss } from '../minigames/core.js';
import { canvasTex } from './kit.js';
import { G, AT, PITCH, CZ, GOALS, GW, GH, GD, COURTS, RIM, RING, HOOPS, SAND, SW, SD, NET, STANDS, SPOT, KIND, still, step, arcTo } from './ballphys.js';
import { best, record } from './prize.js';

const PI = Math.PI, OWNER = 'act-tbk';
let C = null, B = null, payOut = null, S = null, hud = null, netMat = null;
const balls = new Map(); // id -> ball
let mine = null, charge = null, game = null, seen = new Set(), flashT = 0;
export function init(ctx, pay) { if (STORY) return; C = ctx; B = ctx.ball; payOut = pay; }
export const playing = () => !!game;
export const state = () => ({ S, balls, mine, game, charge }); // (tests)
const inHall = (x, z, m = 0) => x > 9369 - m && x < 9544 + m && z > -7749 - m && z < -7630.6 + m;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------- the balls ----------
const newBall = (id, kind, x, z) => ({ id, kind, K: KIND[kind], x, y: KIND[kind].R, z, vx: 0, vy: 0, vz: 0, home: [x, z], o: null, touch: 0, by: null, in: null, goal: null, spin: 0, hits: [] });
function makeBalls() {
  balls.clear(); balls.set('soc', newBall('soc', 'soc', (PITCH.x0 + 9460) / 2, CZ));
  COURTS.forEach((c, i) => balls.set('b' + i, newBall('b' + i, 'bb', c.x, c.z)));
}
// ---------- sounds ----------
function noises(b) {
  for (const [n, v] of b.hits) {
    const o = { x: b.x, z: b.z }; if (C.me() && Math.hypot(C.me().x - b.x, C.me().z - b.z) > 45) continue; const q = v / (1 + Math.hypot(C.me().x - b.x, C.me().z - b.z) / 9);
    if (n === 'floor') { tone(b.kind === 'bb' ? 96 : 130, 0.09, { type: 'sine', vol: 0.32 * q, slide: -40 }); hiss(0.03, { vol: 0.08 * q, freq: 900 }); }
    else if (n === 'rim' || n === 'post') { tone(n === 'rim' ? 410 : 640, 0.16, { type: 'triangle', vol: 0.12 * q }); tone(n === 'rim' ? 1130 : 1720, 0.09, { type: 'sine', vol: 0.05 * q }); }
    else if (n === 'board' || n === 'wall') { tone(180, 0.08, { type: 'square', vol: 0.05 * q, slide: -60 }); hiss(0.05, { vol: 0.1 * q, freq: 600 }); }
    else if (n === 'in') hiss(0.24, { vol: 0.16 * q, freq: 2800 }); else if (n === 'goal') hiss(0.35, { vol: 0.2 * q, freq: 1500 }); void o;
  }
}
const whistle = () => { for (const f of [2350, 2480]) tone(f, 0.32, { type: 'square', vol: 0.025 }); };
const thump = (p) => { tone(120, 0.1, { type: 'sine', vol: 0.18 + 0.25 * p, slide: -60 }); hiss(0.05, { vol: 0.12 + 0.12 * p, freq: 700 }); };

// ---------- telling the others ----------
let others = 0;
function countOthers() { others = 0; for (const r of B.remotes.values()) if (!r.dead && inHall(r.x, r.z, 6)) { others++; if (!seen.has(r)) { seen.add(r); for (const b of balls.values()) if (b.by === 'me' || b.o === 'me') tell(b, true); } } for (const r of seen) if (!B.remotes.has(r.uid) || !inHall(r.x, r.z, 12)) seen.delete(r); }
const r2 = (v) => Math.round(v * 100) / 100;
function tell(b, now, k = b.o === 'me' ? 'h' : 'm', s) {
  if (!others || b.loose) return; const t = performance.now(); if (!now && t - (b.told || 0) < 260) { b.due = true; return; } b.told = t; b.due = false;
  B.send({ id: b.id, k, x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz), ...(s ? { s } : {}) });
}
export function onEvent(e) {
  const b = balls.get(String(e.id)), r = B?.remotes.get(e.from); if (!b || !r || !S || ![e.x, e.y, e.z, e.vx, e.vy, e.vz].every(Number.isFinite) || Math.hypot(r.x - e.x, r.z - e.z) > 60) return;
  if (game && game.b === b) return; // (your penalties: nobody else's foot in them)
  if (b.o === 'me') { if (e.k !== 'h' || (!e.s && String(e.from) > B.uid())) return; mine = null; charge = null; if (e.s) flash('They took it off you'); }
  b.o = e.k === 'h' ? e.from : null; b.by = e.from; b.touch = performance.now(); b.goal = b.in = null; if (e.k === 'h') { b.vx = b.vy = b.vz = 0; return; }
  const m = 40; b.x = e.x; b.y = clamp(e.y, b.K.R, 12); b.z = e.z; b.vx = clamp(e.vx, -m, m); b.vy = clamp(e.vy, -m, m); b.vz = clamp(e.vz, -m, m); if (Math.hypot(b.vx, b.vz) > 6) thump(0.3);
}

// ---------- playing ----------
const flash = (t) => C.flash(t);
const handAt = (x, z, h, f, s) => [x + Math.sin(h) * f - Math.cos(h) * s, z + Math.cos(h) * f + Math.sin(h) * s]; // (s: to the right)
function hold(b, who) { b.o = who; b.vx = b.vy = b.vz = 0; b.in = null; b.rim = false; b.ph = 0; }
function carried(b, who, up) { // where a held ball is: bouncing at the right hand, or up over the forehead
  const y = (who.y || 0) - S.y; if (up) { const [x, z] = handAt(who.x, who.z, who.h, 0.3, 0); b.x = x; b.z = z; b.y = y + 1.78; return; }
  const [x, z] = handAt(who.x, who.z, who.h, 0.43, 0.3), u = b.ph % 1, q = 2 * u - 1; b.x = x; b.z = z; b.y = y + b.K.R + 0.78 * q * q;
}
function pickUp(b, steal) { B.fists(); mine = b; hold(b, 'me'); b.by = 'me'; b.touch = performance.now(); charge = null; armed = false; C.me().crouch = false; tell(b, true, 'h', steal ? 1 : 0); }
let armed = false; // (the key that picked it up has to come up first)
function putDown() { const b = mine; if (!b) return; mine = null; charge = null; b.o = null; b.vy = 0; b.vx = b.vz = 0.001; b.y = Math.max(b.K.R, b.y); tell(b, true); }
const meterAt = (t) => { const u = (t / 0.95) % 2; return u < 1 ? u : 2 - u; };
function target(me) { let t = null, bs = 0.62; for (const H of HOOPS) { const d = Math.hypot(H.x - me.x, H.z - me.z); if (d > 15 || d < 0.3) continue; const a = Math.abs(wrap(Math.atan2(H.x - me.x, H.z - me.z) - B.yaw())); if (a < bs) { bs = a; t = H; } } return t; }
const zoneOf = (d) => clamp(0.24 - d * 0.0145, 0.075, 0.2); // (how wide the green is: tight from out by the three-point line)
function shoot(me, p) {
  const b = mine, H = target(me), y = me.y - S.y + 2.0, [x, z] = handAt(me.x, me.z, B.yaw(), 0.35, 0); mine = null; charge = null; B.gest('hoopshot'); me.h = B.yaw();
  let v = 5 + p * 6, yaw = B.yaw(), loft = 0.93, d = 0;
  if (H) { const A = arcTo(x, y, z, H); d = A.d; const w = zoneOf(d) / 2, o = p - 0.7, e = Math.abs(o) < w ? o * 0.03 : (o - Math.sign(o) * w) * 0.42 + Math.sign(o) * 0.02, run = Math.min(1, (me.moveSpeed || 0) / 6) * 0.03 + (me.grounded ? 0 : 0.004); v = A.v * (1 + e + rnd(run)); yaw = A.yaw + wrap(B.yaw() - A.yaw) * 0.04 + rnd(0.004 + run * 0.6); loft = A.loft; }
  const c = Math.cos(loft); b.shotFrom = d; b.x = x; b.y = y; b.z = z; b.o = null; b.rim = false; b.in = null; b.vx = Math.sin(yaw) * v * c; b.vz = Math.cos(yaw) * v * c; b.vy = Math.sin(loft) * v; b.by = 'me'; b.touch = performance.now(); hiss(0.1, { vol: 0.06, freq: 1300 });
  if (game?.k === 'hoops') game.shots++; else tell(b, true);
}
function kick(me, b, p) {
  const yaw = B.yaw(), v = 6 + p * 21, el = clamp(0.1 + p * 0.16 - (B.pitch() - 0.12) * 0.9, 0.0, 0.95), c = Math.cos(el); B.gest('kick'); me.h = yaw; charge = null;
  const go = () => { if (Math.hypot(b.x - me.x, b.z - me.z) > 2.4) return; b.vx = Math.sin(yaw) * v * c; b.vz = Math.cos(yaw) * v * c; b.vy = Math.sin(el) * v; b.y = Math.max(b.y, b.K.R + 0.01); b.by = 'me'; b.touch = performance.now(); thump(p); if (game?.k === 'pens') penStruck(); else tell(b, true); };
  setTimeout(() => { if (S) go(); }, 190);
}
function dribble(me, b, dt) { // run into it and it runs on ahead of you
  if (b.y > 0.6 || game?.k === 'pens') return; const dx = b.x - me.x, dz = b.z - me.z, d = Math.hypot(dx, dz), sp = me.moveSpeed || 0; if (d > 0.62 || sp < 0.5) { if (d < 0.34 && d > 0.01) { b.x += (dx / d) * (0.34 - d); b.z += (dz / d) * (0.34 - d); if (still(b)) b.vx = 0.001; } return; }
  const vx = me.gx || 0, vz = me.gz || 0, l = Math.hypot(vx, vz) || 1, ax = vx / l, az = vz / l; if ((dx * ax + dz * az) / (d || 1) < -0.2) return; const k = sp * 1.22 + 0.7;
  if (b.vx * ax + b.vz * az > k * 0.98) return; b.vx = ax * k + (dx / (d || 1)) * 0.25; b.vz = az * k + (dz / (d || 1)) * 0.25; b.by = 'me'; const t = performance.now(); if (t - b.touch > 220) tone(140, 0.05, { type: 'sine', vol: 0.09, slide: -40 }); b.touch = t; tell(b); void dt;
}
function freeEvents(b) {
  for (const [n, , T] of b.hits) {
    if (n === 'in' && !game) { const me = C.me(); if (b.by === 'me') { const far = (b.shotFrom || 0) > 6.6; flash(far ? (b.rim ? 'Three pointer!' : 'SWISH! Three') : b.rim ? 'Bucket!' : 'Swish!'); } void me; void T; }
    if (n === 'goal' && b.kind === 'soc' && !game && Math.hypot(C.me().x - b.x, C.me().z - b.z) < 90) { const who = b.by === 'me' ? 'You scored' : `${B.remotes.get(b.by)?.name || 'Someone'} scored`; C.announce('GOAL', who, '#ffe14a'); whistle(); b.reset = 3; }
  }
}

// ---------- the shootout ----------
function startHoops(st) {
  const c = st.c, b = balls.get('b' + c.i); if (b.o && b.o !== 'me') return flash('Someone has that ball'); C.place(c.x, S.y + 0.02, c.z + 5.6, 0); // (six metres or so off the near hoop, facing it)
  game = { k: 'hoops', c, t: 60, score: 0, made: 0, shots: 0, row: 0, back: 0, wait: 3 }; pickUp(b); whistle(); B.fists();
}
function hoopsTick(dt, me) {
  const g = game; if (me.dead || Math.abs(me.x - g.c.x) > 10 || Math.abs(me.z - g.c.z) > 17) return endGame('You left the court');
  if (g.wait > 0) { g.wait -= dt; return box([['', g.wait > 2 ? '3' : g.wait > 1 ? '2' : '1'], ['Best', best('hoops') ?? 0]]); }
  g.t -= dt; if (!mine && (g.back += dt) > 0.5 && g.t > 0) { const b = balls.get('b' + g.c.i), L = S.loose.find((q) => !q.live) || S.loose[0]; if (!still(b) || b.y > 0.2) { Object.assign(L, { live: true, age: 0, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, in: b.in, rim: b.rim, shotFrom: b.shotFrom, o: null, dir: b.dir }); } g.back = 0; pickUp(b); armed = true; }
  for (const b of [balls.get('b' + g.c.i), ...S.loose]) if (b.live !== false) for (const [n] of b.hits) if (n === 'in') { const p = (b.shotFrom || 0) > 6.6 ? 3 : 2; g.score += p; g.made++; g.row++; big(b.rim ? `+${p}` : `SWISH +${p}`, 'good'); tone(880, 0.12, { type: 'square', vol: 0.03, slide: 440 }); if (g.row % 5 === 0) big('ON FIRE!', 'good'); }
  box([['Points', g.score], ['Time', Math.max(0, Math.ceil(g.t))], ['Best', best('hoops') ?? 0]]);
  if (g.t <= 0) { if (mine) putDown(); if (g.t < -2 || !S.loose.some((q) => q.live && q.y > 1)) { whistle(); const rec = record('hoops', g.score), pay = payOut('hoops', g.score >= 45 ? 300 : g.score >= 34 ? 180 : g.score >= 24 ? 100 : g.score >= 14 ? 40 : 0, `Shootout: ${g.score} points`); finish(`${g.score} POINTS`, `${g.made} of ${g.shots}`, rec, pay); } }
}

// ---------- penalties ----------
const KEEP = { x: 9375.35 };
function startPens() {
  const b = balls.get('soc'); if (others && b.by !== 'me' && performance.now() - b.touch < 6000) return flash('The ball is in play'); B.fists(); if (mine) putDown();
  game = { k: 'pens', b, n: 0, goals: 0, st: 'set', t: 0, log: [], w: npc([0x1f8a4c, 0x111111], KEEP.x, CZ, PI / 2) }; whistle(); setPen(me0());
}
const me0 = () => C.me();
function npc(cols, x, z, h) { const w = addScripted('jogger', x, z, h); w.floorY = S.y; w.fair = true; w.evOwned = true; void cols; return w; }
function setPen(me) { const g = game, b = g.b; Object.assign(b, { x: SPOT.x, y: b.K.R, z: SPOT.z, vx: 0, vy: 0, vz: 0, o: null, goal: null }); g.st = 'aim'; g.t = 0; g.kz = CZ; charge = null; armed = false; C.place(SPOT.x + 1.15, S.y + 0.02, SPOT.z, -PI / 2); void me; }
function penStruck() { // where it'll cross the line, and what the keeper makes of it
  const g = game, b = g.b; g.st = 'fly'; g.t = 0; const t = Math.max(0.2, (b.x - GOALS[0].x) / Math.max(1, -b.vx)), z = b.z + b.vz * t; const read = Math.random() < 0.34 + 0.04 * g.n; g.dive = clamp(read ? z + rnd(0.5) : CZ + (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 1.6), CZ - 3.1, CZ + 3.1); g.lag = 0.16 + Math.random() * 0.14;
}
function pensTick(dt, me) {
  const g = game, b = g.b, w = g.w; if (me.dead || Math.hypot(me.x - SPOT.x, me.z - SPOT.z) > 22 || w.dead || w.mode !== 'script') return endGame(w.dead || w.mode !== 'script' ? 'No keeper, no penalties' : 'You walked away');
  g.t += dt; let pose = {}, sp = 0;
  if (g.st === 'aim') { w.z = CZ + Math.sin(performance.now() / 700) * 0.5; sp = 0.6; }
  else { const to = g.dive ?? CZ, dz = to - w.z; if (g.st === 'fly' && g.t > g.lag) { const s = Math.sign(dz) * Math.min(Math.abs(dz), 4.5 * dt); w.z += s; const k = clamp((g.t - g.lag) / 0.75, 0, 1); if (Math.abs(to - CZ) > 0.7) pose = { act: { n: to > CZ ? 'dodgeR' : 'dodgeL', k, side: 1 } }; }
    if (g.st === 'fly' && b.x < KEEP.x + 0.35 && b.x > KEEP.x - 0.4 && b.vx < 0 && Math.abs(b.z - w.z) < 0.82 && b.y < 2.25) { b.vx = Math.abs(b.vx) * 0.35; b.vz += rnd(3); b.vy = 1.5; g.saved = true; thump(0.8); }
    if (g.st === 'fly' && (b.goal || g.saved || g.t > 2.4 || b.x < 9372 || (still(b) && g.t > 0.6))) { const ok = !!b.goal; g.log.push(ok); if (ok) g.goals++; big(ok ? 'GOAL!' : g.saved ? 'SAVED' : 'MISSED', ok ? 'good' : 'bad'); if (ok) whistle(); g.st = 'done'; g.t = 0; g.saved = false; }
    if (g.st === 'done' && g.t > 1.8) { g.n++; w.z = CZ; if (g.n >= 5) { const rec = record('pens', g.goals), pay = payOut('pens', [0, 0, 0, 60, 140, 250][g.goals], `Penalties: ${g.goals} of 5`); return finish(`${g.goals} OF 5`, 'Penalties', rec, pay); } setPen(me); } }
  w.x = KEEP.x; w.h = PI / 2; w.script.speed = sp; w.script.pose = pose;
  box([['Penalty', Math.min(5, g.n + 1) + ' / 5'], ['Goals', g.goals], ['Best', best('pens') ?? 0]]);
}

// ---------- volleyball: first to seven ----------
function startVolley(c) {
  if (mine) putDown(); B.fists(); const g = (game = { k: 'vball', c, me: 0, opp: 0, st: 'serve', srv: 1, t: 0, rally: 0, b: newBall('vb', 'vb', c.x, c.z), w: npc([0xd84a3a, 0x222222], c.x, c.z - 4, 0) }); S.vb.b = g.b; C.place(c.x, S.y + 0.02, c.z + 5, PI); whistle(); armed = false;
}
const crossY = (b, zn) => { const t = (zn - b.z) / b.vz; return t > 0 ? b.y + b.vy * t - (G * t * t) / 2 : 9; }, landAt = (b) => { const t = (b.vy + Math.sqrt(b.vy * b.vy + 2 * G * Math.max(0, b.y - b.K.R))) / G; return [b.x + b.vx * t, b.z + b.vz * t, t]; };
function lob(b, x, z, top) { const vy = Math.sqrt(2 * G * Math.max(0.2, top - b.y)), t = vy / G + Math.sqrt((2 * (top - b.K.R)) / G); b.vy = vy; b.vx = (x - b.x) / t; b.vz = (z - b.z) / t; }
function volleyHit(g, side, x, z, top, spike) { // side 1: you (south), -1: them; to a spot over the net
  const b = g.b; g.last = side; g.rally++; g.warned = false; if (spike) { const t = Math.hypot(x - b.x, z - b.z) / 13; b.vx = (x - b.x) / t; b.vz = (z - b.z) / t; b.vy = (b.K.R - b.y + (G * t * t) / 2) / t; } else { lob(b, x, z, top); const n = crossY(b, g.c.z); if (n < NET + 0.3) lob(b, x, z, top + 1.6); }
  thump(spike ? 0.9 : 0.35); [g.lx, g.lz, g.lt] = landAt(b); g.react = 0.18 + Math.random() * 0.16;
}
function volleyTick(dt, me) {
  const g = game, c = g.c, b = g.b, w = g.w; if (me.dead || Math.abs(me.x - c.x) > SW + 5 || Math.abs(me.z - c.z) > SD + 6 || w.dead || w.mode !== 'script') return endGame(w.dead || w.mode !== 'script' ? 'Game over' : 'You left the court'); g.t += dt;
  if (me.z < c.z + 0.45) me.z = c.z + 0.45; // (your side of the net)
  const press = B.press(), hit = press && armed; armed = !press; let sp = 0, over = null;
  if (g.hitT > 0) { g.hitT -= dt; over = { n: g.hitN, k: clamp(1 - g.hitT / 0.5, 0, 1) }; }
  if (g.st === 'serve') { const s = g.srv; if (s > 0) { const [x, z] = handAt(me.x, me.z, me.h, 0.35, 0); b.x = x; b.z = z; b.y = me.y - S.y + 1.1; b.vx = b.vy = b.vz = 0; if (hit && g.t > 0.4) { const [f, r] = B.keys(); b.y = 2.2; B.gest('spike'); g.rally = 0; volleyHit(g, 1, c.x + r * 3.2 + rnd(0.7), c.z - 3.6 - f * 2 + rnd(0.7), 4.4); g.st = 'play'; } } else { b.x = w.x; b.z = w.z + 0.35; b.y = 1.1; w.z += (c.z - 5.2 - w.z) * Math.min(1, dt * 3); if (g.t > 1.5) { b.y = 2.2; g.hitN = 'g_spike'; g.hitT = 0.5; g.rally = 0; volleyHit(g, -1, c.x + rnd(3.4), c.z + 3.4 + rnd(2), 4.6); g.st = 'play'; } } }
  else if (g.st === 'play') {
    const z0 = b.z; step(b, dt); noises(b);
    if ((z0 - c.z) * (b.z - c.z) < 0 && b.y < NET + b.K.R && Math.abs(b.x - c.x) < SW + 0.4) { b.z = z0; b.vz *= -0.15; b.vx *= 0.3; b.vy = Math.min(b.vy, 0); big('IN THE NET', 'bad'); }
    if (g.last === -1 && g.rally) { const d = Math.hypot(b.x - me.x, b.z - me.z), up = me.y - S.y; if (hit && d < 1.75 && b.y > up + 0.35 && b.y < up + 3.0 && b.z > c.z - 0.3) { const [f, r] = B.keys(), sm = up > 0.25 && b.y > 2.35, er = (d > 1.2 ? 0.9 : 0.4) + (sm ? 0.3 : 0); B.gest(sm ? 'spike' : 'bump'); me.h = Math.atan2(b.x - me.x, b.z - me.z); volleyHit(g, 1, c.x + r * 3.7 + rnd(er), c.z - 3.4 - f * 2.4 + rnd(er), 4 + Math.random() * 0.6, sm); if (sm) big('SPIKE', 'good'); } }
    else if (g.last === 1) { g.react -= dt; const tx = clamp(g.lx, c.x - SW, c.x + SW), tz = clamp(g.lz - 0.2, c.z - SD - 0.5, c.z - 0.5), dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz), out = Math.abs(g.lx - c.x) > SW + 0.25 || g.lz < c.z - SD - 0.25; if (g.react <= 0 && d > 0.12 && !out) { sp = 4.1; w.x += (dx / d) * Math.min(d, sp * dt); w.z += (dz / d) * Math.min(d, sp * dt); w.h = Math.atan2(dx, dz); } else w.h += wrap(Math.atan2(b.x - w.x, b.z - w.z) - w.h) * Math.min(1, dt * 8);
      if (!out && b.z < c.z - 0.2 && b.vy < 0 && b.y < 1.25 && Math.hypot(b.x - w.x, b.z - w.z) < 1.15 && !g.miss) { if (Math.random() < 0.05 + g.rally * 0.012) g.miss = true; else { const sm = Math.random() < 0.16 && b.z > c.z - 4; g.hitN = sm ? 'g_spike' : 'g_bump'; g.hitT = 0.5; if (sm) b.y = 2.75; const sd = me.x > c.x ? -1 : 1; volleyHit(g, -1, c.x + (Math.random() < 0.55 ? sd * (1 + Math.random() * 2.9) : rnd(3.6)), c.z + 1.8 + Math.random() * 4.2, 3.7 + Math.random() * 0.8, sm); } } }
    if (b.hits.some((q) => q[0] === 'floor') || b.y <= b.K.R + 0.001) { const inn = Math.abs(b.x - c.x) < SW + 0.1 && Math.abs(b.z - c.z) < SD + 0.1, side = b.z > c.z ? 1 : -1, win = inn ? -side : -g.last; win > 0 ? g.me++ : g.opp++; big(win > 0 ? 'POINT' : inn ? 'THEIR POINT' : 'OUT', win > 0 ? 'good' : 'bad'); whistle(); g.srv = win; g.st = 'dead'; g.t = 0; g.miss = false; b.vx *= 0.3; b.vz *= 0.3; b.vy = 0; }
  } else { step(b, dt); if (g.t > 1.7) { if (g.me >= 7 || g.opp >= 7) { const won = g.me > g.opp, rec = won && record('vball', g.me - g.opp), pay = won ? payOut('vball', 130 + (g.me - g.opp) * 20, `Volleyball: ${g.me}-${g.opp}`) : 0; say(w, won ? 'Good game!' : 'Next time!', 2.5); return finish(won ? 'YOU WIN' : 'YOU LOSE', `${g.me} - ${g.opp}`, rec, pay); } g.st = 'serve'; g.t = 0; g.last = 0; } }
  if (g.st !== 'play' || g.last === -1) { const tz = c.z - 3.8, d = Math.hypot(c.x - w.x, tz - w.z); if (!(g.st === 'serve' && g.srv < 0) && d > 0.3 && !(g.hitT > 0.2)) { sp = 2.2; w.x += ((c.x - w.x) / d) * sp * dt; w.z += ((tz - w.z) / d) * sp * dt; w.h = Math.atan2(c.x - w.x, tz - w.z); } else if (sp === 0) w.h += wrap(Math.atan2(b.x - w.x, b.z - w.z) - w.h) * Math.min(1, dt * 8); }
  w.script.speed = sp; w.script.pose = over ? { over } : {};
  const show = g.st === 'play' && g.last === -1; S.mark.visible = show; if (show) { S.mark.position.set(g.lx, S.y + 0.075, g.lz); S.mark.scale.setScalar(0.8 + Math.max(0, b.y) * 0.22); }
  box([['You', g.me], ['Them', g.opp], ['First to', 7]]);
}
function clearGame() { if (!game) return; if (game.w) dropScripted(game.w); if (game.k === 'vball') { S.vb.b = null; S.mark.visible = false; } if (game.k === 'hoops') for (const q of S.loose) q.live = false; game = null; charge = null; box(null); }
function endGame(why) { if (mine) putDown(); clearGame(); flash(why); }
function finish(t, sub, rec, pay) { if (mine) putDown(); clearGame(); C.announce(t, `${sub}${rec ? ' · new best' : ''}${pay ? ' · +' + money(pay) : ''}`, '#ffe14a'); }

// ---------- the bits on screen ----------
function screen() { if (hud) return hud; const d = document.createElement('div'); d.id = 'sportHud'; d.innerHTML = '<div id="sportBox" hidden></div><div class="wg-bar" hidden><i></i><u></u></div><div class="wg-big"></div>'; (document.getElementById('hud') || document.body).append(d); return (hud = { d, box: d.firstChild, bar: d.children[1], big: d.lastChild }); }
function box(rows) { const h = screen(), t = rows ? rows.map(([a, b]) => `<span>${a} <b>${b}</b></span>`).join('') : ''; if (h.last === t) return; h.last = t; h.box.hidden = !rows; h.box.innerHTML = t; }
function bar(p, z) { const h = screen(); h.bar.hidden = p === null; if (p === null) return; h.bar.firstChild.style.width = p * 100 + '%'; const u = h.bar.lastChild; u.hidden = !z; if (z) { u.style.left = z[0] * 100 + '%'; u.style.width = (z[1] - z[0]) * 100 + '%'; } }
function big(t, k = '') { const h = screen(); h.big.textContent = t; h.big.className = 'wg-big on ' + k; clearTimeout(flashT); flashT = setTimeout(() => (h.big.className = 'wg-big ' + k), 1000); }

// ---------- each frame ----------
export function tick(dt, me) {
  if (STORY || !C) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z, d = Math.hypot(Math.max(0, Math.abs(px - AT.x) - AT.w / 2), Math.max(0, Math.abs(pz - AT.z) - AT.d / 2));
  if (S && (d > 190 || !interior.halls.has(S.H))) drop();
  if (!S && d < 110) { let H = null; for (const h of interior.halls) if (h.w === AT.w && Math.abs(h.x - AT.x) < 1) H = h; if (H) build(H); }
  if (!S) return; S.g.visible = d < 70; if (d > 70 && !mine && !game) return;
  if ((S.cnt = (S.cnt || 0) - dt) <= 0) { S.cnt = 0.5; countOthers(); }
  const can = !me.dead && !me.veh && !me.ch?.rag && !C.busy() && inHall(me.x, me.z, 1); if (!can) { if (mine) putDown(); if (charge) { charge = null; bar(null); } if (game && !C.busy()) endGame('Game over'); }
  const press = can && B.press(), now = performance.now();
  // a ball in your hands: bounce it about, hold to load a shot, let go to take it
  if (mine) {
    const b = mine; if (!press) armed = true; if (!charge && press && armed && !(game?.wait > 0)) charge = { t: 0 };
    if (charge) { charge.t += dt; const H = target(me), z = H ? zoneOf(Math.hypot(H.x - me.x, H.z - me.z)) / 2 : 0, p = meterAt(charge.t); me.h += wrap(B.yaw() - me.h) * Math.min(1, dt * 14); bar(p, H ? [0.7 - z, 0.7 + z] : null); B.want('hoopup'); carried(b, me, true); if (!press) { bar(null); shoot(me, p); } }
    else { const u = b.ph || 0; b.ph = u + dt / 0.54; if (Math.floor(u + 0.5) !== Math.floor(b.ph + 0.5)) { b.hits = [['floor', 0.6]]; noises(b); } B.want('dribble'); carried(b, me, false); }
  } else if (can && !(game?.k === 'vball')) { // the soccer ball at your feet: hold E (or click with empty hands) and let go
    const b = balls.get('soc'), by = !b.o && Math.hypot(b.x - me.x, b.z - me.z) < 1.5 && b.y < 1.1 && (game?.k !== 'pens' || game.st === 'aim'); if (!press) armed = true;
    if (charge) { charge.t += dt; bar(meterAt(charge.t)); if (!by) { charge = null; bar(null); } else if (!press) { const p = meterAt(charge.t); bar(null); kick(me, b, p); } } else if (by && press && armed) { charge = { t: 0 }; armed = false; }
    if (!game && !b.o) dribble(me, b, dt);
  } else if (charge) { charge = null; bar(null); }
  if (game?.k === 'hoops') { stepAll(dt, now); hoopsTick(dt, me); } else if (game?.k === 'pens') { stepAll(dt, now); pensTick(dt, me); } else { stepAll(dt, now); if (game?.k === 'vball') volleyTick(dt, me); }
  draw();
}
function stepAll(dt, now) {
  for (const b of balls.values()) {
    if (b.o === 'me') continue;
    if (b.o) { const r = B.remotes.get(b.o); if (!r || r.dead || r.veh || !inHall(r.x, r.z, 4)) { b.o = null; b.vy = 0.001; continue; } b.ph = (b.ph || 0) + dt / 0.54; carried(b, r, false); continue; }
    step(b, dt); noises(b); freeEvents(b); if (b.due && now - b.told > 260 && b.by === 'me') tell(b, true);
    if (b.reset > 0 && (b.reset -= dt) <= 0) { b.reset = 0; home(b); if (b.by === 'me') tell(b, true); }
    if (now - b.touch > 60000 && still(b) && b.touch && Math.hypot(b.x - b.home[0], b.z - b.home[1]) > 9) home(b); // (left lying somewhere: back where it belongs)
  }
  for (const b of S.loose) if (b.live) { step(b, dt); noises(b); b.age += dt; if (b.age > 3.5) b.live = false; } else b.hits.length = 0;
}
const home = (b) => { b.x = b.home[0]; b.z = b.home[1]; b.y = b.K.R; b.vx = b.vy = b.vz = 0; b.goal = b.in = null; };
const Q = new THREE.Quaternion(), AX = new THREE.Vector3();
function put(m, b) { if (!b || b.live === false) { m.visible = false; return; } m.visible = true; m.position.set(b.x - S.g.position.x, b.y, b.z - S.g.position.z); if (b.turned !== b.spin) { const d = b.dir || 0; AX.set(Math.cos(d), 0, -Math.sin(d)); m.quaternion.premultiply(Q.setFromAxisAngle(AX, b.spin - (b.turned || 0))); b.turned = b.spin; } }
function draw() { for (const [id, b] of balls) put(S.m.get(id), b); S.loose.forEach((b, i) => put(S.lm[i], b)); put(S.vb.m, S.vb.b); if (S.sway > 0) S.sway -= 0.02; }

// ---------- what E does here ----------
export const hands = () => { if (!S || STORY) return false; if (mine || charge || game) return true; const b = balls.get('soc'), me = C.me(); return !me.veh && B.melee() && !b.o && b.y < 1 && Math.hypot(b.x - me.x, b.z - me.z) < 1.5; };
export function near(me) {
  if (!S || STORY || !inHall(me.x, me.z, 1)) return null; const K = (t) => `<kbd>${t}</kbd>`;
  if (game) return { kind: 'ball', hint: game.k === 'vball' ? (game.st === 'serve' && game.srv > 0 ? `Press ${K('E')} or click to serve` : `Get to the ring and press ${K('E')} or click. Jump first to spike it`) : game.k === 'pens' ? `Aim, hold ${K('E')} or click for power and let go` : `Hold ${K('E')} or click, let go in the marks`, use() {} };
  if (mine) return { kind: 'ball', hint: `Hold ${K('E')} or click and let go in the marks to shoot`, use() {} };
  for (const b of balls.values()) if (b.kind === 'bb') { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d < 1.4 && b.o !== 'me' && (b.o || b.y < 1.9)) return { kind: 'ball', hint: `Press ${K('E')} to ${b.o ? 'steal' : 'pick up'} the ball`, use() { if (b.o && Math.random() < 0.4) return flash('They kept hold of it'); pickUp(b, !!b.o); } }; }
  for (const s of STANDS) if (Math.hypot(s.x - me.x, s.z - me.z) < 1.8) return { kind: 'ball', hint: `Press ${K('E')} for the 60-second shootout`, use: () => startHoops(s) };
  { const b = balls.get('soc'); if (Math.hypot(SPOT.x - me.x, SPOT.z - me.z) < 1.6 && Math.hypot(b.x - me.x, b.z - me.z) > 1.5) return { kind: 'ball', hint: `Press ${K('E')} to take five penalties`, use: startPens }; if (!b.o && Math.hypot(b.x - me.x, b.z - me.z) < 1.5 && b.y < 1.1) return { kind: 'ball', hint: `Run into the ball to dribble, hold ${K('E')} and let go to kick it`, use() {} }; }
  for (const c of SAND) if (Math.abs(me.x - c.x) < SW + 0.6 && Math.abs(me.z - c.z) < SD + 1) return { kind: 'ball', hint: `Press ${K('E')} to play volleyball, first to seven`, use: () => startVolley(c) };
  return null;
}
export const blips = () => [{ x: 9421.5, z: -7575, type: 'hoops', name: 'TBK Sports Complex: basketball, soccer, volleyball' }];

// ---------- building it ----------
const netting = () => { if (netMat) return netMat; const t = canvasTex(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return (netMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 })); };
let ballM = null;
function ballMats() { // drawn once: a soccer ball's patches, a basketball's seams, a volleyball's panels
  if (ballM) return ballM; const M = (f) => new THREE.MeshStandardMaterial({ map: canvasTex(256, 128, f), roughness: 0.62 });
  const soc = M((c) => { c.fillStyle = '#f4f4f1'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#17181b'; const pent = (x, y, r, sx) => { c.beginPath(); for (let i = 0; i < 5; i++) c.lineTo(x + Math.cos(i * 1.2566 - 1.57) * r * sx, y + Math.sin(i * 1.2566 - 1.57) * r); c.fill(); }; for (let i = 0; i < 5; i++) { pent(i * 51.2 + 26, 47, 12, 1.1); pent(i * 51.2, 81, 12, 1.1); pent(i * 51.2 + 256, 81, 12, 1.1); } c.fillRect(0, 0, 256, 9); c.fillRect(0, 119, 256, 9); c.strokeStyle = '#8b8c90'; c.lineWidth = 1.5; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(i * 51.2 + 26, 9); c.lineTo(i * 51.2 + 26, 36); c.moveTo(i * 51.2 + 36, 54); c.lineTo(i * 51.2 + 44, 72); c.moveTo(i * 51.2 + 16, 54); c.lineTo(i * 51.2 + 7, 72); c.stroke(); } });
  const bb = M((c) => { c.fillStyle = '#c9621f'; c.fillRect(0, 0, 256, 128); c.fillStyle = 'rgba(70,25,5,.35)'; for (let i = 0; i < 2600; i++) c.fillRect((i * 97.3) % 256, (i * 41.7) % 128, 1, 1); c.strokeStyle = '#1a100a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 64); c.lineTo(256, 64); for (const x of [64, 192]) { c.moveTo(x, 0); c.lineTo(x, 128); } c.stroke(); for (const x of [0, 128, 256]) { c.beginPath(); c.ellipse(x, 64, 38, 50, 0, 0, 7); c.stroke(); } });
  const vb = M((c) => { const K = ['#f2f0e8', '#2f6fd0', '#ffd23f']; for (let i = 0; i < 9; i++) { c.fillStyle = K[i % 3]; c.fillRect(i * 28.5, 0, 28.6, 128); } c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5; for (let i = 0; i < 9; i++) c.strokeRect(i * 28.5, -2, 28.5, 132); });
  return (ballM = { soc, bb, vb });
}
export const warmMats = () => (STORY ? [] : [netting(), ...Object.values(ballMats())]);
function build(H) {
  const g = new THREE.Group(), F = new Fit(), y = H.y, X0 = AT.x, Z0 = AT.z, P = [], U = [], boxes = []; g.position.set(X0, y, Z0); C.scene.add(g); const X = (x) => x - X0, Z = (z) => z - Z0;
  const quad = (a, b, c, d, u, v) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v); }, solid = (x, z, hx, hz, h) => boxes.push(makeBox(x, z, 1, 0, hx, hz, y - 1, h + 1)), WH = ['powder', 0xf4f5f6], ST = ['steel', 0x8a9097];
  for (const q of GOALS) { // two full goals: posts, bar, the net on its frame
    const x = X(q.x), b = x + q.s * GD, t = x + q.s * 0.75, z0 = Z(CZ) - GW - 0.06, z1 = Z(CZ) + GW + 0.06, hh = GH + 0.06; for (const z of [z0, z1]) { F.cyl(x, hh / 2, z, 0.06, hh, ...WH, { seg: 14 }).rod([x, hh, z], [t, hh - 0.02, z], 0.025, ...WH, 8).rod([t, hh - 0.02, z], [b, 0.04, z], 0.025, ...WH, 8).rod([x, 0.04, z], [b, 0.04, z], 0.03, ...WH, 8); solid(q.x, z + Z0, 0.07, 0.07, GH); quad([x, 0, z], [b, 0, z], [t, hh, z], [x, hh, z], 14, 20); }
    F.rod([x, hh, z0], [x, hh, z1], 0.06, ...WH, 14).rod([b, 0.04, z0], [b, 0.04, z1], 0.03, ...WH, 8).rod([t, hh - 0.02, z0], [t, hh - 0.02, z1], 0.025, ...WH, 8); quad([b, 0, z0], [b, 0, z1], [t, hh, z1], [t, hh, z0], 60, 21); quad([x, hh, z0], [x, hh, z1], [t, hh, z1], [t, hh, z0], 60, 6);
  }
  F.geo(new THREE.CylinderGeometry(0.13, 0.13, 0.008, 20), X(SPOT.x), 0.068, Z(SPOT.z), ...WH);
  for (const h of HOOPS) { // a padded stand behind the end line, glass, the box on it, the rim and its net
    const x = X(h.x), bz = Z(h.bz), s = h.s, rz = Z(h.z), pz = bz - s * 1.0; F.box(x, 0.95, pz, 0.3, 1.9, 0.3, 'leather', 0x1f4e8c, { bevel: 0.03 }).box(x, 2.6, pz, 0.15, 1.6, 0.15, ...ST).box(x, 0.06, pz, 0.7, 0.1, 0.9, 'powder', 0x2b2e33, { bevel: 0.02 }).rod([x, 3.35, pz], [x, 3.35, bz - s * 0.05], 0.05, ...ST, 10).rod([x, 2.4, pz], [x, 3.05, bz - s * 0.05], 0.035, ...ST, 8); solid(h.x, pz + Z0, 0.18, 0.18, 2.2);
    F.box(x, RIM + 0.4, bz - s * 0.03, 1.8, 1.05, 0.03, 'powder', 0xe9f0f4, { bevel: 0 }); for (const [a, b, w, k] of [[0, RIM + 0.915, 1.86, 0.05], [0, RIM - 0.115, 1.86, 0.05], [0, RIM + 0.6, 0.6, 0.045], [0, RIM + 0.17, 0.6, 0.045]]) F.box(x + a, b, bz - s * 0.008, w, k, 0.03, 'powder', k > 0.046 ? 0x2b2e33 : 0xd8432a, { bevel: 0 }); for (const a of [-0.91, 0.91]) F.box(x + a, RIM + 0.4, bz - s * 0.008, 0.05, 1.03, 0.03, 'powder', 0x2b2e33, { bevel: 0 }); for (const a of [-0.28, 0.28]) F.box(x + a, RIM + 0.385, bz - s * 0.008, 0.045, 0.4, 0.03, 'powder', 0xd8432a, { bevel: 0 });
    F.geo(new THREE.TorusGeometry(RING, 0.012, 6, 22).rotateX(PI / 2), x, RIM, rz, 'powder', 0xff5a1a).box(x, RIM - 0.01, bz + s * 0.07, 0.14, 0.06, 0.14, 'powder', 0xff5a1a, { bevel: 0.006 });
    const N = 10; for (let i = 0; i < N; i++) { const a = (i / N) * 2 * PI, c = ((i + 1) / N) * 2 * PI, p = (q, r, yy) => [x + Math.cos(q) * r, yy, rz + Math.sin(q) * r]; quad(p(a, 0.15, RIM - 0.42), p(c, 0.15, RIM - 0.42), p(c, RING, RIM), p(a, RING, RIM), 1, 4); }
  }
  for (const c of SAND) { const x = X(c.x), z = Z(c.z); for (const s of [-1, 1]) { F.cyl(x + s * (SW + 0.35), 1.25, z, 0.05, 2.5, ...ST, { seg: 12 }).box(x + s * (SW + 0.35), 0.8, z, 0.17, 1.6, 0.17, 'leather', 0x1f4e8c, { bevel: 0.03 }); solid(c.x + s * (SW + 0.35), c.z, 0.1, 0.1, 2.3); }
    F.box(x, NET, z, SW * 2 + 0.6, 0.06, 0.012, 'fabric', 0xf4f4f0, { bevel: 0 }).box(x, NET - 0.95, z, SW * 2 + 0.6, 0.04, 0.012, 'fabric', 0xf4f4f0, { bevel: 0 }); quad([x - SW - 0.3, NET - 0.94, z], [x + SW + 0.3, NET - 0.94, z], [x + SW + 0.3, NET, z], [x - SW - 0.3, NET, z], 90, 9.5); solid(c.x, c.z, SW + 0.3, 0.05, 2.3);
    for (const [ax, az, w, d] of [[0, SD - 0.05, SW * 2, 0.06], [0, 0.05 - SD, SW * 2, 0.06], [SW - 0.05, 0, 0.06, SD * 2], [0.05 - SW, 0, 0.06, SD * 2]]) F.box(x + ax, 0.062, z + az, w, 0.012, d, 'fabric', 0x1f6fd0, { bevel: 0 }); }
  for (const s of STANDS) { const x = X(s.x), z = Z(s.z); F.box(x, 0.5, z, 1.1, 1.0, 0.5, 'powder', 0x1f3d7a, { bevel: 0.02 }).box(x, 1.02, z, 1.2, 0.05, 0.6, 'wood', 0xb98a55).box(x, 1.3, z + 0.05, 0.62, 0.36, 0.1, 'powder', 0x111317, { bevel: 0.01 }).glowBox(x, 1.3, z - 0.02, 0.52, 0.26, 0.02, 0xff5a2a); solid(s.x, s.z, 0.55, 0.25, 1.1);
    F.at(x - 2.2, z, 0, () => { for (let r = 0; r < 2; r++) { const yy = 0.35 + r * 0.42; for (const q of [-0.09, 0.09]) F.rod([-0.75, yy, q], [0.75, yy, q], 0.014, ...ST, 6); for (let k = 0; k < 5; k++) F.ball(-0.6 + k * 0.3, yy + 0.09, 0, 0.12, 'leather', 0xc9621f, { seg: 14, seg2: 10 }); } for (const q of [-0.76, 0.76]) F.box(q, 0.5, 0, 0.04, 1.0, 0.3, ...ST); }); solid(s.x - 2.2, s.z, 0.8, 0.17, 1); }
  for (const x of [9381, 9390, 9439, 9448]) { for (const q of [-0.13, 0.13]) F.box(X(x), 0.45, Z(-7632) + q, 2.6, 0.04, 0.22, 'steel', 0xb9bfc6, { bevel: 0.006 }); for (const s of [-1.1, 1.1]) F.box(X(x) + s, 0.22, Z(-7632), 0.06, 0.42, 0.42, ...ST); solid(x, -7632, 1.3, 0.25, 0.5); }
  F.done(g, { amb: 1 }); const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); ng.computeVertexNormals(); const nm = new THREE.Mesh(ng, netting()); nm.renderOrder = 1; g.add(nm);
  const M = ballMats(), mk = (k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(KIND[k].R, 22, 14), M[k]); m.castShadow = true; g.add(m); return m; }, m = new Map(); makeBalls(); for (const [id, b] of balls) m.set(id, mk(b.kind));
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.85, depthWrite: false })); mark.visible = false; C.scene.add(mark);
  S = { g, H, y, m, mark, loose: [0, 1, 2].map((i) => ({ ...newBall('l' + i, 'bb', 0, 0), loose: true, live: false, hits: [] })), lm: [0, 1, 2].map(() => mk('bb')), vb: { m: mk('vb'), b: null } }; seen.clear(); addBoxes(OWNER, boxes);
}
function drop() { clearGame(); if (mine) mine = null; removeBoxes(OWNER); C.scene.remove(S.g); C.scene.remove(S.mark); S.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); S.mark.geometry.dispose(); S.mark.material.dispose(); S = null; charge = null; if (hud) bar(null); }
