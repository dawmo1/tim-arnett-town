// People at a casino game, a bar or a table: sitting on the chair, forearms on the rail, pressing the button, peeking at
// the cards, pushing chips, throwing dice, cheering, sipping a drink, and the dealers' side of it (2026-12-22, Dain: "people
// sit down to play slots or lean in on the table for poker or anything else").
//
// A play act is a place (BASES: the furniture it fits, in metres from where the person sits or stands) and a gesture
// (GESTURES: a few key moments that move the lean, the head and the hands away from the place's rest). Its name is
// "pl_<base>_<gesture>", so it goes over the network as one of anim.js's codes; other screens run its clock themselves
// (remotePlay). The body comes from playPose (one hook in pose.js), the hands are put on their exact spots by playHands
// (one hook in ik.js). Spots are [f forward, u up from the floor, s to the left], of the wrist.
import * as THREE from 'three';

// only ever append: both orders make the network codes
const BASES = {
  // top: the seat's height; hip: how far forward of the chair's middle they sit; feet: [f, u, s]; lean / head: degrees at rest
  slot: { top: 0.65, hip: 0.09, feet: [0.4, 0, 0.13], lean: 17, head: -6, L: [0.5, 0.92, 0.2], R: [0.55, 0.93, -0.22], hit: [0.615, 0.915, -0.26], glass: [0.7, 0.84, 0.36] },
  vp: { top: 0.65, hip: 0.09, feet: [0.4, 0, 0.13], lean: 19, head: 0, L: [0.55, 0.84, 0.2], R: [0.58, 0.85, -0.2], hit: [0.65, 0.835, -0.18], glass: [0.7, 0.78, 0.34] },
  card: { top: 0.65, hip: 0.05, feet: [0.36, 0, 0.13], lean: 19, head: 2, L: [0.5, 0.995, 0.17], R: [0.52, 0.995, -0.17], cards: [0.6, 0.93, 0.05], bet: [0.68, 0.93, -0.06], glass: [0.56, 0.86, 0.34] },
  poker: { top: 0.55, hip: 0.05, feet: [0.42, 0, 0.14], lean: 20, head: 2, L: [0.46, 0.985, 0.18], R: [0.48, 0.985, -0.18], cards: [0.58, 0.915, 0.04], bet: [0.68, 0.915, -0.08], glass: [0.54, 0.84, 0.36] },
  keno: { top: 0.65, hip: 0.07, feet: [0.38, 0, 0.13], lean: 12, head: -14, L: [0.5, 0.86, 0.2], R: [0.55, 0.87, -0.22], hit: [0.68, 0.9, -0.08], glass: [0.62, 0.79, 0.34] },
  race: { top: 0.65, hip: 0.09, feet: [0.36, 0, 0.13], lean: 14, head: -14, L: [0.55, 0.81, 0.2], R: [0.57, 0.82, -0.2], hit: [0.66, 0.81, -0.22], glass: [0.7, 0.755, 0.33] },
  rail: { stand: 1, lean: 15, head: 4, L: [0.4, 0.93, 0.24], R: [0.4, 0.93, -0.24], bet: [0.74, 0.9, -0.12], glass: [0.52, 0.815, 0.34] },
  craps: { stand: 1, lean: 9, head: 10, L: [0.38, 1.135, 0.26], R: [0.38, 1.135, -0.26], bet: [0.66, 0.98, -0.12], glass: [0.37, 1.1, 0.36] },
  wheel: { stand: 1, lean: 0, head: -16, L: null, R: null },
  bar: { top: 0.81, hip: 0.03, feet: [0.3, 0.3, 0.12], lean: 15, head: -2, L: [0.44, 1.17, 0.2], R: [0.44, 1.17, -0.2], glass: [0.56, 1.115, 0.14] },
  deal: { stand: 1, lean: 10, head: 12, L: [0.56, 0.95, 0.2], R: [0.56, 0.95, -0.2], bet: [0.72, 0.94, 0.16] },
  tend: { stand: 1, lean: 3, head: 0, L: [0.42, 1.14, 0.24], R: [0.4, 1.14, -0.1] },
  mingle: { stand: 1, lean: 0, head: 0, L: null, R: null },
};
const GESTURES = ['idle', 'in', 'out', 'press', 'lean', 'win', 'lose', 'peek', 'bet', 'tap', 'fold', 'throw', 'follow', 'sip', 'pull', 'deal', 'talk', 'wipe', 'pour'];
export const PLAY_CODES = Object.keys(BASES).flatMap((b) => GESTURES.map((g) => `pl_${b}_${g}`));
const INFO = new Map(PLAY_CODES.map((n) => { const [, b, g] = n.split('_'); return [n, { base: b, g, B: BASES[b] }]; }));
export const isPlay = (n) => INFO.has(n);
export const playInfo = (n) => INFO.get(n);
export const playName = (b, g = 'idle') => `pl_${b}_${g}`;
export const seatTop = (b) => BASES[b]?.top || 0;
export const glassSpot = (b) => BASES[b]?.glass || null;
// how long each gesture takes (0: it holds until the next)
export const PLAY_SECS = { idle: 0, in: 0.55, out: 0.45, press: 0.42, lean: 0, win: 1.9, lose: 1.5, peek: 1.5, bet: 0.8, tap: 0.6, fold: 0.7, throw: 1.05, follow: 0, sip: 2.4, pull: 1.0, deal: 0.9, talk: 0, wipe: 0, pour: 2.0 };

// ---------- gestures: [moment 0..1, what's different from the place's rest] ----------
// lean / head / yaw / tilt / twist are added to the rest; L / R name a spot of the place (or 'rest'), or give one; up:
// arms posed by angle instead of a spot (cheering); drop: hands let go of their spots
const over = (p, u = 0.1, f = 0) => (p ? [p[0] + f, p[1] + u, p[2]] : null);
const KEYS = {
  press: (B) => [[0, {}], [0.3, { R: over(B.hit, 0.07, -0.02), lean: 4 }], [0.5, { R: B.hit, lean: 7, head: -3 }], [0.68, { R: over(B.hit, 0.05, -0.02), lean: 5 }], [1, {}]],
  lean: () => [[0, { lean: 9, head: -9 }]],
  win: (B) => (B.top ? [[0, {}], [0.16, { lean: -14, head: -12, up: 1 }], [0.34, { lean: -10, head: -8, up: 0.72 }], [0.5, { lean: -15, head: -14, up: 1 }], [0.68, { lean: -10, head: -6, up: 0.75 }], [0.86, { lean: -4, up: 0 }], [1, {}]]
    : [[0, {}], [0.16, { lean: -20, head: -14, up: 1, hop: 0.05 }], [0.3, { lean: -14, head: -8, up: 0.7 }], [0.46, { lean: -20, head: -14, up: 1, hop: 0.05 }], [0.62, { lean: -14, head: -8, up: 0.7 }], [0.84, { lean: -5, up: 0 }], [1, {}]]),
  lose: (B) => [[0, {}], [0.25, { lean: -13, head: 26, L: over(B.L, -0.01, -0.06), R: over(B.R, 0.02, -0.04) }], [0.42, { lean: -11, head: 24, yaw: 15 }], [0.56, { lean: -11, head: 24, yaw: -15 }], [0.7, { lean: -9, head: 20, yaw: 9 }], [1, {}]],
  peek: (B) => [[0, {}], [0.22, { lean: 13, head: 20, L: over(B.cards, 0.02), R: B.cards && [B.cards[0] - 0.02, B.cards[1] + 0.02, B.cards[2] - 0.12] }], [0.42, { lean: 15, head: 26, L: over(B.cards, 0.035), R: B.cards && [B.cards[0] - 0.03, B.cards[1] + 0.035, B.cards[2] - 0.13] }], [0.74, { lean: 15, head: 26, L: over(B.cards, 0.035), R: B.cards && [B.cards[0] - 0.03, B.cards[1] + 0.035, B.cards[2] - 0.13] }], [1, {}]],
  bet: (B) => { const b = B.bet || B.hit; return [[0, {}], [0.22, { R: [b[0] - 0.16, b[1] + 0.02, b[2] - 0.08], lean: 3, head: 6 }], [0.55, { R: b, lean: B.stand ? 22 : 13, head: B.stand ? 0 : 6 }], [0.7, { R: over(b, 0.05), lean: B.stand ? 18 : 10, head: 2 }], [1, {}]]; },
  tap: (B) => { const b = [B.R[0] + 0.1, (B.bet || B.hit)[1] + 0.01, B.R[2] + 0.03]; return [[0, {}], [0.22, { R: over(b, 0.08) }], [0.36, { R: b, lean: 3, head: 5 }], [0.5, { R: over(b, 0.07) }], [0.64, { R: b, lean: 3, head: 5 }], [1, {}]]; },
  fold: (B) => { const b = B.cards || B.hit; return [[0, {}], [0.2, { R: [b[0] - 0.05, b[1] + 0.02, b[2] - 0.06], lean: 5, head: 12 }], [0.42, { R: [b[0] + 0.12, b[1] + 0.06, b[2] - 0.1], lean: 9, head: 4 }], [0.66, { R: over(B.R, 0.05), lean: -7, head: -2, yaw: -10 }], [1, { lean: -3 }]]; },
  throw: () => [[0, {}], [0.3, { R: [0.12, 1.12, -0.36], lean: -7, head: 4, twist: -16 }], [0.46, { R: [0.3, 1.34, -0.24], lean: 8, head: 6, twist: 0 }], [0.56, { R: [0.56, 1.32, -0.06], lean: 22, head: 0, twist: 14 }], [0.76, { R: [0.54, 1.22, -0.02], lean: 22, head: 2, twist: 12 }], [1, {}]],
  follow: () => [[0, { lean: 9, head: 2 }]],
  pull: () => [[0, {}], [0.24, { L: [0.44, 1.72, 0.13], R: [0.44, 1.76, -0.13], lean: 2, head: -26 }], [0.36, { L: [0.44, 1.74, 0.13], R: [0.44, 1.78, -0.13], lean: 4, head: -24 }], [0.62, { L: [0.4, 0.98, 0.12], R: [0.4, 0.98, -0.12], lean: 24, head: -22, dip: 0.1 }], [0.76, { L: [0.34, 0.9, 0.18], R: [0.34, 0.9, -0.18], lean: 14, head: -26, dip: 0.05 }], [1, { head: -10 }]],
  sip: (B) => { const g = B.glass, r = g ? [g[0] - 0.09, g[1] + 0.1, g[2]] : null, s = r ? [[0, {}], [0.2, { L: r, lean: 5, head: 6 }], [0.28, { L: r, lean: 5, head: 6 }]] : [[0, {}]]; return [...s, [0.46, { L: 'sip', lean: -9, head: -6 }], [0.62, { L: 'sip', lean: -12, head: -18 }], [0.72, { L: 'sip', lean: -10, head: -8 }], ...(r ? [[0.86, { L: r, lean: 5, head: 4 }]] : []), [1, {}]]; },
  deal: (B) => [[0, {}], [0.22, { R: [B.R[0] - 0.02, B.R[1] + 0.03, B.R[2] + 0.18], head: 4 }], [0.44, { R: B.bet, lean: 8 }], [0.6, { R: [B.bet[0] - 0.04, B.bet[1] + 0.03, B.bet[2] - 0.3], lean: 7 }], [1, {}]],
  pour: () => [[0, {}], [0.14, { L: [0.34, 1.16, 0.08], R: [0.32, 1.42, -0.12], head: 12 }], [0.7, { L: [0.34, 1.17, 0.08], R: [0.32, 1.4, -0.08], head: 14, lean: 2 }], [0.88, { L: [0.52, 1.18, 0.04], lean: 8 }], [1, {}]],
};
const KC = new Map(); // (each place's own key lists, made once)
const keysOf = (I) => { const id = I.base + I.g; let k = KC.get(id); if (k === undefined) { k = KEYS[I.g] ? KEYS[I.g](I.B) : null; KC.set(id, k); } return k; };

// ---------- the body ----------
const DEG = Math.PI / 180, TH = 0.416, SH = 0.39, ANK = 0.092, HIPJ = 0.897, SEAT = 0.1; // the skeleton's own sizes (m): thigh, shin, ankle, hip joint, joint to the seat of the pants
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// a leg from the hip joint (height h, z) to the ankle over (f, u), in the skeleton's own units
function leg(P, side, h, z, f, u, splay) {
  const dy = Math.max(0.05, h - u - ANK), dz = f - z, d = Math.min(TH + SH - 0.004, Math.hypot(dy, dz));
  const a = Math.atan2(dz, dy) + Math.acos(Math.max(-1, Math.min(1, (TH * TH + d * d - SH * SH) / (2 * TH * d))));
  const b = Math.PI - Math.acos(Math.max(-1, Math.min(1, (TH * TH + SH * SH - d * d) / (2 * TH * SH))));
  const q = side === 'L' ? 1 : -1, t = P['thigh' + side], s = P['shin' + side], o = P['foot' + side];
  t[0] = -a / DEG; t[1] = 0; t[2] = q * splay; s[0] = b / DEG; s[1] = s[2] = 0; o[0] = (a - b) / DEG; o[1] = q * 6; o[2] = 0;
}
const arm = (P, side, x, y, z, el) => { const q = side === 'L' ? 1 : -1, u = P['upper_arm' + side], l = P['forearm' + side]; u[0] = x; u[1] = q * y; u[2] = q * z; l[0] = el; l[1] = l[2] = 0; };
const NUM = ['lean', 'head', 'yaw', 'twist', 'up', 'hop', 'dip'], now = { lean: 0, head: 0, yaw: 0, twist: 0, up: 0, hop: 0, dip: 0 };
const HL = [0, 0, 0], HR = [0, 0, 0]; let wL = 0, wR = 0, sipK = 0;
function spotOf(v, rest, o) { const p = v === undefined || v === 'rest' ? rest : v; if (!p || p === 'sip') return p; o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; return o; }
const qa = [0, 0, 0], qb = [0, 0, 0];
function hand(A, C, u, side, rest, out) { // the hand's spot between two moments; returns its weight
  const p = spotOf(A[side], rest, qa), q = spotOf(C[side], rest, qb);
  if (side === 'L') sipK = (p === 'sip' ? 1 - u : 0) + (q === 'sip' ? u : 0);
  const pp = p === 'sip' ? q : p, qq = q === 'sip' ? p : q, a = Array.isArray(pp) ? pp : null, b = Array.isArray(qq) ? qq : null;
  if (!a && !b) return 0;
  const x = a || b, y = b || a, w = (p ? 1 : 0) * (1 - u) + (q ? 1 : 0) * u;
  for (let i = 0; i < 3; i++) out[i] = x[i] + (y[i] - x[i]) * u;
  return w;
}
// Fill P for the play act a (pose.js actPose has put a plain standing pose in it). Returns how fast to ease to it.
export function playPose(P, ch, a, t) {
  const dt = Math.min(0.1, Math.max(0, t - (ch.playT ?? t))); ch.playT = t;
  const I = INFO.get(a.n), B = I.B, k = Math.min(1, Math.max(0, a.k || 0)), sc = ch.rig?.scale.y || 1, sd = ch.seed || 0;
  const list = keysOf(I); for (const n of NUM) now[n] = 0; sipK = 0;
  if (list && list.length > 1) {
    let i = 0; while (i < list.length - 2 && k > list[i + 1][0]) i++;
    const [k0, A] = list[i], [k1, C] = list[i + 1], u = sm((k - k0) / Math.max(1e-6, k1 - k0));
    for (const n of NUM) now[n] = (A[n] || 0) + ((C[n] || 0) - (A[n] || 0)) * u;
    wR = hand(A, C, u, 'R', B.R, HR); wL = hand(A, C, u, 'L', B.L, HL);
  } else {
    if (list) for (const n of NUM) now[n] = list[0][1][n] || 0;
    wL = B.L ? 1 : 0; wR = B.R ? 1 : 0; if (B.L) for (let i = 0; i < 3; i++) { HL[i] = B.L[i]; HR[i] = B.R[i]; }
  }
  // sitting down and getting up: how far into the seat
  const sit = I.g === 'in' ? sm((k - 0.15) / 0.85) : I.g === 'out' ? 1 - sm(k / 0.8) : 1;
  // nobody holds still: a slow shift of the weight, looking about, fingers drumming; from their own seed, so no two match
  const w1 = Math.sin(t * 0.37 + sd * 3.1), w2 = Math.sin(t * 0.23 + sd * 5.7), w3 = Math.sin(t * 0.61 + sd * 1.7), br = Math.sin(t * 1.6 + sd) * 0.8;
  let lean = B.lean + now.lean + w1 * 1.8, head = B.head + now.head + w3 * 2, yaw = now.yaw, tw = now.twist + w2 * 2.5;
  if (I.g === 'idle' || I.g === 'talk' || I.g === 'wipe') {
    const g = sm(Math.min(1, Math.max(0, w2 * 2.4 - 1.1))); yaw += w1 * 7 + g * 38 * (Math.sin(sd * 9) > 0 ? 1 : -1); // (now and then a look at the neighbour)
    const dr = Math.max(0, Math.sin(t * 0.9 + sd * 2)); HR[1] += dr * 0.012 * Math.max(0, Math.sin(t * 9 + sd)); // drumming
  }
  if (I.g === 'talk') { const c = Math.sin(t * 2.1 + sd), d = Math.sin(t * 1.3 + sd * 2); if (B.R) { HR[0] += 0.03 + 0.05 * d; HR[1] += 0.1 + 0.05 * c; HR[2] += 0.05 * c; } head += Math.sin(t * 3.1 + sd) * 4; yaw += 14 * Math.sin(sd * 4); }
  if (I.g === 'wipe') { const q = t * 3.2 + sd; HR[0] += 0.05 * Math.cos(q); HR[2] += 0.11 * Math.sin(q); lean += 7; head += 16; }
  if (I.g === 'follow') { yaw += B === BASES.rail ? 26 * Math.sin(t * 2.2 + sd) - 16 : 14 * Math.sin(t * 1.7 + sd); lean += 2 * Math.sin(t * 4.4 + sd); }
  if (I.g === 'lean') head += Math.sin(t * 2.6 + sd) * 2;
  // the spine carries the lean; the head stays level on it
  lean *= sit; const sp = P.spine, cs = P.chest, nk = P.neck, hd = P.head;
  P.hips[0] = 0; P.hips[1] = 0; P.hips[2] = 0;
  sp[0] = lean * 0.62; sp[1] = tw * 0.5; sp[2] = 0; cs[0] = lean * 0.38 - br; cs[1] = tw * 0.5; cs[2] = 0;
  nk[0] = -lean * 0.2; nk[1] = yaw * 0.35; nk[2] = 0; hd[0] = -lean * 0.42 + head * sit; hd[1] = yaw * 0.65; hd[2] = w3 * 2;
  if (B.top) {
    const hy = (B.top + SEAT) / sc, h = HIPJ + (Math.max(0.42, hy) - HIPJ) * sit, z = (B.hip * sit) / sc, F = B.feet;
    P.root[0] = 0; P.root[1] = h - HIPJ; P.root[2] = z;
    const lift = Math.sin(Math.min(1, Math.max(0, sit)) * Math.PI) * 0.05, fd = sm((sit - 0.1) / 0.8);
    for (const side of ['L', 'R']) leg(P, side, h, z, (F[0] * fd + (side === 'L' ? 0.03 : -0.02) * sd % 0.03) / sc, ((F[1] * fd) + lift) / sc, 3 + 7 * sit);
  } else {
    // standing at a rail: a foot forward, the hips back a touch as they lean, the weight going from leg to leg
    const back = -Math.max(0, lean) * 0.0042, dip = now.dip + Math.max(0, w1) * 0.006, h = HIPJ - 0.012 - dip, q = Math.sin(sd * 7) > 0 ? 1 : -1;
    P.root[0] = w2 * 0.012; P.root[1] = h - HIPJ + now.hop; P.root[2] = back;
    leg(P, 'L', h, back, q > 0 ? 0.07 : -0.1, 0, 5); leg(P, 'R', h, back, q > 0 ? -0.1 : 0.07, 0, 5);
    if (now.hop > 0.002) { P.footL[0] += now.hop * 500; P.footR[0] += now.hop * 500; }
  }
  // arms: near where they're going, elbows out a little (playHands puts the wrists on their spots)
  const up = now.up;
  for (const side of ['L', 'R']) {
    const on = side === 'L' ? wL : wR, q = side === 'L' ? 1 : -1;
    if (on > 0 || sipK > 0) arm(P, side, -34 - lean * 0.4, -8, 20, -62); else if (!B.L) { P['upper_arm' + side][2] = q * 11; }
    if (up > 0.01) { arm(P, side, -34 + (-150 + 34) * up, 0, 20 + 4 * up, -62 + 10 * up); }
    P['hand' + side][0] = on ? -14 : 0; P['hand' + side][1] = q * (on ? -58 : -8); P['hand' + side][2] = 0; // (palms down on what they rest on)
  }
  // the hands' own spots, eased (the pose is eased by pose.js, the reach isn't)
  const K = (ch.playIK ||= { L: [0.3, 0.9, 0.2], R: [0.3, 0.9, -0.2], wl: 0, wr: 0, sip: 0 }), e = 1 - Math.exp(-dt * (I.g === 'throw' ? 30 : I.g === 'press' || I.g === 'tap' ? 26 : 15));
  const cut = 1 - Math.min(1, up * 1.6), tl = wL * sit * cut * (1 - sipK), tr = wR * sit * cut;
  if (wL > 0) for (let i = 0; i < 3; i++) K.L[i] += (HL[i] - K.L[i]) * (K.wl < 0.02 ? 1 : e);
  if (wR > 0) for (let i = 0; i < 3; i++) K.R[i] += (HR[i] - K.R[i]) * (K.wr < 0.02 ? 1 : e);
  K.wl += (tl - K.wl) * e; K.wr += (tr - K.wr) * e; K.sip += (sipK - K.sip) * e; K.on = 2;
  return I.g === 'throw' ? 26 : I.g === 'press' || I.g === 'tap' ? 24 : 13;
}
// The hands, after the pose is written (ik.js handIK). reach(ch, side, x, y, z, w) is ik.js's own.
const v = new THREE.Vector3(), g0 = new THREE.Vector3(), gq = new THREE.Quaternion();
export function playHands(ch, reach) {
  const K = ch.playIK; if (!K || !ch.g) return;
  ch.g.getWorldPosition(g0); ch.g.getWorldQuaternion(gq);
  if (K.wl > 0.01) { v.set(K.L[2], K.L[1], K.L[0]).applyQuaternion(gq).add(g0); reach(ch, 'L', v.x, v.y, v.z, K.wl); }
  if (K.wr > 0.01) { v.set(K.R[2], K.R[1], K.R[0]).applyQuaternion(gq).add(g0); reach(ch, 'R', v.x, v.y, v.z, K.wr); }
  if (K.sip > 0.01) sipHand(ch, reach, K.sip);
}
// the left hand brings the glass's rim to the lips
export function sipHand(ch, reach, w) {
  const h = ch.bones.head; if (!h) return;
  h.getWorldPosition(v); ch.g.getWorldQuaternion(gq); g0.set(0.075, -0.075, 0.2).applyQuaternion(gq); v.add(g0); reach(ch, 'L', v.x, v.y, v.z, w);
}
// Another player's gesture, on this screen's own clock: their record only says which one (r[21]) and a count (r[22]) that
// changes when the same one is played again. S: where to keep it (the remote).
export function remotePlay(S, a, dt) {
  const q = S.playQ, c = Math.round((a.k % 1) * 100);
  if (!q || q.n !== a.n || Math.abs(q.c - c) > 8) S.playQ = { n: a.n, c, t: 0 }; else q.t += dt;
  const d = PLAY_SECS[playInfo(a.n).g], t = S.playQ.t; if (d && t >= d && playInfo(a.n).g !== 'out') return { n: playName(playInfo(a.n).base), k: 0, side: 1 };
  return { n: a.n, k: d ? Math.min(1, t / d) : 0, side: 1 };
}
