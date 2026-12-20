// Online data budget: the pure parts (no three.js, no Firebase) so tools can run them in node too.
//
// Interest management. The map is cut into 600 m cells. Fast state lives per cell in rooms/WORLD/cells/{cell}:
//   p/{uid}   a player's full-rate state (the same 24-entry array as players/{uid}/s, plus velocity at 24-25)
//   v/{vid}   a car's motion (x, y, z, h, velocity, turn rate, lamps) from whoever drives / simulates it
//   a/{owner} the ambient people (p/{id}) and traffic (c/{id}) that player simulates for their group (ambnet.js)
// A client listens to the 3x3 cells around it (everything within 600 m, some of it out to 1.27 km). Everyone still
// listens to players/{uid} (name, look, area and a slow copy of s, every few seconds) and vehicles/{vid} (the full
// car record, written when something about it changes and every few seconds while it moves): enough for the
// player list, map blips and the police grouping.
//
// Dead reckoning: a fast record is only written when the receivers' prediction (last state + velocity x age) has
// drifted past a small error, a discrete field changed, or a heartbeat is due. Standing still sends nothing; a
// car cruising down a straight road sends a couple of updates a second instead of ten. Writes are deltas (only
// the fields that changed), so the server only forwards those.

export const CELL = 600;
export const cellXZ = (x, z) => [Math.floor(x / CELL), Math.floor(z / CELL)];
export const cellKey = (cx, cz) => cx + '_' + cz;
export const cellOf = (x, z) => cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
export const parseCell = (k) => { const i = k.indexOf('_', 1); return [+k.slice(0, i), +k.slice(i + 1)]; };
export function cellsAround(x, z, r = 1, out = new Set()) {
  const [cx, cz] = cellXZ(x, z);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) out.add(cellKey(cx + i, cz + j));
  return out;
}
// within one cell of each other (so each one's 3x3 covers the other)
export const cellsTouch = (ax, az, bx, bz) => Math.abs(Math.floor(ax / CELL) - Math.floor(bx / CELL)) <= 1 && Math.abs(Math.floor(az / CELL) - Math.floor(bz / CELL)) <= 1;
// the cell a moving writer files itself under: it keeps its cell until it's 40 m past the edge (no flapping)
export function stickyCell(cur, x, z, margin = 40) {
  if (cur) { const [cx, cz] = parseCell(cur); if (x >= cx * CELL - margin && x < (cx + 1) * CELL + margin && z >= cz * CELL - margin && z < (cz + 1) * CELL + margin) return cur; }
  return cellOf(x, z);
}

export const r1 = (v) => Math.round(v * 10) / 10;
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------- player state ----------
// s[0..23] as before (x, y, z, h, speed, vehicle, hp, stars, weapon, shot seq, shot x/y/z, search, last-known x/z,
// down, pose bits, pitch, K, seat, act, act k, away); fast records add s[24] = vx, s[25] = vz.
// How far each entry may drift before it's worth sending (0 = any change). x/z (0, 2) are checked against the
// receivers' extrapolation instead. Health (6) only matters to the others as alive or dead (bandwidth, 2026-12-19:
// regen sent a whole update every second or two): 10, and dying or coming back always goes (lifeChanged).
const TOL = [0, 0.4, 0, 0.12, 0.8, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.15, 0, 0, 0.15, 0, 0.8, 0.8];
export const LEAD = 1.5; // receivers extrapolate at most this long (s; 2026-12-19: was 1.0, so a walker or car going straight sent every 0.9 s)
// st: {last: array as sent, at: seconds}. Returns the delta {index: value} to send now, or null.
export function playerDelta(st, s, now, inVeh) {
  const L = st.last;
  if (!L) return null; // (the caller sends the whole array first)
  const age = Math.min(LEAD, now - st.at);
  let due = false;
  if (now - st.at < 0.125) return null; // 8 Hz at most (bandwidth, 2026-12-18: was 10)
  // the car carries them: its own motion record (cells/v) moves them on every screen, and the receivers put a driver or
  // passenger where the car is (updateRemotes), so x/z only go with something else that's due. 60 m is a backstop for
  // older clients during an update (they still ease towards s[0], s[2]: review NET-03; it was 6 m, a delta every 0.3 s
  // at 20 m/s that every watcher downloaded and ignored)
  if (inVeh) { if (Math.abs(s[0] - L[0]) > 60 || Math.abs(s[2] - L[2]) > 60) due = true; }
  else {
    const px = L[0] + (L[24] || 0) * age, pz = L[2] + (L[25] || 0) * age;
    if (Math.hypot(s[0] - px, s[2] - pz) > 0.5) due = true; // (2026-12-19: was 0.4; the receivers ease the correction in)
  }
  const life = (s[6] <= 0) !== (L[6] <= 0);
  if (life) due = true;
  if (!due) for (let i = 1; i < s.length; i++) {
    if (i === 2) continue;
    const t = TOL[i] ?? 0, a = s[i], b = L[i];
    if (inVeh && (i === 1 || i === 3 || i === 4 || i === 24 || i === 25)) continue;
    if (t ? Math.abs(a - b) > t : a !== b) { due = true; break; }
  }
  // moving: a heartbeat so the receivers' extrapolation never runs out
  if (!due && !inVeh && (s[24] || s[25]) && now - st.at > LEAD * 0.9) due = true;
  if (!due) return null;
  // What goes with it: x, z and anything discrete that changed, and the others only once they've moved by half their
  // tolerance (a walker's height, heading and speed wobble by a few hundredths every frame, and each one went with
  // every update). One that stays behind keeps its old value in s, which the caller keeps as what the others have.
  const d = {};
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === L[i]) continue;
    const t = i === 0 || i === 2 ? 0 : TOL[i] ?? 0;
    if (t && typeof s[i] === 'number' && typeof L[i] === 'number' && Math.abs(s[i] - L[i]) <= t * 0.5 && !(i === 6 && life)) { s[i] = L[i]; continue; }
    d[i] = s[i]; n++;
  }
  return n ? d : null;
}

// ---------- car motion ----------
// rec: {x, y, z, h, vx, vz, vy, w, t, l, (p, r)}. Predicted pose age seconds after rec, the way followNet (main.js)
// carries a car on: its velocity turned with its heading at w (an arc, like carPredict for traffic), and its height at
// vy. A straight line drifted off the outside of every corner (review NET-10: cars drawn 1.7-2.5 m off, planes more).
// Sender (vehDelta) and receiver (followNet) must use the same guess, or resends go up.
const P0 = { x: 0, z: 0, h: 0, y: 0, vx: 0, vz: 0 };
export function vehPredict(rec, age, out = { ...P0 }) {
  const a = Math.min(LEAD, Math.max(0, age)), w = rec.w || 0, vx = rec.vx || 0, vz = rec.vz || 0;
  out.h = rec.h + w * a; out.y = (rec.y || 0) + (rec.vy || 0) * a;
  if (Math.abs(w) < 1e-3 || (!vx && !vz)) { out.x = rec.x + vx * a; out.z = rec.z + vz * a; out.vx = vx; out.vz = vz; return out; }
  // the velocity's own angle (a sliding car's isn't its heading), turned by w x a
  const sp = Math.hypot(vx, vz), f0 = Math.atan2(vx, vz), f1 = f0 + w * a, k = sp / w;
  out.x = rec.x + k * (Math.cos(f0) - Math.cos(f1)); out.z = rec.z + k * (Math.sin(f1) - Math.sin(f0));
  out.vx = Math.sin(f1) * sp; out.vz = Math.cos(f1) * sp;
  return out;
}
const VKEYS = ['x', 'y', 'z', 'h', 'vx', 'vz', 'vy', 'w', 't', 'l', 'p', 'r'];
// st: {last, at}. rec: the motion record now. Returns the delta to send, or null.
export function vehDelta(st, rec, now) {
  const L = st.last;
  if (!L) return null;
  if (now - st.at < 0.125) return null;
  const P = vehPredict(L, now - st.at);
  const moving = rec.vx || rec.vz || rec.w;
  // (the height and the velocity against the guess too: a car turning steadily or a plane climbing steadily is on it)
  let due = Math.hypot(rec.x - P.x, rec.z - P.z) > 0.5 || Math.abs(rec.h - P.h) > 0.065 || Math.abs(rec.y - P.y) > 0.5 ||
    rec.l !== L.l || Math.hypot(rec.vx - P.vx, rec.vz - P.vz) > 1 || (!moving && (L.vx || L.vz || L.w)) ||
    (rec.p !== undefined && (Math.abs(rec.p - (L.p || 0)) > 0.05 || Math.abs(rec.r - (L.r || 0)) > 0.05));
  if (!due && moving && now - st.at > LEAD * 0.9) due = true;
  if (!due) return null;
  const d = {};
  for (const k of VKEYS) if (rec[k] !== undefined && rec[k] !== L[k]) d[k] = rec[k];
  return d;
}

// ---------- ambient people and traffic (ambnet.js) ----------
// A person: "x,z,h,vx,vz,pose,flags,shots". pose: bitmask over POSE_KEYS (base 36). flags: FL below.
export const POSE_KEYS = ['sit', 'chat', 'phone', 'handsUp', 'lean', 'smoke', 'drink', 'sweep', 'wash', 'stretch', 'preach', 'sign', 'dance', 'cower', 'aim', 'beg', 'playDead', 'text', 'cane', 'skate', 'film', 'point', 'clap', 'clutch', 'cover', 'cheer',
  'holdFace', 'browse', 'reel', 'panic']; // (2026-12-19, appended: older clients read only the first 26 bits; keep the total at 31 or fewer)
export const FL = { dead: 1, down: 2, gone: 4, swing: 8, gun: 16, bat: 32 };
export function packPed(x, z, h, vx, vz, pose, flags, shots) {
  return r1(x) + ',' + r1(z) + ',' + r2(h) + ',' + r1(vx) + ',' + r1(vz) + ',' + pose.toString(36) + ',' + flags + ',' + (shots % 36).toString(36);
}
export function unpackPed(d) {
  const a = String(d).split(',');
  return { x: +a[0] || 0, z: +a[1] || 0, h: +a[2] || 0, vx: +a[3] || 0, vz: +a[4] || 0, pose: parseInt(a[5] || '0', 36) || 0, flags: +a[6] || 0, shots: parseInt(a[7] || '0', 36) || 0 };
}
// A car: "x,z,h,speed,turn rate,bits". bits: 1 braking, 2 left signal, 4 right signal, 8 hazards
export function packCar(x, z, h, sp, w, bits) { return r1(x) + ',' + r1(z) + ',' + r3(h) + ',' + r1(sp) + ',' + r3(w) + ',' + bits; }
export function unpackCar(d) { const a = String(d).split(','); return { x: +a[0] || 0, z: +a[1] || 0, h: +a[2] || 0, sp: +a[3] || 0, w: +a[4] || 0, bits: +a[5] || 0 }; }
// where a car sent as c is, age seconds later (an arc at its turn rate)
export function carPredict(c, age) {
  const a = Math.min(2, Math.max(0, age)), w = c.w;
  if (Math.abs(w) < 1e-3) return { x: c.x + Math.sin(c.h) * c.sp * a, z: c.z + Math.cos(c.h) * c.sp * a, h: c.h };
  const h2 = c.h + w * a, k = c.sp / w;
  return { x: c.x + k * (Math.cos(c.h) - Math.cos(h2)), z: c.z + k * (Math.sin(h2) - Math.sin(c.h)), h: h2 };
}
export const pedPredict = (p, age) => { const a = Math.min(1.5, Math.max(0, age)); return { x: p.x + p.vx * a, z: p.z + p.vz * a }; };
// Should an ambient record be re-sent? last/now unpacked, age seconds since last was sent. k: how loose to be (1 next
// to another player in the group, up to 5 for something nobody else is near: farK in ambnet.js; bandwidth 2026-12-19)
export function pedDue(last, now, age, k = 1) {
  if (!last) return true;
  if (last.pose !== now.pose || last.flags !== now.flags || last.shots !== now.shots) return true;
  const P = pedPredict(last, age);
  if (Math.hypot(now.x - P.x, now.z - P.z) > 1.2 * k) return true; // (bandwidth, 2026-12-18: was 0.6 / 0.7)
  if (Math.hypot(now.vx - last.vx, now.vz - last.vz) > 1.0 * k) return true;
  return Math.abs(Math.atan2(Math.sin(now.h - last.h), Math.cos(now.h - last.h))) > 0.6 && Math.hypot(now.vx, now.vz) < 0.2 && k < 2; // turned on the spot
}
export function carDue(last, now, age, k = 1) {
  if (!last) return true;
  // signals and hazards always; brake lights alone only up close (they flicker on and off in stop-go traffic, and
  // were a fifth of all traffic updates)
  if ((last.bits | 1) !== (now.bits | 1) || (last.bits !== now.bits && k < 1.5)) return true;
  const P = carPredict(last, age);
  if (Math.hypot(now.x - P.x, now.z - P.z) > 1.4 * k) return true; // (bandwidth, 2026-12-18: was 0.9 / 0.08 / 1.2 / 0.08)
  if (Math.abs(Math.atan2(Math.sin(now.h - P.h), Math.cos(now.h - P.h))) > Math.min(0.4, 0.11 * k)) return true;
  // (a change of turn rate alone waits for the position or heading to drift: 2026-12-19, was 0.11, the top reason)
  return Math.abs(now.sp - last.sp) > 1.8 * k || Math.abs(now.w - last.w) > 0.2 * k;
}

// A seeded Math.random for the length of fn(): every client that builds a person or a street scene from the same
// seed gets the same looks, props and layout without anything else being sent. three.js draws a random id for every
// object, material and geometry it makes (and caches differ from one screen to the next), so its calls get the real
// Math.random and don't shift our sequence. (A stack check per call: ~2 us, a few hundred calls per person built.)
export function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let seeded = 0;
export function withSeed(seed, fn) {
  const keep = Math.random, rng = mulberry(seed | 0), lim = Error.stackTraceLimit;
  if (!seeded++) Math.random = () => { if (free) return REAL(); Error.stackTraceLimit = 2; const s = new Error().stack; Error.stackTraceLimit = lim; return s && s.includes('three.module') ? REAL() : cur(); };
  const prev = cur; cur = rng;
  try { return fn(); } finally { cur = prev; if (!--seeded) Math.random = keep; }
}
const REAL = Math.random;
let cur = REAL, free = 0;
// fn() makes only three.js objects (a person's skeleton clone, their material): its Math.random calls are the real
// one without the stack check (people/rig.js buildPerson; a person's clone was ~100 checks, most of a spawn's cost)
export function unseeded(fn) { free++; try { return fn(); } finally { free--; } }
