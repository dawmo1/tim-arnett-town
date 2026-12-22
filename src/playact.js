// Who plays what, and how it looks: takes your character to the chair or the rail of a game (venues.js play), turns what
// happens in the minigame into gestures (minigames/index.js), frames the camera beside you while the game's panel is up,
// and gives the casino's own people their places and their own rhythm (interiors.js). The poses are people/play.js.
import * as W from './world.js';
import { playName, PLAY_SECS, seatTop, glassSpot } from './people/play.js';

let C = null; // { others(): [{ x, z }] (other players), drink: src/drinks.js once it's in }
export function initPlayact(c) { C = c; }

// each game's place: b the pose's base (people/play.js), d from the spot forward to the middle of the table or machine,
// seats from there: [sideways, back, turn]
const MOON = (list, r = 2.05, sx = 1) => list.map((t) => [Math.sin(t) * r * sx, Math.cos(t) * r, -t]);
const M3 = MOON([0, -0.9, 0.9]), M5 = MOON([0, -0.58, 0.58, -1.15, 1.15]);
const PK = [[0, -1.18], [-0.85, -1.05], [0.85, -1.05], [-1.55, -0.55], [1.55, -0.55]].map(([a, b]) => [a * 1.12, -b * 1.12, Math.atan2(-a, -b)]);
const PLACE = {
  slots: { b: 'slot', d: 1.15, at: [[0, 0.98, 0]] }, videopoker: { b: 'vp', d: 1.15, at: [[0, 0.98, 0]] },
  blackjack: { b: 'card', d: 2.2, at: M3 }, baccarat: { b: 'card', d: 2.25, at: MOON([0, -0.9, 0.9], 2.05, 1.12) }, threecard: { b: 'card', d: 2.25, at: M3 },
  poker: { b: 'poker', d: 1.55, at: PK }, pokerhi: { b: 'poker', d: 1.55, at: PK },
  roulette: { b: 'rail', d: 1.5, at: [[-0.35, 1.12, 0], [-1.2, 1.12, 0], [0.5, 1.12, 0]] }, craps: { b: 'craps', d: 1.4, at: [[0, 1.16, 0], [-1, 1.16, 0], [1, 1.16, 0]] },
  keno: { b: 'keno', d: 1.8, at: [[0, 1.5, 0], [-1.2, 1.5, 0], [1.2, 1.5, 0]] }, races: { b: 'race', d: 2.4, at: [[-0.55, 2.05, 0], [0.55, 2.05, 0], [-1.65, 2.05, 0], [1.65, 2.05, 0]] },
  wheel: { b: 'wheel', d: 1.9, at: [[0, 0.62, 0]] },
};
// the seats of a spot, in the world (sideways is along the table's own x: the player's left is +x turned with them)
function seatsOf(s, R) {
  const P = PLACE[s.act]; if (!P || s.h === undefined) return [];
  const f = s.h, sx = Math.cos(f), sz = -Math.sin(f), fx = Math.sin(f), fz = Math.cos(f), cx = s.x + fx * P.d, cz = s.z + fz * P.d, at = s.act === 'blackjack' && R?.store?.layout === 'rhythm' ? M5 : P.at;
  return at.map(([a, b, t]) => ({ b: P.b, x: cx + sx * a - fx * b, z: cz + sz * a - fz * b, h: f + t }));
}
const gone = (S) => !S || S.me.dead || S.me.ch?.rag || S.me.veh;
let S = null; // you: { me, b, x, z, h, ph: 'go' | 'in' | 'on' | 'out', t, g, gt, hold, ax, az (the side you get on from) }

// to the game's chair: true if this game has a place
export function start(kind, spot, R, me) {
  const list = seatsOf({ ...spot, act: spot.act || kind }, R); if (!list.length) return false;
  const people = (R.people || []).filter((p) => !p.dead).concat(C?.others?.() || []);
  const free = list.filter((q) => !people.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 0.45)), pick = (free.length ? free : list).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
  begin(me, pick, true); return true;
}
function begin(me, q, game) {
  const sx = Math.cos(q.h), sz = -Math.sin(q.h), side = (me.x - q.x) * sx + (me.z - q.z) * sz >= 0 ? 1 : -1, sit = seatTop(q.b) > 0, r = sit ? 0.42 : 0, k = sit ? -0.12 : -0.25;
  S = { me, ...q, game, ph: 'go', t: 0, g: 'idle', gt: 0, hold: 'idle', ax: q.x + sx * side * r + Math.sin(q.h) * k, az: q.z + sz * side * r + Math.cos(q.h) * k, sx: me.x, sz: me.z, sh: me.h, at: performance.now() };
  S.go = Math.min(0.5, Math.hypot(S.ax - me.x, S.az - me.z) / 3.4); me.vx = me.vz = 0;
}
export const on = () => !!S;
export const base = () => S?.b || '';
export const seated = () => S && S.ph === 'on' ? S : null;
// onto a bar stool (main.js E): until stand()
export function stool(me, seat) { begin(me, { b: 'bar', x: seat.x + Math.sin(seat.h) * 0.28, z: seat.z + Math.cos(seat.h) * 0.28, h: seat.h }, false); }
export function end() { if (!S) return; if (S.ph === 'out') return; if (S.ph === 'go' || gone(S) || !seatTop(S.b)) S = null; else { S.ph = 'out'; S.t = 0; } }
export function drop() { S = null; }
// a gesture; hold: what they go back to after it ('idle', 'lean', 'follow')
export function act(g, hold) { if (!S) return; if (hold) S.hold = hold; if (g) { S.g = g; S.gt = 0; S.n = ((S.n || 0) + 1) % 4; } else if (!PLAY_SECS[S.g]) { S.g = S.hold; S.gt = 0; } }
export const gesture = () => (S ? S.g : '');
export const gestureK = () => (S && PLAY_SECS[S.g] ? S.gt / PLAY_SECS[S.g] : 0);
// what a game told us: a bet, a spin, a win...
const WATCH = { slot: 'lean', vp: 'idle', card: 'idle', poker: 'idle', rail: 'follow', craps: 'follow', keno: 'lean', race: 'follow', wheel: 'idle' };
export function event(k, v) {
  if (!S) return;
  if (k === 'bet') act(S.b === 'slot' || S.b === 'vp' || S.b === 'keno' ? 'press' : 'bet', S.b === 'slot' || S.b === 'keno' ? 'lean' : undefined);
  else if (k === 'busy') act('', v ? WATCH[S.b] : 'idle');
  else if (k === 'result') act(v ? 'win' : 'lose', 'idle');
  else act(k, v);
}
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// once a frame (main.js updatePlayer): moves you; returns the pose's act, or null while you're walking up
export function update(dt) {
  if (!S) return null; if (gone(S)) { S = null; return null; }
  const m = S.me; S.t += dt; S.speed = 0;
  if (S.ph === 'go') {
    const k = S.go > 0.01 ? Math.min(1, S.t / S.go) : 1; m.x = S.sx + (S.ax - S.sx) * k; m.z = S.sz + (S.az - S.sz) * k; m.h = k < 0.6 && S.go > 0.15 ? Math.atan2(S.ax - S.sx, S.az - S.sz) : turn(m.h, S.h, 0.4);
    if (k >= 1) { S.ph = 'in'; S.t = 0; S.sh = m.h; } else { S.speed = 3.4; return null; }
  }
  if (S.ph === 'in') { const k = Math.min(1, S.t / PLAY_SECS.in), e = sm(k / 0.75); m.x = S.ax + (S.x - S.ax) * e; m.z = S.az + (S.z - S.az) * e; m.h = turn(S.sh, S.h, sm(k * 2)); if (k >= 1) { S.ph = 'on'; S.gt = 0; } else return { n: playName(S.b, 'in'), k, side: 1 }; }
  if (S.ph === 'out') { const k = Math.min(1, S.t / PLAY_SECS.out), e = sm((k - 0.2) / 0.8); m.x = S.x + (S.ax - S.x) * e; m.z = S.z + (S.az - S.z) * e; m.h = S.h; if (k >= 1) { S = null; return null; } return { n: playName(S.b, 'out'), k, side: 1 }; }
  m.x = S.x; m.z = S.z; m.h = S.h; S.gt += dt;
  const d = PLAY_SECS[S.g]; if (d && S.gt >= d) { S.g = S.hold; S.gt = 0; }
  return { n: playName(S.b, S.g), k: d ? Math.min(1, S.gt / d) : 0, side: 1 };
}
export const walking = () => (S?.ph === 'go' ? S.speed : 0);
// for the network: the gesture and a count that tells two of the same apart (people/play.js remotePlay)
export const netK = () => (S ? (S.n || 0) * 0.25 : 0);

// ---------- the camera beside you, while a game's panel stands on the right of the screen ----------
let camK = 0, side = 1;
export function cam(camera, dt) {
  const el = S?.game && document.querySelector('.mg.dock'); if (!el || S.ph === 'out') { camK = 0; return false; }
  const f = S.h, y0 = S.me.y, tx = S.x + Math.sin(f) * 0.3, tz = S.z + Math.cos(f) * 0.3, ty = y0 + (seatTop(S.b) ? 0.98 : 1.12), R = S.b === 'wheel' ? 2.7 : 2.2;
  const at = (q) => { const a = f + q * 2.0; return [Math.sin(a), Math.cos(a)]; };
  if (!camK) { const c = [1, -1].map((q) => { const [x, z] = at(q); return Math.min(R + 0.3, W.rayBuildings(tx, y0 + 1.5, tz, x, 0, z, R + 0.3)); }); side = c[0] >= c[1] - 0.05 ? 1 : -1; }
  camK = Math.min(1, camK + dt * 2.5);
  const [ux, uz] = at(side), r = Math.max(0.9, Math.min(R, W.rayBuildings(tx, y0 + 1.5, tz, ux, 0, uz, R + 0.3) - 0.2));
  camera.position.set(tx + ux * r, y0 + 1.62, tz + uz * r); camera.lookAt(tx, ty, tz);
  if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  // you in the middle of what the panel leaves free
  const p = el.querySelector('.mg-panel').getBoundingClientRect(), nx = p.left / innerWidth - 1; // (from the screen's middle, -1..0)
  camera.rotateY(-Math.atan(-nx * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)); return true;
}
export const dockable = () => innerWidth >= 1240 && innerHeight >= 600;

// ---------- the casino's own people ----------
const DEALT = new Set(['blackjack', 'poker', 'pokerhi', 'baccarat', 'threecard', 'roulette', 'craps']), away = (a, b) => Math.cos(a - b) < -0.8, rnd = Math.random;
function folk(R) { // who's where: once per room
  const taken = [], put = (p, q) => { p.x = q.x; p.z = q.z; p.h = q.h; const g = R.group.position; p.lx = q.x - g.x; p.lz = q.z - g.z; p.ch.g.position.x = q.x; p.ch.g.position.z = q.z; p.ch.g.position.y = p.y ?? R.y; const inv = R.group.worldToLocal(p.ch.g.position); p.ch.g.position.copy(inv); p.ch.g.rotation.y = q.h - R.group.rotation.y; taken.push(q); };
  for (const p of R.people) {
    if (p === R.clerk || p.play !== undefined) continue; p.play = null;
    const wh = p.h + R.group.rotation.y;
    let best = null, bd = 3.7; for (const s of R.spots || []) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd && (PLACE[s.act] || s.act === 'drinks')) { bd = d; best = s; } }
    const play = (b) => { p.play = { b, g: 'idle', t: rnd() * 3, next: rnd() * 6 }; };
    if (!best) { play('mingle'); p.play.talk = p.pose === 'chat'; continue; }
    if (DEALT.has(best.act) && p.pose === 'chat' && away(wh, best.h)) { play(best.act === 'craps' ? 'craps' : 'deal'); p.play.deals = true; continue; }
    if (best.act === 'drinks') { play('mingle'); p.play.talk = p.pose === 'chat'; p.play.drinks = p.pose === 'chat' && rnd() < 0.8; if (!R.store?.layout && p.pose === 'chat') { play('bar'); p.play.drinks = rnd() < 0.8; put(p, { x: p.x + Math.sin(wh) * 0.4, z: p.z + Math.cos(wh) * 0.4, h: wh }); } continue; }
    const s = seatsOf(best, R).filter((q) => !taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 0.4)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 1.3 || best.act === 'wheel') { if (best.act === 'craps') play('craps'); else play('mingle'); continue; }
    play(s.b); p.play.drinks = rnd() < 0.35; put(p, s);
  }
}
// what each does next, by place: [gesture, how likely]; some hold for a while
const NEXT = {
  slot: [['press', 6], ['win', 0.5], ['lose', 0.8]], vp: [['press', 6], ['win', 0.5], ['lose', 0.6]], card: [['peek', 2], ['tap', 2.4], ['bet', 2], ['win', 0.6], ['lose', 0.8], ['fold', 0.6]], poker: [['peek', 3], ['bet', 2], ['tap', 1.4], ['fold', 0.9], ['win', 0.4]],
  keno: [['press', 3], ['win', 0.4], ['lose', 0.6]], race: [['press', 2], ['follow', 2], ['win', 0.5], ['lose', 0.6]], rail: [['bet', 3], ['follow', 2.4], ['win', 0.8], ['lose', 0.8]], craps: [['bet', 2], ['throw', 1.2], ['follow', 2], ['win', 1], ['lose', 0.6]], bar: [['talk', 2]], mingle: [['talk', 1]],
};
export function folkAct(p, R, dt) {
  if (p.play === undefined) folk(R);
  const q = p.play; if (!q) return null; q.t += dt;
  const d = PLAY_SECS[q.g];
  if (d ? q.t >= d : q.t >= q.next) {
    q.t = 0; const was = q.g; q.g = 'idle'; q.next = 1.2 + rnd() * 5;
    if (was === 'idle' || (was === 'press' && q.b === 'slot')) {
      if (was === 'press') { q.g = 'lean'; q.next = 1.6 + rnd(); }
      else if (q.deals && q.b === 'deal') { q.g = 'deal'; }
      else if (q.deals) q.g = 'idle';
      else if (q.drinks && rnd() < 0.35) q.g = 'sip';
      else { const L = NEXT[q.b] || NEXT.mingle; let n = rnd() * L.reduce((a, l) => a + l[1], 0); for (const [g, w] of L) if ((n -= w) <= 0) { q.g = g; break; } if (!PLAY_SECS[q.g]) q.next = 2 + rnd() * 4; }
    }
  }
  if (q.drinks) C?.drink?.folk(p, q);
  if (q.b === 'mingle' && q.g !== 'sip') return q.talk ? null : { idle: true };
  return { act: { n: playName(q.b, q.g), k: d ? Math.min(1, q.t / d) : 0, side: 1 } };
}
export { glassSpot };
