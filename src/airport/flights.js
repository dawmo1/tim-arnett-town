// The timetable and every aircraft's place on it, worked out from the shared clock alone: the same second gives the same
// plane in the same spot in everyone's game, with nothing sent. No three.js in here (tools and tests run it in node).
// Airliners land on runway 27 from the east, turn off at J, cross to F and come down the apron to their stands; they push
// back onto F, go out along A to the far end and take off to the west. Everyone moves the same way round, so nobody meets
// nose to nose. One landing every S seconds, one take-off in the gap after it, each stand once a cycle.
import { STANDS } from './layout.js';

export const S = 100, N = STANDS.length, CYCLE = S * N; // seconds
const TD = 380, V0 = 68, VR = 74;                       // touchdown past the threshold (m), landing and lift-off speeds (m/s)
const A = [7261, 8289], B = [4206.7, 8228.3], RL = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / RL, (B[1] - A[1]) / RL];
const onRwy = (l) => [A[0] + U[0] * l, A[1] + U[1] * l];
export const RWY_H = Math.atan2(U[0], U[1]);

export const AIRLINES = {
  QJ: { n: 'QuadJet Airways', c: 'QJ' }, CB: { n: 'Corn Belt Air', c: 'CB' }, AG: { n: 'Allegedly Air', c: 'AG' }, PP: { n: 'Parcel Pilot Air Cargo', c: 'PP' }, GR: { n: 'Gravy Boat Freight', c: 'GB' },
};
const CITY = { QJ: [['Chicago', 'ORD'], ['Denver', 'DEN'], ['Dallas', 'DFW'], ['Charlotte', 'CLT'], ['Atlanta', 'ATL'], ['Minneapolis', 'MSP']], CB: [['Des Moines', 'DSM'], ['Chicago', 'ORD'], ['Omaha', 'OMA'], ['St. Louis', 'STL'], ['Peoria', 'PIA']], AG: [['Las Vegas', 'LAS'], ['Orlando', 'SFB'], ['Phoenix', 'AZA'], ['Tampa Bay', 'PIE'], ['Nashville', 'BNA']], PP: [['Louisville', 'SDF'], ['Memphis', 'MEM'], ['Rockford', 'RFD']], GR: [['Kansas City', 'MCI'], ['Rockford', 'RFD']] };
// aircraft: nose wheel to main wheels (wb), nose to nose wheel (nw), length, half span, seat of the cabin door
export const FROM = 440, UNTIL = 230; // seconds before the landing / after the take-off roll starts: it comes in over the map's east edge and is gone past its west one
export const TYPES = { n: { wb: 12.8, nw: 5, len: 37.6, hs: 17.6 }, r: { wb: 11.4, nw: 3.4, len: 32, hs: 12.4 }, c: { wb: 10.2, nw: 3, len: 27, hs: 13.6 } };

// ---------- paths ----------
// a polyline with its corners rounded, sampled every metre
function smooth(pts, R = 28) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]], r0 = c[2] ?? R, a = Math.hypot(p[0] - c[0], p[1] - c[1]), b = Math.hypot(n[0] - c[0], n[1] - c[1]), d = Math.min(r0, a * 0.49, b * 0.49), q = (o, l) => [c[0] + (o[0] - c[0]) / l * d, c[1] + (o[1] - c[1]) / l * d], s = q(p, a), e = q(n, b);
    for (let k = 0; k <= 12; k++) { const t = k / 12, w = 1 - t; out.push([w * w * s[0] + 2 * w * t * c[0] + t * t * e[0], w * w * s[1] + 2 * w * t * c[1] + t * t * e[1]]); }
  }
  out.push(pts[pts.length - 1]);
  const P = [[out[0][0], out[0][1]]]; let need = 1, L = 0; for (let i = 1; i < out.length; i++) { let [x, z] = out[i - 1]; const l = Math.hypot(out[i][0] - x, out[i][1] - z); let s = 0; while (l - s >= need) { s += need; need = 1; P.push([x + (out[i][0] - x) * s / l, z + (out[i][1] - z) * s / l]); } need -= l - s; L += l; }
  void L; P.push([out[out.length - 1][0], out[out.length - 1][1]]); return P;
}
// the nose wheel runs along P; the main wheels trail behind it (heading at each sample)
function trail(P, wb, h0) { const H = new Float32Array(P.length); let h = h0 ?? Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]), mx = P[0][0] - Math.sin(h) * wb, mz = P[0][1] - Math.cos(h) * wb; for (let i = 0; i < P.length; i++) { h = Math.atan2(P[i][0] - mx, P[i][1] - mz); mx = P[i][0] - Math.sin(h) * wb; mz = P[i][1] - Math.cos(h) * wb; H[i] = h; } return H; }
// time to each sample: cap(i, turn) the speed allowed there, then what the brakes and engines make of it
function clock(P, { v0 = 0, v1 = 0, cap, acc = 0.55, dec = 0.8, hard = () => 0 }) {
  const n = P.length, v = new Float32Array(n), T = new Float32Array(n), D = (i) => Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 8)], b = P[i], c = P[Math.min(n - 1, i + 8)]; const t = Math.abs(((Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]) + 9.42478) % 6.28319) - 3.14159); v[i] = i && i < n - 1 ? cap(i, i < 8 || i > n - 9 ? 0 : t) : 99; }
  v[0] = v0 || 0.3; v[n - 1] = v1 || 0.25; for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * (hard(i) || dec) * D(i + 1))); for (let i = 1; i < n; i++) { v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * D(i))); T[i] = T[i - 1] + D(i) / Math.max(0.15, (v[i] + v[i - 1]) / 2); }
  return { v, T };
}
const find = (T, t) => { let a = 0, b = T.length - 1; if (t <= 0) return 0; if (t >= T[b]) return b; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } return a + (t - T[a]) / (T[b] - T[a] || 1); };

// how each stand is reached: from the turn-off to the apron lane, then the stand
const J = [[5437, 8253, 60], [5438, 8111], [5441, 8010, 40], [5496, 7927], [5543, 7866], [5576, 7823, 30], [5631, 7767, 30]];
const F = [[5631, 7767], [5950, 8009], [6043, 8054]], FD = [(5950 - 5651) / 375.4, (8009 - 7782) / 375.4];
const onF = (x, z) => { const l = (x - 5651) * FD[0] + (z - 7782) * FD[1]; return [5651 + FD[0] * l, 7782 + FD[1] * l]; };
const OUT = [[5950, 8009, 40], [6043, 8060, 40], [6100, 8085, 30], [7200, 8107.5, 40], [7244, 8130, 36], [7243, 8196]];
const LINEUP = [[7243, 8196], [7241, 8262, 0]];
function plan(st, i) {
  const ty = TYPES[st.k], d = [Math.sin(st.h), Math.cos(st.h)], stop = [st.x - d[0] * ty.nw, st.z - d[1] * ty.nw], back = (l) => [st.x - d[0] * l, st.z - d[1] * l];
  let way, join; // (join: where on the apron it stands once it's been pushed back, already facing the way out)
  if (st.k === 'c') { way = [[5631, 7767, 30], [5648 + (i % 2) * 30, 7730, 24], [st.x, 7690, 26], stop]; }
  else if (st.id === 'A4' || st.id === 'A2') { way = [[5631, 7767, 30], [5950, 8009, 40], [6004, 8036, 30], [6042, 7990, 34], [6043, st.z + 32, 32], back(62), stop]; }
  else if (st.id === 'B15') way = [[...back(116), 50], stop];
  else { // the lane, then a turn in from it
    const s = -(FD[0] * d[1] - FD[1] * d[0]), t = ((st.x - 5651) * FD[1] - (st.z - 7782) * FD[0]) / (d[0] * FD[1] - d[1] * FD[0]); void s; const X = back(t); way = [[5631, 7767, 30], [X[0], X[1], 46], back(Math.min(t - 6, 58)), stop];
  }
  const land = [onRwy(TD), [...onRwy(1822), 60], ...J.slice(1, -1), ...way], P = smooth(land), H = trail(P, ty.wb), rwyEnd = 1822 - TD - 70;
  const c = clock(P, { v0: V0, cap: (k, t) => (k < rwyEnd ? 80 : k > P.length - 45 ? 3 : t > 0.25 ? 6 : t > 0.1 ? 8 : 12), hard: (k) => (k < rwyEnd ? 1.75 : 0) });
  // pushed back along the way it came in, until it's lined up on the lane; A2 / A4 likewise on theirs
  let pb = P.length - 1; const near = st.id === 'A4' || st.id === 'A2' ? null : 1; { const want = near ? Math.atan2(FD[0], FD[1]) : null; for (; pb > 40; pb--) { const dh = near && st.k !== 'c' ? Math.abs(((H[pb] - want + 9.42478) % 6.28319) - 3.14159) : 1; if (dh < 0.05) break; if (P.length - 1 - pb > (st.k === 'c' ? 58 : st.id === 'B15' ? 64 : near ? 175 : 92)) break; } }
  const pushL = P.length - 1 - pb, push = clock(P.slice(pb).reverse(), { cap: () => 1.9, acc: 0.25, dec: 0.3 });
  // out: from there along the lane and A to the hold, then onto the runway
  let ow; const q = P[pb], fw = [q[0] + Math.sin(H[pb]) * 26, q[1] + Math.cos(H[pb]) * 26];
  if (st.k === 'c') ow = [q, [st.x, 7636, 20], [5622, 7652, 24], [5612, 7730, 36], [5660, 7789, 30], ...OUT]; // (turned round on the open concrete)
  else if (!near) ow = [q, fw, [6042, 7940, 34], [6032, 8040, 24], ...OUT.slice(1)];
  else if (st.id === 'B15') ow = [q, [5640, 7741.6, 26], [5668, 7795, 26], ...OUT]; // (round to the right onto the lane)
  else { const g = onF(fw[0] + 20, fw[1] + 14); ow = g[0] < 5900 ? [q, fw, g, ...OUT] : [q, fw, ...OUT]; }
  const oP = smooth(ow), oH = trail(oP, ty.wb, H[pb]), oc = clock(oP, { cap: (k, t) => (t > 0.25 ? 6 : t > 0.1 ? 8 : oP[k][0] > 6120 ? 15 : 11) });
  const lP = smooth([OUT[OUT.length - 1], [7242, 8272, 34], onRwy(75)]), lH = trail(lP, ty.wb, oH[oH.length - 1]), lc = clock(lP, { v0: 0, v1: 0.3, cap: () => 7 });
  const inT = c.T[c.T.length - 1], pushT = push.T[push.T.length - 1], outT = oc.T[oc.T.length - 1], lineT = lc.T[lc.T.length - 1];
  return { st, ty, P, H, c, inT, push, pushT, pushL, pb, oP, oH, oc, outT, lP, lH, lc, lineT };
}
export const PLANS = STANDS.map(plan);
// the order the stands are filled in (a landing slot each), the take-off slot after its landing, and any wait on the way in
export const ORDER = [6, 5, 0, 9, 8, 2, 1, 3, 4, 7];
export const TUNE = { extra: new Array(N).fill(0), wait: new Array(N).fill(0) };
const TO = CYCLE + 50; // the take-off roll starts this long after the same aircraft landed
const START = 34;      // engines running up on the apron before it taxis

// ---------- the timetable ----------
const hash = (n) => { let h = (n * 374761393) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// the n-th landing slot since the epoch: who's in it (or null, more often at night: hour(sec) is the game's own clock)
export function flight(n) {
  const slot = ((n % N) + N) % N, si = ORDER[slot], st = STANDS[si], r = hash(n * 7 + 3); if (r > 0.93) return null;
  const q = hash(n * 13 + 5), al = st.k === 'c' ? (q < 0.6 ? 'PP' : 'GR') : st.k === 'r' ? (q < 0.5 ? 'QJ' : 'CB') : q < 0.62 ? 'QJ' : 'AG', C = CITY[al], a = C[Math.floor(hash(n * 17 + 1) * C.length)], b = C[Math.floor(hash(n * 19 + 11) * C.length)], no = 100 + Math.floor(hash(n * 23 + 7) * 880) * 2;
  const p = PLANS[si], td = n * S, on = td + p.inT + TUNE.wait[si], roll = td + TO + S * TUNE.extra[si], hold = roll - p.lineT - 4, taxi = hold - 14 - p.outT, push = taxi - START - p.pushT;
  return { n, si, st, k: st.k, al, from: a, to: b, no, code: `${AIRLINES[al].c}${no + 1}`, codeOut: `${AIRLINES[al].c}${no + 2}`, td, on, push, taxi, hold, roll };
}
// where a flight is at time t (seconds of the shared clock), or null when it isn't in the sky or on the field.
// y is height over the ground on the ground (g true), over the runway's height in the air
export function where(f, t, o = {}) {
  const p = PLANS[f.si], ty = p.ty; if (t < f.td - FROM || t > f.roll + UNTIL) return null;
  Object.assign(o, { f, x: 0, z: 0, h: 0, y: 0, pitch: 0, roll: 0, g: true, v: 0, gear: 1, flap: 0, spoil: 0, rev: 0, eng: 0.25, steer: 0, ph: '', tph: 0 });
  const put = (P, H, i, C) => { const k = Math.min(P.length - 2, Math.floor(i)), u = i - k, a = P[k], b = P[k + 1]; let d = H[k + 1] - H[k]; if (d > 3) d -= 6.28319; else if (d < -3) d += 6.28319; o.h = H[k] + d * u; const nx = a[0] + (b[0] - a[0]) * u, nz = a[1] + (b[1] - a[1]) * u, l = ty.wb; o.x = nx - Math.sin(o.h) * l; o.z = nz - Math.cos(o.h) * l; o.v = C.v[k] + (C.v[k + 1] - C.v[k]) * u; o.steer = Math.atan2(b[0] - a[0], b[1] - a[1]) - o.h; if (o.steer > 3.14159) o.steer -= 6.28319; if (o.steer < -3.14159) o.steer += 6.28319; };
  // (x, z is the point between the main wheels: what the models are built round)
  const air = (l, y) => { const [x, z] = onRwy(l); o.x = x; o.z = z; o.h = RWY_H; o.y = y; o.g = false; };
  let s = t - f.td;
  if (s < 0) { // down the glide path (3 degrees), easing into the flare
    const d = -s * V0 * (1 + Math.min(0.12, -s * 0.0012)), g = d * 0.0524, fl = 11, y = g > fl * 2 ? g - fl : g * g / (fl * 4); air(TD - d - ty.wb, Math.min(900, y)); o.v = V0 * 1.06; o.ph = 'final'; o.tph = -s; o.pitch = s > -6 ? 0.045 + 0.05 * (1 + s / 6) : 0.045; o.gear = Math.min(1, Math.max(0, (130 + s) / 9)); o.flap = Math.min(1, Math.max(0, (150 + s) / 25)); o.eng = s > -3 ? 0.2 : 0.45; o.roll = Math.sin(t * 0.7 + f.n) * 0.012; return o;
  }
  if (t < f.on) {
    const w = TUNE.wait[f.si]; if (w && s > p.wT) s = Math.max(p.wT, s - w); put(p.P, p.H, find(p.c.T, s), p.c); o.ph = s < 40 && o.v > 16 ? 'roll' : 'in'; o.tph = s; o.pitch = 0.095 * Math.max(0, 1 - s / 3.5); o.spoil = o.ph === 'roll' ? Math.min(1, s / 1.2) : 0; o.rev = s > 1.5 && o.v > 30 ? 1 : 0; o.eng = o.rev ? 0.85 : 0.22; o.flap = Math.max(0, 1 - Math.max(0, s - 45) / 20); return o;
  }
  const at = p.P.length - 1;
  if (t < f.push) { put(p.P, p.H, at, p.c); o.v = 0; o.ph = 'gate'; o.tph = t - f.on; o.left = f.push - t; o.eng = Math.max(0, 0.22 - o.tph * 0.02); o.steer = 0; return o; }
  if (t < f.taxi - START) { const i = find(p.push.T, t - f.push); put(p.P, p.H, at - i, { v: { length: 2 } }); o.v = -1.5; o.ph = 'push'; o.tph = t - f.push; o.eng = Math.max(0, Math.min(0.22, (t - f.push - p.pushT * 0.5) * 0.02)); return o; }
  if (t < f.taxi) { put(p.P, p.H, p.pb, p.c); o.v = 0; o.steer = 0; o.ph = 'start'; o.tph = t - f.taxi + START; o.flap = 0.4 * Math.min(1, o.tph / 20); return o; }
  o.flap = 0.4;
  if (t < f.hold) { const i = find(p.oc.T, t - f.taxi); put(p.oP, p.oH, i, p.oc); if (i >= p.oP.length - 1.01) o.v = 0; o.ph = o.v ? 'out' : 'hold'; o.tph = t - f.taxi; return o; }
  if (t < f.roll) { const i = find(p.lc.T, t - f.hold); put(p.lP, p.lH, i, p.lc); if (i >= p.lP.length - 1.01) o.v = 0; o.ph = 'line'; o.tph = t - f.hold; o.eng = t > f.roll - 4 ? 0.7 : 0.25; return o; }
  s = t - f.roll; const acc = 2.35, tr = VR / acc, l0 = 75, lr = VR * VR / (2 * acc); // the roll, then up at a steady climb, a slow turn once it's away
  o.eng = 1; o.tph = s;
  if (s < tr) { air(l0 - ty.wb + acc * s * s / 2, 0); o.g = true; o.v = acc * s; o.ph = 'takeoff'; o.pitch = 0.14 * Math.max(0, Math.min(1, (s - tr + 3) / 3)); return o; }
  const a = s - tr, v = VR + Math.min(14, a * 0.5), d = VR * a + Math.min(a, 28) ** 2 * 0.25 + Math.max(0, a - 28) * 14, y = Math.min(950, a < 5 ? a * a * 1.35 : 33.75 + (a - 5) * 11.5); air(l0 - ty.wb + lr + d, y);
  o.v = v; o.ph = 'climb'; o.pitch = 0.14 + 0.07 * Math.min(1, a / 5); o.gear = Math.max(0, 1 - Math.max(0, a - 4) / 8); o.flap = 0.4 * Math.max(0, 1 - Math.max(0, a - 18) / 12); return o;
}
// every flight that's anywhere about at time t
export function active(t) { const a = []; for (let n = Math.floor((t - TO - S * 2 - UNTIL) / S); n <= Math.ceil((t + FROM) / S); n++) { const f = flight(n); if (f && t >= f.td - FROM && t <= f.roll + UNTIL) a.push(f); } return a; }

// the terminal's boards: the next landings and take-offs. st: what the board says
export function board(t, dep, n = 9) {
  const out = []; for (let k = Math.floor((t - TO - S) / S); out.length < n + 6 && k < t / S + 24; k++) {
    const f = flight(k); if (!f || f.k === 'c') continue; const at = dep ? f.roll : f.on; if (at < t - (dep ? 40 : 150)) continue;
    const st = dep ? (t > f.roll ? 'Departed' : t > f.push ? 'Gate closed' : t > f.push - 60 ? 'Final call' : t > f.push - 210 ? 'Boarding' : 'On time') : t > f.on ? 'Arrived' : t > f.td ? 'Landed' : t > f.td - 120 ? 'Approaching' : 'On time';
    out.push({ at, f, code: dep ? f.codeOut : f.code, city: (dep ? f.to : f.from)[0], gate: f.st.id, st, al: f.al });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, n);
}

// ---------- light aircraft: two on the south ramp, each out for a hop off runway 5/23 once every GP seconds ----------
const GP = 720, GA0 = [5151.2, 9059.5], GA1 = [5954.8, 8359.5], GL = Math.hypot(GA1[0] - GA0[0], GA1[1] - GA0[1]), GU = [(GA1[0] - GA0[0]) / GL, (GA1[1] - GA0[1]) / GL], gat = (l, w = 0) => [GA0[0] + GU[0] * l - GU[1] * w, GA0[1] + GU[1] * l + GU[0] * w];
export const GA = [0, 1].map((i) => {
  const px = 5690 + i * 26, wb = 1.6;
  const out = smooth([[px, 8888], [px + 2, 8842, 16], [px + 30, 8809, 16], [6140, 8811, 34], [6165, 8780, 30], [6166, 8520, 40], [6090, 8494, 30], [5972, 8490, 26], [5972, 8400, 22], gat(GL - 20)]), oH = trail(out, wb, Math.PI), oc = clock(out, { cap: (k, t) => (t > 0.15 ? 5 : 9) });
  const fly = []; // take-off to the south-west, a wide turn over the river bottom and back in on 5 (metres along the runway, off it, height)
  { const pts = [[GL - 20, 0, 0], [GL - 260, 0, 0], [500, 0, 34], [0, 0, 74], [-900, 0, 140], [-1900, -260, 190], [-2900, -760, 210], [-3700, -560, 205], [-3900, 0, 190], [-3500, 0, 176], [-2000, 0, 104], [-900, 0, 52], [-250, 0, 19], [60, 0, 3], [170, 0, 0]], P = pts.map(([l, w]) => { const [x, z] = gat(l, w); return [x, z]; });
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), n = pts.length; for (let k = 0; k < n - 1; k++) { const L = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]), m = Math.max(2, Math.round(L / 8)), q = (j) => P[Math.max(0, Math.min(n - 1, j))], y = (j) => pts[Math.max(0, Math.min(n - 1, j))][2]; for (let j = 0; j < m; j++) { const t = j / m; fly.push([cr(q(k - 1)[0], q(k)[0], q(k + 1)[0], q(k + 2)[0], t), cr(q(k - 1)[1], q(k)[1], q(k + 1)[1], q(k + 2)[1], t), Math.max(0, k === 0 || k === n - 2 ? y(k) * (1 - t) * (1 - t) : cr(y(k - 1), y(k), y(k + 1), y(k + 2), t))]); } } fly.push([...P[n - 1], 0]); }
  const fT = new Float32Array(fly.length), fv = new Float32Array(fly.length); fv[0] = 1; for (let k = 1; k < fly.length; k++) { const d = Math.hypot(fly[k][0] - fly[k - 1][0], fly[k][1] - fly[k - 1][1]); const left = fly.length - k; fv[k] = Math.min(left < 90 ? 30 : 42, Math.sqrt(fv[k - 1] ** 2 + 2 * 2.6 * d)); fT[k] = fT[k - 1] + d / Math.max(1, (fv[k] + fv[k - 1]) / 2); }
  const back = smooth([gat(170), gat(520, 0).concat(30), [5520, 8752, 24], [5592, 8808, 24], [px - 26, 8810, 18], [px - 2, 8842, 14], [px, 8888]]), bH = trail(back, wb), bc = clock(back, { v0: 30, cap: (k, t) => (k < 200 ? 40 : t > 0.15 ? 5 : 9), hard: (k) => (k < 330 ? 2 : 0) });
  return { i, out, oH, oc, fly, fT, fv, back, bH, bc, wb };
});
export function light(i, t, o = {}) {
  const g = GA[i], A = 60, a = g.oc.T[g.out.length - 1], b = g.fT[g.fly.length - 1], c = g.bc.T[g.back.length - 1]; let s = ((t + i * 350) % GP + GP) % GP; Object.assign(o, { y: 0, pitch: 0, roll: 0, g: true, v: 0, eng: 0 });
  const on = (P, H, C, s2) => { const q = find(C.T, s2), k = Math.min(P.length - 2, Math.floor(q)), u = q - k; let d = H[k + 1] - H[k]; if (d > 3) d -= 6.28319; else if (d < -3) d += 6.28319; o.h = H[k] + d * u; o.x = P[k][0] + (P[k + 1][0] - P[k][0]) * u; o.z = P[k][1] + (P[k + 1][1] - P[k][1]) * u; o.v = C.v[k]; o.eng = 0.3; };
  if (s < A) { on(g.out, g.oH, g.oc, 0); o.v = 0; o.h = Math.PI; o.eng = s > 25 ? 0.25 : 0; return o; } s -= A;
  if (s < a) { on(g.out, g.oH, g.oc, s); return o; } s -= a; if (s < 12) { on(g.out, g.oH, g.oc, a); const w = Math.atan2(-GU[0], -GU[1]); o.h += (((w - o.h + 9.42478) % 6.28319) - 3.14159) * s / 12; o.v = 0; return o; } s -= 12;
  if (s < b) { const q = find(g.fT, s), k = Math.min(g.fly.length - 2, Math.floor(q)), u = q - k, A0 = g.fly[k], B0 = g.fly[k + 1], hd = (j) => { const p = g.fly[Math.max(0, j - 2)], r = g.fly[Math.min(g.fly.length - 1, j + 2)]; return Math.atan2(r[0] - p[0], r[1] - p[1]); }, h0 = hd(k), h1 = hd(k + 1); let d = h1 - h0; if (d > 3) d -= 6.28319; else if (d < -3) d += 6.28319; o.h = h0 + d * u; o.x = A0[0] + (B0[0] - A0[0]) * u; o.z = A0[1] + (B0[1] - A0[1]) * u; o.y = A0[2] + (B0[2] - A0[2]) * u; o.v = g.fv[k]; o.g = o.y < 0.05; o.eng = s > b - 40 ? 0.35 : 1; o.pitch = o.g ? 0 : Math.max(-0.12, Math.min(0.2, (B0[2] - A0[2]) / 9)) + 0.03; o.roll = Math.max(-0.6, Math.min(0.6, -d * 5)); return o; } s -= b;
  if (s < c) { on(g.back, g.bH, g.bc, s); return o; } on(g.back, g.bH, g.bc, c); o.v = 0; o.eng = 0; { const k = Math.min(1, (s - c) / 14); o.h += (((Math.PI - o.h + 9.42478) % 6.28319) - 3.14159) * k; } return o;
}
